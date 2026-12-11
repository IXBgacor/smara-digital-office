# Setup Google Drive untuk SMARA Digital Office

Panduan untuk administrator. Semua langkah di sini dilakukan **manual oleh Anda**; tidak ada kredensial yang disertakan dalam paket ini dan tidak ada yang boleh Anda kirim ke siapa pun (termasuk ke pengembang/AI).
Nama menu Google Cloud Console sering berubah; jika tampilannya berbeda, cari menu dengan nama yang mirip.

## Ringkasan cara kerja
- Dokumen disimpan di Google Drive milik **satu akun Google sekolah** (pemilik arsip). Aplikasi membuat struktur folder berikut secara otomatis saat unggahan pertama (tidak perlu dibuat manual; folder dicari berdasarkan nama dulu sehingga tidak digandakan):
  ```
  SMARA DIGITAL OFFICE/
  ├─ SURAT MASUK/                      (berkas langsung di sini)
  ├─ SURAT KELUAR/                     (berkas langsung di sini)
  ├─ DOKUMEN PENTING/<kategori>/       (Berita Acara, MoU, Piagam Penghargaan, Akreditasi, Lainnya)
  ├─ ADMINISTRASI PEMBELAJARAN/<kategori>/   (Program Tahunan, Program Semester, Capaian Pembelajaran, RPP)
  └─ ADMINISTRASI KEPEGAWAIAN/<kategori>/    (SK CPNS, SK PNS, Berkala, Kenaikan Pangkat, Lainnya)
  ```
  ID folder disimpan di tabel D1 `drive_folders`. Bila folder dihapus/dipindah di Drive, aplikasi menemukannya kembali atau membuatnya ulang satu kali. **Perubahan V5:** V4.2 memakai `SMARA Arsip > <kategori>`. Bila Drive Anda belum pernah dipakai (kredensial belum dikonfigurasi), tidak ada yang perlu dilakukan. Bila sudah ada unggahan dari V4.2, folder root lama tetap dipakai dan unggahan baru mengikuti struktur baru; berkas lama tidak dipindahkan.
- Google Drive satu-satunya penyimpanan dokumen. Browser tidak pernah berhubungan dengan Google. Semua unggah/unduh lewat Worker, **setelah** izin diperiksa di D1. Berkas di Drive tidak dibagikan dan tidak memiliki tautan publik.
- Hak akses yang diminta hanya `drive.file`: aplikasi hanya bisa melihat berkas dan folder **yang dibuatnya sendiri**. Isi Drive lainnya tidak terjangkau.
- Klasifikasi: **INTERNAL** = `public=0` (hanya yang berizin, lewat login). **PUBLIC** = `public=1` (hanya setelah admin mempublikasikan, tetap dilayani lewat Worker). Dokumen kepegawaian selalu INTERNAL (dikunci juga di database). Tidak ada dokumen yang berubah otomatis dari INTERNAL ke PUBLIC.

## Daftar rahasia yang harus disiapkan
| Nama | Jenis | Asal nilai |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Secret | Langkah 4 |
| `GOOGLE_CLIENT_SECRET` | Secret | Langkah 4 |
| `GOOGLE_REFRESH_TOKEN` | Secret | Langkah 5 |
| `DRIVE_ROOT_NAME` | Variabel biasa (opsional) | Nama folder induk, bawaan `SMARA DIGITAL OFFICE` |

**Tidak ada binding atau bucket Cloudflare R2** yang perlu dibuat atau dipertahankan. Bila ketiga secret belum lengkap, unggah/ganti/unduh dokumen gagal dengan pesan "Penyimpanan Google Drive belum dikonfigurasi" (503); aplikasi tidak beralih ke penyimpanan lain.

Jangan menaruh nilai-nilai ini di `wrangler.toml`, kode, chat, atau berkas yang diunggah ke repositori.

