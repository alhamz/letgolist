/**
 * letgolist - ServiceDesk (http://sd.AlHaLaN) Client
 * Reads bearer token from SD_TOKEN, SD_TOKEN_FILE, or ~/.config/letgolist/sd.token
 * (never committed to Git).
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export class SdClient {
  constructor(options = {}) {
    this.baseUrl = (options.baseUrl || process.env.SD_BASE_URL || 'http://sd.AlHaLaN').replace(/\/+$/, '');
    this.tokenFile = options.tokenFile || process.env.SD_TOKEN_FILE || join(homedir(), '.config', 'letgolist', 'sd.token');
    this.requester = options.requester || 'letgolist';
    this._token = options.token || process.env.SD_TOKEN || null;
  }

  getToken() {
    if (this._token) return this._token.trim();
    if (existsSync(this.tokenFile)) {
      const val = readFileSync(this.tokenFile, 'utf8').trim();
      if (val) return val;
    }
    throw new Error(`ServiceDesk bearer token not found. Set SD_TOKEN or create ${this.tokenFile} (mode 0600).`);
  }

  async _request(method, path, body = null) {
    const token = this.getToken();
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const text = await res.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }

    if (!res.ok) {
      throw new Error(`ServiceDesk ${method} ${path} failed (${res.status}): ${JSON.stringify(parsed)}`);
    }
    return parsed;
  }

  health() {
    return this._request('GET', '/health');
  }

  listTickets() {
    return this._request('GET', '/api/tickets');
  }

  getTicket(id) {
    return this._request('GET', `/api/tickets/${encodeURIComponent(id)}`);
  }

  createTicket({
    catalog_id = 'PROV-LXC-SERV',
    record_type = 'normal_change',
    affected_cis = [],
    justification,
    time_window = 'immediate',
    parameters = {},
    schema_version = '1.0',
  }) {
    if (!justification) {
      throw new Error('Ticket requires justification.');
    }
    return this._request('POST', '/api/tickets', {
      schema_version,
      requester: this.requester,
      catalog_id,
      record_type,
      affected_cis,
      justification,
      time_window,
      parameters,
    });
  }
}
