
/* BenFitness 8.0 — presentation and local training tools. No database or paid API writes. */
const p8Art={
 'barbell bench press':'bench-press','bench press':'bench-press','chest supported row':'chest-supported-row','incline dumbbell press':'incline-dumbbell-press','lat pulldown':'lat-pulldown','cable lateral raise':'cable-lateral-raise','dumbbell biceps curl':'bicep-curl','dumbbell bicep curl':'bicep-curl','triceps pushdown':'tricep-pushdown','tricep pushdown':'tricep-pushdown','hack squat':'hack-squat','romanian deadlift':'romanian-deadlift','bulgarian split squat':'bulgarian-split-squat','seated leg curl':'seated-leg-curl','hip abduction machine':'hip-abduction-machine','standing calf raise':'standing-calf-raise','cable crunch':'cable-crunch','machine chest press':'machine-chest-press','seated cable row':'seated-row','reverse pec deck':'reverse-pec-deck','incline dumbbell curl':'incline-dumbbell-curl','hammer curl':'hammer-curl','dumbbell bench press':'dumbbell-bench-press','cable external rotation':'cable-external-rotation','single arm cable triceps extension':'single-arm-cable-triceps-extension'
};
const p8ArtCache=new Map();
function p8ArtSlug(e){return p8Art[String(e.name||'').trim().toLowerCase().replace(/[-–—]+/g,' ').replace(/\s+/g,' ')]||null}
fxThumb=function(e){
 let slug=p8ArtSlug(e),svg=slug&&window.BF_EXERCISE_ART?.[slug],photo=slug&&window.BF_EXERCISE_PHOTOS?.[slug],d=el('span',undefined,'fx-thumb');
 if(svg||photo){let img=el('img');img.alt='';img.loading='lazy';img.decoding='async';if(!p8ArtCache.has(slug))p8ArtCache.set(slug,photo||'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));img.src=p8ArtCache.get(slug);d.append(img);d.title=(photo?'Oefenfoto: ':'Oefenillustratie: ')+e.name;d.setAttribute('aria-hidden','true')}
 else{d.classList.add('fx-thumb-missing');d.append(el('span','–'));d.title='Nog geen passende oefenafbeelding';d.setAttribute('aria-label','Afbeelding niet beschikbaar')}
 return d
};
function p8NavSection(){if(tab==='today')return 'today';if(['train','edit','library'].includes(tab)||(tab==='history'&&bfPage==='log'))return 'train';if(tab==='data'||tab==='profile'||(tab==='history'&&bfPage==='goals'))return 'profile';if(tab==='history'&&bfPage==='coach')return 'coach';return 'progress'}
function p8Go(t){if(t==='progress'){bfPage='overview';changeTab('history')}else if(t==='coach'){bfPage='coach';changeTab('history')}else changeTab(t);window.scrollTo(0,0)}
function p8Navigation(){
 let nav=document.getElementById('nav');nav.replaceChildren();let links=[['today','Vandaag','<path d="M3 10 12 3l9 7v11h-6v-7H9v7H3z"/>'],['train','Training','<path d="M3 9v6m4-9v12m10-12v12m4-9v6M7 12h10"/>'],['progress','Progressie','<path d="M4 20V10m8 10V4m8 16v-7"/>'],['coach','Coach','<path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3V7a1 1 0 0 1 1-2zM8 10h8m-8 4h5"/>'],['profile','Profiel','<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>']];
 let active=p8NavSection();
 for(let [t,n,icon] of links){let b=btn('',()=>p8Go(t),active===t?'active':'');b.innerHTML='<span class="nav-dot"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icon+'</svg></span><span>'+n+'</span>';b.setAttribute('aria-label',n);if(active===t)b.setAttribute('aria-current','page');nav.append(b)}
}
const p8OldRender=render,p8OldChangeTab=changeTab;
render=function(){
 if(tab==='today'||tab==='profile'){app.replaceChildren();document.body.dataset.tab=tab;if(!storageOK)status('Lokale opslag niet beschikbaar. Maak een back-up.');if(tab==='today')p8Today();else p8Profile()}
 else{p8OldRender();if(['train','edit','library'].includes(tab)||(tab==='history'&&bfPage==='log')){let sub=el('div',undefined,'p8-subnav');for(let [t,n] of [['train','Workout'],['edit','Schema'],['library','Oefeningen'],['log','Logboek']])sub.append(btn(n,()=>t==='log'?ulOpen():changeTab(t),t===tab||(t==='log'&&tab==='history'&&bfPage==='log')?'active':''));app.prepend(sub)}if(tab==='data')app.prepend(btn('‹ Profiel',()=>p8Go('profile'),'full'))}
 p8Navigation();p8TimerPaint()
};
changeTab=function(t){p8OldChangeTab(t);if(['today','profile'].includes(t))p8RefreshVisible()};
function p8RefreshVisible(){if(!document.hidden&&bfToken&&bcOwner&&storageOK&&!bcRunning&&!bfBusy&&['today','profile'].includes(tab)&&Date.now()-bcLastPull>30000)bcSync(false,false,!bcSettings().enabled)}
bfRerender=function(){if(['history','today','profile'].includes(tab))render()};
bgRender=function(){if(tab==='today'||(tab==='history'&&bfPage==='goals'))render()};
acRender=function(){if(tab==='today'||(tab==='history'&&['coach','overview'].includes(bfPage)))render()};
bcRerender=function(){if(['today','profile'].includes(tab)||(tab==='history'&&['overview','strength','coach','log'].includes(bfPage)))render()};
/* Freshness refers to actual measurement, never to the cloud import time. */
function p8MeasurementLabel(record,today=localDate()){
 if(!record||!/^\d{4}-\d{2}-\d{2}$/.test(String(record.record_date||'')))return 'Meetdatum onbekend';
 const d=record.record_date;
 return dateFmt(d)+(d===today?' · vandaag':d<today?' · oudere meting':' · meetdatum controleren');
}
function p8BatterySample(payload){
 const desc=Array.isArray(payload?.bodyBatteryValueDescriptorDTOList)?payload.bodyBatteryValueDescriptorDTOList:[];
 const index=key=>{let d=desc.find(x=>String(x?.bodyBatteryValueDescriptorKey??x?.key??x?.name??'').toLowerCase()===key);return d?.bodyBatteryValueDescriptorIndex??d?.index};
 const vi=index('bodybatterylevel'),ti=index('timestamp');
 if(!Number.isInteger(vi)||vi<0||!Array.isArray(payload?.bodyBatteryValuesArray))return null;
 let best=null,undated=null;
 for(const row of payload.bodyBatteryValuesArray){
  if(!Array.isArray(row))continue;
  const value=bfNumber(row[vi]);if(value===null||value<0||value>100)continue;
  const raw=Number.isInteger(ti)&&ti>=0?row[ti]:null;
  let time=null;if(typeof raw==='number'&&Number.isFinite(raw)){let n=raw>=1e12?raw:raw>=1e9?raw*1000:NaN;if(Number.isFinite(n))time=n}
  else if(typeof raw==='string'&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)){let n=Date.parse(raw);if(Number.isFinite(n))time=n}
  if(time!==null&&(time<946684800000||time>Date.now()+300000))continue;
  if(time!==null){if(!best||time>best.time)best={value,time}}else undated={value,time:null};
 }
 return best||undated;
}
function p8BatteryTile(){
 const rows=bfRows('body_battery').map(r=>({r,s:p8BatterySample(r.payload)})).filter(x=>x.s);
 rows.sort((a,b)=>a.r.record_date.localeCompare(b.r.record_date)||(a.s.time??0)-(b.s.time??0));
 const hit=rows.at(-1);
 if(!hit)return dTile('Body Battery · laatst','—','Geen geldige energiemeting');
 const {r,s}=hit;
 let label=s.time!==null?new Date(s.time).toLocaleString('nl-NL',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : dateFmt(r.record_date)+' · meettijd onbekend';
 if(s.time===null||Date.now()-s.time>3*3600000||r.record_date!==localDate())label+=' · mogelijk verouderd';
 return dTile('Body Battery · laatst',bfFmt(s.value,'/100'),label);
}
function p8Metric(kind,fn,unit,label){let r=bfLast(bfRows(kind),fn);return dTile(label,r?bfFmt(fn(r.payload),unit):'—',r?p8MeasurementLabel(r):'Niet beschikbaar')}

function p8LoadToday(){if(!bfToken||bfBusy)return;bgCheck();acCheck();let gen=bfGeneration;setTimeout(()=>{if(gen!==bfGeneration||!bfToken||tab!=='today')return;if(!bgLoaded&&!bgBusy&&!bgError)bgLoad();if(!acLoaded&&!acBusy&&!acError)acLoad(false)},0)}

function p8WeighIns(){return [...new Map(bfRows('weight').filter(r=>bfNumber(r.payload?.weight_kg)!==null&&r.payload.weight_kg>=20&&r.payload.weight_kg<=350).sort((a,b)=>a.record_date.localeCompare(b.record_date)||String(a.payload.measured_at).localeCompare(String(b.payload.measured_at))).map(r=>[r.record_date,r])).values()]}
function p8WeightCard(target){
 let rows=p8WeighIns(),last=rows.at(-1),c=dCard('Gewicht & lichaamssamenstelling','Garmin Connect · laatste weegmeting per kalenderdag.');if(!last){c.append(el('small','Nog geen Garmin-weegmetingen beschikbaar.'));return c}
 let p=last.payload,w=bfRange(7),recent=rows.filter(r=>bfIn(r,w)),prior=rows.filter(r=>bfIn(r,bfRange(7,7))),mean=bfMean(recent.map(r=>r.payload.weight_kg)),prev=bfMean(prior.map(r=>r.payload.weight_kg));
 c.append(dGrid(dTile('Gewicht',bfFmt(p.weight_kg,'kg'),dateFmt(last.record_date)+(target!==null?' · doel '+bfFmt(target,'kg'):'')),dTile('7-daags gemiddelde',recent.length>=3?bfFmt(mean,'kg'):'—',recent.length+' meetdagen'+(recent.length>=3&&prior.length>=3?' · verschil '+bfFmt(mean-prev,'kg'):' · minimaal 3 nodig'))));
 let composition=[['Vetpercentage','body_fat_pct','%'],['Spiermassa (schatting)','muscle_mass_kg','kg'],['Lichaamswater','body_water_pct','%'],['Botmassa (schatting)','bone_mass_kg','kg'],['BMI','bmi','']].filter(x=>bfNumber(p[x[1]])!==null);
 if(composition.length)c.append(dGrid(...composition.map(([label,field,unit])=>dTile(label,bfFmt(p[field],unit),dateFmt(last.record_date)))));
 if(rows.length>=2)c.append(bfSeries('Gewichtsontwikkeling','Beschikbare dagelijkse weegmetingen',rows.map(r=>({date:r.record_date,value:r.payload.weight_kg})),'kg','#baff00'));
 c.append(el('small','Lichaamssamenstelling is een weegschaalschatting. Vocht, voeding en meettijd beïnvloeden de uitkomst; korte veranderingen bewijzen geen spiergroei of vetverlies.'));return c
}

function p8Today(){
 let d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7,existing=state.logs[d+'|'+i],p=existing||state.plan[i];
 let title=el('section',undefined,'p8-today-heading');title.append(el('small',new Date(d+'T12:00:00').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long'})),el('h2','Vandaag'));app.append(title);
 let c=dCard(existing?.finished?'Workout afgerond':'Geplande training');c.classList.add('p8-plan-card');
 let planned=(p.ex||[]).reduce((a,e)=>a+(Number(e.rows?.length??e.sets)||0),0);
 c.append(el('h2',p.name||'Training'),el('p',p.type==='strength'?((p.ex||[]).length+' oefeningen · '+planned+' geplande sets'):p.type==='rest'?'Rust / herstel':p.note||'Conditietraining','d-sub'));
 c.append(btn(existing?.finished?'Bekijk workout':existing&&bcHasLocal(existing)?'Hervat workout':p.type==='rest'?'Bekijk rustdag':'Start workout',()=>{date=d;day=i;p8Go('train')},'primary full'));app.append(c);
 if(!bfToken){let login=dCard('Jouw persoonlijke gegevens','Log in om je Garmin-herstelmetingen, doelen en coachadvies te bekijken. Je kunt zonder internet lokaal blijven trainen.');login.append(btn('Inloggen',()=>p8Go('profile'),'primary full'));app.append(login);return}
 bgCheck();acCheck();
 let h=dCard('Herstel & gezondheid','De datum onder iedere waarde is de meetdatum. Geen medische readiness-score.');
 let hrv=bfLast(bfRows('hrv'),bfHrv),sleep=bfLast(bfRows('sleep'),bfSleep),score=sleep?bfScore(sleep.payload):null;
 let older=hrv?bfRows('hrv').filter(r=>r.record_date<hrv.record_date&&r.record_date>=dAdd(hrv.record_date,-7)):[],baseline=bfMean(older.map(r=>bfHrv(r.payload))),n=older.filter(r=>bfHrv(r.payload)!==null).length;
 let profile=bgRows[0],goal=profile?.profile,w=goal?.weight==null?null:Number(goal.weight),target=goal?.target_weight==null?null:Number(goal.target_weight);
 let sleepTile=dTile('Slaap',sleep?bfFmt(bfSleep(sleep.payload),'u'):'—',sleep?p8MeasurementLabel(sleep)+(score!==null?' · score '+bfFmt(score):''):'Niet beschikbaar');
 let hrvTile=dTile('HRV nacht',hrv?bfFmt(bfHrv(hrv.payload),'ms'):'—',hrv?p8MeasurementLabel(hrv)+(n>=3&&baseline!==null?' · vorige 7d '+bfFmt(baseline,'ms'):' · geen betrouwbare vergelijking'):'Niet beschikbaar');
 let weigh=p8WeighIns().at(-1);let weightTile=dTile('Laatste gewicht',bfFmt(weigh?weigh.payload.weight_kg:w,'kg'),weigh?'Garmin · '+dateFmt(weigh.record_date)+(target!==null?' · doel '+bfFmt(target,'kg'):''):profile&&w!==null?'Handmatige invoer · '+dateFmt(profile.created_at.slice(0,10))+(target!==null?' · doel '+bfFmt(target,'kg'):''):'Nog geen meting');
 h.append(dGrid(sleepTile,hrvTile,p8BatteryTile(),weightTile));
 let daily=bfRows('daily_health').at(-1);if(daily){let x=daily.payload||{},rest=bfNumber(x.restingHeartRate??x.heartRate?.restingValue),stress=bfNumber(x.averageStressLevel??x.stress?.avgLevel);h.append(dGrid(dTile('Rusthartslag',bfFmt(rest,'bpm'),p8MeasurementLabel(daily)),dTile('Stress',bfFmt(stress),p8MeasurementLabel(daily))))}else h.append(el('small','Rusthartslag en dagelijkse stress ontbreken momenteel in de Garmin-import.'));
 h.append(btn('Bekijk herstel & conditie',()=>{bfPage='recovery';changeTab('history')},'full'));app.append(h);
 let a=dCard('Advies van je coach'),latest=acLatestDay();
 if(latest)a.append(acReportView(latest,true));else a.append(el('p',acBusy?'Rapporten laden…':'Nog geen dagrapport beschikbaar.','d-sub'));
 if(acError)a.append(el('p',acError,'empty'));if(acLoaded){let fresh=btn(acBusy?'Analyse wordt gemaakt…':'Nieuwe daganalyse aanvragen',()=>{acKind='day';acGenerate()},'primary full');fresh.disabled=acBusy||bcRunning;a.append(fresh,el('small','Iedere nieuwe analyse is een betaalde API-aanroep; vorige rapporten blijven behouden.'))}a.append(btn('Lees volledige analyse & archief',()=>p8Go('coach'),'full'));app.insertBefore(a,c);
 let training=dCard('Recente trainingsbelasting','Afgelopen 7 kalenderdagen. Garmin-activiteiten en krachtlogboek staan apart om dubbeltelling te voorkomen.'),range=bfRange(7),ss=dStats(dBetween(dData().rows,range)),acts=bfRows('activity',range);
 training.append(dGrid(dTile('Krachtsets',String(ss.sets),'Lokaal geregistreerd'),dTile('Garmin-activiteiten',String(acts.length),'Beschikbare records')));app.append(training);
 const details=el('details');details.append(el('summary','Gegevensstatus'),bfInitCard());app.append(details);
}
const p8RecoveryOriginal=bfRecovery;
bfRecovery=function(){p8RecoveryOriginal();if(bfLoaded){const raw=bgRows[0]?.profile?.target_weight;app.append(p8WeightCard(raw==null?null:Number(raw)))}};
function p8Profile(){
 app.append(el('h2','Profiel'),bfConnection());let c=dCard('Account & instellingen');c.append(btn('Mijn doelen en doelhistorie',()=>{bfPage='goals';changeTab('history')},'primary full'),btn('AI Coach en automatische analyses',()=>p8Go('coach'),'full'),btn('Back-up & gegevens',()=>changeTab('data'),'full'));app.append(c,bfInitCard(),psCard(),bcCloudCard());
 let a=dCard('Over BenFitness');let link=el('a','Bronvermelding oefenillustraties (CC BY-SA 4.0)');link.href='./EXERCISE-ART-LICENSE.md';link.target='_blank';link.rel='noopener';let science=el('a','Wetenschappelijke kennisbank en literatuurcontrole');science.href='https://github.com/mailb4nk6mmeren-cloud/BenFitness/actions/workflows/literature-review.yml';science.target='_blank';science.rel='noopener noreferrer';a.append(science,el('small','Maandelijkse onderzoeksselectie ter beoordeling; nieuwe studies worden nooit automatisch coachregels.'));a.append(el('p','Versie 9.4.0 · Adaptive Performance Intelligence, Premium UI & Smart Sync. Schema en bibliotheek worden na de eerste keuze gesynchroniseerd. Onafgeronde trainingen zijn nog lokaal.','d-sub'),link);app.append(a)
}
/* Local wall-clock timer. No background notification or medical claims. */
const p8TimerKey='benfitness-rest-timer-v1';
let p8Timer=null,p8Interval=null,p8TimerEl=null;
try{let v=JSON.parse(localStorage.getItem(p8TimerKey)||'null');if(v&&typeof v.name==='string'&&Number.isFinite(v.end)&&v.end>Date.now()-3600000&&v.end<Date.now()+3600000)p8Timer=v}catch{}
function p8Seconds(text){let n=String(text||'').toLowerCase().replace(/,/g,'.').match(/(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?\s*(min(?:uten?)?|sec(?:onden?)?|s|m)\b/);if(!n)return 90;return Math.max(15,Math.min(600,Math.round(Number(n[1])*(n[3][0]==='m'?60:1))))}
function p8TimerStore(){try{if(p8Timer)localStorage.setItem(p8TimerKey,JSON.stringify(p8Timer));else localStorage.removeItem(p8TimerKey)}catch{}}
function p8Remaining(now=Date.now()){return p8Timer?Math.max(0,Math.ceil((p8Timer.end-now)/1000)):0}
function p8Clock(seconds){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
function p8TimerStart(e){p8Timer={name:String(e.name||'Rust').slice(0,100),end:Date.now()+p8Seconds(e.rest)*1000};p8TimerStore();p8TimerPaint()}
function p8TimerAdd(){if(!p8Timer)return;p8Timer.end=Math.min(Date.now()+3600000,Math.max(Date.now(),p8Timer.end)+30000);p8TimerStore();p8TimerPaint()}
function p8TimerSubtract(){if(!p8Timer)return;p8Timer.end=Math.max(Date.now(),p8Timer.end-30000);p8TimerStore();p8TimerPaint()}
function p8TimerStop(){p8Timer=null;p8TimerStore();p8TimerPaint()}
function p8TimerTick(){if(!p8Timer||!p8TimerEl)return;let sec=p8Remaining();let value=p8TimerEl.querySelector('.p8-rt-value');if(value)value.textContent=sec?p8Clock(sec):'Klaar';p8TimerEl.classList.toggle('p8-rt-done',!sec);if(!sec&&p8Interval){clearInterval(p8Interval);p8Interval=null}}
function p8TimerPaint(){if(p8TimerEl){p8TimerEl.remove();p8TimerEl=null}if(p8Interval){clearInterval(p8Interval);p8Interval=null}if(!p8Timer){document.body.classList.remove('has-rest-timer');return}document.body.classList.add('has-rest-timer');p8TimerEl=el('aside',undefined,'p8-rt-bar');p8TimerEl.setAttribute('aria-label','Rusttimer');let label=el('div');label.append(el('small',p8Timer.name),el('strong',p8Clock(p8Remaining()),'p8-rt-value'));p8TimerEl.append(label,btn('−30s',p8TimerSubtract),btn('+30s',p8TimerAdd),btn('Stop',p8TimerStop));document.body.append(p8TimerEl);p8TimerTick();if(p8Remaining()>0)p8Interval=setInterval(p8TimerTick,250)}
function p8TimerControls(e,s){let r=el('div',undefined,'p8-training-actions'),b=btn('Rust '+p8Clock(p8Seconds(e.rest)),()=>p8TimerStart(e),'fx-copy-button');b.disabled=!!s.finished;b.title='Start rusttimer voor deze oefening';r.append(b);let prev=fxPrevious(e,s);if(prev){let copy=btn('Vorige kg + reps',()=>p8CopySets(e,s,prev),'fx-copy-button');copy.disabled=s.finished||!e.rows.some(x=>!marked(x));r.append(copy)}return r}
function p8CopySets(e,s,previous){if(s.finished||!previous)return;let changes=e.rows.flatMap((r,i)=>{let v=previous.rows[i];return !marked(r)&&v&&validSet(v)?[{r,v}]:[]});if(!changes.length)return;if(!confirm('Vorige gewichten en reps invullen als voorstel? Bevestig bij afronden dat je ze echt hebt uitgevoerd. RIR blijft gelijk.'))return;let snapshots=changes.map(x=>[x.r,{...x.r}]);for(let {r,v} of changes){r.kg=v.kg;r.reps=v.reps;r.kgManual=true;r.plannedCopy=true}if(!save()){for(let [r,old] of snapshots){Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,old)}showError('Voorstel kon niet worden opgeslagen.');return}render()}
const p8Finish=requestFinish;
requestFinish=function(s){let copied=s.ex.flatMap(e=>e.rows).filter(r=>r.plannedCopy&&!marked(r)&&validSet(r));if(copied.length&&!confirm(copied.length+' set(s) bevatten overgenomen reps. Heb je alle ingevulde sets daadwerkelijk uitgevoerd? Kies Annuleren om ze eerst aan te passen.'))return;p8Finish(s)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden){p8TimerTick();p8RefreshVisible()}});
window.addEventListener('focus',p8RefreshVisible);
