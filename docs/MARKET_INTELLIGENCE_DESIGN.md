# Design Proposal: Listing Episodes, Portfolio Slot Allocation & Market Intelligence

> **Status:** Design Locked (ready for Phase A approval; no production code modified yet)  
> **Date:** 2026-12-26  
> **Target Positioning:** Consumer reseller product first; B2B/ITAD/liquidator consulting tool second; portfolio-grade applied analytics throughout.  
> **Scope:** Additive architecture layered alongside the existing `letgolist` drop-a-photo intake profiler, curation engine, static catalog generator, and syndication workflows (all retained intact).

---

## 1. The Problem Being Solved

Individual sellers, liquidators, ITAD (IT Asset Disposition) teams, and small resale operations all face the same operational problem:

> **Given a finite exposure/capital cap and a pool of heterogeneous used assets, which items should be listed right now, on which channels/groups, at what price, and on what rotation cycle — while capturing clean longitudinal data so every sale and non-sale improves future decisions?**

Today, `letgolist` handles **inventorying, profiling (photo intake), pricing tiers, static display, and posting assistance**, but its rotation logic overwrites `active_price` in place and lacks historical listing records. As a result:
- Visibility decay (sliding past page 5) is conflated with price rejection.
- Past listing attempts, prices, reach (groups/channels), and outcomes are lost on rotation or deletion.
- Slot selection under the exposure cap (`$600` CAD currently hardcoded in `src/model/schema.js`) is manual/ad-hoc rather than driven by market signals.

---

## 2. Engineering Principles

To keep the system maintainable now and credible as portfolio/consulting/product architecture:

1. **Preserve Existing Pipelines:** The drop-a-photo profiler (`Sales/Intake`), curation engine, page generator (`dist/`), and syndication exporter remain untouched as core ingestion & publishing modules.
2. **Event/Episode Immutability:** Never overwrite historical listing performance. Physical **Assets** (`items`) are mutable; **Listing Episodes** (`listing_episodes`) and **Market Snapshots** (`market_snapshots`) are append-only records.
3. **Config-Driven, Region-Agnostic Core:** Exposure caps, currency, locale, categories, seasonality curves, and channel policies live in configuration — not hardcoded constants (`600`, `Milton`, `28 days`).
4. **Ports & Adapters (Hexagonal Boundaries):**
   - **Core Domain (pure, testable, zero network/browser calls):** Scoring engine, cycle-term policy, pricing modifiers, episode state transitions.
   - **Adapters (swappable, isolated):** Intake/photo profiler, free public market-data collectors, channel policy drivers (Kijiji, FB Marketplace, eBay), storage backend (JSON files today; SQLite/Postgres later).
5. **Graceful Degradation:** Every external data signal (comps, trends, engagement metrics) is optional and nullable. The advisor must produce deterministic, explainable scores even offline or with partial data, explicitly marking `data_confidence`.
6. **Explainability Over Black Boxes:** Every recommendation returns structured factor scores and plain-language rationale so an operator (or future client) can inspect *why* an item was selected, held, repriced, or rotated.

---

## 3. Target Architecture

```text
[Drop-a-Photo Intake / Profiler]   [Manual / Syncthing Intake]
               \                             /
                v                           v
          +----------------------------------------+
          |       Asset Ledger (data/inventory)    |   <- Mutable physical assets
          +----------------------------------------+
                              |
       +----------------------+----------------------+
       v                                             v
+-------------------------------+     +---------------------------------+
|   Market Signal Providers     |     |   Append-Only Episode Ledger    |
|  (pluggable, free/public):    |     |   (data/listing_episodes.jsonl) |
|  - Regional comp saturation   |     |  - channel, price, action_type  |
|  - Median asking/sold comps   |     |  - groups/reach metadata        |
|  - Calendar seasonality rules |     |  - pre-delete metrics snapshot  |
|  - Demand trend index         |     |  - end_reason & sold_price      |
+-------------------------------+     +---------------------------------+
                 \                           /
                  v                         v
          +----------------------------------------+
          |    Portfolio & Cycle Policy Engine     |   <- Pure domain logic
          |  1. Cap-aware Slot Allocator           |
          |  2. Baseline Price + Modifier          |
          |  3. Channel & Group Selector           |
          |  4. Dynamic Cycle Term Calculator      |
          +----------------------------------------+
                              |
                              v
          +----------------------------------------+
          |   Channel Action Queue (per-channel)   |
          |  - FB Marketplace (Delete & Relist /   |
          |    assisted + group cross-posting)     |
          |  - Kijiji (snapshot -> delete -> new)  |
          |  - eBay (price drop / Sell Similar)    |
          +----------------------------------------+
```

