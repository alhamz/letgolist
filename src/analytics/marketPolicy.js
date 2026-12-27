/**
 * letgolist - Market Policy Loader
 * Reads config/market_policy.json with safe defaults so exposure caps,
 * category caps, channel policies, and seasonality profiles stay config-driven.
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

export const DEFAULT_MARKET_POLICY = {
  schema_version: '1.0',
  locale: {
    region: 'halton-gta-on',
    location_label: 'Milton, ON (L9T)',
    currency: 'CAD',
  },
  exposure_cap: {
    mode: 'opsec_capped',
    max_live_value: 600,
    warning_threshold: 500,
    scope: 'cross_channel',
    currency: 'CAD',
    category_caps: {},
  },
  scoring_weights: {
    seasonality: 0.25,
    demand_saturation: 0.20,
    capital_efficiency: 0.20,
    depreciation_pressure: 0.15,
    channel_readiness: 0.10,
    bundle_synergy: 0.10,
  },
  channel_policies: {},
  category_profiles: {
    default: {
      base_cycle_days: 14,
      depreciation_rate: 'medium',
      peak_months: [],
    },
  },
};

export function loadMarketPolicy(projectRoot = resolve('.')) {
  const policyPath = resolve(projectRoot, 'config', 'market_policy.json');
  if (!existsSync(policyPath)) {
    return structuredClone(DEFAULT_MARKET_POLICY);
  }
  const raw = JSON.parse(readFileSync(policyPath, 'utf8'));
  return {
    ...DEFAULT_MARKET_POLICY,
    ...raw,
    locale: { ...DEFAULT_MARKET_POLICY.locale, ...(raw.locale || {}) },
    exposure_cap: {
      ...DEFAULT_MARKET_POLICY.exposure_cap,
      ...(raw.exposure_cap || {}),
      category_caps: { ...(raw.exposure_cap?.category_caps || {}) },
    },
    scoring_weights: {
      ...DEFAULT_MARKET_POLICY.scoring_weights,
      ...(raw.scoring_weights || {}),
    },
    channel_policies: { ...(raw.channel_policies || {}) },
    category_profiles: {
      ...DEFAULT_MARKET_POLICY.category_profiles,
      ...(raw.category_profiles || {}),
    },
  };
}
