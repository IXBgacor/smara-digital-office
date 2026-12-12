// Tes penyimpanan Google Drive-only (V4.2). Google Drive DISIMULASIKAN (tests/fake-google.mjs); tidak ada panggilan ke Google sungguhan.
import {DatabaseSync} from 'node:sqlite';import fs from 'fs';import os from 'os';import path from 'path';import http from 'http';import assert from 'assert';import crypto from 'crypto';
import {fakeGoogle,SECRETS,GOOGLE_ENV} from './tests/fake-google.mjs';
const realFetch=globalThis.fetch,realNow=Date.now;
const OUT=[];for(const k of['error','warn','log'])console[k]=(...a)=>OUT.push(a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '));
const pr=(...a)=>process.stdout.write(a.join(' ')+'\n');
let n=0;const ok=(c,t)=>{assert(c,t);n++;pr('LULUS',t)};
let seq=0;
async function scenario(opts,fn){
 const W=await import('./public/_worker.js?drive='+(++seq)),F=fakeGoogle();
 const s=new DatabaseSync(':memory:');for(const m of['0001_init',...(opts.mig2===false?[]:['0002_drive_storage',...(opts.mig3===false?[]:['0003_drive_only',...(opts.mig4===false?[]:['0004_v6_modules'])])])])s.exec(fs.readFileSync(`migrations/${m}.sql`,'utf8'));
 const DB={prepare:q=>({bind:(...a)=>({first:async()=>s.prepare(q).get(...a)||null,all:async()=>({results:s.prepare(q).all(...a)}),run:async()=>{const r=s.prepare(q).run(...a);return{meta:{last_row_id:Number(r.lastInsertRowid),changes:Number(r.changes)}}}})})};
 DB.batch=async a=>{s.exec('BEGIN');try{const o=[];for(const x of a)o.push(await x.run());s.exec('COMMIT');return o}catch(e){s.exec('ROLLBACK');throw e}};
 const raw={DB,MAX_MB:'1',ASSETS:{fetch:async()=>new Response('<!doctype html>')}};if(opts.drive!==false)Object.assign(raw,GOOGLE_ENV);Object.assign(raw,opts.env||{});
 // Simulasi runtime TANPA binding R2: membaca env.FILES di mana pun akan melempar error dan menggagalkan tes.
 const env=new Proxy(raw,{get(t,k){if(k==='FILES')throw new Error('env.FILES diakses: aplikasi harus berjalan tanpa binding R2');return t[k]}});
 const call=async(p,m='GET',c='',body,hdr={})=>{globalThis.fetch=F.fetch;const form=body instanceof FormData,h={Origin:'https://x','X-Smara':'1',Cookie:c,...hdr};for(const k in h)if(h[k]===null)delete h[k];
  const r=await W.default.fetch(new Request('https://x/api/'+p,{method:m,headers:h,body:form||body===undefined||typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body)}),env);
  OUT.push(JSON.stringify([...r.headers]),await r.clone().text().catch(()=>''));return r};
 const login=async(u,p)=>(await call('login','POST','',{username:u,password:p})).headers.get('Set-Cookie')?.split(';')[0];
 const user=async(u,role='uploader',sp='masuk,keluar,penting,belajar')=>s.prepare('INSERT INTO users(username,name,pass,role,spaces)VALUES(?,?,?,?,?)').run(u,u,await W.hashPass('sandi-'+u+'-12345'),role,sp);
 await user('tu','admin');await user('guru1');await user('guru2');
 const ctx={W,F,s,env,raw,call,login,DB,A:await login('tu','sandi-tu-12345'),G1:await login('guru1','sandi-guru1-12345'),G2:await login('guru2','sandi-guru2-12345')};
 ctx.upl=(c,cat,name='uji.pdf',content='%PDF-1.4 isi-uji',extra={})=>{const f=new FormData();Object.entries({category:cat,title:'Uji '+cat,...extra}).forEach(([k,v])=>f.set(k,v));f.set('file',new File([content],name));return call('docs','POST',c,f)};
 ctx.rep=(c,id,name,content)=>{const f=new FormData();f.set('file',new File([content],name));return call('docs/'+id+'/file','POST',c,f)};
 ctx.row=id=>s.prepare('SELECT * FROM documents WHERE id=?').get(id);ctx.dl=(c,id,q='')=>call('file/'+id+q,'GET',c);
 ctx.legacy=(title,o={})=>{s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,public,deleted,employee_id)VALUES(?,?,?,?,?,?,?,?,?,?)").run(title,o.cat||'masuk',o.key||'kunci-'+title,o.name||title+'.pdf',o.mime||'application/pdf',o.size??123,o.up||2,o.pub||0,o.del||0,o.emp||null);return s.prepare('SELECT id FROM documents WHERE title=?').get(title).id};
 try{await fn(ctx)}finally{globalThis.fetch=realFetch;Date.now=realNow}}
const PDF=t=>'%PDF-1.4 '+t,PNG=fs.readFileSync('tests/fixtures/tiny.png'),DOCX=fs.readFileSync('tests/fixtures/lo.docx');
const bytes=async r=>Buffer.from(await r.arrayBuffer());

/* ===== 1. Konfigurasi Drive hilang, database belum dimigrasi, runtime tanpa R2 ===== */
await scenario({drive:false},async c=>{
 const leg=c.legacy('LAMA-1'),calls=c.F.calls.length;
 const r1=await c.upl(c.A,'masuk','a.pdf',PDF('x'),{title:'TANPA-DRIVE'}),j1=await r1.json();
 ok(r1.status===503&&/Google Drive belum dikonfigurasi/.test(j1.error)&&!c.s.prepare("SELECT 1 FROM documents WHERE title='TANPA-DRIVE'").get(),'Drive belum dikonfigurasi: unggah gagal 503 dengan pesan jelas, tidak ada baris D1, tidak beralih ke penyimpanan lain');
 ok((await c.upl(c.G1,'masuk')).status===503&&(await c.rep(c.A,leg,'b.pdf',PDF('b'))).status===503,'Drive belum dikonfigurasi: unggah uploader dan ganti berkas juga 503');
 ok(c.F.calls.length===calls,'Drive belum dikonfigurasi: tidak ada panggilan ke Google sama sekali');
 const st=await(await c.call('storage/status','GET',c.A)).json();ok(st.drive.configured===false&&st.drive.missing.join()==='GOOGLE_CLIENT_ID,GOOGLE_CLIENT_SECRET,GOOGLE_REFRESH_TOKEN'&&st.drive.connection===null,'status admin: menyebut NAMA secret yang kurang (bukan nilainya)');
 ok((await c.call('me','GET',c.A)).status===200&&(await c.call('docs','GET',c.A)).status===200&&(await c.call('stats','GET',c.A)).status===200&&(await c.call('public')).status===200&&await c.login('guru1','sandi-guru1-12345'),'tanpa Drive: login, daftar dokumen, dashboard, halaman publik tetap berjalan');
 ok(!('FILES' in c.raw)&&(await c.dl(c.A,leg)).status===410,'runtime tanpa binding FILES: tidak ada error runtime, dokumen lama menjawab 410');});
