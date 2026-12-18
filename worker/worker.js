// Sayt xavfsizligi tekshiruvchi uchun Cloudflare Worker (kichik server).
// API kalitlarini yashirin saqlaydi va brauzer o'zi qila olmaydigan so'rovlarni bajaradi.
//
// Secretlar (Cloudflare > Worker > Settings > Variables and Secrets):
//   VT_API_KEY      - VirusTotal (https://www.virustotal.com/gui/my-apikey)
//   GSB_API_KEY     - Google Safe Browsing (Google Cloud Console, "Safe Browsing API")
//   ABUSECH_KEY     - abuse.ch Auth-Key, URLhaus va MalwareBazaar uchun (https://auth.abuse.ch/)
//   ALLOWED_ORIGIN  - ixtiyoriy, masalan https://nurbeknuraliyev.github.io (boshqa saytlar kalitlaringizni ishlata olmaydi)

const MAX_HTML = 1_000_000;
const MAX_UPLOAD = 32 * 1024 * 1024;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || '*';
    const cors = {
      'Access-Control-Allow-Origin': allowed === '*' ? '*' : allowed,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (allowed !== '*' && origin && origin !== allowed) return json({ error: 'Ruxsat yo\'q' }, 403, cors);

    const url = new URL(req.url);
    try {
      if (url.pathname === '/scan' && req.method === 'GET') return json(await scanUrl(url.searchParams.get('url'), env), 200, cors);
      if (url.pathname === '/file' && req.method === 'GET') return json(await fileReport(url.searchParams.get('sha256'), env), 200, cors);
      if (url.pathname === '/file' && req.method === 'POST') return json(await fileUpload(req, env), 200, cors);
      if (url.pathname === '/' || url.pathname === '/health') {
        return json({ ok: true, vt: !!env.VT_API_KEY, gsb: !!env.GSB_API_KEY, abusech: !!env.ABUSECH_KEY }, 200, cors);
      }
      return json({ error: 'Topilmadi' }, 404, cors);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 400, cors);
    }
  },
};

function json(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}

function timeout(ms) { return AbortSignal.timeout(ms); }

