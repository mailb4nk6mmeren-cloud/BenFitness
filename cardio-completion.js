/* Garmin completion is a derived display state; it never creates or edits a workout. */
function bfPlannedCardioSports(plan){
 if(plan?.type!=='cardio')return [];
 const known=new Set(['run','mtb','bike','swim','walk','squash','cardio']);
 return [...new Set(String(plan.name||'').split(/[/,;|]|\b(?:of|or)\b/i).map(ulSport).filter(s=>known.has(s)))];
}
function bfCardioPlanMatch(plan,selectedDate,selectedDay,records){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)||!Number.isInteger(selectedDay))return [];
 const actualDay=(new Date(selectedDate+'T12:00:00').getDay()+6)%7;
 if(actualDay!==selectedDay)return [];
 const sports=bfPlannedCardioSports(plan);
 if(!sports.length)return [];
 // Generic "cardio" is not sufficient proof of a match to a specific sport.
 return ulReconcile([],records).filter(x=>x.date===selectedDate&&sports.includes(x.sport)&&x.garmin?.metrics.duration_min>0);
}
function bfCardioMatchForDate(d,i){
 if(!bfToken||!bfLoaded)return [];
 return bfCardioPlanMatch(state.plan[i],d,i,bfRecords);
}
function bfCardioDuration(minutes){
 const seconds=Math.round(minutes*60);return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
function bfCardioMetricLine(entry){
 const m=entry.garmin.metrics,parts=[];
 if(m.distance_km>0)parts.push(bfFmt(m.distance_km,'km'));
 if(m.duration_min>0)parts.push(bfCardioDuration(m.duration_min)+' min');
 if(entry.sport==='run'&&m.avg_speed_kmh>0)parts.push(bfCardioDuration(60/m.avg_speed_kmh)+'/km');
 return parts.join(' · ');
}
const bfCompletionBaseToday=p8Today;
p8Today=function(){
 bfCompletionBaseToday();
 const plan=app.querySelector('.bf-workout-card'),d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7,s=state.logs[d+'|'+i];
 if(!plan)return;
 const label=plan.querySelector('.bf-workout-copy h3'),name=plan.querySelector('.bf-workout-copy h2'),meta=plan.querySelector('.bf-workout-copy p'),action=plan.querySelector('.bf-workout-action'),thumb=plan.querySelector('.bf-workout-thumb');
 if(!label||!name||!meta||!action||!thumb)return;
 if(s?.finished===true&&s.type!=='rest'){
  plan.dataset.completion='local';label.textContent='Workout voltooid';meta.textContent='Goed gedaan! '+meta.textContent;return
 }
 const matches=bfCardioMatchForDate(d,i);
 if(!matches.length)return;
 const draft=!!(s&&bcHasLocal(s)),unique=matches.length===1&&!draft;
 plan.dataset.completion=unique?'garmin':'review';
 label.textContent=unique?'Workout voltooid':'Cardio geregistreerd';
 name.textContent=matches.length===1?ulLabels[matches[0].sport]:matches.length+' Garmin-activiteiten';
 meta.textContent=(unique?'Goed gedaan! · ':draft?'Concept behouden · ':'')+(matches.length===1?bfCardioMetricLine(matches[0]):'Bekijk de activiteiten')+' · Garmin';
 thumb.replaceChildren(bfPremiumIcon(unique?'check':'watch'));
 action.replaceChildren(bfPremiumIcon(unique?'check':'chevron'),el('span','Bekijk Garmin-training','bf-visually-hidden'));
 action.setAttribute('aria-label','Bekijk Garmin-training');
 // Existing action opens the selected day on Training. No source mutation.
};
let bfSeparateCardioKey=null;
const bfCompletionBaseTrain=train;
train=function(){
 const s=state.logs[date+'|'+day],matches=bfCardioMatchForDate(date,day),key=(bcOwner||'guest')+'|'+date+'|'+day;
 if(!matches.length||s?.finished===true||s&&bcHasLocal(s)||bfSeparateCardioKey===key){
  bfCompletionBaseTrain();
  if(matches.length&&s?.finished!==true){const notice=el('section',undefined,'card bf-cardio-review');notice.append(el('h3','Garmin-activiteit beschikbaar'),el('p','Je handmatige registratie blijft behouden. Controleer of dit dezelfde training is, om dubbeltelling te voorkomen.'),...matches.map(ulCard));const hero=app.querySelector('.studio-hero');if(hero)hero.after(notice);else app.append(notice)}
  return;
 }
 const di=inp(date,v=>{if(v){date=v;day=(new Date(v+'T12:00:00').getDay()+6)%7;bfSeparateCardioKey=null;render()}},{type:'date'});
 app.append(lab('Trainingsdatum',di),daybar(day,i=>{day=i;bfSeparateCardioKey=null;render()}));
 const c=el('section',undefined,'card bf-cardio-completion');
 const single=matches.length===1;
 c.append(add(el('div',undefined,'bf-completion-heading'),bfPremiumIcon(single?'check':'watch'),el('h2',single?'Workout voltooid':'Cardio geregistreerd')),el('p',single?'Goed gedaan! Deze activiteit komt overeen met je geplande sport en is door Garmin geregistreerd.':'Er zijn meerdere passende activiteiten op deze datum. Je hoeft deze niet opnieuw in te voeren.'),el('small','Automatisch herkend op datum en sport. Dit wijzigt je trainingsschema of logboek niet.'));
 app.append(c,...matches.map(ulCard));
 const extra=btn('Andere training handmatig registreren',()=>{if(confirm('Registreer alleen een andere, nog niet geïmporteerde training. De Garmin-activiteit blijft in het logboek staan.')){bfSeparateCardioKey=key;render()}},'full');
 app.append(btn('Bekijk trainingslogboek',ulOpen,'full'),extra);
};
const bfCompletionBaseReset=bfResetLocal;
bfResetLocal=function(){bfSeparateCardioKey=null;bfCompletionBaseReset()};
