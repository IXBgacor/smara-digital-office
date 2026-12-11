# SMARA Digital Office V4.2 — Google Drive Only (laporan perubahan)

Google Drive kini satu-satunya backend penyimpanan dokumen. Tidak ada binding, bucket, atau fallback R2. Tidak ada deploy, tidak ada akses ke Cloudflare/Google, tidak ada kredensial yang diminta atau dibuat.

## Status singkat (baca dulu)
| Hal | Status |
|---|---|
| Kode tidak lagi membaca/menulis R2, tidak ada `env.FILES`, binding dihapus dari `wrangler.toml` | Selesai, teruji (simulasi runtime tanpa `FILES`) |
| Konfigurasi Drive kurang → pesan jelas (503), tanpa fallback | Selesai, teruji |
| Dokumen baru berfungsi walau arsip R2 lama tidak ada | Selesai, teruji |
| Dokumen lama (dulu di R2) | **Belum dipindahkan ke Drive dan tidak bisa diunduh** (410) sampai dipulihkan. Metadata utuh. Aplikasi tidak pernah mengklaim dokumen lama sudah di Drive |
| Integrasi dengan **Google Drive asli** | **BELUM diuji** (hanya simulasi) |
| Berjalan di **Cloudflare Pages/Workers/D1 asli**, build `wrangler` | **BELUM diuji** (wrangler tidak tersedia di lingkungan saya) |
| UI, desain, auth, role, dashboard, identitas | Tidak diubah (`app.js`, `index.html`, `style.css`, `config.js`, `logo.png` identik byte-per-byte) |

## Changelog
**Dihapus**
- Binding R2 `FILES` dan bucket `smara-arsip` dari `wrangler.toml`.
- Semua `env.FILES` di `_worker.js` (baca, tulis, hapus), pemilihan backend otomatis, variabel `STORAGE_BACKEND`.
- Endpoint `POST /api/storage/migrate` dan `scripts/migrate-storage.mjs` (keduanya membutuhkan R2; belum pernah dirilis).
- `MIGRASI-GOOGLE-DRIVE.md` (usang; digantikan berkas ini).

**Diubah**
- Unggah/ganti: selalu ke Drive. Bila secret Google tidak lengkap → 503 "Penyimpanan Google Drive belum dikonfigurasi" sebelum body dibaca; tidak ada penyimpanan alternatif. Migrasi 0002 belum dijalankan → 503 "Database belum dimigrasi" (sebelumnya akan menjadi 500 generik).
- Unduh/pratinjau: dokumen berstatus bukan `drive` menjawab **410** "arsip lama yang belum dipindahkan" tanpa panggilan ke Google dan tanpa error runtime.
- Ganti berkas (admin): kini juga menjadi cara memulihkan dokumen lama (menjadikannya `storage='drive'`). Klasifikasi tidak berubah.
- Hapus: tetap soft delete; berkas Drive dipindah ke Sampah Drive; dokumen lama (tanpa ID Drive) dihapus tanpa memanggil Drive.

**Ditambah**
- `GET /api/storage/status` (admin saja): status konfigurasi Drive (nama secret yang kurang, bukan nilainya), status migrasi database, jumlah dokumen di Drive, dan **laporan dokumen lama** (id, judul, kategori, nama berkas, ukuran, status publik, key). `?check=1` menguji kredensial dengan satu refresh token ke Google.
- `migrations/0003_drive_only.sql`: trigger agar dokumen berstatus `drive` wajib punya `drive_file_id`. Tidak mengubah/menghapus data.
- `scripts/restore-legacy.mjs`: memulihkan dokumen lama dari folder lokal hasil ekspor R2 lewat API ganti-berkas (mendukung `--dry-run`; melewati berkas hilang, ukuran berbeda, key tidak aman; aman diulang). Tidak butuh binding R2.
- `tests/fake-google.mjs` (Google Drive tiruan bersama untuk tes).

## Daftar file yang dimodifikasi (dibanding paket V4.2-GOOGLE-DRIVE sebelumnya)
| Aksi | File |
|---|---|
| UBAH | `public/_worker.js`, `wrangler.toml`, `package.json`, `README.md`, `GOOGLE-DRIVE-SETUP.md`, `SECURITY-PATCH-V4.2.md` (satu kata), `test.mjs`, `test-security.mjs`, `test-drive.mjs`, `TEST-RESULTS.txt` |
| BARU | `migrations/0003_drive_only.sql`, `scripts/restore-legacy.mjs`, `tests/fake-google.mjs`, `CHANGELOG-DRIVE-ONLY.md` |
| HAPUS | `scripts/migrate-storage.mjs`, `MIGRASI-GOOGLE-DRIVE.md` |
Tidak berubah: `public/app.js`, `index.html`, `style.css`, `config.js`, `logo.png`, `migrations/0001_init.sql`, `migrations/0002_drive_storage.sql`, `scripts/admin.mjs`, `scripts/drive-auth.mjs`.
`test.mjs` (43 uji): hanya baris yang memakai R2 yang diubah (mock R2 → Google Drive tiruan; dua uji kegagalan penyimpanan diterjemahkan ke Drive; migrasi 0002/0003 diterapkan). 40 uji lain identik.

