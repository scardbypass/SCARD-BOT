import {fetchBalance} from './live-balance.mjs';
import {parsePeriod} from './period.mjs';
const rp=n=>'Rp'+Math.trunc(n).toLocaleString('id-ID');
const clean=s=>String(s||'—').replace(/[\r\n]+/g,' ');
export async function statement(env,selection='all',limit=5,days=1){
 const ids=[1,2,3].filter(i=>env['BCA_'+i+'_ENABLED']==='true'&&(selection==='all'||String(i)===selection));
 if(!ids.length)return '⚠️ Rekening tidak aktif.';
 const period=parsePeriod([String(days)]);
 const fmt=s=>new Intl.DateTimeFormat('id-ID',{day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(s+'T00:00:00Z'));
 const lines=['🏦 *SUPER BANKING CENTER*','_ACCOUNT STATEMENT_','Maksimal '+limit+' transaksi terakhir per rekening','Periode: '+fmt(period.start)+(period.start===period.end?'':' — '+fmt(period.end))];
 let cr=0,db=0,count=0,ok=0;
 for(const id of ids){
 const p='BCA_'+id+'_';
 lines.push('━━━━━━━━━━━━━━━━','*'+String(id).padStart(2,'0')+' • '+clean(env[p+'ALIAS'])+'*','No. Rek : '+clean(env[p+'ACCOUNT']),'Nama : '+clean(env[p+'NAME']));
 try{
 if(!env[p+'USERNAME']||!env[p+'PASSWORD']||!/^\d{10}$/.test(env[p+'ACCOUNT']||''))throw Error();
 const r=await fetchBalance(env[p+'USERNAME'],env[p+'PASSWORD'],env[p+'ACCOUNT'],period);
 const tx=r.transactions.slice(-limit).reverse();
 let a=0,b=0;
 lines.push('Saldo akhir laporan : '+rp(r.balance),'─────────────────');
 for(const [i,t] of tx.entries()){
 const n=Math.trunc(t.amount);
 if(t.type==='CR')a+=n;else b+=n;
 lines.push('', '*'+String(i+1).padStart(2,'0')+'. '+(t.type==='CR'?'🟢 +':'🔴 -')+rp(n)+'*',t.date+' • '+t.type,clean(t.description));
 }
 cr+=a;db+=b;count+=tx.length;ok++;
 lines.push('─────────────────','Masuk : '+rp(a),'Keluar : '+rp(b),'Net : *'+rp(a-b)+'*');
 }catch(e){lines.push('⚠️ '+(e.code==='BCA_COOLDOWN'?e.message:'Mutasi belum dapat diverifikasi.'));}
 }
 lines.push('━━━━━━━━━━━━━━━━','*FINANCIAL SUMMARY*','Rekening berhasil : '+ok+'/'+ids.length,'Total transaksi : '+count,'🟢 Total CR : '+(ok?rp(cr):'—'),'🔴 Total DB : '+(ok?rp(db):'—'),'Net Flow : *'+(ok?rp(cr-db):'Data tidak tersedia')+'*','━━━━━━━━━━━━━━━━','Ingat, kamu miskin!! Tetap bekerja jadi budak 🤪');
 return lines.join('\n');
}
