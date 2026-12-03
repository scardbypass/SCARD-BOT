const core=require('../lib/imeiCenter/core');
const stock=require('../lib/imeiCenter/stock3bf');
module.exports={commands:['3bf'],registered:false,async run(ctx){
 const a=String(ctx.args?.[0]||'').toLowerCase(),b=String(ctx.args?.[1]||'').toLowerCase();
 if(a==='stok'){
  if(!ctx.isOwner)return ctx.reply('❌ Khusus owner.');
  try{
   if(b){if(!['add','set','harian'].includes(b)||ctx.args.length!==3||!/^\\d+$/.test(ctx.args[2]))return ctx.reply('Format: /3bf stok add 5 | set 20 | harian 10');stock[b==='harian'?'daily':b](Number(ctx.args[2]));}
   return ctx.reply(['╭──〔 CUAN-BOT • STOK 3BF 〕','│ Stok: '+stock.available()+' data','│ Harian: '+stock.stock().daily+' data','│ Reset: 00.00 WIB','│ Operasional: 24 Jam','╰── CUAN-BOT'].join('\\n'));
  }catch(e){return ctx.reply('❌ '+e.message)}
 }
 return core.command(ctx);
}};
