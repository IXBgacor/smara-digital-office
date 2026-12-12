// Pemeriksaan statis frontend V5 (bukan uji browser; uji browser dilakukan manual dengan Chromium, lihat SECURITY-AUDIT.md).
import fs from 'fs';import vm from 'vm';import assert from 'assert';
let n=0;const ok=(c,t)=>{assert(c,t);n++;console.log('LULUS',t)};
const html=fs.readFileSync('public/index.html','utf8'),css=fs.readFileSync('public/style.css','utf8'),js=fs.readFileSync('public/app.js','utf8'),cfg=fs.readFileSync('public/config.js','utf8');
ok(/<html lang="id">/.test(html)&&/name="viewport" content="width=device-width,initial-scale=1"/.test(html)&&/class="skip"/.test(html)&&/<main id="m"/.test(html)&&/<header/.test(html)&&/<nav[^>]+aria-label/.test(html)&&/<footer/.test(html),'HTML semantik: lang=id, viewport, skip link, header/nav/main/footer');
ok(!/<script(?![^>]*\bsrc=)/i.test(html)&&!/\sstyle\s*=|\son\w+\s*=/i.test(html)&&!/\sstyle\s*=|\son\w+\s*=\s*["']/i.test(js.replace(/\.on\w+=/g,'')),'tidak ada skrip/gaya inline atau atribut on* (sesuai CSP script-src \'self\')');
ok(/:focus-visible/.test(css)&&/prefers-reduced-motion:\s*reduce/.test(css)&&/prefers-contrast/.test(css),'CSS: focus-visible, prefers-reduced-motion, prefers-contrast');
ok(!/gradient|backdrop-filter|blur\(/i.test(css),'CSS: tanpa gradient dan efek kaca (liquid glass)');
ok(!/green|hijau/i.test(css)&&/--navy:#14284B/.test(css),'CSS: palet utama navy (hijau hanya dipakai untuk lencana status "berhasil", bukan warna desain)');
ok(/min-height:44px/.test(css)&&/@media\(max-width:759px\)/.test(css)&&/overflow-x:hidden/.test(css),'CSS: target sentuh 44px, tabel menjadi kartu di HP, tanpa overflow horizontal');
ok(!/https?:\/\/(?!fonts\.googleapis\.com)/.test(html+css),'HTML/CSS: satu-satunya sumber eksternal adalah Google Fonts (sesuai CSP)');
const ctx={};vm.createContext(ctx);vm.runInContext(cfg+';globalThis.S=SEKOLAH',ctx);const S=ctx.S;
ok(S.nama==='SMA Negeri 1 Marabahan'&&S.npsn==='30300984'&&S.logo==='logo.png'&&fs.existsSync('public/logo.png'),'identitas: nama, NPSN, logo (tanpa foto sekolah)');
ok(Array.isArray(S.misi)&&S.misi.length===8&&S.visi.startsWith('Terwujudnya Insan Religius')&&S.sumber.length>=2&&S.sumber.every(x=>x.u.startsWith('https://sman1marabahan.sch.id/')),'profil: visi, 8 misi, dan sumber resmi terisi');
ok(!/\[.*belum diisi\]/i.test(cfg)&&!/@|mailto:/.test(cfg),'config: tidak ada placeholder, tidak ada email yang tidak terverifikasi');
ok(fs.readdirSync('public').filter(f=>/\.(jpe?g|webp|gif|svg)$/i.test(f)).length===0&&fs.readdirSync('public').filter(f=>/\.png$/i.test(f)).join()==='logo.png','aset visual: hanya logo.png (tanpa foto resmi)');
ok(/safeUrl/.test(js)&&/rel="noopener noreferrer"/.test(js),'tautan eksternal: hanya http(s) dan rel=noopener');

/* ---- Tambahan redesain UI/UX (V5): kontras, animasi, dialog, toast, kepatuhan CSP. Tes lama di atas tidak diubah. ---- */
const tok=Object.fromEntries([...css.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})\b/g)].map(m=>[m[1],m[2]]));
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const cr=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return(x+.05)/(y+.05)};
const T=k=>k.startsWith('#')?k:tok[k];
const pairs=[['ink','bg'],['ink','card'],['muted','bg'],['muted','card'],['muted','mist'],['blue','card'],['blue','bg'],['blue','sky'],['navy','sky'],['navy','mist'],['navy','card'],['gold-ink','card'],['gold-ink','bg'],['ok','ok-bg'],['warn','warn-bg'],['bad','bad-bg'],['bad','card'],['#FFFFFF','navy'],['#FFFFFF','navy-3'],['gold-soft','navy'],['gold-soft','navy-2'],['#C5D6EE','navy'],['#C5D6EE','navy-2'],['#D6E3F6','navy'],['#5F6E86','card']];
const lowC=pairs.filter(([a,b])=>cr(T(a),T(b))<4.5).map(p=>p.join('/')+' '+cr(T(p[0]),T(p[1])).toFixed(2));
ok(lowC.length===0,'kontras: semua pasangan teks/latar pada token desain ≥ 4,5:1 (WCAG AA)'+(lowC.length?' GAGAL: '+lowC:''));
ok(cr(T('field'),T('card'))>=3,'kontras: batas kolom isian ≥ 3:1 terhadap latar putih (WCAG 1.4.11)');
const kfBad=[...css.matchAll(/@keyframes\s+([\w-]+)\{((?:[^{}]*\{[^{}]*\})+)\}/g)].filter(m=>[...m[2].matchAll(/([\w-]+)\s*:/g)].some(p=>!['opacity','transform'].includes(p[1]))).map(m=>m[1]);
ok(kfBad.length===0&&/@keyframes rise/.test(css),'animasi ringan: semua @keyframes hanya mengubah opacity/transform (tanpa layout thrash)'+(kfBad.length?' GAGAL: '+kfBad:''));
ok(/main\.enter/.test(css)&&/animation-delay:var\(--d/.test(css)&&/ui\(m,'enter',go\)/.test(js)&&/fresh=true/.test(js),'transisi halaman dan stagger kartu: hanya saat berpindah halaman (kelas .enter), bukan saat mengetik/menyegarkan data');
ok(!/transition:\s*all/.test(css)&&!/!important/.test(css.replace(/@media\(prefers-reduced-motion:reduce\)\{[^}]*\}\}/,'')),'CSS: tanpa "transition: all"; !important hanya di blok reduced-motion');
ok(/@starting-style/.test(css)&&/dialog\[open\]/.test(css)&&/dialog::backdrop/.test(css),'dialog/modal: animasi buka-tutup (progressive enhancement)');
ok(/#n\.show/.test(css)&&/ui\(n,'show',true\)/.test(js)&&/aria-live="polite"/.test(html),'toast beranimasi dan tetap berupa live region');
ok(/\.skels/.test(css)&&/class="skels"/.test(js)&&/html\.busy/.test(css)&&/ui\(document\.documentElement,'busy',true\)/.test(js),'keadaan memuat: kerangka (skeleton) dan penanda sedang memuat');
ok(!/url\(|data:/i.test(css)&&!/@import/.test(css),'CSS: tanpa url()/data:/@import (aman dengan CSP img-src self)');
ok(/\.mainnav\.open/.test(css)&&/\.side\.open/.test(css)&&/visibility:hidden/.test(css),'dropdown nav dan sidebar HP: transisi, tersembunyi dari urutan tab saat tertutup');
ok(/class="auth"/.test(js)&&/api\('login','POST'/.test(js)&&/api\('logout','POST'/.test(js)&&/api\('me'\)/.test(js),'fungsi lama tetap: login, logout, sesi (me) masih dipanggil lewat api()');
ok(["api('public')","api('stats')","api('logs')","api('users')","api('storage/status'","api('docs?'","api('docs/'+i","api((emp?'employees/':'subjects/')+i","api('users/'+i","XMLHttpRequest","x.open('POST','/api/docs')"].every(e=>js.includes(e)),'fungsi lama tetap: seluruh pemanggilan API V5 (publik, statistik, riwayat, pengguna, penyimpanan, dokumen, unggah XHR) masih ada');
console.log(n,'uji frontend lulus');
