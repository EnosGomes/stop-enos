# STOP! (Adedonha)

A TV mostra o jogo e cada pessoa escreve no próprio celular. De 2 a 10 jogadores; sozinho, funciona como treino.

## Como jogar

1. Instale o [Node.js](https://nodejs.org) (versão 18 ou mais nova) no computador.
2. **No Windows:** dê dois cliques em `iniciar.bat`. Na primeira vez ele baixa o que falta, então precisa de internet.
   **Em outro sistema, ou pelo terminal:** abra a pasta e rode `npm install` e depois `npm start`.
3. Abra `http://localhost:3000/tv` no computador e clique em **Começar**.
4. Com o celular no **mesmo Wi-Fi**, aponte a câmera para o QR Code.
5. O primeiro a entrar é o anfitrião: escolhe categorias e regras e começa a partida.

Depois de instalado, o jogo não precisa de internet.

## O celular não abre a página?

- Confira se o celular está no mesmo Wi-Fi do computador, e não no 4G/5G nem em uma rede de visitantes.
- Se a TV mostrar **Trocar endereço**, clique e tente o próximo QR Code.
- No Windows, libere o Node.js no firewall: **Segurança do Windows > Firewall e proteção de rede > Permitir um aplicativo pelo firewall**. Marque **Node.js** em **Redes privadas**. Confira também se o seu Wi-Fi está marcado como rede privada.
- Se a porta 3000 já estiver em uso, mude `PORTA` em `config.js`. O `iniciar.bat` abre a 3000, então nesse caso abra o endereço novo na mão.

## Pontos

| Situação | Pontos |
| --- | --- |
| Só você teve resposta válida na categoria | 15 |
| Resposta que ninguém repetiu | 10 |
| Resposta repetida | 5 |
| Em branco, letra errada ou anulada | 0 |

## Pastas

- `regras`: letras, categorias, opções e pontos, sem rede nem tela
- `servidor`: salas, relógio, votos e QR Code
- `tv`: tela grande, que também funciona com as setas do controle
- `celular`: tela de quem joga
- `comum`: fontes, desenhos e sons
- `testes`: rode com `npm test`

Para acrescentar uma categoria fixa, edite `regras/categorias.js`. Para um endereço na internet no futuro, use `config.js`.
