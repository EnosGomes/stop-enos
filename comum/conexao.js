// Conversa com o servidor. "local" liga direto no motor quando ele roda na própria TV.
export function conectar({ url, local } = {}) {
  const ouvintes = {};
  const esperando = new Map();
  let ws = null; let proximo = 1; let demora = 400; let tentar = null; let ultimo = 0; let fechado = false;

  const s = {
    connected: false,
    on(ev, fn) { (ouvintes[ev] ||= []).push(fn); return s; },
    emit(ev, d, cb) {
      if (typeof d === 'function') { cb = d; d = undefined; }
      if (!s.connected) { cb?.({ erro: 'Sem conexão. Tentando voltar…' }); return; }
      const m = { e: ev, d };
      if (cb) { m.n = proximo; esperando.set(proximo++, cb); }
      mandar(JSON.stringify(m));
    },
    connect() { if (!s.connected && !local) { clearTimeout(tentar); abrir(); } },
    close() { fechado = true; clearTimeout(tentar); clearInterval(pulso); ws?.close(); },
  };
  const avisar = (ev, d) => (ouvintes[ev] || []).forEach((fn) => fn(d));
  const receber = (texto) => {
    ultimo = Date.now();
    const m = JSON.parse(texto);
    if (m.n !== undefined) { const cb = esperando.get(m.n); esperando.delete(m.n); cb?.(m.d); } else if (m.e !== 'oi') avisar(m.e, m.d);
  };
  const subiu = () => { s.connected = true; demora = 400; ultimo = Date.now(); avisar('connect'); };
  let mandar = (t) => ws.send(t);

  function abrir() {
    if (ws && ws.readyState < 2) return;
    const este = new WebSocket(url);
    ws = este;
    este.onopen = subiu;
    este.onmessage = (ev) => receber(ev.data);
    este.onclose = () => {
      if (ws !== este) return;
      ws = null;
      const estava = s.connected;
      s.connected = false;
      for (const cb of esperando.values()) cb({ erro: 'A conexão caiu. Tente de novo.' });
      esperando.clear();
      if (estava) avisar('disconnect');
      if (!fechado) { tentar = setTimeout(abrir, demora); demora = Math.min(demora * 1.6, 3000); }
    };
  }
  // Sinal de vida: descobre rápido quando o Wi-Fi sumiu sem avisar.
  const pulso = local ? null : setInterval(() => {
    if (!s.connected) return;
    if (Date.now() - ultimo > 11000 && ws) { const velho = ws; velho.onclose(); velho.onclose = null; velho.onmessage = null; velho.close(); return; }
    s.emit('oi');
  }, 3500);

  if (local) {
    const c = local.conectar((texto) => setTimeout(() => receber(texto), 0));
    mandar = (t) => setTimeout(() => c.receber(t), 0);
    setTimeout(subiu, 0);
  } else abrir();
  return s;
}
export const enderecoWS = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
