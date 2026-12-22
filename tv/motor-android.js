// Dentro do app da TV, as salas rodam aqui mesmo. O Android só repassa as mensagens dos celulares.
import { Central } from '../servidor/central.js';
import { ordenarEnderecos } from '../servidor/enderecos.js';

const app = window.AppTV;
const celulares = new Map();
const central = new Central({
  bases: () => ordenarEnderecos(JSON.parse(app.enderecos())).map((ip) => `http://${ip}:${app.porta()}`),
});
window.motorLocal = central;
window.redeAbriu = (id) => celulares.set(id, central.conectar((texto) => app.enviar(id, texto)));
window.redeTexto = (id, texto) => celulares.get(id)?.receber(texto);
window.redeFechou = (id) => { celulares.get(id)?.caiu(); celulares.delete(id); };
app.pronta();
