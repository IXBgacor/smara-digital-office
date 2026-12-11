# SMARA Digital Office V4.2 — Laporan Patch Keamanan

Dasar: V4.1-FINAL. Tidak ada deploy, tidak ada perubahan Cloudflare, tidak ada kredensial yang diminta.
UI (`app.js`, `style.css`, `index.html`), `config.js`, logo, skema database, dan `wrangler.toml` **tidak diubah**.
Perubahan ada di `public/_worker.js`, `scripts/admin.mjs`, `package.json`, `README.md`, dan berkas tes.

## Status singkat (baca ini dulu)
| Permintaan | Status |
|---|---|
| 2. PBKDF2 ≥ 600.000 + migrasi tanpa mengunci akun | **Sebagian.** Mekanisme selesai dan teruji. Di Cloudflare Workers asli, platform membatasi PBKDF2 pada 100.000 iterasi, jadi hash produksi **tetap 100.000** sampai batas itu hilang atau ada keputusan lain (lihat U-01). |
| 3. Validasi DOCX/XLSX | Selesai dan teruji pada 6 berkas nyata + 60-an kasus serangan. Belum diuji dengan Microsoft Word/Excel asli (U-06). |
| 4. Otorisasi | Diaudit. **Tidak ditemukan kebocoran antar-uploader di V4.1**; saya menambah pertahanan berlapis dan tes. |
| 5. CSP | Selesai (`object-src 'none'`, `form-action 'self'`, dll). Belum dicoba di browser (U-03). |
| 6. CSRF, rate limit, sesi, cookie | Diaudit dan diperkuat. Idle timeout belum ada (U-04). |
| 9. 43 tes lama | **43/43 lulus, berkas `test.mjs` tidak diubah.** |
| Tes baru | **218 uji keamanan lulus** (total 261). |
| Verifikasi di Cloudflare asli | **Belum dilakukan** (U-02). Jangan anggap aman untuk produksi sebelum uji staging. |

## Temuan dan perbaikan
Tingkat: T=tinggi, S=sedang, R=rendah (penilaian saya).

| ID | Tk | Temuan di V4.1 | Perbaikan V4.2 |
|---|---|---|---|
| F-01 | T | PBKDF2 hanya 100.000 iterasi, format hash tanpa catatan iterasi | Format `pbkdf2-sha256$iterasi$salt$hash`. Target 600.000, turun otomatis ke 100.000 bila runtime menolak. Hash V4.1 tetap valid. Migrasi saat login berhasil, hanya menaikkan, memakai `UPDATE ... WHERE pass=<lama>` (tidak menimpa perubahan lain), dan kegagalan migrasi tidak pernah menggagalkan login. |
| F-02 | S | Perbandingan hash dengan `!==` (tidak konstan waktu) | Perbandingan konstan waktu. |
| F-03 | T | `password` kosong/hilang menjadi string `"undefined"`; JSON rusak → 500 | Tipe divalidasi, 400 untuk body tidak valid, batas 64 KB. |
| F-04 | S | Login memotong sandi di 200 karakter, pembuatan akun tidak → akun dengan sandi >200 karakter tidak bisa login | Batas seragam 1024 di kedua sisi. |
| F-05 | T | Rate limit hanya per IP (NAT sekolah: satu penyerang mengunci semua; banyak IP: brute force bebas) | Per IP (10) **dan** per akun (30 / 15 menit). Baris kedaluwarsa dibersihkan. |
| F-06 | S | Sesi kedaluwarsa tak pernah dihapus; sesi per akun tak terbatas | Dibersihkan saat login; maksimal 10 sesi per akun. |
| F-07 | S | Cookie `sid` dapat ditimpa dari subdomain saudara (cookie tossing) | `__Host-sid` (Secure, Path=/, tanpa Domain), HttpOnly, SameSite=Strict, 8 jam. Cookie `sid` lama tidak diterima dan dihapus saat logout. |
| F-08 | S | CSRF hanya Origin + header; metode tak dibatasi | Ditambah `Sec-Fetch-Site`, daftar metode (405 untuk selain GET/POST/PATCH/DELETE), endpoint baca hanya GET. |
| F-09 | T | DOCX/XLSX hanya dicek `PK\3\4` → file apa pun berawalan itu lolos | Validasi struktur ZIP + OOXML (lihat bawah). |
| F-10 | R | PNG hanya 4 byte, PDF hanya `%PDF` | PNG: 8 byte + IHDR. PDF: `%PDF-`. JPG tetap `FFD8FF`. |
| F-11 | S | Unggahan tanpa body, bukan multipart, field berupa berkas, `subject_id` bukan angka → 500 | 400/415 yang jelas. Uploader tanpa ruang ditolak sebelum body dibaca. |
| F-12 | R | Nama berkas: karakter bidi (penyamaran ekstensi), pemotongan menghapus ekstensi | Bidi/CRLF disaring, ekstensi dipertahankan. |
| F-13 | S | Kolom `spaces` tak divalidasi; spasi ("masuk, keluar") diam-diam mematikan izin | Dinormalisasi saat disimpan dan dibaca; nama tak dikenal → 400; `pegawai` dibuang untuk uploader. |
| F-14 | R | Daftar uploader tidak mengecualikan kepegawaian secara eksplisit | Pertahanan berlapis (`space != pegawai`). |
| F-15 | S | Username ganda, nama mapel ganda, `kind` pegawai salah, body `null` → 500 | 409/400. PATCH dokumen terhapus → 404. |
| F-16 | R | Karakter `%` dan `_` pada pencarian bekerja sebagai wildcard | Di-escape. |
| F-17 | S | CSP tanpa `object-src`/`form-action`/`script-src`; API tanpa CSP | CSP halaman: `default-src 'self'; script-src 'self'; style-src 'self' fonts.googleapis.com; font-src fonts.gstatic.com; img-src 'self'; connect-src 'self'; frame-src 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; upgrade-insecure-requests`. Plus HSTS, X-Frame-Options, Referrer-Policy, COOP, Permissions-Policy. API: `default-src 'none'`. Unduhan: `default-src 'none'; sandbox` (PDF inline sengaja tidak di-sandbox agar penampil PDF tetap jalan). |
| F-18 | T | `scripts/admin.mjs` memakai `hashPass` yang kini bisa menghasilkan hash 600.000 di Node → **akun admin pertama tak bisa login di Workers** | Skrip membuat hash 100.000 (aman di Workers) dan menolak nilai di luar 100.000–2.000.000. |
| F-19 | R | Pembuatan akun: nama kosong, tanpa batas atas sandi, sandi = username | Divalidasi. |

