const db=require('./database')
const {getAirbotWaBalance}=require('./airbotBridge')
const {formatRupiah}=require('./utils')
const {getRoamerAccount,roamerBalance,getSickwBalance,getAirbotBalance,getEsimAccessBalance,getOrderKuotaBalance}=require('./providers')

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

function timeParts(date=new Date()){
  const tz=process.env.TIMEZONE||'Asia/Jakarta'
  const parts=new Intl.DateTimeFormat('en-CA',{
    timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
  }).formatToParts(date)
  return Object.fromEntries(parts.map(p=>[p.type,p.value]))
}

async function buildSaldoMessage(owner,sock){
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
  const connected=[rb!==null,airbot!==null,airbotWa!==null,sickw!==null,esimAccess!==null,orderKuota!==null,istatus.startsWith('Rp')].filter(Boolean).length
  return [
    '╭───〔 *SUPER-BOT CEIR* 〕',
    '│ _Daily Provider Balance Report_',
    '│',
    '├──〔 👤 *OWNER* 〕',
    `│  WhatsApp  •  ${owner||'-'}`,
    '│',
    '├──〔 💳 *PROVIDER BALANCE* 〕',
    '│',
    '│  ◈ *RoamerCheck*',
    `│     ${rb===null?'⚠️ Tidak terhubung':`💰 ${formatRupiah(rb)}`}`,
    '│',
    '│  ◈ *AirBot*',
    `│     ${airbot===null?'⚠️ Tidak terhubung':`💰 ${formatRupiah(airbot.balance)}`}`,
    '│',
    '│  ◈ *AirBot WA*',
    `│     ${airbotWa===null?'⚠️ Tidak tersedia':`💰 ${formatRupiah(airbotWa)}`}`,
    '│',
    '│  ◈ *iStatus*',
    `│     ${istatus.startsWith('Rp')?'💰':'⚠️'} ${istatus}`,
    '│',
    '│  ◈ *SickW*',
    `│     ${sickw===null?'⚠️ Tidak terhubung':`💰 ${formatRupiah(sickw.idr)}  •  ${sickw.usd.toFixed(3)}`}`,
    '│',
    '│  ◈ *eSIMAccess*',
    `│     ${esimAccess===null?'⚠️ Tidak terhubung':`💰 ${formatRupiah(esimAccess.idr)}  •  ${esimAccess.usd.toFixed(3)}`}`,
    '│',
    '│  ◈ *Order Kuota*',
    `│     ${orderKuota===null?'⚠️ Tidak terhubung':`💰 ${formatRupiah(orderKuota.balance)}`}`,
    '│',
    '├──〔 📡 *CONNECTION* 〕',
    `│  ${connected===7?'🟢':'🟡'} Provider  •  *${connected}/7 CONNECTED*`,
    '│',
    '╰───〔 *SUPER-BOT • CEIR CENTER* 〕'
  ].join('\n')
}

let schedulerState=null
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function errorCode(err){return Number(err?.output?.statusCode||err?.data?.statusCode||err?.statusCode||0)}
function isConnectionError(err){
  const code=errorCode(err)
  const msg=String(err?.message||err?.output?.payload?.message||'').toLowerCase()
  return [408,428,440,503].includes(code)||msg.includes('connection closed')||msg.includes('socket')||msg.includes('timed out')
}

function startSaldoScheduler(sockOrGetter){
  const enabled=String(process.env.SALDOCEIR_AUTO_ENABLED||'true').toLowerCase()==='true'
  if(!enabled){console.log('[SALDOCEIR AUTO] disabled');return}
  const owner=String(process.env.OWNER_NUMBER||'').replace(/\D/g,'')
  if(!owner){console.error('[SALDOCEIR AUTO] OWNER_NUMBER kosong');return}

  const hours=String(process.env.SALDOCEIR_AUTO_HOURS||'07,18')
    .split(',').map(x=>Number(x.trim())).filter(x=>Number.isInteger(x)&&x>=0&&x<=23)
  const minute=Number(process.env.SALDOCEIR_AUTO_MINUTE||0)
  const jid=owner+'@s.whatsapp.net'
  const getSock=typeof sockOrGetter==='function'?sockOrGetter:()=>sockOrGetter
  if(schedulerState){schedulerState.getSock=getSock;console.log('[SALDOCEIR AUTO] socket diperbarui setelah reconnect');return}
  let timer=null
  schedulerState={getSock,timer:null}

  const send=async(hour)=>{
    const p=timeParts()
    const date=`${p.year}-${p.month}-${p.day}`
    const key=`saldoceir:auto:${date}:${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`
    if(db.wasSent(key))return
    try{
      const text=await buildSaldoMessage(owner,schedulerState?.getSock?.())
      let lastError=null
      for(let attempt=1;attempt<=5;attempt++){
        try{
          const currentSock=schedulerState?.getSock?.()
          if(!currentSock?.user)throw new Error('Socket WhatsApp belum siap')
          await currentSock.sendMessage(jid,{text})
          lastError=null
          break
        }catch(err){
          lastError=err
          const code=errorCode(err)
          const retryable=isConnectionError(err)
          console.warn('[SALDOCEIR AUTO] kirim gagal',`attempt ${attempt}/5`,code?`HTTP ${code}`:'',err?.message||err)
          if(!retryable||attempt===5)break
          // Beri reconnect waktu selesai lalu ambil socket terbaru dari getter.
          await sleep(Math.min(10000*attempt,30000))
        }
      }
      if(lastError)throw lastError
      db.markSent(key)
      console.log('[SALDOCEIR AUTO] terkirim',date,`${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`)
    }catch(e){
      console.error('[SALDOCEIR AUTO]',e)
    }
  }

  const nextSchedule=()=>{
    const now=new Date()
    const p=timeParts(now)
    const nowSeconds=Number(p.hour)*3600+Number(p.minute)*60+Number(p.second)
    const targets=hours.map(hour=>({hour,seconds:hour*3600+minute*60})).sort((a,b)=>a.seconds-b.seconds)
    let next=targets.find(x=>x.seconds>nowSeconds)
    let delaySeconds
    if(next){
      delaySeconds=next.seconds-nowSeconds
    }else{
      next=targets[0]
      delaySeconds=(24*3600-nowSeconds)+next.seconds
    }
    return {hour:next.hour,delayMs:Math.max(1000,delaySeconds*1000)}
  }

  const scheduleNext=()=>{
    if(timer)clearTimeout(timer)
    const next=nextSchedule()
    const label=`${String(next.hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`
    console.log('[SALDOCEIR AUTO] next',label,'in',Math.round(next.delayMs/60000),'minutes')
    timer=setTimeout(async()=>{
      await send(next.hour)
      scheduleNext()
    },next.delayMs)
    schedulerState.timer=timer
  }

  console.log('[SALDOCEIR AUTO] aktif jam',hours.map(h=>String(h).padStart(2,'0')+':'+String(minute).padStart(2,'0')).join(', '),process.env.TIMEZONE||'Asia/Jakarta')
  if(!hours.length){console.error('[SALDOCEIR AUTO] jadwal kosong');return}
  scheduleNext()
}

module.exports={startSaldoScheduler,buildSaldoMessage}
