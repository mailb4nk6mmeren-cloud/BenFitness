/* Descriptive individual monitoring, not a medical score or a causal model.
 * All dates use the existing Garmin record_date semantics. No data writes.
 * Duplicate/conflicting daily readings are excluded, not averaged or zero-filled.
 */
const arr=x=>Array.isArray(x)?x:[];
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const num=(v,min,max)=>v!==null&&v!==undefined&&typeof v!=="boolean"&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const rnd=n=>Math.round(n*100)/100;
function quantile(values,p){const a=values.slice().sort((x,y)=>x-y);if(!a.length)return null;const i=(a.length-1)*p,j=Math.floor(i);return rnd(a[j]+(a[Math.ceil(i)]-a[j])*(i-j))}
function collect(records,asOf){
 const daily={hrv_ms:new Map(),sleep_hours:new Map(),sleep_score:new Map(),resting_hr:new Map(),stress:new Map(),weight_kg:new Map()};
 const put=(key,d,v)=>{if(v===null)return;const m=daily[key];if(!m.has(d))m.set(d,v);else if(m.get(d)!==v)m.set(d,null)};
 const acts=new Map(),badIds=new Set();
 for(const r of arr(records)){
  const d=r?.record_date,p=r?.payload||{};
  if(!validDate(d)||d<shift(asOf,-89)||d>asOf)continue;
  if(r.record_type==="hrv")put("hrv_ms",d,num(p.lastNightAvg,1,300));
  if(r.record_type==="sleep"){const sec=num(p.sleepTimeSeconds,0,86400);put("sleep_hours",d,sec===null?null:sec/3600);put("sleep_score",d,num(p.sleepScores?.overall?.value??p.sleepScore,0,100))}
  if(r.record_type==="daily_health"){put("resting_hr",d,num(p.restingHeartRate,20,180));put("stress",d,num(p.averageStressLevel,0,100))}
  if(r.record_type==="weight"){
   // Garmin weight payloads use grams in weight, kilograms only when explicit.
   const kg=num(p.weightKg??p.weight_kg,25,350),grams=num(p.weight,25000,350000);put("weight_kg",d,kg??(grams===null?null:grams/1000))
  }
  if(r.record_type==="activity"){
   const raw=r.external_id??p.activityId,id=raw==null?null:String(raw);
   const v={date:d,load:num(p.activityTrainingLoad,0,10000),sport:String(p.activityType?.typeKey||"unknown").slice(0,60)};
   if(!id){badIds.add(d);continue}
   if(acts.has(id)&&JSON.stringify(acts.get(id))!==JSON.stringify(v)){badIds.add(acts.get(id).date);badIds.add(d)}
   else acts.set(id,v)
  }
 }
 const loads=new Map();
 for(const a of acts.values()){const q=loads.get(a.date)||{sum:0,complete:true,n:0};q.n++;if(a.load===null)q.complete=false;else q.sum+=a.load;loads.set(a.date,q)}
 for(const d of badIds){const q=loads.get(d)||{sum:0,complete:false,n:0};q.complete=false;loads.set(d,q)}
 return {daily,loads}
}
const vals=(m,a,b)=>[...m].filter(([d,v])=>d>=a&&d<=b&&v!==null).sort((a,b)=>a[0].localeCompare(b[0]));
function reference(m,key,a){
 const prior=vals(m,shift(a,-30),shift(a,-3)),now=vals(m,shift(a,-2),a);
 const base=prior.map(x=>x[1]),recent=now.map(x=>x[1]);
 const out={metric:key,prior_n:base.length,recent_n:recent.length,latest:now.at(-1)?.[0]??null};
 if(base.length<14||recent.length<2)return {...out,status:"insufficient"};
 const med=quantile(base,.5),q1=quantile(base,.25),q3=quantile(base,.75),current=quantile(recent,.5),iqr=q3-q1;
 // Outside personal quartiles by a further half IQR; not a validated clinical threshold.
 // Avoid classification on a perfectly flat or rounded reference.
 const status=iqr<=0?"flat_reference":current<q1-iqr*.5?"below_personal_range":current>q3+iqr*.5?"above_personal_range":"within_or_near_range";
 return {...out,status,prior_median:med,prior_q1:q1,prior_q3:q3,recent_median:current}
}
function loadResponse(loads,m,a,illness){
 const pairs=[];
 for(const [d,q] of loads){
  if(!q.complete||q.n===0||d>=a||d<shift(a,-88)||illness.some(x=>Math.abs(Date.parse(d)-Date.parse(x))<=2*86400000))continue;
  const h=m.get(d),next=m.get(shift(d,1));
  if(h==null||next==null)continue;
  pairs.push({d,load:q.sum,delta:next-h})
 }
 pairs.sort((a,b)=>a.load-b.load||a.d.localeCompare(b.d));
 const n=pairs.length,half=Math.floor(n/2);
 if(n<12||pairs[half-1].load>=pairs[half].load)return {metric:"next_date_hrv_delta",n,status:"insufficient_or_tied"};
 const low=pairs.slice(0,half),high=pairs.slice(-half);
 return {metric:"next_date_hrv_delta",n,status:"exploratory",from:pairs.map(x=>x.d).sort()[0],to:pairs.map(x=>x.d).sort().at(-1),low:[low.length,rnd(low.at(-1).load),quantile(low.map(x=>x.delta),.5)],high:[high.length,rnd(high[0].load),quantile(high.map(x=>x.delta),.5)]}
}
export function adaptivePatterns(records,timeline,asOf){
 if(!validDate(asOf))throw Error("Invalid analysis date");
 const {daily,loads}=collect(records,asOf);
 const metrics=Object.keys(daily),coverage=Object.fromEntries(metrics.map(k=>[k,[7,28,90].map(n=>vals(daily[k],shift(asOf,1-n),asOf).length)]));
 const illness=arr(timeline?.illness_reports).map(x=>x[0]).filter(validDate);
 const references=metrics.filter(k=>k!=="weight_kg"&&k!=="stress").map(k=>reference(daily[k],k,asOf));
 const w=[vals(daily.weight_kg,shift(asOf,-27),shift(asOf,-14)),vals(daily.weight_kg,shift(asOf,-13),asOf)];
 const weight=w.every(v=>v.length>=4)?{metric:"weight_kg",status:"descriptive",prior:[w[0].length,quantile(w[0].map(x=>x[1]),.5)],recent:[w[1].length,quantile(w[1].map(x=>x[1]),.5)]}:{metric:"weight_kg",status:"insufficient",prior_n:w[0].length,recent_n:w[1].length};
 const response=loadResponse(loads,daily.hrv_ms,asOf,illness);
 const region=arr(timeline?.latest_region_observations).filter(r=>r&&validDate(r.date)&&r.date<=asOf).map(r=>({date:r.date,region:String(r.region||"").slice(0,40),side:String(r.side||"").slice(0,12),status:r.conflict?"conflicting":r.date<shift(asOf,-6)?"historical":r.rest===0&&r.movement===0?"recent_zero_in_region":(r.rest>0||r.movement>0)?"recent_symptoms":"unknown"}));
 return {version:1,as_of:asOf,window_days:[7,28,90],coverage,references,weight,response,region};
}
export function adaptiveContext(a,max=3){
 // Compact typed tuples; instructions specify their order. No free-text hypotheses.
 const refs=a.references.filter(r=>r.status!=="insufficient").sort((x,y)=>Number(y.status.includes("personal_range"))-Number(x.status.includes("personal_range"))||y.recent_n-x.recent_n);
 const signals=refs.map(r=>["ref",r.metric,r.latest,r.prior_n,r.recent_n,r.prior_median,r.prior_q1,r.prior_q3,r.recent_median,r.status]);
 if(a.response.status==="exploratory")signals.splice(Math.min(2,signals.length),0,["load_hrv",a.response.from,a.response.to,a.response.n,a.response.low,a.response.high]);
 if(a.weight.status==="descriptive")signals.push(["weight",a.weight.prior,a.weight.recent]);
 // The complete coverage is available from the analytical module. Only send
 // metric coverage associated with selected signals; the base context has source coverage.
 const selected=signals.slice(0,max),keys=new Set(selected.flatMap(s=>s[0]==="ref"?[s[1]]:s[0]==="load_hrv"?["hrv_ms"]:["weight_kg"]));
 return {as_of:a.as_of,coverage:Object.fromEntries([...keys].map(k=>[k,a.coverage[k]])),signals:selected,region:a.region.slice(0,max===1?1:2),omitted:Math.max(0,signals.length-max)};
}
export function fitAdaptivePatterns(data,instructions,kind,patterns,fitBase){
 const baseline=fitBase(data,instructions);
 if(!baseline.fit.ok)return baseline;
 const guard=x=>JSON.stringify([x.decision_timeline?.schedule_advice,x.decision_timeline?.today_workouts?.map(w=>w.slice(0,10)),x.decision_timeline?.today_garmin,x.decision_timeline?.illness_reports,x.decision_timeline?.recent_explicit_pain,x.decision_timeline?.latest_region_observations,x.garmin_freshness,x.current_goal,x.months]);
 const initial=guard(baseline.fit.data);
 const rule="\nAdaptive_patterns: ref=[type,metric,datum,n28,n3,mediaan28,Q1,Q3,mediaan3,status]; 3d vs voorafgaande 28d. Load_hrv=[type,van,tot,n,laag,hoog], elk [n,grens,mediane HRV-delta volgende datum]. Weight: twee 14d [n,mediaan]. Coverage=7/28/90d. Verkennend, geen causaliteit of medische norm; verbind met ervaring en actie.";
 for(const max of [3,1]){
  const context=adaptiveContext(patterns,max);
  if(!context.signals.length&&!context.region.length)break;
  const next=fitBase({...data,adaptive_patterns:context},instructions+rule);
  if(next.fit.ok&&next.fit.data.adaptive_patterns&&guard(next.fit.data)===initial&&next.selected.length>=baseline.selected.length)return next
 }
 return baseline
}
