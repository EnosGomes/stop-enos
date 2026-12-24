import { $, esc, pintar, SITUACOES, minutos } from '/comum/util.js';
import { conectar, enderecoWS } from '/comum/conexao.js';
import { create } from '/comum/qr.js';
import { momento } from '/comum/sorteio.js';
import { REACOES } from '/regras/reacoes.js';
import { avatar, maos } from '/comum/desenhos.js';
import { som, falar, ligarSom, definirMudo } from '/comum/sons.js';

const local = window.motorLocal; // só existe no app da TV
const socket = conectar(local ? { local } : { url: enderecoWS() });
const tela = $('#tela');
let e = null; let fim = null; let fimVoto = null; let qr = null; let indiceIP = 0; let enderecos = [];
let marcou = {}; // o que já tocou nesta fase
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* segue sem memória */ } };
let mudo = ler('stop-mudo') === true;

// ---------- conexão ----------
const assistir = new URLSearchParams(location.search).get('sala'); // TV de uma sala aberta pelo celular
function abrir(nova = false) {
  if (assistir) {
    socket.emit('tv:assistir', { codigo: assistir, senha: $('#tv-senha').value }, (r) => {
      $('#tv-form').hidden = !r.precisaSenha;
      $('#bt-comecar').hidden = !!r.precisaSenha;
      if (r.precisaSenha) $('#tv-senha').focus();
      if (r.erro) { $('#capa p').textContent = r.erro; $('#capa').hidden = false; return; }
      enderecos = r.enderecos; buscarQR();
    });
    return;
  }
  socket.emit('tv:abrir', { ...ler('stop-tv'), nova }, async (r) => {
    if (r.erro) { $('#capa p').textContent = r.erro; $('#capa').hidden = false; return; }
    guardar('stop-tv', { codigo: r.codigo, segredo: r.segredo });
    enderecos = r.enderecos;
    indiceIP = Math.min(indiceIP, enderecos.length - 1);
    buscarQR();
  });
}
function buscarQR() {
  const base = enderecos[indiceIP];
  if (!base) qr = null;
  else {
    const { modules: m } = create(`${base}/jogar?sala=${assistir || ler('stop-tv').codigo}${e?.sala.convite ? `#c=${e.sala.convite}` : ''}`, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) d += `M${x + 1} ${y + 1}h1v1h-1z`;
    qr = { base, svg: `<svg viewBox="0 0 ${m.size + 2} ${m.size + 2}" shape-rendering="crispEdges" role="img" aria-label="QR Code"><path fill="#fff" d="M0 0h${m.size + 2}v${m.size + 2}H0z"/><path fill="#16224d" d="${d}"/></svg>` };
  }
  if (e) desenhar();
}
// O Wi-Fi pode conectar ou trocar de endereço com a sala já aberta.
setInterval(() => {
  if (!socket.connected || (e?.fase !== 'espera' && qr)) return;
  socket.emit('tv:enderecos', {}, (r) => {
    if (r.erro || r.enderecos.join() === enderecos.join()) return;
    enderecos = r.enderecos; indiceIP = 0; buscarQR();
  });
}, 4000);
socket.on('connect', () => { $('#conexao').hidden = true; abrir(); });
socket.on('disconnect', () => { $('#conexao').hidden = false; });
socket.on('encerrada', () => abrir());
socket.on('reacao', ({ id, i }) => {
  if (!e) return;
  const b = document.createElement('div');
  b.className = 'reacao';
  b.style.left = `${15 + Math.random() * 60}%`;
  b.innerHTML = `${avatar(quem(id), '6rem')}<span>${esc(REACOES[i])}</span>`;
  document.body.append(b);
  setTimeout(() => b.remove(), 2600);
});
socket.on('estado', (novo) => {
  const antes = e;
  e = novo;
  const agora = performance.now();
  fim = e.restante === null ? null : agora + e.restante;
  fimVoto = e.conferencia?.votacao ? agora + e.conferencia.votacao.restante : null;
  if (antes?.fase !== e.fase || antes?.rodada !== e.rodada) marcou = {};
  sonorizar(antes);
  desenhar();
});

function sonorizar(a) {
  if (!a || a.codigo !== e.codigo) return;
  if (e.jogadores.length > a.jogadores.length) som.entrou();
  if (a.fase !== e.fase) {
    if (e.fase === 'dedos') { som.clique(); falar('Adedonha!'); }
    if (e.fase === 'stop') { som.stop(); falar(e.stop.quem ? 'Stop!' : 'Acabou o tempo!'); }
    if (e.fase === 'escrita') som.ja();
    if (e.fase === 'placar') som.salva();
    if (e.fase === 'final') som.vitoria();
  }
  if (e.fase === 'escrita' && a.fase === 'escrita') {
    const soma = (x) => x.jogadores.reduce((s, j) => s + j.preenchidos, 0);
    if (soma(e) > soma(a)) som.lapis();
  }
  const c = e.conferencia; const ca = a.conferencia;
  if (c && c.indice !== ca?.indice) som.virar();
  if (c?.votacao && !ca?.votacao) som.conta();
  if (c?.resultado && !ca?.resultado) (c.resultado.anulou ? som.anulada : som.salva)();
}

// ---------- telas ----------
const quem = (id) => e.jogadores.find((j) => j.id === id) || { nome: '?', cor: 0, avatar: 0 };
const circulada = (l) => `<div class="circulada">${l}<svg viewBox="0 0 300 260" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" d="M210 22C120-8 14 40 12 132c-2 88 92 118 168 108 78-10 116-62 108-124C280 48 196 8 96 26"/></svg></div>`;

function desenhar() {
  $('#bt-voltar').hidden = !!local;
  $('#bt-criar').hidden = !!local || (e.fase !== 'espera' && e.fase !== 'final');
  $('#bt-nova').hidden = !!assistir || e.fase !== 'espera' && e.fase !== 'final';
  $('#rodada').textContent = e.rodada ? `Rodada ${e.rodada} de ${e.config.rodadas}` : '';
  pintar($('#sala'), e.fase === 'espera' || !qr ? '' : `Entre em ${esc(qr.base.replace(/^https?:\/\//, ''))}/jogar · sala <b>${e.codigo}</b>`);
  TELAS[e.fase]();
  quadro();
}

const TELAS = {
  espera() {
    const c = e.config;
    const vagas = Math.max(0, (e.jogadores.length > 5 ? 10 : 5) - e.jogadores.length);
    const regras = [`${c.rodadas} rodadas`, c.tempo ? `${minutos(c.tempo * 1000)} por rodada` : 'sem limite de tempo', c.sorteio === 'dedos' ? 'letra na adedonha' : 'letra na roleta', c.tempoStop ? `${c.tempoStop} s depois do STOP` : 'STOP trava na hora'];
    pintar(tela, `<div class="espera">
      <div class="cartao"><h2>${qr ? 'Aponte a câmera' : 'Conecte a TV ao Wi-Fi'}</h2><div class="qr">${qr?.svg || ''}</div>
        <p>${qr ? `${qr.base.startsWith('https') ? 'Ou acesse' : 'Celular no mesmo Wi-Fi, ou acesse'}<br>${esc(qr.base.replace(/^https?:\/\//, ''))}/jogar` : 'O QR Code aparece aqui assim que a rede voltar.'}</p><div class="cod">${e.codigo}</div>
        ${enderecos.length > 1 ? `<button id="bt-ip">Celular não abre? Trocar endereço (${indiceIP + 1}/${enderecos.length})</button>` : ''}</div>
      <div class="lado"><h1 class="fundo">${e.sala.nome ? esc(e.sala.nome) : e.jogadores.length ? 'Quem está na roda' : 'Esperando a turma…'}</h1>
        <div class="turma">${e.jogadores.map((j) => `<div class="${j.conectado ? '' : 'fora'}" data-j="${j.id}">${avatar(j, '8rem')}<b>${esc(j.nome)}</b><small>${j.anfitriao ? 'anfitrião' : e.config.distancia ? (j.pronto ? 'pronto!' : 'se arrumando…') : ''}</small></div>`).join('')}${'<div><div class="vaga"></div></div>'.repeat(vagas)}</div>
        <div class="regras"><p class="cats">${e.categorias.map((x) => `<span>${esc(x.nome)}</span>`).join('') || 'Nenhuma categoria escolhida'}</p>
        <p class="dica">${regras.join(', ')}. ${e.jogadores.length ? 'O anfitrião começa pelo celular.' : 'O primeiro a entrar comanda a partida.'}</p></div></div></div>`);
  },
  dedos() {
    pintar(tela, `<div class="centro"><h1 class="fundo">Quantos dedos?</h1><div class="roda">${e.jogadores.filter((j) => j.participa).map((j) => `<div class="jog ${j.conectado ? '' : 'fora'}"><div class="caixa">${avatar(j, '9rem')}</div><span class="nome">${esc(j.nome)}</span>${j.escolheu ? '<span class="marca">pronto!</span>' : 'escolhendo…'}</div>`).join('')}</div><div class="soma" id="conta"></div></div>`);
  },
  sorteio() { /* desenhado quadro a quadro */ },
  preparar() { pintar(tela, `<div class="centro">${circulada(e.letra)}<div class="preparar" id="conta"></div></div>`); },
  escrita() {
    const n = e.categorias.length;
    if (pintar(tela, `<div class="escrita"><div class="esq">${circulada(e.letra)}<div class="tempo" id="conta"></div></div><div class="progresso">${e.jogadores.filter((j) => j.participa).map((j) => `<div class="${j.conectado ? '' : 'fora'}">${avatar(j, '4.6rem')}<span class="nome">${esc(j.nome)}</span><div class="barra"><i data-b="${j.id}"></i></div><span data-n="${j.id}"></span></div>`).join('')}</div></div>`)) void tela.offsetWidth;
    for (const j of e.jogadores) {
      const b = $(`[data-b="${j.id}"]`);
      if (b) { b.style.width = `${(j.preenchidos / n) * 100}%`; $(`[data-n="${j.id}"]`).textContent = `${j.preenchidos} de ${n}`; }
    }
  },
  stop() {
    const j = e.stop.quem && quem(e.stop.quem);
    pintar(tela, `<div class="stop ${j ? '' : 'tempo-fim'}"><div class="grito">${j ? 'STOP!' : 'Tempo!'}</div><p>${j ? `${avatar(j, '9rem')} ${esc(j.nome)} parou a rodada` : 'Canetas para cima'}</p></div>`);
  },
  conferencia() {
    const c = e.conferencia; const v = c.votacao; const r = c.resultado;
    let baixo = `<p class="rodinha">Discorda de alguma? Toque em Contestar no celular. Prontos: ${c.prontos.length} de ${c.respostas.length}. <span id="conta"></span></p>`;
    if (v) {
      const votos = Object.values(v.votos); const sim = votos.filter(Boolean).length;
      baixo = `<div class="votos"><span>${v.modo === 'dono' ? `${esc(quem(v.autor).nome)} contestou. ${esc(quem(v.alvo).nome)}, você aceita?` : `${esc(quem(v.autor).nome)} contestou ${esc(quem(v.alvo).nome)}. Vale ou não vale?`}</span><b>${v.modo === 'dono' ? '' : `Vale: ${votos.length - sim} · Anula: ${sim} · `}<span id="voto"></span></b></div>`;
    } else if (r) baixo = `<div class="votos fim ${r.anulou ? 'anulou' : ''}"><span>${r.anulou ? 'Anulada! Não valeu.' : 'Valeu! A resposta fica.'}</span></div>`;
    pintar(tela, `<div class="conf"><div class="cab"><span class="l">${e.letra}</span><h1>${esc(c.nome)}</h1><span>${c.indice + 1} de ${c.total}</span></div>
      <ul class="${c.respostas.length <= 4 ? 'pouca' : c.respostas.length > 8 ? 'cheia' : ''}">${c.respostas.map((x) => `<li class="p${x.pontos} ${x.situacao} ${v?.alvo === x.id || r?.alvo === x.id ? 'alvo' : ''}">${avatar(quem(x.id), '5rem')}<div style="min-width:0"><span class="nome">${esc(quem(x.id).nome)}</span><span class="palavra">${esc(x.texto) || '—'}</span></div><div class="pts">${x.pontos}<small>${x.situacao === 'sozinha' ? 'só essa valeu' : SITUACOES[x.situacao]}</small></div></li>`).join('')}</ul>${baixo}</div>`);
  },
  placar() {
    const l = e.placar.linhas;
    const nova = pintar(tela, `<h1 class="fundo">Placar</h1><div class="placar">${l.map((x) => `<div class="p ${x.posicao === 1 ? 'um' : ''}" data-p="${x.id}"><span class="pos">${x.posicao}º</span>${avatar(quem(x.id), '3.6rem')}<span class="nome">${esc(quem(x.id).nome)}</span><span class="g">+${x.ganho}</span><span class="t">${quem(x.id).pontos}</span></div>`).join('')}</div>`);
    const por = (campo) => l.forEach((x, i) => { const el = $(`[data-p="${x.id}"]`); if (el) el.style.transform = `translateY(${(campo ? x.ordemAntes : i) * 4.8}rem)`; });
    if (nova && !marcou.placar) { marcou.placar = true; por(true); setTimeout(() => { por(false); som.ponto(); }, 1100); } else if (nova) por(false);
  },
  final() {
    const l = e.placar.linhas;
    const tres = l.slice(0, 3);
    const ordem = [tres[1], tres[0], tres[2]].filter(Boolean);
    pintar(tela, `<div class="podio">${ordem.map((x) => `<div class="l${Math.min(x.posicao, 3)}">${avatar(quem(x.id), x.posicao === 1 ? '9rem' : '7rem')}<span class="nome" style="max-width:100%">${esc(quem(x.id).nome)}</span><span class="pontos">${quem(x.id).pontos} pontos</span><div class="bloco">${x.posicao}º</div></div>`).join('')}</div>
      ${l.length > 3 ? `<p class="resto">${l.slice(3).map((x) => `${x.posicao}º ${esc(quem(x.id).nome)} (${quem(x.id).pontos})`).join(' · ')}</p>` : ''}
      <div class="premios">${(e.placar.premios || []).map((p) => `<div><b>${p.titulo}</b>${p.ids.slice(0, 3).map((id) => esc(quem(id).nome)).join(', ')}${p.ids.length > 3 ? ` e mais ${p.ids.length - 3}` : ''}<br>${p.texto}</div>`).join('')}</div>`);
  },
};

// ---------- animações com relógio ----------
function sorteio(passado) {
  const s = e.sorteio;
  const { dedos, vistas, somou, passo, atual, acabou } = momento(s, passado);
  if (vistas > (marcou.maos || 0)) { marcou.maos = vistas; som.mao(vistas); }
  if (passo > (marcou.passo || 0)) { marcou.passo = passo; som.passo(passo); }
  if (acabou && !marcou.letra) { marcou.letra = true; som.letra(); falar(`Letra ${s.letras[atual]}`); }
  if (acabou) return pintar(tela, `<div class="centro">${circulada(s.letras[atual])}</div>`);
  const chaveTela = `${vistas}-${somou}`;
  if (marcou.tela !== chaveTela) {
    marcou.tela = chaveTela;
    pintar(tela, `<div class="centro">${dedos ? `<div class="roda">${s.maos.map((m, i) => `<div class="jog ${i === vistas - 1 && !somou ? 'nova' : ''}"><div class="caixa">${i < vistas ? maos(m.dedos) : avatar(quem(m.id), '9rem')}</div><span class="nome">${esc(quem(m.id).nome)}</span><em>${i < vistas ? m.dedos : '?'}</em></div>`).join('')}</div>` : '<h1 class="fundo">Rodando a roleta…</h1>'}
      <div class="soma">${!dedos || !somou ? '' : s.passos ? `Deu ${s.passos}! <span id="num"></span>` : 'Todo mundo pôs zero! De novo.'}</div>
      <div class="alfabeto fundo">${s.letras.map((l) => `<span>${l}</span>`).join('')}</div></div>`);
  }
  tela.querySelectorAll('.alfabeto span').forEach((el, i) => el.classList.toggle('aqui', i === atual));
}

function quadro() {
  if (!e) return;
  const agora = performance.now();
  const falta = fim === null ? null : Math.max(0, fim - agora);
  if (e.fase === 'sorteio') sorteio(e.duracao - falta);
  const s = falta === null ? null : Math.ceil(falta / 1000);
  const conta = $('#conta');
  if (conta) {
    let texto = '';
    if (e.fase === 'dedos') texto = `${s}`;
    if (e.fase === 'preparar') texto = s > 3 ? '' : `${s}`;
    if (e.fase === 'escrita') texto = s === null ? 'Sem limite' : minutos(falta);
    if (e.fase === 'conferencia' && s !== null) texto = `Próxima em ${s} s.`;
    if (conta.textContent !== texto) {
      conta.textContent = texto;
      if (e.fase === 'preparar' && texto) som.conta();
      if (e.fase === 'escrita' && s !== null && s <= 10 && s > 0) som.final();
    }
    if (e.fase === 'escrita') conta.classList.toggle('acaba', s !== null && s <= 10);
  }
  const voto = $('#voto');
  if (voto && fimVoto) voto.textContent = `${Math.max(0, Math.ceil((fimVoto - agora) / 1000))} s`;
}
(function girar() { quadro(); requestAnimationFrame(girar); })();

// ---------- botões e controle remoto ----------
function mostrarSom() { $('#bt-som').textContent = mudo ? 'Som desligado' : 'Som ligado'; definirMudo(mudo); }
mostrarSom();
$('#bt-som').onclick = () => { mudo = !mudo; guardar('stop-mudo', mudo); mostrarSom(); };
$('#bt-comecar').onclick = () => {
  ligarSom(); som.entrou(); $('#capa').hidden = true;
  if (!local) document.documentElement.requestFullscreen?.().catch(() => {});
};
$('#tv-form').onsubmit = (ev) => { ev.preventDefault(); abrir(); };
/** Com gente na sala, o botão pede um segundo toque antes de agir. */
function comCerteza(b, aviso, fazer) {
  const texto = b.textContent;
  let certeza = null;
  const soltar = () => { clearTimeout(certeza); certeza = null; b.textContent = texto; };
  b.onclick = () => {
    if (e?.jogadores.length && !certeza) { b.textContent = aviso; certeza = setTimeout(soltar, 4000); return; }
    soltar();
    fazer();
  };
}
comCerteza($('#bt-nova'), 'Todos saem. Confirmar?', () => abrir(true));
comCerteza($('#bt-voltar'), 'Sair da TV? Confirmar', () => { location.href = '/'; });
comCerteza($('#bt-criar'), 'Sair da TV? Confirmar', () => { location.href = '/?criar=1'; });
// No app da TV não há página inicial: o jogo roda aqui dentro e sair encerraria a sala.
// versão do jogo na capa: só no site, nunca na rede local nem no app de TV
if (/\.onrender\.com$/.test(location.hostname) && !/; wv\)/.test(navigator.userAgent)) {
  $('#capa').insertAdjacentHTML('beforeend', '<versao-tito jogo="stop-enos"></versao-tito>');
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://enosgomes.github.io/tito-games/js/versao.js' }));
}
$('#capa-nav').hidden = !!local;
$('#capa-nav').onclick = (ev) => { const ir = ev.target.dataset.ir; if (ir) location.href = ir; };
tela.addEventListener('click', (ev) => {
  if (ev.target.id !== 'bt-ip') return;
  indiceIP = (indiceIP + 1) % enderecos.length;
  buscarQR();
  setTimeout(() => $('#bt-ip')?.focus(), 200);
});
$('#bt-comecar').focus();

// Setas do controle: vai para o botão visível mais próximo na direção apertada.
const DIRECOES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' || ev.key === 'GoBack') { document.activeElement?.blur(); return; }
  const d = DIRECOES[ev.key];
  if (!d) return;
  ev.preventDefault();
  const raiz = $('#capa').hidden ? document : $('#capa');
  const botoes = [...raiz.querySelectorAll('button')].filter((b) => b.offsetParent);
  const centro = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const foco = botoes.includes(document.activeElement) ? document.activeElement : null;
  if (!foco) { botoes[0]?.focus(); return; }
  const [x, y] = centro(foco);
  const melhor = botoes.filter((b) => b !== foco).map((b) => {
    const [bx, by] = centro(b);
    const frente = (bx - x) * d[0] + (by - y) * d[1];
    const lado = Math.abs((bx - x) * d[1]) + Math.abs((by - y) * d[0]);
    return { b, frente, nota: frente + lado * 2 };
  }).filter((o) => o.frente > 5).sort((a, b) => a.nota - b.nota)[0];
  melhor?.b.focus();
});
