import { PADRAO } from './categorias.js';

// Opções que o anfitrião pode mudar. O servidor só aceita os valores listados.
export const OPCOES = [
  { id: 'distancia', nome: 'Onde estão os jogadores', valores: [[false, 'Na frente da TV'], [true, 'Cada um na sua casa']] },
  { id: 'rodadas', nome: 'Rodadas', valores: [[3, '3'], [5, '5'], [8, '8'], [10, '10']] },
  { id: 'tempo', nome: 'Tempo por rodada', valores: [[60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min'], [0, 'Sem limite']] },
  { id: 'sorteio', nome: 'Sorteio da letra', valores: [['dedos', 'Adedonha (dedos)'], ['roleta', 'Roleta']] },
  { id: 'tempoStop', nome: 'Tempo após o STOP', valores: [[0, 'Na hora'], [1, '1 s'], [3, '3 s'], [5, '5 s']] },
  { id: 'kwy', nome: 'Letras K, W e Y', valores: [[false, 'Não'], [true, 'Sim']] },
  { id: 'bonus', nome: 'Bônus de 15 pontos', valores: [[true, 'Sim'], [false, 'Não']] },
];

export function configPadrao() {
  return {
    distancia: false,
    rodadas: 5, tempo: 120, sorteio: 'dedos', tempoStop: 1, kwy: false, bonus: true,
    categorias: [...PADRAO],
    proprias: [],
  };
}
