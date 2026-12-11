PRAGMA foreign_keys=ON;
CREATE TABLE roles(name TEXT PRIMARY KEY);
INSERT INTO roles VALUES('admin'),('uploader');
CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE NOT NULL,name TEXT NOT NULL,pass TEXT NOT NULL,role TEXT NOT NULL REFERENCES roles(name),spaces TEXT NOT NULL DEFAULT '',active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE sessions(token TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE attempts(key TEXT PRIMARY KEY,n INTEGER,reset INTEGER);
CREATE TABLE document_categories(id TEXT PRIMARY KEY,space TEXT NOT NULL,name TEXT NOT NULL);
INSERT INTO document_categories VALUES('masuk','masuk','Surat Masuk'),('keluar','keluar','Surat Keluar'),
('berita','penting','Berita Acara'),('mou','penting','MoU'),('piagam','penting','Piagam Penghargaan'),('akreditasi','penting','Akreditasi'),('lain','penting','Dokumen Penting Lainnya'),
('prota','belajar','Program Tahunan'),('promes','belajar','Program Semester'),('cp','belajar','Capaian Pembelajaran'),('rpp','belajar','RPP'),
('cpns','pegawai','SK CPNS'),('pns','pegawai','SK PNS'),('berkala','pegawai','Berkala'),('pangkat','pegawai','Kenaikan Pangkat'),('plain','pegawai','Dokumen Lainnya');
CREATE TABLE subjects(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE employees(id INTEGER PRIMARY KEY,name TEXT NOT NULL,position TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('guru','tendik')),deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE documents(id INTEGER PRIMARY KEY,title TEXT NOT NULL,category TEXT NOT NULL REFERENCES document_categories(id),number TEXT,party TEXT,date TEXT,received TEXT,note TEXT,
class TEXT CHECK(class IN('X','XI','XII')),subject_id INTEGER REFERENCES subjects(id),employee_id INTEGER REFERENCES employees(id),
file_key TEXT NOT NULL,file_name TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,uploader_id INTEGER NOT NULL REFERENCES users(id),
public INTEGER NOT NULL DEFAULT 0,deleted INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL DEFAULT(datetime('now')));
CREATE INDEX i_doc ON documents(category,deleted,created);
CREATE INDEX i_pub ON documents(public,deleted);
CREATE TABLE upload_submissions(id INTEGER PRIMARY KEY,document_id INTEGER NOT NULL REFERENCES documents(id),user_id INTEGER NOT NULL REFERENCES users(id),status TEXT NOT NULL DEFAULT 'menunggu');
CREATE TABLE activity_logs(id INTEGER PRIMARY KEY,user_id INTEGER REFERENCES users(id),action TEXT,target TEXT,created TEXT DEFAULT(datetime('now')));
