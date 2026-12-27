import test from 'node:test';
import assert from 'node:assert/strict';
import { PortfolioAdvisor, computeCycleTermDays } from '../src/analytics/portfolioAdvisor.js';
import { RotationScheduler } from '../src/analytics/rotationScheduler.js';

const basePolicy = {
  exposure_cap: {
    mode: 'opsec_capped',
    max_live_value: 600,
    warning_threshold: 500,
    currency: 'CAD',
    category_caps: { Tablets: 300 },
  },
  scoring_weights: {
    seasonality: 0.25,
    demand_saturation: 0.20,
    capital_efficiency: 0.20,
    depreciation_pressure: 0.15,
    channel_readiness: 0.10,
    bundle_synergy: 0.10,
  },
  channel_policies: {
    facebook: { rotation_strategy: 'delete_and_repost', min_repost_interval_days: 7, default_cycle_days: 14, automation_mode: 'assisted' },
    kijiji: { rotation_strategy: 'delete_and_repost', min_repost_interval_days: 7, default_cycle_days: 14, automation_mode: 'assisted' },
    ebay: { rotation_strategy: 'price_drop_in_place', min_repost_interval_days: 30, default_cycle_days: 30, automation_mode: 'assisted' },
  },
  category_profiles: {
    default: { base_cycle_days: 14, depreciation_rate: 'medium', peak_months: [] },
    Tablets: { base_cycle_days: 14, depreciation_rate: 'high', peak_months: [8, 9, 11, 12] },
    'Fitness & Sports': { base_cycle_days: 14, depreciation_rate: 'low', peak_months: [1, 2, 12] },
  },
};

test('computeCycleTermDays extends peak holiday items and tightens off-peak depreciating tech', () => {
  const ipad = { id: 'ipad-1', category: 'Tablets' };
  const dec = new Date('2026-12-26T12:00:00Z');
  const mar = new Date('2027-03-15T12:00:00Z');

  assert.equal(computeCycleTermDays(ipad, basePolicy, dec), 21);
  assert.equal(computeCycleTermDays(ipad, basePolicy, mar), 11);
});

test('PortfolioAdvisor.recommendMix enforces total cap and category_caps with skip reasons', () => {
  const advisor = new PortfolioAdvisor();
  const items = [
    { id: 'ipad-a', title: 'iPad A', status: 'active', category: 'Tablets', pricing: { active_price: 200 }, related_items: ['case-a'], channels: {} },
    { id: 'ipad-b', title: 'iPad B', status: 'active', category: 'Tablets', pricing: { active_price: 200 }, channels: {} },
    { id: 'case-a', title: 'Case A', status: 'active', category: 'Peripherals', pricing: { active_price: 30 }, related_items: ['ipad-a'], channels: {} },
    { id: 'live-1', title: 'Already Live', status: 'active', category: 'Networking', pricing: { active_price: 100 }, channels: { kijiji: { status: 'listed' } } },
  ];

  const mix = advisor.recommendMix(items, {
    policy: basePolicy,
    now: new Date('2026-12-26T12:00:00Z'),
  });

  assert.equal(mix.listedValue, 100);
  const selectedIds = mix.selected.map(s => s.id);
  assert.ok(selectedIds.includes('ipad-a'));
  assert.ok(selectedIds.includes('case-a'));
  assert.ok(!selectedIds.includes('ipad-b'));

  const deferredIpadB = mix.deferred.find(d => d.id === 'ipad-b');
  assert.equal(deferredIpadB.skip_reason, 'exceeds_category_cap');
});

test('PortfolioAdvisor increases data_confidence when market snapshots are supplied', () => {
  const advisor = new PortfolioAdvisor();
  const item = { id: 'bench', title: 'Bench', status: 'active', category: 'Fitness & Sports', pricing: { active_price: 95 }, channels: {} };

  const withoutSnap = advisor.scoreItem(item, { policy: basePolicy, allItems: [item], now: new Date('2026-12-26T12:00:00Z') });
  assert.equal(withoutSnap.data_confidence, 'low');

  const withSnap = advisor.scoreItem(item, {
    policy: basePolicy,
    allItems: [item],
    marketSnapshots: [
      {
        category: 'Fitness & Sports',
        captured_at: '2026-12-26T10:00:00Z',
        signals: { seasonality_index: 1.3, comp_active_count: 15, trend_index: 80 },
      },
    ],
    now: new Date('2026-12-26T12:00:00Z'),
  });
  assert.equal(withSnap.data_confidence, 'high');
  assert.ok(withSnap.total_score > withoutSnap.total_score);
});

test('RotationScheduler emits per-channel recommended actions from market policy', () => {
  const scheduler = new RotationScheduler({ policy: basePolicy });
  const item = {
    id: 'ipad-9',
    title: 'iPad 9th Gen',
    category: 'Tablets',
    status: 'active',
    pricing: { optimistic_anchor: 300, fair_market: 280, fast_liquidation: 240, active_price: 300 },
    channels: {
      kijiji: { status: 'listed', posted_at: '2026-12-10T00:00:00Z' },
      ebay: { status: 'listed', posted_at: '2026-12-10T00:00:00Z' },
    },
  };

  const res = scheduler.evaluate(item, new Date('2026-12-26T00:00:00Z'));
  assert.equal(res.cycleTermDays, 21); // December peak hold for Tablets
  assert.equal(res.repostDue, false); // 16 days < 21-day peak cycle
  const kj = res.channelActions.find(a => a.channel === 'kijiji');
  const eb = res.channelActions.find(a => a.channel === 'ebay');
  assert.equal(kj.recommendedAction, 'price_drop_repost'); // 16 >= 7 min interval
  assert.equal(eb.recommendedAction, 'price_drop_in_place');
});
