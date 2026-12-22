// Único lugar com endereço, porta e limites do jogo.
export const PORTA = Number(process.env.PORT) || 3000;
// Endereço na internet. No Render ele já vem pronto; em casa fica vazio e o jogo usa o IP do computador.
export const ENDERECO_PUBLICO = process.env.ENDERECO_PUBLICO || process.env.RENDER_EXTERNAL_URL || '';
export const MAX_SALAS = Number(process.env.MAX_SALAS) || 50;
