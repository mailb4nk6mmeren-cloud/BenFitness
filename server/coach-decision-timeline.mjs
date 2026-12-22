/* Compact, dated decision context. Device summaries are self-reported, not cloud writes. */
const arr=v=>Array.isArray(v)?v:[];
const num=(v,min=0,max=1e6)=>v!==null&&v!==undefined&&typeof v!=="boolean"&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const txt=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const dateOK=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const day=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const within=(d,a,n=21)=>dateOK(d)&&d>=day(a,1-n)&&d<=a;
const reasons=new Set(["illness","pain","fatigue","recovery","time","schedule","motivation","equipment","other"]);
const round=n=>Math.round(n*10)/10;
const mean=a=>a.length?round(a.reduce((s,x)=>s+x,0)/a.length):null;
function cleanWorkout(v,a){
 if(!v||!within(v.date,a)||typeof v.key!=="string"||!/^\d{4}-\d{2}-\d{2}\|[0-6]$/.test(v.key)||v.key.slice(0,10)!==v.date||!["strength","cardio","rest"].includes(v.type)||!["completed","partial","skipped","in_progress"].includes(v.status))return null;
 const n=num(v.sets,0,1000),minutes=num(v.minutes,0,1440);
 if(v.status==="skipped"&&(n>0||minutes>0))return null;
 if(v.status==="in_progress"&&!(n>0||minutes>0))return null;
 return {key:v.key,date:v.date,name:txt(v.name,60)||v.type,type:v.type,status:v.status,reason:reasons.has(v.reason)?v.reason:null,sets:n,minutes,pain:num(v.pain,0,10),next_pain:num(v.next_pain,0,10),note:txt(v.note,100),exercise_excerpts:arr(v.exercise_excerpts).slice(0,4).flatMap(e=>{if(!Array.isArray(e))return [];const name=txt(e[0],60),kg=num(e[2],0,1000),reps=num(e[3],1,1000);return name?[[name,num(e[1],0,1000),kg,reps,num(e[4],0,10)]]:[]})};
}
function cloudWorkout(r,rowsOf,a){
 const p=r?.payload;if(!p||p.finished!==true)return null;
 const e=arr(p.ex),status=["partial","skipped"].includes(p.completion?.status)?p.completion.status:"completed";
 const sets=p.type==="strength"?e.reduce((n,x)=>n+rowsOf(x).length,0):null;
 return cleanWorkout({key:r.workout_key,date:r.record_date,name:p.name,type:p.type,status,reason:p.completion?.reason,sets:status==="skipped"?0:sets,minutes:status==="skipped"?0:num(p.duration,0,1440),pain:p.pain,next_pain:p.nextPain,note:p.note,exercise_excerpts:e.flatMap(x=>{const rows=rowsOf(x);if(!rows.length)return [];const t=rows[0];return [[x.name,rows.length,t[0],t[1],t[2]]]})},a);
}
function workoutRows(cloud,local,a,rowsOf){
 const m=new Map();
 for(const r of arr(cloud)){const v=cloudWorkout(r,rowsOf,a);if(v)m.set(v.key,{...v,source:"cloud"})}
 for(const raw of arr(local).slice(0,20)){const v=cleanWorkout(raw,a);if(!v)continue;const old=m.get(v.key);
  if(!old){m.set(v.key,{...v,source:"device"});continue}
  // Local and cloud observations may differ; do not silently count both or overwrite the cloud.
  const disagreement=old.status!==v.status||old.type!==v.type||old.sets!==v.sets||(old.pain!==null&&v.pain!==null&&old.pain!==v.pain)||(old.next_pain!==null&&v.next_pain!==null&&old.next_pain!==v.next_pain)||(old.reason&&v.reason&&old.reason!==v.reason);
  if(disagreement){m.set(v.key,{...old,source:"cloud_device_conflict",device_observation:{status:v.status,type:v.type,sets:v.sets,reason:v.reason,pain:v.pain,next_pain:v.next_pain,note:v.note}})}
  else m.set(v.key,{...old,source:"cloud_device",pain:v.pain??old.pain,next_pain:v.next_pain??old.next_pain,note:v.note||old.note,reason:v.reason||old.reason,exercise_excerpts:old.exercise_excerpts.length?old.exercise_excerpts:v.exercise_excerpts});
 }
 return [...m.values()].sort((x,y)=>y.date.localeCompare(x.date)||x.key.localeCompare(y.key));
}
function complaints(cloud,local,a){
 const m=new Map();for(const r of [...arr(cloud),...arr(local).slice(0,20)]){
  if(!r||!within(r.record_date,a)||r.event_type!=="complaint"||typeof r.event_id!=="string"||r.event_id.length>64)continue;
  const p=r.payload||{},region=txt(p.region,40).toLowerCase(),side=txt(p.side,12);if(!region)continue;
  const v={date:r.record_date,region,side,rest:num(p.rest_pain,0,10),movement:num(p.movement_pain,0,10),note:txt(p.note,80)};
  // Same event ID only once; conflicting data kept explicitly unknown rather than asserting recovery.
  const prev=m.get(r.event_id);if(prev&&JSON.stringify(prev)!==JSON.stringify(v)){m.set(r.event_id,{...prev,rest:null,movement:null,conflict:true})}else m.set(r.event_id,v);
 }
 const by=new Map();for(const v of [...m.values()].sort((a,b)=>a.date.localeCompare(b.date))){const k=v.region+"|"+v.side,old=by.get(k);if(old&&old.date===v.date&&(old.rest!==v.rest||old.movement!==v.movement)){by.set(k,{...v,rest:null,movement:null,conflict:true})}else by.set(k,v)}
 return [...by.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4);
}
export function coachDecisionTimeline(cloud,g,local,recovery,localRecovery,a,rowsOf=()=>[]){
 const w=workoutRows(cloud,local,a,rowsOf);
 const unique=new Map();for(const r of arr(g)){if(r.record_type!=="activity"||!within(r.record_date,a)||!r.payload)continue;const p=r.payload,id=String(r.external_id??p.activityId??"");if(!id||unique.has(id))continue;unique.set(id,[r.record_date,txt(p.activityType?.typeKey,40)||"unknown",num(p.duration,0,86400)===null?null:round(Number(p.duration)/60),num(p.averageHR,0,250),num(p.activityTrainingLoad,0,10000)])}
 const ga=[...unique.values()].sort((x,y)=>y[0].localeCompare(x[0]));
 const metrics=new Map();for(const r of arr(g)){if(!within(r.record_date,a)||!["hrv","sleep"].includes(r.record_type))continue;const v=metrics.get(r.record_date)||[r.record_date,null,null,null],p=r.payload||{};
  if(r.record_type==="hrv")v[1]=num(p.lastNightAvg,1,300);
  if(r.record_type==="sleep"){const sec=num(p.sleepTimeSeconds,0,86400);v[2]=sec===null?null:round(sec/3600);v[3]=num(p.sleepScores?.overall?.value??p.sleepScore,0,100)}
  metrics.set(r.record_date,v);
 }
 const nights=[...metrics.values()].sort((x,y)=>y[0].localeCompare(x[0])),latest=nights[0]?.[0]??null;
 const window=(start,end)=>{const a=nights.filter(x=>x[0]>=start&&x[0]<=end);return [start,end,...[1,2,3].flatMap(i=>{const v=a.map(x=>x[i]).filter(x=>x!==null);return [mean(v),v.length]})]};
 const illness=w.filter(x=>x.reason==="illness"||x.device_observation?.reason==="illness").map(x=>[x.date,x.status,x.source]).slice(0,3),lastIll=illness[0]?.[0]??null;
 const completed=w.filter(x=>x.type!=="rest"&&["completed","partial"].includes(x.status)&&x.source!=="cloud_device_conflict"&&(x.type!=="strength"||x.sets>0));
 const windows=[[day(a,-6),a],[day(a,-13),day(a,-7)],...(lastIll?[[day(lastIll,-7),day(lastIll,-1)],[lastIll,a]]:[])].map(([start,end])=>{const local=completed.filter(x=>x.date>=start&&x.date<=end),garmin=ga.filter(x=>x[0]>=start&&x[0]<=end);return [start,end,new Set(local.map(x=>x.date)).size,local.length,new Set(garmin.map(x=>x[0])).size,garmin.length,mean(garmin.map(x=>x[2]).filter(x=>x!==null))]});
 const pain=w.filter(x=>x.source!=="cloud_device_conflict"&&(x.pain!==null||x.next_pain!==null)).slice(0,6).map(x=>[x.date,x.name,x.pain,x.next_pain,x.source]);
 const today=w.filter(x=>x.date===a&&x.type!=="rest"),todayGarmin=ga.filter(x=>x[0]===a);
 const recent=w.filter(x=>x.date!==a).slice(0,6);
 const compact=(x,detail)=>[x.date,x.name,x.type,x.status,x.reason,x.sets,x.minutes,x.pain,x.next_pain,x.source,detail?x.exercise_excerpts:[],x.device_observation??null];
 return {as_of:a,observation_window_start:day(a,-20),workout_columns:["date","name","type","status","reason","work_sets","minutes","session_pain","next_day_pain","source","exercise_excerpts","conflicting_device_observation"],exercise_columns:["name","recorded_set_count","first_set_kg","first_set_reps_or_time","first_set_rir"],garmin_columns:["date","sport","minutes","average_hr","training_load"],today_workouts:today.slice(0,6).map(x=>compact(x,true)),today_workouts_omitted:Math.max(0,today.length-6),today_garmin:todayGarmin.slice(0,8),today_garmin_omitted:Math.max(0,todayGarmin.length-8),recent_workouts:recent.map((x,i)=>compact(x,i<2)),recent_garmin:ga.filter(x=>x[0]!==a).slice(0,5),illness_reports:illness,after_illness:lastIll?{since:lastIll,device_or_cloud_training_days:[...new Set(completed.filter(x=>x.date>lastIll).map(x=>x.date))],garmin_activity_days:[...new Set(ga.filter(x=>x[0]>lastIll).map(x=>x[0]))]}:null,pain_columns:["date","workout","session_pain","next_day_pain","source"],recent_explicit_pain:pain,training_window_columns:["start","end","recorded_log_days","recorded_log_sessions","garmin_days","garmin_activities","mean_garmin_minutes"],training_windows:windows,latest_region_observations:complaints(recovery,localRecovery,a),night_columns:["date","hrv_ms","sleep_hours","sleep_score"],latest_nights:nights.slice(0,4),window_columns:["start","end","hrv_mean","hrv_n","sleep_hours_mean","sleep_n","sleep_score_mean","score_n"],recovery_windows:latest?[window(day(latest,-2),latest),window(day(latest,-5),day(latest,-3)),...(lastIll?[window(lastIll,day(lastIll,2))]:[])]:[],latest_measurement_date:latest,cloud_device_workout_count:w.length,device_only_count:w.filter(x=>x.source==="device").length,conflict_count:w.filter(x=>x.source==="cloud_device_conflict").length};
}
export function coachTodayNotice(t,kind){
 if(!["day","morning"].includes(kind)||!t)return "";
 const names=[...new Set(t.today_workouts.filter(x=>x[3]!=="skipped").map(x=>x[1]))],sports=[...new Set(t.today_garmin.map(x=>({strength_training:"krachttraining",lap_swimming:"zwemmen",running:"hardlopen",mountain_biking:"mountainbiken",cycling:"fietsen",squash:"squash",walking:"wandelen"})[x[1]]||x[1].replace(/_/g," ")))];
 if(!names.length&&!sports.length)return "";
 return "Vandaag geregistreerd: "+[names.length?"trainingslog: "+names.join(", "):"",sports.length?"Garmin: "+sports.join(", "):""].filter(Boolean).join("; ")+". De bronnen kunnen dezelfde training beschrijven.\n\n";
}

