# SMARA Digital Office V5 — Audit Keamanan dan Kesiapan

Dasar: V4.2 (Drive-only). Audit dilakukan dengan membaca seluruh kode (`_worker.js`, `app.js`, migrasi, skrip, tes) dan menjalankan tes. Tidak ada akses ke Cloudflare, Google, GitHub, atau production.

## 1. Status pengujian (jangan dibaca lebih dari yang tertulis)
| Kategori | Status |
|---|---|
| Logika aplikasi, otorisasi, sesi, validasi berkas | **Lulus lokal** (Node + SQLite + Worker dijalankan langsung): 43 + 218 uji |
| Integrasi Google Drive | **Lulus hanya dengan Drive TIRUAN** (`tests/fake-google.mjs`): 131 uji |
| Frontend | 12 pemeriksaan statis + render manual di Chromium (HP 360px dan desktop 1280px) dengan API ditiru: tanpa overflow horizontal dan tanpa galat JS pada 9 halaman |
| Google Drive **sungguhan** | **BELUM diuji** (kredensial belum dikonfigurasi) |
| Cloudflare Workers/D1/Pages **sungguhan**, production | **BELUM diuji** |
| Aksesibilitas | Diperiksa manual (HTML semantik, fokus, kontras palet, target sentuh). **Belum** diaudit dengan alat seperti axe/Lighthouse atau pembaca layar |
| Perangkat HP nyata, Safari/Firefox | **Belum** diuji (hanya Chromium) |

## 2. Audit Google Drive (15 butir yang diminta)
| # | Butir | Temuan | Bukti |
|---|---|---|---|
| 1 | Alur refresh token OAuth | Benar: `grant_type=refresh_token` dari Worker; secret hanya dari env | mock |
| 2 | Refresh access token | Cache dengan margin 60 dtk, satu permintaan bersama (single-flight), ulang sekali bila 401 | mock |
| 3 | Autentikasi API | `Authorization: Bearer` pada semua panggilan; tidak ada panggilan tanpa token | mock |
| 4 | Folder root | **Diperbaiki:** balapan pembuatan folder menghasilkan duplikat; kini duplikat dibuang. Folder hilang → dibuat ulang sekali | mock (terbukti gagal tanpa perbaikan) |
| 5 | Folder kategori | **Diubah** ke `SMARA DIGITAL OFFICE/<RUANG>/[kategori]` | mock |
| 6 | Unggah | Multipart, nama acak di Drive, ukuran dibandingkan, SHA-256 disimpan, tidak diulang otomatis setelah 5xx/jaringan (mencegah berkas ganda), berkas dibuang bila D1 gagal | mock |
| 7 | Unduh | Dialirkan lewat Worker setelah izin D1; tidak ada tautan/izin Drive | mock |
| 8 | Pratinjau PDF | `inline` untuk PDF/JPG/PNG, lainnya `attachment`; header `nosniff`, CSP | mock |
| 9 | Penggantian berkas | Ada (admin); update D1 bersyarat pada `file_key` lama; berkas lama ke Sampah Drive | mock |
| 10 | Penghapusan | Soft delete di D1 + berkas ke Sampah Drive (bisa dipulihkan Google ±30 hari) | mock |
| 11 | Metadata D1 | Trigger 0003: status `drive` wajib punya `drive_file_id`; kepegawaian tidak bisa publik | uji migrasi |
| 12 | Penanganan error | Pesan ke pengguna generik (503/502/507/404); detail teknis hanya di log Worker tanpa token | mock + pemeriksaan kebocoran |
| 13 | Token kedaluwarsa/dicabut | → 503 "Akses ditolak"; `connection:'gagal'` di status | mock |
| 14 | Koneksi gagal | Timeout 15/30 dtk, retry hanya untuk operasi idempoten | mock |
| 15 | Konsistensi D1↔Drive | **Baru:** `?verify=1` mendeteksi berkas hilang/di Sampah/ukuran beda (20 terbaru). **Tidak ada rekonsiliasi otomatis** | mock |

Keamanan akses: validasi MIME (tanda tangan berkas) dan ukuran di server; OOXML divalidasi struktur; dokumen privat hanya lewat sesi dan peran yang sesuai; dokumen publik hanya bila `public=1` dan bukan kepegawaian; respons dan log selama seluruh tes diperiksa tidak memuat Client ID/Secret/Refresh Token/access token. Pemindaian regex pada seluruh paket tidak menemukan credential (satu-satunya nilai uji palsu ada di `tests/fake-google.mjs`).

