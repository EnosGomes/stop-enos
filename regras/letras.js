const TODAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** Letras que ainda podem sair. Se todas já saíram, começa de novo. */
export function letrasDisponiveis(usadas, comKWY) {
  const base = TODAS.filter((l) => comKWY || !'KWY'.includes(l));
  const livres = base.filter((l) => !usadas.includes(l));
  return livres.length ? livres : base;
}

/** Conta o alfabeto como na adedonha: 1 é a primeira letra livre. */
export function contarAte(passos, letras) {
  return letras[(passos - 1) % letras.length];
}
