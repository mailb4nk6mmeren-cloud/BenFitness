import assert from 'node:assert/strict';
import {smartGarminPlan as plan,smartGarminCooldown as cooldown} from '../server/garmin-recovery-plan.mjs';
const date=new Date('2026-12-11T11:30:00Z'),prior='2026-12-09T05:00:21.856Z';
const fullKinds=['activity','daily_health','sleep','hrv','body_battery','fitness_metric','weight'];
const smartKinds=['activity','body_battery'];
for(const [name,time,last,full,start,end,kinds] of [
 ['recovery after outage',date,prior,true,'2026-11-14','2026-12-11',fullKinds],
 ['same-day smart sync',date,'2026-12-11T10:00:00Z',false,'2026-12-09','2026-12-11',smartKinds],
 ['before 06 local',new Date('2026-12-12T04:30:00Z'),prior,false,'2026-12-10','2026-12-12',smartKinds],
 ['at 06 local',new Date('2026-12-12T05:00:00Z'),prior,true,'2026-11-15','2026-12-12',fullKinds],
 ['local midnight',new Date('2026-12-11T23:30:00Z'),prior,false,'2026-12-10','2026-12-12',smartKinds],
 ['DST transition',new Date('2026-10-25T05:00:00Z'),'2026-10-24T05:00:00Z',true,'2026-09-28','2026-10-25',fullKinds]
])assert.deepEqual(plan(time,last,true),{full,start,end,kinds},name);
for(const [name,error,fail,wait,block] of [
 ['partial failure',{kind:'unexpected_response'},0,1800000,false],
 ['repeated 504',{kind:'upstream_error',status:504},7,21600000,false],
 ['429 with retry',{kind:'rate_limit',status:429,retryMs:43200000},0,43200000,false],
 ['explicit block',{kind:'blocked',status:429},0,null,true],
 ['403 denied',{kind:'key_rejected',status:403},0,null,true],
 ['success',null,5,480000,false]
])assert.deepEqual(cooldown(error,fail,+date),{sync_blocked:block,sync_next_at:wait===null?null:new Date(+date+wait).toISOString(),sync_fail_count:error?Math.min(20,fail+1):0},name);
console.log('PASS 12 Garmin recovery window, timezone, partial failure and cooldown scenarios');
