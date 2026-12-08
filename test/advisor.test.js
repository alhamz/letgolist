import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelAdvisor } from '../src/analytics/channelAdvisor.js';
import { AssistedPoster } from '../src/automation/assistedPoster.js';
import { RotationScheduler } from '../src/analytics/rotationScheduler.js';
import { InventoryStore } from '../src/model/schema.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test('ChannelAdvisor ranks local pickup over eBay for heavy Fitness items', () => {
  const advisor = new ChannelAdvisor();
  const rec = advisor.recommend({
    id: 'fitness-weights',
    title: 'York Barbell Weight Plates',
    category: 'Fitness & Sports',
    pricing: { active_price: 100 },
    specs: { weight_kg: 55 },
    location: { public_region: { city: 'Milton', region: 'ON', postal_area: 'L9T area' } },
  });

  assert.equal(rec.primary_channel, 'facebook');
  const ebay = rec.recommendations.find(r => r.channel === 'ebay');
  assert.ok(ebay.score < 50, 'eBay should score low for heavy weights');
  assert.ok(rec.up_and_coming_apps.some(a => a.app === 'Karrot'));
});

test('ChannelAdvisor recommends eBay as strong secondary for lightweight laptops', () => {
  const advisor = new ChannelAdvisor();
  const rec = advisor.recommend({
    id: 'latitutde-5',
    title: 'Dell Latitude 5420 Laptop',
    category: 'Laptops',
    pricing: { active_price: 380 },
    specs: { weight_kg: 2.1 },
    location: { public_region: { city: 'Milton', region: 'ON', postal_area: 'L9T area' } },
  });

  const ebay = rec.recommendations.find(r => r.channel === 'ebay');
  assert.ok(ebay.score >= 80, 'eBay should score high for shippable high-value laptop');
  assert.ok(rec.up_and_coming_apps.some(a => a.app.includes('RedFlagDeals')));
});

test('AssistedPoster builds valid eBay payload without throwing', () => {
  const poster = new AssistedPoster();
  const payload = poster.buildPostingPayload({
    id: 'latitutde-5',
    public_token: 'abc123token',
    title: 'Dell Latitude 5420',
    condition: 'good',
    pricing: { active_price: 380 },
    media: { gallery: [] },
  }, 'ebay');

  assert.equal(payload.channel, 'ebay');
  assert.equal(payload.price, '380');
  assert.ok(payload.showcaseUrl.endsWith('/l/abc123token.html'));
});

test('AssistedPoster postBatch handles empty item list cleanly', async () => {
  const poster = new AssistedPoster();
  const res = await poster.postBatch([], 'facebook', { mode: 'draft' });
  assert.equal(res.status, 'empty');
  assert.equal(res.total, 0);
  assert.equal(res.saved, 0);
});

test('RotationScheduler rotates High->Mid (W1-2), flags Day 14 repost, and Mid->Low (W3-4)', () => {
  const scheduler = new RotationScheduler();
  const baseDate = new Date('2026-12-01T12:00:00Z');
  const item = {
    id: 'fitness-bench',
    title: 'MAGICFIT Bench',
    status: 'active',
    pricing: { optimistic_anchor: 95, fair_market: 75, fast_liquidation: 55, active_price: 95 },
    channels: { facebook: { status: 'listed', posted_at: baseDate.toISOString() } },
  };

  const day1 = scheduler.evaluate(item, new Date('2026-12-02T12:00:00Z'));
  assert.equal(day1.phase, 'W1_HIGH');
  assert.equal(day1.recommendedPrice, 95);
  assert.equal(day1.repostDue, false);

  const day8 = scheduler.evaluate(item, new Date('2026-12-09T12:00:00Z'));
  assert.equal(day8.phase, 'W2_MID');
  assert.equal(day8.recommendedPrice, 75);
  assert.equal(day8.priceActionDue, true);
  assert.equal(day8.repostDue, false);

  const day14 = scheduler.evaluate(item, new Date('2026-12-15T12:00:00Z'));
  assert.equal(day14.phase, 'W3_MID');
  assert.equal(day14.repostDue, true);

  const day22 = scheduler.evaluate(item, new Date('2026-12-23T12:00:00Z'));
  assert.equal(day22.phase, 'W4_LOW');
  assert.equal(day22.recommendedPrice, 55);
  assert.equal(day22.repostDue, true);
});

test('InventoryStore.getListedSummary flags >$500 warning and $600 cap', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lgl-cap-'));
  try {
    const store = new InventoryStore({ projectRoot: dir });
    store.upsertItem({
      id: 'item-1',
      title: 'Item 1',
      status: 'active',
      pricing: { active_price: 550, currency: 'CAD' },
    });
    store.updateChannelState('item-1', 'kijiji', { status: 'listed', url: 'https://kijiji.ca/v-1' });
    const s1 = store.getListedSummary();
    assert.equal(s1.listedValue, 550);
    assert.equal(s1.warningActive, true);
    assert.equal(s1.limitReached, false);

    store.upsertItem({
      id: 'item-2',
      title: 'Item 2',
      status: 'active',
      pricing: { active_price: 50, currency: 'CAD' },
    });
    store.updateChannelState('item-2', 'facebook', { status: 'listed', url: 'https://fb.com/1' });
    const s2 = store.getListedSummary();
    assert.equal(s2.listedValue, 600);
    assert.equal(s2.limitReached, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
