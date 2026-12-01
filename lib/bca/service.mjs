let busy=false;
const rupiah=n=>'Rp'+Math.trunc(n).toLocaleString('id-ID');
const clean=v=>String(v).replace(/[\r\n]/g,' ');
export async function checkBca(env=process.env,runner,onStart){
 if(busy)return '⚠️ Pengecekan sedang berjalan.';
 if(env.BCA_ENABLED!=='true')return '⚠️ Layanan BCA nonaktif.';
 if(typeof runner!=='function')return '⚠️ Client bank belum dikonfigurasi.';
 busy=true;
 try{
 if(typeof onStart==='function')await onStart();
 const ids=[1,2,3].filter(id=>env['BCA_'+id+'_ENABLED']==='true');
 const results=new Map(), groups=new Map();
 for(const id of ids){
 const p='BCA_'+id+'_', username=env[p+'USERNAME'];
 const key=username||'missing-'+id;
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push(id);
 }
 const jobs=[...groups.values()];
 async function worker(){
 while(jobs.length){
 const group=jobs.shift();
 for(const id of group){
 const p='BCA_'+id+'_', account=env[p+'ACCOUNT']||'';
 if(!env[p+'USERNAME']||!env[p+'PASSWORD']||!/^\d{10}$/.test(account)){results.set(id,{error:'Konfigurasi belum lengkap'});continue;}
 try{
 const r=await runner(env[p+'USERNAME'],env[p+'PASSWORD'],account);
 if(!r.ok||!Number.isFinite(r.balance))throw Error();
 results.set(id,r);
 }catch(e){results.set(id,{error:e.code==='BCA_COOLDOWN'?e.message:'Saldo belum tersedia'});}
 }
 }
 }
 await Promise.all([worker(),worker()]);
 const lines=['🏦 *SUPER BANKING CENTER*','━━━━━━━━━━━━━━━━'];
 let total=0,ok=0;
 for(const id of ids){
 const p='BCA_'+id+'_',r=results.get(id);
 lines.push('', '◆ *'+clean(env[p+'ALIAS']||'BCA '+id)+'*','No. Rek : '+clean(env[p+'ACCOUNT']||'—'),'Nama : '+clean(env[p+'NAME']||'Belum diatur'));
 if(r?.ok){total+=Math.trunc(r.balance);ok++;lines.push('Saldo : *'+rupiah(r.balance)+'*');if(!r.logoutClicked&&!r.sessionActive)lines.push('Logout belum terkonfirmasi.');}
 else lines.push('⚠️ '+(r?.error||'Saldo belum tersedia'));
 }
 if(!ids.length)lines.push('Tidak ada rekening aktif.');
 lines.push('','━━━━━━━━━━━━━━━━','*TOTAL SALDO ('+ok+'/'+ids.length+')*',ok?'*'+rupiah(total)+'*':'—');
 if(ok<ids.length)lines.push('Total hanya rekening berhasil.');
 lines.push('━━━━━━━━━━━━━━━━','Ingat, kamu miskin!! Tetap bekerja jadi budak 🤪');
 return lines.join('\n');
 }finally{busy=false;}
}
