import { segredo, inteiro as randomInt } from './sorte.js';
import { CATALOGO, MIN_CATEGORIAS, MAX_CATEGORIAS, MAX_PROPRIAS } from '../regras/categorias.js';
import { OPCOES, configPadrao } from '../regras/opcoes.js';
import { letrasDisponiveis, contarAte } from '../regras/letras.js';
import { limparEntrada, comecaCom, chave, normalizar, MAX_NOME, MAX_RESPOSTA } from '../regras/texto.js';
import { pontuarCategoria, classificar, votacaoAnula } from '../regras/pontuacao.js';

export const MAX_JOGADORES = 10;
export const CORES = 10;
export const AVATARES = 10;

const T = {
  dedos: 8000, preparar: 3600, telaStop: 2800, folga: 300, folgaLonge: 900,
  conferencia: 20000, conferenciaVazia: 4000, voto: 15000, resultadoVoto: 2500,
  placar: 15000, anfitriao: 30000,
};

const erro = (m) => ({ erro: m });

export class Sala {
  /** avisar() é chamado sempre que o estado muda. escala acelera o relógio nos testes. */
  constructor(codigo, avisar, escala = 1) {
    this.codigo = codigo;
    this.segredoTV = segredo();
    this.avisar = avisar;
    this.escala = escala;
    this.jogadores = new Map();
    this.anfitriaoId = null;
    this.config = configPadrao();
    this.online = false; // só as criadas pelo celular aparecem na lista
    this.nome = '';
    this.senha = ''; // vazia = aberta
    this.convite = segredo(); // vai no link: quem foi convidado não digita a senha
    this.barrados = new Set();
    this.ultimaAtividade = Date.now();
    this.proximoId = 1;
    this.relogios = {};
    this.zerarPartida();
  }

  zerarPartida() {
    this.pararFase();
    this.fase = 'espera';
    this.rodada = 0;
    this.letra = null;
    this.usadas = [];
    this.participantes = [];
    this.sorteio = null;
    this.stop = null;
    this.conferencia = null;
    this.placar = null;
    for (const j of this.jogadores.values()) this.zerarJogador(j);
  }

  zerarJogador(j) {
    Object.assign(j, { pontos: 0, pronto: false, boas: 0, unicas: 0, stops: 0, brancos: 0, anuladas: 0, dedos: null, respostas: {} });
  }

  // ---------- relógio ----------

  agendar(nome, ms, fn) {
    this.cancelar(nome);
    const real = ms * this.escala;
    this.relogios[nome] = { fim: Date.now() + real, id: setTimeout(() => { delete this.relogios[nome]; fn(); }, real) };
  }

  cancelar(nome) {
    if (this.relogios[nome]) clearTimeout(this.relogios[nome].id);
    delete this.relogios[nome];
  }

  restante(nome) {
    const r = this.relogios[nome];
    return r ? Math.max(0, r.fim - Date.now()) : null;
  }

  pararFase() { this.cancelar('fase'); this.cancelar('voto'); this.cancelar('trava'); }

  mudarFase(fase, ms, fn) {
    this.fase = fase;
    this.duracao = ms ? ms * this.escala : null;
    if (ms) this.agendar('fase', ms, fn); else this.cancelar('fase');
    this.avisar();
  }

  encerrar() { for (const n of Object.keys(this.relogios)) this.cancelar(n); }

  // ---------- sala online ----------

  /** Define nome e senha. Senha vazia deixa a sala aberta. */
  identificar({ nome, senha }) {
    if (nome !== undefined) this.nome = limparEntrada(nome, 24).trim() || this.nome;
    if (senha !== undefined) {
      const s = typeof senha === 'string' ? senha.trim() : '';
      if (s && (s.length < 4 || s.length > 12)) return erro('A senha precisa ter de 4 a 12 caracteres.');
      if (s !== this.senha) this.convite = segredo(); // convites antigos deixam de valer
      this.senha = s;
    }
    this.avisar();
    return {};
  }

