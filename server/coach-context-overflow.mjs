/* Overflow compaction for the actual v2 tuple representation. No source records are changed. */
export function compactAccountabilityTuples(a){
 if(!a||!Array.isArray(a.day_columns)||!Array.isArray(a.days))return;
 const ix=k=>a.day_columns.indexOf(k),sp=ix("sports"),om=ix("sports_omitted"),ex=ix("upcoming_exercises"),dt=ix("date");
 if([sp,om,ex,dt].some(i=>i<0))return;
 for(const d of a.days){
  if(!Array.isArray(d))continue;
  if(Array.isArray(d[sp])&&d[sp].length>5){d[om]=(Number(d[om])||0)+d[sp].length-5;d[sp]=d[sp].slice(0,5)}
  if(Array.isArray(d[ex])&&d[ex].length>5){a.upcoming_exercises_omitted??={};a.upcoming_exercises_omitted[d[dt]]=(a.upcoming_exercises_omitted[d[dt]]||0)+d[ex].length-5;d[ex]=d[ex].slice(0,5)}
 }
 for(const d of a.recent_deviations||[])if(typeof d.detail==="string")d.detail=d.detail.slice(0,100);
}
export function compactOverflowHistory(data,kind,stage,trim){
 stage("overflow_activity_excerpts",()=>{
  for(const g of [data.garmin,data.comparison_garmin,data.recent_7_days?.garmin,data.recent_28_days?.garmin]){
   if(Array.isArray(g?.recent_activities)&&g.recent_activities.length){g.recent_activities_omitted=(g.recent_activities_omitted||0)+g.recent_activities.length;delete g.recent_activities}
  }
 });
 stage("overflow_optional_history",()=>{
  trim(data,"weight_entries",1,true,"weight_entries_omitted");
  trim(data.performance_evidence,"matched_exercises",0,false,"matched_exercises_omitted");
  trim(data,"exercise_comparisons",0,false,"exercise_comparisons_omitted");
  trim(data.unified_training,"recent_sessions",1,false,"recent_omitted");
  if(data.expert_context)delete data.expert_context.rolling_7day_windows;
  for(const c of data.cardio_context||[]){delete c.previous;delete c.comparable}
 });
 stage("overflow_daily_duplicate_metrics",()=>{
  if(kind!=="day"&&kind!=="morning")return;
  // Daily metrics already have dated current/latest values and 7-day baseline in health_context.
  if(data.health_context&&data.garmin)for(const k of ["sleep_hours","sleep_score","hrv_ms","resting_hr","stress","steps"])if(data.health_context[k])delete data.garmin[k];
  // Retain original 7/28-day aggregates, dated recovery, goals and accountability.
 });
}
