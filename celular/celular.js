import { $, esc, pintar, SITUACOES, minutos } from '/comum/util.js';
import { conectar, enderecoWS } from '/comum/conexao.js';
import { avatar, maos, CORES, NOMES_AVATARES } from '/comum/desenhos.js';
import { GRUPOS, MIN_CATEGORIAS } from '/regras/categorias.js';
import { OPCOES } from '/regras/opcoes.js';
import { REACOES } from '/regras/reacoes.js';
import { momento } from '/comum/sorteio.js';
import { som, ligarSom, definirMudo } from '/comum/sons.js';
import { comecaCom } from '/regras/texto.js';

const socket = conectar({ url: enderecoWS() });
const topo = $('#topo'); const tela = $('#tela'); const pe = $('#pe');
let e = null; // último estado recebido
let fim = null; // quando a fase acaba, no relógio deste celular
let montada = ''; // qual tela está montada agora
let entrando = false;
let juntando = null; // ids marcados para juntar, ou null

// ---------- memória do celular ----------
const guardar = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem memória, segue */ } };
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let salaDaUrl = (new URLSearchParams(location.search).get('sala') || '').toUpperCase().slice(0, 4);
let vaga = ler('stop-vaga'); // { sala, segredo }
const perfil = { nome: '', cor: Math.floor(Math.random() * 10), avatar: Math.floor(Math.random() * 10), ...ler('stop-perfil') };

// ---------- conversa com o servidor ----------
const pedir = (evento, dados = {}) => new Promise((ok) => socket.emit(evento, dados, (r) => { if (r?.erro) avisar(r.erro); ok(r || {}); }));
let sumir;
function avisar(texto) {
  $('#aviso').textContent = texto;
  $('#aviso').classList.add('ver');
  clearTimeout(sumir);
  sumir = setTimeout(() => $('#aviso').classList.remove('ver'), 2600);
}
const vibrar = (p) => { try { navigator.vibrate?.(p); } catch { /* sem vibração */ } };

socket.on('connect', async () => {
  $('#conexao').hidden = true;
  if (vaga && (!salaDaUrl || salaDaUrl === vaga.sala || e)) {
    const r = await new Promise((ok) => socket.emit('voltar', vaga, ok));
    if (!r.erro) { enviarRascunho(true); return; } // manda o que foi escrito enquanto estava sem sinal
    if (!socket.connected) return;
    esquecer();
    if (!salaDaUrl || e === null) avisar(r.erro);
    salaDaUrl = '';
  }
  if (!e) mostrarEntrada();
});
socket.on('disconnect', () => { $('#conexao').hidden = false; });
socket.on('estado', receber);
socket.on('removido', () => { if (e) { esquecer(); mostrarEntrada(); avisar('Você saiu da sala.'); } });
socket.on('encerrada', () => { esquecer(); mostrarEntrada(); avisar('A sala foi encerrada.'); });
function esquecer() { salaDaUrl = ''; modo = ''; vaga = null; e = null; montada = ''; guardar('stop-vaga', null); }

