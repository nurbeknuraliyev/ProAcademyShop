// index.html ni yig'ish: src/app.html ichiga analyzer.js ni joylaydi (bitta mustaqil fayl bo'lishi uchun).
// Ishga tushirish: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const app = readFileSync(new URL('./src/app.html', import.meta.url), 'utf8');
const analyzer = readFileSync(new URL('./analyzer.js', import.meta.url), 'utf8');
writeFileSync(new URL('./index.html', import.meta.url), app.replace('/*ANALYZER*/', () => analyzer));
console.log('index.html tayyor');
