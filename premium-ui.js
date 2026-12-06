/* BenFitness 9.1.0: visual enhancement only. Existing model, storage and request paths remain authoritative. */
const bfPremiumIcons={
 watch:'<rect x="7" y="5" width="10" height="14" rx="3"/><path d="M9 5V2h6v3m-6 14v3h6v-3m2-9h2"/>',
 training:'<path d="M3 9v6m4-9v12m10-12v12m4-9v6M7 12h10M1 12h2m18 0h2"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',
 progress:'<path d="M5 20V12m7 8V5m7 15V9"/>',
 chevron:'<path d="m9 6 6 6-6 6"/>',
 play:'<path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
 rest:'<path d="M20 15.3A9 9 0 0 1 8.7 4 9 9 0 1 0 20 15.3Z"/>',
 cardio:'<path d="M2 12h4l3-7 5 14 3-7h5"/>',
 check:'<path d="m5 12 4 4L19 6"/>'
};
function bfPremiumIcon(name,extra=''){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false',class:'bf-ui-icon'+(extra?' '+extra:'')}))svg.setAttribute(k,v);
 svg.innerHTML=bfPremiumIcons[name]||bfPremiumIcons.chevron;
 return svg;
}
function bfPremiumSyncSummary({signedIn,loaded,records,loading,online=true,loadStatus,now=Date.now()}){
 if(!signedIn)return {state:'unknown',detail:'Inloggen om je Garmin-data te bekijken'};
 const latest=records.reduce((max,r)=>{const t=Date.parse(r?.synced_at||'');return Number.isFinite(t)&&t<=now?Math.max(max,t):max},-1);
 if(latest<0)return {state:'unknown',detail:loading?'Gegevens laden…':!online?'Offline · geen import zichtbaar':loaded?'Nog geen Garmin-import zichtbaar':'Garmin-gegevens nog niet geladen'};
 const d=new Date(latest),format=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'}),dateFmt=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'short'}),ymd=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
 const when=ymd.format(d)===ymd.format(new Date(now))?'Vandaag om '+format.format(d):dateFmt.format(d)+' om '+format.format(d);
 if(!online)return {state:'stale',detail:when+' · offline'};
 if(loadStatus==='error')return {state:'stale',detail:when+' · laden onvolledig'};
 if(loading)return {state:'unknown',detail:when+' · gegevens laden…'};
 if(now-latest>60*60000)return {state:'stale',detail:when+' · mogelijk verouderd'};
 return {state:'recent',detail:when+' · opgeslagen import'};
}
function bfPremiumHomeTools(){
 const wrap=el('section',undefined,'bf-home-tools');wrap.setAttribute('aria-label','Garmin en snelkoppelingen');
 const info=bfPremiumSyncSummary({signedIn:!!bfToken,loaded:bfLoaded,records:bfRecords,loading:bfBusy||bfInitState.garmin?.status==='loading',online:navigator.onLine,loadStatus:bfInitState.garmin?.status});
 const sync=btn('',()=>p8Go('profile'),'bf-sync-card');sync.dataset.state=info.state;
 sync.append(add(el('span',undefined,'bf-sync-icon'),bfPremiumIcon('watch')),add(el('span',undefined,'bf-sync-copy'),el('strong','Laatste Garmin-sync'),add(el('span',undefined,'bf-sync-detail'),el('span',undefined,'bf-sync-dot'),el('span',info.detail))),bfPremiumIcon('chevron','bf-chevron'));
 sync.setAttribute('aria-label','Bekijk Garmin-status en synchronisatie');wrap.append(sync);
 const quick=el('div',undefined,'bf-quick-actions');
 const todayTrain=()=>{date=localDate();day=(new Date(date+'T12:00:00').getDay()+6)%7;p8Go('train')};
 for(const [label,icon,action] of [['Trainingen','training',todayTrain],['Schema','calendar',()=>p8Go('edit')],['Voortgang','progress',()=>p8Go('progress')]]){
  const button=btn('',action);button.append(bfPremiumIcon(icon),add(el('span',undefined,'bf-quick-label'),el('span',label),bfPremiumIcon('chevron','bf-chevron')));quick.append(button)
 }
 wrap.append(quick);return wrap;
}
const bfPremiumBaseToday=p8Today;
p8Today=function(){
 bfPremiumBaseToday();
 const heading=app.querySelector('.p8-today-heading'),plan=app.querySelector('.p8-plan-card');
 if(!heading||!plan)return;
 heading.classList.add('bf-day-heading');
 const schema=btn('',()=>p8Go('edit'),'bf-schema-link');schema.append(el('span','Bekijk schema'),bfPremiumIcon('chevron','bf-chevron'));heading.append(schema);
 heading.before(bfPremiumHomeTools());
 // Only rearrange the existing elements. Their original event listeners and data remain intact.
 const label=plan.querySelector(':scope > h3'),name=plan.querySelector(':scope > h2'),meta=plan.querySelector(':scope > p'),action=plan.querySelector(':scope > button');
 if(!label||!name||!meta||!action)return;
 const d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7,p=state.logs[d+'|'+i]||state.plan[i];
 const thumb=el('div',undefined,'bf-workout-thumb');thumb.setAttribute('aria-hidden','true');thumb.dataset.type=p.type;
 if(p.type!=='strength')thumb.append(bfPremiumIcon(p.type==='rest'?'rest':'cardio'));
 const copy=add(el('div',undefined,'bf-workout-copy'),label,name,meta),original=action.textContent;
 action.classList.add('bf-workout-action');action.classList.remove('full');action.setAttribute('aria-label',original);action.replaceChildren(bfPremiumIcon(p.finished?'check':p.type==='rest'?'chevron':'play'),el('span',original,'bf-visually-hidden'));
 plan.classList.add('bf-workout-card');plan.replaceChildren(thumb,copy,action);
 heading.after(plan);
};
