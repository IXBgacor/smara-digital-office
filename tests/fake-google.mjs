// Google Drive TIRUAN untuk pengujian (bukan Google sungguhan). Meniru: token OAuth, files.list, folder, multipart upload, media, trash.
export const CID='cid-TEST-123',CSEC='GOCSPX-test-secret-VALUE',RTOK='1//refresh-test-VALUE',SECRETS=[CID,CSEC,RTOK];
export const GOOGLE_ENV={GOOGLE_CLIENT_ID:CID,GOOGLE_CLIENT_SECRET:CSEC,GOOGLE_REFRESH_TOKEN:RTOK};
export function fakeGoogle(){
 const S={files:new Map(),n:0,tokens:0,valid:new Set(),calls:[],inject:[],hooks:{},ttl:3600,badGrant:false,mismatch:false};
 const id=p=>p+(++S.n).toString(36).padStart(12,'0'),j=(b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{'Content-Type':'application/json'}}),err=(s,reason)=>j({error:{code:s,errors:[{reason}],status:reason}},s);
 S.live=(f=>[...S.files.values()].filter(f));S.creates=()=>S.calls.filter(c=>c.method==='POST'&&c.path==='/upload/drive/v3/files');
 S.fetch=async(url,o={})=>{
  const u=new URL(String(url)),method=(o.method||'GET').toUpperCase(),auth=(o.headers?.Authorization||'').replace('Bearer ','');
  S.calls.push({method,url:String(url),path:u.pathname,auth});
  const k=S.inject.find(x=>x.match.test(method+' '+u.host+u.pathname+u.search)&&x.times>0);
  if(k){k.times--;if(k.network)throw new TypeError('fetch failed');return err(k.status,k.reason||'')}
  if(u.host==='oauth2.googleapis.com'){
   const b=new URLSearchParams(o.body);
   if(b.get('grant_type')!=='refresh_token'||b.get('client_id')!==CID||b.get('client_secret')!==CSEC||b.get('refresh_token')!==RTOK||S.badGrant)return j({error:'invalid_grant',error_description:'Token has been expired or revoked.'},400);
   const t='at-'+(++S.tokens);S.valid.add(t);return j({access_token:t,expires_in:S.ttl,token_type:'Bearer'})}
  if(u.host!=='www.googleapis.com')throw new Error('host tak terduga: '+u.host);
  if(!S.valid.has(auth))return err(401,'authError');
  if(u.pathname.includes('/permissions'))return j({},200);
  if(method==='GET'&&u.pathname==='/drive/v3/files'){
   await S.hooks.list?.();
   const q=u.searchParams.get('q'),nm=q.match(/name='((?:\\.|[^'])*)'/)[1].replace(/\\(.)/g,'$1'),par=q.match(/'([^']+)' in parents/)?.[1];
   return j({files:S.live(f=>f.folder&&!f.trashed&&f.name===nm&&(!par||f.parents?.includes(par))).map(f=>({id:f.id}))})}
  if(method==='POST'&&u.pathname==='/drive/v3/files'){const b=JSON.parse(o.body),f={id:id('F'),name:b.name,parents:b.parents,folder:b.mimeType==='application/vnd.google-apps.folder',trashed:false};S.files.set(f.id,f);return j({id:f.id})}
  if(method==='POST'&&u.pathname==='/upload/drive/v3/files'){
   S.hooks.upload?.();const bd=Buffer.from(o.body),bnd=Buffer.from('--'+/boundary=(\S+)/.exec(o.headers['Content-Type'])[1]);
   const i0=bd.indexOf(bnd),i1=bd.indexOf(bnd,i0+1),i2=bd.indexOf(bnd,i1+1),hd=Buffer.from('\r\n\r\n');
   const meta=JSON.parse(bd.subarray(bd.indexOf(hd,i0)+4,i1-2).toString()),ps=bd.indexOf(hd,i1)+4,mime=/Content-Type: ([^\r]+)/.exec(bd.subarray(i1,ps).toString())[1],bytes=bd.subarray(ps,i2-2);
   if(!meta.parents?.every(p=>S.files.get(p)&&!S.files.get(p).trashed))return err(404,'notFound');
   const f={id:id('D'),name:meta.name,parents:meta.parents,mime,bytes:Buffer.from(bytes),trashed:false,props:meta.appProperties};S.files.set(f.id,f);return j({id:f.id,size:String(bytes.length+(S.mismatch?1:0))})}
  const m=u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
  if(m){const f=S.files.get(m[1]);if(!f)return err(404,'notFound');
   if(method==='GET'&&u.searchParams.get('alt')==='media')return new Response(f.bytes,{headers:{'Content-Type':'application/octet-stream'}});
   if(method==='GET')return j({id:f.id,trashed:f.trashed,size:f.bytes?String(f.bytes.length):undefined});
   if(method==='PATCH'){f.trashed=JSON.parse(o.body).trashed===true;return j({id:f.id})}}
  return err(400,'badRequest')};
 return S}

