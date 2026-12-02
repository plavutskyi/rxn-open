---
{
  "slug": "how-to-check-your-account-risk-and-run-a-stress-test",
  "locale": "pt",
  "of": "cf9fed2c06a39466",
  "translated": {
    "by": "RXN",
    "at": "2026-11-15T15:53:03Z"
  },
  "title": "Como verificar o risco da sua conta inteira na RXN e fazer um teste de estresse",
  "description": "Um cartão no Portfólio conta cada plataforma em que você opera: quanto os preços podem se mover antes da primeira liquidação, o que você tem por classe e um teste de estresse.",
  "lead": null,
  "imageAlt": "O cartão Risco da RXN em ângulo no céu noturno: a distância até a primeira liquidação, o teste de estresse e a exposição por classe.",
  "corrections": []
}
---
Nesta lição você lê o risco da sua conta inteira numa só tela: quanto os preços podem se mover antes de algo ser liquidado, o que você tem por classe e o que faria um movimento de todos os preços, ou de uma classe.

Ele conta suas posições na Hyperliquid e em cada plataforma HIP-3, então precisa de uma carteira conectada com posições abertas.

```step risk-mark
Abra sua conta no topo do terminal e toque na linha de risco abaixo do valor dela. | O menu da conta com a etiqueta de risco, seu número e o caminho para o Portfólio, marcado com (1).
```

```step risk-room
Leia o primeiro número: quanto os preços podem se mover antes da primeira liquidação. | O topo do cartão Risco: a distância até a primeira liquidação e o que se move para chegar lá, marcado com (2).
```

```step risk-stress
No teste de estresse, escolha o que se move e quanto. | O teste de estresse com uma classe e um movimento escolhidos, e o que isso muda, marcado com (3).
```

```step risk-positions
Encontre em Por posição a posição mais perto da liquidação. | Por posição, com a posição mais perto da liquidação marcada com (4).
```

```details O que a etiqueta diz, e como é calculado
- **Com folga**: nenhuma liquidação dentro de um movimento de 20%. **Atenção**: uma liquidação dentro de 20%. **Perto da liquidação**: dentro de 5%.
- **O primeiro número** é o menor movimento que liquida algo: um mercado sozinho, uma classe junta ou todos os preços juntos. A linha abaixo dele diz qual.
- **O teste de estresse** move todos os preços, ou uma classe, 5%, 10% ou 20% para baixo ou para cima: a mudança, a conta depois e o que é liquidado, a esses preços e antes de qualquer liquidação.
- **Posições cruzadas** dividem o saldo da plataforma delas (numa conta unificada, o do token delas) e são liquidadas juntas; uma posição isolada se sustenta na própria margem.
- **Financiamento por dia** é a taxa desta hora por 24 horas, em dólares.
- **A margem de portfólio** não tem preço de liquidação: o número é um traço, e a linha cita o índice de margem de 95% acima do qual a Hyperliquid liquida a conta por partes.
- **Incompleto**: uma plataforma ou as condições de um mercado não carregaram. O que não foi lido nunca conta como Com folga.
```

```wrong O que pode dar errado
A etiqueta diz Incompleto | Uma plataforma ou as condições de um mercado não carregaram. Abra o Portfólio de novo em um minuto: nada sem leitura conta como Com folga.
O cartão diz Nenhuma posição aberta em nenhuma plataforma | A carteira conectada não tem posições. Confira se é a carteira com que você opera.
O número é um traço e a etiqueta diz Pelo índice de margem | Sua conta está em margem de portfólio, que não tem preço de liquidação: leia o índice de margem na linha abaixo.
```

O cartão diz fatos aos preços movidos, não o que fazer. Uma liquidação pode custar toda a margem por trás de uma posição, e os preços podem passar de qualquer número deste cartão.

## De onde vêm os números

[Docs da RXN: risco em toda a conta](https://rxn.gg/docs/portfolio#risk) e [Docs da Hyperliquid: liquidações](https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations). Esta lição explica como a RXN funciona; não é uma recomendação para operar.
