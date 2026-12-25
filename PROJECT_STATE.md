# Project State: letgolist (Circular Asset Management & Regional Intelligence)

> **Canonical Host:** `opsDevCore` (`10.23.40.3` on `LAN`). The former dev container `CT 700` (`merv`, `10.23.45.150`) is retired and purged (2026-12-24, `REQ-20261224-002`); before it, retired macOS `iMaCore` (`10.23.40.4`)  
> **Workspace Path:** `/home/alhamz/opsDevCore/letgolist`  
> **Department Identity (`sd.AlHaLaN`):** `opsDevCore/letgolist`  
> **Git Remote:** `git@github.com:alhamz/letgolist.git` (`origin/master` synced)  
> **Current Status:** Deployed Live to Cloudflare Pages (`https://letgolist.pages.dev`) & Internal Operator Portal on `CT 600` (`http://letgo.AlHaLaN`, `10.23.45.140`)  
> **Production Hostname:** `letgolist.pages.dev` (Cloudflare Pages legacy static workflow)  
> **Last Updated:** 2026-12-25

---

## 1. Network & Ingress Context (Inherited Baseline)

This project strictly adheres to the homelab network topology defined by `opsCore` (`infraEng` `NETWORK_CONTEXT.md`):

| Plane / Resource | Target IP / CIDR | Role & Policy |
| :--- | :--- | :--- |
| **Dev Host (`opsDevCore`)** | `10.23.40.3/24` (`LAN`) | Development workspace `/home/alhamz/opsDevCore/letgolist`. The former dev container `CT 700` (`merv`, `10.23.45.150`) is retired and purged (2026-12-24, `REQ-20261224-002`). The live portal stays on `CT 600` (`10.23.45.140`) on `mervCore`. |
| **Operations Center (`opsCore`)** | `10.23.40.3/24` (`LAN`) | Operations center owning infrastructure & resource allocation (`LAN` `10.23.40.0/24`, Gateway `wall` [formerly `fence`] `10.23.40.1`). |
| **Application Services (`SERV_VLAN`)** | `10.23.45.0/24` | Target plane for `mervCore` deployed products (`letgolist` `CT 600` `10.23.45.140`, `syncServe` `10.23.45.105`, `mediaCore`, `mediaProxy`, `mediaArr`, `reachCore`, `reachMe`, `earlyDays`). `10.23.45.x` service IPs unchanged. Inbound from LAN permitted; inbound to `MGMT_VLAN` strictly blocked. |
| **Management Plane (`MGMT_VLAN`)** | `10.23.43.0/24` | Isolated hypervisors, iDRAC, switches, and gateway admin interfaces. Inaccessible from application workloads. |
| **Ingress Architecture (`alhamaz.me`)** | Cloudflare Pages / Tunnels | Public browsable catalog deployable via Cloudflare Pages or Cloudflare Tunnel (`cloudflared` connector targeting `http://localhost:<port>` inside target container). `SERV_VLAN` IPs (`10.23.45.x`) remain strictly internal to OPNsense (`wall`). |
| **Prohibited Subnets** | `10.0.0.0/24`, `10.11.12.0/24`, `10.39.64.0/24`, `10.11.13.0/24` | **NEVER BIND OR ROUTE.** |

---

## 2. Active Inventory Baseline (`Sales/` Directory)

Total scanned items: **11 top-level categories**, 34 curated lots:

