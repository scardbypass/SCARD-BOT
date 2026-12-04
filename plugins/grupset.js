const {state,save,reload,allowed,invoiceLocked,price,operational}=require('../lib/imeiCenter/store');
const stock3bf=require('../lib/imeiCenter/stock3bf');
const SERVICES=['3b','1b','1bd','1ba','3bs','3bd','3bf'];
const valid=id=>/^\d{10,30}@g\.us$/.test(String(id||''));
const money=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
function info(id){
 reload();
 const seller=state.settings.sellerGroups[id];
 if(!seller)return '🔒 Grup belum terdaftar sebagai seller.';
 const locked=invoiceLocked(id);
 const lines=['╭──〔 CUAN-BOT • INFORMASI GRUP 〕','│ Status: '+(locked?'🔒 TERKUNCI (INVOICE)':seller.enabled!==false&&state.settings.enabled!==false?'🟢 AKTIF':'🔴 NONAKTIF'),'├── LAYANAN'];
 for(const s of SERVICES){
  const amount=price(s,id);
  const active=allowed(s,id)&&amount>0&&operational(s)&&(s!=='3bf'||stock3bf.available()>0);
  if(!active||amount<=0)continue;
  lines.push('│ 🟢 '+s.toUpperCase()+' • '+money(amount)+' • BUKA');
 }
 lines.push('│ Stok 3BF: '+stock3bf.available()+' data');
 lines.push('│ Ketik /3b, /1b, /1bd atau /1ba untuk cara order.','╰── CUAN-BOT');
 return lines.join('\n');
}
module.exports={commands:['grupinfo','grup','grupset','grupoff'],registered:false,async run({sock,msg,reply,command,args,isOwner}){
 reload();
 const current=String(msg?.key?.remoteJid||'');
 if(command==='grup'){
  if(!isOwner)return reply('❌ Khusus owner.');
  if(String(args[0]||'').toLowerCase()!=='add'||args.length!==1)return reply('Format: /grup add');
  if(!current.endsWith('@g.us'))return reply('❌ /grup add harus dikirim di grup yang ingin dijadikan seller.');
  let meta;
  try{meta=await sock.groupMetadata(current)}catch(e){return reply('❌ Data grup tidak dapat dibaca. Pastikan bot sudah menjadi anggota grup.')}
  if(state.settings.sellerGroups[current])return reply('ℹ️ Grup ini sudah terdaftar sebagai seller.');
  const services={},prices={};
  for(const service of SERVICES){services[service]=false;prices[service]=0}
  state.settings.sellerGroups[current]={
   enabled:true,
   name:meta.subject||current,
   services,
   prices
  };
  save();
  return reply([
   '✅ CUAN-BOT • SELLER TERDAFTAR',
   '👥 '+(meta.subject||current),
   '🔴 Semua layanan: OFF',
   '💰 Semua harga: Rp0',
   '',
   'Atur layanan dan harga selanjutnya melalui panel web.'
  ].join('\n'));
 }
 if(command==='grupinfo'){
  if(!args.length)return current.endsWith('@g.us')?reply(info(current)):reply('Gunakan /grupinfo di grup seller.');
  if(!isOwner)return reply('❌ Khusus owner untuk melihat grup lain.');
  return args.length===1&&valid(args[0])?reply(info(args[0])):reply('Format: /grupinfo ID_GRUP');
 }
 if(!isOwner)return reply('❌ Khusus owner.');
 const [id,service,raw]=args;
 if(!valid(id)||!SERVICES.includes(String(service||'').toLowerCase()))return reply('Format: /grupset ID_GRUP 3b 90000 atau /grupoff ID_GRUP 3b');
 const s=service.toLowerCase();
 if(command==='grupset'&&(args.length!==3||!/^\d+$/.test(raw||'')||!Number.isSafeInteger(Number(raw))||Number(raw)<=0))return reply('Format: /grupset ID_GRUP 3b 90000 (harga positif)');
 if(command==='grupoff'&&args.length!==2)return reply('Format: /grupoff ID_GRUP 3b');
 let meta;
 try{meta=await sock.groupMetadata(id)}catch(e){return reply('❌ Grup tidak dapat diakses. Pastikan bot sudah join dan ID benar.')}
 const seller=state.settings.sellerGroups[id]||{enabled:true,services:{},prices:{}};
 seller.services||={};seller.prices||={};seller.name=meta.subject||seller.name||id;
 if(command==='grupset'){seller.enabled=true;seller.services[s]=true;seller.prices[s]=Number(raw)}
 else seller.services[s]=false;
 state.settings.sellerGroups[id]=seller;
 save();
 const message=command==='grupset'
 ?'✅ CUAN-BOT • LAYANAN AKTIF\n📦 '+s.toUpperCase()+'\n💰 '+money(price(s,id))+' / SUCCESS\n📱 Order: /'+s+' 356424104776994'
 :'🔴 CUAN-BOT • LAYANAN NONAKTIF\n📦 '+s.toUpperCase();
 try{await sock.sendMessage(id,{text:message})}
 catch(e){return reply('⚠️ Pengaturan tersimpan, tetapi pengumuman ke grup gagal terkirim.')}
 return reply('✅ Pengaturan tersimpan dan diumumkan ke '+(meta.subject||id));
}};