function isPrivateHost(h) {
  return /^(localhost|.*\.local|.*\.internal)$/i.test(h) ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === '[::1]' || /^\[f[cd]/i.test(h);
}

function registrableDomain(host) {
  const l = host.split('.');
  if (l.length <= 2) return host;
  const sld = l[l.length - 2];
  if (['co', 'com', 'net', 'org', 'gov', 'edu', 'ac', 'uz'].includes(sld) && l[l.length - 1].length === 2) return l.slice(-3).join('.');
  return l.slice(-2).join('.');
}

async function settle(p) {
  try { return await p; } catch (e) { return { error: String(e && e.message || e) }; }
}

async function scanUrl(raw, env) {
  if (!raw) throw new Error('url parametri kerak');
  let target = raw.trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(target)) target = 'http://' + target;
  const u = new URL(target);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Faqat http va https');
  const host = u.hostname.toLowerCase();
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');

  const reg = registrableDomain(host);
  const t0 = Date.now();
  const [page, dns, rdap, cert, vt, gsb, urlhaus] = await Promise.all([
    settle(isPrivateHost(host) ? Promise.resolve({ error: 'Ichki tarmoq manzili tekshirilmaydi' }) : fetchPage(u.href)),
    settle(isIp ? Promise.resolve(null) : dnsRecords(host, reg)),
    settle(isIp ? Promise.resolve(null) : fetchRdap(reg)),
    settle(isIp ? Promise.resolve(null) : certInfo(reg)),
    settle(env.VT_API_KEY ? vtUrl(u.href, env.VT_API_KEY) : Promise.resolve(null)),
    settle(env.GSB_API_KEY ? gsbLookup(u.href, env.GSB_API_KEY) : Promise.resolve(null)),
    settle(env.ABUSECH_KEY ? urlhausLookup(u.href, env.ABUSECH_KEY) : Promise.resolve(null)),
  ]);
  const hosts = [host, ...((page && page.chain) || []).map(c => c.host)];
  const net = await settle(resolveHosts(hosts));
  return { url: u.href, page, dns, rdap, cert, net, vt, gsb, urlhaus, scanMs: Date.now() - t0 };
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const HEADER_KEYS = ['server', 'x-powered-by', 'content-type', 'content-length', 'content-encoding', 'strict-transport-security',
  'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'set-cookie',
  'cache-control', 'via', 'cf-ray', 'x-cache', 'alt-svc', 'last-modified'];

// Yo'naltirishlarni qo'lda kuzatadi: har bir qadam uchun status, vaqt va sarlavhalar
async function fetchPage(href) {
  const chain = [];
  let current = href;
  let res, t0;
  for (let hop = 0; hop < 10; hop++) {
    const h = new URL(current).hostname;
    if (isPrivateHost(h)) throw new Error('Ichki tarmoqqa yo\'naltirildi');
    t0 = Date.now();
    res = await fetch(current, { redirect: 'manual', signal: timeout(12000), headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8' } });
    const ttfb = Date.now() - t0;
    const headers = {};
    for (const k of HEADER_KEYS) { const v = res.headers.get(k); if (v) headers[k] = k === 'set-cookie' ? v.slice(0, 300) : v.slice(0, 500); }
    const loc = res.headers.get('location');
    chain.push({ url: current, host: h, status: res.status, ttfb, headers });
    if (res.status >= 300 && res.status < 400 && loc) {
      res.body && res.body.cancel().catch(() => {});
      current = new URL(loc, current).href;
      continue;
    }
    break;
  }
  const last = chain[chain.length - 1];
  const type = res.headers.get('content-type') || '';
  let html = '', size = 0;
  const tBody = Date.now();
  if (res.body) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    const isText = /text|html|xml|javascript|json/i.test(type) || !type;
    while (size < 5 * MAX_HTML) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (isText && html.length < MAX_HTML) html += dec.decode(value, { stream: true });
    }
    reader.cancel().catch(() => {});
  }
  const download = Date.now() - tBody;
  const total = Date.now() - t0;
  return {
    status: res.status, finalUrl: current, contentType: type, html, chain,
    timing: { ttfb: last.ttfb, download, total, bytes: size, speedKBs: download > 0 ? Math.round(size / 1.024 / download) : null },
    redirectsTotalMs: chain.slice(0, -1).reduce((a, c) => a + c.ttfb, 0),
  };
}

// Har bir hostning IP manzillari va joylashuvi
async function resolveHosts(hosts) {
  const uniq = [...new Set(hosts)].slice(0, 6);
  const out = {};
  await Promise.all(uniq.map(async h => {
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) { out[h] = { a: [h], aaaa: [] }; return; }
    const [a, aaaa] = await Promise.all([doh(h, 'A'), doh(h, 'AAAA')]);
    out[h] = {
      a: (a.Answer || []).filter(x => x.type === 1).map(x => x.data),
      aaaa: (aaaa.Answer || []).filter(x => x.type === 28).map(x => x.data),
      cname: (a.Answer || []).filter(x => x.type === 5).map(x => x.data),
      ttl: ((a.Answer || [])[0] || {}).TTL,
    };
  }));
  const ips = [...new Set(Object.values(out).flatMap(x => x.a))].slice(0, 8);
  const geo = {};
  await Promise.all(ips.map(async ip => { geo[ip] = await settle(ipInfo(ip)); }));
  return { hosts: out, geo };
}

async function ipInfo(ip) {
  const r = await fetch(`https://ipwho.is/${ip}?fields=ip,success,country,country_code,region,city,connection,type`, { signal: timeout(6000) });
  const j = await r.json();
  if (!j.success) return { error: 'topilmadi' };
  const c = j.connection || {};
  return { country: j.country, countryCode: j.country_code, region: j.region, city: j.city, asn: c.asn, org: c.org || c.isp, isp: c.isp, domain: c.domain };
}

async function doh(name, type) {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { Accept: 'application/dns-json' }, signal: timeout(6000) });
  return r.json();
}

async function dnsRecords(host, reg) {
  const [a, mx, ns, txt] = await Promise.all([doh(host, 'A'), doh(reg, 'MX'), doh(reg, 'NS'), doh(reg, 'TXT')]);
  const pick = (j, t) => (j.Answer || []).filter(x => x.type === t).map(x => x.data);
  const txts = pick(txt, 16);
  return {
    Status: a.Status, Answer: a.Answer || [],
    mx: pick(mx, 15), ns: pick(ns, 2),
    spf: txts.find(t => /v=spf1/i.test(t)) || '', dmarc: '',
    dnssec: !!a.AD,
  };
}

// Sertifikat tarixi (Certificate Transparency, crt.sh)
async function certInfo(reg) {
  const r = await fetch(`https://crt.sh/?q=${encodeURIComponent(reg)}&output=json&exclude=expired`, { signal: timeout(9000) });
  if (!r.ok) return { error: `crt.sh ${r.status}` };
  const list = await r.json();
  if (!Array.isArray(list) || !list.length) return { count: 0 };
  list.sort((x, y) => new Date(y.not_before) - new Date(x.not_before));
  const c = list[0];
  const first = list.reduce((m, x) => (new Date(x.not_before) < new Date(m) ? x.not_before : m), c.not_before);
  return { count: list.length, issuer: (c.issuer_name || '').replace(/.*O=([^,]+).*/, '$1'), notBefore: c.not_before, notAfter: c.not_after, names: (c.name_value || '').split('\n').slice(0, 5), firstSeen: first };
}

