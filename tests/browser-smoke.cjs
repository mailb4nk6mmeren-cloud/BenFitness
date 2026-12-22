// Browser regression tests with synthetic data only. No real API calls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=new Set(['index.html','performance.js','data-init.js','plan-sync.js','activity-model.js','activity-log.js','training-experience.js','recovery.js','body-composition.js','personal-coach.js','premium-ui.css','premium-ui.js','cardio-completion.js','performance-followup.js','evidence-sources.js','coach-accountability.js','central-sync.js','exercise-art-1.js','exercise-art-2.js','exercise-art-3.js','exercise-photos.js','EXERCISE-ART-LICENSE.md','sw.js','manifest.webmanifest','icon.png','icon-benfitness-192.png','icon-benfitness-512.png','workout-art.js','workout-upper.jpg','workout-lower.jpg','workout-push.jpg','workout-pull.jpg','workout-swim.jpg','workout-mtb.jpg','workout-run.jpg','workout-run-mtb.jpg','workout-other.jpg']);
const types={'.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.webmanifest':'application/manifest+json','.md':'text/plain; charset=utf-8'};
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
  // Premium UI: photo asset decodes locally, actual navigation, no fake account state.
  assert.equal(await page.locator('.bf-brand h1').innerText(),'BenFitness/');
  assert.equal(await page.locator('.bf-brand-subtitle').innerText(),'AI Coaching · Garmin Smart Sync');
  assert.equal(await page.locator('.bf-sync-card').getAttribute('data-state'),'unknown');
  assert.match(await page.locator('.bf-sync-card').innerText(),/Inloggen/);
  assert.equal(await page.locator('.bf-quick-actions button').count(),3);
  assert.equal(await page.locator('.bf-workout-card').count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Premium dashboard horizontal overflow');
  const decoded=await page.evaluate(async()=>{const v=getComputedStyle(document.documentElement).getPropertyValue('--bf-iron-image').trim();const src=v.slice(v.indexOf('data:'),v.lastIndexOf('"'));const im=new Image();im.src=src;await im.decode();return [im.naturalWidth,im.naturalHeight]});
  assert.equal(decoded[0],210);assert.ok(decoded[1]>300);
  const statuses=await page.evaluate(()=>{const now=Date.parse('2026-12-06T09:00:00Z'),base={signedIn:true,loaded:true,records:[{synced_at:'2026-12-06T08:30:00Z'}],now};return [bfPremiumSyncSummary(base),bfPremiumSyncSummary({...base,now:now+3600000}),bfPremiumSyncSummary({...base,loadStatus:'error'}),bfPremiumSyncSummary({...base,online:false}),bfPremiumSyncSummary({...base,records:[]})]});
  assert.equal(statuses[0].state,'recent');assert.match(statuses[0].detail,/Vandaag om 09:30/);assert.equal(statuses[1].state,'stale');assert.equal(statuses[2].state,'stale');assert.match(statuses[3].detail,/offline/);assert.equal(statuses[4].state,'unknown');
  await page.getByRole('button',{name:'Bekijk Garmin-status en synchronisatie',exact:true}).click();
  await page.getByRole('heading',{name:'Profiel',exact:true}).waitFor();
  await page.getByRole('button',{name:'Vandaag',exact:true}).click();
  await page.locator('.bf-quick-actions').getByRole('button',{name:'Schema',exact:true}).click();
  await page.getByRole('heading',{name:'Schema aanpassen',exact:true}).waitFor();
  await page.getByRole('button',{name:'Vandaag',exact:true}).click();
  await page.locator('.bf-quick-actions').getByRole('button',{name:'Voortgang',exact:true}).click();
  assert.equal(await page.evaluate(()=>tab),'history');
  await page.getByRole('button',{name:'Vandaag',exact:true}).click();
  const actual=await page.evaluate(()=>{const d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7;return (state.logs[d+'|'+i]||state.plan[i]).name});
  assert.equal(await page.locator('.bf-workout-copy h2').innerText(),actual);
  await page.locator('.bf-workout-action').click();
  assert.equal(await page.evaluate(()=>tab),'train');
  await page.getByRole('button',{name:'Vandaag',exact:true}).click();
  await page.locator('.bf-quick-actions').getByRole('button',{name:'Trainingen',exact:true}).click();
  assert.equal(await page.evaluate(()=>tab),'train');
  await page.getByRole('button',{name:'Vandaag',exact:true}).click();
  const artwork=await page.evaluate(async()=>{const d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7,k=d+'|'+i,p=state.plan[i],log=state.logs[k];delete state.logs[k];state.plan[i]={name:'Hardlopen / MTB',type:'cardio',ex:[]};render();const thumb=app.querySelector('.bf-workout-thumb'),imgs=[...thumb.querySelectorAll('img')];await Promise.all(imgs.map(im=>im.decode()));const result={keys:thumb.dataset.workoutArt,count:imgs.length,valid:imgs.every(im=>im.naturalWidth>0)};state.plan[i]=p;if(log)state.logs[k]=log;else delete state.logs[k];render();return result});assert.deepEqual(artwork,{keys:'run-mtb',count:1,valid:true});
  console.log('PASS premium dashboard artwork, true sync states, actual plan and all navigation actions');

  await page.getByRole('button',{name:'Training',exact:true}).click();
  await page.evaluate(()=>{date='2026-11-30';day=0;render()});
  await page.getByRole('heading',{name:'Barbell bench press',exact:true}).waitFor();
  const heroArtwork=await page.evaluate(async()=>{
    const oldDate=date,oldDay=day,oldLogs=state.logs,oldPlan=state.plan;
    state.logs={};state.plan=clone(defaults);
    const results=[];
    try{
      for(let i=0;i<7;i++){
        day=i;date='2026-11-'+String(23+i).padStart(2,'0');render();
        const hero=app.querySelector('.studio-hero'),img=hero?.querySelector('.bf-training-hero-art img');
        if(img)await img.decode();
        const art=hero?.querySelector('.bf-training-hero-art'),style=art?getComputedStyle(art):null;results.push({key:hero?.dataset.workoutArt||null,decoded:img?img.naturalWidth>0:true,overflow:document.documentElement.scrollWidth>innerWidth+2,fade:style?((style.maskImage||style.webkitMaskImage||'').includes('linear-gradient')):true,fit:img?getComputedStyle(img).objectFit==='cover':true,layer:art?getComputedStyle(hero.querySelector('h2')).zIndex==='1':true});
      }
    }finally{date=oldDate;day=oldDay;state.logs=oldLogs;state.plan=oldPlan;render()}
    return results;
  });
  assert.deepEqual(heroArtwork.map(x=>x.key),['upper','swim','lower',null,'push','pull','run-mtb']);
  assert.ok(heroArtwork.every(x=>x.decoded&&!x.overflow&&x.fade&&x.fit&&x.layer),'training hero images decode, use smooth alpha masking, remain responsive and preserve text layer');
  console.log('PASS all weekly training header images including Sunday and rest fallback');
  assert.ok(await page.locator('.fx-ex-card img').count()>=8);
  assert.equal(await page.evaluate(()=>Array.from(new Set(defaults.flatMap(d=>d.ex.map(e=>e.name)))).filter(name=>{let slug=p8ArtSlug({name});return !slug||!(window.BF_EXERCISE_ART?.[slug]||window.BF_EXERCISE_PHOTOS?.[slug])}).length),0);
  await page.locator('.fx-ex-card').first().getByRole('button',{name:'Rust 3:00',exact:true}).click();
  assert.ok(await page.locator('.p8-rt-bar').isVisible());
  let end=await page.evaluate(()=>p8Timer.end);
  await page.getByRole('button',{name:'Vandaag',exact:true}).click();
  assert.equal(await page.evaluate(()=>p8Timer.end),end);
  await page.locator('.p8-rt-bar').getByRole('button',{name:'+30s',exact:true}).click();
  assert.equal(await page.evaluate(()=>p8Timer.end),end+30000);
  await page.locator('.p8-rt-bar').getByRole('button',{name:'−30s',exact:true}).click();
  assert.equal(await page.evaluate(()=>p8Timer.end),end);
  await page.locator('.p8-rt-bar').getByRole('button',{name:'Stop',exact:true}).click();
  assert.equal(await page.locator('.p8-rt-bar').count(),0);
  await page.getByRole('button',{name:'Training',exact:true}).click();
  // Explicit set confirmation, historical gaps, read-only completed workout, export and reload.
  await page.evaluate(()=>{date='2026-12-07';day=0;tab='train';const p=clone(state.plan[0].ex[0]);state.logs['2026-11-23|0']={date:'2026-11-23',day:0,name:'Fixture previous',type:'strength',finished:true,pain:'',nextPain:'',ex:[{...p,rows:[{kg:'60',reps:'8',rir:'3',done:true},{kg:'',reps:'',rir:'',done:false},{kg:'62',reps:'7',rir:'2',done:true}]}]};const w=session();w.ex[0].rows[0]={kg:'60',reps:'8',rir:'3',done:false};w.ex[0].rows[1]={kg:'60',reps:'8',rir:'3',done:false,plannedCopy:true};save();render()});
  const first=page.locator('.fx-ex-card').first();
  assert.ok(await first.getByText('60 kg × 8 · RIR 3',{exact:true}).isVisible());
  assert.ok(await first.getByText('62 kg × 7 · RIR 2',{exact:true}).isVisible());
  assert.equal(await first.locator('.tx-prev-cell').nth(1).locator('small').innerText(),'—');
  const previous=await page.evaluate(()=>txPrevious(session().ex[0],session()));
  assert.equal(previous.rows[1],null);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Workout horizontal overflow');
  const suggestions=await page.evaluate(()=>{let w=session(),e=w.ex[0],p={date:'2026-11-23',exercise:{reps:e.reps},rows:e.rows.map(()=>({kg:'60',reps:'8',rir:'3',done:true}))};return [txSuggestion(e,w,p),txSuggestion(e,{...w,pain:'2'},p),txSuggestion({...e,reps:'10–12'},w,p)]});
  assert.match(suggestions[0],/kleinste beschikbare gewichtsstap/);
  assert.match(suggestions[1],/Klachten geregistreerd/);
  assert.match(suggestions[2],/Ander herhalingsdoel/);

  await first.locator('.tx-warm-panel summary').click();
  await first.getByRole('button',{name:'+ Warming-upset',exact:true}).click();
  await first.getByRole('button',{name:'+ Warming-upset',exact:true}).click();
  await page.evaluate(()=>{let e=session().ex[0];e.warmups[0]={kg:'20',reps:'12',rir:'5',done:false};e.warmups[1]={kg:'100',reps:'3',rir:'2',done:false};save();render()});
  await first.getByRole('button',{name:'Barbell bench press warming-up 1 uitgevoerd',exact:true}).click();
  await page.getByText('Start rusttimer na setbevestiging',{exact:true}).click();
  await first.getByRole('button',{name:'Barbell bench press set 1 uitgevoerd',exact:true}).click();
  assert.ok(await page.locator('.p8-rt-bar').isVisible());
  await page.getByRole('button',{name:'Workout opslaan en afronden',exact:true}).click();
  const confirmDialog=page.getByRole('dialog',{name:'Bevestig uitgevoerde sets'});
  assert.equal(await confirmDialog.locator('input[type=checkbox]:checked').count(),2);
  await confirmDialog.getByRole('button',{name:'Bevestig en sla workout op',exact:true}).click();
  await page.getByRole('dialog',{name:'Workout opgeslagen'}).getByRole('button',{name:'Terug naar training',exact:true}).click();
  assert.ok(await page.getByText('Workout afgerond · vergrendeld',{exact:true}).isVisible());
  assert.equal(await first.locator('input:enabled').count(),0);
  assert.equal(await first.getByRole('button',{name:'Vervangen',exact:true}).count(),0);
  const closed=await page.evaluate(()=>{let w=session(),data=workoutExport().workouts.find(x=>x.key==='2026-12-07|0'),cloud=bcWorkouts().find(x=>x.key==='2026-12-07|0');const restored=bcCloudSession({payload:cloud,workout_key:cloud.key,record_date:cloud.date});const d=dData().rows.filter(x=>x.key===cloud.key);return {sets:completedRows(w).length,excluded:w.ex[0].rows[1].excluded,exported:data.ex[0].rows[1].done,cloud:cloud.ex[0].rows.length,warm:txWarmCount(w),warmExport:data.ex[0].warmups.length,warmCloud:cloud.ex[0].warmups.length,warmRestored:txWarmCount(restored),workRestored:completedRows(restored).length,volume:d.reduce((a,x)=>a+(x.volume||0),0),csv:workoutCsv().includes('"Nee";"Warming-up";"Ja"')}});
  assert.deepEqual(closed,{sets:1,excluded:true,exported:false,cloud:1,warm:1,warmExport:2,warmCloud:1,warmRestored:1,workRestored:1,volume:480,csv:true});
  await page.reload();await page.getByRole('heading',{name:'Vandaag',exact:true}).waitFor();
  await page.getByRole('button',{name:'Training',exact:true}).click();
  await page.evaluate(()=>{date='2026-12-07';day=0;render()});
  assert.equal(await page.evaluate(()=>completedRows(session()).length),1);
  assert.equal(await page.evaluate(()=>txWarmCount(session())),1);
  assert.equal(await first.locator('.tx-warm-panel input:enabled').count(),0);
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Heropen workout',exact:true}).click();
  assert.equal(await page.evaluate(()=>session().finished),false);
  assert.equal(await page.evaluate(()=>completedRows(session()).length),1);
  assert.ok(await first.locator('input:enabled').count()>0);
  assert.equal(await page.evaluate(()=>txWarmCount(session())),1);
  const roundTrip=await page.evaluate(()=>{let w=workoutExport().workouts.find(x=>x.key==='2026-12-07|0');w.finished=true;const original=state.logs[w.key];delete state.logs[w.key];importWorkoutPayload({workouts:[w]});const restored=state.logs[w.key],result={warm:txWarmCount(restored),work:completedRows(restored).length,excluded:restored.ex[0].warmups[1].excluded};state.logs[w.key]=original;save();render();return result});assert.deepEqual(roundTrip,{warm:1,work:1,excluded:true});
  await page.evaluate(()=>{delete state.logs['2026-12-07|0'];delete state.logs['2026-11-23|0'];txSetAutoRest(false);date='2026-11-30';day=0;save();render()});
  console.log('PASS separate warmups, workset-only volume, explicit confirmation, cloud/backup roundtrip, reload and read-only workout');
  await page.evaluate(()=>{date='2026-12-07';day=0;tab='train';render()});
  await page.getByRole('button',{name:'Training niet (volledig) uitgevoerd',exact:true}).click();
  let outcome=page.getByRole('dialog',{name:'Training niet volledig uitgevoerd'});
  await outcome.getByLabel('Reden',{exact:true}).selectOption('time');
  await outcome.getByLabel('Toelichting (optioneel)',{exact:true}).fill('Werk liep uit');
  await outcome.getByRole('button',{name:'Vastleggen',exact:true}).click();
  const skipped=await page.evaluate(()=>{const s=session(),w=bcWorkouts().find(w=>w.key==='2026-12-07|0'),r=bcCloudSession({payload:w,workout_key:w.key,record_date:w.date});return {completion:s.completion,restored:r.completion,sets:completedRows(s).length,cloudSets:w.ex.length,finished:s.finished}});
  assert.equal(skipped.finished,true);assert.equal(skipped.completion.status,'skipped');assert.equal(skipped.completion.reason,'time');assert.deepEqual(skipped.restored,skipped.completion);assert.equal(skipped.sets,0);assert.equal(skipped.cloudSets,0);
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Heropen workout',exact:true}).click();
  assert.equal(await page.evaluate(()=>session().completion),undefined);
  await page.evaluate(()=>{const s=session();s.ex[0].rows[0]={kg:'60',reps:'8',rir:'2',done:true};s.ex[0].rows[1]={kg:'60',reps:'8',rir:'3',done:false,plannedCopy:true};save();render()});
  await page.getByRole('button',{name:'Training niet (volledig) uitgevoerd',exact:true}).click();
  outcome=page.getByRole('dialog',{name:'Training niet volledig uitgevoerd'});
  await outcome.getByLabel('Reden',{exact:true}).selectOption('fatigue');
  await outcome.getByRole('button',{name:'Vastleggen',exact:true}).click();
  await page.getByRole('dialog',{name:'Bevestig uitgevoerde sets'}).getByRole('button',{name:'Bevestig en sla workout op',exact:true}).click();
  await page.getByRole('dialog',{name:'Workout opgeslagen'}).getByRole('button',{name:'Terug naar training',exact:true}).click();
  const partial=await page.evaluate(()=>{const s=session(),w=bcWorkouts().find(w=>w.key==='2026-12-07|0'),r=bcCloudSession({payload:w,workout_key:w.key,record_date:w.date});const exp=workoutExport().workouts.find(w=>w.key===s.date+'|'+s.day);const original=state.logs[w.key];delete state.logs[w.key];importWorkoutPayload({workouts:[exp]});const b=state.logs[w.key].completion;state.logs[w.key]=original;save();render();return {completion:s.completion,restored:r.completion,backup:b,sets:completedRows(s).length,cloudSets:w.ex[0].rows.length}});
  assert.equal(partial.completion.status,'partial');assert.equal(partial.completion.reason,'fatigue');assert.deepEqual(partial.restored,partial.completion);assert.deepEqual(partial.backup,partial.completion);assert.equal(partial.sets,1);assert.equal(partial.cloudSets,1);
  await page.evaluate(()=>{delete state.logs['2026-12-07|0'];date='2026-11-30';day=0;save();render()});
  console.log('PASS skipped/partial reasons, confirmed-only sets, cloud and backup roundtrip');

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
  const freshness=await page.evaluate(()=>{
    let now=Date.now(),desc=[{bodyBatteryValueDescriptorKey:'timestamp',bodyBatteryValueDescriptorIndex:0},{bodyBatteryValueDescriptorKey:'bodyBatteryLevel',bodyBatteryValueDescriptorIndex:1},{bodyBatteryValueDescriptorKey:'charged',bodyBatteryValueDescriptorIndex:2}];
    const sample=p8BatterySample({bodyBatteryValueDescriptorDTOList:desc,bodyBatteryValuesArray:[[now-60000,42,99],[now-3600000,81,15],[now,null,50],[now+3600000,100,10]]});
    const invalid=bfBattery({bodyBatteryValueDescriptorDTOList:[{bodyBatteryValueDescriptorKey:'charged',bodyBatteryValueDescriptorIndex:0}],bodyBatteryValuesArray:[[90]]});
    bfLoaded=true;bfRecords.push({record_type:'body_battery',record_date:dAdd(localDate(),-1),synced_at:new Date(now-4*3600000).toISOString(),payload:{bodyBatteryValueDescriptorDTOList:desc,bodyBatteryValuesArray:[[now-86400000,42,99]]}});render();
    return {value:sample?.value,delta:now-sample?.time,invalid,old:p8MeasurementLabel({record_date:dAdd(localDate(),-1)}),today:p8MeasurementLabel({record_date:localDate()})};
  });
  assert.equal(freshness.value,42);assert.equal(freshness.delta,60000);assert.equal(freshness.invalid,null);
  assert.match(freshness.old,/oudere meting/);assert.match(freshness.today,/vandaag/);
  await page.locator('summary').filter({hasText:'Gegevensstatus'}).click();
  assert.ok(await page.getByText('Garmin-import mogelijk verouderd.',{exact:false}).isVisible());
  assert.ok(await page.getByText('mogelijk verouderd',{exact:false}).count()>=2);
  assert.ok(await page.getByText('42 /100',{exact:true}).isVisible());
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

 // Trusted-device login and repeated analysis requests use entirely synthetic tokens/data.
 {
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 let smartFixture=null,refreshCount=0,logoutCount=0,requests=[],reads={},failGarmin=false,freshGarmin=false,importCalls=0,planVersions=[],planWrites=0,workoutRows=[],workoutWrites=0,failWorkoutUpload=false,recoveryRows=[],recoveryWrites=0,bodyRows=[],bodyWrites=0,chatRows=[],memoryRows=[],chatCalls=0,usageReads=0;
 let owner='fixture-owner',token=()=> 'fixture.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';
 let session=()=>({access_token:token(),refresh_token:'fixture-refresh-'+refreshCount,user:{id:owner,email_confirmed_at:'2026-01-01T00:00:00Z'}});
 await ctx.route('https://**/*',async route=>{
  let u=new URL(route.request().url()),p=u.pathname;
  let json=body=>route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'},body:JSON.stringify(body)});
  if(route.request().method()==='OPTIONS')return json({});
  if(p.endsWith('/auth/v1/token')){if(u.searchParams.get('grant_type')==='refresh_token'){let body=route.request().postDataJSON();assert.equal(body.refresh_token,'fixture-refresh-'+refreshCount);refreshCount++}return json(session())}
  if(p.endsWith('/auth/v1/logout')){logoutCount++;return json({})}
  if(p.includes('/functions/v1/benfitness-garmin-import')){importCalls++;return json(smartFixture||{ok:false,message:'Fixture upstream unavailable'})}
  if(p.includes('/functions/v1/benfitness-ai-coach')){
   let b=route.request().postDataJSON();
   if(b.action==='usage'){usageReads++;return json({ok:true,usage:{used:requests.length,limit:100,month:'2026-12'},budget:{budget_usd:5,estimated_remaining_usd:4.9,estimated_cost_usd:0.1,input_tokens:1000,output_tokens:500,metered:2,unmetered:0,estimated_remaining_tokens_at_observed_mix:100000}})}
   if(b.action==='clear_chat'){assert.equal(b.consent,true);chatRows=[];return json({ok:true})}
   requests.push(b);
   if(b.action==='chat'){assert.equal(b.consent,true);assert.match(b.request_id,/^[0-9a-f-]{36}$/);chatCalls++;chatRows.unshift({id:b.request_id,question:b.question,report:'Fixture coachantwoord <script>throw Error("unsafe chat")</script>',status:'completed',started_at:new Date().toISOString()})}
   return json({ok:true,status:'completed'})
  }
  if(p.includes('/rest/v1/'))reads[p]=(reads[p]||0)+1;
  if(p.endsWith('/rest/v1/benfitness_body_events')){
   if(route.request().method()==='POST'){const body=route.request().postDataJSON();bodyWrites++;for(const r of body){assert.equal(r.user_id,owner);if(!bodyRows.some(x=>x.event_id===r.event_id))bodyRows.push(r)}return json([])}
   if(route.request().method()==='DELETE'){const id=u.searchParams.get('event_id').slice(3);bodyRows=bodyRows.filter(r=>r.event_id!==id);return json([])}
   assert.equal(u.searchParams.get('user_id'),'eq.'+owner);return json(bodyRows);
  }
  if(p.endsWith('/rest/v1/benfitness_recovery_events')){
   if(route.request().method()==='POST'){const body=route.request().postDataJSON();recoveryWrites++;for(const r of body){assert.equal(r.user_id,owner);if(!recoveryRows.some(x=>x.event_id===r.event_id))recoveryRows.push(r)}return json([])}
   if(route.request().method()==='DELETE'){const id=u.searchParams.get('event_id').slice(3);recoveryRows=recoveryRows.filter(r=>r.event_id!==id);return json([])}
   assert.equal(u.searchParams.get('user_id'),'eq.'+owner);return json(recoveryRows);
  }
  if(p.includes('/rest/v1/benfitness_garmin_records')&&failGarmin)return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'},body:'Unavailable'});
  if(p.endsWith('/rest/v1/benfitness_workouts'))return json(workoutRows);
  if(p.endsWith('/rest/v1/rpc/benfitness_sync_workouts')){
   if(failWorkoutUpload)return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'},body:'Unavailable'});
   const b=route.request().postDataJSON();workoutWrites++;
   return json(b.p_items.map(v=>{const old=workoutRows.find(x=>x.workout_key===v.key);
    if(old?.content_hash===v.hash)return {key:v.key,status:'same',hash:v.hash};
    if(old&&old.content_hash!==v.expected_hash)return {key:v.key,status:'conflict',hash:old.content_hash};
    workoutRows=workoutRows.filter(x=>x.workout_key!==v.key);workoutRows.push({workout_key:v.key,record_date:v.payload.date,content_hash:v.hash,payload:v.payload,created_at:new Date().toISOString()});
    return {key:v.key,status:'saved',hash:v.hash}
   }));
  }
  if(p.endsWith('/rest/v1/benfitness_plan_versions'))return json(planVersions.slice(-1));
  if(p.endsWith('/rest/v1/rpc/benfitness_save_plan')){let b=route.request().postDataJSON(),last=planVersions.at(-1),rev=last?.revision||0;if(b.p_expected!==rev)return json({status:'conflict',revision:rev});if(last&&JSON.stringify(last.payload)===JSON.stringify(b.p_payload))return json({status:'same',revision:rev});planWrites++;planVersions.push({revision:rev+1,payload:b.p_payload,created_at:new Date().toISOString()});return json({status:'saved',revision:rev+1})}
  if(p.includes('/rest/v1/benfitness_goal_versions'))return json([{id:'fixture-goal',created_at:'2026-12-02T07:00:00Z',profile:{weight:78.2,target_weight:80}}]);
  if(p.endsWith('/rest/v1/benfitness_coach_memory')){
   const method=route.request().method();
   if(method==='POST'){let b=route.request().postDataJSON();assert.equal(b.user_id,owner);const item={state:'open',outcome:'',...b,id:b.id||'fixture-memory-'+memoryRows.length,updated_at:new Date().toISOString()};memoryRows.unshift(item);return json(route.request().headers().prefer==='return=representation'?[item]:[])}
   if(method==='PATCH'){let id=u.searchParams.get('id').slice(3),b=route.request().postDataJSON();memoryRows=memoryRows.map(x=>x.id===id?{...x,...b}:x);return json(route.request().headers().prefer==='return=representation'?memoryRows.filter(x=>x.id===id):[])}
   if(method==='DELETE'){let id=u.searchParams.get('id').slice(3);memoryRows=memoryRows.filter(x=>x.id!==id);return json([])}
   assert.equal(u.searchParams.get('user_id'),'eq.'+owner);return json(u.searchParams.has('id')?memoryRows.filter(x=>x.id===u.searchParams.get('id').slice(3)):memoryRows)
  }
  if(p.endsWith('/rest/v1/benfitness_coach_reports')&&u.searchParams.get('kind')==='eq.chat')return json(chatRows);
  if(p.includes('/rest/v1/benfitness_coach_reports'))return json([{id:'fixture-report',kind:'day',status:'completed',started_at:'2026-12-02T07:00:00Z',period_start:'2026-12-02',period_end:'2026-12-02',report:'Fixture report'}]);
  if(p.includes('/rest/v1/benfitness_coach_settings'))return json([{enabled:false}]);
  if(p.includes('/rest/v1/benfitness_garmin_records'))return json([{record_type:'weight',record_date:'2026-12-02',synced_at:new Date(Date.now()-(freshGarmin?0:4*3600000)).toISOString(),payload:{measured_at:'2026-12-02T07:00:00Z',weight_kg:78.2,body_fat_pct:18.2,muscle_mass_kg:33.1}}]);
  if(p.includes('/rest/v1/'))return json([]);
  return route.abort()
 });
 await page.goto(url);
 await page.getByRole('button',{name:'Profiel',exact:true}).click();
 await page.locator('input[type=email]').fill('fixture@example.invalid');await page.locator('input[type=password]').fill('synthetic-password');
 await page.getByLabel('Blijf 30 dagen ingelogd op dit vertrouwde apparaat').check();
 await page.getByRole('button',{name:'Inloggen',exact:true}).click();
 await page.waitForFunction(()=>!!bfToken&&!bfBusy);
 let checkLoaded=async()=>{let x=await page.evaluate(()=>({garmin:bfLoaded,goals:bgLoaded,reports:acLoaded,settings:acSettingsKnown,workouts:bcCloudCount,status:Object.values(bfInitState).map(x=>x.status),target:bgRows[0]?.profile?.target_weight}));assert.deepEqual(x,{garmin:true,goals:true,reports:true,settings:true,workouts:0,status:['ok','ok','ok','ok','error'],target:80});};
 await checkLoaded();assert.equal(requests.length,0);
 const sources=['benfitness_garmin_records','benfitness_workouts','benfitness_goal_versions','benfitness_coach_reports','benfitness_coach_settings','benfitness_plan_versions'];
 for(let name of sources)assert.equal(reads['/rest/v1/'+name],1,name+' loaded once after login');
 let saved=await page.evaluate(()=>JSON.parse(localStorage.getItem(bfRememberKey)));
 assert.equal(saved.refresh,'fixture-refresh-0');assert.equal(Object.keys(saved).sort().join(','),'owner,refresh,until');
 assert.equal(await page.evaluate(()=>localStorage.getItem(bfRememberKey).includes('synthetic-password')),false);
 await page.reload();await page.waitForFunction(()=>!!bfToken&&!bfBusy);
 assert.equal(refreshCount,1);assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(bfRememberKey)).refresh),'fixture-refresh-1');
 await checkLoaded();for(let name of sources)assert.equal(reads['/rest/v1/'+name],2,name+' loaded once after restore');
 failGarmin=true;await page.evaluate(()=>bfRefresh());let partial=await page.evaluate(()=>({garmin:bfInitState.garmin.status,other:['workouts','goals','coach'].map(k=>bfInitState[k].status),retained:bfRecords.length}));assert.deepEqual(partial,{garmin:'error',other:['ok','ok','ok'],retained:1});failGarmin=false;await page.evaluate(()=>bfRefresh());await checkLoaded();assert.equal(requests.length,0);
 console.log('PASS automatic initialization on login and restore, no duplicate reads or paid AI, partial outage and recovery');
 assert.equal(planWrites,0,'initial login must not upload unknown schema');
 let first=await page.evaluate(()=>psSync('local'));assert.equal(first,true);assert.equal(planWrites,1);
 let baseline=await page.evaluate(()=>psSnapshot());
 assert.equal(await page.evaluate(()=>psPrefs().revision),1);
 await page.evaluate(()=>{state.plan[0].name='Fixture customized';save()});await page.waitForFunction(()=>psPrefs().revision===2&&!psBusy);
 assert.equal(planWrites,2);
 // Remote revision and no local changes: pull, retaining all workout history.
 let remote=JSON.parse(JSON.stringify(planVersions.at(-1)));remote.revision=3;remote.payload.plan[0].name='Remote updated';planVersions.push(remote);
 const beforeLogs=await page.evaluate(()=>JSON.stringify(state.logs));assert.equal(await page.evaluate(()=>psSync()),true);
 assert.equal(await page.evaluate(()=>state.plan[0].name),'Remote updated');assert.equal(await page.evaluate(()=>JSON.stringify(state.logs)),beforeLogs);
 // Both devices changed: no silent overwrite, no upload.
 remote=JSON.parse(JSON.stringify(remote));remote.revision=4;remote.payload.plan[0].name='Remote conflict';planVersions.push(remote);
 await page.evaluate(()=>{state.plan[0].name='Local conflict';save()});assert.equal(await page.evaluate(()=>psSync()),false);
 assert.equal(await page.evaluate(()=>state.plan[0].name),'Local conflict');assert.equal(planWrites,2);
 assert.equal(await page.evaluate(()=>psSync('cloud')),true);assert.equal(await page.evaluate(()=>state.plan[0].name),'Remote conflict');assert.equal(await page.evaluate(()=>psPrefs().backup.payload.plan[0].name),'Local conflict');
 assert.equal(await page.evaluate(()=>JSON.stringify(state.logs)),beforeLogs);assert.equal(planVersions.length,4);
 console.log('PASS plan seed, automatic push, remote pull, conflict preservation and local backup');
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 await page.getByRole('button',{name:'Bekijk herstel & conditie',exact:true}).click();
 await page.getByText('Gewicht & lichaamssamenstelling',{exact:true}).waitFor();
 assert.ok(await page.getByText('78,2 kg',{exact:true}).count()>=1);
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 await page.evaluate(()=>{let report='## Jouw coachadvies\nKorte kern.\n\n## Training & progressie\nEen oefening.\n\n## Gezondheid & herstel\nEen meting.\n\n## Gewicht & voeding\nEen trend.\n\n## Jouw acties\n- Eerste actie\n- Tweede actie\n\n## Technische verdieping\n<script>throw Error("unsafe")</script>';acReports=[{kind:'day',status:'completed',started_at:new Date().toISOString(),period_end:localDate(),period_start:localDate(),report}];acLoaded=true;render()});
 await page.getByText('Korte kern.',{exact:true}).waitFor();assert.equal(await page.locator('.ac-action-box li').count(),2);
 let tech=page.locator('.ac-topic').filter({has:page.getByText('Technische verdieping',{exact:true})});assert.equal(await tech.evaluate(x=>x.open),false);await tech.locator('summary').click();assert.equal(await tech.evaluate(x=>x.open),true);assert.equal(await tech.locator('script').count(),0);
 await page.evaluate(()=>{acReports[0].report='Oude rapportage.\n\nLange tekst.';render()});await page.getByText('Volledige analyse lezen',{exact:true}).waitFor();
 console.log('PASS structured coach cards, collapsed details, safe text and legacy report fallback');
 await page.evaluate(()=>{
  let d='2026-12-02',k=d+'|2';state.logs[k]={date:d,day:2,name:'Fixture kracht',type:'strength',finished:true,pain:'',nextPain:'',note:'',ex:[{id:'bench',name:'Bench',rows:[{kg:'80',reps:'8',rir:'2',done:true}]}]};
  bfRecords.push({record_type:'activity',record_date:d,external_id:'fixture-strength',payload:{activityType:{typeKey:'strength_training'},activityName:'Garmin kracht',duration:3600,averageHR:125,maxHR:160,calories:300}}, {record_type:'activity',record_date:d,external_id:'fixture-run',payload:{activityType:{typeKey:'running'},activityName:'Fixture hardlopen',duration:1800,distance:5000,averageHR:150,calories:350,hrTimeInZone_3:600}});
  render();
 });
 await page.getByRole('button',{name:'Training',exact:true}).click();
 await page.getByRole('button',{name:'Logboek',exact:true}).click();
 await page.getByText('Fixture kracht',{exact:true}).waitFor();await page.getByText('Fixture hardlopen',{exact:true}).waitFor();
 assert.equal(await page.locator('.ul-card').count(),2);assert.equal(await page.getByText('BenFitness + Garmin · waarschijnlijke koppeling',{exact:true}).count(),1);
 assert.equal(await page.getByText('Zone 3: 10 min',{exact:true}).count(),1);
 await page.evaluate(()=>{let r=bfRecords.find(x=>x.external_id==='fixture-strength');bfRecords.push({...r,external_id:'fixture-second-strength'});render()});
 assert.equal(await page.locator('.ul-card').count(),4);assert.equal(await page.getByText('Mogelijke overlap met een andere training op deze datum. Niet automatisch samengevoegd.',{exact:true}).count(),3);
 await page.evaluate(()=>{let w=workoutExport().workouts.find(x=>x.name==='Fixture kracht');let test=ulReconcile([{...w,type:'cardio',activity:'Hardlopen',duration:'30',distance:'5'}],bfRecords.filter(r=>r.external_id==='fixture-run'));if(test.length!==1||test[0].match!=='probable')throw Error('cardio reconciliation');let bad=ulReconcile([{...w,type:'cardio',activity:'Hardlopen',duration:'90',distance:'5'}],bfRecords.filter(r=>r.external_id==='fixture-run'));if(bad.length!==2||!bad.every(x=>x.possible_overlap))throw Error('cardio conflict');delete state.logs['2026-12-02|2'];bfRecords=bfRecords.filter(r=>!String(r.external_id).startsWith('fixture-'));render()});
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 console.log('PASS unified log: paired strength, automatic cardio, zone display, ambiguity and no duplicate merges');
 // Cardio completion: exact sport/date, no new local workout, retain drafts.
 const matchCases=await page.evaluate(()=>{
  const d='2026-12-06',a={record_type:'activity',record_date:d,external_id:'fixture-complete',payload:{activityType:{typeKey:'running'},duration:2338,distance:5917,averageSpeed:2.53}};
  const p={name:'Hardlopen / MTB',type:'cardio'};
  return [bfCardioPlanMatch(p,d,6,[a,a]).length,bfCardioPlanMatch(p,d,5,[a]).length,bfCardioPlanMatch({name:'Zwemmen',type:'cardio'},d,6,[a]).length,bfCardioPlanMatch({name:'Upper',type:'strength'},d,6,[a]).length,bfCardioPlanMatch({name:'Rust',type:'rest'},d,6,[a]).length,bfCardioPlanMatch(p,d,6,[{...a,payload:{...a.payload,duration:0}}]).length]
 });
 assert.deepEqual(matchCases,[1,0,0,0,0,0]);
 await page.evaluate(()=>{const d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7;window.__completionFixture={d,i,plan:clone(state.plan[i]),logs:JSON.stringify(state.logs),records:bfRecords.slice()};state.plan[i]={name:'Hardlopen / MTB',type:'cardio',note:'Duurloop',ex:[]};delete state.logs[d+'|'+i];bfRecords.push({record_type:'activity',record_date:d,external_id:'fixture-complete',payload:{activityType:{typeKey:'running'},duration:2338,distance:5917,averageHR:156,averageSpeed:2.53}});render()});
 await page.locator('.bf-workout-card[data-completion=garmin]').waitFor();
 assert.equal(await page.locator('.bf-workout-thumb').getAttribute('data-workout-art'),'run');
 assert.equal(await page.locator('.bf-workout-thumb img').count(),1);
 assert.match(await page.locator('.bf-workout-card').innerText(),/Workout voltooid/i);
 assert.match(await page.locator('.bf-workout-card').innerText(),/Goed gedaan/);
 await page.getByRole('button',{name:'Bekijk Garmin-training',exact:true}).click();
 await page.locator('.bf-cardio-completion').waitFor();
 assert.equal(await page.getByLabel('Duur (min)',{exact:true}).count(),0);
 assert.equal(await page.evaluate(()=>!!state.logs[window.__completionFixture.d+'|'+window.__completionFixture.i]),false);
 assert.equal(await page.locator('.ul-card').count(),1);
 await page.evaluate(()=>{const f=window.__completionFixture;state.logs[f.d+'|'+f.i]={date:f.d,day:f.i,name:'Hardlopen / MTB',type:'cardio',activity:'Hardlopen',duration:'20',distance:'3',rpe:'',note:'Concept',pain:'',nextPain:'',ex:[],finished:false};tab='today';render()});
 await page.locator('.bf-workout-card[data-completion=review]').waitFor();
 assert.match(await page.locator('.bf-workout-card').innerText(),/Concept behouden/);
 await page.getByRole('button',{name:'Bekijk Garmin-training',exact:true}).click();
 assert.equal(await page.getByLabel('Duur (min)',{exact:true}).inputValue(),'20');
 await page.evaluate(()=>{const f=window.__completionFixture;state.plan[f.i]=f.plan;state.logs=JSON.parse(f.logs);bfRecords=f.records;delete window.__completionFixture;tab='today';render()});
 assert.equal(requests.length,0);
 console.log('PASS planned cardio completion, read-only Garmin activity, matching restrictions and preserved local draft');


 const pair=await page.evaluate(()=>[JSON.parse(acRequestBody('day')),JSON.parse(acRequestBody('day'))]);
 assert.notEqual(pair[0].request_id,pair[1].request_id);assert.equal(pair[0].plan.length,7);
 assert.equal(importCalls,0,'login, restore and ordinary refresh must not trigger Garmin import');
 const cancelled=await page.evaluate(async()=>{let original=window.confirm,msg=[];window.confirm=m=>{msg.push(m);return msg.length===1};try{await acGenerate();return {msg,status:acMessage}}finally{window.confirm=original}});
 assert.equal(importCalls,1);assert.equal(requests.length,0);assert.equal(cancelled.msg.length,2);assert.match(cancelled.msg[1],/mislukt of onvolledig/);assert.match(cancelled.status,/geannuleerd/);
 const fallback=await page.evaluate(async()=>{let original=window.confirm,msg=[];window.confirm=m=>{msg.push(m);return true};try{await acGenerate();return msg}finally{window.confirm=original}});
 assert.equal(importCalls,1,'avoid repeated Garmin requests during cooldown');assert.equal(requests.length,1);assert.equal(fallback.length,2);assert.match(fallback[1],/kort geleden/);
 freshGarmin=true;
 const fresh=await page.evaluate(async()=>{let original=window.confirm,msg=[];window.confirm=m=>{msg.push(m);return true};try{await acGenerate();return msg}finally{window.confirm=original}});
 assert.equal(importCalls,1);assert.equal(requests.length,2);assert.equal(fresh.length,1);assert.notEqual(requests[0].request_id,requests[1].request_id);
 console.log('PASS manual AI preflight: stale import, cancellation without paid request, explicit fallback, cooldown, fresh data');

 await page.getByRole('button',{name:'Profiel',exact:true}).click();
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 await page.getByRole('button',{name:'Check-in invullen',exact:true}).click();
 const check=page.getByRole('dialog',{name:'Dagelijkse check-in'});
 await check.getByLabel('Energie',{exact:true}).selectOption('2');
 await check.getByLabel('Spierpijn',{exact:true}).selectOption('4');
 await check.getByRole('button',{name:'Lokaal opslaan',exact:true}).click();
 assert.equal(recoveryWrites,0);
 await page.getByRole('button',{name:'Herstelhistorie & klachten',exact:true}).click();
 await page.getByRole('button',{name:'+ Klacht vastleggen',exact:true}).click();
 const complaint=page.getByRole('dialog',{name:'Klachtobservatie'});
 await complaint.getByLabel('Lichaamsregio',{exact:true}).fill('Schouder');
 await complaint.getByLabel('Zijde',{exact:true}).selectOption('rechts');
 await complaint.getByLabel('Pijn in rust (0–10)',{exact:true}).selectOption('0');
 await complaint.getByLabel('Pijn bij beweging (0–10)',{exact:true}).selectOption('3');
 await complaint.getByRole('button',{name:'Lokaal opslaan',exact:true}).click();
 assert.equal(recoveryWrites,0);
 assert.ok(await page.getByText('Rust: 0/10 · Beweging: 3/10',{exact:true}).isVisible());
 const math=await page.evaluate(()=>{let d=localDate(),rows=Array.from({length:8},(_,i)=>({date:dAdd(d,i-7),value:40+i*2}));return {baseline:rcHrvBaseline(rows,d),sparse:rcHrvBaseline(rows.slice(-3),d),sleep:rcSleepTrend(rows,d)}});
 assert.equal(math.baseline.median,46);assert.equal(math.baseline.n,7);assert.equal(math.sparse.median,null);
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Herstelgegevens synchroniseren',exact:true}).click();assert.equal(recoveryWrites,0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Herstelgegevens synchroniseren',exact:true}).click();
 await page.waitForFunction(()=>!rcBusy&&rcRead().filter(r=>r.cloud).length===2);assert.equal(recoveryWrites,1);assert.equal(recoveryRows.length,2);
 await page.reload();await page.waitForFunction(()=>!!bfToken&&!bfBusy);
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 assert.ok(await page.getByRole('button',{name:'Check-in aanvullen',exact:true}).isVisible());
 await page.getByRole('button',{name:'Herstelhistorie & klachten',exact:true}).click();
 await page.getByRole('button',{name:'Herstelhistorie ophalen',exact:true}).click();await page.waitForFunction(()=>!rcBusy);assert.equal(recoveryWrites,1);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Verwijder registratie',exact:true}).last().click();await page.waitForFunction(()=>!rcBusy&&rcRead().length===1);assert.equal(recoveryRows.length,1);
 console.log('PASS recovery check-in, zero vs missing pain, baseline, explicit cloud consent, reload, deletion and no paid AI');
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 await page.getByRole('button',{name:'Gewicht & voeding bekijken',exact:true}).click();
 await page.getByRole('button',{name:'+ Gewicht registreren',exact:true}).click();
 let wd=page.getByRole('dialog',{name:'Gewicht registreren'});await wd.getByLabel('Gemeten gewicht (kg)',{exact:true}).fill('77,5');await wd.getByRole('button',{name:'Lokaal opslaan',exact:true}).click();
 await page.getByRole('button',{name:'+ Voeding registreren',exact:true}).click();
 let fd=page.getByRole('dialog',{name:'Voeding registreren'});await fd.getByLabel('Calorieën (kcal)',{exact:true}).fill('2800');await fd.getByLabel('Eiwit (g)',{exact:true}).fill('150');await fd.getByText('Volledig dagtotaal (beide waarden)',{exact:true}).click();await fd.getByRole('button',{name:'Lokaal opslaan',exact:true}).click();
 await page.getByRole('button',{name:'Nieuwe voedingsfase',exact:true}).click();
 let pd=page.getByRole('dialog',{name:'Voedingsfase registreren'});await pd.getByLabel('Voedingsfase',{exact:true}).selectOption('bulk');await pd.getByRole('button',{name:'Lokaal opslaan',exact:true}).click();
 assert.equal(bodyWrites,0);
 const calc=await page.evaluate(()=>{const d=localDate(),w=boWeightRows(boGet(),[{record_date:d,payload:{weight_kg:78}}],d),week=Array.from({length:21},(_,i)=>({date:dAdd(d,-i),value:77+(i%3)*0.02,source:'Garmin'}));const f=boGet().find(x=>x.event_type==='nutrition');return {dedup:w.length,weight:w.at(-1).value,source:w.at(-1).source,plateau:boWeightStats(week,d).plateau,sparse:boWeightStats(week.slice(0,7),d).plateau,complete:f.payload.complete,n:boNutritionStats(boGet(),d).n,mean:boNutritionStats(boGet(),d).kcal}});
 assert.deepEqual(calc,{dedup:1,weight:78,source:'Garmin',plateau:true,sparse:null,complete:true,n:1,mean:null});
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Voeding en gewicht synchroniseren',exact:true}).click();assert.equal(bodyWrites,0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Voeding en gewicht synchroniseren',exact:true}).click();await page.waitForFunction(()=>!boBusy&&boRead().filter(r=>r.cloud).length===3);assert.equal(bodyWrites,1);assert.equal(bodyRows.length,3);
 await page.getByRole('button',{name:'Voedingshistorie ophalen',exact:true}).click();await page.waitForFunction(()=>!boBusy);assert.equal(bodyWrites,1);
 console.log('PASS body manual weight, nutrition completeness, source dedup, plateau coverage, phase and explicit sync');
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 await page.getByRole('button',{name:'Vraag je coach',exact:true}).click();
 let pc=page.getByRole('dialog',{name:'Persoonlijke coachchat'});
 await pc.getByText('Nog geen vragen opgeslagen.',{exact:true}).waitFor();
 assert.equal(chatCalls,0);assert.equal(requests.length,2);assert.equal(usageReads,1);
 await pc.getByLabel('Jouw vraag',{exact:true}).fill('Hoe beoordeel je mijn training?');
 page.once('dialog',d=>d.dismiss());await pc.getByRole('button',{name:'Vraag aan coach',exact:true}).click();assert.equal(chatCalls,0);
 page.once('dialog',d=>d.accept());await pc.getByRole('button',{name:'Vraag aan coach',exact:true}).click();
 await pc.getByText('Antwoord opgeslagen.',{exact:true}).waitFor();assert.equal(chatCalls,1);assert.equal(requests.length,3);assert.equal(await pc.locator('script').count(),0);
 await pc.getByRole('button',{name:'+ Advies vastleggen',exact:true}).click();
 const md=page.getByRole('dialog',{name:'Advies vastleggen'});await md.getByLabel('Tekst',{exact:true}).fill('Volg progressie van een oefening');page.once('dialog',d=>d.accept());await md.getByRole('button',{name:'Opslaan',exact:true}).click();
 await pc.getByText('Coachgeheugen opgeslagen.',{exact:true}).waitFor();assert.equal(memoryRows.length,1);assert.equal(chatCalls,1);
 await pc.getByRole('button',{name:'Advies opvolgen',exact:true}).click();
 const follow=page.getByRole('dialog',{name:'Advies opvolgen'});await follow.getByLabel('Status',{exact:true}).selectOption('done');await follow.getByLabel('Resultaat / terugkoppeling',{exact:true}).fill('Uitgevoerd');page.once('dialog',d=>d.accept());await follow.getByRole('button',{name:'Opslaan',exact:true}).click();
 await pc.getByText('Terugkoppeling: Uitgevoerd',{exact:true}).waitFor();assert.equal(memoryRows[0].state,'done');assert.equal(chatCalls,1);
 await pc.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.getByRole('button',{name:'Vraag je coach',exact:true}).click();await pc.getByText('Terugkoppeling: Uitgevoerd',{exact:true}).waitFor();assert.equal(chatCalls,1);
 page.once('dialog',d=>d.accept());await pc.getByRole('button',{name:'Wis chatinhoud',exact:true}).click();await pc.getByText('Chatinhoud gewist.',{exact:true}).waitFor();assert.equal(chatRows.length,0);assert.equal(requests.length,3);
 page.once('dialog',d=>d.accept());await pc.getByRole('button',{name:'Verwijder geheugenitem',exact:true}).click();await pc.getByText('Geheugenitem verwijderd.',{exact:true}).waitFor();assert.equal(memoryRows.length,0);
 await pc.getByRole('button',{name:'Sluiten',exact:true}).click();
 console.log('PASS coach chat consent, no automatic paid calls, persistent memory, action follow-up, text safety and chat deletion');
 await page.getByRole('button',{name:'Profiel',exact:true}).click();
 const usageBefore=usageReads;
 await page.getByRole('button',{name:'AI-budget & tokens',exact:true}).click();
 const budgetDialog=page.getByRole('dialog',{name:'AI-budget & tokens'});
 await budgetDialog.getByText('$4.90',{exact:true}).waitFor();
 assert.equal(usageReads,usageBefore+1);assert.equal(requests.length,3);assert.equal(chatCalls,1);
 await budgetDialog.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.getByRole('button',{name:'Vandaag',exact:true}).click();
 console.log('PASS read-only budget UI and no paid AI request');

 await page.evaluate(()=>{const report={id:'fixture-advanced',kind:'day',status:'completed',period_end:'2026-12-06',report:'## Jouw coachadvies\nKern.\n## Training & progressie\nKracht.\n## Conditie & duurvermogen\nVergelijk tempo en hartslag.\n## Jouw acties\n- Loop rustig en registreer hartslag.'};const old=acSections('## Jouw coachadvies\nKern.\n## Training & progressie\nKracht.');if(old.length!==2)throw Error('Legacy parser');window.__pfReport=report;const e=acReportView(report,false);e.id='fixture-advanced-report';app.append(e)});
 const review=page.locator('#fixture-advanced-report');assert.equal(await review.getByText('Conditie & duurvermogen',{exact:true}).count(),1);
 await review.getByRole('button',{name:'Opvolging registreren',exact:true}).click();
 let pf=page.getByRole('dialog',{name:'Advies opvolgen uit rapport'});await pf.getByText('Nog geen opvolging voor dit advies.',{exact:true}).waitFor();
 await pf.getByLabel('Status',{exact:true}).selectOption('adapted');
 await pf.getByLabel('Resultaat / terugkoppeling',{exact:true}).fill('Kortere duur gekozen');
 page.once('dialog',d=>d.dismiss());await pf.getByRole('button',{name:'Opslaan in coachgeheugen',exact:true}).click();assert.equal(memoryRows.length,0);
 page.once('dialog',d=>d.accept());await pf.getByRole('button',{name:'Opslaan in coachgeheugen',exact:true}).click();
 await pf.getByText('Adviesopvolging opgeslagen. Geen AI-aanvraag uitgevoerd.',{exact:true}).waitFor();
 assert.equal(memoryRows.length,1);assert.equal(memoryRows[0].state,'done');assert.equal(memoryRows[0].outcome,'Aangepast uitgevoerd: Kortere duur gekozen');assert.equal(requests.length,3);
 await pf.getByRole('button',{name:'Sluiten',exact:true}).click();
 await review.getByRole('button',{name:'Opvolging registreren',exact:true}).click();pf=page.getByRole('dialog',{name:'Advies opvolgen uit rapport'});
 await pf.getByText('Eerder opgeslagen opvolging geladen.',{exact:true}).waitFor();assert.equal(await pf.getByLabel('Status',{exact:true}).inputValue(),'adapted');
 await pf.getByLabel('Status',{exact:true}).selectOption('dismissed');await pf.getByLabel('Resultaat / terugkoppeling',{exact:true}).fill('Nieuwe keuze');
 page.once('dialog',d=>d.accept());await pf.getByRole('button',{name:'Opslaan in coachgeheugen',exact:true}).click();
 await pf.getByText('Adviesopvolging opgeslagen. Geen AI-aanvraag uitgevoerd.',{exact:true}).waitFor();assert.equal(memoryRows.length,1);assert.equal(memoryRows[0].state,'dismissed');assert.equal(requests.length,3);
 await pf.getByRole('button',{name:'Sluiten',exact:true}).click();
 await page.evaluate(()=>{document.getElementById('fixture-advanced-report')?.remove();delete window.__pfReport});memoryRows=[];
 console.log('PASS cardio report section, explicit follow-up, adapted status, stable record, no paid AI and legacy reports');
 await page.evaluate(()=>{const report={id:'fixture-evidence',kind:'day',status:'completed',period_end:'2026-12-06',report:'## Jouw coachadvies\nMeer sets [E01].\n## Jouw acties\n- Registreer je sets.\n## Wetenschappelijke bronnen\n- [E01] ACSM 2026 · krachttraining — https://pubmed.ncbi.nlm.nih.gov/41843416/\n- [E01] ACSM 2026 · krachttraining — https://evil.invalid/\n- [E03] INTERLIVE 2022 · VO₂ max wearables — https://pubmed.ncbi.nlm.nih.gov/35072942/'};const root=acReportView(report,false);root.id='fixture-evidence-report';app.append(root);const chat=bfEvidenceChatBody('Antwoord [E01].\n## Wetenschappelijke bronnen\n- [E01] ACSM 2026 · krachttraining — https://pubmed.ncbi.nlm.nih.gov/41843416/');chat.id='fixture-evidence-chat';app.append(chat)});
 const ev=page.locator('#fixture-evidence-report');
 assert.equal(await ev.getByText('Wetenschappelijke bronnen',{exact:true}).count(),0);
 assert.equal(await ev.locator('a').count(),0);assert.doesNotMatch(await ev.innerText(),/\[E\d+\]|evil\.invalid|pubmed/);
 assert.equal(await page.locator('#fixture-evidence-chat a').count(),0);assert.doesNotMatch(await page.locator('#fixture-evidence-chat').innerText(),/\[E\d+\]|Wetenschappelijke bronnen/);
 await page.evaluate(()=>{const report={id:'fixture-human',kind:'day',status:'completed',period_end:'2026-12-14',report:'**Garmin-gegevens:** Geen record.\n\n## Jouw coachadvies\nJe hebt rust nodig. **Hoe voel je je?** [E01]\n## Gezondheid & herstel\nHerstel eerst.\n## Jouw acties\n1. Rust vandaag.\n2. Kijk morgen opnieuw.\n## Wetenschappelijke bronnen\n- [E01] Test'};const root=acReportView(report,false);root.id='fixture-human-report';app.append(root)});
 const human=page.locator('#fixture-human-report');assert.equal(await human.locator('.ac-lead-box strong').innerText(),'Hoe voel je je?');assert.equal(await human.locator('ol li').count(),2);assert.match(await human.innerText(),/Garmin-gegevens: Geen record/);assert.doesNotMatch(await human.innerText(),/##|\*\*|\[E01\]|Wetenschappelijke bronnen/);
 await page.evaluate(()=>document.getElementById('fixture-human-report')?.remove());
 await page.evaluate(()=>{document.getElementById('fixture-evidence-report')?.remove();document.getElementById('fixture-evidence-chat')?.remove()});
 assert.equal(requests.length,3);console.log('PASS hidden evidence, preserved warning, formatted headings/bold/list and chat');


 await page.getByRole('button',{name:'Profiel',exact:true}).click();
 smartFixture={ok:true,mode:'smart',results:[{kind:'activity',ok:true,count:1}],tokenSource:'cache'};
 await page.getByRole('button',{name:'Garmin nu synchroniseren',exact:true}).click();
 await page.getByText('Garmin-synchronisatie geslaagd. Nieuwe metingen zijn verwerkt voor zover Garmin ze beschikbaar heeft.',{exact:true}).waitFor();
 assert.equal(importCalls,2);assert.equal(requests.length,3);assert.equal(await page.evaluate(()=>bfLoaded),true);
 smartFixture={ok:false,errorKind:'sync_cooldown',retryAt:new Date(Date.now()+480000).toISOString()};
 await page.getByRole('button',{name:'Garmin nu synchroniseren',exact:true}).click();
 await page.getByText(/Garmin is kort geleden gesynchroniseerd of een synchronisatie loopt nog/).waitFor();
 assert.equal(importCalls,3);assert.equal(requests.length,3);assert.equal(await page.evaluate(()=>bfLoaded),true);
 console.log('PASS Smart Sync manual import, cooldown message, no AI requests and retained cloud data');
 // Central sync: explicit opt-in, first upload, four independent sources, retries and no paid calls.
 await page.evaluate(()=>{
  const d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7;
  state.logs[d+'|'+i]={date:d,day:i,name:'Central fixture',type:'strength',finished:true,finishedAt:new Date().toISOString(),pain:0,nextPain:'',note:'',ex:[{id:'bench',name:'Bench',rows:[{kg:'80',reps:'8',rir:'2',done:true}]}]};
  rcWrite(rcScope(),[...rcRead(),rcClean({event_id:crypto.randomUUID(),record_date:d,recorded_at:new Date().toISOString(),event_type:'complaint',payload:{region:'Schouder',side:'rechts',rest_pain:0,movement_pain:0},cloud:false})]);
  boWrite(rcScope(),[...boRead(),boClean({event_id:crypto.randomUUID(),record_date:d,recorded_at:new Date().toISOString(),event_type:'weight',payload:{weight_kg:80},cloud:false})]);
  save();render();
 });
 const beforeCentral={workoutWrites,recoveryWrites,bodyWrites,planWrites};
 await page.evaluate(async()=>{let old=window.confirm;window.confirm=()=>false;try{await csEnable()}finally{window.confirm=old}});
 assert.equal(await page.evaluate(()=>csEnabled()),false);assert.equal(workoutWrites,beforeCentral.workoutWrites);
 await page.evaluate(async()=>{let old=window.confirm;window.confirm=()=>true;try{await csEnable()}finally{window.confirm=old}});
 const central=await page.evaluate(()=>({enabled:csEnabled(),state:csState,workouts:bcCloudCount,unsynced:bcStats?.unsynced,pending:csPending()}));
 assert.equal(central.enabled,true);assert.ok(Object.values(central.state).every(x=>x.ok),JSON.stringify(central.state));assert.equal(central.unsynced,0);
 assert.equal(central.pending.recovery,0);assert.equal(central.pending.body,0);
 assert.equal(workoutWrites,beforeCentral.workoutWrites+1);assert.equal(recoveryWrites,beforeCentral.recoveryWrites+1);assert.equal(bodyWrites,beforeCentral.bodyWrites+1);assert.equal(planWrites,beforeCentral.planWrites);
 assert.equal(workoutRows.find(x=>x.payload.name==='Central fixture').payload.pain,0);
 await page.evaluate(()=>csRun());assert.equal(workoutWrites,beforeCentral.workoutWrites+1,'idempotent workout check');
 assert.equal(recoveryWrites,beforeCentral.recoveryWrites+1);assert.equal(bodyWrites,beforeCentral.bodyWrites+1);
 failWorkoutUpload=true;
 await page.evaluate(()=>{const w=Object.values(state.logs).find(x=>x.name==='Central fixture');w.note='new local edit';save()});
 const failed=await page.evaluate(()=>csRun());assert.equal(failed.workouts.ok,false);assert.equal(failed.recovery.ok,true);assert.equal(failed.body.ok,true);
 assert.equal(await page.evaluate(()=>Object.values(state.logs).find(x=>x.name==='Central fixture').note),'new local edit');
 failWorkoutUpload=false;
 const recovered=await page.evaluate(()=>csRun());assert.equal(recovered.workouts.ok,true);assert.equal(workoutRows.find(x=>x.payload.name==='Central fixture').payload.note,'new local edit');
 await page.evaluate(async()=>{const old=window.confirm;window.confirm=()=>true;try{await csDisable()}finally{window.confirm=old}});
 assert.equal(await page.evaluate(()=>csEnabled()),false);assert.equal(await page.evaluate(()=>bcSettings().enabled),false);assert.equal(await page.evaluate(()=>psPrefs().enabled),false);
 assert.equal(requests.length,3);assert.equal(importCalls,3);
 console.log('PASS central opt-in, four-source confirmation, explicit zero, idempotency, partial error recovery, retained local edit and disable');

 await page.getByRole('button',{name:'Uitloggen',exact:true}).click();
 await page.waitForFunction(()=>!bfToken);
 assert.equal(await page.evaluate(()=>rcRead().length),0,'logged-out scope must not expose account recovery entries');assert.equal(await page.evaluate(()=>boRead().length),0,'logged-out scope must not expose body entries');
 await page.waitForFunction(()=>!bfToken&&!localStorage.getItem(bfRememberKey));
 await page.reload();await page.waitForFunction(()=>!bfBusy);
 assert.equal(await page.evaluate(()=>bfToken),null);
 assert.equal(refreshCount,2);
 assert.equal(requests.length,3,'Only explicitly confirmed reports and chat should start paid requests');
 assert.deepEqual(errors,[]);
 console.log('PASS trusted device restore, rotation, logout, weight display and unique manual requests');
 await ctx.close();
 }

 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
