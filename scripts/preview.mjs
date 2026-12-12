// Preview lokal SMARA Digital Office — TERPISAH dari produksi.
// Menjalankan public/_worker.js yang sama persis dengan produksi, tetapi dengan database SQLite DALAM MEMORI
// dan Google Drive TIRUAN (tests/fake-google.mjs). Tidak ada koneksi ke Cloudflare, D1 sungguhan, atau Google.
// Data demo hilang setiap kali server dihentikan. Jalankan: npm run preview   (Node.js 22.13+; alamat http://localhost:8787)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import worker, {hashPass} from '../public/_worker.js';
import {fakeGoogle, GOOGLE_ENV} from '../tests/fake-google.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const PORT = +process.env.PORT || 8787, HOST = process.env.HOST || '127.0.0.1';
const DEMO = {admin: ['admin', 'preview-admin-123'], guru: ['guru', 'preview-guru-1234']};

// ---- D1 tiruan di atas node:sqlite (pola yang sama dengan test.mjs) ----
const db = new DatabaseSync(':memory:');
for (const m of ['0001_init', '0002_drive_storage', '0003_drive_only', '0004_v6_modules']) db.exec(fs.readFileSync(path.join(root, 'migrations', m + '.sql'), 'utf8'));
const DB = {prepare: q => ({bind: (...a) => ({
  first: async () => db.prepare(q).get(...a) || null,
  all: async () => ({results: db.prepare(q).all(...a)}),
  run: async () => ({meta: {last_row_id: Number(db.prepare(q).run(...a).lastInsertRowid)}})})})};
DB.batch = async a => { db.exec('BEGIN'); try { const o = []; for (const x of a) o.push(await x.run()); db.exec('COMMIT'); return o } catch (e) { db.exec('ROLLBACK'); throw e } };

