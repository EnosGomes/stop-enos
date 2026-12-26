import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { conectar } from '../comum/conexao.js';
import { Central } from '../servidor/central.js';
import { criarServidor } from '../servidor/index.js';

globalThis.WebSocket = WebSocket;
const ESCALA = 0.04;
const espera = async (cond, oque, limite = 15000) => {
  const ate = Date.now() + limite;
  while (!cond()) { if (Date.now() > ate) throw new Error(`Demorou demais: ${oque}`); await new Promise((r) => setTimeout(r, 4)); }
};
const pedir = (s, ev, d = {}) => new Promise((ok) => { const ir = () => s.emit(ev, d, ok); if (s.connected) ir(); else s.on('connect', ir); });

const abertas = [];
afterEach(async () => { for (const p of abertas.splice(0)) await p.fim(); });

async function montar(n, config = [], escala = ESCALA) {
  const jogo = criarServidor({ porta: 0, escala });
  await jogo.ligar();
  const url = `ws://localhost:${jogo.servidor.address().port}/ws`;
  const abertos = [];
  const ligar = () => { const s = conectar({ url }); abertos.push(s); s.on('estado', (e) => { s.e = e; }); return s; };
  const tv = ligar();
  const { codigo, segredo } = await pedir(tv, 'tv:abrir');
  const sala = jogo.salas.get(codigo);
  const js = [];
  for (let i = 0; i < n; i++) {
    const s = ligar();
    Object.assign(s, await pedir(s, 'entrar', { sala: codigo.toLowerCase(), nome: `J${i + 1}`, cor: 0, avatar: 0 }));
    s.meuId = sala.jogadores.size ? [...sala.jogadores.keys()].at(-1) : null;
    js.push(s);
  }
  for (const c of config) assert.deepEqual(await pedir(js[0], 'configurar', c), {});
  const p = { jogo, tv, codigo, segredoTV: segredo, sala, js, ligar, fim: () => { abertos.forEach((s) => s.close()); return jogo.desligar(); } };
  abertas.push(p);
  return p;
}
const encher = (sala, sufixo) => Object.fromEntries(sala.listaCategorias().map((c) => [c.id, `${sala.letra}a ${sufixo}`]));
const dedosDeTodos = (js, n = 3) => Promise.all(js.map((s) => pedir(s, 'dedos', { n })));

test('partida completa de 3 rodadas com 4 jogadores', async () => {
  const p = await montar(4, [{ opcao: 'rodadas', valor: 3 }]);
  const { sala, js, tv } = p;
  assert.equal(sala.listaCategorias().length, 11);
  assert.equal(new Set([...sala.jogadores.values()].map((j) => j.cor)).size, 4, 'cores não repetem');
  assert.ok((await pedir(js[1], 'comecar')).erro, 'só o anfitrião começa');
  await pedir(js[0], 'comecar');
  const letras = [];
  for (let r = 1; r <= 3; r++) {
    await espera(() => sala.fase === 'dedos' && sala.rodada === r, `rodada ${r}`);
    await dedosDeTodos(js);
    await espera(() => js[0].e.fase === 'sorteio', 'sorteio');
    assert.equal(js[0].e.letra, null, 'celular não sabe a letra antes da TV');
    await espera(() => sala.fase === 'escrita', 'escrita');
    letras.push(sala.letra);
    assert.ok((await pedir(js[1], 'stop', { respostas: {} })).erro, 'STOP incompleto é recusado');
    await pedir(js[2], 'respostas', { respostas: encher(sala, 'igual') });
    await pedir(js[3], 'respostas', { respostas: encher(sala, 'igual') });
    // Dois STOPs quase juntos: só um vale.
    const [a, b] = await Promise.all([pedir(js[0], 'stop', { respostas: encher(sala, 'um') }), pedir(js[2], 'stop', { respostas: encher(sala, 'igual') })]);
    assert.equal([a, b].filter((x) => !x.erro).length, 1);
    await espera(() => tv.e.fase === 'stop', 'tv no stop');
    await espera(() => sala.stop?.fechado, 'travar');
    assert.ok((await pedir(js[1], 'respostas', { respostas: encher(sala, 'tarde') })).erro, 'atrasado é recusado');
    await espera(() => sala.fase === 'conferencia', 'conferência');
    while (sala.fase === 'conferencia') await Promise.all(js.map((s) => pedir(s, 'pronto')));
    assert.equal(sala.jogadores.get(js[0].meuId).pontos, 110 * r);
    assert.equal(sala.jogadores.get(js[2].meuId).pontos, 55 * r);
    assert.equal(sala.jogadores.get(js[1].meuId).pontos, 0);
  }
  assert.equal(new Set(letras).size, 3, 'letras não repetem');
  await espera(() => tv.e.fase === 'final', 'final');
  assert.equal(tv.e.placar.linhas[0].id, js[0].meuId);
  assert.ok(tv.e.placar.premios.length);
  await pedir(js[0], 'comecar');
  assert.equal(sala.jogadores.get(js[0].meuId).pontos, 0, 'jogar de novo zera os pontos');
});

