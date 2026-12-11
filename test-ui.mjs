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
console.log(n,'uji frontend lulus');
