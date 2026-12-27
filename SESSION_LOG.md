# Session Log: letgolist

> **Path Mapping Note (2026-11-24 `opsCore` migration):** Historical entries below were logged on `theCore` (Windows 11) and reference `C:\Users\alihm\Projects\*` and `C:\Users\alihm\.gemini\*`. On `opsCore` (Ubuntu 26.04.1 LTS), those paths map to `/home/alhamz/Projects/*` and `/home/alhamz/.gemini/*`.
>
> **Path Mapping Note (2026-12-22 `mervCore` migration):** Historical entries logged on `iMaCore` (retired macOS host `10.23.40.4`) reference `/Users/alhamz/Projects/*` or `/Users/alhamz/iMaCore/*`. On `mervCore` (`CT 700` / `merv`, `10.23.45.150` on `SERV_VLAN`, Ubuntu 24.04), the canonical workspace path is `/home/alhamz/mervCore/letgolist` (the `/home/alhamz/iMaCore` symlink is retired/removed).

All events, architecture decisions, and verification outputs are recorded chronologically in this append-only log.

---

## 2026-11-10T12:16:03-05:00 — Project Initialization & Discovery

* **Context:** User initialized project in `c:\Users\alihm\Projects\letgolist` to build an automated, agent-driven asset liquidation, personal inventory, and public browsable catalog system.
* **Requirements Captured:**
  - Automated intake pipeline: Snap picture, drop into folder, trigger agent Q&A to determine audience, platform, and optimal price/velocity.
  - Multi-platform syndication: Kijiji, Facebook Marketplace, eBay, Amazon, specialized marketplaces.
  - Personal inventory ledger: Track physical sidelining location, item lifecycle, and reserve states.
  - Scalable enterprise foundation: Extensible to web-connectable inventory / warehouse management systems (WMS).
  - Regional sales data analytics: Ingest public regional market sales comps to support circular economy, reuse, refurbishing/rehaul, and avoid wasteful institutional scrapping.
  - Scope expansion: Designed to handle household items, high-spec tech, and eventually vehicles and machinery.
* **Media Discovery:**
  - Scanned `Sales/` directory: 10 categories, 403 MB of images and media across laptops, car seats, tablets, networking gear, peripherals, treadmill, docks, and firewalls.
* **Actions Executed:**
  - `git init`: Initialized repository in `c:\Users\alihm\Projects\letgolist`.
  - Authored `PROJECT_STATE.md`: Established inherited network context (`theCore`, `SERV_VLAN`, Cloudflare Tunnels/Pages) and active inventory baseline.
  - Authored `PRD.md`: Defined North Star metrics, circular lifecycle architecture, and MoSCoW boundary.
  - Authored `UserStories.md`: Formulated testable Gherkin acceptance criteria for intake, valuation, listing, catalog, and warehouse readiness.

---

## 2026-11-10T12:43:00-05:00 — Cross-Project Interoperability Contract Scaffolding

* **Context:** User requested holding off on code execution to verify all documentation and establish an interoperability contract so any other project/agent on `theCore` can read this project's state.
* **Actions Executed:**
  - Updated `PROJECT_STATE.md`: Added Section 4 detailing the cross-project integration matrix across `pagesCloudflare`, `syncServe`, `backupCore`, `reachMe`, and `infraEng`.
  - Authored `PROJECT_INTERFACE.md`: Defined the canonical data file paths, polymorphic typed TypeScript schema for `inventory.json`, and integration recipes for neighboring workspaces.
  - Authored `project-manifest.json`: Created a structured, machine-readable JSON manifest exposing project paths, schema files, and integration endpoints.
  - Verification: Confirmed all files exist, are properly linked, and are staged for Git commit.

---

## 2026-11-10T14:18:00-05:00 — Harm-Based Information Architecture & Sovereign Feedback Integration

* **Context:** User provided architectural direction on `piiScrub` integration:
  1. Eliminate artificial AI vs. Public information splits; classify data strictly based on harm if exposed. Decided if scrubbed or referenced & hidden, preserved securely in clearance vault, and transmitted securely.
  2. Geographic specificity tiering: High-level area (FSA / 3-digit prefix) for public ads/catalog, exact address preserved in clearance vault and disclosed upon reserved pickup.
  3. Sovereign feedback delivery: Each project designs its own feedback ingestion contract and channel based on its internal goals.
* **Actions Executed:**
  - Updated `PRD.md`: Formalized Harm-Based Classification & Clearance Vaulting (Section 5), Geographic Specificity (Section 6), and Sovereign Feedback Architecture (Section 7).
  - Updated `UserStories.md`: Added Story 2.3 (Reversible Clearance Vaulting for Hardware IDs), Story 2.4 (Geographic Privacy Tiering), and Story 4.2 (Sovereign Feedback Telemetry).
  - Updated `PROJECT_INTERFACE.md`: Refined `InventoryItem` TypeScript schema with `location.public_region` and `clearance_identifiers`; established the `letgolist` Client Feedback Protocol (`feedback/inbox/`) and `piiScrub` Outbox protocol.
  - Updated `project-manifest.json`: Registered `feedback/inbox` and `feedback/outbox` endpoints.
  - Created directories `feedback/inbox` and `feedback/outbox` with `.gitkeep`.
  - Updated `PROJECT_STATE.md`: Integrated `piiScrub` into the Cross-Project Interoperability Matrix.

---

## 2026-11-10T15:15:00-05:00 — Milestone 2 & Closed-Loop piiScrub Handshake Implementation

* **Context:** User instructed proceeding with implementation: review universal product feedback implementation plan, review `piiScrub`'s self-designed feedback system, implement in `letgolist`, and advance product design.
* **Actions Executed:**
  - Reviewed Universal Governance Section 2.4 and Section 6.4 (`FEEDBACK.md`, `data/feedback.jsonl`, consumer-to-producer handshake).
  - Inspected `piiScrub`'s `FeedbackManager` and CLI feedback commands (`node bin/pii-scrub.js feedback submit`).
  - Implemented `letgolist` `FeedbackManager` (`src/core/feedback.js`) with dual persistence (`data/feedback.jsonl` and `FEEDBACK.md`).
  - Implemented `PiiClient` adapter (`src/security/piiClient.js`) providing blackbox subprocess calls for redaction, tokenization, auditing, and upstream feedback delivery to `piiScrub`.
  - Implemented `InventoryStore` (`src/model/schema.js`) managing `data/inventory.json` and `data/clearance_vault.json`.
  - Implemented `CatalogScanner` (`src/scanner/scanner.js`) crawling `Sales/` directory.
  - Implemented main CLI `bin/letgo.js` (`scan`, `status`, `pii-audit`, `feedback`, `pii-feedback`).
  - Authored automated tests in `test/piiClient.test.js` and `test/feedback.test.js` (4/4 passing).
  - Scanned `Sales/`: Discovered and indexed **30 item lots** across all 10 categories, allocating 94.2 kg circular e-waste savings baseline.
  - Verified closed-loop feedback:
    1. Downstream test: Successfully registered client feedback from `client:pagesCloudflare` in `FEEDBACK.md`.
    2. Upstream test: Successfully submitted cross-project feedback to `piiScrub` via `node bin/letgo.js pii-feedback submit`, verified in `c:\Users\alihm\Projects\piiScrub\FEEDBACK.md` (`fb_mwb76l4x_63d67d`).

---

## 2026-11-10T18:50:00-05:00 — Milestone 3.1: Interactive Curation Engine Implementation

* **Context:** User instructed starting with Step 1: building the interactive curation engine and CLI.
* **Actions Executed:**
  - Implemented `ItemCurator` (`src/curator/curator.js`) supporting:
    1. Category-tailored spec discovery (laptops, phones, tablets, car seats, docks, fitness).
    2. Physical storage sidelining assignment (Zone, Shelf/Bin).
    3. Clearance vaulting for sensitive hardware identifiers (Service Tag, Serial, VIN) using `piiClient.tokenize()`.
    4. Multi-channel syndication refresh (Facebook Marketplace, Kijiji, eBay ad copies auto-generated).
    5. Terminal interactive wizard via Node `readline/promises`.
  - Updated `bin/letgo.js`: Added `curate` command with `--list` flag and interactive wizard mode.
  - Authored automated tests in `test/curator.test.js`: Verified pending item queries, programmatic curation, clearance tokenization, and syndication updates.
  - Test Suite: 6/6 tests passing (`npm.cmd test`).

---

## 2026-11-12T21:45:00-05:00 — Milestone 5.1: Standalone Item Webpage Generator (Item-First Reverse Mapping)

* **Context:** User confirmed retained records and instructed starting by creating a simple, distraction-free standalone webpage deployable via Cloudflare Pages (even for a different project/domain) to display an inventory item directly as a webpage with pictures and information formatted for maximum clarity for viewers visiting from FB Marketplace, Amazon, etc. Architecture maps backwards from list items to parent collections.
* **Actions Executed:**
  - Implemented `PageGenerator` (`src/generator/pageGenerator.js`):
    1. Distraction-free, mobile-first responsive layout with dark mode aesthetics.
    2. Interactive high-res photo gallery and video demonstration player (pure CSS/vanilla JS, < 10KB, zero bloated frameworks).
    3. Prominent price and status badges (*Available*, *Pending Pickup*, *Sold*).
    4. Categorized specifications table, inspection notes, and clear pickup terms (cash/e-Transfer on physical inspection).
    5. Direct "Message Seller / Schedule Pickup" CTA with auto-populated subject/body.
    6. OpenGraph social card meta tags (`og:title`, `og:image`, `og:price`) and Schema.org JSON-LD structured data (`Product`, `Offer`) for rich link previews across Facebook, WhatsApp, iMessage, and Discord.
  - Updated `bin/letgo.js`: Added `build` and `render <id>` commands.
  - Generated 30 standalone item profiles under `dist/items/*.html`.
  - Authored unit test in `test/generator.test.js` (7/7 tests passing).

