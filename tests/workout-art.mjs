import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../workout-art.js',import.meta.url),'utf8');
const select=new Function(source.split('const bfArtBaseToday=')[0]+'\nreturn bfWorkoutArtKeys')();
for(const [type,name,activity,actual,expected] of [
 ['strength','Upper · kracht','','',['upper']],['strength','Legs & core','','',['lower']],['strength','Lower','','',['lower']],['strength','Push · hypertrofie','','',['push']],['strength','Pull · hypertrofie','','',['pull']],['cardio','Zwemmen','','',['swim']],['cardio','Mountainbiken','','',['mtb']],['cardio','Hardlopen','','',['run']],['cardio','Hardlopen / MTB','','',['run','mtb']],['cardio','Mountainbiken of hardlopen','','',['mtb','run']],['cardio','Hardlopen / MTB','Hardlopen','',['run']],['cardio','Hardlopen / MTB','','Mountainbiken',['mtb']],['cardio','Hardlopen / MTB','','Hardlopen',['run']],['cardio','Hardlopen / MTB','Hardlopen / MTB','',['run','mtb']],['cardio','Fietsen','','',['other']],['strength','Eigen training','','',['other']],['rest','Rust','','',[]],['cardio',null,null,null,['other']]
])assert.deepEqual(select(type,name,activity,actual),expected,name);
console.log('PASS workout artwork types, Sunday combination, actual sport and safe fallback');
