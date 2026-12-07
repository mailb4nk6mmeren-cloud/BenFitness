// BenFitness Garmin authentication Worker — production deployment via Cloudflare Builds.
const endpoint = 'https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token';
const enc = new TextEncoder();
const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'X-Benfitness-Worker-Version': '4' };
const reply = (status, message) => new Response(message, { status, headers });
async function matches(a, b) {
  const [x, y] = await Promise.all([a, b].map(async value => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value)))));
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
// Only small, structured diagnostics; never forward arbitrary headers, bodies or secrets.
const ray = v => /^[a-f0-9]{16,32}(?:-[A-Z]{3})?$/i.test(v || '') ? v : null;
const colo = v => /^[A-Z]{3}$/.test(v || '') ? v : null;
const errorType = v => /^\d{3,5}$/.test(v || '') ? v : null;
const errorOrigin = v => /^(?:cloudflare|origin|edge|worker|workers|proxy|gateway|dns|routing|network|internal|cache|waf|ssl|tls)(?:[-_](?:error|timeout|connection|runtime|network|dns|proxy|worker|origin|edge))?$/i.test(v || '') ? v.toLowerCase() : v ? 'other' : null;
const server = v => {const m=String(v||'').trim().match(/^(cloudflare|nginx|envoy|apache|awselb|akamai|microsoft-iis|openresty|varnish|haproxy)(?:[\s/][\w. -]{1,32})?$/i);return m?m[1].toLowerCase():v?'other':null};
function diagHeaders(request, started, upstream, outcome){
 const h = new Headers({'X-Benfitness-Relay-Result':outcome,'X-Benfitness-Diag-Version':'1','X-Benfitness-Upstream-Ms':String(Math.max(0,Math.min(60000,Date.now()-started)))});
 const fields = {
  'X-Benfitness-Worker-Ray':ray(request.headers.get('CF-Ray')),
  'X-Benfitness-Worker-Colo':colo(request.cf?.colo),
  'X-Benfitness-Upstream-Ray':ray(upstream?.headers.get('CF-Ray')),
  'X-Benfitness-Upstream-Error-Type':errorType(upstream?.headers.get('CF-Error-Type')),
  'X-Benfitness-Upstream-Error-Origin':errorOrigin(upstream?.headers.get('CF-Error-Origin')),
  'X-Benfitness-Upstream-Server':server(upstream?.headers.get('Server')),
  'X-Benfitness-Upstream-Via':upstream ? (upstream.headers.has('Via')?'present':'absent') : null,
  'X-Benfitness-Upstream-Status':upstream?String(upstream.status):null
 };
 for(const [k,v] of Object.entries(fields))if(v!==null)h.set(k,v);
 return h;
}
export {diagHeaders};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health' && !url.search && request.method === 'GET') return reply(200, 'BenFitness Garmin Worker online');
    if (url.pathname !== '/token' || url.search) return reply(404, 'Not found');
    if (request.method !== 'POST') return reply(405, 'Method not allowed');
    const expected = env.BENFITNESS_RELAY_SECRET;
    if (typeof expected !== 'string' || expected.length < 32) return reply(503, 'Not configured');
    const supplied = request.headers.get('X-Benfitness-Relay-Token') || '';
    if (supplied.length > 512 || !await matches(supplied, expected)) return reply(403, 'Forbidden');
    // Some runtimes expose an empty POST as a non-null ReadableStream.
    // Never forward the incoming body; reject a declared nonempty body.
    const length = request.headers.get('Content-Length');
    if (length !== null && length !== '0') return reply(400, 'Body not supported');
    const auth = request.headers.get('Authorization') || '';
    if (!/^ApiKey [^\s]{1,2048}$/.test(auth)) {
      // Authenticated no-key diagnostic probe never contacts Garmin.
      const out=new Headers(headers);out.set('X-Benfitness-Diag-Version','1');
      const c=colo(request.cf?.colo);if(c)out.set('X-Benfitness-Worker-Colo',c);
      return new Response('Invalid authorization format',{status:400,headers:out});
    }
    const started=Date.now();
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: auth, Accept: '*/*' },
        redirect: 'manual', signal: AbortSignal.timeout(15000),
        cache: 'no-store'
      });
      if (r.status >= 300 && r.status < 400) {
        await r.body?.cancel().catch(() => {});
        const out=new Headers(headers);for(const [k,v] of diagHeaders(request,started,r,'redirect_refused'))out.set(k,v);
        return new Response('Garmin redirect refused', {status:502,headers:out});
      }
      const out = new Headers({'Cache-Control':'no-store','X-Benfitness-Worker-Version':'4'});
      for(const [k,v] of diagHeaders(request,started,r,'upstream_response'))out.set(k,v);
      for (const name of ['Content-Type', 'Retry-After']) {
        const value = r.headers.get(name);
        if (value) out.set(name, value);
      }
      return new Response(r.body, { status: r.status, headers: out });
    } catch {
      const out=new Headers(headers);for(const [k,v] of diagHeaders(request,started,null,'transport_error'))out.set(k,v);
      return new Response('Garmin upstream unavailable',{status:502,headers:out});
    }
  }
};