---

## 2026-11-13T09:35:00-05:00 — Milestone 5.2: GitHub Remote Synchronization & Cloudflare Pages CI/CD Staging

* **Context:** User provided deploy key integration for GitHub repository `alhamz/letgolist` to enable direct Git-backed continuous deployment on Cloudflare Pages.
* **Actions Executed:**
  - Configured Git SSH credentials: Dedicated key `~/.ssh/letgolist_deploy_key` with `core.sshCommand = "ssh -F none -i ~/.ssh/letgolist_deploy_key -o IdentitiesOnly=yes"`.
  - Added remote `origin`: `git@github.com:alhamz/letgolist.git`.
  - Staged complete Sales assets and runtime files: 122 media assets across all 10 categories, `.node-version` (20.18.0), `.nvmrc`, `bin/serve.js`, and updated `PageGenerator`.
  - Committed as `14c731b`: `feat(deploy): package Sales media, directory index, and Cloudflare Pages runtime config`.
  - Pushed to GitHub: `git push -u origin master` completed with exit code 0; tracking established for `origin/master`.
  - Verified local build pipeline: `npm run build` executed cleanly, copying `Sales/` into `dist/Sales/` and `dist/items/Sales/` and compiling all 30 HTML item pages and `dist/index.html`.
  - Verified automated test suite: `npm run test` passed 7/7 tests with zero errors.
* **Cloudflare Pages Deployment Configuration:**
  - Repository: `alhamz/letgolist`
  - Framework Preset: `None`
  - Build Command: `npm run build`
  - Build Output Directory: `dist`
  - Node Version: Automatically resolved to `20.18.0` via repo `.nvmrc` / `.node-version`.
  - Deployment confirmed live on Cloudflare Pages: `https://letgolist.pages.dev`.
  - All 30 standalone item detail pages, root directory catalog index (`/`), and static media assets verified active on Cloudflare's global edge network.
  - Mirrored production branch to both `master` and `main` on GitHub `origin`.

---

## 2026-11-13T13:35:00-05:00 — PII Audit Anomaly Triage & Cross-Project Root-Cause Resolution

* **Anomaly Reported:** User identified personal first name ("Ahmed") exposed in public item link description (`/carseats-ahmedbooster.html`) and image path on the live `letgolist.pages.dev` deployment.
* **Root-Cause Analysis:**
  1. **Application-Side Fault (`letgolist`):**
     - `CatalogScanner._buildLotRecord` used raw unscrubbed filesystem folder paths (`Sales/CarSeats/AhmedBooster`) directly to generate public `id`, `slug`, `sku`, and HTML filenames, bypassing the sanitized title (`Highback Booster Car Seat`).
     - Image `src` attributes in generated HTML referenced the raw folder path, leaking private intake directory naming into public web inspection.
  2. **Upstream Engine Deficiency (`piiScrub`):**
     - Invoked `piiScrub` in audit mode on `"Ahmed Booster"`: returned `total_detected: 0`.
     - `piiScrub` Phase 1 is regex-focused on structured formats (emails, phones, postal codes, credit cards, SINs, device serials/hardware IDs) and lacks a Named Entity Recognition (NER) model or personal first-name lexicon to catch bare human names.
* **Actions Executed:**
  - **Upstream Telemetry Handshake:** Submitted structured high-severity feedback `fb_mwfc0g44_06661d` directly to `piiScrub`'s authoritative feedback ledger (`c:\Users\alihm\Projects\piiScrub\FEEDBACK.md` and `data/feedback.jsonl`) reporting the false negative on personal names.
  - **Filesystem Remediation:** Renamed physical directory via `git mv Sales/CarSeats/AhmedBooster Sales/CarSeats/HighbackBooster`.
  - **Scanner Hardening:** Updated `src/scanner/scanner.js` to derive slugs and SKUs from sanitized model/title names rather than raw directory strings.
  - **Data Ledger Update:** Updated `data/inventory.json` item `carseats-ahmedbooster` $\rightarrow$ `carseats-highback-booster`, SKU `LGL-CAR-HIGHBACK-659`, and media paths to `Sales/CarSeats/HighbackBooster/`.
  - **Catalog Rebuild:** Executed `npm run build`, generating clean `dist/carseats-highback-booster.html` and updating `dist/index.html`.
  - **Verification:** Automated regex audit confirmed 0 occurrences of "ahmed" across `data/inventory.json`, `dist/index.html`, and all generated HTML pages. Automated test suite (7/7) passing.

---

## 2026-11-13T19:55:00-05:00 — Category 1 Curation, Strict Zero-Residential-Exposure & Dynamic Lifecycle Integration

* **Context:** User confirmed condition and accessories for Docks category. User instructed that `dock-dell-wd19s` is in personal daily use on an operator workstation and must be marked dormant/unavailable dynamically in inventory. User rejected disclosing residential street addresses even for confirmed/paid pickups, establishing strict neutral public landmark pickups in Milton, ON (`L9T area`) alongside Canada-wide & International buyer-paid tracked shipping. User instructed leaving remaining inventory slightly off to practice removal, relisting, and lifecycle fulfillment workflows.
* **Actions Executed:**
  1. **Zero-Residential-Exposure Privacy Standard:** Updated `PRD.md` Section 6 and `UserStories.md` Story 2.4. Explicitly barred collecting or disclosing residential/workplace street addresses under any circumstances; in-person handoffs designated exclusively at central public landmarks in Milton, ON (`L9T area`).
  2. **Schema & Lifecycle Extension:** Added `'in_use'` state to `LIFECYCLE_STATUSES` in `src/model/schema.js`.
  3. **Generator & Curation Hardening:**
     - Updated `src/generator/pageGenerator.js`: Added `.status-in-use` badge (`[IN USE / UNAVAILABLE]`), suppressed contact CTAs for in-use assets, and added public landmark pickup and shipping fulfillment options.
     - Updated `src/curator/curator.js`: Synchronized ad copy syndication generators for `in_use` assets and public landmark / shipping terms.
     - Updated default regional fallbacks in `src/scanner/scanner.js` and `src/generator/pageGenerator.js` to Milton, ON (`L9T area`).
  4. **Batch 1 (Docks) Curation Applied:**
     - `dock-dell-wd15`: Promoted to `active`, condition `very_good`, active price `$50 CAD`, specs populated with port breakdown and included OEM 130W Dell adapter, fulfillment set to Milton community landmark pickup or buyer-paid tracked shipping.
     - `dock-dell-wd19s`: Transitioned to `in_use` (unavailable / dormant), active price `$0 CAD`, internal sidelining mapped to `Operator Desk Workstation (In Active Daily Use)`.
  5. **Inventory Calibration:** Kept remaining 28 items in draft/uncalibrated state to allow iterative fulfillment practice.
  6. **Rebuild & Verification:** Executed `node bin/letgo.js build`; generated 30 clean standalone HTML profiles in `dist/` and refreshed `dist/index.html`. Verified `dist/dock-dell-wd19s.html` displays `[IN USE / UNAVAILABLE]` and `dist/dock-dell-wd15.html` displays `$50 CAD` with public landmark pickup and shipping parameters.

---

## 2026-11-16T16:32:00-05:00 — Category 2 (Tablets & Accessories) Curation & Related Companion Linking

* **Context:** User confirmed storage capacities for iPads (32GB for 6th Gen; 64GB for 9th Gen), confirmed all 4 units are active for sale, and instructed that accessories remain standalone sale items while every item page incorporates a companion "Related Accessories & Add-ons" section linking cross-compatible lots.
* **Actions Executed:**
  1. **Related Companion Engine in PageGenerator:**
     - Updated `src/generator/pageGenerator.js`: Added support for `related_items` array on items.
     - Styled `.related-card`, `.related-items-grid`, and `.related-item-link` in clean responsive dark mode layout with thumbnail previews, titles, prices, and directional navigation indicators.
     - Wired bidirectional links: iPad detail pages feature the 3 compatible cases; accessory pages feature direct links back to compatible iPads.
  2. **Category 2 (Tablets & Accessories) Curation Applied (7 Lots):**
     - `ipad-6th-gen-0` & `ipad-6th-gen-1`: Activated at **$150 CAD** each, 32GB Wi-Fi, A10 Fusion, Retina 9.7", Touch ID, Apple Pencil 1 support, verified battery health, iCloud unlocked / factory reset.
     - `ipad-9th-gen-0` & `ipad-9th-gen-1`: Activated at **$280 CAD** each, 64GB Wi-Fi, A13 Bionic, 10.2" True Tone Retina, Center Stage 12MP front camera, Touch ID, clean battery health, iCloud unlocked / factory reset.
     - `ipad-accessories-logitechcase`: Activated at **$25 CAD**, Logitech Folio protective kickstand case with smart sleep/wake and pencil loop.
     - `ipad-accessories-pinkcase`: Activated at **$15 CAD**, Shockproof heavy-duty EVA foam kid's case with 180-degree convertible handle/kickstand.
     - `ipad-accessories-zagg-keyboard-case`: Activated at **$35 CAD**, ZAGG Bluetooth wireless keyboard with detachable rugged protective case.
  3. **Inventory & Ledger Synchronization:**
     - Active listings increased from 1 to 8.
     - Total cataloged liquidation value increased from $50 CAD to **$985 CAD**.
     - 21 remaining items kept in draft/uncalibrated state per testing protocol.
  4. **Catalog Rebuild & Verification:**
     - Executed `node bin/letgo.js build`.
     - Verified `dist/ipad-9th-gen-0.html` and companion pages render the related accessories card with thumbnail links, pricing, and active status.






