/**
 * letgolist - Publish Job Queue (data/publish_jobs.json)
 * Bridges the always-on CT 600 web portal (http://letgo.AlHaLaN) with the
 * iMaCore Playwright Chromium worker so clicking "Auto-Publish 3 Items"
 * on the website executes browser automation on iMaCore and syncs URLs back.
 */

import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export class PublishQueue {
  constructor(options = {}) {
    this.projectRoot = options.projectRoot || resolve('.');
    this.jobsPath = options.jobsPath || resolve(this.projectRoot, 'data', 'publish_jobs.json');
  }

  _read() {
    if (!existsSync(this.jobsPath)) return { jobs: [] };
    try {
      const parsed = JSON.parse(readFileSync(this.jobsPath, 'utf8'));
      return { jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [] };
    } catch {
      return { jobs: [] };
    }
  }

  _write(db) {
    const dir = dirname(this.jobsPath);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(this.jobsPath, JSON.stringify(db, null, 2));
  }

  listJobs() {
    return this._read().jobs;
  }

  enqueue({ itemIds = [], channel = 'facebook', mode = 'draft', requestedBy = 'admin' }) {
    if (!Array.isArray(itemIds) || itemIds.length === 0) {
      throw new Error('At least one itemId is required to queue a publish job.');
    }
    const ch = String(channel).toLowerCase();
    if (!['facebook', 'kijiji', 'ebay'].includes(ch)) {
      throw new Error(`Unsupported channel "${channel}".`);
    }
    const db = this._read();
    const job = {
      id: `job_${randomBytes(5).toString('hex')}`,
      item_ids: itemIds,
      channel: ch,
      mode: mode === 'review' ? 'review' : 'draft',
      status: 'queued',
      requested_by: requestedBy,
      created_at: new Date().toISOString(),
      claimed_at: null,
      completed_at: null,
      results: [],
      error: null,
    };
    db.jobs.unshift(job);
    if (db.jobs.length > 50) db.jobs = db.jobs.slice(0, 50);
    this._write(db);
    return job;
  }

  claimNext() {
    const db = this._read();
    // Claim oldest queued job (FIFO)
    const idx = [...db.jobs].reverse().findIndex(j => j.status === 'queued');
    if (idx === -1) return null;
    const realIdx = db.jobs.length - 1 - idx;
    const job = db.jobs[realIdx];
    job.status = 'running';
    job.claimed_at = new Date().toISOString();
    this._write(db);
    return job;
  }

  completeJob(jobId, { status = 'completed', results = [], error = null } = {}) {
    const db = this._read();
    const job = db.jobs.find(j => j.id === jobId);
    if (!job) throw new Error(`Publish job not found: ${jobId}`);
    job.status = status;
    job.completed_at = new Date().toISOString();
    job.results = results;
    job.error = error;
    this._write(db);
    return job;
  }
}
