/* Account-scoped foreground synchronization coordinator.
 * No new data endpoints, automatic AI requests, or Garmin authentication attempts.
 * Local records themselves are the durable outbox. Consent is explicit. */
const csKey='benfitness-central-sync-v1';
let csFlight=null,csTimer=null,csState={},csFailures=0,csDirty=false,csEpoch=-1;
function csPrefs(){
 try{const x=JSON.parse(localStorage.getItem(csKey)||'{}');return bcOwner&&x&&typeof x==='object'&&!Array.isArray(x)?x[bcOwner]||{}:{}}catch{return {}}
}
function csWrite(p){
 try{if(!bcOwner)return false;const x=JSON.parse(localStorage.getItem(csKey)||'{}');if(!x||typeof x!=='object'||Array.isArray(x))return false;x[bcOwner]=p;localStorage.setItem(csKey,JSON.stringify(x));return true}catch{return false}
}
function csEnabled(){return csPrefs().enabled===true}
function csCurrent(gen,owner){return gen===bfGeneration&&owner===bcOwner&&!!bfToken}
function csReset(){clearTimeout(csTimer);csTimer=null;csFlight=null;csState={};csFailures=0;csDirty=false;csEpoch=bfGeneration}
function csRender(){if(tab==='profile'||tab==='today'||(tab==='history'&&bfPage==='coach'))bfRerender()}
function csEventMerge(remote,local,clean,canonical=bcCanonical){
 const map=new Map(remote.map(r=>[r.event_id,r]));
 const pending=[];
 for(const raw of local){
  const r=clean(raw),other=map.get(r.event_id);
  if(!other){if(!r.cloud)pending.push(r);continue}
  if(!r.cloud){
   const {cloud:a,...x}=r,{cloud:b,...y}=other;
   if(canonical(x)!==canonical(y))throw Error('Een lokale registratie wijkt af van dezelfde cloudregistratie. Beide blijven behouden; exporteer je lokale back-up en controleer het conflict.');
  }
 }
 return [...remote,...pending];
}
function csPending(){
 let recovery=null,body=null,guestRecovery=null,guestBody=null,workouts=null;
 try{recovery=rcRead().filter(x=>!x.cloud).length;guestRecovery=rcScope()==='local'?0:rcRead('local').length}catch{}
 try{body=boRead().filter(x=>!x.cloud).length;guestBody=rcScope()==='local'?0:boRead('local').length}catch{}
 try{workouts=bcWorkouts().length}catch{}
 return {recovery,body,guestRecovery,guestBody,workouts};
}
function csResult(ok,status,detail){return {ok,status,detail:String(detail||'').slice(0,280),at:new Date().toISOString()}}
function csSchedule(delay=4000){
 if(!csEnabled()||!bfToken||!bcOwner||!storageOK)return;
 csDirty=true;clearTimeout(csTimer);
 if(document.hidden||navigator.onLine===false)return;
 csTimer=setTimeout(()=>{if(csFlight){csSchedule(5000);return}csRun().catch(()=>{})},delay);
}
async function csRun(){
 if(!bfToken||!bcOwner||!storageOK)return {};
 const gen=bfGeneration,owner=bcOwner;
 if(csEpoch!==gen)csReset();
 if(csFlight)return csFlight.promise;
 const current=()=>csCurrent(gen,owner),run={gen,owner,promise:null};
 csFlight=run;clearTimeout(csTimer);csDirty=false;
 run.promise=(async()=>{
  const results={};
  const job=async(k,fn)=>{
   if(!current())return;
   csState[k]={status:'loading',detail:'Synchroniseren…',at:csState[k]?.at};csRender();
   try{results[k]=await fn()}catch(e){results[k]=csResult(false,'error',e?.message||'Synchronisatie mislukt.')}
   if(current()){csState[k]=results[k];csRender()}
  };
  if(navigator.onLine===false){for(const k of ['workouts','plan','recovery','body'])csState[k]=results[k]=csResult(false,'offline','Lokaal behouden; opnieuw proberen zodra je online bent.');return results}
  await job('workouts',async()=>{
   if(bcRunning)return csResult(false,'busy','Een workoutcontrole loopt al.');
   const ok=await bcSync(false,false,!bcSettings().enabled);
   if(!ok)return csResult(false,'error',bcStatus);
   if(bcConflicts.length)return csResult(false,'conflict',bcConflicts.length+' afwijkende workoutversie(s); lokale gegevens behouden.');
   if(!bcSettings().enabled&&bcStats?.unsynced!==0)return csResult(false,'local','Automatische workoutupload staat uit; '+(bcStats?.unsynced??'onbekend aantal')+' workout(s) niet bevestigd.');
   if(bcStats?.unsynced!==0)return csResult(false,'pending',(bcStats?.unsynced??'Onbekend aantal')+' workout(s) nog niet bevestigd.');
   return csResult(true,'ok',bcCloudCount+' cloudworkouts · '+(bcStats?.saved||0)+' geüpload.'+(bcSettings().enabled?'':' Automatische workoutupload staat uit.'));
  });
  await job('plan',async()=>{
   if(psBusy)return csResult(false,'busy','Een schemacontrole loopt al.');
   const enabled=csEnabled(),ok=await psSync(null,enabled&&csPrefs().allowSeed===true);
   if(!ok)return csResult(false,psKnown&&/Kies|kies|verschillen|nieuwere versie/.test(psError)?'conflict':'error',psError||'Schema niet bevestigd.');
   if(!psPrefs().enabled)return csResult(true,'ok','Schema komt overeen; automatische upload staat uit.');
   return csResult(true,'ok','Cloudversie '+(psRemote?.revision??'onbekend')+'.');
  });
  await job('recovery',async()=>{
   if(rcBusy)return csResult(false,'busy','Een herstelcontrole loopt al.');
   const upload=csEnabled(),ok=await rcSync(upload,upload);
   if(!ok)return csResult(false,'error',rcMessage||'Herstelgegevens niet bevestigd.');
   const n=rcRead().filter(x=>!x.cloud).length;
   return csResult(n===0, n?'local':'ok',rcRead().length-n+' cloudregistraties · '+n+' alleen lokaal.');
  });
  await job('body',async()=>{
   if(boBusy)return csResult(false,'busy','Een voedingscontrole loopt al.');
   const upload=csEnabled(),ok=await boSync(upload,upload);
   if(!ok)return csResult(false,'error',boMessage||'Voeding/gewicht niet bevestigd.');
   const n=boRead().filter(x=>!x.cloud).length;
   return csResult(n===0,n?'local':'ok',boRead().length-n+' cloudregistraties · '+n+' alleen lokaal.');
  });
  return results;
 })();
 try{return await run.promise}finally{
  if(csFlight===run){csFlight=null;if(current()){
   const retry=Object.values(csState).some(x=>['error','busy','pending','offline'].includes(x.status));
   if(!retry)csFailures=0;
   if(csEnabled()){
    if(csDirty)csSchedule();
    else if(retry&&csFailures<3)csSchedule([30000,120000,300000][csFailures++]);
   }
   csRender();
  }}
 }
}
async function csEnable(){
 if(!bfToken||!bcOwner||csFlight||bfInitRun||!storageOK)return;
 if(!confirm('Automatische privé-cloudsync inschakelen op dit apparaat? Afgeronde workouts inclusief notities en pijnscores, herstel- en klachtregistraties, voeding, gewicht en het huidige schema worden opgeslagen in je eigen Supabase-account. Bestaande en toekomstige registraties kunnen door je AI-coach worden gebruikt. Als er nog geen cloudschema is, wordt jouw lokale schema de eerste versie. Bij verschillende versies wordt niets automatisch overschreven. Er wordt geen betaalde analyse gestart.'))return;
 const prev=bcSettings();
 if(!bcUpdate(x=>({...x,enabled:true})))return alert('Syncvoorkeur niet opgeslagen. Lokale gegevens zijn behouden.');
 if(!csWrite({enabled:true,allowSeed:true})){bcUpdate(()=>prev);return alert('Syncvoorkeur niet opgeslagen. Lokale gegevens zijn behouden.')}
 clearTimeout(bcTimer);clearTimeout(psTimer);csFailures=0;await csRefresh();
}
async function csDisable(){
 if(csFlight||bfInitRun||bcRunning||psBusy||rcBusy||boBusy)return;
 if(!confirm('Automatische upload voor workouts, schema, herstel en voeding op dit apparaat uitzetten? Bestaande cloudgegevens blijven bewaard.'))return;
 if(!csWrite({enabled:false,allowSeed:false}))return alert('Voorkeur niet opgeslagen.');
 if(!bcUpdate(x=>({...x,enabled:false}))||!psWrite({...psPrefs(),enabled:false}))alert('Niet alle voorkeuren konden worden opgeslagen. Controleer de afzonderlijke instellingen.');
 clearTimeout(csTimer);clearTimeout(bcTimer);clearTimeout(psTimer);csState={};csRender();
}
async function csRefresh(){
 if(!bfToken||!bcOwner||csFlight||bfInitRun||bfBusy)return;
 const gen=bfGeneration,owner=bcOwner;
 csFailures=0;
 await bfRefresh();if(!csCurrent(gen,owner))return;
 if(!csEnabled())await csRun();
}
async function csPreflight(gen){
 const owner=bcOwner;if(!csCurrent(gen,owner))return {cancelled:true};
 const results=await csRun();if(!csCurrent(gen,owner))return {cancelled:true};
 const bad=Object.entries(results).filter(([,v])=>!v.ok);
 const p=csPending(),reasons=[];
 if(bad.length)reasons.push(bad.map(([k,v])=>({workouts:'Trainingen',plan:'Schema',recovery:'Herstel',body:'Voeding/gewicht'})[k]+': '+v.detail).join('; '));
 if(p.guestRecovery||p.guestBody)reasons.push('Er zijn registraties van vóór het inloggen die niet aan dit account gekoppeld zijn.');
 if(Object.keys(results).length!==4)reasons.push('Niet alle lokale gegevens konden worden gecontroleerd.');
 return reasons.length?{ok:false,reason:reasons.join(' ').slice(0,800)}:{ok:true}
}
function csCard(){
 const c=dCard('BenFitness Smart Sync','Eén plek voor Garmin, trainingen, schema, herstel, voeding en doelen. Laden is niet hetzelfde als uploaden. Geen betaalde analyses bij synchroniseren.');
 if(!bfToken){c.append(el('small','Log in op het apparaat met je originele trainingshistorie.'));return c}
 const p=csPending(),enabled=csEnabled(),busy=!!csFlight||!!bfInitRun||bfBusy;
 c.append(el('strong',enabled?'Automatische synchronisatie actief':'Centrale automatische upload uit'));
 const addLine=(label,status,detail)=>{const line=el('div',undefined,'d-insight');line.append(el('strong',label),el('small',status));if(detail)line.append(el('small',detail));c.append(line)};
 const fresh=bfLoaded&&bfGarminImportFresh();
 const latest=bfRecords.map(r=>r.synced_at).filter(Boolean).sort().at(-1);
 addLine('Garmin',fresh?'Recent ingelezen':bfLoaded?'Mogelijk verouderd':'Nog niet geladen',latest?'Laatste zichtbare import: '+new Date(latest).toLocaleString('nl-NL'):'Geen import zichtbaar.');
 for(const [k,label] of [['workouts','Trainingshistorie'],['plan','Trainingsschema'],['recovery','Klachten & herstel'],['body','Voeding & gewicht']]){
  const r=csState[k],word=({ok:'Bevestigd',loading:'Bezig…',error:'Niet volledig',busy:'Bezig',conflict:'Keuze nodig',pending:'Nog niet geüpload',offline:'Offline',local:'Niet volledig in cloud'})[r?.status]||'Nog niet centraal gecontroleerd';
  const fallback=k==='workouts'?(p.workouts??'Onbekend')+' uploadbare workouts · '+(bcCloudCount??'onbekend')+' in cloud':k==='recovery'?(p.recovery??'Onbekend')+' alleen lokaal':k==='body'?(p.body??'Onbekend')+' alleen lokaal':psRemote?'Cloudversie '+psRemote.revision:'Geen bevestigde cloudversie';
  addLine(label,csDirty&&r?.status==='ok'?'Opnieuw controleren':word,(r?.detail||fallback)+(r?.at?' · '+new Date(r.at).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}):''));
 }
 addLine('Doelen',bfInitState.goals?.status==='ok'?'Cloud geladen':'Nog niet bevestigd','Doelwijzigingen worden opgeslagen via Mijn doelen.');
 if(p.guestRecovery||p.guestBody)c.append(el('p','Registraties van vóór het inloggen ('+(p.guestRecovery||0)+' herstel, '+(p.guestBody||0)+' voeding) blijven apart lokaal. Ze worden niet zonder jouw keuze aan dit account toegevoegd.','empty'));
 if(navigator.onLine===false)c.append(el('p','Offline. Je lokale gegevens blijven behouden.','empty'));
 const primary=btn(busy?'Synchroniseren…':enabled?'Alles synchroniseren':'Cloudsync inschakelen',enabled?csRefresh:csEnable,'primary full');primary.disabled=busy;c.append(primary);
 if(!enabled){const read=btn('Gegevens controleren met huidige instellingen',csRefresh,'full');read.disabled=busy;c.append(read)}
 else{const stop=btn('Automatische upload uitzetten',csDisable,'full');stop.disabled=busy||bcRunning||psBusy||rcBusy||boBusy;c.append(stop)}
 const details=el('details');details.append(el('summary','Afzonderlijke instellingen & conflicten'),bcCloudCard(),psCard());c.append(details);
 c.append(el('small','Automatisch wanneer deze app geopend is, na opslaan en bij herstel van de verbinding. iOS kan de app op de achtergrond stilzetten. Maak een back-up voordat je browsergegevens wist.'));
 return c;
}
/* Existing individual upload preferences remain valid if central sync is disabled. */
const csOldSchedule=bcSchedule,csOldPlanSchedule=psSchedule;
bcSchedule=function(){if(csEnabled()){clearTimeout(bcTimer);csSchedule()}else csOldSchedule()};
psSchedule=function(){if(csEnabled()){clearTimeout(psTimer);csSchedule()}else csOldPlanSchedule()};
const csOldReset=bfInitReset;
bfInitReset=function(){csReset();csOldReset()};
const csOldPreflight=bfCoachPreflight;
bfCoachPreflight=async function(gen){
 const local=await csPreflight(gen);if(local.cancelled)return local;
 const garmin=await csOldPreflight(gen);if(garmin.cancelled)return garmin;
 return local.ok&&garmin.ok?{ok:true}:{ok:false,reason:[local.ok?'':local.reason,garmin.ok?'':garmin.reason].filter(Boolean).join(' ')};
};
function csResume(){
 if(!document.hidden&&csEnabled()&&bfToken&&bcOwner&&(csDirty||!Object.keys(csState).length))csSchedule(1000)
}
window.addEventListener('online',csResume);
document.addEventListener('visibilitychange',csResume);
window.addEventListener('focus',csResume);
