/* Central account-data initialization. No paid AI calls and no changes to upload consent. */
const bfInitSources=[['garmin','Garmin · sport, herstel en gewicht'],['workouts','Cloudworkouts'],['goals','Doelen en doelhistorie'],['coach','AI-rapporten en instellingen'],['plan','Trainingsschema en oefeningenbibliotheek']];
let bfInitRun=null,bfInitAt=0,bfInitState={};
function bfInitReset(){psReset();bfInitRun=null;bfInitAt=0;bfInitState={}}
function bfInitCurrent(gen,owner){return gen===bfGeneration&&owner===bcOwner&&!!bfToken}
function bfInitRender(){if(tab==='history'&&bfPage==='goals'&&bgLoaded&&document.activeElement?.matches?.('input,textarea,select'))return;bfRerender()}
async function bfInitialize(gen=bfGeneration,manual=false,failedOnly=false){
 if(!bfToken||!bcOwner||gen!==bfGeneration)return false;
 if(bfInitRun?.gen===gen)return bfInitRun.promise;
 const owner=bcOwner,run={gen,owner,promise:null};bfInitRun=run;bfInitAt=Date.now();
 const jobs={
  garmin:async()=>{await bfRead(bfToken,gen);return bfInitCurrent(gen,owner)},
  workouts:async()=>{if(bcRunning)return false;return await bcSync(manual,false,!bcSettings().enabled)},
  goals:()=>bgLoad(),
  coach:()=>acLoad(false),plan:()=>psSync()
 };
 const errors={garmin:()=>bfMessage,workouts:()=>bcStatus,goals:()=>bgError,coach:()=>[acError,acSettingsError].filter(Boolean).join(' · '),plan:()=>psError};
 const selected=bfInitSources.filter(([k])=>!failedOnly||bfInitState[k]?.status!=='ok');
 for(let [k] of selected)bfInitState[k]={status:'loading',at:bfInitState[k]?.at||null};
 run.promise=(async()=>{
  await Promise.allSettled(selected.map(async([k])=>{
   try{
    if(!bfInitCurrent(gen,owner))return;
    if(await jobs[k]()!==true)throw Error(errors[k]()||'Niet volledig geladen. Probeer opnieuw.');
    if(bfInitCurrent(gen,owner))bfInitState[k]={status:'ok',at:new Date().toISOString()};
   }catch(e){if(bfInitCurrent(gen,owner))bfInitState[k]={status:'error',at:bfInitState[k]?.at||null,error:String(e.message||'Gegevens niet geladen').slice(0,250)}}
   finally{if(bfInitCurrent(gen,owner))bfInitRender()}
  }));
  if(!bfInitCurrent(gen,owner))return false;
  return bfInitSources.every(([k])=>bfInitState[k]?.status==='ok')
 })();
 try{return await run.promise}finally{if(bfInitRun===run){bfInitRun=null;if(bfInitCurrent(gen,owner))bfInitRender()}}
}
function bfInitResume(){
 if(document.hidden||!bfToken||!bcOwner||bfBusy||bfInitRun||!bfInitAt||acBusy||bgBusy||bcRunning||['train','edit','library','data'].includes(tab)||(tab==='history'&&bfPage==='goals'))return;
 const failed=bfInitSources.some(([k])=>bfInitState[k]?.status==='error');
 if(Date.now()-bfInitAt<(failed?30000:300000))return;
 bfRefresh();
}
/* Existing screen-specific loaders now share one entry point. */
p8LoadToday=function(){};
p8RefreshVisible=bfInitResume;
bcRefreshIfVisible=bfInitResume;
window.addEventListener('online',bfInitResume);
function bfInitCard(){
 let c=dCard('Gegevensstatus','Na inloggen laden alle bestaande koppelingen automatisch. Er worden hierbij geen betaalde AI-analyses gestart.');
 if(!bfToken){c.append(el('small','Log in om je privégegevens te laden.'));return c}
 for(let [k,label] of bfInitSources){
  let x=bfInitState[k],word=x?.status==='ok'?'Geladen':x?.status==='loading'?'Laden…':x?.status==='error'?'Niet volledig':'Nog niet geladen';
  let line=el('div',undefined,'d-insight');line.append(el('strong',label),el('small',word+(x?.at?' · '+new Date(x.at).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}):'')));if(x?.error)line.append(el('small',x.error));c.append(line)
 }
 let newest=bfRecords.map(r=>r.synced_at).filter(Boolean).sort().at(-1);
 const imported=newest?Date.parse(newest):NaN;
 c.append(el('small',Number.isFinite(imported)?'Garmin: laatste serverimport '+new Date(imported).toLocaleString('nl-NL')+'. Meetmomenten kunnen ouder zijn.':'Garmin: geen serverimport zichtbaar.'));
 if(bfLoaded&&(!Number.isFinite(imported)||Date.now()-imported>3*3600000||imported>Date.now()+300000)){
  let warning=el('p','Garmin-import mogelijk verouderd. Laden uit de cloud betekent niet dat Garmin nieuwe metingen heeft aangeleverd.','empty');warning.setAttribute('role','status');c.append(warning)
 }
 c.append(el('small','Schemasynchronisatie heeft een eigen status onder Profiel. Automatische workoutupload: '+(bcSettings().enabled?'aan':'uit')+'.'));
 let refresh=btn(bfBusy||bfInitRun?'Gegevens laden…':'Alle gegevens vernieuwen',bfRefresh,'full');refresh.disabled=bfBusy||!!bfInitRun;c.append(refresh);return c
}
