import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadMarketPolicy } from '../src/analytics/marketPolicy.js';
import { EpisodeLedger } from '../src/analytics/episodeLedger.js';
import { InventoryStore } from '../src/model/schema.js';

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'letgo-phase-a-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('loadMarketPolicy returns defaults matching legacy 600/500 CAD cap when file missing', () => {
  withTempDir(dir => {
    const policy = loadMarketPolicy(dir);
    assert.equal(policy.exposure_cap.mode, 'opsec_capped');
    assert.equal(policy.exposure_cap.max_live_value, 600);
    assert.equal(policy.exposure_cap.warning_threshold, 500);
    assert.deepEqual(policy.exposure_cap.category_caps, {});
  });
});

test('InventoryStore.getListedSummary supports uncapped_pool mode via market_policy.json', () => {
  withTempDir(dir => {
    mkdirSync(join(dir, 'config'), { recursive: true });
    mkdirSync(join(dir, 'data'), { recursive: true });
    writeFileSync(
      join(dir, 'config', 'market_policy.json'),
      JSON.stringify({
        exposure_cap: {
          mode: 'uncapped_pool',
          max_live_value: null,
          warning_threshold: null,
          scope: 'cross_channel',
          currency: 'CAD',
        },
      })
    );
    writeFileSync(
      join(dir, 'data', 'inventory.json'),
      JSON.stringify({
        schema_version: '1.0',
        items: [
          {
            id: 'item-1',
            status: 'active',
            pricing: { active_price: 900 },
            channels: { kijiji: { status: 'listed' } },
          },
        ],
      })
    );
    const store = new InventoryStore({ projectRoot: dir });
    const summary = store.getListedSummary();
    assert.equal(summary.listedCount, 1);
    assert.equal(summary.listedValue, 900);
    assert.equal(summary.limitCad, null);
    assert.equal(summary.warningActive, false);
    assert.equal(summary.limitReached, false);
    assert.equal(summary.mode, 'uncapped_pool');
  });
});

test('EpisodeLedger appends and validates listing episodes and market snapshots', () => {
  withTempDir(dir => {
    const ledger = new EpisodeLedger({ projectRoot: dir });

    ledger.recordEpisode({
      episode_id: 'ep_test_01',
      item_id: 'fitness-bench',
      channel: 'kijiji',
      list_price: 95,
      action_type: 'initial',
      reach: { groups_posted: ['Milton Buy & Sell'] },
    });

    const active = ledger.getActiveEpisodes();
    assert.equal(active.length, 1);
    assert.equal(active[0].reach.group_count, 1);
    assert.equal(active[0].outcome.end_reason, 'active');

    assert.throws(
      () =>
        ledger.recordEpisode({
          episode_id: 'ep_bad',
          item_id: 'fitness-bench',
          channel: 'kijiji',
          action_type: 'invalid_action',
        }),
      /Invalid action_type/
    );

    ledger.recordMarketSnapshot({
      market_context_id: 'mkt_test_01',
      category: 'Fitness & Sports',
      signals: { seasonality_index: 1.25 },
    });
    const snaps = ledger.readMarketSnapshots();
    assert.equal(snaps.length, 1);
    assert.equal(snaps[0].signals.seasonality_index, 1.25);
  });
});
