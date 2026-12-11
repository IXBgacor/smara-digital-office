# SMARA Digital Office V4
Portal publik dan arsip administrasi SMA Negeri 1 Marabahan (Cloudflare Pages, Workers, D1, Google Drive, vanilla JS). Tidak memerlukan Cloudflare R2..

## Fitur
- Publik: beranda, profil, dokumen publik (cari, filter kategori, pratinjau PDF, unduh).
- Admin: ringkasan, lima ruang arsip, unggah (seret-lepas, progres, batal), ubah metadata, terima kiriman, publikasi, hapus (soft delete), mata pelajaran, pegawai, akun guru, riwayat.
- Guru: unggah ke ruang yang diizinkan dan melihat status kiriman sendiri.
- Belum ada: reset kata sandi, pemulihan dokumen terhapus dari layar, edit profil sekolah dari layar.

## Konfigurasi
- `public/config.js`: `nama`, `alamat`, `deskripsi`, `visi`, `misi`, `kontak`.
- `logo`: berkas di `public/` (terpasang `logo.png`); kosongkan untuk identitas teks.
- `wrangler.toml`: ID D1, `MAX_MB`, `ALLOWED_TYPES` (pdf,docx,xlsx,jpg,png). Formulir di `app.js` juga membatasi 10 MB dan format tersebut; ubah keduanya bersama.
- Binding hanya `DB` (D1). Tidak ada binding/bucket R2. Penyimpanan dokumen: Google Drive; Worker Secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` (lihat `GOOGLE-DRIVE-SETUP.md`).

## Struktur dan uji
`public/` (UI dan API `_worker.js`), `migrations/`, `scripts/` (`admin.mjs`, `drive-auth.mjs`, `restore-legacy.mjs`), `test.mjs` (43 uji V4.1, disesuaikan ke Drive), `test-security.mjs`, `test-drive.mjs`, `tests/` (fixtures dan Google Drive tiruan). Jalankan `npm test` (Node 22.2+). Memakai D1 dan Google Drive TIRUAN; bukan uji terhadap layanan asli.

## Deploy manual (akun milik sekolah, setelah disetujui)
1. `npx wrangler d1 create smara`, salin ID ke `wrangler.toml`.
2. Siapkan Google Drive dan tiga Worker Secrets: ikuti `GOOGLE-DRIVE-SETUP.md`.
3. `npx wrangler d1 migrations apply smara --remote` (menjalankan 0001, 0002, 0003).
4. `ADMIN_PASSWORD='...' node scripts/admin.mjs <username-min-3-huruf> > admin.sql`, lalu `npx wrangler d1 execute smara --remote --file admin.sql`, hapus `admin.sql`.
5. `npx wrangler pages deploy`

Uji lokal: `--local` pada langkah 3 dan 4, lalu `npx wrangler pages dev`.

## V4.1
Identitas berasal dari `public/config.js` (`SEKOLAH.nama`, `logo`). Logo adalah satu-satunya aset visual, tanpa foto.

## V4.2 (patch keamanan)
Ringkasan ada di `SECURITY-PATCH-V4.2.md` (perubahan, hasil uji, temuan yang belum selesai). Hal yang perlu diketahui sebelum deploy:
- Tidak ada migrasi skema. Ambil cadangan D1 sebelum deploy: V4.1 tidak bisa membaca format hash baru.
- Cookie sesi bernama `__Host-sid`; semua pengguna masuk ulang satu kali setelah deploy.
- PBKDF2 dibatasi Cloudflare Workers pada 100.000 iterasi. Kode mencoba 600.000 dan turun otomatis; lihat laporan.
- `scripts/admin.mjs` membuat hash 100.000 iterasi agar bisa diverifikasi Workers. Jangan menaikkannya kecuali hosting bukan Workers.

## V4.2 Google Drive Only
Google Drive adalah satu-satunya penyimpanan dokumen; R2 tidak lagi dipakai atau dibutuhkan (tanpa binding, bucket, atau fallback). Tanpa tiga secret Google, unggah/ganti/unduh gagal dengan pesan jelas (503), bukan beralih ke penyimpanan lain. Dokumen lama yang dulu di R2 tidak dapat dibaca sampai dipulihkan; metadatanya tidak dihapus. Admin dapat membuka `/api/storage/status` (setelah login; tambahkan `?check=1` untuk menguji kredensial Google) untuk melihat konfigurasi dan daftar dokumen lama. Baca `CHANGELOG-DRIVE-ONLY.md` (perubahan, hasil uji, risiko) dan `GOOGLE-DRIVE-SETUP.md` (langkah administrator). Jalankan migrasi 0002 dan 0003 sebelum deploy.
