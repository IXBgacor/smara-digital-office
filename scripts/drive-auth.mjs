// Membuat Refresh Token Google Drive. Dijalankan SEKALI di komputer administrator (bukan di server).
//   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node scripts/drive-auth.mjs
// Token hanya dicetak ke layar (stdout); tidak ditulis ke berkas. Masukkan ke Cloudflare lewat `wrangler secret put`.
import http from 'node:http';import crypto from 'node:crypto';import {pathToFileURL} from 'node:url';
export const SCOPE='https://www.googleapis.com/auth/drive.file';   // hak minimum: hanya berkas yang dibuat aplikasi ini
const b64=b=>Buffer.from(b).toString('base64url');
export const authUrl=({clientId,redirect,state,challenge})=>'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:clientId,redirect_uri:redirect,response_type:'code',scope:SCOPE,access_type:'offline',prompt:'consent',state,code_challenge:challenge,code_challenge_method:'S256'});
export async function exchange({clientId,clientSecret,code,verifier,redirect,fetchImpl=fetch}){
 const r=await fetchImpl('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,code,code_verifier:verifier,redirect_uri:redirect,grant_type:'authorization_code'})});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error('Google menolak kode otorisasi: '+(j.error||r.status)+(j.error_description?' ('+j.error_description+')':''));
 if(!j.refresh_token)throw new Error('Google tidak mengirim refresh token. Cabut izin lama di https://myaccount.google.com/permissions lalu jalankan ulang.');
 const scopes=String(j.scope||'').split(' ').filter(Boolean);
 return{refreshToken:j.refresh_token,scopes,tooBroad:scopes.some(s=>s!==SCOPE&&!/^(openid|email|profile|https:\/\/www\.googleapis\.com\/auth\/userinfo\.\w+)$/.test(s))};}
export async function run({env=process.env,fetchImpl=fetch,print=console.log,onUrl=u=>print('\nBuka alamat ini di browser, login dengan akun Google PEMILIK arsip sekolah, lalu setujui:\n\n'+u+'\n'),timeoutMs=3e5}={}){
 const clientId=env.GOOGLE_CLIENT_ID,clientSecret=env.GOOGLE_CLIENT_SECRET;
 if(!clientId||!clientSecret)throw new Error('Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET pada environment.');
 const port=+env.DRIVE_AUTH_PORT||8976,redirect=`http://127.0.0.1:${port}/callback`,state=b64(crypto.randomBytes(24)),verifier=b64(crypto.randomBytes(48)),challenge=b64(crypto.createHash('sha256').update(verifier).digest());
 const code=await new Promise((ok,no)=>{
  const srv=http.createServer((req,res)=>{const u=new URL(req.url,redirect);
   if(u.pathname!=='/callback'){res.writeHead(404,{Connection:'close'}).end();return}
   const done=(s,msg,f)=>{res.writeHead(s,{'Content-Type':'text/plain; charset=utf-8',Connection:'close'}).end(msg);clearTimeout(tm);srv.close();f()};
   if(u.searchParams.get('state')!==state)return done(400,'State tidak cocok. Ulangi dari awal.',()=>no(new Error('State OAuth tidak cocok (kemungkinan permintaan palsu).')));
   if(u.searchParams.get('error'))return done(400,'Izin ditolak.',()=>no(new Error('Izin ditolak: '+u.searchParams.get('error'))));
   const c=u.searchParams.get('code');if(!c)return done(400,'Kode tidak ada.',()=>no(new Error('Kode otorisasi tidak ada.')));
   done(200,'Selesai. Tutup tab ini dan kembali ke terminal.',()=>ok(c));});
  const tm=setTimeout(()=>{srv.close();no(new Error('Waktu habis menunggu persetujuan.'))},timeoutMs);
  srv.on('error',e=>{clearTimeout(tm);no(e)});
  srv.listen(port,'127.0.0.1',()=>onUrl(authUrl({clientId,redirect,state,challenge})));});
 const r=await exchange({clientId,clientSecret,code,verifier,redirect,fetchImpl});
 if(r.tooBroad)throw new Error('Izin yang diberikan lebih luas dari drive.file: '+r.scopes.join(' ')+'. Token TIDAK ditampilkan. Periksa konfigurasi OAuth Consent Screen.');
 print('\nREFRESH TOKEN (rahasia, jangan dibagikan atau disimpan di berkas/chat):\n\n'+r.refreshToken+'\n\nLangkah berikut (nama proyek = nama proyek Cloudflare Pages Anda):\n  npx wrangler pages secret put GOOGLE_REFRESH_TOKEN --project-name <nama-proyek>\n(tempel nilai di atas saat diminta; ulangi untuk environment Preview bila dipakai)');
 return r;}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href)run().catch(e=>{console.error('GAGAL:',e.message);process.exit(1)});
