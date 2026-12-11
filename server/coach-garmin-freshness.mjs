/* Data availability, not a medical assessment. Dates describe record coverage, not guaranteed valid measurements. */
export function coachGarminFreshness(rows,asOf,lastSuccess,now=Date.now()){
 const dates={activity:null,sleep:null,hrv:null,body_battery:null,daily_health:null,weight:null,fitness_metric:null};
 for(const r of rows||[]){const d=r?.record_date,k=r?.record_type;if(!Object.hasOwn(dates,k)||typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>asOf)continue;if(!dates[k]||d>dates[k])dates[k]=d}
 const ts=typeof lastSuccess==='string'?Date.parse(lastSuccess):NaN;
 const valid=Number.isFinite(ts)&&Number.isFinite(now)&&ts<=now;
 const hours=valid?Math.floor((now-ts)/3600000):null;
 return {status:hours===null?'unknown':hours>=24?'stale':'recent',last_success_utc:valid?new Date(ts).toISOString():null,age_hours:hours,last_record_dates:dates};
}
export function coachGarminWarning(f,asOf,kind){
 if(!['morning','day'].includes(kind))return '';
 const missing=['sleep','hrv','body_battery','daily_health'].filter(k=>f.last_record_dates[k]!==asOf);
 const labels={sleep:'slaap',hrv:'HRV',body_battery:'Body Battery',daily_health:'dagelijkse gezondheidsmetingen'};
 const parts=[];
 if(f.status==='stale')parts.push('De laatst volledig geslaagde Garmin-import is '+f.age_hours+' uur geleden.');
 if(f.status==='unknown')parts.push('De actualiteit van de Garmin-import is niet bevestigd.');
 if(missing.length)parts.push('Geen Garmin-record van vandaag voor '+missing.map(k=>labels[k]).join(', ')+'.');
 return parts.length?'**Garmin-gegevens:** '+parts.join(' ')+' Oudere metingen zijn alleen historische context.\n\n':'';
}
