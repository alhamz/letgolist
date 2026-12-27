#!/usr/bin/env node
/**
 * letgolist - One-time idempotent backfill of currently live channel listings
 * into data/listing_episodes.jsonl without modifying data/inventory.json.
 */

import { resolve } from 'node:path';
import { InventoryStore } from '../src/model/schema.js';
import { EpisodeLedger } from '../src/analytics/episodeLedger.js';
import { loadMarketPolicy } from '../src/analytics/marketPolicy.js';

const projectRoot = resolve('.');
const store = new InventoryStore({ projectRoot });
const ledger = new EpisodeLedger({ projectRoot });
const policy = loadMarketPolicy(projectRoot);

const existingIds = new Set(ledger.readEpisodes().map(ep => ep.episode_id));
const items = store.read().items || [];

let created = 0;
let skipped = 0;

for (const item of items) {
  if (item.status !== 'active') continue;
  for (const [channel, info] of Object.entries(item.channels || {})) {
    if (!info || info.status !== 'listed') continue;

    const postedAt = info.posted_at || item.updated_at || item.created_at || new Date().toISOString();
    const dateStamp = postedAt.slice(0, 10).replace(/-/g, '');
    const episodeId = `ep_${dateStamp}_${item.id}_${channel}_01`;

    if (existingIds.has(episodeId)) {
      skipped++;
      continue;
    }

    const chPolicy = policy.channel_policies?.[channel];
    ledger.recordEpisode({
      episode_id: episodeId,
      item_id: item.id,
      channel,
      external_id: info.listing_id || null,
      external_url: info.url || null,
      action_type: 'initial',
      replaces_episode_id: null,
      list_price: item.pricing?.active_price ?? item.pricing?.fair_market ?? null,
      currency: item.pricing?.currency || policy.locale.currency,
      anchor_price: item.pricing?.optimistic_anchor ?? null,
      cycle_term_days: chPolicy?.default_cycle_days ?? null,
      location_label: policy.locale.location_label,
      reach: { groups_posted: [], group_count: 0, boosted: false },
      posted_at: postedAt,
      ended_at: null,
      snapshot_at_end: null,
      outcome: { end_reason: 'active', sold_price: null, days_live: null },
      backfilled: true,
    });

    existingIds.add(episodeId);
    created++;
  }
}

console.log(`Backfill complete: created=${created}, skipped=${skipped}, total=${ledger.readEpisodes().length}`);