## Langkah 0 — Sebelum mulai
1. Siapkan akun Google khusus sekolah (mis. `arsip@...`) sebagai pemilik arsip. Kuota Drive akun ini yang terpakai. Jangan memakai akun pribadi guru.
2. Cadangkan database: `npx wrangler d1 export smara --remote --output=cadangan-sebelum-drive.sql`
3. Pastikan Node.js 22.2+ terpasang di komputer Anda.

## Langkah 1 — Google Cloud Project
1. Buka https://console.cloud.google.com dengan akun sekolah di atas.
2. Buat project baru (mis. `smara-arsip`).

## Langkah 2 — Aktifkan Google Drive API
APIs & Services → Library → cari **Google Drive API** → **Enable**.

## Langkah 3 — OAuth Consent Screen
APIs & Services → OAuth consent screen (di konsol baru: *Google Auth Platform*).
1. Jenis pengguna: **Internal** jika sekolah memakai Google Workspace dan akun pemilik berada di organisasinya; selain itu **External**.
2. Isi nama aplikasi, email dukungan, dan email kontak pengembang.
3. Scopes / Data Access: tambahkan hanya `https://www.googleapis.com/auth/drive.file`. Jangan menambah scope lain.
4. **Penting — status publikasi.** Pada tipe External dengan status *Testing*, menurut kebijakan Google yang saya ketahui refresh token **kedaluwarsa dalam 7 hari** sehingga penyimpanan akan tiba-tiba berhenti (muncul pesan "Akses ke Google Drive ditolak"). Ubah status ke **In production** (*Publish app*). Untuk scope `drive.file` biasanya tidak diminta verifikasi tambahan, tetapi periksa pesan yang tampil di konsol Anda. Verifikasi perilaku ini sendiri; saya tidak dapat mengujinya.

## Langkah 4 — OAuth Client
APIs & Services → Credentials → Create credentials → **OAuth client ID**.
- Pilihan paling mudah: tipe **Desktop app**. Tidak perlu mendaftarkan Redirect URI.
- Jika memakai **Web application**: tambahkan tepat satu *Authorized redirect URI*: `http://127.0.0.1:8976/callback`. URI ini hanya dipakai skrip di komputer Anda pada Langkah 5, **bukan** alamat situs sekolah.
Simpan **Client ID** dan **Client Secret** di pengelola kata sandi.

## Langkah 5 — Membuat Refresh Token (sekali saja, di komputer Anda)
Dari folder proyek:
```bash
# Linux/macOS
export GOOGLE_CLIENT_ID='...isi sendiri...'
export GOOGLE_CLIENT_SECRET='...isi sendiri...'
node scripts/drive-auth.mjs
# Windows PowerShell:  $env:GOOGLE_CLIENT_ID='...'; $env:GOOGLE_CLIENT_SECRET='...'; node scripts/drive-auth.mjs
```
1. Buka alamat yang ditampilkan, login dengan **akun pemilik arsip**, setujui akses.
2. Skrip menampilkan *refresh token* di layar (tidak disimpan ke berkas). Skrip menolak menampilkannya bila izin yang diberikan lebih luas dari `drive.file`.
3. Jika tertulis "tidak mengirim refresh token": cabut izin lama di https://myaccount.google.com/permissions lalu ulangi.
4. Bersihkan riwayat terminal setelah selesai.

## Langkah 6 — Menambahkan Cloudflare Secrets
Proyek ini Cloudflare **Pages**, jadi pakai `pages secret` (bukan `wrangler secret`):
```bash
npx wrangler pages secret put GOOGLE_CLIENT_ID     --project-name <nama-proyek-pages>
npx wrangler pages secret put GOOGLE_CLIENT_SECRET --project-name <nama-proyek-pages>
npx wrangler pages secret put GOOGLE_REFRESH_TOKEN --project-name <nama-proyek-pages>
```
Atau lewat dashboard: Workers & Pages → proyek → Settings → Variables and Secrets → tambah sebagai **Secret** (Encrypt). Production dan Preview terpisah; isi keduanya bila Preview dipakai.

