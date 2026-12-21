import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { sanitizeObject, auditStringPrivacy } from './privacy-sanitizer.js';

export const DEFAULT_SEED_DATA = {
  meta: {
    appName: 'Rumah Kita',
    version: '1.2.0',
    householdName: 'Rumah Kita',
    communityUnit: 'RT 04 / RW 08',
    currency: 'IDR',
    privacyMode: 'STRICT_LOCAL_FIRST'
  },
  transactions: [
    {
      id: 'trx-001',
      title: 'Uang belanja November',
      category: 'Income',
      amount: 5500000,
      date: '2026-11-01',
      member: 'Rini',
      notes: 'Untuk kebutuhan bulan ini'
    },
    {
      id: 'trx-002',
      title: 'Tagihan listrik',
      category: 'Utilities',
      amount: -650000,
      date: '2026-11-02',
      member: 'Dimas',
      notes: 'Pemakaian 442 kWh'
    },
    {
      id: 'trx-003',
      title: 'Belanja bulanan',
      category: 'Groceries',
      amount: -1250000,
      date: '2026-11-03',
      member: 'Rini',
      notes: 'Beras, minyak, dan sayur'
    },
    {
      id: 'trx-004',
      title: 'Langganan internet',
      category: 'Utilities',
      amount: -420000,
      date: '2026-11-04',
      member: 'Dimas',
      notes: 'Paket 150 Mbps'
    },
    {
      id: 'trx-005',
      title: 'Iuran RT dan sampah',
      category: 'Community',
      amount: -180000,
      date: '2026-11-05',
      member: 'Rini',
      notes: 'Iuran November'
    }
  ],
  devices: [
    {
      id: 'dev-001',
      name: 'Lampu LED',
      room: 'Ruang keluarga',
      type: 'Lighting',
      status: 'ON',
      watts: 18,
      dailyHours: 6.5
    },
    {
      id: 'dev-002',
      name: 'AC',
      room: 'Kamar utama',
      type: 'Climate',
      status: 'ON',
      watts: 420,
      dailyHours: 8.0
    },
    {
      id: 'dev-003',
      name: 'Kamera CCTV',
      room: 'Gerbang depan',
      type: 'Security',
      status: 'ON',
      watts: 12,
      dailyHours: 24.0
    },
    {
      id: 'dev-004',
      name: 'Kulkas',
      room: 'Dapur',
      type: 'Appliance',
      status: 'ON',
      watts: 95,
      dailyHours: 24.0
    },
    {
      id: 'dev-005',
      name: 'Pompa air',
      room: 'Halaman belakang',
      type: 'Utility',
      status: 'OFF',
      watts: 250,
      dailyHours: 1.5
    },
    {
      id: 'dev-006',
      name: 'Lampu taman',
      room: 'Halaman depan',
      type: 'Lighting',
      status: 'OFF',
      watts: 15,
      dailyHours: 11.0
    }
  ],
  inventory: [
    {
      id: 'inv-001',
      item: 'Beras',
      category: 'Sembako',
      quantity: 18,
      minThreshold: 5,
      unit: 'kg',
      updatedAt: '2026-11-05'
    },
    {
      id: 'inv-002',
      item: 'Air minum',
      category: 'Minuman',
      quantity: 4,
      minThreshold: 2,
      unit: 'galon',
      updatedAt: '2026-11-05'
    },
    {
      id: 'inv-003',
      item: 'Minyak goreng',
      category: 'Dapur',
      quantity: 2,
      minThreshold: 2,
      unit: 'liter',
      updatedAt: '2026-11-04'
    },
    {
      id: 'inv-004',
      item: 'Kotak P3K',
      category: 'Kesehatan',
      quantity: 1,
      minThreshold: 1,
      unit: 'set',
      updatedAt: '2026-11-01'
    },
    {
      id: 'inv-005',
      item: 'Gas LPG 12 kg',
      category: 'Dapur',
      quantity: 1,
      minThreshold: 2,
      unit: 'tabung',
      updatedAt: '2026-11-05'
    }
  ],
  tasks: [
    {
      id: 'tsk-001',
      title: 'Cek kabel lampu teras',
      assignee: 'Dimas',
      priority: 'High',
      dueDate: '2026-11-10',
      completed: false
    },
    {
      id: 'tsk-002',
      title: 'Bersihkan selokan depan rumah',
      assignee: 'Bersama',
      priority: 'Medium',
      dueDate: '2026-11-08',
      completed: false
    },
    {
      id: 'tsk-003',
      title: 'Rekap pengeluaran Oktober',
      assignee: 'Rini',
      priority: 'Low',
      dueDate: '2026-11-02',
      completed: true
    }
  ]
};

