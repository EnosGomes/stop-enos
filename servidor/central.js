// Salas e mensagens, sem saber se está no computador (Node) ou dentro da TV (Android).
import { Sala } from './sala.js';
import { inteiro } from './sorte.js';
import { REACOES } from '../regras/reacoes.js';

const LETRAS_CODIGO = 'BCDFGHJLMNPRSTVXZ'; // sem vogais, para não formar palavras
const DUAS_HORAS = 2 * 60 * 60 * 1000;
const DEZ_MINUTOS = 10 * 60 * 1000;
const SALAS_POR_ORIGEM = 8; // salas novas do mesmo endereço a cada 10 minutos
const PEDIDOS_POR_SEGUNDO = 30;

export class Central {
  /** bases() devolve os endereços que os celulares usam, como http://192.168.0.5:3000 */
  constructor({ escala = 1, bases, maxSalas = 50 }) {
    this.maxSalas = maxSalas;
    this.escala = escala;
    this.bases = bases;
    this.salas = new Map();
    this.conexoes = new Set();
    this.criadas = new Map(); // origem -> horários das salas que abriu
    this.faxina = setInterval(() => this.limpar(), 5 * 60 * 1000);
    this.faxina.unref?.();
  }

  desligar() { clearInterval(this.faxina); for (const s of [...this.salas.values()]) this.fecharSala(s); }

  da(sala) { return [...this.conexoes].filter((c) => c.sala === sala); }

  enviar(sala) {
    clearTimeout(sala.envioPendente);
    sala.envioPendente = null;
    for (const c of this.da(sala)) {
      if (c.tv) c.emitir('estado', sala.estadoTV());
      else if (sala.jogadores.has(c.eu)) c.emitir('estado', sala.estadoJogador(c.eu));
    }
  }

  criarSala() {
    let codigo;
    do codigo = Array.from({ length: 4 }, () => LETRAS_CODIGO[inteiro(LETRAS_CODIGO.length)]).join(''); while (this.salas.has(codigo));
    const sala = new Sala(codigo, (comCalma) => {
      // Rascunhos chegam o tempo todo: junta vários em um envio só.
      if (!comCalma) this.enviar(sala);
      else sala.envioPendente ??= setTimeout(() => this.enviar(sala), 250);
    }, this.escala);
    this.salas.set(codigo, sala);
    return sala;
  }

  fecharSala(sala) {
    sala.encerrar();
    clearTimeout(sala.envioPendente);
    this.salas.delete(sala.codigo);
    for (const c of this.da(sala)) { c.sala = null; c.eu = null; c.emitir('encerrada'); }
  }

  /** Devolve o motivo para não abrir sala nova, ou null se pode. */
  semVaga(origem) {
    if (this.salas.size >= this.maxSalas) return { erro: 'Muitas salas abertas agora. Tente de novo em alguns minutos.' };
    if (!origem) return null;
    const recentes = (this.criadas.get(origem) || []).filter((t) => Date.now() - t < DEZ_MINUTOS);
    if (recentes.length >= SALAS_POR_ORIGEM) return { erro: 'Você abriu muitas salas seguidas. Espere alguns minutos.' };
    this.criadas.set(origem, [...recentes, Date.now()]);
    return null;
  }

  limpar() {
    for (const [o, ts] of this.criadas) if (Date.now() - ts.at(-1) > DEZ_MINUTOS) this.criadas.delete(o);
    for (const s of [...this.salas.values()]) {
      // Sala onde ninguém entrou não precisa esperar tanto.
      const limite = s.jogadores.size ? DUAS_HORAS : DEZ_MINUTOS;
      if (!this.da(s).length && Date.now() - s.ultimaAtividade > limite) this.fecharSala(s);
    }
  }

  /** mandar(texto) entrega ao aparelho. Devolve { receber(texto), caiu() }. */
  conectar(mandar, origem = null) {
    const c = { origem, reagiu: 0, segundo: 0, pedidos: 0, sala: null, eu: null, tv: false, emitir: (e, d) => mandar(JSON.stringify({ e, d })) };
    this.conexoes.add(c);
    return {
      receber: (texto) => {
        const agora = Math.floor(Date.now() / 1000);
        if (c.segundo !== agora) { c.segundo = agora; c.pedidos = 0; }
        if (origem && ++c.pedidos > PEDIDOS_POR_SEGUNDO) return;
        let m;
        try { m = JSON.parse(texto); } catch { return; }
        if (!m || typeof m !== 'object') return;
        if (m.e === 'oi') { mandar('{"e":"oi"}'); return; }
        const acao = typeof m.e === 'string' && Object.prototype.hasOwnProperty.call(ACOES, m.e) ? ACOES[m.e] : null;
        let r;
        try {
          if (c.sala) c.sala.ultimaAtividade = Date.now();
          const d = m.d && typeof m.d === 'object' ? m.d : {};
          if (!acao) r = { erro: 'Pedido desconhecido.' };
          else if (acao.livre) r = acao.fn(this, c, d);
          else if (!c.eu || !c.sala?.jogadores.has(c.eu)) r = { erro: 'Entre na sala primeiro.' };
          else if (acao.anfitriao && c.sala.anfitriaoId !== c.eu) r = { erro: 'Só o anfitrião pode fazer isso.' };
          else r = acao.fn(c.sala, c.eu, d, this, c);
        } catch (erro) {
          console.error(`Erro em "${m.e}":`, erro);
          r = { erro: 'Algo deu errado. Tente de novo.' };
        }
        if (m.n !== undefined) mandar(JSON.stringify({ n: m.n, d: r ?? {} }));
      },
      caiu: () => {
        this.conexoes.delete(c);
        // Ignora a conexão velha de quem já voltou por outra.
        if (c.eu && c.sala && !this.da(c.sala).some((o) => o.eu === c.eu)) c.sala.desconectar(c.eu);
      },
    };
  }

