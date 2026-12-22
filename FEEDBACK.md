# Product Feedback & Anomaly Ledger: letgolist

> **Canonical Host:** `mervCore` (`CT 700` / `merv`, Ubuntu 24.04)
> **Machine Ledger:** `data/feedback.jsonl`
> **Last Synchronized:** 2026-12-03T23:12:14.427Z

## 1. Feedback Metrics & Health

| Total Feedback | Open | Triaged | Resolved | Rejected | Schema Gaps | Pricing Anomalies |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1** | **0** | **0** | **1** | **0** | **0** | **0** |

---

## 2. Active Feedback Records

| ID | Status | Category | Severity | Reporter | Summary / Issue | Created |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `lgl_fb_mwb4p4ua_d8102a` | **RESOLVED** | `feature_request` | `low` | `client:pagesCloudflare` | Public Catalog Grid... | 2026-11-10 |

---

## 3. Record Details

### Record `lgl_fb_mwb4p4ua_d8102a` — [RESOLVED]

- **Category:** `feature_request` (Severity: `low`)
- **Reporter:** `client:pagesCloudflare`
- **Created At:** `2026-11-10T20:14:23.939Z`
- **Resolved At:** `2026-12-03T23:12:14.426Z`
- **Sample Snippet:** `Public Catalog Grid`
- **Expected:** Need tag filter for baby gear vs tech
- **Actual:** N/A
- **Resolution Notes:** Public root catalog replaced by zero-disclosure Private Listing Portal (dist/index.html); category filtering (CarSeats vs tech categories) is available in admin/index.html and via category fields in data/inventory.json.

---

## 4. How External Consumers Submit Feedback

Downstream consumers (e.g. `pagesCloudflare`, `reachMe`, warehouse management clients, or operator scripts) submit feedback via CLI:

```bash
node bin/letgo.js feedback submit \
  --category=schema_gap \
  --sample="Missing battery health field on iPad" \
  --expected="Add battery_cycle_count and max_capacity_pct" \
  --reporter="client:pagesCloudflare" \
  --severity=medium
```