// ---------- entrada ----------
let modo = ''; // '' na página inicial, depois 'criar' ou 'entrar'
function mostrarInicio() {
  montada = 'inicio';
  topo.hidden = true; pe.hidden = true;
  tela.className = 'limpa meio';
  tela._html = null;
  tela.innerHTML = `<div class="logo">STOP!</div><p style="font-size:22px">A adedonha de papel e caneta,<br>cada um no seu celular.</p>
    <div class="turminha">${[0, 5, 4, 9].map((a, i) => avatar({ avatar: a, cor: [3, 1, 7, 5][i] }, '58px')).join('')}</div>
    <button class="bt azul cheio" style="flex:none" data-modo="criar">Criar sala e chamar a turma</button>
    <button class="bt cheio" style="flex:none" data-modo="entrar">Tenho um código</button>
    <p class="apoio">Todo mundo na mesma sala?<br><a href="/tv">Abra o jogo na TV ou no computador</a></p>`;
}
function mostrarEntrada() {
  if (!modo && !salaDaUrl && location.pathname === '/') return mostrarInicio();
  montada = 'entrada';
  topo.hidden = true;
  tela.className = 'limpa';
  tela._html = null;
  tela.innerHTML = `
    <div style="text-align:center;margin:14px 0 22px"><div class="logo">STOP!</div>${salaDaUrl ? `<p style="font-size:22px;margin-top:10px">Você vai entrar na sala <b>${esc(salaDaUrl)}</b></p>` : ''}</div>
    <form id="entrar">
      <label class="campo" ${salaDaUrl || modo === 'criar' ? 'hidden' : ''}><span>Código da sala</span>
        <input id="sala" class="codigo" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(salaDaUrl)}"></label>
      <label class="campo"><span>Seu nome</span>
        <input id="nome" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" value="${esc(perfil.nome)}"></label>
      <p style="margin-bottom:6px">Sua figura</p><div class="grade5" id="avs"></div>
      <p style="margin-bottom:6px">Sua cor</p><div class="grade5" id="cores"></div>
    </form>`;
  const escolhas = () => {
    $('#avs').innerHTML = NOMES_AVATARES.map((n, i) => `<button type="button" data-av="${i}" aria-label="${n}" aria-pressed="${perfil.avatar === i}">${avatar({ avatar: i, cor: perfil.cor }, '44px')}</button>`).join('');
    $('#cores').innerHTML = CORES.map((c, i) => `<button type="button" data-cor="${i}" aria-label="Cor ${i + 1}" aria-pressed="${perfil.cor === i}"><span class="pingo" style="background:${c}"></span></button>`).join('');
  };
  escolhas();
  $('#entrar').onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.av) perfil.avatar = +b.dataset.av;
    if (b.dataset.cor) perfil.cor = +b.dataset.cor;
    escolhas();
  };
  $('#entrar').onsubmit = (ev) => { ev.preventDefault(); entrar(); };
  pe.hidden = false;
  pintar(pe, `${modo ? '<button class="bt" data-modo="">Voltar</button>' : ''}<button class="bt azul cheio" data-a="entrar">${modo === 'criar' ? 'Criar sala' : 'Entrar no jogo'}</button>`);
}
async function entrar() {
  if (entrando) return;
  entrando = true;
  perfil.nome = $('#nome').value.trim();
  let sala = $('#sala').value.trim().toUpperCase();
  const r = await pedir(modo === 'criar' ? 'criar' : 'entrar', { sala, ...perfil });
  entrando = false;
  if (r.erro) {
    // Link de sala que já acabou: mostra o campo para digitar outro código.
    if (salaDaUrl && r.erro.startsWith('Sala não')) { salaDaUrl = ''; modo = 'entrar'; mostrarEntrada(); }
    return;
  }
  sala = r.sala || sala;
  // Recarregar a página ou copiar o endereço continua levando para esta sala.
  try { history.replaceState(null, '', `/jogar?sala=${sala}`); } catch { /* segue */ }
  vaga = { sala, segredo: r.segredo };
  guardar('stop-vaga', vaga);
  guardar('stop-perfil', perfil);
}

// ---------- estado ----------
const eu = () => e.jogadores.find((j) => j.id === e.eu);
const quem = (id) => e.jogadores.find((j) => j.id === id);
const mando = () => eu()?.anfitriao;
const longe = () => e?.config.distancia; // cada um na sua casa: o celular mostra e toca o que seria da TV