  podeEntrar({ senha, convite } = {}) {
    if (!this.senha) return true;
    return (typeof convite === 'string' && convite === this.convite) || (typeof senha === 'string' && senha.trim() === this.senha);
  }

  /** O que a lista pública mostra. Nunca leva a senha nem o convite. */
  resumo() {
    return {
      codigo: this.codigo, nome: this.nome, privada: !!this.senha,
      anfitriao: this.jogadores.get(this.anfitriaoId)?.nome || '',
      jogadores: this.jogadores.size, maximo: MAX_JOGADORES,
      jogando: this.fase !== 'espera' && this.fase !== 'final', rodada: this.rodada, rodadas: this.config.rodadas,
    };
  }

  /** Cada um avisa no lobby que pode começar. */
  marcarLobby(id, pronto) {
    if (this.fase !== 'espera') return erro('A partida já começou.');
    this.jogadores.get(id).pronto = pronto === true;
    this.avisar();
    return {};
  }

  faltamProntos() {
    if (!this.config.distancia) return 0;
    return [...this.jogadores.values()].filter((j) => j.conectado && !j.pronto && j.id !== this.anfitriaoId).length;
  }

  // ---------- jogadores ----------

  entrar({ nome, cor, avatar } = {}) {
    nome = limparEntrada(nome, MAX_NOME).trim();
    if (!nome) return erro('Escreva seu nome para entrar.');
    if (this.jogadores.size >= MAX_JOGADORES) return erro('A sala já está cheia (10 jogadores).');
    const outros = [...this.jogadores.values()];
    if (outros.some((j) => j.nome.toLowerCase() === nome.toLowerCase())) return erro('Já tem alguém com esse nome. Use outro.');
    // Cor e avatar repetidos trocam sozinhos pelo próximo livre.
    const livre = (valor, campo, total) => {
      let v = Number.isInteger(valor) && valor >= 0 && valor < total ? valor : 0;
      while (outros.some((j) => j[campo] === v)) v = (v + 1) % total;
      return v;
    };
    const j = {
      id: `j${this.proximoId++}`, segredo: segredo(), nome,
      cor: livre(cor, 'cor', CORES), avatar: livre(avatar, 'avatar', AVATARES),
      conectado: true,
    };
    this.zerarJogador(j);
    this.jogadores.set(j.id, j);
    if (this.online && !this.nome) this.nome = `Sala de ${nome}`; // sala aberta na TV ganha o nome de quem comanda
    if (!this.anfitriaoId) this.anfitriaoId = j.id;
    this.avisar();
    return { id: j.id, segredo: j.segredo };
  }

  voltar(segredoJogador) {
    const j = [...this.jogadores.values()].find((x) => x.segredo === segredoJogador);
    if (!j) return null;
    j.conectado = true;
    const dono = this.jogadores.get(this.anfitriaoId);
    if (j.id === this.anfitriaoId) this.cancelar('anfitriao');
    else if (!dono?.conectado && !this.relogios.anfitriao) this.anfitriaoId = j.id;
    this.avisar();
    return j;
  }

  desconectar(id) {
    const j = this.jogadores.get(id);
    if (!j) return;
    j.conectado = false;
    if (id === this.anfitriaoId) this.agendar('anfitriao', T.anfitriao, () => { this.trocarAnfitriao(); this.avisar(); });
    this.conferirSeTodosAgiram();
    this.avisar();
  }

  trocarAnfitriao() {
    const lista = [...this.jogadores.values()];
    const novo = lista.find((j) => j.conectado && j.id !== this.anfitriaoId);
    if (novo) this.anfitriaoId = novo.id;
    else if (!this.jogadores.has(this.anfitriaoId)) this.anfitriaoId = lista[0]?.id ?? null;
  }

