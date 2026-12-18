// Worker testlari: node test-worker.mjs
import assert from 'node:assert/strict';
import worker from './worker.js';

const store = new Map();
const env = {
  DB: {
    async get(k, type) { const v = store.has(k) ? store.get(k) : null; return v == null ? null : type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { store.set(k, String(v)); },
  },
  AUTH_SECRET: 'test-secret-1234567890', ADMIN_PASSWORD: 'admin-pass', ALLOWED_ORIGIN: 'https://example.com',
};

let passed = 0, failed = 0;
async function t(name, fn) {
  try { await fn(); passed++; console.log('ok   ', name); }
  catch (e) { failed++; console.log('FAIL ', name, '\n     ', e.message); }
}
async function call(method, path, { body, token, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const res = await worker.fetch(new Request('https://w.test' + path, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
  const text = await res.text();
  return { status: res.status, res, data: text ? JSON.parse(text) : null };
}

let userTok, adminTok, orderNo;
const PRODUCT = { id: 't01', design: 't01', name: 'X', price: 1000, rar: 'oddiy', cat: 'futbolka', colors: ['navy'], stock: { M: 2 }, active: true };
const stockM = async () => (await call('GET', '/api/products')).data.products[0].stock.M;

await t('register: bad phone 400', async () => {
  const r = await call('POST', '/api/register', { body: { phone: '12345', name: 'Ali Valiyev', password: 'secret1' } });
  assert.equal(r.status, 400);
});
await t('register: short password 400', async () => {
  const r = await call('POST', '/api/register', { body: { phone: '+998 90 123 45 67', name: 'Ali Valiyev', password: '123' } });
  assert.equal(r.status, 400);
});
await t('register: success', async () => {
  const r = await call('POST', '/api/register', { body: { phone: '+998 90 123 45 67', name: 'Ali Valiyev', group: 'G1', password: 'secret1' } });
  assert.equal(r.status, 200); assert.ok(r.data.token); assert.equal(r.data.user.phone, '+998901234567');
  assert.equal(r.data.user.hash, undefined);
});
await t('register: duplicate 409', async () => {
  const r = await call('POST', '/api/register', { body: { phone: '901234567', name: 'Ali Valiyev', password: 'secret1' } });
  assert.equal(r.status, 409);
});
await t('register: null body 400', async () => {
  const r = await call('POST', '/api/register', { body: 'null' });
  assert.equal(r.status, 400);
});
await t('login: wrong password 401', async () => {
  const r = await call('POST', '/api/login', { body: { phone: '901234567', password: 'wrong!!' } });
  assert.equal(r.status, 401);
});
await t('login: success', async () => {
  const r = await call('POST', '/api/login', { body: { phone: '+998901234567', password: 'secret1' } });
  assert.equal(r.status, 200); userTok = r.data.token; assert.ok(userTok);
});
await t('/api/me as user', async () => {
  const r = await call('GET', '/api/me', { token: userTok });
  assert.equal(r.status, 200); assert.equal(r.data.user.name, 'Ali Valiyev');
});
await t('admin login: wrong 401', async () => {
  assert.equal((await call('POST', '/api/admin/login', { body: { password: 'nope' } })).status, 401);
});
await t('admin login: right 200', async () => {
  const r = await call('POST', '/api/admin/login', { body: { password: 'admin-pass' } });
  assert.equal(r.status, 200); adminTok = r.data.token; assert.ok(r.data.user.admin);
});
await t('PUT products as user 403', async () => {
  assert.equal((await call('PUT', '/api/products', { token: userTok, body: { products: [PRODUCT] } })).status, 403);
});
await t('POST order before menu 503', async () => {
  assert.equal((await call('POST', '/api/orders', { token: userTok, body: { lines: [{ id: 't01', qty: 1, size: 'M', vk: 'navy' }], deliv: 'pickup' } })).status, 503);
});
await t('PUT products as admin 200', async () => {
  const r = await call('PUT', '/api/products', { token: adminTok, body: { products: [PRODUCT] } });
  assert.equal(r.status, 200); assert.equal(r.data.products[0].stock.M, 2);
  assert.equal(await stockM(), 2);
});
await t('order: qty over stock 409', async () => {
  const r = await call('POST', '/api/orders', { token: userTok, body: { lines: [{ id: 't01', qty: 3, size: 'M', vk: 'navy' }], deliv: 'pickup' } });
  assert.equal(r.status, 409); assert.equal(await stockM(), 2);
});
await t('order: bad color 400', async () => {
  const r = await call('POST', '/api/orders', { token: userTok, body: { lines: [{ id: 't01', qty: 1, size: 'M', vk: 'red' }], deliv: 'pickup' } });
  assert.equal(r.status, 400);
});
await t('order: inherited-key size (toString/__proto__) 400', async () => {
  for (const size of ['toString', '__proto__', 'constructor']) {
    const r = await call('POST', '/api/orders', { token: userTok, body: { lines: [{ id: 't01', qty: 1, size, vk: 'navy' }], deliv: 'pickup' } });
    assert.equal(r.status, 400, 'size=' + size);
  }
});
await t('order: courier without address 400', async () => {
  const r = await call('POST', '/api/orders', { token: userTok, body: { lines: [{ id: 't01', qty: 1, size: 'M', vk: 'navy' }], deliv: 'courier' } });
  assert.equal(r.status, 400);
});
await t('order: admin token cannot order 403', async () => {
  assert.equal((await call('POST', '/api/orders', { token: adminTok, body: { lines: [] } })).status, 403);
});
await t('order: valid decrements stock', async () => {
  const r = await call('POST', '/api/orders', { token: userTok, body: { lines: [{ id: 't01', qty: 2, size: 'M', vk: 'navy', color: 'Navy' }], deliv: 'courier', addr: 'Toshkent, Chilonzor 1', pay: 'click' } });
  assert.equal(r.status, 200); orderNo = r.data.order.no;
  assert.match(orderNo, /^PA-\d{6}-\d{4}$/);
  assert.equal(r.data.order.total, 2000 + 25000);
  assert.equal(r.data.order.status, 'yangi');
  assert.equal(await stockM(), 0);
});
await t('GET /api/orders/mine', async () => {
  const r = await call('GET', '/api/orders/mine', { token: userTok });
  assert.equal(r.status, 200); assert.equal(r.data.orders.length, 1); assert.equal(r.data.orders[0].no, orderNo);
});
await t('GET /api/orders as user 403', async () => {
  assert.equal((await call('GET', '/api/orders', { token: userTok })).status, 403);
});
await t('GET /api/orders as admin', async () => {
  const r = await call('GET', '/api/orders', { token: adminTok });
  assert.equal(r.status, 200); assert.equal(r.data.orders[0].no, orderNo);
});
await t('PATCH bad status 400', async () => {
  assert.equal((await call('PATCH', '/api/orders/' + orderNo, { token: adminTok, body: { status: 'xyz' } })).status, 400);
});
await t('PATCH unknown order 404', async () => {
  assert.equal((await call('PATCH', '/api/orders/PA-000000-0000', { token: adminTok, body: { status: 'tayyor' } })).status, 404);
});
await t('PATCH -> bekor returns stock', async () => {
  const r = await call('PATCH', '/api/orders/' + orderNo, { token: adminTok, body: { status: 'bekor' } });
  assert.equal(r.status, 200); assert.equal(r.data.order.status, 'bekor'); assert.equal(await stockM(), 2);
});
await t('PATCH bekor -> bekor no double return', async () => {
  await call('PATCH', '/api/orders/' + orderNo, { token: adminTok, body: { status: 'bekor' } });
  assert.equal(await stockM(), 2);
});
await t('PATCH -> yangi takes stock again', async () => {
  const r = await call('PATCH', '/api/orders/' + orderNo, { token: adminTok, body: { status: 'yangi' } });
  assert.equal(r.status, 200); assert.equal(await stockM(), 0);
});
await t('no token 401', async () => {
  assert.equal((await call('GET', '/api/me')).status, 401);
});
await t('garbage tokens 401', async () => {
  for (const tok of ['garbage', 'abc.def', 'a!b@c.d#e$', '%%%.%%%', userTok.slice(0, -3) + 'xyz']) {
    const r = await call('GET', '/api/me', { token: tok });
    assert.equal(r.status, 401, 'token=' + tok);
  }
});
await t('expired token 401', async () => {
  const realNow = Date.now;
  Date.now = () => realNow() + 31 * 864e5;
  try { const r = await call('GET', '/api/me', { token: userTok }); assert.equal(r.status, 401); }
  finally { Date.now = realNow; }
});
await t('OPTIONS CORS 204', async () => {
  const r = await call('OPTIONS', '/api/orders', { headers: { Origin: 'https://example.com' } });
  assert.equal(r.status, 204);
  assert.equal(r.res.headers.get('Access-Control-Allow-Origin'), 'https://example.com');
  assert.match(r.res.headers.get('Access-Control-Allow-Methods'), /PATCH/);
  assert.match(r.res.headers.get('Access-Control-Allow-Headers'), /Authorization/);
});
await t('CORS headers on normal + error responses', async () => {
  const r = await call('GET', '/api/nope', { headers: { Origin: 'https://example.com' } });
  assert.equal(r.status, 404); assert.equal(r.res.headers.get('Access-Control-Allow-Origin'), 'https://example.com');
  const h = await call('GET', '/api/health', { headers: { Origin: 'https://example.com' } });
  assert.equal(h.res.headers.get('Access-Control-Allow-Origin'), 'https://example.com');
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
