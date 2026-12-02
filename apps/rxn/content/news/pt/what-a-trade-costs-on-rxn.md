---
{
  "slug": "what-a-trade-costs-on-rxn",
  "locale": "pt",
  "of": "ed4bff8af380691b",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:45Z"
  },
  "title": "O custo de um trade na RXN, mostrado antes de você clicar",
  "description": "A taxa da RXN se soma à da própria Hyperliquid. A boleta percorre o livro de ofertas no seu tamanho e mostra o preço total antes de você assinar.",
  "lead": {
    "value": "2 bps",
    "label": "taxa da RXN na maioria dos mercados"
  },
  "imageAlt": null,
  "corrections": []
}
---
Toda ordem na RXN vai para a Hyperliquid, e a liquidação financeira acontece lá. A ordem paga a taxa da Hyperliquid e, por cima, a da RXN. Antes de você assinar, a boleta mostra o preço total da ordem no seu tamanho: a que preço ela é executada, a que distância isso fica do meio do livro e as duas taxas.

```figures
2 bps | taxa da RXN na maioria dos mercados
0,5 bps | em mercados HIP-3 em modo de crescimento
0,045% | taxa taker base da Hyperliquid, perpétuos principais
```

## As duas taxas

**A da Hyperliquid.** Nos perpétuos principais, a tabela de taxas da Hyperliquid começa em 0,045% para quem é taker e 0,015% para quem é maker, e cai conforme a conta opera mais. Os mercados HIP-3 têm taxas próprias, definidas com os seus deployers. A boleta usa a sua própria taxa em cada mercado.

**A da RXN.** 2 bps (0,02%) em mercados cripto e padrão, e 0,5 bps (0,005%) em mercados HIP-3 em modo de crescimento, que os deployers definem por mercado. Uma ordem limitada somente maker que você envia não paga taxa da RXN. Uma perseguição ou uma ordem escalonada paga 1 bp em cada ordem somente maker que deixa no livro, ou a taxa do próprio mercado onde ela for menor.

## Um exemplo prático

Uma ordem a mercado de $10.000 num perpétuo cripto, na taxa base da Hyperliquid: a taxa da Hyperliquid é de $4,50, e a da RXN, de $2. Juntas, $6,50 antes do slippage. A boleta soma o que a ordem perderia para o livro no caminho, então o valor que você vê é o que você paga naquele momento.

## Como o preço total é calculado

O “custo total” percorre o livro de ofertas ao vivo, nível por nível, para o seu tamanho: o preço médio de execução, a distância até o meio do livro, a taxa da Hyperliquid na sua faixa e a taxa da RXN. Uma ordem limitada que fica no livro é calculada sem slippage e com a taxa maker. Quando os 20 níveis que a Hyperliquid mostra de cada lado não preenchem o tamanho, a boleta diz “livro raso demais” em vez de chutar.

```details Como a taxa é aprovada
Sua carteira aprova uma única vez um teto para a taxa da RXN, 5 bps, e a Hyperliquid nunca cobra mais do que você aprovou. Cada ordem então leva a taxa do mercado dela. Sem essa aprovação, as ordens vão sem taxa da RXN: elas nunca são recusadas por isso.

A Hyperliquid cobra a taxa de builder por ordem, não por execução. Uma ordem limitada que fica no livro paga a taxa da RXN mesmo quando é executada como maker; só uma ordem somente maker enviada por você com certeza não paga taxa da RXN.
```
