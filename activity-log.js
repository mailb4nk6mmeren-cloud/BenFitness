/* Unified training log UI. Derived from local workouts + imported Garmin records. */
let ulFilter='all',ulMonth='';
const ulLabels={strength:'Krachttraining',swim:'Zwemmen',run:'Hardlopen',mtb:'Mountainbiken',bike:'Fietsen',walk:'Wandelen',squash:'Squash',cardio:'Cardio',other:'Overige sport',rest:'Rust'};
function ulEntries(){return ulReconcile(workoutExport().workouts,bfToken?bfRecords:[])}
function ulMetricGrid(g,sport){
 let m=g.metrics,tiles=[],addMetric=(label,key,unit)=>{if(m[key]!==null)tiles.push(dTile(label,bfFmt(m[key],unit)))};
 addMetric('Duur','duration_min','min');if(sport!=='strength')addMetric('Afstand','distance_km','km');addMetric('Gem. hartslag','avg_hr','bpm');addMetric('Max. hartslag','max_hr','bpm');addMetric('Calorieverbruik (Garmin)','calories','kcal');addMetric('Trainingsbelasting','training_load','');addMetric('Aeroob effect','aerobic_effect','/5');addMetric('Anaeroob effect','anaerobic_effect','/5');
 if(sport==='run'&&m.avg_speed_kmh>0){let s=Math.round(3600/m.avg_speed_kmh);tiles.push(dTile('Gem. tempo',Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' /km'))}
 if(sport==='swim'&&m.distance_km>0&&m.duration_min>0){let s=Math.round(m.duration_min*6/m.distance_km);tiles.push(dTile('Gem. tempo',Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' /100 m','Op basis van totale duur'))}
 if(['bike','mtb'].includes(sport)){addMetric('Gem. snelheid','avg_speed_kmh','km/u');addMetric('Hoogtemeters','elevation_m','m');addMetric('Vermogen','avg_power_w','W');addMetric('Cadans','bike_cadence','rpm')}
 if(sport==='swim')addMetric('SWOLF','avg_swolf','');if(sport==='run')addMetric('Cadans','run_cadence','spm');addMetric('VO₂ max (activiteit)','vo2max','');
 let root=el('div',undefined,'ul-metrics');if(tiles.length)root.append(dGrid(...tiles));
 if(m.zone_minutes){let zones=el('div',undefined,'ul-zones');zones.append(el('strong','Hartslagzones · Garmin'));for(let [i,v] of m.zone_minutes.entries())zones.append(el('small','Zone '+(i+1)+': '+bfFmt(v,'min')));root.append(zones)}else root.append(el('small','Hartslagzonetijden niet beschikbaar.'));
 return root
}
function ulCard(entry){
 let {local:w,garmin:g,sport}=entry,c=card();c.classList.add('ul-card');
 c.append(el('small',dateFmt(entry.date)+(g?.start?' · '+g.start.slice(11,16):'')),el('h3',w?.name||g?.name||ulLabels[sport]),el('small',entry.match==='probable'?'BenFitness + Garmin · waarschijnlijke koppeling':g?'Garmin · automatisch opgehaald':w?.finished?'BenFitness · afgerond':'BenFitness · in uitvoering','pill'));
 if(entry.possible_overlap)c.append(el('p','Mogelijke overlap met een andere training op deze datum. Niet automatisch samengevoegd.','muted'));
 if(w?.type==='strength'){let sets=w.ex.flatMap(e=>e.rows).filter(r=>r.done),warm=w.ex.flatMap(e=>e.warmups||[]).filter(r=>r.done);c.append(el('p',sets.length+' uitgevoerde werksets · '+warm.length+' warming-upsets · '+w.ex.filter(e=>[...e.rows,...(e.warmups||[])].some(r=>r.done)).length+' oefeningen','muted'));let detail=add(el('details'),el('summary','Bekijk oefeningen en sets'));for(let e of w.ex){if(!e.rows.length&&!e.warmups?.length)continue;detail.append(el('strong',e.name));for(let [type,rows] of [['Warming-up',e.warmups||[]],['Werksets',e.rows]])if(rows.length)detail.append(el('small',type),el('p',rows.map(r=>(r.done?'✓ ':w.finished?'Niet uitgevoerd: ':'Concept: ')+r.kg+' kg × '+r.reps+(r.rir!==''&&r.rir!=null?' · RIR '+r.rir:'')).join(' / '),'muted'))}c.append(detail)}
 if(w?.type==='cardio'&&!g)c.append(el('p',[w.activity,w.duration?w.duration+' min':null,w.distance?w.distance+' km':null,w.rpe?'RPE '+w.rpe:null].filter(Boolean).join(' · ')));
 if(g){let detail=add(el('details',undefined,'ul-details'),el('summary','Garmin · hartslag, belasting & prestaties'));detail.open=!w;detail.append(ulMetricGrid(g,sport));c.append(detail)}
 if(w){if(w.note)c.append(el('p',w.note));if(w.pain!==''&&w.pain!=null)c.append(el('small','Pijn: '+w.pain+'/10'));if(w.nextPain!==''&&w.nextPain!=null)c.append(el('small','Volgende dag: '+w.nextPain+'/10'));let s=state.logs[w.key];if(s)c.append(add(el('div',undefined,'session-actions'),btn('Open / wijzig',()=>{date=s.date;day=s.day;changeTab('train');window.scrollTo(0,0)}),btn('Verwijderen',()=>deleteWorkout(w.key,s),'danger')))}
 return c
}
function ulLog(){
 let root=el('section',undefined,'workout-list');root.id='workout-list';let all=ulEntries(),months=[...new Set(all.map(x=>x.date.slice(0,7)))];if(ulMonth&&!months.includes(ulMonth))ulMonth='';
 root.append(el('h2','Mijn workouts'),el('p','Eén logboek · je eigen sets en automatisch geïmporteerde Garmin-activiteiten. Originele registraties blijven behouden.','muted'));
 if(!bfToken)root.append(el('small','Log in om je Garmin-activiteiten erbij te laden.'),btn('Inloggen',()=>p8Go('profile'),'full'));
 else if(!bfLoaded)root.append(el('small','Garmin-gegevens worden geladen of zijn tijdelijk niet beschikbaar.'));
 else{let last=bfRecords.filter(r=>r.record_type==='activity').map(r=>r.synced_at).filter(Boolean).sort().at(-1);root.append(el('small',last?'Garmin-import: '+new Date(last).toLocaleString('nl-NL')+' · geen live verbinding':'Nog geen Garmin-activiteiten geïmporteerd.'));if(last&&Date.now()-Date.parse(last)>8*3600000)root.append(el('p','Garmin-import is mogelijk verouderd. Nieuwe activiteiten verschijnen pas na een geslaagde synchronisatie.','empty'))}
 let filters=card();filters.append(lab('Maand',sel([['','Alle maanden'],...months.map(m=>[m,new Date(m+'-01T12:00:00').toLocaleDateString('nl-NL',{month:'long',year:'numeric'})])],ulMonth,v=>{ulMonth=v;render()})),lab('Sport',sel([['all','Alle sporten'],...Object.entries(ulLabels)],ulFilter,v=>{ulFilter=v;render()})),lab('Status',sel([['all','Alle workouts'],['finished','Afgerond'],['draft','In uitvoering']],workoutView,v=>{workoutView=v;render()})));root.append(filters);
 let entries=all.filter(x=>(!ulMonth||x.date.startsWith(ulMonth))&&(ulFilter==='all'||x.sport===ulFilter)&&(workoutView==='all'||(workoutView==='finished'?(!x.local||x.local.finished):x.local&&!x.local.finished)));
 root.append(el('small',entries.length+' logboekitems · waarschijnlijke koppelingen eenmaal weergegeven. Mogelijke overlap telt niet als bewezen afzonderlijke training.'));
 if(!entries.length)root.append(el('p','Geen workouts gevonden.','empty'));for(let e of entries)root.append(ulCard(e));return root
}
workouts=ulLog;
function ulOpen(){bfPage='log';changeTab('history');window.scrollTo(0,0)}