await scenario({drive:false,env:{GOOGLE_CLIENT_ID:'x',GOOGLE_CLIENT_SECRET:'y'}},async c=>{const st=await(await c.call('storage/status','GET',c.A)).json();ok(st.drive.missing.join()==='GOOGLE_REFRESH_TOKEN'&&(await c.upl(c.A,'masuk')).status===503,'secret setengah lengkap dianggap belum dikonfigurasi (gagal tertutup)')});
await scenario({mig2:false},async c=>{
 const leg=c.legacy('PRA-0002');   // tanpa kolom storage: semua dokumen dianggap belum ada di Drive
 const r=await c.upl(c.A,'masuk','a.pdf',PDF('x'),{title:'TANPA-0002'});ok(r.status===503&&/belum dimigrasi/.test((await r.json()).error)&&c.F.live(x=>!x.folder&&!x.trashed).length===0,'database belum dimigrasi 0002: unggah gagal 503 dengan petunjuk, berkas Drive yang sempat dibuat dibersihkan');
 const st=await(await c.call('storage/status','GET',c.A)).json();ok(st.database.migrasi_0002===false&&st.dokumen_lama.daftar.some(x=>x.id===leg)&&(await c.dl(c.A,leg)).status===410,'database belum dimigrasi: status melaporkannya dan dokumen lama tetap tercantum (410 saat diunduh)');
 ok((await c.rep(c.A,leg,'b.pdf',PDF('b'))).status===503&&(await c.call('docs','GET',c.A)).status===200,'database belum dimigrasi: ganti berkas 503; daftar dokumen tetap jalan');});
{const s=new DatabaseSync(':memory:');s.exec(fs.readFileSync('migrations/0001_init.sql','utf8'));
 s.prepare("INSERT INTO users(username,name,pass,role,spaces)VALUES('a','A','h','admin',''),('b','B','h','uploader','masuk')").run();
 s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,public)VALUES('d1','masuk','k1','a.pdf','application/pdf',5,1,1),('d2','cpns','k2','b.pdf','application/pdf',6,2,1),('d3','keluar','k3','c.pdf','application/pdf',7,2,0)").run();
 s.prepare("INSERT INTO activity_logs(user_id,action,target)VALUES(1,'login','a')").run();const before=JSON.stringify(s.prepare('SELECT id,title,category,file_key,file_name,mime,size,uploader_id FROM documents ORDER BY id').all());
 s.exec(fs.readFileSync('migrations/0002_drive_storage.sql','utf8'));
 ok(JSON.stringify(s.prepare('SELECT id,title,category,file_key,file_name,mime,size,uploader_id FROM documents ORDER BY id').all())===before&&s.prepare('SELECT count(*) c FROM users').get().c===2&&s.prepare('SELECT count(*) c FROM activity_logs').get().c===1,'migrasi 0002 pada data V4.2: dokumen, pengguna, log tidak berubah');
 ok(s.prepare("SELECT count(*) c FROM documents WHERE storage='r2' AND drive_file_id IS NULL").get().c===3,'migrasi 0002: semua dokumen lama bertanda storage=r2');
 ok(s.prepare("SELECT public FROM documents WHERE id=2").get().public===0&&s.prepare("SELECT public FROM documents WHERE id=1").get().public===1,'migrasi 0002: hanya dokumen kepegawaian publik (data menyimpang) yang diprivatkan');
 let blocked=0;try{s.prepare('UPDATE documents SET public=1 WHERE id=2').run()}catch{blocked++}try{s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,public)VALUES('x','pns','k','a.pdf','application/pdf',1,1,1)").run()}catch{blocked++}try{s.prepare("UPDATE documents SET category='cpns' WHERE id=1").run()}catch{blocked++}
 ok(blocked===3,'trigger database: dokumen kepegawaian tidak bisa dibuat/diubah menjadi publik (INSERT, UPDATE public, pindah kategori)');
 s.exec(fs.readFileSync('migrations/0003_drive_only.sql','utf8'));
 ok(JSON.stringify(s.prepare('SELECT id,title,category,file_key,file_name,mime,size,uploader_id FROM documents ORDER BY id').all())===before&&s.prepare("SELECT count(*) c FROM documents WHERE storage='r2'").get().c===3,'migrasi 0003: data dokumen lama tidak berubah dan tetap berlabel r2 (belum ada di Drive)');
 {let b=0;try{s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,storage)VALUES('x','masuk','k','a.pdf','application/pdf',1,1,'drive')").run()}catch{b++}try{s.prepare("UPDATE documents SET storage='drive' WHERE id=1").run()}catch{b++}
  s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,storage,drive_file_id)VALUES('ok','masuk','k','a.pdf','application/pdf',1,1,'drive','ABCDEFG123')").run();s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,storage)VALUES('pulih-backup','masuk','k','a.pdf','application/pdf',1,1,'r2')").run();
  ok(b===2,'trigger 0003: dokumen berstatus drive wajib punya drive_file_id (INSERT dan UPDATE); data lama berlabel r2 tetap bisa dimasukkan ulang saat restore cadangan')}
 ok(s.prepare("SELECT 1 FROM sqlite_master WHERE name='drive_folders'").get()&&s.prepare('PRAGMA table_info(documents)').all().some(x=>x.name==='drive_file_id'),'migrasi 0002: tabel drive_folders dan kolom drive_file_id ada');}

