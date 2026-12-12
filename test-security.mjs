// Tes keamanan V4.2. Jalankan: node test-security.mjs  (Node 22.2+, memakai D1/R2 tiruan)
import {DatabaseSync} from 'node:sqlite';import fs from 'fs';import zlib from 'zlib';import assert from 'assert';import {execFileSync} from 'child_process';import {fakeGoogle,GOOGLE_ENV} from './tests/fake-google.mjs';
const W=await import('./public/_worker.js'),V41=await import('./tests/fixtures/worker-v41.mjs'),fx=f=>fs.readFileSync('tests/fixtures/'+f);
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
function harness(mod){
 const s=new DatabaseSync(':memory:');for(const m of['0001_init','0002_drive_storage','0003_drive_only','0004_v6_modules'])s.exec(fs.readFileSync(`migrations/${m}.sql`,'utf8'));
 const DB={prepare:q=>({bind:(...a)=>({first:async()=>s.prepare(q).get(...a)||null,all:async()=>({results:s.prepare(q).all(...a)}),run:async()=>({meta:{last_row_id:Number(s.prepare(q).run(...a).lastInsertRowid)}})})})};
 DB.batch=async a=>{s.exec('BEGIN');try{const o=[];for(const x of a)o.push(await x.run());s.exec('COMMIT');return o}catch(e){s.exec('ROLLBACK');throw e}};
 const F=fakeGoogle(),env={DB,MAX_MB:'1',...GOOGLE_ENV,ASSETS:{fetch:async()=>new Response('<!doctype html>',{headers:{'Content-Type':'text/html'}})}};
 const call=(p,m='GET',c='',body,hdr={})=>{globalThis.fetch=F.fetch;const form=body instanceof FormData,h={Origin:'https://x','X-Smara':'1',Cookie:c,...hdr};for(const k in h)if(h[k]===null)delete h[k];
  return mod.default.fetch(new Request('https://x/api/'+p,{method:m,headers:h,body:form||body===undefined||typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body)}),env)};
 const login=async(u,p,ip)=>(await call('login','POST','',{username:u,password:p},ip?{'CF-Connecting-IP':ip}:{})).headers.get('Set-Cookie')?.split(';')[0];
 return{s,F,env,call,login,DB};
}
let n=0;const ok=(c,t)=>{assert(c,t);n++;console.log('LULUS',t)};
const h=harness(W),{s,F,env,call,login}=h;console.error=console.warn=()=>{};
const addUser=async(u,p,role='uploader',spaces='')=>s.prepare('INSERT INTO users(username,name,pass,role,spaces)VALUES(?,?,?,?,?)').run(u,u,await W.hashPass(p),role,spaces);
await addUser('tu','sandi-dummy-123','admin');
const A=await login('tu','sandi-dummy-123');
const st=async(c,p)=>(await call(p,'GET',c)).status;
const up=(c,cat,name='uji.pdf',content='%PDF-1.4 dummy',extra={})=>{const f=new FormData();Object.entries({category:cat,title:'Uji '+cat,...extra}).forEach(([k,v])=>f.set(k,v));f.set('file',new File([content],name));return call('docs','POST',c,f)};

/* ---------- 1. PBKDF2: format, migrasi, kompatibilitas ---------- */
const parts=(await W.hashPass('abc')).split('$');
ok(parts[0]==='pbkdf2-sha256'&&+parts[1]===600000&&parts[2].length===32&&parts[3].length===64,'hash baru: format dan 600.000 iterasi');
ok((await W.hashPass('abc'))!==(await W.hashPass('abc')),'salt acak per hash');
ok(W.parseHash('x:'+'a'.repeat(64)).legacy&&!W.parseHash('pbkdf2-sha256$5$aa$bb')&&!W.parseHash('')&&!W.parseHash(null)&&!W.parseHash('pbkdf2-sha256$999$'+'a'.repeat(32)+'$'+'b'.repeat(64)),'parseHash: format lama sah, sampah dan iterasi terlalu rendah ditolak');
const v41=await V41.hashPass('sandi-lama-v41');   // dibuat oleh kode V4.1 asli
s.prepare("INSERT INTO users(username,name,pass,role,spaces)VALUES('lama','Lama',?,'uploader','masuk')").run(v41);
ok(!v41.includes('$')&&(await W.verifyPass(v41,'sandi-lama-v41')).ok&&!(await W.verifyPass(v41,'salah')).ok,'hash buatan V4.1 asli terverifikasi oleh V4.2');
ok(!await login('lama','salah')&&s.prepare("SELECT pass FROM users WHERE username='lama'").get().pass===v41,'sandi salah: ditolak dan hash lama tidak berubah');
const L=await login('lama','sandi-lama-v41');ok(L&&(await call('me','GET',L)).status===200,'akun hash lama tetap bisa login (tidak terkunci)');
const mig=s.prepare("SELECT pass FROM users WHERE username='lama'").get().pass;
ok(mig.startsWith('pbkdf2-sha256$600000$')&&(await W.verifyPass(mig,'sandi-lama-v41')).ok,'login berhasil memigrasi hash ke 600.000 iterasi');
ok(await login('lama','sandi-lama-v41')&&s.prepare("SELECT pass FROM users WHERE username='lama'").get().pass===mig,'login berikutnya memakai hash baru tanpa menulis ulang');
s.prepare("UPDATE users SET pass='sampah' WHERE username='lama'").run();ok(!await login('lama','sampah'),'hash rusak/tak dikenal: ditolak, bukan error 500');
s.prepare("UPDATE users SET pass='' WHERE username='lama'").run();ok(!await login('lama','apa-saja-12345'),'hash kosong: ditolak');
ok((await call('login','POST','',{username:'tu'})).status===400&&(await call('login','POST','',{username:'tu',password:{a:1}})).status===400,'password hilang/bukan string: 400 (tidak menjadi "undefined")');
ok((await call('login','POST','','{bukan json')).status===400&&(await call('login','POST','','[1]')).status===400,'JSON rusak/array: 400 bukan 500');
ok((await call('login','POST','','x'.repeat(70000))).status===413,'body login terlalu besar: 413');
ok((await call('login','POST','',{username:'tu',password:'x'.repeat(5000)})).status===401,'password sangat panjang ditolak tanpa beban hash');
ok((await call('users','POST',A,{username:'pendek',name:'x',password:'a'.repeat(11)})).status===400&&(await call('users','POST',A,{username:'panjang',name:'x',password:'a'.repeat(1025)})).status===400&&(await call('users','POST',A,{username:'samanya1234',name:'x',password:'samanya1234'})).status===400,'kebijakan sandi: min 12, maks 1024, bukan nama pengguna');
{const pw='k'.repeat(300);ok((await call('users','POST',A,{username:'sandipanjang',name:'P',password:pw,spaces:'masuk'})).status===200&&await login('sandipanjang',pw),'sandi >200 karakter bisa dipakai login (tidak terpotong)')}

