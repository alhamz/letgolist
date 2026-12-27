#!/usr/bin/env node

/**
 * letgolist - Main CLI Executable
 * Asset Liquidation, Sidelining Ledger, and Sovereign Feedback CLI
 */

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { CatalogScanner } from '../src/scanner/scanner.js';
import { IntakeManager } from '../src/scanner/intake.js';
import { OneDriveSync } from '../src/scanner/oneDriveSync.js';
import { InventoryStore } from '../src/model/schema.js';
import { PiiClient } from '../src/security/piiClient.js';
import { FeedbackManager } from '../src/core/feedback.js';
import { ItemCurator } from '../src/curator/curator.js';
import { PageGenerator } from '../src/generator/pageGenerator.js';
import { SyndicationExporter } from '../src/syndication/exporter.js';
import { AssistedPoster } from '../src/automation/assistedPoster.js';
import { AdminServer } from '../src/server/adminServer.js';
import { ChannelAdvisor } from '../src/analytics/channelAdvisor.js';
import { RotationScheduler } from '../src/analytics/rotationScheduler.js';
import { SdClient } from '../src/core/sdClient.js';
import { AuthManager } from '../src/auth/authManager.js';

const VERSION = '1.0.0';

function printHelp() {
  console.log(`
letgolist (v${VERSION}) - Circular Asset Liquidation & Inventory Platform

USAGE:
  node bin/letgo.js <command> [options]

COMMANDS:
  scan                   Scan the Sales/ folder and index candidate item lots into data/inventory.json
  sync [--dry-run]       Diff OneDrive Sales/ vs local Sales/, pull new items, convert HEIC, and scan
  intake [list|group]    List staged media in Sales/Intake/ or group files into Sales/<Category>/<Name>/
  status                 Display inventory summary, counts, and sidelining statistics
  report                 Show simplified operator status report (live, drafts, rotation due, unlisted queue)
  curate [id]            Run interactive curation wizard for all draft items, or a specific item ID
  curate --list          List all draft items awaiting curation and missing attributes
  curate --json=<file>   Apply non-interactive batch curation updates from a JSON file ({ id, ... } or [...])
  export <id>            Export copy-paste listing bundle for Facebook, Kijiji, and eBay
  export-all             Export all active item syndication bundles to syndication_bundles/
  build                  Generate scattered capability pages (dist/l/<token>.html) & private admin/index.html
  admin                  Start local private admin server (127.0.0.1:4173) and open dashboard in browser
  render <id>            Render a scattered standalone HTML page for a specific item
  links                  List active items with their scattered /l/<token>.html URLs and channel status
  channels <id|list>     View or update live marketplace URLs/IDs (--fb=URL --kijiji=URL --ebay=ID)
  post <id>              Launch Playwright assisted form-fill for --channel=facebook|kijiji|ebay [--draft]
  post-all               Batch-stage all active unlisted items for --channel=facebook|kijiji|ebay [--draft] [--limit=N]
  advise [id]            Show local Milton/GTA channel & exposure recommendations (from community & market data)
  rotate [--apply]       Check 4-week price rotation (High->Mid->Low) and Day-14 fresh-repost schedule
  sold <id>              Mark item sold, re-render public page, and flag other channels for delisting
  pii-audit              Run piiScrub audit over all inventory records to ensure zero PII leakage
  pii-feedback submit    Submit upstream product feedback / edge case report to piiScrub
  feedback submit        Submit client product feedback to letgolist (for downstream consumers)
  feedback list          List all registered consumer feedback records
  feedback triage <id>   Triage or resolve a feedback record
  auth <subcommand>      Manage users/invites (init|invite|users|worker-token)
  worker                 Poll http://letgo.AlHaLaN publish-jobs queue and run Playwright on opsDevCore
  sd <health|list|submit> Interact with http://sd.AlHaLaN ServiceDesk (list/submit tickets)

OPTIONS:
  -h, --help             Show this help message and exit
  --version              Display version and exit
`);
}