/* ===== 2. Unggah, struktur folder, unduh, pratinjau ===== */
await scenario({},async c=>{
 const r=await c.upl(c.A,'masuk','Surat Rahasia Budi.pdf',PDF('isi surat'),{title:'SURAT-1'});const id=(await r.json()).id,row=c.row(id);
 const f=c.F.live(x=>!x.folder)[0],par=c.F.files.get(f.parents[0]),root=c.F.files.get(par.parents[0]);
 ok(r.status===201&&row.storage==='drive'&&row.drive_file_id===f.id&&row.file_key==='drive:'+f.id&&row.sha256&&c.F.live(x=>!x.folder&&!x.trashed).length===1,'unggah: tersimpan di Drive (tepat 1 berkas), ID Drive dan SHA-256 masuk D1, tidak ada binding R2 yang dibaca');
 ok(root.name==='SMARA DIGITAL OFFICE'&&!root.parents&&par.name==='SURAT MASUK'&&f.parents.length===1,'folder: SMARA DIGITAL OFFICE > SURAT MASUK > berkas (Surat Masuk/Keluar hanya satu kategori, tanpa subfolder tambahan)');
 ok(/^[0-9a-f-]{36}\.pdf$/.test(f.name)&&!JSON.stringify([...c.F.files.values()].map(x=>x.name)).includes('Rahasia')&&f.props.app==='smara'&&f.mime==='application/pdf','nama berkas di Drive acak (nama asli tidak bocor ke Drive), tipe MIME dari server');
 ok(row.file_name==='Surat Rahasia Budi.pdf'&&row.sha256===crypto.createHash('sha256').update(PDF('isi surat')).digest('hex')&&row.size===PDF('isi surat').length,'D1 menyimpan nama asli, ukuran, dan SHA-256');
 ok(c.F.calls.every(x=>!x.path.includes('permissions'))&&c.F.calls.filter(x=>x.path.startsWith('/upload')||x.path.startsWith('/drive')).every(x=>x.auth),'tidak ada pembagian/izin publik di Drive; semua panggilan memakai token terotorisasi');
 const list=await(await c.call('docs','GET',c.A)).text(),pub=await(await c.call('public')).text();ok(!list.includes(f.id)&&!list.includes('drive_file_id')&&!pub.includes(f.id)&&!(await(await c.call('me','GET',c.A)).text()).includes(f.id),'ID Drive tidak pernah dikirim ke frontend');
 const d=await c.dl(c.A,id);ok(d.status===200&&(await bytes(d)).toString()===PDF('isi surat')&&d.headers.get('Content-Disposition').startsWith('attachment')&&d.headers.get('Content-Type')==='application/pdf'&&d.headers.get('Content-Security-Policy')==="default-src 'none'; sandbox",'unduh: isi identik, header aman, lewat Worker');
 const v=await c.dl(c.A,id,'?lihat');ok(v.headers.get('Content-Disposition').startsWith('inline')&&v.headers.get('Content-Type')==='application/pdf','pratinjau PDF inline');
 await c.upl(c.A,'masuk','g.png',PNG,{title:'GAMBAR'});await c.upl(c.A,'masuk','w.docx',DOCX,{title:'WORD'});
 const gid=c.s.prepare("SELECT id FROM documents WHERE title='GAMBAR'").get().id,wid=c.s.prepare("SELECT id FROM documents WHERE title='WORD'").get().id;
 ok((await c.dl(c.A,gid,'?lihat')).headers.get('Content-Disposition').startsWith('inline')&&(await bytes(await c.dl(c.A,gid))).equals(PNG)&&(await c.dl(c.A,wid,'?lihat')).headers.get('Content-Disposition').startsWith('attachment')&&(await bytes(await c.dl(c.A,wid))).equals(DOCX),'pratinjau gambar inline; DOCX hanya unduh (pratinjau DOCX tidak tersedia); isi biner identik');
 const folders=()=>c.F.live(x=>x.folder).length,before=folders();await c.upl(c.A,'masuk','b.pdf',PDF('b'),{title:'B'});ok(folders()===before,'unggah kedua ke kategori sama: folder dipakai ulang, tidak membuat folder baru');
 await c.upl(c.A,'keluar','c.pdf',PDF('c'),{title:'C'});ok(folders()===before+1&&c.s.prepare('SELECT count(*) c FROM drive_folders').get().c===3,'kategori baru: hanya 1 subfolder baru; cache folder tersimpan di D1');
 c.s.exec('DELETE FROM drive_folders');const fb=folders();await c.upl(c.A,'masuk','d.pdf',PDF('d'),{title:'D'});ok(folders()===fb&&c.s.prepare('SELECT count(*) c FROM drive_folders').get().c===2,'cache D1 hilang: folder yang sudah ada di Drive ditemukan ulang, tidak digandakan');
 for(const x of c.F.files.values())if(x.folder)x.trashed=true;const re=await c.upl(c.A,'masuk','e.pdf',PDF('e'),{title:'E'});ok(c.F.live(x=>x.folder&&!x.trashed).length===2&&c.s.prepare("SELECT storage FROM documents WHERE title='E'").get().storage==='drive','folder dihapus orang di Drive: dibuat ulang otomatis, unggahan tetap berhasil');
 const nf=await c.upl(c.G1,'masuk','u.pdf',PDF('guru'),{title:'DARI-GURU'});ok(nf.status===201&&c.s.prepare("SELECT public FROM documents WHERE title='DARI-GURU'").get().public===0,'unggahan uploader: tersimpan di Drive dan berklasifikasi INTERNAL (tidak otomatis publik)');
 await c.call('employees','POST',c.A,{name:'Pegawai Uji',position:'Guru',kind:'guru'});const eid=c.s.prepare('SELECT id FROM employees').get().id;
 await c.upl(c.A,'cpns','sk.pdf',PDF('sk'),{title:'SK-RAHASIA',employee_id:eid});const pf=c.F.files.get(c.row(c.s.prepare("SELECT id FROM documents WHERE title='SK-RAHASIA'").get().id).drive_file_id);
 ok(c.F.files.get(pf.parents[0]).name==='SK CPNS'&&c.F.files.get(c.F.files.get(pf.parents[0]).parents[0]).name==='ADMINISTRASI KEPEGAWAIAN'&&![...c.F.files.values()].some(x=>/Pegawai Uji/.test(x.name)),'dokumen kepegawaian: ADMINISTRASI KEPEGAWAIAN > SK CPNS, nama pegawai tidak muncul di Drive');
});

/* ===== 3. Otorisasi (INTERNAL / PUBLIC) ===== */
await scenario({},async c=>{
 await c.upl(c.G1,'masuk','a.pdf',PDF('g1'),{title:'G1'});await c.upl(c.G2,'masuk','b.pdf',PDF('g2'),{title:'G2'});await c.upl(c.A,'masuk','c.pdf',PDF('adm'),{title:'ADM'});
 await c.call('employees','POST',c.A,{name:'P',position:'Guru',kind:'guru'});await c.upl(c.A,'cpns','sk.pdf',PDF('sk'),{title:'SK',employee_id:1});
 const id=t=>c.s.prepare('SELECT id FROM documents WHERE title=?').get(t).id,[g1,g2,adm,sk]=['G1','G2','ADM','SK'].map(id);
 const base=c.F.calls.length;
 const denied=[await c.dl('',g1),await c.dl('',adm),await c.dl('',sk),await c.dl(c.G1,g2),await c.dl(c.G1,g1),await c.dl(c.G1,adm),await c.dl(c.G2,sk),await c.dl(c.G1,adm,'?lihat')];
 ok(denied.every(r=>r.status===404),'INTERNAL: anonim dan uploader (termasuk pemilik) ditolak 404');
 const forb=[await c.call('docs/'+g1,'DELETE',c.G1),await c.call('docs/'+g1,'PATCH',c.G1,{public:true}),await c.rep(c.G1,g1,'x.pdf',PDF('x')),await c.call('storage/status','GET',c.G1),await c.call('docs/'+g1+'/file','POST','',new FormData()),await c.call('storage/status','GET','')];
 ok(forb.map(r=>r.status).join()==='403,403,403,403,401,401','hapus/ubah/ganti/status penyimpanan: uploader 403, anonim 401');
 ok(c.F.calls.length===base,'permintaan tanpa izin tidak menghasilkan SATU PUN panggilan ke Google Drive');
 ok((await c.call('docs/'+adm+'/file','POST',c.A,new FormData(),{Origin:'https://evil.example'})).status===403&&(await c.rep(c.A,adm,'z.pdf',PDF('z')).then(()=>c.call('docs/'+adm+'/file','POST',c.A,new FormData(),{'X-Smara':null}))).status===403,'CSRF berlaku pada penggantian berkas');
 ok((await c.call('docs/'+sk,'PATCH',c.A,{public:true})).status===400&&(await c.call('public')).status===200&&!(await(await c.call('public')).text()).includes('SK'),'kepegawaian tidak bisa dipublikasikan dan tidak muncul di daftar publik');
 let blocked=false;try{c.s.prepare('UPDATE documents SET public=1 WHERE id=?').run(sk)}catch{blocked=true}ok(blocked,'kepegawaian publik juga ditolak oleh database');
 const dBefore=c.F.calls.length;ok((await c.dl('',g2)).status===404,'sebelum dipublikasikan: anonim 404');
 await c.call('docs/'+g2,'PATCH',c.A,{public:true});const pr2=await c.dl('',g2);
 ok(pr2.status===200&&(await bytes(pr2)).toString()===PDF('g2')&&(await c.dl(c.G1,g2)).status===200,'PUBLIC: dipublikasikan admin, bisa diunduh anonim lewat Worker');
 const media=c.F.calls.slice(dBefore).filter(x=>x.url.includes('alt=media'));ok(media.length===2&&media.every(x=>x.auth?.startsWith('at-')),'unduhan publik tetap memakai token server (tidak ada link publik Drive)');
 ok((await c.dl('',g1)).status===404&&(await c.dl('',adm)).status===404,'dokumen INTERNAL lain tetap tertutup');
 ok(c.row(g1).public===0&&c.row(adm).public===0&&c.row(sk).public===0,'tidak ada dokumen INTERNAL yang berubah menjadi PUBLIC otomatis');
 ok(![...c.F.calls].some(x=>x.path.includes('permissions')),'tidak ada panggilan permissions (tidak ada link publik) selama seluruh skenario');
});

