/**
 * letgolist - Mobile & Staging Intake Manager
 * Lists loose media dropped in Sales/Intake/ and groups them into
 * structured Sales/<Category>/<ItemName>/ lots for scanning and curation.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  copyFileSync,
  statSync,
} from 'node:fs';
import { resolve, join, relative, extname, basename } from 'node:path';
import { CatalogScanner } from './scanner.js';

const MEDIA_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.mov', '.mp4'];

function sanitizeSegment(value, label) {
  const cleaned = String(value || '')
    .trim()
    .replace(/[<>:"|?*]/g, '')
    .replace(/[\\/]+/g, '-')
    .replace(/^\.+|\.+$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error(`Invalid ${label}: "${value}"`);
  }
  return cleaned;
}

export class IntakeManager {
  constructor(options = {}) {
    this.projectRoot = resolve(options.projectRoot || '.');
    this.salesDir = resolve(options.salesDir || join(this.projectRoot, 'Sales'));
    this.intakeDir = resolve(options.intakeDir || join(this.salesDir, 'Intake'));
  }

  /**
   * Ensures Sales/Intake/ exists and returns all staged media files.
   */
  listStaged() {
    if (!existsSync(this.intakeDir)) {
      mkdirSync(this.intakeDir, { recursive: true });
    }

    const staged = [];
    this._collectMedia(this.intakeDir, staged);
    staged.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    return staged;
  }

  _collectMedia(dirPath, results) {
    const entries = readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = join(dirPath, entry.name);
      if (entry.isDirectory()) {
        this._collectMedia(fullPath, results);
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (MEDIA_EXTENSIONS.includes(ext)) {
          const stats = statSync(fullPath);
          results.push({
            name: entry.name,
            relativePath: relative(this.intakeDir, fullPath).replace(/\\/g, '/'),
            fullPath,
            sizeBytes: stats.size,
            mtime: stats.mtime.toISOString(),
          });
        }
      }
    }
  }

  /**
   * Groups selected staged files (or all staged files) into Sales/<category>/<name>/
   * and optionally triggers CatalogScanner.scan().
   */
  stageLot({ category, name, files = 'all', copy = false, scan = true } = {}) {
    const safeCategory = sanitizeSegment(category, 'category');
    if (safeCategory.toLowerCase() === 'intake') {
      throw new Error('Target category cannot be "Intake".');
    }
    const safeName = sanitizeSegment(name, 'item name');

    const staged = this.listStaged();
    if (staged.length === 0) {
      throw new Error(`No staged media files found in ${this.intakeDir}`);
    }

    let selected;
    if (files === 'all' || (Array.isArray(files) && files.length === 1 && files[0] === 'all')) {
      selected = staged;
    } else if (Array.isArray(files) && files.length > 0) {
      const requested = new Set(files.map(f => String(f).trim()).filter(Boolean));
      selected = staged.filter(
        item => requested.has(item.relativePath) || requested.has(item.name)
      );
      if (selected.length !== requested.size) {
        const foundNames = new Set(selected.flatMap(s => [s.relativePath, s.name]));
        const missing = [...requested].filter(r => !foundNames.has(r));
        throw new Error(`Staged file(s) not found in Intake: ${missing.join(', ')}`);
      }
    } else {
      throw new Error('Specify --files=<file1,file2> or --all to stage a lot.');
    }

    const targetDir = resolve(this.salesDir, safeCategory, safeName);
    if (!targetDir.startsWith(this.salesDir)) {
      throw new Error('Target path escapes Sales directory.');
    }
    mkdirSync(targetDir, { recursive: true });

    const movedFiles = [];
    for (const file of selected) {
      const destName = basename(file.name);
      const destPath = join(targetDir, destName);
      if (existsSync(destPath)) {
        throw new Error(`Destination file already exists: ${relative(this.projectRoot, destPath)}`);
      }
      if (copy) {
        copyFileSync(file.fullPath, destPath);
      } else {
        renameSync(file.fullPath, destPath);
      }
      movedFiles.push(relative(this.projectRoot, destPath).replace(/\\/g, '/'));
    }

    let scanResult = null;
    if (scan) {
      const scanner = new CatalogScanner({
        projectRoot: this.projectRoot,
        salesDir: this.salesDir,
      });
      scanResult = scanner.scan();
    }

    const expectedPrefix = relative(this.projectRoot, targetDir).replace(/\\/g, '/');
    const discoveredLot = scanResult
      ? scanResult.items.find(item =>
          (item.media?.gallery || []).some(p => p.startsWith(expectedPrefix + '/'))
        )
      : null;

    return {
      targetDir: expectedPrefix,
      movedFiles,
      discoveredLotId: discoveredLot ? discoveredLot.id : null,
      scanResult,
    };
  }
}