/* ---------- 2. Simulasi batas Cloudflare Workers (100.000 iterasi) ---------- */
{const WC=await import('./public/_worker.js?cap=1'),hc=harness(WC),orig=crypto.subtle.deriveBits,seen=[];
 const modern=await W.hashPass('sandi-modern-123'),legacy=await V41.hashPass('sandi-legacy-123');
 hc.s.prepare("INSERT INTO users(username,name,pass,role,spaces)VALUES('modern','M',?,'admin','')").run(modern);
 hc.s.prepare("INSERT INTO users(username,name,pass,role,spaces)VALUES('legacy','L',?,'admin','')").run(legacy);
 crypto.subtle.deriveBits=async function(a,...r){seen.push(a.iterations);if(a.name==='PBKDF2'&&a.iterations>1e5)throw new DOMException('iteration counts above 100000 are not supported','NotSupportedError');return orig.call(this,a,...r)};
 try{
  const Lc=await hc.login('legacy','sandi-legacy-123');
  ok(Lc&&(await hc.call('me','GET',Lc)).status===200,'batas Workers: akun hash lama tetap bisa login');
  ok(hc.s.prepare("SELECT pass FROM users WHERE username='legacy'").get().pass===legacy,'batas Workers: hash lama tidak ditulis ulang/diturunkan');
  ok(seen.includes(600000)&&seen.filter(x=>x>1e5).length===1,'batas Workers: 600.000 dicoba sekali, lalu runtime dikenali dan tidak dicoba lagi');
  const r=await hc.call('login','POST','',{username:'modern',password:'sandi-modern-123'});
  ok(r.status===503&&!r.headers.get('Set-Cookie'),'batas Workers: hash >100k tidak bisa diverifikasi → 503 jelas (bukan 401 menyesatkan), tanpa sesi');
  ok((await hc.call('login','POST','',{username:'hantu',password:'sandi-apa-saja'})).status===401,'batas Workers: pengguna tak dikenal tetap 401');
  const A2=await hc.login('legacy','sandi-legacy-123');
  ok((await hc.call('users','POST',A2,{username:'baru',name:'B',password:'sandi-baru-12345',spaces:'masuk'})).status===200,'batas Workers: pembuatan akun tidak gagal');
  const nb=hc.s.prepare("SELECT pass FROM users WHERE username='baru'").get().pass;
  ok(nb.startsWith('pbkdf2-sha256$100000$')&&await hc.login('baru','sandi-baru-12345'),'batas Workers: akun baru memakai 100.000 (maks. platform) dan bisa login');
 }finally{crypto.subtle.deriveBits=orig}}

/* ---------- 3. Rate limiting login ---------- */
{const hr=harness(W);hr.s.prepare("INSERT INTO users(username,name,pass,role)VALUES('rl','R',?,'admin')").run(await W.hashPass('sandi-benar-123'));
 const bad=(u,ip)=>hr.call('login','POST','',{username:u,password:'salah-salah-1'},{'CF-Connecting-IP':ip});
 let last;for(let i=0;i<11;i++)last=await bad('rl','1.1.1.1');
 ok(last.status===429,'rate limit per IP: percobaan ke-11 → 429');
 ok((await hr.call('login','POST','',{username:'rl',password:'sandi-benar-123'},{'CF-Connecting-IP':'1.1.1.1'})).status===429,'rate limit per IP: sandi benar pun ditolak selama terkunci');
 ok(await hr.login('rl','sandi-benar-123','2.2.2.2'),'IP lain tidak ikut terkunci');
 const hu=harness(W);hu.s.prepare("INSERT INTO users(username,name,pass,role)VALUES('rl','R',?,'admin')").run(await W.hashPass('sandi-benar-123'));
 for(let i=0;i<30;i++)await hu.call('login','POST','',{username:'rl',password:'salah-salah-1'},{'CF-Connecting-IP':`9.9.9.${i}`});
 ok((await hu.call('login','POST','',{username:'rl',password:'salah-salah-1'},{'CF-Connecting-IP':'8.8.8.8'})).status===429,'rate limit per akun: serangan terdistribusi (banyak IP) dihentikan');
 ok((await hu.call('login','POST','',{username:'lain',password:'salah-salah-1'},{'CF-Connecting-IP':'8.8.8.8'})).status===401,'rate limit per akun tidak mengunci akun lain');
 hu.s.prepare('UPDATE attempts SET reset=?').run(Date.now()-1);
 ok(await hu.login('rl','sandi-benar-123','7.7.7.7')&&hu.s.prepare('SELECT count(*) c FROM attempts').get().c<=1,'jendela kedaluwarsa: kunci terbuka dan baris lama dibersihkan');
}