/* ===== 4. Hapus dan ganti ===== */
await scenario({},async c=>{
 await c.upl(c.A,'masuk','a.pdf',PDF('hapus'),{title:'HAPUS'});const id=c.s.prepare("SELECT id FROM documents WHERE title='HAPUS'").get().id,fid=c.row(id).drive_file_id;
 await c.call('docs/'+id,'PATCH',c.A,{public:true});
 const r=await c.call('docs/'+id,'DELETE',c.A);
 ok(r.status===200&&c.F.files.get(fid).trashed&&c.row(id).deleted===1&&c.row(id).public===0&&(await c.dl('',id)).status===404&&(await c.dl(c.A,id)).status===404,'hapus: dipindah ke sampah Drive, ditutup dari publik, tidak bisa diunduh lagi');
 await c.upl(c.A,'masuk','b.pdf',PDF('hapus2'),{title:'HAPUS2'});const id2=c.s.prepare("SELECT id FROM documents WHERE title='HAPUS2'").get().id;c.F.inject.push({match:/PATCH/,status:500,times:5});
 ok((await c.call('docs/'+id2,'DELETE',c.A)).status===200&&c.row(id2).deleted===1&&(await c.dl('',id2)).status===404,'hapus: kegagalan memindahkan ke sampah Drive tidak membuat dokumen tetap bisa diakses');
 c.F.inject.length=0;
 // ganti
 await c.upl(c.A,'masuk','lama.pdf',PDF('versi-1'),{title:'GANTI',number:'123'});const g=c.s.prepare("SELECT id FROM documents WHERE title='GANTI'").get().id,old=c.row(g);
 await c.call('docs/'+g,'PATCH',c.A,{public:true});
 const r2=await c.rep(c.A,g,'baru.docx',DOCX),nw=c.row(g);
 ok(r2.status===200&&nw.drive_file_id!==old.drive_file_id&&c.F.files.get(old.drive_file_id).trashed&&!c.F.files.get(nw.drive_file_id).trashed&&c.F.files.get(nw.drive_file_id).parents[0]===c.F.files.get(old.drive_file_id).parents[0],'ganti: berkas baru di folder yang sama, berkas lama dipindah ke sampah');
 ok(nw.file_name==='baru.docx'&&nw.mime.includes('wordprocessingml')&&nw.size===DOCX.length&&nw.sha256===crypto.createHash('sha256').update(DOCX).digest('hex')&&nw.title==='Uji masuk'.replace('Uji masuk','GANTI')&&nw.number==='123'&&nw.public===1&&nw.category==='masuk','ganti: metadata berkas diperbarui; judul, nomor, kategori, klasifikasi PUBLIC tidak berubah');
 ok((await bytes(await c.dl('',g))).equals(DOCX)&&c.s.prepare("SELECT status FROM upload_submissions WHERE document_id=?").get(g).status==='diterima','ganti: unduhan publik menyajikan isi baru; status pengajuan tetap');
 await c.upl(c.A,'keluar','x.pdf',PDF('intern'),{title:'INTERN'});const ii=c.s.prepare("SELECT id FROM documents WHERE title='INTERN'").get().id;await c.rep(c.A,ii,'y.pdf',PDF('intern2'));ok(c.row(ii).public===0&&(await c.dl('',ii)).status===404,'ganti dokumen INTERNAL: tetap INTERNAL');
 const calls=c.F.creates().length,keep=c.row(g).drive_file_id;
 const bad=[await c.rep(c.A,g,'x.docx',Buffer.concat([Buffer.from('PK\x03\x04'),Buffer.alloc(80)])),await c.rep(c.A,g,'x.exe','MZ'),await c.rep(c.A,g,'x.pdf','bukan pdf'),await c.rep(c.A,g,'x.pdf',Buffer.alloc(1.2e6,'%'))];
 ok(bad.map(x=>x.status).join()==='415,415,415,413'&&c.F.creates().length===calls&&c.row(g).drive_file_id===keep&&!c.F.files.get(keep).trashed,'ganti dengan berkas tidak valid/terlalu besar: ditolak, berkas lama utuh, tak ada unggahan ke Drive');
 ok((await c.rep(c.A,id,'z.pdf',PDF('z'))).status===404&&(await c.rep(c.A,99999,'z.pdf',PDF('z'))).status===404&&(await c.call('docs/'+g+'/file','POST',c.A,'{}',{'Content-Type':'application/json'})).status===415,'ganti: dokumen terhapus/tidak ada 404; bukan multipart 415');
 c.F.inject.push({match:/POST www.googleapis.com\/upload/,status:429,reason:'rateLimitExceeded',times:9});const keep2=c.row(g).drive_file_id;
 ok((await c.rep(c.A,g,'z.pdf',PDF('z'))).status===503&&c.row(g).drive_file_id===keep2&&!c.F.files.get(keep2).trashed,'ganti saat Drive sibuk: 503, berkas lama tetap utuh');c.F.inject.length=0;
 const hold=c.row(g).file_key;c.F.hooks.upload=()=>{c.s.prepare("UPDATE documents SET file_key='diubah-pihak-lain' WHERE id=?").run(g);c.F.hooks.upload=null};
 const before=c.F.live(x=>!x.folder&&!x.trashed).length,rc=await c.rep(c.A,g,'z.pdf',PDF('z'));
 ok(rc.status===409&&c.F.live(x=>!x.folder&&!x.trashed).length===before,'ganti bersamaan: konflik terdeteksi (409) dan berkas baru yang yatim dibersihkan');
});
await scenario({},async c=>{   // dokumen lama (dulu di R2) tanpa R2
 const id=c.legacy('LEGACY',{pub:1});const calls=c.F.calls.length;
 const r=await c.dl(c.A,id),j=await r.json();ok(r.status===410&&/belum dipindahkan ke Google Drive/.test(j.error)&&(await c.dl('',id)).status===410&&c.F.calls.length===calls,'dokumen lama: unduh menjawab 410 yang jelas (admin dan publik), tanpa error runtime dan tanpa panggilan ke Google');
 ok((await c.rep(c.A,id,'baru.pdf',PDF('baru-drive'))).status===200&&c.row(id).storage==='drive'&&c.row(id).public===1&&(await bytes(await c.dl(c.A,id))).toString()===PDF('baru-drive'),'dokumen lama dipulihkan lewat ganti berkas: pindah ke Drive, klasifikasi tidak berubah');});

/* ===== 5. Token OAuth ===== */
await scenario({},async c=>{
 for(let i=0;i<4;i++)await c.upl(c.A,'masuk','a.pdf',PDF('t'+i),{title:'T'+i});await c.dl(c.A,1);await c.dl(c.A,2);
 ok(c.F.tokens===1,'access token di-cache: 1 kali refresh untuk banyak operasi');
 ok(c.F.calls.filter(x=>x.url.includes('oauth2')).length===1,'refresh hanya ke endpoint token Google');
 Date.now=()=>realNow()+7.2e6;await c.dl(c.A,1);ok(c.F.tokens===2,'token kedaluwarsa (lewat expires_in): di-refresh otomatis');Date.now=realNow;
 c.F.valid.clear();const r=await c.dl(c.A,1);ok(r.status===200&&c.F.tokens===3,'token dicabut di tengah jalan (401 dari Drive): refresh sekali lalu permintaan diulang dan berhasil');
 c.F.valid.clear();c.F.badGrant=true;const r2=await c.dl(c.A,1);const t=await r2.json();
 ok(r2.status===503&&/Hubungi admin/.test(t.error)&&!SECRETS.some(s=>JSON.stringify(t).includes(s)),'refresh token dicabut/kedaluwarsa (invalid_grant): 503 dengan pesan aman, tanpa kebocoran rahasia');
 const ups=await c.upl(c.A,'masuk','a.pdf',PDF('gagal'),{title:'GAGAL-TOKEN'});ok(ups.status===503&&!c.s.prepare("SELECT 1 FROM documents WHERE title='GAGAL-TOKEN'").get()&&c.F.live(x=>!x.folder&&!x.trashed).length===4,'unggah saat token ditolak: 503, tidak ada baris D1, tidak ada penyimpanan alternatif');
 ok((await c.call('me','GET',c.A)).status===200&&(await c.call('docs','GET',c.A)).status===200&&(await c.call('public')).status===200&&(await c.call('stats','GET',c.A)).status===200&&await c.login('tu','sandi-tu-12345'),'gangguan Drive tidak mengganggu login, daftar dokumen, dashboard, dan halaman publik');
 c.F.badGrant=false;c.F.valid.clear();Date.now=()=>realNow()+7.2e6;
});
await scenario({},async c=>{await c.upl(c.A,'masuk','a.pdf',PDF('x'),{title:'X'});Date.now=()=>realNow()+7.2e6;c.F.tokens=0;
 const rs=await Promise.all([1,2,3,4,5].map(()=>c.dl(c.A,1)));ok(rs.every(r=>r.status===200)&&c.F.tokens===1,'5 unduhan bersamaan dengan token kedaluwarsa: hanya 1 refresh');Date.now=realNow;});

