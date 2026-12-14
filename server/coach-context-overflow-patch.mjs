const OLD=" stage(\"accountability_compact\",()=>{const a=data.training_accountability;if(!a)return;for(const x of a.days||[]){if(x.sports?.length>5){x.sports_omitted=(x.sports_omitted||0)+x.sports.length-5;x.sports=x.sports.slice(0,5)}if(x.plan?.exercises)x.plan.exercises=x.plan.exercises.slice(0,5)}for(const x of a.recent_deviations||[])x.detail=clip(x.detail,100)});";
const LAST=" return finish();\n}\n\n\n/* Cardio evidence:";
const PREVIEW="let plan=!automatic?coachPlan(body.plan):null;";
const IMPORT='import {compactAccountabilityTuples,compactOverflowHistory} from "./coach-context-overflow.mjs";\n';
const NEW=' stage("accountability_compact",()=>compactAccountabilityTuples(data.training_accountability));';
const END=' compactOverflowHistory(data,kind,stage,trim);\n'+LAST;
const PLAN='let plan=(!automatic||preview)?coachPlan(body.plan):null;';
function once(s,a,b){if(s.split(a).length!==2)throw Error("Unexpected patch marker");return s.replace(a,b)}
export function patchCoachOverflow(s){return IMPORT+once(once(once(s,OLD,NEW),LAST,END),PREVIEW,PLAN)}
export function reverseCoachOverflow(s){if(!s.startsWith(IMPORT))throw Error("Unexpected import");return once(once(once(s.slice(IMPORT.length),NEW,OLD),END,LAST),PLAN,PREVIEW)}