1. **`CarSeats`**: `HighbackBooster` (4 photos), `EvenFloTriumph` (6 photos), `HarmonyCommanderDeluxe` (3 photos).
2. **`Dock`**: Dell `WD15` (2 photos), Dell `WD19S` (2 photos).
3. **`Firewall`**: Dell SonicWall `TZ300W` (3 photos).
4. **`Fitness`**: `Bench` (MAGICFIT adjustable, 8 photos), `Dumbell + Barbell` (1" threaded set, 6 photos), `Stand` (squat/bench rack, 8 photos), `Weights` (York Barbell & Weider 1" plates, 8 photos).
5. **`iPad`**: 6th Gen (`#0` 5 photos, `#1` 3 photos), 9th Gen (`#0` 3 photos, `#1` 5 photos), Accessories (`LogitechCase`, `PinkCase`, `ZAGG Keyboard Case`).
6. **`iPhones`**: `iPhone11Pro`, `iPhone6S`, `iPhone7s`, `iPhone8Plus`.
7. **`Latitutde`**: Dell Latitude enterprise laptops (`%1` through `%6`).
8. **`Networking`**: Powerline adapters (2 photos), TP-Link PoE injector (4 photos).
9. **`Peripherals`**: ASUS keyboard (4 photos), Microsoft Designer keyboard and mouse (3 photos).
10. **`SurfacePros`**: Microsoft Surface Pro units (`_1` 4 photos, `_2` 4 photos).
11. **`Treadmill`**: Motorized folding treadmill (3 photos, 1 demonstration video).

---

## 3. Milestones & Implementation Roadmap

- [x] **Milestone 0: Discovery & Interpretation** (Aligned with user on circular economy, regional public comps data, and WMS scalability).
- [x] **Milestone 1: GitOps Governance Scaffolding** (`git init`, `PROJECT_STATE.md`, `SESSION_LOG.md`, `PRD.md`, `UserStories.md`).
- [x] **Milestone 2: Asset Data Schema & Inventory Model** (Normalized schema, polymorphic specs, sidelining location, harm-based classification, `data/inventory.json` with 30 discovered lots).
- [x] **Milestone 2.1: Sovereign Feedback & piiScrub Blackbox Integration** (`FEEDBACK.md`, `data/feedback.jsonl`, `src/security/piiClient.js`, automated upstream feedback handshake verified).
- [x] **Milestone 3.1: Interactive Curation Engine & CLI** (`src/curator/curator.js`, `bin/letgo.js curate`, clearance vaulting, dynamic multi-channel syndication refresh, 6/6 tests passing).
- [x] **Milestone 3.2: Lot Curation Execution (Completed)**
  - Enforced strict Zero-Residential-Exposure privacy: 0 residential addresses recorded or disclosed; local pickups designated exclusively at neutral public community landmarks in Milton, ON (`L9T area`).
  - Added `'in_use'` lifecycle state for assets deployed in daily operations (`dock-dell-wd19s` marked unavailable / dormant).
  - Added `'sold'` lifecycle state handling: suppresses active CTA, renders `[SOLD / LIQUIDATED]` badge, and preserves archival provenance.
  - Curated Batch 1 (Docks): `dock-dell-wd15` activated ($50 CAD, 130W OEM adapter, tested) with tracked shipping (Canada/International) and local public landmark hand-off.
  - Curated Batch 2 (Tablets & Accessories): 4 iPads activated (2x 6th Gen 32GB @ $150 CAD, 2x 9th Gen 64GB @ $280 CAD) + 3 standalone cases ($15–$35 CAD), with bidirectional related-accessories linking on each item profile.
  - Curated Batch 3 (Phones): 4 Apple iPhones activated (iPhone 11 Pro 64GB with cracked screen @ $175 CAD, iPhone 8 Plus 64GB @ $130 CAD, iPhone 7 32GB @ $70 CAD, iPhone 6s 32GB @ $50 CAD), with inter-phone cross-linking.
  - Curated Batch 4 (Laptops & 2-in-1s): 6 Dell Latitude laptops activated (3x Latitude 7490 @ $195 CAD, 1x Latitude 5400 @ $220 CAD, 2x Latitude 5420 i7 @ $380 CAD) with OEM power adapters and reciprocal WD15 dock cross-linking; 2x Surface Pro units marked `'sold'` ($240 CAD archival liquidated).
  - Curated Batch 5 (Networking): 3 networking lots activated (SonicWall TZ300W Wireless-AC @ $75 CAD with power brick & antenna, Speedy Link 200Mbps Powerline Kit pair @ $25 CAD, TP-Link TL-POE150S Gigabit PoE Injector @ $20 CAD like new in film).
  - Curated Batch 6 (Baby Gear & Fitness): 3x Car Seats marked `'sold'` (Evenflo Triumph, Highback Booster, Harmony Commander Deluxe); 1x XTERRA TR955 Folding Motorized Treadmill activated ($340 CAD with power incline, speakers, cooling fan, video demo verified).
  - Curated Batch 7 (Desktop Peripherals): 2 desktop keyboard & mouse sets activated (ASUS G01 Backlit Keyboard + USB Mouse Set @ $30 CAD; Microsoft Designer Bluetooth Wireless Keyboard & Mouse Set @ $45 CAD).
  - **Full Portfolio Metrics:** 34 total lots (28 active @ $4,580 CAD total value, 1 in-use, 5 sold, 0 draft; 134.8 kg e-waste diverted). All 34 standalone HTML profiles compiled in `dist/l/` and `admin/index.html`.