## Langkah 7 — Migrasi database
**Sebelum** men-deploy kode baru:
```bash
npx wrangler d1 migrations apply smara --remote
```
Jalankan `0002_drive_storage.sql` dan `0003_drive_only.sql` (keduanya dijalankan otomatis oleh perintah di atas; instalasi baru juga menjalankan 0001). `0002` hanya menambah kolom (`storage`, `drive_file_id`, `sha256`), tabel `drive_folders`, dan pengaman agar dokumen kepegawaian tidak bisa publik. Tidak ada data yang dihapus. Dokumen kepegawaian yang ternyata berstatus publik (seharusnya tidak ada) akan diprivatkan. `0003` hanya menambah pengaman (dokumen berstatus `drive` wajib punya ID Drive). Migrasi 0002 **wajib** sebelum kode ini dipakai: tanpa itu unggah gagal 503 "Database belum dimigrasi".

## Langkah 8 — Deploy (Anda sendiri) dan uji
1. Deploy seperti biasa (`npx wrangler pages deploy`). Bila proyek Pages Anda dulu diatur lewat dashboard dengan binding R2 `FILES`, hapus binding itu di Settings proyek (tidak lagi dibutuhkan; belum saya verifikasi bagaimana dashboard Anda menyimpannya).
2. Masuk sebagai admin, unggah satu dokumen uji (PDF) ke *Surat Masuk*. Periksa di Drive akun sekolah: folder `SMARA DIGITAL OFFICE` → `SURAT MASUK` berisi satu berkas bernama acak (nama asli ada di database, bukan di Drive).
3. Unduh dokumen itu dari aplikasi; periksa isinya.
   Lalu buka menu **Pengelolaan → Penyimpanan** (atau `/api/storage/status`): tekan *Periksa koneksi ke Google* (Autentikasi, Folder arsip, Siap unggah/unduh harus berstatus berhasil) dan *Cocokkan berkas di Drive* (membandingkan 20 dokumen terbaru dengan berkasnya di Drive).
4. Coba unggah sebagai akun uploader biasa, dan pastikan uploader lain tidak dapat melihatnya.

Jika unggah gagal dengan "belum dikonfigurasi" atau "Akses ... ditolak", periksa ketiga secret dan status publikasi (Langkah 3).

## Langkah 9 — Dokumen lama (arsip R2)
Kode ini **tidak membaca R2 sama sekali**. Dokumen yang dulu disimpan di R2 (berlabel `storage = r2` di database) **belum ada di Drive** dan tidak dapat diunduh: aplikasi menjawab "arsip lama yang belum dipindahkan" (410). Metadata (judul, kategori, nomor, status publik, dll.) tetap ada, tampil, dan bisa diedit. **Tidak ada pemindahan otomatis, dan aplikasi tidak pernah menganggap dokumen lama sudah di Drive sebelum benar-benar dipulihkan.**

1. Lihat daftarnya: login sebagai admin lalu buka `https://alamat-situs-anda/api/storage/status`. Bagian `dokumen_lama.daftar` memuat id, judul, kategori, nama berkas, ukuran, dan `key`. Jika kosong, tidak ada yang perlu dipulihkan.
2. Jika bucket R2 lama masih ada di akun Cloudflare Anda: unduh objeknya ke satu folder lokal dengan nama berkas = `key`, mis. `npx wrangler r2 object get smara-arsip/<key> --file ./arsip-lama/<key>` (sintaks dapat berbeda per versi wrangler; cek `wrangler r2 object get --help`; **saya tidak dapat mengujinya**). Bucket tidak perlu terhubung ke aplikasi.
3. Uji tanpa mengubah apa pun: `BASE_URL='https://alamat-situs-anda' RESTORE_USER='<admin>' RESTORE_PASSWORD='<sandi>' node scripts/restore-legacy.mjs ./arsip-lama --dry-run`
4. Pulihkan: jalankan perintah yang sama tanpa `--dry-run`. Skrip mengunggah tiap berkas ke Drive lewat fitur ganti berkas (isi divalidasi seperti unggahan biasa), melewati dokumen yang berkasnya hilang atau ukurannya berbeda, dan melaporkan sisanya. Aman diulang. Klasifikasi PUBLIC/INTERNAL tidak berubah.
5. Dokumen yang berkasnya memang sudah tidak ada: hapus catatannya lewat layar Arsip (hapus = soft delete) lalu unggah ulang dokumen aslinya sebagai dokumen baru, atau biarkan sebagai catatan. Jangan menyatakan dokumen itu sudah aman di Drive.
Setelah semua diverifikasi, bucket R2 lama (jika ada) dapat dihapus **oleh Anda** di dashboard Cloudflare, setelah mengunduh cadangannya.

