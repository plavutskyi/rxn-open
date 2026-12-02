---
{
  "slug": "how-to-buy-yes-or-no-on-rxn",
  "locale": "pt",
  "of": "e6dc88d2d8f7c351",
  "translated": {
    "by": "RXN",
    "at": "2026-11-17T22:28:00Z"
  },
  "title": "Como comprar Sim ou Não num mercado de previsões na RXN",
  "description": "Escolha um evento, Sim ou Não, digite um valor e compre, nos mercados de resultados da própria Hyperliquid, na sua própria conta. Cinco passos em telas reais.",
  "lead": null,
  "imageAlt": "Uma moeda simples girando de lado sobre ardósia escura, ao lado dos eventos de previsão da RXN.",
  "corrections": []
}
---
Nesta lição você compra Sim (Yes) ou Não (No) sobre um resultado, como um preço numa data ou uma partida, nos mercados de previsões da própria Hyperliquid, na sua própria conta.

Uma cota paga $1 se o lado dela vencer e nada se perder, então o que você pode perder é o que pagou.

```step predict-open predict-open-phone
Abra Previsões no topo da RXN. | O topo da RXN com Previsões, marcado (1).
```

```step predict-event
Toque em Abrir no evento que você quer operar. | Os eventos, com Abrir marcado no evento principal (2).
```

A chance num cartão é o preço do mercado, não uma previsão: o preço de uma cota, até $1, se lê como a chance que o mercado dá.

```step predict-side predict-side-phone
Escolha Yes ou No no ticket. | O ticket com Yes e No, marcados (3).
```

```step predict-amount predict-amount-phone
Digite o valor e toque no botão Comprar. | O ticket com o valor, a linha e o botão Comprar, marcado (4).
```

A linha acima do botão diz quantas cotas o valor compra e quanto elas ganham se o seu lado vencer; uma compra não paga taxa.

```step predict-review
Confira as cotas e o preço e toque em Comprar na revisão. | A revisão com Comprar, marcado (5).
```

As cotas ficam na sua conta Hyperliquid: encontre-as em Portfólio → Previsões, onde cada linha abre o evento do seu lado. Venda ali com Vender tudo pelo preço do momento, ou espere: a Hyperliquid liquida o resultado na sua conta sozinha. Cotas que valem menos de $10 no preço de compra não podem ser vendidas na hora, porque a ordem mínima da Hyperliquid é $10: segure até o resultado ou venda com um limite no preço que o ticket indica.

No celular: Prever é uma aba no pé da tela. Num evento, Yes e No também ficam no pé, e o ticket abre como uma folha com o mesmo valor e o mesmo botão.

```details Taxas, liquidação e números
- Uma cota vencedora paga $1 e uma perdedora não paga nada. Não há alavancagem nem liquidação.
- Uma compra não paga taxa: a Hyperliquid paga a RXN só numa venda, então a RXN cobra 0,02% numa venda que pode tomar liquidez, e nada num Limite somente maker (post-only). Uma venda e uma liquidação vencedora pagam a taxa spot da Hyperliquid.
- As cotas são pagas com o seu USDC em spot. Quando falta, o ticket oferece mover USDC de perps para spot com uma assinatura na carteira; o dinheiro continua na sua conta da Hyperliquid.
- Mercado compra aos preços do livro, não pior que o preço que a revisão mostra. Limite deixa o seu próprio preço no livro.
- Um livro com pouca liquidez pode se mover rápido com notícias; a RXN mostra Mercado com pouca liquidez quando o spread é largo.
- Um cartão que liquida na Polymarket, na Kalshi ou em outra plataforma via AGG é operado pela AGG: primeiro você entra com a carteira e abastece sua conta da AGG. A RXN cobra 0,5% numa compra pela AGG, e uma ordem da AGG gasta no máximo $25, com taxas.
- Onde os mercados de previsões forem restritos para você, cabe a você seguir as regras locais.
```

```wrong O que pode dar errado
O botão diz Mover para o spot em vez de Comprar | As cotas são pagas com USDC em spot: toque nele, assine uma vez na carteira e depois compre.
O ticket diz que o valor está abaixo do mínimo da Hyperliquid | Aumente um pouco acima de $10: cotas inteiras precisam valer pelo menos $10 ao preço da ordem.
Um lado mostra Ilíquido em vez do preço | Há poucas ordens daquele lado: abra o Livro de ofertas abaixo do evento, ou use Limite com o seu próprio preço.
```

## De onde vêm os números

[Documentação da RXN: previsões](https://rxn.gg/docs/predictions) e [Documentação da RXN: taxas de previsões](https://rxn.gg/docs/predictions#hip4). Esta lição explica como a RXN funciona; não é um conselho para operar.
