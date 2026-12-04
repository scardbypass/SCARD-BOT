'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const HOST=process.env.DASH_HOST||'127.0.0.1',PORT=Number(process.env.DASH_PORT||3188);
const page=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const DB=path.join(__dirname,'../database/imei-center.json');
const stock3bf=require('../lib/imeiCenter/stock3bf');
const SERVICES=['3b','1b','1bd','1ba','3bs','3bd','3bf'];
const crypto=require('crypto');
const PIN_HASHES=new Set(['829341','0808'].map(v=>crypto.createHash('sha256').update(v).digest('hex'))),sessions=new Map(),SESSION_MS=30*24*60*60*1000;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
const dateWib=x=>{if(!x)return '';const d=new Date(x);return isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
const send=(res,code,body,type)=>{res.writeHead(code,{...headers,'Content-Type':type});res.end(body)};
const cookies=req=>Object.fromEntries(String(req.headers.cookie||'').split(';').map(x=>x.trim().split('=')).filter(x=>x.length===2));
const authed=req=>{const token=cookies(req).cuan_session,exp=token&&sessions.get(token);if(!exp)return false;if(exp<Date.now()){sessions.delete(token);return false}return true};
const loginPage=`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#f4f5fb"><title>CUAN-BOT • Login</title><style>*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:22px;background:radial-gradient(circle at 15% 10%,#826df31f,transparent 32%),radial-gradient(circle at 90% 90%,#5d80ff17,transparent 30%),#f4f5fb;font-family:Inter,ui-rounded,-apple-system,BlinkMacSystemFont,"SF Pro Display",system-ui,sans-serif;color:#151b2d}.card{width:min(380px,100%);padding:34px 28px 27px;border:1px solid #ffffff;background:#ffffffc9;border-radius:34px;box-shadow:0 28px 80px #26335d18,0 2px 8px #26335d0a;backdrop-filter:blur(30px);-webkit-backdrop-filter:blur(30px)}.mark{width:62px;height:62px;margin:auto;border-radius:21px;display:grid;place-items:center;background:linear-gradient(145deg,#8a75fb,#5e4be7);box-shadow:0 15px 35px #715cf04a;color:#fff;font-size:29px}.title{text-align:center;margin-top:22px}.title h1{font-size:25px;letter-spacing:-.7px;margin:0}.title p{font-size:11px;color:#929bad;margin:7px 0 0}.pinWrap{position:relative;margin-top:28px}.pin{width:100%;height:62px;border:1px solid #e5e8f0;background:#f7f8fc;border-radius:19px;padding:0 18px;text-align:center;font-size:24px;font-weight:800;letter-spacing:10px;color:#222b43;outline:none;transition:.2s}.pin:focus{background:#fff;border-color:#8875f4;box-shadow:0 0 0 4px #725df012}.dots{display:flex;justify-content:center;gap:8px;margin-top:14px;height:8px}.dot{width:7px;height:7px;border-radius:50%;background:#d9dce6;transition:.18s}.dot.on{background:#735ff0;transform:scale(1.15)}.enter{width:100%;height:50px;border:0;border-radius:16px;margin-top:20px;background:linear-gradient(135deg,#7b66f5,#604ce8);box-shadow:0 10px 24px #715cf02c;color:white;font-weight:800;font-size:13px}.enter:active{transform:scale(.985)}.msg{height:17px;text-align:center;color:#c64d62;font-size:10px;margin-top:10px}.safe{display:flex;justify-content:center;align-items:center;gap:6px;color:#a0a8b8;font-size:9px;margin-top:7px}.safe b{color:#38a980;font-size:10px}@media(prefers-color-scheme:dark){body{background:radial-gradient(circle at 15% 10%,#705cf02a,transparent 32%),#0b1324;color:#eef2ff}.card{background:#121d32dc;border-color:#25324a;box-shadow:0 30px 80px #0006}.pin{background:#1b2842;border-color:#2d3b56;color:#eef2ff}.pin:focus{background:#1d2b46}.dot{background:#34415a}}</style></head><body><main class="card"><div class="mark">◇</div><div class="title"><h1>CUAN-BOT</h1><p>Masukkan PIN untuk membuka dashboard</p></div><form id="f"><div class="pinWrap"><input class="pin" id="pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="current-password" autofocus placeholder="••••••"><div class="dots" id="dots"></div></div><button class="enter" type="submit">Masuk</button><div class="msg" id="m"></div></form><div class="safe"><b>●</b> Sesi perangkat terlindungi</div></main><script>let busy=false;const draw=()=>{dots.innerHTML='';for(let i=0;i<6;i++){const d=document.createElement('i');d.className='dot'+(i<pin.value.length?' on':'');dots.append(d)}};draw();async function login(){if(busy)return;busy=true;m.textContent='';try{const r=await fetch('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:pin.value})}),d=await r.json();if(r.ok)return location.href='/';m.textContent=d.error||'PIN salah';pin.select()}finally{busy=false}}f.onsubmit=e=>{e.preventDefault();login()};pin.addEventListener('input',()=>{pin.value=pin.value.replace(/[^0-9]/g,'').slice(0,6);draw();m.textContent='';if(pin.value==='0808'||pin.value==='829341')login()})</script></body></html>`
const readBody=req=>new Promise((resolve,reject)=>{let raw='';req.on('data',c=>{raw+=c;if(raw.length>4096){reject(Error('Payload too large'));req.destroy()}});req.on('end',()=>resolve(raw));req.on('error',reject)});
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(req.method==='GET'&&url.pathname==='/login')return send(res,200,loginPage,'text/html; charset=utf-8');
 if(req.method==='POST'&&url.pathname==='/auth/login'){
  try{const body=JSON.parse(await readBody(req)||'{}'),hash=crypto.createHash('sha256').update(String(body.pin||'')).digest('hex');if(!PIN_HASHES.has(hash))return send(res,401,JSON.stringify({error:'PIN salah'}),'application/json; charset=utf-8');const token=crypto.randomBytes(32).toString('hex');sessions.set(token,Date.now()+SESSION_MS);res.writeHead(200,{...headers,'Content-Type':'application/json; charset=utf-8','Set-Cookie':'cuan_session='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(SESSION_MS/1000)});return res.end(JSON.stringify({ok:true}))}catch(e){return send(res,400,JSON.stringify({error:'Login gagal'}),'application/json; charset=utf-8')}
 }
 if(req.method==='POST'&&url.pathname==='/auth/logout'){const token=cookies(req).cuan_session;if(token)sessions.delete(token);res.writeHead(200,{...headers,'Content-Type':'application/json','Set-Cookie':'cuan_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0'});return res.end(JSON.stringify({ok:true}))}
 if(!authed(req)){if(req.method==='GET'&&url.pathname==='/') {res.writeHead(302,{Location:'/login',...headers});return res.end()}return send(res,401,JSON.stringify({error:'Unauthorized'}),'application/json; charset=utf-8')}
 if(req.method==='POST'&&url.pathname==='/api/payment-accounts'){
  try{
   const body=JSON.parse(await readBody(req)||'{}'),accounts=Array.isArray(body.accounts)?body.accounts:null;if(!accounts||accounts.length>20)return send(res,400,JSON.stringify({error:'Data rekening tidak valid'}),'application/json; charset=utf-8');
   const clean=accounts.map((x,i)=>{const bank=String(x.bank||'').trim().toUpperCase(),rawNumber=String(x.number||'').trim(),number=rawNumber.split('').filter(ch=>ch>='0'&&ch<='9').join(''),name=String(x.name||'').trim();if(!bank&&!rawNumber&&!name)return null;if(!bank||bank.length>30||!(number.length>=5&&number.length<=30)||!name||name.length>100)throw Error('Rekening ke-'+(i+1)+' belum lengkap');return {id:String(x.id||crypto.randomBytes(6).toString('hex')).slice(0,40),bank,number,name,enabled:x.enabled!==false,primary:!!x.primary}}).filter(Boolean);
   if(clean.length&&!clean.some(x=>x.primary))clean[0].primary=true;let found=false;for(const x of clean){if(x.primary&&!found)found=true;else if(x.primary)x.primary=false}
   const db=JSON.parse(fs.readFileSync(DB,'utf8'));db.settings||={};db.settings.paymentAccounts=clean;const primary=clean.find(x=>x.primary&&x.enabled!==false)||clean.find(x=>x.enabled!==false);db.settings.bank=primary?{name:primary.bank,number:primary.number,holder:primary.name}:null;const tmp=DB+'.dashboard.tmp';fs.writeFileSync(tmp,JSON.stringify(db,null,2));fs.renameSync(tmp,DB);return send(res,200,JSON.stringify({ok:true,accounts:clean}),'application/json; charset=utf-8');
  }catch(e){return send(res,400,JSON.stringify({error:e.message||'Gagal menyimpan rekening'}),'application/json; charset=utf-8')}
 }
 if(req.method==='POST'&&url.pathname==='/api/seller/update'){
  try{
   const body=JSON.parse(await readBody(req)||'{}'),group=String(body.group||''),name=String(body.name||'').trim(),updates=Array.isArray(body.services)?body.services:null;
   if(!group||group.length>150||!group.endsWith('@g.us'))return send(res,400,JSON.stringify({error:'Grup tidak valid'}),'application/json; charset=utf-8');
   if(!name||name.length>100)return send(res,400,JSON.stringify({error:'Nama grup wajib diisi, maksimal 100 karakter'}),'application/json; charset=utf-8');
   if(!updates)return send(res,400,JSON.stringify({error:'Data layanan tidak valid'}),'application/json; charset=utf-8');
   const normalized={};
   for(const service of SERVICES)normalized[service]={price:0,enabled:false};
   for(const x of updates){
    const service=String(x.service||'').toLowerCase(),price=Number(x.price||0);
    if(!SERVICES.includes(service))return send(res,400,JSON.stringify({error:'Layanan tidak valid: '+service}),'application/json; charset=utf-8');
    if(!Number.isSafeInteger(price)||price<0||price>100000000)return send(res,400,JSON.stringify({error:'Harga '+service.toUpperCase()+' tidak valid'}),'application/json; charset=utf-8');
    normalized[service]={price,enabled:price>0&&x.enabled===true};
   }
   const state=JSON.parse(fs.readFileSync(DB,'utf8')),seller=state.settings?.sellerGroups?.[group];
   if(!seller)return send(res,404,JSON.stringify({error:'Seller tidak ditemukan'}),'application/json; charset=utf-8');
   seller.name=name;seller.services={};seller.prices={};
   for(const service of SERVICES){seller.prices[service]=normalized[service].price;seller.services[service]=normalized[service].enabled}
   const tmp=DB+'.dashboard.'+process.pid+'.'+Date.now()+'.tmp';fs.writeFileSync(tmp,JSON.stringify(state,null,2));fs.renameSync(tmp,DB);
   return send(res,200,JSON.stringify({ok:true,group,name,services:normalized}),'application/json; charset=utf-8');
  }catch(e){console.error('[DASHBOARD SELLER UPDATE]',e.message);return send(res,400,JSON.stringify({error:e.message||'Gagal menyimpan seller'}),'application/json; charset=utf-8')}
 }
 if(req.method==='POST'&&url.pathname==='/api/seller/name'){
  try{
   const body=JSON.parse(await readBody(req)||'{}'),group=String(body.group||''),name=String(body.name||'').trim();
   if(!(group.endsWith('@g.us')&&group.slice(0,-5).length>=10&&group.slice(0,-5).length<=30&&[...group.slice(0,-5)].every(ch=>ch>='0'&&ch<='9')))return send(res,400,JSON.stringify({error:'Grup tidak valid'}),'application/json; charset=utf-8');
   if(!name||name.length>100)return send(res,400,JSON.stringify({error:'Nama grup wajib diisi, maksimal 100 karakter'}),'application/json; charset=utf-8');
   const state=JSON.parse(fs.readFileSync(DB,'utf8')),seller=state.settings?.sellerGroups?.[group];
   if(!seller)return send(res,404,JSON.stringify({error:'Seller tidak ditemukan'}),'application/json; charset=utf-8');
   seller.name=name;const tmp=DB+'.dashboard.tmp';fs.writeFileSync(tmp,JSON.stringify(state,null,2));fs.renameSync(tmp,DB);
   return send(res,200,JSON.stringify({ok:true,group,name}),'application/json; charset=utf-8');
  }catch(e){console.error('[DASHBOARD SELLER NAME]',e.message);return send(res,400,JSON.stringify({error:e.message||'Gagal menyimpan nama grup'}),'application/json; charset=utf-8')}
 }
 if(req.method==='POST'&&url.pathname==='/api/seller/service'){
  try{
   const body=JSON.parse(await readBody(req)||'{}'),group=String(body.group||''),service=String(body.service||'').toLowerCase(),price=Number(body.price),enabled=body.enabled;
   if(!(group.endsWith('@g.us')&&group.slice(0,-5).length>=10&&group.slice(0,-5).length<=30&&[...group.slice(0,-5)].every(ch=>ch>='0'&&ch<='9'))||!SERVICES.includes(service))return send(res,400,JSON.stringify({error:'Grup atau layanan tidak valid'}),'application/json; charset=utf-8');
   if(!Number.isSafeInteger(price)||price<0||price>100000000)return send(res,400,JSON.stringify({error:'Harga tidak valid'}),'application/json; charset=utf-8');
   if(typeof enabled!=='boolean')return send(res,400,JSON.stringify({error:'Status layanan tidak valid'}),'application/json; charset=utf-8');
   const state=JSON.parse(fs.readFileSync(DB,'utf8')),seller=state.settings?.sellerGroups?.[group];
   if(!seller)return send(res,404,JSON.stringify({error:'Seller tidak ditemukan'}),'application/json; charset=utf-8');
   seller.services||={};seller.prices||={};seller.services[service]=enabled;seller.prices[service]=price;
   const tmp=DB+'.dashboard.tmp';fs.writeFileSync(tmp,JSON.stringify(state,null,2));fs.renameSync(tmp,DB);
   return send(res,200,JSON.stringify({ok:true,group,service,price,enabled}),'application/json; charset=utf-8');
  }catch(e){console.error('[DASHBOARD SELLER]',e.message);return send(res,400,JSON.stringify({error:e.message||'Gagal menyimpan layanan'}),'application/json; charset=utf-8')}
 }
 if(req.method==='POST'&&url.pathname==='/api/stock/3bf'){
  try{
   const body=JSON.parse(await readBody(req)||'{}'),value=Number(body.value);
   if(!Number.isSafeInteger(value)||value<0||value>100000)return send(res,400,JSON.stringify({error:'Stok tidak valid'}),'application/json; charset=utf-8');
   stock3bf.set(value);
   return send(res,200,JSON.stringify({ok:true,available:stock3bf.available(),daily:stock3bf.stock().daily}),'application/json; charset=utf-8');
  }catch(e){console.error('[DASHBOARD STOCK]',e.message);return send(res,400,JSON.stringify({error:e.message||'Gagal menyimpan stok'}),'application/json; charset=utf-8')}
 }
 if(req.method!=='GET')return send(res,405,'Method not allowed','text/plain');
 if(url.pathname==='/'){
  return send(res,200,page,'text/html; charset=utf-8');
 }
 if(url.pathname==='/api/data'){
  try{
   const state=JSON.parse(fs.readFileSync(DB,'utf8'));
   const orders=(state.orders||[]).map(o=>({id:o.id||'',imei:o.imei||'',service:o.service||'',group:o.group||'',status:o.status||'',price:Number(o.price||0),createdAt:o.createdAt||'',finishedAt:o.finishedAt||'',date:dateWib(o.createdAt),paymentMode:o.paymentMode||''}));
   const groups=Object.entries(state.settings?.sellerGroups||{}).map(([id,g])=>{const services=SERVICES.map(service=>{const p=Number(g?.prices?.[service]??0),configured=g?.services?.[service]===true,enabled=state.settings?.enabled!==false&&state.settings?.serviceGlobalEnabled?.[service]!==false&&g?.enabled!==false&&configured&&p>0&&(service!=='3bf'||stock3bf.available()>0);return {service,price:p,enabled}});const sellerOrders=orders.filter(o=>o.group===id),success=sellerOrders.filter(o=>String(o.status).toLowerCase()==='success').length;return {id,name:g?.name||'',enabled:g?.enabled!==false,mode:state.wallets?.[id]?.mode||'postpaid',balance:Number(state.wallets?.[id]?.balance||0),totalOrders:sellerOrders.length,success,services}});
   return send(res,200,JSON.stringify({orders,groups,paymentAccounts:Array.isArray(state.settings?.paymentAccounts)&&state.settings.paymentAccounts.length?state.settings.paymentAccounts:(state.settings?.bank?[{id:'legacy',bank:state.settings.bank.name,number:state.settings.bank.number,name:state.settings.bank.holder,enabled:true,primary:true}]:[]),stock3bf:{available:stock3bf.available(),daily:stock3bf.stock().daily},updatedAt:new Date().toISOString()}),'application/json; charset=utf-8');
  }catch(e){console.error('[DASHBOARD]',e.message);return send(res,500,JSON.stringify({error:'Data belum tersedia'}),'application/json')}
 }
 send(res,404,'Not found','text/plain');
}).listen(PORT,HOST,()=>console.log('CUAN dashboard listening on '+HOST+':'+PORT));
