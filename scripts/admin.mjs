import {hashPass,PBKDF2_LEGACY,MAXPW} from '../public/_worker.js';
const [u,p]=[process.argv[2],process.env.ADMIN_PASSWORD];
if(!/^\w{3,30}$/.test(u||'')||(p||'').length<12||p.length>MAXPW)throw `Pakai: ADMIN_PASSWORD=<12-${MAXPW} karakter> node scripts/admin.mjs <username>`;
// Skrip ini berjalan di Node, yang tidak punya batas 100.000 iterasi seperti Cloudflare Workers.
// Hash di atas batas itu TIDAK BISA diverifikasi Workers (admin terkunci), jadi bawaan = 100.000.
// Hash akan dinaikkan otomatis saat login berhasil bila runtime mengizinkan. Ubah hanya bila hosting BUKAN Cloudflare Workers.
const it=+process.env.PBKDF2_ITERATIONS||PBKDF2_LEGACY;
if(!Number.isInteger(it)||it<PBKDF2_LEGACY||it>2e6)throw 'PBKDF2_ITERATIONS harus bilangan bulat 100000..2000000';
if(it>PBKDF2_LEGACY)console.error('PERINGATAN: iterasi > 100000 tidak dapat diverifikasi di Cloudflare Workers. Pakai hanya untuk hosting non-Workers.');
console.log(`INSERT INTO users(username,name,pass,role)VALUES('${u}','Admin TU','${await hashPass(p,{iterations:it})}','admin');`);
