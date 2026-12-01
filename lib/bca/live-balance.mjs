import { chromium } from 'playwright-core';
import { parseBalance } from './balance.mjs';

let browser;
const sessions=new Map();
const TTL=120000;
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
export async function fetchBalance(username,password,account){
 const started=Date.now();
 let s=sessions.get(account), reused=false;
 if(s && (s.page.isClosed() || Date.now()-s.last>TTL || s.username!==username)){
  await closeSession(account,s);s=undefined;
 }
 try{
  if(s){
   clearTimeout(s.timer);
   s.busy=true;
   const menu=s.page.frameLocator('frame[name="menu"], iframe[name="menu"]');
   if(await menu.locator('a').filter({hasText:/balance inquiry|informasi saldo/i}).first().count()){
    reused=true;
   }else{
    await closeSession(account,s);s=undefined;
   }
  }
  if(!s){
   if(!browser?.isConnected())browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
   const context=await browser.newContext({serviceWorkers:'block'});
   s={context,page:await context.newPage(),username,busy:true,last:Date.now()};
   sessions.set(account,s);
   await s.page.route('**/*',route=>['image','font','media'].includes(route.request().resourceType())?route.abort():route.continue());
   s.page.setDefaultTimeout(15000);
   await s.page.goto('https://ibank.klikbca.com/',{waitUntil:'domcontentloaded',timeout:60000});
   await s.page.locator('#txt_user_id').fill(username);
   await s.page.locator('#txt_pswd').fill(password);
   await s.page.locator('#btnSubmit').click();
   await s.page.frameLocator('frame[name="menu"], iframe[name="menu"]').locator('a[href="account_information_menu.htm"]').click({timeout:20000});
  }
  const page=s.page;
  const menu=page.frameLocator('frame[name="menu"], iframe[name="menu"]');
  const atm=page.frames().find(f=>f.name()==='atm');
  if(reused && atm)await atm.goto('about:blank');
  await menu.locator('a').filter({hasText:/balance inquiry|informasi saldo/i}).first().click({timeout:15000});
  let result;
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){
   for(const frame of page.frames()){
    try{result=parseBalance(await frame.content(),account);break;}catch{}
   }
   if(result)break;
   await new Promise(r=>setTimeout(r,150));
  }
  if(!result)throw Error('Saldo tidak dapat diverifikasi');
  s.last=Date.now();s.busy=false;schedule(account,s);
  console.log('[BCA] Balance completed in '+(Date.now()-started)+' ms; reused='+reused);
  return {ok:true,...result,sessionActive:true};
 }catch(e){
  if(s)await closeSession(account,s);
  console.warn('[BCA] Balance failed; session closed');
  throw e;
 }
}
export async function logoutAll(){
 for(const [account,s] of sessions){if(!s.busy)await closeSession(account,s);}
}
