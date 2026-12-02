---
{
  "slug": "whats-new-on-rxn-nov-8-2026",
  "locale": "pt",
  "of": "1e76654012715c89",
  "translated": {
    "by": "RXN",
    "at": "2026-11-08T11:59:00Z"
  },
  "title": "Novidades no RXN: vários mercados no Scalping, o melhor venue e uma API pública",
  "description": "Quatro mercados lado a lado, o venue mais barato para o seu tamanho, três jeitos de executar uma ordem, um diário plano contra fato e uma API de leitura. Já no rxn.gg.",
  "lead": null,
  "imageAlt": "A mesa de Scalping do RXN com quatro mercados fixados, sobre o lado noturno da Terra.",
  "corrections": []
}
---
Em 7 e 8 de novembro de 2026, oito coisas mudaram no rxn.gg, e todas já funcionam. Quem faz scalping ganhou vários mercados numa só mesa. Quem opera ações vê em qual venue é mais barato entrar com o seu tamanho, e uma ordem a mercado ganhou três jeitos de executar, cada um com o seu preço. Quem desenvolve ganhou uma API pública.

Dá para testar quase tudo no Simulado, sem carteira, em poucos minutos.

```figures
4 | mercados lado a lado na mesa de Scalping
3 | jeitos de executar uma ordem, cada um com o preço total
60 | requisições à API por minuto, sem chave
```

| O que há de novo | Onde encontrar |
| --- | --- |
| Vários mercados | Operar, a visão Scalping, Fixar num mercado |
| Melhor venue | A aba Mercado da boleta, num mercado listado por vários venues |
| Ordem inteligente | A aba Mercado da boleta, em Como executa |
| A boleta simples | A boleta, Simples |
| Diário de algoritmos | Portfólio, Diário, Algoritmos |
| Medidor de taxas | Portfólio, abaixo do valor da conta |
| Radar de probabilidades | Previsões, Radar |
| API pública e webhooks | `rxn.gg/v1`, descrita na [documentação para desenvolvedores](/docs/developers) |

## Vários mercados na mesa de Scalping

Fixe um mercado na mesa de Scalping e ele fica lá, até quatro ao mesmo tempo. Cada mercado fixado tem o seu livro no tick da Hyperliquid, os negócios em cada preço e a sua própria fita, então dá para acompanhar BTC, ETH, SOL e HYPE lado a lado.

```shot whats-new-multi
A mesa de Scalping no Simulado com quatro mercados fixados, numerada | Quatro mercados fixados com livros e negócios (1), o que está no gráfico (2) e o gráfico com a sua escada de preços (3).
```

Um mercado fica No gráfico: o gráfico, a escada de preços, a boleta e os atalhos de teclado operam nele. Clique no nome, no livro ou nos negócios de outro mercado para levá-lo ao gráfico. Por um segundo depois da troca, as teclas que abrem, fecham ou cancelam tudo esperam, para que uma mão rápida não opere o mercado errado.

## O melhor venue para o seu tamanho

A mesma ação pode ser negociada em vários venues da Hyperliquid. NVDA, por exemplo, está na trade[XYZ] e na EntropyIO. Num mercado assim, a aba Mercado da boleta acrescenta uma linha abaixo do valor: onde entrar a mercado com o seu tamanho custa menos.

```shot whats-new-venue
A boleta de NVDA com a linha do venue e a comparação aberta, numerada | O veredito para o seu tamanho (1), o preço total de cada venue com taxas, spread, financiamento e profundidade (2) e Trocar (3).
```

A linha diz «Aqui a entrada mais barata para este tamanho» ou aponta o venue mais barato, por quanto e por quê: preço melhor, livro mais profundo, taxas menores ou modo de crescimento. Comparar abre cada venue para os mesmos dólares, com o financiamento desta hora e a profundidade a até 2% do preço médio.

