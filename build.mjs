// index.html ni yig'ish: src/app.html ichiga logo.svg va app.js ni joylaydi (bitta mustaqil fayl).
// Ishga tushirish: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const r = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const logo = r('./src/logo.svg').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const out = r('./src/app.html').replace('/*LOGO*/', () => logo).replace('/*APP*/', () => r('./src/app.js'));
writeFileSync(new URL('./index.html', import.meta.url), out);
console.log('index.html tayyor', (out.length / 1024).toFixed(1) + ' KB');
