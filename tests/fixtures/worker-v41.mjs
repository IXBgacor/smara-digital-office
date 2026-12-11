const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
export async function hashPass(p,salt=hex(crypto.getRandomValues(new Uint8Array(16)))){
 const k=await crypto.subtle.importKey('raw',enc.encode(p),'PBKDF2',false,['deriveBits']);
 return salt+':'+hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},k,256));}
const H={'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
const json=(d,s=200,h={})=>Response.json(d,{status:s,headers:{...H,...h}});
const fail=(s,m)=>{throw{s,m}};
const TYPES={pdf:['application/pdf','25504446'],docx:['application/vnd.openxmlformats-officedocument.wordprocessingml.document','504b0304'],xlsx:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','504b0304'],jpg:['image/jpeg','ffd8ff'],png:['image/png','89504e47']};
const FIELDS=['title','number','party','date','received','note'];
const clean=(v,n=300)=>String(v??'').trim().slice(0,n);
async function api(req,env,url){
 const db=env.DB,p=url.pathname.slice(5).split('/'),m=req.method,id=+p[1]||0;
 const q=(s,...a)=>db.prepare(s).bind(...a),all=async(s,...a)=>(await q(s,...a).all()).results;
 if(m!=='GET'&&(req.headers.get('Origin')!==url.origin||!req.headers.get('X-Smara')))fail(403,'Permintaan ditolak');
 const token=(req.headers.get('Cookie')||'').match(/(?:^|; )sid=([a-f0-9]+)/)?.[1];
 const u=token&&await q('SELECT u.id,u.name,u.role,u.spaces FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1',await sha(token),Date.now()).first();
 const log=(a,t,uid=u?.id)=>q('INSERT INTO activity_logs(user_id,action,target)VALUES(?,?,?)',uid,a,String(t)).run();
 const auth=()=>u||fail(401,'Silakan masuk'),admin=()=>auth().role==='admin'||fail(403,'Hanya admin');
 const cookie=(v,age)=>({'Set-Cookie':`sid=${v}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`});
 if(p[0]==='login'&&m==='POST'){
  const b=await req.json(),key=req.headers.get('CF-Connecting-IP')||'lokal',now=Date.now();
  await q('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN reset<? THEN 1 ELSE n+1 END,reset=CASE WHEN reset<? THEN excluded.reset ELSE reset END',key,now+9e5,now,now).run();
  if((await q('SELECT n FROM attempts WHERE key=?',key).first()).n>10)fail(429,'Terlalu banyak percobaan. Coba lagi 15 menit.');
  const x=await q('SELECT * FROM users WHERE username=? AND active=1',clean(b.username)).first();
  const h=await hashPass(String(b.password).slice(0,200),x?.pass.split(':')[0]||'x');
  if(!x||h!==x.pass)fail(401,'Nama pengguna atau kata sandi salah');
  const t=hex(crypto.getRandomValues(new Uint8Array(32)));
  await q('INSERT INTO sessions VALUES(?,?,?)',await sha(t),x.id,now+288e5).run();await q('UPDATE attempts SET n=n-1 WHERE key=?',key).run();await log('login',x.username,x.id);
  return json({ok:1},200,cookie(t,28800));}
 if(p[0]==='logout'&&m==='POST'){auth();await q('DELETE FROM sessions WHERE token=?',await sha(token)).run();await log('logout','');return json({ok:1},200,cookie('',0));}
 if(p[0]==='public')return json(await all("SELECT d.id,d.title,c.name category,d.date,d.file_name FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.public=1 AND d.deleted=0 AND c.space!='pegawai' ORDER BY d.id DESC LIMIT 200"));
 if(p[0]==='file'){
  const d=await q('SELECT d.*,c.space FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.id=? AND d.deleted=0',id).first();
  if(!d||!((d.public&&d.space!=='pegawai')||u?.role==='admin'))fail(404,'Tidak ditemukan');
  const o=await env.FILES.get(d.file_key);if(!o)fail(404,'Berkas hilang');
  if(u)await log('unduh',id);
  const inline=url.searchParams.has('lihat')&&d.mime==='application/pdf';
  return new Response(o.body,{headers:{...H,'Content-Type':d.mime,'Content-Disposition':`${inline?'inline':'attachment'}; filename*=UTF-8''${encodeURIComponent(d.file_name)}`}});}
 auth();
 if(p[0]==='me'){const a=u.role==='admin';return json({user:u,categories:await all('SELECT * FROM document_categories'),subjects:await all('SELECT id,name FROM subjects WHERE deleted=0 ORDER BY name'),employees:a?await all('SELECT id,name,position,kind FROM employees WHERE deleted=0 ORDER BY name'):[]});}
 if(p[0]==='docs'&&m==='GET'){
  const w=['d.deleted=0'],a=[];
  if(u.role!=='admin'){w.push('d.uploader_id=?');a.push(u.id);}
  for(const[k,c]of[['space','c.space'],['category','d.category'],['class','d.class'],['subject_id','d.subject_id'],['employee_id','d.employee_id']]){const v=url.searchParams.get(k);if(v){w.push(c+'=?');a.push(v);}}
  const s=clean(url.searchParams.get('q'));
  if(s){const f=['d.title','d.number','d.created','c.name','s.name'];if(u.role==='admin')f.push('e.name');w.push('('+f.map(x=>x+' LIKE ?').join(' OR ')+')');a.push(...f.map(()=>`%${s}%`));}
  return json(await all(`SELECT d.id,d.category cat,d.class,d.subject_id,d.employee_id,d.title,d.number,d.party,d.date,d.received,d.note,d.file_name,d.mime,d.public,d.created,c.name category,s.name subject,x.name uploader,r.status FROM documents d JOIN document_categories c ON c.id=d.category JOIN users x ON x.id=d.uploader_id LEFT JOIN subjects s ON s.id=d.subject_id LEFT JOIN employees e ON e.id=d.employee_id LEFT JOIN upload_submissions r ON r.document_id=d.id WHERE ${w.join(' AND ')} ORDER BY d.id DESC LIMIT 200`,...a));}
 if(p[0]==='docs'&&m==='POST'){
  const max=(+env.MAX_MB||10)*1048576;
  const parts=[];let len=0;for await(const x of req.body){len+=x.length;if(len>max+1e5)fail(413,'Berkas terlalu besar');parts.push(x);}
  const f=await new Response(new Blob(parts),{headers:{'Content-Type':req.headers.get('Content-Type')}}).formData().catch(()=>fail(400,'Formulir tidak valid')),file=f.get('file'),c=await q('SELECT * FROM document_categories WHERE id=?',f.get('category')).first();
  if(!c||!file?.size)fail(400,'Kategori dan berkas wajib diisi');
  if(u.role!=='admin'&&!u.spaces.split(',').includes(c.space))fail(403,'Anda tidak diizinkan mengunggah ke ruang ini');
  if(file.size>max)fail(413,'Berkas terlalu besar');
  const ext=file.name.split('.').pop().toLowerCase(),t=(env.ALLOWED_TYPES||'pdf,docx,xlsx,jpg,png').split(',').includes(ext)&&TYPES[ext];
  const buf=await file.arrayBuffer();
  if(!t||!hex(buf.slice(0,4)).startsWith(t[1]))fail(415,'Jenis berkas tidak diizinkan atau isinya tidak sesuai');
  const v=FIELDS.map(k=>clean(f.get(k)));if(!v[0])fail(400,'Judul/perihal wajib diisi');
  let cls=null,sub=null,emp=null;
  if(c.space==='belajar'){cls=f.get('class');sub=+f.get('subject_id');if(!['X','XI','XII'].includes(cls)||!await q('SELECT 1 FROM subjects WHERE id=? AND deleted=0',sub).first())fail(400,'Pilih kelas dan mata pelajaran');}
  if(c.space==='pegawai'){admin();emp=+f.get('employee_id');if(!await q('SELECT 1 FROM employees WHERE id=? AND deleted=0',emp).first())fail(400,'Pilih pegawai');}
  const key=crypto.randomUUID(),name=clean(file.name.replace(/[\x00-\x1f\x7f\\/"]/g,'_'),150);
  await env.FILES.put(key,buf);let nid;
  try{const[r]=await db.batch([q(`INSERT INTO documents(${FIELDS},category,class,subject_id,employee_id,file_key,file_name,mime,size,uploader_id)VALUES(${Array(15).fill('?')})`,...v,c.id,cls,sub,emp,key,name,t[0],file.size,u.id),
   q('INSERT INTO upload_submissions(document_id,user_id,status)VALUES(last_insert_rowid(),?,?)',u.id,u.role==='admin'?'diterima':'menunggu')]);nid=r.meta.last_row_id;}
  catch(e){await env.FILES.delete(key);throw e;}
  await log('unggah',nid);return json({id:nid},201);}
 admin();
 if(p[0]==='docs'&&id){
  const d=await q('SELECT d.*,c.space FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.id=?',id).first();if(!d)fail(404,'Tidak ditemukan');
  if(m==='DELETE')await q('UPDATE documents SET deleted=1,public=0 WHERE id=?',id).run();
  else{const b=await req.json();
   if('public'in b){if(b.public&&d.space==='pegawai')fail(400,'Dokumen kepegawaian tidak boleh dipublikasikan');await q('UPDATE documents SET public=? WHERE id=?',b.public?1:0,id).run();}
   if('title'in b)await q('UPDATE documents SET title=?,number=?,note=? WHERE id=?',clean(b.title)||d.title,clean(b.number),clean(b.note),id).run();
   if(b.accept)await q("UPDATE upload_submissions SET status='diterima' WHERE document_id=?",id).run();}
  await log(m==='DELETE'?'hapus':'ubah',id);return json({ok:1});}
 if(p[0]==='stats')return json(await q("SELECT (SELECT count(*) FROM documents WHERE deleted=0) total,(SELECT count(*) FROM upload_submissions r JOIN documents d ON d.id=r.document_id WHERE d.deleted=0 AND r.status='menunggu') menunggu").first());
 if(p[0]==='logs')return json(await all('SELECT l.created,x.name,l.action,l.target FROM activity_logs l LEFT JOIN users x ON x.id=l.user_id ORDER BY l.id DESC LIMIT 100'));
 if(p[0]==='users'){
  if(m==='GET')return json(await all('SELECT id,username,name,role,spaces,active FROM users'));
  const b=await req.json();
  if(m==='PATCH'){if(id===u.id&&'active'in b&&!b.active)fail(400,'Tidak bisa menonaktifkan akun sendiri');const o=await q('SELECT * FROM users WHERE id=?',id).first();if(!o)fail(404,'Tidak ditemukan');
   await q('UPDATE users SET name=?,username=?,spaces=?,active=? WHERE id=?',clean(b.name)||o.name,clean(b.username)||o.username,'spaces'in b?clean(b.spaces):o.spaces,'active'in b?(b.active?1:0):o.active,id).run();if('active'in b&&!b.active)await q('DELETE FROM sessions WHERE user_id=?',id).run();}
  else{if(!clean(b.username)||String(b.password).length<12)fail(400,'Isi nama pengguna dan sandi minimal 12 karakter');await q('INSERT INTO users(username,name,pass,role,spaces)VALUES(?,?,?,?,?)',clean(b.username),clean(b.name),await hashPass(b.password),b.role==='admin'?'admin':'uploader',clean(b.spaces)).run();}
  await log('akun',id||b.username);return json({ok:1});}
 if(p[0]==='subjects'||p[0]==='employees'){
  const t=p[0];
  if(m==='DELETE')await q(`UPDATE ${t} SET deleted=1 WHERE id=?`,id).run();
  else{const b=await req.json(),cols=t==='subjects'?['name']:['name','position','kind'],v=cols.map(k=>clean(b[k]));if(v.some(x=>!x))fail(400,'Lengkapi isian');
   if(m==='PATCH')await q(`UPDATE ${t} SET ${cols.map(c=>c+'=?')} WHERE id=?`,...v,id).run();else await q(`INSERT INTO ${t}(${cols})VALUES(${cols.map(()=>'?')})${t==='subjects'?' ON CONFLICT(name) DO UPDATE SET deleted=0':''}`,...v).run();}
  await log(t,id);return json({ok:1});}
 fail(404,'Tidak ditemukan');}
export default{async fetch(req,env){const url=new URL(req.url);
 if(!url.pathname.startsWith('/api/')){const a=await env.ASSETS.fetch(req),h=new Headers(a.headers);h.set('Content-Security-Policy',"default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'");h.set('X-Content-Type-Options','nosniff');return new Response(a.body,{status:a.status,headers:h});}
 try{return await api(req,env,url)}catch(e){if(!e.s)console.error(e);return json({error:e.m||'Terjadi kesalahan. Periksa isian lalu coba lagi.'},e.s||500)}}};