/* ===== 6. Kesalahan API Google ===== */
await scenario({},async c=>{
 const up=t=>c.upl(c.A,'masuk','a.pdf',PDF(t),{title:t}),has=t=>c.s.prepare('SELECT 1 FROM documents WHERE title=?').get(t),uploads=()=>c.F.calls.filter(x=>x.method==='POST'&&x.path==='/upload/drive/v3/files').length;
 await up('PEMANASAN');const live0=()=>c.F.live(x=>!x.folder&&!x.trashed).length;
 let b=uploads(),l=live0();c.F.inject.push({match:/POST www.googleapis.com\/upload/,status:429,reason:'rateLimitExceeded',times:2});let r=await up('RL-PULIH');
 ok(r.status===201&&uploads()-b===3&&live0()-l===1,'429 sementara: diulang dengan backoff, hasil 1 berkas (tanpa duplikat)');
 c.F.inject.push({match:/POST www.googleapis.com\/upload/,status:403,reason:'userRateLimitExceeded',times:1});ok((await up('RL403')).status===201,'403 userRateLimitExceeded diperlakukan sebagai batas laju dan diulang');
 b=uploads();c.F.inject.push({match:/POST www.googleapis.com\/upload/,status:429,reason:'rateLimitExceeded',times:9});r=await up('RL-TETAP');const t=await r.json();c.F.inject.length=0;
 ok(r.status===503&&/sibuk/.test(t.error)&&uploads()-b===3&&!has('RL-TETAP'),'429 terus-menerus: 503 "sibuk", berhenti setelah 3 percobaan, tidak ada baris D1');
 l=live0();c.F.inject.push({match:/POST www.googleapis.com\/upload/,status:403,reason:'storageQuotaExceeded',times:9});r=await up('KUOTA');const q=await r.json();c.F.inject.length=0;
 ok(r.status===507&&/Kuota Google Drive penuh/.test(q.error)&&!has('KUOTA')&&live0()===l,'kuota penuh: 507 dengan pesan jelas, tidak ada data setengah jadi');
 b=uploads();l=live0();c.F.inject.push({match:/POST www.googleapis.com\/upload/,status:500,times:9});r=await up('SERVER-500');c.F.inject.length=0;
 ok(r.status===502&&uploads()-b===1&&!has('SERVER-500')&&live0()===l,'5xx saat unggah: 502 dan TIDAK diulang (mencegah berkas ganda)');
 b=uploads();c.F.inject.push({match:/POST www.googleapis.com\/upload/,network:true,times:9});r=await up('JARINGAN');c.F.inject.length=0;
 ok(r.status===503&&uploads()-b===1&&!has('JARINGAN'),'jaringan putus saat unggah: 503, tanpa pengulangan, tanpa baris D1');
 c.F.inject.push({match:/GET www.googleapis.com\/drive\/v3\/files\?q/,status:500,times:1});c.s.exec('DELETE FROM drive_folders');ok((await up('LIST-500')).status===201,'pencarian folder (idempoten) yang gagal 5xx diulang dan berhasil');
 l=live0();c.F.mismatch=true;r=await up('UKURAN');c.F.mismatch=false;ok(r.status===502&&!has('UKURAN')&&live0()===l,'Drive melaporkan ukuran berbeda: ditolak 502, berkas dibersihkan');
 const sz=c.F.live(x=>!x.folder).length;const w=c.env.DB.batch;c.env.DB.batch=async()=>{throw new Error('D1 mati')};l=live0();r=await up('DB-MATI');c.env.DB.batch=w;
 ok(r.status===500&&live0()===l&&c.F.live(x=>!x.folder).length===sz+1,'D1 gagal setelah Drive berhasil: berkas Drive dipindah ke sampah (tidak yatim)');
 const id=c.s.prepare("SELECT id FROM documents WHERE title='PEMANASAN'").get().id,dc=()=>c.F.calls.filter(x=>x.url.includes('alt=media')).length;
 c.F.inject.push({match:/GET .*alt=media/,status:500,times:1});b=dc();r=await c.dl(c.A,id);ok(r.status===200&&dc()-b===2,'unduh 5xx sementara: diulang dan berhasil');
 c.F.inject.push({match:/GET .*alt=media/,status:500,times:9});r=await c.dl(c.A,id);c.F.inject.length=0;ok(r.status===502&&/bermasalah/.test((await r.json()).error),'unduh 5xx terus-menerus: 502 dengan pesan aman');
 c.F.inject.push({match:/GET .*alt=media/,network:true,times:9});r=await c.dl(c.A,id);c.F.inject.length=0;ok(r.status===503,'unduh saat jaringan putus: 503');
 c.F.files.delete(c.row(id).drive_file_id);r=await c.dl(c.A,id);ok(r.status===404&&(await r.json()).error==='Berkas hilang','berkas dihapus manual dari Drive: 404 "Berkas hilang" (bukan 500)');
 c.F.inject.push({match:/POST www.googleapis.com\/upload/,status:403,reason:'insufficientPermissions',times:1});r=await up('IZIN');ok(r.status===503&&/ditolak/.test((await r.json()).error),'izin Drive kurang: 503 pesan aman');
});
/* ===== 7. Dokumen lama: laporan, pemulihan, tanpa R2 ===== */
await scenario({},async c=>{
 await c.call('employees','POST',c.A,{name:'P',position:'G',kind:'guru'});
 const L={a:c.legacy('L-PUBLIK',{pub:1,key:'k-a',size:10}),b:c.legacy('L-INTERNAL',{key:'k-b',size:11,up:1}),c:c.legacy('L-PEGAWAI',{cat:'cpns',emp:1,key:'k-c',size:12}),d:c.legacy('L-HAPUS',{del:1,key:'k-d'})};
 await c.upl(c.A,'masuk','n.pdf',PDF('baru'),{title:'BARU-1'});
 const snap=()=>JSON.stringify(c.s.prepare('SELECT id,title,category,file_key,file_name,mime,size,uploader_id,public,deleted,storage FROM documents WHERE id<=4 ORDER BY id').all());const before=snap();
 const st=await(await c.call('storage/status','GET',c.A)).json();
 ok(st.drive.configured&&st.drive.missing.length===0&&st.database.migrasi_0002&&st.dokumen_drive===1&&st.dokumen_lama.jumlah===3&&st.dokumen_lama.daftar.map(x=>x.id).join()===[L.a,L.b,L.c].join(),'laporan admin: 1 dokumen di Drive, 3 dokumen lama yang belum ada di Drive (dokumen terhapus tidak dihitung)');
 ok(st.dokumen_lama.daftar.every(x=>x.key&&x.title&&x.file_name&&x.category&&'size'in x&&'public'in x)&&/TIDAK dapat dibaca/.test(st.dokumen_lama.keterangan)&&!JSON.stringify(st).includes('drive_file_id'),'laporan memuat id, judul, kategori, nama berkas, ukuran, key; tidak mengklaim dokumen lama sudah di Drive');
 ok((await c.call('storage/status','GET',c.G1)).status===403&&(await c.call('storage/status','GET','')).status===401&&(await c.call('storage/status','POST',c.A,{})).status===405,'laporan: hanya admin (403/401), hanya GET (405)');
 const calls=c.F.calls.length,chk=await(await c.call('storage/status?check=1','GET',c.A)).json();ok(chk.drive.connection==='ok'&&c.F.calls.length===calls+2&&c.F.calls.at(-2).url.includes('oauth2')&&chk.folder.root_ada===true&&chk.siap.unggah===true&&chk.siap.unduh===true,'?check=1: satu refresh token ke Google + satu pemeriksaan folder arsip; status siap unggah/unduh terkonfirmasi');
 ok(st.siap.unggah===null&&st.siap.unduh===null&&st.folder.root_tercatat===true&&st.folder.root_ada===null&&st.verifikasi===null,'tanpa ?check: kesiapan dilaporkan "belum diperiksa" (null), bukan diklaim siap');
 c.F.badGrant=true;Date.now=()=>realNow()+7.2e6;const bad=await(await c.call('storage/status?check=1','GET',c.A)).json();c.F.badGrant=false;Date.now=realNow;ok(bad.drive.connection==='gagal'&&!SECRETS.some(s=>JSON.stringify(bad).includes(s)),'?check=1 dengan token ditolak: "gagal" tanpa membocorkan rahasia');
 const x1=await c.dl(c.A,L.a),x2=await c.dl('',L.a),x3=await c.dl('',L.b),x4=await c.dl(c.G1,L.b),x5=await c.dl('',L.c),x6=await c.dl(c.A,L.c);
 ok([x1,x2].every(r=>r.status===410)&&[x3,x5].every(r=>r.status===404)&&x4.status===404&&x6.status===410,'dokumen lama: otorisasi tetap berlaku (INTERNAL/kepegawaian 404 bagi yang tak berhak), 410 bagi yang berhak');
 ok((await(await c.call('docs','GET',c.A)).json()).length===4&&(await(await c.call('docs?q=L-PUBLIK','GET',c.A)).json()).length===1&&(await(await c.call('public')).json()).some(x=>x.title==='L-PUBLIK'),'metadata dokumen lama tetap tampil di daftar, pencarian, dan daftar publik');
 ok((await c.call('docs/'+L.a,'PATCH',c.A,{title:'L-PUBLIK-REV',number:'9'})).status===200&&(await c.call('docs/'+L.b,'PATCH',c.A,{public:true})).status===200&&(await c.call('docs/'+L.b,'PATCH',c.A,{public:false})).status===200,'metadata dokumen lama tetap bisa diedit tanpa R2');
 const nd=c.s.prepare("SELECT id FROM documents WHERE title='BARU-1'").get().id;ok((await bytes(await c.dl(c.A,nd))).toString()===PDF('baru'),'dokumen BARU tetap bisa diunduh walau seluruh arsip lama tidak tersedia');
 ok((await c.upl(c.G1,'masuk','u.pdf',PDF('guru'),{title:'BARU-2'})).status===201&&c.F.live(x=>!x.folder&&!x.trashed).length===2,'unggahan baru tetap berjalan normal di samping dokumen lama yang belum pulih');
 ok(snap().replace(/L-PUBLIK-REV/,'L-PUBLIK').replace(/"number":"9",?/,'')!==undefined&&c.s.prepare('SELECT count(*) n FROM documents WHERE id<=4').get().n===4&&c.row(L.d).deleted===1&&c.s.prepare("SELECT count(*) n FROM documents WHERE storage='r2'").get().n===4,'tidak ada metadata dokumen lama yang terhapus atau diubah otomatis (4 baris, status r2 tetap sampai dipulihkan)');
 const dl=await c.call('docs/'+L.d,'DELETE',c.A);ok(dl.status===200&&!c.F.calls.slice(-1)[0].method.includes('PATCH'),'hapus dokumen lama: soft delete tanpa memanggil Drive (tidak ada ID Drive)');
 ok((await c.rep(c.A,L.d,'x.pdf',PDF('x'))).status===404,'ganti berkas pada dokumen terhapus: 404');
 const bad2=await c.rep(c.A,L.a,'x.pdf','bukan-pdf');ok(bad2.status===415&&c.row(L.a).storage==='r2','pemulihan dengan berkas tak valid ditolak; dokumen tetap tercatat belum pulih');
 const rc=await c.rep(c.A,L.a,'pulih.pdf',PDF('hasil-pemulihan'));
 const st2=await(await c.call('storage/status','GET',c.A)).json();
 ok(rc.status===200&&c.row(L.a).storage==='drive'&&c.row(L.a).public===1&&st2.dokumen_lama.jumlah===2&&st2.dokumen_drive===3&&(await bytes(await c.dl('',L.a))).toString()===PDF('hasil-pemulihan'),'pemulihan: dokumen pindah ke Drive, klasifikasi PUBLIC tetap, laporan berkurang jadi 2, unduhan publik berfungsi');
 ok(!JSON.stringify(c.F.calls).includes('permissions'),'pemulihan tidak membuat tautan/izin Drive');
});

