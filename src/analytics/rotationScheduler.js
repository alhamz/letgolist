/**
 * letgolist - 4-Week Price & Fresh-Repost Rotation Scheduler
 * Implements the 28-day liquidation cadence:
 *   - Weeks 1–2 (Days 0–13): High (optimistic_anchor) -> Mid (fair_market) at Day 7
 *   - Day 14 (2 weeks):       Fresh Repost / Rotate listing to top of feed
 *   - Weeks 3–4 (Days 14–27): Mid (fair_market) -> Low (fast_liquidation) at Day 21
 */

export class RotationScheduler {
  _getListedTimestamp(item) {
    const chDates = Object.values(item.channels || {})
      .filter(c => c && c.status === 'listed' && c.posted_at)
      .map(c => new Date(c.posted_at).getTime())
      .filter(t => Number.isFinite(t));

    if (chDates.length > 0) {
      return Math.min(...chDates);
    }
    const fallback = new Date(item.created_at || Date.now()).getTime();
    return Number.isFinite(fallback) ? fallback : Date.now();
  }

  evaluate(item, now = new Date()) {
    const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
    const listedMs = this._getListedTimestamp(item);
    const daysListed = Math.max(0, Math.floor((nowMs - listedMs) / (1000 * 60 * 60 * 24)));

    const high = item.pricing?.optimistic_anchor || item.pricing?.active_price || 0;
    const mid = item.pricing?.fair_market || item.pricing?.active_price || 0;
    const low = item.pricing?.fast_liquidation || mid;
    const currentPrice = item.pricing?.active_price || mid;

    let phase = 'W1_HIGH';
    let recommendedPrice = high;

    if (daysListed >= 21) {
      phase = 'W4_LOW';
      recommendedPrice = low;
    } else if (daysListed >= 14) {
      phase = 'W3_MID';
      recommendedPrice = mid;
    } else if (daysListed >= 7) {
      phase = 'W2_MID';
      recommendedPrice = mid;
    }

    const lastRepostMs = item.pricing?.last_reposted_at
      ? new Date(item.pricing.last_reposted_at).getTime()
      : listedMs;
    const daysSinceRepost = Math.max(0, Math.floor((nowMs - lastRepostMs) / (1000 * 60 * 60 * 24)));
    const repostDue = daysSinceRepost >= 14;

    const channelsListed = Object.entries(item.channels || {})
      .filter(([, v]) => v && v.status === 'listed')
      .map(([k]) => k);

    return {
      id: item.id,
      title: item.title,
      daysListed,
      daysSinceRepost,
      phase,
      currentPrice,
      recommendedPrice,
      priceActionDue: recommendedPrice !== currentPrice,
      repostDue,
      channelsListed,
    };
  }

  evaluateAll(items, now = new Date()) {
    const activeListed = items.filter(i => {
      if (i.status !== 'active') return false;
      return Object.values(i.channels || {}).some(c => c && c.status === 'listed');
    });

    return activeListed
      .map(item => this.evaluate(item, now))
      .sort((a, b) => {
        const scoreA = (a.repostDue ? 2 : 0) + (a.priceActionDue ? 1 : 0);
        const scoreB = (b.repostDue ? 2 : 0) + (b.priceActionDue ? 1 : 0);
        return scoreB - scoreA || b.daysListed - a.daysListed;
      });
  }

  applyUpdates(store, { now = new Date(), repostedIds = [] } = {}) {
    const db = store.read();
    const repostSet = new Set(repostedIds);
    const updatedPrices = [];
    const markedReposted = [];
    const nowIso = (now instanceof Date ? now : new Date(now)).toISOString();

    for (const item of db.items) {
      if (item.status !== 'active') continue;
      const isListed = Object.values(item.channels || {}).some(c => c && c.status === 'listed');
      if (!isListed && !repostSet.has(item.id)) continue;

      const evalRes = this.evaluate(item, now);
      let changed = false;

      if (evalRes.priceActionDue) {
        item.pricing.active_price = evalRes.recommendedPrice;
        updatedPrices.push({
          id: item.id,
          from: evalRes.currentPrice,
          to: evalRes.recommendedPrice,
          phase: evalRes.phase,
        });
        changed = true;
      }

      if (repostSet.has(item.id)) {
        item.pricing.last_reposted_at = nowIso;
        item.pricing.repost_count = (item.pricing.repost_count || 0) + 1;
        markedReposted.push(item.id);
        changed = true;
      }

      if (changed) {
        item.updated_at = nowIso;
        store.upsertItem(item);
      }
    }

    return { updatedPrices, markedReposted };
  }
}