async function fetchRdap(domain) {
  const r = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { redirect: 'follow', signal: timeout(8000) });
  if (!r.ok) return { error: `RDAP ${r.status}` };
  const j = await r.json();
  return { events: j.events || [], registrar: ((j.entities || []).find(e => (e.roles || []).includes('registrar')) || {}).vcardArray ? 'bor' : '' };
}

function b64url(s) {
  return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function vtSummary(attr) {
  const results = attr.last_analysis_results || {};
  const flagged = Object.entries(results)
    .filter(([, v]) => v.category === 'malicious' || v.category === 'suspicious')
    .map(([k, v]) => `${k}${v.result && v.result !== 'malicious' && v.result !== 'suspicious' ? ' (' + v.result + ')' : ''}`);
  return {
    stats: attr.last_analysis_stats || {},
    flagged,
    label: (attr.popular_threat_classification || {}).suggested_threat_label || '',
    date: attr.last_analysis_date || null,
  };
}

async function vtUrl(href, key) {
  const r = await fetch(`https://www.virustotal.com/api/v3/urls/${b64url(href)}`, { headers: { 'x-apikey': key }, signal: timeout(10000) });
  if (r.status === 404) {
    await fetch('https://www.virustotal.com/api/v3/urls', {
      method: 'POST', headers: { 'x-apikey': key, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'url=' + encodeURIComponent(href), signal: timeout(10000),
    });
    return { pending: true };
  }
  if (!r.ok) return { error: `VirusTotal ${r.status}` };
  const j = await r.json();
  return vtSummary(j.data.attributes);
}

async function gsbLookup(href, key) {
  const r = await fetch(`https://safebrowsing.googleapis.com/v5/urls:search?urls=${encodeURIComponent(href)}&key=${encodeURIComponent(key)}`, { signal: timeout(8000) });
  if (!r.ok) return { error: `Safe Browsing ${r.status}` };
  const j = await r.json();
  const matches = [];
  for (const t of j.threats || []) for (const type of t.threatTypes || []) matches.push({ threatType: type, url: t.url });
  return { checked: true, matches };
}

async function urlhausLookup(href, key) {
  const r = await fetch('https://urlhaus-api.abuse.ch/v1/url/', {
    method: 'POST', headers: { 'Auth-Key': key, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'url=' + encodeURIComponent(href), signal: timeout(8000),
  });
  if (!r.ok) return { error: `URLhaus ${r.status}` };
  const j = await r.json();
  return { query_status: j.query_status, threat: j.threat, url_status: j.url_status };
}

async function fileReport(sha256, env) {
  if (!/^[a-f0-9]{64}$/i.test(sha256 || '')) throw new Error('sha256 noto\'g\'ri');
  const [vt, mb] = await Promise.all([
    settle(env.VT_API_KEY ? vtFile(sha256, env.VT_API_KEY) : Promise.resolve(null)),
    settle(env.ABUSECH_KEY ? bazaarLookup(sha256, env.ABUSECH_KEY) : Promise.resolve(null)),
  ]);
  return { sha256, vt, mb };
}

async function vtFile(sha256, key) {
  const r = await fetch(`https://www.virustotal.com/api/v3/files/${sha256}`, { headers: { 'x-apikey': key }, signal: timeout(10000) });
  if (r.status === 404) return { notFound: true };
  if (!r.ok) return { error: `VirusTotal ${r.status}` };
  const j = await r.json();
  return vtSummary(j.data.attributes);
}

async function bazaarLookup(sha256, key) {
  const r = await fetch('https://mb-api.abuse.ch/api/v1/', {
    method: 'POST', headers: { 'Auth-Key': key, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'query=get_info&hash=' + sha256, signal: timeout(8000),
  });
  if (!r.ok) return { error: `MalwareBazaar ${r.status}` };
  const j = await r.json();
  const d = (j.data || [])[0] || {};
  return { query_status: j.query_status, signature: d.signature || '', tags: d.tags || [] };
}

async function fileUpload(req, env) {
  if (!env.VT_API_KEY) throw new Error('VT_API_KEY sozlanmagan');
  const form = await req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') throw new Error('file maydoni kerak');
  if (file.size > MAX_UPLOAD) throw new Error('Fayl 32 MB dan katta');
  const fd = new FormData();
  fd.append('file', file, file.name || 'file');
  const r = await fetch('https://www.virustotal.com/api/v3/files', { method: 'POST', headers: { 'x-apikey': env.VT_API_KEY }, body: fd });
  if (!r.ok) return { error: `VirusTotal ${r.status}` };
  return { pending: true };
}
