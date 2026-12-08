import test from 'node:test';
import assert from 'node:assert/strict';
import { ChannelAdvisor } from '../src/analytics/channelAdvisor.js';
import { AssistedPoster } from '../src/automation/assistedPoster.js';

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
