// A TV é sempre a tela do jogo, nunca um jogador. Aqui se descobre quem é TV pelo nome do navegador.
const NOMES = /smart-?tv|smarttv|google ?tv|android tv|appletv|apple tv|hbbtv|netcast|web0s|webos\.tv|viera|bravia|aquos|vidaa|crkey|roku|\baft[a-z0-9]+|mitv|mibox|shield android|tv bro|beyondtv|\btv build/i;

export function ehTV(navegador) {
  const n = String(navegador || '');
  if (NOMES.test(n)) return true; // Android TV, Google TV, Fire TV, webOS (LG), Roku e outras
  if (/tizen/i.test(n)) return !/mobile|sm-[rzw]\d|watch/i.test(n); // Samsung, menos relógio e celular
  return /android[^)]*\btv\b/i.test(n); // modelos com "TV" no nome
}

/** Navegador de TV que se disfarça de celular: diz que é Android, mas não tem tela de toque. */
export const pareceTV = (navegador, toques) => ehTV(navegador) || (/android/i.test(navegador) && toques === 0);
