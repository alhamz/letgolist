/**
 * letgolist - Assisted Marketplace Poster (Playwright Persistent Profile)
 * Pre-fills Facebook Marketplace & Kijiji listing forms using the user's
 * logged-in browser profile, uploads local photos, and pauses at Publish.
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { SyndicationExporter } from '../syndication/exporter.js';
import { InventoryStore } from '../model/schema.js';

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

  /**
   * Launches a persistent Chromium session (logged-in cookies preserved in .playwright-profile/)
   * and pre-fills the marketplace form.
   * - mode='draft': attempts to click Save Draft (on Facebook), records 'draft_saved', and closes browser.
   * - mode='review': leaves browser open for operator Publish and auto-captures live listing URL on redirect.
   */
  async launchAssistedPost(item, channel, options = {}) {
    const mode = options.mode || 'review';
    const payload = this.buildPostingPayload(item, channel);

    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      return {
        status: 'playwright_missing',
        message: 'Playwright is not installed. Run `npm install -D playwright` (or `npx playwright install chromium`) to enable assisted browser pre-fill.',
        payload,
      };
    }

    const context = await playwright.chromium.launchPersistentContext(this.profileDir, {
      headless: false,
      viewport: { width: 1360, height: 900 },
    });

    const page = context.pages()[0] || await context.newPage();
    const store = new InventoryStore({ projectRoot: this.projectRoot });

    // Auto-capture live listing URL when user clicks Publish and the marketplace redirects
    page.on('framenavigated', frame => {
      if (frame !== page.mainFrame()) return;
      const url = frame.url();
      const isLive =
        (payload.channel === 'facebook' && /facebook\.com\/marketplace\/item\/\d+/.test(url)) ||
        (payload.channel === 'kijiji' && /kijiji\.ca\/v-/.test(url)) ||
        (payload.channel === 'ebay' && /ebay\.(ca|com)\/itm\/\d+/.test(url));
      if (isLive) {
        try {
          store.updateChannelState(item.id, payload.channel, { status: 'listed', url });
          console.log(`\n✔ Auto-captured live ${payload.channel} listing URL for ${item.id}: ${url}`);
        } catch {
          // Non-fatal if item store is locked/missing
        }
      }
    });

    if (payload.channel === 'facebook') {
      await page.goto('https://www.facebook.com/marketplace/create/item', { waitUntil: 'domcontentloaded' });
      await this._tryFillFacebook(page, payload);
      if (mode === 'draft') {
        const saved = await this._trySaveFacebookDraft(page);
        if (saved) {
          store.updateChannelState(item.id, 'facebook', {
            status: 'draft_saved',
            url: 'https://www.facebook.com/marketplace/you/selling',
          });
          await context.close();
          return {
            status: 'draft_saved',
            message: `Saved Facebook Marketplace draft for ${item.id}. Review & publish at https://www.facebook.com/marketplace/you/selling`,
            payload,
          };
        }
      }
    } else if (payload.channel === 'kijiji') {
      await page.goto('https://www.kijiji.ca/p-select-category.html', { waitUntil: 'domcontentloaded' });
      await this._tryFillKijiji(page, payload);
    } else if (payload.channel === 'ebay') {
      await page.goto('https://www.ebay.ca/sl/sell', { waitUntil: 'domcontentloaded' });
      await this._tryFillEbay(page, payload);
    }

    return {
      status: 'ready_for_review',
      message: `Browser opened for ${payload.channel}. Review pre-filled fields, click Publish (URL auto-saves on redirect), or record manually with: node bin/letgo.js channels ${item.id} --${payload.channel}=<LISTING_URL>`,
      payload,
    };
  }

  async _trySaveFacebookDraft(page) {
    try {
      const draftBtn = page.locator('div[role="button"]:has-text("Save Draft"), button:has-text("Save Draft"), [aria-label="Save Draft"]').first();
      if (await draftBtn.count()) {
        const disabled = await draftBtn.getAttribute('aria-disabled');
        if (disabled !== 'true') {
          await draftBtn.click();
          await page.waitForTimeout(1500);
          return true;
        }
      }
    } catch {
      // Fall back to leaving browser open for manual review/draft save
    }
    return false;
  }

  async _tryFillFacebook(page, payload) {
    // Best-effort selectors; if user is not logged in yet, browser stays open for login + manual retry.
    try {
      await page.waitForSelector('input[type="file"]', { timeout: 8000 });
      if (payload.photoPaths.length > 0) {
        await page.setInputFiles('input[type="file"]', payload.photoPaths.slice(0, 10));
      }
      const titleInput = page.locator('label:has-text("Title") input, input[aria-label="Title"]').first();
      if (await titleInput.count()) await titleInput.fill(payload.title);

      const priceInput = page.locator('label:has-text("Price") input, input[aria-label="Price"]').first();
      if (await priceInput.count()) await priceInput.fill(payload.price);

      const descInput = page.locator('label:has-text("Description") textarea, textarea[aria-label="Description"]').first();
      if (await descInput.count()) await descInput.fill(payload.description);
    } catch {
      // Login wall or layout shift — leave browser open with payload printed in terminal.
    }
  }

  async _tryFillKijiji(page, payload) {
    try {
      const titleInput = page.locator('#AdTitleForm, input[name="postAdForm.title"]').first();
      if (await titleInput.count()) {
        await titleInput.fill(payload.title);
      }
      const descInput = page.locator('#pstad-descrptn, textarea[name="postAdForm.description"]').first();
      if (await descInput.count()) {
        await descInput.fill(payload.description);
      }
      const priceInput = page.locator('#PriceAmount, input[name="postAdForm.priceAmount"]').first();
      if (await priceInput.count()) {
        await priceInput.fill(payload.price);
      }
      if (payload.photoPaths.length > 0) {
        const fileInput = page.locator('input[type="file"]').first();
        if (await fileInput.count()) {
          await fileInput.setInputFiles(payload.photoPaths.slice(0, 10));
        }
      }
    } catch {
      // Category selection or login wall — leave browser open.
    }
  }

  async _tryFillEbay(page, payload) {
    try {
      const searchInput = page.locator('input[placeholder*="Tell us what you" i], input[aria-label*="Tell us what you" i], input[name="q"]').first();
      if (await searchInput.count()) {
        await searchInput.fill(payload.title);
      }
    } catch {
      // Login wall or Seller Hub layout shift — leave browser open with payload printed.
    }
  }
}
