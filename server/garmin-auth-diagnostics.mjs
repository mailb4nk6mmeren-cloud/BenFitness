/* Garmin auth diagnostics: metadata only, no raw request/response data or credentials. */
function relayDiagnostic(response,stage,started,ended=Date.now(),outcome=null){
 const h=n=>response?.headers?.get(n)||null;
 const ray=v=>/^[a-f0-9]{16,32}(?:-[A-Z]{3})?$/i.test(v||'')?v:null;
 const colo=v=>/^[A-Z]{3}$/.test(v||'')?v:null;
 const smallInt=(v,min,max)=>typeof v==='string'&&/^\d{1,5}$/.test(v)&&Number(v)>=min&&Number(v)<=max?Number(v):null;
 const oneOf=(v,allowed)=>allowed.includes(v)?v:null;
 const safeOrigin=v=>/^(?:cloudflare|origin|edge|worker|workers|proxy|gateway|dns|routing|network|internal|cache|waf|ssl|tls)(?:[-_](?:error|timeout|connection|runtime|network|dns|proxy|worker|origin|edge))?$/.test(v||'')?v:v?'other':null;
 const server=v=>oneOf(v,['cloudflare','nginx','envoy','apache','awselb','akamai','microsoft-iis','openresty','varnish','haproxy','other']);
 const retry=h('Retry-After');
 let retrySeconds=null;
 if(retry&&/^\d{1,10}$/.test(retry)&&Number(retry)<=2147483647)retrySeconds=Number(retry);
 else if(retry&&/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(retry)&&Number.isFinite(Date.parse(retry)))retrySeconds=Math.max(0,Math.ceil((Date.parse(retry)-ended)/1000));
 const version=oneOf(h('X-Benfitness-Worker-Version'),['3','4']);
 const detailed=version==='4'&&h('X-Benfitness-Diag-Version')==='1';
 return {schema:1,at_utc:new Date(started).toISOString(),stage:stage==='probe'?'probe':'token',elapsed_ms:Math.max(0,Math.min(120000,Math.round(ended-started))),relay_http:smallInt(String(response?.status||''),100,599),relay_version:version,relay_ray:ray(h('CF-Ray')),relay_error_type:smallInt(h('CF-Error-Type'),100,99999),relay_error_origin:safeOrigin(h('CF-Error-Origin')),result:oneOf(outcome||h('X-Benfitness-Relay-Result'),['upstream_response','transport_error','redirect_refused','probe_rejected','probe_timeout','relay_timeout','relay_config','probe_ok']),retry_after_seconds:retrySeconds,worker_ray:detailed?ray(h('X-Benfitness-Worker-Ray')):null,worker_colo:detailed?colo(h('X-Benfitness-Worker-Colo')):null,upstream_http:detailed?smallInt(h('X-Benfitness-Upstream-Status'),100,599):null,upstream_ms:detailed?smallInt(h('X-Benfitness-Upstream-Ms'),0,60000):null,upstream_ray:detailed?ray(h('X-Benfitness-Upstream-Ray')):null,upstream_error_type:detailed?smallInt(h('X-Benfitness-Upstream-Error-Type'),100,99999):null,upstream_error_origin:detailed?safeOrigin(h('X-Benfitness-Upstream-Error-Origin')):null,upstream_server:detailed?server(h('X-Benfitness-Upstream-Server')):null,upstream_via:detailed?oneOf(h('X-Benfitness-Upstream-Via'),['present','absent']):null};
}
async function relayExchangeRequest(key,secret,send=fetch,capture=()=>{}){
 if(typeof secret!=='string'||secret.length<32||secret.length>512){capture(relayDiagnostic(null,'probe',Date.now(),Date.now(),'relay_config'));return {failure:{ok:false,status:null,kind:'relay_config'}}}
 const target='https://benfitness.mailbenkemmeren.workers.dev/token';
 const h={'X-Benfitness-Relay-Token':secret,Accept:'*/*'};
 let started=Date.now(),probe;
 try{probe=await send(target,{method:'POST',headers:h,redirect:'error',signal:AbortSignal.timeout(10000)})}catch{capture(relayDiagnostic(null,'probe',started,Date.now(),'probe_timeout'));return {failure:{ok:false,status:null,kind:'network_error'}}}
 let allowed=false;
 try{allowed=probe.status===400&&(await probe.text())==='Invalid authorization format'&&['3','4'].includes(probe.headers.get('X-Benfitness-Worker-Version'))}catch{}
 if(!allowed){capture(relayDiagnostic(probe,'probe',started,Date.now(),'probe_rejected'));await probe.body?.cancel().catch(()=>{});return {failure:{ok:false,status:null,kind:'relay_config'}}}
 started=Date.now();
 try{const response=await send(target,{method:'POST',headers:{...h,Authorization:'ApiKey '+key},redirect:'error',signal:AbortSignal.timeout(20000)});capture(relayDiagnostic(response,'token',started));return {response}}catch{capture(relayDiagnostic(null,'token',started,Date.now(),'relay_timeout'));return {failure:{ok:false,status:null,kind:'network_error'}}}
}
export {relayDiagnostic,relayExchangeRequest};
