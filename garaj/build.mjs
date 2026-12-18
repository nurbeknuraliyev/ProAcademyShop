import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: process.env.DEV ? false : true, format: 'esm', write: false, target: 'es2020' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('src/app.html', 'utf8').replace('/*BUNDLE*/', () => js);
writeFileSync('../index.html', html);
console.log('../index.html', (html.length / 1024).toFixed(0) + ' KB');