### Validasi DOCX/XLSX (F-09)
Tanpa dependensi (berjalan di Workers). Ditolak bila: bukan ZIP yang dimulai entri berkas; ada data sebelum/sesudah ZIP (polyglot PDF+ZIP); direktori tidak konsisten; ZIP64/multi-bagian; entri terenkripsi atau metode kompresi aneh; nama berbahaya (`../`, path absolut, backslash, drive, ganda); header lokal ≠ direktori; entri tumpang tindih; rasio kompresi tidak wajar (zip bomb); `[Content_Types].xml`/`_rels/.rels` hilang, rusak, CRC salah, atau memuat DOCTYPE/ENTITY; dokumen utama tidak sesuai ekstensi (docm/xlsm/dotx/xlsx-sebagai-docx); `vbaProject`, ActiveX, `oleObject`, `.bin` tak dikenal, executable/skrip di dalam paket; relasi eksternal selain hyperlink (attachedTemplate, externalLink, gambar eksternal), tautan `javascript:`/`file:`/UNC. Bagian kecil (kontrol paket) benar-benar di-inflate dan diperiksa CRC-nya; bagian besar tidak di-inflate (hemat CPU).

## Audit otorisasi
Diperiksa: `file`, `docs` (daftar, pencarian, filter), `docs/:id`, `me`, `users`, `subjects`, `employees`, `stats`, `logs`, `public`, `login/logout`. Hasil: uploader hanya melihat arsipnya sendiri, tidak bisa mengunduh arsip lain **maupun arsip internalnya sendiri** (perilaku V4.1 dipertahankan), tidak bisa ubah/hapus/publikasi, tidak menerima daftar pegawai. Dokumen kepegawaian tidak bisa dipublikasikan atau diunduh non-admin. Semua endpoint tanpa login → 401. Daftar publik hanya `id,title,category,date,file_name`.

