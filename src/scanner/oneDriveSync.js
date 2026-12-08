/**
 * letgolist - OneDrive Sales Diff & Sync
 * Measures differences between a cloud-mounted Sales folder (default: OneDrive-Personal/Sales)
 * and local Sales/ (excluding Sales/Intake/ and legacy PII/moved aliases),
 * copies new item lots into local Sales/, converts HEIC -> JPG on macOS,
 * and triggers CatalogScanner + ChannelAdvisor.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  copyFileSync,
  unlinkSync,
  statSync,
} from 'node:fs';
import { resolve, join, relative, extname } from 'node:path';
import { homedir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { CatalogScanner } from './scanner.js';
import { ChannelAdvisor } from '../analytics/channelAdvisor.js';

const MEDIA_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.mov', '.mp4'];
const DEFAULT_SKIP_PREFIXES = ['Intake', 'CarSeats/AhmedBooster', 'Fitness/Treadmill'];

export class OneDriveSync {
  constructor(options = {}) {
    this.projectRoot = resolve(options.projectRoot || '.');
    this.salesDir = resolve(options.salesDir || join(this.projectRoot, 'Sales'));
    this.sourceDir = resolve(
      options.sourceDir || join(homedir(), 'Library', 'CloudStorage', 'OneDrive-Personal', 'Sales')
    );
    this.skipPrefixes = options.skipPrefixes || DEFAULT_SKIP_PREFIXES;
  }

  _shouldSkip(relPath) {
    const norm = relPath.replace(/\\/g, '/');
    return this.skipPrefixes.some(prefix => norm === prefix || norm.startsWith(prefix + '/'));
  }

  _collectSourceMedia(dirPath, results) {
    const entries = readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = join(dirPath, entry.name);
      const relPath = relative(this.sourceDir, fullPath).replace(/\\/g, '/');
      if (this._shouldSkip(relPath)) continue;

      if (entry.isDirectory()) {
        this._collectSourceMedia(fullPath, results);
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (MEDIA_EXTENSIONS.includes(ext)) {
          results.push({ relPath, fullPath, ext });
        }
      }
    }
  }

  /**
   * Computes which media files in sourceDir do not yet exist in local Sales/
   * (treating an existing .jpg with the same basename as already converted from .heic).
   */
  diff() {
    if (!existsSync(this.sourceDir)) {
      throw new Error(`Cloud Sales folder not found at: ${this.sourceDir}`);
    }

    const sourceFiles = [];
    this._collectSourceMedia(this.sourceDir, sourceFiles);

    const missing = [];
    const newFolders = new Set();

    for (const file of sourceFiles) {
      const localTarget = join(this.salesDir, file.relPath);
      const localJpgEquiv = file.ext === '.heic'
        ? localTarget.replace(/\.heic$/i, '.jpg')
        : null;

      const existsLocally =
        existsSync(localTarget) || (localJpgEquiv && existsSync(localJpgEquiv));

      if (!existsLocally) {
        missing.push(file);
        const parts = file.relPath.split('/');
        if (parts.length > 1) {
          newFolders.add(parts.slice(0, -1).join('/'));
        }
      }
    }

    return {
      sourceDir: this.sourceDir,
      salesDir: this.salesDir,
      newFolders: [...newFolders].sort(),
      newFiles: missing.map(m => m.relPath),
    };
  }

  /**
   * Syncs new media files from sourceDir into local Sales/, converts HEIC -> JPG
   * on macOS, scans into data/inventory.json, and returns draft IDs + channel advice.
   */
  sync({ dryRun = false, convertHeic = true } = {}) {
    const diffResult = this.diff();
    if (dryRun || diffResult.newFiles.length === 0) {
      return {
        dryRun,
        ...diffResult,
        copiedFiles: [],
        convertedFiles: [],
        newDraftIds: [],
        recommendations: [],
      };
    }

    const copiedFiles = [];
    const convertedFiles = [];

    for (const relPath of diffResult.newFiles) {
      const src = join(this.sourceDir, relPath);
      const dest = join(this.salesDir, relPath);
      mkdirSync(resolve(dest, '..'), { recursive: true });
      copyFileSync(src, dest);
      copiedFiles.push(relPath);

      if (convertHeic && process.platform === 'darwin' && extname(dest).toLowerCase() === '.heic') {
        const jpgDest = dest.replace(/\.heic$/i, '.jpg');
        execFileSync('sips', ['-s', 'format', 'jpeg', dest, '--out', jpgDest], { stdio: 'ignore' });
        if (existsSync(jpgDest) && statSync(jpgDest).size > 0) {
          unlinkSync(dest);
          convertedFiles.push(relative(this.salesDir, jpgDest).replace(/\\/g, '/'));
        }
      }
    }

    const scanner = new CatalogScanner({
      projectRoot: this.projectRoot,
      salesDir: this.salesDir,
    });
    const scanResult = scanner.scan();
    const drafts = scanResult.items.filter(i => i.status === 'draft');
    const advisor = new ChannelAdvisor();

    return {
      dryRun: false,
      ...diffResult,
      copiedFiles,
      convertedFiles,
      scanResult: {
        total_lots_discovered: scanResult.total_lots_discovered,
        created_count: scanResult.created_count,
        updated_count: scanResult.updated_count,
      },
      newDraftIds: drafts.map(d => d.id),
      recommendations: drafts.map(d => advisor.recommend(d)),
    };
  }
}
