---
{
  "slug": "hip3-markets-24h-nov-3-2026",
  "locale": "pt",
  "of": "398a22133e4bf7d7",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:44Z"
  },
  "title": "Mercados HIP-3 movimentam cerca de $4,5 bilhões em um dia, com o petróleo na liderança",
  "description": "Em 24 horas, até as 15:35 UTC de 3 de novembro, os 167 mercados HIP-3 da Hyperliquid movimentaram cerca de $4,5 bi, 43% do volume de perpétuos. O petróleo liderou.",
  "lead": {
    "value": "$4,5 bi",
    "label": "volume HIP-3 em 24 horas"
  },
  "imageAlt": null,
  "corrections": []
}
---
Nas 24 horas até as 15:35 UTC de 3 de novembro de 2026, os 167 mercados HIP-3 da Hyperliquid movimentaram cerca de $4,5 bilhões. Os perpétuos principais da Hyperliquid movimentaram cerca de $6,0 bilhões no mesmo período, de modo que o HIP-3 respondeu por 43% de todo o volume de perpétuos da rede.

```figures
$4,5 bi | volume HIP-3 em 24 horas
43% | de todo o volume de perpétuos na Hyperliquid
$4,4 bi | contratos em aberto no HIP-3
```

## O petróleo liderou o dia

O mercado HIP-3 mais movimentado foi o de petróleo bruto (WTI), com cerca de $580 milhões negociados. O petróleo Brent veio em seguida, com cerca de $470 milhões, e depois o perpétuo de índice `XYZ100`, com cerca de $380 milhões. Mais abaixo na lista, a prata movimentou cerca de $190 milhões.

Esses mercados são futuros perpétuos de ações, índices, commodities e moedas, lançados por builders por meio do HIP-3. Eles são negociados 24 horas por dia. Enquanto as bolsas que listam os ativos subjacentes estão fechadas, o preço vem do livro de ofertas e pode se afastar do preço em que o ativo subjacente abre.

## Metodologia

- **Fonte.** A API pública da Hyperliquid: a lista de DEXs HIP-3 e, depois, os dados do dia de cada mercado a partir de `metaAndAssetCtxs`.
- **Horário.** Uma única leitura, às 15:35 UTC de 3 de novembro de 2026. O volume é o das 24 horas móveis que a API informa nesse momento.
- **Volume.** Nocional, em dólares. Os contratos em aberto são avaliados pelo preço de marcação de cada mercado.
- **Arredondamento.** Dois algarismos significativos.

```details O que os números não dizem
Um período móvel de 24 horas não é um dia do calendário, e uma leitura isolada não é uma tendência: outro horário dá outros números.

Volume não é o mesmo que contratos em aberto, e nenhum dos dois diz para onde os preços vão a seguir.
```
