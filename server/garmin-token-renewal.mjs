/* Garmin token renewal: proactive refresh, CAS lease, retain usable credentials only for transient errors.
   Does not bypass rate limits, blocked state, key rejection or maintenance pauses. */
function createGarminTokenManager({read,cas,exchange,seal,unseal,keyId,clock=()=>Date.now(),uuid=()=>crypto.randomUUID()}){
 const iso=t=>new Date(t).toISOString(),ms=v=>Date.parse(v||'')||0;
 const err=(status,retryAt,message,errorKind=null)=>({ok:false,status,retryAt,message,errorKind});
 const transient=k=>['upstream_error','network_error','invalid_token'].includes(k);
 const buffer=5*60000,refresh=2*3600000;
 async function get(){
  for(let n=0;n<3;n++){
   const row=await read(),now=clock(),same=row.key_id===keyId;
   if(ms(row.pause_until)>now)return err(null,row.pause_until,'Garmin-synchronisatie tijdelijk gepauzeerd','maintenance_pause');
   if(row.error_kind==='blocked'||row.sync_blocked)return err(row.upstream_status,null,'Garmin meldt een blokkade; controleer de toegangsstatus.','blocked');
   let cached=null;
   if(same&&row.ciphertext&&ms(row.expires_at)>now+buffer){
    try{cached=await unseal(row.ciphertext)}catch{}
   }
   const usable=()=>cached&&ms(row.expires_at)>clock()+buffer;
   const cachedResult=(revision=row.revision,source='cache',retryAt=null)=>({ok:true,token:cached,revision,issuedAt:ms(row.issued_at),expiresAt:ms(row.expires_at),source,refreshRetryAt:retryAt});
   if(same&&ms(row.retry_at)>now){
    if(usable()&&transient(row.error_kind)&&!(Number(row.retry_seconds)>0))return cachedResult(row.revision,'cache_refresh_deferred',row.retry_at);
    return err(row.upstream_status,row.retry_at,'Garmin-authenticatie tijdelijk uitgesteld',row.error_kind||null);
   }
   if(usable()&&(ms(row.expires_at)>now+refresh||now-ms(row.issued_at)<30*60000))return cachedResult();
   if(ms(row.lease_until)>now)return err(null,row.lease_until,'Garmin-authenticatie is al bezig','token_lease');
   const rev=uuid(),retained=cached?{ciphertext:row.ciphertext,expires_at:row.expires_at,issued_at:row.issued_at}:{ciphertext:null,expires_at:null,issued_at:null};
   if(!await cas(row.revision,{revision:rev,key_id:keyId,...retained,lease_until:iso(now+90000),retry_at:null,fail_count:same?row.fail_count:0,upstream_status:null,error_kind:null,retry_seconds:null,attempted_at:iso(now)}))continue;
   let result;
   try{result=await exchange();if(result.ok&&!(typeof result.token==='string'&&result.token.length>0&&Number.isSafeInteger(result.expiresAt)&&result.expiresAt>clock()+buffer&&result.expiresAt<=clock()+86400000+buffer))result={ok:false,status:null,kind:'invalid_token'}}catch{result={ok:false,status:null,kind:'network_error'}}
   const done=clock(),next=uuid();
   if(result.ok){
    let cipher;try{cipher=await seal(result.token);if(!cipher||result.expiresAt<=clock()+buffer)result={ok:false,status:null,kind:'invalid_token'}}catch{result={ok:false,status:null,kind:'invalid_token'}}
    if(result.ok){
     if(!await cas(rev,{revision:next,ciphertext:cipher,expires_at:iso(result.expiresAt),issued_at:iso(done),lease_until:null,retry_at:null,fail_count:0,upstream_status:null,error_kind:null,retry_seconds:null}))return err(null,null,'Garmin-tokenstatus gewijzigd');
     return {ok:true,token:result.token,revision:next,issuedAt:done,expiresAt:result.expiresAt,source:'new'};
    }
   }
   const fails=Math.min(20,(same?Number(row.fail_count)||0:0)+1),status=result.status;
   const base=[401,403,404].includes(status)?21600000:status===429?3600000:1800000;
   const delay=Math.max(Math.min(21600000,base*2**Math.min(4,fails-1)),Math.max(0,result.retryMs||0));
   const retryAt=result.kind==='blocked'?null:iso(done+delay);
   // Retention is not permission to send another request. Explicit cooldown remains binding.
   const keep=usable()&&transient(result.kind);
   const mayUse=keep&&!result.retryMs;
   // Existing scheduler exception checks retry_seconds; persist HTTP Retry-After here too.
   const retrySeconds=transient(result.kind)&&result.retryMs>0?Math.min(2147483647,Math.max(result.seconds||0,Math.ceil(result.retryMs/1000))):result.seconds??null;
   const patch=keep?retained:{ciphertext:null,expires_at:null,issued_at:null};
   if(!await cas(rev,{revision:next,...patch,lease_until:null,retry_at:retryAt,fail_count:fails,upstream_status:status??null,error_kind:result.kind||'unexpected_response',retry_seconds:retrySeconds}))return err(null,null,'Garmin-tokenstatus gewijzigd');
   if(mayUse)return cachedResult(next,'cache_refresh_deferred',retryAt);
   return err(status,retryAt,result.kind==='blocked'?'Garmin meldt een blokkade zonder eindtijd; neem contact op met Garmin.':result.kind==='key_rejected'?'Garmin heeft de API-sleutel of toegang geweigerd.':result.kind==='relay_config'?'Cloudflare-beveiliging niet bevestigd; geen Garmin-aanvraag uitgevoerd.':'Garmin-authenticatie mislukt',result.kind||null);
  }
  return err(null,null,'Garmin-tokenstatus is gewijzigd; probeer later opnieuw');
 }
 async function invalidate(token){
  const now=clock(),wait=Math.max(ms(token.refreshRetryAt),token.issuedAt>now-buffer?now+1800000:0),retryAt=wait>now?iso(wait):null;
  return await cas(token.revision,{revision:uuid(),ciphertext:null,expires_at:null,issued_at:null,lease_until:null,retry_at:retryAt,upstream_status:401,error_kind:'key_rejected',retry_seconds:null});
 }
 return {get,invalidate};
}
export {createGarminTokenManager};
