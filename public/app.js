const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s),m=$('#m');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const safeUrl=u=>/^https?:\/\//i.test(u||'')?u:'';
const ui=(e,c,on)=>e?.classList?.toggle?.(c,on);   // kelas presentasi (animasi); aman bila elemen tidak mendukung
let sayT,sayC;const say=t=>{const n=$('#n');clearTimeout(sayT);clearTimeout(sayC);ui(n,'show',false);n.textContent=t;if(t){void n.offsetWidth;ui(n,'show',true)}sayT=setTimeout(()=>{ui(n,'show',false);sayC=setTimeout(()=>n.textContent='',320)},4500)};
async function api(p,method='GET',b){const r=await fetch('/api/'+p,{method,headers:{'X-Smara':'1'},body:b&&JSON.stringify(b)}).catch(()=>{say('Koneksi terputus. Periksa jaringan lalu coba lagi.');throw 0}),d=await r.json();if(!r.ok){say(d.error);if(r.status===401&&p!=='me'&&p!=='login')route();throw d}return d}
const svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IC={dash:'M4 11l8-7 8 7v9H4z',masuk:'M12 3v12m-5-5 5 5 5-5M4 20h16',keluar:'M12 15V3M7 8l5-5 5 5M4 20h16',surat:'M3 6h18v12H3zM3 7l9 7 9-7',penting:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z',belajar:'M4 5h7v15H4zM13 5h7v15h-7z',pegawai:'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-8 15-8 16 0',subjects:'M5 4h14v16H5zM9 8h6',employees:'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-8 15-8 16 0',users:'M7 11h10v10H7zM9 11V7a3 3 0 016 0v4',logs:'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2',storage:'M4 7c0-3 16-3 16 0v10c0 3-16 3-16 0zM4 12c0 3 16 3 16 0',profil:'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5',publik:'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',kurikulum:'M4 5l8-2 8 2v14l-8-2-8 2zM12 3v14',ksp:'M6 3h9l3 3v15H6zM9 11h6M9 15h6',supervisi:'M3 17l6-6 4 4 8-8M3 21h18',ijazah:'M4 5h16v11H4zM9 20h6M12 16v4',kesiswaan:'M9 8a3 3 0 100-6 3 3 0 000 6zM3 20c0-5 12-5 12 0M17 9a3 3 0 010 6M21 20c0-3-2-4-4-4',murid:'M5 20V10M12 20V4M19 20v-7',prestasi:'M8 4h8v5a4 4 0 01-8 0zM12 13v4M8 20h8M4 5h4M16 5h4',cpns:'M6 3h9l3 3v15H6zM9 12h6M9 16h4',pns:'M6 3h9l3 3v15H6zM9 12h6M9 16h4',berkala:'M6 3h9l3 3v15H6zM9 12h6M9 16h4',pangkat:'M6 3h9l3 3v15H6zM9 12h6M9 16h4'};
function ask(t){const d=$('#d');d.innerHTML=`<h2>${esc(t)}</h2><form method="dialog" class="row"><button value="ya" class="pri">Ya, lanjutkan</button><button value="">Batal</button></form>`;d.returnValue='';d.showModal();return new Promise(y=>d.addEventListener('close',()=>y(d.returnValue==='ya'),{once:true}))}
/* ===== V6: ruang unggah, modul, dan tampilan ===== */
const SP={masuk:'Surat Masuk',keluar:'Surat Keluar',penting:'Dokumen Penting Sekolah',kurikulum:'Kurikulum',kesiswaan:'Kesiswaan',belajar:'Administrasi Pembelajaran',pegawai:'Administrasi Kepegawaian'};
const GRADES=['X','XI','XII'];
// VIEW: setiap halaman arsip. sp = ruang (hak akses akun), cat = satu kategori tetap, adm = hanya admin.
const VIEW={
 masuk:{t:'Surat Masuk',sp:'masuk',cat:'masuk'},keluar:{t:'Surat Keluar',sp:'keluar',cat:'keluar'},
 penting:{t:'Dokumen Penting Sekolah',sp:'penting'},
 ksp:{t:'Dokumen KSP',sp:'kurikulum',cat:'ksp'},supervisi:{t:'Data Supervisi Akademik',sp:'kurikulum',cat:'supervisi'},ijazah:{t:'Data Ijazah',sp:'kurikulum',cat:'ijazah'},
 murid:{t:'Data Jumlah Murid',sp:'kesiswaan'},prestasi:{t:'Data Prestasi',sp:'kesiswaan',cat:'prestasi'},
 belajar:{t:'Administrasi Pembelajaran',sp:'belajar'},
 employees:{t:'Data Guru dan Pegawai',sp:'pegawai',adm:1},pegawai:{t:'Direktori Arsip Pegawai',sp:'pegawai',adm:1},
 cpns:{t:'SK CPNS',sp:'pegawai',cat:'cpns',adm:1},pns:{t:'SK PNS',sp:'pegawai',cat:'pns',adm:1},berkala:{t:'SK Berkala',sp:'pegawai',cat:'berkala',adm:1},pangkat:{t:'SK Pangkat',sp:'pegawai',cat:'pangkat',adm:1}};
// MOD: enam modul administrasi (menu samping dan akses cepat di ringkasan)
const MOD=[
 {t:'Surat',d:'Surat masuk dan surat keluar',ic:'surat',sp:['masuk','keluar'],items:['masuk','keluar']},
 {t:'Dokumen Penting Sekolah',d:'Berita acara, MoU, piagam, akreditasi',ic:'penting',sp:['penting'],items:['penting']},
 {t:'Kurikulum',d:'KSP, supervisi akademik, ijazah',ic:'kurikulum',sp:['kurikulum'],items:['ksp','supervisi','ijazah']},
 {t:'Kesiswaan',d:'Jumlah murid dan prestasi',ic:'kesiswaan',sp:['kesiswaan'],items:['murid','prestasi']},
 {t:'Administrasi Kepegawaian',d:'Data guru dan SK pegawai (privat)',ic:'pegawai',sp:['pegawai'],items:['employees','cpns','pns','berkala','pangkat','pegawai']},
 {t:'Administrasi Pembelajaran',d:'Perangkat ajar kelas X, XI, XII',ic:'belajar',sp:['belajar'],items:['belajar']}];
const NAVT={employees:'Data Guru dan Pegawai',pegawai:'Arsip per pegawai'};
const KIND=[['guru','Guru'],['tendik','Tenaga Kependidikan']];
const room=(g,n)=>`<a class="tile" href="#admin/${g.items[0]}">${svg(IC[g.ic])}<b>${g.t}</b><small>${g.d}</small>${n==null?'':`<span class="cnt">${n} dokumen</span>`}</a>`;
let me;
const field=([n,l,t='text',v='',o={}])=>{const r=o.required?' required':'',x=(o.min!=null?` min="${o.min}"`:'')+(o.max!=null?` max="${o.max}"`:'')+(o.ph?` placeholder="${esc(o.ph)}"`:'');
 if(t&&t.checks)return `<fieldset class="chk"><legend>${l}</legend><input type="hidden" name="${n}" value="">${t.checks.map(([k,x2])=>`<label class="ck"><input type="checkbox" name="${n}" value="${esc(k)}"${String(v).split(',').includes(k)?' checked':''}>${esc(x2)}</label>`).join('')}</fieldset>`;
 return Array.isArray(t)?`<label>${l}<select name="${n}"${r}>${t.map(([k,x2])=>`<option value="${esc(k)}"${String(k)===String(v)?' selected':''}>${esc(x2)}</option>`).join('')}</select></label>`:`<label>${l}<input name="${n}" type="${t}" value="${esc(v)}"${r}${x}></label>`};
const data=f=>{const o={};for(const[k,v]of new FormData(f))o[k]=k in o?o[k]+','+v:v;return o};   // kotak centang bernama sama digabung dengan koma
const empty=t=>`<p class="empty">${t}</p>`;
const table=(head,rows,none='Belum ada data untuk ditampilkan.')=>rows.length?`<div class="tw"><table><thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td data-l="${head[i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty(none);
const btn=(a,i,t,c='')=>`<button type="button" class="sm ${c}" data-a="${a}" data-i="${i}">${t}</button>`;
const badge=(t,k='')=>`<span class="badge ${k}">${esc(t)}</span>`;
const STAT={menunggu:['Menunggu pemeriksaan','wait'],diterima:['Diterima','ok'],ditolak:['Ditolak','err']};
function preview(d){const D=$('#d'),f=d.file_name||'',pdf=/\.pdf$/i.test(f),img=/\.(jpe?g|png)$/i.test(f),rows=[['Kategori',d.category],['Nomor surat',d.number],['Pihak',d.party],['Tanggal',d.date],['Diterima',d.received],['Tahun pelajaran',d.tahun],['Kelas',d.class&&'Kelas '+d.class],['Mata pelajaran',d.subject],['Keterangan',d.note],['Berkas',f]].filter(r=>r[1]);
 D.innerHTML=`<h2>${esc(d.title)}</h2>${img?`<img class="pv" src="/api/file/${d.id}?lihat" alt="Pratinjau ${esc(d.title)}">`:''}<dl class="idl">${rows.map(([a,b])=>`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl><div class="row">${pdf?`<a class="btn pri" href="/api/file/${d.id}?lihat" target="_blank" rel="noopener">Buka surat (PDF)</a>`:''}<a class="btn" href="/api/file/${d.id}">Unduh</a><button type="button" id="pvx">Tutup</button></div>`;$('#pvx').onclick=()=>D.close();D.showModal()}
const bind=(fn,root='#m')=>all(root+' [data-a]').forEach(b=>b.onclick=()=>fn(b.dataset.a,b.dataset.i));
const links=d=>(/\.(pdf|jpe?g|png)$/i.test(d.file_name)?`<a class="btn sm" href="/api/file/${d.id}?lihat" target="_blank" rel="noopener">Lihat</a>`:'')+`<a class="btn sm" href="/api/file/${d.id}">Unduh</a>`;
function dialog(title,fields,save,msg='Perubahan tersimpan'){const d=$('#d');d.innerHTML=`<h2>${title}</h2><form><p class="bad" role="alert"></p>${fields.map(field).join('')}<div class="row"><button class="pri">Simpan</button><button type="button">Batal</button></div></form>`;d.querySelector('[type=button]').onclick=()=>d.close();d.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await save(data(e.target))}catch(x){d.querySelector('.bad').textContent=x?.error||'Gagal menyimpan. Periksa isian lalu coba lagi.';return}d.close();say(msg);route()};d.showModal()}
const noBroken=i=>i&&(i.onerror=()=>i.remove());
const addr=S=>[S.alamat,S.kelurahan,S.kecamatan&&'Kec. '+S.kecamatan,S.kabupaten&&'Kab. '+S.kabupaten,[S.provinsi,S.kodepos].filter(Boolean).join(' ')].filter(Boolean).join(', ');
function identity(){const S=SEKOLAH,n=S.nama,w=safeUrl(S.website);$('#nama').textContent=n;
 $('footer').innerHTML=`<div><b>${esc(n)}</b><span>SMARA Digital Office, portal dokumen dan administrasi sekolah.</span>${S.alamat?`<span>${esc(addr(S))}</span>`:''}${S.telepon?`<span>Telepon ${esc(S.telepon)}</span>`:''}<span><a href="#profil">Profil sekolah</a>${w?` <a href="${esc(w)}" target="_blank" rel="noopener noreferrer">Situs resmi sekolah</a>`:''}</span></div>`;
 document.title='SMARA Digital Office, '+n;$('meta[name=description]').content='Portal dokumen dan arsip administrasi '+n;
 if(S.logo){const i=document.createElement('img');i.src=S.logo;i.alt='Logo '+n;noBroken(i);$('.brand').prepend(i)}}