function handleFeedback(args) {
  const manager = new FeedbackManager();
  const sub = args[0];

  if (!sub || sub === '-h' || sub === '--help') {
    printHelp();
    process.exit(0);
  }

  if (sub === 'submit') {
    const data = {
      category: 'other',
      severity: 'medium',
      sample: '',
      expected: '',
      actual: '',
      reporter: 'anonymous',
      notes: '',
    };

    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a.startsWith('--category=')) data.category = a.split('=')[1];
      else if (a === '--category') data.category = args[++i];
      else if (a.startsWith('--sample=')) data.sample = a.split('=')[1];
      else if (a === '--sample') data.sample = args[++i];
      else if (a.startsWith('--expected=')) data.expected = a.split('=')[1];
      else if (a === '--expected') data.expected = args[++i];
      else if (a.startsWith('--actual=')) data.actual = a.split('=')[1];
      else if (a === '--actual') data.actual = args[++i];
      else if (a.startsWith('--reporter=')) data.reporter = a.split('=')[1];
      else if (a === '--reporter') data.reporter = args[++i];
      else if (a.startsWith('--severity=')) data.severity = a.split('=')[1];
      else if (a === '--severity') data.severity = args[++i];
      else if (a.startsWith('--notes=')) data.notes = a.split('=')[1];
      else if (a === '--notes') data.notes = args[++i];
    }

    const created = manager.submit(data);
    console.log(JSON.stringify({ status: 'ok', message: 'Feedback submitted to letgolist', feedback: created }, null, 2));
    process.exit(0);
  }

  if (sub === 'list') {
    const records = manager.readAll();
    console.log(`\n=== letgolist Consumer Feedback Ledger (${records.length} records) ===\n`);
    for (const r of records) {
      console.log(`[${r.status.toUpperCase()}] ID: ${r.id} | Cat: ${r.category} | Sev: ${r.severity} | By: ${r.reporter}`);
      if (r.sample) console.log(`  Sample:   ${r.sample}`);
      if (r.expected) console.log(`  Expected: ${r.expected}`);
      if (r.notes) console.log(`  Notes:    ${r.notes}`);
      console.log('');
    }
    process.exit(0);
  }

  if (sub === 'triage') {
    const id = args[1];
    if (!id || id.startsWith('--')) {
      console.error('Error: Missing feedback ID.');
      process.exit(1);
    }
    const updates = {};
    for (let i = 2; i < args.length; i++) {
      const a = args[i];
      if (a.startsWith('--status=')) updates.status = a.split('=')[1];
      else if (a === '--status') updates.status = args[++i];
      else if (a.startsWith('--notes=')) updates.notes = a.split('=')[1];
      else if (a === '--notes') updates.notes = args[++i];
    }
    const updated = manager.triage(id, updates);
    console.log(JSON.stringify({ status: 'ok', feedback: updated }, null, 2));
    process.exit(0);
  }

  if (sub === 'sync') {
    manager.syncMarkdown();
    console.log('FEEDBACK.md synchronized with data/feedback.jsonl');
    process.exit(0);
  }

  console.error(`Unknown feedback command: ${sub}`);
  process.exit(1);
}

function handlePiiFeedback(args) {
  const pii = new PiiClient();
  const sub = args[0];

  if (sub !== 'submit') {
    console.error('Usage: node bin/letgo.js pii-feedback submit [options]');
    process.exit(1);
  }

  const data = {
    category: 'false_positive',
    severity: 'medium',
    sample: '',
    expected: '',
    actual: '',
    reporter: 'agent:letgolist',
    notes: '',
  };

  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--category=')) data.category = a.split('=')[1];
    else if (a === '--category') data.category = args[++i];
    else if (a.startsWith('--sample=')) data.sample = a.split('=')[1];
    else if (a === '--sample') data.sample = args[++i];
    else if (a.startsWith('--expected=')) data.expected = a.split('=')[1];
    else if (a === '--expected') data.expected = args[++i];
    else if (a.startsWith('--actual=')) data.actual = a.split('=')[1];
    else if (a === '--actual') data.actual = args[++i];
    else if (a.startsWith('--severity=')) data.severity = a.split('=')[1];
    else if (a === '--severity') data.severity = args[++i];
    else if (a.startsWith('--notes=')) data.notes = a.split('=')[1];
    else if (a === '--notes') data.notes = args[++i];
  }

  try {
    const res = pii.submitFeedback(data);
    console.log(JSON.stringify({ status: 'ok', message: 'Feedback delivered to piiScrub', result: res }, null, 2));
  } catch (err) {
    console.error(`Error delivering feedback to piiScrub: ${err.message}`);
    process.exit(1);
  }
}