## Audit referensi R2 (kode produksi, migrasi, konfigurasi)
| Lokasi | Isi | Alasan dipertahankan |
|---|---|---|
| `wrangler.toml`, `public/*`, `scripts/*` | Tidak ada `FILES`, `r2_buckets`, `bucket_name`, `smara-arsip`, `STORAGE_BACKEND` | — |
| `_worker.js` | Komentar, serta teks pesan "arsip lama (dulu di R2)" | Informasi untuk pengguna/admin; tidak ada logika atau cabang `r2` |
| `migrations/0002` | Kolom `storage` dengan nilai `'r2'`/`'drive'`, default `'r2'` | Label dokumen lama; **tidak dihapus** agar data lama tetap konsisten. Default tidak dapat diubah di SQLite tanpa membangun ulang tabel; aplikasi selalu menulis `'drive'` secara eksplisit. Insert SQL manual tanpa `storage` akan berlabel `r2` |
| `migrations/0003` | Komentar | — |
| Tes dan dokumen | Penyebutan R2 | Menjelaskan dokumen lama / menguji ketiadaannya |

## Hasil pengujian
**Benar-benar dijalankan (hasil: lulus)** — `npm test`, 385 uji, `TEST-RESULTS.txt`:
| Pemeriksaan | Hasil |
|---|---|
| Sintaks: `node --check` pada Worker, 3 skrip, fake Google, `app.js`, `config.js` | Lulus |
| Pemuatan modul ESM Worker (`default.fetch` ada; tidak ada `Buffer/process/require/node:` di Worker) | Lulus |
| API dokumen (43 uji lama, disesuaikan ke Drive) | 43/43 |
| Keamanan: auth, role, CSRF, rate limit, cookie, sesi, validasi file, CSP, otorisasi (dengan Drive tiruan) | 218/218 |
| Drive: unggah, struktur folder, unduh, pratinjau (PDF/JPG/PNG), hapus, ganti, token (cache, kedaluwarsa, 401, invalid_grant, refresh serentak), error 429/5xx/kuota/jaringan/ukuran, INTERNAL vs PUBLIC, penolakan akses (tanpa panggilan ke Google), konfigurasi hilang, dokumen lama (410, laporan, pemulihan), skrip `drive-auth` dan `restore-legacy` | 124/124 |
| **Simulasi runtime tanpa binding `FILES`**: `env` dibungkus Proxy yang melempar error bila `env.FILES` dibaca; seluruh skenario Drive berjalan di bawahnya | Lulus |
| Migrasi database: 0001→0002→0003 pada data V4.2 berisi (dokumen, pengguna, log utuh); trigger 0003; instalasi tanpa 0002 menghasilkan 503 jelas | Lulus (SQLite lokal) |
| Uji mutasi kontrol baru (13 pelemahan, termasuk memasukkan kembali fallback `env.FILES`, binding R2 di toml, trigger dihapus, bug skrip) | 13/13 terdeteksi setelah satu celah tes ditutup (key `..`) |
**Pemeriksaan statis (dijalankan sebagai tes, tetapi hanya membaca teks):** tidak ada `FILES`/`r2_buckets`/`smara-arsip`/`STORAGE_BACKEND` di kode, config, dan panduan; tidak ada Supabase; frontend tidak memuat kredensial atau endpoint Google; tidak ada kredensial tertanam.

**TIDAK dapat dijalankan / belum diuji**
| Pemeriksaan | Alasan |
|---|---|
| Build Pages (`wrangler pages functions build/deploy`, bundling `_worker.js`) | `wrangler`/`esbuild` tidak tersedia offline. Yang ada hanya cek sintaks dan muat modul |
| Google Drive dan OAuth **asli** | Tidak ada kredensial (dan tidak boleh dibuat). Bentuk respons Google, perilaku `drive.file`, dan trash belum terbukti |
| Runtime Cloudflare Workers asli (batas CPU/memori/subrequest, `DecompressionStream`, `AbortSignal.timeout`) | Tidak tersedia |
| D1 asli dan penerapan migrasi di database produksi | Hanya SQLite lokal (`node:sqlite`) |
| Peramban/UI (tampilan, CSP, pratinjau, tombol) | Tidak ada uji peramban; UI tidak diubah |
| Data dokumen lama sebenarnya | Saya tidak punya akses ke D1/R2 Anda; daftar dokumen lama nyata hanya dihasilkan `/api/storage/status` di instalasi Anda |
| `wrangler r2 object get` untuk mengekspor R2 | Tidak diuji; sintaks dapat berbeda per versi |

