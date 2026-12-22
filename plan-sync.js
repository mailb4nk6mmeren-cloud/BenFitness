/* Versioned plan/library sync. No workout history or credentials in plan payload. */
const psKey='benfitness-plan-sync-v1';
let psBusy=false,psRemote=null,psKnown=false,psError='',psTimer=null,psGeneration=-1,psPending=false;
function psReset(){clearTimeout(psTimer);psBusy=false;psRemote=null;psKnown=false;psError='';psPending=false;psGeneration=bfGeneration}
function psObject(v){return v&&typeof v==='object'&&!Array.isArray(v)}
function psValidate(p){
 if(!psObject(p)||!Array.isArray(p.plan)||p.plan.length!==7||!['exerciseLibrary','muscleGroups','exerciseModes'].every(k=>psObject(p[k])))throw Error('Ongeldig schema of bibliotheek.');
 for(let d of p.plan){if(!psObject(d)||typeof d.name!=='string'||!['strength','cardio','rest'].includes(d.type)||!Array.isArray(d.ex)||d.ex.length>150||d.ex.some(e=>!psObject(e)||typeof e.name!=='string'||typeof e.id!=='string'))throw Error('Ongeldige trainingsdag.')}
 for(let [k,e] of Object.entries(p.exerciseLibrary)){if(!psObject(e)||typeof e.name!=='string'||typeof e.id!=='string')throw Error('Ongeldige bibliotheek.')}
 if(Object.values(p.muscleGroups).some(v=>typeof v!=='string')||Object.values(p.exerciseModes).some(v=>!['load','body','assist','time'].includes(v)))throw Error('Ongeldige oefenindeling.');
 const raw=JSON.stringify(p);if(new TextEncoder().encode(raw).length>175000)throw Error('Schema te groot voor veilige synchronisatie.');
 if(/"(?:__proto__|constructor|prototype)"\s*:/.test(raw))throw Error('Ongeldige gegevenssleutel.');
 return JSON.parse(raw)
}
function psSnapshot(s=state){return psValidate({plan:s.plan,exerciseLibrary:s.exerciseLibrary||{},muscleGroups:s.muscleGroups||{},exerciseModes:s.exerciseModes||{}})}
function psPrefs(){try{let x=JSON.parse(localStorage.getItem(psKey)||'{}');return bcOwner&&psObject(x[bcOwner])?x[bcOwner]:{}}catch{return {}}}
function psWrite(p){try{let all=JSON.parse(localStorage.getItem(psKey)||'{}');if(!psObject(all))return false;all[bcOwner]=p;localStorage.setItem(psKey,JSON.stringify(all));return true}catch{return false}}
function psMark(p,rev,backup){let old=psPrefs();if(!psWrite({enabled:true,revision:rev,base:bcCanonical(p),backup:backup??old.backup??null}))throw Error('Lokale syncstatus niet opgeslagen. Je schema blijft behouden.')}
function psDecision(local,remote,prefs){let l=bcCanonical(local),r=remote?bcCanonical(remote.payload):null;if(!remote)return prefs.enabled?'missing':'seed';if(l===r)return 'same';if(!prefs.enabled||typeof prefs.base!=='string')return 'choose';if(l===prefs.base)return 'pull';if(r===prefs.base&&remote.revision===prefs.revision)return 'push';return 'choose'}
function psCurrent(gen,owner){return gen===bfGeneration&&owner===bcOwner&&!!bfToken}
function psRender(){if(!['train','edit','library','data'].includes(tab)&&!(tab==='history'&&bfPage==='goals'))bfRerender()}
async function psRead(){let r=await fetch(bfURL+'/rest/v1/benfitness_plan_versions?select=revision,created_at,payload&order=revision.desc&limit=1',{headers:bfHeaders(bfToken),cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Schema ophalen mislukt (HTTP '+r.status+').');let a=await r.json();if(!Array.isArray(a)||a.length>1)throw Error('Ongeldig schema-antwoord.');if(!a.length)return null;let x=a[0];if(!Number.isSafeInteger(x.revision)||x.revision<1)throw Error('Ongeldige schemaversie.');return {...x,payload:psValidate(x.payload)}}
function psApply(p,rev){
 let backup=psSnapshot(),disk=JSON.parse(localStorage.getItem(key)||'null');
 if(disk&&bcCanonical(disk)!==bcCanonical(state))throw Error('Schema is in een ander venster gewijzigd. Heropen de app voordat je verdergaat.');
 // Preserve full existing local state, including active and historical workouts.
 let next={...state,...psValidate(p)};
 if(!psWrite({...psPrefs(),backup:{at:new Date().toISOString(),payload:backup}}))throw Error('Geen lokale herstelkopie mogelijk. Schema niet vervangen.');
 localStorage.setItem(key,JSON.stringify(next));state=next;psMark(p,rev);storageOK=true;
}
async function psPush(p,expected,gen,owner){
 let r=await fetch(bfURL+'/rest/v1/rpc/benfitness_save_plan',{method:'POST',headers:bfHeaders(bfToken),body:JSON.stringify({p_expected:expected,p_payload:p}),cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Schema opslaan mislukt (HTTP '+r.status+').');let x=await r.json();if(!psCurrent(gen,owner))return false;
 if(x.status==='conflict'){psRemote=await psRead();if(!psCurrent(gen,owner))return false;throw Error('Een ander apparaat heeft een nieuwere versie. Kies welke versie je wilt behouden.')}
 if(!['saved','same'].includes(x.status)||!Number.isSafeInteger(x.revision)||x.revision<1)throw Error('Onverwacht sync-antwoord.');
 psRemote={revision:x.revision,payload:p,created_at:new Date().toISOString()};psMark(p,x.revision);return true
}
async function psSync(choice=null,allowInitialSeed=false){
 if(!bfToken||!bcOwner||!storageOK)return false;if(psGeneration!==bfGeneration)psReset();if(psBusy){psPending=true;return false}
 let gen=bfGeneration,owner=bcOwner;psBusy=true;psError='';psRender();
 try{
  if(!await bcToken()||!psCurrent(gen,owner))return false;
  let previous=psRemote,remote=await psRead();if(!psCurrent(gen,owner))return false;
  psRemote=remote;psKnown=true;
  let local=psSnapshot(),prefs=psPrefs(),decision=psDecision(local,remote,prefs);let disk=JSON.parse(localStorage.getItem(key)||'null');if(disk&&bcCanonical(psSnapshot(disk))!==bcCanonical(local))throw Error('Schema is in een ander venster gewijzigd. Heropen de app.');
  if(choice==='local'||choice==='cloud'){
   if((previous?.revision??0)!==(remote?.revision??0))throw Error('Cloudversie gewijzigd. Controleer de nieuwe versie en kies opnieuw.');
   if(choice==='cloud'){if(!remote)throw Error('Geen cloudversie beschikbaar.');psApply(remote.payload,remote.revision);return true}
   return await psPush(local,remote?.revision??0,gen,owner)
  }
  if(decision==='same'){if(prefs.enabled||allowInitialSeed)psMark(local,remote.revision);return true}
  if(decision==='seed'&&allowInitialSeed&&!prefs.revision&&csEnabled())return await psPush(local,0,gen,owner);
  if(decision==='pull'){
   if(['train','edit','library','data'].includes(tab)){psError='Nieuw schema beschikbaar. Open Profiel om veilig te vernieuwen.';return false}
   psApply(remote.payload,remote.revision);return true
  }
  if(decision==='push')return await psPush(local,remote.revision,gen,owner);
  if(decision==='seed')psError='Nog geen cloudschema. Kies op het apparaat met je juiste schema: Lokaal schema opslaan.';
  else if(decision==='missing')psError='Cloudschema ontbreekt onverwacht. Lokale gegevens behouden; kies bewust opnieuw opslaan.';
  else psError='Lokaal en cloud verschillen. Kies bewust welke versie je wilt gebruiken.';
  return false
 }catch(e){if(psCurrent(gen,owner))psError=String(e.message||'Schemasync mislukt').slice(0,250);return false}
 finally{if(psCurrent(gen,owner)){psBusy=false;if(!bfInitRun)bfInitState.plan={status:psError?'error':psKnown?'ok':'error',at:psError?bfInitState.plan?.at||null:new Date().toISOString(),error:psError};psRender();if(psPending){psPending=false;psSchedule()}}}
}
function psSchedule(){
 clearTimeout(psTimer);if(!bfToken||!bcOwner||!storageOK||!psPrefs().enabled)return;
 try{if(bcCanonical(psSnapshot())===psPrefs().base)return}catch{return}
 psTimer=setTimeout(()=>psSync(),2200)
}
function psCard(){
 let c=dCard('Trainingsschema & oefeningen','Synchroniseert je weekplanning, eigen oefeningen, spiergroepindeling en belastingstype. Workouts blijven afzonderlijk opgeslagen.');
 if(!bfToken){c.append(el('small','Log in om je cloudschema te bekijken.'));return c}
 let p=psPrefs();c.append(el('p',psBusy?'Schema controleren…':p.enabled?'Automatische synchronisatie actief op dit apparaat.':'Eenmalig kiezen welke schemaversie je gebruikt.','d-sub'));
 if(psRemote)c.append(el('small','Cloudversie '+psRemote.revision+' · '+new Date(psRemote.created_at).toLocaleString('nl-NL')));
 if(psError)c.append(el('p',psError,'empty'));
 let refresh=btn('Schema controleren',()=>psSync(),'full');refresh.disabled=psBusy;c.append(refresh);
 if(psKnown&&!psBusy&&(!p.enabled||psError)){
  let l=btn(psRemote?'Lokaal schema als nieuwe cloudversie':'Lokaal schema opslaan',()=>{if(confirm('Gebruik je huidige lokale schema en bibliotheek als cloudversie? Eerdere cloudversies blijven bewaard.'))psSync('local')},'full');c.append(l);
  if(psRemote)c.append(btn('Cloudschema gebruiken',()=>{if(confirm('Gebruik de cloudversie op dit apparaat? Je huidige schema krijgt een lokale herstelkopie. Workouts blijven behouden.'))psSync('cloud')},'primary full'))
 }
 if(p.backup?.payload)c.append(btn('Lokale herstelkopie downloaden',()=>{let b=new Blob([JSON.stringify(p.backup,null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=el('a');a.href=u;a.download='benfitness-schema-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)},'full'));
 return c
}