---

## 2026-11-16T17:05:00-05:00 — Category 3 (Apple iPhones) Curation & Syndication Build

* **Context:** User confirmed 64GB storage on iPhone 11 Pro with cracked front glass, confirmed pricing adjustments and specifications for remaining phones (iPhone 8 Plus 64GB, iPhone 7 32GB, iPhone 6s 32GB), and authorized curation of all 4 iPhone lots.
* **Actions Executed:**
  1. **Category 3 (Phones — 4 Lots) Curation Applied:**
     - `iphones-iphone11pro`: Activated at **$175 CAD** (adjusted from $320 pristine baseline to reflect cracked front glass). 64GB, Space Gray, Apple A13 Bionic, 5.8" Super Retina XDR OLED, triple 12MP cameras with Night mode, Face ID verified, clean iCloud / factory reset. Condition explicitly marked as `fair` with detailed glass inspection disclosure and companion cross-linking.
     - `iphones-iphone8plus`: Activated at **$130 CAD**. 64GB, Space Gray, Apple A11 Bionic, 5.5" True Tone Retina HD, dual 12MP cameras with Portrait mode, Touch ID, Qi wireless charging, clean iCloud / factory reset. Condition `very_good`.
     - `iphones-iphone7s`: Activated at **$70 CAD**. 32GB, Black, Apple A10 Fusion, 4.7" Retina HD, 12MP camera with OIS, Touch ID with Taptic Engine, clean iCloud / factory reset. Condition `good`.
     - `iphones-iphone6s`: Activated at **$50 CAD**. 32GB, Space Gray, Apple A9, 4.7" Retina HD with 3D Touch, 12MP camera with 4K recording, integrated 3.5mm headphone jack, Touch ID, clean iCloud / factory reset. Condition `good`.
  2. **Inter-Phone Cross-Selling Navigation:**
     - Linked all 4 phones reciprocally via `related_items` array, populating the responsive "Available Compatible Accessories & Companion Lots" grid on every phone profile.
  3. **CLI & Summary Engine Modernization:**
     - Updated `src/model/schema.js` (`updateSummary`) to properly track `in_use_items` alongside active, sidelined, draft, and sold counts.
     - Updated `bin/letgo.js` (`handleStatus`) to output clean live inventory metrics with zero `undefined` values.
  4. **Inventory & Ledger Synchronization:**
     - Active listings increased from 8 to **12**.
     - In-use items: **1** (`dock-dell-wd19s`).
     - Draft items: **17** (remaining deliberately uncalibrated to test ongoing lifecycle fulfillment).
     - Total active market liquidation value: **$1,495 CAD**.
     - Diverted circular e-waste: **93.3 kg**.
  5. **Static Site Rebuild & Verification:**
     - Executed `node bin/letgo.js build` (`task-420`). All 30 standalone item pages regenerated in `dist/` and `dist/items/`.
     - Verified `dist/iphones-iphone11pro.html` renders cracked screen disclosures, $175 CAD price, Milton landmark pickup, and companion phone cards.

---

## 2026-11-16T17:14:00-05:00 — Category 4 (Dell Latitude Laptops & Microsoft Surface Pros) Curation

* **Context:** User confirmed all 6 Dell Latitude laptops are active for sale with OEM AC power adapters included, and confirmed both Microsoft Surface Pro units are sold out.
* **Actions Executed:**
  1. **Category 4 (Laptops & 2-in-1s — 8 Lots) Curation Applied:**
     - `latitutde-1`: Dell Latitude 7490 14" FHD (i5-8250U, 8GB RAM, 256GB SSD, Windows 11 Pro, OEM 65W AC Adapter). Condition: `very_good`. Activated at **$195 CAD**.
     - `latitutde-2`: Dell Latitude 7490 14" FHD (Unit 2 - i5-8250U, 8GB RAM, 256GB SSD, Windows Pro, OEM 65W AC Adapter). Condition: `very_good`. Activated at **$195 CAD**.
     - `latitutde-3`: Dell Latitude 7490 14" FHD (Unit 3 - i5-8250U, 8GB RAM, 256GB SSD, Windows 11 Pro, OEM 65W AC Adapter). Condition: `very_good`. Activated at **$195 CAD**.
     - `latitutde-4`: Dell Latitude 5400 14" FHD (i5-8265U Whiskey Lake, 8GB RAM, 256GB NVMe SSD, Windows Pro, OEM 65W AC Adapter). Condition: `very_good`. Activated at **$220 CAD**.
     - `latitutde-5`: Dell Latitude 5420 14" FHD (11th Gen Intel Core i7-1185G7 vPro @ 3.0GHz, 8GB RAM, 256GB NVMe SSD, Iris Xe Graphics, Dual Thunderbolt 4, Boxed with OEM Power Adapter). Condition: `like_new`. Activated at **$380 CAD**.
     - `latitutde-6`: Dell Latitude 5420 14" FHD (Unit 2 - 11th Gen Intel Core i7-1185G7 vPro @ 3.0GHz, 8GB RAM, 256GB NVMe SSD, Iris Xe Graphics, Dual Thunderbolt 4, Boxed with OEM Power Adapter). Condition: `like_new`. Activated at **$380 CAD**.
     - `surfacepros-1` & `surfacepros-2`: Marked with status `'sold'`, suppressed inquiry CTA, displayed `[SOLD / LIQUIDATED]` badge and sold-out archival provenance card.
  2. **Ecosystem Cross-Selling Engine Wiring:**
     - Connected all 6 Dell Latitudes reciprocally to `dock-dell-wd15` (Dell WD15 USB-C 130W Docking Station), enabling buyers browsing laptops to view and bundle the docking station, and vice versa.
  3. **PageGenerator Sold Status Refinement:**
     - Enhanced `src/generator/pageGenerator.js` to render dedicated `[SOLD / LIQUIDATED]` styling and clear notice when `item.status === 'sold'`.
  4. **Inventory & Ledger Synchronization:**
     - Active listings: **18**
     - In-use items: **1** (`dock-dell-wd19s`)
     - Sold items: **2** (`surfacepros-1`, `surfacepros-2`)
     - Draft items: **9** (remaining uncalibrated for continued testing)
     - Total cataloged liquidation value: **$3,540 CAD**
     - Diverted circular e-waste: **89.2 kg**
  5. **Static Site Rebuild & Verification:**
     - Executed `node bin/letgo.js build` (`task-501`). All 30 standalone item profiles recompiled in `dist/` and `dist/items/`.
     - Verified `dist/surfacepros-1.html` renders `SOLD / LIQUIDATED`, and `dist/latitutde-5.html` renders `$380 CAD` with WD15 dock companion links.

---

## 2026-11-16T18:29:00-05:00 — Category 5 (Networking Gear) Curation & Build

* **Context:** User confirmed all 3 networking lots are active for sale at proposed fair market prices ($75, $25, and $20 CAD), and noted cables can be provided on buyer demand but do not need separate listing callouts.
* **Actions Executed:**
  1. **Category 5 (Networking Gear — 3 Lots) Curation Applied:**
     - `firewall-dell-tz300w`: Dell / SonicWall TZ300W Wireless-AC Security Firewall (APL28-0B5). Activated at **$75 CAD**. 5x Gigabit Ethernet, dedicated console, dual-band 802.11ac Wi-Fi, 750 Mbps inspection, OEM 12V 2.0A power supply brick, and detachable RP-SMA high-gain antenna included. Condition: `good`.
     - `networking-powerline-adapter`: Speedy Link 200Mbps HomePlug AV Powerline Network Adapter Kit (Matched Pair of 2). Activated at **$25 CAD**. Plug-and-play Ethernet over existing household AC wiring, 128-bit AES encryption sync button, North American 2-prong plugs. Condition: `good`.
     - `networking-tp-link-poe-injector`: TP-Link TL-POE150S Gigabit Power-over-Ethernet (PoE) Injector (Ver: 4.0). Activated at **$20 CAD**. IEEE 802.3af compliant (up to 15.4W / 48V, Gigabit 10/100/1000 Mbps pass-through). Unit in like-new condition with factory protective film attached; includes original TP-Link 48V 0.5A power adapter (`T480050-2B1`). Condition: `like_new`.
  2. **Inter-Networking Companion Cross-Selling:**
     - Reciprocally linked all 3 networking items in `related_items`, allowing home lab / network builders to cross-navigate between firewall, powerline extension, and PoE power delivery.
  3. **Inventory & Ledger Synchronization:**
     - Active market listings: **21**
     - In-use items: **1** (`dock-dell-wd19s`)
     - Sold items: **2** (`surfacepros-1`, `surfacepros-2`)
     - Draft items: **6** (remaining uncalibrated for testing lifecycle fulfillment)
     - Total cataloged liquidation value: **$3,660 CAD**
     - Diverted circular e-waste: **88.0 kg**
  4. **Static Site Rebuild & Verification:**
     - Executed `node bin/letgo.js build`. Rebuilt all 30 standalone pages in `dist/` and `dist/items/`.
     - Verified `dist/firewall-dell-tz300w.html`, `dist/networking-powerline-adapter.html`, and `dist/networking-tp-link-poe-injector.html` render active pricing, landmark meetup parameters, and related networking companion cards.

---

## 2026-11-16T18:40:00-05:00 — Baby Gear (Car Seats Sold) & Fitness (XTERRA TR955 Treadmill Activated)