// ---------- som, reações e tela acesa ----------
let mudo = ler('stop-mudo') === true;
let marcou = {}; // o que já tocou nesta fase
definirMudo(mudo);
document.addEventListener('pointerdown', () => { if (longe() || modo) ligarSom(); });
function sonorizar(a) {
  if (!a) return;
  if (e.jogadores.length > a.jogadores.length) som.entrou();
  if (a.fase !== e.fase) {
    if (e.fase === 'dedos') som.clique();
    if (e.fase === 'stop') som.stop();
    if (e.fase === 'escrita') som.ja();
    if (e.fase === 'placar') som.salva();
    if (e.fase === 'final') som.vitoria();
  }
  const c = e.conferencia; const ca = a.conferencia;
  if (c?.votacao && !ca?.votacao) som.conta();
  if (c?.resultado && !ca?.resultado) (c.resultado.anulou ? som.anulada : som.salva)();
}
socket.on('reacao', ({ id, i }) => {
  if (!e || e.fase === 'escrita') return; // não atrapalha quem está escrevendo
  const b = document.createElement('div');
  b.className = 'reacao';
  b.style.left = `${8 + Math.random() * 40}%`;
  b.innerHTML = `${quem(id) ? avatar(quem(id), '34px') : ''}<span>${esc(REACOES[i])}</span>`;
  document.body.append(b);
  setTimeout(() => b.remove(), 2600);
});
const reacoes = () => (longe() ? `<div class="reacoes" role="group" aria-label="Reações">${REACOES.map((t, i) => `<button data-reagir="${i}">${t}</button>`).join('')}</div>` : '');
let trava = null;
async function manterAcesa() {
  try { if (!trava && !document.hidden) { trava = await navigator.wakeLock?.request('screen'); trava?.addEventListener('release', () => { trava = null; }); } } catch { trava = null; }
}
const linkDaSala = () => `${location.origin}/jogar?sala=${e.codigo}`;
async function convidar() {
  const texto = `Bora jogar Stop? Entra na sala ${e.codigo}:`;
  if (navigator.share) { try { await navigator.share({ title: 'Stop!', text: texto, url: linkDaSala() }); } catch { /* desistiu */ } return; }
  try { await navigator.clipboard.writeText(`${texto} ${linkDaSala()}`); avisar('Convite copiado! Cole na conversa.'); } catch { window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${linkDaSala()}`)}`, '_blank', 'noopener'); }
}
const convite = () => (longe() ? `<div class="convite"><p>Código da sala</p><strong>${e.codigo}</strong><button class="bt verde" data-a="convidar">Convidar a turma</button><p class="apoio">Quer ver em uma TV? Abra <b>${esc(location.host)}/tv?sala=${e.codigo}</b></p></div>` : '');
const alto = () => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>${mudo ? '<path d="m17 9 5 6m0-6-5 6"/>' : '<path d="M17 8.5q3 3.5 0 7M19.5 6q5 6 0 12"/>'}</svg>`;

let dedo = false; let pendente = false;
document.addEventListener('pointerdown', () => { dedo = true; });
for (const fim of ['pointerup', 'pointercancel']) document.addEventListener(fim, () => setTimeout(() => { dedo = false; if (pendente) { pendente = false; desenhar(); } }, 60));

function receber(novo) {
  const antes = e;
  e = novo;
  fim = e.restante === null ? null : performance.now() + e.restante;
  if (longe()) sonorizar(antes);
  if (antes?.fase !== e.fase) {
    marcou = {};
    manterAcesa();
    if (e.fase === 'escrita') vibrar(120);
    if (e.fase === 'stop') { vibrar([200, 80, 200]); enviarRascunho(true); }
    document.activeElement?.blur?.();
  }
  if (e.fase === 'stop' && !e.stop.escrevendo && antes?.stop?.escrevendo) enviarRascunho(true);
  if (e.fase !== 'conferencia' || antes?.conferencia?.indice !== e.conferencia?.indice) juntando = null;
  // Com o dedo na tela, espera soltar: redesenhar agora trocaria o botão no meio do toque.
  if (dedo && antes?.fase === e.fase) pendente = true; else { pendente = false; desenhar(); }
}

function montar(nome, classe, html) {
  if (montada !== nome) {
    montada = nome;
    tela.className = classe;
    tela._html = null;
    tela.scrollTop = 0;
  }
  return html === undefined ? false : pintar(tela, html);
}
function rodape(html) { pe.hidden = !html; pintar(pe, html || ''); }

function desenhar() {
  if (!e) return;
  const j = eu();
  topo.hidden = false;
  const jogando = ['escrita', 'stop', 'preparar'].includes(e.fase);
  const participa = j.participa;
  pintar(topo, jogando && participa
    ? `<span class="letra">${e.letra}</span><span class="quem" id="ritmo">Rodada ${e.rodada} de ${e.config.rodadas}</span><span class="tempo" id="tempo"></span>`
    : `${avatar(j, '40px')}<span class="quem">${esc(j.nome)}</span>${longe() ? `<button class="sair" data-a="som" aria-label="${mudo ? 'Ligar som' : 'Desligar som'}">${alto()}</button>` : ''}${e.fase === 'espera' ? '<button class="sair" data-a="sair">Sair</button>' : `<span>${j.pontos} pontos</span>`}`);
  if (!participa && !['placar', 'final', 'espera'].includes(e.fase)) {
    montar('fora', 'limpa meio', `<h1>Quase lá!</h1><p>Você entra na próxima rodada.${longe() ? '' : '<br>Acompanhe na TV.'}</p>${longe() ? ranking() : ''}`);
    return rodape(mando() && e.fase === 'escrita' && !e.config.tempo ? encerrar : '');
  }
  FASES[e.fase]();
  relogio();
}
const encerrar = '<button class="bt" data-a="encerrarEscrita">Encerrar rodada</button>';

const FASES = {
  espera() {
    if (!mando()) {
      montar('espera', 'limpa', `${convite()}<h1>Você está na sala!</h1><p class="apoio" style="margin:8px 0 4px">${esc(e.jogadores.find((x) => x.anfitriao)?.nome)} vai começar a partida.</p>
        <h2>Jogadores</h2>${gente()}<h2>Categorias (${e.categorias.length})</h2><p>${e.categorias.map((c) => esc(c.nome)).join(', ') || 'Nenhuma ainda'}</p>`);
      return rodape(reacoes());
    }
    if (montada !== 'anfitriao') {
      montar('anfitriao', 'limpa');
      tela.innerHTML = `<h1>Você é o anfitrião</h1><p class="apoio" style="margin:6px 0 14px">Escolha como vai ser o Stop de hoje.</p>
        <div id="c-convite"></div><div id="c-gente"></div><div id="c-cats"></div>
        <form class="nova" id="c-nova"><input maxlength="24" placeholder="Criar categoria" aria-label="Criar categoria" autocomplete="off" enterkeyhint="done"><button class="bt">Criar</button></form>
        <div id="c-ops"></div>`;
      $('#c-nova').onsubmit = async (ev) => {
        ev.preventDefault();
        const campo = $('#c-nova input');
        const r = await pedir('configurar', { criar: campo.value });
        if (!r.erro) campo.value = '';
      };
    }
    pintar($('#c-convite'), convite());
    pintar($('#c-gente'), `<h2>Jogadores</h2>${gente(true)}`);
    const ligada = (id) => e.config.categorias.includes(id);
    const chip = (c) => `<button class="chip" data-cat="${c.id}" aria-pressed="${ligada(c.id)}">${esc(c.nome)}</button>`;
    pintar($('#c-cats'), `<h2>Categorias: ${e.categorias.length} ligadas</h2><p class="apoio">Toque para ligar ou desligar.</p>
      <div class="atalhos"><button data-preset="classico">Só as clássicas</button><button data-preset="sortear">Sortear 8</button><button data-preset="nenhuma">Desligar todas</button></div>
      ${GRUPOS.map((g) => `<h2>${g.nome}</h2><div class="chips">${g.categorias.map(chip).join('')}</div>`).join('')}
      ${e.config.proprias.length ? `<h2>Criadas por você</h2><div class="chips">${e.config.proprias.map((c) => `${chip(c)}<button class="chip" data-apagar="${c.id}" aria-label="Apagar ${esc(c.nome)}">✗</button>`).join('')}</div>` : ''}`);
    pintar($('#c-ops'), `<h2>Regras</h2>${OPCOES.map((o) => `<div class="opcao"><span>${o.nome}</span><div class="seg">${o.valores.map(([v, n], i) => `<button data-op="${o.id}" data-i="${i}" aria-pressed="${e.config[o.id] === v}">${n}</button>`).join('')}</div></div>`).join('')}`);
    const falta = e.categorias.length < MIN_CATEGORIAS;
    rodape(`<button class="bt azul cheio" data-a="comecar" ${falta ? 'disabled' : ''}>${falta ? `Escolha pelo menos ${MIN_CATEGORIAS} categorias` : e.jogadores.length < 2 ? 'Treinar sozinho' : 'Começar partida'}</button>`);
  },

  dedos() {
    montar('dedos', 'limpa meio', `<h1>Adedonha!</h1><p>Quantos dedos você vai pôr?</p>
      <div class="dedos">${Array.from({ length: 11 }, (_, n) => `<button data-dedos="${n}" aria-pressed="${e.meusDedos === n}">${n}</button>`).join('')}</div>
      <p class="apoio">${e.meusDedos === null ? 'Tem 8 segundos.' : `Pronto! ${e.jogadores.filter((x) => x.participa && x.escolheu).length} de ${e.jogadores.filter((x) => x.participa).length} já escolheram.`}</p>`);
    rodape('');
  },

  sorteio() {
    if (e.sorteio) { rodape(''); return; } // desenhado quadro a quadro em sortear()
    montar('sorteio', 'limpa meio', `<h1>Olhe para a TV!</h1>${e.config.sorteio === 'dedos' ? `<div class="maos">${maos(e.meusDedos ?? 0)}</div><p>Você pôs ${e.meusDedos ?? 0}</p>` : '<p>A letra está sendo sorteada.</p>'}`);
    rodape('');
  },

  preparar() {
    montar('preparar', 'limpa meio', `<p style="font-size:26px">A letra é</p><div class="letrona">${e.letra}</div><p>Prepare os dedos!</p>`);
    rodape('');
  },

  escrita() {
    if (montada !== `escrita${e.rodada}`) {
      montar(`escrita${e.rodada}`, '');
      tela.innerHTML = `<form class="linhas" autocomplete="off">${e.categorias.map((c, i) => `
        <div class="linha" data-linha="${c.id}"><label for="r${i}">${esc(c.nome)}</label>
        <input id="r${i}" name="${c.id}" maxlength="40" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="${i + 1 < e.categorias.length ? 'next' : 'done'}" value="${esc(e.minhasRespostas[c.id] || '')}"><span class="dica" aria-live="polite"></span></div>`).join('')}</form>`;
      const campos = [...tela.querySelectorAll('input')];
      tela.firstChild.onsubmit = (ev) => ev.preventDefault();
      tela.firstChild.oninput = () => { conferirCampos(); enviarRascunho(); };
      tela.firstChild.onkeydown = (ev) => {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        const i = campos.indexOf(ev.target);
        // Vai para o próximo campo que ainda falta; se não faltar nenhum, fecha o teclado.
        const falta = [...campos.slice(i + 1), ...campos.slice(0, i)].find((c) => !c.value.trim());
        if (falta) falta.focus(); else ev.target.blur();
      };
      campos[0]?.focus({ preventScroll: true });
    }
    rodape(`<button class="bt vermelho cheio" id="stop" data-a="stop"></button>${mando() && !e.config.tempo ? encerrar : ''}`);
    conferirCampos();
    if (longe()) {
      // Quem está mais perto do STOP, para dar aquela pressa.
      const lider = e.jogadores.filter((x) => x.id !== e.eu && x.participa).sort((a, b) => b.preenchidos - a.preenchidos)[0];
      if (lider?.preenchidos) $('#ritmo').textContent = `${lider.nome}: ${lider.preenchidos} de ${e.categorias.length}`;
    }
  },

  stop() {
    if (e.stop.escrevendo && e.stop.quem !== e.eu) {
      if (!montada.startsWith('escrita')) FASES.escrita();
      return rodape(`<button class="bt vermelho cheio" disabled>${esc(quem(e.stop.quem)?.nome)} gritou STOP! Termine a palavra.</button>`);
    }
    const meu = e.stop.quem === e.eu;
    montar('stop', 'limpa meio', `<div class="grito">${e.stop.quem ? 'STOP!' : 'Tempo!'}</div><p>${meu ? 'Você parou a rodada!' : e.stop.quem ? `${esc(quem(e.stop.quem)?.nome)} apertou primeiro.` : 'Acabou o tempo da rodada.'}</p>`);
    rodape('');
  },

  conferencia() {
    const c = e.conferencia;
    const v = c.votacao;
    const minha = (r) => r.id === e.eu;
    const boa = (r) => ['repetida', 'unica', 'sozinha'].includes(r.situacao);
    let voto = '';
    if (v) {
      const r = c.respostas.find((x) => x.id === v.alvo);
      const jaVotei = e.eu in v.votos;
      const texto = v.modo === 'dono' && v.possoVotar ? `${esc(quem(v.autor)?.nome)} contestou sua resposta. Você aceita?` : `${esc(quem(v.autor)?.nome)} contestou ${esc(quem(v.alvo)?.nome)}:`;
      voto = `<div class="voto"><p>${texto}</p><p class="palavra">${esc(r?.texto)}</p>${v.possoVotar
        ? `<div><button class="bt verde" data-voto="0">${v.modo === 'dono' ? 'Não, vale!' : 'Vale'}</button><button class="bt vermelho" data-voto="1">${v.modo === 'dono' ? 'Aceito, anula' : 'Anula'}</button></div>${jaVotei ? `<p class="apoio" style="margin-top:8px">Seu voto: ${v.votos[e.eu] ? 'anula' : 'vale'}. Dá para trocar.</p>` : ''}${v.modo === 'todos' && longe() ? `<p class="apoio">Vale: ${Object.values(v.votos).filter((x) => !x).length} · Anula: ${Object.values(v.votos).filter(Boolean).length}</p>` : ''}`
        : `<p class="apoio">${v.alvo === e.eu ? 'Os outros estão votando.' : 'Quem decide é o dono da resposta.'}</p>`}</div>`;
    }
    const lista = [...c.respostas].sort((a, b) => minha(b) - minha(a));
    const podeJuntar = c.respostas.filter(boa).length > 1;
    const mesma = c.respostas.find(minha);
    montar(`conf${c.indice}`, 'limpa', `${voto}<h1>${esc(c.nome)}</h1><p class="apoio">Letra ${e.letra} · categoria ${c.indice + 1} de ${c.total}${c.prontos.length && !v ? ` · ${c.prontos.length} de ${c.respostas.length} prontos` : ''}</p>${c.resultado ? `<p><span class="marca">${c.resultado.anulou ? 'Anulada! Não valeu.' : 'Valeu! A resposta fica.'}</span></p>` : ''}
      <ul class="resp">${lista.map((r) => `<li class="${r.situacao}">
        ${juntando && boa(r) ? `<label><input type="checkbox" data-junta="${r.id}" ${juntando.includes(r.id) ? 'checked' : ''} aria-label="Juntar ${esc(r.texto)}"></label>` : avatar(quem(r.id), '38px')}
        <span class="meio"><span class="palavra">${esc(r.texto) || '—'}</span><small>${minha(r) ? 'Você' : esc(quem(r.id).nome)} · ${r.situacao === 'sozinha' && !minha(r) ? 'só essa valeu' : SITUACOES[r.situacao]}${r.julgada && boa(r) ? ' · mantida' : ''}</small></span>
        <span class="pts">${r.pontos}</span>
        ${!minha(r) && boa(r) && !r.julgada && !v && !juntando && mesma ? `<button class="bt" data-contesta="${r.id}">Contestar</button>` : ''}</li>`).join('')}</ul>
      ${mando() && !v ? `<div class="atalhos">${juntando
        ? '<button data-a="juntar">Marcar como iguais</button><button data-a="cancelarJuntar">Cancelar</button>'
        : `${podeJuntar ? '<button data-a="escolherJuntar">Juntar respostas iguais</button>' : ''}${c.juntou ? '<button data-a="separar">Separar de novo</button>' : ''}<button data-a="avancar">Pular espera</button>`}</div>` : ''}`);
    const pronto = c.prontos.includes(e.eu);
    rodape(v ? '' : `${reacoes()}<button class="bt verde cheio" data-a="pronto" ${pronto ? 'disabled' : ''}>${pronto ? 'Esperando os outros…' : 'Tudo certo'}</button>`);
  },

  placar() {
    const l = e.placar.linhas.find((x) => x.id === e.eu);
    if (longe()) {
      montar('placar', 'limpa', `<h1>Placar</h1><p class="apoio" style="margin-bottom:8px">Rodada ${e.rodada} de ${e.config.rodadas}</p>${ranking()}`);
      return rodape(`${reacoes()}${mando() ? `<button class="bt azul cheio" data-a="avancar">${e.rodada < e.config.rodadas ? 'Próxima rodada' : 'Ver o pódio'}</button>` : ''}`);
    }
    montar('placar', 'limpa meio', `<p style="font-size:24px">Você está em</p><div class="posicao">${l?.posicao ?? '–'}º</div><p style="font-size:24px"><span class="marca">+${l?.ganho ?? 0} nesta rodada</span></p><p>${eu().pontos} pontos no total</p>`);
    rodape(mando() ? `<button class="bt azul cheio" data-a="avancar">${e.rodada < e.config.rodadas ? 'Próxima rodada' : 'Ver o pódio'}</button>` : '');
  },

  final() {
    const l = e.placar.linhas.find((x) => x.id === e.eu);
    const meus = (e.placar.premios || []).filter((p) => p.ids.includes(e.eu));
    const botoes = mando() ? '<button class="bt azul cheio" data-a="comecar">Jogar de novo</button><button class="bt" data-a="voltarParaEspera">Mudar regras</button>' : '';
    if (longe()) {
      const campeoes = e.placar.linhas.filter((x) => x.posicao === 1).map((x) => quem(x.id)).filter(Boolean);
      montar('final', 'limpa', `<div class="campeao">${campeoes.map((x) => avatar(x, '96px')).join('')}<h1>${campeoes.some((x) => x.id === e.eu) ? 'Você ganhou!' : `${campeoes.map((x) => esc(x.nome)).join(' e ')} ${campeoes.length > 1 ? 'ganharam' : 'ganhou'}!`}</h1></div>${ranking()}
        ${(e.placar.premios || []).length ? `<h2>Prêmios</h2><ul class="premios">${e.placar.premios.map((p) => `<li><b>${p.titulo}</b>${p.ids.map((id) => esc(quem(id)?.nome)).join(', ')}: ${p.texto}</li>`).join('')}</ul>` : ''}`);
      return rodape(`${reacoes()}${botoes}`);
    }
    montar('final', 'limpa meio', `<p style="font-size:24px">${l?.posicao === 1 ? 'Você ganhou!' : 'Fim de jogo! Você ficou em'}</p><div class="posicao">${l?.posicao ?? '–'}º</div><p style="font-size:24px">${eu().pontos} pontos</p>${meus.map((p) => `<p><span class="marca">${p.titulo}</span><br>${p.texto}</p>`).join('')}`);
    rodape(botoes);
  },
};

function ranking() {
  const linhas = e.placar?.linhas || [...e.jogadores].sort((a, b) => b.pontos - a.pontos).map((j) => ({ id: j.id }));
  return `<ol class="ranking">${linhas.filter((l) => quem(l.id)).map((l) => `<li class="${l.id === e.eu ? 'eu' : ''}"><span class="pts">${l.posicao ? `${l.posicao}º` : ''}</span>${avatar(quem(l.id), '38px')}<b>${esc(quem(l.id).nome)}</b>${l.ganho !== undefined ? `<span class="ganho">+${l.ganho}</span>` : ''}<span class="pts">${quem(l.id).pontos}</span></li>`).join('')}</ol>`;
}

/** A adedonha no celular: mãos, soma e a letra correndo no alfabeto. */
function sortear(passado) {
  const s = e.sorteio;
  const m = momento(s, passado);
  if (m.vistas > (marcou.maos || 0)) { marcou.maos = m.vistas; som.mao(m.vistas); }
  if (m.passo > (marcou.passo || 0)) { marcou.passo = m.passo; som.passo(m.passo); }
  if (m.acabou && !marcou.letra) { marcou.letra = true; som.letra(); vibrar(80); }
  if (m.acabou) { montar('letra', 'limpa meio', `<p style="font-size:26px">A letra é</p><div class="letrona">${s.letras[m.atual]}</div>`); return; }
  montar('sorteio', 'limpa meio', `${m.dedos ? `<ul class="mesa ${s.maos.length > 6 ? 'cheia' : ''}">${s.maos.map((x, i) => `<li><div class="maos">${i < m.vistas ? maos(x.dedos) : avatar(quem(x.id) || { cor: 0, avatar: 0 }, '46px')}</div><span>${esc(quem(x.id)?.nome)}</span><strong>${i < m.vistas ? x.dedos : '?'}</strong></li>`).join('')}</ul>` : '<h1>Rodando a roleta…</h1>'}
    <h1>${!m.dedos || !m.somou ? '&nbsp;' : s.passos ? `Deu ${s.passos}!` : 'Todo mundo pôs zero!'}</h1><div class="corre"></div>`);
  const c = $('.corre');
  const letra = m.atual < 0 ? '' : s.letras[m.atual];
  if (c && c.textContent !== letra) c.textContent = letra;
}

function gente(comRemover) {
  return `<ul class="gente">${e.jogadores.map((j) => `<li class="${j.conectado ? '' : 'fora'}">${avatar(j, '40px')}<b>${esc(j.nome)}</b><span class="apoio">${j.anfitriao ? 'anfitrião' : j.conectado ? '' : 'caiu'}</span>${comRemover && !j.anfitriao ? `<button class="sair" data-remover="${j.id}">Tirar</button>` : ''}</li>`).join('')}</ul>`;
}

// ---------- escrita ----------
let ultimoEnvio = 0; let envio = null;
const minhasRespostas = () => Object.fromEntries([...tela.querySelectorAll('.linha input')].map((c) => [c.name, c.value]));
function enviarRascunho(agora) {
  clearTimeout(envio);
  if (!montada.startsWith('escrita') || !tela.querySelector('.linha')) return;
  const espera = agora ? 0 : Math.max(0, 200 - (performance.now() - ultimoEnvio));
  const mandar = () => { ultimoEnvio = performance.now(); socket.emit('respostas', { respostas: minhasRespostas() }); };
  if (espera) envio = setTimeout(mandar, espera); else mandar();
}
function conferirCampos() {
  let faltam = 0;
  for (const c of e.categorias) {
    const linha = tela.querySelector(`[data-linha="${c.id}"]`);
    if (!linha) continue;
    const valor = $('input', linha).value;
    const ok = comecaCom(valor, e.letra, c.artigo);
    const errada = !ok && valor.trim().length > 1;
    linha.classList.toggle('ok', ok);
    linha.classList.toggle('erro', errada);
    $('.dica', linha).textContent = errada ? `começa com ${e.letra}` : '';
    if (!ok) faltam += 1;
  }
  const b = $('#stop');
  if (!b) return;
  b.disabled = faltam > 0;
  const texto = faltam ? `Falta${faltam > 1 ? 'm' : ''} ${faltam} para liberar o STOP` : 'STOP!';
  if (b.textContent !== texto) b.textContent = texto;
}

// ---------- toques ----------
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button, input[type=checkbox]');
  if (!b) return;
  const d = b.dataset;
  if (d.modo !== undefined) { modo = d.modo; mostrarEntrada(); }
  else if (d.reagir) pedir('reagir', { i: +d.reagir });
  else if (d.a === 'convidar') convidar();
  else if (d.a === 'som') { mudo = !mudo; guardar('stop-mudo', mudo); definirMudo(mudo); desenhar(); }
  else if (d.cat) pedir('configurar', { alternar: d.cat });
  else if (d.apagar) pedir('configurar', { apagar: d.apagar });
  else if (d.preset) pedir('configurar', { preset: d.preset });
  else if (d.op) pedir('configurar', { opcao: d.op, valor: OPCOES.find((o) => o.id === d.op).valores[+d.i][0] });
  else if (d.dedos) { vibrar(30); pedir('dedos', { n: +d.dedos }); }
  else if (d.contesta) pedir('contestar', { alvo: d.contesta });
  else if (d.voto) pedir('votar', { anular: d.voto === '1' });
  else if (d.junta) juntando = b.checked ? [...juntando, d.junta] : juntando.filter((x) => x !== d.junta);
  else if (d.remover) { if (confirm(`Tirar ${quem(d.remover)?.nome} da sala?`)) pedir('remover', { id: d.remover }); }
  else if (d.a === 'entrar') entrar();
  else if (d.a === 'sair') { if (confirm('Sair da sala?')) pedir('sair'); }
  else if (d.a === 'stop') { clearTimeout(envio); socket.emit('stop', { respostas: minhasRespostas() }, (r) => { if (r?.erro && e.fase === 'escrita') avisar(r.erro); }); }
  else if (d.a === 'escolherJuntar') { juntando = []; desenhar(); }
  else if (d.a === 'cancelarJuntar') { juntando = null; desenhar(); }
  else if (d.a === 'juntar') { const r = await pedir('juntar', { ids: juntando }); if (!r.erro) { juntando = null; desenhar(); } }
  else if (d.a === 'separar') pedir('juntar', { ids: [] });
  else if (d.a) pedir(d.a);
});
// Tocar no STOP não pode fechar o teclado antes: o botão mudaria de lugar embaixo do dedo.
pe.addEventListener('pointerdown', (ev) => { if (ev.target.closest('#stop')) ev.preventDefault(); });

// ---------- relógio e teclado ----------
function relogio() {
  const t = $('#tempo');
  if (!t || !e) return;
  if (e.fase !== 'escrita' || fim === null) { if (t.textContent) t.textContent = ''; t.classList.remove('acaba'); return; }
  const falta = fim - performance.now();
  const texto = minutos(falta);
  if (t.textContent !== texto) {
    t.textContent = texto;
    if (longe() && falta < 10500 && falta > 200) som.final();
  }
  t.classList.toggle('acaba', falta < 10500);
}
setInterval(relogio, 200);
(function girar() {
  if (e?.fase === 'sorteio' && e.sorteio && eu()?.participa) sortear(e.duracao - Math.max(0, fim - performance.now()));
  requestAnimationFrame(girar);
})();

const vv = window.visualViewport;
function ajustar() {
  const app = $('#app');
  app.style.height = `${vv.height}px`;
  app.style.transform = `translateY(${vv.offsetTop}px)`;
  document.activeElement?.closest?.('.linha')?.scrollIntoView({ block: 'center' });
}
if (vv) { vv.addEventListener('resize', ajustar); vv.addEventListener('scroll', ajustar); }
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (e) manterAcesa(); if (!socket.connected) socket.connect(); });
