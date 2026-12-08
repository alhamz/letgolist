import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AuthManager } from '../src/auth/authManager.js';
import { AdminServer } from '../src/server/adminServer.js';

test('AuthManager - bootstrap, login, invite redemption, and worker token', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'lgl-auth-'));
  try {
    const auth = new AuthManager({ projectRoot: tempRoot });
    assert.strictEqual(auth.hasUsers(), false);

    const admin = auth.bootstrapAdmin({
      username: 'alhamz',
      password: 'strong-password-123',
      displayName: 'Ali',
    });
    assert.strictEqual(admin.role, 'admin');
    assert.strictEqual(auth.hasUsers(), true);

    assert.throws(() => {
      auth.bootstrapAdmin({ username: 'other', password: 'strong-password-123' });
    }, /already initialized/i);

    assert.strictEqual(auth.login('alhamz', 'wrong-password'), null);
    const login = auth.login('alhamz', 'strong-password-123');
    assert.ok(login);
    assert.strictEqual(login.user.username, 'alhamz');
    assert.ok(auth.verifySessionToken(login.token));
    assert.strictEqual(auth.verifySessionToken(`${login.token}tampered`), null);

    const inv = auth.createInvite({ role: 'contributor', label: 'Household' });
    const contrib = auth.acceptInvite({
      token: inv.token,
      username: 'helper1',
      password: 'contrib-password-123',
    });
    assert.strictEqual(contrib.role, 'contributor');

    assert.throws(() => {
      auth.acceptInvite({ token: inv.token, username: 'helper2', password: 'contrib-password-123' });
    }, /already been used/i);

    const worker = auth.issueWorkerToken('alhamz');
    assert.ok(worker.token.startsWith('lgl_wrk_'));
    const verifiedWorker = auth.authenticateRequest({
      headers: { authorization: `Bearer ${worker.token}` },
    });
    assert.strictEqual(verifiedWorker.username, 'alhamz');
    assert.strictEqual(verifiedWorker.role, 'admin');
    assert.strictEqual(verifiedWorker.auth_via, 'worker_token');
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('AdminServer - enforces login redirect, RBAC (admin vs contributor), and publish-jobs lifecycle', async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'lgl-rbac-'));
  const server = new AdminServer({ projectRoot: tempRoot, port: 0, authRequired: true });
  try {
    for (let i = 1; i <= 4; i++) {
      server.store.upsertItem({
        id: `item-${i}`,
        public_token: `tok00000000${i}`,
        title: `Test Item ${i}`,
        category: 'Electronics',
        condition: 'good',
        pricing: { active_price: 50 * i, currency: 'CAD' },
        status: 'active',
        media: { gallery: [] },
        specs: {},
      });
    }

    const { port } = await new Promise((resStart, rejStart) => {
      server.server = http.createServer((req, res) => server._handleRequest(req, res));
      server.server.on('error', rejStart);
      server.server.listen(0, '127.0.0.1', () => resStart(server.server.address()));
    });
    const base = `http://127.0.0.1:${port}`;

    // 1. Unauthenticated checks
    const rootAnon = await fetch(`${base}/`, { redirect: 'manual' });
    assert.strictEqual(rootAnon.status, 302);
    assert.strictEqual(rootAnon.headers.get('location'), '/login');

    const apiAnon = await fetch(`${base}/api/items`);
    assert.strictEqual(apiAnon.status, 401);

    // 2. Bootstrap Admin
    const bootRes = await fetch(`${base}/api/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin-password-123' }),
    });
    assert.strictEqual(bootRes.status, 201);
    const adminCookie = bootRes.headers.get('set-cookie').split(';')[0];

    // 3. Admin creates contributor invite & worker token
    const invRes = await fetch(`${base}/api/auth/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ role: 'contributor', label: 'Family' }),
    });
    assert.strictEqual(invRes.status, 201);
    const { invite } = await invRes.json();

    const wrkRes = await fetch(`${base}/api/auth/worker-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ username: 'admin' }),
    });
    assert.strictEqual(wrkRes.status, 201);
    const { token: workerToken } = await wrkRes.json();

    // 4. Contributor redeems invite and hits RBAC boundaries
    const acceptRes = await fetch(`${base}/api/auth/accept-invite`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: invite.token,
        username: 'contrib',
        password: 'contrib-password-123',
      }),
    });
    assert.strictEqual(acceptRes.status, 201);
    const contribCookie = acceptRes.headers.get('set-cookie').split(';')[0];

    const contribItems = await fetch(`${base}/api/items`, { headers: { Cookie: contribCookie } });
    assert.strictEqual(contribItems.status, 200);

    const contribSold = await fetch(`${base}/api/sold`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: contribCookie },
      body: JSON.stringify({ id: 'item-1' }),
    });
    assert.strictEqual(contribSold.status, 403);

    const contribQueue = await fetch(`${base}/api/publish-jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: contribCookie },
      body: JSON.stringify({ channel: 'facebook', mode: 'draft', limit: 3 }),
    });
    assert.strictEqual(contribQueue.status, 403);

    // 5. Admin queues 3 items for automated publish, worker claims and completes
    const qRes = await fetch(`${base}/api/publish-jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ channel: 'facebook', mode: 'draft', limit: 3 }),
    });
    assert.strictEqual(qRes.status, 201);
    const qData = await qRes.json();
    assert.strictEqual(qData.job.item_ids.length, 3);

    const claimRes = await fetch(`${base}/api/publish-jobs/claim`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${workerToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.strictEqual(claimRes.status, 200);
    const claimed = await claimRes.json();
    assert.strictEqual(claimed.job.id, qData.job.id);
    assert.strictEqual(claimed.items.length, 3);

    const compRes = await fetch(`${base}/api/publish-jobs/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${workerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: qData.job.id,
        status: 'completed',
        results: claimed.items.map(it => ({
          itemId: it.id,
          channel: 'facebook',
          status: 'draft_saved',
          url: `https://www.facebook.com/marketplace/item/${it.id}`,
        })),
      }),
    });
    assert.strictEqual(compRes.status, 200);
    const compData = await compRes.json();
    assert.strictEqual(compData.job.status, 'completed');

    const updatedDb = server.store.read();
    assert.strictEqual(updatedDb.items[0].channels.facebook.status, 'draft_saved');
    assert.strictEqual(updatedDb.items[2].channels.facebook.status, 'draft_saved');
    assert.strictEqual(updatedDb.items[3].channels.facebook.status, 'not_listed');

    // 6. Contributor uploads an item with photo via POST /api/upload
    const tinyPngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const uploadRes = await fetch(`${base}/api/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: contribCookie },
      body: JSON.stringify({
        title: 'Contributor Test Mouse',
        category: 'Peripherals',
        condition: 'like_new',
        price: 35,
        notes: 'Wireless Bluetooth',
        files: [{ name: 'mouse.png', dataBase64: `data:image/png;base64,${tinyPngB64}` }],
      }),
    });
    assert.strictEqual(uploadRes.status, 201);
    const upData = await uploadRes.json();
    assert.strictEqual(upData.item.uploaded_by, 'contrib');
    assert.strictEqual(upData.item.status, 'active');
    assert.strictEqual(upData.item.media.gallery.length, 1);

    // 7. Admin queues 3 items for Kijiji review
    const kijijiQRes = await fetch(`${base}/api/publish-jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ channel: 'kijiji', mode: 'review', limit: 3 }),
    });
    assert.strictEqual(kijijiQRes.status, 201);
    const kijijiQData = await kijijiQRes.json();
    assert.strictEqual(kijijiQData.job.channel, 'kijiji');
    assert.strictEqual(kijijiQData.job.mode, 'review');
    assert.strictEqual(kijijiQData.job.item_ids.length, 3);
  } finally {
    await server.stop();
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