  remover(id) {
    if (!this.jogadores.delete(id)) return;
    this.participantes = this.participantes.filter((p) => p !== id);
    if (this.conferencia) {
      for (const c of this.conferencia.categorias) c.respostas = c.respostas.filter((r) => r.id !== id);
      const v = this.conferencia.votacao;
      if (v && (v.alvo === id || v.autor === id)) this.terminarVotacao(false);
      else if (v) delete v.votos[id];
    }
    if (this.placar) this.placar.linhas = this.placar.linhas.filter((l) => l.id !== id);
    if (id === this.anfitriaoId) { this.cancelar('anfitriao'); this.trocarAnfitriao(); }
    if (!this.jogadores.size) { this.anfitriaoId = null; this.zerarPartida(); }
    else this.conferirSeTodosAgiram();
    this.avisar();
  }

  ativos() { return this.participantes.map((id) => this.jogadores.get(id)).filter((j) => j?.conectado); }

  /** Quem caiu não segura os outros. */
  conferirSeTodosAgiram() {
    if (!this.ativos().length) return;
    if (this.fase === 'dedos' && this.ativos().every((j) => j.dedos !== null)) this.revelar();
    if (this.fase === 'conferencia') {
      if (this.conferencia.votacao) this.conferirVotos();
      else this.conferirProntos();
    }
  }

  // ---------- configuração ----------

  configurar(m = {}) {
    if (this.fase !== 'espera') return erro('Só dá para mudar antes da partida.');
    const c = this.config;
    const ids = () => [...CATALOGO, ...c.proprias].map((x) => x.id);
    if (m.opcao) {
      const op = OPCOES.find((o) => o.id === m.opcao);
      if (!op?.valores.some(([v]) => v === m.valor)) return erro('Opção inválida.');
      c[op.id] = m.valor;
    } else if (m.alternar) {
      if (!ids().includes(m.alternar)) return erro('Categoria inválida.');
      if (c.categorias.includes(m.alternar)) c.categorias = c.categorias.filter((x) => x !== m.alternar);
      else if (c.categorias.length >= MAX_CATEGORIAS) return erro(`O máximo é ${MAX_CATEGORIAS} categorias.`);
      else c.categorias.push(m.alternar);
    } else if (m.criar !== undefined) {
      const nome = limparEntrada(m.criar, 24).trim();
      if (!nome) return erro('Escreva o nome da categoria.');
      if (c.proprias.length >= MAX_PROPRIAS) return erro(`Dá para criar até ${MAX_PROPRIAS} categorias.`);
      if ([...CATALOGO, ...c.proprias].some((x) => normalizar(x.nome) === normalizar(nome))) return erro('Essa categoria já existe.');
      if (c.categorias.length >= MAX_CATEGORIAS) return erro(`O máximo é ${MAX_CATEGORIAS} categorias. Desligue uma antes.`);
      const nova = { id: `propria${this.proximoId++}`, nome };
      c.proprias.push(nova);
      c.categorias.push(nova.id);
    } else if (m.apagar) {
      c.proprias = c.proprias.filter((x) => x.id !== m.apagar);
      c.categorias = c.categorias.filter((x) => ids().includes(x));
    } else if (m.preset === 'classico') {
      c.categorias = configPadrao().categorias;
    } else if (m.preset === 'nenhuma') {
      c.categorias = [];
    } else if (m.preset === 'sortear') {
      const todas = ids();
      c.categorias = [];
      while (c.categorias.length < 8) c.categorias.push(todas.splice(randomInt(todas.length), 1)[0]);
    } else return erro('Pedido inválido.');
    this.avisar();
    return {};
  }

  listaCategorias() {
    return [...CATALOGO, ...this.config.proprias].filter((c) => this.config.categorias.includes(c.id));
  }

  // ---------- partida ----------

  comecar({ forcar } = {}) {
    if (this.fase !== 'espera' && this.fase !== 'final') return erro('A partida já começou.');
    if (this.listaCategorias().length < MIN_CATEGORIAS) return erro(`Escolha pelo menos ${MIN_CATEGORIAS} categorias.`);
    if (this.fase === 'espera' && forcar !== true && this.faltamProntos()) return erro('Ainda tem gente que não está pronta.');
    this.zerarPartida();
    this.novaRodada();
    return {};
  }