O RXN nunca move a sua ordem. Trocar muda o mercado, e você revisa a ordem como sempre. Um preço a mais de 2% é outro contrato, e um venue que guarda a margem em outro token deixaria a sua parada, então nenhum dos dois é chamado de mais barato.

## Três jeitos de executar uma ordem

A aba Mercado agora pergunta como a ordem deve ser executada e coloca preço em cada jeito para o seu tamanho, com o livro daquele momento: o preço de execução, a taxa da Hyperliquid, a do RXN e a chance de executar.

```shot whats-new-smart
A aba Mercado com os três jeitos de executar, numerada | Passiva (1), Equilibrada (2) e Urgente (3), cada uma com o preço total em pontos-base e dólares.
```

- **Passiva** deixa uma ordem post-only no melhor preço. Paga a taxa de maker e pode nunca executar se o preço se afastar.
- **Equilibrada** segue o melhor preço até 1% de distância. Depois de 30 segundos, o que faltar vai a mercado, nunca além desse preço.
- **Urgente** é uma ordem a mercado agora, a até 2% do preço médio.

Enquanto você não escolhe, a boleta envia uma ordem a mercado, como sempre. A sua escolha fica neste dispositivo.

## Uma boleta simples para a primeira operação

Um dispositivo novo agora abre a boleta simples: um campo para o valor e dois botões. Numa ação eles dizem Comprar e Vender; em cripto, Long e Short.

```shot whats-new-simple
A boleta simples de NVDA com o valor, os dois botões e as linhas abaixo deles, numerada | O valor (1), os dois botões (2) e quanto você pode perder, quanto paga e se a bolsa está aberta (3).
```

Ela opera com alavancagem de 1 e margem isolada, então uma compra pode perder no máximo o que você colocou, e uma venda fica sob o Guard. As linhas abaixo dos botões dizem quanto você pode perder, quanto paga para abrir e se a bolsa de origem da ação está fechada. Avançado abre a boleta completa com um toque, com os mesmos números, e a boleta lembra a sua escolha.

## Plano contra fato: o diário de algoritmos

Cada execução de Perseguir, Escala ou TWAP agora tem a sua própria página, e no Simulado também cada execução de um grid ou de um bot. Ela guarda o plano que a boleta calculou no início, o tamanho, o pior preço e o preço médio, e coloca ao lado o que as ordens realmente executaram: o preço médio, as partes maker e taker e as duas taxas, até o centavo.

```shot whats-new-journal
Um Perseguir simulado terminado, com o plano ao lado do fato, numerado | A execução (1), o caminho para a página dela no Diário (2) e o plano ao lado do fato (3).
```

As execuções são conferidas com as que a Hyperliquid marca com a etiqueta do algoritmo, e a página avisa se não batem. Um Perseguir que parou porque a página fechou aparece como interrompido, nunca como concluído. Toda outra ordem ganha um recibo no mesmo espírito: o que a boleta prometeu ao lado do que executou.

As execuções ficam em Portfólio, Diário, Algoritmos. No Simulado, Perseguir e TWAP rodam com dinheiro de mentira e o mesmo diário. As execuções ficam no seu navegador, e cada uma pode ser salva como CSV.

## Suas taxas num relance

O Portfólio agora mostra os últimos 30 dias em quatro números: volume, taxas, financiamento e resultado líquido. Ao lado, os últimos 7 dias: trades por dia, a divisão maker e taker e quantas vezes o Guard foi acionado.

```shot whats-new-fees
O medidor de taxas no Portfólio com as duas metades numeradas | Os últimos 30 dias (1) e os últimos 7 dias (2).
```

Os números vêm das suas execuções e do seu financiamento na Hyperliquid, com cada taxa contada, a da Hyperliquid e a do RXN. Cada um é arredondado para o lado menos favorável, e não há nota nem conselho.

## O radar de probabilidades em Previsões

O mesmo evento pode ser negociado em dois venues com probabilidades diferentes. O quadro Radar, em Previsões, procura esses pares e mostra o quanto as duas chances se afastam, o dinheiro a até 2¢ do melhor preço de cada lado e o que sobra depois das taxas dos dois venues.