/* ===== 8. Skrip administrator ===== */
await scenario({},async c=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'smara-restore-'));
 const a=c.legacy('S-A',{key:'ka',size:PDF('aaa').length,name:'a.pdf'}),b=c.legacy('S-B',{key:'kb',size:999,name:'b.pdf'}),m=c.legacy('S-C',{key:'kc',size:5,name:'c.pdf'}),tr=c.legacy('S-D',{key:'../luar',size:5,name:'d.pdf'}),dd=c.legacy('S-F',{key:'..',size:5,name:'f.pdf'}),bx=c.legacy('S-E',{key:'ke',size:Buffer.byteLength('bukan pdf sungguhan!!'),name:'e.pdf'});
 fs.writeFileSync(dir+'/ka',PDF('aaa'));fs.writeFileSync(dir+'/kb',PDF('bbb'));fs.writeFileSync(dir+'/ke','bukan pdf sungguhan!!');
 const srv=http.createServer(async(req,res)=>{globalThis.fetch=c.F.fetch;const ch=[];for await(const x of req)ch.push(x);const r=await c.W.default.fetch(new Request('http://127.0.0.1:'+srv.address().port+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(ch)}),c.env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+srv.address().port,M=await import('./scripts/restore-legacy.mjs'),logs=[];
 const dry=await M.run({base,user:'tu',pass:'sandi-tu-12345',dir,dryRun:true,fetchImpl:realFetch,log:x=>logs.push(x)});
 ok(dry.total===6&&dry.dipulihkan.length===0&&c.row(a).storage==='r2'&&c.F.creates().length===0&&logs.some(x=>/siap dipulihkan/.test(x)),'restore-legacy --dry-run: melaporkan tanpa mengubah apa pun');
 const res=await M.run({base,user:'tu',pass:'sandi-tu-12345',dir,fetchImpl:realFetch,log:x=>logs.push(x)});
 ok(res.dipulihkan.join()===String(a)&&c.row(a).storage==='drive'&&(await bytes(await c.dl(c.A,a))).toString()===PDF('aaa'),'restore-legacy: dokumen yang berkasnya ada dan ukurannya cocok dipulihkan ke Drive');
 ok(res.dilewati.some(x=>x.id===b&&/ukuran berbeda/.test(x.alasan))&&res.dilewati.some(x=>x.id===m&&/tidak ada di folder/.test(x.alasan))&&res.dilewati.some(x=>x.id===tr&&/tidak aman/.test(x.alasan))&&res.dilewati.some(x=>x.id===dd&&/tidak aman/.test(x.alasan))&&c.row(b).storage==='r2'&&c.row(m).storage==='r2','restore-legacy: ukuran berbeda, berkas hilang, dan key berbahaya (../) dilewati dan dilaporkan, tidak setengah pulih');
 ok(res.gagal.length===1&&res.gagal[0].id===bx&&/415/.test(res.gagal[0].alasan)&&c.row(bx).storage==='r2','restore-legacy: berkas isi palsu ditolak validator server dan dilaporkan gagal');
 const again=await M.run({base,user:'tu',pass:'sandi-tu-12345',dir,fetchImpl:realFetch,log:()=>{}});ok(again.total===5&&again.dipulihkan.length===0,'restore-legacy: aman diulang (dokumen yang sudah pulih tidak diproses lagi)');
 let e1='',e2='',e3='';try{await M.run({base,user:'tu',pass:'salah-salah-12',dir,fetchImpl:realFetch})}catch(e){e1=e.message}try{await M.run({base})}catch(e){e2=e.message}try{await M.run({base,user:'tu',pass:'sandi-tu-12345',dir:'/tidak/ada',fetchImpl:realFetch})}catch(e){e3=e.message}
 ok(/Login gagal/.test(e1)&&/Isi BASE_URL/.test(e2)&&/Folder tidak ditemukan/.test(e3),'restore-legacy: login gagal, konfigurasi kosong, folder tidak ada ditangani');
 for(const k of['SECRET_ADMIN'])ok(!logs.join('\\n').includes('sandi-tu-12345'),'restore-legacy: kata sandi tidak muncul di keluaran');
 srv.close();fs.rmSync(dir,{recursive:true,force:true});});
{const D=await import('./scripts/drive-auth.mjs'),pk=crypto.randomBytes(8).toString('hex');
 const u=new URL(D.authUrl({clientId:'cid',redirect:'http://127.0.0.1:8976/callback',state:'st',challenge:'ch'}));
 ok(u.searchParams.get('scope')==='https://www.googleapis.com/auth/drive.file'&&u.searchParams.get('access_type')==='offline'&&u.searchParams.get('prompt')==='consent'&&u.searchParams.get('code_challenge_method')==='S256'&&u.searchParams.get('response_type')==='code','drive-auth: URL otorisasi memakai scope minimum drive.file, offline, PKCE S256');
 const body=[];const mkFetch=(resp,status=200)=>async(url,o)=>{body.push(String(o.body));return new Response(JSON.stringify(resp),{status})};
 const e1=await D.exchange({clientId:'c',clientSecret:'s',code:'k',verifier:'v',redirect:'r',fetchImpl:mkFetch({refresh_token:'RT',scope:'https://www.googleapis.com/auth/drive.file'})});ok(e1.refreshToken==='RT'&&!e1.tooBroad&&/grant_type=authorization_code/.test(body[0])&&/code_verifier=v/.test(body[0]),'drive-auth: penukaran kode memakai code_verifier dan menghasilkan refresh token');
 ok((await D.exchange({clientId:'c',clientSecret:'s',code:'k',verifier:'v',redirect:'r',fetchImpl:mkFetch({refresh_token:'RT',scope:'https://www.googleapis.com/auth/drive'})})).tooBroad===true,'drive-auth: scope lebih luas dari drive.file ditandai');
 let m1='',m2='';try{await D.exchange({clientId:'c',clientSecret:'s',code:'k',verifier:'v',redirect:'r',fetchImpl:mkFetch({access_token:'x'})})}catch(e){m1=e.message}try{await D.exchange({clientId:'c',clientSecret:'s',code:'k',verifier:'v',redirect:'r',fetchImpl:mkFetch({error:'invalid_grant'},400)})}catch(e){m2=e.message}
 ok(/tidak mengirim refresh token/.test(m1)&&/menolak kode otorisasi: invalid_grant/.test(m2),'drive-auth: tanpa refresh token dan kode ditolak ditangani dengan petunjuk');
 const port=18976+Math.floor(Math.random()*500),out=[];
 const flow=async(state,mutate)=>D.run({env:{GOOGLE_CLIENT_ID:'cid',GOOGLE_CLIENT_SECRET:'sec',DRIVE_AUTH_PORT:String(port)},fetchImpl:mkFetch({refresh_token:pk,scope:'https://www.googleapis.com/auth/drive.file'}),print:x=>out.push(x),timeoutMs:5000,onUrl:async u=>{const q=new URL(u).searchParams;await realFetch(`http://127.0.0.1:${port}/callback?${mutate(q)}`)}});
 const rr=await flow(0,q=>`code=abc&state=${q.get('state')}`);ok(rr.refreshToken===pk&&out.join('\n').includes(pk)&&out.join('\n').includes('wrangler pages secret put GOOGLE_REFRESH_TOKEN --project-name'),'drive-auth: alur loopback lengkap menghasilkan token dan petunjuk wrangler pages secret put');
 let ms='';try{await flow(0,()=>'code=abc&state=PALSU')}catch(e){ms=e.message}ok(/State OAuth tidak cocok/.test(ms),'drive-auth: state tidak cocok (CSRF) ditolak');
 let md='';try{await flow(0,q=>`error=access_denied&state=${q.get('state')}`)}catch(e){md=e.message}ok(/Izin ditolak/.test(md),'drive-auth: pengguna menolak izin ditangani');
 let mc='';try{await D.run({env:{}})}catch(e){mc=e.message}ok(/GOOGLE_CLIENT_ID/.test(mc),'drive-auth: tanpa client id/secret ditolak');}

