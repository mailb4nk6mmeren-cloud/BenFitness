/* BenFitness 9.0.1 — deterministic context budgeting. No data writes or AI calls. */
/* Lossless readable tables: only identical key sets, ordered rows, all values retained. */
function packCoachTables(value,encode=x=>new TextEncoder().encode(x).length){
 let tables=0;
 const visit=v=>{
  if(Array.isArray(v)){
   const items=v.map(visit);
   if(items.length>=2&&v.every(x=>x&&typeof x==="object"&&!Array.isArray(x))){
    const columns=Object.keys(v[0]);
    if(columns.length>=2&&v.every(x=>Object.keys(x).length===columns.length&&columns.every(k=>Object.prototype.hasOwnProperty.call(x,k)))){
     const table={columns,rows:items.map(x=>columns.map(k=>x[k]))};
     if(encode(JSON.stringify(table))<encode(JSON.stringify(items))){tables++;return table}
    }
   }
   return items;
  }
  if(v&&typeof v==="object")return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,visit(x)]));
  return v;
 };
 return {value:visit(value),tables};
}
function fitCoachContext(source,instructions,kind,encode=x=>new TextEncoder().encode(x).length){
 const data=JSON.parse(JSON.stringify(source)),limit=21000;
 const before=encode(JSON.stringify(data))+encode(instructions),steps=[];
 let packed=false;
 const payload=()=>packed?packCoachTables(data,encode):{value:data,tables:0};
 const serialize=()=>JSON.stringify(payload().value),size=()=>encode(serialize())+encode(instructions);
 const arr=v=>Array.isArray(v)?v:[];
 const clip=(v,n)=>typeof v==="string"?v.slice(0,n):v;
 const finish=()=>{const p=payload(),input=JSON.stringify(p.value),after=encode(input)+encode(instructions);return {data,input,before,after,limit,steps,packed_tables:p.tables,lossless:steps.length===0,ok:after<=limit}};
 const stage=(name,fn)=>{if(size()<=limit)return;fn();steps.push(name);data.context_compaction={level:steps.length,steps:steps.slice(),note:"Some detail omitted to fit the budget. Absence of a record is not evidence of absence; totals and coverage refer to source windows, not the retained excerpts."}};
 const trim=(o,k,n,recent=true,countKey=null)=>{if(!o||!Array.isArray(o[k]))return;let a=o[k],removed=Math.max(0,a.length-n);if(!removed)return;o[k]=n===0?[]:recent?a.slice(-n):a.slice(0,n);if(countKey)o[countKey]=(Number(o[countKey])||0)+removed};
 const exp=()=>data.expert_context;
 const sessions=()=>arr(exp()?.recent_strength_sessions);
 const exercises=()=>sessions().flatMap(s=>arr(s.exercises));
 const unified=()=>data.unified_training;
 const recovery=()=>data.recovery_journal;
 const memoryRank=()=>{if(!Array.isArray(data.coach_memory))return;let words=new Set(String(data.question||[data.current_goal?.focus,data.current_goal?.limitations,data.current_goal?.strength_goals].filter(Boolean).join(" ")).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[]);let ranked=data.coach_memory.map((m,i)=>({m,i,score:(/^(open|active|pending|planned|in_progress)$/.test(m.state||"")?3:0)+[...new Set(String(m.content||"").toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[])].filter(w=>words.has(w)).length*2})).sort((a,b)=>b.score-a.score||a.i-b.i);data.coach_memory=ranked.slice(0,4).map(x=>x.m)};
 if(before<=limit)return finish();
 packed=true;
 if(size()<=limit)return finish();
 stage("deduplicate",()=>{
  for(const g of [data.garmin,data.comparison_garmin,data.recent_7_days?.garmin,data.recent_28_days?.garmin])if(g&&unified())delete g.recent_activities;
  if(data.goal_at_period_end&&JSON.stringify(data.goal_at_period_end)===JSON.stringify(data.current_goal))delete data.goal_at_period_end;
  trim(data,"goal_versions_in_period",2);trim(data,"weight_entries",5);
  trim(data,"previous_reports",1,false);trim(data,"chat_history",3);
  memoryRank();
 });
 stage("older_exercise_details",()=>{
  for(const e of exercises())trim(e,"previous_comparable",1);
  if(exp())trim(exp(),"recent_strength_sessions",2,true,"older_sessions_omitted");
  for(const e of arr(exp()?.planned_exercise_history))trim(e,"history",1);
  trim(data,"exercise_comparisons",14,false,"exercise_comparisons_omitted");
  trim(data.weight_context,"recent_measurements",4);
 });
 stage("redundant_windows",()=>{
  if(exp()&&data.health_context&&data.recent_7_days?.garmin)delete data.recent_7_days.garmin;
  for(const g of [data.garmin,data.comparison_garmin,data.recent_7_days?.garmin,data.recent_28_days?.garmin])if(g)trim(g,"vo2",2);
  if(exp())trim(exp(),"recent_strength_sessions",1,true,"older_sessions_omitted");
  for(const e of exercises()){trim(e,"sets",6,false,"sets_omitted");for(const p of arr(e.previous_comparable))trim(p,"sets",4,false,"sets_omitted")}
  trim(exp(),"planned_exercise_history",6,false,"planned_history_omitted");
  trim(data,"chat_history",2);delete data.previous_reports;
  trim(unified(),"recent_sessions",6,false,"recent_omitted");
 });
 stage("selected_detail",()=>{
  for(const s of sessions()){
   // Preserve the most recent workout's exact sets for its first exercises;
   // retain all remaining exercise names and total sets as compact summaries.
   s.exercises=arr(s.exercises).map((e,i)=>i<6?e:{name:e.name,primary_muscle:e.primary_muscle,load_mode:e.load_mode,recorded_warmup_count:e.recorded_warmup_count,set_count:e.set_count,sets_omitted:e.set_count,detail_omitted:true});
   s.session_note=clip(s.session_note,100);
  }
  trim(unified(),"recent_sessions",4,false,"recent_omitted");
  trim(recovery(),"latest_checkins",3,true,"older_checkins_omitted");
  trim(recovery(),"recent_complaints",3,true,"older_complaints_omitted");
  trim(data,"exercise_comparisons",8,false,"exercise_comparisons_omitted");
  trim(data.weight_context,"recent_measurements",3);
  for(const g of [data.recent_7_days?.garmin,data.recent_28_days?.garmin])if(g){delete g.sports;delete g.vo2}
  if(exp()?.plan_context)for(const d of [exp().plan_context.today,exp().plan_context.tomorrow])trim(d,"exercises",8,false,"exercises_omitted");
 });
 stage("compact_history",()=>{
  if(exp()){
   trim(exp(),"planned_exercise_history",4,false,"planned_history_omitted");
   trim(exp(),"recent_session_timeline",4);
   for(const e of exercises()){trim(e,"previous_comparable",0);trim(e,"sets",4,false,"sets_omitted")}
  }
  trim(data,"exercise_comparisons",4,false,"exercise_comparisons_omitted");
  trim(data,"goal_versions_in_period",0);
  trim(data,"chat_history",1);
  if(Array.isArray(data.coach_memory))data.coach_memory=data.coach_memory.slice(0,2).map(m=>({...m,content:clip(m.content,160),outcome:clip(m.outcome,80)}));
  trim(data.weight_context,"recent_measurements",1);
  if(data.recent_7_days?.garmin)delete data.recent_7_days.garmin;
  if(data.recent_28_days?.garmin)delete data.recent_28_days.garmin;
 });
 stage("minimal_detail",()=>{
  // Keep the latest complaint and check-in, current goals, dated recovery,
  // weight and period totals. Only optional detail is sacrificed first.
  trim(recovery(),"latest_checkins",2,true,"older_checkins_omitted");
  trim(recovery(),"recent_complaints",2,true,"older_complaints_omitted");
  trim(unified(),"recent_sessions",2,false,"recent_omitted");
  if(exp()){
   trim(exp(),"planned_exercise_history",2,false,"planned_history_omitted");
   for(const s of sessions())trim(s,"exercises",4,false,"exercises_omitted");
   if(exp().plan_context){for(const d of [exp().plan_context.today,exp().plan_context.tomorrow])trim(d,"exercises",4,false,"exercises_omitted");delete exp().plan_context.week}
   delete exp().recent_session_timeline;
  }
  for(const key of ["current_goal","goal_at_period_end"])if(data[key])for(const k of Object.keys(data[key]))data[key][k]=clip(data[key][k],k==="limitations"?400:120);
  delete data.coach_memory;delete data.chat_history;
 });
 stage("bounded_core",()=>{
  // Explicit omission rather than fabricated zeroes.
  if(exp()){
   const x=exp();x.recent_strength_sessions=sessions().map(s=>({...s,exercises:arr(s.exercises).slice(0,2).map(e=>({...e,previous_comparable:[]})),exercises_omitted:(s.exercises_omitted||0)+Math.max(0,arr(s.exercises).length-2)}));
   delete x.planned_exercise_history;delete x.plan_context;
  }
  trim(data,"exercise_comparisons",2,false,"exercise_comparisons_omitted");
  const boundMap=(o,k,n)=>{if(o?.[k]&&typeof o[k]==="object"){const all=Object.entries(o[k]);if(all.length>n){o[k]=Object.fromEntries(all.slice(0,n));o[k+"_categories_omitted"]=all.length-n}}};
  for(const x of [data.strength,data.comparison_strength,data.training,data.recent_7_days?.strength,data.recent_28_days?.strength,...arr(exp()?.rolling_7day_windows)])boundMap(x,"primary_muscle_sets",12);
  for(const g of [data.garmin,data.comparison_garmin]){boundMap(g,"sports",8);if(g)trim(g,"vo2",1)}
  if(data.health_context)trim(data.health_context,"sleep_stages_today",1);
  if(data.data_quality)delete data.data_quality.daily_detail_note;
 });
 return finish();
}
export {fitCoachContext,packCoachTables};
