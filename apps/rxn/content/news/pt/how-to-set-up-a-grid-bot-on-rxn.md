---
{
  "slug": "how-to-set-up-a-grid-bot-on-rxn",
  "locale": "pt",
  "of": "7fd75f9d7170d6fd",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Como configurar um bot grid na RXN",
  "description": "Defina uma faixa, as linhas e os dólares por ordem, veja quanto o grid pode perder antes de começar, e então inicie e pare o grid. Cinco passos em telas reais.",
  "lead": null,
  "imageAlt": "O painel do grid da RXN em ângulo no céu noturno: a faixa, as linhas, os dólares por ordem e os três números.",
  "corrections": []
}
---
Nesta lição você configura um grid no computador: uma faixa, as linhas e os dólares por ordem. Depois vê quanto ele pode perder, inicia e para o grid.

Um grid coloca ordens reais na sua própria conta da Hyperliquid e funciona enquanto a RXN está aberta. O mesmo painel funciona no Simulado, com preços ao vivo e sem dinheiro: teste lá primeiro.

```step grid-open
Toque em «Avançado» no topo da boleta, depois em «Algos» e «Grid». | A boleta com «Avançado», «Algos» e «Grid» escolhidos, marcada com (1).
```

«Long» ou «Short» acima define o lado do grid: um grid long compra numa linha e vende uma linha acima; um grid short vende numa linha e recompra uma linha abaixo.

```step grid-form
Defina a faixa, as linhas e os dólares por ordem. | «Inferior» e «Superior», as faixas em torno do preço, «Linhas» e «Por ordem», marcada com (2).
```

```step grid-numbers
Escolha a alavancagem e leia os três números abaixo dela. | «Alavancagem» e os três números: «Em ordens», «Por par» e «Fora da faixa», marcada com (3).
```

Se aparecer uma linha vermelha abaixo deles, sua alavancagem põe uma liquidação antes do stop do grid, e a linha diz em que preço. Reduza a alavancagem até ela sumir.

```step grid-start
Toque em «Iniciar grid». | «Iniciar grid» abaixo dos números, marcada com (4).
```

```step grid-stop
Toque em «Parar grid» no painel dele quando quiser encerrá-lo. | Um grid em execução, com «Parar grid», marcada com (5).
```

«Parar grid» retira as ordens do grid. O que ele mantém continua aberto, com o Guard se a posição puder ser liquidada: feche-a em «Posições».

No celular, um grid ao vivo não é iniciado: a boleta diz que ele começa no computador e, no Simulado, na aba «Bots». Um grid em execução também aparece lá, com o seu «Parar grid».

```details Como um grid opera, e os números
- **Linhas**: de 3 a 41 entre «Inferior» e «Superior», 11 no início. O espaçamento «$ fixo» ou «% fixo» fica em «Detalhes».
- **Por ordem**: qualquer valor a partir dos $10 da Hyperliquid, uma ordem desse tamanho em cada linha.
- **Alavancagem**: qualquer número inteiro até o máximo do próprio mercado, isolada. Começa em 2.
- **Em ordens** é a maior posição que o grid pode montar. **Por par** é o que um par fechado rende depois das duas taxas. **Fora da faixa** é o máximo que o grid pode perder se o preço atravessar a faixa: no seu stop ou, se a liquidação vier antes, a margem das ordens executadas até então.
- **Taxas**: cada linha é somente maker, e cada execução paga a taxa maker da Hyperliquid e 0,01% da RXN.
- **Além da faixa**: depois da ponta distante, o grid espera 15 minutos e então coloca a mesma faixa em torno do preço. No stop ele primeiro fecha a posição e só então coloca uma nova faixa com o que sobrou do limite de perda. No máximo 6 mudanças por dia.
- **Ele para sozinho** no seu limite de perda ou num piso de margem livre, ambos em «Detalhes». No máximo 2 grids funcionam ao mesmo tempo.
```

```wrong O que pode dar errado
O botão diz «Fechar posição em BTC» ou «Cancelar ordens em BTC» | Um grid começa num mercado sem posição e sem ordens suas. Toque nele para liberar o mercado, ou escolha outro mercado.
O painel diz que cada par pagaria mais em taxas do que ganharia com a distância entre linhas | As linhas estão próximas demais: use menos linhas ou uma faixa maior.
Uma linha vermelha diz «Liquidação em …, antes do stop» | Sua alavancagem põe a liquidação antes do stop do grid: reduza-a até a linha sumir.
```

O resultado conta os pares fechados, a posição aberta ao preço de marcação, o financiamento e cada taxa. Uma tendência que atravessa a faixa deixa o grid com uma posição no prejuízo, e resultados passados não prometem nada.

## De onde vêm os números

[Docs da RXN: grid](https://rxn.gg/docs/tools#grid) e [Docs da RXN: o grid acompanha o preço](https://rxn.gg/docs/tools#grid-follow). Esta lição explica como a RXN funciona; não é uma recomendação para operar.
