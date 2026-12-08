/**
 * letgolist - Lightweight OIDC-Ready Auth & Invite-Only RBAC Manager
 * Zero external dependencies: uses Node crypto.scryptSync + HMAC-SHA256 cookies
 * and Bearer worker/API tokens. Supports Admin bootstrap, invite-only
 * contributors, and future upstream OIDC/auth_request header delegation.
 */

import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHmac,
  createHash,
} from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const COOKIE_NAME = 'letgolist_session';
const DEFAULT_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const INVITE_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export class AuthManager {
  constructor(options = {}) {
    this.projectRoot = options.projectRoot || resolve('.');
    this.usersPath = options.usersPath || resolve(this.projectRoot, 'data', 'users.json');
    this.secretPath = options.secretPath || resolve(this.projectRoot, 'data', 'auth_secret');
    this.ttlSeconds = options.ttlSeconds || DEFAULT_TTL_SECONDS;
    this._envSecret = options.secret || process.env.LETGO_AUTH_SECRET || null;
  }

  _ensureDir(filePath) {
    const dir = dirname(filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }

  _getSecret() {
    if (this._envSecret) return this._envSecret;
    if (existsSync(this.secretPath)) {
      const val = readFileSync(this.secretPath, 'utf8').trim();
      if (val) return val;
    }
    this._ensureDir(this.secretPath);
    const generated = randomBytes(32).toString('hex');
    writeFileSync(this.secretPath, `${generated}\n`, { mode: 0o600 });
    try { chmodSync(this.secretPath, 0o600); } catch {}
    return generated;
  }

  _readDb() {
    if (!existsSync(this.usersPath)) {
      return { version: 1, users: [], invites: [] };
    }
    try {
      const parsed = JSON.parse(readFileSync(this.usersPath, 'utf8'));
      return {
        version: parsed.version || 1,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        invites: Array.isArray(parsed.invites) ? parsed.invites : [],
      };
    } catch {
      return { version: 1, users: [], invites: [] };
    }
  }

  _writeDb(db) {
    this._ensureDir(this.usersPath);
    writeFileSync(this.usersPath, JSON.stringify(db, null, 2), { mode: 0o600 });
    try { chmodSync(this.usersPath, 0o600); } catch {}
  }

  _hashPassword(password) {
    if (!password || String(password).length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(String(password), salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  }

  _verifyPassword(password, storedHash) {
    if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    const derived = scryptSync(String(password), salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  }

  _hashToken(rawToken) {
    return createHash('sha256').update(String(rawToken)).digest('hex');
  }

  _normalizeUsername(username) {
    const clean = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(clean)) {
      throw new Error('Username must be 3-32 characters (a-z, 0-9, ., _, -).');
    }
    return clean;
  }

  hasUsers() {
    return this._readDb().users.length > 0;
  }

  listUsers() {
    return this._readDb().users.map(u => ({
      id: u.id,
      username: u.username,
      display_name: u.display_name,
      role: u.role,
      has_worker_token: Boolean(u.worker_token_hash),
      created_at: u.created_at,
      last_login_at: u.last_login_at || null,
    }));
  }

  listInvites() {
    const now = Date.now();
    return this._readDb().invites.map(inv => ({
      id: inv.id,
      role: inv.role,
      label: inv.label,
      created_by: inv.created_by,
      created_at: inv.created_at,
      expires_at: inv.expires_at,
      used_by: inv.used_by || null,
      used_at: inv.used_at || null,
      active: !inv.used_at && Date.parse(inv.expires_at) > now,
    }));
  }

  bootstrapAdmin({ username, password, displayName }) {
    const db = this._readDb();
    if (db.users.length > 0) {
      throw new Error('Admin already initialized. Use login or an invite token.');
    }
    const cleanUser = this._normalizeUsername(username);
    const user = {
      id: `usr_${randomBytes(6).toString('hex')}`,
      username: cleanUser,
      display_name: (displayName || cleanUser).trim(),
      role: 'admin',
      password_hash: this._hashPassword(password),
      worker_token_hash: null,
      created_at: new Date().toISOString(),
      last_login_at: null,
    };
    db.users.push(user);
    this._writeDb(db);
    return { id: user.id, username: user.username, display_name: user.display_name, role: user.role };
  }

  createInvite({ role = 'contributor', label = '', createdBy = 'admin', ttlSeconds = INVITE_TTL_SECONDS } = {}) {
    if (!['admin', 'contributor'].includes(role)) {
      throw new Error('Role must be "admin" or "contributor".');
    }
    const db = this._readDb();
    const rawToken = randomBytes(24).toString('base64url');
    const now = Date.now();
    const invite = {
      id: `inv_${randomBytes(4).toString('hex')}`,
      token_hash: this._hashToken(rawToken),
      role,
      label: String(label || '').trim(),
      created_by: createdBy,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + ttlSeconds * 1000).toISOString(),
      used_by: null,
      used_at: null,
    };
    db.invites.push(invite);
    this._writeDb(db);
    return {
      id: invite.id,
      token: rawToken,
      role: invite.role,
      label: invite.label,
      expires_at: invite.expires_at,
    };
  }

  acceptInvite({ token, username, password, displayName }) {
    if (!token) throw new Error('Invite token is required.');
    const db = this._readDb();
    const tokenHash = this._hashToken(token);
    const invite = db.invites.find(i => i.token_hash === tokenHash);
    if (!invite) throw new Error('Invalid invite token.');
    if (invite.used_at) throw new Error('Invite token has already been used.');
    if (Date.parse(invite.expires_at) <= Date.now()) throw new Error('Invite token has expired.');

    const cleanUser = this._normalizeUsername(username);
    if (db.users.some(u => u.username === cleanUser)) {
      throw new Error(`Username "${cleanUser}" already exists.`);
    }

    const user = {
      id: `usr_${randomBytes(6).toString('hex')}`,
      username: cleanUser,
      display_name: (displayName || cleanUser).trim(),
      role: invite.role,
      password_hash: this._hashPassword(password),
      worker_token_hash: null,
      created_at: new Date().toISOString(),
      last_login_at: null,
    };
    invite.used_by = cleanUser;
    invite.used_at = new Date().toISOString();
    db.users.push(user);
    this._writeDb(db);

    return { id: user.id, username: user.username, display_name: user.display_name, role: user.role };
  }

  issueWorkerToken(username) {
    const db = this._readDb();
    const cleanUser = this._normalizeUsername(username);
    const user = db.users.find(u => u.username === cleanUser);
    if (!user) throw new Error(`User not found: ${cleanUser}`);
    if (user.role !== 'admin') throw new Error('Worker tokens can only be issued for admin users.');
    const rawToken = `lgl_wrk_${randomBytes(24).toString('base64url')}`;
    user.worker_token_hash = this._hashToken(rawToken);
    this._writeDb(db);
    return { username: user.username, token: rawToken };
  }

  login(username, password) {
    const db = this._readDb();
    const cleanUser = String(username || '').trim().toLowerCase();
    const user = db.users.find(u => u.username === cleanUser);
    if (!user || !this._verifyPassword(password, user.password_hash)) {
      return null;
    }
    user.last_login_at = new Date().toISOString();
    this._writeDb(db);
    const sessionToken = this.signSessionToken(user);
    return {
      user: {
        id: user.id,
        username: user.username,
        display_name: user.display_name,
        role: user.role,
      },
      token: sessionToken,
      cookie: this.buildSessionCookie(sessionToken),
    };
  }

  signSessionToken(user) {
    const payload = {
      sub: user.id,
      username: user.username,
      display_name: user.display_name,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + this.ttlSeconds,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = createHmac('sha256', this._getSecret()).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  verifySessionToken(token) {
    if (!token || !String(token).includes('.')) return null;
    const [payloadB64, sig] = String(token).split('.');
    if (!payloadB64 || !sig) return null;
    const expectedSig = createHmac('sha256', this._getSecret()).update(payloadB64).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
      return {
        id: payload.sub,
        username: payload.username,
        display_name: payload.display_name || payload.username,
        role: payload.role,
      };
    } catch {
      return null;
    }
  }

  buildSessionCookie(token) {
    return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${this.ttlSeconds}`;
  }

  buildLogoutCookie() {
    return `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
  }

  parseCookies(req) {
    const header = req.headers?.cookie || '';
    const cookies = {};
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) cookies[k] = decodeURIComponent(v);
    }
    return cookies;
  }

  authenticateRequest(req) {
    // 1. Future central .AlHaLaN OIDC / Nginx auth_request delegation
    if (process.env.LETGO_TRUSTED_PROXY_AUTH === '1') {
      const proxyUser = req.headers?.['x-auth-user'];
      const proxyRole = req.headers?.['x-auth-role'] || 'contributor';
      if (proxyUser) {
        return {
          id: `sso_${proxyUser}`,
          username: String(proxyUser).toLowerCase(),
          display_name: String(proxyUser),
          role: proxyRole === 'admin' ? 'admin' : 'contributor',
          auth_via: 'trusted_proxy',
        };
      }
    }

    // 2. Authorization: Bearer <session-or-worker-token>
    const authHeader = req.headers?.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const bearer = authHeader.slice(7).trim();
      if (bearer.startsWith('lgl_wrk_')) {
        const hash = this._hashToken(bearer);
        const db = this._readDb();
        const user = db.users.find(u => u.worker_token_hash === hash);
        if (user) {
          return {
            id: user.id,
            username: user.username,
            display_name: user.display_name,
            role: user.role,
            auth_via: 'worker_token',
          };
        }
        return null;
      }
      const verified = this.verifySessionToken(bearer);
      if (verified) return { ...verified, auth_via: 'bearer_session' };
      return null;
    }

    // 3. HttpOnly session cookie
    const cookies = this.parseCookies(req);
    if (cookies[COOKIE_NAME]) {
      const verified = this.verifySessionToken(cookies[COOKIE_NAME]);
      if (verified) return { ...verified, auth_via: 'cookie' };
    }

    return null;
  }
}
