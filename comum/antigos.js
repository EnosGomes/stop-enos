// Completa o que falta nos navegadores de TVs mais antigas (Tizen 5, webOS 5).
if (typeof globalThis === 'undefined') window.globalThis = window;
const por = (dono, nome, fn) => { if (!dono[nome]) Object.defineProperty(dono, nome, { value: fn, writable: true, configurable: true }); };
por(Array.prototype, 'flatMap', function flatMap(fn) { return [].concat(...this.map(fn)); });
por(Array.prototype, 'at', function at(i) { return this[i < 0 ? this.length + i : i]; });
por(Object, 'fromEntries', (pares) => { const o = {}; for (const [k, v] of pares) o[k] = v; return o; });
