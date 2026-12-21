import { chave, comecaCom } from './texto.js';

/**
 * Pontos de uma categoria.
 * respostas: [{ id, texto, anulada, grupo }]. "grupo" junta grafias diferentes.
 * Devolve [{ id, situacao, pontos }].
 */
export function pontuarCategoria(respostas, { letra, artigo = false, bonus = true }) {
  const chaves = new Map();
  for (const r of respostas) {
    if (!r.anulada && comecaCom(r.texto, letra, artigo)) {
      chaves.set(r.id, r.grupo ? `grupo:${r.grupo}` : chave(r.texto, artigo));
    }
  }
  const total = new Map();
  for (const c of chaves.values()) total.set(c, (total.get(c) || 0) + 1);

  return respostas.map((r) => {
    if (!r.texto.trim()) return { id: r.id, situacao: 'branco', pontos: 0 };
    if (r.anulada) return { id: r.id, situacao: 'anulada', pontos: 0 };
    if (!chaves.has(r.id)) return { id: r.id, situacao: 'letra', pontos: 0 };
    if (total.get(chaves.get(r.id)) > 1) return { id: r.id, situacao: 'repetida', pontos: 5 };
    if (bonus && chaves.size === 1 && respostas.length > 1) return { id: r.id, situacao: 'sozinha', pontos: 15 };
    return { id: r.id, situacao: 'unica', pontos: 10 };
  });
}

/** Classificação com empates: pontos e depois quantidade de respostas de 10 ou 15. */
export function classificar(jogadores) {
  const ordem = [...jogadores].sort((a, b) => b.pontos - a.pontos || b.boas - a.boas);
  let posicao = 0;
  return ordem.map((j, i) => {
    const antes = ordem[i - 1];
    if (!antes || antes.pontos !== j.pontos || antes.boas !== j.boas) posicao = i + 1;
    return { id: j.id, posicao };
  });
}

/** A votação anula? Só com maioria dos votos dados; empate mantém. */
export function votacaoAnula(votos) {
  const sim = votos.filter(Boolean).length;
  return sim > votos.length - sim;
}
