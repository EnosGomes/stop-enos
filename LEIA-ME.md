# STOP! (Adedonha)

A TV mostra o jogo e cada pessoa escreve no próprio celular. De 2 a 10 jogadores; sozinho, funciona como treino.

## Jogar online, cada um na sua casa

1. Abra o endereço do jogo no celular. A página inicial mostra as **salas online**; as com cadeado pedem senha.
2. Toque em **Criar sala**, escolha se entra **qualquer pessoa** ou **só com senha** e mande o convite pelo WhatsApp. Quem recebe o convite não precisa digitar a senha.
3. No lobby, cada um toca em **Estou pronto**. Quando todos estiverem prontos, o anfitrião começa a partida.

Tudo aparece no próprio celular. Quem quiser ver em uma TV ou computador abre `/tv?sala=CÓDIGO`.

## Na TV (Android TV, LG webOS, Samsung Tizen)

Abra o endereço do jogo no navegador da TV. Ela vira sozinha a tela do jogo, com o QR Code; todos entram pelo celular, e o primeiro a entrar comanda a partida.

- **Jogar na mesma casa:** todos na frente da TV.
- **Criar sala online:** a TV mostra o jogo e os celulares podem estar em qualquer lugar. Com senha, a TV sorteia 4 números.
- **Mostrar uma sala online:** a TV acompanha uma sala que já existe.

## Jogar em casa, com a TV e o computador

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

## App para Android TV

`Stop-TV.apk` roda o jogo inteiro na TV: o servidor fica dentro do app e o computador não é necessário. TV e celulares precisam estar no mesmo Wi-Fi. Precisa de Android 7 ou mais novo.

- Código do app: pasta `android`. As telas e as regras são as mesmas da versão do computador.
- Para gerar o APK de novo: `npm install`, `pip install cryptography` e `DX_JAR=/caminho/dx.jar python3 android/ferramentas/montar_apk.py Stop-TV.apk`. A cada versão nova, aumente `versionCode` no `AndroidManifest.xml`.
- `android/chave` guarda a assinatura do app. **Não apague e não publique essa pasta**: sem ela, uma versão nova só instala depois de desinstalar a antiga.

## Publicar na internet (Render)

O arquivo `render.yaml` é a receita. No Render: **New > Blueprint**, escolha o repositório e confirme. Depois disso, o que entra na `master` é publicado sozinho quando os testes passam. Uma publicação encerra as partidas em andamento.