## Pekerjaan manual yang tersisa (ringkas)
1. Akun Google pemilik arsip, project, Drive API, consent screen, OAuth client (Langkah 1–4).
2. Menjalankan `drive-auth.mjs` dan memasukkan 3 secret (Langkah 5–6).
3. Cadangan D1 dan `d1 migrations apply` (Langkah 0, 7).
4. Deploy dan uji dengan akun asli (Langkah 8).
5. Memeriksa `/api/storage/status` dan memulihkan dokumen lama bila ada (Langkah 9).
6. Memastikan tidak ada binding R2 yang tersisa di pengaturan proyek Pages (dashboard Cloudflare) dan mengatur peringatan kuota Drive.

## Operasional dan pemecahan masalah
| Gejala | Penyebab umum | Tindakan |
|---|---|---|
| "Akses ke Google Drive ditolak. Hubungi admin sekolah." | Refresh token dicabut/kedaluwarsa, izin akun berubah, atau consent screen masih *Testing* | Ulangi Langkah 5–6; periksa Langkah 3 |
| "Kuota Google Drive penuh" (507) | Penyimpanan akun pemilik habis | Tambah kuota atau kosongkan sampah Drive |
| "Google Drive sedang sibuk" (503) | Batas laju API Google | Coba lagi beberapa saat; aplikasi sudah mengulang otomatis |
| "arsip lama yang belum dipindahkan" (410) | Dokumen lama (dulu di R2), belum dipulihkan | Langkah 9 |
| "Database belum dimigrasi" (503) | Migrasi 0002 belum dijalankan | `wrangler d1 migrations apply smara --remote` |
| "Berkas hilang" (404) pada dokumen tertentu | Berkas dihapus manual dari Drive | Pulihkan dari Sampah Drive (30 hari) atau unggah ulang lewat fitur ganti |
Catatan: jangan menghapus, memindahkan, atau membagikan folder `SMARA DIGITAL OFFICE` secara manual. Hapus dokumen di aplikasi memindahkan berkas ke **Sampah Drive** (bisa dipulihkan Google selama 30 hari). Rotasi rahasia: ulangi Langkah 5–6, lalu cabut token lama di https://myaccount.google.com/permissions.

## Memeriksa status penyimpanan (V5)
`GET /api/storage/status` (hanya admin, setelah login). Tidak pernah memuat rahasia, token, atau ID Drive.
| Parameter | Fungsi |
|---|---|
| (tanpa) | Hanya membaca D1: kelengkapan secret, migrasi, folder arsip tercatat, jumlah dokumen di Drive, daftar dokumen lama. `siap.unggah`/`siap.unduh` bernilai `null` = **belum diperiksa**, bukan "siap". |
| `?check=1` | Menukar refresh token ke Google (menguji autentikasi) dan memeriksa folder arsip. `siap.*` menjadi `true`/`false`. |
| `?check=1&verify=1` | Ditambah: mencocokkan sampai 20 dokumen Drive terbaru dengan berkasnya (hilang, di Sampah, atau ukuran berbeda). |
Pemeriksaan hanya berjalan saat admin menekan tombolnya di layar *Penyimpanan*; tidak ada pemeriksaan otomatis berkala.
