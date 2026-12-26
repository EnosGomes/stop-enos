import test from 'node:test';
import assert from 'node:assert/strict';
import { comecaCom, chave, limparEntrada } from '../regras/texto.js';
import { letrasDisponiveis, contarAte } from '../regras/letras.js';
import { pontuarCategoria, classificar, votacaoAnula } from '../regras/pontuacao.js';
import { ehTV, pareceTV } from '../regras/aparelho.js';
import { enderecosLocais } from '../servidor/rede.js';

const r = (id, texto, extra = {}) => ({ id, texto, anulada: false, grupo: null, ...extra });
const pts = (lista, op) => pontuarCategoria(lista, { letra: 'A', ...op }).map((x) => x.pontos);

test('letra ignora acento, maiúscula e espaço', () => {
  assert.ok(comecaCom('  Água', 'A'));
  assert.ok(comecaCom('índio', 'I'));
  assert.ok(!comecaCom('Bola', 'A'));
  assert.ok(!comecaCom('A', 'A'));
  assert.ok(!comecaCom('', 'A'));
});
test('artigo no começo vale para as duas letras só onde pode', () => {
  assert.ok(comecaCom('O Rei Leão', 'O', true));
  assert.ok(comecaCom('O Rei Leão', 'R', true));
  assert.ok(!comecaCom('O Rei Leão', 'R'));
  assert.equal(chave('O Rei Leão', true), chave('rei leao', true));
  assert.equal(chave('Coca-Cola'), chave('coca cola'));
});
test('entrada é cortada e fica em uma linha', () => {
  assert.equal(limparEntrada('a\nb', 40), 'a b');
  assert.equal(limparEntrada('x'.repeat(90), 40).length, 40);
  assert.equal(limparEntrada({ a: 1 }, 40), '');
});
test('pontos: única 10, repetida 5, vazia e errada 0, sozinha 15', () => {
  assert.deepEqual(pts([r(1, 'Abacate'), r(2, 'amora'), r(3, 'AMORA '), r(4, ''), r(5, 'Uva')]), [10, 5, 5, 0, 0]);
  assert.deepEqual(pts([r(1, 'Água'), r(2, 'agua')]), [5, 5]);
  assert.deepEqual(pts([r(1, 'Abacate'), r(2, '')]), [15, 0]);
  assert.deepEqual(pts([r(1, 'Abacate'), r(2, '')], { bonus: false }), [10, 0]);
});
test('anulada sai da conta e grupo junta grafias', () => {
  assert.deepEqual(pts([r(1, 'Abacate'), r(2, 'Axx', { anulada: true })]), [15, 0]);
  assert.deepEqual(pts([r(1, 'Assaí', { grupo: 'g' }), r(2, 'Açaí', { grupo: 'g' }), r(3, 'Amora')]), [5, 5, 10]);
});
test('empate divide a posição', () => {
  assert.deepEqual(classificar([{ id: 'a', pontos: 10, boas: 1 }, { id: 'b', pontos: 20, boas: 1 }, { id: 'c', pontos: 20, boas: 1 }, { id: 'd', pontos: 20, boas: 2 }]).map((x) => [x.id, x.posicao]),
    [['d', 1], ['b', 2], ['c', 2], ['a', 4]]);
});
test('votação: maioria anula, empate mantém', () => {
  assert.ok(votacaoAnula([true, true, false]));
  assert.ok(!votacaoAnula([true, false]));
  assert.ok(!votacaoAnula([]));
});
test('adedonha conta pulando letras usadas', () => {
  const l = letrasDisponiveis(['A', 'C'], false);
  assert.equal(l.length, 21);
  assert.equal(contarAte(1, l), 'B');
  assert.equal(contarAte(22, l), 'B');
  assert.ok(!l.includes('K'));
});
test('Wi-Fi vem antes de placa virtual', () => {
  const i = (address) => [{ address, family: 'IPv4', internal: false }];
  assert.deepEqual(enderecosLocais({ 'vEthernet (WSL)': i('172.20.0.1'), 'VirtualBox Host': i('192.168.56.1'), 'Wi-Fi': i('192.168.0.12') })[0], '192.168.0.12');
});

test('reconhece TVs e não confunde com celular ou computador', () => {
  const tvs = [
    'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Safari/537.36 WebAppManager',
    'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/2.2 Chrome/76.0.3809.146 TV Safari/537.36',
    'Mozilla/5.0 (Linux; Tizen 5.5) AppleWebKit/537.36 (KHTML, like Gecko) Version/5.5 TV Safari/537.36',
    'Mozilla/5.0 (Linux; Android 11; Smart TV Pro Build/RTT2; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 9; BRAVIA 4K UR2 Build/PTT1) AppleWebKit/537.36 Chrome/100.0 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7) AppleWebKit/537.36 Chrome/100.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 12; TCL Android TV) AppleWebKit/537.36 Chrome/110.0 Safari/537.36',
  ];
  const outros = [
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 13; Redmi Note 12) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    'WhatsApp/2.24', '', undefined,
  ];
  for (const n of tvs) assert.ok(ehTV(n), n);
  for (const n of outros) assert.ok(!ehTV(n), String(n));
  assert.ok(pareceTV(outros[0], 0), 'Android sem tela de toque é TV');
  assert.ok(!pareceTV(outros[0], 5));
  assert.ok(!pareceTV(outros[4], 0), 'computador sem toque não é TV');
});
