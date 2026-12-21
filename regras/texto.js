// Limpeza e comparação das palavras. Usado pelo servidor e pelo celular.

export const MAX_RESPOSTA = 40;
export const MAX_NOME = 14;

const ARTIGO = /^(os|as|o|a|um|uma|the) (?=\S)/;

/** "  Água-de-Coco " vira "agua de coco". */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function semArtigo(textoNormalizado) {
  return textoNormalizado.replace(ARTIGO, '');
}

/** A palavra serve para a letra? Precisa ter pelo menos 2 caracteres. */
export function comecaCom(texto, letra, aceitaArtigo = false) {
  const limpo = normalizar(texto);
  const alvo = String(letra).toLowerCase();
  if (limpo.length < 2) return false;
  if (limpo[0] === alvo) return true;
  return aceitaArtigo && semArtigo(limpo)[0] === alvo;
}

/** Duas respostas com a mesma chave contam como repetidas. */
export function chave(texto, aceitaArtigo = false) {
  const limpo = normalizar(texto);
  return (aceitaArtigo ? semArtigo(limpo) : limpo).replace(/ /g, '');
}

/** Texto puro de uma linha só, sem espaços sobrando e com tamanho limitado. */
export function limparEntrada(texto, maximo) {
  if (typeof texto !== 'string') return '';
  const linha = texto.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trimStart();
  return Array.from(linha).slice(0, maximo).join('');
}
