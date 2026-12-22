# Stop (Adedonha)

Responda em português do Brasil, em linguagem simples.

- `regras/` e `servidor/sala.js`: regras do jogo. `servidor/central.js`: salas e mensagens. Rodam no Node e também dentro do app da TV, então não use módulos `node:` neles.
- `tv/`: tela grande. `celular/`: tela de quem joga. `comum/`: o que as duas usam.
- `android/`: app da TV. Ele leva uma cópia das telas, então mudança no jogo só chega nele com um APK novo.
- Rode `npm test` antes de enviar. Mudou regra, mude ou crie o teste.
- Teste telas em 360 px (celular) e 1920x1080 (TV).
- `android/chave/` nunca pode ir para o GitHub, que é público.
- O que entra na `master` é publicado no Render depois que os testes passam.
- A opção `distancia` liga o modo online: o celular mostra e toca o que seria da TV. Teste mudanças nos dois modos.