export class StorageError extends Error {}

function validateState(state) {
  const collections = ['transactions', 'devices', 'inventory', 'tasks'];
  if (!state?.meta || typeof state.meta !== 'object' || Array.isArray(state.meta) ||
      !collections.every((key) => Array.isArray(state[key]) &&
        state[key].every((item) => typeof item?.id === 'string'))) {
    throw new Error('Invalid household data structure');
  }
  if (state.inventory.some((item) => !Number.isFinite(item.quantity) || item.quantity < 0)) {
    throw new Error('Invalid inventory quantity');
  }
}

export class HouseholdStore {
  /**
   * @param {{ filePath?: string | null, timeZone?: string, now?: () => Date }} [options]
   */
  constructor(options = {}) {
    this.filePath = options.filePath || null;
    this.now = options.now || (() => new Date());
    this.calendar = new Intl.DateTimeFormat('sv-SE', {
      timeZone: options.timeZone || process.env.HOUSEHOLD_TIME_ZONE || 'Asia/Jakarta',
      year: 'numeric', month: '2-digit', day: '2-digit'
    });
    this.state = structuredClone(DEFAULT_SEED_DATA);
    if (this.filePath) {
      this._loadFromDisk();
    }
  }

  _loadFromDisk() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      validateState(parsed);
      this.state = sanitizeObject(parsed);
    } catch (cause) {
      if (cause.code === 'ENOENT') return;
      throw new StorageError('Catatan tidak bisa dibuka. Periksa isi berkas dan izin akses sebelum memulai lagi.', { cause });
    }
  }

  _saveToDisk(nextState) {
    if (!this.filePath) return;
    // Keep the temporary file on the same filesystem for an atomic rename.
    const tempPath = `${this.filePath}.${crypto.randomUUID()}.tmp`;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const content = JSON.stringify(sanitizeObject(nextState), null, 2);
      fs.writeFileSync(tempPath, content, { flag: 'wx', mode: 0o600 });
      fs.renameSync(tempPath, this.filePath);
    } catch (cause) {
      try {
        fs.rmSync(tempPath, { force: true });
      } catch {
        // Preserve the original write error if cleanup also fails.
      }
      throw new StorageError('Gagal menyimpan data. Periksa ruang disk dan izin akses.', { cause });
    }
  }

  _mutate(change) {
    const nextState = structuredClone(this.state);
    const result = change(nextState);
    this._saveToDisk(nextState);
    this.state = nextState;
    return sanitizeObject(result);
  }

  getDashboardSummary() {
    const transactions = this.state.transactions || [];
    let totalIncome = 0;
    let totalExpense = 0;

    for (const trx of transactions) {
      const amt = Number(trx.amount) || 0;
      if (amt >= 0) {
        totalIncome += amt;
      } else {
        totalExpense += Math.abs(amt);
      }
    }

    const balance = totalIncome - totalExpense;

    const devices = this.state.devices || [];
    const activeDevices = devices.filter((d) => d.status === 'ON');
    const currentWatts = activeDevices.reduce((sum, d) => sum + (Number(d.watts) || 0), 0);
    const estimatedDailyWh = devices.reduce(
      (sum, d) => sum + (Number(d.watts) || 0) * (Number(d.dailyHours) || 0),
      0
    );
    const estimatedMonthlyKwh = Number(((estimatedDailyWh * 30) / 1000).toFixed(2));
    // Example tariff in rupiah per kWh.
    const estimatedMonthlyElectricityCostIdr = Math.round(estimatedMonthlyKwh * 1444.7);

    const inventory = this.state.inventory || [];
    const lowStockItems = inventory.filter((item) => item.quantity <= item.minThreshold);

    const tasks = this.state.tasks || [];
    const pendingTasks = tasks.filter((t) => !t.completed);

    const serializedState = JSON.stringify(this.state);
    const privacyAudit = auditStringPrivacy(serializedState);

    return {
      meta: this.state.meta,
      finance: {
        totalIncome,
        totalExpense,
        balance,
        savingsRatePercent:
          totalIncome > 0 ? Number((((totalIncome - totalExpense) / totalIncome) * 100).toFixed(1)) : 0,
        transactionCount: transactions.length
      },
      energy: {
        totalDevices: devices.length,
        activeDevicesCount: activeDevices.length,
        currentLoadWatts: currentWatts,
        estimatedMonthlyKwh,
        estimatedMonthlyElectricityCostIdr
      },
      inventory: {
        totalSkus: inventory.length,
        lowStockCount: lowStockItems.length,
        lowStockItems: lowStockItems.map((i) => i.item)
      },
      tasks: {
        totalTasks: tasks.length,
        pendingCount: pendingTasks.length,
        completedCount: tasks.length - pendingTasks.length
      },
      privacyStatus: {
        clean: privacyAudit.clean,
        findings: privacyAudit.findings,
        mode: 'LOCAL_FIRST_ZERO_TELEMETRY'
      }
    };
  }

  getState() {
    return sanitizeObject(this.state);
  }

  addTransaction({ title, category = 'General', amount, date, member = 'Anggota', notes = '' }) {
    if (!title || typeof title !== 'string' || !title.trim()) {
      throw new Error('Isi keterangan transaksi.');
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount === 0) {
      throw new Error('Masukkan jumlah selain nol.');
    }

    const newTrx = sanitizeObject({
      id: `trx-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      category: String(category).trim(),
      amount: numericAmount,
      date: date || this.calendar.format(this.now()),
      member: String(member).trim(),
      notes: String(notes).trim()
    });

    return this._mutate(({ transactions }) => {
      transactions.unshift(newTrx);
      return newTrx;
    });
  }

  toggleDevice(deviceId) {
    return this._mutate(({ devices }) => {
      const dev = devices.find((d) => d.id === deviceId);
      if (!dev) throw new Error(`Device with id "${deviceId}" not found`);
      dev.status = dev.status === 'ON' ? 'OFF' : 'ON';
      return dev;
    });
  }

  updateInventoryQuantity(itemId, delta) {
    if (!Number.isFinite(delta)) throw new Error('Inventory adjustment must be a finite number');
    return this._mutate(({ inventory }) => {
      const item = inventory.find((i) => i.id === itemId);
      if (!item) throw new Error(`Inventory item with id "${itemId}" not found`);
      const nextQty = item.quantity + delta;
      if (!Number.isFinite(nextQty)) throw new Error('Invalid resulting inventory quantity');
      item.quantity = Math.max(0, nextQty);
      item.updatedAt = this.calendar.format(this.now());
      return item;
    });
  }

  addTask({ title, assignee = 'Semua Warga', priority = 'Medium', dueDate }) {
    if (!title || typeof title !== 'string' || !title.trim()) {
      throw new Error('Isi nama tugas.');
    }
    const newTask = sanitizeObject({
      id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
      title: title.trim(),
      assignee: String(assignee).trim(),
      priority: ['Low', 'Medium', 'High'].includes(priority) ? priority : 'Medium',
      dueDate: dueDate || this.calendar.format(this.now()),
      completed: false
    });
    return this._mutate(({ tasks }) => {
      tasks.unshift(newTask);
      return newTask;
    });
  }

  toggleTask(taskId) {
    return this._mutate(({ tasks }) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) throw new Error(`Task with id "${taskId}" not found`);
      task.completed = !task.completed;
      return task;
    });
  }
}