test('STOP com 1 segundo deixa terminar a palavra', async () => {
  const p = await montar(2, [{ opcao: 'sorteio', valor: 'roleta' }], 0.15);
  const { sala, js } = p;
  assert.equal(sala.config.tempoStop, 1);
  await pedir(js[0], 'comecar');
  await espera(() => sala.fase === 'escrita', 'escrita');
  await pedir(js[0], 'stop', { respostas: encher(sala, 'um') });
  assert.equal(sala.stop.escrevendo, true);
  assert.deepEqual(await pedir(js[1], 'respostas', { respostas: { nome: `${sala.letra}ana` } }), {});
  await espera(() => sala.fase === 'conferencia', 'conferência');
  assert.equal(sala.conferencia.categorias[0].respostas[1].texto, `${sala.letra}ana`);
});

async function ateConferencia(p, textos) {
  await pedir(p.js[0], 'comecar');
  await espera(() => p.sala.fase === 'escrita', 'escrita');
  await Promise.all(p.js.map((s, i) => pedir(s, 'respostas', { respostas: encher(p.sala, textos[i]) })));
  await pedir(p.js[0], 'stop', { respostas: encher(p.sala, textos[0]) });
  await espera(() => p.sala.fase === 'conferencia', 'conferência');
}
const roleta = [{ opcao: 'sorteio', valor: 'roleta' }];
const valor = (p, i) => p.sala.pontuar(p.sala.categoriaAtual())[i].pontos;

test('contestação: empate mantém, maioria anula as iguais, 2 jogadores depende do dono', async () => {
  // Em relógio normal, para as votações não vencerem no meio.
  const a = await montar(3, roleta, 0.1);
  await ateConferencia(a, ['um', 'dois', 'tres']);
  assert.ok((await pedir(a.js[0], 'contestar', { alvo: a.js[0].meuId })).erro);
  await pedir(a.js[0], 'contestar', { alvo: a.js[1].meuId });
  assert.ok((await pedir(a.js[1], 'votar', { anular: false })).erro, 'dono não vota');
  await pedir(a.js[2], 'votar', { anular: false });
  assert.equal(valor(a, 1), 10, 'empate mantém');
  await pedir(a.js[0], 'contestar', { alvo: a.js[2].meuId });
  await pedir(a.js[1], 'votar', { anular: true });
  assert.equal(valor(a, 2), 0, 'maioria anula');

  const b = await montar(2, roleta, 0.1);
  await ateConferencia(b, ['um', 'dois']);
  await pedir(b.js[0], 'contestar', { alvo: b.js[1].meuId });
  assert.ok((await pedir(b.js[0], 'votar', { anular: true })).erro);
  assert.equal(valor(b, 1), 10);
  await pedir(b.js[1], 'votar', { anular: true });
  assert.equal(valor(b, 1), 0);

  const c = await montar(4, roleta, 0.1);
  await ateConferencia(c, ['um', 'dois', 'igual', 'igual']);
  await pedir(c.js[0], 'contestar', { alvo: c.js[2].meuId });
  await pedir(c.js[1], 'votar', { anular: true });
  await pedir(c.js[3], 'votar', { anular: false });
  assert.deepEqual([valor(c, 2), valor(c, 3)], [0, 0], 'palavra igual cai junto');
});

