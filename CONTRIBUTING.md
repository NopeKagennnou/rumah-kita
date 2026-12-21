# Kontribusi

Gunakan [Issues](https://github.com/NopeKagennnou/rumah-kita/issues) untuk melaporkan bug atau mengusulkan perubahan. Untuk masalah yang menyangkut data pribadi, ikuti [panduan keamanan](SECURITY.md).

## Menyiapkan perubahan

Gunakan Node.js 18 atau lebih baru dan buat branch dari `main`. Jalankan `npm run dev` untuk mencoba perubahan di [server lokal](http://127.0.0.1:3080).

- Tampilan web dan desktop memakai berkas yang sama di `public/`.
- Rute HTTP ada di `src/server/index.js`.
- Perhitungan dan penyimpanan data ada di `src/core/household-store.js`.
- Tes ada di `tests/`. Gunakan data buatan dan berkas sementara.

## Sebelum mengirim pull request

```sh
npm test
npm run lint
git diff --cached
```

GitHub Actions juga membuka halaman dengan Chrome pada dua lebar layar. Untuk menjalankan tes ini secara lokal, atur `CHROME_BIN` ke lokasi program Chrome sebelum menjalankan `npm test`.

Periksa perubahan yang akan dikirim, terutama isi tangkapan layar, log, berkas JSON, dan konfigurasi. Pemeriksaan pola sensitif sudah termasuk dalam lint dan bisa dijalankan sendiri lewat `npm run security:scan`.

Jelaskan masalah yang diperbaiki dan cara mengujinya. Untuk perubahan tampilan, cek juga layar sempit dan navigasi dengan papan ketik.

Kontribusi mengikuti [kode etik](CODE_OF_CONDUCT.md) dan [lisensi MIT](LICENSE).