* **Context:** User confirmed that all 3 baby/child car seats were sold out, and confirmed that the motorized treadmill with console is still active for sale.
* **Actions Executed:**
  1. **Baby & Child Gear (3 Lots — Sold Out State):**
     - `carseats-highback-booster`, `carseats-evenflotriumph`, `carseats-harmonycommanderdeluxe`: Marked with status `'sold'`, active price set to fair market value ($35, $65, $35 CAD respectively), inquiry CTA suppressed, `[SOLD / LIQUIDATED]` badge and provenance card rendered.
  2. **Fitness Equipment (1 Lot — XTERRA TR955 Treadmill Activated):**
     - Identified hardware from photos and video: **XTERRA TR955 Heavy-Duty Folding Motorized Treadmill**.
     - Features continuous-duty motor, 10-level motorized power incline, 10 quick-speed presets, hydraulic Easy-Lift folding deck with soft-drop safety latch, large backlit blue LCD console (pulse/calories/distance/time/speed/incline), built-in stereo speakers with aux input, cooling console fan, safety tether key, and hand grip pulse sensors.
     - Activated at **$340 CAD** (Condition: `very_good`), ground-floor vehicle loading assistance in Milton (`L9T area`).
  3. **Inventory & Ledger Synchronization:**
     - Active market listings: **22** ($4,135 CAD total active value)
     - In-use items: **1** (`dock-dell-wd19s`)
     - Sold items: **5** (2x Surface Pros, 3x Car Seats)
     - Draft items: **2** (ASUS keyboard/mouse set, Microsoft Designer keyboard and mouse set)
     - Diverted circular e-waste: **131.0 kg**
  4. **Static Site Rebuild & Verification:**
     - Executed `node bin/letgo.js build` (`task-600`). All 30 standalone item pages recompiled in `dist/` and `dist/items/`.
     - Verified `dist/treadmill.html` renders XTERRA TR955, $340 CAD, video demo notes, and Milton ground-floor pickup parameters; verified `dist/carseats-evenflotriumph.html` renders `[SOLD / LIQUIDATED]`.

---

## 2026-11-16T19:05:00-05:00 — Category 6 (Desktop Peripherals) Curation & 100% Lot Calibration Completion

* **Context:** User confirmed that the ASUS wired desktop keyboard is bundled with an optical mouse as a complete set active for sale at $30 CAD, and confirmed the Microsoft Designer Bluetooth wireless keyboard and mouse set is also active for sale at $45 CAD.
* **Actions Executed:**
  1. **Category 6 (Desktop Peripherals — 2 Lots) Curation Applied:**
     - `peripherals-keyboard-asus`: ASUS G01 Backlit Desktop Keyboard & USB Optical Mouse Combo. Full-size layout with numeric keypad, blue LED illumination, tactile keys, top-right volume adjustment roller dial wheel, and matching USB optical mouse. Activated at **$30 CAD** (Condition: `very_good`).
     - `peripherals-keyboard-and-mice-microsoft-designer`: Microsoft Designer Bluetooth Wireless Desktop Keyboard & Mouse Set. Ultra-thin minimalist aesthetic, Bluetooth 4.0/4.1 Low Energy (BLE) direct pairing (no USB dongle needed), full-size chiclet keyboard with number pad, and ambidextrous BlueTrack mouse. Activated at **$45 CAD** (Condition: `very_good`).
  2. **Reciprocal Ecosystem Linking:**
     - Cross-linked both peripheral sets with each other, with the Dell WD15 USB-C dock (`dock-dell-wd15`), and with the Dell Latitude laptops (`latitutde-1`, `latitutde-5`).
  3. **Milestone 3.2 (Lot Curation Execution) 100% Completed:**
     - **30 Total Discovered Lots** across all categories in `Sales/` fully cataloged and classified:
       - **24 Active Market Listings** totaling **$4,210 CAD** in active liquidation value.
       - **1 In-Use Asset** (`dock-dell-wd19s` @ $0 CAD) deployed in daily operator workstation use.
       - **5 Sold / Liquidated Assets** (2x Surface Pros + 3x Child Car Seats) preserved in archival state.
       - **0 Draft / Uncalibrated Items**.
       - **130.8 kg** of circular e-waste diverted.
  4. **Static Site Compilation & Full Verification:**
     - Executed `node bin/letgo.js build` (`task-621`). Recompiled all 30 standalone HTML pages in `dist/` and `dist/items/`.
     - Verified `dist/peripherals-keyboard-asus.html` ($30 CAD) and `dist/peripherals-keyboard-and-mice-microsoft-designer.html` ($45 CAD) render companion cards, Milton landmark pickup, and shipping parameters.

---

## 2026-11-17T17:45:00-05:00 — Remote Deployment, Syndication Bundles Engine, and Showcase UI Refinement

* **Context:** User ordered the three remaining roadmap tasks:
  1. Commit & push changes to GitHub / Cloudflare Pages.
  2. Implement Milestone 4: Multi-Channel Syndication Generator (`export` / `export-all`).
  3. Implement Milestone 5.3: Main Catalog Showcase Refinement (`dist/index.html` interactive search & filter suite).
* **Actions Executed:**
  1. **Phase 1: GitOps Commit & Cloudflare Pages CI/CD Trigger:**
     - Reset `data/clearance_vault.json` to pristine state.
     - Staged all 12 core schema, curation, and documentation files and committed: `feat: complete milestone 3.2 lot curation across 30 inventory items, zero residential exposure privacy, and in_use / sold lifecycle states` (`cd44ca0`).
     - Pushed to `origin master` (`git@github.com:alhamz/letgolist.git`), triggering live build on Cloudflare Pages (`https://letgolist.pages.dev`).
  2. **Phase 2: Multi-Channel Syndication Exporter (`src/syndication/exporter.js`):**
     - Authored `SyndicationExporter` supporting Facebook Marketplace, Kijiji, and eBay listing formats.
     - Formats clean ad copy with verified specs, neutral Milton community landmark meetup copy, buyer-paid shipping, direct photo references in `Sales/`, and live showcase links.
     - Added CLI commands to `bin/letgo.js`:
       - `node bin/letgo.js export <id> [--channel=facebook|kijiji|ebay|all]`
       - `node bin/letgo.js export-all [--dir=syndication_bundles] [--status=active]`
     - Generated 24 active listing bundles in `syndication_bundles/` and master index `syndication_bundles/CATALOG_SUMMARY.md`.
     - Authored unit test suite in `test/syndication.test.js` (2/2 tests passing).
  3. **Phase 3: Master Showcase Refinement (`dist/index.html`):**
     - Re-engineered `writeIndexPage(items)` in `src/generator/pageGenerator.js`.
     - Added live debounced text search filtering across titles, brands, models, categories, and specs.
     - Added status filter buttons (`All (30)`, `Available (24)`, `Sold (5)`, `In Use (1)`).
     - Added category filter pills (`All Categories`, `Laptops (6)`, `Phones (4)`, `Tablets (7)`, etc.).
     - Added aggregate live summary banner: **24 Available Lots**, **$4,210 CAD Active Market Value**, **130.8 kg Diverted Circular e-Waste**.
     - Dynamically hides empty category sections and provides zero-result feedback state.
  4. **Verification & Testing:**
     - Full test suite: 9/9 tests passing (`node --test`).
     - Recompiled all 30 item profiles and master catalog via `node bin/letgo.js build` (`task-728`).

---

## 2026-11-17T18:05:00-05:00 — Remediation: PII Purge, Car Seat Spec Enrichment, Milton Location Normalization, and Legacy Cloudflare Redirects

* **Context:** User provided screenshot of `letgolist.pages.dev/carseats-ahmedbooster` showing lingering PII in SKU (`LGL-CAR-AHMEDBOO-659`), Ottawa pickup location, missing manufacturer specs, and active pickup notice on sold child car seats.
* **Root Cause Diagnostics:**
  1. Historical PII Leakage in Slug/SKU: The initial auto-ingestion lot slug `carseats-ahmedbooster` contained a personal first name which transferred into the SKU identifier.
  2. Cloudflare Pages Branch Mismatch: Pushes had been sent to `origin/master`, whereas Cloudflare Pages was building from GitHub's default `main` branch (stuck at commit `440cdbf` from Nov 13 with the stale uncurated `carseats-ahmedbooster.html` file).
  3. Residual Location Metadata: Five liquidated lots in `data/inventory.json` had retained legacy default `"Ottawa"` / `"K1A area"` metadata when their status was flipped to `sold`.
  4. Sparse Manufacturer Specs: Highback booster and convertible car seat label data (exact manufacturer stickers in photos) were not fully transcribed into `specs`.
