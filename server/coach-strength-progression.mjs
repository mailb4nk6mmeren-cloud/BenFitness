/* Conservative double progression for logged external-load exercises.
 * Candidate comparisons only: equipment, technique and actual rest unknown.
 * No automatic plan changes, diagnosis, invented weight increments or PR claims. */
const arr=x=>Array.isArray(x)?x:[];
const norm=x=>String(x??"").trim().toLowerCase().replace(/\s+/g," ");
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const num=(v,min,max)=>typeof v!=="boolean"&&v!=null&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
function target(v,min,max){
 const m=String(v??"").trim().match(/^(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?$/);
 if(!m)return null;const a=Number(m[1]),b=Number(m[2]??m[1]);return a>=min&&b<=max&&a<=b?[a,b]:null
}
function matchTargets(plan){
 const targets=new Map(),bad=new Set();
 for(const d of arr(plan)){
  if(d?.type!=="strength")continue;
  for(const e of arr(d.exercises)){
   const key=norm(e.name);if(!key)continue;
   const reps=target(e.rep_target,1,30),rir=target(e.rir_target,0,10),sets=num(e.planned_sets,1,20);
   const v=reps&&rir&&Number.isInteger(sets)?{reps,rir,sets}:null;
   if(!v){bad.add(key);continue}
   if(targets.has(key)&&JSON.stringify(targets.get(key))!==JSON.stringify(v))bad.add(key);else targets.set(key,v)
  }
 }
 for(const k of bad)targets.delete(k);
 return targets
}
function setsOf(e,rowsOf){
 const rows=arr(rowsOf(e));
 if(!rows.length||rows.length>20)return null;
 const clean=rows.map(s=>[num(s[0],.01,1000),num(s[1],1,30),num(s[2],0,10)]);
 return clean.every(s=>s[0]!==null&&Number.isInteger(s[1]))?clean:null
}
const sameLoad=(a,b)=>a&&b&&a.rows.length===b.rows.length&&a.rows.every((s,i)=>s[0]===b.rows[i][0]);
const uniform=a=>a.rows.every(s=>s[0]===a.rows[0][0]);
const equalRir=(a,b)=>a.rows.every((s,i)=>s[2]!==null&&s[2]===b.rows[i][2]);
const changes=(a,b)=>sameLoad(a,b)&&equalRir(a,b)?a.rows.map((s,i)=>s[1]-b.rows[i][1]):null;
const direction=(a,b)=>{const d=changes(a,b);return !d?"not_comparable":d.every(v=>v>=0)&&d.some(v=>v>0)?"more_reps":d.every(v=>v<=0)&&d.some(v=>v<0)?"fewer_reps":d.every(v=>v===0)?"stable":"mixed"};
const knownZero=s=>s.pain===0&&s.nextPain===0;
const symptoms=s=>s.pain>0||s.nextPain>0;
const brief=s=>[s.date,uniform(s)?s.rows[0][0]:s.rows.map(r=>r[0]),s.rows.map(r=>r[1]),s.rows.map(r=>r[2]),s.pain,s.nextPain];
export function coachStrengthProgression(workouts,plan,timeline,asOf,modeOf,rowsOf){
 if(!validDate(asOf))return [];
 const targets=matchTargets(plan),hist=new Map(),identities=new Map(),uncertain=new Set(),deviceNames=new Set();
 for(const r of [...arr(timeline?.today_workouts),...arr(timeline?.recent_workouts)]){
  if(r[9]==="cloud_device_conflict"||r[9]==="device"){
   // An unsynced or conflicting session may supersede logged history.
   for(const e of arr(r[10]))deviceNames.add(norm(e[0]));
   if(r[2]==="strength")uncertain.add(norm(r[1]))
  }
 }
 for(const r of arr(workouts)){
  const d=r?.record_date,w=r?.payload||{};
  if(!validDate(d)||d>asOf||d<shift(asOf,-89)||w.type!=="strength")continue;
  if(w.completion?.status==="skipped")continue;
  for(const e of arr(w.ex)){
   const name=norm(e?.name),id=String(e?.id??"").trim(),mode=modeOf(e);
   if(!name||!id)continue;
   const key=JSON.stringify([id,name,mode]);const ids=identities.get(name)||new Set();ids.add(key);identities.set(name,ids);
   if(mode!=="load")continue;
   const list=hist.get(key)||[];
   const rows=setsOf(e,rowsOf);
   // A partial/invalid later entry is never silently replaced by older good data.
   list.push({date:d,name:String(e.name).slice(0,75),workout:norm(w.name),rows,complete:w.finished===true&&(!w.completion?.status||w.completion.status==="completed"),pain:num(w.pain,0,10),nextPain:num(w.nextPain,0,10)});
   hist.set(key,list);
  }
 }
 const out=[];
 for(const list of hist.values()){
  list.sort((a,b)=>b.date.localeCompare(a.date));const a=list[0],b=list[1],c=list[2],name=norm(a.name),t=targets.get(name);
  if(a.date<shift(asOf,-27)||identities.get(name)?.size!==1||!a.rows||!a.complete||list.filter(s=>s.date===a.date).length!==1)continue;
  const comparable=!!b&&b.complete&&b.rows&&list.filter(s=>s.date===b.date).length===1;
  let observed=comparable?direction(a,b):"insufficient",action="hold_verify";
  const recentConflict=deviceNames.has(name)||uncertain.has(a.workout)||arr(timeline?.today_workouts).concat(arr(timeline?.recent_workouts)).some(r=>r[2]==="strength"&&r[0]>=a.date&&["device","cloud_device_conflict"].includes(r[9]));
  const recovery=["recover_today","respect_rest","respect_skip","verify_overlap","unknown_strength_focus"].includes(timeline?.schedule_advice?.action)||["consider_separation","verify_intensity"].includes(timeline?.hybrid_advice?.action);
  if(symptoms(a))action="review_symptoms";
  else if(recentConflict)action="verify_log";
  else if(recovery)action="defer_to_recovery";
  else if(!t||!comparable||!uniform(a)||!uniform(b)||!sameLoad(a,b)||a.rows.length!==t.sets||!knownZero(a)||!knownZero(b)||symptoms(b)||a.rows.some(s=>s[2]===null)||b.rows.some(s=>s[2]===null))action="hold_verify";
  else if(c?.complete&&c.rows&&list.filter(s=>s.date===c.date).length===1&&observed==="fewer_reps"&&direction(b,c)==="fewer_reps")action="review_fatigue";
  else if([a,b].every(s=>s.rows.every(v=>v[1]>=t.reps[1]&&v[2]>=Math.max(1,t.rir[0]))))action="consider_smallest_increase";
  else if(a.rows.every(s=>s[1]>=t.reps[0]&&s[2]>=Math.max(1,t.rir[0]))&&a.rows.some(s=>s[1]<t.reps[1]&&s[2]>Math.max(1,t.rir[0])))action="consider_one_more_rep";
  else action="hold_load";
  out.push({name:a.name,latest:brief(a),prior:comparable?brief(b):null,target:t?[t.sets,...t.reps,...t.rir]:null,observed,action});
 }
 const rank={review_symptoms:0,verify_log:1,review_fatigue:2,consider_smallest_increase:3,consider_one_more_rep:4,hold_load:5,defer_to_recovery:6,hold_verify:7};
 return out.sort((a,b)=>rank[a.action]-rank[b.action]||b.latest[0].localeCompare(a.latest[0])||a.name.localeCompare(b.name)).slice(0,8)
}
export function fitStrengthProgression(data,instructions,items,fitBase,fitCompact,kind){
 const base=fitBase(data,instructions);if(!base.fit.ok||!items.length||!["day","morning","week","chat"].includes(kind))return base;
 const guard=x=>JSON.stringify([x.decision_timeline?.schedule_advice,x.decision_timeline?.hybrid_advice,x.decision_timeline?.today_workouts?.map(w=>w.slice(0,10)),x.decision_timeline?.today_garmin,x.decision_timeline?.illness_reports,x.decision_timeline?.recent_explicit_pain,x.decision_timeline?.latest_region_observations,x.garmin_freshness,x.current_goal,x.health_context,x.expert_context?.recent_strength_sessions?.at(-1),x.adaptive_patterns?.signals,x.adaptive_memory,x.advice_review,x.knowledge_rules,x.months]);
 const initial=guard(base.fit.data);
 const rule="\nStrength_progression: [oefening,laatste,vorige,doel,waarneming,actie]; sessie=[datum,kg of kg per set,reps[],RIR[],pijn,nextPain], doel=[sets,repMin,repMax,RIRmin,RIRmax]. Pijn sessieniveau; geen PR of bewezen vergelijkbaarheid. Acties voor volgende passende sessie, herstel gaat voor. consider_smallest_increase=kleinste beschikbare stap mits zelfde uitvoering en klachtvrij; geen kg gokken. consider_one_more_rep=zelfde kg, eventueel 1 rep meer. review_fatigue=oorzaak navragen, geen automatische deload. hold_verify=gegevens checken.";
 const tuple=s=>[s.name,s.latest,s.prior,s.target,s.observed,s.action];
 for(const n of [3,1]){
  const context={...data,strength_progression:items.slice(0,n).map(tuple)};
  const next=fitBase(context,instructions+rule);
  if(next.fit.ok&&next.fit.data.strength_progression?.length&&guard(next.fit.data)===initial&&next.selected.length>=base.selected.length)return next
 }
 // Reuse the already fitted context, rather than repeatedly fitting the full
 // source. Exchange technical prose and older duplicate excerpts, never
 // the protected current observations, for one dated recommendation.
 if(fitCompact&&["day","morning","week"].includes(kind)){
  const context=JSON.parse(JSON.stringify(base.fit.data));
  const shortRule="\nStrength_progression: [naam,laatste,vorige,doel,waarneming,actie]; sessie=[datum,kg of kg per set,reps[],RIR[],pijn,nextPain]; doel=[sets,repMin,repMax,RIRmin,RIRmax]. Pijn sessieniveau; geen PR. Volgende passende sessie, herstel eerst. Kleinste beschikbare gewichtstap alleen bij gelijke uitvoering en klachtvrij; geen kg gokken.";
  if(context.context_compaction)context.context_compaction={level:base.fit.steps?.length||context.context_compaction.level||1,note:"Detail omitted; missing is unknown."};
  delete context.previous_reports;
  if(context.expert_context){delete context.expert_context.recent_session_timeline;delete context.expert_context.rolling_7day_windows}
  if(context.unified_training?.method)context.unified_training.method="Probable links, not confirmed; no double counting.";
  if(context.weight_context?.note)context.weight_context.note="Scale composition varies with hydration/timing.";
  if(context.body_journal?.source)context.body_journal.source="Synced; Garmin weight wins on same date. Complete nutrition days only.";
  for(const w of context.decision_timeline?.recent_workouts||[])if(Array.isArray(w[10]))w[10]=[];
  if(context.unified_training?.recent_sessions){delete context.unified_training.recent_sessions;context.unified_training.recent_excerpts_in_decision_timeline=true}
  const a=context.training_accountability,i=a?.day_columns?.indexOf("upcoming_exercises");if(i>=0){for(const row of a.days||[])row[i]=null;a.upcoming_exercise_excerpts_omitted=true}
  context.strength_progression_context_tradeoff="Older excerpts omitted; totals retained.";
  const fit=fitCompact({...context,strength_progression:items.slice(0,1).map(tuple)},base.instructions+shortRule,kind);
  if(fit.ok&&fit.data.strength_progression?.length&&guard(fit.data)===initial){
   const steps=[...new Set([...(base.fit.steps||[]),"strength_progression_context",...(fit.steps||[])])];
   return {fit:{...fit,steps,lossless:false,before:base.fit.before??fit.before},instructions:base.instructions+shortRule,selected:base.selected};
  }
 }
 return base
}
