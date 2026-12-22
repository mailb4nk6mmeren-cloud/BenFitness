/* 8.4 body composition, nutrition totals and phase history. No automatic uploads or calorie prescriptions. */
const boKey='benfitness-body-v1';
let boBusy=false,boMessage='',boScopeAt='';
function boRead(scope=rcScope()){const all=boStore(),rows=all[scope]||[];if(!Array.isArray(rows))throw Error('Voedingsopslag ongeldig');return rows}
function boStore(){const raw=localStorage.getItem(boKey);if(!raw)return {};const v=JSON.parse(raw);if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Voedingsopslag ongeldig');return v}
function boWrite(scope,rows){const all=boStore();all[scope]=rows;localStorage.setItem(boKey,JSON.stringify(all))}
function boNum(v,min,max){if(v===null||v===undefined||typeof v==='boolean'||String(v).trim()==='')return null;const n=Number(String(v).trim().replace(',','.'));return Number.isFinite(n)&&n>=min&&n<=max?Math.round(n*100)/100:null}
function boClean(r){
 if(!r||!rcDate(r.record_date)||!['weight','nutrition','phase'].includes(r.event_type)||typeof r.event_id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.event_id)||!Number.isFinite(Date.parse(r.recorded_at)))throw Error('Ongeldige registratie');
 const p=r.payload||{},note=typeof p.note==='string'?p.note.trim().slice(0,250):'',n=(k,min,max)=>{const v=boNum(p[k],min,max);if(v===null&&p[k]!=null&&String(p[k]).trim()!=='')throw Error('Controleer de numerieke invoer.');return v};
 let payload;
 if(r.event_type==='weight'){payload={weight_kg:n('weight_kg',20,350),note};if(payload.weight_kg===null)throw Error('Vul een geldig gemeten gewicht in.')}
 else if(r.event_type==='nutrition'){payload={kcal:n('kcal',0,20000),protein_g:n('protein_g',0,1000),complete:p.complete===true,note};if(payload.kcal===null&&payload.protein_g===null&&!note)throw Error('Vul minstens één waarde of notitie in.');if(payload.complete&&(payload.kcal===null||payload.protein_g===null))throw Error('Voor een volledig dagtotaal zijn beide waarden nodig.')}
 else{payload={phase:['bulk','maintenance','cut','other'].includes(p.phase)?p.phase:null,kcal_target:n('kcal_target',1,20000),protein_target:n('protein_target',1,1000),note};if(!payload.phase)throw Error('Kies een trainingsfase.')}
 return {event_id:r.event_id,record_date:r.record_date,event_type:r.event_type,recorded_at:new Date(r.recorded_at).toISOString(),payload,cloud:r.cloud===true}
}
function boSorted(rows,type){return rows.filter(r=>r.event_type===type).slice().sort((a,b)=>a.record_date.localeCompare(b.record_date)||a.recorded_at.localeCompare(b.recorded_at)||a.event_id.localeCompare(b.event_id))}
function boDaily(rows,type){const m=new Map();for(const r of boSorted(rows,type))m.set(r.record_date,r);return [...m.values()]}
function boStatus(msg){boMessage=msg;boScopeAt=rcScope()}
function boRender(){if(tab==='today'||(tab==='history'&&bfPage==='body'))render()}
const boNames={weight:'Gewicht',nutrition:'Voeding',phase:'Voedingsfase'};
const boPhases=[['bulk','Opbouw / bulk'],['maintenance','Onderhoud'],['cut','Vetverlies / cut'],['other','Overig']];
function boModal(type,initial=null){
 const scope=rcScope(),{sheet,close}=modal(boNames[type]+' registreren'),p=initial?{...initial.payload}:{},v={date:initial?.record_date||localDate()},error=el('p','','error-message');
 sheet.append(rcLabel('Datum',inp(v.date,x=>v.date=x,{type:'date',max:localDate(),min:'2000-01-01'})));
 const field=(k,label,ph)=>rcLabel(label,inp(p[k]??'',x=>p[k]=x,{type:'text',inputMode:'decimal',placeholder:ph}));
 if(type==='weight')sheet.append(field('weight_kg','Gemeten gewicht (kg)','Bijv. 77,5'),el('small','Garmin heeft voorrang als op dezelfde datum een geldige Garmin-weegmeting aanwezig is. Meet bij voorkeur onder vergelijkbare omstandigheden.'));
 if(type==='nutrition'){
  sheet.append(field('kcal','Calorieën (kcal)','Dagtotaal'),field('protein_g','Eiwit (g)','Dagtotaal'));
  const check=el('input');check.type='checkbox';check.checked=p.complete===true;check.style.width='auto';check.onchange=()=>p.complete=check.checked;const l=el('label',undefined,'tx-confirm-row');l.append(check,el('span','Volledig dagtotaal (beide waarden)'));sheet.append(l,el('small','Een aanvulling vervangt het dagtotaal in de analyse; eerdere versies blijven bewaard. Onvolledige dagen tellen niet mee in gemiddelden.'));
 }
 if(type==='phase'){p.phase=p.phase||'maintenance';sheet.append(rcLabel('Voedingsfase',sel(boPhases,p.phase,x=>p.phase=x)),field('kcal_target','Eigen caloriedoel (optioneel)','kcal per dag'),field('protein_target','Eigen eiwitdoel (optioneel)','g per dag'),el('small','Je kiest zelf doelen; de app schrijft geen caloriebeperking of overschot voor.'))}
 const note=area(p.note||'',x=>p.note=x);note.maxLength=250;sheet.append(rcLabel('Notitie',note),error,btn('Lokaal opslaan',()=>{try{if(scope!==rcScope())throw Error('Account gewijzigd.');const rows=boRead(scope);if(rows.length>=3000)throw Error('Registratielimiet bereikt. Exporteer eerst.');const entry=boClean({event_id:crypto.randomUUID(),record_date:v.date,event_type:type,recorded_at:new Date().toISOString(),payload:p,cloud:false});boWrite(scope,[...rows,entry]);if(typeof csSchedule==='function')csSchedule();boStatus('Lokaal opgeslagen.');close();boRender()}catch(e){error.textContent=e.message||'Opslaan mislukt.'}},'primary full'));
}
function boWeightRows(rows,garmin,today=localDate()){
 const m=new Map();for(const r of boDaily(rows,'weight'))if(r.record_date<=today){const v=boNum(r.payload.weight_kg,20,350);if(v!==null)m.set(r.record_date,{date:r.record_date,value:v,source:'Handmatig'})}
 const sorted=garmin.slice().sort((a,b)=>a.record_date.localeCompare(b.record_date)||String(a.payload?.measured_at||'').localeCompare(String(b.payload?.measured_at||'')));
 for(const r of sorted){if(r.record_date>today)continue;const v=boNum(r.payload?.weight_kg,20,350);if(v!==null)m.set(r.record_date,{date:r.record_date,value:v,source:'Garmin'})}
 return [...m.values()].sort((a,b)=>a.date.localeCompare(b.date))
}
function boWeightStats(rows,today){
 const weeks=[0,7,14].map(offset=>{const a=rows.filter(r=>r.date>=dAdd(today,-offset-6)&&r.date<=dAdd(today,-offset));return {n:a.length,mean:a.length>=3?a.reduce((s,r)=>s+r.value,0)/a.length:null,sources:[...new Set(a.map(r=>r.source))]}});
 const comparable=weeks.every(w=>w.mean!==null)&&new Set(weeks.flatMap(w=>w.sources)).size===1;
 return {weeks,plateau:comparable?Math.max(...weeks.map(w=>w.mean))-Math.min(...weeks.map(w=>w.mean))<=0.2:null};
}
function boNutritionStats(rows,today,offset=0){
 const all=boDaily(rows,'nutrition').filter(r=>r.record_date>=dAdd(today,-offset-6)&&r.record_date<=dAdd(today,-offset)),valid=all.filter(r=>r.payload.complete&&r.payload.kcal!==null&&r.payload.protein_g!==null);
 return {logged:all.length,n:valid.length,kcal:valid.length>=3?valid.reduce((s,r)=>s+r.payload.kcal,0)/valid.length:null,protein:valid.length>=3?valid.reduce((s,r)=>s+r.payload.protein_g,0)/valid.length:null}
}
function boGet(){return boRead().map(boClean)}
function boOpen(){bfPage='body';changeTab('history');window.scrollTo(0,0)}
function boOverview(rows){
 const today=localDate(),weights=boWeightRows(rows,bfRows('weight')),latest=weights.at(-1),stats=boWeightStats(weights,today),[a,b,c]=stats.weeks,goal=boNum(bgRows[0]?.profile?.target_weight,20,350),card=dCard('Gewichtstrend','Garmin en handmatige metingen; maximaal één waarde per dag, Garmin heeft voorrang.');
 card.append(dGrid(dTile('Laatste meting',latest?bfFmt(latest.value,'kg'):'—',latest?dateFmt(latest.date)+' · '+latest.source:'Geen meting'),dTile('Streefgewicht',goal===null?'—':bfFmt(goal,'kg'),'Uit je actieve doelen'),dTile('7-daags gemiddelde',a.mean===null?'—':bfFmt(a.mean,'kg'),a.n+' meetdagen'),dTile('Vorige 7 dagen',b.mean===null?'—':bfFmt(b.mean,'kg'),b.n+' meetdagen')));
 if(a.mean!==null&&b.mean!==null)card.append(el('small','Verschil weekgemiddelden: '+bfFmt(a.mean-b.mean,'kg')+'. '+(new Set([...a.sources,...b.sources]).size>1?'Gemengde meetbronnen: wees voorzichtig met vergelijken.':'Meetomstandigheden blijven van invloed.')));
 card.append(el('p',stats.plateau===true?'Mogelijk stabiel gewicht: drie weekgemiddelden liggen binnen 0,2 kg van elkaar. Dit is een signaal om je registratie te bekijken, geen bewijs van een fysiologisch plateau.':stats.plateau===false?'Geen stabiel gewicht volgens deze eenvoudige drie-wekenregel.':'Nog onvoldoende vergelijkbare metingen voor een plateau-inschatting.','muted'));
 if(weights.length>=2){const m=new Map(weights.map(x=>[x.date,x.value]));card.append(bfSeries('Gewichtsontwikkeling','Laatste '+bfDays+' dagen · meetpunten, geen verzonnen waarden.',bfDaily(bfRange(bfDays),d=>m.get(d)??null),'kg','#baff00'))}
 card.append(btn('+ Gewicht registreren',()=>boModal('weight'),'primary full'));return card
}
function boFood(rows){
 const today=localDate(),entry=boDaily(rows,'nutrition').find(r=>r.record_date===today),phase=boSorted(rows,'phase').filter(r=>r.record_date<=today).at(-1),a=boNutritionStats(rows,today),b=boNutritionStats(rows,today,7),c=dCard('Voeding & fase','Handmatig geregistreerde dagtotalen, geen automatische voedingsschattingen.');
 c.append(dGrid(dTile('Vandaag kcal',entry?.payload.kcal==null?'—':bfFmt(entry.payload.kcal,'kcal'),entry?.payload.complete?'Volledig dagtotaal':'Onvolledig / onbekend'),dTile('Vandaag eiwit',entry?.payload.protein_g==null?'—':bfFmt(entry.payload.protein_g,'g')),dTile('Gem. kcal · 7 dagen',a.kcal===null?'—':bfFmt(a.kcal,'kcal'),a.n+' volledige dagen'),dTile('Gem. eiwit · 7 dagen',a.protein===null?'—':bfFmt(a.protein,'g'),a.n+' volledige dagen')));
 c.append(el('small','Vorige week: '+(b.kcal===null?'onvoldoende volledige dagen':bfFmt(b.kcal,'kcal')+' · '+bfFmt(b.protein,'g'))+'. Minimaal 3 volledige dagen voor een gemiddelde; geen extrapolatie naar ontbrekende dagen.'));
 c.append(btn(entry?'Voeding vandaag aanvullen':'+ Voeding registreren',()=>boModal('nutrition',entry),'primary full'));
 c.append(el('h3','Actieve voedingsfase'),el('p',phase?boPhases.find(x=>x[0]===phase.payload.phase)?.[1]+' · sinds '+dateFmt(phase.record_date):'Nog geen fase vastgelegd.'));
 if(phase)c.append(dGrid(dTile('Eigen caloriedoel',phase.payload.kcal_target===null?'—':bfFmt(phase.payload.kcal_target,'kcal')),dTile('Eigen eiwitdoel',phase.payload.protein_target===null?'—':bfFmt(phase.payload.protein_target,'g'))));
 c.append(btn('Nieuwe voedingsfase',()=>boModal('phase'),'full'));return c
}
function boHistory(rows){
 const c=dCard('Registratiehistorie','Nieuwste observaties en versies eerst.'),sorted=rows.slice().sort((a,b)=>b.record_date.localeCompare(a.record_date)||b.recorded_at.localeCompare(a.recorded_at));
 for(const type of ['weight','nutrition','phase']){const d=el('details'),items=sorted.filter(r=>r.event_type===type);d.append(el('summary',boNames[type]+' ('+items.length+')'));for(const r of items.slice(0,30)){const p=r.payload,item=el('div',undefined,'d-insight');item.append(el('strong',dateFmt(r.record_date)+(r.cloud?' · cloud':' · lokaal')),el('small',type==='weight'?bfFmt(p.weight_kg,'kg'):type==='nutrition'?[p.kcal===null?'—':bfFmt(p.kcal,'kcal'),p.protein_g===null?'—':bfFmt(p.protein_g,'g'),p.complete?'volledig':'onvolledig'].join(' · '):boPhases.find(x=>x[0]===p.phase)?.[1]||'Fase'));if(p.note)item.append(el('p',p.note));item.append(btn('Verwijder '+boNames[type].toLowerCase()+'registratie',()=>boRemove(r),'full'));d.append(item)}c.append(d)}
 return c
}
function boCloud(rows){const c=dCard('Voeding & gewicht · privacy');c.append(el('small',rows.filter(r=>!r.cloud).length+' alleen lokaal · '+rows.filter(r=>r.cloud).length+' eerder gesynchroniseerd. Geen automatische upload.'));
 if(bfToken){const pull=btn('Voedingshistorie ophalen',()=>boSync(false),'full'),sync=btn('Voeding en gewicht synchroniseren',()=>boSync(true),'primary full');pull.disabled=sync.disabled=boBusy;c.append(pull,sync)}else c.append(el('small','Gastgegevens blijven apart van je account. Log in vóór je gegevens wilt delen.'));
 c.append(btn('Exporteer voeding en gewicht (JSON)',()=>download('benfitness-body-'+localDate()+'.json',JSON.stringify({app:'BenFitness',version:1,body:rows.map(({cloud,...r})=>r)},null,2),'application/json'),'full'));
 if(boScopeAt===rcScope()&&boMessage)c.append(el('p',boMessage,'muted'));return c}