## Secrets dan environment variable yang diperlukan
| Nama | Jenis | Wajib | Keterangan |
|---|---|---|---|
| `GOOGLE_CLIENT_ID` | Secret | Ya | OAuth client |
| `GOOGLE_CLIENT_SECRET` | Secret | Ya | OAuth client |
| `GOOGLE_REFRESH_TOKEN` | Secret | Ya | dibuat dengan `scripts/drive-auth.mjs` (scope `drive.file`) |
| `MAX_MB` | Variabel (di `wrangler.toml`, `10`) | Ya | batas unggah |
| `ALLOWED_TYPES` | Variabel (di `wrangler.toml`) | Ya | `pdf,docx,xlsx,jpg,png` |
| `DRIVE_ROOT_NAME` | Variabel | Tidak | nama folder induk, bawaan `SMARA Arsip` |
| Binding `DB` (D1) | Binding | Ya | satu-satunya binding |
**Tidak diperlukan lagi:** binding `FILES`, bucket `smara-arsip`, `STORAGE_BACKEND`. Production dan Preview punya secret terpisah.

## Panduan deployment manual (ringkas; rinci di `GOOGLE-DRIVE-SETUP.md`)
1. Google: project, Drive API, consent screen (**publikasikan ke "In production"** bila External), OAuth client, jalankan `node scripts/drive-auth.mjs`.
2. Cadangkan D1: `npx wrangler d1 export smara --remote --output=cadangan.sql`
3. Isi secret: `npx wrangler pages secret put GOOGLE_CLIENT_ID --project-name <proyek>` (ulangi untuk `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`).
4. Migrasi **sebelum** deploy: `npx wrangler d1 migrations apply smara --remote` (instalasi lama menjalankan 0002 dan 0003; instalasi baru 0001–0003).
5. Pastikan tidak ada binding R2 di pengaturan proyek Pages (dashboard) bila dulu diatur manual. Setelah ini bucket R2 boleh dihapus **oleh Anda**, setelah Langkah 8 selesai dan arsipnya diunduh bila perlu.
6. Deploy: `npx wrangler pages deploy`.
7. Verifikasi: login admin → buka `/api/storage/status?check=1` (harus `configured:true`, `connection:"ok"`, `migrasi_0002:true`) → unggah dokumen uji → periksa folder `SMARA Arsip` di Drive → unduh kembali.
8. Dokumen lama: lihat `dokumen_lama` pada status; pulihkan dengan `scripts/restore-legacy.mjs` bila arsip R2 masih ada.
Rollback: bila Drive bermasalah, **jangan** kembali ke kode R2 setelah ada unggahan baru ke Drive (dokumen itu tidak akan terbaca di kode lama). Perbaiki secret/token, atau pulihkan D1 dari cadangan.

## Keterbatasan dan risiko yang tersisa
1. **Belum ada uji dengan Google asli dan Cloudflare asli.** Anggap semua ini belum terbukti sampai Langkah 7 di atas berhasil.
2. **Dokumen lama tidak dapat diunduh sampai dipulihkan.** Bila bucket R2 sudah tidak ada atau isinya hilang, dokumen itu tidak dapat dipulihkan oleh perangkat lunak ini (hanya catatannya yang tersisa). Dokumen lama berstatus PUBLIC tetap tampil di daftar publik dengan tautan yang menjawab 410 sampai dipulihkan/dihapus.
3. Refresh token kedaluwarsa dalam 7 hari bila consent screen External berstatus *Testing*; semua operasi berkas berhenti saat itu terjadi.
4. Ketergantungan pada satu akun Google (kuota, penangguhan, pencabutan izin). Perlu cadangan Drive berkala oleh pemilik.
5. `storage` default `'r2'` di skema (tidak bisa diubah tanpa membangun ulang tabel); hanya relevan untuk insert SQL manual.
6. `drive.file` tidak bisa memakai folder Drive yang sudah ada; berkas yang dihapus permanen di Drive membuat dokumen "Berkas hilang" (404).
7. Tidak ada UI untuk ganti berkas dan laporan dokumen lama (sengaja agar UI tidak berubah); keduanya via API/skrip.
8. Pratinjau DOCX/XLSX tidak tersedia. Batas CPU/memori/subrequest Cloudflare belum diuji (berkas ≤10 MB dibuffer).
9. Sisa temuan keamanan di `SECURITY-PATCH-V4.2.md` (terutama PBKDF2 maksimum 100.000 di Workers, tanpa idle timeout) tetap berlaku.