## Hasil pengujian
- `node test.mjs` (V4.1, tidak diubah): **43 lulus**.
- `node test-security.mjs`: **218 lulus**, ±8 detik. Isi: hash (V4.1 asli, migrasi, simulasi batas Workers), rate limit, cookie/sesi, CSRF, otorisasi, header, validasi PDF/JPG/PNG, 60-an kasus DOCX/XLSX (6 berkas nyata dari LibreOffice, python-docx, openpyxl), CSP, `admin.mjs`.
- **Uji mutasi:** 13 kontrol keamanan saya lemahkan satu per satu (CSP, filter uploader, cek tipe OOXML, rasio zip bomb, CSRF, cookie, migrasi, rate limit, dll); **13/13 terdeteksi** oleh tes. Hasil lengkap: `TEST-RESULTS.txt`.
- Regresi yang ditemukan selama pengerjaan: tidak ada pada 43 tes lama. Dua kegagalan awal di tes baru adalah salah tulis tes saya, bukan bug aplikasi, dan sudah diperbaiki.

## Belum terselesaikan / belum diverifikasi
- **U-01 PBKDF2 600.000 di produksi tidak tercapai.** Per sumber publik (terakhir saya lihat Agustus 2026) Workers menolak >100.000 iterasi; Node/wrangler dev tidak, sehingga tes lokal tidak akan menangkapnya. Perilaku V4.2: coba 600.000, jatuh ke 100.000, tetap bisa login, tidak ada akun terkunci. Jika hash 600.000 sampai ke Workers (mis. dibuat di Node lalu dimasukkan manual), login akun itu menghasilkan **503**, bukan 401. Pilihan lanjut (butuh keputusan Anda): (a) Argon2id/scrypt via WASM yang di-bundle, (b) PBKDF2 berantai 6×100.000 (nonstandar, ±6× CPU per login, risiko di paket Workers gratis), (c) hosting non-Workers. Saya tidak memilihnya sendiri.
- **U-02 Belum diuji di Cloudflare asli** (Workers runtime, D1, Pages). Yang diasumsikan: ekspor bernama `hashPass` dkk. di `_worker.js` diterima Pages (sudah ada sejak V4.1), `DecompressionStream('gzip')` dan `Blob.stream()` tersedia, `MAX()` skalar dan `NOT IN (... LIMIT ?)` jalan di D1. Uji di staging sebelum produksi.
- **U-03 CSP belum dicoba di browser nyata** (Google Fonts, pratinjau PDF, dialog). Tes statis memastikan tidak ada skrip/gaya inline, iframe, atau sumber eksternal selain Google Fonts.
- **U-04 Tidak ada idle timeout.** Sesi kedaluwarsa mutlak 8 jam. Idle timeout butuh kolom baru di `sessions` (migrasi), sengaja tidak saya lakukan karena Anda meminta kompatibilitas database.
- **U-05 Trade-off kunci per akun:** orang yang tahu username bisa memicu 429 selama 15 menit dengan 30 percobaan gagal. Rate limit Cloudflare/WAF di depan Pages tidak saya periksa.
- **U-06 Validasi OOXML struktural, bukan antivirus.** Tidak ada pemindaian malware; PDF tidak diperiksa konten aktifnya; embedded `.xlsx`/`.docx` tidak diperiksa rekursif. Berkas sah yang memakai objek OLE, gambar tertaut eksternal, atau tautan `file:` akan **ditolak** (kemungkinan false positive; pesan galat menyuruh simpan ulang). Belum diuji dengan Microsoft Word/Excel asli, dokumen besar (±10 MB), atau Strict OOXML.
- **U-07 Fitur yang memang belum ada:** reset/ganti kata sandi, MFA, pencatatan login gagal. Username peka huruf besar-kecil ("Admin" dan "admin" bisa berdampingan).
- **U-08 Tinjauan `app.js` hanya manual:** semua nilai dinamis lewat `esc()`; tidak ada audit XSS formal atau uji browser.
- Perilaku yang berubah (disengaja): PDF wajib berawalan `%PDF-`; `.jpeg` tetap tidak didukung seperti V4.1; ruang tak dikenal pada akun → 400; `HEAD`/`PUT` → 405; kegagalan verifikasi hash → 503.

## Catatan deploy (setelah Anda setujui, saya tidak melakukannya)
1. **Cadangkan D1 dulu** (mis. `wrangler d1 export` atau Time Travel). Setelah ada login yang memigrasi hash, V4.1 tidak bisa membaca hash itu: rollback kode tanpa rollback data bisa mengunci akun.
2. Tidak ada migrasi skema yang perlu dijalankan.
3. Semua pengguna harus masuk ulang sekali (nama cookie berubah).
4. Uji di staging: login akun lama, login akun baru, unggah DOCX/XLSX/PDF/JPG/PNG dari Word/Excel yang dipakai sekolah, pratinjau PDF, dan lihat konsol browser untuk pelanggaran CSP.
