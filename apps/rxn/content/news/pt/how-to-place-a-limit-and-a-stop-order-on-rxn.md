---
{
  "slug": "how-to-place-a-limit-and-a-stop-order-on-rxn",
  "locale": "pt",
  "of": "b16759add6ed4430",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T14:00:00Z"
  },
  "title": "Como colocar uma ordem limite e uma ordem stop na RXN",
  "description": "Entre no seu próprio preço com uma limite, pegue um movimento num gatilho com uma stop e cancele qualquer uma delas abaixo do gráfico. Quatro passos em telas reais.",
  "lead": null,
  "imageAlt": "O terminal da RXN em ângulo no céu noturno: uma limite e uma stop esperando no gráfico e na aba «Ordens».",
  "corrections": []
}
---
Nesta lição você coloca uma ordem limite que espera o seu preço e uma ordem stop que dispara num gatilho. Depois encontra as duas abaixo do gráfico e cancela uma.

Uma ordem a mercado é executada agora aos melhores preços do livro. Uma limite espera o seu preço, e uma stop espera o preço chegar ao seu gatilho.

```step limit-price
Toque em «Avançado» no topo da boleta, depois em «Limite», e digite o seu preço. | A boleta com «Avançado» e «Limite» escolhidos e o preço digitado, marcada com (1).
```

GTC abaixo mantém a ordem até ser executada ou você cancelar. «Médio» coloca o meio do livro no campo.

```step limit-send
Digite o valor e toque no botão no pé da boleta. | O valor, a linha acima do botão e o botão, marcada com (2).
```

Acima do botão, a boleta mostra o tamanho, o preço de liquidação e o custo antes de enviar.

```step limit-stop
Toque em «Stop», digite o gatilho e escolha «A mercado» ou «No limite». | «Stop» escolhido, o gatilho digitado e como é executada, marcada com (3).
```

Depois digite o valor e toque no botão, como numa limite. Uma stop de compra espera acima do preço; uma de venda, abaixo.

```step limit-orders
Abra «Ordens» abaixo do gráfico e toque em × para cancelar uma ordem. | A aba «Ordens» com uma stop e uma limite, o × da stop marcado com (4).
```

Cada ordem que espera também aparece no gráfico como uma linha, com o seu próprio ×.

No celular, toque em «Long» ou «Short» no pé da tela de negociação: a mesma boleta abre como uma folha, com «Limite» e «Stop» ao lado de «Mercado».

```details O que cada ordem faz, e os números
- **Mercado** é executada agora aos melhores preços do livro, dentro de 2% do preço médio. O que não é executado ali é cancelado.
- **Limite** espera no seu preço. **GTC** espera até ser executada ou você cancelar, **IOC** executa o que pode agora e cancela o resto, e **Somente maker** só fica no livro e nunca toma.
- **Stop** vira uma ordem a mercado quando o preço de marcação chega ao seu gatilho, ou uma ordem limite no seu preço com **No limite**.
- **Somente reduzir** só pode diminuir uma posição, nunca abrir ou inverter.
- **Taxas**: a RXN cobra 0,02% numa ordem que pode tomar do livro, também numa limite GTC. Uma ordem somente maker colocada por você não paga taxa à RXN.
- A Hyperliquid não aceita ordens abaixo de $10.
```

```wrong O que pode dar errado
A boleta diz que uma ordem somente maker a este preço seria executada agora | Afaste o preço do livro: abaixo da melhor venda para comprar, acima da melhor compra para vender.
A boleta diz que o gatilho está do lado errado do preço | Uma stop de compra espera acima do preço; uma de venda, abaixo.
Uma stop foi executada a um preço pior que o gatilho | «A mercado» ela é executada no próximo preço que houver, e num mercado rápido ele pode estar longe. «No limite» põe um teto no preço, mas a ordem pode não ser executada.
```

Uma stop não promete o seu preço, e uma limite não promete ser executada.

## De onde vêm os números

[Docs da RXN: ordens](https://rxn.gg/docs/trading#orders) e [Docs da RXN: a taxa da RXN nas operações](https://rxn.gg/docs/fees#rxn). Esta lição explica como a RXN funciona; não é uma recomendação para operar.