/* ---------- 4. Cookie dan sesi ---------- */
{const r=await call('login','POST','',{username:'tu',password:'sandi-dummy-123'}),sc=r.headers.get('Set-Cookie');
 ok(/^__Host-sid=[a-f0-9]{64};/.test(sc)&&/HttpOnly/.test(sc)&&/Secure/.test(sc)&&/SameSite=Strict/.test(sc)&&/Path=\//.test(sc)&&!/Domain=/i.test(sc)&&/Max-Age=28800/.test(sc),'cookie: __Host-, HttpOnly, Secure, SameSite=Strict, Path=/, tanpa Domain, 8 jam');
 const tok=sc.match(/__Host-sid=([a-f0-9]+)/)[1],tokHash=hex(await crypto.subtle.digest('SHA-256',enc.encode(tok)));
 ok(!s.prepare('SELECT 1 FROM sessions WHERE token=?').get(tok)&&s.prepare('SELECT 1 FROM sessions WHERE token=?').get(tokHash),'token sesi disimpan sebagai hash SHA-256, bukan teks asli');
 const exp=s.prepare('SELECT expires FROM sessions ORDER BY expires DESC LIMIT 1').get().expires;ok(exp-Date.now()<=288e5+5e3&&exp-Date.now()>288e5-6e4,'sesi kedaluwarsa mutlak 8 jam di server');
 ok((await call('me','GET','sid='+tok)).status===401,'cookie lama bernama "sid" tidak diterima');
 ok((await call('me','GET','__Host-sid='+tok.toUpperCase().replace(/[A-F]/g,'g'))).status===401&&(await call('me','GET','__Host-sid=abc')).status===401,'token berformat salah ditolak');
 const C=sc.split(';')[0];ok((await call('me','GET',C)).status===200,'sesi valid diterima');
 s.prepare('UPDATE sessions SET expires=?').run(Date.now()-1);ok((await call('me','GET',C)).status===401,'sesi kedaluwarsa ditolak server');
 const C2=await login('tu','sandi-dummy-123');ok(s.prepare('SELECT count(*) c FROM sessions WHERE expires<?').get(Date.now()).c===0,'sesi kedaluwarsa dibersihkan saat login');
 const lo=await call('logout','POST',C2),cc=lo.headers.get('Set-Cookie');
 ok(/__Host-sid=;.*Max-Age=0/.test(cc)&&/(^|, )sid=;.*Max-Age=0/.test(cc)&&(await call('me','GET',C2)).status===401,'logout: cookie dihapus (termasuk "sid" lama) dan sesi dicabut di server');
 for(let i=0;i<13;i++)await login('tu','sandi-dummy-123');
 ok(s.prepare('SELECT count(*) c FROM sessions WHERE user_id=1').get().c<=10,'jumlah sesi aktif per akun dibatasi (10)');
 await call('users','POST',(await login('tu','sandi-dummy-123')),{username:'nonaktif',name:'N',password:'sandi-nonaktif-1',spaces:'masuk'});
 const N=await login('nonaktif','sandi-nonaktif-1'),nid=s.prepare("SELECT id FROM users WHERE username='nonaktif'").get().id;
 await call('users/'+nid,'PATCH',await login('tu','sandi-dummy-123'),{active:false});
 ok((await call('me','GET',N)).status===401&&s.prepare('SELECT count(*) c FROM sessions WHERE user_id=?').get(nid).c===0&&!await login('nonaktif','sandi-nonaktif-1'),'akun dinonaktifkan: sesi dicabut dan tidak bisa login');
}
const A3=await login('tu','sandi-dummy-123');

/* ---------- 5. CSRF dan metode ---------- */
{const muts=[['login','POST'],['logout','POST'],['docs','POST'],['docs/1','PATCH'],['docs/1','DELETE'],['users','POST'],['users/1','PATCH'],['subjects','POST'],['subjects/1','PATCH'],['subjects/1','DELETE'],['employees','POST'],['employees/1','PATCH'],['employees/1','DELETE']];
 const res=async hdr=>{const o=[];for(const[p,m]of muts)o.push((await call(p,m,A3,{username:'tu',password:'x'},hdr)).status);return o};
 ok((await res({Origin:'https://evil.example'})).every(x=>x===403),'CSRF: Origin asing ditolak di semua endpoint mutasi');
 ok((await res({Origin:null})).every(x=>x===403),'CSRF: tanpa Origin ditolak di semua endpoint mutasi');
 ok((await res({'X-Smara':null})).every(x=>x===403),'CSRF: tanpa header X-Smara ditolak di semua endpoint mutasi');
 ok((await res({'Sec-Fetch-Site':'cross-site'})).every(x=>x===403)&&(await res({'Sec-Fetch-Site':'same-site'})).every(x=>x===403),'CSRF: Sec-Fetch-Site lintas situs ditolak');
 ok((await call('me','GET',A3,undefined,{'Sec-Fetch-Site':'same-origin'})).status===200,'GET same-origin tetap normal');
 ok((await call('subjects','POST',A3,{name:'Sah'},{'Sec-Fetch-Site':'same-origin'})).status===200,'POST same-origin sah tetap diterima');
 for(const m of['PUT','OPTIONS','HEAD','TRACE'].filter(x=>x!=='TRACE'))ok((await call('me',m,A3)).status===405,'metode '+m+' ditolak (405)');
 ok((await call('me','POST',A3,{})).status===405&&(await call('file/1','DELETE',A3)).status===405&&(await call('stats','POST',A3,{})).status===405,'metode salah pada endpoint baca ditolak (405)');
}

/* ---------- 6. Otorisasi dokumen ---------- */
const mk=async(u,sp)=>{await call('users','POST',A3,{username:u,name:u,password:'sandi-'+u+'-12345',spaces:sp});return login(u,'sandi-'+u+'-12345')};
const G1=await mk('guru1','masuk'),G2=await mk('guru2','masuk,keluar');
await call('employees','POST',A3,{name:'Pegawai Uji',position:'Guru',kind:'guru'});
const eid=s.prepare('SELECT id FROM employees').get().id;
const idOf=async t=>s.prepare('SELECT id FROM documents WHERE title=? ORDER BY id DESC').get(t).id;
await up(G1,'masuk','a.pdf','%PDF-1.4 a',{title:'RAHASIA-G1',note:'catatan-g1'});await up(G2,'masuk','b.pdf','%PDF-1.4 b',{title:'RAHASIA-G2',note:'catatan-g2'});await up(G2,'keluar','c.pdf','%PDF-1.4 c',{title:'KELUAR-G2'});
await up(A3,'masuk','d.pdf','%PDF-1.4 d',{title:'INTERNAL-ADMIN'});await up(A3,'cpns','e.pdf','%PDF-1.4 e',{title:'SK-PEGAWAI',employee_id:eid});
const [d1,d2,d3,dA,dP]=await Promise.all(['RAHASIA-G1','RAHASIA-G2','KELUAR-G2','INTERNAL-ADMIN','SK-PEGAWAI'].map(idOf));
const titles=async(c,p)=>(await (await call(p,'GET',c)).json()).map(x=>x.title);
ok(JSON.stringify(await titles(G1,'docs'))==='["RAHASIA-G1"]','uploader hanya melihat arsipnya sendiri');
for(const p of['docs?q=RAHASIA-G2','docs?q=catatan-g2','docs?q=KELUAR','docs?space=keluar','docs?category=keluar','docs?space=pegawai','docs?category=cpns','docs?employee_id='+eid,'docs?q=INTERNAL','docs?q=SK-PEGAWAI','docs?q=Pegawai Uji'])ok((await titles(G1,p)).length===0,'uploader tak bisa mengintip arsip lain lewat: '+p);
ok((await titles(G1,'docs?q=%25')).length===0&&(await titles(G1,'docs?q=_')).length===0&&(await titles(A3,'docs?q=%25')).length===0,'karakter LIKE (% dan _) diperlakukan literal');
ok((await titles(A3,"docs?q=' OR 1=1 --")).length===0&&(await call("docs?category=x' OR '1'='1",'GET',G1)).status===200&&(await titles(G1,"docs?category=x' OR '1'='1")).length===0,'injeksi SQL pada parameter pencarian tidak berefek');
for(const[who,c]of[['guru1',G1],['guru2',G2]])for(const[nm,id]of[['milik uploader lain',who==='guru1'?d2:d1],['internal admin',dA],['kepegawaian',dP]])ok((await st(c,'file/'+id))===404,`${who} tidak bisa mengunduh arsip ${nm}`);
ok((await st(G1,'file/'+d1))===404&&(await st(G1,'file/'+d1+'?lihat'))===404,'uploader tidak bisa mengunduh arsip internal miliknya sendiri (kebijakan V4.1 dipertahankan)');
for(const id of[d1,d2,dA,dP]){ok((await call('docs/'+id,'PATCH',G1,{title:'X',public:true})).status===403&&(await call('docs/'+id,'DELETE',G1)).status===403,'uploader tak bisa ubah/hapus dokumen #'+id)}
ok((await call('docs/'+dP,'PATCH',A3,{public:true})).status===400,'admin tak bisa mempublikasikan arsip kepegawaian');
for(const p of['users','logs','stats'])ok((await st(G1,p))===403,'uploader ditolak: '+p);
ok((await (await call('me','GET',G1)).json()).employees.length===0,'uploader tidak menerima daftar pegawai');
for(const[p,m,b]of[['users','POST',{username:'xxxx',password:'x'.repeat(12)}],['users/1','PATCH',{active:false}],['subjects','POST',{name:'x'}],['employees','POST',{name:'x',position:'y',kind:'guru'}],['employees/1','DELETE']])ok((await call(p,m,G1,b)).status===403,`uploader ditolak: ${m} ${p}`);
{const un=async(p,m,b)=>(await call(p,m,'',b)).status;
 for(const p of['me','docs','stats','logs','users'])ok(await un(p,'GET')===401,'tanpa login: GET '+p+' → 401');
 for(const[p,m]of[['docs','POST'],['docs/1','PATCH'],['docs/1','DELETE'],['users','POST'],['users/1','PATCH'],['subjects','POST'],['employees','POST'],['logout','POST']])ok(await un(p,m,{})===401,`tanpa login: ${m} ${p} → 401`);
 ok(await un('file/'+dA,'GET')===404&&await un('file/'+dP,'GET')===404&&await un('file/'+d1,'GET')===404&&await un('file/0','GET')===404&&await un('file/abc','GET')===404&&await un('file/-1','GET')===404&&await un('file/1.5','GET')===404,'tanpa login: berkas internal/kepegawaian/ID aneh → 404');}
await call('docs/'+d2,'PATCH',A3,{public:true});await call('docs/'+d3,'PATCH',A3,{public:true,title:'KELUAR-G2'});
ok((await st('','file/'+d2))===200&&(await st(G1,'file/'+d2))===200&&JSON.stringify(await titles(G1,'docs'))==='["RAHASIA-G1"]','dokumen yang dipublikasikan admin bisa diunduh, tetapi tidak muncul di daftar uploader lain');
{const pub=await (await call('public')).json();ok(pub.length===2&&pub.every(x=>Object.keys(x).sort().join()==='category,date,file_name,id,title'),'daftar publik hanya memuat kolom minimal (tanpa nomor, catatan, pengunggah)');}
await call('docs/'+d2,'DELETE',A3);ok((await st('','file/'+d2))===404&&(await (await call('public')).json()).length===1,'dokumen publik yang dihapus langsung tertutup');
ok((await call('docs/'+d2,'PATCH',A3,{public:true})).status===404&&(await st('','file/'+d2))===404,'dokumen terhapus tidak bisa dipublikasikan ulang');
{s.prepare("UPDATE users SET spaces='pegawai' WHERE username='guru1'").run();
 const g=await login('guru1','sandi-guru1-12345');ok((await up(g,'cpns','z.pdf','%PDF-1.4 z',{employee_id:eid})).status===403&&(await up(g,'masuk')).status===403,'data lama: spaces "pegawai" tidak memberi hak unggah kepegawaian');
 s.prepare("INSERT INTO documents(title,category,file_key,file_name,mime,size,uploader_id)VALUES('BOCOR-PEGAWAI','cpns','k','x.pdf','application/pdf',1,?)").run(s.prepare("SELECT id FROM users WHERE username='guru1'").get().id);
 ok(!(await titles(g,'docs')).includes('BOCOR-PEGAWAI')&&!(await titles(g,'docs?space=pegawai')).length,'pertahanan berlapis: arsip kepegawaian tidak pernah masuk daftar uploader');s.prepare("UPDATE users SET spaces='masuk' WHERE username='guru1'").run();}
{const r=await call('users/'+s.prepare("SELECT id FROM users WHERE username='guru2'").get().id,'PATCH',A3,{spaces:' pegawai , masuk ,masuk, keluar '});
 ok(r.status===200&&s.prepare("SELECT spaces FROM users WHERE username='guru2'").get().spaces==='masuk,keluar','ruang unggah dinormalisasi: spasi dibuang, duplikat dan "pegawai" disaring');
 ok((await call('users/'+s.prepare("SELECT id FROM users WHERE username='guru2'").get().id,'PATCH',A3,{spaces:'masuk,rahasia'})).status===400,'nama ruang tak dikenal ditolak (400)');
 s.prepare("UPDATE users SET spaces='masuk, keluar' WHERE username='guru2'").run();const g=await login('guru2','sandi-guru2-12345');ok((await up(g,'keluar')).status===201,'data lama dengan spasi ("masuk, keluar") tetap berfungsi');}
ok((await call('users','POST',A3,{username:'guru2',name:'dup',password:'sandi-dup-12345'})).status===409,'username ganda: 409, bukan 500');
ok((await call('users/1','PATCH',A3,{username:'guru2'})).status===409,'ganti ke username yang dipakai: 409');
ok((await call('employees','POST',A3,{name:'x',position:'y',kind:'bukan'})).status===400,'jenis pegawai tak valid: 400, bukan 500');
ok((await call('docs/'+dA,'PATCH',A3,'null')).status===400&&(await call('docs/'+dA,'PATCH',A3,'[]')).status===400,'PATCH dengan body null/array: 400');
ok((await call('subjects','POST',A3,{name:'Mapel A'})).status===200&&(await call('subjects','POST',A3,{name:'Mapel B'})).status===200&&(await call('subjects/'+s.prepare("SELECT id FROM subjects WHERE name='Mapel B'").get().id,'PATCH',A3,{name:'Mapel A'})).status===409,'nama mapel ganda: 409');

/* ---------- 7. Header unduhan ---------- */
{const r=await call('file/'+dA,'GET',A3);ok(r.headers.get('Content-Disposition').startsWith('attachment')&&r.headers.get('X-Content-Type-Options')==='nosniff'&&r.headers.get('Content-Security-Policy')==="default-src 'none'; sandbox"&&r.headers.get('Cache-Control')==='no-store','unduhan: attachment, nosniff, CSP sandbox, no-store');
 const v=await call('file/'+dA+'?lihat','GET',A3);ok(v.headers.get('Content-Disposition').startsWith('inline')&&v.headers.get('Content-Security-Policy')==="frame-ancestors 'none'",'pratinjau PDF tetap inline (tanpa sandbox yang merusak penampil PDF)');
 const bad=await up(A3,'masuk','sisip\r\nX-Evil: 1\u202egpj.pdf','%PDF-1.4 q',{title:'CRLF'}),nm=s.prepare('SELECT file_name FROM documents WHERE title=?').get('CRLF').file_name;
 const dl=await call('file/'+await idOf('CRLF'),'GET',A3);ok(bad.status===201&&!/[\r\n\u202e]/.test(nm)&&!dl.headers.get('X-Evil')&&!/[\r\n]/.test(dl.headers.get('Content-Disposition')),'nama berkas: CRLF dan karakter bidi disaring, tak ada injeksi header');
 const long=await up(A3,'masuk','n'.repeat(300)+'.pdf','%PDF-1.4 q',{title:'PANJANG'});ok(long.status===201&&s.prepare('SELECT file_name FROM documents WHERE title=?').get('PANJANG').file_name.endsWith('.pdf'),'nama berkas panjang dipotong tanpa menghilangkan ekstensi');}

/* ---------- 8. Validasi unggahan non-OOXML ---------- */
const PNG=fx('tiny.png');
ok((await up(A3,'masuk','f.PDF','%PDF-1.7\n%%EOF',{title:'PDF-besar'})).status===201,'PDF dengan ekstensi huruf besar diterima');
ok((await up(A3,'masuk','f.pdf','%PDF tanpa strip')).status===415&&(await up(A3,'masuk','f.pdf',new Uint8Array(0))).status===400,'PDF tanpa header %PDF- dan berkas kosong ditolak');
ok((await up(A3,'masuk','f.png',PNG,{title:'PNG'})).status===201,'PNG asli diterima');
ok((await up(A3,'masuk','f.png',new Uint8Array([0x89,0x50,0x4e,0x47]))).status===415&&(await up(A3,'masuk','f.png',new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,0,0,0,0,0,0,0,0,0]))).status===415,'PNG dengan signature tidak lengkap/tanpa IHDR ditolak');
ok((await up(A3,'masuk','f.jpg',new Uint8Array([0xff,0xd8,0xff,0xe0,0,16,0x4a,0x46,0x49,0x46,0]),{title:'JPG'})).status===201&&(await up(A3,'masuk','f.jpeg',new Uint8Array([0xff,0xd8,0xff,0xe0]))).status===415,'JPG diterima; ekstensi .jpeg tetap tidak didukung seperti V4.1');
ok((await up(A3,'masuk','f.png',new Uint8Array([0xff,0xd8,0xff,0xe0,0,0,0,0]))).status===415&&(await up(A3,'masuk','f.jpg','%PDF-1.4 x')).status===415&&(await up(A3,'masuk','f.pdf',PNG)).status===415,'ekstensi tidak cocok dengan isi ditolak');
for(const nm of['f.exe','f.pdf.exe','f','f.','f.html','f.svg','f.docm','f.xlsm','f.zip'])ok((await up(A3,'masuk',nm,'%PDF-1.4 x')).status===415,'ekstensi ditolak: '+nm);
ok((await up(A3,'masuk','pdf.docx','%PDF-1.4 x')).status===415,'PDF berkedok .docx ditolak');
{const old=env.ALLOWED_TYPES;env.ALLOWED_TYPES='pdf';ok((await up(A3,'masuk','f.png',PNG)).status===415&&(await up(A3,'masuk','f.pdf','%PDF-1.4 x',{title:'dibatasi'})).status===201,'ALLOWED_TYPES dari konfigurasi tetap dihormati');env.ALLOWED_TYPES='constructor';ok((await up(A3,'masuk','f.constructor','%PDF-1.4 x')).status===415&&(await up(A3,'masuk','f.__proto__','x')).status===415,'ekstensi bernama properti Object tidak lolos');delete env.ALLOWED_TYPES;}
{const f=new FormData();f.set('category',new File(['masuk'],'c.txt'));f.set('title','t');f.set('file',new File(['%PDF-1.4'],'a.pdf'));ok((await call('docs','POST',A3,f)).status===400,'field "category" berupa berkas: 400, bukan 500');
 const g=new FormData();g.set('category','belajar');g.set('title','t');g.set('class','X');g.set('subject_id','abc');g.set('file',new File(['%PDF-1.4'],'a.pdf'));ok((await call('docs','POST',A3,g)).status===400,'subject_id bukan angka: 400');
 const t=new FormData();t.set('category','masuk');t.set('file','bukan berkas');ok((await call('docs','POST',A3,t)).status===400,'field "file" berupa teks: 400');
 ok((await call('docs','POST',A3,'{"a":1}',{'Content-Type':'application/json'})).status===415,'unggahan non-multipart: 415');
 ok((await call('docs','POST',A3,undefined,{'Content-Type':'multipart/form-data; boundary=x'})).status===400,'unggahan tanpa body: 400, bukan 500');
 const big=await call('docs','POST',A3,undefined,{'Content-Type':'multipart/form-data; boundary=x','Content-Length':'99999999'});ok([413,400].includes(big.status),'Content-Length raksasa tidak membuat server membaca body');
 const none=await mk('tanpaizin','');ok((await up(none,'masuk')).status===403,'uploader tanpa ruang: ditolak sebelum body dibaca');}

