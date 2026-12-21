import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createRumahKitaServer } from '../src/server/index.js';

const chrome = process.env.CHROME_BIN || (process.env.GITHUB_ACTIONS && 'google-chrome');

test('Chrome displays the ledger and household lists', { skip: !chrome }, async (t) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rumah-chrome-'));
  const { server, store } = createRumahKitaServer();
  t.after(() => {
    server.close();
    fs.rmSync(profile, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const state = store.getState();

  for (const width of [390, 1280]) {
    const { stdout } = await promisify(execFile)(chrome, [
      '--headless', '--no-first-run', '--disable-background-networking',
      `--user-data-dir=${profile}`, `--window-size=${width},850`,
      '--virtual-time-budget=5000', '--dump-dom', url
    ], { timeout: 25000 });
    assert.match(stdout, /id="kpiBalance"[^>]*>Rp/);
    assert.ok(stdout.includes(state.transactions[0].title));
    assert.ok(stdout.includes(state.tasks[0].title));
    assert.ok(stdout.includes(state.inventory[0].item));
    assert.ok(stdout.includes(state.devices[0].name));
  }
});
