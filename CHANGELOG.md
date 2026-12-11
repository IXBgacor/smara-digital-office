# Changelog

## V5 (dari V4.2)
Tidak ada migrasi database baru. Migrasi 0001–0003 tidak diubah.

**Tampilan (public/index.html, style.css, app.js)**
- Desain ulang total: navy, putih, biru muda, aksen emas; tanpa gradient dan efek kaca; font Source Serif 4 (judul) + Public Sans (isi).
- Beranda: hero dengan "plat identitas" sekolah (logo, NPSN, lokasi, alamat, telepon), tiga akses utama.
- Profil sekolah: identitas, visi, misi, tautan sumber resmi.
- Dasbor admin: kartu statistik (dokumen aktif, menunggu pemeriksaan, publik, akun aktif), akses arsip, aktivitas terbaru, menu samping berkelompok.
- Tabel menjadi kartu di HP; tombol ≥44px; menu mobile; skip link; focus-visible; `prefers-reduced-motion` dan `prefers-contrast`; lencana status; dialog konfirmasi.
- Halaman baru **Penyimpanan** (admin) untuk status Google Drive.

**Backend (public/_worker.js)**
- Struktur folder Drive baru: `SMARA DIGITAL OFFICE / <RUANG> / [kategori]`.
- Perbaikan: pembuatan folder serentak tidak lagi meninggalkan folder duplikat (yang kalah dibuang ke Sampah).
- `/api/storage/status`: tambah `folder`, `siap`, `verifikasi` (`?check=1`, `?verify=1`); kesiapan `null` sampai benar-benar diperiksa.
- `/api/stats`: tambah `publik` dan `pengguna` (aditif).

**Data**: `public/config.js` diisi dari situs resmi sekolah (lihat `SECURITY-AUDIT.md` bagian "Informasi sekolah").
**Tes**: Tambahan: struktur folder, balapan folder (dibuktikan gagal tanpa perbaikan), verifikasi, statistik, `test-ui.mjs`. Tes lama tidak dihapus; satu asersi struktur folder V4.2 disesuaikan dengan struktur baru.