/* ---------- 9. Validasi DOCX/XLSX ---------- */
const CTYPE=(main,extra='')=>`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="${main[0]}" ContentType="${main[1]}"/>${extra}</Types>`;
const RELS=(t,extra='')=>`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${t}"/>${extra}</Relationships>`;
const DOCX_T='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml',XLSX_T='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
const base=(kind='docx',o={})=>kind==='docx'?[{name:'[Content_Types].xml',data:o.ct??CTYPE(['/word/document.xml',o.type??DOCX_T],o.ctExtra)},{name:'_rels/.rels',data:o.rels??RELS('word/document.xml')},{name:'word/document.xml',data:'<w:document/>'}]
 :[{name:'[Content_Types].xml',data:CTYPE(['/xl/workbook.xml',o.type??XLSX_T])},{name:'_rels/.rels',data:RELS('xl/workbook.xml')},{name:'xl/workbook.xml',data:'<workbook/>'}];
function zip(ents,o={}){const parts=[],cd=[];let off=0;
 for(const e of ents){const name=Buffer.from(e.name),ln=Buffer.from(e.localName??e.name),data=Buffer.from(e.data??''),method=e.method??8,raw=e.raw??(method===8?zlib.deflateRawSync(data):data),crc=e.crc??zlib.crc32(data),us=e.us??data.length,cs=e.cs??raw.length,fl=(e.flags??0)|(o.dd?8:0);
  const lh=Buffer.alloc(30);lh.writeUInt32LE(0x04034b50,0);lh.writeUInt16LE(20,4);lh.writeUInt16LE(fl,6);lh.writeUInt16LE(method,8);if(!o.dd){lh.writeUInt32LE(crc,14);lh.writeUInt32LE(cs,18);lh.writeUInt32LE(us,22)}lh.writeUInt16LE(ln.length,26);
  parts.push(lh,ln,raw);let len=30+ln.length+raw.length;
  if(o.dd){const dd=Buffer.alloc(16);dd.writeUInt32LE(0x08074b50,0);dd.writeUInt32LE(crc,4);dd.writeUInt32LE(cs,8);dd.writeUInt32LE(us,12);parts.push(dd);len+=16}
  const ch=Buffer.alloc(46);ch.writeUInt32LE(0x02014b50,0);ch.writeUInt16LE(20,4);ch.writeUInt16LE(20,6);ch.writeUInt16LE(fl,8);ch.writeUInt16LE(e.cmethod??method,10);ch.writeUInt32LE(crc,16);ch.writeUInt32LE(cs,20);ch.writeUInt32LE(us,24);ch.writeUInt16LE(name.length,28);ch.writeUInt32LE(e.lho??off,42);cd.push(ch,name);off+=len}
 const cdb=Buffer.concat(cd),eo=Buffer.alloc(22+(o.comment?.length||0));eo.writeUInt32LE(0x06054b50,0);eo.writeUInt16LE(ents.length,8);eo.writeUInt16LE(ents.length,10);eo.writeUInt32LE(cdb.length,12);eo.writeUInt32LE(off,16);if(o.comment){eo.writeUInt16LE(o.comment.length,20);eo.write(o.comment,22)}
 return Buffer.concat([...(o.prefix?[Buffer.from(o.prefix)]:[]),...parts,cdb,eo,...(o.suffix?[Buffer.from(o.suffix)]:[])])}