test('anfitrião junta grafias diferentes', async () => {
  const p = await montar(3, roleta, 0.1);
  await ateConferencia(p, ['xuxu', 'chuchu', 'tres']);
  assert.ok((await pedir(p.js[1], 'juntar', { ids: [] })).erro);
  await pedir(p.js[0], 'juntar', { ids: [p.js[0].meuId, p.js[1].meuId] });
  assert.deepEqual([0, 1, 2].map((i) => valor(p, i)), [5, 5, 10]);
});

test('jogador, anfitrião e TV caem e voltam', async () => {
  const p = await montar(3, roleta, 0.02);
  const { sala, js, tv, codigo } = p;
  await pedir(js[0], 'configurar', { opcao: 'tempo', valor: 0 });
  await pedir(js[0], 'comecar');
  await espera(() => sala.fase === 'escrita', 'escrita');
  await pedir(js[1], 'respostas', { respostas: { nome: `${sala.letra}ana` } });
  js[1].close();
  await espera(() => !sala.jogadores.get(js[1].meuId).conectado, 'queda');
  const volta = p.ligar();
  await pedir(volta, 'voltar', { sala: codigo, segredo: js[1].segredo });
  await espera(() => volta.e, 'estado');
  assert.equal(volta.e.minhasRespostas.nome, `${sala.letra}ana`);
  assert.equal(volta.e.eu, js[1].meuId);

  tv.close();
  const tv2 = p.ligar();
  const r = await pedir(tv2, 'tv:abrir', { codigo, segredo: p.segredoTV });
  assert.equal(r.codigo, codigo);
  assert.equal(tv2.e.fase, 'escrita');

  js[0].close();
  await espera(() => sala.anfitriaoId !== js[0].meuId, 'troca de anfitrião');
  assert.equal(sala.anfitriaoId, js[1].meuId);
  assert.deepEqual(await pedir(volta, 'encerrarEscrita'), {});
});

test('entradas estranhas não derrubam o servidor', async () => {
  const p = await montar(1);
  const { js, codigo } = p;
  const novo = p.ligar();
  for (const d of [null, 5, 'x', { sala: {} }, { sala: codigo, nome: '   ' }, { sala: codigo, nome: 'j1' }]) assert.ok((await pedir(novo, 'entrar', d)).erro);
  for (const [ev, d] of [['configurar', { opcao: 'rodadas', valor: 999 }], ['configurar', { alternar: '__proto__' }], ['configurar', null], ['dedos', { n: 1 }], ['votar', {}], ['juntar', { ids: 3 }], ['contestar', {}]]) assert.ok((await pedir(js[0], ev, d)).erro, ev);
  await pedir(js[0], 'configurar', { preset: 'nenhuma' });
  assert.ok((await pedir(js[0], 'comecar')).erro, 'mínimo de categorias');
  await pedir(js[0], 'configurar', { criar: '<b>Bicho</b>' });
  assert.equal(p.sala.listaCategorias().length, 1);
  for (let i = 2; i <= 10; i++) { const s = p.ligar(); assert.ok(!(await pedir(s, 'entrar', { sala: codigo, nome: `N${i}`, cor: 0, avatar: 0 })).erro); }
  assert.ok((await pedir(p.ligar(), 'entrar', { sala: codigo, nome: 'Onze' })).erro, 'sala cheia');
});

test('servidor cheio recusa sala nova sem derrubar as outras', async () => {
  const p = await montar(1);
  p.jogo.central.maxSalas = 1;
  assert.ok((await pedir(p.ligar(), 'tv:abrir')).erro);
  assert.equal(p.jogo.salas.size, 1);
});

test('sala online: criada pelo celular, sem TV, com sorteio no próprio celular', async () => {
  const p = await montar(0);
  const a = p.ligar();
  assert.ok((await pedir(a, 'criar', { nome: ' ' })).erro);
  const r = await pedir(a, 'criar', { nome: 'Ana', cor: 1, avatar: 1 });
  assert.match(r.sala, /^[A-Z]{4}$/);
  const b = p.ligar();
  assert.ok(!(await pedir(b, 'entrar', { sala: r.sala, nome: 'Beto', cor: 1, avatar: 1 })).erro);
  const tv = p.ligar();
  assert.equal((await pedir(tv, 'tv:assistir', { codigo: r.sala })).segredo, undefined, 'TV convidada não vira dona da sala');
  let reacao = null;
  b.on('reacao', (x) => { reacao = x; });
  await pedir(a, 'reagir', { i: 0 });
  assert.ok((await pedir(a, 'reagir', { i: 99 })).erro);
  await espera(() => reacao, 'reação');
  await pedir(b, 'lobby', { pronto: true });
  await pedir(a, 'comecar');
  await dedosDeTodos([a, b], 4);
  await espera(() => a.e.fase === 'sorteio', 'sorteio');
  assert.equal(a.e.sorteio.passos, 8);
  await espera(() => tv.e.fase === 'escrita', 'tv acompanha');
});

