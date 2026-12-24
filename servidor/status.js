// Números para o painel do Tito Games. Só totais: nunca códigos de sala, nomes ou senhas.
const MEMORIA_MB = Number(process.env.LIMITE_MEMORIA_MB) || 512; // plano gratuito do Render
const CPU = Number(process.env.LIMITE_CPU) || 0.1;
const JANELA = 15000;

export function medidor() {
  let antes = process.cpuUsage(), quando = Date.now(), uso = 0;
  const relogio = setInterval(() => {
    const gasto = process.cpuUsage(antes), agora = Date.now();
    uso = (gasto.user + gasto.system) / 1000 / (agora - quando) / CPU;
    antes = process.cpuUsage(); quando = agora;
  }, JANELA);
  relogio.unref();
  return {
    parar: () => clearInterval(relogio),
    ler: () => ({
      memoriaMB: Math.round(process.memoryUsage().rss / 1048576), memoriaLimiteMB: MEMORIA_MB,
      cpu: Math.round(uso * 100) / 100, ligadoHaSegundos: Math.round(process.uptime()),
    }),
  };
}

export function rotasDoPainel(app, dados) {
  const maquina = medidor();
  const abrir = (r) => r.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  app.get('/status', (_q, r) => abrir(r).json({ ...dados(), maquina: maquina.ler() }));
  // O painel pergunta aqui primeiro: com o jogo dormindo, o Render responde sozinho e não acorda o servidor.
  app.get('/robots.txt', (_q, r) => abrir(r).type('text/plain').send('# jogo ligado\nUser-agent: *\nAllow: /\n'));
  return maquina;
}
