/* Dated, cloud-derived observations attached to existing completed reports.
 * Not model-authored facts. Historical observations never override current data.
 * No raw notes, identifiers or report excerpts in this structure. */
const arr=x=>Array.isArray(x)?x:[];
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const metricNames=new Set(["hrv_ms","sleep_hours","sleep_score","resting_hr"]);
const statuses=new Set(["within_or_near_range","above_personal_range","below_personal_range","flat_reference"]);
const regionStates=new Set(["recent_zero_in_region","recent_symptoms","historical","unknown","conflicting"]);
const number=(n,min,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
const safeLabel=(s,n)=>typeof s==="string"?s.trim().toLowerCase().slice(0,n):"";
export function makeAdaptiveSnapshot(patterns){
 if(!patterns||!validDate(patterns.as_of))return null;
 const a=patterns.as_of;
 const refs=arr(patterns.references).filter(r=>metricNames.has(r.metric)&&statuses.has(r.status)&&validDate(r.latest)&&r.latest>=shift(a,-2)&&r.latest<=a&&number(r.prior_n,14,28)&&number(r.recent_n,2,3)&&number(r.prior_median,0,350)&&number(r.recent_median,0,350)).slice(0,4).map(r=>[r.metric,r.latest,r.prior_n,r.recent_n,r.prior_median,r.recent_median,r.status]);
 const regions=arr(patterns.region).filter(r=>validDate(r.date)&&r.date<=a&&r.date>=shift(a,-20)&&regionStates.has(r.status)&&safeLabel(r.region,40)).slice(0,4).map(r=>[safeLabel(r.region,40),safeLabel(r.side,12),r.date,r.status]);
 if(!refs.length&&!regions.length)return null;
 return {v:1,as_of:a,source:"cloud",refs,regions};
}
function cleanSnapshot(s,asOf){
 if(!s||s.v!==1||s.source!=="cloud"||!validDate(s.as_of)||s.as_of<shift(asOf,-90)||s.as_of>asOf)return null;
 const a=s.as_of;
 const refs=arr(s.refs).filter(r=>Array.isArray(r)&&r.length===7&&metricNames.has(r[0])&&validDate(r[1])&&r[1]>=shift(a,-2)&&r[1]<=a&&number(r[2],14,28)&&number(r[3],2,3)&&number(r[4],0,350)&&number(r[5],0,350)&&statuses.has(r[6])).slice(0,4);
 const regions=arr(s.regions).filter(r=>Array.isArray(r)&&r.length===4&&safeLabel(r[0],40)&&validDate(r[2])&&r[2]>=shift(a,-20)&&r[2]<=a&&regionStates.has(r[3])).slice(0,4).map(r=>[safeLabel(r[0],40),safeLabel(r[1],12),r[2],r[3]]);
 return {as_of:a,refs,regions};
}
export function adaptiveMemory(current,history,asOf,currentTimeline){
 if(!validDate(asOf))return [];
 const now=cleanSnapshot(current,asOf);if(!now||now.as_of!==asOf)return [];
 // The latest completed report per prior date is used. Duplicated morning/day
 // snapshots are not independent observations. Old same-day reports are ignored.
 const unique=new Map();
 for(const r of arr(history).slice(0,30)){const s=cleanSnapshot(r?.adaptive_snapshot??r,asOf);if(s&&s.as_of<asOf&&!unique.has(s.as_of))unique.set(s.as_of,s)}
 const old=[...unique.values()].sort((x,y)=>y.as_of.localeCompare(x.as_of));
 const items=[];
 // Compare only explicit same-region/side observations. Current conflicts and
 // missing observations never resolve old symptoms. No medical clearance.
 for(const r of now.regions){
  if(!["recent_zero_in_region","recent_symptoms"].includes(r[3]))continue;
  // A merged cloud/device observation can supersede or conflict with cloud.
  if(currentTimeline!==undefined){
   const merged=arr(currentTimeline?.latest_region_observations).filter(x=>safeLabel(x.region,40)===r[0]&&safeLabel(x.side,12)===r[1]);
   if(merged.length!==1||merged[0].conflict||merged[0].date!==r[2])continue;
   const v=merged[0],state=v.rest===0&&v.movement===0?"recent_zero_in_region":(v.rest>0||v.movement>0)?"recent_symptoms":"unknown";
   if(state!==r[3])continue;
  }
  const earlier=old.flatMap(s=>s.regions).filter(x=>x[0]===r[0]&&x[1]===r[1]&&x[2]<r[2]&&["recent_zero_in_region","recent_symptoms"].includes(x[3])).sort((x,y)=>y[2].localeCompare(x[2]));
  if(!earlier.length)continue;
  const sameDate=earlier.filter(x=>x[2]===earlier[0][2]);if(new Set(sameDate.map(x=>x[3])).size!==1)continue;
  const prev=earlier[0];if(prev[3]===r[3])continue;
  items.push(["region_change",r[0],r[1],prev[2],prev[3],r[2],r[3]]);
 }
 // Compare non-overlapping 3-calendar-day observations only. Overlapping 28d
 // reference windows are expected; do not treat these as independent trials.
 for(const r of now.refs){
  const previous=old.filter(s=>s.as_of<=shift(asOf,-3)).flatMap(s=>s.refs.filter(x=>x[0]===r[0]&&x[1]<=shift(asOf,-3)).map(x=>({date:s.as_of,row:x})))[0];
  if(!previous||previous.row[6]===r[6])continue;
  items.push(["ref_change",r[0],previous.date,previous.row[5],previous.row[3],previous.row[6],asOf,r[5],r[3],r[6]]);
 }
 return items.slice(0,4);
}
export function fitAdaptiveMemory(data,instructions,items,fitBase){
 const baseline=fitBase(data,instructions);if(!baseline.fit.ok||!items.length)return baseline;
 const guard=x=>JSON.stringify([x.decision_timeline?.schedule_advice,x.decision_timeline?.today_workouts?.map(w=>w.slice(0,10)),x.decision_timeline?.today_garmin,x.decision_timeline?.illness_reports,x.decision_timeline?.recent_explicit_pain,x.decision_timeline?.latest_region_observations,x.garmin_freshness,x.current_goal,x.months,x.adaptive_patterns?.signals]);
 const protectedFacts=guard(baseline.fit.data);
 const rule="\nAdaptive_memory: gedateerde cloudobservaties; region_change=[type,regio,zijde,oude datum,status,nieuwe datum,status]; ref_change=[type,metric,oude analysedatum,mediaan3,n,status,nieuwe analysedatum,mediaan3,n,status]. Geen onafhankelijke proef, diagnose of genezing; actuele device/conflicten gaan voor.";
 for(const n of [2,1]){
  const candidate=fitBase({...data,adaptive_memory:items.slice(0,n)},instructions+rule);
  if(candidate.fit.ok&&candidate.fit.data.adaptive_memory?.length&&guard(candidate.fit.data)===protectedFacts&&candidate.selected.length>=baseline.selected.length)return candidate
 }
 return baseline
}
