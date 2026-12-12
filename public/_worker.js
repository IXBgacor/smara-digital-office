const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''),unhex=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));

/* ===== Kata sandi (PBKDF2-SHA256) =====
   Format baru : pbkdf2-sha256$<iterasi>$<salt hex>$<hash hex>
   Format lama : <salt hex>:<hash hex>  (V4.1, 100.000 iterasi) tetap bisa diverifikasi dan dimigrasi saat login berhasil.
   Cloudflare Workers menolak PBKDF2 di atas 100.000 iterasi (NotSupportedError); Node/wrangler dev tidak.
   Karena itu iterasi dicatat per hash, target 600.000 dipakai bila runtime mengizinkan, dan turun ke 100.000
   (bukan gagal) bila runtime menolak. Hash yang tidak bisa diverifikasi runtime TIDAK ditulis oleh jalur migrasi. */
export const PBKDF2_TARGET=600000,PBKDF2_LEGACY=100000,MAXPW=1024;
let iterCap=Infinity;
const pbkdf2=async(pw,salt,iterations)=>{const k=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},k,256))};
export async function hashPass(p,{salt=hex(crypto.getRandomValues(new Uint8Array(16))),iterations=PBKDF2_TARGET}={}){
 let n=Math.min(iterations,iterCap);
 for(;;){try{return`pbkdf2-sha256$${n}$${salt}$${await pbkdf2(p,unhex(salt),n)}`}
  catch(e){if(e?.name!=='NotSupportedError'||n<=PBKDF2_LEGACY)throw e;console.warn('PBKDF2 dibatasi runtime, memakai',PBKDF2_LEGACY);iterCap=n=PBKDF2_LEGACY}}}
export function parseHash(s){s=String(s??'');let m=s.match(/^pbkdf2-sha256\$(\d{1,8})\$([0-9a-f]{16,128})\$([0-9a-f]{64})$/);
 if(m&&+m[1]>=1000)return{iter:+m[1],salt:m[2],hash:m[3],legacy:false};
 m=s.match(/^([^:$]+):([0-9a-f]{64})$/);return m?{iter:PBKDF2_LEGACY,salt:m[1],hash:m[2],legacy:true}:null}
const same=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
export async function verifyPass(stored,p){const h=parseHash(stored);if(!h)return{ok:false};
 try{return{ok:same(await pbkdf2(p,h.legacy?enc.encode(h.salt):unhex(h.salt),h.iter),h.hash),h}}
 catch(e){console.error('PBKDF2 tidak dapat dijalankan',h.iter,e?.name);return{ok:false,error:true,h}}}

