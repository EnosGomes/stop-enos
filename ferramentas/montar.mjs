// Junta as telas em arquivos que TVs e celulares mais antigos entendem.
// Usado pelo servidor ao ligar e pelo app da TV.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const raiz = { name: 'raiz', setup(b) { b.onResolve({ filter: /^\/(comum|regras)\// }, (a) => ({ path: path.join(RAIZ, a.path) })); } };

export async function montar(destino, { app = false } = {}) {
  rmSync(destino, { recursive: true, force: true });
  mkdirSync(destino, { recursive: true });
  const juntar = (de, para, target) => build({ entryPoints: [path.join(RAIZ, de)], bundle: true, format: 'iife', target, plugins: [raiz], outfile: path.join(destino, para), logLevel: 'warning' });
  await juntar(app ? 'tv/app-android.js' : 'tv/tv.js', 'tv/tv.js', 'chrome63');
  await juntar('celular/celular.js', 'celular/celular.js', 'es2018');
  await build({ entryPoints: ['tv/tv.css', 'celular/celular.css', 'comum/base.css'].map((f) => path.join(RAIZ, f)), target: ['chrome63', 'safari13'], outdir: destino, outbase: RAIZ, logLevel: 'warning' });
  for (const p of ['tv', 'celular']) {
    let html = readFileSync(path.join(RAIZ, p, 'index.html'), 'utf8').replace('<script type="module"', '<script');
    if (app) html = html.split('__SITE__').join('');
    writeFileSync(path.join(destino, p, 'index.html'), html);
  }
  cpSync(path.join(RAIZ, 'comum/fontes'), path.join(destino, 'comum/fontes'), { recursive: true });
}
