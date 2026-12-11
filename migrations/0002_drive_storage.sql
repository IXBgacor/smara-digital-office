-- V4.2 -> Google Drive. Hanya penambahan; tidak ada tabel/kolom/data pengguna yang dihapus.
-- Aman dijalankan SEBELUM deploy kode baru (kode V4.2 lama mengabaikan kolom ini).
-- Dokumen lama tetap storage='r2' sampai disalin ke Drive (lihat GOOGLE-DRIVE-SETUP.md).
ALTER TABLE documents ADD COLUMN storage TEXT NOT NULL DEFAULT 'r2' CHECK(storage IN('r2','drive'));
ALTER TABLE documents ADD COLUMN drive_file_id TEXT;
ALTER TABLE documents ADD COLUMN sha256 TEXT;
CREATE INDEX i_doc_storage ON documents(storage,deleted,id);
-- Cache ID folder Drive: 'root' = folder arsip, 'cat:<id kategori>' = subfolder per kategori.
CREATE TABLE drive_folders(key TEXT PRIMARY KEY,folder_id TEXT NOT NULL,created TEXT NOT NULL DEFAULT(datetime('now')));
-- Dokumen kepegawaian selalu privat: perbaiki data yang menyimpang dan cegah di tingkat database.
UPDATE documents SET public=0 WHERE public=1 AND category IN(SELECT id FROM document_categories WHERE space='pegawai');
CREATE TRIGGER t_pegawai_privat_u BEFORE UPDATE OF public,category ON documents
WHEN NEW.public=1 AND (SELECT space FROM document_categories WHERE id=NEW.category)='pegawai'
BEGIN SELECT RAISE(ABORT,'dokumen kepegawaian tidak boleh publik'); END;
CREATE TRIGGER t_pegawai_privat_i BEFORE INSERT ON documents
WHEN NEW.public=1 AND (SELECT space FROM document_categories WHERE id=NEW.category)='pegawai'
BEGIN SELECT RAISE(ABORT,'dokumen kepegawaian tidak boleh publik'); END;