  voltarParaEspera() {
    if (this.fase !== 'final') return erro('A partida ainda não acabou.');
    this.zerarPartida();
    this.avisar();
    return {};
  }

  novaRodada() {
    const presentes = [...this.jogadores.values()].filter((j) => j.conectado);
    this.participantes = (presentes.length ? presentes : [...this.jogadores.values()]).map((j) => j.id);
    this.rodada += 1;
    this.letra = null;
    this.stop = null;
    this.conferencia = null;
    this.placar = null;
    for (const j of this.jogadores.values()) { j.dedos = null; j.respostas = {}; }
    if (this.config.sorteio === 'dedos') this.mudarFase('dedos', T.dedos, () => this.revelar());
    else this.revelar();
  }

  escolherDedos(id, n) {
    const j = this.jogadores.get(id);
    if (this.fase !== 'dedos' || !this.participantes.includes(id)) return erro('Agora não dá para escolher.');
    if (!Number.isInteger(n) || n < 0 || n > 10) return erro('Escolha de 0 a 10.');
    j.dedos = n;
    this.avisar();
    this.conferirSeTodosAgiram();
    return {};
  }

  revelar() {
    const letras = letrasDisponiveis(this.usadas, this.config.kwy);
    const modo = this.config.sorteio;
    let passos;
    let maos = [];
    if (modo === 'dedos') {
      for (const id of this.participantes) { const j = this.jogadores.get(id); if (j) j.dedos ??= randomInt(11); }
      maos = this.participantes.map((id) => ({ id, dedos: this.jogadores.get(id)?.dedos ?? 0 }));
      passos = maos.reduce((s, m) => s + m.dedos, 0);
      if (passos === 0) {
        // Todo mundo pôs zero: mostra e repete.
        this.sorteio = { modo, letras, maos, passos: 0, tMaos: 2500, tPasso: 0 };
        this.mudarFase('sorteio', 3500, () => {
          for (const id of this.participantes) { const j = this.jogadores.get(id); if (j) j.dedos = null; }
          this.mudarFase('dedos', T.dedos, () => this.revelar());
        });
        return;
      }
    } else passos = letras.length + 1 + randomInt(letras.length);
    const tMaos = modo === 'dedos' ? 2600 : 400;
    const tPasso = Math.min(330, 6500 / passos);
    this.letra = contarAte(passos, letras);
    this.usadas = letras.length === 1 ? [this.letra] : [...this.usadas.filter((l) => !letras.includes(l)), this.letra];
    this.sorteio = { modo, letras, maos, passos, tMaos: tMaos * this.escala, tPasso: tPasso * this.escala };
    this.mudarFase('sorteio', tMaos + tPasso * passos + 1800, () => {
      this.mudarFase('preparar', T.preparar, () => this.escrever());
    });
  }

  escrever() {
    this.mudarFase('escrita', this.config.tempo * 1000, () => this.pararEscrita(null));
  }

  podeReceber() { return this.fase === 'escrita' || (this.fase === 'stop' && !this.stop.fechado); }

  guardarRespostas(id, respostas) {
    if (!this.podeReceber() || !this.participantes.includes(id)) return erro('O tempo acabou.');
    if (!respostas || typeof respostas !== 'object') return erro('Pedido inválido.');
    const j = this.jogadores.get(id);
    for (const c of this.config.categorias) {
      if (Object.prototype.hasOwnProperty.call(respostas, c)) j.respostas[c] = limparEntrada(respostas[c], MAX_RESPOSTA);
    }
    if (this.fase === 'escrita') this.avisar(true);
    return {};
  }

  preenchidos(j) {
    return this.listaCategorias().filter((c) => comecaCom(j.respostas[c.id], this.letra, c.artigo)).length;
  }

  gritarStop(id, respostas) {
    if (this.fase !== 'escrita') return erro('Alguém apertou antes!');
    if (!this.participantes.includes(id)) return erro('Você entra na próxima rodada.');
    this.guardarRespostas(id, respostas);
    const j = this.jogadores.get(id);
    if (this.preenchidos(j) < this.listaCategorias().length) return erro('Ainda falta preencher alguma categoria.');
    j.stops += 1;
    this.pararEscrita(id);
    return {};
  }