async function handleSd(args) {
  const sd = new SdClient();
  const sub = args[0] || 'list';

  try {
    if (sub === 'health') {
      console.log(JSON.stringify(await sd.health(), null, 2));
      return;
    }
    if (sub === 'list') {
      console.log(JSON.stringify(await sd.listTickets(), null, 2));
      return;
    }
    if (sub === 'get') {
      const id = args[1];
      if (!id) {
        console.error('Usage: node bin/letgo.js sd get <ticket_id>');
        process.exit(1);
      }
      console.log(JSON.stringify(await sd.getTicket(id), null, 2));
      return;
    }
    if (sub === 'submit') {
      let catalog_id = 'PROV-LXC-SERV';
      let record_type = 'normal_change';
      let affected_cis = ['fence', 'wall'];
      let justification = '';
      let time_window = 'immediate';

      for (let i = 1; i < args.length; i++) {
        const a = args[i];
        if (a.startsWith('--catalog=')) catalog_id = a.slice('--catalog='.length);
        else if (a === '--catalog') catalog_id = args[++i] || catalog_id;
        else if (a.startsWith('--type=')) record_type = a.slice('--type='.length);
        else if (a === '--type') record_type = args[++i] || record_type;
        else if (a.startsWith('--cis=')) affected_cis = a.slice('--cis='.length).split(',').map(s => s.trim()).filter(Boolean);
        else if (a === '--cis') affected_cis = (args[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
        else if (a.startsWith('--justification=')) justification = a.slice('--justification='.length);
        else if (a === '--justification') justification = args[++i] || '';
        else if (a.startsWith('--window=')) time_window = a.slice('--window='.length);
        else if (a === '--window') time_window = args[++i] || time_window;
      }

      const created = await sd.createTicket({ catalog_id, record_type, affected_cis, justification, time_window });
      console.log(JSON.stringify(created, null, 2));
      return;
    }
    console.error(`Unknown sd subcommand "${sub}". Use: health, list, get, submit.`);
    process.exit(1);
  } catch (err) {
    console.error(`ServiceDesk error: ${err.message}`);
    process.exit(1);
  }
}

function handleReport() {
  const store = new InventoryStore();
  const scheduler = new RotationScheduler();
  const db = store.read();
  const items = db.items;

  const active = items.filter(i => i.status === 'active');
  const sold = items.filter(i => i.status === 'sold');
  const inUse = items.filter(i => i.status === 'in_use');
  const drafts = items.filter(i => i.status === 'draft');

  const live = active.filter(i => Object.values(i.channels || {}).some(c => c?.status === 'listed'));
  const fbDrafts = active.filter(i => i.channels?.facebook?.status === 'draft_saved');
  const unlisted = active.filter(i => {
    const ch = i.channels || {};
    return !Object.values(ch).some(c => c?.status === 'listed' || c?.status === 'draft_saved');
  });
  const rotations = scheduler.evaluateAll(items);
  const due = rotations.filter(r => r.priceActionDue || r.repostDue);

  const listedSummary = store.getListedSummary();
  console.log(`\n==================== letgolist Operator Report ====================`);
  console.log(`  Active: ${active.length} ($${db.summary.total_estimated_value} CAD) | Sold: ${sold.length} | In-Use: ${inUse.length} | Drafts: ${drafts.length}`);
  console.log(`  Live Listed: ${live.length} ($${listedSummary.listedValue} / $${listedSummary.limitCad} CAD) | FB Drafts Saved: ${fbDrafts.length} | Unlisted Queue: ${unlisted.length} | Rotation Due: ${due.length}`);
  if (listedSummary.warningActive) {
    console.log(`  [WARNING] Live listed value ($${listedSummary.listedValue} CAD) exceeds $${listedSummary.warningThresholdCad} CAD threshold (hard cap: $${listedSummary.limitCad} CAD).`);
  }
  console.log(`===================================================================\n`);

  if (live.length > 0) {
    console.log(`LIVE LISTINGS (${live.length}):`);
    for (const item of live) {
      const rot = rotations.find(r => r.id === item.id);
      const chList = Object.entries(item.channels || {})
        .filter(([, c]) => c?.status === 'listed')
        .map(([k, c]) => `${k}: ${c.url || 'listed'}`)
        .join(' | ');
      console.log(`  • ${item.id} — $${item.pricing?.active_price || 0} CAD (Day ${rot?.daysListed ?? 0}, ${rot?.phase || 'W1_HIGH'})`);
      console.log(`    ${chList}`);
    }
    console.log('');
  }

  if (fbDrafts.length > 0) {
    console.log(`FACEBOOK DRAFTS SAVED (${fbDrafts.length} — ready to review & publish):`);
    for (const item of fbDrafts) {
      console.log(`  • ${item.id} — $${item.pricing?.active_price || 0} CAD (${item.title})`);
    }
    console.log('');
  }

  if (due.length > 0) {
    console.log(`ROTATION ACTIONS DUE (${due.length}):`);
    for (const r of due) {
      const actions = [];
      if (r.priceActionDue) actions.push(`price $${r.currentPrice} -> $${r.recommendedPrice}`);
      if (r.repostDue) actions.push('fresh repost (14d+)');
      console.log(`  • ${r.id}: ${actions.join(' + ')}`);
    }
    console.log('');
  }

  console.log(`UNLISTED ACTIVE QUEUE: ${unlisted.length} item(s)`);
  console.log(`Dashboard: open-admin.command (http://127.0.0.1:4173)\n`);
}

function handleStatus() {
  const store = new InventoryStore();
  const db = store.read();
  const summary = db.summary;

  console.log(`\n================ letgolist Inventory Summary ================`);
  console.log(`  Total Item Lots:         ${summary.total_items}`);
  console.log(`  Active Market Listings:  ${summary.active_listings}`);
  console.log(`  In-Use / Dormant:        ${summary.in_use_items || db.items.filter(i => i.status === 'in_use').length}`);
  console.log(`  Sidelined / Cataloged:   ${summary.sidelined_items || 0}`);
  console.log(`  Draft / Needs Curation:  ${db.items.filter(i => i.status === 'draft').length}`);
  console.log(`  Sold / Liquidated:       ${summary.sold_items || 0}`);
  console.log(`  Total Estimated Value:   $${summary.total_estimated_value} CAD`);
  console.log(`  Circular e-Waste Saved:  ${summary.circular_ewaste_diverted_kg} kg`);
  console.log(`=============================================================\n`);

  if (db.items.length > 0) {
    console.log(`Item Lots:`);
    for (const item of db.items) {
      const photos = item.media?.gallery?.length || 0;
      console.log(`  • [${item.status.toUpperCase()}] ${item.title} (${photos} photos) -> ${item.location.internal_sidelining.shelf_or_bin}`);
    }
    console.log('');
  }
}

function handleScan() {
  console.log(`Scanning Sales/ directory...`);
  const scanner = new CatalogScanner();
  const result = scanner.scan();

  console.log(`Scan complete! Discovered ${result.total_lots_discovered} item lots (${result.created_count} new, ${result.updated_count} refreshed).`);
  handleStatus();
}

function handleSync(args) {
  const dryRun = args.includes('--dry-run');
  const sourceFlag = args.find(a => a.startsWith('--source='));
  const sourceDir = sourceFlag ? sourceFlag.slice('--source='.length) : undefined;
  const syncer = new OneDriveSync({ sourceDir });

  const res = syncer.sync({ dryRun });
  if (dryRun) {
    console.log(`\n=== OneDrive Sales Diff (dry-run) ===`);
    console.log(`Source: ${res.sourceDir}`);
    console.log(`New folders (${res.newFolders.length}): ${res.newFolders.join(', ') || 'none'}`);
    console.log(`New files (${res.newFiles.length}): ${res.newFiles.join(', ') || 'none'}\n`);
    return;
  }

  console.log(`\n=== OneDrive Sales Sync Complete ===`);
  console.log(`Copied: ${res.copiedFiles.length} file(s) | HEIC->JPG converted: ${res.convertedFiles.length}`);
  if (res.newDraftIds.length > 0) {
    console.log(`New draft lot(s): ${res.newDraftIds.join(', ')}`);
  }
  console.log('');
}

function handleIntake(args) {
  const intake = new IntakeManager();
  const sub = (!args[0] || args[0].startsWith('--')) ? 'list' : args[0];

  if (sub === 'list') {
    const staged = intake.listStaged();
    if (staged.length === 0) {
      console.log(`\nSales/Intake/ is empty. Drop photos or videos into Sales/Intake/ (or sync via syncServe), then run:`);
      console.log(`  node bin/letgo.js intake\n`);
      return;
    }

    console.log(`\n=== Staged Media in Sales/Intake/ (${staged.length} files) ===\n`);
    staged.forEach((f, idx) => {
      const kb = (f.sizeBytes / 1024).toFixed(1);
      console.log(`  ${idx + 1}. ${f.relativePath} (${kb} KB)`);
    });
    console.log(`\nGroup files into a new lot with:`);
    console.log(`  node bin/letgo.js intake group --category=<Category> --name=<ItemFolder> --all`);
    console.log(`  node bin/letgo.js intake group --category=<Category> --name=<ItemFolder> --files=img1.jpg,img2.jpg\n`);
    return;
  }

  if (sub === 'group') {
    let category = '';
    let name = '';
    let files = null;
    let copy = false;
    let noScan = false;

    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a.startsWith('--category=')) category = a.slice('--category='.length);
      else if (a === '--category') category = args[++i] || '';
      else if (a.startsWith('--name=')) name = a.slice('--name='.length);
      else if (a === '--name') name = args[++i] || '';
      else if (a.startsWith('--files=')) files = a.slice('--files='.length).split(',').map(s => s.trim()).filter(Boolean);
      else if (a === '--files') files = (args[++i] || '').split(',').map(s => s.trim()).filter(Boolean);
      else if (a === '--all') files = 'all';
      else if (a === '--copy') copy = true;
      else if (a === '--no-scan') noScan = true;
    }

    if (!category || !name || !files) {
      console.error('Usage: node bin/letgo.js intake group --category=<Cat> --name=<ItemName> (--all | --files=a.jpg,b.jpg) [--copy]');
      process.exit(1);
    }

    try {
      const res = intake.stageLot({ category, name, files, copy, scan: !noScan });
      console.log(`\nStaged ${res.movedFiles.length} file(s) -> ${res.targetDir}/`);
      if (res.discoveredLotId) {
        console.log(`Discovered lot ID: ${res.discoveredLotId}`);
        console.log(`Next step: node bin/letgo.js curate ${res.discoveredLotId}\n`);
      }
    } catch (err) {
      console.error(`Intake error: ${err.message}`);
      process.exit(1);
    }
    return;
  }

  console.error(`Unknown intake subcommand "${sub}". Use "intake list" or "intake group".`);
  process.exit(1);
}

