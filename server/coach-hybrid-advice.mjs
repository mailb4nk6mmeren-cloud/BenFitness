/* Conservative sport-overlap advisory, not a recovery clock or medical clearance.
 * Use actual Garmin activity records once, with explicitly available intensity.
 * No summation of manual and device load; no inference of zones from average HR. */
const arr=x=>Array.isArray(x)?x:[];
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const shift=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const num=(v,min,max)=>typeof v!=="boolean"&&v!=null&&String(v).trim()!==""&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const sport=t=>{
 const k=String(t??"").toLowerCase().replace(/[-_]+/g," ");
 if(/\bsquash\b/.test(k))return ["squash",["lower"]];
 if(/running|trail run|treadmill|jog/.test(k))return ["running",["lower"]];
 if(/mountain bik|\bmtb\b/.test(k))return ["mtb",["lower"]];
 if(/cycling|biking|bike/.test(k))return ["cycling",["lower"]];
 if(/swim/.test(k))return ["swimming",["push","pull"]];
 return null
};
function activity(r){
 const p=r.payload||{},s=sport(p.activityType?.typeKey),raw=r.external_id??p.activityId;
 if(!s||raw==null||String(raw).trim()==="")return null;
 const sec=num(p.duration,1,86400),ae=num(p.aerobicTrainingEffect,0,5),ane=num(p.anaerobicTrainingEffect,0,5);
 const zones=Array.from({length:5},(_,i)=>num(p["hrTimeInZone_"+(i+1)],0,86400));
 const sum=zones.every(v=>v!==null)?zones.reduce((a,b)=>a+b,0):null;
 const zoneValid=sec!==null&&sum>0&&sum>=.9*sec&&sum<=1.1*sec;
 const high=zoneValid?Math.round(100*(zones[3]+zones[4])/sum):null;
 // These are descriptive prioritisation heuristics, not validated sport-specific cutoffs.
 const intensity=ae>=3.5||ane>=2.5||(high!==null&&high>=20)?"higher_signal":ae!==null&&ane!==null&&high!==null?"no_higher_signal":"uncertain";
 return {id:String(raw),date:r.record_date,sport:s[0],groups:s[1],minutes:sec===null?null:Math.round(sec/60),ae,ane,z45:high,intensity}
}
export function coachHybridAdvice(records,timeline,plan,asOf,focusOf){
 if(!validDate(asOf)||!Array.isArray(plan)||plan.length!==7)return null;
 const idx=(new Date(asOf+"T12:00:00Z").getUTCDay()+6)%7,p=plan[idx];if(p?.type!=="strength")return null;
 const target=focusOf(p.name,p.exercises).filter(g=>g!=="core");if(!target.length)return null;
 const map=new Map(),bad=new Set();
 for(const r of arr(records)){
  if(r?.record_type!=="activity"||!validDate(r.record_date)||r.record_date<shift(asOf,-1)||r.record_date>asOf)continue;
  const a=activity(r);if(!a)continue;
  const old=map.get(a.id);if(old&&JSON.stringify(old)!==JSON.stringify(a))bad.add(a.id);else map.set(a.id,a);
 }
 const priority={"higher_signal":0,"uncertain":1,"no_higher_signal":2};
 const candidates=[...map.values()].filter(a=>!bad.has(a.id)&&a.groups.some(g=>target.includes(g))).sort((a,b)=>priority[a.intensity]-priority[b.intensity]||b.date.localeCompare(a.date)||((b.minutes??0)-(a.minutes??0)));
 if(!candidates.length)return null;
 const a=candidates[0],schedule=timeline?.schedule_advice?.action;
 // Existing actual-session/rest/skip decisions take precedence.
 const protectedSchedule=["recover_today","already_trained","respect_skip","respect_rest","verify_overlap","unknown_strength_focus"].includes(schedule);
 const action=protectedSchedule?"context_only":a.intensity==="higher_signal"?"consider_separation":a.intensity==="uncertain"?"verify_intensity":"monitor_overlap";
 return {action,planned:String(p.name||"").slice(0,60),date:a.date,sport:a.sport,minutes:a.minutes,ae:a.ae,ane:a.ane,z45:a.z45,signal:a.intensity,overlap:target.filter(g=>a.groups.includes(g)),other_candidates:candidates.length-1,conflicting_ids:bad.size}
}
const names={squash:"squashtraining",running:"hardloopsessie",mtb:"mountainbikerit",cycling:"fietstraining",swimming:"zwemtraining"};
export function coachHybridNotice(h,kind){
 if(!h||!["day","morning"].includes(kind)||h.action!=="consider_separation")return "";
 return "Je geregistreerde "+(names[h.sport]||"cardiosessie")+" van "+h.date.slice(8,10)+"-"+h.date.slice(5,7)+" laat een hogere intensiteitsprikkel zien. Houd bij de geplande krachttraining rekening met mogelijke overlappende belasting. Als je nog vermoeid of gevoelig bent, stel zwaar werk uit of kies niet-overlappende belasting. Dit is geen exacte herstelmeting.\n\n";
}
