-- Google Drive sebagai satu-satunya penyimpanan. Hanya penambahan pengaman; tidak ada data yang diubah atau dihapus.
-- Prasyarat: 0002_drive_storage.sql sudah dijalankan.
-- Dokumen lama (storage='r2') dibiarkan apa adanya; labelnya menandai "belum ada di Drive", bukan bahwa R2 masih dipakai.
-- Metadata yang menyatakan berkas ada di Drive wajib punya ID Drive.
CREATE TRIGGER t_drive_id_wajib_i BEFORE INSERT ON documents
WHEN NEW.storage='drive' AND (NEW.drive_file_id IS NULL OR NEW.drive_file_id='')
BEGIN SELECT RAISE(ABORT,'dokumen berstatus drive wajib punya drive_file_id'); END;
CREATE TRIGGER t_drive_id_wajib_u BEFORE UPDATE OF storage,drive_file_id ON documents
WHEN NEW.storage='drive' AND (NEW.drive_file_id IS NULL OR NEW.drive_file_id='')
BEGIN SELECT RAISE(ABORT,'dokumen berstatus drive wajib punya drive_file_id'); END;
