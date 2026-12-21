const el = (id) => document.getElementById(id);
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
});
const rupiah = (value) => (value < 0 ? '−' : '') + 'Rp' + number.format(Math.abs(value));
const categories = new Map([
  ['Groceries', 'Belanja'], ['Utilities', 'Tagihan'], ['Maintenance', 'Perawatan'],
  ['Income', 'Pemasukan'], ['Community', 'Iuran'], ['General', 'Lainnya']
]);
const priorities = new Map([['High', 'Tinggi'], ['Medium', 'Sedang'], ['Low', 'Rendah']]);
const scanLabels = new Map([
  ['WINDOWS_USER_PATH', 'Folder Windows'], ['UNIX_HOME_PATH', 'Folder pengguna'],
  ['OPENAI_OR_ANTHROPIC_API_KEY', 'Kunci API'], ['GITHUB_TOKEN', 'Token GitHub'],
  ['GENERIC_BEARER_OR_SECRET', 'Token akses'], ['MAC_ADDRESS', 'Alamat MAC']
]);

let state;
let expanded = false;

function dateLabel(value) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? 'Tanpa tanggal' : dateFormat.format(date);
}

function showError(message) {
  for (const name of ['transaction', 'task']) {
    if (el(name + 'Dialog').open) {
      el(name + 'Error').textContent = message;
      return;
    }
  }
  el('errorMessage').textContent = message;
  el('requestError').hidden = false;
}

el('dismissError').addEventListener('click', () => {
  el('requestError').hidden = true;
});

async function apiRequest(url, body) {
  const options = body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  };
  const response = await fetch(url, options);
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `Permintaan gagal (HTTP ${response.status}).`);
  }
  return response.json();
}

async function fetchDashboard(saved = false) {
  try {
    const data = await apiRequest('/api/dashboard');
    state = data.state;
    renderAll(data.summary);
    el('exportSanitizedBtn').disabled = false;
  } catch {
    state = null;
    el('exportSanitizedBtn').disabled = true;
    showError(saved
      ? 'Perubahan sudah tersimpan. Muat ulang halaman untuk melihat data terbaru.'
      : 'Catatan gagal dimuat. Periksa koneksi lalu muat ulang halaman.');
  }
}

async function saveChange(control, url, body = {}, onSaved) {
  const controls = control.elements ? Array.from(control.elements) : [control];
  for (const field of controls) field.disabled = true;
  el('requestError').hidden = true;
  el('transactionError').textContent = '';
  el('taskError').textContent = '';
  try {
    await apiRequest(url, body);
    onSaved?.();
    await fetchDashboard(true);
  } catch (error) {
    showError(error instanceof TypeError || error instanceof SyntaxError
      ? 'Status penyimpanan belum diketahui. Periksa data sebelum mengirim ulang.'
      : error.message);
  } finally {
    for (const field of controls) field.disabled = false;
  }
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function entry(title, detail) {
  const content = node('div');
  content.append(node('strong', title), node('small', detail));
  return content;
}

function renderLedger() {
  const body = el('transactionsTableBody');
  const sorted = [...state.transactions].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const rows = expanded ? sorted : sorted.slice(0, 5);
  const more = el('moreTransactions');
  more.hidden = sorted.length <= 5;
  more.textContent = expanded ? 'Tampilkan 5 terakhir' : `Lihat semua transaksi (${sorted.length})`;
  body.replaceChildren();
  if (!rows.length) {
    const empty = node('td', 'Belum ada transaksi.');
    empty.colSpan = 3;
    const row = node('tr');
    row.append(empty);
    body.append(row);
  }
  for (const trx of rows) {
    const row = node('tr');
    const detail = node('td');
    const category = categories.get(trx.category) || trx.category;
    detail.append(entry(trx.title, [category, trx.member].filter(Boolean).join(' · ')));
    const positive = trx.amount >= 0;
    const amount = (positive ? '+' : '') + rupiah(trx.amount);
    row.append(node('td', dateLabel(trx.date)), detail, node('td', amount, positive ? 'income' : 'expense'));
    body.append(row);
  }
}

el('moreTransactions').addEventListener('click', () => {
  if (!state) return;
  expanded = !expanded;
  renderLedger();
});

function renderTasks() {
  const list = el('tasksContainer');
  list.replaceChildren();
  for (const task of state.tasks) {
    const row = node('li');
    const button = node('button', null, 'task');
    button.dataset.toggleTask = task.id;
    button.setAttribute('aria-pressed', String(task.completed));
    const detail = [task.assignee, dateLabel(task.dueDate)];
    if (!task.completed) detail.push('Prioritas ' + (priorities.get(task.priority) || 'Sedang').toLowerCase());
    const content = node('span');
    content.append(node('strong', task.title), node('small', detail.filter(Boolean).join(' · ')));
    button.append(content);
    row.append(button);
    list.append(row);
  }
}

function renderStock() {
  const list = el('inventoryContainer');
  list.replaceChildren();
  for (const item of state.inventory) {
    const row = node('li');
    const low = item.quantity <= item.minThreshold;
    const detail = [item.category, `min. ${number.format(item.minThreshold)} ${item.unit}`];
    const content = entry(item.item, detail.filter(Boolean).join(' · '));
    if (low) content.append(node('small', 'Perlu dibeli', 'low'));
    const controls = node('div', null, 'controls');
    const adjust = (delta) => {
      const button = node('button', delta > 0 ? '+' : '−');
      button.dataset.invId = item.id;
      button.dataset.invDelta = String(delta);
      button.disabled = delta < 0 && item.quantity === 0;
      button.setAttribute('aria-label', (delta > 0 ? 'Tambah ' : 'Kurangi ') + item.item);
      return button;
    };
    controls.append(adjust(-1), node('span', `${number.format(item.quantity)} ${item.unit}`), adjust(1));
    row.append(content, controls);
    list.append(row);
  }
}

function renderDevices() {
  const list = el('devicesContainer');
  list.replaceChildren();
  for (const device of state.devices) {
    const row = node('li');
    const on = device.status === 'ON';
    const button = node('button', on ? 'Nyala' : 'Mati', 'switch');
    button.dataset.toggleDevice = device.id;
    button.setAttribute('aria-label', 'Status ' + device.name);
    button.setAttribute('aria-pressed', String(on));
    const use = `${device.room} · ${number.format(device.dailyHours)} jam per hari`;
    row.append(entry(device.name, use), node('span', number.format(device.watts) + ' W'), button);
    list.append(row);
  }
}

function renderAll({ meta, finance, tasks, inventory, energy }) {
  el('householdName').textContent = [meta.householdName, meta.communityUnit].filter(Boolean).join(' · ');
  el('kpiBalance').textContent = rupiah(finance.balance);
  el('kpiIncome').textContent = rupiah(finance.totalIncome);
  el('kpiExpense').textContent = rupiah(finance.totalExpense);
  el('savingsRateTag').textContent = finance.totalIncome ? number.format(finance.savingsRatePercent) + '%' : '—';
  el('taskCount').textContent = tasks.totalTasks
    ? `${tasks.completedCount} dari ${tasks.totalTasks} selesai` : 'Belum ada tugas.';
  el('stockCount').textContent = `${inventory.totalSkus} barang · ${inventory.lowStockCount} perlu dibeli`;
  el('kpiWatts').textContent = number.format(energy.currentLoadWatts) + ' W';
  el('activeDevicesTag').textContent =
    `${energy.activeDevicesCount} dari ${energy.totalDevices} alat ditandai menyala`;
  el('energyEstimate').textContent =
    `Perkiraan 30 hari · ${number.format(energy.estimatedMonthlyKwh)} kWh · ${rupiah(energy.estimatedMonthlyElectricityCostIdr)}`;
  renderLedger();
  renderTasks();
  renderStock();
  renderDevices();
}

for (const name of ['Transaction', 'Task']) {
  const id = name.toLowerCase();
  const dialog = el(id + 'Dialog');
  el('open' + name).addEventListener('click', () => {
    el(id + 'Error').textContent = '';
    dialog.showModal();
  });
  el('cancel' + name).addEventListener('click', () => dialog.close());
}

el('trxKind').addEventListener('change', () => {
  el('categoryLabel').hidden = el('trxKind').value === 'in';
});

el('transactionForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = el('trxTitle').value.trim();
  const value = Number(el('trxAmount').value);
  if (!title || !Number.isFinite(value) || value <= 0) {
    return showError('Isi keterangan dan jumlah lebih dari nol.');
  }
  const income = el('trxKind').value === 'in';
  const transaction = {
    title,
    category: income ? 'Income' : el('trxCategory').value,
    amount: income ? value : -value,
    member: el('trxMember').value.trim()
  };
  await saveChange(event.currentTarget, '/api/transactions', transaction, () => {
    el('trxTitle').value = '';
    el('trxAmount').value = '';
    el('trxKind').value = 'out';
    el('categoryLabel').hidden = false;
    el('transactionDialog').close();
  });
});

