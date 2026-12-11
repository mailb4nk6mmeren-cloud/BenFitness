/* Exact snapshot of production Garmin Import v21 smartGarminPlan and smartGarminCooldown. Keep in sync with any future backend change. */
function smartGarminPlan(now,fullAt,scheduled){
 const tz='Europe/Amsterdam';
 const date=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
 const end=date(now),hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',hourCycle:'h23'}).format(now)),minute=Number(new Intl.DateTimeFormat('en-GB',{timeZone:tz,minute:'2-digit'}).format(now));
 const prior=fullAt&&Number.isFinite(Date.parse(fullAt))?date(new Date(fullAt)):null;
 const full=prior!==end&&hour>=6;
 const kinds=full?['activity','daily_health','sleep','hrv','body_battery','fitness_metric','weight']:['activity','body_battery'];
 if(!full&&(!scheduled||minute<15))kinds.push('weight');
 if(!full&&(!scheduled||(minute<15&&hour>=6&&hour<=11)))kinds.push('sleep','hrv');
 return {full,end,start:new Date(Date.parse(end+'T12:00:00Z')-(full?27:2)*86400000).toISOString().slice(0,10),kinds};
}
function smartGarminCooldown(failure,failCount,now=Date.now()){
 const blocked=failure?.kind==='blocked'||failure?.status===403;
 const base=failure?.kind==='rate_limit'||failure?.status===429?3600000:failure?.status===401?3600000:1800000;
 const delay=failure?Math.max(Math.min(21600000,base*2**Math.min(4,Math.max(0,failCount))),failure.retryMs||0):8*60000;
 return {sync_blocked:blocked,sync_next_at:blocked?null:new Date(now+delay).toISOString(),sync_fail_count:failure?Math.min(20,failCount+1):0};
}
export {smartGarminPlan,smartGarminCooldown};