- [x] **Milestone 3.3: `Sales/Intake` Staging, OneDrive Diff & Automated Fitness Curation (Completed)**
  - Added `Sales/Intake/` staging inbox, `IntakeManager` (`src/scanner/intake.js`), `letgo intake` CLI, and `CatalogScanner` exclusion of `Sales/Intake/`.
  - Added `letgo curate --json=<file>` batch non-interactive curation and `Fitness` category/location inference in `CatalogScanner`.
  - Diffed `~/Library/CloudStorage/OneDrive-Personal/Sales` against local `Sales/`, imported 4 new `Fitness` lots (`Bench`, `Stand`, `Dumbell + Barbell`, `Weights`), converted 30 `.heic` photos to `.jpg` via `sips`, curated all 4 lots via visual inspection + regional Canadian comps, rebuilt `dist/` (34 pages) and `syndication_bundles/` (28 active bundles).
- [x] **Milestone 4: Regional Market Pricing & Syndication Generator** (`src/syndication/exporter.js`, `bin/letgo.js export/export-all`, formatted ad copy bundles for Facebook Marketplace, Kijiji, and eBay, `syndication_bundles/` with 24 active listing bundles + master index, 2/2 tests passing).
- [x] **Milestone 5.1: Standalone Item Webpage Generator (Cloudflare Pages Ready)** (`src/generator/pageGenerator.js`, `bin/letgo.js build/render`, 30 standalone item profiles in `dist/items/`, responsive photo/video gallery, OpenGraph & Schema.org JSON-LD metadata, 7/7 tests passing).
- [x] **Milestone 5.2: GitHub Remote & Cloudflare Pages CI/CD Setup** (Repository `alhamz/letgolist` deployed live to Cloudflare Pages at `https://letgolist.pages.dev`; automated CI/CD builds on git push to `master`/`main`).
- [x] **Milestone 5.3: Parent Collections & Aggregated Showroom (Production Hardened)**
  - Enhanced `dist/index.html` with real-time text search, instant status filter pills [All, Available, Sold, In-Use], category filters, aggregate value/e-waste banner, and dynamic category visibility.
  - PII scrubbing audit & remediation completed: purged residual `AHMEDBOO` slug/SKU remnants (`carseats-ahmedbooster` renamed to `carseats-highback-booster`, SKU `LGL-CAR-HIGHBACK-659`).
  - Standardized location strictly to Milton, ON (`L9T area`) across 100% of lots (30/30), completely eliminating historical Ottawa default remnants.
  - Enriched specifications, exact manufacturer identifiers, and safety expiry compliance dates for all 3 liquidated car seats (Cosco Go Time Booster Model 35012434C expiry July 2028; Evenflo Triumph; Harmony Commander Deluxe).
  - Implemented Cloudflare Pages `_redirects` and static HTML redirect fallback stubs (`/carseats-ahmedbooster` -> `/carseats-highback-booster`) for zero broken links or legacy PII exposure.
  - Dual-branch Git synchronization: pushes mirrored to both `origin/master` and `origin/main` to guarantee Cloudflare Pages builds from the latest production state regardless of default branch tracking.
