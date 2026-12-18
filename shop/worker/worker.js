// Proacademy Merch — server (Cloudflare Worker + KV)
// Talabalar telefon raqami va parol bilan ro'yxatdan o'tadi, admin buyurtmalarni ko'radi,
// menyu, narx va qoldiqlarni o'zgartiradi.
//
// Kerakli sozlamalar (Worker → Settings → Variables and Secrets):
//   KV binding:  DB                      (Workers KV namespace)
//   Secret:      AUTH_SECRET             (uzun tasodifiy satr, tokenlarni imzolash uchun)
//   Secret:      ADMIN_PASSWORD          (admin paroli)
//   Variable:    ALLOWED_ORIGIN          (masalan https://nurbeknuraliyev.github.io)
//
// KV kalitlari:
//   user:<telefon>       → { phone, name, group, salt, hash, created }
//   products             → [ ...tovarlar ]
//   order:<raqam>        → buyurtma
//   orders:index         → [ raqamlar, yangisi birinchi ]
//   orders:user:<tel>    → [ raqamlar ]
//   photo:<id>           → rasm baytlari (metadata: { type })

const STATUSES = ['yangi', 'tasdiqlandi', 'tayyor', 'yetkazildi', 'bekor'];
const DELIV = { pickup: ['Akademiyadan olib ketish', 0], courier: ["Toshkent bo'ylab kuryer", 25000], region: ['Viloyatlarga pochta', 35000] };
const PAY = { cash: 'Naqd (olishda)', click: 'Click', payme: 'Payme', card: 'Uzcard / Humo karta' };
const TOKEN_DAYS = 30;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX = 1.5 * 1024 * 1024;

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const res = await route(req, env);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      const status = e.status || 500;
      return json({ error: e.status ? e.message : 'Server xatosi' }, status, cors);
    }
  },
};

