// BenFitness Garmin authentication Worker — production deployment via Cloudflare Builds.
const endpoint = 'https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token';
const enc = new TextEncoder();
const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'X-Benfitness-Worker-Version': '3' };
const reply = (status, message) => new Response(message, { status, headers });
async function matches(a, b) {
  const [x, y] = await Promise.all([a, b].map(async value => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(value)))));
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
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
    if (!/^ApiKey [^\s]{1,2048}$/.test(auth)) return reply(400, 'Invalid authorization format');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: auth, Accept: '*/*' },
        redirect: 'manual', signal: AbortSignal.timeout(15000),
        cache: 'no-store'
      });
      if (r.status >= 300 && r.status < 400) {
        await r.body?.cancel().catch(() => {});
        return new Response('Garmin redirect refused', {status:502,headers:{...headers,'X-Benfitness-Relay-Result':'redirect_refused'}});
      }
      const out = new Headers({ 'Cache-Control': 'no-store', 'X-Benfitness-Worker-Version': '3', 'X-Benfitness-Relay-Result': 'upstream_response' });
      for (const name of ['Content-Type', 'Retry-After']) {
        const value = r.headers.get(name);
        if (value) out.set(name, value);
      }
      return new Response(r.body, { status: r.status, headers: out });
    } catch {
      return new Response('Garmin upstream unavailable',{status:502,headers:{...headers,'X-Benfitness-Relay-Result':'transport_error'}});
    }
  }
};
