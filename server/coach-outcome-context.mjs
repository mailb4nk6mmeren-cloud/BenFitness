/* Recent explicitly reported workout outcomes. Context only; no cloud writes or inferred illness diagnosis. */
const reasons=new Set(["time","pain","fatigue","recovery","illness","schedule","motivation","equipment","other"]);
const statusSet=new Set(["partial","skipped"]);
const clip=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000?v:null;
function validDate(d){return typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d}
function normalize(x,asOf){
 if(!x||!validDate(x.date)||!validDate(asOf)||x.date>asOf||Date.parse(asOf)-Date.parse(x.date)>6*86400000||typeof x.key!=="string"||!/^\d{4}-\d{2}-\d{2}\|[0-6]$/.test(x.key)||x.key.slice(0,10)!==x.date||!statusSet.has(x.status)||!reasons.has(x.reason))return null;
 return {key:x.key,date:x.date,workout:clip(x.workout,80),status:x.status,reason:x.reason,detail:clip(x.detail,120),planned_sets:count(x.planned_sets)};
}
const same=(a,b)=>a.status===b.status&&a.reason===b.reason&&a.detail===b.detail&&a.planned_sets===b.planned_sets;
export function coachOutcomeContext(rows,local,asOf,rowsOf=()=>[]){
 const cloud=new Map(),locals=new Map(),events=[];
 for(const r of Array.isArray(rows)?rows:[]){
  if(!r||r.payload?.finished!==true)continue;
  const p=r.payload,c=p.completion,x=normalize({key:r.workout_key,date:r.record_date,workout:p.name,status:c?.status,reason:c?.reason,detail:c?.detail,planned_sets:c?.planned_sets},asOf);
  cloud.set(r.workout_key,{x,performed:x&&p.type==="strength"?(Array.isArray(p.ex)?p.ex:[]).reduce((n,e)=>n+rowsOf(e).length,0):null});
 }
 for(const v of (Array.isArray(local)?local.slice(0,12):[])){const x=normalize(v,asOf);if(x&&!locals.has(x.key))locals.set(x.key,x)}
 for(const [key,c] of cloud){
  const l=locals.get(key);
  if(c.x){
   if(l&&same(c.x,l)){events.push({...c.x,performed_sets:c.performed,source:"cloud_and_device"});locals.delete(key)}
   else events.push({...c.x,performed_sets:c.performed,source:"cloud",...(l?{conflict:true}:{})});
  }
 }
 for(const [key,l] of locals)events.push({...l,performed_sets:null,source:"device_report",...(cloud.has(key)?{conflict:true}:{})});
 // Recent health-related deviations outrank lower-priority old notes.
 const rank=x=>["illness","pain","recovery","fatigue"].includes(x.reason)?1:0;
 events.sort((a,b)=>rank(b)-rank(a)||b.date.localeCompare(a.date)||a.key.localeCompare(b.key)||a.source.localeCompare(b.source));
 const items=events.slice(0,8).map(({key,...v})=>v);
 return {items,omitted:Math.max(0,events.length-items.length)};
}
export function coachOutcomeNotice(items,asOf,kind){
 if(!["day","morning"].includes(kind))return "";
 const dates=[...new Set((items||[]).filter(x=>x.reason==="illness"&&validDate(x.date)&&Date.parse(asOf)-Date.parse(x.date)<=2*86400000&&x.date<=asOf).map(x=>x.date))].sort();
 if(!dates.length)return "";
 const conflict=(items||[]).some(x=>x.reason==="illness"&&dates.includes(x.date)&&x.conflict);
 return "Ziekte gemeld bij training op "+dates.map(d=>d.slice(8,10)+"-"+d.slice(5,7)).join(", ")+". "+(conflict?"De lokale en cloudregistraties wijken af; controleer de uitkomst. ":"")+"Neem dit mee bij de interpretatie van afwijkende herstelwaarden. Ziekte kan bijdragen, maar een oorzakelijk verband is niet vastgesteld. De huidige klachten en het herstel bepalen mede of hervatten verstandig is.\n\n";
}
export function insertOutcomeNotice(report,notice){
 if(!notice)return report;
 const heading=/^## Jouw coachadvies[ \t]*\r?\n/i;
 return heading.test(report)?report.replace(heading,m=>m+"\n"+notice):notice+report;
}
