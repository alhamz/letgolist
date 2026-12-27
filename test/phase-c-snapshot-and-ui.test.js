import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractListingMetricsFromText } from '../src/automation/assistedPoster.js';
import { AdminServer } from '../src/server/adminServer.js';

async function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'letgo-phase-c-'));
  try {
    return await fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('extractListingMetricsFromText parses views, saves, watchers, and inquiries', () => {
  const parsed = extractListingMetricsFromText('Listed 3 days ago · 1,240 views · 18 saves · 4 messages');
  assert.equal(parsed.views, 1240);
  assert.equal(parsed.saves, 18);
  assert.equal(parsed.inquiries, 4);

  const empty = extractListingMetricsFromText('No metrics visible on login screen');
  assert.equal(empty.views, null);
  assert.equal(empty.saves, null);
  assert.equal(empty.inquiries, null);
});

test('AdminServer exposes /api/portfolio-mix, /api/episodes/snapshot, and updated /analytics', async () => {
  await withTempDir(async dir => {
    mkdirSync(join(dir, 'data'), { recursive: true });
    mkdirSync(join(dir, 'config'), { recursive: true });
    writeFileSync(
      join(dir, 'config', 'market_policy.json'),
      JSON.stringify({
        exposure_cap: { mode: 'opsec_capped', max_live_value: 500, warning_threshold: 400, currency: 'CAD', category_caps: {} },
      })
    );
    writeFileSync(
      join(dir, 'data', 'inventory.json'),
      JSON.stringify({
        schema_version: '1.0',
        items: [
          {
            id: 'bench-1',
            title: 'Adjustable Bench',
            category: 'Fitness & Sports',
            status: 'active',
            pricing: { active_price: 95, fair_market: 95, optimistic_anchor: 120, fast_liquidation: 75, currency: 'CAD' },
            channels: { kijiji: { status: 'listed', url: 'https://example.com/1', posted_at: '2026-12-10T00:00:00Z' } },
          },
          {
            id: 'ipad-1',
            title: 'iPad 9th Gen',
            category: 'Tablets',
            status: 'active',
            pricing: { active_price: 250, fair_market: 250, optimistic_anchor: 280, fast_liquidation: 220, currency: 'CAD' },
            channels: {},
          },
        ],
      })
    );

    const server = new AdminServer({ projectRoot: dir, port: 0, authRequired: false });
    const started = await server.start();
    try {
      const mixRes = await fetch(`${started.url}/api/portfolio-mix`);
      assert.equal(mixRes.status, 200);
      const mix = await mixRes.json();
      assert.equal(mix.listedValue, 95);
      assert.equal(mix.selected.length, 1);
      assert.equal(mix.selected[0].id, 'ipad-1');

      const snapRes = await fetch(`${started.url}/api/episodes/snapshot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: 'bench-1',
          channel: 'kijiji',
          views: 55,
          saves: 6,
          inquiries: 2,
          mode: 'manual',
        }),
      });
      assert.equal(snapRes.status, 200);
      const snapBody = await snapRes.json();
      assert.equal(snapBody.episode.snapshot_at_end.views, 55);
      assert.equal(snapBody.episode.snapshot_at_end.captured_by, 'manual');

      const htmlRes = await fetch(`${started.url}/analytics`);
      assert.equal(htmlRes.status, 200);
      const html = await htmlRes.text();
      assert.ok(html.includes('Portfolio Mix Queue'));
      assert.ok(html.includes('Log Snapshot'));
      assert.ok(html.includes('opsec_capped'));
    } finally {
      await server.stop();
    }
  });
});
