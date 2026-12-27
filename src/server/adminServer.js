/**
 * letgolist - Local Private Operator Server (127.0.0.1 only)
 * Serves admin/index.html, local previews of dist/l/ and Sales/, and
 * provides authenticated RBAC API endpoints for Copy Link, Mark Sold,
 * Channels, Rebuild, User Invites, and the Publish Job Queue.
 */

import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, extname, normalize, basename } from 'node:path';
import { InventoryStore } from '../model/schema.js';
import { PageGenerator } from '../generator/pageGenerator.js';
import { SyndicationExporter } from '../syndication/exporter.js';
import { ChannelAdvisor } from '../analytics/channelAdvisor.js';
import { AssistedPoster } from '../automation/assistedPoster.js';
import { PublishQueue } from '../automation/publishQueue.js';
import { OneDriveSync } from '../scanner/oneDriveSync.js';
import { RotationScheduler } from '../analytics/rotationScheduler.js';
import { PortfolioAdvisor } from '../analytics/portfolioAdvisor.js';
import { EpisodeLedger } from '../analytics/episodeLedger.js';
import { loadMarketPolicy } from '../analytics/marketPolicy.js';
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
    this.portfolioAdvisor = new PortfolioAdvisor();
    this.ledger = new EpisodeLedger({ projectRoot: this.projectRoot });
    this.auth = new AuthManager({ projectRoot: this.projectRoot });
    this.server = null;
  }

  _readJsonBody(req, maxBytes = 1024 * 1024) {
    return new Promise((resolveBody, rejectBody) => {
      const chunks = [];
      let total = 0;
      req.on('data', chunk => {
        total += chunk.length;
        if (total > maxBytes) {
          rejectBody(new Error('Payload too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          const raw = Buffer.concat(chunks).toString('utf8');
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

  _escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  _renderAnalyticsPage() {
    const db = this.store.read();
    const items = db.items || [];
    const listedSummary = this.store.getListedSummary();
    const active = items.filter(i => i.status === 'active');
    const sold = items.filter(i => i.status === 'sold');
    const inUse = items.filter(i => i.status === 'in_use');
    const drafts = items.filter(i => i.status === 'draft');
    const activeValue = active.reduce((s, i) => s + (i.pricing?.active_price || i.pricing?.fair_market || 0), 0);
    const totalEwaste = Math.round(items.reduce((s, i) => s + (i.circular_metrics?.estimated_weight_kg || 0), 0) * 10) / 10;

    const live = active.filter(i => Object.values(i.channels || {}).some(c => c?.status === 'listed'));
    const fbDrafts = active.filter(i => i.channels?.facebook?.status === 'draft_saved');
    const policy = loadMarketPolicy(this.projectRoot);
    this.scheduler.policy = policy;
    const rotations = this.scheduler.evaluateAll(items);
    const due = rotations.filter(r => r.priceActionDue || r.repostDue);
    const mix = this.portfolioAdvisor.recommendMix(items, {
      policy,
      marketSnapshots: this.ledger.readMarketSnapshots(),
    });
    const mixPreview = [...mix.selected.map(s => ({ ...s, slot_status: 'selected' })), ...mix.deferred.map(d => ({ ...d, slot_status: d.skip_reason }))].slice(0, 8);
    const capLabel = listedSummary.limitCad == null ? 'Uncapped' : `$${listedSummary.limitCad}`;
    const recentJobs = (this.queue.listJobs() || []).slice(0, 8);

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>letgolist | Admin Analytics &amp; Status Reports</title>
  <style>
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:#0f172a; color:#f8fafc; padding:1.5rem; }
    .wrap { max-width:1200px; margin:0 auto; }
    a { color:#38bdf8; }
    .card { background:#1e293b; border:1px solid #334155; border-radius:12px; padding:1.25rem; margin-bottom:1rem; }
    .kpis { display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:0.75rem; margin-bottom:1rem; }
    .kpi { background:#1e293b; border:1px solid #334155; border-radius:10px; padding:0.9rem 1rem; }
    .kpi-label { font-size:0.8rem; color:#94a3b8; }
    .kpi-val { font-size:1.35rem; font-weight:800; color:#f8fafc; margin-top:0.2rem; }
    .btn { background:#0284c7; color:#fff; border:none; border-radius:8px; padding:0.5rem 0.9rem; font-weight:600; cursor:pointer; }
    table { width:100%; border-collapse:collapse; font-size:0.88rem; }
    th, td { text-align:left; padding:0.55rem 0.6rem; border-bottom:1px solid #334155; }
    th { color:#94a3b8; font-weight:600; }
    .badge { display:inline-block; padding:0.15rem 0.45rem; border-radius:5px; font-size:0.78rem; background:#0f172a; border:1px solid #475569; }
  </style>
</head>
<body>
  <div class="wrap">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1rem;">
      <div>
        <a href="/">&larr; Back to Inventory</a>
        <h1 style="margin:0.35rem 0 0; font-size:1.6rem;">Admin Analytics &amp; Status Reports</h1>
      </div>
      <button type="button" id="applyRotateBtn" class="btn">Apply Due Rotation Updates (${due.length})</button>
    </div>

    ${listedSummary.warningActive ? `<div style="margin-bottom:1rem; padding:0.8rem 1rem; border-radius:10px; background:rgba(245,158,11,0.16); border:1px solid #f59e0b; color:#fde68a;">&#9888;&#65039; <strong>Admin Posting Limit Warning:</strong> $${listedSummary.listedValue} / $${listedSummary.limitCad} CAD currently live across external platforms (threshold: &gt;$${listedSummary.warningThresholdCad} CAD).</div>` : ''}
    ${listedSummary.limitReached ? `<div style="margin-bottom:1rem; padding:0.8rem 1rem; border-radius:10px; background:rgba(239,68,68,0.16); border:1px solid #ef4444; color:#fecaca;">&#128683; <strong>Hard Cap Reached:</strong> $${listedSummary.limitCad} CAD live posting limit reached.</div>` : ''}

    <div class="kpis">
      <div class="kpi"><div class="kpi-label">Live Listed Value (${this._escapeHtml(listedSummary.mode || 'opsec_capped')})</div><div class="kpi-val" style="color:#4ade80;">$${listedSummary.listedValue} / ${capLabel}</div><div class="kpi-label">${listedSummary.listedCount} live lot(s)</div></div>
      <div class="kpi"><div class="kpi-label">Total Active Inventory</div><div class="kpi-val">$${activeValue} CAD</div><div class="kpi-label">${active.length} active • ${drafts.length} drafts</div></div>
      <div class="kpi"><div class="kpi-label">Sold / In-Use</div><div class="kpi-val">${sold.length} / ${inUse.length}</div><div class="kpi-label">Circular saved: ${totalEwaste} kg</div></div>
      <div class="kpi"><div class="kpi-label">FB Drafts / Rotation Due</div><div class="kpi-val">${fbDrafts.length} / ${due.length}</div><div class="kpi-label">${active.length - live.length} unlisted active</div></div>
    </div>

    <div class="card">
      <h2 style="margin:0 0 0.7rem; font-size:1.05rem;">Live Listings (${live.length})</h2>
      <table>
        <thead><tr><th>Item</th><th>Active Price</th><th>Phase / Cycle</th><th>Live Channels &amp; Action</th><th>Snapshot</th></tr></thead>
        <tbody>
          ${live.map(i => {
            const rot = rotations.find(r => r.id === i.id);
            const links = Object.entries(i.channels || {})
              .filter(([, c]) => c?.status === 'listed')
              .map(([k, c]) => {
                const act = rot?.channelActions?.find(a => a.channel === k);
                const actLabel = act ? ` <span class="badge">${this._escapeHtml(act.recommendedAction)}</span>` : '';
                return `<a href="${this._escapeHtml(c.url || '#')}" target="_blank" rel="noopener">${this._escapeHtml(k)}</a>${actLabel}`;
              })
              .join(' • ');
            const firstChannel = Object.entries(i.channels || {}).find(([, c]) => c?.status === 'listed')?.[0] || '';
            return `<tr><td><a href="/device/${encodeURIComponent(i.id)}">${this._escapeHtml(i.id)}</a></td><td>$${i.pricing?.active_price || 0} CAD</td><td>${this._escapeHtml(rot?.phase || 'W1_HIGH')} (Day ${rot?.daysListed ?? 0} / ${rot?.cycleTermDays ?? 14}d)</td><td>${links}</td><td><button type="button" class="btn snapBtn" data-item="${this._escapeHtml(i.id)}" data-channel="${this._escapeHtml(firstChannel)}" style="padding:0.25rem 0.6rem; font-size:0.78rem;">Log Snapshot</button></td></tr>`;
          }).join('') || '<tr><td colspan="5">No live listings yet.</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 style="margin:0 0 0.7rem; font-size:1.05rem;">Portfolio Mix Queue (Top ${mixPreview.length} of ${mix.selected.length + mix.deferred.length})</h2>
      <table>
        <thead><tr><th>Item</th><th>Price</th><th>Score</th><th>Cycle</th><th>Confidence</th><th>Slot Status</th></tr></thead>
        <tbody>
          ${mixPreview.map(m => `<tr><td><a href="/device/${encodeURIComponent(m.id)}">${this._escapeHtml(m.id)}</a></td><td>$${m.price} CAD</td><td>${m.total_score}</td><td>${m.cycle_term_days}d</td><td><span class="badge">${this._escapeHtml(m.data_confidence)}</span></td><td>${this._escapeHtml(m.slot_status)}</td></tr>`).join('') || '<tr><td colspan="6">No unlisted active candidates.</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 style="margin:0 0 0.7rem; font-size:1.05rem;">Facebook Drafts Saved (${fbDrafts.length})</h2>
      <table>
        <thead><tr><th>Item</th><th>Title</th><th>Price</th></tr></thead>
        <tbody>
          ${fbDrafts.map(i => `<tr><td><a href="/device/${encodeURIComponent(i.id)}">${this._escapeHtml(i.id)}</a></td><td>${this._escapeHtml(i.title)}</td><td>$${i.pricing?.active_price || 0} CAD</td></tr>`).join('') || '<tr><td colspan="3">None</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2 style="margin:0 0 0.7rem; font-size:1.05rem;">Recent Worker Publish Jobs (${recentJobs.length})</h2>
      <table>
        <thead><tr><th>Job ID</th><th>Channel / Mode</th><th>Status</th><th>Items</th></tr></thead>
        <tbody>
          ${recentJobs.map(j => `<tr><td>${this._escapeHtml(j.id)}</td><td>${this._escapeHtml(j.channel)} / ${this._escapeHtml(j.mode)}</td><td><span class="badge">${this._escapeHtml(j.status)}</span></td><td>${this._escapeHtml((j.item_ids || []).join(', '))}</td></tr>`).join('') || '<tr><td colspan="4">No jobs yet.</td></tr>'}
        </tbody>
      </table>
    </div>
  </div>
  <script>
    document.getElementById('applyRotateBtn').addEventListener('click', async () => {
      const res = await fetch('/api/rotate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (res.ok) window.location.reload();
    });
    for (const btn of document.querySelectorAll('.snapBtn')) {
      btn.addEventListener('click', async () => {
        const item_id = btn.dataset.item;
        const channel = btn.dataset.channel;
        const viewsRaw = prompt('Views (optional, leave blank to skip):', '');
        if (viewsRaw === null) return;
        const savesRaw = prompt('Saves/Watchers (optional):', '');
        if (savesRaw === null) return;
        const inquiriesRaw = prompt('Messages/Inquiries (optional):', '');
        if (inquiriesRaw === null) return;
        const toNum = v => (v && v.trim() !== '' ? Number(v.trim()) : null);
        const res = await fetch('/api/episodes/snapshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item_id,
            channel,
            views: toNum(viewsRaw),
            saves: toNum(savesRaw),
            inquiries: toNum(inquiriesRaw),
            mode: 'manual',
          }),
        });
        if (res.ok) alert('Snapshot logged to listing_episodes.jsonl');
      });
    }
  </script>
</body>
</html>`;
  }

  _renderDevicePage(item, user) {
    const advice = this.advisor.recommend(item);
    const listedSummary = this.store.getListedSummary();
    const itemPrice = item.pricing?.active_price || item.pricing?.fair_market || 0;
    const alreadyListed = Object.values(item.channels || {}).some(c => c && c.status === 'listed');
    const wouldExceedCap = !alreadyListed && (listedSummary.listedValue + itemPrice > listedSummary.limitCad);
    const gallery = (item.media?.gallery || []).filter(
      p => !p.toLowerCase().endsWith('.mov') && !p.toLowerCase().endsWith('.mp4')
    );
    const channels = item.channels || {};
    const slug = item.public_token || item.id;
    const isAdmin = user?.role === 'admin';
    const specsEntries = Object.entries(item.specs || {}).filter(([k]) => k !== 'related_items');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this._escapeHtml(item.title)} | letgolist Device Control</title>
  <style>
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:#0f172a; color:#f8fafc; padding:1.5rem; }
    .wrap { max-width:1100px; margin:0 auto; }
    a { color:#38bdf8; }
    .top { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1.25rem; }
    .card { background:#1e293b; border:1px solid #334155; border-radius:12px; padding:1.25rem; margin-bottom:1rem; }
    .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(180px, 1fr)); gap:0.75rem; }
    .grid img { width:100%; height:150px; object-fit:cover; border-radius:8px; border:1px solid #334155; }
    .btn { background:#0284c7; color:#fff; border:none; border-radius:8px; padding:0.55rem 0.9rem; font-weight:600; cursor:pointer; font-size:0.9rem; }
    .btn:hover { background:#0369a1; }
    .btn.secondary { background:#334155; }
    .btn.secondary:hover { background:#475569; }
    .btn:disabled { opacity:0.6; cursor:not-allowed; }
    .pill { display:inline-block; padding:0.2rem 0.55rem; border-radius:6px; font-size:0.8rem; background:#0f172a; border:1px solid #334155; margin-right:0.4rem; }
    .specs { display:grid; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:0.5rem; font-size:0.9rem; }
    .spec-row { background:#0f172a; padding:0.5rem 0.7rem; border-radius:6px; border:1px solid #334155; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <a href="/">&larr; Back to Dashboard</a>
        <h1 style="margin:0.4rem 0 0.2rem; font-size:1.5rem;">${this._escapeHtml(item.title)}</h1>
        <div style="color:#94a3b8; font-size:0.9rem;">ID: <code>${this._escapeHtml(item.id)}</code> • Status: <strong>${this._escapeHtml(item.status)}</strong> • Public card: <a href="/l/${encodeURIComponent(slug)}.html" target="_blank">/l/${this._escapeHtml(slug)}.html</a></div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:1.4rem; font-weight:800; color:#4ade80;">$${item.pricing?.active_price || 0} CAD</div>
        <div style="font-size:0.8rem; color:#94a3b8;">Low $${item.pricing?.fast_liquidation || 0} • Mid $${item.pricing?.fair_market || 0} • High $${item.pricing?.optimistic_anchor || 0}</div>
      </div>
    </div>

    ${isAdmin ? `
    <div class="card">
      <h2 style="margin:0 0 0.5rem; font-size:1.05rem;">Per-Device Pre-fill &amp; Posting Controls (Playwright Worker)</h2>
      ${listedSummary.warningActive ? `<div style="margin-bottom:0.75rem; padding:0.6rem 0.85rem; border-radius:8px; background:rgba(245,158,11,0.15); border:1px solid #f59e0b; color:#fde68a; font-size:0.86rem;">&#9888;&#65039; <strong>Posting Threshold Warning:</strong> $${listedSummary.listedValue} / $${listedSummary.limitCad} CAD currently live across platforms (warning at &gt;$${listedSummary.warningThresholdCad} CAD).</div>` : ''}
      ${wouldExceedCap ? `<div style="margin-bottom:0.75rem; padding:0.6rem 0.85rem; border-radius:8px; background:rgba(239,68,68,0.15); border:1px solid #ef4444; color:#fecaca; font-size:0.86rem;">&#128683; <strong>$${listedSummary.limitCad} CAD Cap Reached:</strong> Posting this $${itemPrice} CAD item would exceed the $${listedSummary.limitCad} CAD live posting limit.</div>` : ''}
      <p style="margin:0 0 0.85rem; color:#94a3b8; font-size:0.88rem;">Queues this single item to the connected Playwright worker (<code>letgo worker</code>), opens Chromium pre-filled on your workstation, and auto-captures the live URL on Publish.</p>
      <div style="display:flex; flex-wrap:wrap; gap:0.6rem;">
        <button type="button" class="btn prefill-btn" data-channel="kijiji" data-mode="review">Pre-fill on Kijiji</button>
        <button type="button" class="btn secondary prefill-btn" data-channel="facebook" data-mode="draft">Save FB Draft</button>
        <button type="button" class="btn secondary prefill-btn" data-channel="facebook" data-mode="review">Review on Facebook</button>
        <button type="button" class="btn secondary prefill-btn" data-channel="ebay" data-mode="review">Pre-fill on eBay</button>
      </div>
      <div id="jobStatus" style="margin-top:0.85rem; font-size:0.88rem; color:#cbd5e1;"></div>
    </div>` : ''}

    <div class="card">
      <h2 style="margin:0 0 0.6rem; font-size:1.05rem;">Channel Status &amp; Local Advisor (${this._escapeHtml(advice.locality)})</h2>
      <div style="margin-bottom:0.75rem;">
        ${['kijiji', 'facebook', 'ebay'].map(ch => {
          const st = channels[ch]?.status || 'not_listed';
          const url = channels[ch]?.url;
          return `<span class="pill"><strong>${ch.toUpperCase()}:</strong> ${this._escapeHtml(st)}${url ? ` — <a href="${this._escapeHtml(url)}" target="_blank" rel="noopener">View</a>` : ''}</span>`;
        }).join('')}
      </div>
      <div style="font-size:0.88rem; color:#cbd5e1;">
        ${advice.recommendations.map(r => `<div>• <strong>[${r.score}/100] ${this._escapeHtml(r.label)} (${this._escapeHtml(r.fit)}):</strong> ${this._escapeHtml(r.reason)}</div>`).join('')}
      </div>
    </div>

    <div class="card">
      <h2 style="margin:0 0 0.6rem; font-size:1.05rem;">Photos (${gallery.length})</h2>
      <div class="grid">
        ${gallery.map(p => `<img src="/${p.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/')}" alt="${this._escapeHtml(item.title)}">`).join('')}
      </div>
    </div>

    <div class="card">
      <h2 style="margin:0 0 0.6rem; font-size:1.05rem;">Specifications</h2>
      <div class="specs">
        ${specsEntries.map(([k, v]) => `<div class="spec-row"><strong>${this._escapeHtml(k)}:</strong> ${this._escapeHtml(typeof v === 'object' ? JSON.stringify(v) : String(v))}</div>`).join('')}
      </div>
    </div>
  </div>
  <script>
    (function() {
      const itemId = ${JSON.stringify(item.id)};
      const statusEl = document.getElementById('jobStatus');
      async function pollJob(jobId) {
        const res = await fetch('/api/publish-jobs');
        if (!res.ok) return;
        const data = await res.json();
        const job = (data.jobs || []).find(j => j.id === jobId);
        if (!job) return;
        let msg = 'Job ' + job.id + ' [' + job.channel + '/' + job.mode + ']: ' + job.status.toUpperCase();
        if (job.status === 'queued') msg += ' — waiting for Playwright worker...';
        if (job.results && job.results.length) {
          msg += ' — ' + job.results.map(r => r.status + (r.url ? ' (' + r.url + ')' : '')).join(' | ');
        }
        statusEl.textContent = msg;
        if (job.status === 'queued' || job.status === 'running') {
          setTimeout(() => pollJob(jobId), 2500);
        }
      }
      document.querySelectorAll('.prefill-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const channel = btn.dataset.channel;
          const mode = btn.dataset.mode;
          btn.disabled = true;
          statusEl.textContent = 'Queueing ' + channel + ' (' + mode + ') for ' + itemId + '...';
          try {
            const res = await fetch('/api/publish-jobs', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ itemIds: [itemId], channel, mode })
            });
            const data = await res.json();
            if (!res.ok) {
              statusEl.textContent = 'Error: ' + (data.error || 'Failed to queue');
            } else if (data.job) {
              await pollJob(data.job.id);
            }
          } finally {
            btn.disabled = false;
          }
        });
      });
    })();
  </script>
</body>
</html>`;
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

      if (req.method === 'GET' && urlPath === '/analytics') {
        if (!this._requireAdmin(res, user)) return;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(this._renderAnalyticsPage());
        return;
      }

      if (req.method === 'GET' && urlPath.startsWith('/device/')) {
        const id = decodeURIComponent(urlPath.slice('/device/'.length));
        const item = this.store.read().items.find(i => i.id === id);
        if (!item) {
          res.writeHead(404);
          res.end('Device not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(this._renderDevicePage(item, user));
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
        this.scheduler.policy = loadMarketPolicy(this.projectRoot);
        this._sendJson(res, 200, { items: this.scheduler.evaluateAll(db.items) });
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/portfolio-mix') {
        const db = this.store.read();
        const policy = loadMarketPolicy(this.projectRoot);
        const mix = this.portfolioAdvisor.recommendMix(db.items, {
          policy,
          marketSnapshots: this.ledger.readMarketSnapshots(),
        });
        this._sendJson(res, 200, mix);
        return;
      }

      if (req.method === 'GET' && urlPath === '/api/publish-jobs') {
        this._sendJson(res, 200, { jobs: this.queue.listJobs() });
        return;
      }

      // --- Authenticated Upload API (Admin or Contributor) ---
      if (req.method === 'POST' && urlPath === '/api/upload') {
        const body = await this._readJsonBody(req, 25 * 1024 * 1024);
        const title = String(body.title || '').trim();
        const rawCategory = String(body.category || 'Other').trim();
        const condition = ['new', 'like_new', 'good', 'fair'].includes(body.condition) ? body.condition : 'good';
        const price = Number(body.price) > 0 ? Number(body.price) : null;
        const notes = String(body.notes || '').trim();
        const files = Array.isArray(body.files) ? body.files : [];

        if (!title) {
          this._sendJson(res, 400, { error: 'Item title is required.' });
          return;
        }
        if (files.length === 0) {
          this._sendJson(res, 400, { error: 'At least one photo is required.' });
          return;
        }

        const safeCategory = rawCategory.replace(/[^a-zA-Z0-9_-]/g, '') || 'Other';
        if (safeCategory.toLowerCase() === 'intake') {
          this._sendJson(res, 400, { error: 'Cannot upload directly into Intake category.' });
          return;
        }
        const safeSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item';
        const folderName = `${safeSlug}-${Date.now().toString(36).slice(-4)}`;
        const targetDir = resolve(this.projectRoot, 'Sales', safeCategory, folderName);
        mkdirSync(targetDir, { recursive: true });

        const savedRelPaths = [];
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          const origName = basename(String(f.name || `photo-${i + 1}.jpg`)).replace(/[^a-zA-Z0-9._-]/g, '_');
          const b64 = String(f.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
          if (!b64) continue;
          const buf = Buffer.from(b64, 'base64');
          const outPath = resolve(targetDir, origName);
          writeFileSync(outPath, buf);
          savedRelPaths.push(`Sales/${safeCategory}/${folderName}/${origName}`);
        }

        if (savedRelPaths.length === 0) {
          this._sendJson(res, 400, { error: 'No valid image payloads were provided.' });
          return;
        }

        const itemId = `${safeCategory.toLowerCase()}-${folderName}`;
        const savedItem = this.store.upsertItem({
          id: itemId,
          title,
          category: safeCategory,
          condition,
          status: price ? 'active' : 'draft',
          uploaded_by: user.username,
          pricing: {
            active_price: price,
            fair_market: price,
            currency: 'CAD',
          },
          location: {
            public_region: { city: 'Milton', region: 'ON', postal_area: 'L9T area' },
          },
          specs: notes ? { notes } : {},
          media: {
            primary_image: savedRelPaths[0],
            gallery: savedRelPaths,
          },
        });

        this.store.ensureAllTokensAndChannels();
        const refreshed = this.store.read().items.find(i => i.id === savedItem.id) || savedItem;
        if (refreshed.status === 'active') {
          this.generator.writeItemPage(refreshed);
        }
        this.generator.writeAdminDashboard(this.store.read().items);

        this._sendJson(res, 201, { status: 'ok', item: refreshed });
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
        if (mode !== 'draft') {
          const summary = this.store.getListedSummary();
          const allItems = this.store.read().items;
          const addedValue = itemIds.reduce((sum, id) => {
            const it = allItems.find(x => x.id === id);
            if (!it) return sum;
            const alreadyListed = Object.values(it.channels || {}).some(c => c && c.status === 'listed');
            return alreadyListed ? sum : sum + (it.pricing?.active_price || it.pricing?.fair_market || 0);
          }, 0);
          if (summary.listedValue + addedValue > summary.limitCad) {
            this._sendJson(res, 400, {
              error: `Absolute posting limit ($${summary.limitCad} CAD) exceeded: currently $${summary.listedValue} CAD listed + $${addedValue} CAD = $${summary.listedValue + addedValue} CAD.`,
              listedSummary: summary,
            });
            return;
          }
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
          if (r.itemId && r.channel && (r.status === 'draft_saved' || r.status === 'listed' || r.status === 'live')) {
            this.store.updateChannelState(r.itemId, r.channel, {
              status: r.status === 'live' ? 'listed' : r.status,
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
        this.scheduler.policy = loadMarketPolicy(this.projectRoot);
        const result = this.scheduler.applyUpdates(this.store, {
          repostedIds: Array.isArray(body.repostedIds) ? body.repostedIds : [],
        });
        this._sendJson(res, 200, {
          ...result,
          items: this.scheduler.evaluateAll(this.store.read().items),
        });
        return;
      }

      if (req.method === 'POST' && urlPath === '/api/episodes/snapshot') {
        if (!this._requireAdmin(res, user)) return;
        const body = await this._readJsonBody(req);
        const itemId = String(body.item_id || '').trim();
        const channel = String(body.channel || '').trim();
        if (!itemId || !channel) {
          this._sendJson(res, 400, { error: 'item_id and channel are required' });
          return;
        }
        const item = (this.store.read().items || []).find(i => i.id === itemId);
        if (!item) {
          this._sendJson(res, 404, { error: `Item not found: ${itemId}` });
          return;
        }
        const chInfo = item.channels?.[channel] || {};
        let metrics = {
          views: body.views ?? null,
          saves: body.saves ?? null,
          inquiries: body.inquiries ?? null,
          captured_by: 'manual',
        };
        if (body.mode === 'browser' && chInfo.url) {
          const scraped = await this.poster.captureListingMetrics(channel, chInfo.url);
          if (scraped.status === 'ok') {
            metrics = {
              views: scraped.views ?? metrics.views,
              saves: scraped.saves ?? metrics.saves,
              inquiries: scraped.inquiries ?? metrics.inquiries,
              captured_by: 'assisted',
            };
          }
        }
        const nowIso = new Date().toISOString();
        const episodeId = `ep_snap_${nowIso.slice(0, 10).replace(/-/g, '')}_${itemId}_${channel}_${Date.now()}`;
        const policy = loadMarketPolicy(this.projectRoot);
        const episode = this.ledger.recordEpisode({
          episode_id: episodeId,
          item_id: itemId,
          channel,
          external_id: chInfo.listing_id || null,
          external_url: chInfo.url || null,
          action_type: body.action_type || 'initial',
          list_price: body.list_price ?? item.pricing?.active_price ?? item.pricing?.fair_market ?? null,
          currency: item.pricing?.currency || policy.locale.currency,
          anchor_price: item.pricing?.optimistic_anchor ?? null,
          location_label: policy.locale.location_label,
          reach: {
            groups_posted: Array.isArray(body.groups_posted) ? body.groups_posted : [],
          },
          posted_at: chInfo.posted_at || nowIso,
          ended_at: body.end_reason && body.end_reason !== 'active' ? nowIso : null,
          snapshot_at_end: {
            ...metrics,
            search_rank_note: body.search_rank_note || null,
          },
          outcome: {
            end_reason: body.end_reason || 'active',
            sold_price: body.sold_price ?? null,
            days_live: chInfo.posted_at ? Math.max(0, Math.floor((Date.now() - new Date(chInfo.posted_at).getTime()) / 86400000)) : null,
          },
        });
        this._sendJson(res, 200, { status: 'ok', episode });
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