## 3. Database
Tabel, indeks, FK, trigger, dan ledger migrasi ditinjau; **tidak ada migrasi baru** di V5 dan tidak ada kolom/tabel/data yang berubah. Relasi dokumen–kategori–pengguna–pegawai–mapel konsisten (FK aktif lewat `PRAGMA foreign_keys=ON` pada 0001; **catatan:** Cloudflare D1 menegakkan FK sendiri, perilaku ini tidak saya uji di D1 asli). Tidak ada akun admin atau sandi bawaan di migrasi.

## 4. Informasi sekolah (diverifikasi 11 Desember 2026)
| Data | Sumber | Catatan |
|---|---|---|
| Nama, NPSN 30300984, jenjang SMA, status Negeri | https://sman1marabahan.sch.id/read/2/profil | Sesuai input Anda |
| Alamat "Jln. Ais Nasution No 66 Marabahan", kode pos 70511, Kelurahan Marabahan Kota, Kec. Marabahan, Kab. Barito Kuala, Prov. Kalimantan Selatan | profil + header situs resmi | Tabel profil menulis "JL. AES. NASUTION"; saya memakai ejaan header situs |
| Telepon +62 811-500-166 | header situs resmi | Tabel profil menulis nomor lain (08125195690); keduanya ada di situs, saya pakai yang di header |
| Visi dan 8 misi | https://sman1marabahan.sch.id/read/3/visi-dan-misi | Disalin apa adanya. Misi 7 tertulis "konduksif" di sumber (tampaknya salah ketik "kondusif"); **tidak saya ubah** |
| Tautan sumber di halaman profil | tiga halaman situs resmi | |
**Tidak ditampilkan karena tidak terverifikasi:** email (disamarkan di situs), akreditasi, nama kepala sekolah (halaman profil menyebut satu nama, tetapi halaman itu berumur 2020 dan halaman sambutan tidak menyebut nama), sejarah, jumlah siswa/guru, fasilitas, prestasi.
**Tidak dapat diverifikasi:** halaman Kemendikdasmen (`referensi.data.kemendikdasmen.go.id/pendidikan/npsn/30300984`) tidak dapat saya buka (diblokir oleh batasan alat pencarian sesi ini). NPSN dikonfirmasi dari situs resmi sekolah, bukan dari Kemendikdasmen. Mohon cek manual. Halaman profil dan visi-misi sekolah bertanggal 15/03/2020; isinya bisa sudah berubah tanpa pembaruan tanggal.

## 5. Risiko yang masih tersisa
1. **Google Drive sungguhan belum pernah diuji.** Perilaku API Google (kuota, batas laju, respons galat) diasumsikan dari dokumentasi yang saya ketahui. Uji dengan akun sekolah sebelum dipakai.
2. **OAuth consent screen berstatus *Testing*** membuat refresh token kedaluwarsa ±7 hari menurut kebijakan Google yang saya ketahui (belum saya verifikasi di konsol Anda). Dampak: unggah/unduh tiba-tiba 503 "Akses ditolak".
3. **Dokumen lama (R2) tidak terbaca** (410) sampai dipulihkan; daftar publik masih menampilkan dokumen lama berstatus publik yang tidak bisa diunduh sampai dipulihkan.
4. **PBKDF2 di Workers dibatasi 100.000 iterasi** (U-01 di `SECURITY-PATCH-V4.2.md`); keputusan algoritma lain ada pada Anda.
5. **Tidak ada idle timeout sesi, reset sandi, MFA, pencatatan login gagal** (U-04, U-07).
6. Validasi berkas bersifat struktural, **bukan antivirus**; PDF tidak diperiksa konten aktifnya (U-06).
7. `?verify=1` hanya memeriksa 20 dokumen terbaru dan tidak memperbaiki apa pun. Batas subrequest Workers (paket gratis ±50) membatasi jumlah ini.
8. Folder Drive baru mengikuti struktur V5; unggahan yang sudah dibuat V4.2 (bila ada) tidak dipindahkan.
9. Google Fonts dimuat dari server Google (diizinkan CSP); bila diblokir, tampilan memakai font sistem.
10. Pemeriksaan CSP, header, dan perilaku Pages hanya diuji pada kode, bukan pada Cloudflare asli (U-02, U-03).
