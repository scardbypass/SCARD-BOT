const {state,save,price,allowed,invoiceLocked,outstanding,active,schedule,operational,wallet,available,reserve,settle,release,ceirConfig,chargeCeir,reload,paymentAccounts}=require('./store');
const {check}=require('./ceirgo');
const SERVICES=['3b','1b','1bd','1ba','3bs','3bd','3bf'];
const stock3bf=require('./stock3bf');
const rup=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
const jid=msg=>msg?.key?.remoteJid||'';
const group=msg=>jid(msg).endsWith('@g.us');
const title=s=>'╭──〔 '+(process.env.BOT_NAME||'CUAN-BOT')+' • '+s.toUpperCase()+' 〕';
const bank=()=>{const list=paymentAccounts().filter(x=>x.enabled!==false);if(!list.length)return '';return '\n'+list.sort((a,b)=>Number(b.primary)-Number(a.primary)).map((b,i)=>['🏦 '+String(b.bank||'-').toUpperCase()+(b.primary?' • UTAMA':''),'💳 '+b.number,'👤 '+b.name].join('\n')).join('\n\n')};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const wibExpiry=at=>{const d=new Date(at);if(isNaN(d.getTime()))return '—';const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));const base=new Date(Date.UTC(Number(p.year),Number(p.month),1));const max=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+1,0)).getUTCDate();return String(Math.min(Number(p.day),max)).padStart(2,'0')+'/'+String(base.getUTCMonth()+1).padStart(2,'0')+'/'+base.getUTCFullYear()+' '+p.hour+':'+p.minute+' WIB'};
const ownerJid=()=>String(process.env.OWNER_NUMBER||'').replace(/\D/g,'')+'@s.whatsapp.net';
function settingsFor(g){return state.settings.sellerGroups[g]||null}
function menu(service,g){return [title(service),'│ 📱 '+service.toUpperCase()+' IMEI SERVICE','│ 🟢 Status : '+(allowed(service,g)&&operational(service)?'ONLINE':'OFFLINE'),'│ 💰 Harga : '+rup(price(service,g))+' / SUCCESS','│','├── CARA ORDER','│ /'+service+' 356424104776994','│','│ ✅ UNKNOWN : Diterima','│ ❌ ROAMER / REGISTERED : Ditolak','│ ⚠️ API ERROR : Ditolak','│ 💳 Registrasi bayar jika SUCCESS','╰── CUAN-BOT'].join('\n')}
async function command(ctx){
 reload();
 const {sock,msg,reply,command,args,isOwner}=ctx,service=command.toLowerCase(),g=jid(msg),a=String(args[0]||'').toLowerCase(),s=state.settings;
 if(!group(msg)&&!(isOwner&&(a==='bank'||(['1b','1bd'].includes(service)&&(['on','off','status'].includes(a))))))return;
 const seller=settingsFor(g);
 if(a==='operator'&&isOwner){const op=String(args[1]||'').toLowerCase();if(op==='set'){s.operatorGroups[service]=g;save();return reply('✅ Grup ini menjadi operator '+service.toUpperCase())}if(op==='off'){delete s.operatorGroups[service];save();return reply('✅ Operator '+service.toUpperCase()+' dinonaktifkan')}return reply('👥 Operator '+service.toUpperCase()+': '+(s.operatorGroups[service]||'Belum diatur'))}
 if(a==='add'&&isOwner){s.sellerGroups[g]=s.sellerGroups[g]||{enabled:true,services:{},prices:{}};save();return reply('✅ Grup seller terdaftar. /'+service+' untuk menu')}
 if(a==='del'&&isOwner){if(outstanding(g).length||wallet(g).balance!==0||Object.keys(wallet(g).holds).length||state.orders.some(o=>o.group===g&&['checking','pending','processing'].includes(o.status)))return reply('❌ Masih ada tagihan/order aktif. Lunasi dan selesaikan terlebih dahulu.');delete s.sellerGroups[g];save();return reply('✅ Grup seller dihapus')}
 if(a==='harga'&&isOwner){if(args[1]==='global'&&/^\d+$/.test(args[2]||'')){s.globalPrices[service]=Number(args[2]);save();return reply('✅ Harga global '+service.toUpperCase()+': '+rup(s.globalPrices[service]))}if(args[1]==='default'){if(!seller)return reply('❌ Grup belum terdaftar');delete seller.prices[service];save();return reply('✅ Harga mengikuti global: '+rup(price(service,g)))}if(/^\d+$/.test(args[1]||'')&&seller){seller.prices[service]=Number(args[1]);save();return reply('✅ Harga khusus grup: '+rup(price(service,g)))}return reply('Gunakan /'+service+' harga global 25000 | harga 20000 | harga default')}
 if(a==='global'&&isOwner&&['on','off'].includes(args[1])){s.enabled=args[1]==='on';save();return reply('✅ Semua layanan '+args[1].toUpperCase())}
 if(['on','off'].includes(a)&&isOwner){if(['1b','1bd'].includes(service)){s.serviceGlobalEnabled ||= {};s.serviceGlobalEnabled[service]=a==='on';save();return reply('✅ '+service.toUpperCase()+' GLOBAL '+a.toUpperCase()+' — berlaku di semua grup seller. Order yang sudah diproses tetap disinkronkan.')}if(!seller)return reply('❌ Grup belum terdaftar');seller.services[service]=a==='on';save();return reply('✅ '+service.toUpperCase()+' '+a.toUpperCase())}
 if(a==='bank'&&isOwner){
  const parts=args.slice(1);
  const values=String(parts[0]||'').toLowerCase()==='global'?parts.slice(1):parts;
  const action=String(values[0]||'').toLowerCase();
  if(action==='off'&&values.length===1){
   s.bank=null;save();return reply('✅ Rekening invoice GLOBAL dinonaktifkan untuk semua grup seller.');
  }
  if(values.length>=3&&String(values[0]).trim()&&/^\d{5,30}$/.test(String(values[1]))&&values.slice(2).join(' ').trim()){
   s.bank={name:String(values[0]).trim().toUpperCase(),number:String(values[1]),holder:values.slice(2).join(' ').trim()};
   save();
   return reply(['✅ Rekening invoice GLOBAL disimpan.','🏦 '+s.bank.name,'💳 '+s.bank.number,'👤 '+s.bank.holder,'Berlaku untuk semua layanan dan grup seller.'].join('\n'));
  }
  if(values.length===0)return reply(s.bank?['🏦 Rekening invoice GLOBAL',s.bank.name,s.bank.number,s.bank.holder].join('\n'):'⚠️ Rekening invoice global belum diatur.');
  return reply(['Format:','/'+service+' bank global BCA 1234567890 NAMA PEMILIK','/'+service+' bank global off','/'+service+' bank'].join('\n'));
 }
 if(a==='invoice'){if(!seller)return reply('❌ Grup belum terdaftar');return reply(invoice(g))}
 if(a==='status'&&isOwner)return reply('⚙️ '+service.toUpperCase()+'\nOperator: '+(s.operatorGroups[service]||'-')+'\nHarga global: '+rup(s.globalPrices[service])+'\nHarga grup: '+rup(price(service,g))+'\nGlobal: '+(s.enabled?'ON':'OFF')+(['1b','1bd'].includes(service)?'\n'+service.toUpperCase()+' GLOBAL: '+(s.serviceGlobalEnabled?.[service]===false?'OFF':'ON'):'')+'\nGrup: '+(seller?.services?.[service]===false?'OFF':'ON'))
 if(!seller)return; // Silent in unregistered seller groups
 if(!a)return reply(menu(service,g));
 if(!/^\d{15}$/.test(a)||args.length!==1)return reply('❌ Format: /'+service+' 356424104776994');
 if(invoiceLocked(g))return reply('🔒 GRUP TERKUNCI: Invoice belum lunas. Hubungi owner untuk pembayaran /payment all confirm.');
 if(!allowed(service,g))return reply('🔴 Layanan '+service.toUpperCase()+' sedang OFFLINE.');
 if(!operational(service)){const h=schedule(service);return reply('🔴 LAYANAN '+service.toUpperCase()+' SEDANG TUTUP\\n⏰ Jam operasional: '+h.open+'–'+h.close+' WIB\\nSilakan order kembali saat layanan dibuka.');}
 if(!['1b','1bd'].includes(service)&&!s.operatorGroups[service])return reply('⚠️ Grup operator '+service.toUpperCase()+' belum diatur.');
 if(price(service,g)<=0)return reply('⚠️ Harga layanan belum diatur oleh owner.');
 if(service==='3bf'&&stock3bf.available()<=0)return reply('🔴 Layanan 3BF sedang ditutup sementara.');
 if(service==='3bf'&&s.operatorLocks?.['3bf']?.locked)return reply('🔒 Layanan 3BF ditutup sementara karena tagihan operator belum lunas.');
 if(active(a)&&!(msg.apiOrderId&&active(a).id===msg.apiOrderId)){
  if(msg.apiOrderId){
   const apiOrder=state.orders.find(o=>o.id===msg.apiOrderId&&o.source==='dhru'&&o.group===g);
   if(apiOrder&&apiOrder.status==='checking'){
    apiOrder.status='rejected';apiOrder.reason='IMEI already processing';apiOrder.finishedAt=new Date().toISOString();release(apiOrder);save();
    console.log('[DHRU FINAL]',apiOrder.id,'status=rejected reason=duplicate_imei');
   }
  }
  return reply([title(service),'│ ⚠️ ORDER DITOLAK','│ 📱 IMEI : '+a,'│ 🔒 IMEI sedang diproses','│ oleh seller lain.','╰── CUAN-BOT'].join('\n'));
 }
 // Lock sebelum request API agar order bersamaan tidak lolos
 let order={id:msg.apiOrderId||Date.now().toString(36)+Math.random().toString(36).slice(2,8),service,imei:a,group:g,originKey:msg.key,source:msg.apiOrderId?'dhru':'whatsapp',price:price(service,g),status:'checking',createdAt:new Date().toISOString(),date:today()};
 const payMode=wallet(g).mode;
 if(!msg.apiOrderId && !reserve(g,order.id,order.price))return reply('❌ SALDO GRUP TIDAK CUKUP\\n💰 Saldo tersedia: '+rup(available(g))+'\\n💳 Harga order: '+rup(order.price)+'\\nHubungi owner untuk top up.');
 order.paymentMode=payMode;
 if(msg.apiOrderId){
  const reserved=state.orders.find(o=>o.id===msg.apiOrderId&&o.group===g&&o.imei===a&&o.service===service&&o.source==='dhru');
  if(!reserved)return reply('❌ Order API tidak ditemukan');
  if(reserved.status!=='checking')return; // Already handled or finalized; do not process twice.
  if(reserved.status==='cancelled'){release(reserved);return;}
  // Keep original API reference, price, creation timestamp and reserved funds.
  reserved.originKey=msg.key;
  order=reserved;
 }else{
  state.orders.push(order);
 }
 if(service==='3bf'&&!stock3bf.reserve(order.id)){release(order);order.status='rejected';order.reason='STOCK_EMPTY';order.finishedAt=new Date().toISOString();save();return reply('🔴 Layanan 3BF sedang ditutup sementara.');}
 save();
 void Promise.resolve().then(()=>reply(service==='1b'?['╭──〔 🔍 CUAN-BOT 〕','│ VERIFIKASI IMEI','╰──────────────────','','📱 IMEI','*'+a+'*','','🌐 Provider : Ceir','⏳ Status : CHECKING','','Sedang memeriksa status IMEI.','Mohon tunggu sebentar...'].join('\n'):'🔍 IMEI '+a+' sedang diverifikasi melalui Ceir...')).catch(e=>console.error('[IMEI NOTIFY]',e.message));
 if(service==='1b'){
  const digipos=require('./digipos');
  let health;
  try{health=await digipos.register(a,{submit:false})}
  catch(e){health={status:'connection_error',reason:'DigiPOS preflight error'};console.error('[1B PREFLIGHT]',e.message)}
  if(order.status==='cancelled'){release(order);return}
  if(health.status!=='ready_for_review'){
   order.status='cancelled';order.reason='DIGIPOS_UNAVAILABLE';order.providerStatus=health.status;order.providerReason=health.reason||'DigiPOS unavailable';
   order.finishedAt=new Date().toISOString();order.finishedDate=today();release(order);save();
   return reply('❌ 1B OTOMATIS CANCEL\n📱 IMEI: '+a+'\n🌐 DigiPOS tidak siap: '+order.providerReason+'\n🔍 CEIR tidak diperiksa\n💰 Biaya registrasi Rp0');
  }
 }
 if(service==='1bd'){
  const direct=require('./digiposDirect');
  let health;
  try{health=await direct.preflight()}
  catch(e){health={ready:false,reason:'1BD API preflight error'};console.error('[1BD PREFLIGHT]',e.message)}
  if(order.status==='cancelled'){release(order);return}
  if(!health.ready){
   order.status='cancelled';order.reason='DIGIPOS_1BD_UNAVAILABLE';order.providerStatus='preflight_failed';order.providerReason=health.reason||'1BD API unavailable';
   order.finishedAt=new Date().toISOString();order.finishedDate=today();release(order);save();
   return reply('1BD OTOMATIS CANCEL\nIMEI: '+a+'\nAPI tidak siap: '+order.providerReason+'\nCEIR tidak diperiksa\nBiaya registrasi Rp0');
  }
 }
 let ceir;try{ceir=await check(a)}catch(e){order.status='rejected';order.reason='API ERROR';release(order);if(service==='3bf')stock3bf.release(order.id);save();console.error('[IMEI CENTER API]',e.message);return reply('⚠️ VERIFIKASI GAGAL\n📱 '+a+'\n❌ Order tidak diteruskan. Coba lagi nanti.')}
 if(order.status==='cancelled'){release(order);return;}
 if(ceir!=='UNKNOWN'){
  order.status='rejected';order.reason=ceir;order.ceirStatus=ceir;release(order);if(service==='3bf')stock3bf.release(order.id);
  let billing;try{billing=chargeCeir(order,ceir)}catch(e){console.error('[CEIR BILLING]',order.id,e.message);billing={reason:'billing_error'}}
  save();const fee=order.ceirBilling;
  return reply('❌ ORDER REJECTED\n📱 '+a+'\n📡 CEIR : '+ceir+'\n💰 Biaya registrasi : Rp0\n💳 Biaya CEIR : '+(fee?rup(fee.amount):'Belum ditagih')+'\n👤 Penanggung : '+(fee?.mode||ceirConfig(g).mode).toUpperCase()+(billing?.reason==='insufficient_balance'?'\n⚠️ Saldo tidak cukup; CEIR belum ditagih.':''));
 }
 if(order.status==='cancelled'){release(order);return;}
 order.ceirStatus=ceir;
 if(['1b','1bd'].includes(service)){
  await reply(['╭──〔 📡 CUAN-BOT 〕','│ HASIL CEIR','╰──────────────────','','📱 IMEI','*'+a+'*','','🌐 Provider : Ceir','🟢 Status : *UNKNOWN*','','━━━━━━━━━━━━━━━━━━','✅ IMEI LOLOS VERIFIKASI','','🚀 Melanjutkan registrasi 1 bulan.','Mohon tunggu proses selesai.'].join('\n')).catch(e=>console.error('[1B CEIR NOTIFY]',e.message));
 }
 order.status='pending';save();
 if(service==='1bd'){
  const direct=require('./digiposDirect');
  order.provider='digipos_direct';order.status='processing';save();
  let result;
  try{
   result=await direct.submit(a,{onBeforeSubmit:async()=>{
    if(order.submissionAttempted)throw Error('Duplicate API submission');
    order.submissionAttempted=true;order.submissionAttemptedAt=new Date().toISOString();save();
   }});
  }catch(e){console.error('[1BD API]',e.message);result={status:'manual_review',reason:'Unexpected API error; verify before retry'};}
  if(order.status==='cancelled')return;
  order.providerStatus=result.status;order.providerReason=result.reason||'';
  if(result.orderId)order.providerOrderId=result.orderId;
  if(result.validUntil)order.providerValidUntil=result.validUntil;
  if(result.expiryDays)order.providerExpiryDays=result.expiryDays;
  if(result.waitSeconds)order.providerWaitSeconds=result.waitSeconds;
  if(result.status==='failed'&&!result.orderId){
   order.status='failed';order.finishedAt=new Date().toISOString();order.finishedDate=today();release(order);
  }else if(result.status==='disabled'&&!order.submissionAttempted){
   order.status='failed';order.finishedAt=new Date().toISOString();order.finishedDate=today();release(order);
  }else{
   // API ok=true creates an order, but is not a confirmed activation.
   order.status='manual_review';order.reviewRequiredAt=new Date().toISOString();
  }
  save();
  const accepted=result.status==='submitted';
  return reply([title('1bd'),'│ IMEI : '+a,'│ CEIR : UNKNOWN','│ API ORDER : '+(order.providerOrderId||'-'),
   '│ STATUS : '+(order.status==='failed'?'FAILED':accepted?'SUBMITTED • MENUNGGU VERIFIKASI':'PENDING REVIEW'),
   ...(order.providerValidUntil?['│ VALID UNTIL (API) : '+order.providerValidUntil]:[]),
   '│ '+(result.reason||'-'),
   '│ '+(order.status==='failed'?'Biaya registrasi Rp0':'Belum ditagih sebagai SUCCESS'),
   '╰── CUAN-BOT'].join('\n'));
 }
 if(service==='1b'){
  // Operator and seller groups are notifications only; DigiPOS is the provider.
  const digipos=require('./digipos');
  order.provider='digipos';
  order.status='processing';
  save();
  const target=s.operatorGroups['1b'];
  const notify=async(dest,text)=>{
   if(!dest)return;
   try{await sock.sendMessage(dest,{text})}catch(e){console.error('[1B NOTIFY]',e.message)}
  };
  let result;
  try{
   if(order.submissionAttempted){
    result={status:'manual_review',reason:'Previous submission attempt recorded; manual reconciliation required'};
   }else{
    result=await digipos.register(a,{
     submit:true,
     onBeforeSubmit:async()=>{
      if(order.submissionAttempted)throw Error('Duplicate submission attempt');
      order.submissionAttempted=true;
      order.submissionAttemptedAt=new Date().toISOString();
      order.status='manual_review';
      save();
     }
    });
   }
  }catch(e){
   console.error('[1B DIGIPOS]',e.message);
   result={status:'manual_review',reason:'DigiPOS request uncertain; check history before retry'};
  }
  if(order.status==='cancelled')return;
  order.providerStatus=result.status;
  order.providerReason=result.reason||'';
  if(result.orderId)order.providerOrderId=result.orderId;
  if(result.trxId)order.providerTrxId=result.trxId;
  if(result.status==='success'){
   try{
    settle(order);
    order.status='success';
    order.finishedAt=new Date().toISOString();
    order.finishedDate=today();
    save();
   }catch(e){
    console.error('[1B WALLET]',order.id,e.message);
    order.status='manual_review';
    order.billingError=e.message;
    save();
   }
  }else if(!order.submissionAttempted&&!order.providerOrderId&&!order.paymentSettled&&['form_changed','login_form_changed','login_required','disabled'].includes(result.status)){
   // The adapter returned before its onBeforeSubmit hook: no registration submission occurred.
   order.status='failed';order.reason='DigiPOS pre-submit error: '+(result.reason||result.status);
   order.finishedAt=new Date().toISOString();order.finishedDate=today();
   release(order);save();
  }else if(result.status==='failed'&&!result.orderId){
   // Only a definite API rejection is safe to release.
   order.status='failed';
   order.finishedAt=new Date().toISOString();
   release(order);
   save();
  }else{
   order.status='manual_review';
   order.reason='DigiPOS registration not confirmed';
   order.reviewRequiredAt=new Date().toISOString();
   save();
  }
  const submitted=order.status==='manual_review'&&result.status==='submitted'&&!!order.providerOrderId;
  const header=order.status==='success'?'🎉 REGISTRATION SUCCESS':order.status==='failed'?'❌ REGISTRATION FAILED':submitted?'📦 ORDER 1B DITERIMA':'⚠️ REGISTRATION PENDING';
  const status=order.status==='success'?'ACCEPTED':order.status==='failed'?'FAILED':submitted?'SUBMITTED • MENUNGGU HASIL':'PENDING REVIEW';
  const update=['╭──〔 '+header+' 〕','│ CUAN-BOT • 1B','╰──────────────────','','📱 IMEI','*'+a+'*','',
   '🆔 DigiPOS Order : '+(order.providerOrderId||'-'),
   '🧾 Order CUAN-BOT : '+order.id,
   '🌐 Provider : 1 bulan',
   (order.status==='success'?'🟢':order.status==='failed'?'🔴':'🟡')+' Status : *'+status+'*',
   ...(order.status==='success'?['','⏰ Estimasi masa aktif : '+wibExpiry(order.finishedAt),'💰 Total : '+rup(order.price)]:[]),
   ...(order.status==='failed'?['','💰 Biaya : Rp0']:[]),
   ...(order.status==='manual_review'?['','📋 '+(submitted?'Order berhasil dikirim ke DigiPOS. Status akhir belum tersedia.':result.reason||'Hasil belum pasti'),'❗ Jangan order ulang sebelum diverifikasi.']:[]),
   '','━━━━━━━━━━━━━━━━━━',
   order.status==='success'?'✅ Registrasi dikonfirmasi selesai.':order.status==='failed'?'Pendaftaran ditolak DigiPOS.':submitted?'⏳ Bot akan memeriksa hasil otomatis jika DigiPOS menyediakan status final.':'Order perlu pemeriksaan manual.',
   '⚡ Powered by CUAN-BOT'
  ].join('\n');
  await notify(g,update);
  if(target&&target!==g)await notify(target,update);
  return;
 }
 const text='/'+(service==='1ba'?'1b':service)+' '+a;
 try{if(order.status==='cancelled'){release(order);return;}const target=s.operatorGroups[service];order.operatorGroup=target;order.operatorDispatchStartedAt=new Date().toISOString();save();const sent=await sock.sendMessage(target,{text});order.operatorKey=sent.key;order.operatorSentAt=new Date().toISOString();if(order.status!=='cancelled')order.status='processing';save();console.log('[IMEI OPERATOR SENT]',order.id,'service='+service,'ceirElapsedMs='+(Date.now()-Date.parse(order.createdAt)));return reply('📱 IMEI : '+a+'\n📡 CEIR : UNKNOWN\n🟡 MENUNGGU PROSES')}
 catch(e){if(order.status!=='cancelled')order.status='pending';save();console.error('[IMEI CENTER FORWARD]',e.message);return reply('⚠️ IMEI lolos cek tetapi gagal diteruskan. Owner perlu memeriksa order.')}

}
const dueReg=o=>Math.max(0,Number(o.price||0)-Number(o.paidAmount||0));
const dueCeir=o=>Math.max(0,Number(o.ceirBilling?.amount||0)-Number(o.ceirBilling?.paidAmount||0));
function ceirDue(g){return state.orders.filter(o=>o.group===g&&o.ceirBilling?.mode==='seller'&&o.ceirBilling.amount>0&&!o.ceirBilling.paid&&dueCeir(o)>0)}
function invoice(g){
 const orders=outstanding(g).filter(o=>o.paymentMode!=='prepaid'&&dueReg(o)>0);
 const ceir=ceirDue(g),registration=orders.reduce((n,o)=>n+dueReg(o),0),ceirTotal=ceir.reduce((n,o)=>n+dueCeir(o),0);
 const grouped=SERVICES.map(s=>{const a=orders.filter(o=>o.service===s);return a.length?'│ '+s.toUpperCase()+' : '+a.length+' IMEI • '+rup(a.reduce((v,o)=>v+dueReg(o),0)):null}).filter(Boolean);
 return [title('INVOICE'),'│ 🧾 TAGIHAN BELUM DIBAYAR','│ 📦 Registrasi : '+orders.length+' IMEI',...grouped,'│ 💳 Registrasi : '+rup(registration),'│ 🔍 CEIR REJECT : '+ceir.length+' IMEI','│ 💸 Biaya CEIR : '+rup(ceirTotal),'│ 💵 TOTAL : '+rup(registration+ceirTotal),bank(),'│ '+(registration+ceirTotal?'🔴 UNPAID':'🟢 PAID / NIHIL'),'╰── CUAN-BOT'].join('\n');
}
async function payment({msg,reply,args,isOwner}){
 reload();
 if(!group(msg))return reply('❌ /payment hanya di grup seller');if(!isOwner)return reply('❌ Khusus owner');
 const g=jid(msg);if(!settingsFor(g))return reply('❌ Grup belum terdaftar');
 const type=String(args[0]||'all').toLowerCase();if(type!=='all'&&type!=='ceir'&&!SERVICES.includes(type))return reply('Gunakan /payment all|ceir|3b|1b|1bd|3bs|3bd');
 const orders=(type==='ceir'?[]:outstanding(g,type==='all'?null:type)).filter(o=>o.paymentMode!=='prepaid'&&dueReg(o)>0);
 const ceir=type==='all'||type==='ceir'?ceirDue(g):[];
 const total=orders.reduce((n,o)=>n+dueReg(o),0)+ceir.reduce((n,o)=>n+dueCeir(o),0);
 if(!orders.length&&!ceir.length){const lock=state.settings.sellerGroups[g]?.invoiceLock;if(type==='all'&&lock?.locked){lock.locked=false;lock.unlockedAt=new Date().toISOString();lock.reason='invoice_paid';save();return reply('🔓 Tagihan sudah lunas. Kunci invoice grup dibuka.')}return reply('✅ Tidak ada tagihan.');}
 const amountArg=String(args[1]||'');
 const hasAmount=/^\d+$/.test(amountArg);
 const confirmed=hasAmount?String(args[2]||'').toLowerCase()==='confirm'&&args.length===3:amountArg.toLowerCase()==='confirm'&&args.length===2;
 if(!confirmed)return reply('⚠️ Konfirmasi pembayaran '+orders.length+' registrasi dan '+ceir.length+' biaya CEIR: '+rup(total)+'\nKetik /payment '+type+' '+total+' confirm');
 const amount=hasAmount?Number(amountArg):total;
 if(!Number.isSafeInteger(amount)||amount<=0||amount>total)return reply('Nominal harus antara Rp1 dan '+rup(total));
 let left=amount;
 const paidAt=new Date().toISOString(),allocations=[];
 const oldest=(x,y)=>String(x.createdAt||'').localeCompare(String(y.createdAt||''));
 for(const o of [...orders].sort(oldest)){
  if(left===0)break;
  const applied=Math.min(left,dueReg(o));
  o.paidAmount=Number(o.paidAmount||0)+applied;
  if(dueReg(o)===0)o.paidAt=paidAt;
  allocations.push({orderId:o.id,kind:'registration',amount:applied});
  left-=applied;
 }
 for(const o of [...ceir].sort(oldest)){
  if(left===0)break;
  const applied=Math.min(left,dueCeir(o));
  o.ceirBilling.paidAmount=Number(o.ceirBilling.paidAmount||0)+applied;
  if(dueCeir(o)===0){o.ceirBilling.paid=true;o.ceirBilling.paidAt=paidAt}
  allocations.push({orderId:o.id,kind:'ceir',amount:applied});
  left-=applied;
 }
 if(left!==0)throw Error('Payment allocation mismatch');
 state.payments.push({group:g,service:type,paidAt,total:amount,partial:amount<total,allocations,orderIds:allocations.filter(x=>x.kind==='registration').map(x=>x.orderId),ceirOrderIds:allocations.filter(x=>x.kind==='ceir').map(x=>x.orderId)});
 const remaining=outstanding(g).filter(o=>o.paymentMode!=='prepaid').reduce((n,o)=>n+dueReg(o),0)+ceirDue(g).reduce((n,o)=>n+dueCeir(o),0);
 const unlocked=!!state.settings.sellerGroups[g]?.invoiceLock?.locked&&remaining===0;
 if(unlocked){state.settings.sellerGroups[g].invoiceLock={locked:false,unlockedAt:paidAt,reason:'invoice_paid'}}
 save();
 return reply('PAYMENT CONFIRMED\nDibayar: '+rup(amount)+'\nSisa: '+rup(total-amount)+'\n'+(unlocked?'🔓 LAYANAN GRUP AKTIF KEMBALI\n':'')+invoice(g));
}
function parseAirbotResult(body,imei){
 const text=String(body||'').trim();
 if(!text)return null;
 const upper=text.toUpperCase();
 const matches=upper.match(/\d{15}/g)||[];
 if(matches.length && (matches.length!==1||matches[0]!==imei))return null;
 if(/(?:TIDAK\s+TERSEDIA|GANGGUAN|\bCLOSE(?:D)?\b|UNAVAILABLE)/i.test(text))return 'unavailable';
 if(/(?:\bFAILED\b|\bFAIL\b|\bGAGAL\b|\bREJECT(?:ED)?\b)/i.test(text))return 'failed';
 if(/(?:\bSUCCESS\b|\bSUKSES\b|\bBERHASIL\b)/i.test(text))return 'success';
 return null;
}
async function cancelQuoted(sock,msg,body,isOwner){
 const raw=String(body||'').trim();
 const parsed=/^\/?(cancel|reject|riject|rijek|tolak)(?:\s+([a-z0-9]+))?$/i.exec(raw);
 if(!parsed)return false;
 const g=jid(msg);
 if(!group(msg))return false;
 const send=text=>sock.sendMessage(g,{text},{quoted:msg});
 if(!isOwner){await send('❌ Penolakan order hanya untuk owner.');return true}
 const {getQuotedText}=require('../utils');
 const m=msg.message?.ephemeralMessage?.message||msg.message||{};
 const context=m.extendedTextMessage?.contextInfo||m.imageMessage?.contextInfo||m.videoMessage?.contextInfo||{};
 const quotedId=context.stanzaId;
 const quotedText=String(getQuotedText(msg)||'');
 const explicit=parsed[2];
 const activeStatuses=['checking','pending','processing','manual_review'];
 const candidates=state.orders.filter(o=>o.group===g||o.operatorGroup===g);
 let matches=[];
 if(explicit){
  matches=candidates.filter(o=>o.id.toLowerCase()===explicit.toLowerCase());
  if(!matches.length && /^\d{15}$/.test(explicit)){
   matches=candidates.filter(o=>o.imei===explicit&&activeStatuses.includes(o.status));
  }
 }else{
  // Prefer the order ID embedded in bot notices; message keys are not always persisted.
  const orderIds=[...new Set([...quotedText.matchAll(/\b(?:order\s*(?:id)?\s*[:：]\s*)([a-z0-9]{8,})\b/gi)].map(m=>m[1].toLowerCase()))];
  if(orderIds.length===1)matches=candidates.filter(o=>o.id.toLowerCase()===orderIds[0]);
  if(!matches.length&&quotedId){
   matches=candidates.filter(o=>
    (o.group===g&&o.originKey?.id===quotedId)||
    (o.operatorGroup===g&&o.operatorKey?.id===quotedId)||
    (o.group===g&&o.noticeKeys?.includes(quotedId)));
  }
  if(!matches.length){
   const imeis=[...new Set(quotedText.match(/\b\d{15}\b/g)||[])];
   if(imeis.length===1)matches=candidates.filter(o=>o.imei===imeis[0]&&activeStatuses.includes(o.status));
  }
 }
 if(matches.length!==1){
  await send(matches.length?'⚠️ Ada beberapa order cocok. Gunakan Reject <ORDER_ID>.':'⚠️ Order tidak ditemukan. Gunakan Reject <ORDER_ID> (contoh: Reject mvxg064uff2saa).');
  return true;
 }
 const o=matches[0];
 if(o.service==='1b'){
  // This adapter never submits registration. Only cancel confirmed non-submitted orders.
  const safe=o.status==='manual_review'&&o.provider==='digipos'&&
   (['ready_for_review','form_changed','login_form_changed','login_required','disabled'].includes(o.providerStatus))&&
   o.submissionAttempted!==true&&!o.paymentSettled;
  if(!safe){
   await send('⚠️ Order 1B tidak aman dibatalkan otomatis. Verifikasi DigiPOS dan pembayaran dahulu. Order ID: '+o.id+'; status: '+o.status+'.');
   return true;
  }
 }else if(!['checking','pending','processing'].includes(o.status)){
  await send('⚠️ Order sudah berstatus '+o.status+' dan tidak dapat dibatalkan otomatis.');
  return true;
 }
 o.status='cancelled';o.cancelledAt=new Date().toISOString();o.cancelledBy='owner';o.finishedAt=o.cancelledAt;
 release(o);save();
 const message=[title(o.service),'│ 📱 IMEI : '+o.imei,'│ 🚫 CANCELLED','│ 🆔 Order : '+o.id,'│ 💰 Biaya : Rp0','│ 👑 Dibatalkan owner','╰── CUAN-BOT'].join('\n');
 await send(message);
 for(const dest of [...new Set([o.group,o.operatorGroup])].filter(x=>x&&x!==g)){
  try{await sock.sendMessage(dest,{text:message})}catch(e){console.error('[CANCEL NOTIFY]',dest,e.message)}
 }
 return true;
}
async function operatorReply(sock,msg,body){
 const g=jid(msg);
 if(!group(msg)||!body)return false;
 // WhatsApp can wrap operator replies in ephemeral/view-once messages.
 const unwrap=m=>m?.ephemeralMessage?.message||m?.viewOnceMessage?.message||m?.viewOnceMessageV2?.message||m?.viewOnceMessageV2Extension?.message||m||{};
 const message=unwrap(msg.message);
 const context=message.extendedTextMessage?.contextInfo||message.imageMessage?.contextInfo||message.videoMessage?.contextInfo||message.documentMessage?.contextInfo||{};
 const quotedId=context.stanzaId;
 const operator3bf=state.settings.operatorGroups?.['3bf'];
 if(g===operator3bf&&!msg.key.fromMe){
  state.settings.operatorLocks ||= {};
  const normalized=String(body).replace(/[*_~]/g,' ').replace(/\\s+/g,' ').trim().toUpperCase();
  const isDebt=normalized.includes('REKAP HARIAN')&&normalized.includes('TAGIHAN');
  const isPaid=normalized.includes('LUNAS')&&(normalized.includes('GRUP DIBUKA')||normalized.includes('SILAKAN KIRIM IMEI LAGI'));
  if(isPaid){state.settings.operatorLocks['3bf']={locked:false,unlockedAt:new Date().toISOString(),reason:'operator_paid'};save();console.log('[3BF OPERATOR UNLOCK]',g);return true}
  if(isDebt){
   const lock={locked:true,lockedAt:new Date().toISOString(),reason:'operator_invoice',message:String(body).slice(0,1000),operatorGroup:g};
   state.settings.operatorLocks['3bf']=lock;save();
   try{
    const owner=ownerJid();
    if(/^\d{8,15}@s\.whatsapp\.net$/.test(owner)){
     const notice=['🔒 *TAGIHAN OPERATOR 3BF*','','3BF otomatis ditutup sementara.','',String(body).trim(),'','📸 Reply pesan ini dengan *foto bukti transfer*.','Bot akan meneruskan foto ke grup operator 3BF.'].join('\n');
     const sent=await sock.sendMessage(owner,{text:notice});
     lock.ownerNoticeId=sent.key?.id||null;lock.ownerJid=owner;lock.ownerNoticeAt=new Date().toISOString();save();
    }
   }catch(e){lock.ownerNoticeError=String(e?.message||e).slice(0,300);save();console.error('[3BF OWNER NOTICE]',e.message)}
   console.log('[3BF OPERATOR LOCK]',g);return true
  }
 }
 if(!quotedId)return false;
 const order=state.orders.find(o=>o.operatorGroup===g&&o.operatorKey?.id===quotedId&&o.status==='processing');
 if(!order)return false;
 // Balasan dari bot sendiri (pesan konfirmasi) tidak diproses.
 if(msg.key.fromMe)return false;
 const resultStatus=parseAirbotResult(body,order.imei);
 if(!resultStatus)return false;
 // Persist the terminal result before any WhatsApp network I/O.
 // A failed settlement must remain pending for reconciliation, never report SUCCESS.
 if(resultStatus==='success'){
  try{settle(order)}catch(e){console.error('[WALLET SETTLEMENT]',order.id,e.message);order.billingError=e.message;save();return false}
 }else release(order);
 if(order.service==='3bf'){if(resultStatus==='success')stock3bf.settle(order.id);else stock3bf.release(order.id)}
 order.status=resultStatus;
 if(resultStatus==='success')order.result=String(body).trim().slice(0,4000);
 else order.reason=String(body).trim().slice(0,1000);
 order.finishedAt=new Date().toISOString();order.finishedDate=today();save();
 console.log('[IMEI OPERATOR FINAL]',order.id,'service='+order.service,'status='+resultStatus,'elapsedMs='+(Date.now()-Date.parse(order.createdAt)));
 const label=resultStatus==='success'?'✅ SUCCESS':resultStatus==='failed'?'❌ FAILED':'⚠️ TIDAK TERSEDIA';
 const result=[title(order.service),'│ 📱 IMEI : '+order.imei,'│ '+label,...(resultStatus==='success'?['│ 💰 Harga : '+rup(order.price)]:[]),'╰── CUAN-BOT'].join('\n');
 try{
  await sock.sendMessage(order.group,{text:result},{quoted:{key:order.originKey,message:{conversation:'/'+order.service+' '+order.imei}}});
 }catch(e){
  console.error('[IMEI CENTER RESULT REPLY]',e.message);
  try{await sock.sendMessage(order.group,{text:result})}catch(err){console.error('[IMEI CENTER RESULT]',err.message);order.deliveryError=true;save()}
 }
 return true;
}


