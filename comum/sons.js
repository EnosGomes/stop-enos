// Todos os sons são gerados na hora, sem nenhum arquivo de áudio.
let ctx = null;
let saida = null;
let mudo = false;

export function ligarSom() {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  if (!ctx) { ctx = new A(); saida = ctx.createGain(); saida.gain.value = mudo ? 0 : 0.5; saida.connect(ctx.destination); }
  ctx.resume?.();
}
export function definirMudo(m) {
  mudo = m;
  if (saida) saida.gain.value = m ? 0 : 0.5;
  if (m) window.speechSynthesis?.cancel();
}

function nota(freq, quando = 0, dura = 0.15, tipo = 'triangle', vol = 0.4, ate = freq) {
  if (!ctx) return;
  const t = ctx.currentTime + quando;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = tipo; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, ate), t + dura);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  o.connect(g).connect(saida); o.start(t); o.stop(t + dura + 0.03);
}
function risco(quando = 0, dura = 0.12, freq = 3200, vol = 0.12) {
  if (!ctx) return;
  const n = Math.floor(ctx.sampleRate * dura);
  const b = ctx.createBuffer(1, n, ctx.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n);
  const s = ctx.createBufferSource(); const f = ctx.createBiquadFilter(); const g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(saida); s.start(ctx.currentTime + quando);
}

export const temSom = () => !!ctx && !mudo;
export const som = {
  entrou: () => { nota(420, 0, 0.1, 'sine', 0.5, 700); nota(880, 0.1, 0.16, 'sine', 0.4); },
  clique: () => nota(700, 0, 0.05, 'square', 0.12),
  passo: (i) => nota(330 + (i % 23) * 22, 0, 0.07, 'triangle', 0.4),
  mao: (i) => nota(240 + i * 40, 0, 0.12, 'sine', 0.45, 420 + i * 40),
  letra: () => [523, 659, 784, 1047].forEach((f, i) => nota(f, i * 0.07, 0.35, 'triangle', 0.35)),
  conta: () => nota(520, 0, 0.18, 'triangle', 0.5),
  ja: () => { nota(1040, 0, 0.4, 'triangle', 0.5); risco(0.1, 0.25); },
  lapis: () => { risco(0, 0.08); risco(0.1, 0.1, 2700); },
  final: () => nota(980, 0, 0.07, 'square', 0.16),
  stop: () => { nota(1500, 0, 0.5, 'square', 0.2, 1350); nota(1580, 0, 0.5, 'square', 0.16, 1420); nota(120, 0, 0.5, 'sawtooth', 0.5, 60); },
  virar: () => risco(0, 0.28, 1500, 0.3),
  anulada: () => { risco(0, 0.18, 2000, 0.35); nota(300, 0.1, 0.35, 'sawtooth', 0.22, 110); },
  salva: () => { nota(660, 0, 0.12); nota(990, 0.12, 0.2); },
  ponto: () => { nota(880, 0, 0.08, 'sine', 0.35); nota(1320, 0.07, 0.12, 'sine', 0.3); },
  vitoria: () => [[523, 0], [523, 0.15], [523, 0.3], [698, 0.45], [880, 0.75], [784, 1.05], [880, 1.2], [1047, 1.4]].forEach(([f, t]) => { nota(f, t, 0.35, 'triangle', 0.4); nota(f / 2, t, 0.35, 'sine', 0.25); }),
};

/** Fala em português, se o aparelho tiver a voz instalada. */
export function falar(texto) {
  if (mudo || !window.speechSynthesis) return;
  const voz = speechSynthesis.getVoices().find((v) => /^pt/i.test(v.lang));
  if (!voz) return;
  const f = new SpeechSynthesisUtterance(texto);
  f.voice = voz; f.lang = voz.lang; f.rate = 1.1;
  speechSynthesis.cancel(); speechSynthesis.speak(f);
}