/* ===== Validasi berkas ===== */
const TYPES={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',jpg:'image/jpeg',png:'image/png'};
const OOXML={docx:['application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'],xlsx:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml']};
const ZL={entries:3000,total:3e8,ratio:250,part:1<<20,rels:400,relsBytes:8<<20};
const BAD_NAME=/(^|\/)vbaProject[^/]*$|vbaData|(^|\/)activeX\/|(^|\/)macrosheets\/|oleObject[^/]*$|\.(exe|dll|com|scr|bat|cmd|ps1|vbs|vbe|js|jse|jar|msi|hta|lnk|sh|html?|swf|php|py|wsf)$/i;
const no=bad=>{throw{bad}};
const crcT=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[i]=c>>>0}return t})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=crcT[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
const tags=(x,n)=>x.match(new RegExp(`<${n}\\b[^>]*>`,'g'))||[];
const attr=(t,n)=>{const m=t.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));return m?(m[1]??m[2]):undefined};
function zipDir(b){
 const n=b.length,dv=new DataView(b.buffer,b.byteOffset,n),u16=o=>dv.getUint16(o,true),u32=o=>dv.getUint32(o,true);
 if(n<22||u32(0)!==0x04034b50)no('bukan arsip ZIP yang diawali entri berkas');
 let e=-1;for(let i=n-22;i>=Math.max(0,n-22-65535);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===n){e=i;break}
 if(e<0)no('penutup ZIP tidak ditemukan atau ada data tambahan di akhir');
 if(u16(e+4)||u16(e+6)||u16(e+8)!==u16(e+10))no('ZIP multi-bagian tidak didukung');
 const count=u16(e+10),cdSize=u32(e+12),cdOff=u32(e+16);
 if(count===0xFFFF||cdOff===0xFFFFFFFF||cdSize===0xFFFFFFFF)no('ZIP64 tidak didukung');
 if(!count||count>ZL.entries)no('jumlah entri ZIP tidak wajar');
 if(cdOff+cdSize!==e)no('direktori ZIP tidak konsisten');
 const dec=new TextDecoder('utf-8',{fatal:true}),ents=[],seen=new Set();let p=cdOff,total=0;
 for(let i=0;i<count;i++){
  if(p+46>e||u32(p)!==0x02014b50)no('direktori ZIP rusak');
  const fl=u16(p+8),method=u16(p+10),crc=u32(p+16),cs=u32(p+20),us=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),dk=u16(p+34),lho=u32(p+42);
  if(p+46+nl+xl+cl>e)no('direktori ZIP rusak');
  let name;try{name=dec.decode(b.subarray(p+46,p+46+nl))}catch{no('nama entri tidak valid')}
  p+=46+nl+xl+cl;
  if(!name||name.length>260||/[\x00-\x1f\\]/.test(name)||/^(\/|[a-zA-Z]:)/.test(name)||name.split('/').includes('..'))no('nama entri berbahaya: '+name.slice(0,60));
  const lc=name.toLowerCase();if(seen.has(lc))no('nama entri ganda');seen.add(lc);
  if(BAD_NAME.test(name)||(/\.bin$/i.test(name)&&!/(printerSettings|customProperty)\d*\.bin$/i.test(name))||(/(^|\/)embeddings\//i.test(name)&&!name.endsWith('/')&&!/\.(xlsx|docx|csv)$/i.test(name)))no('bagian tidak diizinkan: '+name.slice(0,60));
  if(fl&0x41)no('entri terenkripsi tidak diizinkan');
  if(method!==0&&method!==8)no('metode kompresi tidak didukung');
  if(cs===0xFFFFFFFF||us===0xFFFFFFFF||dk)no('ZIP64 tidak didukung');
  if(method===0&&cs!==us)no('ukuran entri tidak konsisten');
  if(lho+30>cdOff||u32(lho)!==0x04034b50)no('header lokal rusak');
  const lnl=u16(lho+26),lxl=u16(lho+28),ds=lho+30+lnl+lxl;
  if(lnl!==nl||dec.decode(b.subarray(lho+30,lho+30+lnl))!==name)no('header lokal tidak cocok dengan direktori');
  if(ds+cs>cdOff)no('data entri melewati batas');
  total+=us;ents.push({name,method,crc,cs,us,lho,ds,end:ds+cs});
 }
 if(p!==e)no('direktori ZIP tidak konsisten');
 if(total>ZL.total||total>ZL.ratio*n+2e6)no('rasio kompresi tidak wajar (indikasi zip bomb)');
 const s=[...ents].sort((a,c)=>a.lho-c.lho);if(s[0].lho!==0)no('ada data sebelum entri pertama');
 for(let i=1;i<s.length;i++)if(s[i].lho<s[i-1].end)no('entri ZIP saling tumpang tindih');
 return new Map(ents.map(x=>[x.name,x]));
}
async function zipPart(b,en,max){
 if(en.us>max)no('bagian terlalu besar: '+en.name.slice(0,60));
 const raw=b.subarray(en.ds,en.ds+en.cs);let out;
 if(en.method===0)out=raw.slice();
 else{const t=new DataView(new ArrayBuffer(8));t.setUint32(0,en.crc,true);t.setUint32(4,en.us,true);
  const rd=new Blob([Uint8Array.of(0x1f,0x8b,8,0,0,0,0,0,0,255),raw,t.buffer]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),ch=[];let len=0;
  try{for(;;){const{done,value}=await rd.read();if(done)break;len+=value.length;if(len>en.us)no('isi melebihi ukuran yang dinyatakan: '+en.name.slice(0,60));ch.push(value)}}
  catch(x){if(x?.bad)throw x;no('bagian rusak: '+en.name.slice(0,60))}
  out=new Uint8Array(len);let o=0;for(const c of ch){out.set(c,o);o+=c.length}}
 if(out.length!==en.us||crc32(out)!==en.crc)no('checksum tidak cocok: '+en.name.slice(0,60));
 return new TextDecoder().decode(out);
}
export async function checkOoxml(ext,input){
 try{
  const b=input instanceof Uint8Array?input:new Uint8Array(input),names=zipDir(b);
  const get=async n=>{const e=names.get(n);if(!e)no('bagian wajib tidak ada: '+n);return zipPart(b,e,ZL.part)};
  const xml=async n=>{const t=await get(n);if(/<!DOCTYPE|<!ENTITY/i.test(t))no('DOCTYPE/ENTITY tidak diizinkan di '+n);return t};
  const ct=await xml('[Content_Types].xml'),def=new Map(),ovr=new Map();
  for(const t of tags(ct,'Default'))def.set((attr(t,'Extension')||'').toLowerCase(),attr(t,'ContentType'));
  for(const t of tags(ct,'Override'))ovr.set(attr(t,'PartName'),attr(t,'ContentType'));
  const root=await xml('_rels/.rels'),mr=tags(root,'Relationship').find(t=>/\/officeDocument$/.test(attr(t,'Type')||''));
  if(!mr)no('dokumen utama tidak dideklarasikan');
  if(/^external$/i.test(attr(mr,'TargetMode')||''))no('dokumen utama tidak boleh eksternal');
  const target=(attr(mr,'Target')||'').replace(/^\//,'');
  if(!target||!names.has(target))no('dokumen utama tidak ditemukan');
  const type=ovr.get('/'+target)??def.get((target.split('.').pop()||'').toLowerCase());
  if(!OOXML[ext].includes(type))no(`jenis konten dokumen utama (${String(type).slice(0,90)}) tidak sesuai dengan .${ext}`);
  let rels=0,bytes=0;
  for(const[n,e]of names)if(n.endsWith('.rels')){
   if(++rels>ZL.rels||(bytes+=e.us)>ZL.relsBytes)no('terlalu banyak relasi');
   for(const t of tags(await xml(n),'Relationship'))if(/^external$/i.test(attr(t,'TargetMode')||'')){
    const ty=attr(t,'Type')||'',tg=attr(t,'Target')||'';
    if(!/\/hyperlink$/.test(ty))no('relasi eksternal tidak diizinkan di '+n);
    if(/^\s*(javascript|vbscript|data|file):/i.test(tg)||/^\s*[\\/]{2}/.test(tg))no('tautan berbahaya di '+n);}}
  return null;
 }catch(e){if(e?.bad)return e.bad;console.error(e);return'berkas tidak dapat diperiksa'}
}
const hasSig=(b,s,o=0)=>b.length>=o+s.length&&s.every((x,i)=>b[o+i]===x);
export async function checkFile(ext,buf){
 const b=new Uint8Array(buf);
 if(ext==='pdf')return hasSig(b,[0x25,0x50,0x44,0x46,0x2d])?null:'bukan PDF';
 if(ext==='jpg')return hasSig(b,[0xff,0xd8,0xff])?null:'bukan JPEG';
 if(ext==='png')return hasSig(b,[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])&&hasSig(b,[0x49,0x48,0x44,0x52],12)?null:'bukan PNG';
 if(ext==='docx'||ext==='xlsx')return checkOoxml(ext,b);
 return'jenis tidak dikenal';
}

/* ===== Penyimpanan: Google Drive (satu-satunya backend) =====
   Memerlukan Worker Secrets GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN. Tanpa itu, semua operasi berkas gagal dengan
   pesan jelas (503); tidak ada fallback ke penyimpanan lain. Scope OAuth: drive.file (hanya berkas buatan aplikasi ini).
   Berkas Drive tidak pernah dibagikan/dipublikasikan; semua unduhan lewat Worker setelah otorisasi D1.
   Dokumen lama berstatus storage<>'drive' (dulu di R2) tidak dapat dibaca; metadata dibiarkan, lihat GET /api/storage/status. */
const sfail=(s,m,detail,extra)=>{if(detail)console.error('Drive:',detail);throw{s,m,...extra}};
const G={token:'https://oauth2.googleapis.com/token',api:'https://www.googleapis.com/drive/v3',up:'https://www.googleapis.com/upload/drive/v3'};
const NEEDED=['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_REFRESH_TOKEN'],missing=env=>NEEDED.filter(k=>!env[k]),driveReady=env=>!missing(env).length;
const needDrive=env=>driveReady(env)||sfail(503,'Penyimpanan Google Drive belum dikonfigurasi. Hubungi admin sekolah.','secret belum lengkap: '+missing(env).join(','));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let tokCache=null,tokFlight=null;
async function accessToken(env,force){
 needDrive(env);
 if(!force&&tokCache&&tokCache.exp>Date.now()+6e4)return tokCache.v;
 if(tokFlight)return tokFlight;
 tokFlight=(async()=>{try{
  let r;try{r=await fetch(G.token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,refresh_token:env.GOOGLE_REFRESH_TOKEN,grant_type:'refresh_token'}),signal:AbortSignal.timeout(15000)})}
  catch(e){sfail(503,'Tidak dapat menghubungi Google. Coba lagi beberapa saat lagi.','token: '+(e?.name||'jaringan'))}
  const j=await r.json().catch(()=>({}));
  if(!r.ok||typeof j.access_token!=='string'){tokCache=null;sfail(503,'Akses ke Google Drive ditolak. Hubungi admin sekolah.',`token HTTP ${r.status} ${String(j.error||'').slice(0,40)}`)}
  tokCache={v:j.access_token,exp:Date.now()+(+j.expires_in>0?+j.expires_in:3600)*1000};return tokCache.v;
 }finally{tokFlight=null}})();
 return tokFlight}
