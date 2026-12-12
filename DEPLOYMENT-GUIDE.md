# Panduan Deploy (manual, dari Termux)
Paket ini **tidak** mengakses Cloudflare, menjalankan migrasi remote, mengunggah secrets, atau mengubah repositori GitHub. Semua langkah di bawah dilakukan oleh Anda. Gunakan cara menjalankan `wrangler` yang sudah biasa berjalan di Termux Anda; saya belum memverifikasi pemasangan wrangler di Termux.

## 0. Sebelum deploy
1. Cadangkan D1: `npx wrangler d1 export smara --remote --output=cadangan-v5.sql`
2. Lihat migrasi yang sudah diterapkan, **jangan** menjalankan ulang secara membabi buta: `npx wrangler d1 migrations list smara --remote`. V5 tidak menambah migrasi; 0001, 0002, 0003 harus sudah terpasang (0002 dan 0003 diperlukan sejak V4.2). Bila ada yang belum: `npx wrangler d1 migrations apply smara --remote`.
3. `npm test` (butuh Node 22.2+; bila Node di Termux lebih lama, tes dijalankan di komputer lain — deploy sendiri tidak membutuhkan Node 22).

## 1. Secrets Google Drive
Ikuti `GOOGLE-DRIVE-SETUP.md` (Langkah 1–6). Ringkas:
```bash
npx wrangler pages secret put GOOGLE_CLIENT_ID     --project-name smara-digital-office
npx wrangler pages secret put GOOGLE_CLIENT_SECRET --project-name smara-digital-office
npx wrangler pages secret put GOOGLE_REFRESH_TOKEN --project-name smara-digital-office
```
Nilai diketik/ditempel saat diminta, bukan ditulis di berkas atau perintah. `scripts/drive-auth.mjs` membuka server lokal `127.0.0.1:8976`; browser harus berada di perangkat yang sama dengan Termux (belum saya uji di Termux).

## 2. Deploy
`npx wrangler pages deploy` (output `public/`, sudah diatur di `wrangler.toml`). Semua pengguna harus masuk ulang bila ini deploy pertama sejak V4.2 (nama cookie `__Host-sid`).

## 3. Akun admin pertama (aman)
Tidak ada akun/sandi bawaan. Hanya bila belum ada admin:
```bash
read -s -p "Sandi admin (min. 12 karakter): " ADMIN_PASSWORD; echo; export ADMIN_PASSWORD
node scripts/admin.mjs <namapengguna> > admin.sql
unset ADMIN_PASSWORD
npx wrangler d1 execute smara --remote --file admin.sql
rm admin.sql
```
`admin.sql` berisi hash, bukan sandi, tetapi tetap hapus setelah dipakai. Hash dibuat 100.000 iterasi agar bisa diverifikasi Cloudflare Workers, lalu dinaikkan otomatis bila runtime mengizinkan.

## 4. Verifikasi setelah deploy
1. Masuk sebagai admin → **Pengelolaan → Penyimpanan**.
2. Tekan *Periksa koneksi ke Google*: Rahasia = Lengkap, Autentikasi = Berhasil, Siap unggah/unduh = Siap. Bila tidak, lihat tabel "Operasional" di `GOOGLE-DRIVE-SETUP.md`.
3. Unggah satu PDF uji ke Surat Masuk, unduh kembali, lalu tekan *Cocokkan berkas di Drive*.
4. Pastikan dokumen internal tidak dapat dibuka tanpa login (buka `/api/file/<id>` di jendela privat → 404).
5. Dokumen lama dari R2 (bila ada): tampil di halaman Penyimpanan; pemulihan lewat `GOOGLE-DRIVE-SETUP.md` Langkah 9.

## Rollback
Kode: deploy ulang versi sebelumnya dari dashboard Pages. Data: V5 tidak mengubah skema, jadi rollback kode aman. Cadangan D1 dari langkah 0 dipakai hanya bila data rusak.


## Pemasangan V6 (manual; tidak dilakukan otomatis)
1. Cadangkan D1 produksi.
2. Terapkan migrasi baru saja: `npx wrangler d1 execute <nama-db> --remote --file=migrations/0004_v6_modules.sql` (jangan menjalankan ulang 0001–0003).
3. Setelah migrasi berhasil, deploy kode V6. Uji dulu di project Pages dan D1 terpisah (lihat `PREVIEW.md`).
4. Dokumen lama tidak diubah statusnya: dokumen yang sudah publik tetap publik. Periksa halaman "Dokumen publik" setelah deploy.
