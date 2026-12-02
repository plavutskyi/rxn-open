---
{
  "slug": "how-to-show-your-trades-on-stream-with-obs",
  "locale": "pt",
  "of": "2d7530033a92585c",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:53:03Z"
  },
  "title": "Como mostrar suas operações ao vivo na sua live com um overlay da RXN no OBS",
  "description": "Crie um link da sua conta no terminal e adicione ao OBS: posições abertas em porcentagem, a escada e suas últimas operações, com tamanhos e carteira ocultos.",
  "lead": null,
  "imageAlt": "O overlay de stream da RXN em ângulo no céu noturno, com seus cartões sobre o terminal que ele transmite.",
  "corrections": []
}
---
Nesta lição você coloca no OBS um overlay ao vivo da sua conta: suas posições abertas em porcentagem, a escada do mercado em que você opera e suas últimas operações.

Tamanhos, dólares e sua carteira ficam ocultos, a menos que você desligue isso. Você precisa de um computador e de uma carteira conectada.

```step stream-button
Clique em Ao vivo, a antena ao lado do mercado. | O topo do terminal com Ao vivo ao lado do mercado, marcado com (1).
```

```step stream-make
Deixe Ocultar tamanhos, dólares e carteira ligado e clique em Assinar e criar link. | A janela Modo stream com Assinar e criar link, marcada com (2).
```

```step stream-copy
Clique em Copiar link. | A janela abaixo do seu link, que fica oculto na tela, com Copiar link marcado com (3).
```

```step stream-obs
No OBS adicione uma fonte de navegador, cole o link e defina o tamanho. | O overlay como o OBS o desenha sobre uma live, marcado com (4).
```

```step stream-off
Clique em Desligar link quando não precisar mais dele. | A janela com Desligar link, marcada com (5).
```

```details O que o overlay mostra, com que frequência, e o que fica oculto
- **O tamanho**: 1920 por 1080 para uma live horizontal, 1080 por 1920 para uma vertical. O fundo é transparente: só os cartões aparecem sobre a sua live.
- **Oculto**: com Ocultar tamanhos, dólares e carteira ligado, o quadro mostra mercados, lados e porcentagens, marca suas ordens na escada sem tamanhos e dá os horários das operações até o minuto. Desligado, ele acrescenta tamanhos, dólares, entrada, alavancagem, horários exatos e a carteira abreviada.
- **O que ainda pode levar até você**: o feed público de operações da Hyperliquid cita as duas carteiras de cada operação, então algumas operações do overlay cruzadas por mercado, lado e minuto ainda podem levar à sua carteira.
- **Quem lê o quê**: o servidor da RXN lê sua conta nos dados públicos da Hyperliquid pelo endereço, sem nenhuma chave, e o overlay pede a ele um quadro novo a cada 2 segundos. A página por trás do link nunca recebe o endereço da sua carteira.
- **O que você assina**: palavras que dizem que esta conta é sua, e nada mais. Sem transação, sem aprovação, sem gás.
- **Um link por conta**: um novo desliga o anterior. Guarde-o só para você, como uma chave de transmissão: quem abrir verá o mesmo overlay.
- **A porcentagem** de uma posição é o retorno sobre a margem antes das taxas, como em Posições.
```

```wrong O que pode dar errado
Não há Ao vivo ao lado do mercado | Conecte sua carteira num computador: o overlay é criado lá, e o celular não tem Ao vivo.
O overlay diz Reconectando… | O servidor da RXN está esperando a resposta da Hyperliquid. O último quadro fica na tela, e o overlay continua sozinho.
O overlay diz Ao vivo · mais lento | Muitos overlays estão ao vivo ao mesmo tempo, então cada um é lido com menos frequência. O quadro continua se movendo nesse ritmo.
```

O overlay mostra o que a sua conta fez, não uma recomendação para quem assiste. Perps com alavancagem podem fazer você perder sua margem rápido, na live ou fora dela.

## De onde vêm os números

[Docs da RXN: modo stream](https://rxn.gg/docs/portfolio#stream), com o passo a passo para adicionar o link ao OBS. Esta lição explica como a RXN funciona; não é uma recomendação para operar.