function boPage(){let rows;try{rows=boGet()}catch{app.append(el('p','Registraties konden niet worden gelezen. Er is niets overschreven.','empty'));return}app.append(boOverview(rows),boFood(rows),p8WeightCard(boNum(bgRows[0]?.profile?.target_weight,20,350)),rcTrainingLoad(),boHistory(rows),boCloud(rows))}
const boOldToday=p8Today;
p8Today=function(){boOldToday();const c=dCard('Gewicht & voeding');try{const rows=boGet(),last=boWeightRows(rows,bfRows('weight')).at(-1),food=boDaily(rows,'nutrition').find(r=>r.record_date===localDate());c.append(dGrid(dTile('Laatste gewicht',last?bfFmt(last.value,'kg'):'—',last?dateFmt(last.date)+' · '+last.source:'Geen meting'),dTile('Voeding vandaag',food?.payload.kcal==null?'—':bfFmt(food.payload.kcal,'kcal'),food?.payload.complete?'Volledig':'Onvolledig / onbekend')))}catch{c.append(el('small','Lokale gegevens onleesbaar.'))}c.append(btn('Gewicht & voeding bekijken',boOpen,'full'));app.append(c)};

async function boFetch(scope,gen){
 const rows=[];
 for(let off=0;off<3000;off+=250){const q=new URLSearchParams({select:'event_id,record_date,event_type,recorded_at,payload',user_id:'eq.'+bcOwner,order:'record_date.desc,recorded_at.desc,event_id.desc',limit:'250',offset:String(off)});const res=await fetch(bfURL+'/rest/v1/benfitness_body_events?'+q,{headers:bfHeaders(bfToken),cache:'no-store',signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('Voedings- en gewichtsgegevens ophalen mislukt (HTTP '+res.status+').');if(scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie gewijzigd.');const part=await res.json();if(!Array.isArray(part))throw Error('Onverwacht cloudantwoord.');rows.push(...part.map(r=>boClean({...r,cloud:true})));if(part.length<250)return rows}
 throw Error('Meer dan 3000 cloudregistraties; geen lokale wijzigingen.');
}
async function boSync(upload,central=false){
 if(boBusy||!bfToken||!bcOwner)return false;
 const scope=rcScope(),gen=bfGeneration;
 if(upload&&central&&!csEnabled())return false;
 if(upload&&!central&&!confirm('Synchroniseer alle nog lokale voedings-, gewichts- en faseregistraties van dit account met je privé-cloud? Deze persoonlijke gegevens kunnen daarna worden gebruikt in je bestaande automatische en handmatige AI-analyses. Er wordt nu geen betaalde analyse gestart.'))return;
 boBusy=true;boStatus('Voedings- en gewichtsgegevens laden…');boRender();
 try{
  if(!await bcToken()||scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie verlopen.');
  let remote=await boFetch(scope,gen),map=new Map(remote.map(r=>[r.event_id,r]));
  const pending=boRead(scope).filter(r=>!r.cloud).map(boClean);
  if(upload){
   csEventMerge(remote,pending,boClean);
   const send=pending.filter(r=>!map.has(r.event_id));
   for(let i=0;i<send.length;i+=50){
    if(scope!==rcScope()||gen!==bfGeneration||(central&&!csEnabled()))throw Error('Sessie of toestemming gewijzigd.');
    const body=send.slice(i,i+50).map(({cloud,...r})=>({...r,user_id:bcOwner}));
    const res=await fetch(bfURL+'/rest/v1/benfitness_body_events?on_conflict=user_id,event_id',{method:'POST',headers:{...bfHeaders(bfToken),Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    if(!res.ok)throw Error('Upload mislukt (HTTP '+res.status+'). Lokale registraties blijven behouden.');
   }
   remote=await boFetch(scope,gen);map=new Map(remote.map(r=>[r.event_id,r]));
  }
  if(scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie gewijzigd.');
  const merged=csEventMerge(remote,boRead(scope),boClean);const current=merged.filter(r=>!r.cloud);boWrite(scope,merged);boStatus('Voedings- en gewichtshistorie geladen · '+remote.length+' cloudregistraties · '+current.length+' alleen lokaal.');return true;
 }catch(e){if(scope===rcScope()&&gen===bfGeneration)boStatus(e.message||'Synchronisatie mislukt.');return false}
 finally{boBusy=false;boRender()}
}
async function boRemove(entry){
 if(boBusy)return;
 const scope=rcScope(),gen=bfGeneration;
 if(!confirm(entry.cloud?'Deze registratie uit de cloud én van dit apparaat verwijderen? Eerdere AI-rapporten worden niet gewijzigd.':'Deze lokale registratie verwijderen?'))return;
 try{
  if(entry.cloud){boBusy=true;if(!bfToken||!await bcToken()||scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie verlopen.');
   const q=new URLSearchParams({event_id:'eq.'+entry.event_id,user_id:'eq.'+bcOwner});const res=await fetch(bfURL+'/rest/v1/benfitness_body_events?'+q,{method:'DELETE',headers:bfHeaders(bfToken),signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('Cloudverwijdering mislukt; lokale registratie behouden.');if(scope!==rcScope()||gen!==bfGeneration)throw Error('Sessie gewijzigd.')}
  boWrite(scope,boRead(scope).filter(r=>r.event_id!==entry.event_id));boStatus('Registratie verwijderd.');
 }catch(e){if(scope===rcScope())boStatus(e.message||'Verwijderen mislukt.')}finally{boBusy=false;boRender()}
}
