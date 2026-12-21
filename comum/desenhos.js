// Avatares e mãos desenhados em SVG, no estilo rabisco de caderno.
export const CORES = ['#f2545b', '#3f8efc', '#2fae66', '#ffb627', '#9b5de5', '#ff7ac0', '#16b5c4', '#f4793b', '#8ac926', '#a47148'];

const T = 'stroke="#16224d" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"';
const rosto = (x, y) => `<circle cx="${x - 9}" cy="${y}" r="3.4" fill="#16224d"/><circle cx="${x + 9}" cy="${y}" r="3.4" fill="#16224d"/><path d="M${x - 8} ${y + 9}q8 9 16 0" fill="none" ${T}/>`;

// Turma do material escolar e das brincadeiras de rua.
const FORMAS = [
  ['Lápis', (c) => `<path d="M30 34 50 6l20 28v52H30z" fill="${c}" ${T}/><path d="M41 19 50 6l9 13z" fill="#16224d"/><path d="M30 34q10 8 20 0 10 8 20 0" fill="#fbe3bf" ${T}/><path d="M30 78h40v14H30z" fill="#ffc2cf" ${T}/>${rosto(50, 52)}`],
  ['Borracha', (c) => `<path d="M14 34q0-8 8-8h56q8 0 8 8v34q0 8-8 8H22q-8 0-8-8z" fill="#fff" ${T}/><path d="M34 26h44q8 0 8 8v34q0 8-8 8H34z" fill="${c}" ${T}/>${rosto(60, 47)}`],
  ['Caderno', (c) => `<path d="M24 12h58v78H24z" fill="${c}" ${T}/><path d="M16 24h14M16 40h14M16 56h14M16 72h14" ${T}/><path d="M38 22h36v13H38z" fill="#fff" ${T}/>${rosto(56, 54)}`],
  ['Mochila', (c) => `<path d="M36 22q0-14 14-14t14 14" fill="none" ${T}/><path d="M18 46q0-26 32-26t32 26v44H18z" fill="${c}" ${T}/><path d="M28 66h44v24H28z" fill="#fff" ${T}/><path d="M28 74h44" ${T}/>${rosto(50, 42)}`],
  ['Pião', (c) => `<path d="M50 8v12" ${T}/><path d="M12 40q0-20 38-20t38 20q0 20-38 48Q12 60 12 40z" fill="${c}" ${T}/><path d="M50 88v8" ${T}/><path d="M18 56q32 12 64 0" fill="none" ${T}/>${rosto(50, 36)}`],
  ['Pipa', (c) => `<path d="M50 4 86 42 50 82 14 42z" fill="${c}" ${T}/><path d="M50 82q-12 6 0 10t4 6" fill="none" ${T}/>${rosto(50, 38)}`],
  ['Bola', (c) => `<circle cx="50" cy="50" r="40" fill="${c}" ${T}/><path d="M50 10q-18 10-16 22M88 40q-14-2-20-14M20 76q12-2 16 12M80 76q-12-2-16 12" fill="none" ${T}/>${rosto(50, 50)}`],
  ['Tinta', (c) => `<path d="M36 8h28v16H36z" fill="#fff" ${T}/><path d="M26 24h48l10 18v48H16V42z" fill="${c}" ${T}/>${rosto(50, 58)}`],
  ['Peteca', (c) => `<path d="M34 52 22 10l18 12L50 4l10 18 18-12-12 42z" fill="#fff" ${T}/><path d="M22 66q0-18 28-18t28 18-28 26-28-8z" fill="${c}" ${T}/>${rosto(50, 66)}`],
  ['Sorvete', (c) => `<path d="M28 52h44L50 96z" fill="#f3c98b" ${T}/><path d="M20 46q0-36 30-36t30 36q0 10-10 8-6 8-14 0-6 8-14 0-6 6-12 0-10 2-10-8z" fill="${c}" ${T}/>${rosto(50, 32)}`],
];
export const NOMES_AVATARES = FORMAS.map((f) => f[0]);

export function avatar(j, tamanho) {
  const [nome, desenho] = FORMAS[j.avatar] || FORMAS[0];
  return `<span class="av" style="width:${tamanho};height:${tamanho}"><svg viewBox="0 0 100 100" role="img" aria-label="${nome}">${desenho(CORES[j.cor] || CORES[0])}</svg></span>`;
}

/** Uma mão com 0 a 5 dedos levantados. */
export function mao(n, cor = '#f3c9a5', espelhada = false) {
  const altura = [[24, 20], [40, 8], [56, 10], [72, 22]];
  const ordem = [1, 2, 0, 3]; // ordem em que os dedos sobem
  const dedos = altura.map(([x, y], i) => {
    const em = ordem.indexOf(i) < Math.min(n, 4);
    return em ? `<path d="M${x - 7} 62V${y + 7}q0-7 7-7t7 7V62z" fill="${cor}" ${T}/>` : `<path d="M${x - 7} 64V54q0-7 7-7t7 7V64z" fill="${cor}" ${T}/>`;
  }).join('');
  const polegar = n >= 5 ? `<path d="M20 74Q4 62 3 50q2-9 11-4 4 10 14 14z" fill="${cor}" ${T}/>` : '';
  return `<svg viewBox="0 0 90 112" ${espelhada ? 'style="transform:scaleX(-1)"' : ''} aria-hidden="true">${polegar}${dedos}<path d="M17 60h62v22q0 22-20 24H37q-20-2-20-24z" fill="${cor}" ${T}/>${n < 5 ? `<path d="M22 78q14-10 28-2" fill="none" ${T}/>` : ''}</svg>`;
}
export const maos = (n) => mao(Math.min(n, 5), undefined, true) + mao(Math.max(0, n - 5));