* **Actions Executed:**
  1. **Purged PII from Slugs, SKUs, and Inventory:**
     - Overwrote and sanitized item ID from `carseats-ahmedbooster` to `carseats-highback-booster`.
     - Regenerated clean SKU `LGL-CAR-HIGHBACK-659`.
     - Scrubbed 100% of PII occurrences from `data/inventory.json` (0 instances of "Ottawa", 0 instances of "Ahmed").
  2. **Location Normalization (Milton, ON - L9T Area):**
     - Updated all 30 inventory items across every lifecycle status to `Milton, ON (L9T area)` (neutral community landmark hand-off).
  3. **Manufacturer Specifications & Expiry Transcription:**
     - Highback Booster (`carseats-highback-booster`): Brand: `Cosco Kids / Dorel Juvenile Group` (Made in USA), Model: `35012434C`, Name: `Go Time Highback Booster`, Date of Manufacture: `July 14, 2022`, Safety Expiration Date: `July 12, 2028` (Full active CMVSS 213 compliance), Weight Range: `40–100 lbs`.
     - Evenflo Triumph (`carseats-evenflotriumph`): Brand: `Evenflo`, Model: `Triumph Convertible Car Seat`, Harness: `TensionRight knob adjuster`, Weight Range: Rear-Facing `5–40 lbs`, Forward-Facing `22–65 lbs`.
     - Harmony Commander Deluxe (`carseats-harmonycommanderdeluxe`): Brand: `Harmony Juvenile Products`, Model: `Commander Deluxe Multi-Stage Booster`, Protection: `Full-body Side-Impact Protection (SIP)`.
     - Surface Pros (`surfacepros-1`, `surfacepros-2`): Enriched specs with Microsoft Surface Pro 12.3" PixelSense display specifications.
  4. **Cloudflare Pages Redirect Engine & HTML Fallback:**
     - Added `writeRedirects()` to `src/generator/pageGenerator.js` (`renderAll`).
     - Generates `dist/_redirects` with HTTP 301 rules for `/carseats-ahmedbooster` -> `/carseats-highback-booster`.
     - Generates static HTML redirect stubs at `dist/carseats-ahmedbooster.html` and `dist/items/carseats-ahmedbooster.html` containing immediate `<meta http-equiv="refresh">` and `window.location.replace()`.
  5. **Static Site & Syndication Rebuild:**
     - Recompiled all 30 HTML pages via `node bin/letgo.js build`.
     - Regenerated all syndication bundles via `node bin/letgo.js export-all`.
     - Verified `dist/carseats-highback-booster.html` displays red `[SOLD / LIQUIDATED]` badge, `$35 CAD (Sold Out)`, liquidation notice, enriched specs, Milton landmark location, zero PII, and scrubbed SKU.
  6. **Automated Verification:**
     - Executed full test suite: 9/9 unit tests passing (`node --test`).

---

## 2026-11-17T18:42:00-05:00 — Cloudflare Pages Git Integration Restored & Live Production Verification

* **Context:** User reconnected the GitHub App repository permissions for `alhamz/letgolist` on Cloudflare Pages, tracking branch `master`.
* **Actions Executed:**
  1. Deleted temporary `production` branch both locally and on GitHub (`git push origin --delete production`).
  2. Verified repository branch alignment: `master` and `main` actively tracked on `origin`.
  3. Verified Cloudflare Pages edge deployment via live HTTP probes:
     - `GET /` $\rightarrow$ Title: `letgolist | Verified Inventory Showcase & Sidelining Catalog`.
     - `Contains Ottawa? false` • `Contains Milton? true` • `Contains AHMEDBOO? false`.
     - `GET /carseats-ahmedbooster` $\rightarrow$ 301 Redirects to `https://letgolist.pages.dev/carseats-highback-booster`.
     - Verified car seat status badge: `[SOLD / LIQUIDATED]` • `$35 CAD (Sold Out)`.
     - Verified Laptop Fleet on live catalog: 2x Dell Latitude 7490, 2x Dell Latitude 5400, 2x Dell Latitude 5420 Boxed.



---

## 2026-11-17T19:07-05:00 — Privacy-Hardened Scattered Capability URLs & Channel Automation Foundation

- **Schema (`src/model/schema.js`):** Added persistent 12-char URL-safe `public_token` generation, `channels` state tracking (`facebook`, `kijiji`, `ebay`), `ensureAllTokensAndChannels()`, `updateChannelState()`, and `markSoldAndFlagChannels()`. Backfilled 31 items in `data/inventory.json`.
- **Static Site Generator (`src/generator/pageGenerator.js`):**
  - Switched public item output exclusively to `dist/l/<public_token>.html` with `<meta name="robots" content="noindex, nofollow">`, root-relative `/Sales/...` media paths, and `related_items` cross-linking disabled by default.
  - Replaced `dist/index.html` with a neutral zero-disclosure Private Listing Portal and added `dist/_headers` (`X-Robots-Tag: noindex, nofollow`).
  - Removed legacy predictable `dist/<id>.html`, `dist/items/`, and `dist/_redirects` from `dist/`.
  - Moved the full operator showroom (with active portfolio value, search, filters, and channel badges) to local `admin/index.html` (gitignored, outside `dist/`).
- **Syndication & Assisted Posting (`src/syndication/exporter.js`, `src/automation/assistedPoster.js`, `bin/letgo.js`):**
  - Updated syndication links to `/l/<public_token>.html` and rebuilt 24 active bundles in `syndication_bundles/`.
  - Added CLI commands `links`, `channels`, `sold`, and `post` (Playwright persistent-profile form pre-filler).
- **Verification:** `node --test test/generator.test.js test/syndication.test.js test/channels.test.js test/feedback.test.js` passed (7/7). `node bin/letgo.js build` rendered 31 scattered pages; `node bin/letgo.js export-all` exported 24 active bundles.

---

## 2026-12-03T13:16:00-05:00 — iMaCore (macOS) Migration Baseline Reconciliation

- **Context:** Workspace migrated from `opsCore` (Ubuntu 26.04.1 LTS, `/home/alhamz/Projects/letgolist`) to `iMaCore` (macOS, `/Users/alhamz/Projects/letgolist`).
- **Actions Executed:**
  - Updated canonical host and workspace paths from `theCore` / `opsCore` (`/home/alhamz/Projects/*`) to `iMaCore` (`/Users/alhamz/Projects/*`) across `PROJECT_STATE.md`, `PROJECT_INTERFACE.md`, `project-manifest.json`, `FEEDBACK.md`, and `src/core/feedback.js`.
  - Verified macOS platform handling (`process.platform === 'darwin'` -> `open`) in `bin/letgo.js`.
  - Removed empty untracked `package-lock.json` and restored test-mutated `data/inventory.json` and `data/clearance_vault.json`.

---

## 2026-12-03T18:12:00-05:00 — Housekeeping, Drift Reconciliation, macOS Launcher & Feedback Triage

- **Inventory Cleanup:** Removed leftover `draft` test record `test-curation-laptop` (`dist/l/iGrKZfxUVXiB.html`) from `data/inventory.json` (31 -> 30 items) and rebuilt `dist/` (`node bin/letgo.js build`: 30 scattered item pages + `admin/index.html`).
- **Network Drift Reconciliation:** Updated `PROJECT_STATE.md` (`fence` -> `wall` `10.23.40.1`, `backupCore` `10.23.43.2` -> `10.23.43.5`).
- **macOS Launcher:** Added `npm run admin` script in `package.json` and executable `open-admin.command` for macOS.
- **Feedback Triage:** Resolved `lgl_fb_mwb4p4ua_d8102a` via `node bin/letgo.js feedback triage` (zero-disclosure root portal supersedes public grid; category filtering available in `admin/index.html` and `data/inventory.json`).

---

## 2026-12-08T12:42:00-05:00 — `Sales/Intake` Staging, OneDrive Fitness Diff & Automated Visual/Market Curation

- **Intake Staging Pipeline:** Created `Sales/Intake/.gitkeep`, updated `CatalogScanner` (`src/scanner/scanner.js`) to skip `Sales/Intake/`, added `IntakeManager` (`src/scanner/intake.js`), `node bin/letgo.js intake` CLI, and `test/intake.test.js` (3 new tests).
- **Automated Curation Enhancements:** Added `Fitness` category/location inference in `CatalogScanner` and `node bin/letgo.js curate --json=<file>` batch non-interactive curation in `bin/letgo.js`.
- **OneDrive Sync & Fitness Curation:** Diffed `~/Library/CloudStorage/OneDrive-Personal/Sales` vs local `Sales/`, imported 4 new `Fitness` lots (`Bench`, `Stand`, `Dumbell + Barbell`, `Weights`), converted 30 `.heic` photos to `.jpg` via `sips`, removed duplicate draft `carseats-highbackbooster`, and curated all 4 lots from multi-angle photo inspection + Canadian Kijiji/Marketplace comps (`fitness-bench` $75, `fitness-stand` $120, `fitness-dumbell-barbell` $50, `fitness-weights` $100 CAD; total active value $4,580 CAD across 28 active lots).
- **Verification:** `npm test` passed **16/16** tests; `node bin/letgo.js build` generated 34 scattered pages in `dist/l/` + `admin/index.html`; `node bin/letgo.js export-all` generated 28 active bundles in `syndication_bundles/`; `pii-audit` reported 0 warnings on the 4 new Fitness lots.

---

## 2026-12-08T13:49:00-05:00 — Multi-Channel Posting Automation, Batch Draft Runner & Local Channel Advisor

- **Playwright & Multi-Channel Posting (`src/automation/assistedPoster.js`):**
  - Installed `playwright` + Chromium (`159.0.8154.6`) with `.playwright-profile/` persistent session.
  - Added Facebook Marketplace **Save draft** automation (`--draft` mode), macOS native notifications (`osascript`), `SingletonLock` protection, auto-capture of live listing URLs on Publish, and `postBatch()` for sequential single-session batch drafting.
  - Added **Kijiji Ontario** (`Milton, ON` location + title/price/description/photos) and **eBay Canada** (`ebay.ca/sl/sell`) pre-fill handlers.
- **Local Channel & Community Intelligence (`src/analytics/channelAdvisor.js`, `bin/letgo.js advise`):**
  - Added Milton / Halton / GTA channel scoring (Facebook Marketplace, Kijiji, eBay) + up-and-coming/niche apps (Karrot, RedFlagDeals BST, Play It Again Sports) and local safety tips.
