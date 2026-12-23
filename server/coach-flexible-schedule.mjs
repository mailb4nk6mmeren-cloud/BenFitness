/* Advisory schedule reconciliation, not a medical readiness score or plan mutation.
 * Broad muscle-group inference from workout titles and exercise excerpts. Never
 * treat a Garmin-only strength session as proof of which muscles were trained. */
const arr=v=>Array.isArray(v)?v:[];
const norm=v=>String(v??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
const clip=v=>String(v??"").slice(0,60);
const shift=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+n*86400000).toISOString().slice(0,10);
const idx=d=>(new Date(d+"T12:00:00Z").getUTCDay()+6)%7;
function focus(name,exercises){
 const groups=new Set(),add=(...g)=>g.forEach(x=>groups.add(x)),s=norm(name);
 if(/\b(full body|fullbody|hele lichaam|total body)\b/.test(s))add("lower","push","pull");
 if(/\b(legs|lower|benen|onderlichaam|quadriceps|hamstrings|glutes|kuiten)\b/.test(s))add("lower");
 if(/\b(upper|bovenlichaam)\b/.test(s))add("push","pull");
 if(/\b(push|borst|chest|triceps|schouders|shoulders)\b/.test(s))add("push");
 if(/\b(pull|rug|back|biceps)\b/.test(s))add("pull");
 if(/\b(core|buik|abs)\b/.test(s))add("core");
 for(const ex of arr(exercises)){
  const e=norm(Array.isArray(ex)?ex[0]:ex?.name);
  if(/\b(leg raise|crunch|plank|sit up|ab wheel|pallof)\b/.test(e)){add("core");continue}
  if(/\b(squat|leg press|leg curl|leg extension|calf|lunge|hip thrust|deadlift|rdl|quadriceps|hamstring|hamstrings|kuiten|glutes|step up)\b/.test(e))add("lower");
  else if(/\b(pulldown|pull up|chin up|row|rowing|biceps|face pull|reverse fly)\b/.test(e)||(/\bcurl\b/.test(e)&&!/\bleg\b/.test(e)))add("pull");
  else if(/\b(bench|chest|shoulder|overhead|triceps|push up|dip|lateral raise|pec deck|fly)\b/.test(e))add("push");
 }
 return [...groups].sort();
}
export function coachTrainingFocus(name,exercises){return focus(name,exercises)}
function overlap(a,b){
 const common=a.filter(x=>b.includes(x));
 return common.length>1?common.filter(x=>x!=="core"):common[0]==="core"&&(a.some(x=>x!=="core")||b.some(x=>x!=="core"))?[]:common;
}
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const performed=x=>x?.[2]==="strength"&&["completed","partial","in_progress"].includes(x[3])&&finite(x[5])&&x[5]>0;
const safe=x=>x[9]!=="cloud_device_conflict";
const focusOf=x=>focus(x[1],x[10]);
export function coachFlexibleSchedule(t,plan,a){
 if(!t||!Array.isArray(plan)||plan.length!==7)return null;
 const p=plan[idx(a)],tomorrow=plan[idx(shift(a,1))];if(!p)return null;
 const base={planned:clip(p.name),type:p.type,next:clip(tomorrow?.name)};
 const today=arr(t.today_workouts),past=arr(t.recent_workouts).filter(x=>x[0]===shift(a,-1));
 const target=focus(p.name,p.exercises);
 const isMatch=x=>overlap(target,focusOf(x)).length>0;
 const skip=today.find(x=>safe(x)&&x[3]==="skipped");
 if(skip)return {...base,action:"respect_skip",reason:skip[4]??null};
 const done=today.find(x=>safe(x)&&performed(x)&&(isMatch(x)||p.type==="strength"&&norm(x[1])===norm(p.name)));
 if(done)return {...base,action:"already_trained",workout:clip(done[1]),sets:done[5]};
 if(p.type==="rest")return {...base,action:"respect_rest"};
 if(p.type!=="strength")return null;
 const conflicted=[...today,...past].find(x=>!safe(x)&&x[2]==="strength"&&isMatch(x));
 if(conflicted)return {...base,action:"verify_overlap",date:conflicted[0],workout:clip(conflicted[1])};
 const candidates=past.filter(x=>safe(x)&&performed(x)&&isMatch(x));
 if(candidates.length){
  // Separate sessions, not Garmin + manual sums. Use largest matching session.
  const prev=candidates.slice().sort((x,y)=>Number(y[5])-Number(x[5]))[0];
  const pain=Math.max(...[prev[7],prev[8]].filter(finite),-1),anyPain=candidates.some(x=>[x[7],x[8]].some(v=>finite(v)&&v>0));
  const same=norm(prev[1])===norm(p.name);
  const common=overlap(target,focusOf(prev));
  // Heuristic prioritisation only: six recorded work sets are not a physiological cutoff.
  const recovery=same||prev[5]>=6||anyPain;
  return {...base,action:recovery?"recover_today":"consider_overlap",date:prev[0],workout:clip(prev[1]),sets:prev[5],pain:pain<0?null:pain,overlap:common};
 }
 const unknown=arr(t.today_garmin).some(x=>/strength|weight_training/i.test(String(x[1])))||arr(t.recent_garmin).some(x=>x[0]===shift(a,-1)&&/strength|weight_training/i.test(String(x[1]))&& !past.some(y=>safe(y)&&performed(y)));
 if(unknown)return {...base,action:"unknown_strength_focus"};
 return null;
}
export function coachScheduleNotice(s,kind){
 if(!s||!["day","morning"].includes(kind))return "";
 if(s.action==="recover_today")return "Je hebt "+s.workout+" op "+s.date.slice(8,10)+"-"+s.date.slice(5,7)+" al uitgevoerd ("+s.sets+" geregistreerde werksets"+(s.pain>0?", pijnscore "+s.pain+"/10":"")+"). Vandaag hoef je die spiergroepen niet opnieuw te trainen omdat het schema dat zegt. Kies liever rust of een passende niet-overlappende activiteit; schuif de planning zo nodig zonder gemiste trainingen op te stapelen.\n\n";
 if(s.action==="already_trained")return "Je hebt de geplande spiergroepen vandaag al belast. Geen tweede training voor diezelfde spiergroepen nodig om het schema af te vinken.\n\n";
 if(s.action==="respect_skip")return "Je hebt vandaag een training als overgeslagen geregistreerd. Respecteer die keuze en herplan zo nodig; haal de sessie niet automatisch in.\n\n";
 return "";
}