function handlePiiAudit() {
  console.log(`Running piiScrub privacy audit on inventory records...`);
  const store = new InventoryStore();
  const db = store.read();
  const pii = new PiiClient();

  let totalDetected = 0;
  for (const item of db.items) {
    const textToAudit = `${item.title} ${item.model} ${JSON.stringify(item.specs)}`;
    const report = pii.audit(textToAudit);
    if (report.total_detected > 0) {
      console.log(`[ALERT] Item ${item.id} (${item.title}) triggered PII audit detections:`);
      console.log(JSON.stringify(report.entity_summary, null, 2));
      totalDetected += report.total_detected;
    }
  }

  if (totalDetected === 0) {
    console.log(`Audit Clean: 0 PII entities detected across all public item descriptions.`);
  } else {
    console.log(`Audit Completed with ${totalDetected} warnings. Consider tokenizing sensitive attributes.`);
  }
}

async function handleCurate(args) {
  const curator = new ItemCurator();
  const sub = args[0];

  if (sub === '--list' || sub === '-l') {
    const pending = curator.getPendingItems();
    console.log(`\n=== Items Awaiting Curation (${pending.length} lots) ===\n`);
    for (const item of pending) {
      const photos = item.media?.gallery?.length || 0;
      console.log(`• ID: ${item.id}`);
      console.log(`  Title:    ${item.title}`);
      console.log(`  Category: ${item.category} | Model: ${item.model}`);
      console.log(`  Photos:   ${photos} photos available`);
      console.log(`  Location: ${item.location.internal_sidelining.zone} -> ${item.location.internal_sidelining.shelf_or_bin}`);
      console.log('');
    }
    return;
  }

  const jsonFlag = args.find(a => a.startsWith('--json='));
  if (jsonFlag || sub === '--json') {
    const jsonPath = jsonFlag ? jsonFlag.slice('--json='.length) : args[args.indexOf('--json') + 1];
    if (!jsonPath || !existsSync(jsonPath)) {
      console.error(`Error: JSON curation file not found: "${jsonPath || ''}"`);
      process.exit(1);
    }
    const raw = JSON.parse(readFileSync(resolve(jsonPath), 'utf8'));
    const entries = Array.isArray(raw) ? raw : [raw];
    let updated = 0;
    for (const entry of entries) {
      if (!entry?.id) {
        console.error('Error: Each curation JSON entry must include an "id" field.');
        process.exit(1);
      }
      const { id, ...updates } = entry;
      curator.curateItem(id, updates);
      updated++;
      console.log(`✔ Curated ${id}`);
    }
    console.log(`\nBatch curation complete (${updated} lot(s) updated).`);
    return;
  }

  const targetId = (sub && !sub.startsWith('-')) ? sub : null;
  await curator.runInteractiveCuration(targetId);
}

