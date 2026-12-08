/* Pure calculations. No IO, no medical readiness score. */
export function coachBudget(rows,budget=5){
 let input=0,output=0,metered=0;
 for(const r of rows){if(Number.isSafeInteger(r.input_tokens)&&r.input_tokens>=0&&Number.isSafeInteger(r.output_tokens)&&r.output_tokens>=0){input+=r.input_tokens;output+=r.output_tokens;metered++}}
 const cost=(input*.75+output*4.5)/1e6;
 return {budget_usd:budget,input_tokens:input,output_tokens:output,estimated_cost_usd:cost,estimated_remaining_usd:Math.max(0,budget-cost),estimated_remaining_tokens_at_observed_mix:cost>0?Math.floor((input+output)*Math.max(0,budget-cost)/cost):null,requests:rows.length,metered,unmetered:rows.length-metered,price_basis:"gpt-5.4-mini standard uncached estimate; not billing balance"};
}
export function coachAccountability(workouts,garmin,plan,asOf,reconcile,rowsOf){
 const shift=(d,n)=>{let t=new Date(d+"T12:00:00Z");t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
 const clean=(v,n)=>typeof v==="string"?v.slice(0,n):"";
 const idx=d=>(new Date(d+"T12:00:00Z").getUTCDay()+6)%7;
 const validCompletion=w=>["partial","skipped"].includes(w?.completion?.status);
 const actual=workouts.filter(r=>r.payload?.finished===true&&r.payload?.completion?.status!=="skipped"&&r.payload?.type!=="rest");
 const entries=reconcile(actual.map(r=>({...r.payload,key:r.workout_key,date:r.record_date})),garmin).filter(x=>x.sport!=="rest"&&x.date<=asOf);
 const deviations=workouts.filter(r=>r.record_date>=shift(asOf,-6)&&r.record_date<=asOf&&validCompletion(r.payload)).map(r=>({date:r.record_date,workout:clean(r.payload.name,80),status:r.payload.completion.status,reason:clean(r.payload.completion.reason,40),detail:clean(r.payload.completion.detail,160),performed_sets:r.payload.type==="strength"?(r.payload.ex||[]).reduce((n,e)=>n+rowsOf(e).length,0):null,planned_sets:Number.isInteger(r.payload.completion.planned_sets)?r.payload.completion.planned_sets:null})).slice(-8);
 const summarize=(from,to)=>{
  const items=entries.filter(x=>x.date>=from&&x.date<=to);
  const localStrength=actual.filter(r=>r.record_date>=from&&r.record_date<=to&&r.payload.type==="strength");
  const sets=localStrength.flatMap(r=>(r.payload.ex||[]).flatMap(e=>rowsOf(e)));const rir=sets.map(s=>s[2]).filter(Number.isFinite);
  const muscles=Object.create(null);for(const r of localStrength)for(const e of r.payload.ex||[]){const n=rowsOf(e).length;if(n){let m=clean(e.primaryMuscle,50)||"onbekend";muscles[m]=(muscles[m]||0)+n}}
  const gm=items.filter(x=>x.garmin).map(x=>x.garmin.metrics),load=gm.map(m=>m.training_load).filter(Number.isFinite),dur=gm.map(m=>m.duration_min).filter(Number.isFinite);
  return {registered_items:items.length,possible_overlap:items.some(x=>x.possible_overlap),strength_sets:sets.length,known_rir_sets:rir.length,rir_0_2_sets:rir.filter(x=>x<=2).length,primary_muscle_sets:Object.fromEntries(Object.entries(muscles).sort((a,b)=>b[1]-a[1]).slice(0,8)),garmin_minutes:dur.length?Math.round(dur.reduce((a,b)=>a+b,0)):null,garmin_minutes_n:dur.length,garmin_load:load.length?Math.round(load.reduce((a,b)=>a+b,0)*10)/10:null,garmin_load_n:load.length,garmin_sessions:gm.length};
 };
 const days=[-2,-1,0,1,2].map(n=>{
  const date=shift(asOf,n),p=plan?.[idx(date)],items=entries.filter(x=>x.date===date);
  const d=deviations.filter(x=>x.date===date);
  const sports=items.slice(0,10).map(x=>({sport:x.sport,source:x.match,possible_overlap:x.possible_overlap,minutes:x.garmin?.metrics?.duration_min??null,load:x.garmin?.metrics?.training_load??null}));
  return {date,plan:p?{name:clean(p.name,80),type:p.type,planned_sets:p.type==="strength"?p.exercises?.reduce((a,e)=>a+(e.planned_sets||0),0):null,exercises:p.type==="strength"?(p.exercises||[]).slice(0,8).map(e=>clean(e.name,60)):undefined}:null,...(n<=0?{...summarize(date,date),sports,sports_omitted:Math.max(0,items.length-sports.length),deviations:d.map(x=>({status:x.status,reason:x.reason,performed_sets:x.performed_sets,planned_sets:x.planned_sets}))}:{})};
 });
 return {version:1,as_of:asOf,method:"Calendar dates, not exact rolling hours. Counts are registered items, not proven independent sessions when overlap. Strength sets and Garmin load stay separate; missing coverage is unknown. Current plan is not historical proof.",days,last_3_days:summarize(shift(asOf,-2),asOf),last_7_days:summarize(shift(asOf,-6),asOf),prior_7_days:summarize(shift(asOf,-13),shift(asOf,-7)),recent_deviations:deviations};
}

/* Lossless numeric workload tuples keep the existing AI context budget. */
export function compactCoachAccountability(a){
 const columns=["registered_items","possible_overlap","strength_sets","known_rir_sets","rir_0_2_sets","primary_muscle_sets","garmin_minutes","garmin_minutes_n","garmin_load","garmin_load_n","garmin_sessions"];
 const tuple=x=>columns.map(k=>x[k]??null);
 const sport_columns=["sport","source","possible_overlap","minutes","load"];
 return {version:2,as_of:a.as_of,method:a.method,load_columns:columns,
 day_columns:["date","current_plan_name","plan_type","planned_sets","upcoming_exercises","observed_load","sports","sports_omitted"],
 sport_columns,days:a.days.map(d=>[d.date,d.plan?.name??null,d.plan?.type??null,d.plan?.planned_sets??null,d.date>=a.as_of?d.plan?.exercises??null:null,d.date<=a.as_of?tuple(d):null,d.sports?.map(x=>sport_columns.map(k=>x[k]??null))??null,d.sports_omitted??null]),
 windows:{last_3_days:tuple(a.last_3_days),last_7_days:tuple(a.last_7_days),prior_7_days:tuple(a.prior_7_days)},recent_deviations:a.recent_deviations};
}
