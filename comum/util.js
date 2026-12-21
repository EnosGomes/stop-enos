export const $ = (s, onde = document) => onde.querySelector(s);
const MAPA = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Todo texto digitado passa por aqui antes de ir para a tela. */
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => MAPA[c]);
/** Só mexe na tela quando o conteúdo mudou. */
export function pintar(el, html) {
  if (el._html === html) return false;
  el._html = html;
  el.innerHTML = html;
  return true;
}
export const SITUACOES = { branco: 'em branco', letra: 'letra errada', anulada: 'anulada', repetida: 'repetida', unica: 'única', sozinha: 'só você!' };
export const minutos = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
