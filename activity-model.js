/* Shared deterministic activity reconciliation. Read only; source records are never changed. */
function ulNum(v){if(v===null||v===undefined||typeof v==='boolean'||String(v).trim()==='')return null;let n=Number(String(v).replace(',','.'));return Number.isFinite(n)&&n>=0?n:null}
function ulSport(s){let k=String(s||'').toLowerCase().replace(/[-_]+/g,' ');if(/strength|kracht|weight training|bodybuilding/.test(k))return 'strength';if(/swim|zwem/.test(k))return 'swim';if(/running|hardlop|jog|treadmill|trail run/.test(k))return 'run';if(/mountain bik|mountainbik|\bmtb\b/.test(k))return 'mtb';if(/cycling|biking|fiets|wielren|spinning|bike/.test(k))return 'bike';if(/walking|wandelen|hiking|wandel/.test(k))return 'walk';if(/squash/.test(k))return 'squash';if(/cardio|elliptical|crosstrainer|rowing|roeien/.test(k))return 'cardio';return 'other'}
function ulMetrics(p){
 let n=k=>ulNum(p[k]),div=(v,d)=>v===null?null:Math.round(v/d*100)/100;
 let zones=Array.from({length:5},(_,i)=>n('hrTimeInZone_'+(i+1)));
 return {duration_min:div(n('duration'),60),moving_min:div(n('movingDuration'),60),distance_km:div(n('distance'),1000),avg_hr:n('averageHR'),max_hr:n('maxHR'),calories:n('calories'),aerobic_effect:n('aerobicTrainingEffect'),anaerobic_effect:n('anaerobicTrainingEffect'),training_load:n('activityTrainingLoad'),avg_speed_kmh:n('averageSpeed')===null?null:Math.round(n('averageSpeed')*360)/100,elevation_m:n('elevationGain'),avg_swolf:n('averageSwolf'),run_cadence:n('averageRunningCadenceInStepsPerMinute'),bike_cadence:n('averageBikingCadenceInRevPerMinute'),avg_power_w:n('averagePower'),vo2max:n('vO2MaxValue'),zone_minutes:zones.some(v=>v!==null)?zones.map(v=>div(v,60)):null}
}
function ulReconcile(workouts,records){
 let local=workouts.filter(w=>w&&typeof w.key==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(w.date)&&['strength','cardio','rest'].includes(w.type)).map(w=>({id:'local:'+w.key,date:w.date,local:w,garmin:null,match:'local',sport:w.type==='strength'?'strength':w.type==='rest'?'rest':ulSport(w.activity||w.name),possible_overlap:false}));
 let unique=new Map();
 for(let r of records){if(r.record_type!=='activity'||!r.payload||!/^\d{4}-\d{2}-\d{2}$/.test(r.record_date))continue;let p=r.payload,id=String(r.external_id??p.activityId??'');if(!id||unique.has(id))continue;let type=String(p.activityType?.typeKey||'unknown');unique.set(id,{id:'garmin:'+id,date:r.record_date,local:null,garmin:{id,type,name:String(p.activityName||type),start:String(p.startTimeLocal||''),metrics:ulMetrics(p)},match:'garmin',sport:ulSport(type),possible_overlap:false})}
 let garmin=[...unique.values()];
 const compatible=(l,g)=>l.date===g.date&&(l.sport===g.sport||(l.sport==='other'&&l.local.type==='cardio'&&g.sport!=='strength')||(l.sport==='cardio'&&g.sport!=='strength'&&g.sport!=='walk'));
 const close=(a,b,tol,rel)=>Math.abs(a-b)<=Math.max(tol,Math.max(a,b)*rel);
 const plausible=(l,g)=>{
  if(!l.local.finished||!compatible(l,g)||l.sport==='other')return false;
  if(l.sport==='strength')return true;
  if(l.sport!==g.sport)return false;
  let m=g.garmin.metrics,d=ulNum(l.local.duration),km=ulNum(l.local.distance),evidence=0;
  if(d>0&&m.duration_min>0){if(!close(d,m.duration_min,5,.15))return false;evidence++}
  if(km>0&&m.distance_km>0){if(!close(km,m.distance_km,.2,.12))return false;evidence++}
  return evidence>0
 };
 // Unique candidate on BOTH sides, including unfinished local entries when checking ambiguity.
 for(let l of local){if(l.local.type==='rest')continue;let candidates=garmin.filter(g=>compatible(l,g));if(candidates.length!==1)continue;let g=candidates[0];if(local.filter(x=>compatible(x,g)).length!==1||!plausible(l,g))continue;l.garmin=g.garmin;l.match='probable';g.match='linked'}
 let remaining=garmin.filter(g=>g.match!=='linked');
 for(let l of local.filter(x=>x.match==='local'&&x.local.type!=='rest'))for(let g of remaining.filter(x=>compatible(l,x))){l.possible_overlap=true;g.possible_overlap=true}
 return [...local,...remaining].sort((a,b)=>b.date.localeCompare(a.date)||String(b.garmin?.start||'').localeCompare(String(a.garmin?.start||''))||a.id.localeCompare(b.id))
}
