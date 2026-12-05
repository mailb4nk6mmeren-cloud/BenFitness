import assert from 'node:assert/strict';
import {fitCoachContext,packCoachTables} from '../server/coach-context-budget.mjs';
const date='2026-12-05',instructions='Fitness coach instructions. '.repeat(220),note='Schouderpijn en vermoeidheid. '.repeat(30);
const array=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const sets=array(12,i=>[60+i,8,2]);
const exercise=i=>({name:'Exercise '+i,primary_muscle:'muscle '+i,load_mode:'load',recorded_warmup_count:1,set_count:12,sets,sets_omitted:0,previous_comparable:array(2,j=>({date:'2026-11-2'+j,set_count:12,sets,sets_omitted:0,workout:'Prior workout'}))});
const garmin={coverage:{activity:20,sleep:28,hrv:28},sports:Object.fromEntries(array(8,i=>['sport '+i,{sessions:4,duration_min:120,distance_km:12,mean_session_hr:130}])),recent_activities:array(6,i=>({date,sport:'running',duration_min:45,avg_hr:141})),vo2:array(6,i=>({date,sport:'running',value:45})),sleep_hours:{n:28,mean:7.5,latest:{date,value:8}},hrv_ms:{n:28,mean:50,latest:{date,value:52}}};
const goal={focus:note.slice(0,400),limitations:note.slice(0,400),strength_goals:note.slice(0,400),cardio_goals:note.slice(0,400),preferences:note.slice(0,400),target_weight_kg:80};
const strength={sessions:12,sets:200,primary_muscle_sets:Object.fromEntries(array(12,i=>['muscle '+i,20]))};
const recovery_journal={latest_checkins:array(5,i=>({date,energy:3,note:note.slice(0,100)})),older_checkins_omitted:0,recent_complaints:array(4,i=>({date,region:'Schouder',rest_pain:0,movement_pain:5,note:note.slice(0,100)})),older_complaints_omitted:0};
const expert_context={recent_strength_sessions:array(3,i=>({date,session_pain:'2',exercises_omitted:0,exercises:array(12,exercise)})),planned_exercise_history:array(10,i=>({name:'Exercise '+i,history:array(2,j=>({date,sets,set_count:12}))})),rolling_7day_windows:array(4,i=>({start:date,end:date,...strength})),plan_context:{today:{exercises:array(20,i=>({name:'Exercise '+i,planned_sets:4,rep_target:'8–12'}))},tomorrow:{exercises:array(20,i=>({name:'Exercise '+i,planned_sets:4}))}}};
const base={as_of:date,current_goal:goal,goal_at_period_end:goal,goal_versions_in_period:array(5,()=>goal),strength,comparison_strength:strength,exercise_comparisons:array(28,i=>({name:'Exercise '+i,current:exercise(i),prior:exercise(i)})),exercise_comparisons_omitted:0,garmin,comparison_garmin:garmin,recent_7_days:{strength,garmin},recent_28_days:{strength,garmin},recovery_journal,body_journal:{latest_weight:{date,kg:77.5}},weight_context:{latest:{date,weight_kg:77.5},recent_measurements:array(7,i=>({date,weight_kg:77.5}))},unified_training:{recent_sessions:array(8,i=>({date,sport:'strength',garmin_metrics:{duration_min:50,avg_hr:120},source:'probable'})),recent_omitted:0},body_battery_last_measurement:{status:'stale',level_0_to_100:null},coach_memory:array(8,i=>({content:note.slice(0,300),outcome:note.slice(0,150),state:i===7?'open':'done'})),health_context:{sleep_hours:{latest:{date,value:8}},hrv_ms:{latest:{date,value:52}}},months:array(12,i=>({month:'2026-'+String(i+1).padStart(2,'0'),strength_sessions:12,sets:200}))};
for(const kind of ['day','morning','week','month','year','chat']){
 const source=structuredClone(base);
 if(['day','morning','chat'].includes(kind))source.expert_context=expert_context;
 if(kind==='chat'){source.question='Hoe gaat het met mijn schouder?';source.chat_history=array(4,()=>({question:note.slice(0,400),answer:note.slice(0,600)}))}
 // Representative bounded comparison records, not nested exact set histories.
 source.exercise_comparisons=source.exercise_comparisons.map(x=>({name:x.name,current:{sets:12,volume:1200,e1rm:80},prior:{sets:10,volume:1100,e1rm:78}}));
 const snapshot=JSON.stringify(source),result=fitCoachContext(source,instructions,kind);
 assert.ok(result.ok,kind+' '+result.after);assert.ok(result.after<=21000);assert.equal(JSON.stringify(source),snapshot);
 assert.equal(result.data.body_journal.latest_weight.kg,77.5);assert.equal(result.data.recovery_journal.recent_complaints.at(-1).rest_pain,0);
 assert.equal(result.data.recovery_journal.recent_complaints.at(-1).movement_pain,5);assert.equal(result.data.current_goal.target_weight_kg,80);
 assert.equal(result.data.body_battery_last_measurement.level_0_to_100,null);
 assert.equal(result.data.months.length,12);if(kind==='chat')assert.equal(result.data.question,source.question);
 console.log(kind+': '+result.before+' -> '+result.after+' bytes');
}
const small={question:'Test 🏊',body_journal:{latest_weight:{kg:77}}};let unchanged=fitCoachContext(small,'test','chat');assert.deepEqual(unchanged.data,small);assert.equal(unchanged.steps.length,0);assert.equal(unchanged.after,Buffer.byteLength(JSON.stringify(small)+'test'));
let oversize=fitCoachContext({question:'a'.repeat(25000)},'test','chat');assert.equal(oversize.ok,false);
console.log('Coach context budget: PASS');

const unpack=v=>Array.isArray(v)?v.map(unpack):v&&typeof v==='object'?(Array.isArray(v.columns)&&Array.isArray(v.rows)&&Object.keys(v).length===2?v.rows.map(row=>Object.fromEntries(v.columns.map((k,i)=>[k,unpack(row[i])]))):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,unpack(x)]))):v;
const packedFixture={sessions:array(100,i=>({date,weight_kg:77+i/100,notes:'Workout 🏊',rest_pain:0,recovery:null,details:[{name:'Bench',kg:80,reps:8},{name:'Row',kg:70,reps:10}]})),unequal:[{date:'a',value:null},{date:'b'}]};
assert.deepEqual(unpack(packCoachTables(packedFixture).value),packedFixture);
const lossless=fitCoachContext(packedFixture,'a'.repeat(9000),'day');assert.ok(lossless.ok);assert.ok(lossless.lossless);assert.deepEqual(unpack(JSON.parse(lossless.input)),packedFixture);
console.log('Lossless table packing: PASS');
