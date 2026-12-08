/* 8.2 — explicit work-set confirmation and fast training UI. Existing historical workouts remain compatible. */
/* Warm-ups are stored separately from work sets, including in cloud payloads. */
function txExportRows(rows,s){return (rows||[]).map((r,i)=>({set:i+1,kg:r.kg,reps:r.reps,rir:r.rir,done:savedSet(s,r)})).filter(r=>r.kg!==''||r.reps!==''||r.done)}
function txImportRows(values,finished,limit=500,strict=false){
 if(!Array.isArray(values))return [];
 const rows=[],used=new Set();
 for(const [i,r] of values.entries()){
  if(!r||typeof r!=='object')throw Error('Ongeldige set');
  const n=Number(r.set??(strict?NaN:i+1));
  if(!Number.isInteger(n)||n<1||n>limit||used.has(n)||(strict&&(!validSet(r)||r.done!==true)))throw Error('Ongeldige setpositie');
  used.add(n);while(rows.length<n)rows.push(blank());
  rows[n-1]={kg:r.kg??'',reps:r.reps??'',rir:r.rir??'',done:r.done!==false&&validSet(r),...(finished&&r.done===false?{excluded:true}:{})};
 }
 return rows
}
function txWarmups(e){return Array.isArray(e.warmups)?e.warmups:[]}
function txAllRows(e){return [...txWarmups(e),...(e.rows||[])]}
function txWarmCount(s){return (s.ex||[]).flatMap(txWarmups).filter(r=>savedSet(s,r)).length}
function txWarmPanel(e,s,updateProgress){
 const panel=el('details',undefined,'tx-warm-panel'),rows=txWarmups(e);
 panel.open=rows.length>0;
 panel.append(el('summary','Warming-up · '+rows.filter(r=>savedSet(s,r)).length+'/'+rows.length),el('small','Apart geregistreerd; telt niet mee voor werksets, progressie, PR’s of werksetvolume.'));
 for(const [i,r] of rows.entries()){
  const gr=el('div',undefined,'tx-set-grid'),info=el('div',undefined,'tx-prev-cell');info.append(el('strong','W'+(i+1)),el('small','Warming-up'));
  const label=e.name+' warming-up '+(i+1),stateText=el('small','','tx-set-state');
  const refresh=()=>{const done=savedSet(s,r);toggle.textContent=done?'✓':'○';toggle.setAttribute('aria-pressed',String(done));toggle.disabled=s.finished||!validSet(r);toggle.classList.toggle('active',done);stateText.textContent=done?'Uitgevoerd':s.finished?'Niet uitgevoerd':validSet(r)?'Ingevuld · onbevestigd':'Nog niet ingevuld';panel.querySelector('summary').textContent='Warming-up · '+rows.filter(x=>savedSet(s,x)).length+'/'+rows.length;updateProgress()};
  const edit=(field,v)=>{if(s.finished||String(r[field]??'')===String(v))return;r[field]=v;r.done=false;delete r.excluded;save();refresh()};
  const kg=inp(r.kg,v=>edit('kg',v),{type:'text',inputMode:'decimal',placeholder:'kg',ariaLabel:label+' kg'});
  const reps=repButton(r.reps,v=>{edit('reps',v);render()},label);
  const rir=inp(r.rir,v=>edit('rir',v),{type:'number',inputMode:'numeric',min:'0',max:'10',placeholder:'–',ariaLabel:label+' RIR'});
  const toggle=btn('○',()=>{if(s.finished||!validSet(r))return;const old={...r},on=!savedSet(s,r);r.done=on;if(on)delete r.excluded;else r.excluded=true;if(!save()){Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,old);showError('Warming-up niet opgeslagen.');return}refresh();if(on&&txAutoRest())p8TimerStart(e)},'tx-set-toggle');
  toggle.setAttribute('aria-label',label+' uitgevoerd');kg.disabled=reps.disabled=rir.disabled=s.finished;gr.append(info,kg,reps,rir,toggle,stateText);panel.append(gr);refresh();
 }
 if(!s.finished){const addSet=btn('+ Warming-upset',()=>{if(rows.length>=20)return;if(!Array.isArray(e.warmups))e.warmups=[];e.warmups.push(blank());if(!save()){e.warmups.pop();showError('Warming-up niet toegevoegd.');return}render()},'full');addSet.disabled=rows.length>=20;panel.append(addSet);
 if(rows.length)panel.append(btn('− Laatste warming-upset',()=>{const r=rows.at(-1);if((marked(r)||validSet(r))&&!confirm('Laatste warming-upset verwijderen?'))return;rows.pop();if(!save()){rows.push(r);showError('Warming-up niet verwijderd.');return}render()},'full'))}
 return panel
}
const txTimerPref='benfitness-auto-rest-v1';
function txAutoRest(){try{return localStorage.getItem(txTimerPref)==='1'}catch{return false}}
function txSetAutoRest(on){try{localStorage.setItem(txTimerPref,on?'1':'0')}catch{status('Timerinstelling kon niet worden opgeslagen.')}}
function txPrevious(e,s){
 const matches=Object.entries(state.logs).filter(([k,w])=>w!==s&&finishedLike(w)&&w.date<s.date).sort((a,b)=>b[1].date.localeCompare(a[1].date)||String(b[1].finishedAt||'').localeCompare(String(a[1].finishedAt||'')));
 for(const [,w] of matches){const hit=(w.ex||[]).find(x=>x.id===e.id);if(!hit)continue;const rows=(hit.rows||[]).map(r=>savedSet(w,r)?r:null);if(rows.some(Boolean))return {date:w.date,rows,exercise:hit}}
 return null;
}
fxPrevious=txPrevious;
fxWeightChanges=function(e,previous){return e.rows.flatMap((r,i)=>{const v=previous.rows[i];return !marked(r)&&v&&validWeight(v.kg)&&String(r.kg??'')!==String(v.kg)?[{r,kg:v.kg}]:[]})};
function txRange(v,min=1){const m=String(v??'').trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);if(!m)return null;const a=Number(m[1]),b=Number(m[2]||m[1]);return a>=min&&b>=a&&b<=100?[a,b]:null}
function txSuggestion(e,s,prev){
 if(dMode(e)!=='load')return 'Geen gewichtsadvies voor dit belastingstype.';
 if(!prev)return 'Nog geen vergelijkbare afgeronde training.';
 const range=txRange(e.reps),target=txRange(e.rir,0),rows=prev.rows.filter(Boolean);
 if(!range||!target||!rows.length||rows.length!==e.rows.length||prev.rows.length!==e.rows.length||rows.some(r=>num(r.kg)<=0))return 'Onvoldoende vergelijkbare sets of doelen voor een gewichtsadvies.';
 if(!prev.exercise?.reps)return 'Vorig herhalingsdoel ontbreekt; houd het gewicht voorlopig gelijk.';
 if(String(prev.exercise.reps)!==String(e.reps))return 'Ander herhalingsdoel dan vorige training; vergelijk voorzichtig.';
 const history=Object.values(state.logs).filter(w=>w!==s&&w.date===prev.date&&finishedLike(w)&&(w.ex||[]).some(x=>x.id===e.id));
 if(history.length!==1)return 'Meerdere vergelijkbare trainingen op dezelfde datum; geen automatisch voorstel.';
 const symptom=[s.pain,s.nextPain,history[0]?.pain,history[0]?.nextPain].some(v=>Number.isFinite(num(v))&&num(v)>0);
 if(symptom)return 'Klachten geregistreerd: verhoog niet op basis van deze regel; beoordeel eerst je belastbaarheid.';
 if(rows.some(r=>!Number.isFinite(num(r.rir))||num(r.rir)<0||num(r.rir)>10))return 'RIR ontbreekt: houd het gewicht voorlopig gelijk en beoordeel de uitvoering.';
 if(rows.some(r=>num(r.reps)<range[0]||num(r.rir)<target[0]))return 'Houd het gewicht gelijk of verlaag indien nodig; het vorige doel was nog niet comfortabel gehaald.';
 if(rows.every(r=>num(r.reps)>=range[1]&&num(r.rir)>=target[0]))return 'Alle sets bereikten de bovengrens met voldoende RIR. Overweeg de kleinste beschikbare gewichtsstap, alleen bij goed herstel en klachtenvrije uitvoering.';
 return 'Houd het gewicht gelijk en probeer binnen het doelbereik meer herhalingen te halen.';
}
function txSetText(r){return (r.kg===''?'–':r.kg)+' kg × '+(r.reps||'–')+(r.rir!==''&&r.rir!=null?' · RIR '+r.rir:'')}
function txFinish(s,outcome=null){
 if(s.finished)return;
 if(s.type!=='strength'){finishWorkout(s,false);return}
 document.activeElement?.blur();
 const entries=s.ex.flatMap(e=>[...txWarmups(e).map((r,i)=>({e,r,i,warm:true})),...e.rows.map((r,i)=>({e,r,i,warm:false}))]).filter(x=>validSet(x.r));
 if(!entries.length){let {sheet,close}=modal('Nog geen geldige sets');sheet.append(el('p','Vul voor minstens één uitgevoerde werkset of warming-upset gewicht en herhalingen in.'),btn('Terug',close,'primary full'));return}
 let {sheet,close}=modal('Bevestig uitgevoerde sets'),picked=new Set(entries.filter(x=>marked(x.r)&&!x.r.excluded).map(x=>x.r)),checks=[];
 const total=el('p','','muted'),submit=btn('Bevestig en sla workout op',()=>{if(!picked.size)return;close();txCommit(s,picked,outcome)},'primary full');
 const refresh=()=>{total.textContent=picked.size+' van '+entries.length+' geldige sets geselecteerd. Niet-geselecteerde sets blijven lokaal bewaard maar tellen niet mee. Warming-ups tellen niet als werksets.';submit.disabled=!picked.size;checks.forEach(([r,c])=>c.checked=picked.has(r))};
 sheet.append(el('p',s.name+' · Uitvoerdatum: '+dateFmt(s.date)),el('p','Selecteer alleen wat je echt hebt uitgevoerd. Vooraf ingevulde sets zijn niet automatisch uitgevoerd.'),row(btn('Alles uitgevoerd',()=>{entries.forEach(x=>picked.add(x.r));refresh()}),btn('Selectie wissen',()=>{picked.clear();refresh()})),total);
 for(const {e,r,i,warm} of entries){const c=el('input');c.type='checkbox';c.style.width='auto';c.style.minHeight='28px';c.onchange=()=>{if(c.checked)picked.add(r);else picked.delete(r);refresh()};const l=el('label',undefined,'tx-confirm-row');l.append(c,el('span',e.name+' · '+(warm?'warming-up ':'werkset ')+(i+1)+' · '+txSetText(r)));sheet.append(l);checks.push([r,c])}
 sheet.append(submit);refresh();
}
requestFinish=txFinish;
function txCommit(s,picked,outcome=null){
 if(s.finished||!picked.size)return;
 const rows=s.ex.flatMap(txAllRows),snapshot=rows.map(r=>[r,{...r}]),oldFinished=s.finished,oldTime=s.finishedAt,oldCompletion=s.completion;
 for(const r of rows){r.done=picked.has(r)&&validSet(r);if(r.done){delete r.excluded;delete r.plannedCopy}else r.excluded=true}
 if(!rows.some(r=>r.done)){for(const [r,old] of snapshot){Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,old)}return}
 s.finished=true;s.finishedAt=new Date().toISOString();if(outcome)s.completion=outcome;else delete s.completion;
 if(!save()){for(const [r,old] of snapshot){Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,old)}s.finished=oldFinished;if(oldCompletion===undefined)delete s.completion;else s.completion=oldCompletion;if(oldTime===undefined)delete s.finishedAt;else s.finishedAt=oldTime;showError('Workout niet opgeslagen; je invoer is behouden.');return}
 if(p8Timer)p8TimerStop();render();const {sheet,close}=modal('Workout opgeslagen');
 const selected=s.ex.flatMap(e=>e.rows.filter(r=>savedSet(s,r)).map(r=>({e,r}))),volume=selected.filter(x=>dMode(x.e)==='load').reduce((a,x)=>a+num(x.r.kg)*num(x.r.reps),0);
 sheet.append(el('h3',s.name),...(outcome?[el('p',bfOutcomeLabel(outcome),'muted')]:[]),el('p',selected.length+' uitgevoerde werksets · '+txWarmCount(s)+' warming-upsets · '+s.ex.filter(e=>txAllRows(e).some(r=>savedSet(s,r))).length+' oefeningen'),el('p',selected.some(x=>dMode(x.e)==='load'&&num(x.r.kg)>0)?'Extern werksetvolume: '+Math.round(volume*100)/100+' kg (gewicht × reps; alleen externe belasting).':'Geen gemeten extern werksetvolume.','muted'));
 const prs=[];
 for(const e of s.ex){if(dMode(e)!=='load')continue;const old=Object.values(state.logs).filter(w=>w!==s&&finishedLike(w)&&w.date<s.date).flatMap(w=>(w.ex||[]).filter(x=>x.id===e.id).flatMap(x=>x.rows.filter(r=>savedSet(w,r)).map(r=>num(r.kg))));const current=e.rows.filter(r=>savedSet(s,r)).map(r=>num(r.kg));if(old.length&&current.length&&Math.max(...current)>Math.max(...old))prs.push(e.name+' · '+Math.max(...current)+' kg')}
 if(prs.length)sheet.append(el('h3','Nieuwe hoogste geregistreerde gewichten'),...prs.map(p=>el('p',p,'muted')));
 sheet.append(el('small',bfToken&&bcSettings().enabled?'Lokaal opgeslagen; cloudsync volgt volgens je instelling.':'Lokaal opgeslagen; automatische cloudupload niet actief.'),btn('Bekijk trainingslogboek',()=>{close();ulOpen();window.scrollTo(0,0)},'primary full'),btn('Terug naar training',close,'full'));
}
function txReplace(e,s){
 if(s.finished)return;
 if(txAllRows(e).some(r=>marked(r)||String(r.kg??'').trim()||String(r.reps??'').trim()||String(r.rir??'').trim())){alert('Deze oefening bevat invoer. Voeg liever een nieuwe oefening toe zodat bestaande prestaties behouden blijven.');return}
 const {sheet,close}=modal('Vervang oefening');
 const choices=[...catalog().values()].filter(x=>!s.ex.some(y=>y.id===x.id)&&muscleFor(x)===muscleFor(e)&&dMode(x)===dMode(e)).sort((a,b)=>a.name.localeCompare(b.name));
 sheet.append(el('p','Zelfde primaire spiergroep en belastingstype. Controleer apparatuur, techniek en eventuele klachten; alternatieven zijn geen medisch advies. Alleen deze workout verandert.','muted'));
 if(!choices.length)sheet.append(el('p','Geen vergelijkbare alternatieven in je bibliotheek.','empty'));
 for(const x of choices){let button=btn('',()=>{const i=s.ex.indexOf(e);if(i<0||s.finished)return;const replacement={id:x.id,name:x.name,primaryMuscle:muscleFor(x),sets:e.rows.length,reps:x.reps||e.reps,rir:x.rir||e.rir,rest:x.rest||e.rest,rows:Array.from({length:e.rows.length},blank)};s.ex[i]=replacement;if(!save()){s.ex[i]=e;showError('Vervanging kon niet worden opgeslagen.');return}close();render()},'library-item');button.append(fxThumb(x),el('strong',x.name));sheet.append(button)}
}
function txStrength(s){
 const all=s.ex.flatMap(e=>e.rows);const confirmed=all.filter(r=>savedSet(s,r)).length;
 const count=el('small',confirmed+' / '+all.length+' werksets bevestigd','tx-progress-label'),progress=el('div',undefined,'progress'),fill=el('i');progress.append(fill);app.append(count,progress);
 const updateProgress=()=>{let n=all.filter(r=>savedSet(s,r)).length;count.textContent=n+' / '+all.length+' werksets bevestigd · '+txWarmCount(s)+' warming-upsets';fill.style.width=(all.length?100*n/all.length:0)+'%'};updateProgress();
 if(!s.finished){const auto=el('input');auto.type='checkbox';auto.checked=txAutoRest();auto.style.width='auto';auto.onchange=()=>txSetAutoRest(auto.checked);let l=el('label',undefined,'tx-confirm-row');l.append(auto,el('span','Start rusttimer na setbevestiging'));app.append(l)}
 for(const e of s.ex){
  const c=card();c.classList.add('fx-ex-card');const prev=txPrevious(e,s);
  const secondary=(dSecondary[e.id]||[]).filter(m=>m!==muscleFor(e));
  c.append(fxExerciseHeader(e,[e.rows.length+' werksets',e.reps?e.reps+' reps':'',e.rir?'RIR '+e.rir:'',e.rest?'rust '+e.rest:''].filter(Boolean).join(' · ')));
  if(secondary.length)c.append(el('small','Secundair: '+secondary.join(', ')));
  if(!s.finished){c.append(p8TimerControls(e,s));const actions=el('div',undefined,'p8-training-actions');const copy=btn('Vorige kg',()=>fxCopyWeights(e,s,prev),'fx-copy-button');copy.disabled=!prev||!e.rows.some(r=>!marked(r));actions.append(copy,btn('Vervangen',()=>txReplace(e,s),'fx-copy-button'));c.append(actions,el('p',txSuggestion(e,s,prev),'tx-suggestion'))}
  if(prev)c.append(el('small','Vorige afgeronde training: '+dateFmt(prev.date)));
  const head=el('div',undefined,'tx-set-grid');['Set / vorige','kg','Reps','RIR','Uitgev.'].forEach(v=>head.append(el('small',v)));if(!s.finished||txWarmups(e).length)c.append(txWarmPanel(e,s,updateProgress));c.append(head);
  const weightInputs=[],refreshes=[];
  for(const [i,r] of e.rows.entries()){
   const gr=el('div',undefined,'tx-set-grid'),info=el('div',undefined,'tx-prev-cell'),last=prev?.rows[i];
   info.append(el('strong',String(i+1)),el('small',last?txSetText(last):'—'));
   const stateText=el('small','','tx-set-state');
   const refresh=()=>{const done=savedSet(s,r);toggle.textContent=done?'✓':'○';toggle.setAttribute('aria-pressed',String(done));toggle.disabled=s.finished||!validSet(r);toggle.classList.toggle('active',done);stateText.textContent=done?'Uitgevoerd':s.finished?'Niet uitgevoerd':validSet(r)?'Ingevuld · onbevestigd':'Nog niet ingevuld';updateProgress()};
   const edit=(field,v)=>{if(s.finished)return;if(String(r[field]??'')===String(v))return;r.done=false;delete r.excluded;delete r.plannedCopy;if(field==='kg')updateWeight(e,i,v,weightInputs);else{r[field]=v;save()}refreshes.forEach(f=>f())};
   const kg=inp(r.kg,v=>edit('kg',v),{type:'text',inputMode:'decimal',placeholder:'kg',ariaLabel:e.name+' set '+(i+1)+' kg'});weightInputs.push(kg);
   const reps=repButton(r.reps,v=>{edit('reps',v);render()},e.name+' set '+(i+1));
   const rir=inp(r.rir,v=>edit('rir',v),{type:'number',inputMode:'numeric',min:'0',max:'10',placeholder:'–',ariaLabel:e.name+' set '+(i+1)+' RIR'});
   const toggle=btn('○',()=>{if(s.finished||!validSet(r))return;const old={...r},turnOn=!savedSet(s,r);r.done=turnOn;if(turnOn){delete r.excluded;delete r.plannedCopy}else r.excluded=true;if(!save()){Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,old);showError('Setbevestiging niet opgeslagen.');return}refresh();if(turnOn&&txAutoRest())p8TimerStart(e)},'tx-set-toggle');
   toggle.setAttribute('aria-label',e.name+' set '+(i+1)+' uitgevoerd');kg.disabled=reps.disabled=rir.disabled=s.finished;gr.append(info,kg,reps,rir,toggle,stateText);c.append(gr);refreshes.push(refresh);refresh();
  }
  if(!s.finished){c.append(row(btn('+ Set',()=>{e.rows.push({...blank(),kg:e.rows[0]?.kg??'',kgManual:false});if(!save()){e.rows.pop();showError('Set niet toegevoegd.');return}render()}),btn('− Laatste set',()=>{if(e.rows.length<=1)return;const r=e.rows.at(-1);if((marked(r)||validSet(r))&&!confirm('Laatste set verwijderen?'))return;e.rows.pop();if(!save()){e.rows.push(r);showError('Set niet verwijderd.');return}render()})));c.append(btn('Verwijder uit deze training',()=>{if(!confirm('Deze oefening uit deze workout verwijderen?'))return;const i=s.ex.indexOf(e);s.ex.splice(i,1);if(!save()){s.ex.splice(i,0,e);showError('Oefening niet verwijderd.');return}render()},'danger full'))}
  app.append(c)
 }
 if(!s.finished)app.append(btn('+ Oefening aan deze training toevoegen',()=>exercisePicker(e=>{s.ex.push({...e,rows:Array.from({length:e.sets},blank)});save();render()},s.ex),'full'),el('p','Bevestig sets tijdens de training of selecteer ze in één keer bij het afronden. Dumbbells: kg per dumbbell; halter: totaalgewicht.','muted'));
}
train=function(){
 const di=inp(date,v=>{if(v){date=v;day=(new Date(v+'T12:00:00').getDay()+6)%7;render()}},{type:'date'});app.append(lab('Trainingsdatum',di),daybar(day,i=>{day=i;render()}));
 const s=session(),p=state.plan[day],hero=el('section',undefined,'studio-hero');hero.append(el('small','TRAINING / '+names[day].toUpperCase()),el('h2',s.name),el('p',s.type==='strength'?s.ex.length+' oefeningen':p.note||'Herstel'));app.append(hero);
 if(s.finished)app.append(add(card(),el('h3','Workout afgerond · vergrendeld'),el('p','Gegevens zijn alleen-lezen totdat je deze workout expliciet heropent.','muted'),btn('Bekijk trainingslogboek',ulOpen,'full')));
 if(s.type==='strength')txStrength(s);else if(s.type==='cardio'){const c=card();for(const [field,label,opts] of [['activity','Activiteit',{}],['duration','Duur (min)',{type:'number',min:'0'}],['distance','Afstand (km, optioneel)',{type:'number',step:'0.01',min:'0'}],['rpe','RPE (0–10)',{type:'number',min:'0',max:'10'}]]){let input=inp(s[field],v=>{if(!s.finished){s[field]=v;save()}},opts);input.disabled=s.finished;c.append(lab(label,input))}app.append(c)}else app.append(add(card(),el('p',p.note||'Rust')));
 const c=card();c.append(el('h3','Herstel & notities'));for(const [field,label] of [['pain','Gevoeligheid tijdens (0–10)'],['nextPain','Volgende ochtend (0–10)']]){let input=inp(s[field],v=>{if(!s.finished){s[field]=v;save()}},{type:'number',min:'0',max:'10'});input.disabled=s.finished;c.append(lab(label,input))}
 const note=area(s.note,v=>{if(!s.finished){s.note=v;save()}});note.disabled=s.finished;c.append(lab('Notities',note),s.finished?btn('Heropen workout',()=>{if(confirm('Deze afgeronde workout opnieuw bewerkbaar maken?'))reopenWorkout(s)},'full'):btn('Workout opslaan en afronden',()=>requestFinish(s),'primary full'));app.append(c)
};
