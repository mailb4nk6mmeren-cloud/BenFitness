/* 90-day observational response profiles. Never infer a causal training prescription.
   Only explicitly finished, recorded sets; no imputed exposure or outcomes. */
function personalResponseEvidence(workouts,garmin,memory,asOf,modeOf){
 const arr=x=>Array.isArray(x)?x:[],num=x=>x!==null&&x!==undefined&&typeof x!=='boolean'&&String(x).trim()!==''&&Number.isFinite(Number(x))?Number(x):null;
 const date=n=>new Date(Date.parse(asOf+'T12:00:00Z')-n*86400000).toISOString().slice(0,10);
 const valid=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&x>=date(89)&&x<=asOf;
 const median=xs=>{let a=xs.slice().sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length?Math.round((a.length%2?a[i]:(a[i-1]+a[i])/2)*100)/100:null};
 const grouped=new Map(),sessionDays=new Set();
 for(const r of arr(workouts).filter(x=>valid(x.record_date)&&x.payload?.type==='strength'&&x.payload.finished===true)){
  for(const e of arr(r.payload.ex)){
   if(!e.id||!e.name||modeOf(e)!=='load')continue;
   const s=arr(e.rows)[0]; // fixed first recorded work-set position; no best-set selection bias
   if(!s||s.done!==true||s.excluded===true)continue;
   const kg=num(s.kg),reps=num(s.reps),rir=num(s.rir);if(!(kg>0)||!Number.isInteger(reps)||reps<1||reps>20||rir===null||rir<0||rir>10)continue;
   const key=JSON.stringify([String(e.id),String(e.name).trim().toLowerCase(),reps,rir]);
   const q=grouped.get(key)||{name:String(e.name).slice(0,90),reps,rir,days:new Map()};
   // Multiple sessions same day are ambiguous for a dated comparison.
   q.days.set(r.record_date,q.days.has(r.record_date)?null:kg);grouped.set(key,q);sessionDays.add(r.record_date);
  }
 }
 const exercise=[];
 for(const q of grouped.values()){
  const days=[...q.days].filter(([,v])=>v!==null).sort((a,b)=>a[0].localeCompare(b[0]));
  if(days.length<3)continue;
  const half=Math.floor(days.length/2),early=days.slice(0,half),late=days.slice(-half);
  // 3 observations are descriptive; 6 observations permit two medians, not a significance test.
  exercise.push({exercise:q.name,reps:q.reps,rir:q.rir,n:days.length,from:days[0][0],to:days.at(-1)[0],first_kg:days[0][1],last_kg:days.at(-1)[1],early_median_kg:half>=3?median(early.map(x=>x[1])):null,recent_median_kg:half>=3?median(late.map(x=>x[1])):null});
 }
 exercise.sort((a,b)=>b.n-a.n||b.to.localeCompare(a.to)||a.exercise.localeCompare(b.exercise));
 const records=new Map();for(const r of arr(garmin)){if(r.record_type!=='activity'||!valid(r.record_date))continue;const p=r.payload||{},id=r.external_id??p.activityId;if(id!=null)records.set(String(id),r)}
 const runs=[...records.values()].filter(r=>/^(running|trail_running|treadmill_running)$/.test(r.payload?.activityType?.typeKey||'')).map(r=>{const p=r.payload,km=num(p.distance),sec=num(p.duration),hr=num(p.averageHR),elev=num(p.elevationGain);return {date:r.record_date,start:String(p.startTimeLocal||''),type:p.activityType.typeKey,km:km===null?null:km/1000,sec,hr,elev}}).filter(x=>x.km>=1&&x.sec>0&&x.hr>0).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
 const last=runs.at(-1),comparables=last?runs.filter(x=>x.date<last.date&&x.type===last.type&&Math.abs(x.km-last.km)<=Math.max(x.km,last.km)*.15&&Math.abs(x.hr-last.hr)<=5&&(x.elev===null||last.elev===null||Math.abs(x.elev-last.elev)<=30)):[]; 
 const uniqueDays=comparables.filter(x=>comparables.filter(y=>y.date===x.date).length===1);
 const pace=x=>Math.round(x.sec/x.km);
 const run=last?{latest_date:last.date,latest_pace_sec_km:pace(last),latest_hr:last.hr,latest_km:Math.round(last.km*100)/100,comparable_n:uniqueDays.length,prior_median_pace_sec_km:uniqueDays.length>=3?median(uniqueDays.map(pace)):null,prior_dates:uniqueDays.slice(-3).map(x=>x.date),criterion:'same profile, distance ±15%, HR ±5 bpm, elevation ±30m if both known; weather/terrain unknown'}:null;
 const actions=arr(memory).filter(x=>x.kind==='action'&&['open','done','dismissed'].includes(x.state));
 const counts={open:actions.filter(x=>x.state==='open').length,done:actions.filter(x=>x.state==='done').length,adapted:actions.filter(x=>x.state==='done'&&/^Aangepast uitgevoerd: /.test(x.outcome||'')).length,dismissed:actions.filter(x=>x.state==='dismissed').length,with_feedback:actions.filter(x=>String(x.outcome||'').trim()).length,perceived_effect:Object.fromEntries(['positief','neutraal','negatief','onzeker'].map(v=>[v,actions.filter(x=>x.state==='done'&&String(x.outcome||'').replace(/^Aangepast uitgevoerd: /,'').startsWith('[Effect: '+v+'] ')).length]))};
 return {version:'9.4-response-v1',window_days:90,first_set_comparisons:exercise.slice(0,4),other_comparisons:Math.max(0,exercise.length-4),eligible_strength_days:sessionDays.size,run,action_sample:Array.isArray(memory)?counts:null,method:'First set, same ID/name/reps/RIR; technique/rest unknown. Action sample: latest memory entries only; self-report, not causal evidence.'};
}
function fitPersonalResponse(data,instructions,kind,response,library,fit,fitEvidence,quality){
 const base=fitEvidence(data,instructions,kind,library,fit);
 if(!base.fit.ok)return base;
 const minQuality=quality(base.fit.data);
 const hasRepeated=response.first_set_comparisons.length>0,hasRun=response.run?.comparable_n>=3,hasActions=response.action_sample&&Object.entries(response.action_sample).some(([k,v])=>k!=='perceived_effect'&&v>0);
 const coverage={version:response.version,window_days:90,eligible_strength_days:response.eligible_strength_days,comparable_exercise_groups:response.first_set_comparisons.length+response.other_comparisons,comparable_run_days:response.run?.comparable_n??null,action_sample:response.action_sample===null?null:hasActions?response.action_sample:{open:0,done:0,dismissed:0}};
 const relevant={...coverage,...(hasRepeated?{first_set_comparisons:response.first_set_comparisons}:{}),...(hasRun?{run:response.run}:{}),method:response.method};
 const candidates=[relevant,{...relevant,first_set_comparisons:relevant.first_set_comparisons?.slice(0,1)},coverage];
 const rule='\nPersonal_response: herhaalde gelijke eerste sets en kandidaat-loopvergelijkingen; geen causale conclusies. Action_sample is recente zelfrapportage, geen bewezen effect. Onvoldoende vergelijkingen: geen trendclaim. Bij relevante opvolging: evalueer volgende meting.';
 for(const personal_response of candidates){
  const next=fitEvidence({...data,personal_response},instructions+rule,kind,library,fit);
  if(next.fit.ok&&next.selected.length>=base.selected.length&&quality(next.fit.data).every((v,i)=>v>=minQuality[i]))return next;
 }
 return base;
}
export {personalResponseEvidence,fitPersonalResponse};