el('taskForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = el('taskTitle').value.trim();
  if (!title) return showError('Isi nama tugas.');
  const task = {
    title,
    assignee: el('taskAssignee').value.trim() || 'Siapa saja',
    priority: el('taskPriority').value,
    dueDate: el('taskDueDate').value
  };
  await saveChange(event.currentTarget, '/api/tasks', task, () => {
    el('taskTitle').value = '';
    el('taskDueDate').value = '';
    el('taskDialog').close();
  });
});

el('devicesContainer').addEventListener('click', (event) => {
  const button = event.target.closest('[data-toggle-device]');
  if (button) return saveChange(button, `/api/devices/${encodeURIComponent(button.dataset.toggleDevice)}/toggle`);
});

el('inventoryContainer').addEventListener('click', (event) => {
  const button = event.target.closest('[data-inv-id]');
  if (!button) return;
  const url = `/api/inventory/${encodeURIComponent(button.dataset.invId)}/adjust`;
  return saveChange(button, url, { delta: Number(button.dataset.invDelta) });
});

el('tasksContainer').addEventListener('click', (event) => {
  const button = event.target.closest('[data-toggle-task]');
  if (button) return saveChange(button, `/api/tasks/${encodeURIComponent(button.dataset.toggleTask)}/toggle`);
});

el('runPrivacyScanBtn').addEventListener('click', async () => {
  const text = el('privacyTestInput').value;
  const result = el('privacyScanResult');
  if (!text.trim()) {
    result.textContent = 'Masukkan teks terlebih dahulu.';
    return;
  }
  result.textContent = 'Memeriksa…';
  try {
    const data = await apiRequest('/api/privacy/audit', { text });
    result.textContent = data.clean
      ? 'Tidak ada pola yang dikenali. Periksa kembali sebelum membagikan teks.'
      : data.findings.map(({ type, count }) => `${scanLabels.get(type) || type} (${count})`).join(', ');
  } catch {
    result.textContent = 'Teks gagal diperiksa. Coba lagi.';
  }
});

el('exportSanitizedBtn').addEventListener('click', () => {
  if (!state) return;
  const data = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const link = node('a');
  link.href = URL.createObjectURL(data);
  link.download = 'rumah-kita.json';
  link.click();
  URL.revokeObjectURL(link.href);
});

fetchDashboard();