const drive = fakeGoogle();
globalThis.fetch = drive.fetch;                       // Worker hanya memanggil Google lewat fetch → diarahkan ke Drive tiruan
const env = {DB, MAX_MB: '10', ALLOWED_TYPES: 'pdf,docx,xlsx,jpg,png', ...GOOGLE_ENV,
  ASSETS: {fetch: async req => {                      // pengganti Cloudflare Pages: sajikan folder public/
    let p = decodeURIComponent(new URL(req.url).pathname); if (p === '/' || !p) p = '/index.html';
    const f = path.join(pub, p);
    if (!f.startsWith(pub + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return new Response('Tidak ditemukan', {status: 404});
    const types = {'.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png'};
    return new Response(fs.readFileSync(f), {headers: {'Content-Type': types[path.extname(f)] || 'application/octet-stream'}});
  }}};

// ---- Data demo ----
const pdf = text => {                                 // PDF satu halaman yang valid, agar pratinjau "Lihat" benar-benar tampil
  const s = `BT /F1 20 Tf 60 740 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${s.length} >>\nstream\n${s}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n', off = [];
  o.forEach((b, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n` });
  const x = out.length; out += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + off.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  return out + `trailer\n<< /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
};
const call = async (p, method = 'GET', cookie = '', body) => {
  const form = body instanceof FormData;
  return worker.fetch(new Request('http://preview.local/api/' + p, {method, headers: {Origin: 'http://preview.local', 'X-Smara': '1', Cookie: cookie}, body: form || !body ? body : JSON.stringify(body)}), env);
};
const login = async (u, p) => (await call('login', 'POST', '', {username: u, password: p})).headers.get('Set-Cookie')?.split(';')[0];
async function seed() {
  db.prepare("INSERT INTO users(username,name,pass,role)VALUES(?,?,?,'admin')").run(DEMO.admin[0], 'Admin Demo', await hashPass(DEMO.admin[1]));
  const A = await login(...DEMO.admin);
  await call('users', 'POST', A, {username: DEMO.guru[0], name: 'Guru Demo', password: DEMO.guru[1], spaces: 'masuk,belajar,kurikulum,kesiswaan'});
  for (const n of ['Matematika', 'Bahasa Indonesia', 'Informatika']) db.prepare('INSERT INTO subjects(name)VALUES(?)').run(n);
  for (const [n, p, k] of [['Pegawai Demo Satu', 'Guru Mata Pelajaran', 'guru'], ['Pegawai Demo Dua', 'Guru Mata Pelajaran', 'guru'], ['Pegawai Demo Tiga', 'Staf Tata Usaha', 'tendik']])
    db.prepare('INSERT INTO employees(name,position,kind)VALUES(?,?,?)').run(n, p, k);
  const up = async (cookie, category, title, extra = {}) => {
    const f = new FormData(); Object.entries({category, title, ...extra}).forEach(([k, v]) => f.set(k, v));
    f.set('file', new File([pdf(title)], 'contoh.pdf', {type: 'application/pdf'}));
    const r = await call('docs', 'POST', cookie, f); if (r.status !== 201) throw new Error('Seed gagal: ' + title + ' ' + r.status);
    return (await r.json()).id;
  };
  const pub1 = await up(A, 'berita', 'Contoh Berita Acara Rapat Dewan Guru (DEMO)', {date: '2026-11-03', number: '001/BA/2026'});
  const pub2 = await up(A, 'piagam', 'Contoh Piagam Penghargaan Sekolah (DEMO)', {date: '2026-10-20'});
  await up(A, 'masuk', 'Contoh Surat Undangan Dinas (DEMO)', {date: '2026-11-10', received: '2026-11-11', number: '421/123/DISDIK', party: 'Dinas Pendidikan (contoh)'});
  await up(A, 'keluar', 'Contoh Surat Balasan Kegiatan (DEMO)', {date: '2026-11-12', number: '045/SK/2026', party: 'Instansi Contoh'});
  await up(A, 'rpp', 'Contoh RPP Matematika Kelas X (DEMO)', {date: '2026-07-14', class: 'X', subject_id: 1, employee_id: 1});
  await up(A, 'rpp', 'Contoh RPP Informatika Kelas XI (DEMO)', {date: '2026-07-15', class: 'XI', subject_id: 3, employee_id: 2});
  await up(A, 'ksp', 'Contoh Dokumen KSP (DEMO)', {date: '2026-07-01', tahun: '2026/2027'});
  await up(A, 'ksp', 'Contoh Dokumen KSP (DEMO)', {date: '2025-07-01', tahun: '2025/2026'});
  await up(A, 'kaldik', 'Contoh Kalender Pendidikan Kelas XII (DEMO)', {date: '2026-07-10', class: 'XII', employee_id: 1});
  await up(A, 'cpns', 'Contoh Arsip Kepegawaian (DEMO)', {date: '2026-01-05', employee_id: 1});
  const G = await login(...DEMO.guru);
  await up(G, 'masuk', 'Contoh Kiriman Guru Menunggu Pemeriksaan (DEMO)', {date: '2026-12-01'});
  for (const id of [pub1, pub2]) await call('docs/' + id, 'PATCH', A, {accept: 1}), await call('docs/' + id, 'PATCH', A, {public: true});
}

// ---- Server HTTP: teruskan semua permintaan ke Worker (halaman statis + /api) ----
const server = http.createServer(async (rq, rs) => {
  try {
    const chunks = []; for await (const c of rq) chunks.push(c);
    const body = ['GET', 'HEAD'].includes(rq.method) || !chunks.length ? undefined : Buffer.concat(chunks);
    const res = await worker.fetch(new Request('http://' + (rq.headers.host || 'localhost:' + PORT) + rq.url, {method: rq.method, headers: rq.headers, body}), env);
    const h = {}; res.headers.forEach((v, k) => { h[k] = v });
    const cookies = res.headers.getSetCookie?.() || []; if (cookies.length) h['set-cookie'] = cookies;
    rs.writeHead(res.status, h); rs.end(Buffer.from(await res.arrayBuffer()));
  } catch (e) { rs.writeHead(500, {'Content-Type': 'text/plain'}); rs.end('Galat server preview'); console.error(e) }
});
await seed();
server.listen(PORT, HOST, () => {
  console.log(`\nSMARA Digital Office — V6 PREVIEW LOKAL (bukan produksi; data demo di memori, Drive tiruan)\n  Buka   : http://localhost:${PORT}\n  Admin  : ${DEMO.admin[0]} / ${DEMO.admin[1]}\n  Guru   : ${DEMO.guru[0]} / ${DEMO.guru[1]}\n  Hentikan dengan Ctrl+C. Cookie sesi bertanda Secure: gunakan Chrome/Edge/Firefox pada localhost (Safari menolak).\n`);
});