  /** O anfitrião só encerra na mão quando a partida não tem limite de tempo. */
  encerrarEscrita() {
    if (this.fase !== 'escrita' || this.config.tempo) return erro('Agora não dá.');
    this.pararEscrita(null);
    return {};
  }

  pararEscrita(quem) {
    const extra = quem ? this.config.tempoStop * 1000 : 0;
    this.stop = { quem, escrevendo: extra > 0, fechado: false };
    // Depois de travar a tela, uma folga curta recebe o que ainda está no ar.
    const travar = () => {
      this.stop.escrevendo = false;
      this.agendar('trava', this.config.distancia ? T.folgaLonge : T.folga, () => { this.stop.fechado = true; });
      this.avisar();
    };
    this.mudarFase('stop', extra + T.telaStop, () => this.iniciarConferencia());
    if (extra) this.agendar('trava', extra, travar); else travar();
  }

  // ---------- conferência ----------

  iniciarConferencia() {
    this.conferencia = {
      indice: 0,
      votacao: null,
      categorias: this.listaCategorias().map((c) => ({
        ...c,
        respostas: this.participantes.map((id) => ({
          id, texto: (this.jogadores.get(id)?.respostas[c.id] || '').trim(), anulada: false, julgada: false, grupo: null,
        })),
      })),
    };
    this.abrirCategoria();
  }

  categoriaAtual() { return this.conferencia.categorias[this.conferencia.indice]; }

  pontuar(cat) { return pontuarCategoria(cat.respostas, { letra: this.letra, artigo: cat.artigo, bonus: this.config.bonus }); }

  abrirCategoria() {
    this.conferencia.prontos = [];
    this.conferencia.resultado = null;
    const vazia = this.categoriaAtual().respostas.every((r) => !r.texto);
    this.mudarFase('conferencia', vazia ? T.conferenciaVazia : T.conferencia, () => this.avancarCategoria());
  }

  avancarCategoria() {
    if (this.fase !== 'conferencia' || this.conferencia.votacao) return erro('Espere a votação terminar.');
    if (this.conferencia.indice + 1 < this.conferencia.categorias.length) {
      this.conferencia.indice += 1;
      this.abrirCategoria();
    } else this.mostrarPlacar();
    return {};
  }

  marcarPronto(id) {
    if (this.fase !== 'conferencia' || !this.participantes.includes(id)) return erro('Agora não dá.');
    if (!this.conferencia.prontos.includes(id)) this.conferencia.prontos.push(id);
    this.avisar();
    this.conferirProntos();
    return {};
  }

  conferirProntos() {
    const c = this.conferencia;
    if (c.votacao || c.resultado) return;
    if (this.ativos().every((j) => c.prontos.includes(j.id))) this.avancarCategoria();
  }

  /** Todas as respostas iguais a esta (mesma palavra ou juntadas pelo anfitrião). */
  iguais(r) {
    const cat = this.categoriaAtual();
    const c = (x) => x.grupo ?? chave(x.texto, cat.artigo);
    return cat.respostas.filter((x) => x === r || (!x.anulada && c(x) === c(r)));
  }

  eleitores(alvo) { return this.ativos().filter((j) => j.id !== alvo); }