const SKEL='<div class="skels" aria-hidden="true"><div class="skel w"></div><div class="skel"></div><div class="skel"></div></div>';
identity();let nav=0,fresh=true,enterT;   // fresh: berpindah halaman (animasi masuk); false: penyegaran data setelah simpan
async function route(){const go=fresh;fresh=false;clearTimeout(enterT);ui(m,'enter',go);ui(document.documentElement,'busy',true);if(!m.innerHTML)m.innerHTML=SKEL;const n=++nav;
 const cur=(location.hash.slice(1).split('/')[0]||'beranda');all('#mainnav a').forEach(a=>{const h=a.getAttribute('href').slice(1);if(h===cur)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 try{await page();noBroken($('.plate img'))}catch{if(n!==nav)return;m.innerHTML='<p class="empty">Halaman gagal dimuat. <button type="button" id="again">Coba lagi</button></p>';$('#again').onclick=()=>{fresh=true;route()}}finally{if(n===nav){ui(document.documentElement,'busy',false);enterT=setTimeout(()=>ui(m,'enter',false),1200)}}}
function profil(S){
 const rows=[['Nama',S.nama],['NPSN',S.npsn],['Jenjang dan status',[S.jenjang,S.status].filter(Boolean).join(', ')],['Alamat',addr(S)],['Telepon',S.telepon],['Situs resmi',safeUrl(S.website)?`<a href="${esc(S.website)}" target="_blank" rel="noopener noreferrer">${esc(S.website)}</a>`:'']].filter(r=>r[1]);
 const misi=Array.isArray(S.misi)?S.misi:(S.misi?[S.misi]:[]);
 return `<h1>Profil ${esc(S.nama)}</h1><dl class="idl">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${k==='Situs resmi'?v:esc(v)}</dd></div>`).join('')}</dl>
 <div class="prose">${S.visi?`<h2>Visi</h2><p class="visi">${esc(S.visi)}</p>`:''}${misi.length?`<h2>Misi</h2><ol>${misi.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:''}
 ${(S.sumber||[]).length?`<p class="src">Sumber: ${S.sumber.filter(x=>safeUrl(x.u)).map(x=>`<a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.t)}</a>`).join(', ')}.${S.diperiksa?' Diperiksa '+esc(S.diperiksa)+'.':''} Informasi yang belum terverifikasi sengaja tidak ditampilkan.</p>`:''}</div>`}
function home(S){
 const plate=[['NPSN',S.npsn],['Lokasi',[S.kecamatan,S.kabupaten,S.provinsi].filter(Boolean).join(', ')],['Alamat',S.alamat],['Telepon',S.telepon]].filter(r=>r[1]);
 return `<section class="hero"><div class="hero-text"><h1>Arsip digital ${esc(S.nama)}</h1><p>Tempat menyimpan dan mengelola surat, dokumen penting, perangkat pembelajaran, dan berkas kepegawaian. Dokumen yang sudah disetujui dapat dibuka oleh umum.</p><div class="actions"><a class="btn pri" href="#publik">Lihat dokumen publik</a><a class="btn" href="#admin">Masuk pengelola</a></div></div>
 <aside class="plate" aria-label="Identitas sekolah">${S.logo?`<img src="${esc(S.logo)}" alt="Logo ${esc(S.nama)}" width="112" height="112">`:''}<h2>${esc(S.nama)}</h2><dl>${plate.map(([k,v])=>`<div><dt>${k}: </dt><dd>${esc(v)}</dd></div>`).join('')}</dl></aside></section>
 <div class="tiles"><a class="tile" href="#publik">${svg(IC.publik)}<b>Dokumen publik</b><small>Cari dan unduh dokumen resmi yang telah disetujui</small></a><a class="tile" href="#profil">${svg(IC.profil)}<b>Profil sekolah</b><small>Identitas, visi, dan misi</small></a><a class="tile" href="#admin">${svg(IC.users)}<b>Masuk pengelola</b><small>Khusus petugas tata usaha dan guru</small></a></div>`}
async function page(){const[h='beranda',a,b]=location.hash.slice(1).split('/'),S=SEKOLAH;
 if(h==='profil')m.innerHTML=profil(S);
 else if(h==='publik')await publik();
 else if(h==='admin'){const n=nav;try{me=await api('me')}catch{return n===nav&&login()}if(n!==nav)return;await admin(a||'dash',b)}
 else m.innerHTML=home(S)}
async function publik(){const n=nav,l=await api('public');if(n!==nav)return;m.innerHTML=`<h1>Dokumen publik</h1><p>Dokumen resmi yang telah disetujui untuk umum.</p><div class="row"><label>Cari judul<input id="q" type="search" placeholder="Ketik judul dokumen"></label>${field(['k','Kategori',[['','Semua'],...[...new Set(l.map(d=>d.category))].map(x=>[x,x])]])}</div><div id="r"></div>`;
 const draw=()=>{$('#r').innerHTML=table(['Judul','Kategori','Tanggal','Aksi'],l.filter(d=>d.title.toLowerCase().includes($('#q').value.toLowerCase())&&(!$('[name=k]').value||d.category===$('[name=k]').value)).map(d=>[`<b>${esc(d.title)}</b>`,esc(d.category),esc(d.date),btn('prev',d.id,'Pratinjau')+links(d)]));bind((k,i)=>preview(l.find(x=>x.id==i)),'#r')};$('#q').oninput=$('[name=k]').onchange=draw;draw()}
function login(){m.innerHTML=`<div class="auth"><h1>Masuk pengelola</h1><form class="login">${field(['username','Nama pengguna'])}${field(['password','Kata sandi','password'])}<button class="pri">Masuk</button></form></div>`;all('input').forEach(i=>i.required=true);
 $('form').onsubmit=async e=>{e.preventDefault();const x=e.submitter;x.disabled=true;x.textContent='Memeriksa…';try{await api('login','POST',data(e.target));fresh=true;route()}catch{x.disabled=false;x.textContent='Masuk'}}}
const crumb=t=>`<nav class="crumb" aria-label="Jejak halaman"><a href="#admin">Ringkasan</a> / ${t}</nav>`;
const myspaces=()=>me.user.spaces.split(',').filter(Boolean);
const can=k=>{const V=VIEW[k];return !!V&&(me.user.role==='admin'||(!V.adm&&myspaces().includes(V.sp)))};
async function admin(v,arg){const adm=me.user.role==='admin',ok=MOD.map(g=>({...g,items:g.items.filter(can)})).filter(g=>g.items.length);
 const flat=['dash','subjects','users','logs','storage',...ok.flatMap(g=>g.items)];if(!flat.includes(v)||(!adm&&['subjects','users','logs','storage'].includes(v)))v='dash';
 const link=(k,x)=>`<a href="#admin/${k}"${k===v?' aria-current="page"':''}>${svg(IC[k])}${x}</a>`;
 const nav=link('dash','Ringkasan')+ok.map(g=>g.items.length===1&&g.t===(VIEW[g.items[0]].t)?link(g.items[0],g.t):`<h2>${g.t}</h2>`+g.items.map(k=>link(k,NAVT[k]||VIEW[k].t)).join('')).join('')+(adm?'<h2>Pengelolaan</h2>'+[['subjects','Mata pelajaran'],['users','Pengguna'],['logs','Riwayat'],['storage','Penyimpanan']].map(([k,x])=>link(k,x)).join(''):'');
 m.innerHTML=`<div class="userbar"><span>Masuk sebagai <b>${esc(me.user.name)}</b> (${me.user.role==='admin'?'admin':'pengunggah'})</span><button type="button" id="out" class="sm">Keluar</button></div><button type="button" id="menu" aria-expanded="false" aria-controls="side">Menu pengelola</button><div class="shell"><nav class="side" id="side" aria-label="Menu pengelola">${nav}</nav><div class="scrim" id="scrim"></div><section id="s"></section></div>`;
 const closeSide=()=>{ui($('#side'),'open',false);$('#menu').setAttribute('aria-expanded','false')};
 $('#menu').onclick=e=>e.currentTarget.setAttribute('aria-expanded',ui($('#side'),'open')??false);$('#scrim').onclick=closeSide;$('#out').onclick=async()=>{await api('logout','POST');fresh=true;route()};const s=$('#s');
 if(v==='dash')await dash(s,adm,ok);
 else if(v==='subjects'||v==='employees')people(s,v);
 else if(v==='users')await users(s);
 else if(v==='logs')await logs(s);
 else if(v==='storage')await storage(s);
 else if(v==='murid')await murid(s,adm);
 else if(v==='prestasi')await prestasi(s,adm);
 else archive(v,arg,adm)}
async function dash(s,adm,ok){let h='<h1>Ringkasan</h1>';
 if(adm){const[t,l]=[await api('stats'),await api('logs')],per=sp=>t.kategori.filter(c=>sp.includes(c.space)).reduce((a,c)=>a+c.n,0);
  h+=`<div class="stats"><div class="stat"><strong>${t.total}</strong><span>Total dokumen</span></div><div class="stat"><strong>${t.privat}</strong><span>Dokumen privat</span></div><div class="stat"><strong>${t.publik}</strong><span>Dokumen publik</span></div><div class="stat gold"><strong>${t.menunggu}</strong><span>Menunggu pemeriksaan</span></div><div class="stat"><strong>${t.pengguna}</strong><span>Akun aktif</span></div></div>`;
  h+='<h2>Akses cepat</h2><div class="rooms">'+ok.map(g=>room(g,per(g.sp))).join('')+'</div>';
  h+='<h2>Ringkasan kategori arsip</h2>'+table(['Kategori','Ruang','Dokumen','Akses'],t.kategori.map(c=>[esc(c.name),esc(SP[c.space]||c.space),String(c.n),c.privat||c.space==='pegawai'?badge('Selalu privat'):badge('Dapat dipublikasikan','pub')]));
  h+='<h2>Aktivitas terbaru</h2>'+(l.length?`<ul class="log">${l.slice(0,6).map(r=>`<li><small>${esc(r.created)} UTC</small><span><b>${esc(r.name)}</b> ${esc(r.action)} ${esc(r.target)}</span></li>`).join('')}</ul>`:empty('Belum ada aktivitas.'))+'<p><a class="btn" href="#admin/storage">Periksa status penyimpanan</a></p>'}
 else{const mine=await api('docs'),c=k=>mine.filter(d=>d.status===k).length;
  h+=`<div class="stats"><div class="stat"><strong>${mine.length}</strong><span>Kiriman saya</span></div><div class="stat gold"><strong>${c('menunggu')}</strong><span>Menunggu pemeriksaan</span></div><div class="stat"><strong>${c('diterima')}</strong><span>Diterima</span></div><div class="stat"><strong>${c('ditolak')}</strong><span>Ditolak</span></div></div><h2>Ruang unggah saya</h2><div class="rooms">${ok.map(g=>room(g)).join('')||empty('Belum ada ruang unggah yang diberikan. Hubungi admin.')}</div>`}
 s.innerHTML=h}
function people(s,v){const emp=v==='employees',l=emp?me.employees:me.subjects,fields=o=>emp?[['name','Nama','text',o.name,{required:1}],['position','Jabatan','text',o.position,{required:1}],['kind','Jenis pegawai',KIND,o.kind]]:[['name','Nama mata pelajaran','text',o.name,{required:1}]];
 s.innerHTML=`${crumb(emp?'Data Guru dan Pegawai':'Mata pelajaran')}<h1>${emp?'Data Guru dan Pegawai':'Mata pelajaran'}</h1>${emp?'<p class="hint">Daftar nama untuk arsip kepegawaian dan nama guru pada administrasi pembelajaran. Arsip pegawai bersifat privat.</p>':''}<div class="row filters"><button type="button" class="pri" data-a="add">Tambah</button><label>Cari nama<input id="q" type="search"></label>${emp?field(['k','Jenis',[['','Semua'],...KIND]]):''}</div><div id="r"></div>`;
 const act=(k,i)=>{const o=l.find(x=>x.id==i)||{};if(k==='del'){ask('Hapus '+o.name+'?').then(y=>y&&api((emp?'employees/':'subjects/')+i,'DELETE').then(route))}else dialog(k==='add'?'Tambah':'Ubah',fields(o),d=>api(k==='add'?(emp?'employees':'subjects'):(emp?'employees/':'subjects/')+i,k==='add'?'POST':'PATCH',d))};
 const draw=()=>{$('#r').innerHTML=table(emp?['Nama','Jabatan','Jenis','Aksi']:['Nama','Aksi'],l.filter(o=>o.name.toLowerCase().includes($('#q').value.toLowerCase())&&(!emp||!$('[name=k]').value||o.kind===$('[name=k]').value)).map(o=>[esc(o.name),...(emp?[esc(o.position),o.kind==='guru'?'Guru':'Tendik']:[]),(emp?`<a class="btn sm" href="#admin/pegawai/${o.id}">Arsip</a>`:'')+btn('edit',o.id,'Ubah')+btn('del',o.id,'Hapus','dng')]),'Tidak ada data yang cocok.');bind(act,'#r')};
 bind(act,'#s');$('#q').oninput=draw;if(emp)$('[name=k]').onchange=draw;draw()}
async function users(s){const l=await api('users'),chk={checks:['masuk','keluar','penting','kurikulum','kesiswaan','belajar'].map(k=>[k,SP[k]])};
 s.innerHTML=crumb('Pengguna')+'<h1>Pengguna</h1><p class="hint">Pengunggah hanya dapat mengirim ke ruang yang diberikan, melihat kirimannya sendiri, dan tidak dapat mempublikasikan dokumen. Arsip kepegawaian hanya untuk admin.</p><div class="row"><button type="button" class="pri" data-a="add">Tambah pengunggah</button></div>'+table(['Nama','Pengguna','Role','Ruang','Status','Aksi'],l.map(o=>[esc(o.name),esc(o.username),esc(o.role),esc(o.role==='admin'?'Semua':o.spaces.split(',').filter(Boolean).map(k=>SP[k]||k).join(', ')||'-'),o.active?badge('Aktif','ok'):badge('Nonaktif','err'),btn('edit',o.id,'Ubah')+(o.id===me.user.id?'':btn('toggle',o.id,o.active?'Nonaktifkan':'Aktifkan',o.active?'dng':''))]));
 bind(async(k,i)=>{const o=l.find(x=>x.id==i)||{};if(k==='toggle'){if(await ask('Ubah status akun '+o.name+'?')){await api('users/'+i,'PATCH',{active:!o.active});route()}return}const f=[['name','Nama','text',o.name],['username','Nama pengguna','text',o.username],['spaces','Ruang unggah',chk,o.spaces||'']];if(k==='add')f.push(['password','Kata sandi (min. 12 karakter)','password']);dialog(k==='add'?'Tambah pengunggah':'Ubah akun',f,d=>api(k==='add'?'users':'users/'+i,k==='add'?'POST':'PATCH',d))},'#s')}
async function logs(s){const l=await api('logs');s.innerHTML=`${crumb('Riwayat')}<h1>Riwayat aktivitas</h1>${field(['f','Jenis aktivitas',[['','Semua'],...[...new Set(l.map(r=>r.action))].map(x=>[x,x])]])}<div id="r"></div>`;const draw=()=>$('#r').innerHTML=table(['Waktu (UTC)','Pengguna','Aktivitas','Target (ID/nama)'],l.filter(r=>!$('[name=f]').value||r.action===$('[name=f]').value).map(r=>[r.created,r.name,r.action,r.target].map(esc)));$('[name=f]').onchange=draw;draw()}
const yn=(ok,y='Siap',n='Belum siap')=>ok===null||ok===undefined?badge('Belum diperiksa'):ok?badge(y,'ok'):badge(n,'err');
async function storage(s){
 s.innerHTML=`${crumb('Penyimpanan')}<h1>Penyimpanan Google Drive</h1><p>Semua dokumen disimpan di Google Drive sekolah. Halaman ini hanya menampilkan status; kunci akses tidak pernah ditampilkan.</p><div class="row"><button type="button" class="pri" id="chk">Periksa koneksi ke Google</button><button type="button" id="ver">Cocokkan berkas di Drive</button></div><div id="r"></div>`;
 const show=async q=>{const R=$('#r');R.innerHTML='<div class="skel"></div>';let d;try{d=await api('storage/status'+q)}catch{R.innerHTML='<p class="empty">Status penyimpanan gagal dimuat.</p>';return}
  const c=d.drive,lama=d.dokumen_lama;
  R.innerHTML=`<ul class="checks"><li><span>Rahasia Google Drive di Cloudflare</span>${c.configured?badge('Lengkap','ok'):badge('Kurang: '+c.missing.join(', '),'err')}</li>
  <li><span>Migrasi database Drive</span>${yn(d.database.migrasi_0002,'Sudah','Belum dijalankan')}</li>
  <li><span>Autentikasi ke Google</span>${c.connection===null?badge('Belum diperiksa'):c.connection==='ok'?badge('Berhasil','ok'):badge('Gagal','err')}</li>
  <li><span>Folder arsip di Drive</span>${d.folder.root_ada===null?badge(d.folder.root_tercatat?'Tercatat, belum diperiksa':'Dibuat saat unggahan pertama'):d.folder.root_ada?badge('Ada','ok'):badge('Tidak ditemukan','err')}</li>
  <li><span>Siap mengunggah</span>${yn(d.siap.unggah)}</li><li><span>Siap mengunduh</span>${yn(d.siap.unduh)}</li>
  <li><span>Dokumen yang tersimpan di Drive</span>${badge(String(d.dokumen_drive),'pub')}</li>
  <li><span>Dokumen lama yang belum ada di Drive</span>${badge(String(lama.jumlah),lama.jumlah?'wait':'ok')}</li>
  ${d.verifikasi?`<li><span>Berkas di Drive yang cocok dengan database (${d.verifikasi.diperiksa} diperiksa)</span>${d.verifikasi.bermasalah.length||d.verifikasi.gagal?badge(d.verifikasi.bermasalah.length+' bermasalah, '+d.verifikasi.gagal+' gagal diperiksa','err'):badge('Semua cocok','ok')}</li>`:''}</ul>
  ${d.verifikasi&&d.verifikasi.bermasalah.length?'<h2>Berkas bermasalah di Drive</h2>'+table(['ID','Judul','Masalah'],d.verifikasi.bermasalah.map(x=>[x.id,esc(x.title),esc(x.alasan)])):''}
  ${lama.jumlah?`<h2>Dokumen lama belum di Drive</h2><p>${esc(lama.keterangan)}</p>`+table(['ID','Judul','Kategori','Berkas'],lama.daftar.map(x=>[x.id,esc(x.title),esc(x.category),esc(x.file_name)])):''}`};
 $('#chk').onclick=()=>show('?check=1');$('#ver').onclick=()=>show('?check=1&verify=1');await show('')}
async function murid(s,adm){const l=await api('students'),yrs=(me.years||[]).map(y=>[y,y]);
 s.innerHTML=`${crumb('Data Jumlah Murid')}<h1>Data Jumlah Murid</h1><p class="hint">Jumlah murid per tahun pelajaran dan tingkat kelas. Hanya angka agregat; tidak berisi data siswa perorangan dan tidak pernah tampil di halaman publik.</p><div class="row filters">${adm?'<button type="button" class="pri" data-a="add">Tambah atau ubah data</button>':''}${field(['t','Tahun pelajaran',[['','Semua'],...yrs]])}</div><div id="r"></div>`;
 const f=(o={})=>[['tahun','Tahun pelajaran',yrs,o.tahun],['kelas','Tingkat kelas',GRADES.map(x=>[x,'Kelas '+x]),o.kelas],['jumlah','Jumlah murid','number',o.jumlah??'',{required:1,min:0,max:5000}],['note','Catatan','text',o.note]];
 const act=(k,i)=>{const o=l.find(x=>x.id==i)||{};if(k==='del')ask('Hapus data jumlah murid ini?').then(y=>y&&api('students/'+i,'DELETE').then(()=>{say('Data dihapus');route()}));else dialog(k==='add'?'Tambah atau ubah data murid':'Ubah data murid',f(o),d=>api(k==='add'?'students':'students/'+i,k==='add'?'POST':'PATCH',d))};
 const draw=()=>{const t=$('[name=t]').value,rows=l.filter(x=>!t||x.tahun===t),ys=[...new Set(rows.map(x=>x.tahun))].sort().reverse();
  $('#r').innerHTML=ys.length?ys.map(y=>{const g=rows.filter(x=>x.tahun===y);return `<section class="grp"><h2 class="gh">${esc(y)} <span class="badge pub">${g.reduce((a,x)=>a+x.jumlah,0)} murid tercatat</span></h2>${table(['Kelas','Jumlah murid','Catatan',...(adm?['Aksi']:[])],g.map(x=>['Kelas '+x.kelas,String(x.jumlah),esc(x.note||'-'),...(adm?[btn('edit',x.id,'Ubah')+btn('del',x.id,'Hapus','dng')]:[])]))}</section>`}).join(''):empty('Belum ada data jumlah murid'+(adm?'. Gunakan "Tambah atau ubah data" untuk mengisi per tahun pelajaran dan tingkat kelas.':'.'));bind(act,'#r')};
 bind(act,'#s .filters');$('[name=t]').onchange=draw;draw()}
async function prestasi(s,adm){const l=await api('achievements'),lv=(me.levels||[]).map(x=>[x,x]);
 s.innerHTML=`${crumb('Data Prestasi')}<h1>Data Prestasi</h1><p class="hint">Data prestasi memuat nama siswa, sehingga bersifat privat dan tidak pernah tampil di halaman publik.${adm?'':' Anda hanya melihat data yang Anda masukkan.'}</p><div class="row filters"><button type="button" class="pri" data-a="add">Tambah prestasi</button><label>Cari<input id="aq" type="search" placeholder="Nama prestasi atau siswa"></label>${field(['al','Tingkat',[['','Semua'],...lv]])}</div><div id="ar"></div><div id="docs"></div>`;
 const f=(o={})=>[['name','Nama prestasi','text',o.name,{required:1}],['student','Nama siswa','text',o.student,{required:1}],['level','Tingkat prestasi',lv,o.level],['year','Tahun','number',o.year??'',{required:1,min:2000,max:2100}],['note','Keterangan','text',o.note]];
 const act=(k,i)=>{const o=l.find(x=>x.id==i)||{};if(k==='del')ask('Hapus data prestasi ini? Dokumen pendukung tidak ikut dihapus.').then(y=>y&&api('achievements/'+i,'DELETE').then(()=>{say('Data dihapus');route()}));else dialog(k==='add'?'Tambah prestasi':'Ubah prestasi',f(o),d=>api(k==='add'?'achievements':'achievements/'+i,k==='add'?'POST':'PATCH',d),'Data prestasi tersimpan')};
 const draw=()=>{const q=$('#aq').value.toLowerCase(),lv2=$('[name=al]').value;$('#ar').innerHTML=table(['Prestasi','Siswa','Tingkat','Tahun','Dokumen','Aksi'],l.filter(a=>(!q||(a.name+' '+a.student).toLowerCase().includes(q))&&(!lv2||a.level===lv2)).map(a=>[`<b>${esc(a.name)}</b>${a.note?`<br><small>${esc(a.note)}</small>`:''}`,esc(a.student),esc(a.level),String(a.year),String(a.docs),adm?btn('edit',a.id,'Ubah')+btn('del',a.id,'Hapus','dng'):'-']),l.length?'Tidak ada prestasi yang cocok.':'Belum ada data prestasi. Gunakan "Tambah prestasi", lalu unggah dokumen pendukungnya di bawah.');bind(act,'#ar')};
 bind(act,'#s .filters');$('#aq').oninput=draw;$('[name=al]').onchange=draw;draw();
 archive('prestasi',null,adm,$('#docs'),l)}
function archive(key,arg,adm,box,ach=[]){const V=VIEW[key],nested=!!box,s=box||$('#s'),cs=me.categories.filter(c=>V.cat?c.id===V.cat:c.space===V.sp),peg=V.sp==='pegawai',emp=peg&&!V.cat?me.employees.find(e=>e.id==arg):null;
 if(peg&&!V.cat&&!emp){s.innerHTML=`${crumb('Arsip per pegawai')}<h1>Direktori pegawai</h1>${KIND.map(([k,t])=>`<h2>${t}</h2><div class="rooms">${me.employees.filter(e=>e.kind===k).map(e=>`<a class="tile" href="#admin/pegawai/${e.id}"><b>${esc(e.name)}</b><small>${esc(e.position)}</small></a>`).join('')||empty('Belum ada data.')}</div>`).join('')}<a class="btn" href="#admin/employees">Kelola data guru dan pegawai</a>`;return}
 const learn=V.sp==='belajar',kur=V.sp==='kurikulum',pres=V.cat==='prestasi',yrs=(me.years||[]).map(y=>[y,y]),teach=(me.teachers||[]).map(x=>[x.id,x.name]),emps=(me.employees||[]).map(x=>[x.id,x.name]),subs=(me.subjects||[]).map(x=>[x.id,x.name]);
 const priv=c=>!!(c&&(c.privat||c.space==='pegawai')),allPriv=cs.length>0&&cs.every(priv),one=cs.length===1?cs[0].id:'',fixed=emp?emp.id:'';
 const fl=[['title','Judul dokumen','text','',{required:1}],...(cs.length>1?[['category','Kategori',cs.map(c=>[c.id,c.name])]]:[]),
  ...(['masuk','keluar'].includes(V.sp)?[['number','Nomor surat'],['party',V.sp==='masuk'?'Asal instansi':'Tujuan surat']]:[]),
  ['date',V.sp==='masuk'?'Tanggal surat':V.sp==='keluar'?'Tanggal terbit':'Tanggal dokumen','date'],...(V.sp==='masuk'?[['received','Tanggal diterima','date']]:[]),
  ...(kur?[['tahun','Tahun pelajaran',[...(V.cat==='ksp'?[['','Pilih tahun pelajaran']]:[['','(tidak dipilih)']]),...yrs],'',{required:V.cat==='ksp'}]]:[]),
  ...(learn?[['class','Kelas',[['','Pilih kelas'],...GRADES.map(x=>[x,'Kelas '+x])],'',{required:1}],['subject_id','Mata pelajaran',[['','Pilih mata pelajaran'],...subs]],['employee_id','Nama guru',[['','Pilih nama guru'],...teach]]]:[]),
  ...(peg&&!emp?[['employee_id','Pegawai',[['','Pilih pegawai'],...emps],'',{required:1}]]:[]),
  ...(pres?[['achievement_id','Prestasi terkait',[['','(tidak terkait)'],...ach.map(a=>[a.id,a.name+' — '+a.student])]]]:[]),['note','Keterangan']];
 const fil=[...(cs.length>1?[['category','Kategori',[['','Semua'],...cs.map(c=>[c.id,c.name])]]]:[]),...(kur?[['tahun','Tahun pelajaran',[['','Semua'],...yrs]]]:[]),
  ...(learn?[['class','Kelas',[['','Semua kelas'],...GRADES.map(x=>[x,'Kelas '+x])]],['subject_id','Mata pelajaran',[['','Semua'],...subs]],['employee_id','Nama guru',[['','Semua'],...teach]]]:[]),
  ...(peg&&!emp?[['employee_id','Pegawai',[['','Semua'],...emps]]]:[]),['st','Status',[['','Semua'],['menunggu','Menunggu pemeriksaan'],['diterima','Diterima'],['ditolak','Ditolak'],['publik','Publik'],['privat','Privat']]]];
 const note=adm?(allPriv?'Kategori ini selalu privat dan tidak dapat dipublikasikan.':'Dokumen yang diunggah bersifat privat. Hanya admin yang dapat menerbitkannya ke halaman Dokumen Publik.'):'Anda hanya melihat dokumen yang Anda kirim. Dokumen tetap privat sampai admin menyetujui dan menerbitkannya.';
 const title=emp?esc(emp.name):V.t;
 s.innerHTML=`${nested?'<h2>Dokumen pendukung</h2>':`<nav class="crumb" aria-label="Jejak halaman"><a href="#admin">Ringkasan</a> / ${emp?`<a href="#admin/pegawai">Arsip per pegawai</a> / ${esc(emp.name)}`:esc(V.t)}</nav><h1>${title}</h1>`}${emp?`<p>${esc(emp.position)}. Arsip privat.</p>`:''}<p class="hint">${note}</p>
 <div class="row"><button type="button" class="pri" id="open">Unggah dokumen</button></div><details class="panel" id="up"><summary>Formulir unggah</summary><form id="u">${one?`<input type="hidden" name="category" value="${esc(one)}">`:''}${fixed?`<input type="hidden" name="employee_id" value="${esc(fixed)}">`:''}${fl.map(field).join('')}<label class="drop">Pilih berkas atau seret ke sini<input type="file" name="file" required accept=".pdf,.docx,.xlsx,.jpg,.png"></label><small id="i" role="status">PDF, DOCX, XLSX, JPG, PNG. Maksimal 10 MB.</small><progress value="0" max="1" aria-label="Kemajuan unggah"></progress><div class="row"><button class="pri">Simpan dokumen</button><button type="button" id="x">Batal</button></div></form></details>
 <div class="row filters">${fil.map(([n,l,o])=>field(['f-'+n,l,o])).join('')}<label>Cari arsip<input id="q" type="search" placeholder="Judul, nomor, atau tanggal unggah"></label></div><div id="r"></div>`;
 const F=$('#u'),val=k=>{const e=$('[name=f-'+k+']');return e&&e.value},filter=()=>{const o={space:V.sp};if(V.cat)o.category=V.cat;for(const k of['category','tahun','class','subject_id','employee_id']){const v=val(k);if(v)o[k]=v}if(emp)o.employee_id=emp.id;return o};
 const nm=(a,id)=>a.find(x=>x[0]==id)?.[1]||'',cat=id=>me.categories.find(c=>c.id===id),achName=id=>ach.find(a=>a.id==id)?.name||'';
 const head=['Judul',...(cs.length>1?['Kategori']:[]),...(learn?['Mata pelajaran','Nama guru']:[]),...(peg&&!emp?['Pegawai']:[]),'Tanggal',...(adm?['Pengunggah']:[]),'Status','Aksi'];
 const row=d=>{const pv=priv(cat(d.cat)),st=STAT[d.status]||[d.status||'-',''];return [`<b>${esc(d.title)}</b><br><small>${esc([d.number,d.party,pres&&d.achievement_id?achName(d.achievement_id):'',d.note,d.file_name].filter(Boolean).join(', '))}</small>`,
  ...(cs.length>1?[esc(d.category)]:[]),...(learn?[esc(d.subject||'-'),esc(nm(teach,d.employee_id)||'-')]:[]),...(peg&&!emp?[esc(nm(emps,d.employee_id)||'-')]:[]),esc(d.date||d.created),...(adm?[esc(d.uploader)]:[]),
  badge(d.public?'Publik':'Privat',d.public?'pub':'')+' '+badge(st[0],st[1]),
  adm?btn('prev',d.id,'Pratinjau')+links(d)+btn('edit',d.id,'Ubah')+(pv||d.status==='ditolak'?'':btn('pub',d.id,d.public?'Jadikan privat':'Publikasikan'))+(d.status==='menunggu'?btn('ok',d.id,'Terima')+btn('no',d.id,'Tolak','dng'):d.status==='ditolak'?btn('ok',d.id,'Terima'):'')+btn('del',d.id,'Hapus','dng'):'Terkirim']};
 const gk=d=>learn?'Kelas '+d.class:kur?(d.tahun||'Tanpa tahun pelajaran'):peg&&!emp?(nm(emps,d.employee_id)||'Tanpa pegawai'):cs.length>1?d.category:'';
 const ord=k=>learn?GRADES.indexOf(k.replace('Kelas ','')):kur?-(me.years||[]).indexOf(k):0;
 let seq=0,timer;const list=async()=>{const n=++seq,R=$('#r');R.innerHTML='<div class="skel"></div>';const st=val('st');let l;
  try{l=await api('docs?'+new URLSearchParams({...filter(),q:$('#q').value}))}catch{R.innerHTML=empty('Arsip gagal dimuat. Muat ulang halaman.');return}if(n!==seq)return;
  const f=filter(),filtered=$('#q').value||st||Object.keys(f).some(k=>k!=='space'&&!(k==='category'&&V.cat)&&!(k==='employee_id'&&emp));
  l=l.filter(d=>!st||(st==='publik'?d.public:st==='privat'?!d.public:d.status===st));
  const keys=[...new Set(l.map(gk))].sort((a,b)=>learn||kur?ord(a)-ord(b):a.localeCompare(b,'id'));
  R.innerHTML=l.length?keys.map(k=>{const g=l.filter(d=>gk(d)===k);return `<section class="grp">${k?`<h2 class="gh">${esc(k)} <span class="badge">${g.length}</span></h2>`:''}${table(head,g.map(row))}</section>`}).join(''):empty(filtered?'Tidak ada dokumen yang cocok dengan pencarian atau filter.':'Belum ada dokumen. Gunakan tombol "Unggah dokumen" untuk menambahkan.');
  bind(async(k,i)=>{const d=l.find(x=>x.id==i);if(!d)return;if(k==='prev')return preview(d);if(k==='edit')return dialog('Ubah data',[['title','Judul','text',d.title],['number','Nomor surat','text',d.number],['note','Keterangan','text',d.note]],x=>api('docs/'+i,'PATCH',x));
   if((k==='del'&&!await ask('Hapus dokumen ini?'))||(k==='pub'&&!d.public&&!await ask('Tampilkan dokumen ini ke publik? Siapa pun dapat membukanya.'))||(k==='no'&&!await ask('Tolak dokumen ini? Dokumen tetap privat dan tidak tampil di halaman publik.')))return;
   try{await api('docs/'+i,k==='del'?'DELETE':'PATCH',k==='del'?undefined:k==='ok'?{accept:1}:k==='no'?{reject:1}:{public:!d.public});say(k==='del'?'Dokumen dihapus':k==='ok'?'Dokumen diterima':k==='no'?'Dokumen ditolak':d.public?'Dokumen dijadikan privat':'Dokumen dipublikasikan')}catch{}list()},'#r')};
 all('.filters select').forEach(x=>x.onchange=list);$('#q').oninput=()=>{clearTimeout(timer);timer=setTimeout(list,300)};$('#open').onclick=()=>{$('#up').open=true;F.scrollIntoView()};
 const file=F.elements.file,zone=file.parentNode,info=$('#i'),hint=info.textContent;
 const pick=()=>{const f=file.files[0];let err='';if(f&&!/\.(pdf|docx|xlsx|jpe?g|png)$/i.test(f.name))err='Format tidak didukung. Pilih PDF, DOCX, XLSX, JPG, atau PNG.';else if(f&&f.size>10485760)err='Berkas melebihi 10 MB. Pilih berkas yang lebih kecil.';
  if(err)file.value='';info.className=err?'bad':'';info.textContent=err||(f?`Terpilih: ${f.name} (${(f.size/1048576).toFixed(2)} MB)`:hint)};
 file.onchange=pick;F.onreset=()=>{info.className='';info.textContent=hint};
 zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')};zone.ondragleave=()=>zone.classList.remove('over');
 zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');file.files=e.dataTransfer.files;pick()};
 let x;$('#x').onclick=()=>{x?.abort();F.reset();$('progress').value=0};
 F.onsubmit=e=>{e.preventDefault();const body=new FormData(F),go=e.submitter;if(learn&&body.get('category')!=='kaldik'&&!body.get('employee_id')){say('Pilih nama guru.');return}
  go.disabled=true;x=new XMLHttpRequest();x.open('POST','/api/docs');x.setRequestHeader('X-Smara','1');x.upload.onprogress=p=>$('progress').value=p.loaded/p.total;
  x.onloadend=()=>{go.disabled=false;if(x.status===201){say('Dokumen tersimpan sebagai privat');F.reset();info.textContent='Berhasil: dokumen tersimpan sebagai privat.';$('progress').value=0;pres?route():list()}else{let t='Unggah dibatalkan atau gagal';try{t=JSON.parse(x.responseText).error}catch{}say(t);list()}};x.send(body)};
 list()}
addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#side')?.classList.contains('open')){$('#side').classList.remove('open');$('#menu')?.setAttribute('aria-expanded','false');$('#menu')?.focus()}});
for(const t of['dragover','drop'])addEventListener(t,e=>e.preventDefault());
$('#navbtn').onclick=e=>e.currentTarget.setAttribute('aria-expanded',$('#mainnav').classList.toggle('open'));
addEventListener('hashchange',()=>{fresh=true;$('#mainnav').classList.remove('open');$('#navbtn').setAttribute('aria-expanded','false');$('#side')?.classList.remove('open');route();window.scrollTo?.(0,0)});route();
