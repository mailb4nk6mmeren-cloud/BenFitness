/* 9.0: chat uses the existing paid-analysis budget; memory/actions are explicit user records. */
const pcEndpoint=bfURL+'/functions/v1/benfitness-ai-coach';
let pcDialog=null;
function pcSignalRows(){
 const signals=[];
 try{
  const w=boWeightStats(boWeightRows(boGet(),bfRows('weight')),localDate());
  if(w.plateau===true)signals.push('Gewicht: drie vergelijkbare weekgemiddelden liggen binnen 0,2 kg. Bekijk je voedings- en meetregistratie; dit bewijst geen fysiologisch plateau.');
 }catch{}
 try{
  const d=localDate(),today=rcDaily(rcRead().map(rcClean)).find(x=>x.record_date===d)?.payload;
  if(today&&(today.energy!=null&&today.energy<=2||today.recovery!=null&&today.recovery<=2||today.soreness!=null&&today.soreness>=4||today.stress!=null&&today.stress>=4))signals.push('Herstel: je check-in bevat aandachtspunten. Beoordeel je belastbaarheid voordat je de training verzwaart.');
  const h=rcHrvBaseline(rcMetricRows(bfRows('hrv'),bfHrv,1,300,d),d);
  if(h.fresh&&h.latest&&h.median!==null&&h.latest.value<h.median*0.8)signals.push('HRV: laatste nacht ligt meer dan 20% onder je eerdere mediaan. Eén afwijking is geen diagnose; kijk ook naar slaap, klachten en ervaren herstel.');
  const s=rcSleepTrend(rcMetricRows(bfRows('sleep'),bfSleep,0.01,24,d),d);
  if(s.mean!==null&&s.prior!==null&&s.mean<s.prior-1)signals.push('Slaap: het recente weekgemiddelde ligt meer dan één uur onder de vorige week. Controleer meetdekking en herstel.');
 }catch{}
 try{
  const data=dData().rows,w=bfRange(7),p=bfRange(7,7),a=dStats(dBetween(data,w)).sets,b=dStats(dBetween(data,p)).sets;
  if(b>=10&&a>=b*1.3)signals.push('Kracht: in de laatste 7 dagen zijn minstens 30% meer werksets geregistreerd dan in de voorafgaande week. Dit kan ook door registratieverschillen komen.');
 }catch{}
 if(bfToken&&bfLoaded&&!bfGarminImportFresh())signals.push('Garmin: laatste serverimport mogelijk verouderd. Gebruik oude metingen niet als actuele herstelstatus.');
 return signals;
}
function pcSignalsCard(){
 const c=dCard('Coachsignalen','Vaste lokale regels, geen betaalde AI-aanroep. Geen medische readiness-score.');
 const signals=pcSignalRows();
 if(signals.length)for(const text of signals)c.append(el('p',text,'d-insight'));
 else c.append(el('small','Geen signalen op basis van de beschikbare registraties. Ontbrekende data betekenen niet dat alles in orde is.'));
 return c;
}
async function pcJSON(path,options={},token=bfToken){
 const res=await fetch(path,{...options,headers:{...bfHeaders(token),...(options.headers||{})},cache:'no-store',signal:AbortSignal.timeout(options.timeout||20000)});
 let data=null;try{data=await res.json()}catch{}
 if(!res.ok||data?.ok===false)throw Error(data?.message||'Verzoek mislukt (HTTP '+res.status+').');
 return data;
}
function pcOpen(){
 if(!bfToken||!bcOwner){p8Go('profile');return}
 if(pcDialog)return;
 const gen=bfGeneration,owner=bcOwner,scope=()=>gen===bfGeneration&&owner===bcOwner&&!!bfToken;
 const {sheet,close:originalClose}=modal('Persoonlijke coachchat');
 const close=()=>{pcDialog=null;originalClose()};
 pcDialog={close};const body=el('div'),heading=sheet.firstElementChild;
 if(heading){const b=heading.querySelector('button');if(b)b.onclick=close}
 // Modal close by Escape/backdrop is owned by shared modal; clear stale handle on next open.
 sheet.append(body);
 let busy=false,message='',draft='',history=[],memory=[],usage=null,loaded=false;
 const alive=()=>scope()&&sheet.isConnected;
 const base=bfURL+'/rest/v1/',own='user_id=eq.'+encodeURIComponent(owner);
 const call=(action,extra={})=>pcJSON(pcEndpoint,{method:'POST',body:JSON.stringify({action,...extra}),timeout:130000});
 async function load(){
  const q='select=id,question,report,status,error_message,started_at&'+own+'&kind=eq.chat&question=not.is.null&order=started_at.desc,id.desc&limit=30';
  const m='select=id,kind,content,state,outcome,created_at,updated_at&'+own+'&order=updated_at.desc,id.desc&limit=100';
  const [a,b,c]=await Promise.allSettled([pcJSON(base+'benfitness_coach_reports?'+q),pcJSON(base+'benfitness_coach_memory?'+m),call('usage')]);
  if(!alive())return;
  if(a.status==='fulfilled'&&Array.isArray(a.value))history=a.value.filter(r=>typeof r.question==='string');else throw Error('Gespreksgeschiedenis niet geladen.');
  if(b.status==='fulfilled'&&Array.isArray(b.value))memory=b.value;else throw Error('Coachgeheugen niet geladen.');
  usage=c.status==='fulfilled'?c.value?.usage:null;loaded=true;
 }
 async function run(fn){
  if(busy||!alive())return;
  busy=true;message='';paint();
  try{if(!await bcToken()||!alive())throw Error('Sessie verlopen.');await fn()}catch(e){if(alive())message=String(e.message||'Verzoek mislukt.').slice(0,300)}
  finally{busy=false;if(alive())paint()}
 }
 function memoryModal(item=null,kind='note'){
  if(busy||!alive())return;
  const {sheet:s,close:c}=modal(item?'Advies opvolgen':kind==='note'?'Coachnotitie opslaan':'Advies vastleggen');
  let value=item?.outcome||'',state=item?.state||'open';
  const input=area(value,v=>value=v);input.maxLength=item?400:600;
  if(item)s.append(el('p',item.content),rcLabel('Status',sel([['open','Open'],['done','Uitgevoerd'],['dismissed','Niet opgevolgd']],state,v=>state=v)));
  s.append(rcLabel(item?'Resultaat / terugkoppeling':'Tekst',input),el('small','Deze tekst wordt privé in de cloud opgeslagen en kan worden gebruikt in toekomstige AI-analyses. Een advies wijzigen past je trainingsschema niet aan.'),btn('Opslaan',()=>{
   const v=value.trim();if(!item&&!v)return;if(!confirm('Opslaan in je coachgeheugen? Deze tekst kan aan de AI-coach worden meegegeven.'))return;c();
   run(async()=>{if(item){await pcJSON(base+'benfitness_coach_memory?'+own+'&id=eq.'+encodeURIComponent(item.id),{method:'PATCH',body:JSON.stringify({state,outcome:v.slice(0,400),updated_at:new Date().toISOString()})})}else{await pcJSON(base+'benfitness_coach_memory',{method:'POST',body:JSON.stringify({user_id:owner,kind,content:v.slice(0,600)})})}await load();message='Coachgeheugen opgeslagen.'});
  },'primary full'));
 }
 async function send(){
  const question=draft.trim();if(!question||question.length>1200||!loaded)return;
  if(usage&&usage.used>=usage.limit){message='Maandlimiet bereikt.';paint();return}
  if(!confirm('Deze vraag telt als één betaalde AI-aanvraag binnen de gedeelde maandlimiet. Je vraag, recente chat, coachgeheugen, beschikbare cloudgegevens, trainingsschema en recente lokale trainingen, klachtobservaties en trainingsafwijkingen (zoals ziekte) worden als beperkte context naar OpenAI gestuurd. Doorgaan?'))return;
  // No automatic Garmin refresh here: allow an explicit informed choice without extra upstream token requests.
  if(!bfGarminImportFresh()&&!confirm('Garmin-import is mogelijk verouderd. Toch antwoorden met de laatst beschikbare gegevens?'))return;
  const requestId=crypto.randomUUID();
  await run(async()=>{const pre=await csPreflight(bfGeneration);if(pre.cancelled||!alive())return;if(!pre.ok&&!confirm(pre.reason+' Toch een betaalde vraag stellen met de beschikbare gegevens?')){message='Geannuleerd; geen betaalde aanvraag.';return}const request=acFitRequest({question,request_id:requestId,consent:true,plan:acRequestPlan(),training_outcomes:acLocalOutcomes(),recent_workouts:acRecentWorkouts(),recent_complaints:acRecentComplaints()});await call('chat',request);draft='';await load();message='Antwoord opgeslagen.'});
 }
 function paint(){
  if(!alive())return;body.replaceChildren();
  const usageText=usage?usage.used+' / '+usage.limit+' gereserveerde AI-aanvragen · '+usage.month:'Maandgebruik nog niet geladen';
  body.append(el('small',usageText),el('small','Chat en rapporten delen dezelfde maandlimiet. Alleen een bevestigde vraag start een betaalde aanroep.'));
  const chat=el('div',undefined,'pc-history');
  if(!history.length)chat.append(el('p',loaded?'Nog geen vragen opgeslagen.':'Gespreksgeschiedenis laden…','muted'));
  for(const item of history.slice().reverse()){
   const q=el('div',undefined,'pc-question');q.append(el('small',new Date(item.started_at).toLocaleString('nl-NL')),el('p',item.question));chat.append(q);
   const answer=el('div',undefined,'pc-answer');answer.append(el('strong','Coach'),bfEvidenceChatBody(item.report||item.error_message||(item.status==='pending'?'Nog in behandeling.':'Geen antwoord beschikbaar.')));chat.append(answer);
  }
  body.append(chat);
  const a=area(draft,v=>{draft=v;sendButton.disabled=busy||!loaded||!draft.trim()||draft.length>1200||!!usage&&usage.used>=usage.limit});a.maxLength=1200;a.placeholder='Bijv. hoe kan ik mijn borsttraining aanpassen?';
  const sendButton=btn(busy?'Bezig…':'Vraag aan coach',send,'primary full');sendButton.disabled=busy||!loaded||!draft.trim()||!!usage&&usage.used>=usage.limit;a.disabled=busy;
  body.append(rcLabel('Jouw vraag',a),sendButton);
  if(message){const m=el('p',message,'muted');m.setAttribute('role','status');body.append(m)}
  const refresh=btn('Coachgegevens vernieuwen',()=>run(load),'full');refresh.disabled=busy;body.append(refresh);
  const clear=btn('Wis chatinhoud',()=>{if(!confirm('Alle opgeslagen chatvragen en antwoorden wissen? Kostenreserveringen en eerder gegenereerde rapporten blijven behouden.'))return;run(async()=>{await call('clear_chat',{consent:true});await load();message='Chatinhoud gewist.'})},'full');clear.disabled=busy||!history.length;body.append(clear);
  const c=dCard('Coachgeheugen & adviesopvolging','Sla zelf feiten of concrete adviezen op. De coach kan deze later meenemen; het schema verandert niet automatisch.');
  const note=btn('+ Coachnotitie',()=>memoryModal(null,'note'),'full'),action=btn('+ Advies vastleggen',()=>memoryModal(null,'action'),'full');note.disabled=action.disabled=busy||!loaded;c.append(note,action);
  for(const item of memory){
   const line=el('div',undefined,'d-insight');line.append(el('small',item.kind==='note'?'Notitie':item.state==='done'?'Uitgevoerd':item.state==='dismissed'?'Niet opgevolgd':'Open advies'),el('p',item.content));
   if(item.outcome)line.append(el('small','Terugkoppeling: '+item.outcome));
   if(item.kind==='action'){const b=btn('Advies opvolgen',()=>memoryModal(item),'full');b.disabled=busy;line.append(b)}
   const del=btn('Verwijder geheugenitem',()=>{if(!confirm('Dit geheugenitem verwijderen? Eerdere rapporten worden niet gewijzigd.'))return;run(async()=>{await pcJSON(base+'benfitness_coach_memory?'+own+'&id=eq.'+encodeURIComponent(item.id),{method:'DELETE'});await load();message='Geheugenitem verwijderd.'})},'full');del.disabled=busy;line.append(del);c.append(line);
  }
  body.append(c);
 }
 pcDialog={close,sheet};paint();run(load);
}
const pcOpenOriginal=pcOpen;
pcOpen=function(){if(pcDialog&&!pcDialog.sheet?.isConnected)pcDialog=null;pcOpenOriginal()};
const pcResetOriginal=bfResetLocal;
bfResetLocal=function(){if(pcDialog){pcDialog.close();pcDialog=null}pcResetOriginal()};
const pcCoachOriginal=bcCoach;
bcCoach=function(){
 if(bfToken){const c=dCard('Intelligent Personal Coach','Stel vragen, bewaar belangrijke coachcontext en volg adviezen op.');c.append(btn('Open coachchat',pcOpen,'primary full'),el('small','Geen automatische betaalde chat. Iedere vraag vereist toestemming.'));app.append(c,pcSignalsCard())}
 pcCoachOriginal();
};
const pcTodayOriginal=p8Today;
p8Today=function(){pcTodayOriginal();const c=pcSignalsCard();if(bfToken)c.append(btn('Vraag je coach',pcOpen,'full'));app.append(c)};
