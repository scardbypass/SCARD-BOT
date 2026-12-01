import { chromium } from 'playwright-core';
import { parseBalance } from './balance.mjs';
import { parseMutation } from './mutation.mjs';

let browser, launching;
async function getBrowser(){
 if(browser?.isConnected())return browser;
 if(!launching)launching=chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']}).then(b=>browser=b).finally(()=>{launching=undefined;});
 return launching;
}
const sessions=new Map();
const TTL=120000;
const cooldowns=new Map();
function cooldownError(username){
 const seconds=Math.ceil(((cooldowns.get(username)||0)-Date.now())/1000);
 if(seconds<=0)return null;
 const e=new Error('Login dibatasi sementara. Coba lagi setelah '+seconds+' detik.');e.code='BCA_COOLDOWN';return e;
}
async function closeSession(account,s){
 if(sessions.get(account)!==s)return;
 sessions.delete(account);
 clearTimeout(s.timer);
 try{
  await s.page.frameLocator('frame[name="header"], iframe[name="header"]').locator('a[onclick*="logout"], a[href*="logout"]').first().click({timeout:3000});
 }catch{}
 await s.context.close().catch(()=>{});
}
function schedule(account,s){
 clearTimeout(s.timer);
 s.timer=setTimeout(()=>{if(!s.busy)void closeSession(account,s);},TTL);
 s.timer.unref();
}
export async function fetchBalance(username,password,account,period){
 const blocked=cooldownError(username);if(blocked)throw blocked;
 const started=Date.now();
 let stage='session', s=sessions.get(account), reused=false;
 if(s && (s.page.isClosed() || Date.now()-s.last>TTL || s.username!==username)){
  await closeSession(account,s);s=undefined;
 }
 try{
  if(s){
   clearTimeout(s.timer);
   s.busy=true;
   const menu=s.page.frameLocator('frame[name="menu"], iframe[name="menu"]');
   if(await menu.locator('a').filter({hasText:/balance inquiry|informasi saldo|account statement|mutasi rekening/i}).first().count()){
    reused=true;
   }else{
    await closeSession(account,s);s=undefined;
   }
  }
  if(!s){
   stage='browser';
   for(const [other,session] of sessions)if(other!==account && session.username===username && !session.busy)await closeSession(other,session);
   browser=await getBrowser();
   const context=await browser.newContext({serviceWorkers:'block'});
   s={context,page:await context.newPage(),username,busy:true,last:Date.now()};
   sessions.set(account,s);
   s.page.on('dialog',async dialog=>{
    if(/5\s*(menit|minutes)|re-login after/i.test(dialog.message())){
     cooldowns.set(username,Date.now()+300000);
     console.warn('[BCA] Bank login cooldown: 300 seconds');
    }
    await dialog.dismiss().catch(()=>{});
   });
   await s.page.route('**/*',route=>['image','font','media'].includes(route.request().resourceType())?route.abort():route.continue());
   s.page.setDefaultTimeout(15000);
   stage='login-page';
   await s.page.goto('https://ibank.klikbca.com/',{waitUntil:'domcontentloaded',timeout:60000});
   await s.page.locator('#txt_user_id').fill(username);
   await s.page.locator('#txt_pswd').fill(password);
   stage='login-submit';
   await s.page.locator('#btnSubmit').click();
   stage='account-menu';
   const accountMenu=s.page.frameLocator('frame[name="menu"], iframe[name="menu"]').locator('a[href="account_information_menu.htm"]');
   const until=Date.now()+20000;
   while(Date.now()<until){
    const blocked=cooldownError(username);if(blocked)throw blocked;
    if(await accountMenu.count()){await accountMenu.click({timeout:5000});break;}
    await new Promise(r=>setTimeout(r,250));
   }
   const denied=cooldownError(username);if(denied)throw denied;
   if(!await s.page.frameLocator('frame[name="menu"], iframe[name="menu"]').locator('a').filter({hasText:/balance inquiry|informasi saldo|account statement|mutasi rekening/i}).first().count()){
    await s.page.frameLocator('frame[name="menu"], iframe[name="menu"]').locator('a').filter({hasText:/balance inquiry|informasi saldo|account statement|mutasi rekening/i}).first().waitFor({timeout:5000});
   }
  }
  const page=s.page;
  const menu=page.frameLocator('frame[name="menu"], iframe[name="menu"]');
  const atm=page.frames().find(f=>f.name()==='atm');
  if(reused && atm)await atm.goto('about:blank');
  if(period){
   stage='mutation-menu';
   await menu.locator('a').filter({hasText:/account statement|mutasi rekening/i}).first().click();
   const form=page.frameLocator('frame[name="atm"], iframe[name="atm"]');
   stage='mutation-form';
   await form.locator('select').first().waitFor({state:'attached',timeout:15000});
   const controls=await form.locator('select').evaluateAll(els=>els.map(e=>({name:e.name,options:e.options.length})));
   console.log('[BCA] Mutation form controls:',JSON.stringify(controls));
   const fields=[['start',period.start],['end',period.end]];
   for(const [prefix,date] of fields){
    const [y,m,d]=date.split('-');
    for(const [part,value] of [['Day',d],['Month',m],['Year',y]]){
     const names=['value('+prefix+part+')','value('+prefix+part.toLowerCase()+')','value('+prefix+'Dt'+part+')','value('+prefix+'Date'+part+')'];
     const found=controls.find(x=>names.some(n=>n.toLowerCase()===x.name.toLowerCase()));
     if(!found)throw Error('Date control unavailable');
     const loc=form.locator('select[name='+JSON.stringify(found.name)+']');
     await loc.selectOption(String(Number(value))).catch(()=>loc.selectOption(value));
    }
   }
   await form.locator('input[name="value(submit1)"]').click();
  }else{
   stage='balance-menu';
   await menu.locator('a').filter({hasText:/balance inquiry|informasi saldo/i}).first().click({timeout:15000});
  }
  stage=period?'mutation-verify':'balance-verify';
  let result;
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){
   for(const frame of page.frames()){
    try{result=(period?parseMutation:parseBalance)(await frame.content(),account);break;}catch{}
   }
   if(result)break;
   await new Promise(r=>setTimeout(r,150));
  }
  if(!result)throw Error('Data rekening tidak dapat diverifikasi');
  s.last=Date.now();s.busy=false;schedule(account,s);
  console.log('[BCA] '+(period?'Mutation':'Balance')+' completed in '+(Date.now()-started)+' ms; reused='+reused);
  return {ok:true,...result,sessionActive:true};
 }catch(e){
  if(s)await closeSession(account,s);
  console.warn('[BCA] '+(period?'Mutation':'Balance')+' failed; stage='+stage+'; elapsed='+ (Date.now()-started)+'ms; session closed');
  throw cooldownError(username)||e;
 }
}
export async function logoutAll(){
 for(const [account,s] of sessions){if(!s.busy)await closeSession(account,s);}
}
