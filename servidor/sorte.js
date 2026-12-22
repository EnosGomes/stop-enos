// Números aleatórios que funcionam igual no Node e dentro da TV.
const bytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const segredo = () => [...bytes(16)].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Inteiro de 0 até max - 1. */
export function inteiro(max) {
  const limite = Math.floor(2 ** 32 / max) * max;
  let v;
  do v = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]; while (v >= limite);
  return v % max;
}
