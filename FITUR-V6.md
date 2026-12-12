# SMARA Digital Office V6 — Fitur dan aturan akses

## Modul
| Modul | Isi | Siapa yang mengelola |
|---|---|---|
| Surat | Surat Masuk, Surat Keluar (judul, nomor, tanggal, pihak, keterangan, berkas) | Admin; guru dengan ruang `masuk`/`keluar` (hanya melihat kirimannya) |
| Dokumen Penting | Berita Acara, MoU, Piagam, Akreditasi, Lainnya | Admin; guru dengan ruang `penting` |
| Kurikulum | Dokumen KSP (wajib tahun pelajaran 2023/2024, 2024/2025, 2025/2026, 2026/2027), Data Supervisi Akademik, Data Ijazah | Admin; guru dengan ruang `kurikulum` |
| Kesiswaan | Data Jumlah Murid (tahun pelajaran × kelas X/XI/XII × jumlah); Data Prestasi (nama prestasi, nama siswa, tingkat, tahun, keterangan, dokumen pendukung) | Jumlah murid: admin menulis, pemegang ruang `kesiswaan` membaca. Prestasi: admin dan pemegang ruang menambah; hanya admin mengubah/menghapus; pemegang ruang hanya melihat miliknya |
| Administrasi Kepegawaian | Data Guru dan Pegawai, SK CPNS/PNS/Berkala/Pangkat, arsip per pegawai | **Hanya admin** |
| Administrasi Pembelajaran | Kelas X/XI/XII; nama guru, mata pelajaran, kalender pendidikan, program tahunan/semester, capaian pembelajaran, RPP | Admin; guru dengan ruang `belajar` |

Tidak ada data murid, prestasi, atau pegawai fiktif yang dimasukkan oleh migrasi. Data demo hanya ada di preview lokal (di memori, berlabel "DEMO").

## Alur publikasi
1. Unggahan siapa pun masuk **privat**.
2. Admin memeriksa: **Terima** atau **Tolak** (ditolak = tetap privat, tidak bisa diterbitkan sebelum diterima).
3. Hanya admin yang menekan **Publikasikan**; dapat dibatalkan dengan **Jadikan privat**.
4. Dokumen terhapus tidak tampil dan tidak dapat diunduh publik.
5. Kategori yang **tidak pernah** dapat dipublikasikan: supervisi, ijazah, prestasi, dan semua arsip kepegawaian. Dijaga di tiga lapis: tombol disembunyikan, API menolak (400), dan trigger database.
6. Endpoint `/api/public` hanya mengembalikan `id, title, category, date, file_name`; tidak ada ID Drive, nomor surat, keterangan, atau pengunggah.

## Keamanan yang dipertahankan
Autentikasi, cookie `__Host-sid`, CSRF (Origin + `X-Smara`), batas percobaan login, CSP ketat (tanpa inline style/script, tanpa iframe PDF), dan seluruh akses berkas lewat Worker. Rahasia Google tidak pernah dikirim ke browser.

## Batasan yang diketahui
- Pratinjau PDF dibuka di tab baru (CSP melarang iframe); gambar tampil di dialog.
- Halaman publik belum menampilkan nomor surat/keterangan (sengaja, agar API publik tidak berubah).
- Google Drive dan Cloudflare hanya diuji dengan **tiruan**; integrasi produksi belum diverifikasi.
