/**
 * letgolist - Local Private Operator Server (127.0.0.1 only)
 * Serves admin/index.html, local previews of dist/l/ and Sales/, and
 * provides authenticated RBAC API endpoints for Copy Link, Mark Sold,
 * Channels, Rebuild, User Invites, and the Publish Job Queue.
 */

import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, extname, normalize } from 'node:path';
import { InventoryStore } from '../model/schema.js';
import { PageGenerator } from '../generator/pageGenerator.js';
import { SyndicationExporter } from '../syndication/exporter.js';
import { ChannelAdvisor } from '../analytics/channelAdvisor.js';
import { AssistedPoster } from '../automation/assistedPoster.js';
import { PublishQueue } from '../automation/publishQueue.js';
import { OneDriveSync } from '../scanner/oneDriveSync.js';
import { RotationScheduler } from '../analytics/rotationScheduler.js';
import { AuthManager } from '../auth/authManager.js';
import { renderLoginPage } from '../auth/loginPage.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.svg': 'image/svg+xml',
};

export class AdminServer {
  constructor(options = {}) {
    this.projectRoot = options.projectRoot || resolve('.');
    this.host = '127.0.0.1';
    this.port = options.port || 4173;
    this.authRequired = options.authRequired !== false;
    this.store = new InventoryStore({ projectRoot: this.projectRoot });
    this.generator = new PageGenerator({ projectRoot: this.projectRoot });
    this.exporter = new SyndicationExporter({ projectRoot: this.projectRoot });
    this.advisor = new ChannelAdvisor();
    this.poster = new AssistedPoster({ projectRoot: this.projectRoot });
    this.queue = new PublishQueue({ projectRoot: this.projectRoot });
    this.scheduler = new RotationScheduler();
    this.auth = new AuthManager({ projectRoot: this.projectRoot });
    this.server = null;
  }

  _readJsonBody(req) {
    return new Promise((resolveBody, rejectBody) => {
      let raw = '';
      req.on('data', chunk => {
        raw += chunk;
        if (raw.length > 1024 * 1024) {
          rejectBody(new Error('Payload too large'));
          req.destroy();
        }
      });
      req.on('end', () => {
        try {
          resolveBody(raw ? JSON.parse(raw) : {});
        } catch {
          rejectBody(new Error('Invalid JSON body'));
        }
      });
      req.on('error', rejectBody);
    });
  }

