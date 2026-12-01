import { chromium } from 'playwright-core';
import { parseBalance } from './balance.mjs';

export async function fetchBalance(username,password,account){
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const started=Date.now();
 let page, submitted=false, logoutClicked=false, result;
 try{
  page=await browser.newPage({serviceWorkers:'block'});
  await page.route('**/*', route => ['image','font','media'].includes(route.request().resourceType()) ? route.abort() : route.continue());
  page.setDefaultTimeout(15000);
  await page.goto('https://ibank.klikbca.com/',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('#txt_user_id').fill(username);
  await page.locator('#txt_pswd').fill(password);
  submitted=true;
  await page.locator('#btnSubmit').click();
  const menu=page.frameLocator('frame[name="menu"], iframe[name="menu"]');
  await menu.locator('a[href="account_information_menu.htm"]').click({timeout:20000});
  await menu.locator('a').filter({hasText:/balance inquiry|informasi saldo/i}).first().click({timeout:15000});
  const deadline=Date.now()+15000;
  while(Date.now()<deadline){
   for(const frame of page.frames()){
    try{result=parseBalance(await frame.content(),account);break;}catch{}
   }
   if(result)break;
   await new Promise(r=>setTimeout(r,150));
  }
  if(!result)throw Error('Saldo tidak dapat diverifikasi');
 }finally{
  if(submitted&&page){
   try{
    const header=page.frameLocator('frame[name="header"], iframe[name="header"]');
    await header.locator('a[onclick*="logout"], a[href*="logout"]').first().click({timeout:5000});
    logoutClicked=true;
   }catch{}
  }
  await browser.close();
 }
 console.log('[BCA] Balance completed in '+(Date.now()-started)+' ms; logout clicked='+logoutClicked);
 return {ok:true,...result,logoutClicked};
}