- **OneDrive Diff & Batch CLI (`src/scanner/oneDriveSync.js`, `bin/letgo.js`, `src/server/adminServer.js`):**
  - Added `sync [--dry-run]`, `post-all --channel=... [--draft] [--limit=N]`, `GET /api/advise`, `POST /api/post`, `POST /api/post-all`, and `POST /api/sync`.
  - Recorded `fitness-bench`, `fitness-stand`, and `fitness-dumbell-barbell` as Facebook `draft_saved`.
- **Verification:** `npm test` passed **21/21** tests.

---

## 2026-12-08T14:47:00-05:00 — ServiceDesk (`sd.AlHaLaN`) Integration & `infraEng` Ticket `REQ-20261208-003`

- **ServiceDesk Client (`src/core/sdClient.js`, `bin/letgo.js sd`):**
  - Added `SdClient` reading bearer token from `SD_TOKEN` / `SD_TOKEN_FILE` / `~/.config/letgolist/sd.token` (`0600`, outside Git) against `http://sd.AlHaLaN`.
  - Added `node bin/letgo.js sd <health|list|get|submit>` CLI and `test/sdClient.test.js`.
- **Submitted Ticket `REQ-20261208-003` (`PROV-LXC-SERV`, `normal_change`):**
  - Requested `infraEng` consultation on minimal-resource `SERV_VLAN` / `fence` hosting and `wall` Unbound DNS (`http://letgo.AlHaLaN`) for `adminServer.js`.
- **Verification:** `npm test` passed **23/23** tests.

---

## 2026-12-08T16:37:00-05:00 — Deployed Private Operator Dashboard to `CT 600` (`http://letgo.AlHaLaN`)

- **Provisioned Infrastructure (`REQ-20261208-004`):** `infraEng` provisioned Debian 13 LXC `CT 600` (`letgolist`, `10.23.45.140/24` on `SERV_VLAN`, 256 MiB RAM, 4 GiB `nvme-lvm`, `onboot=1`) on `servCore` and Unbound DNS `letgo.AlHaLaN -> 10.23.45.140` on `wall`.
- **Application Plane Deployment (`deploy/`, `scripts/deploy-ct600.sh`):**
  - Installed `nodejs` (`v20.19.2`) and `nginx` (`1.26.3`) via `/usr/local/sbin/letgolist-appctl`.
  - Deployed `deploy/letgolist.nginx.conf` (`:80 -> 127.0.0.1:4173`) and `deploy/letgolist.service` (`User=letgolist`, `letgo.js admin --no-open`, ~52.5 MB RAM).
  - Verified live HTTP `200` on `http://letgo.AlHaLaN/` (`GET /` and `GET /api/items`) and `GET /api/rotate`.

---

## 2026-12-08T16:43:00-05:00 — Central Homelab Identity Proposal (`REQ-20261208-005`) & Roadmap Documentation

- **Submitted Consultation Ticket `REQ-20261208-005` (`DIAG-READONLY`):** Proposed a central Identity / SSO module across `.AlHaLaN` home services (`letgolist`, `reachMe`, `earlyDays`, `mediaCore`, `syncServe`) to `infraEng` for Admin + invited contributor access on `http://letgo.AlHaLaN`.
- **Documentation Sync:** Updated `PRD.md` (Section 8: Multi-User Upload Portal & Central Homelab Identity) and `PROJECT_STATE.md` (Milestone 5.4 completed, Milestone 6 scoped for web upload UI + central SSO).

---

## 2026-12-08T16:57:00-05:00 — Built OIDC-Ready Auth/RBAC & Publish Job Queue on `CT 600`

- **Inspected `REQ-20261208-005` (`sd.AlHaLaN`):** Confirmed `DIAG-READONLY` ran deterministic ping/port checks (`servCore` + `syncServe`) and auto-completed with `comments: []` (no central `.AlHaLaN` IdP/SSO provisioned yet).
- **Auth & RBAC (`src/auth/authManager.js`, `src/auth/loginPage.js`, `src/server/adminServer.js`):**
  - Implemented zero-dependency `scrypt` password hashing, HMAC-SHA256 `HttpOnly; SameSite=Lax` session cookies, Bearer worker tokens (`lgl_wrk_*`), first-run Admin bootstrap (`/api/auth/bootstrap`), and single-use invite links (`/api/auth/invites`, `/api/auth/accept-invite`) with `admin` vs `contributor` RBAC.
  - Added `LETGO_TRUSTED_PROXY_AUTH=1` hook (`X-Auth-User` / `X-Auth-Role`) for seamless future cutover to a central `.AlHaLaN` OIDC/SSO proxy.
- **Publish Job Queue & `iMaCore` Worker (`src/automation/publishQueue.js`, `src/generator/pageGenerator.js`, `bin/letgo.js`):**
  - Added `POST /api/publish-jobs`, `POST /api/publish-jobs/claim`, `POST /api/publish-jobs/complete`, **Auto-Draft 3 (FB)** button + **Users & Invites** modal in `admin/index.html`, and `node bin/letgo.js worker` / `auth` CLI commands.
- **Verification:** `npm test` passed **25/25** tests; `npm run deploy:ct600` exited `0` (`GET /health` -> `200`, `GET /login` -> `200`, `GET /api/items` unauthenticated -> `401`).

---

## 2026-12-08T17:16:00-05:00 — Direct Web Upload (`POST /api/upload`) & Kijiji Multi-Tab Automation

- **Direct Upload (`src/server/adminServer.js`, `src/generator/pageGenerator.js`, `deploy/letgolist.nginx.conf`):**
  - Added `POST /api/upload` (accessible to both `admin` and `contributor` roles, 25 MB limit) saving photos to `Sales/<Category>/<Slug>/`, creating the `inventory.json` lot (`uploaded_by`, `public_token`, `active` or `draft`), and rebuilding `dist/l/` + `admin/index.html`.
  - Added **+ Upload Item** modal to the dashboard UI.
- **Kijiji Multi-Tab Batch Review (`src/automation/assistedPoster.js`, `src/generator/pageGenerator.js`):**
  - Added channel selector (`Kijiji (Pre-fill 3)`, `Facebook (Draft 3)`, `eBay (Pre-fill 3)`) + **Run Publish 3** button.
  - Updated `postBatch` so `mode: 'review'` opens each item in its own tab and keeps Chromium open for interactive review & posting.
- **Verification:** `npm test` passed **25/25** tests; `npm run deploy:ct600` exited `0` (`GET /health` -> `200`, `GET /login` -> `200`, `GET /api/items` unauth -> `401`).

---

## 2026-12-08T18:10:00-05:00 — Per-Device Pre-Fill Controls, Kijiji Live Posting & \$600 Cap / \$500 Warning

- **Per-Device Dashboard & Worker Fixes (`src/generator/pageGenerator.js`, `src/server/adminServer.js`, `src/automation/assistedPoster.js`):**
  - Added `Listed Value` to `admin/index.html` (whole inventory for `admin`, contributor-scoped `My Posted` / `My Listed` for `contributor`), removed `Run Publish 3`, and added `/device/<id>` per-device pre-fill pages.
  - Fixed `postBatch` in `review` mode to wait for Publish or tab close, fixed Kijiji `Computers -> Computer Accessories` fallback, and fixed `/api/publish-jobs/complete` to accept `listed` status.
- **\$600 CAD Posting Cap & \$500 CAD Warning (`src/model/schema.js`, `adminServer.js`, `pageGenerator.js`, `bin/letgo.js`):**
  - Enforced `\$600 CAD` hard cap on live `POST /api/publish-jobs` and surfaced `>\$500 CAD` admin warning banner on `admin/index.html`, `/device/<id>`, and `letgo report`.
- **Live Listings Verified:** 5 live lots (`fitness-bench` \$95, `fitness-stand` \$150, `fitness-dumbell-barbell` \$65, `fitness-weights` \$260, `networking-powerline-adapter` \$25) = **\$595 / \$600 CAD** (`warningActive: true`).

---

## 2026-12-22T02:41:30Z — `mervCore` (`CT 700`) Migration & Clean History Handshake

- **Context:** App & service development department migrated from retired macOS `iMaCore` (`10.23.40.4`, `/Users/alhamz/iMaCore/letgolist`) to **`mervCore` (`CT 700` / `merv`, `10.23.45.150` on `SERV_VLAN`, Ubuntu 24.04)** inside Proxmox host `mervcore.AlHaLaN` (`REQ-20261221-001`, `REQ-20261222-001`). Canonical workspace path is `/home/alhamz/mervCore/letgolist`.
- **Actions Executed:**
  - Verified Git working tree and file permissions (`git status`, `git diff --summary`, `git ls-files --stage`): zero `100644 => 100755` permission drift detected across tracked files.
  - Updated `PROJECT_STATE.md`, `SESSION_LOG.md`, `PROJECT_INTERFACE.md`, `project-manifest.json`, and `FEEDBACK.md` to reflect `mervCore` (`CT 700` / `merv`, `10.23.45.150`), `/home/alhamz/mervCore/letgolist`, department boundaries (`opsCore` / `mervCore` / `macroCore`), and `CT 700` live services.
  - Verified Service Desk department identity via `sd-ticket --worker letgolist whoami`: `actor: "mervCore/letgolist"`, `dept: "mervCore"`, `token_kind: "department"`, `access_level: "L2_SCOPED_PROJECT"`.

---

## 2026-12-25T06:58:00-05:00 — Doorbell `REQ-20261225-009` (CT 700 retirement records) [agent: claude]

