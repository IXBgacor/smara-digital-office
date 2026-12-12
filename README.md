# SMARA Digital Office V6
Portal publik dan arsip administrasi SMA Negeri 1 Marabahan. Cloudflare Pages + Pages Functions (`public/_worker.js`) + D1 + Google Drive, JavaScript murni tanpa framework. Tidak memakai Cloudflare R2.

## Fitur
- Publik: beranda, profil sekolah (identitas, visi, misi, tautan sumber), dokumen publik (cari, filter kategori, pratinjau PDF, unduh).
- Admin: ringkasan (jumlah dokumen, menunggu pemeriksaan, dokumen publik, akun aktif, aktivitas terbaru), lima ruang arsip, unggah (seret-lepas, progres, batal), ubah metadata, terima kiriman, publikasi, hapus (soft delete), mata pelajaran, pegawai, akun guru, riwayat, **status penyimpanan Google Drive**.
- Guru: unggah ke ruang yang diizinkan dan melihat status kiriman sendiri.
- Belum ada: reset kata sandi, MFA, idle timeout sesi, pemulihan dokumen terhapus dari layar, edit profil sekolah dari layar (ubah `public/config.js`).

## Arsitektur
```
Browser ──(HTTPS, same-origin)──> Cloudflare Pages
   public/index.html, style.css, app.js, config.js, logo.png      (statis)
   public/_worker.js  = semua /api/*  (autentikasi, otorisasi, validasi berkas)
        ├── D1 "smara" (binding DB): pengguna, sesi, dokumen (metadata), kategori, log, cache folder Drive
        └── Google Drive API (hanya dari Worker, scope drive.file): penyimpanan isi dokumen
```
Browser tidak pernah berhubungan dengan Google dan tidak pernah menerima kredensial atau ID Drive. Struktur folder Drive: lihat `GOOGLE-DRIVE-SETUP.md`.

## Konfigurasi
- `public/config.js`: identitas dan profil sekolah (hanya data yang terverifikasi pada situs resmi; bidang kosong disembunyikan). `logo` = berkas di `public/`.
- `wrangler.toml`: ID D1, `MAX_MB`, `ALLOWED_TYPES`. Formulir di `app.js` juga membatasi 10 MB dan format yang sama; ubah keduanya bersama.
- Binding: hanya `DB` (D1).
- Secrets (jangan ditulis di berkas): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`. Variabel opsional `DRIVE_ROOT_NAME`.

## Menjalankan tes
Node.js 22.2+ (memakai `node:sqlite`). `npm test` menjalankan: pemeriksaan sintaks, `test.mjs` (43), `test-security.mjs` (218), `test-drive.mjs` (131), `test-ui.mjs` (24). Semua memakai D1 dan Google Drive **tiruan**; bukan uji terhadap layanan asli. Hasil aktual: `TEST-RESULTS.txt`.

## Preview tampilan
`npm run preview` menjalankan versi lokal terpisah dari produksi (database dan Drive tiruan, data demo). Lihat `PREVIEW.md`.

## Dokumen lain
`DEPLOYMENT-GUIDE.md` (deploy dari Termux, akun admin pertama) · `GOOGLE-DRIVE-SETUP.md` · `SECURITY-AUDIT.md` (temuan dan risiko tersisa) · `CHANGELOG.md` · riwayat: `CHANGELOG-DRIVE-ONLY.md`, `SECURITY-PATCH-V4.2.md`.


## V6
Lihat `FITUR-V6.md` untuk modul, aturan publikasi, dan hak akses. Jalankan migrasi `0004_v6_modules.sql` sebelum memasang kode V6 (lihat `DEPLOYMENT-GUIDE.md`).