const chk=(ext,b)=>W.checkOoxml(ext,b);
const accepts=async(ext,b,t)=>{const r=await chk(ext,b);assert(r===null,t+' -> '+r);ok(true,t)};
const rejects=async(ext,b,t,re)=>{const r=await chk(ext,b);assert(r&&(!re||re.test(r)),t+' -> '+r);ok(true,t+' ['+r.slice(0,50)+']')};
for(const f of['lo.docx','pydocx.docx','pydocx_img_link.docx'])await accepts('docx',fx(f),'DOCX nyata diterima: '+f);
for(const f of['lo.xlsx','pyxlsx.xlsx','pyxlsx_chart.xlsx'])await accepts('xlsx',fx(f),'XLSX nyata diterima: '+f);
await accepts('docx',zip(base()),'DOCX minimal sintetis diterima');await accepts('xlsx',zip(base('xlsx')),'XLSX minimal sintetis diterima');
await accepts('docx',zip(base(),{dd:true}),'DOCX dengan data descriptor (flag bit 3) diterima');
await accepts('docx',zip(base().map(e=>({...e,method:0}))),'DOCX dengan entri tersimpan (tanpa kompresi) diterima');
await accepts('docx',zip([...base(),{name:'word/embeddings/Microsoft_Excel_Sheet1.xlsx',data:'x'},{name:'word/printerSettings/printerSettings1.bin',data:'x'},{name:'word/media/g.svg',data:'<svg/>'}]),'embeddings .xlsx, printerSettings.bin, media svg yang sah diterima');
await accepts('docx',zip(base('docx',{rels:RELS('word/document.xml','<Relationship Id="r2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://sekolah.sch.id" TargetMode="External"/><Relationship Id="r3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="mailto:tu@sekolah.sch.id" TargetMode="External"/>')})),'hyperlink eksternal https/mailto diterima');
await accepts('docx',zip(base('docx',{rels:RELS('/word/document.xml')})),'Target dokumen utama dengan awalan "/" diterima');
await rejects('xlsx',fx('lo.docx'),'DOCX asli dengan ekstensi .xlsx ditolak',/tidak sesuai/);
await rejects('docx',fx('pyxlsx.xlsx'),'XLSX asli dengan ekstensi .docx ditolak',/tidak sesuai/);
await rejects('docx',Buffer.concat([Buffer.from('PK\x03\x04'),Buffer.alloc(40)]),'hanya magic bytes "PK\\3\\4" tanpa struktur ZIP ditolak');
await rejects('xlsx',Buffer.from('PK\x03\x04'+'A'.repeat(5000)),'PK + sampah ditolak');
await rejects('docx',Buffer.from('PK\x05\x06'+'\0'.repeat(18)),'ZIP kosong (hanya EOCD) ditolak');
{const z=fx('lo.docx');await rejects('docx',z.subarray(0,z.length-30),'ZIP terpotong ditolak');await rejects('docx',Buffer.concat([z,Buffer.from('<?php evil ?>')]),'data tambahan setelah ZIP (polyglot) ditolak');await rejects('docx',Buffer.concat([Buffer.from('%PDF-1.4\n'),z]),'prefiks PDF + ZIP (polyglot) ditolak');await rejects('docx',zip(base(),{prefix:'JUNK'}),'data sebelum entri pertama ditolak');
 const c=Buffer.from(z);c[c.length-22+10]=0;await rejects('docx',c,'jumlah entri tidak cocok direktori ditolak');}
