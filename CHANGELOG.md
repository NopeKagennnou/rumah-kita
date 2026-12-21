# Riwayat perubahan

## Belum dirilis

- Buku kas menampilkan transaksi terbaru lebih dulu. Formulir membedakan uang masuk dan keluar.
- Tugas bisa diberi tenggat saat dibuat. Daftar stok menandai barang yang perlu dibeli.
- CLI dan server web membaca berkas yang sama. Jika penyimpanan gagal, perubahan tidak diterapkan. Berkas yang gagal dibaca tidak ditimpa.
- Formulir mempertahankan isian ketika permintaan gagal. Penyesuaian stok menolak nilai yang tidak valid.
- Tanggal baru mengikuti zona waktu rumah. Nilai bawaan memakai WIB.

## 1.2.0 (6 November 2026)

- Buku kas, stok barang, tugas, dan perkiraan pemakaian listrik.
- Antarmuka web, aplikasi Electron, dan CLI.
- Ekspor JSON dan pemeriksaan pola data sensitif.
- Skrip untuk menyalin berkas dari instalasi Windows dan pengujian lewat GitHub Actions.
