# Keamanan dan privasi

## Batas akses

Server web mendengarkan di `127.0.0.1` secara bawaan. Siapa pun yang bisa menjangkau API dapat membaca dan mengubah catatan tanpa login. Gunakan server di komputer sendiri dan jangan buka port ke internet.

## Data yang tersimpan

Rumah Kita menyimpan catatan dalam JSON tanpa enkripsi. Batasi akses ke berkas data, cadangan, dan hasil ekspor. Folder `data/` diabaikan oleh Git. Jika memakai `DATA_FILE` di lokasi lain, periksa sendiri apakah berkas itu ikut terlacak.

Penyaring di [privacy-sanitizer.js](src/core/privacy-sanitizer.js) mengenali beberapa pola lokasi berkas, kunci API, token, dan alamat MAC. Pemeriksa teks hanya memberi tahu pola yang ditemukan. Nama, alamat, rincian transaksi, dan rahasia dengan format lain bisa tetap terbaca.

## Melaporkan masalah

Versi yang didukung mencakup 1.1.x dan 1.2.x. Sertakan versi aplikasi, sistem operasi, dan langkah untuk mengulangi masalah dengan data contoh.

Gunakan [pelaporan privat GitHub](https://github.com/NopeKagennnou/rumah-kita/security/advisories) jika tersedia. Jika perlu menghubungi pengelola lewat issue publik, cukup minta jalur kontak privat. Jangan unggah data rumah tangga, token, atau rincian yang bisa disalahgunakan.

Pengelola meninjau laporan keamanan dalam 48 jam.
