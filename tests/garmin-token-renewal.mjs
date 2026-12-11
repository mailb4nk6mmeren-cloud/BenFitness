import assert from 'node:assert/strict';
import {createGarminTokenManager} from '../server/garmin-token-renewal.mjs';
function fixture({hours=1.5,result={ok:false,status:504,kind:'upstream_error'},patch={}}={}){
 let time=Date.parse('2026-12-07T08:00:00Z'),calls=0,seq=0;
 const row={key_id:'key',revision:'init',ciphertext:'sealed-old',issued_at:new Date(time-22*3600000).toISOString(),expires_at:new Date(time+hours*3600000).toISOString(),fail_count:0,...patch};
 const m=createGarminTokenManager({read:async()=>({...row}),cas:async(rev,p)=>{if(row.revision!==rev)return false;Object.assign(row,p);return true},exchange:async()=>{calls++;return result},seal:async t=>'sealed-'+t,unseal:async c=>c.slice(7),keyId:'key',clock:()=>time,uuid:()=>String(++seq)});
 return {m,row,calls:()=>calls,advance:ms=>time+=ms};
}
const far=fixture({hours:10});assert.equal((await far.m.get()).source,'cache');assert.equal(far.calls(),0);
const short=fixture({patch:{issued_at:'2026-12-07T07:55:00Z'}});assert.equal((await short.m.get()).source,'cache');assert.equal(short.calls(),0);
const early=fixture();let t=await early.m.get();assert.equal(t.source,'cache_refresh_deferred');assert.equal(t.token,'old');assert.equal(early.row.ciphertext,'sealed-old');assert.equal(early.calls(),1);assert.equal((await early.m.get()).source,'cache_refresh_deferred');assert.equal(early.calls(),1);
early.advance(31*60000);await early.m.get();assert.equal(early.calls(),2);early.advance(70*60000);assert.equal((await early.m.get()).ok,false);
const renewed=fixture({result:{ok:true,token:'new',expiresAt:Date.parse('2026-12-08T08:00:00Z')}});assert.equal((await renewed.m.get()).token,'new');assert.equal(renewed.row.fail_count,0);
for(const result of [{ok:false,status:403,kind:'key_rejected'},{ok:false,status:429,kind:'rate_limit',retryMs:3600000},{ok:false,status:429,kind:'blocked'},{ok:false,status:null,kind:'relay_config'}]){const x=fixture({result});assert.equal((await x.m.get()).ok,false);assert.equal(x.row.ciphertext,null);assert.equal((await x.m.get()).ok,false);assert.equal(x.calls(),1)}
const paused=fixture({patch:{pause_until:'2026-12-07T09:00:00Z'}});assert.equal((await paused.m.get()).ok,false);assert.equal(paused.calls(),0);
const expired=fixture({hours:-1,patch:{retry_at:'2026-12-07T11:30:15Z',error_kind:'upstream_error',fail_count:4}});assert.equal((await expired.m.get()).ok,false);assert.equal(expired.calls(),0);
const inv=fixture();const cred=await inv.m.get();await inv.m.invalidate(cred);assert.equal(inv.row.ciphertext,null);assert.equal(inv.row.retry_at,cred.refreshRetryAt);
console.log('PASS proactive renewal, cached fallback, retry limits, explicit denial, invalidation and expired cooldown');

for(const status of [500,502,503,504]){
 const x=fixture({result:{ok:false,status,kind:'upstream_error',retryMs:120000}});
 const before=x.row.ciphertext,first=await x.m.get();
 assert.equal(first.ok,false);assert.equal(x.row.ciphertext,before);assert.equal(x.row.retry_seconds,120);
 assert.equal((await x.m.get()).ok,false);assert.equal(x.calls(),1);
 assert.ok(x.row.retry_seconds>0);
 x.advance(29*60000);assert.equal((await x.m.get()).ok,false);assert.equal(x.calls(),1);
 x.advance(2*60000);await x.m.get();assert.equal(x.calls(),2);
}
const long=fixture({result:{ok:false,status:503,kind:'upstream_error',retryMs:12*3600000}});
assert.equal((await long.m.get()).ok,false);assert.equal(long.row.ciphertext,'sealed-old');assert.equal(long.row.retry_seconds,43200);
long.advance(2*3600000);assert.equal((await long.m.get()).ok,false);assert.equal(long.calls(),1);
for(const result of [{ok:true,token:'',expiresAt:Date.parse('2026-12-08T08:00:00Z')},{ok:true,token:'new',expiresAt:Infinity},{ok:true,token:'new',expiresAt:Date.parse('2026-12-07T08:04:59Z')}]){
 const x=fixture({result});assert.equal((await x.m.get()).token,'old');assert.equal(x.row.error_kind,'invalid_token');
}
const explicit=fixture({patch:{retry_at:'2026-12-07T09:00:00Z',retry_seconds:3600,error_kind:'upstream_error'}});
assert.equal((await explicit.m.get()).ok,false);assert.equal(explicit.calls(),0);assert.equal(explicit.row.ciphertext,'sealed-old');
console.log('PASS explicit Retry-After retention without use, scheduler marker and malformed token protection');
