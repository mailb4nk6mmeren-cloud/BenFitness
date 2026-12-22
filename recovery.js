/* 8.3 — recovery journal, explicitly shared cloud context, no composite readiness score. */
const rcKey='benfitness-recovery-v1',rcFields=[['energy','Energie'],['recovery','Ervaren herstel'],['motivation','Motivatie'],['sleep_quality','Slaapkwaliteit'],['soreness','Spierpijn'],['stress','Stress']];
let rcBusy=false,rcMessage='',rcScopeAt='';
function rcScope(){return bfToken&&bcOwner?'account:'+bcOwner:'local'}
function rcStore(){const raw=localStorage.getItem(rcKey);if(!raw)return {};const v=JSON.parse(raw);if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Herstelopslag ongeldig');return v}
function rcRead(scope=rcScope()){const v=rcStore()[scope]||[];if(!Array.isArray(v))throw Error('Herstelopslag ongeldig');return v}
function rcWrite(scope,rows){const all=rcStore();all[scope]=rows;localStorage.setItem(rcKey,JSON.stringify(all))}
function rcNumber(v,min,max){if(v===null||v===undefined||String(v).trim()===''||typeof v==='boolean')return null;const n=Number(v);return Number.isInteger(n)&&n>=min&&n<=max?n:null}
function rcDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'2000-01-01'||v>localDate())return false;const n=new Date(v+'T12:00:00Z');return Number.isFinite(+n)&&n.toISOString().slice(0,10)===v}
function rcClean(row){
 if(!row||!rcDate(row.record_date)||!['checkin','complaint'].includes(row.event_type)||typeof row.event_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.event_id)||!Number.isFinite(Date.parse(row.recorded_at)))throw Error('Ongeldige herstelregistratie');
 const p=row.payload||{},str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
 let payload;
 if(row.event_type==='checkin'){payload=Object.fromEntries(rcFields.map(([k])=>[k,rcNumber(p[k],1,5)]));payload.note=str(p.note,400);if(!rcFields.some(([k])=>payload[k]!==null)&&!payload.note)throw Error('Vul minstens één waarde of notitie in.')}
 else{payload={region:str(p.region,70),side:['links','rechts','beide','n.v.t.','onbekend'].includes(p.side)?p.side:'onbekend',rest_pain:rcNumber(p.rest_pain,0,10),movement_pain:rcNumber(p.movement_pain,0,10),trigger:str(p.trigger,120),function:str(p.function,120),note:str(p.note,400)};if(!payload.region||(!payload.trigger&&!payload.function&&!payload.note&&payload.rest_pain===null&&payload.movement_pain===null))throw Error('Vul een lichaamsregio en minimaal één observatie in.')}
 return {event_id:row.event_id,record_date:row.record_date,event_type:row.event_type,recorded_at:new Date(row.recorded_at).toISOString(),payload,cloud:row.cloud===true}
}
function rcLatest(rows,type){return rows.filter(r=>r.event_type===type).slice().sort((a,b)=>a.record_date.localeCompare(b.record_date)||a.recorded_at.localeCompare(b.recorded_at)||a.event_id.localeCompare(b.event_id))}
function rcDaily(rows){const map=new Map();for(const r of rcLatest(rows,'checkin'))map.set(r.record_date,r);return [...map.values()]}
function rcStatus(msg){rcMessage=msg;rcScopeAt=rcScope()}
function rcRender(){if(tab==='today'||(tab==='history'&&bfPage==='recovery'))render()}
function rcLabel(name,control){control.setAttribute('aria-label',name);return lab(name,control)}
function rcModal(type,initial=null){
 const scope=rcScope(),{sheet,close}=modal(type==='checkin'?'Dagelijkse check-in':'Klachtobservatie');
 const p=initial?{...initial.payload}:{},v={date:initial?.record_date||localDate()},error=el('p','','error-message');
 const inputDate=inp(v.date,x=>v.date=x,{type:'date',max:localDate(),min:'2000-01-01'});sheet.append(rcLabel('Datum',inputDate));
 if(type==='checkin'){
  sheet.append(el('small','1 = laag, 5 = hoog. Bij spierpijn en stress betekent hoog meer klachten of stress. Niet ingevuld blijft onbekend.'));
  for(const [k,name] of rcFields)sheet.append(rcLabel(name,sel([['','Niet ingevuld'],...Array.from({length:5},(_,i)=>[String(i+1),String(i+1)])],p[k]==null?'':String(p[k]),x=>p[k]=x)));
 }else{
  sheet.append(el('small','Leg vast wat je merkt, zonder zelf een diagnose te stellen.'));
  sheet.append(rcLabel('Lichaamsregio',inp(p.region||'',x=>p.region=x,{maxLength:70,placeholder:'Bijv. schouder'})),rcLabel('Zijde',sel([['onbekend','Onbekend'],['links','Links'],['rechts','Rechts'],['beide','Beide'],['n.v.t.','Niet van toepassing']],p.side||'onbekend',x=>p.side=x)));
  for(const [k,name] of [['rest_pain','Pijn in rust (0–10)'],['movement_pain','Pijn bij beweging (0–10)']])sheet.append(rcLabel(name,sel([['','Niet ingevuld'],...Array.from({length:11},(_,i)=>[String(i),String(i)])],p[k]==null?'':String(p[k]),x=>p[k]=x)));
  sheet.append(rcLabel('Provocerende beweging / situatie',inp(p.trigger||'',x=>p.trigger=x,{maxLength:120,placeholder:'Bijv. arm zijwaarts heffen'})),rcLabel('Beperking in functie',inp(p.function||'',x=>p.function=x,{maxLength:120,placeholder:'Bijv. boven schouderhoogte reiken'})));
 }
 const note=area(p.note||'',x=>p.note=x);note.maxLength=400;sheet.append(rcLabel('Notitie (optioneel)',note),el('small','Wordt eerst lokaal opgeslagen. Met geactiveerde Smart Sync volgt automatische privé-upload; anders kun je handmatig synchroniseren.'),error,btn('Lokaal opslaan',()=>{try{if(scope!==rcScope())throw Error('Account gewijzigd. Open de registratie opnieuw.');const entry=rcClean({event_id:crypto.randomUUID(),record_date:v.date,event_type:type,recorded_at:new Date().toISOString(),payload:p,cloud:false});const rows=rcRead(scope);if(rows.length>=3000)throw Error('Lokale limiet bereikt. Exporteer eerst je herstelhistorie.');rcWrite(scope,[...rows,entry]);if(typeof csSchedule==='function')csSchedule();rcStatus('Herstelregistratie lokaal opgeslagen.');close();rcRender()}catch(e){error.textContent=e.message||'Opslaan mislukt.'}},'primary full'));
}
async function rcFetch(scope,gen){
 const rows=[];
 for(let off=0;off<3000;off+=250){const q=new URLSearchParams({select:'event_id,record_date,event_type,recorded_at,payload',user_id:'eq.'+bcOwner,order:'record_date.desc,recorded_at.desc,event_id.desc',limit:'250',offset:String(off)});const res=await fetch(bfURL+'/rest/v1/benfitness_recovery_events?'+q,{headers:bfHeaders(bfToken),cache:'no-store',signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('Herstelgegevens ophalen mislukt (HTTP '+res.status+').');if(scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie gewijzigd.');const part=await res.json();if(!Array.isArray(part))throw Error('Onverwacht cloudantwoord.');rows.push(...part.map(r=>rcClean({...r,cloud:true})));if(part.length<250)return rows}
 throw Error('Meer dan 3000 cloudregistraties; geen lokale wijzigingen.');
}
async function rcSync(upload,central=false){
 if(rcBusy||!bfToken||!bcOwner)return false;
 const scope=rcScope(),gen=bfGeneration;
 if(upload&&central&&!csEnabled())return false;
 if(upload&&!central&&!confirm('Synchroniseer alle nog lokale herstelregistraties van dit account met je privé-cloud? Deze gezondheidsgegevens kunnen daarna worden gebruikt in je bestaande automatische en handmatige AI-analyses. Er wordt nu geen betaalde analyse gestart.'))return;
 rcBusy=true;rcStatus('Herstelgegevens laden…');rcRender();
 try{
  if(!await bcToken()||scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie verlopen.');
  let remote=await rcFetch(scope,gen),map=new Map(remote.map(r=>[r.event_id,r]));
  const pending=rcRead(scope).filter(r=>!r.cloud).map(rcClean);
  if(upload){
   csEventMerge(remote,pending,rcClean);
   const send=pending.filter(r=>!map.has(r.event_id));
   for(let i=0;i<send.length;i+=50){
    if(scope!==rcScope()||gen!==bfGeneration||(central&&!csEnabled()))throw Error('Sessie of toestemming gewijzigd.');
    const body=send.slice(i,i+50).map(({cloud,...r})=>({...r,user_id:bcOwner}));
    const res=await fetch(bfURL+'/rest/v1/benfitness_recovery_events?on_conflict=user_id,event_id',{method:'POST',headers:{...bfHeaders(bfToken),Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    if(!res.ok)throw Error('Herstelupload mislukt (HTTP '+res.status+'). Lokale registraties blijven behouden.');
   }
   remote=await rcFetch(scope,gen);map=new Map(remote.map(r=>[r.event_id,r]));
  }
  if(scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie gewijzigd.');
  const merged=csEventMerge(remote,rcRead(scope),rcClean);const current=merged.filter(r=>!r.cloud);rcWrite(scope,merged);rcStatus('Herstelhistorie geladen · '+remote.length+' cloudregistraties · '+current.length+' alleen lokaal.');return true;
 }catch(e){if(scope===rcScope()&&gen===bfGeneration)rcStatus(e.message||'Synchronisatie mislukt.');return false}
 finally{rcBusy=false;rcRender()}
}
async function rcRemove(entry){
 if(rcBusy)return;
 const scope=rcScope(),gen=bfGeneration;
 if(!confirm(entry.cloud?'Deze registratie uit de cloud én van dit apparaat verwijderen? Eerdere AI-rapporten worden niet gewijzigd.':'Deze lokale registratie verwijderen?'))return;
 try{
  if(entry.cloud){rcBusy=true;if(!bfToken||!await bcToken()||scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie verlopen.');
   const q=new URLSearchParams({event_id:'eq.'+entry.event_id,user_id:'eq.'+bcOwner});const res=await fetch(bfURL+'/rest/v1/benfitness_recovery_events?'+q,{method:'DELETE',headers:bfHeaders(bfToken),signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('Cloudverwijdering mislukt; lokale registratie behouden.');if(scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie gewijzigd.')}
  rcWrite(scope,rcRead(scope).filter(r=>r.event_id!==entry.event_id));rcStatus('Registratie verwijderd.');
 }catch(e){if(scope===rcScope())rcStatus(e.message||'Verwijderen mislukt.')}finally{rcBusy=false;rcRender()}
}
function rcMedian(a){if(!a.length)return null;const x=a.slice().sort((a,b)=>a-b),i=Math.floor(x.length/2);return x.length%2?x[i]:(x[i-1]+x[i])/2}
function rcMetricRows(records,fn,min,max,today=localDate()){
 const unique=new Map();for(const r of records){if(!r?.record_date||r.record_date>today)continue;const v=fn(r.payload||{});if(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max)unique.set(r.record_date,{date:r.record_date,value:v})}return [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date))
}
function rcHrvBaseline(rows,today){
 const valid=rows.filter(r=>r.date<=today),latest=valid.at(-1);if(!latest)return {latest:null,n:0,median:null,fresh:false};
 const baseline=valid.filter(r=>r.date<latest.date&&r.date>=dAdd(latest.date,-28)),n=baseline.length;
 return {latest,n,median:n>=7?rcMedian(baseline.map(r=>r.value)):null,fresh:latest.date>=dAdd(today,-1)}
}
function rcSleepTrend(rows,today){
 const a=rows.filter(r=>r.date>=dAdd(today,-6)&&r.date<=today),b=rows.filter(r=>r.date>=dAdd(today,-13)&&r.date<=dAdd(today,-7));
 const mean=x=>x.length>=3?x.reduce((s,r)=>s+r.value,0)/x.length:null;
 return {a:a.length,b:b.length,mean:mean(a),prior:mean(b)}
}
function rcRecoveryMetrics(){
 const today=localDate(),hrv=rcHrvBaseline(rcMetricRows(bfRows('hrv'),bfHrv,1,300,today),today),sleep=rcSleepTrend(rcMetricRows(bfRows('sleep'),bfSleep,0.01,24,today),today);
 const c=dCard('Persoonlijke hersteltrends','Geen readiness-score, diagnose of automatische aanpassing van je trainingsschema.');
 const h=hrv.latest;
 c.append(dGrid(dTile('HRV · laatste nacht',h?bfFmt(h.value,'ms'):'—',h?dateFmt(h.date)+(hrv.fresh?'':' · oudere meting'):'Geen meting'),dTile('Persoonlijke HRV-mediaan',hrv.median===null?'—':bfFmt(hrv.median,'ms'),hrv.n+' eerdere nachten · 28 dagen vóór laatste meting')));
 if(h&&hrv.median!==null)c.append(el('small',hrv.fresh?'Verschil t.o.v. eerdere mediaan: '+bfFmt(h.value-hrv.median,'ms')+'. Een losse afwijking is geen bewijs van onvoldoende herstel.':'Laatste HRV is ouder: niet gebruiken als actuele herstelbeoordeling.'));
 else c.append(el('small','Minimaal 7 eerdere geldige nachten nodig voor een persoonlijke HRV-vergelijking.'));
 c.append(dGrid(dTile('Slaap · laatste 7 dagen',sleep.mean===null?'—':bfFmt(sleep.mean,'u'),sleep.a+' meetnachten'),dTile('Slaap · vorige 7 dagen',sleep.prior===null?'—':bfFmt(sleep.prior,'u'),sleep.b+' meetnachten')));
 c.append(el('small','Minimaal 3 nachten per slaapvenster. Ontbrekende metingen zijn niet nul; HRV en slaap alleen bepalen niet of je veilig kunt trainen.'));
 return c
}
function rcTrainingLoad(){
 const c=dCard('Trainingsbelasting · twee weken','Werksets en Garmin-cardio apart; geen kunstmatige gezamenlijke belastingsscore.');
 const data=dData().rows;
 const summarize=w=>{const work=data.filter(x=>x.date>=w.start&&x.date<=w.end),cardio=ulReconcile([],bfRows('activity',w)).filter(x=>['swim','run','mtb','bike','walk','squash','cardio'].includes(x.sport)),measured=cardio.filter(x=>x.garmin.metrics.duration_min!==null);return {work:work.length,cardio:cardio.length,n:measured.length,min:measured.length?measured.reduce((n,x)=>n+x.garmin.metrics.duration_min,0):null}};
 const a=summarize(bfRange(7)),b=summarize(bfRange(7,7));
 c.append(dGrid(dTile('Werksets · 7 dagen',String(a.work),'Vorige 7 dagen: '+b.work+' · geregistreerd'),dTile('Garmin-cardio · 7 dagen',a.min===null?'—':bfFmt(a.min,'min'),a.n+'/'+a.cardio+' activiteiten met duur'),dTile('Garmin-cardio · vorige week',b.min===null?'—':bfFmt(b.min,'min'),b.n+'/'+b.cardio+' activiteiten met duur')));
 c.append(el('small','Geen registratie betekent niet dat je niet hebt getraind. Handmatige cardio is niet bij Garmin-minuten opgeteld om dubbeltelling te vermijden. Controleer actualiteit van Garmin.'));return c
}
function rcAdvice(rows){
 const today=localDate(),daily=rcDaily(rows).find(r=>r.record_date===today),p=daily?.payload,complaints=rcLatest(rows,'complaint').filter(r=>r.record_date===today),c=dCard('Herstel aandachtspunten');
 if(!p||!rcFields.some(([k])=>p[k]!==null))c.append(el('p','Nog geen scores uit een check-in van vandaag. Beoordeel je herstel en klachten vóór je belasting verhoogt.','muted'));
 else if((p.energy!==null&&p.energy<=2)||(p.recovery!==null&&p.recovery<=2)||(p.soreness!==null&&p.soreness>=4)||(p.stress!==null&&p.stress>=4))c.append(el('p','Je check-in bevat aandachtspunten. Overweeg minder belasting of een rustige sessie en kijk hoe je je voelt; pas niet automatisch je schema aan.'));
 else c.append(el('p','Geen opvallende lage energie/herstelscore of hoge spierpijn/stress in de ingevulde waarden. Ontbrekende waarden blijven onbekend; dit is geen vrijgave om zwaarder te trainen.'));
 if(complaints.some(r=>(r.payload.rest_pain??0)>0||(r.payload.movement_pain??0)>0))c.append(el('p','Er is vandaag pijn gemeld. Vermijd bewegingen die klachten duidelijk verergeren. Laat aanhoudende of toenemende klachten beoordelen door een arts of fysiotherapeut.'));
 c.append(el('small','Bij ernstige acute klachten, duidelijke krachtsuitval of een ernstig ongeval: zoek passende medische hulp.'));return c
}
function rcCard(full=false){
 const c=dCard('Dagelijkse herstelcheck-in'),scope=rcScope();let rows;
 try{rows=rcRead(scope).map(rcClean)}catch(e){c.append(el('p','Herstelopslag kon niet worden gelezen. Er is niets overschreven.','empty'));return c}
 const daily=rcDaily(rows),today=daily.find(r=>r.record_date===localDate());
 c.append(el('small',today?'Vandaag geregistreerd · '+(today.cloud?'cloud':'lokaal'):'Vandaag nog niet ingevuld.'));
 if(today)c.append(dGrid(...rcFields.map(([k,name])=>dTile(name,today.payload[k]===null?'—':String(today.payload[k])+'/5'))));
 c.append(btn(today?'Check-in aanvullen':'Check-in invullen',()=>rcModal('checkin',today),'primary full'));
 if(!full){c.append(btn('Herstelhistorie & klachten',()=>{bfPage='recovery';changeTab('history')},'full'));return c}
 c.append(el('small','Een aanvulling bewaart een nieuwe versie; alleen de laatste registratie per datum telt voor trends.'));
 const history=el('details');history.append(el('summary','Check-inhistorie ('+daily.length+' dagen)'));
 for(const entry of rcLatest(rows,'checkin').reverse().slice(0,30)){const p=entry.payload,item=el('div',undefined,'d-insight');item.append(el('strong',dateFmt(entry.record_date)+(entry.cloud?' · cloud':' · lokaal')),el('small',rcFields.filter(([k])=>p[k]!==null).map(([k,n])=>n+': '+p[k]+'/5').join(' · ')||'Geen scores'));if(p.note)item.append(el('p',p.note));item.append(btn('Verwijder registratie',()=>rcRemove(entry),'full'));history.append(item)}c.append(history);
 if(daily.length>=2){for(const [k,name] of [['energy','Energie'],['recovery','Ervaren herstel']]){const points=bfDaily({start:dAdd(localDate(),-27),end:localDate()},d=>daily.find(x=>x.record_date===d)?.payload[k]??null);c.append(bfSeries(name+' · laatste 28 dagen','Eigen score 1–5; niet ingevuld blijft leeg.',points,'/5','#baff00'))}}
 return c
}
function rcComplaints(){
 const c=dCard('Klachtendossier','Losse observaties per lichaamsregio en zijde. Geen medische diagnose.');c.append(btn('+ Klacht vastleggen',()=>rcModal('complaint'),'primary full'));
 let rows=[];try{rows=rcLatest(rcRead().map(rcClean),'complaint').reverse()}catch{c.append(el('p','Herstelopslag onleesbaar.','empty'));return c}
 if(!rows.length)c.append(el('small','Nog geen klachtobservaties opgeslagen.'));
 const groups=new Map();for(const r of rows){const k=r.payload.region.toLocaleLowerCase('nl-NL')+'|'+r.payload.side;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 for(const list of groups.values()){const first=list[0],p=first.payload,d=el('details');d.append(el('summary',p.region+' · '+p.side+' · '+dateFmt(first.record_date)+' · '+list.length+' observaties'));d.open=list===groups.values().next().value;
 for(const r of list.slice(0,20)){const v=r.payload,item=el('div',undefined,'d-insight');item.append(el('strong',dateFmt(r.record_date)+(r.cloud?' · cloud':' · lokaal')),el('small','Rust: '+(v.rest_pain??'—')+'/10 · Beweging: '+(v.movement_pain??'—')+'/10'));for(const [label,value] of [['Provocatie',v.trigger],['Functie',v.function],['Notitie',v.note]])if(value)item.append(el('p',label+': '+value));item.append(btn('Verwijder registratie',()=>rcRemove(r),'full'));d.append(item)}c.append(d)}
 return c
}
function rcCloudCard(){
 const c=dCard('Herstelgegevens · privacy & synchronisatie');let rows=[];try{rows=rcRead()}catch{c.append(el('p','Lokale herstelopslag onleesbaar.','empty'));return c}
 c.append(el('p',rows.filter(r=>!r.cloud).length+' alleen lokaal · '+rows.filter(r=>r.cloud).length+' eerder gesynchroniseerd','muted'),el('small','Geen automatische upload. Alleen gesynchroniseerde registraties worden in bestaande AI-analyses gebruikt. Lokale opslag blijft op dit apparaat; bescherm het apparaat en exporteer regelmatig.'));
 if(!bfToken)c.append(el('small','Je bent niet ingelogd. Deze lokale gastregistraties blijven apart van je account. Log in vóór je nieuwe gegevens wilt delen. Er vindt geen automatische migratie plaats.'));
 else{let pull=btn('Herstelhistorie ophalen',()=>rcSync(false),'full'),sync=btn('Herstelgegevens synchroniseren',()=>rcSync(true),'primary full');pull.disabled=sync.disabled=rcBusy;c.append(pull,sync)}
 c.append(btn('Exporteer herstelhistorie (JSON)',()=>download('benfitness-recovery-'+localDate()+'.json',JSON.stringify({app:'BenFitness',version:1,recovery:rcRead().map(({cloud,...r})=>r)},null,2),'application/json'),'full'));
 if(rcScopeAt===rcScope()&&rcMessage)c.append(el('p',rcMessage,'muted'));return c
}
const rcOldToday=p8Today;
p8Today=function(){rcOldToday();const plan=app.querySelector('.p8-plan-card');if(plan)plan.after(rcCard());else app.append(rcCard())};
const rcOldRecovery=bfRecovery;
bfRecovery=function(){let rows=[];try{rows=rcRead().map(rcClean)}catch{}app.append(rcCard(true),rcComplaints(),rcAdvice(rows),rcRecoveryMetrics(),rcTrainingLoad(),rcCloudCard());rcOldRecovery()};
