/**
 * letgolist - Assisted Marketplace Poster (Playwright Persistent Profile)
 * Pre-fills Facebook Marketplace, Kijiji Ontario, and eBay Canada listing forms
 * using a persistent browser profile (.playwright-profile/), uploads local photos,
 * supports automated Facebook Save Draft + macOS notifications, and auto-captures
 * live listing URLs on Publish.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { SyndicationExporter } from '../syndication/exporter.js';
import { InventoryStore } from '../model/schema.js';

const CHANNEL_URLS = {
  facebook: 'https://www.facebook.com/marketplace/create/item',
  kijiji: 'https://www.kijiji.ca/p-select-category.html',
  ebay: 'https://www.ebay.ca/sl/sell',
};

export class AssistedPoster {
  constructor(options = {}) {
    this.projectRoot = options.projectRoot || resolve('.');
    this.baseUrl = options.baseUrl || 'https://letgolist.pages.dev';
    this.profileDir = options.profileDir || resolve(this.projectRoot, '.playwright-profile');
    this.exporter = new SyndicationExporter({
      projectRoot: this.projectRoot,
      baseUrl: this.baseUrl,
    });
  }

  /**
   * Builds a normalized, channel-ready payload with absolute photo paths
   * and the scattered /l/<public_token>.html spec-card URL.
   */
  buildPostingPayload(item, channel) {
    if (!item) throw new Error('Item record is required.');
    const ch = channel.toLowerCase();
    if (!['facebook', 'kijiji', 'ebay'].includes(ch)) {
      throw new Error(`Unsupported channel "${channel}". Expected: facebook, kijiji, or ebay.`);
    }

    const slug = item.public_token || item.id;
    const showcaseUrl = `${this.baseUrl}/l/${slug}.html`;
    const price = item.pricing?.active_price || item.pricing?.fair_market || 0;
    const loc = item.location?.public_region;
    const locStr = loc ? `${loc.city}, ${loc.region} (${loc.postal_area})` : 'Milton, ON (L9T area)';

    const rawPhotos = item.media?.gallery || (item.media?.primary_image ? [item.media.primary_image] : []);
    const photoPaths = rawPhotos
      .filter(p => !p.toLowerCase().endsWith('.mov') && !p.toLowerCase().endsWith('.mp4'))
      .map(p => resolve(this.projectRoot, p))
      .filter(abs => existsSync(abs));

    const channelData = item.syndication?.[ch] || {};
    const title = (channelData.title || item.title).slice(0, ch === 'ebay' ? 80 : 100);
    const description = channelData.description || this.exporter._generateDefaultDescription(item, locStr, showcaseUrl);

    return {
      itemId: item.id,
      channel: ch,
      title,
      price: String(price),
      condition: item.condition,
      location: locStr,
      showcaseUrl,
      description,
      photoPaths,
      tags: channelData.tags || [],
    };
  }

  async _openContext() {
    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      return { errorStatus: 'playwright_missing', message: 'Playwright is not installed. Run `npm install -D playwright && npx playwright install chromium`.' };
    }

    try {
      const context = await playwright.chromium.launchPersistentContext(this.profileDir, {
        headless: false,
        viewport: { width: 1360, height: 900 },
      });
      return { context };
    } catch (err) {
      if (String(err.message).includes('ProcessSingleton') || String(err.message).includes('SingletonLock')) {
        return {
          errorStatus: 'profile_locked',
          message: 'Another letgolist Chromium window is still open and locking .playwright-profile/. Close that Chromium window first, then retry.',
        };
      }
      throw err;
    }
  }

  _getLiveUrlRegex(channel) {
    if (channel === 'facebook') return /facebook\.com\/marketplace\/item\/\d+/;
    if (channel === 'kijiji') return /kijiji\.ca\/v-/;
    if (channel === 'ebay') return /ebay\.(ca|com)\/itm\/\d+/;
    return /$^/;
  }

  async _waitForReviewCompletion(page, channel, timeoutMs = 600000) {
    const liveRegex = this._getLiveUrlRegex(channel);
    if (liveRegex.test(page.url())) {
      return { status: 'listed', url: page.url() };
    }
    return Promise.race([
      page.waitForURL(liveRegex, { timeout: timeoutMs }).then(() => ({ status: 'listed', url: page.url() })),
      page.waitForEvent('close', { timeout: timeoutMs }).then(() => ({ status: 'ready_for_review', url: null })),
    ]).catch(() => ({ status: 'ready_for_review', url: null }));
  }

  _attachNavigationWatcher(page, item, channel, mode, store) {
    page.on('framenavigated', frame => {
      if (frame !== page.mainFrame()) return;
      const url = frame.url();
      const isLive =
        (channel === 'facebook' && /facebook\.com\/marketplace\/item\/\d+/.test(url)) ||
        (channel === 'kijiji' && /kijiji\.ca\/v-/.test(url)) ||
        (channel === 'ebay' && /ebay\.(ca|com)\/itm\/\d+/.test(url));

      if (isLive) {
        try {
          store.updateChannelState(item.id, channel, { status: 'listed', url });
          console.log(`\n✔ Auto-captured live ${channel} listing URL for ${item.id}: ${url}`);
          this._notify('letgolist Listing Published', `${item.title} is live on ${channel}.`);
        } catch {
          // Non-fatal if store is locked
        }
      } else if (
        mode === 'draft' &&
        channel === 'facebook' &&
        /facebook\.com\/marketplace\/you\/selling/.test(url)
      ) {
        try {
          store.updateChannelState(item.id, 'facebook', { status: 'draft_saved', url });
          this._notify('letgolist Draft Ready', `${item.title} saved as Facebook draft. Ready for your review.`);
        } catch {
          // Non-fatal
        }
      }
    });
  }

  async _processItemOnPage(page, item, channel, mode, store) {
    const payload = this.buildPostingPayload(item, channel);
    this._attachNavigationWatcher(page, item, channel, mode, store);

    await page.goto(CHANNEL_URLS[payload.channel], { waitUntil: 'domcontentloaded' });

    if (payload.channel === 'facebook') {
      await this._tryFillFacebook(page, payload, item);
      if (mode === 'draft') {
        const draftRes = await this._trySaveFacebookDraft(page);
        if (draftRes.saved) {
          store.updateChannelState(item.id, 'facebook', {
            status: 'draft_saved',
            url: 'https://www.facebook.com/marketplace/you/selling',
          });
          this._notify('letgolist Draft Ready', `${item.title} saved as Facebook draft. Ready for your review.`);
          return {
            status: 'draft_saved',
            url: 'https://www.facebook.com/marketplace/you/selling',
            message: `Saved Facebook Marketplace draft for ${item.id}. Review & publish at https://www.facebook.com/marketplace/you/selling`,
            payload,
          };
        }
        return {
          status: draftRes.reason || 'error',
          message: draftRes.message || `Could not save Facebook draft for ${item.id}.`,
          payload,
        };
      }
    } else if (payload.channel === 'kijiji') {
      await this._tryFillKijiji(page, payload, item);
    } else if (payload.channel === 'ebay') {
      await this._tryFillEbay(page, payload);
    }

    return {
      status: 'ready_for_review',
      message: `Browser opened for ${payload.channel}. Review pre-filled fields, click Publish (URL auto-saves on redirect), or record manually with: node bin/letgo.js channels ${item.id} --${payload.channel}=<LISTING_URL>`,
      payload,
    };
  }

  /**
   * Launches a persistent Chromium session for a single item.
   */
  async launchAssistedPost(item, channel, options = {}) {
    const mode = options.mode || 'review';
    const payload = this.buildPostingPayload(item, channel);
    const opened = await this._openContext();
    if (opened.errorStatus) {
      return { status: opened.errorStatus, message: opened.message, payload };
    }

    const { context } = opened;
    const page = context.pages()[0] || await context.newPage();
    const store = new InventoryStore({ projectRoot: this.projectRoot });
    const result = await this._processItemOnPage(page, item, payload.channel, mode, store);

    if (result.status === 'draft_saved') {
      await context.close();
    }
    return result;
  }

  /**
   * Sequentially stages multiple items in one persistent Chromium session
   * (ideal for batch Facebook --draft staging without hitting SingletonLock).
   */
  async postBatch(items, channel, options = {}) {
    const mode = options.mode || 'draft';
    if (!items || items.length === 0) {
      return { status: 'empty', total: 0, saved: 0, results: [] };
    }

    const opened = await this._openContext();
    if (opened.errorStatus) {
      return { status: opened.errorStatus, message: opened.message, total: items.length, saved: 0, results: [] };
    }

    const { context } = opened;
    const store = new InventoryStore({ projectRoot: this.projectRoot });
    const results = [];
    let savedCount = 0;

    try {
      let page = context.pages()[0] || await context.newPage();
      let limitHit = false;
      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        if (limitHit) {
          results.push({ id: item.id, status: 'skipped_limit', message: 'Skipped due to channel rate/listing limit.' });
          continue;
        }
        if (mode === 'review' && idx > 0) {
          page = await context.newPage();
        }
        let res = await this._processItemOnPage(page, item, channel, mode, store);
        if (mode === 'review' && res.status === 'ready_for_review') {
          console.log(`[AssistedPoster] Waiting for operator to Publish ${item.id} on ${channel} (or close tab)...`);
          const outcome = await this._waitForReviewCompletion(page, channel);
          res = {
            ...res,
            status: outcome.status,
            url: outcome.url || res.url || null,
          };
          if (outcome.status === 'listed' && outcome.url) {
            try {
              store.updateChannelState(item.id, channel, { status: 'listed', url: outcome.url });
            } catch {
              // Non-fatal if running via remote worker
            }
          }
        }
        results.push({ id: item.id, status: res.status, url: res.url || null, message: res.message });
        if (res.status === 'draft_saved') {
          savedCount++;
        } else if (res.status === 'limit_reached') {
          limitHit = true;
        }
      }
    } finally {
      if (mode === 'draft') {
        await context.close();
      }
    }

    if (savedCount > 0) {
      this._notify('letgolist Batch Drafts Ready', `${savedCount}/${items.length} ${channel} draft(s) saved and awaiting your review.`);
    }

    return {
      status: 'batch_complete',
      channel,
      mode,
      total: items.length,
      saved: savedCount,
      results,
    };
  }

  _notify(title, message) {
    if (process.platform === 'darwin') {
      const safeTitle = String(title).replace(/"/g, '\\"');
      const safeMsg = String(message).replace(/"/g, '\\"');
      execFile('osascript', ['-e', `display notification "${safeMsg}" with title "${safeTitle}"`], () => {});
    }
  }

  async _trySaveFacebookDraft(page) {
    try {
      await page.waitForTimeout(2500);
      let draftBtn = page.getByRole('button', { name: /save\s*draft/i }).first();
      if (!(await draftBtn.count())) {
        draftBtn = page.getByText(/^save\s*draft$/i).first();
      }
      await draftBtn.waitFor({ state: 'visible', timeout: 6000 });
      await draftBtn.scrollIntoViewIfNeeded();

      for (let attempt = 0; attempt < 8; attempt++) {
        const disabled = await draftBtn.getAttribute('aria-disabled');
        if (disabled !== 'true') {
          await draftBtn.click({ force: true });
          await Promise.race([
            page.waitForURL(/facebook\.com\/marketplace\/you\/selling/, { timeout: 6000 }),
            page.waitForTimeout(3500),
          ]);
          const currentUrl = page.url();
          if (/facebook\.com\/marketplace\/you\/selling/i.test(currentUrl)) {
            return { saved: true };
          }
          const bodyText = await page.locator('body').innerText().catch(() => '');
          if (/reached.*limit|listing limit|limit reached|can't create more|try again later/i.test(bodyText)) {
            return {
              saved: false,
              reason: 'limit_reached',
              message: 'Facebook Marketplace listing/draft limit reached.',
            };
          }
          return {
            saved: false,
            reason: 'draft_not_confirmed',
            message: `Save draft clicked, but page remained at ${currentUrl}`,
          };
        }
        await page.waitForTimeout(500);
      }
      console.warn('[AssistedPoster] Save draft button remained aria-disabled="true".');
      return { saved: false, reason: 'draft_disabled', message: 'Save draft button remained disabled.' };
    } catch (err) {
      console.warn(`[AssistedPoster] Auto Save draft failed: ${err.message}`);
      return { saved: false, reason: 'error', message: err.message };
    }
  }

  async _tryFillFacebook(page, payload, item = {}) {
    try {
      await page.waitForSelector('input[type="file"]', { timeout: 8000 });
      if (payload.photoPaths.length > 0) {
        await page.setInputFiles('input[type="file"]', payload.photoPaths.slice(0, 10));
      }
      const titleInput = page.locator('label:has-text("Title") input, input[aria-label="Title"]').first();
      if (await titleInput.count()) await titleInput.fill(payload.title);

      const priceInput = page.locator('label:has-text("Price") input, input[aria-label="Price"]').first();
      if (await priceInput.count()) await priceInput.fill(payload.price);

      const condMap = {
        new: 'New',
        like_new: 'Used - Like New',
        good: 'Used - Good',
        fair: 'Used - Fair',
      };
      const condText = condMap[String(item.condition || 'good').toLowerCase()] || 'Used - Good';
      try {
        const condDropdown = page.locator('label:has-text("Condition"), [aria-label="Condition"]').first();
        if (await condDropdown.count()) {
          await condDropdown.click();
          const opt = page.locator(`[role="option"]:has-text("${condText}"), [role="menuitem"]:has-text("${condText}")`).first();
          if (await opt.count()) await opt.click();
        }
      } catch {
        // Ignore dropdown mismatch
      }

      const descInput = page.locator('label:has-text("Description") textarea, textarea[aria-label="Description"]').first();
      if (await descInput.count()) await descInput.fill(payload.description);
    } catch {
      // Login wall or layout shift — leave browser open with payload printed in terminal.
    }
  }

  async _tryFillKijiji(page, payload, item = {}) {
    try {
      // Step 1 (/p-select-category.html): fill Ad Title (64 char Kijiji limit) and click Next
      const titleInput = page.locator('#AdTitleForm, input[name="postAdForm.title"], textarea[name="postAdForm.title"], input[placeholder*="What are you selling" i]').first();
      await titleInput.waitFor({ state: 'visible', timeout: 8000 });
      await titleInput.fill(payload.title.slice(0, 64));
      await page.waitForTimeout(800);

      const nextBtn = page.getByRole('button', { name: /^next$/i }).first();
      if (await nextBtn.count()) {
        await nextBtn.click();
      }

      // Step 1b: Try Kijiji "Suggested category" card first, otherwise walk manual category tree
      let selected = false;
      try {
        const suggestedHeading = page.getByText('Suggested category', { exact: false }).first();
        await suggestedHeading.waitFor({ state: 'visible', timeout: 3500 });
        const suggestedCard = page
          .locator('xpath=//*[normalize-space(.)="Suggested category"]/following::*[self::button or self::a or @role="button"][1]')
          .first();
        if (await suggestedCard.count()) {
          await suggestedCard.click();
          selected = true;
        }
      } catch {
        // Fall through to manual category path
      }

      if (!selected) {
        const catLower = String(item.category || '').toLowerCase();
        const manualPath = catLower.includes('fitness')
          ? ['Buy & Sell', 'Sporting Goods & Exercise', 'Exercise Equipment']
          : catLower.includes('laptop') || catLower.includes('surface')
            ? ['Buy & Sell', 'Computers', 'Laptops']
            : catLower.includes('networking') || catLower.includes('firewall') || catLower.includes('dock') || catLower.includes('peripheral')
              ? ['Buy & Sell', 'Computers', 'Computer Accessories']
              : catLower.includes('phone')
                ? ['Buy & Sell', 'Phones']
                : catLower.includes('tablet')
                  ? ['Buy & Sell', 'iPads & Tablets']
                  : ['Buy & Sell'];

        for (const stepText of manualPath) {
          try {
            const stepEl = page.getByText(stepText, { exact: true }).first();
            await stepEl.waitFor({ state: 'visible', timeout: 4000 });
            await stepEl.click();
            await page.waitForTimeout(600);
          } catch {
            break;
          }
        }
      }

      // Wait for Step 2 (/p-post-ad.html) navigation before locating Description
      await page.waitForURL(/\/p-post-ad\.html/, { timeout: 120000 });

      // Step 2 (/p-post-ad.html): wait for description field before filling details & photos
      const descInput = page.locator('#pstad-descrptn, textarea[name="postAdForm.description"], textarea[aria-label*="Description" i]').first();
      await descInput.waitFor({ state: 'visible', timeout: 10000 });
      await descInput.fill(payload.description);

      if (payload.photoPaths.length > 0) {
        try {
          const fileInput = page.locator('input[type="file"]').first();
          if (await fileInput.count()) {
            await fileInput.setInputFiles(payload.photoPaths.slice(0, 10));
          }
        } catch {
          // Photo input layout shift — continue filling price
        }
      }

      try {
        const priceInput = page.locator('#PriceAmount, input[name="postAdForm.priceAmount"], input[aria-label*="Price" i]').first();
        if (await priceInput.count()) {
          await priceInput.fill(payload.price);
        }
      } catch {
        // Ignore if price field differs by category
      }

      try {
        const locationInput = page.locator('#LocationInput, input[name="postAdForm.location"], input[placeholder*="postal code" i], input[aria-label*="Location" i]').first();
        if (await locationInput.count()) {
          await locationInput.fill('Milton, ON');
        }
      } catch {
        // Location may already default from profile
      }
    } catch (err) {
      console.warn(`[AssistedPoster] Kijiji pre-fill paused: ${err.message}`);
    }
  }

  async _tryFillEbay(page, payload) {
    try {
      const searchInput = page.locator('input[placeholder*="Tell us what you" i], input[aria-label*="Tell us what you" i], input[name="q"]').first();
      if (await searchInput.count()) {
        await searchInput.fill(payload.title);
      }
      const titleInput = page.locator('input[name="title"], input[aria-label*="Item title" i]').first();
      if (await titleInput.count()) {
        await titleInput.fill(payload.title);
      }
      const priceInput = page.locator('input[name="price"], input[aria-label*="Price" i]').first();
      if (await priceInput.count()) {
        await priceInput.fill(payload.price);
      }
    } catch {
      // Login wall or Seller Hub layout shift — leave browser open.
    }
  }

  /**
   * Read-only metrics snapshot using the existing persistent .playwright-profile/.
   * Best-effort: returns nulls instead of throwing if a platform layout changes
   * or a login/checkpoint wall appears.
   */
  async captureListingMetrics(channel, listingUrl, { timeoutMs = 15000 } = {}) {
    if (!listingUrl) {
      return { status: 'missing_url', channel, views: null, saves: null, inquiries: null, captured_by: 'assisted' };
    }
    const opened = await this._openContext();
    if (opened.errorStatus) {
      return { status: opened.errorStatus, message: opened.message, channel, views: null, saves: null, inquiries: null, captured_by: 'assisted' };
    }
    const { context } = opened;
    try {
      const page = context.pages()[0] || (await context.newPage());
      await page.goto(listingUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      await page.waitForTimeout(1500);
      const bodyText = await page.evaluate(() => document.body?.innerText || '');
      const parsed = extractListingMetricsFromText(bodyText);
      return {
        status: 'ok',
        channel,
        raw_url: listingUrl,
        ...parsed,
        captured_by: 'assisted',
      };
    } catch (err) {
      return {
        status: 'error',
        message: err.message,
        channel,
        raw_url: listingUrl,
        views: null,
        saves: null,
        inquiries: null,
        captured_by: 'assisted',
      };
    } finally {
      await context.close().catch(() => {});
    }
  }
}

export function extractListingMetricsFromText(text = '') {
  const normalized = String(text || '').replace(/,/g, '');
  const pickNum = patterns => {
    for (const re of patterns) {
      const m = normalized.match(re);
      if (m && m[1] !== undefined) {
        const n = Number(m[1]);
        if (Number.isFinite(n)) return n;
      }
    }
    return null;
  };

  return {
    views: pickNum([
      /(\d+)\s+views?\b/i,
      /\bviews?\s*[:\-]?\s*(\d+)/i,
    ]),
    saves: pickNum([
      /(\d+)\s+(?:saves?|saved|watchers?)\b/i,
      /\b(?:saves?|watchers?)\s*[:\-]?\s*(\d+)/i,
    ]),
    inquiries: pickNum([
      /(\d+)\s+(?:messages?|inquiries|chats?)\b/i,
      /\b(?:messages?|inquiries)\s*[:\-]?\s*(\d+)/i,
    ]),
  };
}