  _sendJson(res, statusCode, data, extraHeaders = {}) {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    });
    res.end(JSON.stringify(data));
  }

  _sendHtml(res, statusCode, html) {
    res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  }

  _serveFile(res, baseDir, relPath) {
    const safeRel = normalize(decodeURIComponent(relPath)).replace(/^([/\\])+/, '');
    const fullPath = resolve(baseDir, safeRel);
    if (!fullPath.startsWith(resolve(baseDir))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!existsSync(fullPath) || statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(readFileSync(fullPath));
  }

  _requireAuth(req, res, urlPath) {
    if (!this.authRequired) {
      return { id: 'local', username: 'local', display_name: 'Local Operator', role: 'admin' };
    }
    const user = this.auth.authenticateRequest(req);
    if (user) return user;

    if (urlPath.startsWith('/api/')) {
      this._sendJson(res, 401, { error: 'Authentication required' });
    } else {
      res.writeHead(302, { Location: '/login' });
      res.end();
    }
    return null;
  }

  _requireAdmin(res, user) {
    if (!this.authRequired) return true;
    if (user?.role === 'admin') return true;
    this._sendJson(res, 403, { error: 'Admin role required for this action' });
    return false;
  }

  async _handleRequest(req, res) {
    const reqUrl = new URL(req.url || '/', `http://${this.host}:${this.port}`);
    const urlPath = reqUrl.pathname;

    try {
      // --- Public Auth & Health Routes ---
      if (req.method === 'GET' && urlPath === '/health') {
        this._sendJson(res, 200, {
          status: 'ok',
          service: 'letgolist',
          authRequired: this.authRequired,
          hasUsers: this.auth.hasUsers(),
        });
        return;
      }

      if (req.method === 'GET' && urlPath === '/login') {
        const inviteToken = reqUrl.searchParams.get('invite') || '';
        this._sendHtml(
          res,
          200,
          renderLoginPage({ hasUsers: this.auth.hasUsers(), inviteToken })
        );
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/auth/status') {
        const user = this.authRequired
          ? this.auth.authenticateRequest(req)
          : { id: 'local', username: 'local', display_name: 'Local Operator', role: 'admin' };
        this._sendJson(res, 200, {
          authenticated: Boolean(user),
          authRequired: this.authRequired,
          hasUsers: this.auth.hasUsers(),
          user: user || null,
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/auth/bootstrap') {
        const body = await this._readJsonBody(req);
        try {
          const user = this.auth.bootstrapAdmin({
            username: body.username,
            password: body.password,
            displayName: body.displayName,
          });
          const loginRes = this.auth.login(user.username, body.password);
          this._sendJson(
            res,
            201,
            { status: 'ok', user: loginRes.user },
            { 'Set-Cookie': loginRes.cookie }
          );
        } catch (err) {
          this._sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/auth/login') {
        const body = await this._readJsonBody(req);
        const loginRes = this.auth.login(body.username, body.password);
        if (!loginRes) {
          this._sendJson(res, 401, { error: 'Invalid username or password' });
          return;
        }
        this._sendJson(
          res,
          200,
          { status: 'ok', user: loginRes.user },
          { 'Set-Cookie': loginRes.cookie }
        );
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/auth/logout') {
        this._sendJson(
          res,
          200,
          { status: 'ok' },
          { 'Set-Cookie': this.auth.buildLogoutCookie() }
        );
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/auth/accept-invite') {
        const body = await this._readJsonBody(req);
        try {
          const user = this.auth.acceptInvite({
            token: body.token,
            username: body.username,
            password: body.password,
            displayName: body.displayName,
          });
          const loginRes = this.auth.login(user.username, body.password);
          this._sendJson(
            res,
            201,
            { status: 'ok', user: loginRes.user },
            { 'Set-Cookie': loginRes.cookie }
          );
        } catch (err) {
          this._sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // --- Authenticated Gate (Admin or Contributor) ---
      const user = this._requireAuth(req, res, urlPath);
      if (!user) return;

      // --- Admin User & Invite Management ---
      if (req.method === 'GET' && urlPath === '/api/auth/users') {
        if (!this._requireAdmin(res, user)) return;
        this._sendJson(res, 200, {
          users: this.auth.listUsers(),
          invites: this.auth.listInvites(),
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/auth/invites') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        try {
          const invite = this.auth.createInvite({
            role: body.role || 'contributor',
            label: body.label || '',
            createdBy: user.username,
          });
          this._sendJson(res, 201, { status: 'ok', invite });
        } catch (err) {
          this._sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/auth/worker-token') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        try {
          const issued = this.auth.issueWorkerToken(body.username || user.username);
          this._sendJson(res, 201, { status: 'ok', ...issued });
        } catch (err) {
          this._sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // --- Static Dashboard & Local Asset Previews ---
      if (req.method === 'GET' && (urlPath === '/' || urlPath === '/admin' || urlPath === '/admin/')) {
        const adminIndex = resolve(this.projectRoot, 'admin', 'index.html');
        if (!existsSync(adminIndex)) {
          this.store.ensureAllTokensAndChannels();
          this.generator.writeAdminDashboard(this.store.read().items);
        }
        this._serveFile(res, resolve(this.projectRoot, 'admin'), 'index.html');
        return;
      }

      if (req.method === 'GET' && urlPath.startsWith('/dist/l/')) {
        this._serveFile(res, resolve(this.projectRoot, 'dist', 'l'), urlPath.slice('/dist/l/'.length));
        return;
      }

      if (req.method === 'GET' && urlPath.startsWith('/l/')) {
        this._serveFile(res, resolve(this.projectRoot, 'dist', 'l'), urlPath.slice('/l/'.length));
        return;
      }

      if (req.method === 'GET' && urlPath.startsWith('/Sales/')) {
        this._serveFile(res, resolve(this.projectRoot, 'Sales'), urlPath.slice('/Sales/'.length));
        return;
      }

      // --- Read-Only Inventory & Analytics APIs ---
      if (req.method === 'GET' && urlPath === '/api/items') {
        this._sendJson(res, 200, this.store.read());
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/advise') {
        const id = reqUrl.searchParams.get('id');
        const db = this.store.read();
        if (id) {
          const item = db.items.find(i => i.id === id);
          if (!item) {
            this._sendJson(res, 404, { error: `Item not found: ${id}` });
            return;
          }
          this._sendJson(res, 200, this.advisor.recommend(item));
          return;
        }
        const active = db.items.filter(i => i.status === 'active');
        this._sendJson(res, 200, {
          items: active.map(i => this.advisor.recommend(i)),
        });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/rotate') {
        const db = this.store.read();
        this._sendJson(res, 200, { items: this.scheduler.evaluateAll(db.items) });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/publish-jobs') {
        this._sendJson(res, 200, { jobs: this.queue.listJobs() });
        return;
      }

      // --- Admin-Only Mutation & Publishing APIs ---
      if (req.method === 'POST' && urlPath === '/api/build') {
        if (!this._requireAdmin(res, user)) return;
        this.store.ensureAllTokensAndChannels();
        const db = this.store.read();
        const rendered = this.generator.renderAll(db.items);
        const exported = this.exporter.exportAll('syndication_bundles', { status: 'active' });
        this._sendJson(res, 200, { status: 'ok', rendered: rendered.length, exported: exported.total_exported });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/sold') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        if (!body.id) {
          this._sendJson(res, 400, { error: 'Missing item id' });
          return;
        }
        const { item, flaggedToDelist } = this.store.markSoldAndFlagChannels(body.id, body.channel || null);
        this.generator.writeItemPage(item);
        this.generator.writeAdminDashboard(this.store.read().items);
        this._sendJson(res, 200, { status: 'ok', item_id: item.id, flaggedToDelist });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/channels') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        if (!body.id || !body.channel) {
          this._sendJson(res, 400, { error: 'Missing id or channel' });
          return;
        }
        const updated = this.store.updateChannelState(body.id, body.channel, {
          ...(body.status ? { status: body.status } : {}),
          ...(body.url !== undefined ? { url: body.url } : {}),
          ...(body.listing_id !== undefined ? { listing_id: body.listing_id } : {}),
        });
        this.generator.writeAdminDashboard(this.store.read().items);
        this._sendJson(res, 200, { status: 'ok', channels: updated.channels });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/post') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        if (!body.id || !body.channel) {
          this._sendJson(res, 400, { error: 'Missing id or channel' });
          return;
        }
        const db = this.store.read();
        const item = db.items.find(i => i.id === body.id);
        if (!item) {
          this._sendJson(res, 404, { error: `Item not found: ${body.id}` });
          return;
        }
        const result = await this.poster.launchAssistedPost(item, body.channel, {
          mode: body.mode || 'review',
        });
        this._sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/sync') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        const syncer = new OneDriveSync({ projectRoot: this.projectRoot });
        const result = syncer.sync({ dryRun: Boolean(body.dryRun) });
        this._sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/post-all') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        const channel = (body.channel || 'facebook').toLowerCase();
        const mode = body.mode || 'draft';
        this.store.ensureAllTokensAndChannels();
        const pending = this.store.read().items.filter(
          i => i.status === 'active' && (i.channels?.[channel]?.status || 'not_listed') === 'not_listed'
        );
        const batch = body.limit ? pending.slice(0, Number(body.limit)) : pending;
        const result = await this.poster.postBatch(batch, channel, { mode });
        this._sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/publish-jobs') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        const channel = (body.channel || 'facebook').toLowerCase();
        const mode = body.mode || 'draft';
        this.store.ensureAllTokensAndChannels();
        let itemIds = Array.isArray(body.itemIds) ? body.itemIds : [];
        if (itemIds.length === 0) {
          const limit = Number(body.limit || 3);
          const pending = this.store.read().items.filter(
            i => i.status === 'active' && (i.channels?.[channel]?.status || 'not_listed') === 'not_listed'
          );
          itemIds = pending.slice(0, limit).map(i => i.id);
        }
        if (itemIds.length === 0) {
          this._sendJson(res, 200, { status: 'empty', message: `No pending ${channel} items found.` });
          return;
        }
        const job = this.queue.enqueue({
          itemIds,
          channel,
          mode,
          requestedBy: user.username,
        });
        this._sendJson(res, 201, { status: 'queued', job });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/publish-jobs/claim') {
        if (!this._requireAdmin(res, user)) return;
        const job = this.queue.claimNext();
        if (!job) {
          this._sendJson(res, 200, { job: null });
          return;
        }
        const db = this.store.read();
        const items = job.item_ids
          .map(id => db.items.find(i => i.id === id))
          .filter(Boolean);
        this._sendJson(res, 200, { job, items });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/publish-jobs/complete') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        if (!body.jobId) {
          this._sendJson(res, 400, { error: 'Missing jobId' });
          return;
        }
        const results = Array.isArray(body.results) ? body.results : [];
        let updatedAny = false;
        for (const r of results) {
          if (r.itemId && r.channel && (r.status === 'draft_saved' || r.status === 'live')) {
            this.store.updateChannelState(r.itemId, r.channel, {
              status: r.status,
              ...(r.url ? { url: r.url } : {}),
            });
            updatedAny = true;
          }
        }
        if (updatedAny) {
          this.generator.writeAdminDashboard(this.store.read().items);
        }
        const job = this.queue.completeJob(body.jobId, {
          status: body.status || 'completed',
          results,
          error: body.error || null,
        });
        this._sendJson(res, 200, { status: 'ok', job });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/rotate') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        const result = this.scheduler.applyUpdates(this.store, {
          repostedIds: Array.isArray(body.repostedIds) ? body.repostedIds : [],
        });
        this._sendJson(res, 200, {
          ...result,
          items: this.scheduler.evaluateAll(this.store.read().items),
        });
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      this._sendJson(res, 500, { error: err.message });
    }
  }

  start() {
    return new Promise((resolveStart, rejectStart) => {
      this.server = http.createServer((req, res) => this._handleRequest(req, res));
      this.server.on('error', rejectStart);
      this.server.listen(this.port, this.host, () => {
        resolveStart({ host: this.host, port: this.port, url: `http://${this.host}:${this.port}` });
      });
    });
  }

  stop() {
    return new Promise(resolveStop => {
      if (!this.server) return resolveStop();
      this.server.close(() => resolveStop());
    });
  }
}
