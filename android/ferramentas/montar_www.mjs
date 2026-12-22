// Junta as telas do jogo nos assets do app, em JavaScript que TVs mais antigas entendem.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const W = path.join(RAIZ, 'android/app/src/main/assets/www');
rmSync(W, { recursive: true, force: true });
mkdirSync(W, { recursive: true });
const raiz = { name: 'raiz', setup(b) { b.onResolve({ filter: /^\/(comum|regras)\// }, (a) => ({ path: path.join(RAIZ, a.path) })); } };
const juntar = (de, para, target) => build({ entryPoints: [path.join(RAIZ, de)], bundle: true, format: 'iife', target, plugins: [raiz], outfile: path.join(W, para), logLevel: 'warning' });
await juntar('tv/app-android.js', 'tv/tv.js', 'chrome70');
await juntar('celular/celular.js', 'celular/celular.js', 'es2018');
await build({ entryPoints: ['tv/tv.css', 'celular/celular.css', 'comum/base.css'].map((f) => path.join(RAIZ, f)), target: ['chrome70', 'safari13'], outdir: W, outbase: RAIZ, logLevel: 'warning' });
for (const p of ['tv', 'celular']) writeFileSync(path.join(W, p, 'index.html'), readFileSync(path.join(RAIZ, p, 'index.html'), 'utf8').replace('<script type="module"', '<script').replaceAll('__SITE__', ''));
cpSync(path.join(RAIZ, 'comum/fontes'), path.join(W, 'comum/fontes'), { recursive: true });
