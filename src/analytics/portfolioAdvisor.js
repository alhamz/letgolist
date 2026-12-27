/**
 * letgolist - Pure Portfolio Mix & Dynamic Cycle Advisor
 * Zero network, browser, or filesystem dependencies.
 * Scores eligible active (unlisted) inventory items using config-driven
 * market policy and optional market snapshots, then selects the best mix
 * within the configured exposure cap and optional category caps.
 */

const DEPRECIATION_SCORES = {
  high: 85,
  medium: 50,
  low: 20,
};

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function isListed(item) {
  return Object.values(item.channels || {}).some(c => c && c.status === 'listed');
}

function getItemPrice(item) {
  return item.pricing?.active_price ?? item.pricing?.fair_market ?? 0;
}

export function computeCycleTermDays(item, policy, now = new Date()) {
  const month = (now instanceof Date ? now : new Date(now)).getUTCMonth() + 1;
  const profile = policy?.category_profiles?.[item.category] || policy?.category_profiles?.default || {};
  const base = Number(profile.base_cycle_days) || 14;
  const peakMonths = Array.isArray(profile.peak_months) ? profile.peak_months : [];
  const inPeak = peakMonths.includes(month);
  const dep = profile.depreciation_rate || 'medium';

  let days = base;
  if (inPeak) {
    // Hold price slightly longer during peak seasonal demand (e.g. holiday / Boxing Week)
    days += 7;
  } else if (dep === 'high') {
    // Tighten cycle on fast-depreciating tech outside peak months
    days = Math.max(7, days - 3);
  }
  return days;
}

export class PortfolioAdvisor {
  _latestSnapshotFor(category, marketSnapshots = []) {
    let latest = null;
    let latestMs = -Infinity;
    for (const snap of marketSnapshots) {
      if (snap?.category !== category) continue;
      const ms = new Date(snap.captured_at || 0).getTime();
      if (ms >= latestMs) {
        latest = snap;
        latestMs = ms;
      }
    }
    return latest;
  }

  scoreItem(item, { policy, allItems = [], marketSnapshots = [], now = new Date(), readyChannels = null } = {}) {
    const month = (now instanceof Date ? now : new Date(now)).getUTCMonth() + 1;
    const weights = policy?.scoring_weights || {};
    const profile = policy?.category_profiles?.[item.category] || policy?.category_profiles?.default || {};
    const cap = policy?.exposure_cap || {};
    const maxCap = cap.mode === 'uncapped_pool' || cap.max_live_value == null ? null : cap.max_live_value;
    const price = getItemPrice(item);

    const snapshot = this._latestSnapshotFor(item.category, marketSnapshots);
    const reasons = [];
    let signalsPresent = 0;

    // 1. Seasonality (0-100)
    const peakMonths = Array.isArray(profile.peak_months) ? profile.peak_months : [];
    let seasonality = peakMonths.includes(month) ? 85 : 45;
    if (peakMonths.includes(month)) {
      reasons.push(`Peak season month (${month}) for ${item.category}`);
    }
    if (typeof snapshot?.signals?.seasonality_index === 'number') {
      seasonality = clamp(snapshot.signals.seasonality_index * 60);
      signalsPresent++;
    }

    // 2. Local demand vs. saturation (0-100)
    let demandSaturation = 50;
    if (snapshot?.signals) {
      const hasSupply = typeof snapshot.signals.comp_active_count === 'number';
      const hasTrend = typeof snapshot.signals.trend_index === 'number';
      if (hasSupply) {
        // Fewer competing listings => higher score (saturated > 60 listings => lower score)
        demandSaturation = clamp(100 - snapshot.signals.comp_active_count * 1.2);
        signalsPresent++;
        reasons.push(`Local supply: ${snapshot.signals.comp_active_count} active comps`);
      }
      if (hasTrend) {
        demandSaturation = clamp(hasSupply ? (demandSaturation + snapshot.signals.trend_index) / 2 : snapshot.signals.trend_index);
        signalsPresent++;
      }
    }

    // 3. Capital efficiency (0-100)
    let capitalEfficiency = 60;
    if (maxCap && maxCap > 0) {
      const capShare = price / maxCap;
      capitalEfficiency = clamp(100 - capShare * 110);
      if (capShare > 0.35) {
        reasons.push(`Uses ${Math.round(capShare * 100)}% of $${maxCap} exposure cap`);
      }
    } else {
      reasons.push('Uncapped pool mode (no cap share penalty)');
    }

    // 4. Depreciation pressure (0-100)
    const depRate = profile.depreciation_rate || 'medium';
    const depreciationPressure = DEPRECIATION_SCORES[depRate] ?? 50;
    if (depRate === 'high') {
      reasons.push('High depreciation category (prioritize while window is open)');
    }

    // 5. Channel readiness (0-100)
    let channelReadiness = 50;
    if (Array.isArray(readyChannels)) {
      const hasDraftOrReady = readyChannels.length > 0;
      channelReadiness = hasDraftOrReady ? clamp(40 + readyChannels.length * 20) : 20;
      signalsPresent++;
    } else if (item.channels?.facebook?.status === 'draft_saved') {
      channelReadiness = 80;
      reasons.push('Facebook draft already staged');
    }

    // 6. Bundle synergy (0-100)
    const activeIds = new Set(allItems.filter(i => i.status === 'active').map(i => i.id));
    const activeRelatedCount = (item.related_items || []).filter(rid => activeIds.has(rid)).length;
    const bundleSynergy = activeRelatedCount > 0 ? clamp(55 + activeRelatedCount * 15) : 30;
    if (activeRelatedCount > 0) {
      reasons.push(`${activeRelatedCount} active related/bundle item(s)`);
    }

    const totalWeight =
      (weights.seasonality ?? 0.25) +
      (weights.demand_saturation ?? 0.20) +
      (weights.capital_efficiency ?? 0.20) +
      (weights.depreciation_pressure ?? 0.15) +
      (weights.channel_readiness ?? 0.10) +
      (weights.bundle_synergy ?? 0.10);

    const weightedSum =
      seasonality * (weights.seasonality ?? 0.25) +
      demandSaturation * (weights.demand_saturation ?? 0.20) +
      capitalEfficiency * (weights.capital_efficiency ?? 0.20) +
      depreciationPressure * (weights.depreciation_pressure ?? 0.15) +
      channelReadiness * (weights.channel_readiness ?? 0.10) +
      bundleSynergy * (weights.bundle_synergy ?? 0.10);

    const totalScore = totalWeight > 0 ? round1(weightedSum / totalWeight) : 0;
    const dataConfidence = signalsPresent >= 2 ? 'high' : signalsPresent === 1 ? 'medium' : 'low';
    const cycleTermDays = computeCycleTermDays(item, policy, now);

    return {
      id: item.id,
      title: item.title,
      category: item.category,
      price,
      total_score: totalScore,
      data_confidence: dataConfidence,
      cycle_term_days: cycleTermDays,
      scores: {
        seasonality: round1(seasonality),
        demand_saturation: round1(demandSaturation),
        capital_efficiency: round1(capitalEfficiency),
        depreciation_pressure: round1(depreciationPressure),
        channel_readiness: round1(channelReadiness),
        bundle_synergy: round1(bundleSynergy),
      },
      reasons,
    };
  }