function handleBuild() {
  console.log(`Generating scattered capability pages (dist/l/) & private operator dashboard (admin/)...`);
  const store = new InventoryStore();
  const backfill = store.ensureAllTokensAndChannels();
  if (backfill.updated > 0) {
    console.log(`Assigned persistent public_token & channel state to ${backfill.updated} items.`);
  }
  const db = store.read();
  const generator = new PageGenerator();

  // Sync Sales media once to dist/Sales (root-relative /Sales/... resolves from /l/<token>.html)
  const salesSrc = resolve('Sales');
  if (existsSync(salesSrc)) {
    cpSync(salesSrc, resolve('dist', 'Sales'), { recursive: true, force: true });
  }

  const rendered = generator.renderAll(db.items);
  console.log(`\n✔ Successfully generated ${rendered.length} scattered item pages in dist/l/`);
  console.log(`✔ Neutral zero-disclosure root portal written to dist/index.html (+ dist/_headers noindex)`);
  console.log(`✔ Private operator dashboard written to admin/index.html\n`);
  for (const r of rendered.slice(0, 5)) {
    console.log(`  • ${r.id} -> dist/l/${r.public_token}.html`);
  }
  if (rendered.length > 5) {
    console.log(`  • ...and ${rendered.length - 5} more scattered item pages.`);
  }
  console.log(`\nReady for Cloudflare Pages deployment without exposing total inventory!`);
}

function handleRender(args) {
  const id = args[0];
  if (!id) {
    console.error('Error: Please provide an item ID to render. Run "node bin/letgo.js curate --list" to view available IDs.');
    process.exit(1);
  }

  const store = new InventoryStore();
  store.ensureAllTokensAndChannels();
  const db = store.read();
  const item = db.items.find(i => i.id === id);

  if (!item) {
    console.error(`Error: Item with ID "${id}" not found.`);
    process.exit(1);
  }

  const generator = new PageGenerator();
  const outPath = generator.writeItemPage(item);
  console.log(`✔ Rendered scattered page: ${outPath}`);
}

function handleLinks() {
  const store = new InventoryStore();
  store.ensureAllTokensAndChannels();
  const db = store.read();
  const baseUrl = 'https://letgolist.pages.dev';

  console.log(`\n=== Scattered Public Capability Links (Active Lots) ===\n`);
  for (const item of db.items.filter(i => i.status === 'active')) {
    const slug = item.public_token || item.id;
    const fb = item.channels?.facebook?.status || 'not_listed';
    const kj = item.channels?.kijiji?.status || 'not_listed';
    const eb = item.channels?.ebay?.status || 'not_listed';
    console.log(`• ${item.title} ($${item.pricing?.active_price || 0} CAD)`);
    console.log(`  ID:   ${item.id}`);
    console.log(`  Link: ${baseUrl}/l/${slug}.html`);
    console.log(`  Ch:   FB=${fb} | Kijiji=${kj} | eBay=${eb}\n`);
  }
}

