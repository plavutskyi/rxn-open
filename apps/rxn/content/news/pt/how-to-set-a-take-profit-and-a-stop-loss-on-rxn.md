---
{
  "slug": "how-to-set-a-take-profit-and-a-stop-loss-on-rxn",
  "locale": "pt",
  "of": "5867009a7b0ee64f",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Como definir take profit e stop loss na RXN e dimensionar a operação pelo risco",
  "description": "Digite quanto aceita perder, defina o take profit e o stop loss e deixe a boleta calcular o tamanho. Depois defina saídas numa posição que você já tem, inteira ou em partes.",
  "lead": null,
  "imageAlt": "A boleta da RXN em ângulo no céu noturno: um tamanho pelo risco com take profit e stop loss, e as linhas deles no gráfico.",
  "corrections": []
}
---
Nesta lição você dimensiona uma operação pela perda que aceita no stop e define o take profit e o stop loss antes de abri-la. Depois define saídas numa posição que já tem.

Com «Risco», você diz quanto pode perder, e a boleta calcula o tamanho a partir do seu stop loss.

```step exit-risk
Toque em «Avançado» no topo da boleta, depois em «Risco», e digite quanto aceita perder. | A boleta com «Avançado» e «Risco» escolhidos e «Pode perder» digitado, marcada com (1).
```

```step exit-prices
Digite o seu take profit em TP e o seu stop loss em SL. | TP e SL digitados, cada um com a distância até o preço, marcada com (2).
```

Os dois preços vão com a ordem, para a parte que ela abre.

```step exit-line
Leia o tamanho e a perda no stop acima do botão, e então toque nele. | A linha com o tamanho e a perda no SL, e o botão, marcada com (3).
```

```step exit-position
Numa posição que você tem, toque em «Adicionar TP/SL» na linha dela. | «Posições» com «Adicionar TP/SL» num long de BTC, marcada com (4).
```

```step exit-parts
Escolha «Inteira» ou «Em partes», digite os preços e toque em «Definir». | A janela de TP/SL em partes: dois take profits de metade cada, marcada com (5).
```

No celular, toque em «Long» ou «Short» no pé da tela de negociação: a mesma boleta abre como uma folha, e o cartão de cada posição tem o seu próprio TP/SL.

```details Como «Risco» dimensiona uma operação, e os números
- **Risco** é o que você perde se o stop loss for executado no preço dele: o movimento até o stop e as duas taxas. A boleta transforma isso num tamanho, e a linha acima do botão diz quanto você perde no stop.
- **Margem** dimensiona pelos USDC que você coloca, taxas incluídas; **Tamanho**, em moedas.
- **Em partes** define até 5 take profits ou stops numa posição, com partes que somam 100%. Em «Mais», na linha da posição, «Stop na entrada» leva o stop para a sua entrada mais as duas taxas.
- **Taxas**: um take profit ou um stop paga 0,02% à RXN, como um fechamento.
- **A checagem de custo**: quando as taxas de ida e volta, o impacto no preço e um dia de financiamento levariam mais de 10% da margem, a boleta recusa e pede menos alavancagem.
- Atrás do seu stop fica o Guard, ligado por padrão onde quer que uma posição possa ser liquidada.
```

```wrong O que pode dar errado
A boleta diz para definir um stop loss para dimensionar pelo risco | Digite o seu stop loss em SL: «Risco» calcula o tamanho a partir dele.
A boleta diz que taxas e um dia de financiamento levariam margem demais | Reduza a alavancagem: os mesmos custos passam a ser uma parte menor da margem.
O stop foi executado mais longe que o preço dele | Um stop é executado no próximo preço que houver: num mercado rápido, opere com tamanho menor.
```

Um stop não promete o seu preço: um salto além dele pode custar mais que o «Risco» que você definiu.

## De onde vêm os números

[Docs da RXN: ordens](https://rxn.gg/docs/trading#orders) e [Docs da RXN: ferramentas de posição](https://rxn.gg/docs/tools#position). Esta lição explica como a RXN funciona; não é uma recomendação para operar.