let digiposSyncStarted=false;
function startDigiposSync(getSock){
 if(digiposSyncStarted)return;
 digiposSyncStarted=true;
 let busy=false;
 const tick=async()=>{
  if(busy)return;
  busy=true;
  try{
   // Provider reconciliation must continue even when WhatsApp is disconnected.
   // Socket availability only controls delivery of notifications, not order status.
   const sock=getSock();
   // Retry final WhatsApp notices after transient delivery failures.
   for(const order of (sock?state.orders.filter(o=>o.service==='1b'&&o.provider==='digipos'&&['success','failed'].includes(o.status)&&o.finalNotificationText&&!o.finalNotificationSentAt).slice(0,10):[])){
    if(!order.group)continue;
    try{await sock.sendMessage(order.group,{text:order.finalNotificationText});order.finalNotificationSentAt=new Date().toISOString();delete order.finalNotificationText;save()}
    catch(e){console.error('[DIGIPOS SYNC RETRY]',order.id,e.message)}
   }
   const digipos=require('./digipos');
   // Avoid launching Chromium for the same pending order every 2 minutes.
   const now=Date.now();
   // Recheck pending DigiPOS orders no more than once every 10 seconds; only verified history evidence can settle an order.
   const pending=state.orders.filter(o=>o.service==='1b'&&o.provider==='digipos'&&['manual_review','processing'].includes(o.status)&&o.submissionAttempted&&(!Number.isFinite(Date.parse(o.lastDigiposHistoryCheckAt))||now-Date.parse(o.lastDigiposHistoryCheckAt)>=10*1000)).slice(0,15);
   for(const order of pending){
    order.lastDigiposHistoryCheckAt=new Date().toISOString();save();
    const checked=await digipos.checkHistory(order.imei,order.providerOrderId);
    if(!['success','failed'].includes(checked.status)){
     if(checked.reason!==order.lastDigiposHistoryReason){order.lastDigiposHistoryReason=checked.reason;save();console.log('[DIGIPOS SYNC PENDING]',order.id,checked.reason)}
     continue;
    }
    if(checked.orderId&&order.providerOrderId&&String(checked.orderId)!==String(order.providerOrderId)){
     console.warn('[DIGIPOS SYNC] Order ID mismatch',order.id);
     continue;
    }
    if(!['manual_review','processing'].includes(order.status))continue;
    // A final result must be confirmed in history; submission alone is never DONE.
    if(checked.status==='success'){
     try{settle(order)}catch(e){order.billingError=e.message;save();continue}
    }else{
     release(order);
    }
    order.status=checked.status;
    order.providerStatus=checked.status;
    order.providerReason=checked.reason;
    if(checked.orderId)order.providerOrderId=checked.orderId;
    order.finishedAt=new Date().toISOString();
    order.finishedDate=today();
    save();
    const message='CUAN-BOT • DIGIPOS 1B\nOrder: '+order.id+'\nDigiPOS: '+(order.providerOrderId||'-')+'\nIMEI: '+order.imei+'\nStatus: '+(checked.status==='success'?'DONE':'FAILED')+'\n'+checked.reason;
    order.finalNotificationText=message;save();
    if(sock){
     try{await sock.sendMessage(order.group,{text:message});order.finalNotificationSentAt=new Date().toISOString();delete order.finalNotificationText;save()}
     catch(e){console.error('[DIGIPOS SYNC NOTIFY]',order.id,e.message)}
    }
   }
  }catch(e){console.error('[DIGIPOS SYNC]',e.message)}
  finally{busy=false}
 };
 const timer=setInterval(tick,10000);
 timer.unref?.();
 setTimeout(tick,1000).unref?.();
}
module.exports={startDigiposSync,command,payment,cancelQuoted,operatorReply,parseAirbotResult,invoice,state,today,ownerJid,rup};