```shot whats-new-radar
O quadro Radar de Previsões no rxn.gg, numerado | Pares de venues com probabilidades diferentes (1), nenhum com as mesmas regras hoje, e os eventos de preço da Hyperliquid contra os seus perpétuos (2).
```

Ele só junta dois mercados quando a pergunta, o resultado, a hora, a fonte e as regras são conhecidos e iguais. Hoje poucos venues informam tudo isso, então a lista costuma ficar vazia, e os pares parecidos aparecem à parte, com o motivo.

O segundo quadro coloca cada evento de preço da Hyperliquid contra a chance que o preço e a volatilidade do seu perpétuo implicam: um modelo, não uma previsão. O radar só lê; nunca opera.

## Uma API pública e webhooks

`rxn.gg/v1` é uma API gratuita, só de leitura, com as mesmas leituras e respostas do servidor MCP do RXN: mercados, livros, negócios, candles, financiamento, o screener, o calendário de eventos e um tamanho de posição para a perda que você aceita. Ela está descrita em OpenAPI em `rxn.gg/v1/openapi.json`, aceita 60 requisições por minuto por endereço e não precisa de chave.

```shot whats-new-api
O capítulo de desenvolvedores da documentação com a API REST numerada | A API e o seu estado (1) e as suas rotas (2).
```

Os webhooks enviam três eventos de mercado ao seu servidor: `listing`, `price` e `funding-record`. Cada entrega é assinada com HMAC-SHA256 no cabeçalho `RXN-Webhook-Signature`, para você conferir que veio do RXN. Um `listing` ou um `price` chega cerca de três minutos depois do mercado, e um `funding-record` dentro da hora, o que serve para alertas e não para operar no segundo. Um endereço pode ter 5 assinaturas.

Nenhuma rota assina, envia ordem, recebe chave ou lê conta. Cada rota e limite está na [documentação para desenvolvedores](/docs/developers).

## Também novo

- **Uma escada de preços no Scalping.** Cada preço no tick da Hyperliquid ao lado do gráfico; um clique numa linha prepara uma ordem limite no tamanho da boleta.
- **Playbooks antes de balanços e fins de semana.** Um cartão na sua posição em ação diz o que pode acontecer e quanto custaria.
- **Capitalização ao lado do preço** na lista de mercados, para cripto e ações, com uma ordenação que diz para que lado vai.

Em construção, no [roadmap](/roadmap): um piloto automático que roda no seu próprio computador, uma arena para agentes e alertas que chegam ao seu celular com o RXN fechado.

## Perguntas de traders

### Preciso de uma carteira para testar?

Não. Vários mercados, a boleta simples e um Perseguir simulado funcionam no Simulado. Os três jeitos de executar e o melhor venue aparecem na boleta de um mercado real antes de você conectar qualquer coisa. O radar e a API só leem.

### O RXN move a minha ordem para o venue mais barato?

Não. A linha só compara. Trocar muda o mercado na boleta, e nada é enviado até você revisar a ordem e apertar o botão.

### A API é gratuita? Precisa de chave?

É gratuita e não precisa de chave, com 60 requisições por minuto por endereço. Ela nunca opera e nunca lê uma conta.

### Onde ficam as execuções dos meus algoritmos?

Só no seu navegador. Nada é enviado a um servidor, e você pode salvar qualquer execução como CSV.

## De onde vêm os números

Cada número aqui vem da [documentação do RXN](/docs) e do [mapa do produto](/docs/map) em 8 de novembro de 2026. As imagens foram feitas numa versão do rxn.gg com as suas chaves de recursos, com dados gravados da Hyperliquid e uma conta inventada; o Perseguir simulado rodou com os preços ao vivo da Hyperliquid, e o radar é o próprio rxn.gg. Os preços e valores nelas são uma ilustração.

Este artigo explica como o RXN funciona; não é uma recomendação para operar.