function handleChannels(args) {
  const store = new InventoryStore();
  store.ensureAllTokensAndChannels();
  const sub = args[0];

  if (!sub || sub === 'list') {
    const db = store.read();
    console.log(`\n=== Marketplace Channel Sync Status ===\n`);
    for (const item of db.items) {
      const ch = item.channels || {};
      const alerts = ['facebook', 'kijiji', 'ebay'].filter(c => ch[c]?.status === 'needs_delist');
      const alertStr = alerts.length ? `  [ACTION: DELIST ${alerts.join(', ').toUpperCase()}]` : '';
      console.log(`• [${item.status.toUpperCase()}] ${item.id}${alertStr}`);
      console.log(`    FB:     ${ch.facebook?.status || 'not_listed'} ${ch.facebook?.url ? `(${ch.facebook.url})` : ''}`);
      console.log(`    Kijiji: ${ch.kijiji?.status || 'not_listed'} ${ch.kijiji?.url ? `(${ch.kijiji.url})` : ''}`);
      console.log(`    eBay:   ${ch.ebay?.status || 'not_listed'} ${ch.ebay?.listing_id ? `[#${ch.ebay.listing_id}]` : ''} ${ch.ebay?.url ? `(${ch.ebay.url})` : ''}`);
    }
    console.log('');
    return;
  }

  const itemId = sub;
  let fbUrl = null;
  let kjUrl = null;
  let ebId = null;
  let ebUrl = null;
  let statusOverride = null;

  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--fb=')) fbUrl = a.split('=')[1];
    else if (a.startsWith('--kijiji=')) kjUrl = a.split('=')[1];
    else if (a.startsWith('--ebay=')) ebId = a.split('=')[1];
    else if (a.startsWith('--ebay-url=')) ebUrl = a.split('=')[1];
    else if (a.startsWith('--status=')) statusOverride = a.split('=')[1];
  }

  if (fbUrl) store.updateChannelState(itemId, 'facebook', { status: statusOverride || 'listed', url: fbUrl });
  if (kjUrl) store.updateChannelState(itemId, 'kijiji', { status: statusOverride || 'listed', url: kjUrl });
  if (ebId || ebUrl) store.updateChannelState(itemId, 'ebay', { status: statusOverride || 'listed', ...(ebId ? { listing_id: ebId } : {}), ...(ebUrl ? { url: ebUrl } : {}) });

  const updated = store.read().items.find(i => i.id === itemId);
  console.log(JSON.stringify({ status: 'ok', id: itemId, channels: updated?.channels }, null, 2));
}

function handleSold(args) {
  const itemId = args[0];
  if (!itemId) {
    console.error('Error: Provide an item ID. Usage: node bin/letgo.js sold <id> [--channel=facebook|kijiji|ebay]');
    process.exit(1);
  }
  let soldChannel = null;
  for (const a of args.slice(1)) {
    if (a.startsWith('--channel=')) soldChannel = a.split('=')[1];
  }

  const store = new InventoryStore();
  store.ensureAllTokensAndChannels();
  const { item, flaggedToDelist } = store.markSoldAndFlagChannels(itemId, soldChannel);

  const generator = new PageGenerator();
  const outPath = generator.writeItemPage(item);
  generator.writeAdminDashboard(store.read().items);

  console.log(`✔ Marked "${item.title}" as SOLD.`);
  console.log(`✔ Updated scattered public page: ${outPath}`);
  if (flaggedToDelist.length > 0) {
    console.log(`\n⚠ Flagged ${flaggedToDelist.length} other channel(s) for delisting:`);
    for (const f of flaggedToDelist) {
      console.log(`  • ${f.channel.toUpperCase()}: ${f.url || f.listing_id || '(URL not recorded)'}`);
    }
  }
}

async function handlePost(args) {
  const itemId = args[0];
  if (!itemId) {
    console.error('Error: Provide an item ID. Usage: node bin/letgo.js post <id> --channel=facebook|kijiji');
    process.exit(1);
  }
  let channel = 'facebook';
  for (const a of args.slice(1)) {
    if (a.startsWith('--channel=')) channel = a.split('=')[1];
  }

  const store = new InventoryStore();
  store.ensureAllTokensAndChannels();
  const item = store.read().items.find(i => i.id === itemId);
  if (!item) {
    console.error(`Error: Item "${itemId}" not found.`);
    process.exit(1);
  }

  const draft = args.includes('--draft');
  const poster = new AssistedPoster();
  const res = await poster.launchAssistedPost(item, channel, { mode: draft ? 'draft' : 'review' });
  console.log(JSON.stringify(res, null, 2));
}

async function handlePostAll(args) {
  let channel = 'facebook';
  let limit = Infinity;
  const draft = args.includes('--draft') || !args.includes('--review');

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--channel=')) channel = a.slice('--channel='.length).toLowerCase();
    else if (a === '--channel') channel = (args[++i] || '').toLowerCase();
    else if (a.startsWith('--limit=')) limit = Number(a.slice('--limit='.length)) || Infinity;
    else if (a === '--limit') limit = Number(args[++i]) || Infinity;
  }

  const store = new InventoryStore();
  store.ensureAllTokensAndChannels();
  const pending = store.read().items.filter(
    i => i.status === 'active' && (i.channels?.[channel]?.status || 'not_listed') === 'not_listed'
  );
  const batch = Number.isFinite(limit) ? pending.slice(0, limit) : pending;

  console.log(`\nStaging ${batch.length} active unlisted item(s) for ${channel} (mode=${draft ? 'draft' : 'review'})...\n`);
  const poster = new AssistedPoster();
  const res = await poster.postBatch(batch, channel, { mode: draft ? 'draft' : 'review' });
  console.log(JSON.stringify(res, null, 2));
}

function handleExport(args) {
  const itemId = args[0];
  if (!itemId) {
    console.error('Error: Please specify an item ID to export. Run "node bin/letgo.js status" to see item IDs.');
    process.exit(1);
  }

  let channel = 'all';
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--channel=')) channel = a.split('=')[1];
    else if (a === '--channel') channel = args[++i];
  }

  const exporter = new SyndicationExporter();
  const store = new InventoryStore();
  const db = store.read();
  const item = db.items.find(i => i.id === itemId);

  if (!item) {
    console.error(`Error: Item "${itemId}" not found in inventory.`);
    process.exit(1);
  }

  const output = exporter.formatListing(item, channel);
  console.log(output);
}

function handleExportAll(args) {
  let dir = 'syndication_bundles';
  let status = 'active';

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--dir=')) dir = a.split('=')[1];
    else if (a === '--dir') dir = args[++i];
    else if (a.startsWith('--status=')) status = a.split('=')[1];
    else if (a === '--status') status = args[++i];
  }

  console.log(`Exporting syndication bundles (status="${status}") into "${dir}"...`);
  const exporter = new SyndicationExporter();
  const res = exporter.exportAll(dir, { status });

  console.log(`\n✔ Successfully exported ${res.total_exported} syndication bundles into "${dir}/"!`);
  console.log(`  • Master Catalog Summary: ${res.index_file}`);
  console.log(`  • Copy/paste ready for Facebook Marketplace, Kijiji, and eBay.\n`);
}