  contestar(autor, alvo) {
    if (this.fase !== 'conferencia' || !this.participantes.includes(autor)) return erro('Agora não dá.');
    const c = this.conferencia;
    if (c.votacao) return erro('Já tem uma votação aberta.');
    if (autor === alvo) return erro('Você não pode contestar a própria resposta.');
    const r = this.categoriaAtual().respostas.find((x) => x.id === alvo);
    if (!r || r.anulada || r.julgada || !comecaCom(r.texto, this.letra, this.categoriaAtual().artigo)) return erro('Essa resposta não pode ser contestada.');
    if (this.iguais(r).some((x) => x.id === autor)) return erro('Você escreveu a mesma resposta!');
    // Com só dois na disputa, quem decide é o dono da resposta.
    const dono = this.jogadores.get(alvo);
    const modo = this.eleitores(alvo).length < 2 && dono.conectado ? 'dono' : 'todos';
    c.pausado = this.restante('fase') ?? 0;
    this.cancelar('fase');
    c.resultado = null;
    c.votacao = { alvo, autor, modo, votos: modo === 'todos' ? { [autor]: true } : {} };
    this.agendar('voto', T.voto, () => this.terminarVotacao(this.apurar()));
    this.avisar();
    this.conferirVotos();
    return {};
  }

  podeVotar(id) {
    const v = this.conferencia?.votacao;
    if (!v) return false;
    return v.modo === 'dono' ? id === v.alvo : id !== v.alvo && this.participantes.includes(id);
  }

  votar(id, anular) {
    if (this.fase !== 'conferencia' || !this.podeVotar(id) || typeof anular !== 'boolean') return erro('Você não vota nesta.');
    this.conferencia.votacao.votos[id] = anular;
    this.avisar();
    this.conferirVotos();
    return {};
  }

  apurar() { return votacaoAnula(Object.values(this.conferencia.votacao.votos)); }

  conferirVotos() {
    const v = this.conferencia.votacao;
    const faltam = v.modo === 'dono'
      ? !(v.alvo in v.votos)
      : this.eleitores(v.alvo).some((j) => !(j.id in v.votos));
    if (!faltam) this.terminarVotacao(this.apurar());
  }

  terminarVotacao(anulou) {
    const c = this.conferencia;
    if (!c.votacao) return;
    this.cancelar('voto');
    const r = this.categoriaAtual().respostas.find((x) => x.id === c.votacao.alvo);
    if (r) for (const x of this.iguais(r)) { x.julgada = true; x.anulada = anulou; }
    c.resultado = { alvo: c.votacao.alvo, anulou };
    c.votacao = null;
    const sobra = Math.max(c.pausado / this.escala, 6000);
    this.mudarFase('conferencia', T.resultadoVoto, () => {
      c.resultado = null;
      this.mudarFase('conferencia', sobra, () => this.avancarCategoria());
      this.conferirProntos();
    });
  }

  /** Junta grafias diferentes da mesma resposta; lista vazia desfaz tudo. */
  juntar(ids) {
    if (this.fase !== 'conferencia' || !Array.isArray(ids)) return erro('Agora não dá.');
    const cat = this.categoriaAtual();
    if (!ids.length) for (const r of cat.respostas) r.grupo = null;
    else {
      const validas = cat.respostas.filter((r) => ids.includes(r.id) && !r.anulada && comecaCom(r.texto, this.letra, cat.artigo));
      if (validas.length < 2) return erro('Escolha pelo menos duas respostas.');
      const grupo = `g${this.proximoId++}`;
      for (const r of validas) r.grupo = grupo;
    }
    this.avisar();
    return {};
  }

  // ---------- placar ----------

  mostrarPlacar() {
    const antes = classificar([...this.jogadores.values()]);
    const ganhos = new Map();
    for (const cat of this.conferencia.categorias) {
      for (const p of this.pontuar(cat)) {
        const j = this.jogadores.get(p.id);
        if (!j) continue;
        ganhos.set(p.id, (ganhos.get(p.id) || 0) + p.pontos);
        j.pontos += p.pontos;
        if (p.pontos >= 10) { j.boas += 1; j.unicas += 1; }
        if (p.situacao === 'branco') j.brancos += 1;
        if (p.situacao === 'anulada') j.anuladas += 1;
      }
    }
    const depois = classificar([...this.jogadores.values()]);
    this.placar = {
      linhas: depois.map(({ id, posicao }) => ({
        id, posicao, ganho: ganhos.get(id) || 0,
        ordemAntes: antes.findIndex((a) => a.id === id),
      })),
    };
    this.conferencia = null;
    this.mudarFase('placar', T.placar, () => this.depoisDoPlacar());
  }