test('salas online: lista, senha, convite e quem foi tirado', async () => {
  const p = await montar(1); // sala de TV não aparece na lista
  const ana = p.ligar();
  assert.ok((await pedir(ana, 'criar', { nome: 'Ana', senha: '12' })).erro, 'senha curta');
  assert.equal(p.jogo.salas.size, 1, 'sala recusada não fica aberta');
  const { sala } = await pedir(ana, 'criar', { nome: 'Ana', senha: 'pipa22', nomeSala: 'Stop da vó' });
  const beto = p.ligar();
  await pedir(beto, 'criar', { nome: 'Beto' });
  const visita = p.ligar();
  const { salas } = await pedir(visita, 'salas');
  assert.deepEqual(salas.map((s) => [s.nome, s.privada, s.jogadores]).sort(), [['Sala de Beto', false, 1], ['Stop da vó', true, 1]]);
  assert.ok(!JSON.stringify(salas).includes('pipa22') && !JSON.stringify(salas).includes(ana.e.sala.convite));
  assert.equal((await pedir(visita, 'entrar', { sala, nome: 'V' })).precisaSenha, true);
  assert.ok((await pedir(visita, 'entrar', { sala, nome: 'V', senha: 'errada' })).erro);
  assert.ok((await pedir(p.ligar(), 'tv:assistir', { codigo: sala })).precisaSenha, 'TV também precisa da senha');
  assert.ok(!(await pedir(visita, 'entrar', { sala, nome: 'V', senha: 'pipa22', aparelho: 'x1' })).erro);
  await espera(() => visita.e, 'estado');
  assert.equal(visita.e.sala.senha, undefined, 'só o anfitrião vê a senha');
  const conv = p.ligar();
  assert.ok(!(await pedir(conv, 'entrar', { sala, nome: 'C', convite: ana.e.sala.convite })).erro, 'convite dispensa senha');
  await pedir(ana, 'remover', { id: visita.e.eu });
  assert.ok((await pedir(p.ligar(), 'entrar', { sala, nome: 'V', senha: 'pipa22', aparelho: 'x1' })).erro, 'quem foi tirado não volta');
  const velho = ana.e.sala.convite;
  await pedir(ana, 'identificar', { senha: 'nova55' });
  assert.ok((await pedir(p.ligar(), 'entrar', { sala, nome: 'D', convite: velho })).erro, 'convite velho não vale');
  const chato = p.ligar();
  for (let i = 0; i < 10; i++) await pedir(chato, 'entrar', { sala, nome: 'Z', senha: `erro${i}` });
  assert.match((await pedir(chato, 'entrar', { sala, nome: 'Z', senha: 'nova55' })).erro, /Muitas/);
});

test('lobby: começa quando todos estão prontos', async () => {
  const p = await montar(0);
  const a = p.ligar(); const b = p.ligar(); const c = p.ligar();
  const { sala } = await pedir(a, 'criar', { nome: 'Ana' });
  await pedir(b, 'entrar', { sala, nome: 'Beto' });
  await pedir(c, 'entrar', { sala, nome: 'Caio' });
  assert.ok((await pedir(a, 'comecar')).erro);
  await pedir(b, 'lobby', { pronto: true });
  assert.ok((await pedir(a, 'comecar')).erro);
  await pedir(c, 'lobby', { pronto: true });
  await pedir(b, 'lobby', { pronto: false });
  assert.ok((await pedir(a, 'comecar')).erro, 'dá para desistir');
  assert.ok((await pedir(b, 'comecar', { forcar: true })).erro, 'só o anfitrião força');
  assert.deepEqual(await pedir(a, 'comecar', { forcar: true }), {});
  assert.equal(p.jogo.salas.get(sala).fase, 'dedos');
});