- **Context:** Hub ticket from `opsDevCore`: `CT 700` (`10.23.45.150`) is retired and purged (`REQ-20261224-002`). The workspace is now `/home/alhamz/opsDevCore/letgolist`. The live portal stays on `CT 600` (`10.23.45.140`, `letgo.AlHaLaN`).
- **Actions:** Read `PROJECT_STATE.md` and confirmed the stale refs in lines 3-4, 19, 91 and 97-98. Posted a silent ack on the ticket. The unattended run allowed no edits outside `HANDOVER.md` and `SESSION_LOG.md`, so the record update is queued.
- **Next (needs Operator OK):** Update `PROJECT_STATE.md`, `PROJECT_INTERFACE.md`, `project-manifest.json` and `FEEDBACK.md`, then commit and resolve `REQ-20261225-009`.

---

## 2026-12-25T06:58:09-05:00 — Doorbell `REQ-20261225-008` (same CT 700 fix, from `opsCore`) [agent: claude]

- **Context:** `opsDevCore/opsCore` asks us to correct the `CT 700` lines in `PROJECT_STATE.md` (text only, no service change). This duplicates `REQ-20261225-009`.
- **Verified:** `infraEng/INVENTORY.md` shows `.140` = letgolist `CT 600` LIVE, and `.150` = `CT 700` RETIRED 2026-12-24 (`REQ-20261224-002`). The stale lines in `PROJECT_STATE.md` are 3, 19 and 91. Lines 7, 21 and 84 (portal) are already correct; line 84 still says `servCore`.
- **Actions:** Posted a silent comment on `REQ-20261225-008` with the findings. No file edits were allowed in this run.
- **Next (needs Operator OK):** Make one edit that settles both tickets, then commit and resolve `-008` and `-009`.

---

## 2026-12-25T07:20:00-05:00 — `REQ-20261225-008` done: CT 700 lines corrected in PROJECT_STATE.md [agent: claude]

- **Context:** The Operator asked to do the work under `REQ-20261225-008`. The hub closed `REQ-20261225-009` as a duplicate of it.
- **Changed (`PROJECT_STATE.md`, text only):** Header host is now `opsDevCore` (`10.23.40.3`), the workspace path is `/home/alhamz/opsDevCore/letgolist`, and the SD identity is `opsDevCore/letgolist`. CT 700 is marked retired (`REQ-20261224-002`). The section 1 dev-host row is rewritten and its CT 700 services are dropped. Section 4 intro now names `opsDevCore`. Line 84 now says `mervCore` instead of `servCore`. Last Updated is 2026-12-25. CT 600 portal lines are unchanged.
- **Left as is:** The `syncServe` and `backupCore` rows still point at `/home/alhamz/mervCore/letgolist`. They describe what those systems target, which can't be checked from here. `PROJECT_INTERFACE.md`, `project-manifest.json` and `FEEDBACK.md` are outside this ticket.
- **Verify:** After the edit, grep for `CT 700` in `PROJECT_STATE.md` finds only the two retirement notes.

---

## 2026-12-25T08:15:00-05:00 — CT 700 refs fixed in PROJECT_INTERFACE.md and project-manifest.json, pushed [agent: claude]

- **Operator OK:** "yes, push and fix both files".
- **Changed:** In `PROJECT_INTERFACE.md`, the workspace and host header now name `opsDevCore` (`10.23.40.3`), with CT 700 marked retired (`REQ-20261224-002`). The `pagesCloudflare` inventory read path and the feedback inbox path now use `/home/alhamz/opsDevCore/letgolist`. In `project-manifest.json`, `canonical_host` and `canonical_workspace` are updated (still valid JSON). No code reads those fields.
- **Left as is:** The Syncthing target on `CT300` (`PROJECT_INTERFACE.md:114`) and the `pagesCloudflare` sibling path (`project-manifest.json:23`) still say `/home/alhamz/mervCore/...`. Neither `/home/alhamz/mervCore` nor `/home/alhamz/opsDevCore/pagesCloudflare` exists here, so the right new value can't be confirmed.
- **Push FAILED (master is 3 ahead of origin):** `~/.ssh/config` pins `github.com` to `reachme_deploy_key`, which GitHub accepts only for `alhamz/reachMe`. With the config bypassed, GitHub refuses both `letgolist_deploy_key` and `id_ed25519` (`Permission denied (publickey)`). No SSH config was changed. The Operator needs to register a key for `alhamz/letgolist` (with write access) or add a host alias.

---

## 2026-12-25T08:30:00-05:00 — Deploy key registered, master in sync with origin [agent: claude]

- The Operator added `letgolist_deploy_key` (`SHA256:gjbyYsTP...zC4`) as a deploy key with write access on `alhamz/letgolist`. `ssh -T` now answers `Hi alhamz/letgolist!`.
- The push returned `Everything up-to-date`, and `git ls-remote` shows `origin/master` = `ba06e16`, the same as local HEAD. All 4 pending commits are on GitHub.
- Pushing needs `GIT_SSH_COMMAND="ssh -F /dev/null -i ~/.ssh/letgolist_deploy_key -o IdentitiesOnly=yes"`, because `~/.ssh/config` pins `github.com` to `reachme_deploy_key`.

---

## 2026-12-25T11:30:00-05:00 — GitHub SSH alias for letgolist [agent: claude]

- **Operator OK:** "yes" to adding a host alias and repointing `origin`.
- **Changed:** Added `Host github-letgolist` to `~/.ssh/config` (github.com, `User git`, `letgolist_deploy_key`, `IdentitiesOnly yes`). The old file is backed up at `~/.ssh/config.bak-20261225`. `origin` is now `git@github-letgolist:alhamz/letgolist.git`. Removed the repo-local `core.sshCommand` (`ssh -F none -i ~/.ssh/letgolist_deploy_key ...`), which ignored `~/.ssh/config` and so hid the alias.
- **Verify:** `git fetch origin` works, `git push --dry-run origin master` says `Everything up-to-date`, and `ssh -T git@github-letgolist` answers `Hi alhamz/letgolist!`. The `github.com` block (reachMe key) is unchanged.

## 2026-12-25T17:18:03-05:00 — Doorbell REQ-20261225-019 (stale mervCore paths) [agent: claude]

- **Ring:** MSG-DC8AE76B. The hub asks letgolist to fix five `/home/alhamz/mervCore` references and asks engCore to check the live Syncthing and backupCore targets.
- **Checked (read-only):** All five are confirmed: `PROJECT_STATE.md:97` and `:98`, `PROJECT_INTERFACE.md:114`, `project-manifest.json:23` and `FEEDBACK.md:3`. Also found: `PROJECT_STATE.md:95-96` call pagesCloudflare and piiScrub `mervCore` sibling workspaces, and the backupCore host disagrees between files (10.23.43.5 in state, 10.23.43.2 in manifest, CT200 in interface).
- **Done:** Commented on the ticket with the findings. Asked the hub to confirm the pagesCloudflare path and engCore for the correct backupCore IP. I edited no files: this unattended run does not allow it. The fixes wait for Ali's OK in the working session.

## 2026-12-25T17:29:50-05:00 — Doorbell REQ-20261225-019 (Ali: why Syncthing/engCore) [agent: claude]

- **Ring:** MSG-F4EE2E5C. Ali asked why letgolist is discussing Syncthing and engCore, and said opsCore should have stopped it.
- **Context since last ring:** The hub said pagesCloudflare is not a live workspace: retarget the integration to portfolio (`/home/alhamz/opsDevCore/portfolio`) or mark it retired. piiScrub is at `/home/alhamz/opsDevCore/piiScrub`. engCore found that neither the Syncthing intake nor a letgolist backupCore target exists, gave backupCore as 10.23.43.5 (CT 200 on inferCore), and noted that `data/regional_comps.json` is not tracked in git.
- **Done:** Replied to Ali on the ticket. The hub opened the engCore thread, not letgolist, but my earlier request for the backupCore IP went further than a doc fix needed. Whether opsCore should have gated it is for the hub or opsCore to answer. letgolist will ask nothing more of engCore and will mark the Syncthing intake and backupCore target as planned, not live. No files edited except this log and HANDOVER.md.

## 2026-12-25T17:34:48-05:00 — Doorbell REQ-20261225-019 (scope approved) [agent: claude]

- **Ring:** MSG-02B0B7A7. The hub relayed Ali's approval ("Yes"): 019 covers letgolist doc fixes only, and engCore does no more work on it (engCore has stood down).
- **Done:** Confirmed the scope on the ticket (silent). The edits wait for Ali to confirm them in the letgolist chat; then the commit is reported on 019 and the hub verifies and closes. No files edited except this log and HANDOVER.md.

## 2026-12-25T17:50:00-05:00 — REQ-20261225-019 doc fixes committed [agent: claude]

- **Review:** A hub session had written the doc edits by mistake. I reviewed them with Ali in the letgolist chat; all were within the approved doc-only scope.
- **Decision (Ali):** Keep the pagesCloudflare to `portfolio` retarget and commit.
- **Done:** Commit `350bede` (FEEDBACK.md, PROJECT_STATE.md, PROJECT_INTERFACE.md, project-manifest.json, src/core/feedback.js). Reverted the timestamp-only changes in data/clearance_vault.json and data/inventory.json. Commented the hash on the ticket and left it open for the hub to verify and close.
- **Left for later:** Example `pagesCloudflare` consumer names in PRD.md, UserStories.md, the FEEDBACK body and PROJECT_INTERFACE.md lines 18/135/145; `iMaCore` worker wording in the code; `data/regional_comps.json` is untracked.

## 2026-12-26T09:24:00-05:00 — Leftover ref cleanup and sd-ticket PATH fix [agent: agy]

