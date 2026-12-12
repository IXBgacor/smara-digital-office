// Tes modul V6 (migrasi 0004, publikasi, kurikulum, kesiswaan, pembelajaran). Google Drive DISIMULASIKAN; bukan bukti integrasi produksi.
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
const PDF=t=>'%PDF-1.4 '+t;
const ids=r=>r.json().then(j=>j.id);
const pub=(c,t)=>c.call('public').then(r=>r.json());
const adm=(c,id,b)=>c.call('docs/'+id,'PATCH',c.A,b);

/* ===== 1. Migrasi 0004 pada DB berisi data V5 ===== */
{const W=0;const s=new DatabaseSync(':memory:');for(const m of['0001_init','0002_drive_storage','0003_drive_only'])s.exec(fs.readFileSync(`migrations/${m}.sql`,'utf8'));
 s.prepare("INSERT INTO users(username,name,pass,role)VALUES('a','a','x','admin')").run();
 s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,public)VALUES('LAMA','masuk','k','a.pdf','application/pdf',1,1,1)").run();
 s.prepare("INSERT INTO employees(name,position,kind)VALUES('E','Guru','guru')").run();
 s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id,employee_id)VALUES('SK','cpns','k2','b.pdf','application/pdf',1,1,1)").run();
 const before=s.prepare('SELECT COUNT(*) n FROM documents').get().n;
 s.exec(fs.readFileSync('migrations/0004_v6_modules.sql','utf8'));
 ok(s.prepare('SELECT COUNT(*) n FROM documents').get().n===before&&s.prepare("SELECT public FROM documents WHERE title='LAMA'").get().public===1,'migrasi 0004: data lama utuh, dokumen publik lama tetap publik');
 ok(s.prepare("SELECT COUNT(*) n FROM document_categories WHERE id IN('ksp','supervisi','ijazah','prestasi','kaldik')").get().n===5,'migrasi 0004: kategori KSP, supervisi, ijazah, prestasi, kalender ditambahkan');
 ok(s.prepare("SELECT privat FROM document_categories WHERE id='cpns'").get().privat===1&&s.prepare("SELECT privat FROM document_categories WHERE id='masuk'").get().privat===0,'migrasi 0004: kategori kepegawaian privat, surat masuk tidak');
 ok(['student_counts','achievements'].every(t=>s.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(t)),'migrasi 0004: tabel murid dan prestasi dibuat');
 let e='';try{s.prepare("UPDATE documents SET public=1 WHERE title='SK'").run()}catch(x){e=x.message}
 ok(/privat/.test(e),'trigger DB: dokumen kategori privat tidak bisa dibuat publik');
 e='';try{s.prepare("UPDATE documents SET deleted=1 WHERE title='LAMA'").run()}catch(x){e=x.message}
 ok(/terhapus/.test(e),'trigger DB: dokumen publik tidak bisa dihapus tanpa dijadikan privat dulu');
 e='';try{s.prepare("INSERT INTO student_counts(tahun,kelas,jumlah)VALUES('2026/2027','XIII',5)").run()}catch(x){e=x.message}
 ok(e!=='','tabel murid menolak kelas selain X/XI/XII');
 ok(s.prepare('SELECT COUNT(*) n FROM student_counts').get().n===0&&s.prepare('SELECT COUNT(*) n FROM achievements').get().n===0,'tidak ada data murid atau prestasi fiktif dari migrasi');
}

