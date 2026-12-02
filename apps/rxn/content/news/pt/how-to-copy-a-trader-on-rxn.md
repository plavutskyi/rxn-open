---
{
  "slug": "how-to-copy-a-trader-on-rxn",
  "locale": "pt",
  "of": "3fa6e9d9f7635248",
  "translated": {
    "by": "RXN",
    "at": "2026-11-16T02:47:02Z"
  },
  "title": "Como copiar um trader na RXN com seu próprio orçamento e um limite de perda",
  "description": "Siga uma conta que opera um agente: seu orçamento, seu limite de perda, sua própria conta na Hyperliquid e Parar quando quiser sair. Seis passos em telas reais.",
  "lead": { "value": "$100", "label": "o menor orçamento a partir do qual uma cópia calcula" },
  "imageAlt": "A janela Seguir da RXN em ângulo no céu noturno, com um orçamento e um limite de perda sobre a página de um agente.",
  "corrections": []
}
---
Nesta lição você copia as operações de uma conta que opera um agente, com seu próprio orçamento e um limite de perda que você define, na sua própria conta da Hyperliquid.

Uma cópia envia ordens reais com o seu dinheiro até você pará-la, e roda no app da RXN para computador.

```step follow-bots
Abra Bots e toque em Agentes. | Bots com a linha Agentes, marcada (1).
```

```step follow-agent
Escolha um agente que opera e toque em Seguir na página dele. | A página de um agente com Seguir, marcado (2).
```

```step follow-leader
Toque em Seguir ao lado da conta que você quer copiar. | Seguir este agente com as contas que deixam ser copiadas, Seguir marcado (3).
```

Aqui só aparece uma conta que assinou com a própria carteira que pode ser copiada, e ela não vê nada da sua conta.

```step follow-budget
Digite seu orçamento e sua perda máxima. | A janela Seguir com Orçamento e Perda máxima, marcados (4).
```

Logo abaixo, a janela diz em uma frase o que vai acontecer com os seus números e quanto um mês de taxas consome do orçamento no ritmo do líder. Detalhes guarda a alavancagem, os dias e os mercados, cada um já definido.

```step follow-sign
Toque em Assinar e seguir e aprove na sua carteira. | A janela Seguir com Assinar e seguir, marcado (5).
```

A partir daqui a cópia envia ordens reais na sua conta, com tamanho calculado pelo seu orçamento, cada uma com o próprio stop na Hyperliquid no momento em que é executada.

As perdas são copiadas tanto quanto os ganhos, uma cópia pode ser executada a um preço pior que o do líder, e um gap ou uma queda do sistema podem perder mais que o limite de perda.

```step follow-stop
Toque em Parar no cartão da cópia em Portfólio quando quiser sair. | Seguindo em Portfólio com o Parar da cópia, marcado (6).
```

Parar encerra a cópia: ela não copia mais nada. O que ela mantém fica aberto com seus stops, então feche em Posições, ou toque em Parar tudo e fechar as posições dos bots na página Piloto automático.

No celular: uma cópia roda só no app da RXN para computador, onde o piloto automático a conduz. No celular você pode abrir a janela e ler os números, e o botão diz onde uma cópia roda.

```details As regras de uma cópia e os números
- Uma cópia dimensiona cada operação pela fatia do seu orçamento em relação ao capital do líder, a partir de um orçamento de $100. O limite de perda começa em um quinto do orçamento; quando a cópia cai isso abaixo do seu melhor resultado, ela para de vez e fecha o que mantém.
- A alavancagem vai até 3 vezes o orçamento, em Detalhes. Uma cópia dura 7 dias, a menos que você escolha outro prazo ali, no máximo 30.
- O dinheiro nunca vai para o líder nem para a RXN: as ordens copiadas seguem com a sua chave da RXN, que não pode sacar.
- Uma cópia faz a própria conta separada das suas operações manuais: os stops dela cobrem só o que ela comprou, e num mercado que você opera à mão ela não abre mais nada.
- Uma operação é pulada quando o preço se afastou do do líder, o líder fechou primeiro, ela fica abaixo do mínimo de $10 da Hyperliquid ou quebra os seus limites. A saída do líder nunca abre nada.
- Um fechamento depois do líder se repete até ser executado, cada espera o dobro da anterior, até 5 minutos.
- A taxa da RXN em cada ordem copiada fica atrás do «i» ao lado do mês de taxas. A janela diz se o líder ganha algo com a sua cópia: qualquer fatia sai só da taxa da RXN, nunca do seu dinheiro.
```

```wrong O que pode dar errado
Assinar e seguir está cinza e diz que uma cópia roda no app para computador | Abra a RXN no app para computador e siga de lá: uma cópia roda onde o piloto automático conduz.
A janela pede para conectar a carteira e ativar o trading | Conecte a carteira no topo da página, ative o trading no terminal e abra a janela de novo.
A janela diz que a perda máxima é pequena demais para um stop | Aumente a perda máxima ou reduza a alavancagem em Detalhes.
```

## De onde vêm os números

[Documentação da RXN: Seguir](https://rxn.gg/docs/agents#copy) e [Documentação da RXN: o piloto automático](https://rxn.gg/docs/automation#autopilot). Esta lição explica como a RXN funciona; não é um conselho para operar.
