// Salas e mensagens, sem saber se está no computador (Node) ou dentro da TV (Android).
import { Sala, MAX_JOGADORES } from './sala.js';
import { inteiro } from './sorte.js';
import { limparEntrada, MAX_NOME } from '../regras/texto.js';
import { REACOES } from '../regras/reacoes.js';

const LETRAS_CODIGO = 'BCDFGHJLMNPRSTVXZ'; // sem vogais, para não formar palavras
const DUAS_HORAS = 2 * 60 * 60 * 1000;
const DEZ_MINUTOS = 10 * 60 * 1000;
const SALAS_POR_ORIGEM = 8; // salas novas do mesmo endereço a cada 10 minutos
const PEDIDOS_POR_SEGUNDO = 30;
const ERROS_DE_SENHA = 10; // por visitante, a cada 10 minutos

export class Central {
  /** bases() devolve os endereços que os celulares usam, como http://192.168.0.5:3000 */
  constructor({ escala = 1, bases, maxSalas = 50 }) {
    this.maxSalas = maxSalas;
    this.escala = escala;
    this.bases = bases;
    this.salas = new Map();
    this.conexoes = new Set();
    this.errosDeSenha = new Map(); // origem -> horários dos erros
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

  /** Confere a senha da sala. Devolve o motivo da recusa, ou null se pode entrar. */
  semPermissao(sala, c, d) {
    if (d.convite && sala.podeEntrar({ convite: d.convite })) return null;
    if (sala.podeEntrar()) return null;
    if (!d.senha) return { erro: 'Essa sala tem senha. Digite para entrar.', precisaSenha: true };
    const quem = c.origem || c;
    const erros = (this.errosDeSenha.get(quem) || []).filter((t) => Date.now() - t < DEZ_MINUTOS);
    if (erros.length >= ERROS_DE_SENHA) return { erro: 'Muitas senhas erradas. Espere alguns minutos.', precisaSenha: true };
    if (sala.podeEntrar({ senha: d.senha })) return null;
    this.errosDeSenha.set(quem, [...erros, Date.now()]);
    return { erro: 'Senha errada. Confira com quem criou a sala.', precisaSenha: true };
  }

  listarSalas() {
    return [...this.salas.values()]
      .filter((s) => s.online && [...s.jogadores.values()].some((j) => j.conectado))
      .sort((a, b) => (a.fase !== 'espera') - (b.fase !== 'espera') || b.ultimaAtividade - a.ultimaAtividade)
      .slice(0, 30).map((s) => s.resumo());
  }

  /** Totais para o painel. Pessoa que caiu e ainda não voltou não conta. */
  contar() {
    const agora = [...this.salas.values()].reduce((n, s) => n + [...s.jogadores.values()].filter((j) => j.conectado).length, 0);
    return {
      salas: { abertas: this.salas.size, limite: this.maxSalas },
      pessoas: { agora, limite: this.maxSalas * MAX_JOGADORES, porSala: MAX_JOGADORES },
    };
  }

  limpar() {
    for (const [o, ts] of this.errosDeSenha) if (Date.now() - ts.at(-1) > DEZ_MINUTOS) this.errosDeSenha.delete(o);
    for (const [o, ts] of this.criadas) if (Date.now() - ts.at(-1) > DEZ_MINUTOS) this.criadas.delete(o);
    for (const s of [...this.salas.values()]) {
      // Sala onde ninguém entrou não precisa esperar tanto.
      const limite = s.jogadores.size && !s.online ? DUAS_HORAS : DEZ_MINUTOS;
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
  // A sala que esta TV já tinha, para oferecer continuar.
  'tv:minha': livre((central, _c, { codigo, segredo }) => {
    const s = achar(central, codigo);
    return s && s.segredoTV === segredo ? { codigo: s.codigo, nome: s.nome, jogadores: s.jogadores.size } : {};
  }),
  // A TV só mostra: quem joga entra pelo celular. tipo: 'casa', 'aberta' ou 'senha'.
  'tv:abrir': livre((central, c, { codigo, segredo, nova, tipo }) => {
    const anterior = achar(central, codigo);
    const dona = anterior && anterior.segredoTV === segredo ? anterior : null;
    c.sala = null;
    if (nova && dona) central.fecharSala(dona);
    const cheio = nova || !dona ? central.semVaga(c.origem) : null;
    if (cheio) return cheio;
    c.sala = !nova && dona ? dona : central.criarSala();
    if (c.sala !== dona && (tipo === 'aberta' || tipo === 'senha')) {
      c.sala.online = true;
      c.sala.config.distancia = true;
      if (tipo === 'senha') c.sala.identificar({ senha: String(inteiro(10000)).padStart(4, '0') });
    }
    c.tv = true;
    c.emitir('estado', c.sala.estadoTV());
    return { codigo: c.sala.codigo, segredo: c.sala.segredoTV, enderecos: central.bases() };
  }),
  // TV que só acompanha uma sala aberta por um celular.
  'tv:assistir': livre((central, c, d) => {
    const sala = achar(central, d.codigo);
    if (!sala) return { erro: 'Sala não encontrada. Confira o código.' };
    const recusa = central.semPermissao(sala, c, d);
    if (recusa) return recusa;
    c.sala = sala; c.eu = null; c.tv = true;
    c.emitir('estado', sala.estadoTV());
    return { codigo: sala.codigo, enderecos: central.bases() };
  }),
  salas: livre((central) => ({ salas: central.listarSalas() })),
  criar: livre((central, c, d) => {
    if (c.eu) return { erro: 'Você já está em uma sala.' };
    if (typeof d.nome !== 'string' || !d.nome.trim()) return { erro: 'Escreva seu nome para entrar.' };
    const cheio = central.semVaga(c.origem);
    if (cheio) return cheio;
    const sala = central.criarSala();
    sala.online = true;
    sala.config.distancia = true;
    const nome = limparEntrada(d.nome, MAX_NOME).trim();
    const dados = sala.identificar({ nome: limparEntrada(d.nomeSala, 24).trim() || `Sala de ${nome}`, senha: d.senha });
    if (dados.erro) { central.fecharSala(sala); return dados; }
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
    if (!sala) return { erro: 'Sala não encontrada. Confira o código.' };
    if (typeof d.aparelho === 'string' && sala.barrados.has(d.aparelho)) return { erro: 'O anfitrião tirou você desta sala.' };
    const recusa = central.semPermissao(sala, c, d);
    if (recusa) return recusa;
    const r = sala.entrar(d);
    if (r.erro) return r;
    c.sala = sala; c.eu = r.id;
    if (typeof d.aparelho === 'string') sala.jogadores.get(r.id).aparelho = d.aparelho.slice(0, 40);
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
  lobby: jogador((s, eu, d) => s.marcarLobby(eu, d.pronto)),
  identificar: anfitriao((s, _eu, d) => s.identificar({ senha: d.senha })),
  comecar: anfitriao((s, _eu, d) => s.comecar(d)),
  encerrarEscrita: anfitriao((s) => s.encerrarEscrita()),
  avancar: anfitriao((s) => (s.fase === 'placar' ? s.depoisDoPlacar() : s.avancarCategoria())),
  juntar: anfitriao((s, _eu, d) => s.juntar(d.ids)),
  voltarParaEspera: anfitriao((s) => s.voltarParaEspera()),
  remover: anfitriao((s, eu, d, central) => {
    if (d.id === eu) return { erro: 'Use o botão Sair.' };
    const j = s.jogadores.get(d.id);
    if (s.online && j?.aparelho) s.barrados.add(j.aparelho); // em sala da internet, não volta
    return central.tirar(s, d.id);
  }),
};