/* Additional loss-aware selection only after the existing budget compactor.
   Never remove today's registered activities, explicit pain or illness history. */
export function compactDecisionCore(data,kind){
 if(!data.decision_timeline)return;
 const t=data.decision_timeline,daily=["day","morning","chat"].includes(kind);
 const pick=(o,keys)=>o&&typeof o==="object"?Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]])):o;
 const trim=(o,k,n)=>{if(!o||!Array.isArray(o[k])||o[k].length<=n)return;o[k+"_omitted"]=(Number(o[k+"_omitted"])||0)+o[k].length-n;o[k]=o[k].slice(0,n)};
 for(const key of ["recent_workouts","recent_garmin"])trim(t,key,4);
 for(const x of t.recent_workouts||[])if(Array.isArray(x[10]))x[10]=x[10].slice(0,2);
 for(const x of t.today_workouts||[])if(Array.isArray(x[10]))x[10]=x[10].slice(0,3);
 const windowKeys=["coverage","sports","sleep_hours","sleep_score","hrv_ms","hrv_weekly_ms","resting_hr","stress","steps","vo2"];
 for(const k of ["garmin","comparison_garmin"]){if(data[k])data[k]=pick(data[k],windowKeys)}
 for(const k of ["recent_7_days","recent_28_days"]){if(data[k]?.garmin)data[k].garmin=pick(data[k].garmin,["coverage","sleep_hours","hrv_ms","sleep_score"])}
 if(data.unified_training){delete data.unified_training.recent_sessions;data.unified_training.recent_excerpts_in_decision_timeline=true}
 if(data.training_accountability){
  const a=data.training_accountability;delete a.method;
  const ix=k=>a.day_columns?.indexOf(k)??-1,sp=ix("sports"),ex=ix("upcoming_exercises");
  for(const row of a.days||[]){if(sp>=0)row[sp]=null;if(ex>=0&&Array.isArray(row[ex]))row[ex]=row[ex].slice(0,3)}
  a.sports_excerpts_in_decision_timeline=true;
 }
 if(data.performance_evidence){data.performance_evidence=pick(data.performance_evidence,["version","strength_windows","weight_windows","hrv_prior_28_n","hrv_prior_28_median","latest_weight_protein_reference"])}
 if(data.expert_context){delete data.expert_context.rolling_7day_windows;delete data.expert_context.recent_session_timeline;delete data.expert_context.planned_exercise_history;}
 if(daily){
  delete data.recent_pain_entries;delete data.goal_versions_in_period;delete data.weight_entries;
  if(data.garmin&&data.health_context)for(const k of ["sleep_hours","sleep_score","hrv_ms","resting_hr","stress","steps"])if(data.health_context[k])delete data.garmin[k];
 }
}
export function compactDecisionMinimum(data,kind){
 if(!data.decision_timeline)return;
 const daily=["day","morning","chat"].includes(kind);
 const pick=(o,keys)=>o&&typeof o==="object"?Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]])):o;
 delete data.performance_evidence;
 if(data.expert_context){const e=data.expert_context;data.expert_context=pick(e,["plan_context","recent_strength_sessions","set_tuple_order"])}
 for(const g of [data.recent_7_days,data.recent_28_days])if(g?.garmin)g.garmin=pick(g.garmin,["coverage"]);
 if(data.training_accountability){const a=data.training_accountability;data.training_accountability=pick(a,["as_of","load_columns","day_columns","days","windows","recent_deviations","deviations_omitted"]);const i=a.day_columns?.indexOf("observed_load");if(i>=0)for(const row of data.training_accountability.days||[])row[i]=null;data.training_accountability.observed_daily_load_omitted=true}
 if(daily&&data.garmin)data.garmin=pick(data.garmin,["coverage","sports","vo2"]);
 // Period summaries/months remain intact. Remove duplicate recent detail, not observations.
 const t=data.decision_timeline;
 for(const x of t.recent_workouts||[])if(Array.isArray(x[10]))x[10]=[];
 if(t.recent_workouts?.length>2){t.recent_workouts_omitted=(t.recent_workouts_omitted||0)+t.recent_workouts.length-2;t.recent_workouts=t.recent_workouts.slice(0,2)}
 if(t.recent_garmin?.length>3){t.recent_garmin_omitted=(t.recent_garmin_omitted||0)+t.recent_garmin.length-3;t.recent_garmin=t.recent_garmin.slice(0,3)}
 if(data.training_accountability){
  const a=data.training_accountability,sp=a.day_columns?.indexOf("sports"),ex=a.day_columns?.indexOf("upcoming_exercises");
  for(const row of a.days||[]){if(sp>=0)row[sp]=null;if(ex>=0)row[ex]=null}
  a.daily_excerpts_omitted=true;
 }
 if(data.garmin&&data.comparison_garmin){
  delete data.garmin.recent_activities;delete data.comparison_garmin.recent_activities;
  delete data.garmin.vo2;delete data.comparison_garmin.vo2;
 }
 for(const x of [data.recent_7_days,data.recent_28_days])if(x?.strength)x.strength=pick(x.strength,["sessions","training_days","sets","reps","primary_muscle_sets","external_volume_kg"]);
 if(data.body_journal?.recent_measurements)delete data.body_journal.recent_measurements;
 if(data.cardio_context?.length)for(const c of data.cardio_context){delete c.previous;delete c.comparable;delete c.last7;delete c.last28}

}
