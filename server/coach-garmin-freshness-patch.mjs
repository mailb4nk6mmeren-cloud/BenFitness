/* Reviewed exact-marker patch. No credentials. */
export function patchCoachGarminFreshness(source){
 const replace=(old,next)=>{if(source.split(old).length!==2)throw Error('Unexpected coach source marker');source=source.replace(old,next)};
 if(source.includes('import {coachGarminFreshness,'))throw Error('Already patched');
 source='import {coachGarminFreshness,coachGarminWarning} from "./coach-garmin-freshness.mjs";\n'+source;
 replace(' data.training_accountability=compactCoachAccountability(', ' let lastGarminSuccess=null;try{const state=await db("benfitness_garmin_token_state?select=sync_last_success_at&id=eq.true&limit=1");lastGarminSuccess=state?.[0]?.sync_last_success_at??null}catch{}\n const freshness=coachGarminFreshness(g,d,lastGarminSuccess);data.garmin_freshness=freshness;\n instructions+=\'\\nGarmin_freshness: last_record_dates zijn dekking, geen bewijs van geldige metingen. Gebruik oude waarden alleen met meetdatum; ontbrekende actuele slaap, HRV, Body Battery of belasting is onbekend, geen rust of goed herstel. Vraag actuele zelfrapportage bij twijfel.\';\n data.training_accountability=compactCoachAccountability(');
 replace('retained:{training_accountability:', 'retained:{garmin_freshness:!!fit.data.garmin_freshness,training_accountability:');
 replace('if(!report.trim())throw Error("OpenAI-analyse bevat geen rapporttekst.");','if(!report.trim())throw Error("OpenAI-analyse bevat geen rapporttekst.");\n report=coachGarminWarning(freshness,d,kind)+report;');
 return source;
}
