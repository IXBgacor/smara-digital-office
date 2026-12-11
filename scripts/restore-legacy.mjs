// Memulihkan dokumen LAMA (dulu di R2) ke Google Drive lewat fitur "ganti berkas" aplikasi.
//   BASE_URL=https://situs RESTORE_USER=<admin> RESTORE_PASSWORD='...' node scripts/restore-legacy.mjs <folder-berkas> [--dry-run]
// <folder-berkas> berisi hasil ekspor R2 yang diberi nama sama dengan "key" pada laporan (GET /api/storage/status).
// Skrip hanya membaca folder lokal dan memanggil API aplikasi; tidak memerlukan binding/bucket R2 di Worker.
// Tidak menghapus apa pun. Dokumen yang berkasnya tidak ada atau ukurannya berbeda dilewati dan dilaporkan.
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
export async function run({base,user,pass,dir,dryRun=false,fetchImpl=fetch,log=console.log}={}){
 if(!base||!user||!pass||!dir)throw new Error('Isi BASE_URL, RESTORE_USER, RESTORE_PASSWORD, dan folder berkas.');
 if(!fs.existsSync(dir)||!fs.statSync(dir).isDirectory())throw new Error('Folder tidak ditemukan: '+dir);
 base=base.replace(/\/+$/,'');const origin=new URL(base).origin,H={'Content-Type':'application/json',Origin:origin,'X-Smara':'1'};
 const lr=await fetchImpl(base+'/api/login',{method:'POST',headers:H,body:JSON.stringify({username:user,password:pass})});
 const sid=(lr.headers.get('set-cookie')||'').match(/__Host-sid=[a-f0-9]+/)?.[0];
 if(!lr.ok||!sid)throw new Error('Login gagal ('+lr.status+'): '+((await lr.json().catch(()=>({}))).error||''));
 const C={...H,Cookie:sid};
 try{
  const sr=await fetchImpl(base+'/api/storage/status',{headers:C}),st=await sr.json().catch(()=>({}));
  if(!sr.ok)throw new Error('Gagal membaca status ('+sr.status+'): '+(st.error||''));
  if(!st.database.migrasi_0002)throw new Error('Migrasi database 0002 belum dijalankan.');
  if(!st.drive.configured&&!dryRun)throw new Error('Google Drive belum dikonfigurasi (secret kurang: '+st.drive.missing.join(', ')+').');
  const out={dipulihkan:[],gagal:[],dilewati:[],total:st.dokumen_lama.daftar.length};
  for(const d of st.dokumen_lama.daftar){
   const skip=alasan=>{out.dilewati.push({id:d.id,judul:d.title,key:d.key,alasan});log(`lewati #${d.id}: ${alasan}`)};
   if(!/^[\w.-]+$/.test(String(d.key))||d.key.includes('..')){skip('key berkas tidak aman');continue}
   const fp=path.join(dir,d.key);if(!fs.existsSync(fp)||!fs.statSync(fp).isFile()){skip('berkas tidak ada di folder');continue}
   const buf=fs.readFileSync(fp);if(buf.length!==d.size){skip(`ukuran berbeda (folder ${buf.length}, database ${d.size})`);continue}
   if(dryRun){log(`siap dipulihkan #${d.id} ${d.file_name}`);continue}
   const f=new FormData();f.set('file',new File([buf],d.file_name));
   const r=await fetchImpl(base+'/api/docs/'+d.id+'/file',{method:'POST',headers:{Origin:origin,'X-Smara':'1',Cookie:sid},body:f}),j=await r.json().catch(()=>({}));
   if(r.ok){out.dipulihkan.push(d.id);log(`dipulihkan #${d.id} ${d.file_name}`)}else{out.gagal.push({id:d.id,judul:d.title,alasan:`HTTP ${r.status}: ${j.error||''}`});log(`GAGAL #${d.id}: ${j.error||r.status}`)}}
  return out;
 }finally{await fetchImpl(base+'/api/logout',{method:'POST',headers:C}).catch(()=>0)}}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const e=process.env,args=process.argv.slice(2),dir=args.find(a=>!a.startsWith('--'));
 run({base:e.BASE_URL,user:e.RESTORE_USER,pass:e.RESTORE_PASSWORD,dir,dryRun:args.includes('--dry-run')}).then(r=>{
  console.log('\nRingkasan:',JSON.stringify({total_dokumen_lama:r.total,dipulihkan:r.dipulihkan.length,gagal:r.gagal.length,dilewati:r.dilewati.length}));
  if(r.gagal.length||r.dilewati.length)console.log('Perlu tindakan manual:',JSON.stringify([...r.gagal,...r.dilewati]));
  process.exit(r.gagal.length?2:0)}).catch(x=>{console.error('GAGAL:',x.message);process.exit(1)});}
