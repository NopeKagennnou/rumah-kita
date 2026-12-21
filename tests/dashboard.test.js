import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { once } from 'node:events';
import { HouseholdStore } from '../src/core/household-store.js';
import { createRumahKitaServer } from '../src/server/index.js';

// Run the dashboard's own event handlers with a minimal DOM and the real local API.
test('forms keep failed edits and distinguish a saved change from a failed refresh', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-'));
  const filePath = path.join(dir, 'data.json');
  const store = new HouseholdStore({ filePath });
  const { server } = createRumahKitaServer({ store });
  t.after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const html = await (await fetch(base)).text();
  const script = await (await fetch(base + '/app.js')).text();
  const fields = {};
  for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) {
    fields[id] = {
      value: '', appendChild() {},
      addEventListener(event, handler) { this[event] = handler; }
    };
  }
  fields.transactionForm.elements = [fields.trxTitle, fields.trxAmount];
  fields.taskForm.elements = [fields.taskTitle];
  const submit = (form) => form.submit({ currentTarget: form, preventDefault() {} });
  let offline = '';
  await vm.runInNewContext(script, {
    document: { getElementById: (id) => fields[id], createElement: () => ({}) },
    fetch: (url, options) => {
      if (url === offline) throw new TypeError('Offline');
      return fetch(base + url, options);
    },
    TypeError
  });
  assert.ok(fields.kpiBalance.textContent);

  fs.mkdirSync(filePath);
  fields.trxTitle.value = 'Iuran';
  fields.trxAmount.value = '12000';
  fields.taskTitle.value = 'Piket';
  for (const form of [fields.transactionForm, fields.taskForm]) {
    await submit(form);
    assert.equal(fields.requestError.hidden, false);
    assert.match(fields.errorMessage.textContent, /Gagal menyimpan/);
    assert.ok(form.elements.every((field) => !field.disabled));
  }
  assert.equal(fields.trxTitle.value, 'Iuran');
  assert.equal(fields.trxAmount.value, '12000');
  assert.equal(fields.taskTitle.value, 'Piket');

  fs.rmdirSync(filePath);
  await submit(fields.transactionForm);
  assert.equal(fields.requestError.hidden, true);
  assert.equal(fields.trxTitle.value, '');
  assert.equal(fields.trxAmount.value, '');
  assert.equal(store.getState().transactions.filter((row) => row.title === 'Iuran').length, 1);

  offline = '/api/tasks';
  await submit(fields.taskForm);
  assert.equal(fields.taskTitle.value, 'Piket');
  assert.match(fields.errorMessage.textContent, /belum diketahui/);

  offline = '/api/dashboard';
  await submit(fields.taskForm);
  assert.equal(fields.taskTitle.value, '');
  assert.match(fields.errorMessage.textContent, /sudah tersimpan/);
  assert.equal(new HouseholdStore({ filePath }).getState().tasks[0].title, 'Piket');
});
