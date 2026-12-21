#!/usr/bin/env node
import { createLocalStore, createRumahKitaServer } from '../src/server/index.js';

const args = process.argv.slice(2);
const command = args[0] || 'serve';

if (command === '--version' || command === '-v') {
  console.log('rumah-kita v1.2.0');
  process.exit(0);
}

if (command === '--help' || command === '-h') {
  console.log(`
Rumah Kita

Cara pakai
  rumah-kita [serve] [--port 3080]   Jalankan server web
  rumah-kita status                  Tampilkan ringkasan dalam JSON
  rumah-kita --version               Lihat versi aplikasi
`);
  process.exit(0);
}

const store = createLocalStore();
if (command === 'status') {
  const summary = store.getDashboardSummary();
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

const portIdx = args.indexOf('--port');
const port = portIdx !== -1 && args[portIdx + 1] ? Number(args[portIdx + 1]) : Number(process.env.PORT) || 3080;
const host = process.env.HOST || '127.0.0.1';

const { server } = createRumahKitaServer({ store });

server.listen(port, host, () => {
  console.log(`Rumah Kita di http://${host}:${server.address().port}`);
});
