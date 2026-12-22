// Todas as categorias do jogo. "artigo" aceita a letra com ou sem O/A no começo:
// "O Rei Leão" vale para O e para R.

export const GRUPOS = [
  {
    nome: 'Clássico',
    categorias: [
      { id: 'nome', nome: 'Nome' },
      { id: 'animal', nome: 'Animal' },
      { id: 'fruta', nome: 'Fruta' },
      { id: 'cor', nome: 'Cor' },
      { id: 'objeto', nome: 'Objeto' },
      { id: 'comida', nome: 'Comida' },
      { id: 'novela', nome: 'Novela ou filme', artigo: true },
      { id: 'desenho', nome: 'Desenho', artigo: true },
      { id: 'cantor', nome: 'Cantor(a) ou banda', artigo: true },
      { id: 'ator', nome: 'Ator/Atriz' },
      { id: 'serie', nome: 'Série', artigo: true },
    ],
  },
  {
    nome: 'Extras',
    categorias: [
      { id: 'filme', nome: 'Filme', artigo: true },
      { id: 'cep', nome: 'CEP' },
      { id: 'profissao', nome: 'Profissão' },
      { id: 'carro', nome: 'Carro' },
      { id: 'marca', nome: 'Marca' },
      { id: 'time', nome: 'Time de futebol' },
      { id: 'brincadeira', nome: 'Brincadeira' },
      { id: 'banda', nome: 'Banda', artigo: true },
      { id: 'musica', nome: 'Música', artigo: true },
      { id: 'flor', nome: 'Flor ou planta' },
      { id: 'corpo', nome: 'Parte do corpo' },
      { id: 'instrumento', nome: 'Instrumento musical' },
      { id: 'personagem', nome: 'Personagem' },
    ],
  },
  {
    nome: 'Resenha',
    categorias: [
      { id: 'sogra', nome: 'Minha sogra é' },
      { id: 'desculpa', nome: 'Desculpa para faltar' },
      { id: 'apelido', nome: 'Apelido' },
      { id: 'briga', nome: 'Motivo de briga' },
    ],
  },
];

export const CATALOGO = GRUPOS.flatMap((g) => g.categorias);
export const PADRAO = GRUPOS[0].categorias.map((c) => c.id);
export const MIN_CATEGORIAS = 4;
export const MAX_CATEGORIAS = 16;
export const MAX_PROPRIAS = 4;
