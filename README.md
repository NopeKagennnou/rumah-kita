# Rumah Kita

<img src="public/teras.svg" alt="" width="260" align="right">

Rumah Kita menyatukan buku kas, daftar tugas, dan stok barang di rumah. Catat belanja dapur, cek sisa beras, atau lihat siapa yang kebagian mengisi galon.

Aplikasi berjalan di komputer sendiri. Kamu perlu Node.js 18 atau lebih baru. Versi web bisa langsung dijalankan tanpa memasang paket tambahan.

## Mulai

```sh
git clone https://github.com/NopeKagennnou/rumah-kita.git
cd rumah-kita
npm start
```

Buka [127.0.0.1:3080](http://127.0.0.1:3080). Kalau belum ada berkas data, aplikasi menampilkan contoh transaksi, tugas, stok, dan alat listrik. Saat pertama kali menyimpan perubahan, data contoh ikut tersimpan.

## Pemakaian

- **Buku kas** — pilih pemasukan atau pengeluaran, lalu masukkan nominal positif. Saldo mencakup semua transaksi.
- **Tugas** — isi nama penanggung jawab dan tenggat bila perlu. Klik tugas untuk menandainya selesai atau membukanya kembali.
- **Stok** — tombol `+` dan `−` mengubah jumlah satu satuan. Barang yang mencapai batas minimum ditandai “Perlu dibeli”.
- **Listrik** — sakelar memperbarui catatan alat yang menyala. Perkiraan 30 hari memakai daya dan jam pakai harian semua alat. Aplikasi tidak terhubung ke meteran atau perangkat fisik.

## Data dan cadangan

Versi web dan CLI membaca `data/rumah-kita-local.json`. Jalankan satu server saja untuk setiap berkas. Untuk membuat cadangan, hentikan server dan salin berkas itu. Jika aplikasi gagal membaca data, simpan salinan sebelum memperbaiki isinya.

Tombol **Ekspor JSON** mengunduh catatan yang tampil di aplikasi. Nama, jumlah uang, dan isi tugas bisa ikut terbawa. [Periksa isi berkas](SECURITY.md) sebelum membagikannya.

Untuk melihat ringkasan tanpa membuka browser atau memakai port lain, jalankan salah satu perintah ini dari folder proyek.

```sh
node bin/rumah-kita.js status
node bin/rumah-kita.js serve --port 3090
```

Atur variabel berikut di lingkungan proses sebelum menjalankan aplikasi. Berkas `.env` tidak dimuat otomatis.

| Variabel | Nilai bawaan | Kegunaan |
| --- | --- | --- |
| `DATA_FILE` | `data/rumah-kita-local.json` | Lokasi data web dan CLI. Gunakan jalur absolut jika sering berpindah direktori. |
| `HOUSEHOLD_TIME_ZONE` | `Asia/Jakarta` | Tanggal catatan baru. Gunakan `Asia/Makassar` untuk WITA atau `Asia/Jayapura` untuk WIT. |
| `PORT` | `3080` | Port server web |
| `HOST` | `127.0.0.1` | Alamat server web. Biarkan lokal karena API tidak meminta login. |

## Desktop

Jika perintah `electron` tersedia, jalankan `npm run electron`. Versi desktop menyimpan `rumah-kita-store.json` di folder `userData` milik Electron. Catatan desktop dan web terpisah.

## Pengembangan

```sh
npm run dev
npm test
npm run lint
```

Lihat [panduan kontribusi](CONTRIBUTING.md), [riwayat perubahan](CHANGELOG.md), dan [lisensi MIT](LICENSE).