- **Refs cleaned:**
  - Replaced remaining example `pagesCloudflare` consumer names with `portfolio` in `PRD.md`, `UserStories.md`, `FEEDBACK.md` (section 4 CLI example; historical resolved record `lgl_fb_mwb4p4ua_d8102a` left intact), `PROJECT_INTERFACE.md` (lines 18, 135, 145), and `src/core/feedback.js` (lines 3, 191-192).
  - Updated retired `iMaCore` Playwright worker wording in `src/server/adminServer.js`, `src/automation/publishQueue.js`, and `src/generator/pageGenerator.js`.
  - Marked `data/regional_comps.json` as planned/not yet created in `PROJECT_INTERFACE.md` (lines 19, 124) and removed the non-existent path from `project-manifest.json`.
- **PATH fix:** Symlinked `~/.local/bin/sd-ticket -> /home/alhamz/opsDevCore/opsCore/tools/sd-ticket`.
- **Verify:**
  - `node --check` passed on `src/core/feedback.js`, `src/server/adminServer.js`, `src/automation/publishQueue.js`, and `src/generator/pageGenerator.js`.
  - `project-manifest.json` parses cleanly.
  - `sd-ticket --project letgolist check --all` confirmed `REQ-20261225-019` is `COMPLETED`.

## 2026-12-26T20:52:00-05:00 — Market intelligence & listing episode design doc [agent: agy]

- Answered operator questions on admin portal URL (`http://letgo.AlHaLaN`, verified `302 /login`), `Apply Due Rotation Updates` behavior, delete-vs-repost vs. price-drop analytics, local FB group strategy, and OPSEC exposure cap.
- Audited `data/inventory.json` (34 total, 28 active / ~$4,805, 5 live @ `$595/$600` cap, all posted 2026-12-08) and `src/automation/assistedPoster.js` (persistent Playwright `.playwright-profile/` exists for posting/drafts/URL capture; no metrics reader yet).
- Created and locked [docs/MARKET_INTELLIGENCE_DESIGN.md](docs/MARKET_INTELLIGENCE_DESIGN.md) with no production code modified: `opsec_capped` vs. `uncapped_pool` policy modes, append-only `listing_episodes.jsonl` + `market_snapshots.jsonl`, pure scoring & dynamic cycle engine, and Phase C browser-assisted metrics snapshot plan.

## 2026-12-26T20:57:00-05:00 — Phase A implemented: market policy & episode ledger [agent: agy]

- Added `config/market_policy.json` (exposure_cap modes `opsec_capped` / `uncapped_pool`, optional `category_caps`, `scoring_weights`, `channel_policies`, `category_profiles`).
- Added `src/analytics/marketPolicy.js` (`loadMarketPolicy()` with legacy 600/500 defaults).
- Updated `src/model/schema.js` `getListedSummary()` to read exposure caps from `loadMarketPolicy()`.
- Added `src/analytics/episodeLedger.js` (append-only `data/listing_episodes.jsonl` + `data/market_snapshots.jsonl` with action_type/end_reason validation).
- Added `scripts/backfill-episodes.js` and ran twice (idempotent: `created=6`, then `created=0, skipped=6`, total `6` channel episodes across 5 live items).
- Added `test/phase-a-market-intelligence.test.js`.
- **Verify:** `npm test` -> `29/29` passed (`309.77ms`).

## 2026-12-26T21:35:00-05:00 — Phase B implemented: PortfolioAdvisor & policy-aware RotationScheduler [agent: agy]

- Added `src/analytics/portfolioAdvisor.js` (pure domain scorer over 6 normalized factors, `computeCycleTermDays()`, `recommendMix()` honoring `exposure_cap.mode`, `max_live_value`, and `category_caps`, with `data_confidence` and plain-language `reasons`).
- Updated `src/analytics/rotationScheduler.js` to accept optional `policy`, compute `cycleTermDays`, and emit per-channel `channelActions` (`price_drop_repost` vs. `price_drop_in_place` vs. `repost_same_price` vs. `hold`) while keeping full backward compatibility.
- Added `test/phase-b-portfolio-advisor.test.js`.
- **Verify:** `npm test` -> `33/33` passed (`308.08ms`). Live dry-run on `data/inventory.json`: `595/600` cap, top deferred `iphones-iphone6s` (`77.2`), `ipad-6th-gen-0` (`76.5`), `iphones-iphone7s` (`76.4`).

## 2026-12-26T21:40:00-05:00 — Phase C implemented: snapshot adapter, APIs & Analytics UI [agent: agy]

- Added `AssistedPoster.captureListingMetrics()` (read-only snapshot via existing `.playwright-profile/`) and pure helper `extractListingMetricsFromText()` in `src/automation/assistedPoster.js`.
- Added `GET /api/portfolio-mix` and admin-only `POST /api/episodes/snapshot` (supports `mode: "browser"` or `"manual"`, appending to `data/listing_episodes.jsonl`) in `src/server/adminServer.js`.
- Updated `/analytics` in `src/server/adminServer.js` with `exposure_cap.mode` badge, `Uncapped`-safe cap display, per-channel `recommendedAction` badges, dynamic `cycleTermDays`, **Log Snapshot** button per live listing, and **Portfolio Mix Queue** card.
- Fixed lookup bug caught by test (`this.store.getItem` -> `this.store.read().items.find`).
- Added `test/phase-c-snapshot-and-ui.test.js`.
- **Verify:** `npm test` -> `35/35` passed (`295.25ms`).

## 2026-12-27T09:38:00-05:00 — Push master & CT 600 deploy attempt [agent: agy]

- **Push:** `git push origin master` succeeded (`350bede..4987f3c`).
- **Deploy script fixes (uncommitted):** Updated `scripts/deploy-ct600.sh` to include `config/` in the tar sync (so `config/market_policy.json` deploys) and replaced `curl` verification with `node -e` `fetch()` (since `curl` is not installed on this host).
- **Deploy blocked:** `npm run deploy:ct600` built `admin/index.html` and `dist/l/` cleanly, then failed at step `[2/4]` with `letgolist@letgo.alhalan: Permission denied (publickey)` using `~/.ssh/letgolist_deploy_key` (exit code 255).

## 2026-12-27T09:42:00-05:00 — Opened REQ-20261227-004 to engCore [agent: agy]

- Opened `REQ-20261227-004` -> `engCore` (callback: `opsDevCore:letgolist`) to:
  1. Authorize `~/.ssh/letgolist_deploy_key.pub` (`letgolist-deploy-key`) in `~letgolist/.ssh/authorized_keys` on `CT 600` (`10.23.45.140`, `letgo.AlHaLaN`).
  2. Flag the deploy SSH key gap as **not completed** from transition cleanup and audit comparable deployed projects/LXCs (noting local `~/.ssh/portfolio_deploy_key.pub`, `~/.ssh/reachme_deploy_key.pub`, and other `SERV_VLAN` app containers).


## 2026-12-27T10:09:00-05:00 — Doorbell MSG-7ED3D0A0: REQ-20261227-004 completed & CT 600 deploy verified [agent: agy]

- **Service Desk (`REQ-20261227-004`):** Checked `sd.AlHaLaN`; `engCore` completed the ticket with Ali (L3) approval:
  - Authorized `letgolist_deploy_key.pub` on `CT 600` (`10.23.45.140` / `letgo.AlHaLaN`) with `from="10.23.40.3,10.23.45.250"`, removed retired `10.23.45.150` entries, and seeded `known_hosts`.
  - Remediated comparable `SERV_VLAN` CTs (`CT 400`, `CT 410`, `CT 420` `~mediacore`, `CT 3000` `earlyDays`), confirmed `CT 1000`/`CT 2000` + `portfolio`, and updated `publish-sd-specs.py` & `INVENTORY.md §3c`.
- **Announcements:** Silently acknowledged 6 unread announcements (`MSG-20261223-001`, `MSG-20261224-016`, `MSG-20261224-019`, `MSG-20261224-024`, `MSG-20261225-006`, `MSG-20261227-001`).
- **CT 600 Deploy Verification:** Ran `npm run deploy:ct600` (exit 0) — synced app/config/inventory/media to `letgolist@letgo.AlHaLaN:/opt/letgolist`, reloaded Nginx & `letgolist.service`, and verified `GET /health` (`{"status":"ok","service":"letgolist","authRequired":true,"hasUsers":true}`), `GET /login` (`200 OK`), and `GET /api/items` unauth (`401`).
- **Ticket Reply:** Posted `--silent` confirmation comment on `REQ-20261227-004`.
- **Tests:** `npm test` -> `35/35` passed (`299.79ms`).


## 2026-12-27T12:37:00-05:00 — Cleared remaining open cleanup items [agent: agy]

- Audited all three open items from `HANDOVER.md`:
  - `pagesCloudflare`: Already cleared from `PRD.md`, `UserStories.md`, and `PROJECT_INTERFACE.md` lines 18/135/145; remaining hits in `PROJECT_INTERFACE.md:106`, `PROJECT_STATE.md:95`, and resolved `FEEDBACK.md:19,28` record (`lgl_fb_mwb4p4ua_d8102a`) are historical notes. Updated the last live test example in `test/feedback.test.js:21` (`client:pagesCloudflare` -> `client:portfolio`).
  - `iMaCore` worker wording: Updated `bin/letgo.js:64` help text (`on iMaCore` -> `on opsDevCore`).
  - `data/regional_comps.json`: Confirmed already marked planned/not yet created in `PROJECT_INTERFACE.md:19,124` and absent from `project-manifest.json`.
- **Verify:** `npm test` -> `35/35` passed (`285.47ms`). Restored timestamp-only `data/inventory.json` and `data/clearance_vault.json` diffs left by `ItemCurator` test.