function handleAdvise(args) {
  const store = new InventoryStore();
  const advisor = new ChannelAdvisor();
  const db = store.read();
  const targetId = args[0] && !args[0].startsWith('-') ? args[0] : null;

  const targets = targetId
    ? db.items.filter(i => i.id === targetId)
    : db.items.filter(i => i.status === 'active');

  if (targets.length === 0) {
    console.error(targetId ? `Item "${targetId}" not found.` : 'No active items found.');
    process.exit(1);
  }

  for (const item of targets) {
    const rec = advisor.recommend(item);
    console.log(`\n=== Channel & Exposure Advice: ${item.id} (${item.title}) ===`);
    console.log(`Locality: ${rec.locality} | Primary: ${rec.primary_channel.toUpperCase()}`);
    for (const ch of rec.recommendations) {
      console.log(`  • [${ch.score}/100] ${ch.label} (${ch.fit}): ${ch.reason}`);
    }
    console.log(`  Up-and-Coming / Niche Apps:`);
    for (const app of rec.up_and_coming_apps) {
      console.log(`    - ${app.app} (${app.fit}): ${app.reason}`);
    }
  }
  console.log(`\nLocal Safety & Payment Tips:`);
  advisor.recommend(targets[0]).local_safety_tips.forEach(t => console.log(`  • ${t}`));
  console.log('');
}

function handleRotate(args) {
  const store = new InventoryStore();
  const scheduler = new RotationScheduler();
  const apply = args.includes('--apply');
  const repostedIds = args
    .filter(a => a.startsWith('--reposted='))
    .map(a => a.slice('--reposted='.length).trim())
    .filter(Boolean);

  if (apply || repostedIds.length > 0) {
    const res = scheduler.applyUpdates(store, { repostedIds });
    console.log(`\n=== Rotation Updates Applied ===`);
    console.log(`Price steps applied: ${res.updatedPrices.length}`);
    for (const p of res.updatedPrices) {
      console.log(`  • ${p.id}: $${p.from} -> $${p.to} CAD (${p.phase})`);
    }
    if (res.markedReposted.length > 0) {
      console.log(`Marked freshly reposted: ${res.markedReposted.join(', ')}`);
    }
  }

  const statuses = scheduler.evaluateAll(store.read().items);
  console.log(`\n=== 4-Week Price & Fresh-Repost Schedule (${statuses.length} live listed item(s)) ===\n`);
  for (const s of statuses) {
    const flags = [];
    if (s.priceActionDue) flags.push(`PRICE DUE: $${s.currentPrice} -> $${s.recommendedPrice}`);
    if (s.repostDue) flags.push('FRESH REPOST DUE (14d+)');
    const flagStr = flags.length ? ` [${flags.join(' | ')}]` : ' [ON TRACK]';
    console.log(`  • ${s.id} (Day ${s.daysListed}, ${s.phase}, $${s.currentPrice} CAD)${flagStr}`);
    console.log(`    Channels: ${s.channelsListed.join(', ')}`);
  }
  console.log('');
}

async function handleAdmin(args) {
  let port = 4173;
  let openBrowser = true;
  for (const a of args) {
    if (a.startsWith('--port=')) port = Number(a.split('=')[1]) || 4173;
    else if (a === '--no-open') openBrowser = false;
  }

  const server = new AdminServer({ port });
  const info = await server.start();
  console.log(`\nletgolist Private Admin Dashboard running at ${info.url}`);
  console.log(`Press Ctrl+C to stop.\n`);

  if (openBrowser) {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', info.url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [info.url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [info.url], { detached: true, stdio: 'ignore' }).unref();
    }
  }
}

function handleAuth(args) {
  const sub = args[0] || 'users';
  const auth = new AuthManager({ projectRoot: resolve('.') });
  const getArg = (prefix) => {
    const match = args.find(a => a.startsWith(prefix));
    return match ? match.slice(prefix.length) : null;
  };

  if (sub === 'init') {
    const username = getArg('--user=') || 'admin';
    const password = getArg('--password=');
    const displayName = getArg('--name=') || username;
    if (!password) {
      console.error('Usage: node bin/letgo.js auth init --user=admin --password=<min-8-chars>');
      process.exit(1);
    }
    const user = auth.bootstrapAdmin({ username, password, displayName });
    console.log(JSON.stringify({ status: 'ok', user }, null, 2));
    return;
  }

  if (sub === 'invite') {
    const role = getArg('--role=') || 'contributor';
    const label = getArg('--label=') || '';
    const invite = auth.createInvite({ role, label, createdBy: 'cli' });
    console.log(JSON.stringify({ status: 'ok', invite, url: `http://letgo.AlHaLaN/login?invite=${invite.token}` }, null, 2));
    return;
  }

  if (sub === 'worker-token') {
    const username = getArg('--user=') || 'admin';
    const issued = auth.issueWorkerToken(username);
    const saveFlag = args.includes('--save');
    if (saveFlag) {
      const cfgDir = join(homedir(), '.config', 'letgolist');
      mkdirSync(cfgDir, { recursive: true });
      const tokFile = join(cfgDir, 'worker.token');
      writeFileSync(tokFile, `${issued.token}\n`, { mode: 0o600 });
      console.log(`Saved worker token for ${issued.username} to ${tokFile} (0600).`);
    } else {
      console.log(JSON.stringify({ status: 'ok', ...issued }, null, 2));
    }
    return;
  }

  if (sub === 'users') {
    console.log(JSON.stringify({ users: auth.listUsers(), invites: auth.listInvites() }, null, 2));
    return;
  }

  console.error(`Unknown auth subcommand "${sub}". Expected: init | invite | users | worker-token`);
  process.exit(1);
}