  tirar(sala, id) {
    for (const c of this.da(sala)) if (c.eu === id) { c.sala = null; c.eu = null; c.emitir('removido'); }
    sala.remover(id);
    return {};
  }
}

const achar = (central, codigo) => central.salas.get(String(codigo ?? '').trim().toUpperCase());
const livre = (fn) => ({ livre: true, fn });
const jogador = (fn) => ({ fn });
const anfitriao = (fn) => ({ anfitriao: true, fn });

const ACOES = {
  'tv:abrir': livre((central, c, { codigo, segredo, nova }) => {
    const anterior = achar(central, codigo);
    const dona = anterior && anterior.segredoTV === segredo ? anterior : null;
    c.sala = null;
    if (nova && dona) central.fecharSala(dona);
    const cheio = nova || !dona ? central.semVaga(c.origem) : null;
    if (cheio) return cheio;
    c.sala = !nova && dona ? dona : central.criarSala();
    c.tv = true;
    c.emitir('estado', c.sala.estadoTV());
    return { codigo: c.sala.codigo, segredo: c.sala.segredoTV, enderecos: central.bases() };
  }),
  // TV que só acompanha uma sala aberta por um celular.
  'tv:assistir': livre((central, c, { codigo }) => {
    const sala = achar(central, codigo);
    if (!sala) return { erro: 'Sala não encontrada. Confira o código.' };
    c.sala = sala; c.eu = null; c.tv = true;
    c.emitir('estado', sala.estadoTV());
    return { codigo: sala.codigo, enderecos: central.bases() };
  }),
  criar: livre((central, c, d) => {
    if (c.eu) return { erro: 'Você já está em uma sala.' };
    if (typeof d.nome !== 'string' || !d.nome.trim()) return { erro: 'Escreva seu nome para entrar.' };
    const cheio = central.semVaga(c.origem);
    if (cheio) return cheio;
    const sala = central.criarSala();
    sala.config.distancia = true;
    const r = sala.entrar(d);
    if (r.erro) { central.fecharSala(sala); return r; }
    c.sala = sala; c.eu = r.id;
    c.emitir('estado', sala.estadoJogador(r.id));
    return { ...r, sala: sala.codigo };
  }),
  'tv:enderecos': livre((central) => ({ enderecos: central.bases() })),
  entrar: livre((central, c, d) => {
    if (c.eu) return { erro: 'Você já está na sala.' };
    const sala = achar(central, d.sala);
    if (!sala) return { erro: 'Sala não encontrada. Confira o código na TV.' };
    const r = sala.entrar(d);
    if (r.erro) return r;
    c.sala = sala; c.eu = r.id;
    c.emitir('estado', sala.estadoJogador(r.id));
    return r;
  }),
  voltar: livre((central, c, d) => {
    const sala = achar(central, d.sala);
    const j = sala?.voltar(d.segredo);
    if (!j) return { erro: 'Essa sala não existe mais.' };
    c.sala = sala; c.eu = j.id;
    c.emitir('estado', sala.estadoJogador(j.id));
    return { id: j.id };
  }),
  dedos: jogador((s, eu, d) => s.escolherDedos(eu, d.n)),
  respostas: jogador((s, eu, d) => s.guardarRespostas(eu, d.respostas)),
  stop: jogador((s, eu, d) => s.gritarStop(eu, d.respostas)),
  pronto: jogador((s, eu) => s.marcarPronto(eu)),
  contestar: jogador((s, eu, d) => s.contestar(eu, d.alvo)),
  votar: jogador((s, eu, d) => s.votar(eu, d.anular)),
  reagir: jogador((s, eu, d, central, c) => {
    if (!Number.isInteger(d.i) || !REACOES[d.i]) return { erro: 'Reação inválida.' };
    if (Date.now() - c.reagiu < 800) return {};
    c.reagiu = Date.now();
    for (const o of central.da(s)) o.emitir('reacao', { id: eu, i: d.i });
    return {};
  }),
  sair: jogador((s, eu, _d, central) => central.tirar(s, eu)),
  configurar: anfitriao((s, _eu, d) => s.configurar(d)),
  comecar: anfitriao((s) => s.comecar()),
  encerrarEscrita: anfitriao((s) => s.encerrarEscrita()),
  avancar: anfitriao((s) => (s.fase === 'placar' ? s.depoisDoPlacar() : s.avancarCategoria())),
  juntar: anfitriao((s, _eu, d) => s.juntar(d.ids)),
  voltarParaEspera: anfitriao((s) => s.voltarParaEspera()),
  remover: anfitriao((s, eu, d, central) => (d.id === eu ? { erro: 'Use o botão Sair.' } : central.tirar(s, d.id))),
};
