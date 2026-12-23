/* First closed-loop advice review. A delivered deterministic recovery rule is
 * recorded, not a model-inferred intervention. No assumption of adherence.
 * Observations on the advice date may precede the report; no within-day order.
 * Only completed calendar days, equal pre/post windows, missing != zero. */
const arr=x=>Array.isArray(x)?x:[];
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const groups=new Set(["lower","push","pull","core"]);
const cleanGroups=x=>[...new Set(arr(x).filter(v=>groups.has(v)))].sort();
const num=(v,min,max)=>typeof v!=="boolean"&&v!=null&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const clip=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
export function attachAdviceReview(snapshot,asOf,advice,kind){
 if(!validDate(asOf)||!["day","morning"].includes(kind)||advice?.action!=="recover_today")return snapshot;
 const focus=cleanGroups(advice.overlap);if(!focus.length)return snapshot;
 const base=snapshot?.as_of===asOf&&snapshot?.v===1&&snapshot?.source==="cloud"?snapshot:{v:1,as_of:asOf,source:"cloud",refs:[],regions:[]};
 // source=cloud applies to refs/regions only. Advice is the delivered rule,
 // not evidence of a cloud workout or an assertion of the user's behavior.
 return {...base,review:{v:1,date:asOf,type:"avoid_repeat",source:"delivered_rule",groups:focus}};
}
function measures(records){
 const m={hrv_ms:new Map(),sleep_hours:new Map(),sleep_score:new Map()};
 const put=(k,d,v)=>{if(v===null)return;const x=m[k];if(!x.has(d))x.set(d,v);else if(x.get(d)!==v)x.set(d,null)};
 for(const r of arr(records)){
  const d=r?.record_date,p=r?.payload||{};if(!validDate(d))continue;
  if(r.record_type==="hrv")put("hrv_ms",d,num(p.lastNightAvg,1,300));
  if(r.record_type==="sleep"){const sec=num(p.sleepTimeSeconds,0,86400);put("sleep_hours",d,sec===null?null:sec/3600);put("sleep_score",d,num(p.sleepScores?.overall?.value??p.sleepScore,0,100))}
 }
 return m
}
const med=a=>{const b=a.slice().sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length?Math.round((b.length%2?b[i]:(b[i-1]+b[i])/2)*100)/100:null};
function observed(records,date,focus,focusOf,rowsOf,timeline){
 let overlap=0,other=0,unknown=0,skips=0;
 const seen=new Set(),dups=new Set(),matches=(a,b)=>a.some(x=>b.includes(x));
 for(const r of arr(records)){
  if(r?.record_date!==date||r.payload?.finished!==true||r.payload.type!=="strength")continue;
  const key=r.workout_key;if(typeof key!=="string"||!key){unknown++;continue}
  if(seen.has(key)){dups.add(key);continue}seen.add(key);
  const p=r.payload,ex=arr(p.ex).filter(e=>rowsOf(e).length>0);
  if(p.completion?.status==="skipped"){if(matches(focus,focusOf(p.name,p.ex)))skips++;continue}
  if(!ex.length){unknown++;continue}
  const f=focusOf(p.name,ex);
  if(!f.length)unknown++;else if(matches(focus,f))overlap++;else other++;
 }
 const device=arr(timeline?.recent_workouts).filter(x=>x[0]===date&&x[2]==="strength"&&["completed","partial","in_progress"].includes(x[3])&&Number.isFinite(x[5])&&x[5]>0);
 const deviceOverlap=device.some(x=>x[9]==="device"&&matches(focus,focusOf(x[1],x[10])));
 const conflict=device.some(x=>x[9]==="cloud_device_conflict")||dups.size>0;
 return [overlap,other,unknown,skips,deviceOverlap,conflict]
}
function garminActivity(records,date){
 const m=new Map();let incomplete=false;
 for(const r of arr(records)){
  if(r?.record_date!==date||r.record_type!=="activity")continue;
  const p=r.payload||{},raw=r.external_id??p.activityId,s=clip(p.activityType?.typeKey,60);
  if(raw==null||!s){incomplete=true;continue}
  const id=String(raw);if(m.has(id)&&m.get(id)!==s){incomplete=true;continue}m.set(id,s);
 }
 return [m.size,[...m.values()].filter(s=>/strength|weight_training/i.test(s)).length,incomplete];
}
export function coachAdviceReviews(history,workouts,garmin,timeline,asOf,focusOf,rowsOf){
 if(!validDate(asOf))return [];
 const map=new Map(),conflicts=new Set();
 for(const r of arr(history).slice(0,30)){
  const s=r?.adaptive_snapshot,v=s?.review;
  if(s?.v!==1||s?.source!=="cloud"||v?.v!==1||v.type!=="avoid_repeat"||v.source!=="delivered_rule"||!validDate(v.date)||s.as_of!==v.date||v.date>=asOf||v.date<shift(asOf,-14))continue;
  const f=cleanGroups(v.groups);if(!f.length)continue;
  if(map.has(v.date)&&JSON.stringify(map.get(v.date))!==JSON.stringify(f))conflicts.add(v.date);
  else map.set(v.date,f)
 }
 const daily=measures(garmin),out=[];
 for(const [d,f] of [...map].sort((a,b)=>b[0].localeCompare(a[0]))){
  if(conflicts.has(d))continue;
  const log=observed(workouts,d,f,focusOf,rowsOf,timeline),g=garminActivity(garmin,d);
  const ready=asOf>=shift(d,4),pairs=[];
  if(ready)for(const [k,m] of Object.entries(daily)){
   const collect=(lo,hi)=>[...m].filter(([date,v])=>date>=shift(d,lo)&&date<=shift(d,hi)&&v!==null).map(x=>x[1]);
   const pre=collect(-3,-1),post=collect(1,3);
   if(pre.length>=2&&post.length>=2)pairs.push([k,pre.length,med(pre),post.length,med(post)])
  }
  out.push([d,f,log,g,ready?(pairs.length?"observed":"insufficient"):"pending",pairs])
 }
 return out.slice(0,2)
}
export function coachReportedFollowup(memory,asOf){
 // Reuse explicitly saved report-to-memory feedback, not infer execution date
 // from the edit timestamp. Do not equate feedback with a physiological effect.
 return arr(memory).flatMap(m=>{
  if(m?.kind!=="action"||!["done","dismissed"].includes(m.state))return [];
  const match=String(m.content||"").match(/^Advies (\d{4}-\d{2}-\d{2}): (.+)$/s);
  if(!match||!validDate(match[1])||match[1]>asOf||match[1]<shift(asOf,-30))return [];
  const state=m.state==="done"&&String(m.outcome||"").startsWith("Aangepast uitgevoerd: ")?"adapted":m.state;
  return [[match[1],clip(match[2],100),state,clip(m.outcome,120)]]
 }).slice(0,2)
}
export function fitAdviceReview(data,instructions,reviews,feedback,fitBase,fitCompact=null,kind="day"){
 const base=fitBase(data,instructions);if(!base.fit.ok||(!reviews.length&&!feedback.length))return base;
 const guard=x=>JSON.stringify([x.decision_timeline?.schedule_advice,x.decision_timeline?.hybrid_advice,x.decision_timeline?.today_workouts?.map(w=>w.slice(0,10)),x.decision_timeline?.today_garmin,x.decision_timeline?.illness_reports,x.decision_timeline?.recent_explicit_pain,x.decision_timeline?.latest_region_observations,x.garmin_freshness,x.current_goal,x.months,x.adaptive_patterns?.signals,x.adaptive_memory,x.knowledge_rules,x.health_context,x.expert_context?.recent_strength_sessions?.at(-1)]);
 const initial=guard(base.fit.data);
 const rule="\nAdvice_review: [datum,groepen,log,Garmin,status,metingen]. Log=[overlap,anders,onbekend,skip,device_overlap,conflict]; Garmin=[aantal,kracht,onvolledig], niet optellen. Zelfde dag: volgorde onbekend. Meting=[metric,n,mediaan,n,mediaan], 3d voor/na. Feedback=[adviesdatum,actie,status,reactie], zelfrapportage. Geen bewijs van opvolging/rust of causaliteit. Evalueer kort.";
 const accept=next=>next.fit.ok&&next.fit.data.advice_review&&guard(next.fit.data)===initial&&next.selected.length>=base.selected.length;
 for(const n of [2,1]){
  const review={observations:reviews.slice(0,n),feedback:feedback.slice(0,n)};
  const next=fitBase({...data,advice_review:review},instructions+rule);
  if(accept(next))return next;
 }
 // Reuse already selected scientific rules and compacted baseline. Exchange
 // older excerpts (not current workout details or totals) for one review.
 if(fitCompact&&["day","morning","week"].includes(kind)){
  const review={observations:reviews.slice(0,1),feedback:feedback.slice(0,1)};
  const context=JSON.parse(JSON.stringify(base.fit.data));
  // Preserve the full step list in diagnostics, not repeated in the model input.
  if(context.context_compaction)context.context_compaction={level:base.fit.steps?.length||context.context_compaction.level||1,note:"Detail omitted; missing is unknown."};
  const history=()=>{delete context.previous_reports;if(context.expert_context){delete context.expert_context.recent_session_timeline;delete context.expert_context.rolling_7day_windows}
   for(const w of context.decision_timeline?.recent_workouts||[])if(Array.isArray(w[10]))w[10]=[];
   if(context.unified_training?.recent_sessions){delete context.unified_training.recent_sessions;context.unified_training.recent_excerpts_in_decision_timeline=true}
   const a=context.training_accountability,i=a?.day_columns?.indexOf("upcoming_exercises");if(i>=0){for(const row of a.days||[])if(row[i]!==null)row[i]=null;a.upcoming_exercise_excerpts_omitted=true}
   context.advice_review_context_tradeoff="Older excerpts omitted; totals retained.";
   if(context.data_quality?.daily_detail_note)delete context.data_quality.daily_detail_note;
   if(context.unified_training?.method)context.unified_training.method="Probable links, not confirmed; no double counting.";
   if(context.weight_context?.note)context.weight_context.note="Scale composition varies with hydration/timing.";
   if(context.body_journal?.source)context.body_journal.source="Synced; Garmin weight wins on same date. Complete nutrition days only.";
  };
  for(const compact of [false,true]){
   if(compact)history();
   const fit=fitCompact({...context,advice_review:review},base.instructions+rule,kind);
   const steps=[...new Set([...(base.fit.steps||[]),"advice_review_context",...(fit.steps||[])])];
   const next={fit:{...fit,steps,lossless:false,before:base.fit.before??fit.before},instructions:base.instructions+rule,selected:base.selected};
   if(accept(next))return next;
  }
 }
 return base
}
