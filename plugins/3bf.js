const stock=require('../lib/imeiCenter/stock3bf');
const {state,save}=require('../lib/imeiCenter/store');
module.exports={commands:['3bf'],registered:false,async run(ctx){
 const {args=[],reply,isOwner}=ctx;
 const a=String(args[0]||'').toLowerCase(),b=String(args[1]||'').toLowerCase();
 if(a==='stok'){
  if(!isOwner)return reply('❌ Khusus owner.');
  try{
   if(b){if(!['add','set','harian'].includes(b)||args.length!==3||!/^\d+$/.test(args[2]))return reply('Format: /3bf stok add 5 | set 20 | harian 10');stock[b==='harian'?'daily':b](Number(args[2]))}
   return reply(['╭──〔 CUAN-BOT • STOK 3BF 〕','│ Stok: '+stock.available()+' data','│ Harian: '+stock.stock().daily+' data','│ Reset: 00.00 WIB','│ Operasional: 24 Jam','│ Order: belum diaktifkan','╰── CUAN-BOT'].join('\n'));
  }catch(e){return reply('❌ '+e.message)}
 }
 if(['on','off'].includes(a)&&b==='global'){
  if(!isOwner)return reply('❌ Khusus owner.');
  state.settings.serviceGlobalEnabled||={};state.settings.serviceGlobalEnabled['3bf']=a==='on';save();
  return reply('Pengaturan global 3BF: '+a.toUpperCase()+' — penerimaan order belum diaktifkan.');
 }
 return reply('⚠️ Layanan 3BF belum diaktifkan.');
}};