/* ===== 2. Publikasi: default privat, persetujuan admin ===== */
await scenario({},async c=>{
 const cats=['masuk','keluar','berita','mou','piagam','akreditasi','ksp','supervisi','ijazah','rpp','kaldik','cpns'];
 for(const k of cats){const x={};if(k==='ksp')x.tahun='2026/2027';if(['rpp','kaldik'].includes(k)){x.class='X';c.s.prepare("INSERT OR IGNORE INTO subjects(name)VALUES('Mtk')").run();x.subject_id=c.s.prepare("SELECT id FROM subjects WHERE name='Mtk'").get().id}
  if(k==='cpns'){c.s.prepare("INSERT OR IGNORE INTO employees(id,name,position,kind)VALUES(1,'P1','Guru','guru')").run();x.employee_id=1}
  const r=await c.upl(c.A,k,'a.pdf',PDF(k),x);ok(r.status===201&&c.row((await r.json()).id).public===0,'unggahan admin kategori '+k+': default privat (public=0)')}
 ok((await pub(c)).length===0,'halaman publik kosong sampai admin menerbitkan');
 const g=await ids(await c.upl(c.G1,'masuk','a.pdf',PDF('g')));
 ok((await c.call('docs/'+g,'PATCH',c.G1,{public:true})).status===403&&c.row(g).public===0,'guru tidak bisa menerbitkan dokumennya sendiri (API)');
 ok((await c.call('docs/'+g,'PATCH',c.G1,{accept:true})).status===403,'guru tidak bisa menerima dokumen (API)');
 ok((await c.call('docs/'+g,'PATCH','',{public:true})).status===401,'anonim tidak bisa menerbitkan');
 const rp=await c.call('docs/'+g,'PATCH',c.A,{public:true});ok(rp.status===200&&c.row(g).public===1&&c.s.prepare('SELECT status FROM upload_submissions WHERE document_id=?').get(g).status==='diterima','admin menerbitkan: dokumen publik dan berstatus diterima');
 const L=await pub(c);ok(L.length===1&&Object.keys(L[0]).sort().join()==='category,date,file_name,id,title','endpoint publik hanya mengembalikan kolom aman');
 ok((await c.dl('',g)).status===200,'dokumen yang diterbitkan bisa diunduh anonim');
 ok((await c.call('docs/'+g,'PATCH',c.A,{public:false})).status===200&&(await pub(c)).length===0&&(await c.dl('',g)).status===404,'batal publikasi: hilang dari publik dan berkas anonim 404');
 const g2=await ids(await c.upl(c.G1,'keluar','a.pdf',PDF('g2')));
 ok((await c.call('docs/'+g2,'PATCH',c.A,{reject:true})).status===200&&c.s.prepare('SELECT status FROM upload_submissions WHERE document_id=?').get(g2).status==='ditolak'&&c.row(g2).public===0,'admin menolak: status ditolak, tetap privat');
 ok((await c.call('docs/'+g2,'PATCH',c.A,{public:true})).status===400,'dokumen ditolak tidak bisa diterbitkan sebelum diterima');
 ok((await c.call('docs/'+g2,'PATCH',c.A,{accept:true,reject:true})).status===400,'accept dan reject bersamaan ditolak 400');
 ok((await c.call('docs/'+g2,'PATCH',c.A,{accept:true})).status===200&&(await c.call('docs/'+g2,'PATCH',c.A,{public:true})).status===200,'setelah diterima, dokumen bisa diterbitkan');
 // terhapus
 await c.call('docs/'+g2,'PATCH',c.A,{public:false});
 ok((await c.call('docs/'+g2,'DELETE',c.A)).status===200&&(await pub(c)).length===0&&(await c.dl('',g2)).status===404,'dokumen terhapus tidak terlihat dan tidak bisa diunduh publik');
 const dir=await (await c.call('docs','GET',c.G2)).json();ok(dir.length===0,'guru lain tidak melihat arsip guru pertama');
 // privat tak bisa publik
 for(const k of['supervisi','ijazah','cpns']){const id=c.s.prepare('SELECT id FROM documents WHERE category=?').get(k).id;
  ok((await c.call('docs/'+id,'PATCH',c.A,{public:true})).status===400&&c.row(id).public===0,'kategori '+k+': tidak bisa dipublikasikan lewat API')}
 const sid=c.s.prepare("SELECT id FROM documents WHERE category='supervisi'").get().id;
 c.s.exec('DROP TRIGGER t_privat_u');c.s.prepare('UPDATE documents SET public=1 WHERE id=?').run(sid);
 ok((await pub(c)).every(d=>d.id!==sid)&&(await c.dl('',sid)).status===404,'pertahanan berlapis: tanpa trigger pun, kategori privat tidak tampil di publik dan berkas anonim 404');
});

