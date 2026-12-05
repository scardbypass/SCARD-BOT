const db=require('../lib/database')
const {getAirbotWaBalance}=require('../lib/airbotBridge')
const {formatRupiah}=require('../lib/utils')
const {getRoamerAccount,roamerBalance,getSickwBalance,getAirbotBalance,getEsimAccessBalance,getOrderKuotaBalance}=require('../lib/providers')

async function getIstatusBalance(){
  if(String(process.env.ISTATUS_ENABLED).toLowerCase()!=='true')return 'Nonaktif'
  const base=String(process.env.ISTATUS_BASE_URL||'').trim()
  const token=String(process.env.ISTATUS_API_KEY||'').trim()
  if(!base||!token)return 'Belum dikonfigurasi'
  try{
    const url=new URL('/api/v1/balance',base)
    if(url.protocol!=='https:')return 'URL HTTPS diperlukan'
    const {data}=await require('axios').get(url.href,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},timeout:10000,maxRedirects:0})
    if(data?.currency!=='IDR'||!Number.isSafeInteger(data.available_balance))return 'Respons tidak valid'
    return formatRupiah(data.available_balance)
  }catch{return 'Tidak terhubung'}
}

function line(label,value){return `│ ${String(label).padEnd(12,' ')} : ${value}`}

module.exports={
  commands:['akun','profil'],
  registered:true,
  menu:'akun',
  async run({sock,msg,reply,user,isOwner,phone}){
    const accountPhone=user?.phone||phone||String(process.env.OWNER_NUMBER||'').replace(/\D/g,'')

    if(!isOwner){
      return reply([
        '╭─ *SUPER-BOT ACCOUNT*',
        line('WhatsApp',accountPhone||'-'),
        line('Level',String(user?.role||'MEMBER').toUpperCase()),
        line('Saldo',formatRupiah(user?.balance||0)),
        line('Transaksi',db.countTransactions(phone||accountPhone)),
        '╰──────────────────',
        '_Account connected._'
      ].join('\n'))
    }

    const [roamer,sickw,airbot,esimAccess,orderKuota,istatus]=await Promise.all([
      getRoamerAccount(),
      getSickwBalance(),
      getAirbotBalance(),
      getEsimAccessBalance(),
      getOrderKuotaBalance(),
      getIstatusBalance()
    ])
    const airbotWa=await getAirbotWaBalance(sock)
    const rb=roamerBalance(roamer)

    return reply([
      '╭───〔 *SUPER-BOT ACCOUNT* 〕',
      '│',
      `│ 👤 *OWNER PROFILE*`,
      `│  • WhatsApp : ${accountPhone||'-'}`,
      `│  • Level    : OWNER`,
      `│  • Members  : ${db.totalUsers()}`,
      '│',
      '├───〔 *PROVIDER BALANCE* 〕',
      '│',
      `│ 💳 RoamerCheck`,
      `│    ${rb===null?'Tidak terhubung':formatRupiah(rb)}`,
      '│',
      `│ 💰 AirBot`,
      `│    ${airbot===null?'Tidak terhubung':formatRupiah(airbot.balance)}`,
      '│',
      `│ 💬 AirBot WA`,
      `│    ${airbotWa===null?'Tidak tersedia':formatRupiah(airbotWa)}`,
      '│',
      `│ 💳 iStatus`,
      `│    ${istatus}`,
      '│',
      `│ 🌐 SickW`,
      `│    ${sickw===null?'Tidak terhubung':`${formatRupiah(sickw.idr)}  •  ${sickw.usd.toFixed(3)}`}`,
      '│',
      `│ 📡 eSIMAccess`,
      `│    ${esimAccess===null?'Tidak terhubung':`${formatRupiah(esimAccess.idr)}  •  ${esimAccess.usd.toFixed(3)}`}`,
      '│',
      `│ 🧾 Order Kuota`,
      `│    ${orderKuota===null?'Tidak terhubung':formatRupiah(orderKuota.balance)}`,
      '│',
      '╰───〔 *CONNECTED* 〕',
      '_SUPER-BOT • Account Center_'
    ].join('\n'))
  }
}