---

## 4. Proposed Data Contracts

### 4.1 `listing_episode` (`data/listing_episodes.jsonl`, append-only event/state log)

Each physical ad posted to a channel gets its own episode record:

```json
{
  "schema_version": "1.0",
  "episode_id": "ep_20261226_fitness-bench_fb_01",
  "item_id": "fitness-bench",
  "channel": "facebook",
  "external_id": null,
  "external_url": "https://...",
  "action_type": "initial | repost_same_price | price_drop_in_place | price_drop_repost",
  "replaces_episode_id": null,
  "list_price": 95,
  "currency": "CAD",
  "anchor_price": 120,
  "cycle_term_days": 14,
  "location_label": "Milton, ON (L9T)",
  "reach": {
    "groups_posted": ["Milton Buy & Sell", "Halton Fitness Gear"],
    "group_count": 2,
    "boosted": false
  },
  "content_version": {
    "title_hash": "sha256:...",
    "primary_photo_hash": "sha256:..."
  },
  "market_context_id": "mkt_20261226_fitness_halton",
  "posted_at": "2026-12-26T18:00:00.000Z",
  "ended_at": null,
  "snapshot_at_end": {
    "views": 42,
    "saves": 4,
    "inquiries": 1,
    "search_rank_note": "past_page_5",
    "captured_by": "manual | assisted | api"
  },
  "outcome": {
    "end_reason": "active | sold | rotated_out | expired | manual_delist",
    "sold_price": null,
    "days_live": 14
  }
}
```

**Why `snapshot_at_end` matters:** It is the tie-breaker that separates *"nobody saw it"* from *"buyers saw it and rejected the price"* — without needing formal randomized A/B tests on one-of-a-kind items.

### 4.2 `market_snapshot` (`data/market_snapshots.jsonl`, append-only)

Captures external market conditions at a point in time, linked by `market_context_id`:

```json
{
  "schema_version": "1.0",
  "market_context_id": "mkt_20261226_fitness_halton",
  "captured_at": "2026-12-26T17:55:00.000Z",
  "region": "halton-gta-on",
  "category": "Fitness & Sports",
  "query_terms": ["adjustable weight bench"],
  "signals": {
    "seasonality_index": 1.25,
    "season_tags": ["boxing_week", "new_year_resolution"],
    "comp_active_count": 38,
    "comp_median_price": 100,
    "comp_p25_price": 75,
    "comp_p75_price": 135,
    "sold_comp_median": null,
    "trend_index": null
  },
  "source": "manual | public_scrape | ebay_sold | google_trends"
}
```

### 4.3 `policy_config` (`config/market_policy.json`)

