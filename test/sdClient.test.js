import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { SdClient } from '../src/core/sdClient.js';

test('SdClient reads token from tokenFile and validates createTicket fields', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lgl-sd-'));
  const tokenPath = join(dir, 'sd.token');
  try {
    writeFileSync(tokenPath, 'sd_test_token_123\n', 'utf8');
    const client = new SdClient({ tokenFile: tokenPath, baseUrl: 'http://sd.AlHaLaN/' });

    assert.equal(client.baseUrl, 'http://sd.AlHaLaN');
    assert.equal(client.getToken(), 'sd_test_token_123');
    assert.throws(() => client.createTicket({}), /requires justification/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