  recommendMix(items = [], { policy, marketSnapshots = [], now = new Date(), readyChannels = null } = {}) {
    const cap = policy?.exposure_cap || {};
    const isUncapped = cap.mode === 'uncapped_pool' || cap.max_live_value == null;
    const maxCap = isUncapped ? null : Number(cap.max_live_value);
    const categoryCaps = cap.category_caps || {};

    const activeItems = items.filter(i => i.status === 'active');
    const currentlyListed = activeItems.filter(isListed);
    const candidates = activeItems.filter(i => !isListed(i));

    let listedValue = 0;
    const categoryListedValue = {};
    for (const item of currentlyListed) {
      const p = getItemPrice(item);
      listedValue += p;
      categoryListedValue[item.category] = (categoryListedValue[item.category] || 0) + p;
    }

    const scored = candidates
      .map(item => this.scoreItem(item, { policy, allItems: activeItems, marketSnapshots, now, readyChannels }))
      .sort((a, b) => b.total_score - a.total_score || a.price - b.price || a.id.localeCompare(b.id));

    const selected = [];
    const deferred = [];
    let runningTotal = listedValue;
    const runningByCategory = { ...categoryListedValue };

    for (const rec of scored) {
      const catCap = categoryCaps[rec.category];
      const catUsed = runningByCategory[rec.category] || 0;

      if (maxCap != null && runningTotal + rec.price > maxCap) {
        deferred.push({ ...rec, skip_reason: 'exceeds_total_cap' });
        continue;
      }
      if (catCap != null && catUsed + rec.price > catCap) {
        deferred.push({ ...rec, skip_reason: 'exceeds_category_cap' });
        continue;
      }

      runningTotal += rec.price;
      runningByCategory[rec.category] = catUsed + rec.price;
      selected.push(rec);
    }

    return {
      mode: cap.mode || 'opsec_capped',
      currency: cap.currency || 'CAD',
      cap: maxCap,
      listedValue,
      projectedValue: runningTotal,
      remainingBudget: maxCap == null ? null : Math.max(0, maxCap - runningTotal),
      selected,
      deferred,
    };
  }
}
