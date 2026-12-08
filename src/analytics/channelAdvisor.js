/**
 * letgolist - Local Channel & Community Intelligence Advisor
 * Recommends optimal selling channels, local buy/sell groups, and exposure
 * strategies based on item category, weight/shippability, price tier, and
 * Ontario (Milton / Halton / GTA) community & Reddit insights.
 */

const LOCAL_SAFETY_TIPS = [
  'Meet at a neutral public landmark in Milton, ON (L9T area) or the Halton Regional Police Milton Safe Exchange Zone.',
  'For Interac e-Transfer, confirm funds are deposited (auto-deposit) before handoff; never rely on email screenshots. Cash preferred for quick local pickups.',
];

export class ChannelAdvisor {
  /**
   * Analyzes an inventory item and returns ranked channel recommendations
   * and local exposure tactics for Milton / Halton / GTA, Ontario.
   */
  recommend(item) {
    const category = (item.category || '').toLowerCase();
    const title = (item.title || '').toLowerCase();
    const price = item.pricing?.active_price || item.pricing?.fair_market || 0;
    const weightKg = Number(item.specs?.weight_kg ?? 2.0);
    const fulfillment = String(item.specs?.fulfillment || '').toLowerCase();

    const isHeavyOrBulky =
      weightKg >= 6 ||
      category.includes('fitness') ||
      category.includes('car seat') ||
      category.includes('baby') ||
      title.includes('treadmill') ||
      title.includes('bench') ||
      title.includes('rack') ||
      title.includes('weights');

    const isElectronics =
      category.includes('laptop') ||
      category.includes('phone') ||
      category.includes('tablet') ||
      category.includes('dock') ||
      category.includes('firewall') ||
      category.includes('networking') ||
      category.includes('peripheral');

    const isShippable = !isHeavyOrBulky || fulfillment.includes('shipping');

    const recommendations = [];

    // 1. Facebook Marketplace — consensus #1 traffic leader in Milton / Halton / GTA
    recommendations.push({
      channel: 'facebook',
      label: 'Facebook Marketplace',
      score: isHeavyOrBulky ? 96 : 94,
      fit: 'Primary',
      reason: 'Highest active buyer volume in Milton/Halton/GTA (r/Milton & r/askTO consensus). Fastest local cash turnover.',
      tips: [
        'Cross-post directly to local Milton / Halton Buy & Sell Facebook groups during listing for extra neighborhood reach.',
        'Include "Firm" or clear pickup terms in the first 2 lines to filter out low-ballers and "Is this available?" ghosting.',
      ],
    });

    // 2. Kijiji — lower volume but higher-intent Ontario buyers (strong for fitness & tools/tech)
    recommendations.push({
      channel: 'kijiji',
      label: 'Kijiji Ontario',
      score: isHeavyOrBulky ? 84 : 78,
      fit: 'Secondary',
      reason: 'Lower message volume than FB Marketplace, but Ontario locals report fewer flakes and more serious buyers—especially for gym gear, tools, and tech.',
      tips: [
        'Keep the scattered spec-card URL in the description so serious buyers can inspect full specs/photos without back-and-forth.',
      ],
    });

    // 3. eBay Canada — strong for lightweight shippable electronics, poor for heavy gym/baby gear
    if (isShippable && isElectronics && price >= 25) {
      recommendations.push({
        channel: 'ebay',
        label: 'eBay Canada',
        score: price >= 100 ? 85 : 74,
        fit: 'Secondary (Shippable)',
        reason: 'Lightweight/shippable electronics (laptops, iPhones, iPads, firewalls, docks) reach Canada/US-wide buyers at fair market value.',
        tips: [
          'Factor ~13% eBay fees + tracked Canada Post/UPS shipping into your optimistic anchor price.',
        ],
      });
    } else {
      recommendations.push({
        channel: 'ebay',
        label: 'eBay Canada',
        score: 25,
        fit: 'Not Recommended (Local Pickup Only)',
        reason: isHeavyOrBulky
          ? 'Heavy/bulky item—shipping costs across Canada make eBay uncompetitive vs local Milton/GTA pickup.'
          : 'Low-ticket local item—platform fees and shipping erode margin compared to local cash pickup.',
        tips: ['Stick to local pickup channels (Facebook Marketplace, Kijiji, Karrot).'],
      });
    }

    // 4. Up-and-coming / Hyper-local & Niche Channels
    const upAndComing = [
      {
        app: 'Karrot',
        fit: price <= 80 ? 'Recommended Bonus' : 'Optional',
        reason: 'Hyper-local neighborhood app (verified local radius). GTA Redditors report cleaner interactions and zero-drama quick pickups for sub-$80 household, baby, or accessory items.',
      },
    ];

    if (category.includes('fitness')) {
      upAndComing.push({
        app: 'Play It Again Sports (Oakville / Mississauga / Burlington)',
        fit: 'Instant Trade-In Fallback',
        reason: 'Local GTA sporting-goods reseller if you ever want instant same-day liquidation on weights/benches without private-buyer scheduling.',
      });
    }

    if (isElectronics && price >= 75) {
      upAndComing.push({
        app: 'RedFlagDeals (RFD) Buy/Sell/Trade',
        fit: 'Niche Tech Community',
        reason: 'High-trust Canadian tech enthusiast forum—great for enterprise Dell Latitudes, SonicWall firewalls, and unlocked Apple gear.',
      });
    }

    recommendations.sort((a, b) => b.score - a.score);

    return {
      itemId: item.id,
      locality: `${item.location?.public_region?.city || 'Milton'}, ${item.location?.public_region?.region || 'ON'} (${item.location?.public_region?.postal_area || 'L9T area'})`,
      primary_channel: recommendations[0].channel,
      recommendations,
      up_and_coming_apps: upAndComing,
      local_safety_tips: LOCAL_SAFETY_TIPS,
    };
  }
}