Replaces hardcoded constants (`600`, `500`, `28` days) with editable policy supporting both **individual OPSEC** and **full-pool business** workflows:
- `exposure_cap`:
  - `mode`: `"opsec_capped"` (personal security — prevents advertising thousands in liquid stock under an individual's name) or `"uncapped_pool"` (businesses, ITAD, warehouses auditing and liquidating full inventory)
  - `max_live_value`: `600` (or `null` when `mode: "uncapped_pool"`)
  - `warning_threshold`: `500` (or `null` when uncapped)
  - `scope`: `"cross_channel"` (default for OPSEC) or `"per_channel"`
  - `currency`: `"CAD"`
- `scoring_weights`: configurable weights for the Portfolio Mix Advisor
- `channel_policies`: per-channel strategy (`facebook`, `kijiji`, `ebay`), safe minimum repost interval, automation mode (`assisted` vs. `queued` vs. `manual`), and whether in-place price drop or delete-and-repost is preferred
- `category_profiles`: base cycle length, depreciation rate, and seasonality multipliers per category (e.g., consumer electronics vs. fitness equipment vs. enterprise IT hardware)

---

## 5. Portfolio Mix & Cycle Scoring Factors

Before filling available room under `exposure_cap.max_live_value`, each eligible (`active`, not currently `listed`) item is scored on normalized `0–100` dimensions:

| Factor | What it measures | Data source |
| :--- | :--- | :--- |
| **Seasonality Index** | Current calendar fit (e.g., holiday gifts, Boxing Week, Jan fitness, Aug–Sep back-to-school) | `category_profiles` calendar rules |
| **Local Demand / Saturation** | Buyer demand relative to competing local ads | `market_snapshots` (active count, median, trend) |
| **Capital Efficiency** | Expected recovery speed per dollar of exposure cap tied up | Historical `listing_episodes` + category baseline |
| **Depreciation Pressure** | Value decay rate if held (high for phones/laptops, near-zero for iron weights) | `category_profiles` |
| **Channel & Group Readiness** | Whether target groups/channels are active and ready to receive the post | Account/group registry |
| **Bundle Synergy** | Bonus for complementary pairs (e.g., iPad + case, laptop + dock) | `item.related_items` |

### Dynamic Cycle Term
Rather than a fixed 28-day markdown ladder, each episode gets a `cycle_term_days` computed from:
- Base category cycle (e.g., 14 days local classifieds, 30 days eBay)
- Seasonal hold modifier (e.g., extend during peak gift/holiday windows like Christmas/Boxing Week before dropping price)
- Depreciation urgency modifier (shorter cycle for fast-depreciating tech in off-peak windows)

---

## 6. Phased Implementation Path (for future approval)

1. **Phase A — Schema & Policy Extraction (zero behavior change):** Add `config/market_policy.json` (with `opsec_capped` and `uncapped_pool` modes), append-only `listing_episodes.jsonl` / `market_snapshots.jsonl` store helpers, and backfill the 5 currently live items as initial episodes.
2. **Phase B — Pure Scoring & Policy Engine + Unit Tests:** Build `PortfolioAdvisor` and upgrade `RotationScheduler` to read `channel_policies` and `cycle_term_days` from config.
3. **Phase C — Browser Metrics Snapshot Adapter + Explicit Rotation Queue:** Reuse the existing persistent Playwright session (`src/automation/assistedPoster.js`, `.playwright-profile/`) to add a **read-only metrics snapshot** step (`views`, `saves`, `inquiries` captured from the seller's own listing pages before rotating/deleting), with an optional manual 3-field fallback when a platform layout changes or isn't logged in. Split the admin UI's single button into explicit actions: (1) preview recommended mix / rotations, (2) snapshot metrics (browser-assisted or manual), (3) queue per-channel delete/repost or price-drop task, (4) confirm completion.
4. **Phase D — Free Market Signal Adapters:** Add pluggable collectors (e.g., regional comp checks, Google Trends export/import, eBay sold-comp snapshots) feeding `market_snapshots.jsonl`.

---

## 7. Confirmed Decisions (2026-12-26)

1. **Product direction:** Design primarily as a consumer reseller product (`c`), also cleanly serving B2B/ITAD/liquidator consulting (`b`) and standing as strong applied analytics work (`a`).
2. **Exposure cap mode:** The `$600` cap exists for **personal security / OPSEC** (avoiding advertising ~$5K of liquid sellable items under a personal name). Implemented as a switchable policy (`opsec_capped` vs. `uncapped_pool`) so individuals, small businesses, and corporations can all audit and liquidate their full arsenal under their own constraints.
3. **Metric capture:** Automated browser-session capture **is** planned via the existing Playwright `.playwright-profile/` in `src/automation/assistedPoster.js` (which currently handles posting/drafts/URL capture but doesn't yet scrape listing metrics). The manual 3-field prompt stays purely as a fallback.