async function handleWorker(args) {
  const urlArg = args.find(a => a.startsWith('--url='));
  const baseUrl = (urlArg ? urlArg.slice('--url='.length) : (process.env.LETGO_URL || 'http://letgo.AlHaLaN')).replace(/\/+$/, '');
  const once = args.includes('--once');
  const intervalArg = args.find(a => a.startsWith('--interval='));
  const intervalMs = intervalArg ? Number(intervalArg.slice('--interval='.length)) : 3000;

  const tokenFile = join(homedir(), '.config', 'letgolist', 'worker.token');
  const token = (process.env.LETGO_WORKER_TOKEN || (existsSync(tokenFile) ? readFileSync(tokenFile, 'utf8') : '')).trim();
  if (!token) {
    console.error(`Worker token not found. Set LETGO_WORKER_TOKEN or create ${tokenFile}.`);
    process.exit(1);
  }

  const poster = new AssistedPoster({ projectRoot: resolve('.') });
  console.log(`[worker] Polling ${baseUrl}/api/publish-jobs/claim (once=${once})...`);

  const runCycle = async () => {
    const claimRes = await fetch(`${baseUrl}/api/publish-jobs/claim`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!claimRes.ok) {
      throw new Error(`Claim failed (${claimRes.status}): ${await claimRes.text()}`);
    }
    const { job, items } = await claimRes.json();
    if (!job) return false;

    console.log(`[worker] Claimed job ${job.id} (${job.channel}/${job.mode}) for ${items.length} item(s): ${job.item_ids.join(', ')}`);
    let results = [];
    let status = 'completed';
    let errorMsg = null;
    try {
      const batchRes = await poster.postBatch(items, job.channel, { mode: job.mode });
      results = (batchRes.results || []).map(r => ({
        itemId: r.itemId || r.id,
        channel: job.channel,
        status: r.status || (job.mode === 'draft' ? 'draft_saved' : 'review'),
        url: r.url || null,
        error: r.error || (r.status === 'limit_reached' || r.status === 'error' ? r.message : null),
      }));
    } catch (err) {
      status = 'failed';
      errorMsg = err.message;
    }

    const compRes = await fetch(`${baseUrl}/api/publish-jobs/complete`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: job.id, status, results, error: errorMsg }),
    });
    if (!compRes.ok) {
      throw new Error(`Complete failed (${compRes.status}): ${await compRes.text()}`);
    }
    console.log(`[worker] Completed job ${job.id} -> ${status}`);
    return true;
  };

  if (once) {
    const didWork = await runCycle();
    if (!didWork) console.log('[worker] No queued jobs.');
    return;
  }

  while (true) {
    try {
      await runCycle();
    } catch (err) {
      console.error(`[worker] Error: ${err.message}`);
    }
    await new Promise(r => setTimeout(r, intervalMs));
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (!cmd || cmd === '-h' || cmd === '--help') {
    printHelp();
    process.exit(0);
  }

  if (cmd === '--version') {
    console.log(`letgolist v${VERSION}`);
    process.exit(0);
  }

  switch (cmd) {
    case 'scan':
      handleScan();
      break;
    case 'sync':
      handleSync(args.slice(1));
      break;
    case 'intake':
      handleIntake(args.slice(1));
      break;
    case 'status':
      handleStatus();
      break;
    case 'report':
      handleReport();
      break;
    case 'curate':
      await handleCurate(args.slice(1));
      break;
    case 'build':
      handleBuild();
      break;
    case 'admin':
      await handleAdmin(args.slice(1));
      break;
    case 'render':
      handleRender(args.slice(1));
      break;
    case 'links':
      handleLinks();
      break;
    case 'channels':
      handleChannels(args.slice(1));
      break;
    case 'sold':
      handleSold(args.slice(1));
      break;
    case 'post':
      await handlePost(args.slice(1));
      break;
    case 'post-all':
      await handlePostAll(args.slice(1));
      break;
    case 'advise':
      handleAdvise(args.slice(1));
      break;
    case 'rotate':
      handleRotate(args.slice(1));
      break;
    case 'export':
      handleExport(args.slice(1));
      break;
    case 'export-all':
      handleExportAll(args.slice(1));
      break;
    case 'pii-audit':
      handlePiiAudit();
      break;
    case 'feedback':
      handleFeedback(args.slice(1));
      break;
    case 'pii-feedback':
      handlePiiFeedback(args.slice(1));
      break;
    case 'sd':
      await handleSd(args.slice(1));
      break;
    case 'auth':
      handleAuth(args.slice(1));
      break;
    case 'worker':
      await handleWorker(args.slice(1));
      break;
    default:
      console.error(`Unknown command "${cmd}". Run "node bin/letgo.js --help" for usage.`);
      process.exit(1);
  }
}

main();
