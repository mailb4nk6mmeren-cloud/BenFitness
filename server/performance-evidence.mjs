/* 9.2 phase A: deterministic, observed data only. No writes or AI calls. */
function performanceEvidence(workouts,garmin,body,asOf,modeOf){
 const num=v=>v!==null&&v!==undefined&&typeof v!=='boolean'&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
 const round=(x,n=2)=>Math.round(x*10**n)/10**n;
 const day=n=>new Date(Date.parse(asOf+'T12:00:00Z')-n*86400000).toISOString().slice(0,10);
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=day(89)&&d<=asOf;
 const arr=x=>Array.isArray(x)?x:[];
 const mean=a=>a.length?round(a.reduce((s,v)=>s+v,0)/a.length):null;
 const sessions=[],history=new Map();
 for(const r of arr(workouts).filter(r=>validDate(r.record_date)&&r.payload?.finished===true&&r.payload.type==='strength').sort((a,b)=>a.record_date.localeCompare(b.record_date)||String(a.workout_key).localeCompare(String(b.workout_key)))){
  const muscles=new Map();let total=0;
  for(const e of arr(r.payload.ex)){
   const mode=modeOf(e),name=String(e.name||'').trim().slice(0,90),key=JSON.stringify([String(e.id||''),name.toLowerCase(),mode]);
   const sets=arr(e.rows).map((s,i)=>s?{...s,position:i+1}:null).filter(s=>s&&s.done===true&&s.excluded!==true&&num(s.kg)>=0&&num(s.kg)!==null&&Number.isInteger(num(s.reps))&&num(s.reps)>0).map(s=>[num(s.kg),num(s.reps),num(s.rir)>=0&&num(s.rir)<=10?num(s.rir):null,s.position]);
   if(!sets.length)continue;
   const m=String(e.primaryMuscle||'Onbekend').slice(0,50);muscles.set(m,(muscles.get(m)||0)+sets.length);total+=sets.length;
   if(!name||!e.id||mode!=='load')continue;
   const list=history.get(key)||[];list.push({date:r.record_date,name,sets,pain:num(r.payload.pain),nextPain:num(r.payload.nextPain)});history.set(key,list);
  }
  if(total)sessions.push({date:r.record_date,total,muscles});
 }
 const windows=[7,28,90].map(n=>{const s=sessions.filter(x=>x.date>=day(n-1));return {days:n,sessions:s.length,sets:s.reduce((a,x)=>a+x.total,0),training_days:new Set(s.map(x=>x.date)).size}});
 const muscles=new Map();
 for(const x of sessions)for(const [m,v] of x.muscles){const t=muscles.get(m)||[0,0,0];[7,28,90].forEach((n,i)=>{if(x.date>=day(n-1))t[i]+=v});muscles.set(m,t)}
 const muscleRows=[...muscles].sort((a,b)=>b[1][0]-a[1][0]||b[1][2]-a[1][2]);
 const comparisons=[];
 for(const list of history.values()){
  const latest=list.at(-1),prior=list.filter(x=>x.date<latest.date).at(-1);if(!prior)continue;
  // Match set position, reps and known identical RIR. No automatic progression.
  const matches=[];for(const a of latest.sets){
   const b=prior.sets.find(x=>x[3]===a[3]);if(b&&a[0]>0&&b[0]>0&&a[1]===b[1]&&a[2]!==null&&a[2]===b[2])matches.push([a[3],b[0],a[0],a[1],a[2]]);
  }
  comparisons.push({exercise:latest.name,dates:[prior.date,latest.date],matching_sets:matches.slice(0,4),matched_count:matches.length,session_pain:[latest.pain,latest.nextPain]});
 }
 comparisons.sort((a,b)=>b.dates[1].localeCompare(a.dates[1])||b.matched_count-a.matched_count);
 // Weight: latest valid daily sample, Garmin wins same date; compare only same-source halves with >=3 days each.
 const weights=new Map();for(const r of arr(body).filter(r=>validDate(r.record_date)&&r.event_type==='weight').sort((a,b)=>String(a.recorded_at).localeCompare(String(b.recorded_at)))){const v=num(r.payload?.weight_kg);if(v>=20&&v<=350)weights.set(r.record_date,{v,source:'manual'})}
 for(const r of arr(garmin).filter(r=>validDate(r.record_date)&&r.record_type==='weight').sort((a,b)=>String(a.payload?.measured_at).localeCompare(String(b.payload?.measured_at)))){const v=num(r.payload?.weight_kg);if(v>=20&&v<=350)weights.set(r.record_date,{v,source:'garmin'})}
 const weight=[14,28,90].map(n=>{const recent=[],prior=[];for(const [d,x] of weights)if(d>=day(n-1))(d>=day(n/2-1)?recent:prior).push(x);const sources=new Set([...recent,...prior].map(x=>x.source)),a=mean(prior.map(x=>x.v)),b=mean(recent.map(x=>x.v));return {days:n,prior_n:prior.length,recent_n:recent.length,prior_mean:a,recent_mean:b,change_kg:prior.length>=3&&recent.length>=3&&sources.size===1?round(b-a):null}});
 const hrv=new Map();for(const r of arr(garmin))if(r.record_type==='hrv'&&validDate(r.record_date)&&r.record_date>=day(28)&&r.record_date<asOf){const v=num(r.payload?.lastNightAvg);if(v>0)hrv.set(r.record_date,v)}
 const hv=[...hrv.values()].sort((a,b)=>a-b),mid=Math.floor(hv.length/2),median=hv.length>=7?round(hv.length%2?hv[mid]:(hv[mid-1]+hv[mid])/2):null;
 const recentCardio=[...new Map(arr(garmin).filter(r=>r.record_type==='activity'&&validDate(r.record_date)&&r.record_date>=day(6)&&num(r.payload?.duration)>0&&/run|swim|cycling|bik|treadmill/i.test(r.payload?.activityType?.typeKey||'')).map((r,i)=>[String(r.external_id??r.payload?.activityId??('row-'+i)),r])).values()];
 const high=recentCardio.filter(r=>num(r.payload?.aerobicTrainingEffect)>=3.5);
 const near=high.filter(r=>sessions.some(x=>Math.abs(Date.parse(x.date)-Date.parse(r.record_date))<=86400000&&[...x.muscles.keys()].some(m=>/quad|hamstring|glut|bil|kuit|calf|leg|bovenbeen|onderbeen|been/i.test(m))));
 const latestWeight=[...weights].sort((a,b)=>b[0].localeCompare(a[0]))[0];
 return {version:'9.2-A1',as_of:asOf,observed_only:true,first_strength_date:sessions[0]?.date||null,strength_windows:windows,primary_muscle_sets:{columns:['muscle','7d','28d','90d'],rows:muscleRows.slice(0,16).map(([m,v])=>[m,...v]),omitted:Math.max(0,muscleRows.length-16)},matched_set_columns:['position','prior_kg','latest_kg','reps','RIR'],matched_exercises:comparisons.slice(0,4),matched_exercises_omitted:Math.max(0,comparisons.length-4),weight_windows:weight,latest_weight_protein_reference:latestWeight?{date:latestWeight[0],kg:latestWeight[1].v,source:latestWeight[1].source,g_per_day:[Math.round(latestWeight[1].v*1.6),Math.round(latestWeight[1].v*2.2)]}:null,hrv_prior_28_n:hv.length,hrv_prior_28_median:median,hybrid:{cardio_sessions_7d:recentCardio.length,aerobic_effect_ge_3_5_sessions:high.length,near_lower_body_day:near.length,criterion:'same or adjacent calendar day; timing/causality unknown'}};
}
export {performanceEvidence};