async function driveErr(r,notFound){
 const j=await r.json().catch(()=>({})),reason=String(j?.error?.errors?.[0]?.reason||j?.error?.status||'').slice(0,60),d=`${r.status} ${reason}`;
 if(r.status===404)sfail(404,notFound||'Berkas hilang',d,{nf:true});
 if(r.status===403&&/storageQuotaExceeded|quotaExceeded/i.test(reason)&&!/rate/i.test(reason))sfail(507,'Kuota Google Drive penuh. Hubungi admin sekolah.',d);
 if(r.status===429||(r.status===403&&/rate|limit/i.test(reason)))sfail(503,'Google Drive sedang sibuk. Coba lagi beberapa saat lagi.',d);
 if(r.status===401||r.status===403)sfail(503,'Akses ke Google Drive ditolak. Hubungi admin sekolah.',d);
 sfail(502,'Google Drive sedang bermasalah. Coba lagi beberapa saat lagi.',d)}
// idem=false (unggah baru): hanya diulang bila ditolak karena batas laju, tidak pernah setelah 5xx/jaringan (mencegah berkas ganda).
async function gd(env,url,o={},{idem=true,nf}={}){
 let refreshed=false,tries=0;
 for(;;){
  const tk=await accessToken(env);let r;
  try{r=await fetch(url,{...o,headers:{...o.headers,Authorization:'Bearer '+tk},signal:AbortSignal.timeout(30000)})}
  catch(e){if(idem&&tries<2){await sleep(300*2**tries++);continue}sfail(503,'Tidak dapat menghubungi Google Drive. Coba lagi.','jaringan: '+(e?.name||''))}
  if(r.ok)return r;
  if(r.status===401&&!refreshed){refreshed=true;tokCache=null;continue}
  const txt=await r.clone().json().catch(()=>({})),reason=String(txt?.error?.errors?.[0]?.reason||'');
  const retriable=r.status===429||(r.status===403&&/rate/i.test(reason))||(idem&&r.status>=500);
  if(retriable&&tries<2){await sleep(300*2**tries++);continue}
  return driveErr(r,nf)}}
const okId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{6,128}$/.test(s)?s:sfail(502,'Data penyimpanan tidak valid','id tidak valid');
const qesc=s=>s.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
// Struktur Drive: <DRIVE_ROOT_NAME> / <RUANG> / [kategori]. Surat Masuk dan Surat Keluar hanya punya satu kategori sehingga berkas langsung di folder ruang.
// ID folder disimpan di D1 (drive_folders); folder dicari berdasarkan nama sebelum dibuat sehingga tidak ada folder ganda.
const ROOT_DEFAULT='SMARA DIGITAL OFFICE',SPACE_DIR={masuk:'SURAT MASUK',keluar:'SURAT KELUAR',penting:'DOKUMEN PENTING',belajar:'ADMINISTRASI PEMBELAJARAN',pegawai:'ADMINISTRASI KEPEGAWAIAN'},FLAT_SPACES=['masuk','keluar'];
async function driveFolder(env,key,name,parent){
 const read=()=>env.DB.prepare('SELECT folder_id FROM drive_folders WHERE key=?').bind(key).first();
 let row=await read();if(row)return okId(row.folder_id);
 const qy=`name='${qesc(name)}' and mimeType='application/vnd.google-apps.folder' and trashed=false`+(parent?` and '${okId(parent)}' in parents`:'');
 let id=(await(await gd(env,`${G.api}/files?q=${encodeURIComponent(qy)}&fields=files(id)&pageSize=1`)).json()).files?.[0]?.id,made=false;
 if(!id){id=(await(await gd(env,`${G.api}/files?fields=id`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:'application/vnd.google-apps.folder',...(parent?{parents:[parent]}:{})})},{idem:false})).json()).id;made=true}
 okId(id);await env.DB.prepare('INSERT OR IGNORE INTO drive_folders(key,folder_id)VALUES(?,?)').bind(key,id).run();
 const won=okId((await read()).folder_id);
 if(made&&won!==id)await driveTrash(env,id).catch(()=>0);   // permintaan lain menang balapan membuat folder yang sama: buang duplikat kosong milik kita
 return won}
async function driveDir(env,cat){
 const root=await driveFolder(env,'root',env.DRIVE_ROOT_NAME||ROOT_DEFAULT),sd=SPACE_DIR[cat.space];
 if(!sd)return driveFolder(env,'cat:'+cat.id,cat.name,root);
 const sp=await driveFolder(env,'space:'+cat.space,sd,root);
 return FLAT_SPACES.includes(cat.space)?sp:driveFolder(env,'cat:'+cat.id,cat.name,sp)}
