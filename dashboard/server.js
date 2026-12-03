'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const HOST=process.env.DASH_HOST||'127.0.0.1',PORT=Number(process.env.DASH_PORT||3188);
const page=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const DB=path.join(__dirname,'../database/imei-center.json');
const stock3bf=require('../lib/imeiCenter/stock3bf');
const SERVICES=['3b','1b','1bd','1ba','3bs','3bd','3bf'];
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};
const dateWib=x=>{if(!x)return '';const d=new Date(x);return isNaN(d.getTime())?'':new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
const send=(res,code,body,type)=>{res.writeHead(code,{...headers,'Content-Type':type});res.end(body)};
const readBody=req=>new Promise((resolve,reject)=>{let raw='';req.on('data',c=>{raw+=c;if(raw.length>4096){reject(Error('Payload too large'));req.destroy()}});req.on('end',()=>resolve(raw));req.on('error',reject)});
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(req.method==='POST'&&url.pathname==='/api/seller/name'){
  try{
   const body=JSON.parse(await readBody(req)||'{}'),group=String(body.group||''),name=String(body.name||'').trim();
   if(!/^\\d{10,30}@g\\.us$/.test(group))return send(res,400,JSON.stringify({error:'Grup tidak valid'}),'application/json; charset=utf-8');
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
   if(!/^\\d{10,30}@g\\.us$/.test(group)||!SERVICES.includes(service))return send(res,400,JSON.stringify({error:'Grup atau layanan tidak valid'}),'application/json; charset=utf-8');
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
   const groups=Object.entries(state.settings?.sellerGroups||{}).map(([id,g])=>{const services=SERVICES.map(service=>{const p=Number(g?.prices?.[service]??state.settings?.globalPrices?.[service]??0),enabled=state.settings?.enabled!==false&&state.settings?.serviceGlobalEnabled?.[service]!==false&&g?.enabled!==false&&g?.services?.[service]!==false&&p>0&&(service!=='3bf'||stock3bf.available()>0);return {service,price:p,enabled}});return {id,name:g?.name||'',enabled:g?.enabled!==false,mode:state.wallets?.[id]?.mode||'postpaid',balance:Number(state.wallets?.[id]?.balance||0),services}});
   return send(res,200,JSON.stringify({orders,groups,stock3bf:{available:stock3bf.available(),daily:stock3bf.stock().daily},updatedAt:new Date().toISOString()}),'application/json; charset=utf-8');
  }catch(e){console.error('[DASHBOARD]',e.message);return send(res,500,JSON.stringify({error:'Data belum tersedia'}),'application/json')}
 }
 send(res,404,'Not found','text/plain');
}).listen(PORT,HOST,()=>console.log('CUAN dashboard listening on '+HOST+':'+PORT));
