const {formatRupiah,getQuotedText}=require('../lib/utils');
const {setPending,getPending,clearPending,beginTopup,setTopupMessageId,clearTopup,armTopupTimeout}=require('../lib/airbotBridge');

function nominal(v){const n=parseInt(String(v||'').replace(/[^\d]/g,''),10);return Number.isFinite(n)&&n>0?n:null}
function quotedNominal(t){const m=String(t||'').match(/Nominal\s*:\s*Rp?\s*([\d.,]+)/i);return m?nominal(m[1]):null}

module.exports={
  commands:['airbot','depoapi'],
  registered:true,
  ownerOnly:true,
  menu:'airbot <nominal|cancel> • depoapi [nominal]',
  async run({sock,msg,reply,command,args,phone}){
    const group=process.env.AIRBOT_GROUP_ID;
    if(!group)return reply('❌ AIRBOT_GROUP_ID belum diatur di .env');
    if(msg.key.remoteJid?.endsWith('@g.us'))return reply('❌ Gunakan command ini di private chat.');

    if(command==='airbot'){
      const input=String(args.join(' ')||'').trim();

      if(input.toLowerCase()==='cancel'){
        await sock.sendMessage(group,{text:'/Deposit cancel'});
        clearPending(phone);
        return reply('✅ *Deposit AirBot Dibatalkan*\n\nPerintah dikirim ke grup:\n/Deposit cancel');
      }

      const n=nominal(input);
      if(!n)return reply('❌ Nominal tidak valid.\n\nContoh:\nairbot 100000\n\nBatalkan deposit:\nairbot cancel');
      await sock.sendMessage(group,{text:`/deposit ${n}`});
      setPending(phone,{nominal:n,chat:msg.key.remoteJid,qrForwarded:false});
      return reply(`✅ *Request Deposit AirBot*\n\nNominal : ${formatRupiah(n)}\n\nPerintah dikirim ke grup:\n/deposit ${n}\n\nQRIS dari AirBot akan diteruskan ke chat ini dan otomatis dihapus setelah 10 menit.\n\nJika deposit sudah masuk, reply pesan ini dengan:\n*depoapi*`);
    }

    if(command==='depoapi'){
      const qt=getQuotedText(msg);
      const p=getPending(phone);
      const direct=String(args.join(' ')||'').trim();
      if(direct&&!/^\d+$/.test(direct))return reply('❌ Nominal harus angka positif. Contoh: /depoapi 10000');
      let n;
      if(direct) n=nominal(direct);
      else if(qt){
        const request=qt.includes('Request Deposit AirBot');
        const success=/REKENING DEPOSIT AIRBOT/i.test(qt)&&/Topup Saldo Berhasil!/i.test(qt);
        const ctx=msg.message?.extendedTextMessage?.contextInfo;
        const {jidNormalizedUser}=require('baileys');
        const sender=ctx?.participant;
        const own=[sock.user?.id,sock.user?.lid].filter(Boolean).map(jidNormalizedUser);
        if(!sender||!own.includes(jidNormalizedUser(sender))||(!request&&!success))return reply('❌ Reply pesan Request Deposit AirBot atau konfirmasi topup berhasil dari bot, atau gunakan /depoapi 10000');
        if(success){
          const plain=qt.replace(/[*_~`]/g,'').replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g,'');
          const m=plain.match(/^[^\p{L}\p{N}\r\n]*Jumlah\s*:\s*Rp\s*([\d.,]+)[ \t]*$/imu);
          n=m?nominal(m[1]):null;
          if(!n)return reply('❌ Jumlah topup tidak terbaca. Gunakan nominal manual setelah memeriksa bukti.');
          const expected=quotedNominal(plain);
          if(expected&&n!==expected)return reply('❌ Jumlah dan nominal tidak cocok: '+formatRupiah(n)+' / '+formatRupiah(expected));
        }else n=quotedNominal(qt);
      }else if(p)n=p.nominal;
      if(!Number.isSafeInteger(n)||n<=0)return reply('❌ Nominal tidak valid. Gunakan /depoapi 10000 atau reply pesan deposit yang benar.');
      if(n<10000)return reply('❌ Minimal topup CEIR API adalah Rp10.000.\n\nContoh: /depoapi 10000');
      if(!beginTopup({chat:msg.key.remoteJid,nominal:n}))return reply('⏳ Masih ada topup CEIR yang menunggu respons grup. Tunggu konfirmasi atau timeout sebelum mengirim transaksi lain.');
      try{
        const sent=await sock.sendMessage(group,{text:`/Api topup ${n}`});
        setTopupMessageId(sent?.key?.id);
        clearPending(phone);
        armTopupTimeout(sock);
        return reply(`⏳ *Menunggu Konfirmasi CEIR*\n\nNominal: ${formatRupiah(n)}\nPerintah topup telah dikirim ke grup.\nHasil berhasil/gagal akan diteruskan dari respons grup (maksimal 2 menit).`);
      }catch(error){clearTopup();return reply('❌ Gagal mengirim perintah topup ke grup: '+error.message)}
    }
  }
};