- [x] **Milestone 5.4: Internal `CT 600` Operator Portal, Multi-Channel Posting & 4-Week Rotation (Completed)**
  - Added `ChannelAdvisor` (`src/analytics/channelAdvisor.js`, `letgo advise`) with Milton/Halton/GTA Reddit & local market channel scoring (FB Marketplace, Kijiji, eBay, Karrot, RFD BST, Play It Again Sports).
  - Installed Playwright + Chromium; added FB Marketplace `--draft` auto-save + macOS notifications, Kijiji 2-step + eBay pre-fill, auto-URL capture, and `post-all` batch staging (`src/automation/assistedPoster.js`).
  - Added `OneDriveSync` (`src/scanner/oneDriveSync.js`, `letgo sync [--dry-run]`) and `RotationScheduler` (`src/analytics/rotationScheduler.js`, `letgo rotate [--apply]`, 4-week High->Mid->Low + Day-14 fresh repost).
  - Added `letgo report` simplified status reporter and `SdClient` (`src/core/sdClient.js`, `letgo sd`) for `http://sd.AlHaLaN`.
  - Deployed `adminServer.js` + `admin/index.html` to `CT 600` (`10.23.45.140` on `mervCore`) via `REQ-20261208-004` (`http://letgo.AlHaLaN`, `nginx :80 -> 127.0.0.1:4173`, `letgolist.service` ~52.5 MB RAM, `npm run deploy:ct600`).
- [ ] **Milestone 6: Multi-User Upload Portal, Central Homelab ID (`REQ-20261208-005`) & Warehouse Expansion** (Web upload UI on `http://letgo.AlHaLaN`, Admin + invited contributors via `infraEng` central `.AlHaLaN` SSO/IdP, barcode/QR labels, batch status transitions).

---

## 4. Cross-Project Interoperability & Infusion Matrix (`opsDevCore` Ecosystem)

To ensure any other workspace or autonomous agent on `opsDevCore` (`10.23.40.3`) can read, integrate with, or syndicate this project's state, the following interface contracts are established (detailed in [`PROJECT_INTERFACE.md`](./PROJECT_INTERFACE.md) and [`project-manifest.json`](./project-manifest.json)):

| Target Workspace / Service | Infusion Mechanism | Consumed Artifacts & Interfaces |
| :--- | :--- | :--- |
| **`portfolio`** (`/home/alhamz/opsDevCore/portfolio`; formerly listed as `pagesCloudflare`) | Web Showcase / Subpath Embedding | **Planned, not live.** Would read `data/inventory.json` or consume the compiled static catalog bundle in `dist/` to embed live inventory under `portfolio.alhamaz.me/inventory`. |
| **`piiScrub`** (`/home/alhamz/opsDevCore/piiScrub`) | Upstream Security Blackbox | Standalone CLI (`bin/pii-scrub.js`) invoked to scrub/tokenize PII and hardware identifiers; `letgolist` stages client feedback in `feedback/outbox/piiScrub_feedback.jsonl`. |
| **`syncServe`** (`CT300`, `10.23.45.105`) | Mobile Intake Automation | **Planned, not live** (no letgolist Syncthing folder on `CT300`, checked 2026-12-25, `REQ-20261225-019`). Would sync a Syncthing camera folder from mobile devices to `/home/alhamz/opsDevCore/letgolist/Sales/Intake`. |
| **`backupCore`** (`10.23.43.5`, `CT 200` on `inferCore`) | Automated GitOps Backup | **Planned, not live** (no letgolist target on `backupCore`, checked 2026-12-25, `REQ-20261225-019`). Would back up `/home/alhamz/opsDevCore/letgolist` via `targets.d/letgolist.sh` (Git history, inventory ledger, media). |
| **`reachCore` / `reachMe`** (`CT1000` / `CT2000`) | P2P Buyer Messaging & Alerts | Connects to `@reachcore/core` WebSockets for real-time buyer lead notifications and P2P communication switchboard. |
| **`infraEng`** (`opsCore` infrastructure repo) | Upstream Living Network Baseline | Syncs service registration, tunnel routes (`inventory.alhamaz.me`), and container allocations (`SERV_VLAN`) into `NETWORK_CONTEXT.md`. |

