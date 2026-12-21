import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { HouseholdStore, StorageError } from '../src/core/household-store.js';
import { createRumahKitaServer } from '../src/server/index.js';

function tempFile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rumah-kita-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'household.json');
}

const cli = fileURLToPath(new URL('../bin/rumah-kita.js', import.meta.url));

async function withCliServer(env, run) {
  const child = spawn(process.execPath, [cli, 'serve', '--port', '0'], {
    env, stdio: ['ignore', 'pipe', 'inherit']
  });
  const lines = createInterface({ input: child.stdout });
  try {
    for await (const line of lines) {
      const match = line.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) return await run(match[0]);
    }
    assert.fail('CLI stopped before announcing its URL');
  } finally {
    lines.close();
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, 'exit');
      child.kill();
      await stopped;
    }
  }
}

test('CLI serve, status and restart share DATA_FILE', { timeout: 15000 }, async (t) => {
  const env = { ...process.env, HOST: '127.0.0.1', DATA_FILE: tempFile(t) };
  const title = 'Jadwal ronda';
  let total;
  await withCliServer(env, async (url) => {
    const res = await fetch(`${url}/api/tasks`, {
      method: 'POST', body: JSON.stringify({ title })
    });
    assert.equal(res.status, 201);
    total = (await res.json()).summary.tasks.totalTasks;
  });
  const status = JSON.parse(execFileSync(process.execPath, [cli, 'status'], { env, encoding: 'utf8' }));
  assert.equal(status.tasks.totalTasks, total);
  await withCliServer(env, async (url) => {
    const { state } = await (await fetch(`${url}/api/dashboard`)).json();
    assert.equal(state.tasks[0].title, title);
  });
});

test('invalid or unreadable files never fall back to seed data', (t) => {
  const filePath = tempFile(t);
  const invalid = new HouseholdStore().getState();
  invalid.inventory[0].quantity = null;
  for (const raw of ['{"tasks":[', 'null', '{}', JSON.stringify(invalid)]) {
    fs.writeFileSync(filePath, raw);
    assert.throws(() => new HouseholdStore({ filePath }), StorageError);
    assert.equal(fs.readFileSync(filePath, 'utf8'), raw);
  }
  assert.throws(() => new HouseholdStore({ filePath: path.dirname(filePath) }), StorageError);
});

test('failed replacement rolls back every mutation and cleans up temporary files', (t) => {
  const filePath = tempFile(t);
  const store = new HouseholdStore({ filePath });
  const before = store.getState();
  // A directory at the target path allows a temporary write but prevents rename.
  fs.mkdirSync(filePath);
  const mutations = [
    () => store.addTransaction({ title: 'Iuran', amount: 25000 }),
    () => store.addTask({ title: 'Piket' }),
    () => store.toggleTask(before.tasks[0].id),
    () => store.toggleDevice(before.devices[0].id),
    () => store.updateInventoryQuantity(before.inventory[0].id, 2)
  ];
  for (const change of mutations) {
    assert.throws(change, StorageError);
    assert.deepEqual(store.getState(), before);
    assert.deepEqual(fs.readdirSync(path.dirname(filePath)), [path.basename(filePath)]);
  }
  fs.rmdirSync(filePath);
  mutations.forEach((change) => change());
  assert.deepEqual(new HouseholdStore({ filePath }).getState(), store.getState());
  assert.equal(store.getState().transactions.length, before.transactions.length + 1);
});

test('inventory rejects invalid input and overflow without changing stored quantities', (t) => {
  const filePath = tempFile(t);
  const store = new HouseholdStore({ filePath });
  const id = store.getState().inventory[0].id;
  assert.equal(store.updateInventoryQuantity(id, -100).quantity, 0);
  assert.equal(store.updateInventoryQuantity(id, 0.5).quantity, 0.5);
  for (const value of [undefined, null, true, '1', 'abc', [], NaN, Infinity, -Infinity]) {
    assert.throws(() => store.updateInventoryQuantity(id, value), /finite number/);
  }
  assert.equal(new HouseholdStore({ filePath }).getState().inventory[0].quantity, 0.5);
  store.updateInventoryQuantity(id, Number.MAX_VALUE);
  assert.throws(() => store.updateInventoryQuantity(id, Number.MAX_VALUE), /resulting/);
  assert.equal(store.getState().inventory[0].quantity, Number.MAX_VALUE);
});

test('API distinguishes invalid adjustments from failed saves', async (t) => {
  const filePath = tempFile(t);
  const store = new HouseholdStore({ filePath });
  const before = store.getState();
  const { server } = createRumahKitaServer({ store });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/inventory/${before.inventory[0].id}/adjust`;
  const post = (body) => fetch(url, { method: 'POST', body: JSON.stringify(body) });
  for (const body of [{}, { delta: null }, { delta: 'bad' }, { delta: false }]) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal(fs.existsSync(filePath), false);
  fs.mkdirSync(filePath);
  const failure = await post({ delta: 1 });
  assert.equal(failure.status, 500);
  assert.ok(!(await failure.text()).includes(filePath));
  assert.deepEqual(store.getState(), before);
});

test('default dates follow the household clock at midnight and keep explicit dates', () => {
  let instant = new Date('2026-12-31T16:59:59Z');
  const now = () => instant;
  const store = new HouseholdStore({ timeZone: 'Asia/Jakarta', now });
  assert.equal(store.addTask({ title: 'Piket' }).dueDate, '2026-12-31');
  assert.equal(new HouseholdStore({ timeZone: 'Asia/Makassar', now })
    .addTask({ title: 'Piket' }).dueDate, '2027-01-01');
  instant = new Date('2026-12-31T17:00:00Z');
  assert.equal(store.addTransaction({ title: 'Kas', amount: 2000 }).date, '2027-01-01');
  assert.equal(store.addTask({ title: 'Piket' }).dueDate, '2027-01-01');
  assert.equal(store.updateInventoryQuantity('inv-001', 1).updatedAt, '2027-01-01');
  const date = '2026-12-25';
  assert.equal(store.addTransaction({ title: 'Kas', amount: 100, date }).date, date);
  assert.equal(store.addTask({ title: 'Piket', dueDate: date }).dueDate, date);
});
