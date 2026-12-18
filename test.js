// Ishga tushirish: node test.js
const assert = require('assert');
const { analyze } = require('./analyzer.js');

const cases = [
  ['https://kun.uz', 'low'],
  ['https://www.google.com/search?q=test', 'low'],
  ['https://github.com/login', 'low'],
  ['http://paypa1-login-verify.xyz/account/update', 'high'],
  ['http://192.168.4.17/payme/confirm.apk', 'high'],
  ['https://xn--pypal-4ve.com/signin', 'high'],
  ['https://google.com@evil-site.tk/login', 'high'],
  ['bit.ly/abc123', 'medium'],
  ['http://secure-update-account.example.com/verify', 'medium'],
];

let failed = 0;
for (const [url, expected] of cases) {
  const r = analyze(url);
  const ok = r.ok && r.level === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${String(r.score).padStart(3)} ${r.level.padEnd(6)} (kutilgan ${expected}) ${url}`);
}
assert.strictEqual(analyze('').ok, false);
assert.strictEqual(analyze('http://').ok, false);
console.log(failed ? `${failed} ta test xato` : 'Hammasi o\'tdi');
process.exit(failed ? 1 : 0);