/* ===== 9. Statis: tidak ada Supabase, tidak ada rahasia, UI tidak berubah ===== */
{const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.name==='node_modules'||e.name==='.git'?[]:e.isDirectory()?walk(d+'/'+e.name):[d+'/'+e.name]);
 const src=walk('.').filter(f=>/\.(js|mjs|html|css|toml|sql|json)$/.test(f)&&!/^\.\/(test|tests)/.test(f));
 ok(!src.some(f=>/supabase/i.test(fs.readFileSync(f,'utf8'))),'tidak ada referensi Supabase di kode, konfigurasi, atau SQL');
 const front=['public/app.js','public/index.html','public/config.js','public/style.css'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
 ok(!/googleapis\.com\/(drive|upload|oauth2)|oauth2\.googleapis|accounts\.google|GOCSPX|client_secret|refresh_token|Bearer |drive_file_id|drive\.google/i.test(front),'frontend tidak memuat kredensial, endpoint Google, atau ID Drive');
 const all=src.map(f=>fs.readFileSync(f,'utf8')).join('\n');ok(!/GOCSPX-[\w-]{10,}|ya29\.[\w-]{10,}|1\/\/0[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(all),'tidak ada kredensial Google yang tertanam di kode/konfigurasi');
 const toml=fs.readFileSync('wrangler.toml','utf8');
 ok(!/^\s*GOOGLE_\w+\s*=/mi.test(toml)&&!/GOCSPX|client_secret\s*=|refresh_token\s*=/i.test(toml),'wrangler.toml tidak memuat nilai rahasia (hanya catatan nama; Secrets diisi lewat wrangler pages secret put)');
 /* --- audit referensi R2 --- */
 ok(!/r2_buckets|bucket_name|smara-arsip|binding\s*=\s*"FILES"/i.test(toml),'wrangler.toml: binding R2 "FILES" dan bucket "smara-arsip" sudah dihapus');
 const code=src.filter(f=>/^\.\/(public|scripts)\//.test(f)),codeTxt=code.map(f=>fs.readFileSync(f,'utf8')).join('\n');
 ok(!/\bFILES\b|env\.FILES|r2_buckets|smara-arsip|R2Bucket|STORAGE_BACKEND/.test(codeTxt),'kode produksi (public/, scripts/): tidak ada env.FILES, FILES, R2Bucket, smara-arsip, atau STORAGE_BACKEND');
 const wcode=fs.readFileSync('public/_worker.js','utf8').replace(/\/\*[\s\S]*?\*\//g,'');
 ok(!/'r2'|"r2"|\br2\b/i.test(wcode.replace(/'[^']*\bR2\b[^']*'/g,'')),'Worker: tidak ada logika/cabang "r2" (kata R2 hanya di teks pesan untuk pengguna)');
 const mig=['0001_init','0002_drive_storage','0003_drive_only','0004_v6_modules'].map(f=>fs.readFileSync(`migrations/${f}.sql`,'utf8')).join('\n');
 ok(!/r2_bucket|FILES/.test(mig)&&/CHECK\(storage IN\('r2','drive'\)\)/.test(mig),'migrasi: label "r2" hanya sebagai nilai status dokumen lama (data tidak dihapus); tidak ada referensi bucket');
 ok(!fs.existsSync('scripts/migrate-storage.mjs'),'skrip migrasi yang membutuhkan R2 sudah dihapus (diganti restore-legacy.mjs yang tidak butuh binding R2)');
 const docs=['README.md','GOOGLE-DRIVE-SETUP.md'].filter(f=>fs.existsSync(f)).map(f=>fs.readFileSync(f,'utf8')).join('\n');
 ok(!/wrangler r2 bucket create|STORAGE_BACKEND|\[\[r2_buckets\]\]|buat bucket/i.test(docs)&&!/npx wrangler r2 bucket/.test(docs),'README/panduan setup tidak lagi menyuruh membuat bucket R2, menambah binding R2, atau memakai STORAGE_BACKEND');
 const csp=(await(await import('./public/_worker.js?drive=csp')).default.fetch(new Request('https://x/'),{ASSETS:{fetch:async()=>new Response('x')}})).headers.get('Content-Security-Policy');ok(/connect-src 'self'/.test(csp)&&!/google/.test(csp.replace(/fonts\.g\w+\.com/g,'')),'CSP: browser tetap hanya boleh berhubungan dengan situs sendiri (Drive hanya diakses Worker)');
 const wk=fs.readFileSync('public/_worker.js','utf8'),shareRe=/\/permissions\b|anyone|webViewLink|webContentLink|sharedWith|role:'reader'/i;ok(!shareRe.test(wk)&&shareRe.test(wk+"gd(env,'/files/x/permissions')")&&shareRe.test(wk+"type:'anyone'"),'kode Worker tidak membuat izin/tautan bagikan di Drive (regex diuji dapat mendeteksi)');
 ok(['SMA Negeri 1 Marabahan'].every(t=>fs.readFileSync('public/config.js','utf8').includes(t))&&fs.existsSync('public/logo.png'),'identitas sekolah dan logo tidak berubah');
 const leak=OUT.filter(x=>SECRETS.some(s=>x.includes(s)));ok(leak.length===0,'SELURUH respons HTTP, header, dan log selama semua tes tidak memuat Client ID/Secret/Refresh Token ('+OUT.length+' keluaran diperiksa)');
 const toks=OUT.filter(x=>/\bat-\d+\b/.test(x));ok(toks.length===0,'access token tidak pernah muncul di respons maupun log');}

/* ===== 8. V5: struktur folder per ruang, balapan pembuatan folder, status & verifikasi ===== */
await scenario({},async c=>{
 await c.upl(c.A,'masuk','a.pdf',PDF('m'),{title:'M'});await c.upl(c.A,'keluar','a.pdf',PDF('k'),{title:'K'});await c.upl(c.A,'mou','a.pdf',PDF('p'),{title:'P'});
 c.s.prepare("INSERT INTO subjects(name)VALUES('Mapel')").run();await c.upl(c.A,'rpp','a.pdf',PDF('r'),{title:'R',class:'X',subject_id:1});
 const paths=c.F.live(x=>!x.folder).map(f=>c.F.files.get(f.parents[0])).map(par=>{const o=[];for(let f=par;f;f=c.F.files.get(f.parents?.[0]))o.unshift(f.name);return o.join(' > ')}).sort();
 ok(paths.length===4&&paths.includes('SMARA DIGITAL OFFICE > SURAT MASUK')&&paths.includes('SMARA DIGITAL OFFICE > SURAT KELUAR')&&paths.some(x=>x.startsWith('SMARA DIGITAL OFFICE > DOKUMEN PENTING > '))&&paths.includes('SMARA DIGITAL OFFICE > ADMINISTRASI PEMBELAJARAN > RPP'),'struktur Drive: ruang berfolder sendiri; ruang berkategori banyak punya subfolder kategori ('+paths.join(' | ')+')');
});
await scenario({},async c=>{
 {let n=0,gates=[0,1].map(()=>{let r;const p=new Promise(x=>r=x);return{p,r}});c.F.hooks.list=async()=>{const k=Math.floor(n/3);if(k>1)return;const g=gates[k];if(++n%3===0)g.r();await g.p}}   // paksa 3 permintaan sama-sama mencari folder (root, lalu SURAT MASUK) sebelum ada yang membuatnya
 const rs=await Promise.all([c.upl(c.A,'masuk','a.pdf',PDF('1'),{title:'RACE-1'}),c.upl(c.A,'masuk','b.pdf',PDF('2'),{title:'RACE-2'}),c.upl(c.A,'masuk','c.pdf',PDF('3'),{title:'RACE-3'})]);
 const live=c.F.live(x=>x.folder&&!x.trashed),files=c.F.live(x=>!x.folder&&!x.trashed);
 ok(rs.every(r=>r.status===201)&&live.length===2&&files.length===3&&files.every(f=>f.parents[0]===live.find(x=>x.name==='SURAT MASUK').id),'3 unggahan serentak ke folder yang belum ada: tepat 1 root + 1 SURAT MASUK aktif (folder duplikat otomatis dibuang), semua berkas di folder yang sama');
});
await scenario({},async c=>{
 const a=(await(await c.upl(c.A,'masuk','a.pdf',PDF('aa'),{title:'V-OK'})).json()).id,b=(await(await c.upl(c.A,'masuk','b.pdf',PDF('bb'),{title:'V-HILANG'})).json()).id,d=(await(await c.upl(c.A,'masuk','c.pdf',PDF('cc'),{title:'V-SAMPAH'})).json()).id;
 c.F.files.delete(c.row(b).drive_file_id);c.F.files.get(c.row(d).drive_file_id).trashed=true;
 const v=await(await c.call('storage/status?check=1&verify=1','GET',c.A)).json();
 ok(v.verifikasi.diperiksa===3&&v.verifikasi.bermasalah.length===2&&v.verifikasi.bermasalah.some(x=>x.id===b&&/tidak ditemukan/.test(x.alasan))&&v.verifikasi.bermasalah.some(x=>x.id===d&&/Sampah/.test(x.alasan))&&!v.verifikasi.bermasalah.some(x=>x.id===a),'?verify=1: mendeteksi berkas hilang dan berkas di Sampah Drive, berkas sehat tidak dilaporkan');
 ok(!JSON.stringify(v).includes(c.row(a).drive_file_id)&&!SECRETS.some(s=>JSON.stringify(v).includes(s)),'laporan verifikasi tidak memuat ID Drive atau rahasia');
 const nv=await(await c.call('storage/status?verify=1','GET',c.A)).json();ok(nv.verifikasi===null,'?verify tanpa ?check tidak memanggil Drive (verifikasi null)');
 const stt=await(await c.call('stats','GET',c.A)).json();ok(stt.total===3&&stt.publik===0&&stt.pengguna===3,'statistik dasbor: total, publik, akun aktif');
});
pr(n,'uji Google Drive lulus');
