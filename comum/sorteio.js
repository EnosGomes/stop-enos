// Em que ponto está a contagem da adedonha. A TV e o celular mostram a mesma coisa ao mesmo tempo.
export function momento(s, passado) {
  const dedos = s.modo === 'dedos';
  const passo = Math.max(0, Math.min(s.passos, Math.floor((passado - s.tMaos) / (s.tPasso || 1)) + 1));
  return {
    dedos,
    vistas: dedos ? Math.min(s.maos.length, Math.floor(passado / (s.tMaos * 0.6 / s.maos.length)) + 1) : 0,
    somou: !dedos || passado > s.tMaos * 0.75,
    passo,
    atual: passo ? (passo - 1) % s.letras.length : -1,
    acabou: s.passos > 0 && passado > s.tMaos + s.tPasso * s.passos + 250,
  };
}
