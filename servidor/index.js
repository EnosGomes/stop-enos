import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { PORTA, ENDERECO_PUBLICO, MAX_SALAS } from '../config.js';
import { Central } from './central.js';
import { enderecosLocais } from './rede.js';
import { ehTV } from '../regras/aparelho.js';
import { rotasDoPainel } from './status.js';

globalThis.crypto ??= webcrypto; // Node 18
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SILENCIO = 12000; // celular calado por mais que isso é considerado fora

export function criarServidor({ porta = PORTA, escala = 1, maxSalas = MAX_SALAS, telas = null } = {}) {
  // telas: pasta com os arquivos já convertidos para aparelhos antigos. Sem ela, usa os originais.
  const achar = (arquivo) => (telas && existsSync(path.join(telas, arquivo)) ? path.join(telas, arquivo) : path.join(RAIZ, arquivo));
  const app = express();
  const servidor = http.createServer(app);
  app.disable('x-powered-by');
  app.get('/saude', (_q, r) => r.json({ ok: true })); // o Render usa para saber se subiu
  // A prévia do link no WhatsApp precisa do endereço completo da imagem.
  const celular = readFileSync(achar('celular/index.html'), 'utf8');
  const paginaCelular = (q, r) => {
    r.set('Vary', 'User-Agent');
    // Aberto em uma TV, qualquer endereço do jogo vira a tela da TV.
    if (ehTV(q.get('user-agent'))) {
      const sala = /^[a-z]{4}$/i.test(q.query.sala) ? `?sala=${q.query.sala}` : '';
      return r.set('Cache-Control', 'no-store').redirect(302, `/tv${sala}`);
    }
    return r.type('html').send(celular.replaceAll('__SITE__', ENDERECO_PUBLICO.replace(/\/$/, '')));
  };
  app.get(['/', '/jogar'], paginaCelular);

  app.get('/tv', (_q, r) => r.sendFile(achar('tv/index.html')));
  if (telas) app.use(express.static(telas, { index: false, redirect: false }));
  for (const pasta of ['tv', 'celular', 'comum', 'regras']) app.use(`/${pasta}`, express.static(path.join(RAIZ, pasta)));

  const bases = () => {
    if (ENDERECO_PUBLICO) return [ENDERECO_PUBLICO.replace(/\/$/, '')];
    const p = servidor.address()?.port ?? porta;
    const ips = enderecosLocais();
    return (ips.length ? ips : ['localhost']).map((ip) => `http://${ip}:${p}`);
  };
  const central = new Central({ escala, bases, maxSalas });
  const maquina = rotasDoPainel(app, () => ({ jogo: 'Stop', ...central.contar() }));

  const wss = new WebSocketServer({ server: servidor, path: '/ws', maxPayload: 20_000 });
  wss.on('error', () => {}); // o erro de porta já é tratado em ligar()
  wss.on('connection', (ws, pedido) => {
    // Limites por visitante só valem na internet; em casa todos são conhecidos.
    const origem = ENDERECO_PUBLICO ? String(pedido.headers['x-forwarded-for'] || pedido.socket.remoteAddress).split(',')[0].trim() : null;
    const c = central.conectar((texto) => { if (ws.readyState === 1) ws.send(texto); }, origem);
    let vigia;
    const vivo = () => { clearTimeout(vigia); vigia = setTimeout(() => ws.terminate(), SILENCIO); };
    vivo();
    ws.on('message', (m, binario) => { vivo(); if (!binario) c.receber(m.toString()); });
    ws.on('error', () => {});
    ws.on('close', () => { clearTimeout(vigia); c.caiu(); });
  });

  return {
    servidor, central, salas: central.salas, bases,
    ligar: () => new Promise((ok, falha) => { servidor.once('error', falha); servidor.listen(porta, '0.0.0.0', ok); }),
    desligar: () => new Promise((ok) => { maquina.parar(); central.desligar(); for (const w of wss.clients) w.terminate(); wss.close(); servidor.close(ok); servidor.closeAllConnections?.(); }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let telas = null;
  try {
    const { montar } = await import('../ferramentas/montar.mjs');
    telas = mkdtempSync(path.join(tmpdir(), 'stop-'));
    await montar(telas);
  } catch (e) {
    telas = null;
    console.warn('Aviso: usando as telas originais; TVs antigas podem não abrir.', e.message);
  }
  const jogo = criarServidor({ telas });
  try {
    await jogo.ligar();
    const p = jogo.servidor.address().port;
    console.log(`\n  STOP! está no ar.\n\n  1. Abra a TV neste computador:  http://localhost:${p}/tv`);
    console.log('  2. Aponte a câmera do celular para o QR Code (mesmo Wi-Fi).');
    console.log(`     Ou digite no celular:        ${jogo.bases().map((b) => `${b}/jogar`).join('  ou  ')}\n\n  Para desligar: Ctrl + C\n`);
  } catch (e) {
    console.error(e.code === 'EADDRINUSE'
      ? `\n  A porta ${PORTA} já está em uso. Feche o outro jogo ou mude a PORTA em config.js.\n`
      : e);
    process.exit(1);
  }
}