/* ===== 3. Kurikulum: tahun pelajaran ===== */
await scenario({},async c=>{
 const me=await(await c.call('me','GET',c.A)).json();ok(me.years.join()==='2023/2024,2024/2025,2025/2026,2026/2027','/me menyebut empat tahun pelajaran, 2026/2027 ditulis benar');
 ok((await c.upl(c.A,'ksp')).status===400,'KSP tanpa tahun pelajaran ditolak');
 ok((await c.upl(c.A,'ksp','a.pdf',PDF('x'),{tahun:'2026/2028'})).status===400&&(await c.upl(c.A,'ksp','a.pdf',PDF('x'),{tahun:'2027/2028'})).status===400,'tahun pelajaran di luar daftar ditolak');
 for(const y of me.years)ok((await c.upl(c.A,'ksp','a.pdf',PDF(y),{tahun:y,title:'KSP '+y})).status===201,'KSP '+y+' tersimpan');
 ok(c.s.prepare("SELECT COUNT(*) n FROM documents WHERE tahun='2026/2027'").get().n===1,'tahun 2026/2027 tersimpan persis');
 const f=await(await c.call('docs?space=kurikulum&category=ksp&tahun=2026%2F2027','GET',c.A)).json();ok(f.length===1&&f[0].tahun==='2026/2027','filter tahun pelajaran bekerja');
 ok((await c.upl(c.A,'supervisi')).status===201&&(await c.upl(c.A,'ijazah')).status===201,'supervisi dan ijazah tidak mewajibkan tahun');
 await c.call('users/'+c.s.prepare("SELECT id FROM users WHERE username='guru1'").get().id,'PATCH',c.A,{spaces:'kurikulum'});
 ok((await c.upl(c.G1,'ksp','a.pdf',PDF('g'),{tahun:'2025/2026'})).status===201,'pemegang ruang kurikulum bisa mengunggah KSP');
 ok((await c.upl(c.G2,'ksp','a.pdf',PDF('g'),{tahun:'2025/2026'})).status===403,'tanpa ruang kurikulum: unggah ditolak');
 const mine=await(await c.call('docs?space=kurikulum','GET',c.G1)).json();ok(mine.length===1,'pemegang ruang hanya melihat kirimannya sendiri');
});

/* ===== 4. Pembelajaran X/XI/XII ===== */
await scenario({},async c=>{
 const sub=Number(c.s.prepare("INSERT INTO subjects(name)VALUES('Mtk')").run().lastInsertRowid);
 c.s.prepare("INSERT INTO employees(id,name,position,kind)VALUES(1,'Guru A','Guru','guru'),(2,'Staf B','TU','tendik')").run();
 const base={subject_id:sub,employee_id:1};
 ok((await c.upl(c.A,'rpp','a.pdf',PDF('x'),{subject_id:sub})).status===400,'pembelajaran tanpa kelas ditolak');
 ok((await c.upl(c.A,'rpp','a.pdf',PDF('x'),{...base,class:'XIII'})).status===400,'kelas selain X/XI/XII ditolak');
 ok((await c.upl(c.A,'rpp','a.pdf',PDF('x'),{class:'X',employee_id:1})).status===400,'RPP tanpa mata pelajaran ditolak');
 ok((await c.upl(c.A,'rpp','a.pdf',PDF('x'),{class:'X',subject_id:sub,employee_id:2})).status===400,'nama guru harus pegawai berjenis guru');
 for(const k of['X','XI','XII'])ok((await c.upl(c.A,'rpp','a.pdf',PDF(k),{...base,class:k,title:'RPP '+k})).status===201,'RPP kelas '+k+' tersimpan');
 for(const k of['X','XI','XII']){const l=await(await c.call('docs?space=belajar&class='+k,'GET',c.A)).json();ok(l.length===1&&l[0].class===k&&l[0].title==='RPP '+k,'filter kelas '+k+' tidak bercampur kelas lain')}
 ok((await c.upl(c.A,'kaldik','a.pdf',PDF('k'),{class:'X'})).status===201,'kalender pendidikan tanpa mata pelajaran diterima');
 const lt=await(await c.call('docs?space=belajar&employee_id=1','GET',c.A)).json();ok(lt.length===3,'filter nama guru bekerja');
});

