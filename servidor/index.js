import http from 'node:http';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import QRCode from 'qrcode';
import { PORTA, ENDERECO_PUBLICO } from '../config.js';
import { Sala } from './sala.js';
import { enderecosLocais } from './rede.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LETRAS_CODIGO = 'BCDFGHJLMNPRSTVXZ'; // sem vogais, para não formar palavras
const DUAS_HORAS = 2 * 60 * 60 * 1000;

export function criarServidor({ porta = PORTA, escala = 1 } = {}) {
  const app = express();
  const servidor = http.createServer(app);
  const io = new Server(servidor, { maxHttpBufferSize: 20_000, pingInterval: 5000, pingTimeout: 6000 });
  const salas = new Map();

  app.disable('x-powered-by');
  app.get('/', (_q, r) => r.redirect('/tv'));
  app.get('/tv', (_q, r) => r.sendFile(path.join(RAIZ, 'tv/index.html')));
  app.get('/jogar', (_q, r) => r.sendFile(path.join(RAIZ, 'celular/index.html')));
  for (const pasta of ['tv', 'celular', 'comum', 'regras']) app.use(`/${pasta}`, express.static(path.join(RAIZ, pasta)));

  const bases = () => {
    if (ENDERECO_PUBLICO) return [ENDERECO_PUBLICO.replace(/\/$/, '')];
    const p = servidor.address()?.port ?? porta;
    const ips = enderecosLocais();
    return (ips.length ? ips : ['localhost']).map((ip) => `http://${ip}:${p}`);
  };

  const enviar = (sala) => {
    clearTimeout(sala.envioPendente);
    sala.envioPendente = null;
    io.to(`tv:${sala.codigo}`).emit('estado', sala.estadoTV());
    for (const j of sala.jogadores.values()) if (j.conectado) io.to(`${sala.codigo}:${j.id}`).emit('estado', sala.estadoJogador(j.id));
  };

  const criarSala = () => {
    let codigo;
    do codigo = Array.from({ length: 4 }, () => LETRAS_CODIGO[randomInt(LETRAS_CODIGO.length)]).join(''); while (salas.has(codigo));
    const sala = new Sala(codigo, (comCalma) => {
      // Rascunhos chegam o tempo todo: junta vários em um envio só.
      if (!comCalma) enviar(sala);
      else sala.envioPendente ??= setTimeout(() => enviar(sala), 250);
    }, escala);
    salas.set(codigo, sala);
    return sala;
  };

  const fecharSala = (sala) => {
    sala.encerrar();
    clearTimeout(sala.envioPendente);
    salas.delete(sala.codigo);
    io.to(`tv:${sala.codigo}`).to(`sala:${sala.codigo}`).emit('encerrada');
  };

  io.on('connection', (socket) => {
    let sala = null;
    let eu = null;
    let tv = false;

    const ouvir = (evento, fn) => socket.on(evento, (dados, responder) => {
      if (typeof dados === 'function') { responder = dados; dados = undefined; }
      let resposta;
      try {
        if (sala) sala.ultimaAtividade = Date.now();
        resposta = fn(dados ?? {}) ?? {};
      } catch (e) {
        console.error(`Erro em "${evento}":`, e);
        resposta = { erro: 'Algo deu errado. Tente de novo.' };
      }
      if (typeof responder === 'function') responder(resposta);
    });
    const achar = (codigo) => salas.get(String(codigo ?? '').trim().toUpperCase());

    // ----- TV -----
    ouvir('tv:abrir', ({ codigo, segredo, nova }) => {
      const anterior = achar(codigo);
      const dona = anterior && anterior.segredoTV === segredo ? anterior : null;
      if (sala && tv) socket.leave(`tv:${sala.codigo}`);
      if (nova && dona) fecharSala(dona);
      sala = !nova && dona ? dona : criarSala();
      tv = true;
      socket.join(`tv:${sala.codigo}`);
      socket.emit('estado', sala.estadoTV());
      return { codigo: sala.codigo, segredo: sala.segredoTV, enderecos: bases() };
    });
    socket.on('tv:qr', async (dados, responder) => {
      if (typeof responder !== 'function') return;
      try {
        const base = bases()[Number(dados?.indice) || 0] ?? bases()[0];
        const url = `${base}/jogar?sala=${sala.codigo}`;
        const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#16224d', light: '#ffffff' } });
        responder({ url, base, svg });
      } catch { responder({ erro: 'Não consegui criar o QR Code.' }); }
    });

    // ----- jogador -----
    const assumir = (id) => {
      eu = id;
      socket.join([`sala:${sala.codigo}`, `${sala.codigo}:${id}`]);
      sala.jogadores.get(id).socketId = socket.id;
      socket.emit('estado', sala.estadoJogador(id));
    };
    ouvir('entrar', (d) => {
      if (eu) return { erro: 'Você já está na sala.' };
      const alvo = achar(d.sala);
      if (!alvo) return { erro: 'Sala não encontrada. Confira o código na TV.' };
      const r = alvo.entrar(d);
      if (r.erro) return r;
      sala = alvo;
      assumir(r.id);
      return r;
    });
    ouvir('voltar', (d) => {
      const alvo = achar(d.sala);
      const j = alvo?.voltar(d.segredo);
      if (!j) return { erro: 'Essa sala não existe mais.' };
      sala = alvo;
      assumir(j.id);
      return { id: j.id };
    });

    const jogador = (evento, fn) => ouvir(evento, (d) => (eu && sala.jogadores.has(eu) ? fn(d) : { erro: 'Entre na sala primeiro.' }));
    const anfitriao = (evento, fn) => jogador(evento, (d) => (sala.anfitriaoId === eu ? fn(d) : { erro: 'Só o anfitrião pode fazer isso.' }));

    jogador('dedos', (d) => sala.escolherDedos(eu, d.n));
    jogador('respostas', (d) => sala.guardarRespostas(eu, d.respostas));
    jogador('stop', (d) => sala.gritarStop(eu, d.respostas));
    jogador('pronto', () => sala.marcarPronto(eu));
    jogador('contestar', (d) => sala.contestar(eu, d.alvo));
    jogador('votar', (d) => sala.votar(eu, d.anular));
    const tirar = (id) => {
      io.to(`${sala.codigo}:${id}`).emit('removido');
      io.in(`${sala.codigo}:${id}`).socketsLeave([`${sala.codigo}:${id}`, `sala:${sala.codigo}`]);
      sala.remover(id);
      return {};
    };
    jogador('sair', () => { const id = eu; eu = null; return tirar(id); });

    anfitriao('configurar', (d) => sala.configurar(d));
    anfitriao('comecar', () => sala.comecar());
    anfitriao('encerrarEscrita', () => sala.encerrarEscrita());
    anfitriao('avancar', () => (sala.fase === 'placar' ? sala.depoisDoPlacar() : sala.avancarCategoria()));
    anfitriao('juntar', (d) => sala.juntar(d.ids));
    anfitriao('voltarParaEspera', () => sala.voltarParaEspera());
    anfitriao('remover', (d) => (d.id === eu ? { erro: 'Use o botão Sair.' } : tirar(d.id)));

    socket.on('disconnect', () => {
      const j = sala?.jogadores.get(eu);
      if (j && j.socketId === socket.id) sala.desconectar(eu); // ignora conexão velha de quem já voltou
    });
  });

  const faxina = setInterval(() => {
    for (const s of salas.values()) {
      const vazia = !io.sockets.adapter.rooms.has(`tv:${s.codigo}`) && ![...s.jogadores.values()].some((j) => j.conectado);
      if (vazia && Date.now() - s.ultimaAtividade > DUAS_HORAS) fecharSala(s);
    }
  }, 5 * 60 * 1000);
  faxina.unref();

  return {
    servidor, io, salas, bases,
    ligar: () => new Promise((ok, falha) => { servidor.once('error', falha); servidor.listen(porta, '0.0.0.0', ok); }),
    desligar: () => { for (const s of [...salas.values()]) fecharSala(s); clearInterval(faxina); return io.close(); },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const jogo = criarServidor();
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