test('internet: limita salas novas e pedidos do mesmo visitante', () => {
  const c = new Central({ bases: () => [] });
  const respostas = [];
  for (let i = 0; i < 12; i++) c.conectar((t) => respostas.push(JSON.parse(t)), '1.2.3.4').receber('{"e":"criar","d":{"nome":"X"},"n":1}');
  assert.equal(c.salas.size, 8);
  assert.equal(respostas.filter((r) => r.d?.erro).length, 4);
  let n = 0;
  const x = c.conectar(() => { n += 1; }, '5.6.7.8');
  for (let i = 0; i < 500; i++) x.receber('{"e":"oi"}');
  assert.ok(n <= 60);
  c.desligar();
});

test('todos com zero dedos repete o sorteio', async () => {
  const p = await montar(2);
  await pedir(p.js[0], 'comecar');
  await dedosDeTodos(p.js, 0);
  await espera(() => p.sala.fase === 'sorteio', 'zero');
  await espera(() => p.sala.fase === 'dedos', 'de novo');
  assert.equal(p.sala.rodada, 1);
});

test('o painel recebe só os totais, sem código de sala nem nomes', async () => {
  const p = await montar(3);
  const base = `http://localhost:${p.jogo.servidor.address().port}`;
  const r = await fetch(`${base}/status`);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  const texto = await r.text(), d = JSON.parse(texto);
  assert.deepEqual(d.salas, { abertas: 1, limite: 50 });
  assert.deepEqual(d.pessoas, { agora: 3, limite: 500, porSala: 10 });
  assert.ok(d.maquina.memoriaMB > 0);
  assert.ok(!texto.includes(p.codigo) && !texto.includes('J1'));
  p.js[0].close();
  await espera(() => p.jogo.central.contar().pessoas.agora === 2, 'quem caiu sair da conta');
  assert.equal((await fetch(`${base}/robots.txt`)).status, 200);
});

test('TV cria sala online e continua sendo só a tela; quem comanda entra pelo celular', async () => {
  const p = await montar(0);
  const tv = p.ligar();
  const r = await pedir(tv, 'tv:abrir', { nova: true, tipo: 'senha' });
  assert.equal(tv.e.jogadores.length, 0, 'a TV não vira jogador');
  assert.match(tv.e.sala.senha, /^\d{4}$/);
  assert.equal(tv.e.config.distancia, true);
  const visita = p.ligar();
  assert.deepEqual((await pedir(visita, 'salas')).salas, [], 'só aparece na lista depois que alguém entra');
  assert.ok((await pedir(visita, 'entrar', { sala: r.codigo, nome: 'X' })).precisaSenha);
  const ana = p.ligar();
  assert.ok(!(await pedir(ana, 'entrar', { sala: r.codigo, nome: 'Ana', convite: tv.e.sala.convite })).erro, 'QR Code dispensa a senha');
  await espera(() => ana.e, 'estado');
  assert.equal(ana.e.jogadores[0].anfitriao, true, 'o primeiro celular comanda');
  const [s] = (await pedir(visita, 'salas')).salas;
  assert.deepEqual([s.nome, s.jogadores, s.privada], ['Sala de Ana', 1, true]);
  assert.equal((await pedir(tv, 'tv:minha', { codigo: r.codigo, segredo: r.segredo })).jogadores, 1);
  assert.deepEqual(await pedir(tv, 'tv:minha', { codigo: r.codigo, segredo: 'x' }), {});
});

test('endereço do jogo aberto em uma TV leva para a tela da TV', async () => {
  const p = await montar(0);
  const base = `http://localhost:${p.jogo.servidor.address().port}`;
  const ir = async (c, ua) => (await fetch(base + c, { redirect: 'manual', headers: { 'User-Agent': ua } })).headers.get('location');
  const lg = 'Mozilla/5.0 (Web0S; Linux/SmartTV) Chrome/79.0 Safari/537.36';
  assert.equal(await ir('/', lg), '/tv');
  assert.equal(await ir('/?criar=1', lg), '/tv');
  assert.equal(await ir('/jogar?sala=BCDF', lg), '/tv?sala=BCDF');
  assert.equal(await ir('/jogar?sala=//x.com', lg), '/tv');
  assert.equal(await ir('/', 'Mozilla/5.0 (Linux; Android 14; SM-S918B) Chrome/131.0 Mobile Safari/537.36'), null);
});
