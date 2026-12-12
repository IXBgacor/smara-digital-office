# Preview V6 (terpisah dari produksi)

Preview ini memuat V6: modul baru, alur publikasi, dan redesain. Migrasi 0004 ikut diterapkan otomatis pada preview lokal. Backend V6 menambah (bukan mengganti) logika V5; autentikasi dan integrasi Google Drive tidak diubah.

## A. Preview lokal (siap pakai, tanpa akun apa pun)
Butuh Node.js 22.13+ (memakai `node:sqlite` tanpa flag).

```
npm run preview
```
Buka http://localhost:8787 di Chrome, Edge, atau Firefox.

| Peran | Pengguna | Kata sandi |
|---|---|---|
| Admin | `admin` | `preview-admin-123` |
| Guru | `guru` | `preview-guru-1234` |

- Menjalankan `public/_worker.js` yang **sama persis** dengan produksi (CSP, header, autentikasi, otorisasi), tetapi dengan database SQLite **di memori** dan Google Drive **tiruan** (`tests/fake-google.mjs`). Tidak ada koneksi ke Cloudflare, D1 sungguhan, atau Google. Semua data (berjudul "(DEMO)") hilang saat server dihentikan (Ctrl+C).
- Halaman **Penyimpanan** menampilkan status Drive tiruan, bukan status Drive sekolah.
- Cookie sesi bertanda `Secure`; Chrome/Edge/Firefox menerimanya di `localhost`, Safari tidak.
- Opsi: `PORT=9000 npm run preview`.
- Font Public Sans dan Source Serif 4 dimuat dari Google Fonts; tanpa internet tampilan memakai font cadangan sistem.

## B. Preview online (opsional, HARUS manual)
Paket ini **belum** menerbitkan apa pun dan tidak mengklaim ada tautan online. `wrangler.toml` mengikat D1 **produksi**, sehingga deploy preview dari folder ini akan memakai data produksi. Jangan lakukan itu. Gunakan salinan terpisah:

1. Salin seluruh folder proyek ke folder baru, mis. `smara-preview`.
2. `npx wrangler d1 create smara-preview` (catat `database_id`).
3. Di `wrangler.toml` **salinan itu**: ubah `name="smara-preview"`, `database_name="smara-preview"`, dan `database_id` ke ID baru.
4. `npx wrangler d1 migrations apply smara-preview --remote`
5. `npx wrangler pages project create smara-preview --production-branch=main`
6. `npx wrangler pages deploy public --project-name smara-preview`
7. Akun admin uji: ikuti langkah `scripts/admin.mjs` di `DEPLOYMENT-GUIDE.md`, dengan nama database `smara-preview`.
8. Tanpa rahasia Google, tampilan tetap bisa dinilai, tetapi unggah dan unduh dokumen tidak berfungsi. Pakai folder Drive terpisah bila ingin menguji unggah.

Produksi tidak tersentuh selama langkah 1–8 dikerjakan hanya di salinan dan proyek `smara-preview`.

## C. Menerapkan ke produksi
Setelah puas: salin `public/style.css` dan `public/app.js` ke proyek produksi lalu `npx wrangler pages deploy` seperti biasa. Tidak ada migrasi baru. Untuk mundur, kembalikan kedua berkas dari ZIP V5 asli.
