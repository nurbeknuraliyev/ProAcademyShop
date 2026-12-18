// Worker mantiqini soxta (mock) tarmoq bilan sinash: node worker/test-worker.mjs
import assert from 'node:assert';
import worker from './worker.js';

const calls = [];
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  calls.push(url);
  const j = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  if (url === 'http://paypa1-verify.xyz/') return new Response(null, { status: 301, headers: { location: 'https://paypa1-verify.xyz/login' } });
  if (url === 'https://paypa1-verify.xyz/login') return new Response('<html><title>PayPal Login</title><form action="https://api.telegram.org/bot123/sendMessage"><input type="password"></form></html>', { status: 200, headers: { 'content-type': 'text/html', server: 'nginx' } });
  if (url.startsWith('https://cloudflare-dns.com/')) {
    const type = new URL(url).searchParams.get('type');
    if (type === 'A') return j({ Status: 0, AD: false, Answer: [{ type: 1, data: '203.0.113.7', TTL: 300 }] });
    if (type === 'NS') return j({ Status: 0, Answer: [{ type: 2, data: 'ns1.cheap-host.xyz.' }] });
    return j({ Status: 0, Answer: [] });
  }
  if (url.startsWith('https://ipwho.is/')) return j({ success: true, ip: '203.0.113.7', country: 'Netherlands', country_code: 'NL', city: 'Amsterdam', connection: { asn: 64500, org: 'Example Hosting', isp: 'Example ISP' } });
  if (url.startsWith('https://rdap.org/')) return j({ events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - 5 * 86400000).toISOString() }] });
  if (url.startsWith('https://crt.sh/')) return j([{ issuer_name: "C=US, O=Let's Encrypt, CN=R11", not_before: '2026-12-15T00:00:00', not_after: '2027-03-15T00:00:00', name_value: 'paypa1-verify.xyz' }]);
  if (url.startsWith('https://www.virustotal.com/api/v3/urls/')) return j({ data: { attributes: { last_analysis_stats: { malicious: 9, suspicious: 1, harmless: 50, undetected: 10 }, last_analysis_results: { Kaspersky: { category: 'malicious', result: 'phishing' }, ESET: { category: 'malicious', result: 'phishing' } } } } });
  if (url.startsWith('https://safebrowsing.googleapis.com/v5/urls:search')) return j({ threats: [{ url: 'x', threatTypes: ['SOCIAL_ENGINEERING'] }] });
  if (url.startsWith('https://urlhaus-api.abuse.ch/')) return j({ query_status: 'no_results' });
  if (url.startsWith('https://www.virustotal.com/api/v3/files/')) return j({}, 404);
  if (url.startsWith('https://mb-api.abuse.ch/')) return j({ query_status: 'hash_not_found' });
  return new Response('not mocked: ' + url, { status: 599 });
};

const env = { VT_API_KEY: 'k', GSB_API_KEY: 'k', ABUSECH_KEY: 'k' };
const r = await worker.fetch(new Request('https://w.example/scan?url=' + encodeURIComponent('http://paypa1-verify.xyz/')), env);
assert.strictEqual(r.status, 200);
const d = await r.json();
assert.strictEqual(d.page.chain.length, 2);
assert.strictEqual(d.page.chain[0].status, 301);
assert.strictEqual(d.page.finalUrl, 'https://paypa1-verify.xyz/login');
assert.ok(d.page.html.includes('password'));
assert.ok(d.page.timing.bytes > 0);
assert.deepStrictEqual(d.net.hosts['paypa1-verify.xyz'].a, ['203.0.113.7']);
assert.strictEqual(d.net.geo['203.0.113.7'].country, 'Netherlands');
assert.strictEqual(d.vt.stats.malicious, 9);
assert.strictEqual(d.gsb.matches[0].threatType, 'SOCIAL_ENGINEERING');
assert.strictEqual(d.cert.count, 1);
assert.deepStrictEqual(d.dns.ns, ['ns1.cheap-host.xyz.']);

const f = await (await worker.fetch(new Request('https://w.example/file?sha256=' + 'a'.repeat(64)), env)).json();
assert.strictEqual(f.vt.notFound, true);
assert.strictEqual(f.mb.query_status, 'hash_not_found');

const bad = await worker.fetch(new Request('https://w.example/scan?url=' + encodeURIComponent('http://127.0.0.1/admin')), env);
assert.ok((await bad.json()).page.error);

const h = await (await worker.fetch(new Request('https://w.example/health'), {})).json();
assert.deepStrictEqual(h, { ok: true, vt: false, gsb: false, abusech: false });

// Brauzer qismi bilan birga: umumiy ball
const A = (await import('../analyzer.js')).default;
const total = A.combine([
  A.analyze(d.url).checks,
  A.analyzeContent(d.page.html, d.url, d.page.finalUrl).checks,
  A.analyzeDomainAge(d.rdap).checks,
  A.analyzeReputation(d).checks,
]);
assert.strictEqual(total.level, 'high');
console.log('Worker testlari o\'tdi. Ball:', total.score, total.label);
