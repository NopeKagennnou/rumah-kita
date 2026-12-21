import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { once } from 'node:events';
import { HouseholdStore } from '../src/core/household-store.js';
import { createRumahKitaServer } from '../src/server/index.js';

function element() {
  return {
    value: '', children: [], dataset: {},
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    setAttribute(key, value) { this[key] = value; },
    addEventListener(event, handler) { this[event] = handler; },
    showModal() { this.open = true; },
    close() { this.open = false; }
  };
}

// Use the page's handlers and the real local API with a minimal DOM.
async function dashboard(t) {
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
    fields[id] = element();
  }
  fields.transactionForm.elements = [fields.trxTitle, fields.trxAmount];
  fields.taskForm.elements = [fields.taskTitle];
  const submit = (form) => form.submit({ currentTarget: form, preventDefault() {} });
  let offline = '';
  await vm.runInNewContext(script, {
    document: { getElementById: (id) => fields[id], createElement: element },
    fetch: (url, options) => {
      if (url === offline) throw new TypeError('Offline');
      return fetch(base + url, options);
    },
    TypeError
  });
  assert.ok(fields.kpiBalance.textContent);
  assert.equal(fields.exportSanitizedBtn.disabled, false);
  return { fields, filePath, store, submit, disconnect: (url) => { offline = url; } };
}

test('forms keep failed edits and distinguish a saved change from a failed refresh', async (t) => {
  const { fields, filePath, store, submit, disconnect } = await dashboard(t);

  fs.mkdirSync(filePath);
  fields.trxTitle.value = 'Iuran';
  fields.trxAmount.value = '12000';
  fields.taskTitle.value = 'Piket';
  for (const name of ['Transaction', 'Task']) {
    const key = name.toLowerCase();
    const form = fields[key + 'Form'];
    fields['open' + name].click();
    await submit(form);
    assert.equal(fields[key + 'Dialog'].open, true);
    assert.match(fields[key + 'Error'].textContent, /Gagal menyimpan/);
    assert.ok(form.elements.every((field) => !field.disabled));
    fields['cancel' + name].click();
  }
  assert.equal(fields.trxTitle.value, 'Iuran');
  assert.equal(fields.trxAmount.value, '12000');
  assert.equal(fields.taskTitle.value, 'Piket');

  fs.rmdirSync(filePath);
  fields.openTransaction.click();
  await submit(fields.transactionForm);
  assert.equal(fields.requestError.hidden, true);
  assert.equal(fields.trxTitle.value, '');
  assert.equal(fields.trxAmount.value, '');
  assert.equal(store.getState().transactions.filter((row) => row.title === 'Iuran').length, 1);

  fields.openTask.click();
  disconnect('/api/tasks');
  await submit(fields.taskForm);
  assert.equal(fields.taskTitle.value, 'Piket');
  assert.match(fields.taskError.textContent, /belum diketahui/);

  disconnect('/api/dashboard');
  await submit(fields.taskForm);
  assert.equal(fields.taskTitle.value, '');
  assert.equal(fields.taskDialog.open, false);
  assert.equal(fields.exportSanitizedBtn.disabled, true);
  assert.match(fields.errorMessage.textContent, /sudah tersimpan/);
  assert.equal(new HouseholdStore({ filePath }).getState().tasks[0].title, 'Piket');
});

test('ledger uses the selected sign and can show older entries', async (t) => {
  const { fields, store, submit } = await dashboard(t);
  const initial = store.getDashboardSummary().finance.balance;
  for (const [kind, title, amount] of [['out', 'Sabun', -12000], ['in', 'Iuran', 25000]]) {
    fields.openTransaction.click();
    fields.trxKind.value = kind;
    fields.trxKind.change();
    assert.equal(fields.categoryLabel.hidden, kind === 'in');
    fields.trxTitle.value = title;
    fields.trxAmount.value = String(Math.abs(amount));
    await submit(fields.transactionForm);
    assert.equal(fields.transactionDialog.open, false);
    assert.equal(store.getState().transactions[0].amount, amount);
  }
  assert.equal(store.getDashboardSummary().finance.balance, initial + 13000);
  assert.equal(fields.transactionsTableBody.children.length, 5);
  fields.moreTransactions.click();
  assert.equal(fields.transactionsTableBody.children.length, 7);
  fields.moreTransactions.click();
  assert.equal(fields.transactionsTableBody.children.length, 5);
});

test('task dates, stock adjustments and device changes reach the store', async (t) => {
  const { fields, store, submit } = await dashboard(t);
  fields.openTask.click();
  fields.taskTitle.value = 'Isi galon';
  fields.taskDueDate.value = '2027-01-02';
  await submit(fields.taskForm);
  assert.equal(store.getState().tasks[0].dueDate, '2027-01-02');

  const click = (list, button) => list.click({ target: { closest: () => button } });
  const tasks = fields.tasksContainer;
  await click(tasks, tasks.children[0].children[0]);
  assert.equal(store.getState().tasks[0].completed, true);
  const stock = fields.inventoryContainer;
  const initial = store.getState();
  await click(stock, stock.children[0].children[1].children[0]);
  assert.equal(store.getState().inventory[0].quantity, initial.inventory[0].quantity - 1);
  const devices = fields.devicesContainer;
  await click(devices, devices.children[0].children[2]);
  assert.notEqual(store.getState().devices[0].status, initial.devices[0].status);
});
