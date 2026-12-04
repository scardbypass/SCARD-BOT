const {state,allowed,operational,price,wallet,available}=require('../lib/imeiCenter/store');
const services=['3b','1b','1bd','1ba','3bs','3bd','3bf'];
const item=(command,desc)=>'│  *'+command+'*  — '+desc;
const section=(lines,title,entries)=>{if(!entries.length)return;lines.push('│','├── '+title,...entries.map(([c,d])=>item(c,d)))};
module.exports={commands:['menu','help'],registered:false,async run({reply,isOwner,msg}){
 const jid=msg?.key?.remoteJid||'',group=jid.endsWith('@g.us');
 const seller=group?state.settings.sellerGroups[jid]:null;
 const lines=['╭──〔 *CUAN-BOT* 〕','│ _Provider Pusat • Command Center_'];
 if(group){
  if(!seller){lines.push('│','│ 🔒 Grup belum terdaftar sebagai seller.');}
  else{
   const w=wallet(jid);lines.push('│','├── 💳 *PEMBAYARAN GRUP*','│ Metode: '+w.mode.toUpperCase(),...(w.mode==='prepaid'?['│ Saldo tersedia: Rp'+available(jid).toLocaleString('id-ID'),'│ Saldo ditahan: Rp'+(w.balance-available(jid)).toLocaleString('id-ID')]:[]));
   const orders=(state.orders||[]).filter(o=>o.group===jid);
   const count=(...statuses)=>orders.filter(o=>statuses.includes(o.status)).length;
   const successful=count('success'),failed=count('failed','unavailable','rejected','cancelled');
   const processing=count('checking','pending','processing');
   const total=orders.length;
   const idr=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
   const completed=orders.filter(o=>o.status==='success');
   const revenue=completed.reduce((sum,o)=>sum+Number(o.price||0),0);
   lines.push('│','├── 📊 *STATISTIK UNLOCK*',
    '│ 📦 Total order     : '+total,
    '│ ✅ Berhasil       : '+successful,
    '│ ❌ Gagal / batal  : '+failed,
    '│ ⏳ Dalam proses  : '+processing,
    '│ 💰 Nilai berhasil: '+idr(revenue));
   const latest=orders.slice().sort((x,y)=>Date.parse(y.createdAt||0)-Date.parse(x.createdAt||0)).slice(0,5);
   lines.push('│','├── 🧾 *RIWAYAT TERAKHIR*');
   if(!latest.length)lines.push('│ _Belum ada riwayat unlock._');
   else for(const o of latest){
    const icon=o.status==='success'?'✅':['failed','unavailable','rejected','cancelled'].includes(o.status)?'❌':'⏳';
    const imei=String(o.imei||'');
    const masked=imei.length===15?imei.slice(0,4)+'•••••••'+imei.slice(-4):'IMEI tersembunyi';
    lines.push('│ '+icon+' '+String(o.service||'-').toUpperCase()+' • '+masked);
   }
   lines.push('│','├── 🕒 *JAM OPERASIONAL • WIB*');
   const activeServices=services.filter(s=>allowed(s,jid)&&price(s,jid)>0);
   if(!activeServices.length)lines.push('│ _Belum ada layanan yang aktif._');
   else for(const service of activeServices){
    const hours=state.settings.operatingHours?.[service];
    const period=hours?.enabled?(hours.open+'–'+hours.close):'24 jam';
    const status=operational(service)?'🟢 BUKA':'🔴 TUTUP';
    lines.push('│ '+service.toUpperCase()+'  '+period+' • '+status);
   }
   if(activeServices.length)section(lines,'📱 *ORDER & TAGIHAN*',[
    ...activeServices.map(service=>['/'+service,'Order IMEI']),
    ['/'+activeServices[0]+' invoice','Lihat tagihan grup']
   ]);
   section(lines,'💰 *KEUANGAN GRUP*',[['/saldo','Cek saldo grup'],['/mutasi','Riwayat transaksi'],['/invoice','Cek invoice']]);
   if(isOwner)section(lines,'👑 *OWNER • PEMBAYARAN*',[['/metode','Lihat metode aktif'],['/metode pay','Bayar otomatis dari saldo'],['/metode after','Tempo • tagihan invoice'],['/saldo add 100000','Tambah saldo grup'],['/saldo kurang 50000','Kurangi saldo grup'],['/payment all confirm','Tandai invoice lunas']]);
   section(lines,'ℹ️ *INFORMASI*',[['/grupinfo','Status dan harga layanan grup'],['/menu','Refresh dashboard']]);
  } }else{
  section(lines,'👤 *AKUN*',[['/akun','Profil & saldo pribadi'],['/menu','Tampilkan menu']]);
  section(lines,'🎬 *MEDIA*',[['/download','Unduh video'],['/audio','Unduh audio'],['/stiker','Buat stiker'],['/lihat','Lihat sekali lihat']]);
  section(lines,'🌐 *UTILITAS*',[['/whois','Informasi domain'],['/statusweb','Status website']]);
  if(isOwner){
   section(lines,'📦 *OWNER • ALUR LAYANAN*',[
    ['/3b','CEIR → grup operator 3B'],
    ['/1b','CEIR → DigiPOS otomatis'],
    ['/1bd','CEIR → DigiPOS Direct API'],
    ['/1ba','CEIR → grup operator 1BA • dikirim /1b IMEI'],
    ['/3bs','CEIR → grup operator 3BS'],
    ['/3bd','CEIR → grup operator 3BD'],
    ['/3bf','CEIR → grup operator 3BF • memakai stok harian']
   ]);
   section(lines,'👑 *OWNER • SELLER*',[
    ['/grup add','Daftarkan grup ini • default semua OFF & Rp0'],
    ['/grupinfo','Info seller di grup ini'],
    ['/grupinfo ID_GRUP','Info seller tertentu'],
    ['/grupset ID_GRUP 3b 90000','Aktifkan layanan + harga jarak jauh'],
    ['/grupoff ID_GRUP 3b','Matikan layanan jarak jauh'],
    ['/3b del','Hapus seller dari grup ini'],
    ['/saldo','Cek saldo seller'],
    ['/saldo add 100000','Tambah saldo seller'],
    ['/saldo kurang 50000','Kurangi saldo seller'],
    ['/metode','Lihat metode pembayaran'],
    ['/metode pay','Ubah ke PREPAID'],
    ['/metode after','Ubah ke POSTPAID/invoice'],
    ['/payment all','Lihat tagihan'],
    ['/payment all confirm','Konfirmasi seluruh tagihan'],
    ['/jam','Jam operasional']
   ]);
   section(lines,'💰 *OWNER • HARGA & STATUS*',[
    ['/3b on / off','Aktif/nonaktif 3B'],
    ['/3b harga 90000','Harga 3B grup ini'],
    ['/3b harga global 90000','Harga global 3B'],
    ['/3b harga default','Kembali ke harga global'],
    ['/3b status','Status lengkap layanan'],
    ['/3b global on / off','Master semua layanan'],
    ['/1b on / off','Global 1B'],
    ['/1bd on / off','Global 1BD']
   ]);
   section(lines,'🔍 *OWNER • CEIR BILLING*',[['/ceirlist','Semua grup & tarif CEIR'],['/ceirsetting ID_GRUP','Lihat konfigurasi'],['/ceirmode ID_GRUP free','Gratis'],['/ceirmode ID_GRUP seller','Biaya seller'],['/ceirmode ID_GRUP owner','Biaya owner'],['/ceirfee ID_GRUP 2500','Atur tarif']]);
   section(lines,'⚙️ *OWNER • OPERATOR*',[
    ['/3b operator set','Grup ini = operator 3B'],
    ['/1ba operator set','Grup ini = operator 1BA'],
    ['/3bs operator set','Grup ini = operator 3BS'],
    ['/3bd operator set','Grup ini = operator 3BD'],
    ['/3bf operator set','Grup ini = operator 3BF'],
    ['/3b operator off','Hapus operator 3B'],
    ['/3b operator','Lihat ID operator 3B'],
    ['/1b operator set','Opsional • grup notifikasi hasil 1B']
   ]);
   section(lines,'🔐 *OWNER • API*',[['/api on / off','API seller'],['/api global on / off','API seluruh seller'],['/api reset confirm','Rotasi API key (di grup seller)']]);
   section(lines,'🛠️ *OWNER • SISTEM*',[['/monitor','Monitor website'],['/saldoceir','Saldo provider'],['/provider','Pengaturan provider'],['/airbot 100000','Deposit AirBot'],['/depoapi','Konfirmasi topup'],['/aion / aioff','Gemini AI'],['/vps','Status VPS'],['/logs','Log PM2'],['/cekupdate','Cek dependency'],['/updatebot','Update bot'],['/backup','Backup data'],['/clear','Bersihkan file'],['/promosi','Promosi'],['/importwa','Export subscriber'],['/getid','ID grup'],['/nomergrup','Export nomor grup']]);
  }
 }
 lines.push('│','╰── *CUAN-BOT • '+(group?'SELLER':isOwner?'OWNER':'MEMBER')+'*');
 return reply(lines.join('\n'));
}};
