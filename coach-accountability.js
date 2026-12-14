/* BenFitness 9.4: explicit outcome and read-only budget UI. */
const bfOutcomeReasons=[['time','Tijdgebrek'],['pain','Pijn / lichamelijke klachten'],['fatigue','Vermoeidheid'],['recovery','Onvoldoende herstel'],['illness','Ziekte'],['schedule','Planning / andere activiteit'],['motivation','Motivatie'],['equipment','Materiaal niet beschikbaar'],['other','Anders']];
function bfCleanCompletion(v){
 if(!v||!['partial','skipped'].includes(v.status)||!bfOutcomeReasons.some(([k])=>k===v.reason))return null;
 return {status:v.status,reason:v.reason,detail:String(v.detail||'').slice(0,400),planned_sets:Number.isInteger(v.planned_sets)&&v.planned_sets>=0&&v.planned_sets<=1000?v.planned_sets:null};
}
function bfOutcomeLabel(v){const c=bfCleanCompletion(v);return c?(c.status==='skipped'?'Training overgeslagen':'Training deels uitgevoerd')+' · '+bfOutcomeReasons.find(([k])=>k===c.reason)[1]:''}
function bfOutcomeModal(s){
 if(s.finished||s.type==='rest')return;
 document.activeElement?.blur();
 const count=()=>s.ex.flatMap(txAllRows).filter(r=>marked(r)&&validSet(r)&&!r.excluded).length;
 let kind=count()||Number(s.duration)>0?'partial':'skipped',reason='',detail='';
 const {sheet,close}=modal('Training niet volledig uitgevoerd');
 const detailInput=area('',v=>detail=v);detailInput.setAttribute('aria-label','Toelichting (optioneel)');detailInput.maxLength=400;detailInput.placeholder='Wat gebeurde er? Wat moet je coach weten?';
 const submit=btn('Vastleggen',()=>{
  if(!reason)return;
  if(kind==='skipped'&&(count()||Number(s.duration)>0)){alert('Er zijn uitgevoerde sets of een duur geregistreerd. Kies gedeeltelijk uitgevoerd om deze prestaties te behouden.');return}
  if(kind==='partial'&&s.type==='cardio'&&!(Number(s.duration)>0)){alert('Vul eerst de werkelijk uitgevoerde duur in.');return}
  const outcome=bfCleanCompletion({status:kind,reason,detail:detail.trim(),planned_sets:s.type==='strength'?s.ex.reduce((n,e)=>n+e.rows.length,0):null});
  if(!outcome)return;
  close();
  if(kind==='partial'&&s.type==='strength'){txFinish(s,outcome);return}
  const snapshot=s.ex.flatMap(txAllRows).map(r=>[r,{...r}]),old={finished:s.finished,finishedAt:s.finishedAt,completion:s.completion};
  if(kind==='skipped')for(const [r] of snapshot){r.done=false;r.excluded=true}
  s.finished=true;s.finishedAt=new Date().toISOString();s.completion=outcome;
  if(!save()){for(const [r,prev] of snapshot){Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,prev)}Object.assign(s,old);showError('Niet opgeslagen; je invoer is behouden.');return}
  if(p8Timer)p8TimerStop();render();status('Trainingsuitkomst opgeslagen. '+(bfToken&&bcSettings().enabled?'Cloudsync volgt.':'Nog lokaal; cloudsync staat niet aan.'));
 },'primary full');submit.disabled=true;
 const outcomeSelect=sel([['partial','Gedeeltelijk uitgevoerd'],['skipped','Niet uitgevoerd']],kind,v=>kind=v),reasonSelect=sel([['','Kies een reden'],...bfOutcomeReasons],reason,v=>{reason=v;submit.disabled=!reason});outcomeSelect.setAttribute('aria-label','Uitkomst');reasonSelect.setAttribute('aria-label','Reden');
 sheet.append(el('p',s.name+' · '+dateFmt(s.date)),lab('Uitkomst',outcomeSelect),lab('Reden',reasonSelect),lab('Toelichting (optioneel)',detailInput),el('small','Alleen werkelijk uitgevoerde sets tellen mee. De reden gaat met de workout mee naar je privécloud als upload is ingeschakeld. Bij een handmatige coachanalyse worden recente lokale afwijkingen met jouw toestemming ook rechtstreeks meegenomen.'),submit);
}
const bfOutcomeBaseTrain=train;
train=function(){
 bfOutcomeBaseTrain();const s=state.logs[date+'|'+day];if(!s||s.type==='rest')return;
 if(s.finished&&bfCleanCompletion(s.completion)){
  const banner=[...app.querySelectorAll('h3')].find(x=>x.textContent==='Workout afgerond · vergrendeld');if(banner)banner.textContent=bfOutcomeLabel(s.completion);
  const c=card();c.append(el('h3',bfOutcomeLabel(s.completion)),el('p',s.completion.detail||'Geen aanvullende toelichting.','muted'));app.append(c);
 }else if(!s.finished&&app.querySelector('.studio-hero')){
  app.append(btn('Training niet (volledig) uitgevoerd',()=>bfOutcomeModal(s),'full'));
 }
};
const bfOutcomeBaseEntries=ulEntries;
ulEntries=function(){
 const entries=bfOutcomeBaseEntries(),skipped=workoutExport().workouts.filter(w=>w.finished&&w.completion?.status==='skipped');
 if(!skipped.length)return entries;
 const keys=new Set(skipped.map(w=>w.key));
 // Reconcile only actual training. A skipped workout cannot consume a Garmin activity.
 const actual=ulReconcile(workoutExport().workouts.filter(w=>!keys.has(w.key)),bfToken?bfRecords:[]);
 return [...actual,...skipped.map(w=>({id:'local:'+w.key,date:w.date,local:w,garmin:null,match:'local',sport:w.type==='strength'?'strength':ulSport(w.activity||w.name),possible_overlap:false}))].sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
};
const bfOutcomeBaseCard=ulCard;
ulCard=function(entry){const c=bfOutcomeBaseCard(entry),out=bfCleanCompletion(entry.local?.completion);if(out){const p=c.querySelector('.pill');if(p)p.textContent=bfOutcomeLabel(out);if(out.detail)c.append(el('p',out.detail,'muted'))}return c};
const bfOutcomeBaseToday=p8Today;
p8Today=function(){bfOutcomeBaseToday();const d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7,s=state.logs[d+'|'+i],out=bfCleanCompletion(s?.completion);if(!s?.finished||!out)return;const c=app.querySelector('.bf-workout-card');if(!c)return;const label=c.querySelector('.bf-workout-copy h3'),meta=c.querySelector('.bf-workout-copy p');if(label)label.textContent=out.status==='skipped'?'Training overgeslagen':'Training deels uitgevoerd';if(meta)meta.textContent=bfOutcomeReasons.find(([k])=>k===out.reason)[1];c.dataset.completion='review';const action=c.querySelector('.bf-workout-action');if(action){action.replaceChildren(bfPremiumIcon('chevron'),el('span','Bekijk registratie','bf-visually-hidden'));action.setAttribute('aria-label','Bekijk registratie')}const thumb=c.querySelector('.bf-workout-thumb');if(thumb)thumb.replaceChildren(bfPremiumIcon(out.status==='skipped'?'rest':'training'));};
function bfBudgetOpen(){
 if(!bfToken||!bcOwner){p8Go('profile');return}
 const gen=bfGeneration,owner=bcOwner,{sheet,close}=modal('AI-budget & tokens'),body=el('div');sheet.append(body);
 const alive=()=>sheet.isConnected&&gen===bfGeneration&&owner===bcOwner;
 const money=(x,n=2)=>'$'+Number(x).toFixed(n);
 async function load(){
  body.replaceChildren(el('p','Verbruik ophalen…','muted'));
  try{
   if(!await bcToken()||!alive())return;
   const result=await pcJSON(pcEndpoint,{method:'POST',body:JSON.stringify({action:'usage'})});if(!alive())return;
   const b=result?.budget,u=result?.usage;body.replaceChildren();
   if(b&&Number.isFinite(b.estimated_remaining_usd)){
    body.append(dGrid(dTile('Geschat resterend',money(b.estimated_remaining_usd),'Van '+money(b.budget_usd)),dTile('Geschatte kosten',money(b.estimated_cost_usd,4)),dTile('Inputtokens',String(b.input_tokens)),dTile('Outputtokens',String(b.output_tokens))),el('p',b.metered+' gemeten aanvragen · '+b.unmetered+' zonder volledige tokenmeting.','muted'));
    if(Number.isFinite(b.estimated_remaining_tokens_at_observed_mix))body.append(el('p','Ongeveer '+Math.round(b.estimated_remaining_tokens_at_observed_mix).toLocaleString('nl-NL')+' resterende tokens bij dezelfde verhouding input/output.','muted'));if(b.unmetered)body.append(el('p','Onvolledig verbruik: het werkelijke saldo kan lager zijn.','empty'));
   }else body.append(el('p','Budgetgegevens niet beschikbaar. Geen saldo gegokt.','empty'));
   if(u)body.append(el('p','Maandlimiet: '+u.used+' / '+u.limit+' aanvragen · '+u.month));
   const link=el('a','Officieel OpenAI-tegoed bekijken');link.href='https://platform.openai.com/settings/organization/billing/overview';link.target='_blank';link.rel='noopener noreferrer';
   body.append(el('small','Schatting vanaf alle geregistreerde BenFitness-aanvragen, omgerekend tegen de huidige tarieven: $0,75 per miljoen inputtokens en $4,50 per miljoen outputtokens. Geen officieel facturatiesaldo; andere apps, kortingen en tegoedmutaties ontbreken. Opvragen kost geen AI-tokens.'),link,btn('Vernieuwen',load,'full'));
  }catch(e){if(alive())body.replaceChildren(el('p','Budget ophalen mislukt.','empty'),btn('Opnieuw proberen',load,'full'))}
 }
 load();
}
const bfBudgetBaseCard=acCard;
acCard=function(){const c=bfBudgetBaseCard();if(bfToken){
 if(!psKnown||!psRemote){const m=el('div',undefined,'d-insight');m.append(el('strong','Trainingsschema voor automatische coach'),el('p',psKnown?'Je schema staat nog niet in de cloud. Automatische analyses kennen je planning daardoor niet.':'De cloudstatus van je trainingsschema is nog niet bevestigd.','muted'),btn('Schema controleren in Profiel',()=>p8Go('profile'),'full'));c.append(m)}
 c.append(btn('AI-budget & tokens',bfBudgetOpen,'full'))
 }return c};
const bfBudgetBaseProfile=p8Profile;
p8Profile=function(){bfBudgetBaseProfile();if(bfToken)app.append(add(card(),el('h3','AI-verbruik'),btn('AI-budget & tokens',bfBudgetOpen,'full')))};
