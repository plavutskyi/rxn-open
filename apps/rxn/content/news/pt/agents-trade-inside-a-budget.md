---
{
  "slug": "agents-trade-inside-a-budget",
  "locale": "pt",
  "of": "8c6911cd05f6e3a6",
  "translated": {
    "by": "RXN",
    "at": "2026-11-04T22:34:44Z"
  },
  "title": "Um agente de IA na RXN opera dentro de um orçamento que você assina",
  "description": "Seu agente lê os mercados da RXN e opera pela sua conta dentro de um limite de perda, um teto de tamanho e um prazo que você define.",
  "lead": {
    "value": "30",
    "label": "dias no máximo, depois você assina de novo"
  },
  "imageAlt": null,
  "corrections": []
}
---
Um agente de IA pode ler todos os mercados que a RXN mostra e operar pela sua conta na Hyperliquid. Ele faz isso dentro de limites que você assina: quanto pode perder, quanto pode manter em posições, em quais mercados e por quanto tempo. A chave dele opera e nunca pode sacar.

```figures
12 | ferramentas para ler mercados, qualquer conta e o calendário
20 | vezes o limite de perda: o máximo que ele pode manter
30 | dias no máximo, depois você assina de novo
```

## Os limites que você assina

- **Limite de perda.** O máximo que ele pode perder a partir da assinatura: taxas, financiamento e o que cada posição perderia no stop. Um ganho depois de uma perda não repõe nada.
- **Tamanho.** O que ele mantém fica dentro de 20 vezes o limite de perda, por mais curtos que sejam os stops. Um limite de perda de $50 permite $1.000 em posições.
- **Alavancagem e mercados.** A alavancagem máxima e os mercados em que ele pode operar, nunca acima do máximo do próprio mercado.
- **Prazo.** Até 30 dias. Depois você assina de novo.

## Como ele se conecta

O servidor da RXN roda no seu próprio computador, ao lado do seu agente, e fala MCP. O Claude Code, o Claude Desktop ou o seu próprio bot podem chamá-lo, via stdio ou HTTP, e toda resposta é JSON. Depois é só perguntar com palavras simples, por exemplo: “Quais mercados pagam mais financiamento para quem está short?”

Para deixá-lo operar, você aprova uma chave para o agente na página de API da Hyperliquid. É a chave própria do agente, não a chave da RXN no seu navegador, e a Hyperliquid permite que ela opere, mas nunca que saque.

```details Como está hoje
Os limites acima são os que o servidor da RXN impõe a um agente, conforme o rxn.gg/docs os lista a partir do código.

Um agente pode perder dinheiro dentro dos limites dele, como qualquer trader. Futuros perpétuos envolvem risco de perda.
```
