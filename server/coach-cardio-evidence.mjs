/* Cardio evidence: deterministic Garmin-only comparisons, no invented fitness scores. */
function coachCardioEvidence(records,asOf,kind,range,compare){
 const number=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&typeof v!=='boolean'&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
 const rnd=(v,n=1)=>v===null||!Number.isFinite(v)?null:Math.round(v*10**n)/10**n;
 const dayMinus=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')-n*86400000).toISOString().slice(0,10);
 const sportOf=t=>{let k=String(t||'').toLowerCase().replace(/[-_]+/g,' ');return /mountain bik|\bmtb\b/.test(k)?'mtb':/running|trail run|treadmill|jog/.test(k)?'run':/swim/.test(k)?'swim':/cycling|biking|bike/.test(k)?'bike':null};
 let seen=new Set(),a=[];
 for(const x of records){
  if(x.record_type!=='activity'||x.record_date>asOf||!/^\d{4}-\d{2}-\d{2}$/.test(x.record_date))continue;
  const p=x.payload||{},type=String(p.activityType?.typeKey||'').slice(0,50),sport=sportOf(type),duration=number(p.duration),distance=number(p.distance);
  if(!sport||!(duration>0))continue;
  const id=p.activityId==null?null:String(p.activityId);if(id!==null&&seen.has(id))continue;if(id!==null)seen.add(id);
  const hr=number(p.averageHR),max=number(p.maxHR),vo=number(p.vO2MaxValue);
  const zone=Array.from({length:5},(_,i)=>number(p['hrTimeInZone_'+(i+1)])),sum=zone.every(v=>v!==null)?zone.reduce((x,y)=>x+y,0):null;
  const zoneOK=sum>0&&sum>=duration*.9&&sum<=duration*1.1;
  a.push({date:x.record_date,start:String(p.startTimeLocal||''),sport,type,duration,distance,hr:hr>0?hr:null,max:max>0?max:null,vo:vo>0&&vo<=100?vo:null,ae:number(p.aerobicTrainingEffect),ane:number(p.anaerobicTrainingEffect),load:number(p.activityTrainingLoad),ascent:number(p.elevationGain),power:number(p.averagePower),cadence:number(p.averageRunningCadenceInStepsPerMinute??p.averageBikingCadenceInRevPerMinute),swolf:number(p.averageSwolf),zone,zoneOK,zoneSum:sum});
 }
 a.sort((x,y)=>x.date.localeCompare(y.date)||x.start.localeCompare(y.start));
 const valid=(v,min,max)=>v!==null&&v>=min&&v<=max?v:null;
 const compact=x=>{if(!x)return null;const out={date:x.date,type:x.type,min:rnd(x.duration/60,2),km:x.distance>0?rnd(x.distance/1000,2):null,hr:x.hr,max_hr:x.max,vo2:x.vo,ae:rnd(valid(x.ae,0,5)),ane:rnd(valid(x.ane,0,5)),load:rnd(x.load)};
  if(x.distance>0){if(x.sport==='run')out.sec_per_km=rnd(x.duration*1000/x.distance,0);else if(x.sport==='swim')out.sec_per_100m=rnd(x.duration*100/x.distance,0);else out.kmh=rnd(x.distance*3.6/x.duration,1)}
  if(x.sport==='run'||x.sport==='bike'||x.sport==='mtb'){if(x.ascent!==null)out.ascent_m=rnd(x.ascent,0);if(x.cadence>0)out.cadence=rnd(x.cadence,0);if(x.power>0)out.power_w=rnd(x.power,0)}
  if(x.sport==='swim'&&x.swolf>0)out.swolf=rnd(x.swolf);
  if(x.zoneOK){out.zone_pct=x.zone.map(v=>rnd(100*v/x.zoneSum,0));out.z4_5_pct=rnd(100*(x.zone[3]+x.zone[4])/x.zoneSum,0)}
  return Object.fromEntries(Object.entries(out).filter(([,v])=>v!==null));
 };
 const window=(list,start,end)=>list.filter(x=>x.date>=start&&x.date<=end);
 const volume=list=>{const dist=list.filter(x=>x.distance!==null);return {n:list.length,min:rnd(list.reduce((s,x)=>s+x.duration,0)/60,0),km:dist.length?rnd(dist.reduce((s,x)=>s+x.distance,0)/1000):null,km_n:dist.length}};
 const daily=['day','morning','chat'].includes(kind),recent=window(a,dayMinus(asOf,6),asOf),focus=daily?(recent.some(x=>x.date===asOf)?recent.filter(x=>x.date===asOf):recent.slice(-1)):window(a,range.start,range.end);
 const sports=[...new Set(focus.slice().reverse().map(x=>x.sport))].slice(0,daily?2:4);
 const result=[];
 for(const sport of sports){
  const all=a.filter(x=>x.sport===sport),f=focus.filter(x=>x.sport===sport),last=f.at(-1),earlier=all.filter(x=>x.date<last.date&&x.type===last.type);
  const priorDay=earlier.at(-1)?.date;
  const prev=earlier.filter(x=>x.date===priorDay).sort((x,y)=>y.duration-x.duration)[0];
  // A candidate only, not a standardized test: same profile, roughly equal distance and HR.
  const comparable=earlier.filter(x=>x.distance>0&&last.distance>0&&x.hr!==null&&last.hr!==null&&Math.abs(x.distance-last.distance)<=Math.max(x.distance,last.distance)*.2&&Math.abs(x.hr-last.hr)<=5).at(-1);
  const estimates=new Map();for(const x of all.filter(x=>x.type===last.type&&x.date<=last.date&&x.vo!==null))estimates.set(x.date,x.vo);
  const vo=[...estimates.entries()];
  const item={sport,latest:compact(last),previous:prev?Object.fromEntries(Object.entries(compact(prev)).filter(([k])=>['date','type','min','km','hr','vo2','ae','sec_per_km','sec_per_100m','kmh','ascent_m','power_w','swolf'].includes(k))):null,comparable:comparable?{date:comparable.date,km:rnd(comparable.distance/1000,2),min:rnd(comparable.duration/60,2),hr:comparable.hr,ascent_m:rnd(comparable.ascent,0),pace_sec_km:sport==='run'?rnd(comparable.duration*1000/comparable.distance,0):null}:null,vo2_days:vo.length,vo2_latest:vo.at(-1)||null,vo2_previous:vo.at(-2)||null,last7:volume(window(all,dayMinus(asOf,6),asOf)),last28:volume(window(all,dayMinus(asOf,27),asOf))};
  if(!daily){item.period=volume(window(all,range.start,range.end));item.prior_period=volume(window(all,compare.start,compare.end))}
  result.push(item);
 }
 return result;
}
export {coachCardioEvidence};
