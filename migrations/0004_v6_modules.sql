-- SMARA Digital Office V6: modul Kurikulum, Kesiswaan, perluasan Pembelajaran, dan penguatan publikasi.
-- HANYA PENAMBAHAN: tidak ada tabel, kolom, atau data lama yang dihapus. Prasyarat: 0001-0003 sudah dijalankan.
-- Aman dijalankan SEBELUM deploy kode V6 (kode V5 mengabaikan kolom/tabel baru). Jalankan sekali.

-- 1. Kategori privat: dokumen kategori ini tidak boleh dipublikasikan (kepegawaian + data pribadi siswa/guru).
ALTER TABLE document_categories ADD COLUMN privat INTEGER NOT NULL DEFAULT 0;
UPDATE document_categories SET privat=1 WHERE space='pegawai';

-- 2. Kategori baru. Default publik tetap 0 pada dokumen; kategori privat dijaga trigger di bawah.
INSERT OR IGNORE INTO document_categories(id,space,name,privat) VALUES
('ksp','kurikulum','Dokumen KSP',0),
('supervisi','kurikulum','Data Supervisi Akademik',1),
('ijazah','kurikulum','Data Ijazah',1),
('prestasi','kesiswaan','Dokumen Pendukung Prestasi',1),
('kaldik','belajar','Kalender Pendidikan',0);
-- Samakan nama kategori kepegawaian dengan istilah SK (hanya label; id dan dokumen tidak berubah).
UPDATE document_categories SET name='SK Berkala' WHERE id='berkala' AND name='Berkala';
UPDATE document_categories SET name='SK Pangkat' WHERE id='pangkat' AND name='Kenaikan Pangkat';

-- 3. Data jumlah murid per tahun pelajaran dan tingkat kelas (angka agregat, bukan data siswa).
CREATE TABLE student_counts(
 id INTEGER PRIMARY KEY,
 tahun TEXT NOT NULL,
 kelas TEXT NOT NULL CHECK(kelas IN('X','XI','XII')),
 jumlah INTEGER NOT NULL CHECK(jumlah>=0 AND jumlah<=5000),
 note TEXT,
 created_by INTEGER NOT NULL REFERENCES users(id),
 updated TEXT NOT NULL DEFAULT(datetime('now')),
 UNIQUE(tahun,kelas));

-- 4. Data prestasi. Dokumen pendukung = dokumen kategori 'prestasi' yang menunjuk achievements.id.
CREATE TABLE achievements(
 id INTEGER PRIMARY KEY,
 name TEXT NOT NULL,
 student TEXT NOT NULL,
 level TEXT NOT NULL CHECK(level IN('Sekolah','Kecamatan','Kabupaten','Provinsi','Nasional','Internasional')),
 year INTEGER NOT NULL CHECK(year BETWEEN 2000 AND 2100),
 note TEXT,
 created_by INTEGER NOT NULL REFERENCES users(id),
 deleted INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL DEFAULT(datetime('now')));
CREATE INDEX i_ach ON achievements(deleted,year);

-- 5. Kolom tambahan pada documents: tahun pelajaran (KSP, supervisi, ijazah) dan tautan ke prestasi.
ALTER TABLE documents ADD COLUMN tahun TEXT;
ALTER TABLE documents ADD COLUMN achievement_id INTEGER REFERENCES achievements(id);
CREATE INDEX i_doc_tahun ON documents(category,tahun,deleted);
CREATE INDEX i_doc_ach ON documents(achievement_id);

-- 6. Pengaman tingkat database (lapis kedua setelah pemeriksaan Worker).
CREATE TRIGGER t_privat_i BEFORE INSERT ON documents
WHEN NEW.public=1 AND (SELECT privat FROM document_categories WHERE id=NEW.category)=1
BEGIN SELECT RAISE(ABORT,'dokumen kategori privat tidak boleh publik'); END;
CREATE TRIGGER t_privat_u BEFORE UPDATE OF public,category ON documents
WHEN NEW.public=1 AND (SELECT privat FROM document_categories WHERE id=NEW.category)=1
BEGIN SELECT RAISE(ABORT,'dokumen kategori privat tidak boleh publik'); END;
CREATE TRIGGER t_hapus_tidak_publik BEFORE UPDATE OF public,deleted ON documents
WHEN NEW.deleted=1 AND NEW.public=1
BEGIN SELECT RAISE(ABORT,'dokumen terhapus tidak boleh publik'); END;
