// Único lugar com endereço e porta do jogo.
// No futuro, para jogar pela internet, basta definir ENDERECO_PUBLICO
// (exemplo: https://stop.seusite.com.br).
export const PORTA = Number(process.env.PORT) || 3000;
export const ENDERECO_PUBLICO = process.env.ENDERECO_PUBLICO || '';