/* ===== 5. Kepegawaian privat ===== */
await scenario({},async c=>{
 c.s.prepare("INSERT INTO employees(id,name,position,kind)VALUES(1,'P1','Guru','guru')").run();
 ok((await c.upl(c.A,'pns','a.pdf',PDF('x'))).status===400,'arsip pegawai tanpa pegawai ditolak');
 const id=await ids(await c.upl(c.A,'pns','a.pdf',PDF('x'),{employee_id:1}));
 ok(c.row(id).public===0,'arsip pegawai default privat');
 ok((await c.upl(c.G1,'pns','a.pdf',PDF('x'),{employee_id:1})).status===403,'guru tidak bisa mengunggah ke arsip pegawai');
 await c.call('users/'+c.s.prepare("SELECT id FROM users WHERE username='guru1'").get().id,'PATCH',c.A,{spaces:'masuk,pegawai'});
 ok(!c.s.prepare("SELECT spaces FROM users WHERE username='guru1'").get().spaces.includes('pegawai'),'ruang pegawai tidak bisa diberikan ke non-admin');
 ok((await c.call('docs?space=pegawai','GET',c.G1)).status===403||(await (await c.call('docs?space=pegawai','GET',c.G1)).json()).length===0,'guru tidak bisa melihat arsip pegawai');
 ok((await c.dl(c.G1,id)).status>=403&&(await c.dl('',id)).status>=403,'berkas pegawai tidak terbuka untuk guru dan anonim');
 ok((await c.call('docs/'+id,'PATCH',c.A,{public:true})).status===400,'arsip pegawai tidak bisa dipublikasikan');
 ok((await c.call('users','POST',c.A,{username:'baru',name:'B',password:'sandi-baru-12345',spaces:'kurikulum,kesiswaan'})).status<300,'ruang kurikulum dan kesiswaan valid untuk pengguna');
 ok((await c.call('users','POST',c.A,{username:'baru2',name:'B',password:'sandi-baru-12345',spaces:'ngawur'})).status===400,'ruang tidak dikenal ditolak 400');
});

/* ===== 6. Kesiswaan: murid dan prestasi ===== */
await scenario({},async c=>{
 const gid=c.s.prepare("SELECT id FROM users WHERE username='guru1'").get().id;
 ok((await(await c.call('students','GET',c.A)).json()).length===0,'jumlah murid kosong, tidak ada data fiktif');
 ok((await c.call('students','GET',c.G1)).status===403,'guru tanpa ruang kesiswaan tidak bisa melihat jumlah murid');
 await c.call('users/'+gid,'PATCH',c.A,{spaces:'kesiswaan'});
 ok((await c.call('students','POST',c.G1,{tahun:'2026/2027',kelas:'X',jumlah:10})).status===403,'pemegang ruang tidak bisa menulis jumlah murid');
 ok((await c.call('students','POST',c.A,{tahun:'2026/2027',kelas:'X',jumlah:10})).status<300,'admin mengisi jumlah murid');
 await c.call('students','POST',c.A,{tahun:'2026/2027',kelas:'X',jumlah:12});
 const l=await(await c.call('students','GET',c.G1)).json();ok(l.length===1&&l[0].jumlah===12&&l[0].tahun==='2026/2027','data yang sama diperbarui (upsert), pemegang ruang bisa membaca');
 for(const b of[{tahun:'2026/2028',kelas:'X',jumlah:1},{tahun:'2026/2027',kelas:'XIII',jumlah:1},{tahun:'2026/2027',kelas:'X',jumlah:-1},{tahun:'2026/2027',kelas:'X',jumlah:9999},{tahun:'2026/2027',kelas:'X',jumlah:'abc'}])ok((await c.call('students','POST',c.A,b)).status===400,'validasi murid menolak '+JSON.stringify(b));
 const ach={name:'Juara 1 Lomba',student:'Siswa Uji',level:'Kabupaten',year:2026};
 ok((await c.call('achievements','POST',c.G2,ach)).status===403,'tanpa ruang kesiswaan: tambah prestasi ditolak');
 const a1=await ids(await c.call('achievements','POST',c.G1,ach));ok(!!a1,'pemegang ruang kesiswaan menambah prestasi');
 await c.call('achievements','POST',c.A,{...ach,name:'Lain'});
 ok((await(await c.call('achievements','GET',c.G1)).json()).length===1&&(await(await c.call('achievements','GET',c.A)).json()).length===2,'pemegang ruang hanya melihat prestasi miliknya; admin melihat semua');
 ok((await c.call('achievements/'+a1,'PATCH',c.G1,{name:'x'})).status===403&&(await c.call('achievements/'+a1,'DELETE',c.G1)).status===403,'pemegang ruang tidak bisa ubah/hapus prestasi');
 for(const b of[{...ach,level:'Dunia'},{...ach,year:1999},{...ach,name:''},{...ach,student:''}])ok((await c.call('achievements','POST',c.A,b)).status===400,'validasi prestasi menolak '+JSON.stringify(b).slice(0,60));
 const d=await ids(await c.upl(c.G1,'prestasi','a.pdf',PDF('p'),{achievement_id:a1}));ok(c.row(d).achievement_id===a1&&c.row(d).public===0,'dokumen pendukung prestasi tertaut dan privat');
 ok((await c.upl(c.G1,'prestasi','a.pdf',PDF('p'),{achievement_id:c.s.prepare("SELECT id FROM achievements WHERE name='Lain'").get().id})).status===400,'tidak bisa menautkan ke prestasi milik orang lain');
 ok((await c.call('docs/'+d,'PATCH',c.A,{public:true})).status===400,'dokumen prestasi tidak bisa dipublikasikan');
 ok((await c.call('achievements/'+a1,'DELETE',c.A)).status===200&&(await(await c.call('achievements','GET',c.A)).json()).length===1,'admin menghapus prestasi (soft delete)');
 ok(!(await pub(c)).some(x=>/Siswa Uji|Juara/.test(JSON.stringify(x))),'publik tidak memuat data murid atau prestasi');
});

