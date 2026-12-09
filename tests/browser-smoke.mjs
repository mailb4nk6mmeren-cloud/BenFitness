// Browser smoke/regression tests. Synthetic data only; never contact Supabase, Garmin or OpenAI.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
const root=resolve(process.cwd());
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.jpg':'image/jpeg','.png':'image/png','.md':'text/plain; charset=utf-8'};
const server=createServer(async(req,res)=>{
 try{
  const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname));
  if(path!==root&&!path.startsWith(root+sep)){res.writeHead(403);res.end();return}
  let file=path===root?resolve(root,'index.html'):path;
  const body=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body)
 }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
const errors=[];
try {
 for(const [name,viewport] of [['mobile',{width:390,height:844}],['desktop',{width:1440,height:900}]]){
  const context=await browser.newContext({viewport,timezoneId:'Europe/Amsterdam',isMobile:name==='mobile',hasTouch:name==='mobile',serviceWorkers:'allow'});
  await context.route('**/*',route=>{const url=route.request().url();return url.startsWith(origin+'/')||url.startsWith('data:')?route.continue():route.abort()});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(name+': '+e.message));
  await page.goto(origin+'/');await page.locator('#app').getByRole('heading',{name:'Vandaag',exact:true}).waitFor();
  assert.equal(await page.locator('#nav button').count(),5);
  assert.equal(await page.evaluate(()=>Object.keys(state.logs).length),0,'opening Today creates no workout');
  const nav=async n=>{await page.locator('#nav').getByRole('button',{name:n,exact:true}).click()};
  for(const n of ['Training','Progressie','Coach','Profiel','Vandaag'])await nav(n);
  await nav('Training');
  await page.evaluate(()=>{date='2026-11-30';day=0;render()});
  assert.equal(await page.locator('.fx-ex-card').count(),8);
  const loaded=await page.locator('.fx-ex-card .fx-thumb img').evaluateAll(async images=>{for(let image of images){image.loading='eager';await image.decode()}return images.filter(i=>i.naturalWidth>0).length});
  assert.equal(loaded,8,'all default Monday exercise images decode');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),true,'training does not overflow');
  await page.locator('.fx-ex-card').first().getByRole('button',{name:/^Rust /}).click();
  assert.match(await page.locator('.p8-rt-value').textContent(),/^\d+:\d\d$/);
  let deadline=await page.evaluate(()=>JSON.parse(localStorage.getItem('benfitness-rest-timer-v1')).end);
  await nav('Vandaag');assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('benfitness-rest-timer-v1')).end),deadline);
  await page.reload();await page.locator('.p8-rt-value').waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('benfitness-rest-timer-v1')).end),deadline);
  await page.locator('.p8-rt-bar').getByRole('button',{name:'Stop',exact:true}).click();
  await nav('Training');await page.getByRole('button',{name:'Schema',exact:true}).click();await page.getByRole('button',{name:'Oefeningen',exact:true}).click();
  await nav('Profiel');await page.getByRole('button',{name:'Back-up & gegevens',exact:true}).click();
  await nav('Vandaag');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await context.setOffline(true);await page.reload();await page.locator('#app').getByRole('heading',{name:'Vandaag',exact:true}).waitFor();await nav('Training');await page.evaluate(()=>{date='2026-11-30';day=0;render()});assert.equal(await page.locator('.fx-ex-card').count(),8);
  const offlineImages=await page.locator('.fx-ex-card .fx-thumb img').evaluateAll(async images=>{for(let image of images){image.loading='eager';await image.decode()}return images.filter(i=>i.naturalWidth>0).length});
  assert.equal(offlineImages,8,'offline artwork available');
  await context.close();console.log(name+' browser navigation, artwork, timer persistence and offline: PASS')
 }
 assert.deepEqual(errors,[],'no unhandled page errors');
} finally {await browser.close();await new Promise(r=>server.close(r))}
