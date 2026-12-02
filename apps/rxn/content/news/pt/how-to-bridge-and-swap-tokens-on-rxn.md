---
{
  "slug": "how-to-bridge-and-swap-tokens-on-rxn",
  "locale": "pt",
  "of": "7bbfefbf9013f923",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T09:14:48Z"
  },
  "title": "Como usar a ponte e o swap de tokens na RXN, com cada taxa à vista antes de assinar",
  "description": "Leve um token para outra rede, troque por outro ou envie direto para sua conta da Hyperliquid na página Ponte. Seis passos em telas reais.",
  "lead": null,
  "imageAlt": "A página Ponte da RXN em ângulo no céu noturno: o que você paga, o que você recebe e cada taxa antes de assinar.",
  "corrections": []
}
---
Nesta lição você leva um token para outra rede, troca por outro token ou envia direto para sua conta da Hyperliquid, e lê cada taxa antes de a sua carteira assinar.

A Relay move o dinheiro e a RXN nunca o guarda: cada etapa é assinada na sua própria carteira.

```step swap-open swap-open-phone
Abra «Ponte» na barra do topo de qualquer página da RXN. | A barra do topo da RXN com «Ponte», marcada com (1).
```

No celular, toque em «Eu» embaixo: lá, «Ponte» é um bloco.

```step swap-pay
Toque no token abaixo de «Você paga» e escolha a rede e o token. | A janela «Escolha um token» com a rede Base e USDC escolhidos, marcada com (2).
```

```step swap-get
Toque no token abaixo de «Você recebe» e escolha o que deve chegar. | A janela «Escolha um token» com a rede Base e ETH escolhidos, marcada com (3).
```

O swap funciona numa mesma rede e entre duas redes. Para abastecer sua conta de trading, escolha Hyperliquid em «Você recebe» ou toque em «Depositar na Hyperliquid» no topo do formulário.

```step swap-fees
Digite o valor e toque em «Detalhes das taxas» para ver cada taxa antes de assinar. | O formulário com o valor, o mínimo a receber, o custo total e cada taxa, marcado com (4).
```

```step swap-sign
Toque em «Swap» ou em «Depositar na Hyperliquid» e assine cada etapa na sua carteira. | O botão abaixo das linhas de preço, marcado com (5).
```

```step swap-transfers
Toque em «Suas transferências» para acompanhar cada ordem até ela chegar. | «Suas transferências», cada ordem com seu status, marcado com (6).
```

```details O que a RXN cobra, confere e recusa
- **A taxa da RXN** é de 0,1% no mesmo token para outra rede e de 0,2% quando o token muda. Um depósito na Hyperliquid não paga nada à RXN. A taxa faz parte da cotação da Relay e aparece numa linha própria.
- **A taxa da Relay e a taxa de rede** também têm suas linhas, ao lado do impacto no preço, do custo total e do mínimo a receber.
- **A RXN lê cada etapa** antes de a sua carteira vê-la, e recusa a rota inteira se uma delas fizer algo que a RXN não consegue ler.
- **Limites:** uma rota que perde mais de 30% para o impacto no preço, ou cujo mínimo fica abaixo de 90% do que a Relay diz que chega, é recusada.
- **Redes:** Solana, Robinhood Chain, Hyperliquid, Ethereum, Base e Arbitrum vêm primeiro, e qualquer outra rede que a Relay atende está a uma busca de distância. Bitcoin funciona só como destino.
- **Um preço pode mudar** entre a cotação e a execução: a ordem é executada por no mínimo o valor mostrado, ou é reembolsada.
```

```wrong O que pode dar errado
O botão diz «Conectar carteira» | Conecte a carteira que tem o token: uma carteira EVM para Ethereum, Base, Arbitrum e Hyperliquid, uma carteira da Solana para a Solana.
O formulário diz que não há rota, ou que a RXN não conseguiu verificá-la | Tente outro valor ou outro token: a RXN só oferece rotas que consegue ler etapa por etapa.
Uma ordem aparece como «Reembolsada» em «Suas transferências» | A Relay não conseguiu executá-la pelo mínimo mostrado e devolveu o dinheiro para a origem. Peça de novo um preço atualizado.
```

## De onde vêm os números

[Docs da RXN: ponte e swap](https://rxn.gg/docs/account#bridge) e [Docs da RXN: todas as taxas](https://rxn.gg/docs/fees#other). Os preços e valores nas telas são uma ilustração. Esta lição explica como a RXN funciona; não é uma recomendação para operar.