async function drivePut(env,cat,buf,mime,ext){
 const once=async()=>{
  const fid=await driveDir(env,cat),b='smara'+hex(crypto.getRandomValues(new Uint8Array(12)));
  const head=enc.encode(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({name:crypto.randomUUID()+'.'+ext,parents:[fid],appProperties:{app:'smara'}})}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n`),tail=enc.encode(`\r\n--${b}--`),data=new Uint8Array(buf),body=new Uint8Array(head.length+data.length+tail.length);
  body.set(head);body.set(data,head.length);body.set(tail,head.length+data.length);
  const j=await(await gd(env,`${G.up}/files?uploadType=multipart&fields=id,size`,{method:'POST',headers:{'Content-Type':`multipart/related; boundary=${b}`},body},{idem:false})).json();
  if(typeof j.id!=='string'||+j.size!==data.length){if(typeof j.id==='string')await driveTrash(env,j.id).catch(()=>0);sfail(502,'Berkas gagal tersimpan dengan utuh. Coba lagi.','ukuran/ID tidak cocok')}
  return okId(j.id)};
 try{return await once()}
 catch(e){if(!e.nf)throw e;await env.DB.prepare("DELETE FROM drive_folders WHERE key IN('root',?,?)").bind('space:'+cat.space,'cat:'+cat.id).run();   // folder dihapus/dipindah di Drive: cari/buat ulang sekali
  try{return await once()}catch(e2){if(e2.nf)sfail(502,'Folder penyimpanan tidak tersedia. Hubungi admin sekolah.','folder tidak ditemukan');throw e2}}}
const driveTrash=(env,id)=>gd(env,`${G.api}/files/${encodeURIComponent(okId(id))}?fields=id`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{"trashed":true}'});
const onDrive=d=>d.storage==='drive'&&!!d.drive_file_id;
async function storeGet(env,d){
 if(!onDrive(d))fail(410,'Berkas ini adalah arsip lama yang belum dipindahkan ke Google Drive. Hubungi admin sekolah untuk memulihkannya.');
 needDrive(env);
 return(await gd(env,`${G.api}/files/${encodeURIComponent(okId(d.drive_file_id))}?alt=media`,{},{nf:'Berkas hilang'})).body}
async function readForm(req,max){
 if(!/^multipart\/form-data\s*;/i.test(req.headers.get('Content-Type')||''))fail(415,'Format unggahan tidak valid');
 if(+req.headers.get('Content-Length')>max+1e5)fail(413,'Berkas terlalu besar');
 if(!req.body)fail(400,'Formulir tidak valid');
 const parts=[];let len=0;for await(const x of req.body){len+=x.length;if(len>max+1e5)fail(413,'Berkas terlalu besar');parts.push(x);}
 return new Response(new Blob(parts),{headers:{'Content-Type':req.headers.get('Content-Type')}}).formData().catch(()=>fail(400,'Formulir tidak valid'))}
async function prepFile(file,env,max){
 if(file.size>max)fail(413,'Berkas terlalu besar');
 const nm=String(file.name||''),ext=nm.includes('.')?nm.split('.').pop().toLowerCase():'',allowed=(env.ALLOWED_TYPES||'pdf,docx,xlsx,jpg,png').split(',').map(x=>x.trim());
 if(!allowed.includes(ext)||!Object.hasOwn(TYPES,ext))fail(415,'Jenis berkas tidak diizinkan atau isinya tidak sesuai');
 const buf=await file.arrayBuffer(),why=await checkFile(ext,buf);
 if(why){console.warn('unggahan ditolak:',ext,why);fail(415,ext==='docx'||ext==='xlsx'?'Berkas tidak valid atau memuat konten yang tidak diizinkan. Simpan ulang dari Word/Excel lalu coba lagi.':'Jenis berkas tidak diizinkan atau isinya tidak sesuai')}
 const safe=nm.replace(/[\x00-\x1f\x7f\\/"\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'_');
 return{ext,buf,mime:TYPES[ext],size:file.size,name:safe.length>150?safe.slice(0,150-ext.length-1)+'.'+ext:safe}}
async function saveNew(env,cat,x){   // -> {drive,key,sha}
 needDrive(env);const id=await drivePut(env,cat,x.buf,x.mime,x.ext);
 return{drive:id,key:'drive:'+id,sha:hex(await crypto.subtle.digest('SHA-256',x.buf))}}
const dropNew=async(env,s)=>{try{await driveTrash(env,s.drive)}catch(e){console.error('pembersihan berkas gagal',e?.m||e?.name)}};
const schemaErr=(e,s)=>{if(/no such (column|table)/i.test(e?.message||''))return{...s,s:503,m:'Database belum dimigrasi (jalankan migrasi terbaru di folder migrations/). Hubungi admin sekolah.'}};

/* ===== API ===== */
const API_CSP="default-src 'none'; frame-ancestors 'none'";
const H={'X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':API_CSP};
const PAGE_CSP="default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; connect-src 'self'; frame-src 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; upgrade-insecure-requests";
const PAGE_H={'Content-Security-Policy':PAGE_CSP,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Strict-Transport-Security':'max-age=31536000','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','Cross-Origin-Opener-Policy':'same-origin'};
const json=(d,s=200,h={})=>{const{cookies,...o}=h,r=Response.json(d,{status:s,headers:{...H,...o}});for(const c of cookies||[])r.headers.append('Set-Cookie',c);return r};
const fail=(s,m)=>{throw{s,m}};
const FIELDS=['title','number','party','date','received','note'],SPACES=['masuk','keluar','penting','kurikulum','kesiswaan','belajar','pegawai'];
const YEARS=['2023/2024','2024/2025','2025/2026','2026/2027'],LEVELS=['Sekolah','Kecamatan','Kabupaten','Provinsi','Nasional','Internasional'];   // V6: tahun pelajaran dan tingkat prestasi yang diizinkan
const clean=(v,n=300)=>String(v??'').trim().slice(0,n);
const SID='__Host-sid',COOKIE=(v,age)=>`${SID}=${v}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`,LEGACY_CLEAR='sid=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
const SESSION_MS=288e5,WINDOW_MS=9e5,IP_MAX=10,USER_MAX=30,SESSIONS_MAX=10;
const spaceList=s=>String(s??'').split(',').map(x=>x.trim()).filter(Boolean);
const normSpaces=s=>{const l=[...new Set(spaceList(s))];const bad=l.find(x=>!SPACES.includes(x));if(bad)fail(400,'Ruang tidak dikenal: '+clean(bad,30));return l.filter(x=>x!=='pegawai').join(',')};
const idOf=v=>Number.isSafeInteger(+v)&&+v>0?+v:0;
const uniq=(e,m)=>{if(/UNIQUE/i.test(e?.message))fail(409,m);throw e};
async function body(req,max=65536){
 if(+req.headers.get('Content-Length')>max)fail(413,'Permintaan terlalu besar');
 const t=await req.text();if(t.length>max)fail(413,'Permintaan terlalu besar');
 let b;try{b=JSON.parse(t)}catch{fail(400,'Format permintaan tidak valid')}
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Format permintaan tidak valid');return b}
async function api(req,env,url){
 const db=env.DB,p=url.pathname.slice(5).split('/'),m=req.method,id=idOf(p[1]);
 const q=(s,...a)=>db.prepare(s).bind(...a),all=async(s,...a)=>(await q(s,...a).all()).results;
 if(!['GET','POST','PATCH','DELETE'].includes(m))fail(405,'Metode tidak diizinkan');
 if(m!=='GET'){const sf=req.headers.get('Sec-Fetch-Site');
  if(req.headers.get('Origin')!==url.origin||!req.headers.get('X-Smara')||(sf&&sf!=='same-origin'))fail(403,'Permintaan ditolak');}
 const token=(req.headers.get('Cookie')||'').match(new RegExp(`(?:^|;\\s*)${SID}=([a-f0-9]{64})(?:;|$)`))?.[1];
 const u=token&&await q('SELECT u.id,u.name,u.role,u.spaces FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1',await sha(token),Date.now()).first();
 let _v6;const v6=async()=>_v6??=await q('SELECT privat FROM document_categories LIMIT 1').first().then(()=>true,()=>false);   // V6: kode tetap membaca DB lama sampai migrasi 0004 dijalankan
 const log=(a,t,uid=u?.id)=>q('INSERT INTO activity_logs(user_id,action,target)VALUES(?,?,?)',uid,a,String(t)).run();
 const auth=()=>u||fail(401,'Silakan masuk'),admin=()=>auth().role==='admin'||fail(403,'Hanya admin');
 const getOnly=()=>m==='GET'||fail(405,'Metode tidak diizinkan');
 if(p[0]==='login'&&m==='POST'){
  const b=await body(req),now=Date.now(),ip=(req.headers.get('CF-Connecting-IP')||'lokal').slice(0,64);
  const un=clean(b.username),pw=typeof b.password==='string'?b.password:'';
  if(!un||!pw)fail(400,'Isi nama pengguna dan kata sandi');
  const uk='u:'+un.toLowerCase().slice(0,100);
  await q('DELETE FROM attempts WHERE reset<?',now).run();
  for(const k of[ip,uk])await q('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN reset<? THEN 1 ELSE n+1 END,reset=CASE WHEN reset<? THEN excluded.reset ELSE reset END',k,now+WINDOW_MS,now,now).run();
  const[ni,nu]=[(await q('SELECT n FROM attempts WHERE key=?',ip).first()).n,(await q('SELECT n FROM attempts WHERE key=?',uk).first()).n];
  if(ni>IP_MAX||nu>USER_MAX)fail(429,'Terlalu banyak percobaan. Coba lagi 15 menit.');
  const x=pw.length<=MAXPW?await q('SELECT * FROM users WHERE username=? AND active=1',un).first():null;
  const r=x?await verifyPass(x.pass,pw):(pw.length<=MAXPW&&await hashPass(pw),{ok:false});
  if(r.error)fail(503,'Verifikasi kata sandi sementara tidak tersedia. Hubungi admin sekolah.');
  if(!x||!r.ok)fail(401,'Nama pengguna atau kata sandi salah');
  try{const goal=Math.min(PBKDF2_TARGET,iterCap);   // migrasi hash: hanya naik, dan tidak pernah memblokir login
   if(r.h.iter<goal){const nh=await hashPass(pw);if(parseHash(nh).iter>r.h.iter)await q('UPDATE users SET pass=? WHERE id=? AND pass=?',nh,x.id,x.pass).run()}}
  catch(e){console.error('migrasi hash ditunda',e?.name)}
  const t=hex(crypto.getRandomValues(new Uint8Array(32)));
  await q('DELETE FROM sessions WHERE expires<?',now).run();
  await q('DELETE FROM sessions WHERE user_id=? AND token NOT IN(SELECT token FROM sessions WHERE user_id=? ORDER BY expires DESC LIMIT ?)',x.id,x.id,SESSIONS_MAX-1).run();
  await q('INSERT INTO sessions(token,user_id,expires)VALUES(?,?,?)',await sha(t),x.id,now+SESSION_MS).run();
  await q('UPDATE attempts SET n=MAX(n-1,0) WHERE key=?',ip).run();await q('DELETE FROM attempts WHERE key=?',uk).run();
  await log('login',x.username,x.id);
  return json({ok:1},200,{cookies:[COOKIE(t,SESSION_MS/1000)]});}
 if(p[0]==='logout'&&m==='POST'){auth();await q('DELETE FROM sessions WHERE token=?',await sha(token)).run();await log('logout','');return json({ok:1},200,{cookies:[COOKIE('',0),LEGACY_CLEAR]});}
 if(p[0]==='public'){getOnly();const PV=(await v6())?'c.privat':'0';   // hanya dokumen yang eksplisit dipublikasikan admin, bukan kategori privat, tidak ditolak
  return json(await all(`SELECT d.id,d.title,c.name category,d.date,d.file_name FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.public=1 AND d.deleted=0 AND c.space!='pegawai' AND ${PV}=0 AND NOT EXISTS(SELECT 1 FROM upload_submissions r WHERE r.document_id=d.id AND r.status='ditolak') ORDER BY d.id DESC LIMIT 200`));}
 if(p[0]==='file'){
  getOnly();
  const PV=(await v6())?'c.privat':'0',d=id&&await q(`SELECT d.*,c.space,${PV} privat FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.id=? AND d.deleted=0`,id).first();
  if(!d||!((d.public&&d.space!=='pegawai'&&!d.privat)||u?.role==='admin'))fail(404,'Tidak ditemukan');
  const stream=await storeGet(env,d);
  if(u)await log('unduh',id);
  const inline=url.searchParams.has('lihat')&&['application/pdf','image/jpeg','image/png'].includes(d.mime);
  return new Response(stream,{headers:{...H,'Content-Security-Policy':inline?"frame-ancestors 'none'":"default-src 'none'; sandbox",'Content-Type':d.mime,'Content-Disposition':`${inline?'inline':'attachment'}; filename*=UTF-8''${encodeURIComponent(d.file_name)}`}});}
 auth();
 if(p[0]==='me'){getOnly();const a=u.role==='admin';return json({user:u,categories:await all('SELECT * FROM document_categories'),subjects:await all('SELECT id,name FROM subjects WHERE deleted=0 ORDER BY name'),employees:a?await all('SELECT id,name,position,kind FROM employees WHERE deleted=0 ORDER BY name'):[],teachers:await all("SELECT id,name FROM employees WHERE deleted=0 AND kind='guru' ORDER BY name"),years:YEARS,levels:LEVELS});}
 if(p[0]==='docs'&&m==='GET'){
  const V=await v6(),w=['d.deleted=0'],a=[];
  if(u.role!=='admin'){w.push('d.uploader_id=?',"c.space!='pegawai'");a.push(u.id);}
  for(const[k,c]of[['space','c.space'],['category','d.category'],['class','d.class'],['subject_id','d.subject_id'],['employee_id','d.employee_id'],...(V?[['tahun','d.tahun'],['achievement_id','d.achievement_id']]:[])]){const v=url.searchParams.get(k);if(v){w.push(c+'=?');a.push(v);}}
  const s=clean(url.searchParams.get('q'));
  if(s){const f=['d.title','d.number','d.created','c.name','s.name','d.party','d.note'];if(u.role==='admin')f.push('e.name');w.push('('+f.map(x=>x+" LIKE ? ESCAPE '\\'").join(' OR ')+')');a.push(...f.map(()=>`%${s.replace(/[\\%_]/g,'\\$&')}%`));}
  return json(await all(`SELECT d.id,d.category cat,d.class,d.subject_id,d.employee_id,${V?'d.tahun,d.achievement_id':'NULL tahun,NULL achievement_id'},d.title,d.number,d.party,d.date,d.received,d.note,d.file_name,d.mime,d.public,d.created,c.name category,s.name subject,x.name uploader,r.status FROM documents d JOIN document_categories c ON c.id=d.category JOIN users x ON x.id=d.uploader_id LEFT JOIN subjects s ON s.id=d.subject_id LEFT JOIN employees e ON e.id=d.employee_id LEFT JOIN upload_submissions r ON r.document_id=d.id WHERE ${w.join(' AND ')} ORDER BY d.id DESC LIMIT 200`,...a));}
  if(p[0]==='docs'&&p[2]==='file'&&m==='POST'){   // penggantian berkas (admin)
  admin();const max=(+env.MAX_MB||10)*1048576;
  const d=id&&await q('SELECT d.*,c.name cat_name,c.space cat_space FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.id=? AND d.deleted=0',id).first();if(!d)fail(404,'Tidak ditemukan');
  needDrive(env);
  const f=await readForm(req,max),file=f.get('file');if(!file||typeof file==='string'||!file.size)fail(400,'Berkas wajib diisi');
  const x=await prepFile(file,env,max),s=await saveNew(env,{id:d.category,name:d.cat_name,space:d.cat_space},x);let r;
  try{r=await q("UPDATE documents SET file_key=?,file_name=?,mime=?,size=?,storage='drive',drive_file_id=?,sha256=? WHERE id=? AND file_key=? AND deleted=0",s.key,x.name,x.mime,x.size,s.drive,s.sha,id,d.file_key).run()}
  catch(e){await dropNew(env,s);throw schemaErr(e,{})||e}
  if(r.meta.changes!==1){await dropNew(env,s);fail(409,'Dokumen berubah saat diproses. Muat ulang lalu coba lagi.')}
  if(onDrive(d))try{await driveTrash(env,d.drive_file_id)}catch(e){console.error('berkas lama tidak dapat dipindah ke sampah Drive',e?.m||e?.name)}
  await log('ganti',id);return json({ok:1});}
 if(p[0]==='docs'&&!p[1]&&m==='POST'){
  const max=(+env.MAX_MB||10)*1048576,mine=u.role==='admin'?SPACES:spaceList(u.spaces);
  if(!mine.length)fail(403,'Anda tidak diizinkan mengunggah ke ruang ini');
  needDrive(env);
  const f=await readForm(req,max),file=f.get('file');
  const str=k=>{const v=f.get(k);return typeof v==='string'?v:''};
  const c=await q('SELECT * FROM document_categories WHERE id=?',str('category')).first();
  if(!c||!file||typeof file==='string'||!file.size)fail(400,'Kategori dan berkas wajib diisi');
  if(u.role!=='admin'&&(c.space==='pegawai'||!mine.includes(c.space)))fail(403,'Anda tidak diizinkan mengunggah ke ruang ini');
  if(c.space==='pegawai')admin();
  const x=await prepFile(file,env,max);
  const v=FIELDS.map(k=>clean(str(k)));if(!v[0])fail(400,'Judul/perihal wajib diisi');
  let cls=null,sub=null,emp=null,tahun=null,ach=null;const V=await v6(),subj=i=>q('SELECT 1 FROM subjects WHERE id=? AND deleted=0',i).first();
  if(c.space==='belajar'){cls=str('class');sub=idOf(str('subject_id'));   // V6: nama guru (opsional di backend), kalender pendidikan tidak terikat mata pelajaran
   if(!['X','XI','XII'].includes(cls)||(c.id==='kaldik'?(sub&&!await subj(sub)):(!sub||!await subj(sub))))fail(400,'Pilih kelas dan mata pelajaran');sub=sub||null;
   const t=idOf(str('employee_id'));if(str('employee_id')&&(!t||!await q("SELECT 1 FROM employees WHERE id=? AND deleted=0 AND kind='guru'",t).first()))fail(400,'Pilih nama guru yang valid');emp=t||null;}
  if(c.space==='pegawai'){emp=idOf(str('employee_id'));if(!emp||!await q('SELECT 1 FROM employees WHERE id=? AND deleted=0',emp).first())fail(400,'Pilih pegawai');}
  if(c.space==='kurikulum'){tahun=str('tahun');if(tahun?!YEARS.includes(tahun):c.id==='ksp')fail(400,'Pilih tahun pelajaran yang valid');tahun=tahun||null;}
  if(c.id==='prestasi'&&str('achievement_id')){ach=idOf(str('achievement_id'));if(!ach||!await q('SELECT 1 FROM achievements WHERE id=? AND deleted=0'+(u.role==='admin'?'':' AND created_by=?'),...(u.role==='admin'?[ach]:[ach,u.id])).first())fail(400,'Data prestasi tidak ditemukan');}
  const s=await saveNew(env,c,x);let nid;
  const cols=[...FIELDS,'category','class','subject_id','employee_id','file_key','file_name','mime','size','uploader_id','storage','drive_file_id','sha256',...(V?['tahun','achievement_id']:[])],vals=[...v,c.id,cls,sub,emp,s.key,x.name,x.mime,x.size,u.id,'drive',s.drive,s.sha,...(V?[tahun,ach]:[])];
  try{const[r]=await db.batch([q(`INSERT INTO documents(${cols})VALUES(${cols.map(()=>'?')})`,...vals),
   q('INSERT INTO upload_submissions(document_id,user_id,status)VALUES(last_insert_rowid(),?,?)',u.id,u.role==='admin'?'diterima':'menunggu')]);nid=r.meta.last_row_id;}
  catch(e){await dropNew(env,s);throw schemaErr(e,{})||e;}
  await log('unggah',nid);return json({id:nid},201);}
 if(p[0]==='students'||p[0]==='achievements'){   // V6 kesiswaan: admin, atau pengguna yang diberi ruang "kesiswaan". Tidak pernah tersedia untuk publik.
  const adm=u.role==='admin';if(!adm&&!spaceList(u.spaces).includes('kesiswaan'))fail(403,'Anda tidak diizinkan mengakses data kesiswaan');
  if(p[0]==='students'){
   if(m==='GET')return json(await all("SELECT id,tahun,kelas,jumlah,note FROM student_counts ORDER BY tahun DESC,CASE kelas WHEN 'X' THEN 1 WHEN 'XI' THEN 2 ELSE 3 END"));
   admin();
   if(m==='DELETE'){if(!id)fail(404,'Tidak ditemukan');await q('DELETE FROM student_counts WHERE id=?',id).run();await log('murid-hapus',id);return json({ok:1});}
   if(m==='PATCH'&&!id)fail(404,'Tidak ditemukan');
   const b=await body(req),kelas=clean(b.kelas,5),jumlah=typeof b.jumlah==='number'?b.jumlah:/^\d{1,4}$/.test(String(b.jumlah))?+b.jumlah:-1;
   if(!YEARS.includes(clean(b.tahun,9)))fail(400,'Pilih tahun pelajaran yang valid');if(!['X','XI','XII'].includes(kelas))fail(400,'Pilih tingkat kelas X, XI, atau XII');if(!Number.isInteger(jumlah)||jumlah<0||jumlah>5000)fail(400,'Jumlah murid harus bilangan bulat 0 sampai 5000');
   if(m==='PATCH')await q("UPDATE student_counts SET tahun=?,kelas=?,jumlah=?,note=?,updated=datetime('now') WHERE id=?",clean(b.tahun,9),kelas,jumlah,clean(b.note),id).run().catch(e=>uniq(e,'Data tahun pelajaran dan kelas tersebut sudah ada'));
   else await q("INSERT INTO student_counts(tahun,kelas,jumlah,note,created_by)VALUES(?,?,?,?,?) ON CONFLICT(tahun,kelas) DO UPDATE SET jumlah=excluded.jumlah,note=excluded.note,updated=datetime('now')",clean(b.tahun,9),kelas,jumlah,clean(b.note),u.id).run();
   await log('murid',id||`${b.tahun} ${kelas}`);return json({ok:1});}
  if(m==='GET')return json(await all(`SELECT a.id,a.name,a.student,a.level,a.year,a.note,(SELECT count(*) FROM documents d WHERE d.achievement_id=a.id AND d.deleted=0) docs FROM achievements a WHERE a.deleted=0${adm?'':' AND a.created_by=?'} ORDER BY a.year DESC,a.id DESC LIMIT 500`,...(adm?[]:[u.id])));
  if(m==='DELETE'){admin();if(!id)fail(404,'Tidak ditemukan');await q('UPDATE achievements SET deleted=1 WHERE id=?',id).run();await log('prestasi-hapus',id);return json({ok:1});}
  if(m==='PATCH'){admin();if(!id)fail(404,'Tidak ditemukan');}
  const b=await body(req),name=clean(b.name),student=clean(b.student),level=clean(b.level,20),year=/^\d{4}$/.test(String(b.year))?+b.year:0;
  if(!name||!student)fail(400,'Isi nama prestasi dan nama siswa');if(!LEVELS.includes(level))fail(400,'Pilih tingkat prestasi yang valid');if(year<2000||year>2100)fail(400,'Isi tahun dengan 4 angka');
  let nid=id;if(m==='PATCH')await q('UPDATE achievements SET name=?,student=?,level=?,year=?,note=? WHERE id=? AND deleted=0',name,student,level,year,clean(b.note),id).run();
  else nid=(await q('INSERT INTO achievements(name,student,level,year,note,created_by)VALUES(?,?,?,?,?,?)',name,student,level,year,clean(b.note),u.id).run()).meta.last_row_id;
  await log('prestasi',nid);return json(m==='PATCH'?{ok:1}:{id:nid},m==='PATCH'?200:201);}
 admin();
 if(p[0]==='docs'&&id){
  const d=await q(`SELECT d.*,c.space,${(await v6())?'c.privat':'0'} privat FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.id=?`,id).first();if(!d||(d.deleted&&m!=='DELETE'))fail(404,'Tidak ditemukan');
  if(m==='DELETE'){await q('UPDATE documents SET deleted=1,public=0 WHERE id=?',id).run();if(onDrive(d))try{await driveTrash(env,d.drive_file_id)}catch(e){console.error('berkas tidak dapat dipindah ke sampah Drive',e?.m||e?.name)}}
  else if(m==='PATCH'){const b=await body(req);
   if(b.accept&&b.reject)fail(400,'Pilih terima atau tolak');
   if('public'in b){if(b.public&&d.space==='pegawai')fail(400,'Dokumen kepegawaian tidak boleh dipublikasikan');if(b.public&&d.privat)fail(400,'Dokumen kategori ini bersifat privat dan tidak boleh dipublikasikan');
    if(b.public){if((await q('SELECT status FROM upload_submissions WHERE document_id=?',id).first())?.status==='ditolak')fail(400,'Dokumen ini ditolak. Terima dokumen terlebih dahulu sebelum dipublikasikan.');await q("UPDATE upload_submissions SET status='diterima' WHERE document_id=?",id).run();}   // menerbitkan = persetujuan eksplisit admin
    await q('UPDATE documents SET public=? WHERE id=?',b.public?1:0,id).run();await log(b.public?'publikasi':'batal-publikasi',id);}
   if(b.reject){await q("UPDATE upload_submissions SET status='ditolak' WHERE document_id=?",id).run();await q('UPDATE documents SET public=0 WHERE id=?',id).run();await log('tolak',id);}
   if('title'in b)await q('UPDATE documents SET title=?,number=?,note=? WHERE id=?',clean(b.title)||d.title,clean(b.number),clean(b.note),id).run();
   if(b.accept)await q("UPDATE upload_submissions SET status='diterima' WHERE document_id=?",id).run();}
  else fail(405,'Metode tidak diizinkan');
  await log(m==='DELETE'?'hapus':'ubah',id);return json({ok:1});}
 if(p[0]==='storage'&&p[1]==='status'){   // laporan konfigurasi Drive + konsistensi D1<->Drive (admin). Tidak pernah memuat rahasia, token, atau ID Drive.
  getOnly();const miss=missing(env),cfg=!miss.length,check=url.searchParams.has('check')&&cfg,verify=url.searchParams.has('verify')&&cfg;let connection=null;
  if(check)try{await accessToken(env,true);connection='ok'}catch{connection='gagal'}
  let migrated=true,legacy,drive=0;
  const cols="d.id,d.title,c.name category,d.file_name,d.size,d.public,d.created";
  try{drive=(await q("SELECT count(*) n FROM documents WHERE deleted=0 AND storage='drive'").first()).n;
   legacy=await all(`SELECT ${cols},d.file_key \"key\" FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.deleted=0 AND (d.storage IS NULL OR d.storage<>'drive') ORDER BY d.id LIMIT 500`)}
  catch(e){if(!schemaErr(e,{}))throw e;migrated=false;legacy=await all(`SELECT ${cols},d.file_key \"key\" FROM documents d JOIN document_categories c ON c.id=d.category WHERE d.deleted=0 ORDER BY d.id LIMIT 500`)}
  let rootTercatat=false,rootAda=null;
  if(migrated){const r=await q("SELECT folder_id FROM drive_folders WHERE key='root'").first();rootTercatat=!!r;
   if(r&&connection==='ok')try{rootAda=!(await(await gd(env,`${G.api}/files/${encodeURIComponent(okId(r.folder_id))}?fields=id,trashed`,{},{nf:'Folder hilang'})).json()).trashed}catch(e){rootAda=e?.nf?false:null}}
  let verifikasi=null;   // opsional (?verify=1): cocokkan sampai 20 dokumen Drive terbaru dengan berkasnya di Drive
  if(verify&&migrated&&connection==='ok'){const docs=await all("SELECT id,title,drive_file_id,size FROM documents WHERE deleted=0 AND storage='drive' ORDER BY id DESC LIMIT 20"),bermasalah=[];let gagal=0;
   for(const d of docs)try{const j=await(await gd(env,`${G.api}/files/${encodeURIComponent(okId(d.drive_file_id))}?fields=id,trashed,size`,{},{nf:'Berkas hilang'})).json();
    if(j.trashed)bermasalah.push({id:d.id,title:d.title,alasan:'ada di Sampah Drive'});else if(+j.size!==d.size)bermasalah.push({id:d.id,title:d.title,alasan:'ukuran berbeda dengan database'})}
   catch(e){if(e?.nf)bermasalah.push({id:d.id,title:d.title,alasan:'berkas tidak ditemukan di Drive'});else gagal++}
   verifikasi={diperiksa:docs.length,bermasalah,gagal}}
  const live=ok=>!cfg?false:ok?(connection==='ok'?true:connection==='gagal'?false:null):false;   // null = belum diperiksa (tambahkan ?check=1)
  return json({drive:{configured:cfg,missing:miss,connection},database:{migrasi_0002:migrated},folder:{root_tercatat:rootTercatat,root_ada:rootAda},siap:{unggah:live(migrated),unduh:live(true)},dokumen_drive:drive,verifikasi,dokumen_lama:{jumlah:legacy.length,keterangan:'Berkas lama (dulu di R2) TIDAK dapat dibaca aplikasi sampai dipulihkan dengan fitur ganti berkas. Metadata tidak dihapus.',daftar:legacy}});}
 if(p[0]==='stats'){getOnly();const PV=(await v6())?'c.privat':'0',t=await q("SELECT (SELECT count(*) FROM documents WHERE deleted=0) total,(SELECT count(*) FROM documents WHERE deleted=0 AND public=0) privat,(SELECT count(*) FROM upload_submissions r JOIN documents d ON d.id=r.document_id WHERE d.deleted=0 AND r.status='menunggu') menunggu,(SELECT count(*) FROM documents WHERE deleted=0 AND public=1) publik,(SELECT count(*) FROM users WHERE active=1) pengguna").first();
  return json({...t,kategori:await all(`SELECT c.id,c.space,c.name,${PV} privat,count(d.id) n FROM document_categories c LEFT JOIN documents d ON d.category=c.id AND d.deleted=0 GROUP BY c.id ORDER BY c.space,c.name`)});}
 if(p[0]==='logs'){getOnly();return json(await all('SELECT l.created,x.name,l.action,l.target FROM activity_logs l LEFT JOIN users x ON x.id=l.user_id ORDER BY l.id DESC LIMIT 100'));}
 if(p[0]==='users'){
  if(m==='GET')return json(await all('SELECT id,username,name,role,spaces,active FROM users'));
  if(m==='DELETE')fail(405,'Metode tidak diizinkan');
  const b=await body(req);
  if(m==='PATCH'){if(!id)fail(404,'Tidak ditemukan');if(id===u.id&&'active'in b&&!b.active)fail(400,'Tidak bisa menonaktifkan akun sendiri');const o=await q('SELECT * FROM users WHERE id=?',id).first();if(!o)fail(404,'Tidak ditemukan');
   const un=clean(b.username)||o.username;if(un!==o.username&&(un.length<3||/[\x00-\x1f]/.test(un)))fail(400,'Nama pengguna minimal 3 karakter tanpa karakter kontrol');
   try{await q('UPDATE users SET name=?,username=?,spaces=?,active=? WHERE id=?',clean(b.name)||o.name,un,'spaces'in b?normSpaces(b.spaces):o.spaces,'active'in b?(b.active?1:0):o.active,id).run()}catch(e){uniq(e,'Nama pengguna sudah dipakai')}
   if('active'in b&&!b.active)await q('DELETE FROM sessions WHERE user_id=?',id).run();}
  else{const un=clean(b.username),pw=typeof b.password==='string'?b.password:'';
   if(un.length<3||/[\x00-\x1f]/.test(un)||pw.length<12)fail(400,'Isi nama pengguna (min. 3 karakter) dan sandi minimal 12 karakter');
   if(pw.length>MAXPW)fail(400,`Sandi maksimal ${MAXPW} karakter`);
   if(pw.toLowerCase()===un.toLowerCase())fail(400,'Sandi tidak boleh sama dengan nama pengguna');
   try{await q('INSERT INTO users(username,name,pass,role,spaces)VALUES(?,?,?,?,?)',un,clean(b.name)||un,await hashPass(pw),b.role==='admin'?'admin':'uploader',normSpaces(b.spaces)).run()}catch(e){uniq(e,'Nama pengguna sudah dipakai')}}
  await log('akun',id||clean(b.username));return json({ok:1});}
 if(p[0]==='subjects'||p[0]==='employees'){
  const t=p[0];
  if(m!=='POST'&&!id)fail(404,'Tidak ditemukan');
  if(m==='GET')fail(405,'Metode tidak diizinkan');
  if(m==='DELETE')await q(`UPDATE ${t} SET deleted=1 WHERE id=?`,id).run();
  else{const b=await body(req),cols=t==='subjects'?['name']:['name','position','kind'],v=cols.map(k=>clean(b[k]));if(v.some(x=>!x))fail(400,'Lengkapi isian');
   if(t==='employees'&&!['guru','tendik'].includes(v[2]))fail(400,'Jenis pegawai tidak valid');
   try{if(m==='PATCH')await q(`UPDATE ${t} SET ${cols.map(c=>c+'=?')} WHERE id=?`,...v,id).run();else await q(`INSERT INTO ${t}(${cols})VALUES(${cols.map(()=>'?')})${t==='subjects'?' ON CONFLICT(name) DO UPDATE SET deleted=0':''}`,...v).run();}catch(e){uniq(e,'Data dengan nama tersebut sudah ada')}}
  await log(t,id);return json({ok:1});}
 fail(404,'Tidak ditemukan');}
export default{async fetch(req,env){const url=new URL(req.url);
 if(!url.pathname.startsWith('/api/')){const a=await env.ASSETS.fetch(req),h=new Headers(a.headers);for(const[k,v]of Object.entries(PAGE_H))h.set(k,v);return new Response(a.body,{status:a.status,headers:h});}
 try{return await api(req,env,url)}catch(e){e=schemaErr(e,{})||e;if(!e.s)console.error(e);return json({error:e.m||'Terjadi kesalahan. Periksa isian lalu coba lagi.'},e.s||500)}}};