await rejects('docx',zip(base(),{comment:'x'.repeat(10)}).subarray(0,-1),'komentar ZIP tidak konsisten ditolak');
await rejects('docx',zip(base('docx',{type:'application/vnd.ms-word.document.macroEnabled.main+xml'})),'dokumen makro (docm) berkedok docx ditolak',/tidak sesuai/);
await rejects('docx',zip(base('docx',{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml'})),'templat (dotx) ditolak',/tidak sesuai/);
await rejects('xlsx',zip(base('xlsx',{type:'application/vnd.ms-excel.sheet.macroEnabled.main+xml'})),'xlsm berkedok xlsx ditolak',/tidak sesuai/);
await rejects('docx',zip([...base(),{name:'word/vbaProject.bin',data:'MZ'}]),'vbaProject.bin ditolak',/tidak diizinkan/);
await rejects('docx',zip([...base(),{name:'word/embeddings/oleObject1.bin',data:'x'}]),'oleObject .bin ditolak');
await rejects('docx',zip([...base(),{name:'word/embeddings/payload.exe',data:'MZ'}]),'executable di embeddings ditolak');
await rejects('docx',zip([...base(),{name:'word/activeX/activeX1.xml',data:'x'}]),'ActiveX ditolak');
await rejects('docx',zip([...base(),{name:'word/x.bin',data:'x'}]),'berkas .bin tak dikenal ditolak');
await rejects('docx',zip([...base(),{name:'../../etc/passwd',data:'x'}]),'path traversal ../ ditolak',/berbahaya/);
await rejects('docx',zip([...base(),{name:'/abs/evil.xml',data:'x'}]),'path absolut ditolak',/berbahaya/);
await rejects('docx',zip([...base(),{name:'word\\..\\evil.xml',data:'x'}]),'backslash pada nama entri ditolak',/berbahaya/);
await rejects('docx',zip([...base(),{name:'C:/evil.xml',data:'x'}]),'drive letter ditolak',/berbahaya/);
await rejects('docx',zip([...base(),{name:'word/DOCUMENT.xml',data:'x'}]),'nama entri ganda (beda huruf besar) ditolak',/ganda/);
await rejects('docx',zip([...base(),{name:'word/document.xml',data:'lain'}]),'nama entri ganda persis ditolak',/ganda/);
await rejects('docx',zip(base().map((e,i)=>i===2?{...e,flags:1}:e)),'entri terenkripsi ditolak',/terenkripsi/);
await rejects('docx',zip(base().map((e,i)=>i===2?{...e,cmethod:12}:e)),'metode kompresi tak didukung ditolak',/kompresi/);
await rejects('docx',zip(base().map((e,i)=>i===2?{...e,localName:'word/lain.xml'}:e)),'nama header lokal ≠ direktori ditolak',/tidak cocok/);
await rejects('docx',zip(base().map((e,i)=>i===2?{...e,lho:0}:e)),'entri saling tumpang tindih ditolak',/tumpang|header lokal/);
await rejects('docx',zip(base().map((e,i)=>i===0?{...e,crc:12345}:e)),'CRC [Content_Types].xml salah ditolak',/checksum|rusak/);
await rejects('docx',zip(base().map((e,i)=>i===0?{...e,us:5}:e)),'ukuran dinyatakan lebih kecil dari isi sebenarnya ditolak',/melebihi|rusak|checksum/);
await rejects('docx',zip(base().map((e,i)=>i===0?{...e,raw:Buffer.from('bukan deflate sungguhan')}:e)),'aliran deflate rusak ditolak',/rusak|checksum/);
await rejects('docx',zip([...base(),{name:'word/bomb.xml',data:'x',us:4e8,crc:0}]),'zip bomb (ukuran dinyatakan 400 MB) ditolak',/rasio/);
{const big=Buffer.alloc(120*1048576);await rejects('docx',zip([...base(),{name:'word/bomb.xml',data:big}]),'zip bomb sungguhan (120 MB nol → ~120 KB) ditolak',/rasio/);}
await rejects('docx',zip([...base(),...Array.from({length:3001},(_,i)=>({name:'p/'+i+'.xml',data:''}))]),'jumlah entri berlebihan ditolak',/jumlah/);
await rejects('docx',zip(base('docx',{ct:'<?xml version="1.0"?><!DOCTYPE t [<!ENTITY a "aaaa">]>'+CTYPE(['/word/document.xml',DOCX_T])})),'DOCTYPE/ENTITY (XXE, billion laughs) ditolak',/DOCTYPE/);
await rejects('docx',zip(base('docx',{ctExtra:'',rels:RELS('word/document.xml','<Relationship Id="x" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate" Target="https://evil.example/t.dotm" TargetMode="External"/>')})),'attachedTemplate eksternal (template injection) ditolak',/eksternal/);
await rejects('xlsx',zip([...base('xlsx'),{name:'xl/_rels/workbook.xml.rels',data:'<Relationships><Relationship Id="1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLink" Target="file:///\\\\evil\\share\\x.xlsx" TargetMode="External"/></Relationships>'}]),'externalLink ke UNC/file ditolak',/eksternal/);
await rejects('docx',zip([...base(),{name:'word/_rels/document.xml.rels',data:'<Relationships><Relationship Id="1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/></Relationships>'}]),'hyperlink javascript: ditolak',/berbahaya/);
await rejects('docx',zip([...base(),{name:'word/_rels/document.xml.rels',data:'<Relationships><Relationship Id="1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="http://evil.example/t.gif" TargetMode="External"/></Relationships>'}]),'gambar eksternal (pelacak) ditolak',/eksternal/);
await rejects('docx',zip([{name:'[Content_Types].xml',data:CTYPE(['/word/document.xml',DOCX_T])},{name:'word/document.xml',data:'<w:document/>'}]),'tanpa _rels/.rels ditolak',/wajib/);
await rejects('docx',zip([{name:'_rels/.rels',data:RELS('word/document.xml')},{name:'word/document.xml',data:'<w:document/>'}]),'tanpa [Content_Types].xml ditolak',/wajib/);
await rejects('docx',zip(base('docx',{rels:RELS('word/hilang.xml')})),'dokumen utama yang dirujuk tidak ada ditolak',/tidak ditemukan/);
await rejects('docx',zip(base('docx',{rels:RELS('word/document.xml').replace('Target="word/document.xml"','Target="word/document.xml" TargetMode="External"')})),'dokumen utama eksternal ditolak',/eksternal/);
await rejects('docx',zip([{name:'[Content_Types].xml',data:'x'.repeat(2e6)},...base().slice(1)]),'[Content_Types].xml terlalu besar ditolak',/terlalu besar/);
{const r=await chk('docx',new Uint8Array(0));ok(typeof r==='string','buffer kosong ditolak tanpa exception');}
/* end-to-end melalui endpoint unggah */
{const e2e=async(name,b,title)=>up(A3,'masuk',name,b,{title});
 const r1=await e2e('ok.docx',fx('pydocx_img_link.docx'),'E2E-DOCX2'),r2=await e2e('ok.xlsx',fx('pyxlsx_chart.xlsx'),'E2E-XLSX');
 ok(r1.status===201&&r2.status===201&&s.prepare("SELECT mime FROM documents WHERE title='E2E-DOCX2'").get().mime.includes('wordprocessingml')&&s.prepare("SELECT mime FROM documents WHERE title='E2E-XLSX'").get().mime.includes('spreadsheetml'),'unggah DOCX/XLSX sah lewat endpoint: 201 dan MIME dari server');
 const bad=await e2e('fake.docx',Buffer.concat([Buffer.from('PK\x03\x04'),Buffer.alloc(100)]),'E2E-FAKE');ok(bad.status===415&&!(await bad.json()).error.includes('PK')&&!s.prepare("SELECT 1 FROM documents WHERE title='E2E-FAKE'").get()  ,'unggah DOCX palsu: 415, tidak tersimpan, pesan aman');
 const sz=F.creates().length;await e2e('mac.docx',zip([...base(),{name:'word/vbaProject.bin',data:'x'}]),'E2E-MACRO');ok(F.creates().length===sz,'berkas ditolak tidak pernah dikirim ke Google Drive');
 ok((await e2e('x.xlsx',fx('lo.docx'),'E2E-SWAP')).status===415,'DOCX diunggah sebagai .xlsx lewat endpoint: 415');
 const guru=G1;ok((await up(guru,'masuk','g.docx',fx('lo.docx'),{title:'G-DOCX'})).status===201,'uploader biasa juga bisa mengunggah DOCX sah');}

/* ---------- 10. CSP dan header halaman ---------- */
{const r=await W.default.fetch(new Request('https://x/'),env),csp=r.headers.get('Content-Security-Policy'),d=Object.fromEntries(csp.split(';').map(x=>x.trim().split(/\s+(.*)/)).map(([k,v])=>[k,v]));
 ok(d['object-src']==="'none'"&&d['form-action']==="'self'"&&d['frame-ancestors']==="'none'"&&d['base-uri']==="'none'"&&d['default-src']==="'self'"&&d['script-src']==="'self'",'CSP: object-src none, form-action self, frame-ancestors none, base-uri none, script-src self');
 ok(!/unsafe-inline|unsafe-eval|\*|http:|data:/.test(csp.replace(/https:\/\/fonts\.g[a-z]+\.com/g,'')),'CSP: tanpa unsafe-inline/unsafe-eval/wildcard/http:/data:');
 ok(d['style-src']==="'self' https://fonts.googleapis.com"&&d['font-src']==='https://fonts.gstatic.com'&&d['connect-src']==="'self'"&&d['frame-src']==="'none'",'CSP: sumber font dan koneksi tetap minimal');
 ok(r.headers.get('X-Content-Type-Options')==='nosniff'&&r.headers.get('X-Frame-Options')==='DENY'&&/max-age=\d{7,}/.test(r.headers.get('Strict-Transport-Security'))&&r.headers.get('Referrer-Policy')==='no-referrer'&&r.headers.get('Cross-Origin-Opener-Policy')==='same-origin'&&/camera=\(\)/.test(r.headers.get('Permissions-Policy')),'header keamanan halaman: nosniff, XFO, HSTS, Referrer-Policy, COOP, Permissions-Policy');
 const j=await call('me','GET','');ok(j.headers.get('Content-Security-Policy')==="default-src 'none'; frame-ancestors 'none'"&&j.headers.get('Cache-Control')==='no-store'&&j.headers.get('Content-Type').includes('json'),'respons API: CSP ketat, no-store, JSON');
 const html=fs.readFileSync('public/index.html','utf8'),js=fs.readFileSync('public/app.js','utf8');
 ok(!/<script(?![^>]*\bsrc=)/i.test(html)&&!/\son[a-z]+\s*=/i.test(html)&&!/\sstyle\s*=/i.test(html+js)&&!/javascript:/i.test(html+js),'kompatibilitas CSP: tidak ada script inline, handler on*=, atau atribut style');
 ok(!/<(iframe|object|embed|form)\b/i.test(html)&&!/\beval\(|new Function\(/.test(js),'UI tidak memakai iframe/object/embed/eval (aman dengan CSP baru)');
 ok(!/https?:\/\/(?!fonts\.(googleapis|gstatic)\.com)/.test(html+js),'tidak ada sumber eksternal selain Google Fonts');
 ok(fs.existsSync('public/logo.png')&&/SMA Negeri 1 Marabahan/.test(fs.readFileSync('public/config.js','utf8')),'identitas sekolah dan logo tidak berubah');}

/* ---------- 11. Skrip admin ---------- */
{const run=(e,u='admintu')=>execFileSync('node',['scripts/admin.mjs',u],{env:{...process.env,...e},stdio:['ignore','pipe','pipe']}).toString();
 const sql=run({ADMIN_PASSWORD:'sandi-skrip-12345'}),hs=sql.match(/'(pbkdf2-sha256\$[^']+)'/)[1];
 ok(hs.split('$')[1]==='100000'&&sql.includes("'admin'"),'admin.mjs: hash bawaan 100.000 (aman diverifikasi Cloudflare Workers)');
 const hz=harness(W);hz.s.prepare("INSERT INTO users(username,name,pass,role)VALUES('admintu','A',?,'admin')").run(hs);
 const Z=await hz.login('admintu','sandi-skrip-12345');ok(Z&&hz.s.prepare("SELECT pass FROM users WHERE username='admintu'").get().pass.startsWith('pbkdf2-sha256$600000$'),'admin dari skrip bisa login dan hash dimigrasi ke 600.000 bila runtime mengizinkan');
 let threw=0;for(const e of[{ADMIN_PASSWORD:'pendek'},{ADMIN_PASSWORD:'sandi-skrip-12345',PBKDF2_ITERATIONS:'50'},{ADMIN_PASSWORD:'x'.repeat(1025)}])try{run(e)}catch{threw++}
 try{run({ADMIN_PASSWORD:'sandi-skrip-12345'},"a';DROP TABLE users;--")}catch{threw++}ok(threw===4,'admin.mjs menolak sandi pendek/panjang, iterasi tak valid, dan username berisi SQL');}

console.log(n,'uji keamanan lulus');