  depoisDoPlacar() {
    if (this.fase !== 'placar') return erro('Agora não dá.');
    if (this.rodada < this.config.rodadas) this.novaRodada();
    else { this.placar.premios = this.premios(); this.mudarFase('final', 0); }
    return {};
  }

  premios() {
    const lista = [];
    const premio = (campo, titulo, texto) => {
      const max = Math.max(...[...this.jogadores.values()].map((j) => j[campo]));
      if (max > 0) lista.push({ titulo, texto: texto(max), ids: [...this.jogadores.values()].filter((j) => j[campo] === max).map((j) => j.id) });
    };
    const s = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
    premio('unicas', 'Cabeça de dicionário', (n) => s(n, 'resposta única', 'respostas únicas'));
    premio('stops', 'Dedo mais rápido', (n) => s(n, 'STOP', 'STOPs'));
    premio('brancos', 'Deu branco', (n) => s(n, 'campo vazio', 'campos vazios'));
    premio('anuladas', 'Inventor de palavras', (n) => s(n, 'resposta anulada', 'respostas anuladas'));
    return lista;
  }

  // ---------- estado enviado para as telas ----------

  estado() {
    const f = this.fase;
    const e = {
      codigo: this.codigo, sala: { nome: this.nome, online: this.online, privada: !!this.senha, convite: this.senha ? this.convite : null }, fase: f, rodada: this.rodada, config: this.config,
      categorias: this.listaCategorias(),
      restante: this.restante('fase'), duracao: this.duracao,
      letra: ['espera', 'dedos', 'sorteio'].includes(f) ? null : this.letra,
      jogadores: [...this.jogadores.values()].map((j) => ({
        id: j.id, nome: j.nome, cor: j.cor, avatar: j.avatar, pontos: j.pontos, conectado: j.conectado,
        anfitriao: j.id === this.anfitriaoId,
        participa: f === 'espera' || this.participantes.includes(j.id),
        escolheu: j.dedos !== null, pronto: j.pronto,
        preenchidos: f === 'escrita' ? this.preenchidos(j) : 0,
      })),
    };
    if (f === 'stop') e.stop = { quem: this.stop.quem, escrevendo: this.stop.escrevendo };
    if (f === 'conferencia') {
      const c = this.conferencia;
      const cat = this.categoriaAtual();
      const pontos = new Map(this.pontuar(cat).map((p) => [p.id, p]));
      e.conferencia = {
        indice: c.indice, total: c.categorias.length, id: cat.id, nome: cat.nome, prontos: c.prontos, resultado: c.resultado,
        votacao: c.votacao && { ...c.votacao, restante: this.restante('voto') },
        juntou: cat.respostas.some((r) => r.grupo),
        respostas: cat.respostas.map((r) => ({
          id: r.id, texto: r.texto, julgada: r.julgada,
          situacao: pontos.get(r.id).situacao, pontos: pontos.get(r.id).pontos,
        })),
      };
    }
    if (f === 'placar' || f === 'final') e.placar = this.placar;
    return e;
  }

  estadoTV() {
    const e = this.estado();
    e.sala.senha = this.senha; // a TV mostra para quem está na frente dela
    if (this.fase === 'sorteio') e.sorteio = this.sorteio;
    return e;
  }

  estadoJogador(id) {
    const j = this.jogadores.get(id);
    const e = this.estado();
    e.eu = id;
    e.meusDedos = j.dedos;
    if (id === this.anfitriaoId) e.sala.senha = this.senha;
    // Sem TV por perto, o próprio celular mostra o sorteio.
    if (this.fase === 'sorteio' && this.config.distancia) e.sorteio = this.sorteio;
    if (this.fase === 'escrita' || this.fase === 'stop' || this.fase === 'preparar') e.minhasRespostas = j.respostas;
    if (e.conferencia?.votacao) e.conferencia.votacao.possoVotar = this.podeVotar(id);
    return e;
  }
}
