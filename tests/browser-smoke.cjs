// Browser regression tests with synthetic data only. No real API calls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=new Set(['index.html','performance.js','exercise-art-1.js','exercise-art-2.js','exercise-art-3.js','exercise-photos.js','EXERCISE-ART-LICENSE.md','sw.js','manifest.webmanifest','icon.png']);
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.png':'image/png','.webmanifest':'application/manifest+json','.md':'text/plain; charset=utf-8'};
const server=http.createServer(async(req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!files.has(p)){res.writeHead(404);res.end();return}let bytes=await fs.readFile(path.join(root,p));res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'});res.end(bytes)}catch{res.writeHead(500);res.end()}});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let url='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({headless:true});
 try{
 for(let viewport of [{width:390,height:844},{width:1440,height:900}]){
  const ctx=await browser.newContext({viewport,serviceWorkers:'allow'}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await ctx.route('https://**/*',route=>route.abort());
  await page.goto(url);await page.getByRole('heading',{name:'Vandaag',exact:true}).waitFor();
  assert.equal(await page.locator('#nav button').count(),5);
  assert.equal(await page.evaluate(()=>Object.keys(state.logs).length),0);
  await page.getByRole('button',{name:'Training',exact:true}).click();
  await page.evaluate(()=>{date='2026-11-30';day=0;render()});
  await page.getByRole('heading',{name:'Barbell bench press',exact:true}).waitFor();
  assert.ok(await page.locator('.fx-ex-card img').count()>=8);
  assert.equal(await page.evaluate(()=>Array.from(new Set(defaults.flatMap(d=>d.ex.map(e=>e.name)))).filter(name=>{let slug=p8ArtSlug({name});return !slug||!(window.BF_EXERCISE_ART?.[slug]||window.BF_EXERCISE_PHOTOS?.[slug])}).length),0);
  await page.locator('.fx-ex-card').first().getByRole('button',{name:'Rust 3:00',exact:true}).click();
  assert.ok(await page.locator('.p8-rt-bar').isVisible());
  let end=await page.evaluate(()=>p8Timer.end);
  await page.getByRole('button',{name:'Vandaag',exact:true}).click();
  assert.equal(await page.evaluate(()=>p8Timer.end),end);
  await page.locator('.p8-rt-bar').getByRole('button',{name:'+30s',exact:true}).click();
  assert.equal(await page.evaluate(()=>p8Timer.end),end+30000);
  await page.locator('.p8-rt-bar').getByRole('button',{name:'Stop',exact:true}).click();
  assert.equal(await page.locator('.p8-rt-bar').count(),0);
  await page.getByRole('button',{name:'Training',exact:true}).click();
  await page.getByRole('button',{name:'Oefeningen',exact:true}).click();
  await page.getByRole('heading',{name:'Jouw oefeningen',exact:true}).waitFor();
  assert.ok(await page.locator('.library-card img').count()>=20);
  await page.getByRole('button',{name:'Schema',exact:true}).click();
  await page.getByRole('heading',{name:'Schema aanpassen',exact:true}).waitFor();
  await page.getByRole('button',{name:'Progressie',exact:true}).click();
  await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor();
  await page.getByRole('button',{name:'Coach',exact:true}).click();
  await page.getByText('Persoonlijke AI Coach',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Profiel',exact:true}).click();
  await page.getByRole('heading',{name:'Profiel',exact:true}).waitFor();
  await page.getByRole('button',{name:'Back-up & gegevens',exact:true}).click();
  await page.getByRole('heading',{name:'Back-up & gegevens',exact:true}).waitFor();
  await page.evaluate(()=>{date='2026-11-30';day=0;tab='train';let s=session();s.ex[0].rows[0].kg='60';s.ex[0].rows[0].reps='8';s.finished=true;s.finishedAt='2026-11-30T12:00:00Z';save();render()});
  const baseline=await page.evaluate(()=>JSON.parse(localStorage.getItem('training-log-v1')).logs['2026-11-30|0']);
  await page.reload();await page.getByRole('heading',{name:'Vandaag',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('training-log-v1')).logs['2026-11-30|0']),baseline);
  await page.evaluate(()=>{bfToken='fixture';bfBusy=false;bgCheck();bgLoaded=true;acCheck();acLoaded=true;bfRecords=[{record_type:'sleep',record_date:localDate(),payload:{sleepTimeSeconds:28800,sleepScores:{overall:{value:85}}}},{record_type:'hrv',record_date:localDate(),payload:{lastNightAvg:55}}];tab='today';render()});
  assert.ok(await page.getByText('55 ms',{exact:true}).isVisible());
  assert.ok(await page.getByText('8 u',{exact:true}).isVisible());
  assert.ok(await page.getByText('Rusthartslag en dagelijkse stress ontbreken momenteel in de Garmin-import.',{exact:true}).isVisible());
  const over=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);assert.equal(over,false,'Horizontal overflow');
  const sync=await page.evaluate(async()=>{
    let oldRead=bcReadCloud,oldOwner=bcOwner,oldToken=bfToken,oldLogs=state.logs;
    let k='2026-11-25|2',hash='fixture-a',remote={workout_key:k,record_date:'2026-11-25',content_hash:hash,payload:{key:k,date:'2026-11-25',day:2,name:'Fixture',type:'strength',finished:true,finishedAt:null,note:'',pain:'',nextPain:'',activity:'Fixture',duration:'',distance:'',rpe:'',ex:[{id:'bench',name:'Barbell bench press',primaryMuscle:'Borst',mode:'load',rows:[{set:1,kg:'60',reps:'8',rir:'2',done:true}]}]}};
    bcOwner='fixture-only';bcReadCloud=async()=>[remote];
    try{state.logs={...oldLogs};delete state.logs[k];let hashes={},bases={},gen=bfGeneration;let first=await bcPull(gen,bcOwner,hashes,bases);
      if(first.downloaded!==1||state.logs[k].ex[0].rows[0].kg!=='60')throw Error('Cloud workout missing');
      state.logs[k].ex[0].rows[0].kg='70';remote={...remote,content_hash:'fixture-b',payload:{...remote.payload,ex:[{...remote.payload.ex[0],rows:[{...remote.payload.ex[0].rows[0],kg:'75'}]}]}};
      let next=await bcPull(gen,bcOwner,hashes,bases);if(next.conflicts.length!==1||state.logs[k].ex[0].rows[0].kg!=='70')throw Error('Cloud conflict overwritten');
      return true;
    }finally{bcReadCloud=oldRead;bcOwner=oldOwner;bfToken=oldToken;state.logs=oldLogs;localStorage.setItem(key,JSON.stringify(state))}
  });assert.equal(sync,true);
  await page.evaluate(()=>{bfToken=null;tab='today';render()});
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();await page.getByRole('heading',{name:'Vandaag',exact:true}).waitFor();
  await page.getByRole('button',{name:'Training',exact:true}).click();
  await page.evaluate(()=>{date='2026-11-30';day=0;render()});
  await page.getByRole('heading',{name:'Barbell bench press',exact:true}).waitFor();
  assert.ok(await page.locator('.fx-ex-card img').count()>=8);
  await page.locator('.fx-ex-card img').first().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{let i=document.querySelector('.fx-ex-card img');return i&&i.complete&&i.naturalWidth>0});
  await page.evaluate(async()=>{for(let svg of Object.values(window.BF_EXERCISE_ART||{})){let i=new Image();i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await i.decode()}for(let data of Object.values(window.BF_EXERCISE_PHOTOS||{})){let i=new Image();i.src=data;await i.decode()}});
  assert.deepEqual(errors,[],'Runtime exceptions');
  console.log('PASS '+viewport.width+'×'+viewport.height+': navigation, art, timer, stored data, missing data, offline');
  await ctx.close();
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
