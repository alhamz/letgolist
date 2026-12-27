/**
 * letgolist - Append-Only Episode & Market Snapshot Ledger
 * Keeps historical listing attempts (data/listing_episodes.jsonl) and
 * point-in-time market conditions (data/market_snapshots.jsonl) immutable
 * so rotations/deletions never overwrite training data for future analytics.
 */

import { appendFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

export const VALID_ACTION_TYPES = new Set([
  'initial',
  'repost_same_price',
  'price_drop_in_place',
  'price_drop_repost',
]);

export const VALID_END_REASONS = new Set([
  'active',
  'sold',
  'rotated_out',
  'expired',
  'manual_delist',
]);

function readJsonl(filePath) {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  return raw
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => JSON.parse(line));
}

function appendJsonl(filePath, record) {
  const dir = dirname(filePath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  appendFileSync(filePath, `${JSON.stringify(record)}\n`, 'utf8');
  return record;
}

export class EpisodeLedger {
  constructor(options = {}) {
    this.projectRoot = options.projectRoot || resolve('.');
    this.episodesPath = options.episodesPath || resolve(this.projectRoot, 'data', 'listing_episodes.jsonl');
    this.snapshotsPath = options.snapshotsPath || resolve(this.projectRoot, 'data', 'market_snapshots.jsonl');
  }

  recordEpisode(episode) {
    if (!episode?.episode_id) throw new Error('episode_id is required');
    if (!episode?.item_id) throw new Error('item_id is required');
    if (!episode?.channel) throw new Error('channel is required');
    const actionType = episode.action_type || 'initial';
    if (!VALID_ACTION_TYPES.has(actionType)) {
      throw new Error(`Invalid action_type: ${actionType}`);
    }
    const endReason = episode.outcome?.end_reason || 'active';
    if (!VALID_END_REASONS.has(endReason)) {
      throw new Error(`Invalid end_reason: ${endReason}`);
    }

    const normalized = {
      schema_version: '1.0',
      episode_id: episode.episode_id,
      item_id: episode.item_id,
      channel: episode.channel,
      external_id: episode.external_id ?? null,
      external_url: episode.external_url ?? null,
      action_type: actionType,
      replaces_episode_id: episode.replaces_episode_id ?? null,
      list_price: episode.list_price ?? null,
      currency: episode.currency || 'CAD',
      anchor_price: episode.anchor_price ?? null,
      cycle_term_days: episode.cycle_term_days ?? null,
      location_label: episode.location_label ?? null,
      reach: {
        groups_posted: Array.isArray(episode.reach?.groups_posted) ? episode.reach.groups_posted : [],
        group_count: episode.reach?.group_count ?? (Array.isArray(episode.reach?.groups_posted) ? episode.reach.groups_posted.length : 0),
        boosted: Boolean(episode.reach?.boosted),
      },
      content_version: episode.content_version ?? null,
      market_context_id: episode.market_context_id ?? null,
      posted_at: episode.posted_at || new Date().toISOString(),
      ended_at: episode.ended_at ?? null,
      snapshot_at_end: episode.snapshot_at_end ?? null,
      outcome: {
        end_reason: endReason,
        sold_price: episode.outcome?.sold_price ?? null,
        days_live: episode.outcome?.days_live ?? null,
      },
      backfilled: Boolean(episode.backfilled),
    };

    return appendJsonl(this.episodesPath, normalized);
  }

  readEpisodes() {
    return readJsonl(this.episodesPath);
  }

  getActiveEpisodes() {
    const byId = new Map();
    for (const ep of this.readEpisodes()) {
      byId.set(ep.episode_id, ep);
    }
    return [...byId.values()].filter(ep => !ep.ended_at && ep.outcome?.end_reason === 'active');
  }

  recordMarketSnapshot(snapshot) {
    if (!snapshot?.market_context_id) throw new Error('market_context_id is required');
    if (!snapshot?.category) throw new Error('category is required');
    const normalized = {
      schema_version: '1.0',
      market_context_id: snapshot.market_context_id,
      captured_at: snapshot.captured_at || new Date().toISOString(),
      region: snapshot.region ?? null,
      category: snapshot.category,
      query_terms: Array.isArray(snapshot.query_terms) ? snapshot.query_terms : [],
      signals: { ...(snapshot.signals || {}) },
      source: snapshot.source || 'manual',
    };
    return appendJsonl(this.snapshotsPath, normalized);
  }

  readMarketSnapshots() {
    return readJsonl(this.snapshotsPath);
  }
}
