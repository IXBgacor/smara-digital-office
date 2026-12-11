# Changelog

## V5 UI/UX redesign (preview, di atas V5)
Backend (`public/_worker.js`), migrasi, `wrangler.toml`, autentikasi, otorisasi, dan integrasi Google Drive **tidak diubah**.

**Tampilan**
- `public/style.css` ditulis ulang: token desain (navy, putih, biru muda, emas secukupnya), kartu berbayang tipis, hierarki judul dengan garis emas, sidebar kartu menempel di desktop dan panel buka-tutup di HP, tabel (tabel di desktop, kartu di HP, kartu dua kolom di tablet/laptop kecil untuk tabel ≥5 kolom), formulir dengan panah dropdown CSS, lencana status dengan titik, dialog dan toast seragam.
- Perbaikan: tombol "Menu" di header menjadi tidak terbaca saat hover; kolom tabel arsip terpotong per huruf pada lebar menengah; tile dasbor tidak sejajar bila deskripsi berbeda panjang; batas kolom isian di bawah kontras 3:1.

**Animasi** (hanya `transform`/`opacity`, mati total pada `prefers-reduced-motion`)
- Transisi halaman dan stagger kartu/baris/daftar hanya saat berpindah halaman (kelas `.enter`), tidak saat mengetik di kolom cari.
- Hover/press tombol dan kartu (hover hanya pada perangkat yang mendukung hover), dropdown nav dan sidebar HP, ikon menu berubah menjadi X, dialog buka-tutup, toast dengan penghitung waktu, penanda memuat di tepi header, kerangka pemuatan, spinner pada tombol yang sedang memproses.

**Pratinjau dokumen**: tombol "Pratinjau" di daftar publik dan arsip admin membuka dialog data dokumen (gambar JPG/PNG tampil langsung; PDF lewat tombol "Buka surat (PDF)" di tab baru). Tombol "Lihat" kini juga muncul untuk JPG/PNG. Tanpa perubahan backend/CSP.

**Berkas**: `public/style.css` (ditulis ulang), `public/app.js` (pengait presentasi: toast, kelas `.enter`/`busy`, kerangka, pembungkus `.auth`; logika bisnis tidak berubah), `public/index.html` tidak berubah, `scripts/preview.mjs` dan `PREVIEW.md` (baru), `test-ui.mjs` (tes baru ditambahkan, tes lama utuh), `package.json` (skrip `preview`, `check`), `README.md`, `TEST-RESULTS.txt`.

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