async function route(req, env) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, '');
  const m = req.method;

  if (p === '/api/health') return json({ ok: true });

  if (p === '/api/register' && m === 'POST') {
    const b = await body(req);
    const phone = normPhone(b.phone);
    const name = clean(b.name, 60), group = clean(b.group, 60), pass = String(b.password || '');
    if (!phone) throw err(400, "Telefon raqamini +998 XX XXX XX XX ko'rinishida kiriting");
    if (name.length < 3) throw err(400, 'Ism va familiyani kiriting');
    if (pass.length < 6) throw err(400, "Parol kamida 6 belgidan iborat bo'lsin");
    if (await env.DB.get('user:' + phone)) throw err(409, "Bu raqam bilan akkaunt bor. Kirish bo'limidan foydalaning");
    const salt = rand(16), hash = await pbkdf2(pass, salt);
    const user = { phone, name, group, salt, hash, created: new Date().toISOString() };
    await env.DB.put('user:' + phone, JSON.stringify(user));
    return json({ token: await sign({ r: 'user', p: phone }, env), user: pub(user) });
  }

  if (p === '/api/login' && m === 'POST') {
    const b = await body(req);
    const phone = normPhone(b.phone);
    const user = phone && await env.DB.get('user:' + phone, 'json');
    if (!user || !(await eqHash(await pbkdf2(String(b.password || ''), user.salt), user.hash))) throw err(401, "Telefon yoki parol noto'g'ri");
    return json({ token: await sign({ r: 'user', p: phone }, env), user: pub(user) });
  }

  if (p === '/api/admin/login' && m === 'POST') {
    const b = await body(req);
    if (!env.ADMIN_PASSWORD || !(await eqHash(String(b.password || ''), env.ADMIN_PASSWORD))) throw err(401, "Admin paroli noto'g'ri");
    return json({ token: await sign({ r: 'admin' }, env), user: { name: 'Admin', admin: true } });
  }

  if (p === '/api/me' && m === 'GET') {
    const a = await auth(req, env);
    if (a.r === 'admin') return json({ user: { name: 'Admin', admin: true } });
    const user = await env.DB.get('user:' + a.p, 'json');
    if (!user) throw err(401, 'Akkaunt topilmadi');
    return json({ user: pub(user) });
  }

  if (p === '/api/products' && m === 'GET') {
    return json({ products: (await env.DB.get('products', 'json')) || null });
  }

  if (p === '/api/products' && m === 'PUT') {
    await auth(req, env, 'admin');
    const b = await body(req);
    if (!Array.isArray(b.products) || b.products.length > 300) throw err(400, "Tovarlar ro'yxati noto'g'ri");
    const list = b.products.map(sanitizeProduct);
    await env.DB.put('products', JSON.stringify(list));
    return json({ products: list });
  }

  if (p === '/api/orders' && m === 'POST') {
    const a = await auth(req, env, 'user');
    const user = await env.DB.get('user:' + a.p, 'json');
    if (!user) throw err(401, 'Akkaunt topilmadi');
    const b = await body(req);
    const products = (await env.DB.get('products', 'json')) || [];
    if (!products.length) throw err(503, "Do'kon hali sozlanmagan: admin menyuni saqlashi kerak");
    if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 50) throw err(400, "Savat bo'sh");
    const d = DELIV[b.deliv] || DELIV.pickup, pay = PAY[b.pay] || PAY.cash;
    const addr = clean(b.addr, 200);
    if (b.deliv !== 'pickup' && addr.length < 5) throw err(400, 'Yetkazish manzilini kiriting');
    const lines = [];
    for (const l of b.lines) {
      const pr = products.find(x => x.id === l.id && x.active !== false);
      const qty = Math.floor(Number(l.qty));
      if (!pr) throw err(400, 'Tovar topilmadi yoki sotuvda emas');
      if (!(qty >= 1 && qty <= 20)) throw err(400, "Miqdor noto'g'ri");
      if (!Object.hasOwn(pr.stock, l.size)) throw err(400, "O'lcham noto'g'ri");
      if (!pr.colors.includes(l.vk)) throw err(400, "Rang noto'g'ri");
      if (pr.stock[l.size] < qty) throw err(409, `${pr.name} (${l.size}) omborda yetarli emas: ${pr.stock[l.size]} ta qoldi`);
      pr.stock[l.size] -= qty;
      lines.push({ id: pr.id, name: pr.name, vk: l.vk, color: clean(l.color, 40), size: l.size, qty, price: pr.price });
    }
    const sub = lines.reduce((s, l) => s + l.price * l.qty, 0);
    const now = new Date();
    let no; // raqam takrorlansa eski buyurtma ustidan yozilmasin
    do no = 'PA-' + now.toISOString().slice(2, 10).replace(/-/g, '') + '-' + (1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
    while (await env.DB.get('order:' + no));
    const order = {
      no,
      at: now.toISOString(), status: 'yangi', phone: user.phone, name: user.name, group: user.group,
      deliv: d[0], ship: d[1], addr, pay, note: clean(b.note, 300), lines, total: sub + d[1],
    };
    await env.DB.put('products', JSON.stringify(products));
    await env.DB.put('order:' + order.no, JSON.stringify(order));
    await pushIndex(env, 'orders:index', order.no);
    await pushIndex(env, 'orders:user:' + user.phone, order.no);
    return json({ order, products });
  }

  if (p === '/api/orders/mine' && m === 'GET') {
    const a = await auth(req, env, 'user');
    return json({ orders: await loadOrders(env, 'orders:user:' + a.p) });
  }

  if (p === '/api/orders' && m === 'GET') {
    await auth(req, env, 'admin');
    return json({ orders: await loadOrders(env, 'orders:index', 500) });
  }

  if (p === '/api/photos' && m === 'POST') {
    await auth(req, env, 'admin');
    const b = await body(req);
    const mt = String(b.data || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
    if (!mt || !PHOTO_TYPES.includes(mt[1])) throw err(400, "Rasm formati noto'g'ri: faqat JPEG, PNG yoki WEBP");
    const b64 = mt[2].replace(/\s/g, '');
    if (b64.length > Math.ceil(PHOTO_MAX / 3) * 4 + 4) throw err(413, 'Rasm juda katta: 1.5 MB dan oshmasin');
    let bytes;
    try { bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); } catch { throw err(400, "Rasm ma'lumoti noto'g'ri"); }
    if (!bytes.length) throw err(400, "Rasm ma'lumoti noto'g'ri");
    if (bytes.length > PHOTO_MAX) throw err(413, 'Rasm juda katta: 1.5 MB dan oshmasin');
    const id = rand(12);
    await env.DB.put('photo:' + id, bytes.buffer, { metadata: { type: mt[1] } });
    return json({ url: `${url.origin}/api/photos/${id}`, id });
  }

  const mp = p.match(/^\/api\/photos\/([\w-]{1,40})$/);
  if (mp && m === 'GET') {
    const r = await env.DB.getWithMetadata('photo:' + mp[1], 'arrayBuffer');
    if (!r || r.value == null) throw err(404, 'Rasm topilmadi');
    const type = PHOTO_TYPES.includes(r.metadata?.type) ? r.metadata.type : 'application/octet-stream';
    return new Response(r.value, { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  }

  const mo = p.match(/^\/api\/orders\/(PA-[\w-]+)$/);
  if (mo && m === 'PATCH') {
    await auth(req, env, 'admin');
    const b = await body(req);
    if (!STATUSES.includes(b.status)) throw err(400, "Holat noto'g'ri");
    const o = await env.DB.get('order:' + mo[1], 'json');
    if (!o) throw err(404, 'Buyurtma topilmadi');
    if (o.status !== b.status && (o.status === 'bekor' || b.status === 'bekor')) {
      // bekor qilinsa qoldiq qaytadi, qayta tiklansa qaytadan ayiriladi
      const products = (await env.DB.get('products', 'json')) || [];
      const sign_ = b.status === 'bekor' ? 1 : -1;
      for (const l of o.lines) { const pr = products.find(x => x.id === l.id); if (pr && Object.hasOwn(pr.stock, l.size)) pr.stock[l.size] = Math.max(0, pr.stock[l.size] + sign_ * l.qty); }
      await env.DB.put('products', JSON.stringify(products));
    }
    o.status = b.status; o.updated = new Date().toISOString();
    await env.DB.put('order:' + o.no, JSON.stringify(o));
    return json({ order: o });
  }

  throw err(404, 'Topilmadi');
}

// ---------- yordamchilar ----------
function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGIN || '*').split(',').map(s => s.trim());
  const ok = allowed.includes('*') || allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? (origin || '*') : allowed[0],
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400', Vary: 'Origin',
  };
}
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...h } });
const err = (status, message) => Object.assign(new Error(message), { status });
async function body(req) {
  let b; try { b = await req.json(); } catch { throw err(400, "So'rov noto'g'ri"); }
  if (!b || typeof b !== 'object') throw err(400, "So'rov noto'g'ri");
  return b;
}
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
function normPhone(s) {
  const d = String(s || '').replace(/\D/g, '');
  const n = d.length === 9 ? '998' + d : d;
  return /^998\d{9}$/.test(n) ? '+' + n : null;
}
const pub = u => ({ phone: u.phone, name: u.name, group: u.group });
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rand = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
async function pbkdf2(pass, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256));
}
async function eqHash(a, b) { // vaqtga bog'liq bo'lmagan taqqoslash
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const x = await h(a), y = await h(b); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
async function hmacKey(env) {
  if (!env.AUTH_SECRET) throw err(500, 'AUTH_SECRET sozlanmagan');
  return crypto.subtle.importKey('raw', new TextEncoder().encode(env.AUTH_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function sign(payload, env) {
  const data = b64u(new TextEncoder().encode(JSON.stringify({ ...payload, exp: Date.now() + TOKEN_DAYS * 864e5 })));
  return data + '.' + b64u(await crypto.subtle.sign('HMAC', await hmacKey(env), new TextEncoder().encode(data)));
}
async function auth(req, env, role) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const [data, sig] = t.split('.');
  if (!data || !sig) throw err(401, 'Avval tizimga kiring');
  const key = await hmacKey(env);
  let p;
  try {
    if (!(await crypto.subtle.verify('HMAC', key, unb64u(sig), new TextEncoder().encode(data)))) throw 0;
    p = JSON.parse(new TextDecoder().decode(unb64u(data)));
  } catch { throw err(401, 'Avval tizimga kiring'); }
  if (p.exp < Date.now()) throw err(401, 'Sessiya tugagan, qayta kiring');
  if (role && p.r !== role) throw err(403, "Ruxsat yo'q");
  return p;
}
async function pushIndex(env, key, no) {
  const list = (await env.DB.get(key, 'json')) || [];
  list.unshift(no); await env.DB.put(key, JSON.stringify(list.slice(0, 5000)));
}
async function loadOrders(env, key, limit = 100) {
  const list = ((await env.DB.get(key, 'json')) || []).slice(0, limit);
  const out = await Promise.all(list.map(no => env.DB.get('order:' + no, 'json')));
  return out.filter(Boolean);
}
function sanitizePhotos(ph) {
  if (!ph || typeof ph !== 'object' || Array.isArray(ph)) return undefined;
  const out = {};
  for (const k of ['model', 'front', 'back']) {
    const v = ph[k];
    if (typeof v !== 'string') continue;
    if (/^https:\/\/[^\s"'<>]+$/i.test(v) && v.length <= 500) out[k] = v;
    else if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 400000) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
function sanitizeProduct(x) {
  const num = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  const stock = {};
  for (const [k, v] of Object.entries(x.stock || {}).slice(0, 10)) stock[clean(k, 12)] = num(v, 100000);
  const photos = sanitizePhotos(x.photos);
  return {
    ...(photos ? { photos } : {}),
    id: clean(x.id, 40), design: clean(x.design, 40), name: clean(x.name, 80), price: num(x.price, 100000000),
    rar: clean(x.rar, 20), cat: clean(x.cat, 20), desc: clean(x.desc, 600), mat: clean(x.mat, 120), logo: clean(x.logo, 120),
    colors: (Array.isArray(x.colors) ? x.colors : []).map(c => clean(c, 20)).slice(0, 10), stock, active: x.active !== false, limited: !!x.limited,
  };
}