/* ===== 7. Dashboard: angka dari database ===== */
await scenario({},async c=>{
 await c.upl(c.A,'masuk');const b=await ids(await c.upl(c.A,'keluar'));const g=await ids(await c.upl(c.G1,'masuk'));
 await c.call('docs/'+b,'PATCH',c.A,{accept:true});await c.call('docs/'+b,'PATCH',c.A,{public:true});
 const st=await(await c.call('stats','GET',c.A)).json(),db=q=>c.s.prepare(q).get().n;
 ok(st.total===db('SELECT COUNT(*) n FROM documents WHERE deleted=0')&&st.publik===db('SELECT COUNT(*) n FROM documents WHERE deleted=0 AND public=1')&&st.privat===st.total-st.publik&&st.menunggu===db("SELECT COUNT(*) n FROM upload_submissions r JOIN documents d ON d.id=r.document_id WHERE d.deleted=0 AND r.status='menunggu'")&&st.pengguna===db('SELECT COUNT(*) n FROM users WHERE active=1'),'statistik dasbor sama dengan hitungan database');
 ok(st.kategori.reduce((a,x)=>a+x.n,0)===st.total&&st.kategori.every(k=>k.id&&k.space),'ringkasan kategori berjumlah sama dengan total');
});

/* ===== 8. Kebocoran rahasia ===== */
await scenario({},async c=>{
 const id=await ids(await c.upl(c.A,'masuk','a.pdf',PDF('x')));await c.call('docs/'+id,'PATCH',c.A,{accept:true});await c.call('docs/'+id,'PATCH',c.A,{public:true});
 const blob=[await(await c.call('public')).text(),await(await c.call('me','GET',c.A)).text(),await(await c.call('docs','GET',c.A)).text(),await(await c.call('stats','GET',c.A)).text(),await(await c.call('storage/status','GET',c.A)).text()].join('\n');
 ok(!Object.values(SECRETS).some(v=>v&&blob.includes(v)),'secret Google tidak ada di respons API');
 const row=c.row(id);ok(!blob.includes(row.file_key)&&!/drive_file_id|file_key/.test(await(await c.call('public')).text()),'ID berkas Drive internal tidak bocor di respons publik');
});

/* ===== 9. Kompatibilitas: kode V6 pada DB tanpa migrasi 0004 ===== */
await scenario({mig4:false},async c=>{
 ok((await c.call('me','GET',c.A)).status===200&&(await c.call('docs','GET',c.A)).status===200&&(await c.call('stats','GET',c.A)).status===200&&(await c.call('public')).status===200,'tanpa 0004: me, docs, stats, publik tetap 200');
 const id=await ids(await c.upl(c.A,'masuk','a.pdf',PDF('x')));ok(!!id,'tanpa 0004: unggah surat tetap berjalan');
});

pr('\n'+n+' uji V6 lulus');
