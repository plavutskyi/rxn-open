---
{
  "slug": "hip3-weekend-volume-sep-oct-2026",
  "locale": "pt",
  "of": "4e35aeb9a309aff3",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:45Z"
  },
  "title": "Mercados HIP-3 movimentam cerca de $8,9 bilhões nos fins de semana de 7 de setembro a 31 de outubro",
  "description": "Sábados e domingos no HIP-3 da Hyperliquid: média de cerca de $590 mi por dia, ante cerca de $2,9 bi num dia útil. Estimativa com velas diárias públicas.",
  "lead": {
    "value": "$8,9 bi",
    "label": "nos fins de semana, de 7 de setembro a 31 de outubro"
  },
  "imageAlt": null,
  "corrections": []
}
---
De 7 de setembro a 31 de outubro de 2026, os mercados HIP-3 da Hyperliquid movimentaram cerca de $8,9 bilhões aos sábados e domingos. Em 15 dias de fim de semana, isso dá cerca de $590 milhões por dia. Um dia útil médio nas mesmas semanas movimentou cerca de $2,9 bilhões, de modo que um dia de fim de semana teve cerca de um quinto do volume de um dia útil.

```figures
$8,9 bi | nos fins de semana, de 7 de setembro a 31 de outubro
$590 mi | um dia médio de fim de semana
$2,9 bi | um dia útil médio
```

## Negociação com as bolsas fechadas

O HIP-3 permite que builders lancem seus próprios mercados perpétuos na Hyperliquid, incluindo ações, índices e commodities. Esses mercados são negociados 24 horas por dia, inclusive quando as bolsas que listam os ativos subjacentes estão fechadas.

Os preços de fim de semana vêm do livro de ofertas até a abertura. Eles podem se afastar do preço em que o ativo subjacente abre na segunda-feira.

## Metodologia

- **Fonte.** A API pública da Hyperliquid: as velas diárias de cada mercado HIP-3.
- **Mercados.** 166 mercados HIP-3: os listados e em negociação quando as velas foram lidas, em 2 de novembro de 2026.
- **Dias.** UTC. Sábado e domingo vão, cada um, de 00:00 a 24:00 UTC.
- **Volume.** Nocional, em dólares, estimado a partir das velas. É uma estimativa nossa, não um número oficial.
- **Arredondamento.** Dois algarismos significativos.

```details O que os números não dizem
Os dias em UTC não coincidem com o horário das bolsas. As grandes bolsas de ações fecham na sexta-feira à noite (UTC) e abrem na segunda-feira à tarde (UTC), então parte das horas de pregão fechado cai, aqui, em dias úteis.

A estimativa considera os mercados HIP-3 listados e em negociação quando as velas foram lidas, qualquer que seja o ativo. Um mercado deslistado antes disso, ou sem negociação nesse dia, fica de fora, então os totais podem estar um pouco abaixo do real.

Volume não é o mesmo que contratos em aberto, e não diz nada sobre a direção dos preços daqui para a frente.
```
