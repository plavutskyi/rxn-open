---
{
  "slug": "how-to-make-a-bot-from-one-sentence-in-demo",
  "locale": "pt",
  "of": "0887b23801aa6fc8",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Como criar um bot de trading com uma frase e iniciá-lo no Simulado da RXN",
  "description": "Diga em palavras simples o que seu bot deve fazer, confira o que a RXN entendeu e o teste nos últimos 30 dias, e inicie no papel no Simulado, sem dinheiro.",
  "lead": {
    "value": "30",
    "label": "dias de histórico em que cada bot é testado"
  },
  "imageAlt": "O Piloto automático da RXN em ângulo no céu noturno: uma frase, o bot que a RXN entendeu dela e o teste no histórico.",
  "corrections": []
}
---
Nesta lição você escreve uma frase, vê o bot que a RXN cria a partir dela, com o teste no histórico, e o inicia no Simulado: no papel, a preços ao vivo, sem dinheiro.

Um modelo só organiza as suas palavras, e o motor da RXN confere cada número.

```step sentence-open sentence-open-phone
Abra «Bots» no topo e toque em «Diga o que seu bot deve fazer». | «Bots» com «Diga o que seu bot deve fazer», marcado com (1).
```

No celular, «Bots» é uma aba embaixo.

```step sentence-write
Escreva o que seu bot deve fazer e toque em «Criar o bot». | O campo com uma frase e «Criar o bot», marcado com (2).
```

```step sentence-card
Leia o card: o que a RXN entendeu, o que o template definiu e o teste. | O card do bot com os números dele e o teste no histórico, marcado com (3).
```

O teste é uma simulação, não resultados. «Alterar» leva você de volta à sua frase.

```step sentence-demo
Toque em «Iniciar no Simulado». | O card com «Iniciar no Simulado», marcado com (4).
```

```step sentence-run sentence-run-phone
Acompanhe seu bot no Simulado e toque no botão «Parar» dele para encerrá-lo. | O bot rodando no Simulado com o botão «Parar», marcado com (5).
```

O terminal abre no Simulado com o bot em «Algos», e «Bots» o mostra em «Meus bots». Ele roda enquanto a RXN estiver aberta.

```details O que o modelo faz, o que a RXN confere, e os limites
- **Três bots**: um bot DCA que compra em intervalos fixos, um bot de tendência ou um grid. Escreva em qualquer idioma do site, com os números em algarismos.
- **O modelo só organiza as suas palavras**: escolhe um dos três templates e copia seus números nele. Ele não calcula nada, não vê nenhuma conta e não envia nada.
- **O motor da RXN confere cada número**: o mercado é um dos perpétuos próprios da Hyperliquid que os bots operam, a alavancagem fica dentro do limite do bot, cada ordem é de pelo menos $10 e o pior caso cabe no limite de perda. Um bot que ele não consegue criar é recusado em palavras simples.
- **O que você não disse** é definido pelo template, e o card cita cada um desses valores.
- **O teste** é uma linha: o resultado após taxas nos últimos 30 dias e a maior queda.
- **Dinheiro real** só passa pelo piloto automático: os passos dele e a sua assinatura. Sem o piloto automático, uma frase nunca leva a dinheiro real.
- **Limites**: 10 frases em dez minutos e 40 por dia, de até 280 caracteres cada. Uma frase não é guardada depois de lida.
```

```wrong O que pode dar errado
A RXN não consegue criar este bot | Leia cada linha abaixo: ela cita o número a mudar, como a alavancagem ou uma ordem abaixo de $10. Altere sua frase e toque em «Criar o bot» de novo.
A RXN devolve uma pergunta | Diga o mercado, como BTC ou ETH, e o que o bot deve fazer, e envie de novo.
Tentativas demais | Espere os minutos que ela indicar: uma pessoa pode enviar 10 frases em dez minutos e 40 por dia.
```

## De onde vêm os números

[Docs da RXN: de uma frase a um bot](https://rxn.gg/docs/automation#sentence) e [Docs da RXN: o piloto automático](https://rxn.gg/docs/automation#autopilot). Esta lição explica como a RXN funciona; não é uma recomendação para operar.
