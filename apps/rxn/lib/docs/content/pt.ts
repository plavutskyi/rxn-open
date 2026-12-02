import type { DocsTranslation } from '../model.ts';

/** rxn.gg/docs in Brazilian Portuguese (você): each chapter is the English one block for block. */
const docs: DocsTranslation = {
  intro: {
    title: 'Introdução',
    description: 'O que é a RXN: um terminal profissional para todos os mercados da Hyperliquid — cripto, ações, índices, ouro, petróleo e câmbio — com seu dinheiro na sua conta.',
    lead: 'A RXN é o terminal de todo mercado da Hyperliquid — cripto, ações, ouro, câmbio — com o dinheiro na sua conta.',
    blocks: [
      {
        steps: [
          { title: 'Olhe sem carteira', text: 'Todos os mercados, gráficos e livros ao vivo em [rxn.gg/trade](/trade).' },
          { title: 'Treine de graça', text: '{practiceBalance} em dinheiro fictício a preços ao vivo, com a mesma boleta.' },
          { title: 'Opere da sua conta', text: 'Conecte uma carteira, deposite USDC, e a RXN envia suas ordens.' },
        ],
      },
      {
        flow: [
          { title: 'Sua carteira', text: 'Assina depósitos e saques. Só ela pode mover o dinheiro.' },
          { title: 'RXN', text: 'Envia suas ordens com uma chave que opera e nunca pode sacar.' },
          { title: 'Sua conta da Hyperliquid', text: 'Guarda seu dinheiro e suas posições, na blockchain.' },
        ],
        caption: 'A RXN nunca recebe seu dinheiro: ele fica na sua própria conta da Hyperliquid.',
      },
      { h2: 'O que é a RXN', id: 'what' },
      { p: 'Uma tela com o gráfico, o livro, a boleta e suas posições, mais o que a RXN acrescenta à Hyperliquid.' },
      {
        shot: 'desk',
        caption: 'O terminal em uma tela: o gráfico, o livro de ofertas, a boleta e suas posições; aqui cada número aparece em cinza.',
        alt: 'O terminal da RXN em largura total: a barra de seções, o gráfico com suas ferramentas, o livro de ofertas, a boleta com Long, Short e o valor, e a tabela de posições sob o gráfico; cada número é uma barra cinza.',
      },
      {
        more: 'Tudo o que a RXN tem',
        body: [
          { p: 'A RXN é um site e um app — um terminal — que envia suas ordens para a Hyperliquid, uma exchange descentralizada com livro de ofertas próprio.' },
          { p: 'Você vê o gráfico, o livro, a boleta e suas posições em uma só tela, com o que a RXN acrescenta à Hyperliquid: o **Guard** (um stop automático antes da liquidação), o custo total do trade antes do clique, a perseguição (Chase) e uma mesa de scalping, Simulado com preços ao vivo, previsões de outras plataformas pela AGG, agentes de IA, bots dentro de um orçamento que você assina e uma ponte entre redes. Cada parte desta documentação diz o status de cada recurso. [Mapa do produto](/docs/map).' },
          {
            ul: [
              '**Terminal** — gráfico, livro de ofertas, boleta, posições e um screener de todos os mercados em [rxn.gg/trade](/trade).',
              '**Mercados** — cripto, ações, índices, pré-IPO, commodities como ouro e petróleo, e câmbio: todos os mercados listados na Hyperliquid, dos perpétuos dela até os mercados que outras equipes lançam sobre ela (HIP-3).',
              '**Proteção** — Guard ligado por padrão em toda posição que pode ser liquidada, uma verificação de custo antes de cada ordem e um consentimento acima de {consentAbove} de alavancagem.',
              '**Ferramentas** — TWAP, perseguição, ordem escalonada (Scale), stops móveis, escadas de TP/SL, atalhos de teclado e uma mesa de scalping. [Ferramentas](/docs/tools).',
              '**Automação** — bots e um piloto automático que operam dentro de um orçamento de perda que você assina. [Automação e bots](/docs/automation).',
              '**Previsões** — os mercados de resultado da Hyperliquid (HIP-4) e, via AGG, Polymarket e outros, com {aggViewOnly} só para visualizar. [Previsões](/docs/predictions).',
              '**Agentes** — agentes de IA que operam sua conta dentro de um orçamento que você assina, e um servidor MCP para o seu próprio agente (acesso antecipado). [Agentes](/docs/agents), [Para desenvolvedores](/docs/developers).',
              '**Entrada e saída de dinheiro** — deposite de qualquer rede, saque para qualquer rede, faça swap e ponte em [rxn.gg/bridge](/bridge). [Conta e dinheiro](/docs/account).',
              '**Temporada** — pontos, rankings e indicações. [Temporada e indicações](/docs/season).',
            ],
          },
        ],
      },
      { h2: 'Para quem é', id: 'who' },
      { p: 'Para quem está começando nos perpétuos, para traders ativos e scalpers, e para quem cria bots e agentes de IA.' },
      {
        more: 'O que cada um encontra aqui',
        body: [
          {
            ul: [
              '**Iniciantes em perpétuos** — teste tudo com {practiceBalance} em dinheiro fictício a preços ao vivo, onde, a 1× com margem isolada, você perde no máximo o que colocou; a boleta mostra seu custo antes do clique; por padrão, o Guard fica ligado desde o primeiro trade em toda posição que pode ser liquidada.',
              '**Traders ativos e scalpers** — uma mesa de scalping com o livro no tick da própria Hyperliquid, atalhos de teclado, perseguição e trading em um clique.',
              '**Traders de ações e commodities** — ações e índices dos EUA, ouro e petróleo continuam sendo negociados à noite e nos fins de semana, quando as bolsas de origem estão fechadas.',
              '**Desenvolvedores** — um servidor MCP (acesso antecipado) e links que abrem uma boleta preenchida, para o seu próprio bot ou agente de IA. [Para desenvolvedores](/docs/developers).',
              '**Parceiros** — um link de indicação que paga {partnerShare} da taxa da RXN que seus traders pagam, e {creatorShare} para criadores de agentes, com ganho ou com perda.',
              '**Taxas** — como a RXN ganha dinheiro e o que já está no ar está em [Para parceiros](/docs/partners).',
            ],
          },
        ],
      },
      { h2: 'Construída sobre a Hyperliquid', id: 'hyperliquid' },
      { p: 'Uma exchange com blockchain própria, onde cada ordem e cada taxa são públicas. A RXN é a tela na frente dela.' },
      {
        more: 'Outras plataformas, mercados de resultado e como a RXN ganha',
        body: [
          { p: 'A Hyperliquid é uma exchange descentralizada que roda a própria blockchain com um livro de ofertas completo: cada ordem, execução, taxa e liquidação fica pública nela. A RXN é uma interface (front end) para essa exchange — não mantém livro próprio, não assume o outro lado dos seus trades e não define preços.' },
          { p: 'A Hyperliquid permite que outras equipes lancem mercados nela (**HIP-3**) — por exemplo, a trade[XYZ] lista ações, índices e commodities dos EUA. A RXN lê cada uma dessas plataformas ao vivo, então um novo mercado aparece no terminal assim que a Hyperliquid o lista. Os mercados de resultado da Hyperliquid (**HIP-4**) ficam na aba Previsões.' },
          { p: 'A RXN ganha com a própria **taxa de builder** da Hyperliquid: uma pequena taxa sobre as ordens enviadas pela RXN, paga ao endereço público da RXN. Você aprova o teto dela uma vez na sua carteira. Em pontes, swaps e compras na AGG, a taxa da RXN é uma taxa de app mostrada na cotação. [Taxas](/docs/fees).' },
        ],
      },
      { h2: 'Onde fica seu dinheiro', id: 'money' },
      { p: 'Na **sua própria conta da Hyperliquid**, ligada ao endereço da sua carteira. A RXN nunca o recebe e não pode movê-lo.' },
      { note: 'Se o rxn.gg sair do ar, suas posições continuam na Hyperliquid: veja e feche-as em app.hyperliquid.xyz.', tone: 'info' },
      {
        more: 'A chave e a única exceção',
        body: [
          { p: 'Seu dinheiro fica na sua própria conta da Hyperliquid, que pertence ao endereço da sua carteira. A única exceção são as previsões pela AGG: esse dinheiro fica na sua conta da AGG, aberta com a mesma carteira. [Previsões](/docs/predictions#agg).', when: '!aggSelf' },
          { p: 'Seu dinheiro está na sua própria conta Hyperliquid, que pertence ao endereço da sua carteira. As previsões pela AGG também são pagas dessa conta ou da sua carteira. O dinheiro que já estiver num saldo antigo da AGG é gasto primeiro, enquanto cobrir a operação. [Previsões](/docs/predictions#agg).', when: 'aggSelf' },
          { p: 'Para operar, você dá à RXN uma **chave** que a Hyperliquid deixa enviar, alterar e cancelar ordens — e que ela recusa para qualquer saque ou transferência. A chave fica selada no seu navegador por {keyDays} dias, e você pode desligá-la a qualquer momento. [Segurança e riscos](/docs/security#key).' },
        ],
      },
      { h2: 'Encontre seu caminho', id: 'map' },
      { p: 'Cada recurso da RXN, o que já funciona e o que está em construção, está no [mapa do produto](/docs/map).' },
      {
        cards: [
          { title: 'Como começar', text: 'Do primeiro olhar ao primeiro trade.', href: '/docs/start' },
          { title: 'Conta e dinheiro', text: 'Depósito, saque, ponte e swap.', href: '/docs/account' },
          { title: 'Trading', text: 'Ordens, alavancagem, liquidação e Guard.', href: '/docs/trading' },
          { title: 'Taxas', text: 'Todas as taxas, com exemplos em dólares.', href: '/docs/fees' },
          { title: 'Segurança e riscos', text: 'O que a RXN pode e nunca pode fazer.', href: '/docs/security' },
          { title: 'FAQ e glossário', text: 'Respostas curtas e todos os termos.', href: '/docs/faq' },
        ],
      },
      { note: 'Com alavancagem, você pode perder a margem rápido; na cruzada, mais. A RXN é software, não recomendação.', tone: 'warn' },
    ],
  },

  map: {
    title: 'Mapa do produto',
    description: 'Cada recurso da RXN com o status dele — no ar, acesso antecipado, no Simulado, em construção ou planejado — e um link para a descrição completa.',
    lead: 'Tudo o que a RXN é e vai ser: cada recurso com o status dele e um link para a descrição completa.',
    blocks: [
      { note: 'Os planos podem mudar. Aqui não há datas; cada status é lido do site onde esta página é publicada.', tone: 'info' },
      { scheme: 'states', labels: ['Já no ar', 'Acesso antecipado', 'No Simulado', 'Em construção', 'Planejado'], caption: 'Quantos recursos há em cada estado neste site, contados da mesma lista que o mapa abaixo.' },
      { h2: 'Já no ar', id: 'live' },
      { p: 'No rxn.gg hoje, para todo mundo.' },
      { map: 'live' },
      { h2: 'Acesso antecipado', id: 'early' },
      { p: 'Aberto aos primeiros usuários; o funcionamento ainda pode mudar.' },
      { map: 'early' },
      { h2: 'No Simulado', id: 'practice' },
      { p: 'Funciona no Simulado, com dinheiro fictício a preços ao vivo; o trading real vem depois.' },
      { map: 'practice' },
      { h2: 'Em construção', id: 'building' },
      { p: 'Código escrito ou em andamento, ainda fora do rxn.gg. Cada parte explica como vai funcionar.' },
      { map: 'building' },
      { h2: 'Planejado', id: 'planned' },
      { p: 'Descrito por completo, para você ver aonde a RXN vai; o trabalho ainda não começou.' },
      { map: 'planned' },
    ],
  },

  start: {
    title: 'Como começar',
    description: 'Do primeiro olhar ao primeiro trade na RXN: treine com {practiceBalance}, conecte uma carteira, deposite e ative o trading com a chave da RXN.',
    lead: 'Veja todos os mercados sem carteira e treine sem dinheiro; quatro passos levam ao seu primeiro trade real.',
    blocks: [
      {
        steps: [
          { title: 'Treine no Simulado', text: '{practiceBalance} em dinheiro fictício a preços ao vivo, com as mesmas regras.' },
          { title: 'Conecte e deposite', text: 'Carteira de navegador; USDC de qualquer rede na sua conta da Hyperliquid.' },
          { title: 'Ative o trading', text: 'Assine a chave da RXN uma vez. Por padrão, o Guard entra em toda posição que pode ser liquidada.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'O terminal no celular, no Simulado: preços ao vivo, sem carteira e sem dinheiro real.',
        alt: 'O terminal da RXN no celular, no modo Simulado: o mercado, o preço dele e o gráfico.',
      },
      { h2: 'Olhe sem carteira', id: 'look' },
      { p: 'Abra [rxn.gg/trade](/trade): preços, gráficos, o livro e o screener de todos os mercados ficam ao vivo, sem carteira.' },
      {
        more: 'Mercados e visões',
        body: [{ p: 'O terminal abre no BTC. Escolha qualquer mercado na busca ou na aba **Mercados**: ela lista todos os mercados de todas as plataformas da Hyperliquid, com a variação em uma hora e em um dia, volume, contratos em aberto (o tamanho de todas as posições abertas), financiamento e a alavancagem máxima. Três visões — **Operar**, **Scalping** e **Análise** — organizam os blocos para o que você faz; você pode mover, adicionar e destacar blocos em outra janela.' }],
      },
      { h2: 'Simulado', id: 'practice' },
      { p: 'Dinheiro fictício a preços ao vivo, com as mesmas regras do trading real. [Começar a treinar](/trade?practice=1).' },
      { note: 'O Simulado abre nos perpétuos da própria Hyperliquid; ações, ouro e petróleo ainda não.', tone: 'off' },
      {
        more: 'Como o Simulado executa, o replay e operar de verdade',
        body: [
          { p: 'As execuções seguem as regras da Hyperliquid — o livro, o slippage, as taxas ({hlTaker} taker e {hlMaker} maker, mais os {feeStd} da RXN), financiamento a cada hora e liquidação. Posições e ordens continuam neste navegador quando você volta; o que o mercado fez enquanto você estava fora acontece com elas como teria acontecido.' },
          {
            ul: [
              '**Boleta** — a própria do Simulado: o valor como margem, tamanho ou risco, como executa e Só reduzir (no Demo, a mercado).',
              '**Replay** — reveja o dia de ontem de ×1 a ×60 em uma conta separada, ao lado da conta ao vivo.',
              '**Grid** — o bot de grid roda no Simulado. [Grid](/docs/tools#grid).',
              '**Real / Simulado** — o seletor no topo. O Simulado só liga quando você escolhe: pelo seletor, por um link do Simulado ou com **Começar no simulado** nas configurações; recarregar a página mantém o modo em que você estava; uma nova visita abre no Real, ou no Simulado com **Começar no simulado**. Sua conta do Simulado fica guardada de qualquer forma.',
            ],
          },
        ],
      },
      { h2: 'Cinco passos no Simulado', id: 'path' },
      { p: 'Novo em futuros? Cinco passos curtos no Simulado levam você de dois botões a um plano que um bot pode seguir.' },
      { note: 'A trilha no simulado ainda não está ativada neste site.', tone: 'off', when: '!path' },
      {
        more: 'Os cinco passos',
        body: [
          {
            ol: [
              '**Primeira operação** — escolha um valor e depois **Long** ou **Short**. Antes do toque, o ticket mostra o máximo que você pode perder e quanto paga.',
              '**Stop** — coloque um stop na sua posição e veja o preço em que ela fecha. O Guard já fica onde uma posição pode ser liquidada, antes da liquidação.',
              '**Saída** — feche metade e depois o resto. Fechar metade fixa parte do resultado; o resto continua aberto.',
              '**Plano** — três linhas: por que você entra, onde está errado e, se quiser, onde realiza.',
              '**Bot** — inicie um bot no simulado: um bot a partir de uma frase leva seu plano com o stop, e o take se houver; um grid começa no ticket; no celular, em Bots. Os bots no simulado rodam com o RXN aberto. Depois, quando estiver pronto, conecte uma carteira.',
            ],
          },
          { p: 'Cada passo destaca a parte do terminal de que trata e fica feito quando você o faz ali. **Pular** deixa um passo para depois, a fileira de cinco traz qualquer passo de volta e o X fecha a trilha de vez. No computador é um cartão acima do ticket; no celular, uma folha sob o gráfico. Não aparece num aparelho onde uma carteira já foi conectada. Tudo é dinheiro de teste: sem carteira e sem nenhuma ordem na Hyperliquid.' },
          { h3: 'Plano' },
          { p: 'Ao lado das três linhas do plano, a tendência de 1 hora, 4 horas e um dia: o que o preço fez, não uma previsão. Abaixo, quanto custa o stop se for atingido, com as taxas.' },
          {
            ul: [
              'Se a posição ainda não tem stop, «onde estou errado» começa no preço do Guard, pouco antes da liquidação, e o acompanha até você digitar o seu: um preço novo quando o Guard se move, o campo vazio quando você desliga o Guard.',
              'A linha abaixo do campo diz de quem é o preço. Ali o Guard fecha a mercado, antes da liquidação, e um preço que salta pode ser executado além dele.',
              'Coloque o seu próprio stop mais perto: um stop além do preço do Guard, mais perto da liquidação, não é salvo, porque o preço chega ao Guard antes.',
              '**Salvar o plano** põe o stop na sua posição aberta, e o take só se você o deu.',
            ],
          },
        ],
      },
      { h2: 'Conecte uma carteira', id: 'wallet' },
      { p: 'Rabby, MetaMask, Coinbase Wallet ou qualquer carteira de navegador. Sua conta da Hyperliquid é a dessa carteira.' },
      {
        more: 'No celular',
        body: [
          { p: 'A RXN funciona com as carteiras EVM do seu navegador que se anunciam para a página. Sua conta da Hyperliquid é a conta desse endereço de carteira — a mesma que você vê em app.hyperliquid.xyz.' },
          {
            ul: [
              'No celular, **Conectar carteira** oferece abrir a página em que você está no navegador do próprio app da sua carteira — MetaMask, Coinbase, Trust ou Bitget com um toque —, onde a carteira está e se conecta como no computador.',
              'Para outra carteira, copie o link ali e cole no navegador da carteira. Sua carteira só assina; ela nunca entrega a chave dela à RXN.',
            ],
          },
        ],
      },
      { h2: 'Depositar', id: 'deposit' },
      { p: 'Abra **Depositar** no menu da conta: envie qualquer token de qualquer rede e ele chega como USDC. A RXN não cobra taxa.' },
      {
        more: 'Os caminhos de entrada e de saída',
        body: [{ p: 'Abra **Depositar** no menu da conta ou na boleta: uma conta sem dinheiro vê ali quatro passos — **Conecte**, **Adicione dinheiro**, **Ative o trading**, **Opere** — com **Depositar** no passo em que está. Envie qualquer token de qualquer rede e ele chega como USDC na sua conta da Hyperliquid, ou faça a ponte de USDC da Arbitrum pelo caminho oficial. [Depositar](/docs/account#deposit). Saque quando quiser pelo mesmo menu — sua carteira assina. [Sacar](/docs/account#withdraw).' }],
      },
      { h2: 'Ative o trading', id: 'enable' },
      { p: 'Toque em **Ativar trading** e assine a chave da RXN, que opera e nunca pode sacar, e o teto da taxa.' },
      {
        more: 'O que você assina',
        body: [{ p: 'Você assina a **chave da RXN**, válida por {keyDays} dias ({keyDefault}, a menos que você escolha outro prazo), e, uma única vez, o teto da taxa da RXN ({builderCeiling}). A RXN cobra menos que esse teto: {feeStd} na maioria das ordens. [A chave da RXN](/docs/security#key).' }, { p: 'Em uma conta padrão, uma linha discreta abaixo do botão também oferece **saldo único**: seu USDC passa a valer em todos os mercados em USDC, e nenhum mercado mostra $0 enquanto seu dinheiro está em outro lugar. É opcional e assinado à parte: o trading é ativado sem ele. [Conta unificada](/docs/account#unified).', when: 'trading' }],
      },
      { h2: 'Seu primeiro trade', id: 'first' },
      { p: 'Digite o valor e toque em **Long** ou **Short**. Um Long a 1× não tem preço de liquidação, então nenhum stop automático é colocado.', when: 'simpleOpens' },
      { p: 'Digite o valor e toque em **Long** ou **Short**.', when: '!simpleOpens' },
      {
        more: 'Passo a passo, e como fechar',
        body: [
          { p: 'Em um aparelho novo, [a boleta simples](/docs/trading#simple) abre primeiro: um valor e dois botões, a 1× com margem isolada. Em um Short, o Guard fecha a posição antes da liquidação, mas um preço que salta — na abertura, com uma notícia — pode passar dele. **Avançado** abre a boleta completa, passo a passo:', when: 'simpleOpens' },
          {
            ol: [
              'Escolha um mercado e **Long** (você ganha se o preço subir) ou **Short** (você ganha se ele cair).',
              'Digite **seu dinheiro** em USDC — a margem; abaixo, no mesmo quadro, a posição que ele abre com a sua alavancagem e as moedas. O menu no fim do campo aceita, em vez disso, o **tamanho da posição** ou **moedas**.',
              'Defina a **alavancagem** no topo da boleta ({defaultLeverage}, a menos que você escolha outra; até o máximo do mercado na Hyperliquid, com um consentimento acima de {consentAbove}), e **Isolada** ou **Cruzada** ao lado.',
              'Leia a linha acima do botão: o preço de liquidação e a taxa completa; o resto fica em **Detalhes**.',
              'Toque no botão: ele diz seu dinheiro e a posição que abre. Em uma ordem pelo gráfico, você vê antes uma **revisão**. Sua posição aparece abaixo; se ela pode ser liquidada, o Guard entra nela por padrão.',
            ],
            when: 'ticket2',
          },
          {
            ol: [
              'Escolha um mercado e **Long** (você ganha se o preço subir) ou **Short** (você ganha se ele cair).',
              'Digite a **margem** em USDC — o dinheiro que você coloca — ou mude para tamanho em moedas, ou para **Risco**: o máximo que você aceita perder no seu stop.',
              'Defina a **alavancagem** ({defaultLeverage}, a menos que você escolha outra; até o máximo do mercado na Hyperliquid, com um consentimento acima de {consentAbove}).',
              'Leia a linha acima do botão: preço de liquidação, custo e quanto você perde no stop.',
              'Toque no botão. Em uma ordem pelo gráfico, você vê antes uma **revisão**. Sua posição aparece abaixo; se ela pode ser liquidada, o Guard entra nela por padrão.',
            ],
            when: '!ticket2',
          },
          { p: 'Para fechar, toque em **Fechar** na posição (ou em metade, ou em uma parte). O **Pânico** fecha todas as posições e cancela todas as ordens após uma confirmação. [Trading](/docs/trading).' },
        ],
      },
      { h2: 'Opções da boleta', id: 'switches' },
      { p: 'Long ou Short e o valor; em **Mais opções**, o tipo de ordem e interruptores desligados de início: TP, SL, entrada, stop móvel, DCA.' },
      {
        more: 'O que cada opção faz',
        body: [
          {
            ul: [
              '**Valor** — seu próprio dinheiro, a margem; abaixo, no mesmo quadro, a posição que ele abre com a sua alavancagem e as moedas. O menu da unidade aceita, em vez disso, o tamanho da posição ou moedas — a operação continua a mesma — e lembra sua escolha neste aparelho. 25 · 50 · 75 · 100% são partes do seu dinheiro disponível.',
              '**O «i» ao lado do valor** — diz que o valor é o seu próprio dinheiro e a posição é o valor × a sua alavancagem.',
              '**Take profit** — um preço ou um percentual a partir da sua entrada; até 5 alvos, cada um fechando uma parte igual do que esta ordem executar, ao lado das suas outras saídas quando ela executa: nenhuma sua é retirada. Vários alvos vão com Mercado ou Limite; uma entrada Stop leva um só take profit.',
              '**Stop loss** — um preço ou um percentual a partir da sua entrada; vai junto com a ordem. Ligado sem preço, a ordem espera até você digitar um.',
              '**Mover o stop para a entrada** — quando o lucro desta operação chega ao seu percentual, o stop dela vai para a entrada dela mais as duas taxas; precisa de um stop loss. Quem move é a página: funciona enquanto ela estiver aberta.',
              '**Stop móvel** — o da própria Hyperliquid, colocado sobre o que esta ordem executou quando ela executa; sem taxa da RXN. Em Mais, **Stop móvel** coloca um numa posição que você já tem.',
              '**Ordens DCA** — de 2 a 10 ordens somente maker, a um passo uma da outra contra a sua entrada, cada uma a anterior vezes o seu multiplicador, montadas como uma Escala. Cada uma leva seu take profit e seu stop do próprio tamanho, com o stop além da última; a entrada e todas as ordens DCA são conferidas com suas regras e sua margem livre antes de enviar. Com DCA: um take profit e um stop. As execuções delas pagam {feeAlgo} à RXN. A perda no stop, o máximo que você pode perder, o preço de liquidação e o Guard contam a operação inteira, com todas as ordens DCA executadas.',
              '**Somente reduzir** — a ordem só pode diminuir a sua posição; o valor dela é o tamanho da posição, em dólares ou moedas.',
            ],
          },
          { p: 'Antes do botão, uma linha com o preço de liquidação e a taxa completa, da Hyperliquid e da RXN; o resto fica em Detalhes; o botão diz os dois números: seu dinheiro e a posição. Ao lado de Mercado e Limite, Mais reúne Escala, TWAP, Perseguir e Stop. O que espera uma execução é colocado na execução dessa mesma ordem: se a operação fechar antes — pelo stop, pelo take profit ou pela sua mão —, nada é colocado numa posição aberta depois.' },
        ],
      },
      { h2: 'TWAP e trailing stop da RXN', id: 'own-algos' },
      { p: 'TWAP e trailing podem rodar na RXN em vez da corretora: cada parte é uma ordem comum com a taxa da RXN. Funciona enquanto esta aba estiver aberta.' },
      { note: 'Ainda não está aberto neste site.', tone: 'off', when: '!ownAlgos' },
      {
        more: 'Como a RXN os executa',
        body: [{ p: 'Escolha RXN em TWAP ou trailing no ticket. Um TWAP é dividido em partes ao longo do seu tempo: cada parte é executada na hora, sem se afastar do meio do livro além do seu limite de preço; o que uma parte não preencheu passa para as seguintes, e a execução para no seu limite de perda.' }, { p: 'Um trailing stop é um stop comum que a RXN sobe atrás do melhor preço (desce numa posição vendida): o stop novo é colocado antes de o antigo sair.' }, { p: 'Cada ordem paga à RXN {feeStd} ({feeGrowth} num mercado HIP-3 em modo de crescimento), como uma ordem manual, e os seus limites a conferem como qualquer ordem. Feche a aba e o TWAP para; o último stop fica onde está. «Corretora» os executa na própria Hyperliquid, sem taxa da RXN.' }, { p: 'Um TWAP também para quando esta aba não consegue conduzi-lo por dois minutos (um computador em repouso), quando a RXN pausa o trading ou com o Panic em qualquer aba deste navegador. Uma ordem cuja resposta se perdeu é procurada pelo seu id antes de qualquer novo envio. Se não for possível saber o que ela fez em cerca de um minuto e meio, a execução para e diz isso: nunca envia uma parte ao lado de outra que pode ter sido executada.' }, { p: 'Cada ordem leva um vencimento pelo relógio da Hyperliquid: uma presa no caminho é recusada, nunca executada tarde. As partes mantêm seus horários também numa aba em segundo plano. Um trailing stop que termina tira primeiro o stop sobrando; se não conseguir, avisa que o stop continua lá.' }],
      },
      { h2: 'Onde a RXN funciona', id: 'apps' },
      { p: 'Hoje, em qualquer navegador, como app web e na versão para celular; Windows e o bot do Telegram estão em acesso antecipado, o Android em construção.', when: 'monitor' },
      { p: 'Hoje, em qualquer navegador, como app web e na versão para celular; Windows está em acesso antecipado, o Android e o bot do Telegram em construção.', when: '!monitor' },
      {
        more: 'Cada app e o status dele',
        body: [{ p: 'O rxn.gg funciona em qualquer navegador, no computador ou no celular, e é instalado como app web a partir de [rxn.gg/apps](/apps). A versão para celular, o app Android para o Seeker, o app para Windows e o bot do Telegram estão descritos, cada um com seu status, em [Celular e apps](/docs/apps).' }],
      },
      { h2: 'Hoje', id: 'today' },
      { p: 'rxn.gg/today: o que olhar hoje e a sua lista do dia.' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!today' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**O mercado em uma linha** — o BTC e a sua variação, a parcela dos mercados em alta e o financiamento mais extremo com o lado que o paga. Quando a maioria dos mercados sobe e o BTC não cai (ou o contrário), o mercado tem uma direção; caso contrário, diz que não há nenhuma — seja seletivo hoje.',
              '**Eventos** — divulgações de inflação, emprego e do Fed nos EUA, relatórios de petróleo e resultados de empresas de hoje e de amanhã, no seu próprio calendário: com horário quando o calendário o tem; senão, antes da abertura nos EUA, após o fechamento ou só o dia.',
              '**Vale uma olhada hoje** — de três a cinco mercados entre cripto, ações, índices e commodities, ordenados pelo índice de atividade do rastreador (volume, movimento, financiamento, contratos em aberto, níveis), com alguns pontos a mais para um mercado com evento próprio hoje e até duas vagas reservadas para uma ação, um índice ou uma commodity em foco.',
              '**Por que, e onde se desfaz** — um motivo simples, as últimas 24 horas como uma linha e onde essa situação termina: além da borda mais distante de um nível, ou da mínima (máxima) de quatro horas após um grande movimento — nunca mais perto que o ruído do mercado. Sem direção, mostra a faixa de quatro horas.',
              'Não é sinal de compra ou venda: **Detalhes** mostra os números por trás.',
              '**A leitura fica parada** — é feita assim que os mercados chegam; preços, motivos e gráficos seguem ao vivo, e os mercados ficam no lugar até você tocar em **Ler de novo**.',
              '**Lista de hoje** — de um a três mercados, guardados neste dispositivo: fixados com uma ★ no terminal e na mesa de scalping, a um toque do gráfico.',
              '**Minhas regras de hoje** — o seu risco por trade, o limite de perda diária e Só com plano, como você os definiu em Minhas regras; **Editar** abre a mesma tela. Nada novo é imposto aqui.',
              '**Grátis** — sem assinatura; os dados são os da própria Hyperliquid.',
            ],
          },
        ],
      },
    ],
  },

  account: {
    title: 'Conta e dinheiro',
    description: 'Deposite de qualquer rede ou da Arbitrum, saque para qualquer rede, a conta unificada da Hyperliquid e swaps e pontes no rxn.gg/bridge, com suas taxas.',
    lead: 'Sua conta é a sua própria conta da Hyperliquid: a RXN ajuda a pôr e tirar dinheiro, sem nunca ficar com ele.',
    blocks: [
      {
        steps: [
          { title: 'Deposite', text: 'Qualquer token de qualquer rede chega como USDC. A RXN não cobra taxa.' },
          { title: 'Opere', text: 'Esse USDC é a sua margem. A boleta mostra quanto está livre.' },
          { title: 'Saque', text: 'Para qualquer rede, a qualquer hora. Sua carteira assina, nunca a chave da RXN.' },
        ],
      },
      {
        flow: [
          { title: 'Qualquer rede, qualquer token', text: 'Solana, Ethereum, Base, Arbitrum e muitas outras.' },
          { title: 'Relay ou Arbitrum', text: 'Uma rota que você vê por inteiro antes de assinar.' },
          { title: 'Sua conta da Hyperliquid', text: 'USDC, pronto para ser margem.' },
        ],
        caption: 'Um depósito, do início ao fim. O saque faz o caminho de volta, assinado pela sua carteira.',
      },
      { h2: 'Sua conta da Hyperliquid', id: 'hl-account' },
      { p: 'Cada carteira tem uma conta na Hyperliquid, e o USDC dela é a sua margem. [rxn.gg/portfolio](/portfolio) mostra tudo.' },
      {
        more: 'Saldos em outras plataformas',
        body: [{ p: 'Em uma conta unificada (a maioria das novas), o mesmo USDC também é a margem das plataformas HIP-3 que liquidam em USDC, como a trade[XYZ]. Em uma conta padrão, cada plataforma tem o próprio saldo em USDC: a boleta mostra quanto há em cada lugar e move com uma única assinatura. Uma plataforma que liquida em outro token precisa desse token. O terminal mostra seu saldo, o que está livre e o que está retido como margem, no menu da conta e em [rxn.gg/portfolio](/portfolio) — cada saldo, posição, ordem, trade, pagamento de financiamento, depósito e saque, lidos direto da Hyperliquid.' }],
      },
      { h2: 'Conta unificada', id: 'unified' },
      { p: 'A maioria das contas novas é unificada: um saldo por token, e nada a mover entre “spot” e “perps”.' },
      {
        more: 'Como a margem é calculada',
        body: [{ p: 'Em uma conta **unificada**, há um saldo spot por token, e o USDC nele é a margem para os perpétuos da Hyperliquid e para as plataformas HIP-3 que liquidam em USDC. O disponível é o saldo menos o que as posições e ordens abertas retêm. A RXN identifica o modo da sua conta e calcula a margem do mesmo jeito que a Hyperliquid.' }],
      },
      {
        more: 'Em uma conta padrão',
        when: 'trading',
        body: [
          { p: 'Quando o saldo próprio de um mercado está vazio e seu USDC está em outro lugar, a boleta mostra quanto há em cada lugar e traz com uma única assinatura. Funciona em todos os mercados: ações, índices, ouro e os perps da própria Hyperliquid.' },
          { ul: ['**Saldo único** muda a conta inteira para unificada, e não sobra nada para mover. A Hyperliquid recomenda isso para a maioria das pessoas e limita a {unifiedActions} ações por dia, então fique no padrão com bots de alto volume. A RXN nunca oferece isso ao próprio endereço de builder: a Hyperliquid só paga taxas de builder no padrão.', '**Mover** envia qualquer valor, ou tudo, da sua conta principal, do spot ou de outra plataforma para esse mercado. Nada mais muda, e a RXN não cobra taxa.'] },
          { p: 'Sua carteira assina as duas coisas, e só quando você pede. A chave da RXN não assina nenhuma.' },
        ],
      },
      { h2: 'Depositar', id: 'deposit' },
      { p: 'Abra **Depositar** no menu da conta: qualquer token de qualquer rede, ou USDC da Arbitrum pelo caminho oficial.' },
      { note: 'Menos de {arbitrumMin} enviado à ponte da Hyperliquid na Arbitrum se perde: a Hyperliquid não credita.', tone: 'warn' },
      { note: 'O depósito de qualquer rede pela Relay não está ativado neste site.', tone: 'off', when: '!bridge' },
      {
        more: 'Os dois caminhos, o tempo e as taxas',
        body: [
          { scheme: 'money', labels: ['Sua carteira na Arbitrum', 'Sua conta na Hyperliquid', 'Depósito · a partir de {arbitrumMin} · ~1 min', 'Saque · taxa de {hlWithdrawFee} · ~5 min'], caption: 'O caminho oficial nos dois sentidos: sua carteira assina cada um, a taxa de saque é da Hyperliquid e a RXN não cobra nada.' },
          { p: 'Com uma carteira conectada, **Depositar** abre num único cartão. Dinheiro já na sua conta da Hyperliquid: **Operar aqui** ativa o trading, sem depósito. Dinheiro na sua carteira: a RXN lê Arbitrum, Base, Ethereum, Solana e as outras redes que atende, cota o saldo mais barato (USDC primeiro) e oferece **Mover $100 e operar**, com o custo, o mínimo que chega, o tempo e o número de assinaturas à vista antes de tocar. O trading é ativado no mesmo fluxo, e o ticket abre com o dinheiro que chegou. Todas as outras formas ficam em **Outras formas**.', when: 'bridge' },
          {
            when: 'bridge',
            table: {
              head: ['Caminho', 'De', 'O que chega', 'Tempo', 'Taxas'],
              rows: [
                ['**Qualquer rede** (Relay)', 'Qualquer token em qualquer rede atendida pela Relay — Solana, Ethereum, Base, Arbitrum, Robinhood Chain e muitas outras', 'USDC na sua conta da Hyperliquid', 'Em geral, de segundos a minutos', 'RXN 0. A taxa da Relay e a taxa de rede aparecem antes de você assinar'],
                ['**Arbitrum · oficial**', 'USDC na Arbitrum', 'USDC na sua conta da Hyperliquid', 'Cerca de um minuto', 'RXN 0. Gas da Arbitrum em ETH. No mínimo {arbitrumMin}'],
              ],
            },
          },
          { p: 'Em **Qualquer rede**, você escolhe a rede e o token, digita o valor e assina uma vez (duas, quando o token precisa antes de uma aprovação). Um solver paga o USDC na sua conta; se a ordem não for executada, o valor é reembolsado na rede de origem. O primeiro depósito em uma nova conta da Hyperliquid inclui a ativação única de $1 da própria Hyperliquid.', when: 'bridge' },
          { p: 'A janela não deixa você enviar menos de {arbitrumMin} à ponte da Hyperliquid na Arbitrum.' },
        ],
      },
      {
        more: 'De uma corretora, e moedas como BTC',
        body: [
          { p: 'De uma corretora, saque USDC para o endereço da sua carteira na Arbitrum (ou em outra rede) e depois deposite como acima. Nunca envie de uma corretora direto para o contrato da ponte da Hyperliquid: a Hyperliquid credita quem enviou, e quem enviou seria a corretora.' },
          { p: 'BTC, ETH, SOL nativos e outras moedas também podem entrar pela **Unit**, a camada de ativos da Hyperliquid, como UBTC, UETH e USOL no spot. A RXN mantém esse caminho no código, mas mostra os dois caminhos acima, que entregam USDC — a margem — diretamente.' },
        ],
      },
      { h2: 'E-mail e cartão', id: 'email-card' },
      { p: 'Sem carteira? **Continuar com e-mail** abre uma que é sua, e **Pagar com cartão** compra USDC nela.' },
      { note: 'O acesso por e-mail e o pagamento com cartão não estão ativados neste site.', tone: 'off', when: '!privy' },
      {
        more: 'Como funciona e quanto custa',
        body: [
          {
            ul: [
              '**Acesso** — digite seu e-mail e os seis dígitos que chegam nele, ou use o Google. Na primeira vez uma carteira é criada para você e continua sendo a mesma. No RXN para Android só o e-mail é oferecido.',
              '**A carteira é sua** — a chave dela fica selada com a Privy, nunca com a RXN. Ela não tem janela própria, então só é assinado em silêncio o que você acabou de tocar: a chave de trading da RXN, a taxa da RXN e a transferência do cartão. Todo o resto aparece antes na janela da RXN, com o valor e o destinatário. **Exportar chave** na conta mostra a chave, e com ela a carteira abre na MetaMask ou na Rabby.',
              '**Uma segunda etapa** — seu e-mail abre a carteira, então quem conseguir ler sua caixa de entrada também poderia abri-la. Antes de o dinheiro sair da conta, antes de ativar o trading num navegador e antes de mostrar a chave, a RXN pede um código de um app autenticador.',
              'A RXN pede que você o adicione logo após o primeiro login; até lá, nenhum dinheiro entra na carteira nem sai da conta, e a chave não é mostrada. Os saques vão para um endereço que você digita.',
              '**Pagamento com cartão** — escolha um valor e a janela da MoonPay se abre: ela mostra a própria taxa e aceita o cartão. No primeiro pagamento a MoonPay verifica sua identidade. Os USDC chegam à sua carteira na Arbitrum em minutos. Onde a Meld também é oferecida, escolha-a acima do valor para pagar em dólares ou euros: a janela dela funciona do mesmo jeito.',
              '**Para sua conta, sem gas** — quando os USDC chegam, um botão com o valor os move: uma assinatura, e em segundos estão na sua conta na Hyperliquid. Nada se move sozinho. O custo aparece antes de pagar: cerca de um centavo, ou cerca de $1,20 na primeira vez, já com o $1 que a Hyperliquid cobra por uma conta nova. A RXN não cobra taxa. O pagamento com cartão fica oculto onde a RXN não é oferecida; a MoonPay decide quais cartões e países atende.',
            ],
          },
        ],
      },
      { h2: 'Sacar', id: 'withdraw' },
      { p: 'Abra **Sacar**, ao lado de Depositar. Sua carteira assina; a RXN não pode impedir nem reter um saque.' },
      {
        more: 'Os dois caminhos, o tempo e as taxas',
        body: [
          { p: 'A janela mostra quanto você pode sacar agora: o que as posições e ordens abertas retêm como margem fica na conta. Duas abas:', when: 'withdraw' },
          {
            when: 'withdraw',
            table: {
              head: ['Caminho', 'Para', 'Tempo', 'Taxas'],
              rows: [
                ['**Qualquer rede** (Relay)', 'Qualquer rede e token atendidos pela Relay, para a sua própria carteira ou outro endereço', 'Em geral, de segundos a minutos', 'RXN {bridgeBridge} quando é USDC para USDC em outra rede, {bridgeSwap} quando o token muda. As taxas da Relay e da rede aparecem antes de você assinar'],
                ['**Arbitrum · oficial**', 'USDC na Arbitrum, para a mesma carteira', 'Cerca de 5 minutos', 'Hyperliquid {hlWithdrawFee}. RXN 0'],
              ],
            },
          },
          { p: 'Sua carteira assina o próprio saque — a chave da RXN não pode. Se o valor for maior que o disponível, a janela informa quanto está livre e que fechar ou reduzir uma posição libera mais.', when: 'withdraw' },
          { note: 'Em uma conta unificada, a Relay vê o USDC spot como um ativo próprio, então um saque de USDC para USDC pode ser cotado na taxa de swap. A cotação mostra a taxa da RXN antes de você assinar.', tone: 'info', when: 'withdraw' },
          { p: 'Você também pode sempre sacar em app.hyperliquid.xyz com a mesma carteira.' },
        ],
      },
      { h2: 'Ponte e swap', id: 'bridge' },
      { p: '[rxn.gg/bridge](/bridge) move tokens entre redes e para a Hyperliquid, com cada taxa mostrada antes de você assinar.', when: 'bridge' },
      { note: 'O rxn.gg/bridge não está ativado neste site.', tone: 'off', when: '!bridge' },
      {
        when: 'bridge',
        more: 'As rotas e a taxa da RXN em cada uma',
        body: [
          { p: 'Swap em uma rede, ponte entre redes, depósito na sua conta da Hyperliquid ou saque dela, pelas rotas da Relay, na janela da própria RXN.' },
          {
            table: {
              head: ['Rota', 'Exemplo', 'Taxa da RXN', 'Em {exBridgeSize}'],
              rows: [
                ['Depositar na Hyperliquid', 'Qualquer token → USDC na sua conta', '0', '$0'],
                ['Ponte — o mesmo token para outra rede', 'USDC na Base → USDC na Arbitrum', '{bridgeBridge}', '{exBridgeBridge}'],
                ['Swap — o token muda', 'ETH → USDC na Base; SOL → ETH', '{bridgeSwap}', '{exBridgeSwap}'],
              ],
            },
          },
          { p: 'A taxa da própria Relay, as taxas de rede, o gas na outra rede, o impacto no preço, o custo total e o mínimo que você vai receber aparecem linha por linha antes de você assinar. As redes principais vêm primeiro — Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, Arbitrum — e todas as outras redes atendidas pela Relay ficam na busca. **Suas transferências** lista cada ordem que sua carteira fez na Relay, aqui ou em outro lugar: concluída, em andamento, com falha ou reembolsada.' },
        ],
      },
      {
        more: 'O que a RXN confere antes de você assinar',
        body: [
          { p: 'A RXN não aceita nada só pela palavra da Relay. Antes que sua carteira veja uma etapa, a RXN a decodifica e recusa a rota inteira se alguma etapa fizer algo que ela não consegue ler:' },
          {
            ul: [
              'uma aprovação só do valor, só para o próximo contrato;',
              'um depósito no depositário da Relay de exatamente o valor, com você como depositante;',
              'um swap reconstruído byte a byte: a taxa da Relay dentro do limite, o contrato de swap vindo do registro da própria 0x, o mínimo recebido pelo menos igual ao mostrado, a saída para você;',
              'na Solana, só o programa da Relay ou o Jupiter, você como única autoridade, sem taxa de plataforma oculta, saída para a sua própria conta, taxa de prioridade de até 0,005 SOL;',
              'a partir da Hyperliquid, exatamente o valor para o depositário da Relay;',
              'um endereço Bitcoin conferido pelo checksum; os contratos da Relay fixados no código da RXN, nunca tirados da resposta da Relay;',
              'impacto no preço acima de 30% ou um piso abaixo de 90% do que a Relay diz que chega — recusado.',
            ],
          },
          { p: 'Limites: sem swaps em uma rede onde a 0x não tem rota (a HyperEVM tem pontes e depósitos, sem swaps); Bitcoin só como destino; Tron, TON e XRP não são atendidas.' },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'HYPE e USDC entre a Elysium, sua conta na Hyperliquid e outras redes no [rxn.gg/bridge](/bridge), pela Relay.', when: 'bridgeElysium' },
      { note: 'A Elysium no rxn.gg/bridge está em construção e não está ativada neste site.', tone: 'off', when: '!bridgeElysium' },
      { note: 'Para sair da Elysium, você vê dois preços antes de assinar: uma rota rápida pela Relay e a ponte da Elysium.', tone: 'warn', when: 'bridgeElysium' },
      {
        more: 'O que é a Elysium, como sair dela e a taxa da RXN',
        body: [
          { p: 'A Elysium é a L2 da Kinetiq sobre a Hyperliquid, rede 99901, com HYPE como gas. A rede 1339 da Vulcan Forged também se chama Elysium: é outra rede.' },
          { p: 'Para sair da Elysium há dois caminhos, e a cotação mostra os dois antes de você assinar. O rápido é o da Relay: um solver paga você na hora na outra rede e cobra seu preço por isso — o número da própria cotação, com uma linha amarela quando passa de {elysiumExitWarn}. Uma rota saindo da Elysium ou indo para ela que custaria a você mais de {elysiumMaxLoss} não é oferecida. A ponte própria da Elysium leva cerca de {elysiumExitDays} dias e não cobra pela rapidez; a RXN não envia por ela por você.' },
          { p: 'A taxa da RXN é a da ponte: 0 para sua conta na Hyperliquid, {bridgeBridge} quando HYPE ou USDC vai para o mesmo token em outra rede, {bridgeSwap} quando o token muda. Um swap na Elysium passa só pela 0x, com o contrato lido do próprio registro da 0x lá; cada etapa é verificada antes de você assinar, como em qualquer rede.' },
        ],
      },
      { h2: 'Ganhar', id: 'earn' },
      { p: '[rxn.gg/earn](/earn): os pools da Hyperliquid — HLP, staking de HYPE, vaults de traders — cada um com rendimento, bloqueio e risco.', when: 'earn' },
      { note: 'rxn.gg/earn ainda não está ativado neste site.', tone: 'off', when: '!earn' },
      { note: 'Depósitos e staking abrem na RXN após um teste na testnet. Até lá, o botão de cada pool o abre na Hyperliquid.', tone: 'warn', when: 'earn' },
      {
        more: 'Os pools, seus bloqueios e como os números são contados',
        body: [
          {
            ul: [
              '**HLP** — o vault da própria Hyperliquid: faz mercado e assume as liquidações. O número dele são os últimos 30 dias como foram, com o mesmo ritmo em um ano ao lado. Você pode sacar 4 dias após o seu último depósito. Risco: médio.',
              '**Staking de HYPE** — apoie um validador e receba recompensas em HYPE, na taxa que a Hyperliquid define pelo total em staking, menos a comissão do validador. Seu stake continua em HYPE, então o valor em dólares acompanha o preço do HYPE; sair leva 1 dia para tirar do validador e 7 dias na fila, com no máximo 5 saques esperando ao mesmo tempo. Risco: médio.',
              '**Vaults de traders** — todos os vaults abertos entre os maiores com pelo menos um mês, do maior para o menor; uma perda aparece tão clara quanto um ganho: os últimos 30 dias de cada um para um depositante, já sem os 10% de lucro do líder, nunca convertidos em ano. Você pode sacar 1 dia após o seu último depósito. Risco: alto.',
              '**Um bloqueio por vault** — cada novo depósito bloqueia de novo o valor inteiro naquele vault.',
            ],
          },
          { p: 'Seus depósitos, o que renderam e o que você pode sacar agora são lidos dos dados públicos da Hyperliquid para o endereço conectado; nada é assinado. Resultados passados, não uma promessa: um pool pode perder dinheiro.' },
        ],
      },
    ],
  },

  trading: {
    title: 'Trading',
    description: 'Ordens, a boleta simples, alavancagem até o máximo do mercado, margem, liquidação, Guard, financiamento, horários e fins de semana na RXN.',
    lead: 'Uma boleta para todo mercado da Hyperliquid: veja custo, preço de liquidação e risco antes de enviar.',
    blocks: [
      {
        steps: [
          { title: 'Escolha o mercado e o lado', text: '**Long** ganha quando o preço sobe, **Short** quando ele cai.' },
          { title: 'Digite o valor', text: 'Seu próprio dinheiro; abaixo, a posição que ele abre. A alavancagem começa em {defaultLeverage}.' },
          { title: 'Leia a linha e envie', text: 'Acima do botão: preço de liquidação e taxa; o resto fica em **Detalhes**.' },
        ],
      },
      {
        shot: 'ticket2',
        caption: 'A boleta no BTC: Long ou Short, seu dinheiro e a linha acima do botão.',
        alt: 'A boleta da RXN no BTC: margem isolada a 5× e o interruptor do Guard, Long e Short, a tendência de uma hora, quatro horas e um dia, $250 do seu próprio dinheiro e abaixo, no mesmo quadro, a posição que ele abre a 5× com as moedas, partes rápidas de 25 a 100 %, Mais opções, a linha com o preço de liquidação e a taxa, com a parte da RXN, e o botão Long com seu dinheiro e a posição.',
      },
      { h2: 'Horários e fins de semana', id: 'hours' },
      { p: 'Todo mercado é negociado 24 horas por dia, inclusive ações dos EUA: o preço delas continua se movendo com Nova York fechada.' },
      { note: 'Na abertura, uma ação pode saltar além do seu stop. Aí o stop é executado no próximo preço.', tone: 'warn' },
      {
        more: 'Horário da bolsa e calendário de eventos',
        body: [
          { p: 'Os perpétuos na Hyperliquid são negociados 24 horas, todos os dias — ações e índices dos EUA também, mesmo com a Bolsa de Nova York fechada (ela abre das 09:30 às 16:00, horário de Nova York, em dias úteis). O terminal mostra se a NYSE está aberta, seus feriados e fechamentos antecipados.' },
          { p: 'O **calendário** ao lado da boleta lista o que move os mercados fora do cripto: balanços de empresas, inflação (CPI) e relatórios de emprego dos EUA às 08:30 de Nova York, decisões do Federal Reserve às 14:00. Antes de um evento, a boleta avisa e sugere uma alavancagem menor: {eventEarnings} durante balanços, {eventMacro} durante um relatório macro, {eventClosed} durante uma sessão fechada. É uma sugestão, não uma previsão.' },
        ],
      },
      { h2: 'Ordens', id: 'orders' },
      { p: '**Mercado** executa na hora, **Limite** espera no seu preço e **Stop** dispara quando o preço chega ao seu gatilho.' },
      {
        more: 'Todos os tipos de ordem e três formas de definir o tamanho',
        body: [
          {
            table: {
              head: ['Ordem', 'O que faz'],
              rows: [
                ['A mercado', 'Executa agora aos melhores preços do livro, dentro de {marketSlippage} do preço médio; o que não puder ser executado ali é cancelado.'],
                ['Limitada', 'Espera no seu preço. **GTC** — até ser executada ou cancelada; **IOC** — executa o que puder agora e cancela o resto; **Somente maker** (post-only) — só fica no livro, nunca tira liquidez (enviada por você, não paga nada à RXN).'],
                ['Stop', 'Vira uma ordem a mercado (ou limitada) quando o preço atinge o seu gatilho.'],
                ['TP / SL', 'Take profit e stop loss anexados à ordem, para a parte que abre. Com uma posição aberta no mercado, o ticket também define o TP/SL da própria posição — inteira ou em partes, sem ordem nova.'],
                ['Somente reduzir', 'Só pode diminuir sua posição, nunca abri-la ou invertê-la.'],
              ],
            },
          },
          { p: 'Ao lado de Mercado e Limite, **Mais** reúne Escala, TWAP, Perseguir, Stop e um stop móvel na sua posição. [Ferramentas](/docs/tools).', when: 'ticket2' },
          { p: '**Algo** reúne Perseguir (Chase), Escala (Scale), um stop móvel e TWAP. [Ferramentas](/docs/tools).', when: '!ticket2' },
          { p: 'Você pode dimensionar uma ordem de três formas: **Margem** (o USDC que você coloca, com as taxas), **Tamanho** (em moedas) ou **Risco** (o que você perde se o stop loss for executado no preço dele — a boleta calcula o tamanho; um salto de preço além do stop pode custar mais). A ordem mínima da Hyperliquid é {minOrder}.', when: '!ticket2' },
          { p: 'Você digita o valor de três formas, pelo menu no fim do campo: **Meu dinheiro** (a margem, o USDC que você coloca), **Tamanho da posição** (seu dinheiro vezes a alavancagem) ou **Moedas**. 25 · 50 · 75 · 100% são partes do seu dinheiro disponível. Dimensionar por **Risco** fica na boleta do Simulado. A ordem mínima da Hyperliquid é {minOrder}.', when: 'ticket2' },
          { p: 'Num mercado negociado em várias plataformas, uma linha sob o valor diz onde entrar com o seu tamanho custa menos, com a comparação ao lado. [Melhor plataforma](/docs/markets#venue).', when: 'venueLine' },
        ],
      },
      { h2: 'A boleta simples', id: 'simple' },
      { p: 'Um campo para o valor e dois botões: “Comprar NVDA por $50”, a 1× com margem isolada.' },
      {
        more: 'Como funciona',
        body: [
          { p: 'Neste site o dinheiro real opera na [nova boleta](/docs/start#switches), e a boleta simples abre no Simulado.', when: 'simpleDemo' },
          { note: 'A boleta simples não está ativada neste site.', tone: 'off', when: '!simple' },
          { p: 'Para um primeiro trade, a boleta completa pede demais. A boleta simples deixa um só campo — quanto você coloca — e dois botões, **Comprar** e **Vender** (**Long** e **Short** em cripto), no computador e no celular.' },
          {
            ul: [
              '**Abaixo do botão, três linhas** — quanto você pode perder, quanto vai pagar de taxas e se a bolsa de origem do mercado está fechada.',
              '**Seguro por padrão** — alavancagem de 1×, margem isolada e ordem a mercado dentro do slippage habitual: você perde no máximo o que colocou, com a taxa de abertura.',
              '**Guard só onde há liquidação** — Uma compra a 1× não tem preço de liquidação, então nenhum stop automático é colocado. Uma venda tem, perto do dobro do preço de entrada. Em uma venda, o Guard fecha a posição antes da liquidação, mas um preço que salta — na abertura, com uma notícia — pode passar dele. Se você desligou o Guard nesse mercado, **Ligar** está a um toque.',
              '**Campos avançados a um toque** — tipo de ordem, alavancagem, TP/SL e tamanho em moedas abrem a boleta completa; os números são os mesmos nas duas.',
              '**Para quem** — quem está começando nos perpétuos e quem quer uma ação a 1×, como no app de uma corretora.',
              '**Um celular sem carteira** — no lugar dos dois botões, primeiro **Testar no Demo** e embaixo **Conectar carteira**; o valor e suas linhas ficam acima.',
            ],
          },
        ],
      },
      { h2: 'Ordem inteligente', id: 'smart' },
      { p: 'Na aba Mercado, três formas de executar a mesma ordem — Passiva, Equilibrada, Urgente —, cada uma com seu custo total para o seu tamanho antes de clicar.' },
      {
        more: 'As três formas e quanto custa cada uma',
        body: [
          {
            table: {
              head: ['Forma', 'O que envia', 'Compromisso'],
              rows: [
                ['Passiva', 'Uma ordem somente maker no melhor bid (no melhor ask para vender)', 'Taxa maker da Hyperliquid; ela espera e pode nunca executar se o preço se afastar'],
                ['Equilibrada', 'Perseguir: somente maker no melhor preço, seguindo-o até {chaseCap} de distância; após {smartTake} segundos o que sobrar vai a mercado, nunca além desse preço', 'Taxas maker enquanto espera, taker no que toma; funciona enquanto a página estiver aberta'],
                ['Urgente', 'Uma ordem a mercado agora, dentro de {marketSlippage} do preço médio', 'Executa já; a taxa taker e o slippage'],
              ],
            },
          },
          { p: 'Cada forma é um botão com o preço total em dólares para o tamanho digitado e o livro do momento; abaixo da escolhida, uma linha diz quão certa é a execução e a taxa da RXN.' },
          {
            ul: [
              'Atrás do “i” ao lado de “Como executa”: o preço total em pontos-base, o preço de execução e as taxas da Hyperliquid e da RXN de cada forma.',
              'Equilibrado mostra uma faixa: de tudo esperando no melhor preço a tudo tomado no fim, no mesmo livro.',
              'Quando o livro é raso demais para o tamanho, o botão diz isso em vez de um número. A taxa da RXN em cada forma é a de [Taxas](/docs/fees).',
            ],
          },
          { p: 'Até você escolher, o ticket envia uma ordem a mercado, como sempre; sua escolha fica neste dispositivo. Equilibrada é o algoritmo Perseguir, então não leva TP/SL nem tamanho por risco; para Perseguir com seu próprio pior preço e tempo, use Perseguir em **Mais opções**. É uma comparação, não um conselho: o livro pode se mover antes de a ordem executar.' },
        ],
      },
      { h2: 'Alavancagem e margem', id: 'leverage' },
      { p: 'A alavancagem multiplica sua margem: {exMargin} com {exLeverage} sustentam uma posição de {exSize}, e ganhos e perdas crescem junto.' },
      { scheme: 'leverage', labels: ['Sua margem · {exMargin}', 'Sua posição · {exSize}', 'Alavancagem de {exLeverage}'], caption: 'Cada mercado tem seu próprio máximo. Acima de {consentAbove}, a boleta pede sua confirmação uma vez.' },
      {
        more: 'Margem isolada e cruzada',
        body: [
          { p: 'A RXN oferece o máximo de cada mercado na Hyperliquid; começa em {defaultLeverage} e, acima de {consentAbove}, a boleta pede que você marque “Estou ciente” uma vez.' },
          { p: 'Na boleta você digita seu próprio dinheiro, a margem; abaixo aparecem a posição que ele abre e as moedas. Abaixo da posição mínima da Hyperliquid, {minOrder}, a boleta diz quanto do seu dinheiro abre uma com a sua alavancagem.' },
          {
            ul: [
              '**Isolada** — a posição arrisca só a própria margem. Você pode adicionar ou retirar margem com ±. É o padrão.',
              '**Cruzada** — a posição usa toda a sua conta; uma posição perdedora pode levar o resto da conta junto.',
              'Alguns mercados HIP-3 aceitam só margem isolada. Uma posição mantém o modo com que foi aberta.',
            ],
          },
        ],
      },
      { h2: 'Liquidação', id: 'liquidation' },
      { p: 'Se as perdas consumirem a margem até o nível de manutenção, a Hyperliquid fecha a posição e a margem é perdida.' },
      {
        more: 'Como o preço de liquidação é definido',
        body: [{ p: 'A margem de manutenção é metade da margem inicial na alavancagem máxima do mercado. Quando as perdas levam a margem até ela, a Hyperliquid fecha a posição: isso é a **liquidação**. A boleta e a posição mostram o preço de liquidação; na margem cruzada, ele é uma estimativa (≈), porque depende do resto da conta. A RXN avisa quando uma posição já percorreu {riskWay} do caminho até a liquidação.' }],
      },
      { h2: 'Guard', id: 'guard' },
      { p: 'O **Guard** é um stop que a RXN coloca a {guardWay} do caminho até a liquidação: o trade fecha e parte da margem fica com você.' },
      { scheme: 'guard', labels: ['Entrada', 'Guard · {guardWay} do caminho', 'Liquidação'], caption: 'O preço cai, o Guard fecha a posição na linha dele, e o que sobrou da margem continua seu.' },
      { note: 'O Guard é um stop, não uma garantia: um mercado rápido ou a abertura após o fim de semana pode passar dele.', tone: 'warn' },
      {
        more: 'Onde o Guard fica e como acompanha sua posição',
        body: [
          { p: 'Quando você abre uma posição que pode ser liquidada, a RXN coloca na Hyperliquid uma ordem stop market somente reduzir para a posição inteira, a {guardWay} do caminho entre sua entrada e seu preço de liquidação, nunca a menos de {guardRoom} do preço de liquidação. Se o preço saltar além dela, a posição fecha no próximo preço — ou é liquidada.' },
          {
            ul: [
              'Ligado por padrão, em todos os mercados. Desligue-o em um mercado com um toque; seu dispositivo lembra.',
              'Ele acompanha sua posição: quando você adiciona margem ou muda a alavancagem ou o tamanho, a RXN o move — enquanto a RXN estiver aberta com o trading ativado.',
              'É uma ordem na Hyperliquid: ela continua lá mesmo se você fechar a RXN.',
              'A execução dele paga a taxa de fechamento da RXN ({feeStd}; {feeGrowth} em um mercado em modo de crescimento). O histórico marca “Fechado pelo Guard”.',
            ],
          },
        ],
      },
      { h2: 'Limite diário da conta', id: 'day-limit' },
      { p: 'Um limite por dia para a conta inteira: perda, volume, alavancagem — para você, algoritmos, bots e agentes.' },
      {
        more: 'O que ele bloqueia e o que nunca bloqueia',
        body: [
          {
            ul: [
              '**Você define uma vez** — na boleta, para esta conta neste dispositivo: o máximo que ela pode perder em um dia, o máximo que pode operar e a alavancagem máxima. Cada parte é opcional.',
              '**Uma só contagem** — trades fechados, taxas e financiamento de cada execução desde a meia-noite no seu dispositivo, seja quem for que operou: você, um algoritmo, o grid ou o seu agente. Uma posição aberta conta quando fecha.',
              '**Quando é atingido** — nada novo abre até a meia-noite, nem pela boleta, nem por um algoritmo, o grid ou um agente. A boleta diz o motivo e, antes disso, quanto resta.',
              '**Perseguir (Chase) ou grid já em execução** — veem o limite atingido até {dayAlgoLag} segundos mais tarde do que uma ordem que você mesmo envia.',
              '**Uma saída nunca é bloqueada** — fechamentos, cancelamentos, ordens somente reduzir, stops, Guard e Pânico sempre passam. A RXN não cancela por você as ordens que já estão no livro.',
              '**Mais rígido na hora, mais folgado amanhã** — um limite menor vale na hora; um maior, ou desligado, a partir da próxima meia-noite.',
              '**Seu agente** — a boleta dá uma linha para a configuração dele (`RXN_MCP_DAY_LIMIT`), e `get_mandate` mostra quanto resta.',
              '**Os limites dele** — é uma regra da RXN, não da Hyperliquid: uma ordem enviada com a sua carteira no app da própria Hyperliquid não o enxerga, e um gap ainda pode custar mais que o limite.',
            ],
          },
        ],
      },
      { h2: 'Financiamento', id: 'funding' },
      { p: 'A cada hora, os longs pagam aos shorts, ou os shorts aos longs. A boleta mostra quanto sua posição pagaria ou receberia.' },
      {
        more: 'Por que existe o financiamento e quando a RXN avisa',
        body: [{ p: 'Perpétuos não têm vencimento; em vez disso, a cada hora os longs pagam aos shorts, ou os shorts aos longs, uma taxa de **financiamento** que mantém o perpétuo perto do preço do ativo. O bloco Financiamento compara mercados. A RXN avisa quando o financiamento contra a sua posição chega a {fundingAlert} por hora (cerca de 88% ao ano).' }],
      },
      { h2: 'Confirmações e travas de segurança', id: 'confirm' },
      { p: 'A boleta recusa uma ordem cujo custo levaria mais de {costShare} da margem. O **Pânico** fecha tudo após uma confirmação.' },
      {
        more: 'Todas as verificações e travas',
        body: [
          {
            ul: [
              '**A linha honesta** — acima do botão: preço de liquidação, custo, quanto você perde no stop e o custo total do trade.',
              '**Verificação de custo** — se as taxas de ida e volta, o impacto no preço e um dia de financiamento levarem mais de {costShare} da margem, a boleta recusa e pede uma alavancagem menor.',
              '**Revisão** — ordens desenhadas no gráfico abrem uma revisão com “Taxa · Liq. · Em risco” antes de serem enviadas.',
              '**Trading em um clique** — envia ordens pelo gráfico, pelo livro ou por uma tecla, sem revisão, exceto a primeira ordem de um ticket preenchido por um link. Desliga de novo quando você recarrega a página.',
              '**Configurações** (a engrenagem) — peça para confirmar cada abertura ou fechamento, e “Segurar para fechar tudo” no Pânico.',
              '**Pânico** — fecha todas as posições, cancela todas as ordens e para todos os TWAPs, após uma confirmação.',
              '**Um livro longe do oráculo** — quando a Hyperliquid recusa um fechamento a mercado porque o preço está longe demais do oráculo, o mesmo fechamento vai de novo como limite reduce-only no livro, para «Fechar» na linha, «Pânico» e «Parar tudo e fechar as posições dos bots».',
            ],
          },
          { h3: 'Um livro longe do oráculo' },
          { p: 'A linha diz o que fica aberto até ela ser executada.' },
          {
            ul: [
              'Só a menos de 1 % do mark: um livro mais longe não recebe limite, e a linha diz por quê. Um novo fechamento substitui a limite deixada antes — uma por posição, nunca maior que ela.',
              'Uma cópia fecha do mesmo jeito, só as próprias moedas. A nova limite é a maior das duas: um «Fechar» de 25 % depois de fechar a posição inteira mantém o total, e a linha diz os dois tamanhos.',
              'Numa aba, dois fechamentos no mesmo mercado vão um de cada vez. Entre abas e janelas, cada um lê as ordens de novo logo antes de enviar sua limite e não coloca outra ao lado da que já está lá: isso estreita a brecha, mas não a fecha por completo, e a marca reduce-only da Hyperliquid continua sem executar mais que a posição.',
              'Enquanto a limite de uma cópia espera no livro, a cópia não envia fechamento a mercado ali: essa limite sai primeiro, e o fechamento vai depois que a Hyperliquid disser quanto foi executado.',
              'Quando nenhuma limite vai, «Parar tudo e fechar as posições dos bots» diz por quê: o livro longe demais do preço de marcação, o livro não lido ou a limite anterior não retirada. A vigília noturna do agente (MCP) substitui a própria limite do mesmo jeito.',
              '**Parar tudo e fechar as posições dos bots** deixa no livro a limite de uma cópia: é o fechamento dessa cópia, e a linha diz que ela espera lá. Se essa limite cobre só uma parte das moedas da cópia, o resto vai a mercado; recusado lá também, uma única limite nova toma o lugar dela para todas as moedas da cópia, nunca mais.',
              'Se as ordens não puderem ser lidas, nada de uma cópia vai a mercado, e a linha diz isso. **Parar tudo** sem fechar também deixa no livro a limite de uma cópia, e diz isso.',
              'Se a limite de uma cópia saiu do livro e as execuções ainda não foram lidas, essas moedas não vão a mercado, e a linha diz isso. Uma limite que a Hyperliquid diz nunca ter colocado não executou nada.',
              'Uma que a Hyperliquid diz executada, cujas execuções não são lidas em 10 minutos, conta como executada ao próprio preço, e a taxa chega quando a execução é lida: sem a palavra da Hyperliquid, nenhuma operação é inventada.',
              'Se as ordens não puderem ser lidas de novo logo antes de uma nova limite, ela vai mesmo assim e a linha diz isso. Um fechamento travado segura o seu mercado por 30 segundos no máximo.',
            ],
          },
        ],
      },
    ],
  },

  markets: {
    title: 'Mercados',
    description: 'Todos os mercados na RXN — cripto, ações dos EUA, índices, pré-IPO, ouro, petróleo, câmbio —, spot e perpétuos, balanços, a melhor plataforma, cestas e pares.',
    lead: 'Todos os mercados da Hyperliquid em um só lugar, com ferramentas para operar ações, ouro e câmbio 24 horas por dia.',
    blocks: [
      {
        steps: [
          { title: 'Encontre o mercado', text: 'Busque pelo nome ou navegue por classe: ações, ouro, câmbio, cripto.' },
          { title: 'Compare as plataformas', text: 'A mesma ação pode ser negociada em várias plataformas.' },
          { title: 'Confira o calendário', text: 'Balanços e sessões fechadas aparecem marcados antes do trade.' },
        ],
      },
      {
        flow: [
          { title: 'Perpétuos da Hyperliquid', text: 'BTC, ETH, SOL, HYPE e centenas de outros.' },
          { title: 'Plataformas de outras equipes', text: 'Ações, índices, ouro, petróleo e câmbio, lançados por outras equipes.' },
          { title: 'Uma lista na RXN', text: 'Cada mercado com sua plataforma, fonte de preço e horário.' },
        ],
        caption: 'Um mercado novo aparece na RXN assim que a Hyperliquid o lista.',
      },
      { h2: 'Todos os mercados', id: 'classes' },
      { p: 'Cripto, ações dos EUA, índices, pré-IPO, ouro, petróleo, câmbio e juros, de todas as plataformas da Hyperliquid, numa só lista.' },
      { note: 'Um mercado pré-IPO não tem preço de bolsa: quem define o preço é a fonte da própria plataforma.', tone: 'warn' },
      {
        more: 'Classes, plataformas e HIP-3',
        body: [
          {
            table: {
              head: ['Classe', 'O quê', 'Onde'],
              rows: [
                ['Cripto', 'BTC, ETH, SOL, HYPE e centenas de outros', 'Perpétuos da própria Hyperliquid e plataformas HIP-3'],
                ['Ações', 'Empresas dos EUA como NVDA, TSLA, AAPL', 'Plataformas HIP-3, p. ex. trade[XYZ]'],
                ['Índices', 'S&P 500, Nasdaq 100 e outros', 'Plataformas HIP-3'],
                ['Pré-IPO', 'Empresas ainda não listadas em bolsa', 'Plataformas HIP-3'],
                ['Commodities', 'Ouro, prata, petróleo e outros', 'Plataformas HIP-3'],
                ['Câmbio', 'Pares de moedas como EUR/USD', 'Plataformas HIP-3'],
                ['Juros', 'Mercados de taxas de juros', 'Plataformas HIP-3'],
              ],
            },
          },
          { p: 'Um mercado HIP-3 é lançado por uma equipe que não é a Hyperliquid (uma **plataforma**), com colateral próprio, taxa própria somada à da Hyperliquid e fonte de preço própria. Quando o mesmo ativo é negociado em várias plataformas, a RXN o mostra uma vez, com o preço de cada plataforma. Todo mercado ativo tem uma página em [rxn.gg/markets](/markets) desde o minuto em que a plataforma o lista. Horários e fins de semana: [Trading](/docs/trading#hours).' },
        ],
      },
      { h2: 'Escolher um mercado', id: 'picker' },
      { p: 'O nome do mercado acima do gráfico abre todos os mercados em uma tabela: ordene qualquer coluna, veja a capitalização, marque favoritos.' },
      {
        more: 'Colunas, ordem, tamanho e fontes',
        body: [
          {
            shot: 'picker',
            caption: 'Todos os mercados em uma lista sobre o gráfico: busque, escolha uma classe, ordene por qualquer coluna, marque os que você acompanha.',
            alt: 'A lista de mercados da RXN aberta sobre o gráfico: um campo de busca, abas de cripto, memes, ações, índices, pré-IPO, commodities e câmbio, e colunas de preço, variação em 24 horas, valor de mercado, volume, open interest e funding.',
          },
          {
            ul: [
              '**Colunas** — preço, variação do dia, capitalização, volume, contratos em aberto e financiamento. Oculte as que não precisa; numa janela estreita, as da direita saem primeiro.',
              '**Ordem** — toque no título de uma coluna: maiores primeiro, de novo menores primeiro, na terceira vez a ordem habitual por volume. Um mercado sem esse número fica embaixo nos dois sentidos.',
              '**Capitalização** — o preço ao vivo vezes a oferta em circulação. Cripto: CoinGecko, ou CoinPaprika onde o CoinGecko não tem. Ações dos EUA: ações em circulação, todas as classes juntas, do último 10-Q ou 10-K da empresa na SEC EDGAR. HYPE e PURR, se nenhum dos dois os tiver: o registro da própria Hyperliquid. Índices, commodities, FX, juros e fundos mostram um traço: sem fonte, sem número.',
              '**Tamanho** — arraste a borda direita da janela, a de baixo ou o canto; um clique duplo volta ao tamanho de sempre. A RXN guarda o tamanho neste aparelho. No celular, a lista ocupa a tela inteira.',
              '**Teclas** — digite para buscar, ↑ ↓ para mover, Enter para abrir, ← → para os grupos, Esc para fechar.',
            ],
          },
        ],
      },
      { h2: 'Preços ao vivo', id: 'feed' },
      { p: 'Os preços de todos os mercados em todas as plataformas da Hyperliquid, cerca de uma vez por segundo, num só fluxo.' },
      {
        more: 'Como a RXN os lê',
        body: [
          { p: 'Neste site, um único fluxo da Hyperliquid traz o preço de marcação e o preço médio de cada mercado em cada plataforma e envia só o que mudou, cerca de uma vez por segundo. O dia de cada mercado — volume, financiamento, contratos em aberto — chega para todas as plataformas em uma mensagem por minuto.', when: 'oneFeed' },
          { p: 'Ainda não ativado neste site: a RXN consulta cada plataforma em separado; por isso os preços dos mercados fora do seu gráfico chegam a cada 12 segundos, aproximadamente, e a lista de cada plataforma é lida uma vez por minuto.', when: '!oneFeed' },
          { p: 'O mercado do seu gráfico é atualizado a cada segundo nos dois casos. Com uma carteira conectada, a mesma conexão traz seu saldo e suas posições em todas as plataformas. Se um fluxo falhar, a RXN volta sozinha a consultar cada plataforma.' },
        ],
      },
      { h2: 'Roteiros para balanços e fins de semana', id: 'playbooks' },
      { p: 'Antes de um balanço ou de um fim de semana, um card na sua posição em ações diz o que pode acontecer e quanto custaria.' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Quando** — numa posição HIP-3, antes do balanço de uma empresa ou antes de o mercado dos EUA fechar para um fim de semana ou feriado; só com uma data recente de uma fonte identificada.',
              '**O que ele diz** — o que acontece e quando; que movimento liquidaria esta posição com a alavancagem dela; onde o Guard está.',
              '**O que você pode fazer** — cada opção é uma boleta normal com revisão: baixar a alavancagem, mover o stop, fazer hedge com um evento, se existir, ou deixar como está. Nenhuma delas aumenta a posição.',
              '**Depois do evento** — o card mostra o que aconteceu: se houve gap ou não, se o stop foi executado e a que preço.',
            ],
          },
          { note: 'Um stop e o Guard não protegem contra um gap na abertura: o preço pode saltar além dos dois.', tone: 'warn' },
        ],
      },
      { h2: 'Notícias e eventos ao lado do gráfico', id: 'wire' },
      { p: 'Uma linha acima do gráfico: o que há de novo no mercado; um toque abre a lista.' },
      {
        more: 'O que mostra',
        body: [
          {
            ul: [
              '**Do calendário** — resultados de empresas (Nasdaq), CPI, emprego e decisões do Fed nos EUA (BLS, o Fed), datas da EIA e da OPEP+ para o petróleo e feriados da bolsa dos EUA (NYSE). Cripto não tem, como no calendário.',
              '**Da Hyperliquid** — um mercado nos primeiros {wireListing} dias, o financiamento acima da máxima ou abaixo da mínima da semana liquidada, e o movimento de uma ação ou índice acima de {wireMove} num dia com {wireVolume} negociados.',
              '**Da RXN** — um artigo de [rxn.gg/news](/news) sobre o mercado e um documento entregue à SEC que o editor da RXN leu.',
              '**Quando** — a lista cobre {wireBack} dias para trás e {wireAhead} dias à frente; a linha mostra primeiro o que vence ou aconteceu em um dia.',
              '**A linha, sem nada recente** — a linha mostra com calma o próximo evento; sem nenhum à frente, ela é a entrada da lista: **Notícias e eventos** com quantos fatos há nela. A linha nunca some, então o gráfico não se move; uma fonte que não respondeu é marcada ao lado.',
              '**Dois jeitos de ler** — frases simples ou uma lista densa com a hora exata e o tipo. **Todas as minhas posições** junta numa lista cada mercado em que você tem posição. Cada fato abre sua fonte.',
              '**Para agentes** — os mesmos fatos pelo servidor MCP da RXN (`get_market_wire`) e pela rota REST `/v1/markets/BTC/wire`.',
            ],
          },
          { note: 'Fatos com hora e fonte: não é recomendação nem previsão.', tone: 'info' },
        ],
      },
      { h2: 'Níveis do gráfico', id: 'chart-levels' },
      { p: 'Onde o preço virou, linhas de tendência, ordens grandes.' },
      {
        more: 'Como funciona',
        body: [
          { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!levels' },
          {
            ul: [
              '**Níveis** — um preço onde o mercado virou pelo menos duas vezes em velas de 1 hora, 4 horas ou diárias; a linha diz quantas vezes. Viradas quase no mesmo preço são um só nível. O gráfico mostra os dois mais próximos acima e abaixo do preço.',
              '**Máxima e mínima do dia** — desde 00:00 UTC, como a Hyperliquid conta o dia.',
              '**Linhas de tendência** — uma linha inclinada por três viradas que nenhum fechamento cruzou desde então. O gráfico ainda não desenha inclinações: mostra o preço atual da linha, com ↗ ou ↘.',
              '**Ordens grandes** — um nível do livro de ofertas pelo menos cinco vezes maior que o normal e que vale uma parte do volume do dia, a até 5% do preço: o valor, a distância e há quanto tempo está lá.',
              '**Mercados com pouca liquidez** — com poucas negociações ou pouco histórico, o cartão avisa e não desenha nada.',
              '**Dados** — as velas e o livro da própria Hyperliquid, lidos pelo seu navegador; as negociações sempre vêm primeiro. As ordens grandes vêm do livro do mercado na sua tela enquanto o livro de ofertas ou a boleta dele estiver aberto, vinte níveis de cada lado.',
              '**No screener** — a seleção Perto de um nível em rxn.gg/screener: mercados a menos de {nearLevel} de um nível, os mais próximos primeiro, cada gráfico com seu nível, distância e toques.',
              '**Dados do screener** — calculado com as velas de 1 hora de cada mercado, as mesmas do gráfico; as de 4 horas e as diárias são montadas a partir delas, então os níveis diários vão até um mês atrás. O servidor da RXN as lê uma vez por hora para todos os visitantes; seu navegador lê só o que o servidor não leu por ele.',
            ],
          },
          { note: 'Onde o preço parou antes: não é conselho nem previsão.', tone: 'info' },
        ],
      },
      { h2: 'Melhor plataforma para um mercado', id: 'venue' },
      { p: 'A mesma ação em várias plataformas: a boleta diz onde entrar custa menos.', when: 'venueLine' },
      { p: 'Uma linha da boleta que aponta a plataforma mais barata: não está na boleta deste site.', when: '!venueLine' },
      {
        more: 'O que é comparado',
        body: [
          {
            ul: [
              '**A entrada total** — os mesmos dólares entrando a mercado em cada plataforma agora, a partir de um único preço, o oráculo da plataforma do seu ticket: spread e profundidade, a taxa da Hyperliquid ali (com a parte da plataforma HIP-3 e o modo de crescimento), a da RXN e a distância do seu preço até esse oráculo. Um livro que não comporta o tamanho diz “raso demais”, nunca um número.',
              '**Funding e profundidade** — o funding desta hora para o seu lado, ao lado do veredito, e os dólares parados do lado que a sua ordem toma dentro de {marketSlippage} do preço médio.',
              '**Uma linha** — “Entrar em … custa menos” com quanto a menos e por quê: preço melhor, livro mais profundo, taxas menores ou modo de crescimento; ou “Aqui a entrada mais barata”. Só a entrada é comparada; com Passiva ou Equilibrada escolhida, o veredito continua sendo o da ordem a mercado, e a sua forma aparece ao lado.',
              '**O que não é comparado** — um preço a mais de {venueApart} é outro contrato, e uma plataforma com margem em outro token, como USDH, deixaria o seu parado: as duas aparecem assim, sem Trocar.',
              '**Você escolhe** — a RXN nunca move a sua ordem: Trocar muda o mercado, e você revisa a ordem como sempre. É uma comparação, não um conselho: livros, taxas e funding mudam.',
            ],
          },
        ],
      },
      { h2: 'As regras da Hyperliquid em um mercado', id: 'venue-rules' },
      { p: 'Alguns mercados só aceitam margem isolada, e algumas plataformas limitam quem opera. A RXN lê isso da Hyperliquid e avisa antes de você assinar.' },
      {
        more: 'Hyperps, mercados só com margem isolada e plataformas com lista',
        body: [
          {
            ul: [
              '**Hyperp** — um perp sem preço externo: o oráculo é a média de 8 horas do próprio preço de marcação, então o financiamento pode pesar forte contra o lado mais cheio. O XTEN é um deles: só margem isolada, até 3×. A página do mercado traz a marca.',
              '**Só isolada** — em um mercado assim a margem cruzada não é oferecida. Em um estritamente isolado, a margem também não pode ser retirada até a posição ser fechada.',
              '**Plataformas HIP-3** — o implantador libera a margem cruzada mercado a mercado, então a página de uma plataforma diz em quantos dos seus mercados ela está aberta.',
              '**Plataformas com lista** — um implantador pode admitir só contas aprovadas, ou deixar uma conta apenas reduzindo. A Hyperliquid tem isso por enquanto só na testnet.',
              '**Um TWAP com limite de preço** — um TWAP colocado na Hyperliquid com preço máximo ou mínimo não é mais cancelado ao passar dele: ele espera e continua quando o preço volta. O [vigia noturno](/docs/agents#watch) conta o que resta dele.',
            ],
          },
          { h3: 'Plataformas com lista' },
          { p: 'Onde esta versão segue essas regras, uma ordem que pode abrir — do ticket, de um TWAP, de um bot, do grid ou de um agente — é verificada antes de ser assinada, e o ticket e a prévia de um agente dizem o resultado antes do envio: a que só abre lá não é enviada, com o motivo numa frase; a que vai contra sua posição sai como reduce-only, e a parte além dela não abre.' },
          {
            ul: [
              'Um fechamento, o Pânico, o Guard e o TP/SL só reduzem: nunca são verificados nem retidos.',
              'Se as regras não forem lidas num instante, a ordem sai como escrita e a Hyperliquid decide.',
              'Numa ação de várias ordens, como um passo do grid, só fica de fora a ordem que abriria ali: os fechamentos ao lado vão, e você é avisado de qual ordem não foi e por quê.',
            ],
          },
        ],
      },
      { h2: 'Cestas e pares', id: 'baskets' },
      { p: 'Vários mercados numa boleta: uma cesta de ações ou um par long-short.' },
      {
        more: 'Como vai funcionar',
        body: [
          {
            ul: [
              '**Uma só revisão** — cada perna com tamanho, margem, taxa e preço de liquidação, e o conjunto: quanto custa e quanto arrisca.',
              '**Assinadas juntas** — as pernas saem como ordens separadas, porque cada ordem na Hyperliquid leva uma única taxa; se uma perna falhar, a boleta diz qual e oferece fechar as outras.',
              '**Margem em cada plataforma** — numa conta que não é unificada, cada plataforma HIP-3 tem o próprio USDC; a boleta confere cada uma antes de você assinar.',
              '**O limite** — um stop no ratio de um par não é uma ordem na exchange: é uma regra do Monitor ou um bot de duas pernas.',
            ],
          },
        ],
      },
      { h2: 'Spot ao lado dos perpétuos', id: 'spot' },
      { p: 'Para BTC, ETH, SOL e HYPE, o terminal mostra o preço spot, o livro e a base ao lado do perpétuo.' },
      {
        more: 'O que a base indica',
        body: [{ p: 'Ao lado do perpétuo você vê o preço do mercado spot, o livro dele e a **base** — a diferença entre os dois. O terminal sinaliza quando a base se afasta da faixa habitual.' }],
      },
      { h2: 'Boleta de spot', id: 'spot-ticket' },
      { p: 'O próprio token spot de um mercado, comprado e vendido com a mesma chave.' },
      {
        more: 'Como funciona',
        body: [
          { p: '**Perpétuo · Spot** acima da boleta a abre.', when: '!spotLine' },
          { p: 'Neste site ele é negociado em rxn.gg/spot: a linha **Spot …** no pé da boleta abre o par dele.', when: 'spotLine' },
          { p: 'A mercado ou limitada, o valor em moedas ou em dólares. Antes do botão, a boleta mostra o que você paga e recebe, a taxa de spot da Hyperliquid, a da RXN, a derrapagem e o preço total.' }, { p: 'Uma ordem de spot é paga por inteiro com seu saldo de spot: sem alavancagem, sem liquidação, sem financiamento. Para vender, você precisa do token que tem; uma venda maior que o saldo é recusada antes de qualquer assinatura.' }, { p: 'A taxa da RXN só se aplica às vendas: {feeStd} numa venda que pode tomar liquidez, 0 em Somente maker. A compra não paga nada: os códigos de builder da Hyperliquid não se aplicam ao lado comprador do spot, e o teto deles no spot é de 1%.' }, { p: 'Suas operações de spot aparecem no [portfólio](/docs/portfolio#history) ao lado dos perpétuos.' }],
      },
      { h2: 'Página de spot', id: 'spot-page' },
      { p: 'O spot tem página própria em rxn.gg/spot: escolha um par, veja o livro e os negócios, compre ou venda.' },
      {
        more: 'Como funciona',
        body: [{ p: 'Comprar ou Vender, Mercado ou Limite, e 5 · 10 · 25 · 50 · 100% do que você tem — USDC numa compra, o token numa venda. O que você recebe e a taxa ficam antes do botão; o resto, em Detalhes. A ordem e as taxas são as da [boleta de spot](/docs/markets#spot-ticket).' }],
      },
      { h2: 'Mercado spot', id: 'spot-market' },
      { p: 'rxn.gg/spot como mercado completo: pares, gráfico, livro, saldos.' },
      { note: 'Ainda não está aberto neste site.', tone: 'off', when: '!spotPro' },
      {
        more: 'O que há na página',
        body: [{ ul: ['**Pares** — todos os pares spot em USDC negociados, pelo nome que você conhece (BTC, não UBTC): busca, estrelas, preço, variação e volume 24h. Abas: Todos, Favoritos, Cripto, Memes, Ações, Novos. A lista abre a partir do nome do par, na mesma janela dos mercados do terminal de perpétuos.', '**O par** — máxima, mínima e volume 24h, a base em relação ao perpétuo e «Operar com alavancagem»; quando a moeda é da Unit, isso aparece uma vez, atrás do «i».', '**Perpétuos · Spot** — duas abas no fim da linha do mercado, as mesmas do terminal: um toque abre este mercado na outra. O botão ao lado abre em janela própria para um segundo monitor; essa janela segue o mercado que você escolhe na primeira até você escolher outro nela.', '**Gráfico e livro** — o gráfico do terminal com as velas do próprio par; quinze níveis de cada lado com passo de preço, Total e o spread; um nível clicado vai para o ticket como um limite que espera ali — um ask como venda, um bid como compra; as negociações ao lado.', '**Ordem** — Comprar ou Vender, Limite ou Mercado, USDC ou a moeda, 25 · 50 · 75 · 100%, cada preço na própria grade spot da Hyperliquid — uma moeda barata até a última casa decimal; ordens a partir de $10.', '**Abaixo do mínimo** — O tamanho é cortado ao lote da moeda, e uma ordem a mercado deixa margem para o preço se mover; se um dos dois deixa abaixo do mínimo um valor acima de $10, a ordem diz qual e o mínimo que passa.', '**Antes do botão** — o que você recebe, a taxa da Hyperliquid (um quinto dela num par de dois dólares, como USDT0/USDC) e a da RXN (só na venda) e o preço total. Um limite digitado através do livro avisa que executa na hora — quantos níveis leva e a que preço médio; sem um livro ao vivo nada é enviado.', '**O seu** — saldos com valor, custo médio e resultado; ordens abertas com Cancelar; negociações e ordens como terminaram, cada ordem uma vez; Perp ⇄ Spot com um toque, ou uma linha para uma conta unificada; BTC, ETH e SOL reais via Unit — o endereço de depósito próprio de cada moeda com o mínimo ao lado, e a volta para o seu próprio endereço.', '**Simulado** — a mesma ordem com $10.000 de dinheiro de mentira, guardados neste aparelho; nada é enviado. No celular: o gráfico, dois botões grandes e depois o livro, as negociações e o seu em abas.'] }],
      },
      { h2: 'Screener', id: 'screener' },
      { p: 'rxn.gg/screener: gráficos ao vivo, primeiro os que se movem.' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!screener' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Seleções** — Em alta e Em baixa pela variação em 24 horas; Pico de volume — os últimos 5 minutos contra os 5 minutos habituais das duas horas anteriores, a partir do dobro do habitual; Volatilidade — a amplitude média das últimas 14 velas de cinco minutos como porcentagem do preço; Novos — listados nos últimos 30 dias; Favoritos — os mercados que você marcou com estrela.',
              '**Filtros** — a classe (cripto, ações, índices, commodities…), o volume em 24 horas (a partir de $1M de início), a variação em qualquer direção, os negócios do dia. Uma seleção de que você goste fica salva como uma aba própria neste dispositivo.',
              '**Um gráfico** — velas de 15 minutos para Em alta, Em baixa e Novos (o dia inteiro), de 5 minutos para um pico e a volatilidade; 1 minuto ou uma hora, se você escolher. Abaixo dele: volume, volatilidade e negócios; um pico do dobro do habitual ou mais fica marcado. Toque em um gráfico e o mercado abre no terminal.',
              '**Dados** — os próprios da Hyperliquid: um dia de velas de 5 minutos de cada mercado, depois ao vivo. Os gráficos na tela vêm primeiro, vários de uma vez; enquanto tem folga, quem os lê é o servidor da RXN, não seu navegador. O resto chega em alguns minutos; um terminal ou mesa de scalping em outra aba sempre vem antes.',
              '**Grátis** — sem assinatura: a RXN ganha só com as operações.',
              '**Plano do dia e Analista IA** — quatro modos (Plano, Scalp, Smart Money, Bots), um Plano do dia (★) compartilhado com Terminal, Pro Desk e celular, além de resumo IA diário e leitura em 4 blocos com dados reais da Hyperliquid sem conselhos.',
              '**Estratégias, Backtest e Simulador** — salve regras versionadas (v1.0 → v1.1), teste em velas históricas reais com taxas e derrapagem, treine vela a vela com $10.000 demo e abra um rascunho de bot Grid ou DCA em um clique.',
              '**Alertas e níveis no servidor** — alertas de preço e estratégia disparam no navegador e seguem para o Telegram vinculado com link direto; Perto de nível carrega instantaneamente pelo servidor da RXN.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium-hub' },
      { p: 'Seção da Elysium, rxn.gg/elysium: tokens novos com alertas de risco como fatos, uma venda simulada antes de comprar, traders por swaps reais.', when: 'elysiumHub' },
      {
        more: 'O que os alertas dizem, como o swap é verificado e o ranking',
        body: [
          { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!elysiumHub' },
          {
            ul: [
              '**Pool novo** — o pool dele foi criado há menos de uma hora (a idade do pool, não a do token). **Pouca liquidez** — menos de $1.000 no pool. **Top 10 detém X%** — a fatia dos dez maiores detentores, quando a fonte de dados informa; os pools dele e o endereço de queima entram nessa conta, por isso o alerta não fica em vermelho.',
              '**Pode cunhar** — o contrato, ou o que está por trás do proxy dele, tem uma função de cunhagem com um dos nomes usuais: mais tokens podem ser criados. **Atualizável** — o código pode ser trocado. **X% da liquidez bloqueada** — a fatia da liquidez do pool que a fonte de dados diz estar bloqueada; por quanto tempo não é lido. O que a RXN não conseguiu ler fica marcado como **Não verificado**, nunca como “sem alertas”.',
              '**Swap verificado** — antes de você comprar, a RXN cota a rota da sua conta na Hyperliquid até o token e simula uma venda na própria Elysium: o token enviado do pool a um comprador, repassado a outra carteira e vendido de volta no pool, com a taxa de cada etapa medida.',
              '**Ranking** — os swaps dos pools mais movimentados da Elysium: o volume e as operações de cada trader e o que as idas e voltas deixaram — só tokens comprados e revendidos no período, o mesmo período para todos os pools. O solver da Relay não é um trader, e um swap roteado por dois pools conta uma vez.',
            ],
          },
          { p: 'Cofres, agentes on-chain e perpétuos com seu saldo na Elysium estão marcados como Em breve: nenhum número aparece para eles até funcionarem.' },
          { h3: 'Swap verificado' },
          {
            ul: [
              'Depois cota a revenda imediata e conta a ida e volta inteira com a taxa do token e o gas em HYPE.',
              'Se a venda falha ou não pôde ser simulada, se a saída passa do limite ou se falta HYPE para o gas, o swap não é oferecido.',
              'Você assina aqui, na sua própria carteira, e o preço é cotado de novo antes.',
            ],
          },
        ],
      },
    ],
  },

  tools: {
    title: 'Ferramentas',
    description: 'TWAP, perseguição, ordem escalonada, stops móveis, escadas de TP/SL, atalhos, a mesa de scalping com a escada de preços e o bot de grid na RXN, cada um com sua taxa.',
    lead: 'Algoritmos que operam por você, a mesa do scalper e o bot de grid, com a taxa mostrada antes do envio.',
    blocks: [
      {
        steps: [
          { title: 'Escolha uma ferramenta na boleta', text: 'Escala, TWAP, Perseguir e Móvel ficam ao lado de Mercado e Limite.' },
          { title: 'Defina o valor e a faixa', text: 'A boleta mostra a taxa da RXN dessa ferramenta antes do envio.' },
          { title: 'Deixe rodar e pare quando quiser', text: 'TWAP e Móvel ficam na Hyperliquid; Perseguir roda com a página aberta.' },
        ],
      },
      {
        shot: 'algo',
        caption: 'Perseguir em Mais opções: uma ordem somente maker que segue o melhor preço até o limite que você define.',
        alt: 'Mais opções da boleta da RXN abertas em Perseguir: mercado, limite ou Perseguir, o preço limite, o que fazer com o resto — fica no livro ou vai a mercado após 30 segundos, 2 ou 10 minutos — e a linha de que ela roda enquanto a página está aberta.',
      },
      {
        more: 'Cada ferramenta e a taxa da RXN',
        body: [
          {
            table: {
              head: ['Ferramenta', 'O que faz', 'Taxa da RXN'],
              rows: [
                ['TWAP', 'Da própria Hyperliquid: uma ordem grande em fatias ao longo do tempo', '0'],
                ['Perseguir (Chase)', 'Uma ordem somente maker que segue o melhor preço', '{feeAlgo}'],
                ['Escala (Scale)', 'Uma escada de ordens somente maker em uma faixa de preço', '{feeAlgo}'],
                ['Stop móvel', 'Da própria Hyperliquid: um stop que segue o preço', '0'],
                ['Escada de TP/SL', 'Vários take profits e stops em uma posição', 'Taxa de fechamento'],
                ['Zerar · Virar a mão · Stop na entrada', 'Ferramentas de posição em uma tecla', 'Taxa da ordem'],
                ['Grid', 'Um bot que compra embaixo e vende em cima entre dois preços', 'Maker + {feeAlgo}'],
              ],
            },
          },
        ],
      },
      { h2: 'TWAP', id: 'twap' },
      { p: 'Uma ordem grande em fatias, de {twapMin} minutos a {twapMaxDays} dias. É da própria Hyperliquid, e a RXN não cobra nada.' },
      {
        more: 'Fatias, tamanho e taxas',
        body: [{ p: 'O TWAP divide uma ordem grande em fatias ao longo de {twapMin} minutos a {twapMaxDays} dias: uma fatia a cada 30 segundos, cada uma a mercado dentro de 3%. É o algoritmo da própria Hyperliquid, então continua rodando quando você fecha a RXN. Tamanho mínimo: {twapMinUsd}. Cada fatia paga a taxa taker da Hyperliquid; a RXN não cobra nada no TWAP.' }],
      },
      { h2: 'Perseguir', id: 'chase' },
      { p: 'Uma ordem somente maker que acompanha o melhor preço, para você entrar como maker em vez de pagar como taker.' },
      {
        more: 'O limite e o fim de uma perseguição',
        body: [{ p: 'A perseguição (Chase) coloca uma ordem somente maker no melhor preço e a move a cada segundo conforme o livro se mexe. Você pode limitar até onde ela pode seguir o preço e mandar executar o resto a mercado depois de 30 segundos, 2 ou 10 minutos. Roda enquanto a página está aberta; até 3 ao mesmo tempo. As execuções dela pagam {feeAlgo} à RXN.' }],
      },
      { h2: 'Escala', id: 'scale' },
      { p: 'Uma escada de ordens somente maker entre dois preços, para montar uma posição dentro de uma faixa.' },
      {
        more: 'Quantas ordens e de que tamanho',
        body: [{ p: 'A Escala (Scale) monta uma escada de 3, 5 ou 10 ordens somente maker (até 50) entre dois preços, com tamanhos iguais ou crescentes, cada uma de pelo menos {minOrder}. As execuções dela pagam {feeAlgo} à RXN.' }],
      },
      { h2: 'Stop móvel', id: 'trailing' },
      { p: 'Um stop que segue o preço à distância que você define e fecha a posição quando o preço vira. Sem taxa da RXN.' },
      {
        more: 'Até onde ele pode seguir',
        body: [{ p: 'A distância pode ser de até 50%. Ele fecha a posição inteira. É uma ordem da própria Hyperliquid, somente reduzir, sem taxa da RXN.' }],
      },
      { h2: 'Ferramentas de posição', id: 'position' },
      { p: 'Escadas de take profit e stop, stop na entrada, zerar, virar a mão e fechar uma parte — cada um em um toque.' },
      {
        more: 'Cada ferramenta',
        body: [
          {
            ul: [
              '**TP/SL** — na posição inteira ou em escada de até 5 take profits ou stops, com partes que somam 100%; pela linha da posição ou direto do ticket do seu mercado (no Simulado, na posição inteira).',
              '**Stop na entrada** (Breakeven) — move o stop para a sua entrada mais as duas taxas.',
              '**Zerar** (Flatten) — para as perseguições, fecha a mercado e cancela o resto.',
              '**Virar a mão** (Flip) — uma ordem a mercado com o dobro do tamanho: o long vira short.',
              '**Fechar uma parte** — 25%, 50% ou 75% em um toque.',
            ],
          },
        ],
      },
      { h2: 'Mesa de scalping e atalhos', id: 'scalp' },
      { p: 'A **Mesa de scalping** troca o livro comum por um livro de scalper. Os atalhos ficam desligados até você ativá-los.' },
      {
        more: 'A mesa, cada tecla e o Scalp Guard',
        body: [
          { p: 'A mesa mostra o livro no tick da própria Hyperliquid com os negócios em cada preço, a profundidade visível, uma fita de negócios grandes e um gráfico de barras por número de negócios. Os atalhos só enviam ordens com o trading em um clique:' },
          {
            table: {
              head: ['Tecla', 'Ação'],
              rows: [
                ['B / S', 'Perseguir compra / Perseguir venda'],
                ['C', 'Parar a perseguição'],
                ['F · R · E · H', 'Zerar · virar a mão · stop na entrada · fechar metade'],
                ['X', 'Cancelar as ordens do mercado'],
                ['Shift B / Shift S', 'Ordem a mercado na mesa de scalping (recusada se o livro tiver mais de 1 segundo)'],
                ['Shift C · Shift X', 'Fechar · cancelar tudo'],
              ],
            },
          },
          { p: 'O **Scalp Guard** segura você quando importa: no máximo 30 ordens por minuto, uma pausa de 5 minutos após 3 perdas seguidas e nenhuma ordem com spread acima de 0,1%.' },
        ],
      },
      { h2: 'Escada de preços', id: 'ladder' },
      { p: 'Na mesa de scalping, uma escada de preços ao lado do gráfico: clique numa linha para pôr ali uma ordem limitada do tamanho da boleta.' },
      {
        more: 'Como funciona',
        body: [
          { p: 'A escada (um DOM) lista cada preço no tick da Hyperliquid com o tamanho parado nele. Um clique no lado de compra ou de venda de uma linha prepara uma ordem limitada nesse preço, com o tamanho da boleta: abre uma revisão, ou envia na hora com o trading em um clique; no Simulado, opera a conta fictícia.' },
          { p: 'Enquanto a escada está na tela, o bloco ao lado traz o livro completo e os negócios, cada um em sua aba: abre no livro e guarda a aba que você escolher.' },
          { p: 'Vários mercados lado a lado: [Vários mercados](/docs/tools#multi). Quanto um clique leva e atalhos no melhor preço: [Velocidade na mesa](/docs/tools#speed). A mesa no app para Windows: [Celular e apps](/docs/apps#desktop).' },
        ],
      },
      { h2: 'Vários mercados', id: 'multi' },
      { p: 'Na mesa Scalp, até quatro mercados fixados lado a lado, cada um com seu livro e seus negócios.' },
      {
        more: 'Como funciona',
        body: [
          { p: '**Fixar** no topo de um mercado o mantém na mesa: escolha outro mercado acima do gráfico e fixe-o também, até quatro. Cada um tem seu livro no tick da Hyperliquid, com os negócios em cada preço, e sua própria fita. A lista fica neste dispositivo, a mesma em cada aba e janela.' },
          { p: 'Um mercado está **No gráfico**: o gráfico, sua escada de preços, a boleta e as teclas operam nele. Clique no nome, no livro ou nos negócios de outro mercado para levá-lo ao gráfico; com o trading em um clique, só pelo nome ou com duplo clique.' },
          {
            ul: [
              'A ordem segue o caminho de sempre: o cartão do gráfico e depois a revisão, ou na hora em um clique; por um segundo após a troca, as teclas que abrem, fecham ou cancelam tudo esperam.',
              'Num mercado que não está no gráfico, só valem Esc e as teclas do terminal de cancelar (as saídas ficam) e de parar a perseguição, no mercado do gráfico; Shift X, que tiraria também o stop e o take-profit dele, e as teclas que abrem ou fecham não fazem nada.',
            ],
          },
          { p: 'No app para Windows cada janela da mesa tem seu próprio mercado no gráfico e os mesmos mercados fixados. Os livros fixados seguem o fluxo ao vivo; enquanto a aba está oculta, os mercados fixados pausam. Um mercado que a Hyperliquid não lista mais fica só com o nome e «Desafixar».' },
        ],
      },
      { h2: 'Velocidade na mesa', id: 'speed' },
      { p: 'Atalhos que colocam no melhor bid ou ask, e quanto um clique leva para chegar à Hyperliquid, medido no seu navegador.' },
      {
        more: 'Como funciona',
        body: [
          { p: '**Q** compra no melhor bid, **W** vende no melhor ask: uma ordem limitada somente maker do tamanho da boleta, com a alavancagem dela, sem TP nem SL. Uma ordem somente maker fica no livro ou é cancelada; nunca toma liquidez, então a RXN não cobra taxa sobre ela. Como todo atalho, só envia com o trading em um clique. Q e W vêm com um novo conjunto de teclas; se os seus atalhos já estão ligados, atribua-os em **?** ou toque em **Padrão**. No Simulado os atalhos ficam desligados: a boleta dele não tem atalhos.' },
          { p: 'Acima do livro da mesa Scalp, **Clique → Hyperliquid** mostra quanto sua última ordem nova levou do clique ou da tecla que a enviou até a resposta da Hyperliquid, e a mediana das últimas 20 nesta aba.' },
          {
            ul: [
              'São medidas as ordens da boleta, do gráfico, da escada de preços e das teclas Q e W, e a primeira ordem de uma perseguição.',
              'Não são medidos fechamentos, viradas de mão, cancelamentos, TP/SL nem uma ordem, se entre o clique e a resposta dela qualquer outra ação sair para a Hyperliquid (um movimento da perseguição, o Guard, um fechamento).',
              'Em **i**: quanto foi aqui (verificações, leitura da conta, a assinatura) e quanto até a Hyperliquid e de volta.',
              'Os números ficam no seu navegador. As ordens do Simulado ficam no papel e não são medidas.',
            ],
          },
          { p: 'Pagar à Hyperliquid para passar uma ordem a mercado à frente: [Prioridade da ordem](/docs/fees#priority).' },
        ],
      },
      { h2: 'Escadas de trading', id: 'dom' },
      { p: 'Livros de ofertas lado a lado na Mesa de scalping: o botão esquerdo compra, o direito vende.' },
      {
        more: 'Mouse, teclas e proteções',
        body: [
          { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!dom' },
          {
            table: {
              head: ['Na escada', 'Botão = lado (padrão)', 'Coluna = lado'],
              rows: [
                ['Comprar ou vender', 'O esquerdo compra, o direito vende, em qualquer ponto da linha', 'Clique na coluna Comprar ou Vender'],
                ['Limitada ou mercado', 'Antes do spread, uma limitada somente maker nesse preço; além dele, a mercado', 'Uma limitada somente maker; Shift+clique, a mercado'],
                ['Cancelar', 'O X ao lado da sua ordem, ou a roda na linha', 'Clique direito, a roda, Delete ou o X'],
                ['V + clique', 'Uma ordem stop: uma compra acima do melhor ask, uma venda abaixo do melhor bid', 'O mesmo, com o lado pela coluna'],
                ['C + clique', 'Take profit ou stop loss na posição inteira, conforme o lado do preço', 'O mesmo'],
                ['Arrastar', 'Sua ordem limitada, take profit ou stop loss vai para a linha onde você a solta', 'O mesmo'],
              ],
            },
          },
          { p: 'Escolha o modo na primeira visita à mesa, ou depois nas configurações dela. Acima de cada escada ficam cinco volumes predefinidos, teclas 1–5, em dólares ou em moedas; dê um duplo clique em um deles para trocá-lo. Alavancagem e margem são as da boleta, ou as da sua posição. Uma limitada somente maker não paga nada à RXN; uma ordem a mercado e um stop pagam a taxa de uma ordem manual.' },
          { p: 'As teclas agem na escada sob o ponteiro: **T** e **Y** a mercado, **A** e **S** no melhor preço, **F** fecha, **X** cancela tudo, **Z** volta ao preço, **+** e **−** mudam o passo, **V** e **C** ficam seguradas com um clique. Troque-as em **Teclas** na mesa ou em **?**. As teclas que o navegador reserva — com Ctrl, Alt ou Cmd, F1–F12, Espaço, Enter, Tab — não são oferecidas.' },
          { p: 'Cada escada mostra 40 linhas ou mais numa tela de 1080, e as linhas ficam paradas sob o ponteiro. Ao lado fica a fita: cada ordem taker é um círculo no seu preço. Embaixo: a distância da linha até o melhor preço e o que o clique colocaria, com a taxa, a liquidação e o risco. No rodapé: sua posição, o PnL em dólares, em porcentagem e em ticks, e **Fechar**, **Virar a mão**, **Cancelar tudo** e o Guard.' },
          { p: 'Os cliques não operam num dispositivo até você ligar o **Trading por clique**. Sem o trading em um clique, cada ordem pede confirmação, e a confirmação confere o livro de novo. Um clique nunca envia mais que o seu limite por clique, $2.500 se você não mudar.' },
          { p: 'A mesa conta as requisições do seu endereço à Hyperliquid — 10.000 e mais uma por dólar negociado — e avisa abaixo de 2.000; as últimas 200 ficam guardadas para fechar. Nada é colocado nem movido a partir de um livro com mais de um segundo, e um clique envia uma única ordem.' },
          { p: 'O topo de cada escada mostra a idade dos melhores preços e, ao lado, a da profundidade: a profundidade de cada escada é lida de novo a cada segundo ou a cada poucos. Pressionar sua própria ordem ou marca nunca coloca outra, e um arraste solto fora da escada não move nada. Os dólares e a porcentagem do rodapé são após taxas; Fechar e Virar a mão só dizem pronto quando a conta confirma.' },
          { p: 'Um mercado parado, cujo melhor preço não se mexe, continua ao vivo enquanto a conexão estiver viva: os preços contam a partir do último sinal da Hyperliquid, e o C só coloca take profit ou stop loss com preços ao vivo.' },
          { p: '**Gráfico** recolhe o gráfico; **Boleta** abre a boleta completa. Com vários mercados fixados, cada um tem sua escada, e um clique opera o mercado daquela escada sem mover o gráfico. No Simulado a mesa opera a conta simulada. Não está no celular: as escadas são para computador.' },
          { p: 'Cada escada é uma janela própria: arraste pelo topo, encoste nas outras, estique, leve para tela cheia ou para outro monitor. **+ Escada** na linha da mesa adiciona a escada de qualquer mercado; **Em fila** as coloca em fila de novo; fechar a janela de uma escada desafixa o mercado. Uma escada numa janela do navegador à parte só mostra o livro: negocie pela janela da mesa.' },
        ],
      },
      { h2: 'Grid', id: 'grid' },
      { p: 'Linhas entre dois preços, com uma ordem em cada: um grid long compra numa linha e vende uma linha acima.' },
      { note: 'O grid ao vivo não está ativado no rxn.gg: ele roda no Simulado, a preços ao vivo, sem dinheiro.', tone: 'off', when: '!grid' },
      { note: 'Neste site o grid também opera ao vivo, no máximo 2 grids: comece um em **Bots**.', tone: 'info', when: 'grid' },
      {
        more: 'Linhas, alavancagem e quando ele para',
        body: [
          { p: 'Um grid short faz o contrário de um long. Você escolhe de 3 a 41 linhas, espaçamento aritmético ou geométrico, qualquer valor por ordem a partir do mínimo de $10 da Hyperliquid e qualquer alavancagem inteira até o máximo do próprio mercado, isolada (2× até você escolher).' },
          {
            ul: [
              'Se essa alavancagem coloca uma liquidação antes do stop, o painel diz isso antes de começar: onde a posição é liquidada quando o preço atravessa a faixa, após quantas ordens, e o preço do stop.',
              'Cada execução traz a sua própria margem, então uma parte do grid é liquidada antes do grid completo; o stop nunca seria acionado, e o pior é perder a margem dessas ordens. Um grid cuja posição é liquidada termina e retira suas ordens.',
              'Ele para sozinho ao atingir um limite de perda ou um piso de margem livre, ou quando você toca em **Parar grid**. Quando o preço sai da faixa, ele muda a faixa: [O grid acompanha o preço](/docs/tools#grid-follow).',
              'O resultado conta os pares fechados, a posição aberta no preço de marcação, o financiamento e todas as taxas.',
            ],
          },
          { p: 'Em uma conta real, o grid aguarda o teste na Hyperliquid e a palavra do dono.', when: '!grid' },
          { p: 'Ao vivo, as linhas são somente maker, as ordens de fechamento são somente reduzir, e o Guard fica na posição se ela puder ser liquidada.', when: 'grid' },
        ],
      },
      { h2: 'O grid acompanha o preço', id: 'grid-follow' },
      { p: 'Fora da faixa, o grid muda sozinho a faixa para o preço novo.' },
      {
        more: 'Como ela muda',
        body: [
          { p: 'No simulado, a faixa acompanha o preço. No real, o grid ainda para fora da faixa até seu teste na Hyperliquid.', when: '!gridFollow' },
          { p: 'Neste site, o grid real também acompanha o preço.', when: 'gridFollow' },
          { p: '**Pela ponta distante** — um grid long acima da faixa, um short abaixo. Ali ele não segura nada: cada par fechou no caminho. Se o preço ficar além da ponta por {gridPause} minutos, o grid tira as ordens e monta a faixa em torno do preço: as mesmas linhas, espaçamento e largura, os mesmos dólares por ordem, a mesma posição máxima, ou menos ordens quando o que resta do limite de perda não cobriria o pior caso delas.' },
          { p: '**Pelo stop** — um grid long abaixo da faixa, um short acima. O stop vem primeiro, na hora: o grid fecha a posição a mercado e depois tira as ordens. Após {gridPause} minutos ele monta uma faixa nova, só se ainda restar algo do limite de perda e só com o que resta: a faixa nova tem menos ordens quando o pior caso não caberia. Sem sobra, o grid termina.' },
          { p: '**Contra o serrote** — um preço que passa da ponta e volta antes do fim da pausa não muda nada. No máximo {gridPerDay} mudanças em 24 horas: nesse limite o grid espera onde está e diz até quando, e o stop continua vindo na hora.' },
          { p: '**Só o que é dele** — o grid fecha o que segura e nada mais. No limite de perda ele também fecha o que segura e termina. Depois de zerar com um fechamento, uma posição que você abrir nesse mercado é sua: o grid para e a deixa.' },
          { p: '**Cada mudança é dita** — em uma frase no painel do grid e na lista de mudanças em **Detalhes**: quando, para onde, se o stop veio antes, a faixa nova.' },
          { p: 'As regras são as mesmas no simulado e no real, e rodam enquanto o RXN está aberto.' },
        ],
      },
      { h2: 'Limite de requisições', id: 'budget' },
      { p: 'A Hyperliquid limita as ordens de cada endereço; a RXN guarda uma reserva para o Guard e o Pânico sempre passarem.' },
      {
        more: 'Os números',
        body: [{ p: 'A Hyperliquid permite uma requisição por 1 USDC negociado, mais 10.000, e depois uma a cada 10 segundos. Os algoritmos gastam esse limite, então a RXN mantém uma reserva de 200 requisições para o Guard e o Pânico: uma saída sempre tem espaço.' }],
      },
    ],
  },

  portfolio: {
    title: 'Portfólio',
    description: 'Seu portfólio na RXN: histórico e PnL a partir das execuções na Hyperliquid, cards de resultado, o contador de taxas, recibos, o diário de algoritmos e equipes.',
    lead: 'Sua conta segundo as execuções da Hyperliquid: posições, histórico, taxas, financiamento e resultados.',
    blocks: [
      {
        steps: [
          { title: 'Abra seu portfólio', text: 'Em [rxn.gg/portfolio](/portfolio): cada saldo, posição e trade.' },
          { title: 'Veja quanto pagou', text: 'Taxas e financiamento ao lado do seu volume e do resultado líquido.' },
          { title: 'Compartilhe um resultado', text: 'Um card de um trade ou de um período, sem valores em dólar.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid', text: 'Cada execução, taxa e pagamento de financiamento, na blockchain.' },
          { title: 'A RXN lê', text: 'Direto da exchange, para o seu endereço.' },
          { title: 'Seu portfólio', text: 'Histórico, resultados e cards, no seu navegador.' },
        ],
        caption: 'As perdas aparecem do mesmo jeito que os ganhos.',
      },
      { h2: 'Posições e histórico', id: 'history' },
      { p: 'Valor, PnL, posições, ordens, trades, financiamento, depósitos e saques — tudo lido da Hyperliquid.' },
      {
        more: 'O que é contado e como',
        body: [
          {
            shot: 'portfolio',
            caption: 'rxn.gg/portfolio de um endereço: valor e resultado em 30 dias, suas regras e a folga que resta até a primeira liquidação.',
            alt: 'A página de portfólio da RXN de uma carteira: valor da conta, PnL, volume e maior drawdown em 30 dias, um gráfico do valor, a linha Minhas regras e o painel Risco — quanto só o BTC pode se mover antes da primeira liquidação, com a exposição, o líquido e o funding por dia.',
          },
          { p: 'Tudo em [rxn.gg/portfolio](/portfolio) é lido da Hyperliquid para o endereço da sua carteira: cada negociação com a sua taxa, cada pagamento de financiamento, cada depósito e saque. O PnL é a variação do valor da conta no período, com as posições abertas, sem depósitos e saques; o resultado líquido do medidor conta só negociações fechadas. O volume é o número da própria Hyperliquid, o mesmo onde quer que apareça. O gráfico avança em degraus de um ponto da Hyperliquid ao seguinte, com escala e o valor sob o cursor ou o dedo. Ainda sem carteira: **Ver exemplo** abre uma conta inventada, marcada como tal.' },
        ],
      },
      { h2: 'Compartilhe um resultado', id: 'share' },
      { p: '**Compartilhar** gera um card de uma posição, trade fechado ou período; valores em dólar só aparecem se você ativar.' },
      {
        more: 'O que o card mostra',
        body: [{ p: 'O card de um trade mostra o mercado, o lado e o retorno em percentual após as taxas; preços e valores em dólar, só se você ativá-los. O card de um período mostra o resultado da conta, de um algoritmo ou de um agente nas datas que você escolher. Os cards são desenhados no seu navegador: o servidor da RXN nunca vê o trade.' }],
      },
      { h2: 'Replay da operação', id: 'replay' },
      { p: 'Sua operação fechada, no gráfico, com link próprio. Em [Portfólio](/portfolio) → Operações, toque em **Replay**.' },
      {
        more: 'O que um replay mostra e guarda',
        body: [
          {
            ul: [
              '**Lido da Hyperliquid** — o servidor da RXN lê ele mesmo os fills, o funding e as ordens: o replay é a operação real, não uma imagem dela. A Hyperliquid guarda as últimas 2.000 ordens de uma conta: numa operação mais antiga, a página diz que o stop não é conhecido.',
              '**Sua carteira assina** que a operação é sua e o que o link mostra — só palavras: sem transação, sem aprovação, sem gas. Um replay fala em seu nome, então ninguém mais pode criar um da sua operação.',
              '**Sua carteira não é nomeada** a menos que você a ative, e os valores em dólar também ficam ocultos. Mas os fills da Hyperliquid são públicos: qualquer pessoa pode encontrar a carteira pelos preços e horários da operação.',
              '**O resultado** é depois de taxas e funding, em porcentagem da maior posição ao preço de entrada.',
              '**O link é seu** — dura um ano; apague-o pela página dele no navegador que o criou. X e Telegram mostram o card dele.',
            ],
          },
        ],
      },
      { h2: 'Modo stream', id: 'stream' },
      { p: 'Um overlay ao vivo da sua conta para o OBS: posições abertas em porcentagem, a escada e suas últimas operações.', when: 'stream' },
      {
        when: 'stream',
        more: 'Como adicionar ao OBS',
        body: [
          {
            ol: [
              'No terminal, toque em **Ao vivo** — a antena ao lado do mercado — e depois em **Assinar e criar link**. Sua carteira assina só palavras: sem transação, sem aprovação, sem gás.',
              'Copie o link. No OBS, adicione uma fonte de navegador e cole o link como o endereço dela.',
              'Defina largura e altura: 1920 × 1080 para uma transmissão horizontal, 1080 × 1920 para uma vertical. O fundo é transparente: só os cartões aparecem.',
            ],
          },
          {
            ul: [
              '**Ocultar tamanhos, dólares e carteira** já começa ligado: a imagem mostra mercados, lados e porcentagens — sem tamanhos, dólares, entrada, alavancagem ou carteira, e o horário das operações só até o minuto. A escada marca suas ordens pelo lado, sem tamanhos. O feed público de operações da Hyperliquid mostra as duas carteiras de cada operação, então cruzar algumas operações do overlay por mercado, lado e minuto ainda pode levar à sua carteira. Com a chave desligada, a imagem acrescenta tamanhos, dólares, entrada, alavancagem, horários exatos e a carteira abreviada.',
              '**Ao vivo** — o servidor da RXN lê sua conta nos dados públicos da Hyperliquid pelo seu endereço, sem chave: posições e livro a cada 3 segundos, ordens a cada 30, uma operação nova normalmente em 10 segundos e no máximo em um minuto. O overlay pede a imagem ao servidor a cada 2 segundos; a página do link nunca recebe o endereço da sua carteira. As operações são guardadas pelo id: nenhuma se perde nem aparece duas vezes.',
              '**Ao vivo · mais lento** — quando muitos overlays estão ao vivo ao mesmo tempo, a RXN lê cada um com menos frequência para caberem todos: a imagem continua, anda nesse ritmo e avisa.',
              '**A porcentagem** de uma posição é o retorno sobre a margem antes das taxas, como em Posições; uma operação fechada mostra o mesmo, com a alavancagem que a RXN viu enquanto ela estava aberta.',
              '**Parceiros** — se você tem um código de parceiro, a imagem mostra o código QR dele e seu link curto rxn.gg/r/ com o código.',
              '**Um link por conta** — guarde-o só para você, como uma chave de transmissão; o terminal o mostra oculto até você clicar nele. A chave o altera no lugar e chega ao overlay em segundos, **Desligar link** deixa o overlay vazio em segundos e um link novo desliga o anterior.',
            ],
          },
        ],
      },
      { h2: 'Contador de taxas e sua semana', id: 'fee-meter' },
      { p: 'Seu volume, taxas, financiamento e resultado líquido recentes num relance — e seus últimos 7 dias: trades por dia, maker e taker, acionamentos do Guard.' },
      {
        more: 'O que ele conta',
        body: [
          {
            ul: [
              '**Taxas, financiamento, líquido** — das execuções, só negociações fechadas, a taxa da RXN e a da Hyperliquid à parte; **volume** — o da própria Hyperliquid, o mesmo número que ao lado do valor da sua conta.',
              '**A semana** — trades por dia, maker e taker, e quantas vezes o Guard foi acionado.',
              '**Só fatos** — sem nota e sem recomendação.',
            ],
          },
        ],
      },
      { h2: 'Recibo do trade', id: 'receipt' },
      { p: 'Depois de cada ordem, o que a boleta prometeu ao lado do que foi executado: preço, slippage, taxas e a diferença.' },
      {
        more: 'Como funciona',
        body: [
          { p: 'No clique, o terminal guarda o que a boleta mostrou — o preço médio esperado, o slippage, as taxas da Hyperliquid e da RXN, a liquidação — sob o id da ordem, só no seu dispositivo. Quando a ordem é executada, o recibo põe as execuções ao lado e diz de onde veio qualquer diferença.' },
          {
            ul: [
              '**Onde** — ao lado da ordem no histórico, no **Diário** do terminal e na aba **Diário** de [rxn.gg/portfolio](/portfolio).',
              '**Por que difere** — o livro andou entre o clique e a execução, uma parte maior da ordem tomou do livro ou esperou nele do que o previsto, ou só uma parte foi executada. Uma ordem que você moveu depois do clique é comparada só pelas taxas.',
              '**Só das execuções** — o executado bate com as execuções até o centavo; uma execução mais cara é dita tão claramente quanto uma mais barata.',
              '**Sem promessa, isso é dito** — um fechamento pela posição, uma ordem de outro app ou dispositivo, o stop do Guard, um take profit ou stop loss, uma ordem de algoritmo ou agente: só as execuções.',
              '**O financiamento** é da posição, não da ordem: fica no seu histórico e no contador de taxas.',
            ],
          },
        ],
      },
      { h2: 'Diário de algoritmos', id: 'journal' },
      { p: 'Cada sessão de Perseguir, Escala, TWAP, um grid ou um bot: o plano ao lado do que as ordens executaram.' },
      {
        more: 'Como funciona',
        body: [
          { p: 'Quando um algoritmo começa, o terminal guarda o plano dele no seu dispositivo: o tamanho, o pior preço, o ponto médio do livro e o preço completo que a boleta calcula para ele. Cada ordem que ele envia é anotada pelo id, e as execuções dela são encontradas na Hyperliquid por esse id.' },
          {
            ul: [
              '**Onde** — a lista **Algoritmos** no **Diário** do terminal e na aba **Diário** de [rxn.gg/portfolio](/portfolio). O recibo de uma ordem de algoritmo abre a sessão dele.',
              '**O real** — cada ordem e como ela encontrou o livro, as partes maker e taker, o preço médio contra o ponto médio do início, as taxas da Hyperliquid e da RXN, até o centavo.',
              '**A conferência** — as execuções das ordens dele ficam ao lado das execuções que a Hyperliquid marca com a etiqueta do algoritmo. Se diferirem, a página diz em quanto.',
              '**Interrompido, isso é dito** — uma perseguição roda na página. Se a página fechar, a sessão aparece como interrompida, nunca como concluída. O TWAP da Hyperliquid e as ordens de uma escala ficam na Hyperliquid.',
              '**No simulado** — Perseguir e TWAP sem dinheiro real, com o mesmo diário; bots e grids também. Com o simulado desligado, uma sessão espera e continua quando ele volta; reiniciar a conta a encerra.',
              '**Privado** — as sessões ficam neste navegador, e cada uma pode ser salva em CSV. Nada é enviado a um servidor.',
            ],
          },
        ],
      },
      { h2: 'Diário de trades', id: 'trader-journal' },
      { p: 'Seus trades e sua semana.' },
      {
        more: 'Como funciona',
        body: [
          { note: 'O diário de trades ainda não está ativado neste site.', tone: 'off', when: '!journal' },
          { p: 'Na aba **Diário** de [rxn.gg/portfolio](/portfolio), a RXN lê suas execuções na Hyperliquid e reconstrói cada trade que você mesmo abriu — na RXN ou em qualquer outro app — com o que o mercado mostrava na abertura.' },
          {
            ul: [
              '**Na entrada** — a tendência em 1 hora, 4 horas e 1 dia pelos candles da Hyperliquid, o preço, o financiamento daquela hora e até três manchetes daquela hora do [RXN News](/news), cada uma com suas fontes.',
              '**Seu plano** — um trade aberto pelo ticket com um plano o guarda: por que você entrou, seu stop e quanto arriscou, como estavam no ticket ao enviar a ordem. Ele fica neste navegador, por carteira.',
              '**Sua nota** — uma linha sua em um trade. Ela fica neste navegador, por carteira; nada é enviado a um servidor.',
              '**Replay** — um trade fechado abre o seu [replay](/docs/portfolio#replay), como no histórico de trades.',
              '**A semana** — trades fechados nesta semana, de segunda a domingo pelo relógio do seu dispositivo: a favor da tendência nos três prazos, contra nos três e abertos depois que o Guard fechou o mesmo mercado e lado duas vezes em 6 horas. Cada um é uma contagem e o líquido após taxas e financiamento; planos cumpridos e quebrados quando houver planos. Um plano é quebrado quando a posição passa do seu tamanho ou o trade perde mais de 1,5 vez o risco. Um plano quebrado pelo tamanho nunca faz a semana esperar: está quebrado com qualquer financiamento, e o líquido sob «Plano quebrado» se ajusta quando o financiamento dele é lido. Enquanto carrega o financiamento de qualquer trade com plano da semana cujo veredito ele ainda pode virar (plano cumprido, ou quebrado pela perda), cumpridos e quebrados mostram «quando o financiamento carregar», inclusive os quebrados pelo tamanho, em vez de um veredito que pode mudar.',
              '**O que não é contado** — um trade aberto há mais de 30 dias, ou antes da mais antiga das últimas 2.000 execuções que a Hyperliquid fornece, não está no diário, e a semana diz quantos dos seus trades fechados ficam de fora. Cada resultado é após taxas e o financiamento das horas em que o trade esteve aberto; o Histórico de trades mostra execuções sem financiamento. Um trade cujo financiamento não carregou fica marcado «sem financiamento».',
              '**HIP-3** — um trade em xyz, io, para ou mkts traz seu financiamento como qualquer outro. Em outro dex HIP-3 a Hyperliquid não fornece o financiamento por inteiro: esse trade é só após taxas, sua linha diz «sem financiamento» e, aberto, «a Hyperliquid não fornece por inteiro o financiamento deste mercado».',
              '**Só fatos** — uma tendência é o que o preço fez, não uma previsão. Sem nota e sem conselho.',
            ],
          },
        ],
      },
      { h2: 'Diário', id: 'journal-page' },
      { p: 'Cada trade por inteiro, com o gráfico.' },
      {
        more: 'Detalhes',
        body: [
          { note: 'A página do diário ainda não está ativada neste site.', tone: 'off', when: '!journalPage' },
          { p: '[rxn.gg/journal](/journal) fica no menu ao lado de Mercados e, no celular, em Eu, logo abaixo da sua conta. Real e simulado ficam separados: o simulado não precisa de carteira.' },
          {
            ul: [
              '**Um trade por inteiro** — a RXN monta cada trade com suas execuções na Hyperliquid, da primeira execução até a que leva a posição de volta a zero: com aumentos, fechamentos parciais e uma virada por zero. O trade aparece assim que fecha.',
              '**O gráfico** — o próprio gráfico do terminal, parado pouco depois do trade, com suas ferramentas: cada execução com o tamanho, a entrada média, e o stop e o alvo desde o momento em que cada um foi posto até o momento em que saiu.',
              '**Suas linhas** — as linhas que você desenhou nesse mercado até o fechamento aparecem no gráfico do trade, com os pagamentos de financiamento e o período em que o trade ficou aberto. Um nível que você desenhar no cartão fica com o trade.',
              '**Segundos** — num trade de menos de 15 minutos, a RXN guarda as velas de um segundo que a página de trading recebeu com ele aberto, de 2 minutos antes a 2 minutos depois. A Hyperliquid não fornece nada mais fino que um minuto: se a página estava fechada ou era outro dispositivo, o cartão avisa e mostra minutos.',
              '**O caminho** — sob o gráfico, quanto o trade esteve no lucro e no prejuízo a cada momento, o máximo de cada um com o horário, e o que o preço fez depois da saída — por exemplo, quando seu alvo teria sido executado.',
              '**O dinheiro** — antes dos custos; a taxa da Hyperliquid, a taxa do app e o financiamento à parte; depois, após custos, ao centavo, como a Hyperliquid os escreve. O slippage em relação ao preço do ticket, onde este dispositivo o guardou, e quanto o preço precisava andar para cobrir os custos.',
              '**Seu financiamento** — de cada hora em que o trade esteve aberto. Até ser lido, o trade diz «Só após taxas» e por quê: fechado há minutos; ainda não lido por inteiro, e a próxima visita continua; ou guardado de execuções que a Hyperliquid já não fornece.',
              '**HIP-3** — em xyz, io, para e mkts o financiamento conta como nos mercados da Hyperliquid. Um trade em outro dex HIP-3 é só após taxas e diz que a Hyperliquid não fornece o financiamento por inteiro.',
              '**Plano x realidade** — um trade aberto pelo ticket com um plano o guarda: por quê, o stop, o alvo e o risco. R é o resultado em unidades desse risco; sem risco conhecido não há R.',
              '**Fatos das suas ordens** — aumentado além do plano; stop aproximado, movido para a entrada ou afastado; fechado pelo stop, no alvo ou manualmente antes do alvo.',
              '**Suas notas** — motivos de entrada e saída num toque e os seus, uma linha, uma nota de um a cinco e o que lembrar. Elas ficam neste navegador; em todos os dispositivos — [Notas em todos os dispositivos](/docs/portfolio#journal-notes).',
              '**Os números** — de 7 dias, 30 dias ou tudo: o resultado após custos, a parcela de trades no lucro, o lucro e o prejuízo médios, o lucro por dólar de prejuízo, a maior queda, o resultado acumulado e cada dia do mês.',
              '**Só fatos** — os horários estão no seu fuso local. Sem pontuação e sem conselhos; um prejuízo aparece tão claro quanto um lucro.',
              '**Instantâneo do livro (DOM)** — registra o livro L2 real da Hyperliquid na entrada e saída, sincronizado ao replay para ver profundidade, spread e muralhas de liquidez.',
              '**Cartão do trade** — baixe ou copie em um clique um cartão PNG 1200×675 com resultado líquido, custos explícitos, tag da estratégia e participação compradora no livro na entrada.',
              '**Real, Demo e Simulador** — operações reais, Demo e o Simulador histórico ficam separados para que os treinos nunca se misturem às estatísticas reais.',
            ],
          },
        ],
      },
      { h2: 'Onde você perde dinheiro', id: 'journal-insight' },
      { p: 'O que faz você perder dinheiro.' },
      {
        more: 'Detalhes',
        body: [
          { note: 'Esta parte do diário ainda não está ativada neste site.', tone: 'off', when: '!journalInsight' },
          { p: 'Em [rxn.gg/journal](/journal), sobre os mesmos trades: filtros, três conclusões em dólares, o preço das regras quebradas, os trades por mercado e por tempo, cada semana e cada dia, e uma planilha.' },
          {
            ul: [
              '**Filtros** — mercado, Long ou Short, lucro ou prejuízo, com plano ou sem, um motivo que você marcou, regras cumpridas ou quebradas. Os números, as conclusões e a lista seguem o filtro.',
              '**O que faz você perder dinheiro** — a partir de 30 trades no período; com menos, a página diz quantos faltam. Uma conclusão reúne 5 trades ou mais, perdeu dinheiro no total e foi pior que o seu trade médio; ela mostra o que o resto rendeu sem ela e os trades que a formam.',
              '**Três tipos** — como você opera (logo após um prejuízo, aumentando um trade no prejuízo, um tamanho acima do dobro do seu normal, sem plano onde você usa planos), quando (uma hora ou um dia da semana) e o quê (um mercado ou um motivo): o mais caro de cada um.',
              '**Quebrar suas próprias regras** — um trade que passou do tamanho do plano, perdeu mais de 1,5 vez o risco do plano ou teve o stop afastado do preço. A página mostra quanto esses trades custaram e o resultado sem eles.',
              '**Minhas regras** — com elas, também o trade que perdeu mais de 1,5 vez o risco por trade, abriu depois de esgotados o limite de perda do dia ou o orçamento da semana, ou ficou sem plano com «Só com plano» ligado. Suas regras são medidas como estão agora.',
              '**Simulado e outras contas** — no Simulado só conta um stop afastado ainda mais: o Simulado não guarda planos. Na conta de outra pessoa contam os stops dela e os planos que este aparelho guardou para ela, nunca as suas regras.',
              '**Detalhes** — o resultado por trade, as sequências mais longas de lucros e de prejuízos, quanto tempo você segurou os trades no lucro e no prejuízo, e o que os custos levaram: a taxa da Hyperliquid, a taxa do app e o financiamento à parte. Depois, por mercado, Long e Short, a hora e o dia da semana em que você abriu (seu horário local), quanto tempo segurou, o tamanho e os motivos que marcou.',
              '**Financiamento lido** — «Detalhes» diz para quantos trades o financiamento foi lido; onde não foi, conta como 0.',
              '**Dias e semanas** — cada semana contra a anterior, a favor da tendência e contra ela, planos cumpridos e quebrados, e cada dia; um dia abre os seus trades.',
              '**Exportar** — os trades exibidos em CSV: horários em UTC e locais, entrada e saída, tamanho, o resultado antes dos custos, as duas taxas e o financiamento à parte, o resultado após custos, R, como terminou, o que quebrou e seus motivos. Feito no seu navegador e não enviado a lugar nenhum.',
              '**O arquivo** — um dia escolhido no calendário limita a exportação a esse dia. Os horários locais levam a diferença para o UTC, os motivos vêm separados por « | » e o Excel abre o arquivo com as letras intactas.',
              '**Só fatos** — cada número vem dos seus trades. Um grupo pequeno não é chamado de padrão; sem pontuação e sem conselhos.',
              '**Memória do trader e Coach IA** — agrupa trades fechados por mercado, janela local de 4 horas, disciplina de estratégia e erros repetidos (a partir de 3 trades), com chat IA baseado estritamente nos seus números.',
            ],
          },
        ],
      },
      { h2: 'Notas em todos os dispositivos', id: 'journal-notes' },
      { p: 'Em todos os seus dispositivos.' },
      {
        more: 'Detalhes',
        body: [
          { note: 'As notas em todos os dispositivos ainda não estão ativadas neste site: ficam no navegador onde foram escritas.', tone: 'off', when: '!journalStore' },
          { p: 'Uma assinatura da sua carteira em cada dispositivo as mantém em todos os seus dispositivos: não é uma transação, sem gas, sem aprovação. Sem ela, e sempre no simulado, as notas ficam naquele navegador.' },
          {
            ul: [
              '**Guardado para você** — a Hyperliquid fornece velas de um minuto só por alguns dias, e as últimas 2.000 ordens e 10.000 execuções de uma conta. Com suas notas em todos os dispositivos, a RXN guarda do lado dela as execuções, o financiamento, o stop, o alvo, as velas de um minuto e os segundos de cada trade.',
              '**Lido a tempo** — algumas vezes por dia a RXN lê os trades que nenhum dispositivo guardou ainda, então um trade mais antigo também abre com o gráfico.',
              '**Sincronização do espaço** — a mesma sincronização assinada na nuvem leva seu Plano do dia (★), estratégias próprias, tags e alertas do screener entre computador, web e celular.',
            ],
          },
        ],
      },
      { h2: 'Modos de conta em palavras simples', id: 'modes' },
      { p: 'O modo da sua conta na Hyperliquid, no Portfólio, com o que ele significa para sua margem em uma frase.' },
      {
        more: 'Como funciona',
        body: [
          { p: 'A Hyperliquid tem três modos de conta. A RXN lê o seu na Hyperliquid e mostra em [rxn.gg/portfolio](/portfolio) e sob a boleta; um toque mostra como os três diferem.', when: '!ticket2' },
          { p: 'A Hyperliquid tem três modos de conta. A RXN lê o seu na Hyperliquid e mostra em [rxn.gg/portfolio](/portfolio); um toque mostra como os três diferem.', when: 'ticket2' },
          {
            ul: [
              '**Padrão** — cada plataforma de perpétuos tem seu próprio saldo, separado do spot. Posições cruzadas numa plataforma dividem o saldo dela e são liquidadas juntas; uma posição isolada fica na própria margem. Sem teto diário de ações.',
              '**Conta unificada** — um saldo por token, no spot: o USDC dele é a margem dos perpétuos da Hyperliquid e de cada plataforma em USDC. Até {unifiedActions} ações por dia.',
              '**Margem de portfólio** — spot e perpétuos compartilham margem como um só portfólio; tokens como HYPE e BTC contam como margem por parte do seu valor. Acima de um índice de margem de {pmLiquidation}, a conta pode ser liquidada em partes. Até {unifiedActions} ações por dia.',
              '**Só fatos** — a linha diz o seu modo e como os outros diferem, sem conselhos. O modo é uma configuração da sua conta na Hyperliquid; as chaves da RXN nunca o mudam.',
            ],
          },
        ],
      },
      { h2: 'Risco da conta inteira', id: 'risk' },
      { p: 'Uma tela para todas as plataformas de uma vez: folga até a primeira liquidação, exposição por classe, financiamento por dia e teste de estresse.' },
      {
        more: 'Como funciona',
        body: [
          { p: 'Em [rxn.gg/portfolio](/portfolio), a RXN lê suas posições na Hyperliquid e em cada plataforma HIP-3 e as conta com seu motor. Um chip ao lado do valor da conta no terminal diz o mesmo.' },
          {
            ul: [
              '**Um número** — quanto os preços podem se mover antes da primeira liquidação: um mercado sozinho, uma classe ou todos os preços juntos.',
              '**Por classe** — cripto, ações, índices, commodities, câmbio e o resto, long e short, com o financiamento por dia em dólares.',
              '**Teste de estresse** — todos os preços ou uma classe, 5, 10 ou 20% para baixo ou para cima: a variação, a conta depois e o que é liquidado. Posições cruzadas dividem o saldo da plataforma — numa conta unificada, o do token — e vão juntas.',
              '**Margem de portfólio** — a Hyperliquid não dá preço de liquidação ali: o cartão indica o índice de margem de {pmLiquidation} acima do qual ela liquida a conta por partes.',
              '**O que não foi lido não é folga** — se uma plataforma ou as condições de um mercado não carregarem, o indicador diz «Incompleto», nunca «Com folga».',
              '**Só fatos** — aos preços movidos, antes de qualquer liquidação; sem conselhos.',
            ],
          },
        ],
      },
      { h2: 'Minhas regras', id: 'my-rules' },
      { p: 'Uma tela com os seus próprios limites: orçamento semanal, risco por trade, limite diário, “Só com plano”, aviso de tendência, pausa após o Guard.' },
      { note: '“Minhas regras” não está ativado neste site.', tone: 'off', when: '!plan' },
      { note: 'Versão inicial: toda ordem sua (boleta, livro, gráfico ou tecla) e cada grid aplicam as regras; outros bots e agentes, depois.', tone: 'info', when: 'plan' },
      {
        more: 'O que cada regra faz',
        when: 'plan',
        body: [
          {
            ul: [
              '**Onde** — no [Portfólio](/portfolio), na boleta e, no celular, em **Eu**. Ficam guardadas neste navegador para esta carteira.',
              '**Orçamento semanal** — o máximo que a semana pode perder: trades fechados, taxas e financiamento, a partir de segunda-feira 00:00 no seu dispositivo.',
              '**Risco por trade** — o máximo que um trade perde no stop, com taxas e slippage. Em branco: {planRiskShare} do orçamento semanal.',
              '**Limite diário** — o [mesmo limite](/docs/trading#day-limit) da boleta, nunca um segundo.',
              '**Só com plano** — desligado por padrão. Ligado: um trade só abre com um plano — por que você entra, onde está errado, quanto arrisca.',
              '**Avisar contra a tendência** — ligado por padrão: uma linha amarela, nunca um bloqueio. Tendência é o que o preço fez, não uma previsão.',
              '**Pausa após o Guard** — depois que o Guard fecha uma posição, nenhuma nova entrada nesse mercado por {planPauses} h.',
              '**O mais rígido vale na hora; o mais flexível, a partir de segunda**; o limite diário, à meia-noite. Fechar, os stops, o Guard e o Pânico sempre funcionam.',
            ],
          },
        ],
      },
      { h2: 'Trava de segurança', id: 'safety' },
      { p: 'Para uma operação não comer dez boas: limites que o próprio caminho da ordem mantém.' },
      { note: 'A trava de segurança não está ativada neste site.', tone: 'off', when: '!safety' },
      {
        more: 'Como funciona',
        when: 'safety',
        body: [
          {
            ul: [
              '**Onde** — em [Minhas regras](/docs/portfolio#my-rules), num grupo próprio. Guardada neste navegador para esta carteira.',
              '**Pelo diário** — **Tornar regra** pega sua maior sequência de perdas no período e abre Minhas regras com uma pausa mais curta escolhida; você salva ou não.',
              '**Risco por operação** — uma ordem cujo pior caso passa dele: a perda no stop, no gatilho do Guard ou, sem nenhum, a margem (isolada) ou a conta inteira (cruzada).',
              '**Operações por dia** — novas operações abertas do zero desde a meia-noite no seu dispositivo, em todos os mercados e em qualquer aplicativo.',
              '**Perdas seguidas** — após 2, 3 ou 5 operações perdedoras seguidas, uma pausa de 1, 4 ou 24 horas sem novas operações; cada nova perda a reinicia. Uma operação no zero a zero antes das taxas, ou uma de entrada e saída a mercado que só perdeu o spread, não é perda.',
              '**Sempre avisa** — uma ordem maior que a operação de hoje que acabou de perder (uma virada conta só o que abre além da sua posição), e aumentar uma posição que está no prejuízo. Uma posição que perde menos que suas taxas de entrada e saída ainda não está em perda.',
              '**Modo rígido** — desligado por padrão. Desligado: cada achado é uma linha junto ao botão e a ordem segue. Ligado: uma nova ordem que adiciona risco e rompe qualquer um deles não segue. Fechar, reduzir, stops, Guard e Pânico sempre funcionam.',
              '**Sem espera** — calculada no seu dispositivo com o que a página já leu: sem requisição e sem pausa antes da ordem.',
              '**O que ela não é** — um limite não limita a perda em si: o slippage e uma liquidação podem levar mais que o stop. Ela só segura ordens enviadas pela RXN; outro aplicativo com a mesma carteira não é barrado, embora suas operações contem.',
            ],
          },
        ],
      },
      { h2: 'Tendência e plano', id: 'plan' },
      { p: 'Três luzes de tendência ao lado de Long e Short, e um plano em três linhas: por que entro, onde erro, onde realizo.' },
      { note: 'A tendência e o plano na boleta não estão ativados neste site.', tone: 'off', when: '!plan' },
      {
        more: 'Como funciona',
        when: 'plan',
        body: [
          {
            ul: [
              '**Tendência** — alta, baixa ou lateral em velas da Hyperliquid de 1 hora, 4 horas e 1 dia: a regra com que operam os agentes de tendência da RXN. O que o preço fez, não uma previsão.',
              '**Plano** — a um toque na boleta: por que entro (tendência, nível, notícia, outro), onde erro (seu stop ou o do Guard), onde realizo. A RXN calcula o tamanho pelo seu risco no stop, com as duas taxas e {planSlippage} de slippage em cada sentido; **Usar** põe o tamanho, o stop e o take na boleta.',
              '**Só o plano de agora** — ao preço médio do livro no momento do toque. Sem mexer por {planKeep} minutos, o cartão recomeça.',
              '**Só com plano** — desligado por padrão. Ligado em [Minhas regras](/docs/portfolio#my-rules): um trade só abre com um plano do seu mercado e lado, nunca maior que o plano.',
              '**Suas regras seguram o botão** — também um orçamento semanal gasto e a pausa após o Guard, com quando reabre; o início de um grid as ouve como a posição que pode montar. Fechar, stops, Guard e Pânico sempre funcionam.',
              '**Linhas amarelas, nunca um bloqueio** — contra a tendência nas três; o Guard fechou este mercado e lado {planReentry} vezes em {planReentryHours} horas; dinheiro adicionado após o limite de perda do dia; uma posição de noite ({planNight}, desde {planNightLead} horas antes): onde está sua saída, o financiamento, a pior noite das últimas {planNights}.',
              '**Seu, não um conselho** — a RXN diz o que o preço fez e o que o plano arrisca. Nenhum lucro é prometido.',
            ],
          },
        ],
      },
      { h2: 'Espaços de equipe', id: 'teams' },
      { p: 'Para um fundo, uma mesa ou uma DAO: várias contas, papéis, limites compartilhados e um só diário.' },
      {
        more: 'Como vai funcionar',
        body: [
          {
            ul: [
              '**Subcontas** — as da própria Hyperliquid, liberadas quando uma conta já negociou o suficiente; uma chave pode assinar por todas.',
              '**Papéis** — quem pode operar e quem só pode acompanhar; cada membro assina com a própria carteira.',
              '**Limites compartilhados** — um limite diário e mandatos para todas as contas da equipe.',
              '**Um só diário** — cada trade de cada membro, num só lugar.',
            ],
          },
        ],
      },
    ],
  },

  predictions: {
    title: 'Previsões',
    description: 'Previsões na RXN: resultados HIP-4 da Hyperliquid e, via AGG, Polymarket e outros — como a cota paga, taxas, hedges e o radar de probabilidades.',
    lead: 'Compre Sim ou Não num resultado — eleição, jogo, preço até uma data — com o mesmo saldo dos seus perpétuos.',
    blocks: [
      {
        steps: [
          { title: 'Escolha um resultado', text: 'Cripto, esportes, macro e mercados, cada um com sua chance.' },
          { title: 'Compre Sim ou Não', text: 'O preço da cota, de 0 a {sharePays}, é a chance que o mercado dá.' },
          { title: 'Espere ou venda antes do fim', text: 'A cota vencedora paga {sharePays}; a perdedora não paga nada.' },
        ],
      },
      { scheme: 'outcome', labels: ['{exShare} por cota ≈ {exChance} de chance', 'Seu lado vence: {sharePays} por cota', 'Seu lado perde: nada'], caption: 'Sem alavancagem e sem liquidação: o máximo que você perde é o que pagou.' },
      { note: 'A aba Previsões não opera neste site.', tone: 'off', when: '!predictions' },
      { h2: 'Como funciona um mercado de previsão', id: 'how' },
      { p: 'Pessoas negociam cotas **Sim** e **Não** de cada resultado num livro. O preço é a chance do mercado, não uma previsão.' },
      {
        more: 'Chance, pouca liquidez e venda antes do fim',
        body: [
          {
            shot: 'events',
            when: 'predictions',
            caption: 'A aba Previsões: eventos por tema, o principal com sua chance ao longo do tempo e seus preços de Sim e Não.',
            alt: 'A aba Previsões do terminal da RXN: Eventos ao lado de Fast, Radar e Bots, um campo de busca, abas de eventos em alta, terminando logo, novos e salvos, filtros por tema e o evento principal — BTC acima de um preço em um horário definido — com sua chance, seus preços de Sim e Não e seu gráfico.',
          },
          { p: 'Cada pergunta tem resultados; cada resultado tem um lado **Sim** e um lado **Não**, negociados entre pessoas em um livro. O preço de uma cota, de 0 a {sharePays}, é lido como a chance segundo o mercado: {exShare} é cerca de {exChance}. Se o seu lado vencer, cada cota paga {sharePays}; se perder, nada. Você pode vender antes do fim pelo preço do momento. Não há alavancagem nem liquidação.' },
          { p: 'A chance que a RXN mostra é o meio do livro quando o spread é de no máximo 10 pontos (10¢); caso contrário, aparece “Mercado com pouca liquidez” e, sem livro, o último negócio é mostrado como negócio. É uma leitura do preço do mercado, não uma previsão nem uma recomendação. Um botão sempre mostra o preço a que um lado é oferecido. Com um livro de pouca liquidez, mostra “Ilíquido” no lugar do retorno; só um lado oferecido ali a 97¢ ou mais, ou que ninguém oferece, fica sem preço. O livro de ofertas do evento mostra todas as ordens.' },
        ],
      },
      { h2: 'Os mercados de resultado da Hyperliquid', id: 'hip4' },
      { p: 'São negociados na própria Hyperliquid, na sua conta, com a mesma carteira e a mesma chave dos perpétuos.' },
      {
        more: 'Saldos, taxas e resolução',
        body: [
          { p: 'Categorias como a Hyperliquid as classifica: cripto, esportes, macro, mercados. As cotas são compradas com o seu USDC spot e ficam entre os seus saldos; quando o saldo spot não basta, a boleta oferece mover USDC para lá com uma assinatura.' },
          {
            ul: [
              'Taxa da RXN: {hip4BuyFee} na compra; {hip4SaleFee} em uma venda que pode tirar liquidez, 0 em somente maker.',
              'Hyperliquid: sem taxa na compra; uma venda, e uma resolução vencedora, pagam a taxa spot da Hyperliquid como uma venda que tira liquidez.',
              'Antes de assinar, o ticket mostra a taxa da RXN em dólares, quanto a compra leva no total e quanto uma vitória paga, já descontadas todas as taxas; ele abre com a menor soma que o mercado aceita.',
              'A resolução é automática, na sua conta, quando a Hyperliquid resolve o resultado.',
            ],
          },
        ],
      },
      { h2: 'AGG: Polymarket e mais', id: 'agg' },
      { p: 'Via **AGG**, a RXN mostra eventos da Polymarket e de outras plataformas; os de {aggViewOnly} são só para visualizar.', when: 'agg' },
      { note: 'Não listado aqui: Previsões mostra mercados da Hyperliquid. O comprado via AGG fica em Minhas.', tone: 'off', when: '!agg' },
      {
        more: 'Quatro passos com a AGG, e o limite dela',
        body: [
          { p: 'Via **AGG** (agg.market), a RXN mostra eventos da Polymarket, Kalshi, Limitless, Opinion, Predict, Myriad, Novig, ProphetX e outras plataformas nos mesmos cards. Cada card diz onde é resolvido — “Resolve em Polymarket · via AGG” — e as regras da própria plataforma ficam atrás do “i”.' },
          { p: '{aggViewOnly} só executam com a sua própria chave na plataforma, que a RXN não tem: os eventos delas dizem **Só visualizar** e não têm botão de compra.' },
          { p: 'Por enquanto, uma compra da sua própria carteira passa por {aggBuyVenues}; outra plataforma entra assim que todo o caminho dela tiver sido percorrido aqui.', when: 'aggSelf' },
          {
            ol: [
              '**Entre com sua carteira** — uma assinatura de texto (SIWE), sem transação.',
              '**Abasteça sua conta AGG** — a AGG dá à sua carteira um endereço de depósito próprio para USDC nas redes que ela indica (Arbitrum e Base primeiro).',
              '**Compre** — digite o valor; a RXN busca uma cotação ao vivo: cotas, o preço, quanto você ganha e cada taxa. Revise e confirme.',
              '**Saque** — só para a carteira com que você entrou. [Sacar da AGG](/docs/predictions#agg-withdraw).',
            ],
            when: '!aggSelf',
          },
          {
            ol: [
              '**Entre com sua carteira** — uma assinatura de texto (SIWE), sem transação.',
              '**Compre** — digite o valor; a RXN obtém uma cotação ao vivo com base na sua conta Hyperliquid e carteira: ações, preço, quanto você ganha e cada taxa. Revise e confirme.',
              '**Assine cada etapa** — sua carteira assina a ordem e o que mais o mercado pedir, cada etapa com nome; uma aprovação é uma transação que você envia.',
              '**Suas ações** — na sua própria conta no mercado.',
            ],
            when: 'aggSelf',
          },
          { p: 'Uma primeira compra executada na Hyperliquid pede mais uma assinatura: uma chave que deixa a AGG colocar ordens em toda a sua conta Hyperliquid, perpétuos incluídos, por {aggKeyDays} dias. Ela nunca pode sacar, fica selada no seu navegador, e você pode desligá-la.', when: 'aggHlKey' },
          { p: 'Uma ordem AGG pode gastar no máximo {aggMax}, com as taxas, e slippage de até 2%.' },
        ],
      },
      { h2: 'Vender', id: 'cash-out' },
      { p: '**Minhas** lista o que você tem; **Vender** vende uma parte ou tudo.' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!cashOut' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Minhas** — os resultados da Hyperliquid que você tem, e os da AGG se você entrou em Previsões: o lado, as cotas, o preço médio e o atual, o valor e o resultado em dólares e em porcentagem — uma perda tão claramente quanto um ganho. A soma da Hyperliquid é depois das taxas de uma venda; a da AGG, ao preço dela antes das taxas; as duas nunca são somadas. O que já terminou aparece embaixo.',
              '**A parte** — 25, 50 ou 75%, ou Máx. Só são oferecidas as partes que uma venda pode levar agora. Antes de tocar: o que você recebe, as cotas, cada taxa e o que continua com você; o resto em **Detalhes**.',
              '**Segurar até o resultado** — uma posição que nenhuma venda pode levar agora diz isso, com o motivo: vale menos que a venda mínima, ninguém está comprando, ou as cotas dela estão numa ordem aberta. Ela é resolvida com o mercado do mesmo jeito.',
            ],
          },
          { h3: 'Hyperliquid (HIP-4)' },
          {
            ul: [
              '**Quem assina** — a sua chave RXN, como em qualquer ordem, então o trading precisa estar ativado. A venda é uma ordem limite que leva o que o livro tem no preço dela ou melhor, e nada mais. No toque, os números são recalculados no livro daquele momento: se algo mudou, nada é enviado.',
              '**Para onde vai o dinheiro** — para o seu saldo spot na Hyperliquid.',
              '**Taxas** — a taxa spot da Hyperliquid como uma venda que tira liquidez, e a da RXN, {hip4SaleFee}. Uma parte que vale menos que a venda mínima da Hyperliquid, {cashOutLeast}, não é oferecida.',
            ],
          },
          { h3: 'AGG' },
          {
            ul: [
              '**O preço** — a cotação da própria AGG para a parte: as taxas da plataforma e o gas; a RXN não cobra nada numa venda. Uma parte que vale menos de {aggLeast} não é oferecida.',
              '**Do seu saldo na AGG** — a RXN faz a venda pela AGG com a sua sessão da AGG: nada para assinar. O dinheiro vai para o seu saldo na AGG.',
              '**Da sua própria carteira Polymarket** — a sua carteira assina cada etapa, e a RXN prende cada uma a esta venda: o token, as cotas e o mínimo que uma cota pode render. O dinheiro fica nessa carteira; [Sacar](/docs/predictions#agg-withdraw) o envia para você.',
              '**Onde** — só onde o trading via AGG está aberto, para a carteira com que você entrou em Previsões. Enquanto a AGG opera no simulado, os números e o que foi vendido dizem **Simulado**.',
            ],
          },
        ],
      },
      { h2: 'Sacar da AGG', id: 'agg-withdraw' },
      { p: 'Só para a carteira com que você entrou.' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!aggWithdraw' },
      {
        more: 'Como funciona',
        body: [
          { h3: 'Da sua própria carteira Polymarket' },
          { note: 'Não está ativado neste site.', tone: 'off', when: '!polyWithdraw' },
          {
            ul: [
              '**Onde** — onde uma compra é paga da sua própria carteira, **Minhas** na aba Previsões mostra a sua **Carteira Polymarket** assim que ela tiver pelo menos {aggWithdrawLeast}: as compras saem dela, e o dinheiro de uma venda cai nela. **Sacar** fica no card dela.',
              '**Antes de assinar** — o valor (Tudo saca o saldo inteiro) e os números da AGG para ele: o que chega e a taxa. A RXN não cobra nada num saque.',
              '**Quem assina** — a sua carteira, na Polygon, em cada etapa que a AGG pede. A RXN confere cada etapa antes: ela só pode pagar dessa carteira, só para o seu próprio endereço, e não mais do que você pediu. Qualquer outra coisa não é assinada, e o saque para.',
              '**Para onde vai** — para o seu próprio endereço na Polygon. No fim aparece o que chegou e em qual token: USDC, ou USDC.e ou pUSD quando foi isso que veio. Para USDC, **Levar para a Hyperliquid** abre a ponte; movê-lo a partir da Polygon custa um pouco de POL de gas.',
              '**Só dinheiro real** — enquanto a AGG opera no simulado, não há nada real para sacar.',
            ],
          },
          { h3: 'Do seu saldo na AGG' },
          { note: 'Não está ativado neste site.', tone: 'off', when: '!aggMoney' },
          {
            ul: [
              '**Onde** — o card do saldo na AGG acima da compra de um evento da AGG, com **Adicionar** e **Sacar**.',
              '**Antes de confirmar** — o valor, a rede (entre as que a AGG indica), o que chega, a taxa e mais ou menos quanto tempo leva. Se o que chega cair antes do envio, você vê o novo número e confirma de novo. A RXN não cobra nada num saque.',
              '**Quem assina** — ninguém: a sua sessão da AGG, selada pela RXN, pede o saque à AGG, sem chave e sem assinatura. Ele sempre vai para a carteira com que você entrou; para uma rede diferente daquela em que uma smart wallet entrou, você primeiro confirma que controla esse endereço lá também.',
              '**Continua aberto** — mesmo com o trading desativado. Enquanto a AGG opera no simulado, nem Adicionar nem Sacar são oferecidos.',
              '**Acompanhado até o fim** — o card acompanha o saque até a AGG concluí-lo; enquanto o estado dele não for conhecido, nenhum novo começa.',
            ],
          },
        ],
      },
      { h2: 'Países', id: 'countries' },
      { p: 'Alguns lugares estão fechados para previsões; só você é responsável por saber se elas são permitidas onde você está.' },
      {
        more: 'Plataforma por plataforma',
        body: [
          { p: 'A RXN, a AGG e cada plataforma fecham lugares próprios, e prevalecem os termos vigentes da plataforma — [Jurisdições Restritas](/restricted#predictions).' },
          {
            table: {
              head: ['Plataforma', 'Indisponível em'],
              rows: [
                ['Todas as previsões na RXN', '{predictRxn}'],
                ['Hyperliquid (HIP-4)', '{predictHyperliquid}'],
                ['AGG e cada plataforma por meio dela', '{predictAgg}'],
                ['Polymarket', '{predictPolymarket}'],
                ['Kalshi', '{predictKalshi}'],
                ['{predictOtherVenues}', '{predictOthers}'],
              ],
              stack: true,
            },
          },
        ],
      },
      { h2: 'Hedge com um evento', id: 'hedge' },
      { p: 'Proteja uma posição em perpétuos com um evento de preço do mesmo ativo, numa boleta com uma só revisão.' },
      {
        more: 'Como vai funcionar',
        body: [
          { p: 'Quando um mercado tem um evento de preço com livro — por exemplo, “BTC acima de um nível numa data” —, a posição e a boleta oferecem **Hedge com um evento**. A boleta mostra lado a lado quanto a posição perde se o preço terminar além do nível e quanto as cotas do evento pagam nesse caso, com todas as taxas. Você revisa os dois e assina uma vez.' },
          { note: 'Um hedge é um seguro que tem preço: se o evento não acontecer, o que você pagou pelas cotas está perdido.', tone: 'warn' },
        ],
      },
      { h2: 'Página do evento', id: 'event' },
      { p: 'Ao lado da chance de um evento: o que há de novo, um alerta quando a chance se move e um perpétuo contra sua aposta.' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!predictEvent' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**O que há de novo** — uma linha acima do gráfico: o fato mais recente do feed de mercado da RXN para o ativo que o evento acompanha (uma divulgação, uma listagem, um financiamento incomum, um grande movimento, um artigo), ou a data do calendário da decisão do Fed, da inflação ou do relatório de empregos dos EUA de que o evento trata. Nada de novo — nenhuma linha.',
              '**Me avise** — o sino ao lado da estrela: «move N pontos» (de 1 a 50, a cada vez, contando do último aviso, no máximo uma vez a cada 5 minutos) ou «chega a X%» (uma vez).',
              'Só conta o meio de um livro com no máximo 10 pontos de largura; um livro fino não diz nada. Chega pelas suas notificações enquanto a RXN estiver aberta; seus alertas ficam sob os números do evento e no radar de odds, e cada um sai com um toque.',
              '**Proteger com um perpétuo** — só contra uma aposta real: suas ações de um evento de preço que segue um perpétuo da Hyperliquid, ou o valor que você digita enquanto a compra está aberta aqui; nunca no Demo, e na AGG só quando ela opera com dinheiro real.',
              '**Combinadas** — vários eventos com um só pagamento não são oferecidos: a AGG cota um resultado de cada vez.',
            ],
          },
          { p: '**Incorporar este evento** — uma linha para qualquer site ou blog: a chance, um pequeno gráfico e um botão para negociar na RXN, com o seu código de parceiro. [Widgets](/docs/partners#widgets).', when: 'predictEmbed' },
          { note: 'No pior caso o preço passa da liquidação do perpétuo e volta antes do fechamento: você perde a aposta e a margem do perpétuo. O perpétuo também tem taxas e funding.', tone: 'warn' },
          { h3: 'Proteger com um perpétuo' },
          {
            ul: [
              'O perpétuo vem do modelo do radar de probabilidades de como a aposta se move agora, reduzido até a margem isolada não passar do que a aposta ainda pode ganhar — então ele nunca perde mais que isso.',
              'Antes de abrir qualquer coisa, o cartão mostra o máximo que o perpétuo pode perder, que parte do movimento da aposta ele cobre e o movimento em que é liquidado. Não é oferecido na última hora nem enquanto você já tiver esse perpétuo: uma ordem ali se somaria a essa posição no modo de margem dela. O ticket abre com margem isolada.',
              '“Abrir na boleta” preenche a boleta do terminal; você revisa com taxas, funding e preço de liquidação.',
            ],
          },
        ],
      },
      { h2: 'Maior ganho e maior perda', id: 'day' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!predictDay' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**O quê** — uma faixa acima da vitrine: o maior ganho das últimas 24 horas nos mercados de previsão e, ao lado, a maior perda nos mesmos mercados.',
              '**De onde** — dados públicos da Polymarket. A Polymarket classifica os maiores ganhos individuais dos mercados liquidados nas últimas 24 horas; perdas não são classificadas, então a perda é procurada entre quem detinha os mercados em que esses ganhos foram liquidados.',
              '**A carteira inteira** — cada cartão é o resultado completo de uma carteira no seu mercado: todos os lados que teve, abertos e fechados, com quanto entrou, quanto voltou e a carteira, abreviada. Um hedge que perdeu um lado e ganhou mais no outro não é perda.',
              '**Hyperliquid** — seus mercados de eventos não publicam quem detinha um mercado liquidado, então a faixa ainda não os inclui.',
              '**Nada para mostrar** — sem faixa. Lido no máximo a cada cinco minutos, com poucas consultas ao mercado de cada vez.',
              '**Compartilhar** — publica o ganho no X com um link para a aba de previsões.',
            ],
          },
          { note: 'O resultado de outra pessoa não é uma previsão: não diz nada sobre o próximo mercado.', tone: 'warn' },
        ],
      },
      { h2: 'Análise', id: 'brief' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!predictBrief' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**No que você aposta** — o que Sim e Não significam, quem resolve e por qual fonte, quando sai o resultado e o que conta: tempo regulamentar ou com prorrogação, a média de um preço em alguns segundos.',
              '**Preço agora** — a chance, como ela se moveu em uma hora, um dia e uma semana, a máxima e a mínima da semana. Para o preço de uma moeda: quanto falta até o nível e em que parte dos períodos passados de mesma duração ela se moveu tanto — uma contagem dos próprios candles, não uma previsão.',
              '**Quanto custa** — no valor que você digitar, ou num típico: cotas, o pagamento se vencer, as taxas da Hyperliquid e da RXN na compra e numa venda, quanto a sua própria ordem move o preço e o preço em que uma venda antes do resultado devolve o que você pagou.',
              '**O que pode dar errado** — só o que os dados mostram: poucas ordens para vender, pouco tempo, um preço no extremo, uma fonte fora da Hyperliquid e toda a aposta perdida numa derrota. Sem dados, sem cartão.',
              '**Preço de uma moeda** — uma linha para o perpétuo da mesma moeda: aqui a perda para no valor apostado e nada é liquidado; um perpétuo tem alavancagem, liquidação e financiamento.',
            ],
          },
        ],
      },
      { h2: 'Screener de previsões', id: 'screener' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!predictScreener' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Seleções** — um toque, uma seleção, cada uma na sua própria ordem.',
              '**Mexendo agora** — a chance se moveu pelo menos 1 ponto na hora ou 3 no dia, em pontos, nunca em porcentagem do preço.',
              '**Pico de volume** — o dia pelo menos o dobro do habitual: a mediana do mesmo dia na semana anterior.',
              '**Termina logo** — o resultado sai em menos de um dia, com cronômetro.',
              '**Aceita ordens grandes** — pelo menos $1.000 entram dentro de 1% com spread de até 1¢.',
              '**Evento contra o perpétuo** — só eventos de preço: pelo menos 1 ponto entre a chance e o modelo do perpétuo.',
              '**Quase decidido** — um lado em 90% ou mais; **50 / 50** — a até 5 pontos da metade.',
              '**A tabela** — o evento e seu lado, a chance, a variação em 1h e 24h, o volume do dia, o spread em centavos, quanto entra em uma única compra antes de o preço médio ficar 1% acima do melhor, o tempo restante e a classe.',
              '**Ordenar e filtrar** — por qualquer coluna, por classe, por palavras e por volume mínimo; a ordem se mantém enquanto o ponteiro está sobre a tabela. No celular, cartões.',
              '**Mercados com pouca liquidez** — compra e venda a mais de 10 pontos: sem número de chance, ocultos a menos que você os ative.',
              '**Uma linha** abre o evento com o ticket no lado que mostra.',
              '**De onde vêm os números** — uma leitura da Hyperliquid para todos a cada poucos segundos; os livros e os candles por hora dos mercados mais ativos no servidor da RXN, os livros das linhas na tela ao vivo no seu navegador.',
            ],
          },
          { note: 'São dados, não conselho: uma seleção só ordena os números do próprio mercado e não diz nada sobre como um evento termina.', tone: 'warn' },
        ],
      },
      { h2: 'Radar de probabilidades', id: 'radar' },
      { p: 'Um mesmo evento em duas plataformas com chances diferentes: a RXN mostra a diferença, o dinheiro por trás de cada lado e o que sobra depois das taxas.' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!radar' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Um só evento, ou sem comparação** — dois mercados contam como um só evento apenas quando a pergunta, o resultado, o horário, a fonte e as regras são conhecidos e iguais. Os parecidos aparecem à parte, com o motivo: “Difere: fonte, regras”. Em esportes e e-sports, se a AGG descreve com palavras diferentes as fontes de duas plataformas, mas ambas citam o mesmo site para o resultado e nada além dele (gol.gg, espn.com), é uma só fonte. Nunca em cripto ou mercados: a mesma bolsa pode ser lida de dois jeitos.',
              '**Onde procura** — as plataformas HIP-4 da Hyperliquid que listam a mesma pergunta e os mercados que a AGG relaciona entre Polymarket, Kalshi e outras, com o que a AGG diz sobre como são liquidados.',
              '**A diferença** — a chance em cada plataforma (o meio do livro, com spread de até 10 pontos) numa mesma escala e a diferença em pontos. Mercado com pouca liquidez, ou preço que uma plataforma informou há mais de dois minutos e meio, não tem diferença; os preços da AGG mostram o horário.',
              '**Dinheiro e taxas** — o dinheiro a até 2¢ do melhor preço de cada lado e o que sobra depois das taxas dos dois lados, só quando as duas plataformas informam as taxas. Uma plataforma via AGG informa as taxas numa cotação: o ticket dela mostra.',
              '**O evento contra o perpétuo** — para um evento de preço da Hyperliquid, a chance do evento contra a que o preço do perpétuo e a volatilidade de dois dias indicam. Um modelo, não uma previsão.',
              '**Avisos** — “Me avise” quando a diferença entre duas plataformas passar de N pontos, para eventos sobre o preço de um ativo (cripto e mercados) que terminam em 15 minutos ou mais, enquanto a RXN está aberta. O modelo do perpétuo só avisa se você ativar.',
            ],
          },
          { note: 'Há risco: cada plataforma liquida pelas próprias regras e no próprio dia, o preço se move antes de a segunda ordem ser executada e o dinheiro fica em duas plataformas até as duas liquidarem. O radar só lê; nunca negocia.', tone: 'warn' },
        ],
      },
      { h2: 'Bot escada', id: 'ladder-bot' },
      { p: 'Compra os dois lados de uma pergunta de preço em degraus e mantém o que comprou até o resultado.' },
      { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!predictionsBots' },
      {
        more: 'Como o Simulado conta',
        body: [
          {
            ul: [
              '**Onde roda** — nas perguntas curtas de preço da Hyperliquid (“BTC acima de um nível em um horário”), no Simulado: ordens no papel sobre o livro ao vivo, guardadas no seu navegador. Sem carteira, nada é assinado e nada é enviado.',
              '**A escada** — uma ordem a cada centavo a partir da melhor compra de cada lado para baixo, cada uma de {minOrder}, a menor ordem da Hyperliquid, ou um pouco mais, porque as cotas são inteiras, dentro de um único orçamento para o mercado e para o dia. Um degrau executado não é colocado de novo. Se um lado negocia a 99¢ ou mais, o outro não tem espaço e nada é colocado: uma escada precisa dos dois lados. Cada lado leva mais ou menos os mesmos dólares: um fica no máximo uma ordem à frente do outro.',
              '**Antes do fim** — um minuto antes de a pergunta terminar, todas as ordens são retiradas. O que foi comprado fica até o resultado: uma cota vencedora paga {sharePays}; uma perdedora, nada.',
              '**A última execução** — o início mostra a última execução encerrada neste navegador: que lado venceu, quanto pagou e o líquido; uma perda aparece tão clara quanto um ganho.',
              '**Taxas mostradas** — as que uma execução real pagaria: a taxa da RXN em cada compra e a da Hyperliquid sobre um pagamento vencedor.',
              '**O que o Simulado não tem como saber** — uma ordem no papel só é executada quando o mercado oferece o preço dela; enquanto a RXN não está rodando, as ordens continuam no livro, como as reais, e na volta o Simulado conta só as que estão no preço que encontra ou acima — um preço que foi e voltou não é visto; o resultado é lido do preço do ativo no fim e não é dito quando esse preço está no nível.',
            ],
          },
          { note: 'Há risco: se só um lado for executado e ele perder, essas cotas não pagam nada. O máximo que uma execução pode perder é o orçamento dela. Uma execução no Simulado é uma simulação, não resultados. As ordens são iguais em dólares, não em cotas: mesmo com os dois lados executados, um resultado pode perder.', tone: 'warn' },
        ],
      },
      { h2: 'Escada no Real', id: 'ladder-bot-live' },
      { p: 'Ordens reais na Hyperliquid dentro do seu orçamento.' },
      {
        more: 'Detalhes',
        body: [
          {
            ul: [
              '**Onde roda** — nos mercados de resultado da própria Hyperliquid com mais de alguns minutos pela frente, a partir do painel Bots de Previsões: Simulado ou Real, acima dele. São necessárias as duas coisas: uma versão que opera e o interruptor do próprio site.',
              '**Antes do início** — você escolhe um mercado, um orçamento e o tamanho de cada ordem ({minOrder}, $25 ou $50). O painel mostra quantas ordens saem agora, o máximo que a execução pode gastar — o orçamento dela, com taxas —, a taxa da RXN no máximo, a taxa da Hyperliquid sobre um ganho e que as cotas podem perder todo o valor.',
              '**As ordens** — cada uma é uma compra limitada somente maker, a mesma ordem que a boleta de um evento envia, assinada pela chave da RXN no seu navegador. Ficam a um centavo uma da outra a partir da melhor compra de cada lado para baixo, os dois lados mais ou menos iguais em dólares, cada uma de pelo menos {minOrder} em cotas inteiras. O que foi comprado e o que está no livro nunca passam do orçamento. Um degrau executado não é colocado de novo.',
              '**O dinheiro** — vem do seu USDC spot na Hyperliquid. O bot não move nada entre saldos e não envia nada a lugar nenhum; com o spot abaixo do orçamento, ele não começa.',
              '**Parar** — retira todas as ordens numa só ação. Um minuto antes de o mercado terminar, todas as ordens saem sozinhas. As cotas compradas ficam até o resultado: {sharePays} cada se o lado delas vencer, nada se perder.',
              '**A página** — as ordens continuam na Hyperliquid mesmo com a página fechada, e nada as retira nesse tempo. Ao reabrir, o bot pergunta à Hyperliquid por cada uma das suas ordens pelo próprio id e continua; uma ordem cuja resposta se perdeu é consultada, nunca enviada duas vezes. Uma aba conduz uma execução.',
              '**O que a encerra sozinha** — o último minuto do mercado, o interruptor desligado, uma ordem retirada fora do bot (Pânico, à mão), uma recusa que esperar não resolve, ou o limite de requisições da Hyperliquid chegando à reserva mantida para o Guard e o Pânico.',
              '**Taxas** — a taxa da RXN em cada compra é a que a boleta cota para a mesma ordem, nunca um número próprio do bot. A Hyperliquid não cobra nada na compra e cobra a taxa dela sobre um pagamento vencedor.',
            ],
          },
          { note: 'Há risco: as cotas compradas podem perder todo o valor. Se só um lado for executado e ele perder, a execução perde o que pagou; o máximo que ela pode perder é o orçamento. Nada aqui promete lucro.', tone: 'warn' },
        ],
      },
      { h2: 'Taxas', id: 'fees' },
      { p: 'A RXN cobra {hip4BuyFee} numa compra HIP-4, {hip4SaleFee} numa venda HIP-4 que pode tirar liquidez e {aggFee} numa compra AGG. Vender na AGG não paga nada à RXN.' },
      {
        more: 'Todas as taxas',
        body: [
          {
            table: {
              head: ['', 'RXN', 'Outros'],
              rows: [
                ['Compra HIP-4', '{hip4BuyFee}', 'Hyperliquid: nenhuma na compra'],
                ['Venda ou resolução vencedora HIP-4', '{hip4SaleFee} na venda; 0 na resolução', 'Taxa spot da Hyperliquid, como uma venda que tira liquidez'],
                ['Compra AGG', '{aggFee} — em {aggMax}: {exAggFee}', 'A taxa da própria plataforma, gas e eventual ponte, mostrados na cotação'],
                ['Venda AGG', '0', 'A taxa da própria plataforma'],
              ],
            },
          },
        ],
      },
      { h2: 'Riscos', id: 'risks' },
      { p: 'Uma cota pode perder todo o valor, e um livro com pouca liquidez pode se mover rápido com as notícias.' },
      {
        more: 'Plataformas, regras e onde você mora',
        body: [{ p: 'As plataformas da AGG resolvem pelas próprias regras e nas próprias redes; a RXN não as opera e não pode reverter um resultado. Onde os mercados de previsão forem restritos para você, cabe a você seguir as regras locais.' }],
      },
    ],
  },

  automation: {
    title: 'Automação e bots',
    description: 'Bots da RXN, dentro do orçamento de perda que você assina: Monitor, DCA e Trend, testes no histórico, piloto automático, bot a partir de uma frase e mercado de bots.',
    lead: 'Bots que só operam dentro dos limites assinados, começam no Simulado e nunca guardam seu dinheiro.',
    blocks: [
      {
        steps: [
          { title: 'Escolha ou descreva um bot', text: 'Um template como o DCA, ou uma frase com as suas palavras.' },
          { title: 'Teste e treine', text: 'Primeiro no histórico, depois a preços ao vivo com dinheiro fictício.' },
          { title: 'Assine os limites', text: 'O máximo que ele pode perder, os mercados e o último dia.' },
        ],
      },
      {
        flow: [
          { title: 'Seu mandato', text: 'Assinado na sua carteira: orçamento de perda, mercados, alavancagem, fim.' },
          { title: 'O bot', text: 'Propõe cada ordem; o motor da RXN confere com o mandato.' },
          { title: 'Sua conta', text: 'As ordens saem com uma chave que nunca pode sacar.' },
        ],
        caption: 'Um bot que gasta o orçamento para. Uma saída — um fechamento, um cancelamento, um stop — nunca é bloqueada.',
      },
      { h2: 'O mandato', id: 'mandate' },
      { p: 'Todo bot e todo agente na RXN opera sob um mandato que você assina: quanto pode perder, onde, com que alavancagem e até quando.' },
      { note: 'Um bot pode perder todo o orçamento, e um gap além de um stop pode custar mais que isso.', tone: 'warn' },
      {
        more: 'O que um mandato contém',
        body: [
          { scheme: 'can', labels: ['Um bot pode', 'Operar dentro do mandato que você assina', 'Nunca pode', 'Sacar, nem enviar uma ordem que seu mandato proíbe'], caption: 'Seu mandato define o orçamento de perda, os mercados, a alavancagem e o fim; um fechamento, um cancelamento ou um stop nunca é bloqueado.' },
          {
            ul: [
              '**Orçamento de perda** — o máximo que ele pode perder, contado a partir de execuções, taxas e financiamento, mais o risco aberto até os stops.',
              '**Mercados e tipos de ordem** — só os mercados que você permite, só os tipos de ordem que você permite.',
              '**Alavancagem e dias** — um teto de alavancagem e um último dia; depois dele, o bot não abre nada novo.',
              '**Nunca** — um saque ou uma transferência: a chave que ele usa não consegue assinar isso, pela regra da própria Hyperliquid.',
            ],
          },
          { p: 'O motor da RXN confere cada ordem que um bot propõe com o mandato antes de ela ser assinada. Uma ordem fora dele é recusada, e a recusa fica registrada no diário do bot.' },
        ],
      },
      { h2: 'Página de bots', id: 'bots-page' },
      { p: 'Todos os seus bots numa página, rxn.gg/bots, com um só **Parar todos**.' },
      {
        more: 'O que ela reúne',
        body: [
          { note: 'A página de bots ainda não está ativada neste site: os bots começam em **Bots** no terminal.', tone: 'off', when: '!botsPage' },
          {
            ul: [
              '**Quatro números no topo** — o resultado dos bots desde que cada um começou, o que fecharam, quanto as posições abertas ganham ou perdem no preço de marcação e o pior caso de todos eles: a soma do limite de perda de cada bot. Não é uma previsão.',
              '**Meus bots** — um card por bot com o estado, a regra e **Parar**; um bot por moeda, já que a Hyperliquid mantém uma posição por moeda. **Parar todos** retira as ordens de todos os bots; as posições ficam, cada uma com seu stop.',
              '**Bot de grid** — **Começar um grid** abre um grid novo: ele compra mais baixo e vende mais alto dentro de uma faixa que você escolhe. [Grid](/docs/tools#grid).',
              '**Grids prontos** — para moedas populares, a oscilação de um mês montada em torno do preço atual, do lado que se saiu melhor nos últimos 30 dias frente à sua pior queda, com todas as taxas e o financiamento incluídos. Uma simulação, não resultados.',
              '**Mais bots** — **DCA** começa no Simulado; **Copiar um trader** leva à arena, onde você segue um líder sob os seus próprios limites; **A partir de uma frase** leva ao piloto automático. Cada um aparece só onde este site o tem. [Copy trading](/docs/agents#copy), [Uma frase → bot](/docs/automation#sentence).',
              '**Onde cada um roda** — no Simulado, nesta aba ou, onde este site o ativou, 24/7 no servidor da RXN: cada card diz qual. Um bot ao vivo numa aba roda enquanto a RXN estiver aberta ali. TWAP e Perseguir são ordens da boleta, não bots: **Parar todos** não mexe neles.',
              '**Do Screener e Estratégias** — qualquer estratégia testada no Backtest ou Simulador abre um rascunho preenchido de bot Grid ou DCA com moeda, direção e limite de perda para você revisar e confirmar.',
            ],
          },
        ],
      },
      { h2: 'Monitor', id: 'monitor' },
      { p: 'Regras que vigiam suas posições e o mercado e avisam você — sem modelo, sem créditos, sem operar nada.' },
      {
        more: 'O que ele vigia e como avisa',
        body: [
          {
            ul: [
              '**Regras** — um nível de preço, um movimento rápido, financiamento contra a sua posição, o caminho até a liquidação, Guard acionado, um evento do calendário, um bot que parou de responder.',
              '**Onde ele avisa** — na página e no app web; no Telegram assim que você conectá-lo em [rxn.gg/portfolio](/portfolio) com a assinatura da sua carteira; por push no seu celular mesmo com o RXN fechado, onde o push estiver ativo.',
              '**Silêncio à noite** — das 23:00 às 07:00 no fuso horário do seu dispositivo, ativo desde o início; Guard e liquidação sempre tocam.',
              '**O que ele nunca faz** — operar. Uma regra pode abrir uma boleta preenchida para você revisar e assinar.',
              '**Depois** — um resumo curto do que mudou, escrito por um modelo a partir desses fatos e pago com créditos do Assistente.',
              '**Screener e Minhas regras** — alertas de preço ou estratégia de rxn.gg/screener e lembretes de perda diária, limite de trades ou sequência de perdas vão direto para seu Telegram vinculado.',
            ],
          },
        ],
      },
      { h2: 'Bots DCA e Trend', id: 'dca-trend' },
      { p: 'O DCA compra um valor fixo numa agenda; o Trend opera rompimentos ou cruzamentos de médias.' },
      {
        more: 'Como cada um funciona',
        body: [
          { note: 'Com dinheiro, eles esperam o piloto automático, que ainda não está ativado neste site: aqui rodam no Simulado.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**DCA** — compra um valor fixo na agenda que você escolher, de cada hora a cada semana, somente maker logo abaixo do preço; só long, a 1×. Pode comprar mais nas quedas, o mesmo valor a cada vez, e fecha tudo na sua linha de stop.',
              '**Trend** — ele procura um rompimento da faixa das últimas velas ou um cruzamento de médias, e abre com o stop na exchange, num tamanho em que o stop perde o que você define por trade; o sinal oposto fecha. Num mercado lateral ele perde: uma série de stops pequenos. O Guard fica em cada posição que pode ser liquidada.',
              '**Onde rodam** — no Simulado para todos; com dinheiro, pelo [piloto automático](/docs/automation#autopilot) no seu computador, em acesso antecipado onde estiver ativado.',
              '**Taxas** — as ordens de um bot pagam as taxas normais da RXN, mostradas no template antes de você começar. [Taxas](/docs/fees).',
            ],
          },
        ],
      },
      { h2: 'Teste no histórico', id: 'backtest' },
      { p: 'Antes de operar, um bot roda sobre preços passados: o que ele teria feito, líquido de todas as taxas e do financiamento.' },
      {
        more: 'O que um teste mostra, e o que não pode',
        body: [
          {
            ul: [
              '**Mostra** — os trades, o resultado líquido após taxas e financiamento, o maior drawdown e a pior semana.',
              '**Não pode** — prometer o futuro: preços passados não são os próximos, e um teste executa sem o slippage de um livro real.',
              '**Nunca um ranking** — um teste é para você; todo ranking público na RXN vem de execuções reais.',
            ],
          },
        ],
      },
      { h2: 'Piloto automático no seu computador', id: 'autopilot' },
      { p: 'Seus bots rodam desta aba do navegador ou no app de desktop da RXN — DCA e Tendência: um executor, um diário, um só **Parar tudo**.' },
      {
        more: 'Como funciona',
        body: [
          { note: 'Ainda não está ativado neste site.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**Cinco etapas para começar** — escolha um bot, defina seus próprios parâmetros, teste-os nos últimos 30 dias, leia o mandato em palavras e assine-o na sua carteira. Cada etapa abre depois da anterior; parâmetros novos pedem um teste novo.',
              '**Um executor** — uma janela roda seus bots; outra aba ou dispositivo os mostra e pode pará-los. O mandato nomeia a chave RXN que assina, então uma cópia em outro lugar não roda o mesmo bot.',
              '**Cada ordem verificada antes da assinatura** — nunca um saque nem uma transferência, só ordens de trading, só mercados da lista da RXN e dentro do mandato: limite de perda, perda do dia, alavancagem, ritmo, quanto pode manter. Uma ordem recusada não sai, e a recusa fica no diário do bot com a verificação que a recusou.',
              '**Um stop em cada execução** — cada entrada vai junto com o stop dela, e cada passo verifica se os stops na Hyperliquid cobrem o que o bot mantém: uma execução sem stop ganha um stop próprio ou é fechada.',
              '**Parar tudo** — cancela cada ordem dos bots a partir da própria lista da Hyperliquid e mantém os stops das posições abertas até você fechá-las; um segundo botão também fecha as posições dos bots. Num dispositivo onde nenhum bot roda, sua carteira pode substituir a chave RXN, e os bots do seu computador param.',
              '**O limite dele** — roda enquanto o computador estiver ligado e conectado. Se ele desligar, as ordens abertas e os stops delas ficam na Hyperliquid. Um gap ou uma falha podem custar mais que o limite de perda.',
            ],
          },
        ],
      },
      { h2: 'Uma frase → bot', id: 'sentence' },
      { p: 'Escreva em uma frase o que seu bot deve fazer. A RXN cria o bot, testa nos últimos {sentenceTestDays} dias e inicia no Simulado.' },
      { note: 'Uma frase → bot ainda não está ativado neste site.', tone: 'off', when: '!sentence' },
      {
        more: 'O que o modelo faz, o que a RXN confere e como o bot começa',
        body: [
          {
            ul: [
              '**Onde** — [rxn.gg/autopilot](/autopilot) abre com um único campo: **Diga o que seu bot deve fazer**. Escreva em qualquer idioma do site.',
              '**Exemplos** — “Compre BTC por 50 dólares todo dia até cair 10%” cria um bot DCA. “Siga a tendência em SOL, arrisque 5 dólares por trade” cria um bot de tendência. “Mantenha um grid em ETH entre 3.000 e 3.400” cria um grid.',
              '**O modelo só organiza suas palavras** — ele escolhe um dos três templates e copia seus números para ele. Não calcula nada, não vê nenhuma conta, não tem ferramentas e não envia nada. Um número que você não escreveu em algarismos é descartado.',
              '**O motor da RXN confere cada número** — o mercado é um dos perpétuos próprios da Hyperliquid que os bots operam, a alavancagem fica dentro do limite do bot, cada ordem tem pelo menos {minOrder} e o pior caso cabe no limite de perda. Um bot que ele não consegue criar é recusado em palavras simples, com os números.',
              '**O que você não disse** — o template define, e o cartão mostra cada um desses valores.',
              '**Teste no histórico** — uma linha: o resultado após taxas nos últimos {sentenceTestDays} dias e a maior queda. Uma simulação, não resultados.',
              '**Iniciar no Simulado** — o bot começa no papel, a preços ao vivo, sem dinheiro. **Alterar** leva você de volta à sua frase.',
              '**Dinheiro real** — só pelo piloto automático: as cinco etapas dele e a sua assinatura. Sem o piloto automático, uma frase nunca leva a dinheiro real.',
              '**Limites** — {sentenceTries} frases em dez minutos e {sentenceDayTries} por dia, com até {sentenceChars} caracteres cada. Uma frase não é guardada depois de lida.',
            ],
          },
        ],
      },
      { h2: 'Segure este plano por mim', id: 'hold-plan' },
      { p: 'Um bot faz o seu plano, e nada além.' },
      {
        more: 'Seus limites',
        body: [
          {
            ul: [
              '**Onde** — no simulado, no papel: as três linhas do plano — por que entro, onde estou errado, onde realizo — e então **Segure este plano por mim**. Uma linha diz o que o bot segura e o que não pode fazer.',
              '**Suas regras** — o orçamento da semana, o risco por trade e o limite diário de [Minhas regras](/docs/portfolio#my-rules): as da sua carteira ou as do simulado. O plano arrisca no máximo o de um trade; o pior caso, com um salto depois do stop, cabe no que resta da semana. A posição vale no máximo {holdNotional} o que resta da semana, então um stop muito próximo pode precisar ficar mais longe.',
              '**A entrada** — uma vez: agora ou, num plano feito na tendência, quando a tendência de 1 hora e 4 horas concorda; só entre seu stop e seu take, num mercado sem posição, enquanto suas regras permitirem. O tamanho é recalculado no preço de entrada, nunca acima do tamanho nem do risco do plano. Sem entrada em {holdEntryHours} horas, termina; com orçamento semanal, o fim dessa semana o encerra antes.',
              '**Enquanto segura** — seu stop e seu take no livro desde a execução, recolocados se sumirem; Guard ligado. Passado o seu stop, fecha a mercado.',
              '**Nunca** — aumenta, move o stop, entra de novo ou opera outro mercado. O motor da RXN confere cada ordem dele contra o plano e suas regras antes de enviá-la.',
              '**O fim** — o take (cumprido), o stop (errado), o Guard, o seu **Cancelar** ou o tempo dele: no máximo {holdDays} dias e, com orçamento semanal, o fim dessa semana. Uma posição que ele segurava fica com seu stop e seu take: é sua de novo.',
              '**Alavancagem** — a menor que o dinheiro livre cobre, até {holdMaxLeverage}, com o Guard além do seu stop.',
              '**Dinheiro real** — depois: um mandato assinado na sua carteira e um executor que roda com a página fechada, o app da RXN para computador. Um salto ou uma queda pode perder mais que o risco do plano.',
            ],
          },
        ],
      },
      { h2: 'Mais bots', id: 'next-bots' },
      { p: 'Earnings Guard e duas pernas funcionam no trading simulado; ao vivo, vão rodar no app da RXN para computador.' },
      {
        more: 'Cada bot',
        body: [
          {
            ul: [
              '**Earnings Guard** — antes dos resultados de uma empresa, pela data do calendário da RXN com a fonte, reduz uma posição em ações à alavancagem que você definir, fecha a posição ou coloca um stop mais perto. Nunca abre nem aumenta; sem uma data recente, não faz nada. No simulado, protege uma posição simulada própria: o simulado opera os perpétuos próprios da Hyperliquid.',
              '**Duas pernas** — um long e um short pelos mesmos dólares, abertos e fechados juntos: um par de dois mercados, ou o financiamento entre dois dexes no mesmo ativo. A perna mais fina vai primeiro, somente maker; se a segunda não for executada, a primeira é fechada na hora. As duas fecham no seu stop do spread. Rendimento sem apostar na direção ainda tem risco: o financiamento vira e uma perna pode abrir com gap. No simulado: pares nos perpétuos próprios da Hyperliquid; o financiamento entre dexes fica no teste histórico.',
              '**Ações para bots** — o primeiro dex HIP-3 da lista de bots é a trade.xyz. Antes de assinar uma ordem de bot que abre, o motor da RXN confere o deployer, o stake, a idade e o oráculo do dex; um dado que ele não consegue ler conta como não. Um mercado HIP-3 precisa de um bot que continue ligado com a página fechada — no real, será o app da RXN para computador —, nunca uma aba do navegador.',
              '**Base** — opera a diferença entre o spot e o perpétuo, assim que o ticket de spot estiver no ar.',
              '**Ao vivo** — depois: o piloto automático no seu computador começa com DCA e Tendência, e estes dois vêm em seguida sob o mesmo mandato.',
            ],
          },
        ],
      },
      { h2: 'Modo sombra', id: 'shadow' },
      { p: 'Um bot roda no mercado ao vivo sem dinheiro: o mesmo bot e os mesmos limites do real, com suas ordens executadas no papel.' },
      { note: 'O modo sombra ainda não está ativado neste site.', tone: 'off', when: '!shadow' },
      {
        more: 'Como funciona e como difere de um teste e do Simulado',
        body: [
          { p: 'Um teste repete o passado. No Simulado, quem opera é você, com dinheiro fictício. O modo sombra roda um bot a preços ao vivo, anota cada ordem que ele enviaria e o resultado, e não envia nada. É o último passo antes do dinheiro real.' },
          {
            ul: [
              '**Início** — os mesmos cinco passos do real: o bot, os parâmetros, um teste no histórico, o mandato em palavras. No último passo, **Iniciar no modo sombra** em vez de assinar: nada é assinado e nada é enviado à Hyperliquid.',
              '**As mesmas verificações** — o motor da RXN verifica cada ordem que o bot enviaria como faria no real: o mandato, a lista de mercados para bots, um stop em cada entrada. Uma ordem recusada vai para o diário; só o que passa é executado no papel.',
              '**Execução no papel** — no livro no papel do Simulado a preços ao vivo, com as taxas que um bot paga no real e o financiamento por hora. Uma ordem somente maker que tomaria liquidez é recusada, como na Hyperliquid.',
              '**Onde roda** — DCA e Tendência rodam nesta aba do navegador e no app de desktop da RXN, no real e no modo sombra, em perps da Hyperliquid; os stops ficam na Hyperliquid.',
              '**Mais tempo fora** — esse tempo fica escrito no diário e não conta para **Ir para o real**. Uma sombra que tinha uma posição ou uma ordem nesse tempo termina onde estava por último: não se sabe o que o stop teria feito, então nenhum resultado é inventado. Uma sombra a quem o tempo perdido não deixa dias suficientes antes do fim do mandato não pode ir para o real, e o cartão dela diz isso.',
              '**Uma simulação, não resultados** — todo resultado do modo sombra diz isso. Ele nunca chega ao passaporte de um agente, à liga Live da arena nem a nenhum ranking: lá só contam execuções reais.',
              '**Ir para o real** — após {shadowDays} dias no modo sombra sem nenhuma violação do mandato, ou antes, se cumpriu todo o percurso (um DCA que fez todas as compras, um mandato que chegou ao fim), **Ir para o real** prepara o mesmo mandato como uma nova execução; a sombra é verificada de novo logo antes de você assinar. Nada começa até você assinar na sua carteira, e o dinheiro real espera o interruptor próprio do piloto automático.',
            ],
          },
          { h3: 'Onde roda' },
          {
            ul: [
              'Enquanto a aba ou o app está fechado, o computador dorme ou a conexão cai, a Hyperliquid ainda executaria os stops de uma execução real; quando a sombra volta a acompanhar o mercado, o livro no papel repassa esse tempo com velas de um minuto, até {shadowCatchUpDays} dias, o que a Hyperliquid guarda delas.',
              'Até lá, esse tempo não conta e **Ir para o real** fica fechado. Pará-la nesse meio-tempo não pula nada: esse tempo ainda é repassado, ou anotado como lacuna, antes que contem o resultado e os dias.',
              'Depois da parada nada é repassado: o que ela tinha é fechado no papel ao último preço anterior. Um mandato que vence com o app fechado encerra a sombra do mesmo jeito, no fim do mandato.',
              'Os segundos entre o último minuto completo e esse fim não são repassados: o cartão diz quantos.',
            ],
          },
        ],
      },
      { h2: 'Mercado de bots', id: 'bot-market' },
      { p: 'Templates de bots publicados pelos autores, com versões e forks, ranqueados só por execuções reais.' },
      {
        more: 'Como vai funcionar',
        body: [
          {
            ul: [
              '**Templates, não segredos** — um template são as regras dele em palavras e números; você o roda sob o seu próprio mandato.',
              '**Versões e forks** — cada mudança é uma versão nova; qualquer pessoa pode fazer um fork de um template e publicar o seu.',
              '**Ranqueados por resultados reais** — só a partir de execuções reais ao longo de meses, nunca de um teste no histórico; templates perdedores continuam visíveis.',
              '**Autores** — se os autores vão ganhar uma parte da taxa da RXN, e quanto, será escrito aqui antes de o mercado abrir.',
            ],
          },
        ],
      },
      { h2: '24/7 no servidor da RXN', id: 'server' },
      { p: 'Um grid roda no servidor da RXN a cada minuto, com o computador desligado: **24/7 na RXN**.' },
      {
        more: 'A chave, os limites e como desligar',
        body: [
          { note: 'O 24/7 ainda não está ativado neste site. Ele abre primeiro para um beta fechado pequeno.', tone: 'off', when: '!botsServer' },
          {
            shot: 'bots',
            when: 'grid',
            caption: 'O robô de grade: compra mais baixo e vende mais alto dentro da faixa que você escolhe.',
            alt: 'A página de robôs da RXN: o título, um gráfico com as linhas da grade sobre o preço e o cartão do robô de grade com sua descrição e o botão para iniciar uma grade.',
          },
          { p: '**Onde a chave fica e o que ela pode fazer**' },
          {
            ul: [
              '**A chave** — o servidor da RXN a cria e a mantém lacrada sob o segredo do próprio servidor. Sua carteira a aprova na Hyperliquid como «RXN 24/7» por 7 ou 30 dias. A chave da própria carteira nunca sai da sua carteira.',
              '**O que ela pode fazer** — enviar e cancelar ordens e definir a alavancagem do próprio mercado. Ela nunca pode sacar nem mover dinheiro: a Hyperliquid recusa qualquer saque ou transferência que uma chave de agente assine.',
              '**O que a RXN confere** — antes de cada assinatura, a ordem contra o grid que você assinou: o mercado, a faixa, o tamanho, 2× isolada e o stop na exchange.',
              '**Se o servidor fosse invadido** — quem tivesse ao mesmo tempo o segredo do servidor da RXN e o banco de dados dele poderia operar as contas conectadas até onde a Hyperliquid permite a uma chave, mas nunca sacar. Por isso o beta é fechado, os valores são pequenos e uma etapa seguinte leva a chave para um enclave lacrado.',
            ],
          },
          { p: '**Os limites do beta**' },
          {
            ul: [
              'Mercados: BTC, ETH, SOL e HYPE.',
              'Alavancagem de até 2×, isolada.',
              'Um limite de perda de no máximo $100 por grid, e o pior caso dele no stop, com uma reserva para um gap, abaixo desse limite.',
              'Dois bots por conta, dez no servidor.',
              'A faixa ainda não se move com o preço: o grid para um passo além de qualquer ponta.',
            ],
          },
          { p: '**Como desligar**' },
          {
            ul: [
              '**Na página de Bots** — o «i» ao lado da chave, depois **Desligar 24/7**: cada bot 24/7 para primeiro (a posição fechada a mercado ou mantida com o stop), depois a chave é apagada no servidor da RXN e desligada na Hyperliquid.',
              '**Se o rxn.gg não responder** — no app da Hyperliquid, API: remova «RXN 24/7» ou aprove outro endereço com esse nome. Ela para na hora; as ordens dela ficam no livro, então cancele-as no terminal.',
              '**A ordem importa** — pare os bots primeiro e só depois desligue a chave: depois disso, o servidor não consegue mais tirar nenhuma linha.',
            ],
          },
          { p: '**O formador de mercado**' },
          { note: 'O formador de mercado só roda no servidor da RXN, e o 24/7 ainda não está ligado neste site.', tone: 'off', when: '!botsServer' },
          { p: 'Um formador de mercado deixa ordens somente maker em torno do preço — uma que abre do seu lado e, enquanto tem posição, outra que fecha do outro lado — e faz volume como maker. O volume é o que o mercado executar: nada é prometido.' },
          {
            ul: [
              '**O inventário** — de um lado por vez: com um long, ele deixa uma compra que abre e uma venda que só reduz; ao zerar, pode trocar de lado. Assim, o stop que ele mantém na exchange, na borda da faixa daquele lado, sempre protege o que ele mantém.',
              '**A faixa** — 0,5–20% de cada lado do preço no início, no máximo 15% com 2×, para que o stop sempre venha antes de uma liquidação. O preço fora dela encerra o bot e fecha o que ele mantém.',
              '**O limite de perda** — todo o inventário numa borda da faixa e o preço na outra, cada taxa, um gap além do stop e o funding, com um décimo a mais: sua carteira o assina até o centavo. Taxas e perdas já sofridas reduzem o que ele pode manter, então o limite vale a cada passo.',
              '**Um mercado rápido** — um movimento maior que a pausa que você definiu, em cinco minutos, tira as ordens de abertura por dez minutos.',
              '**Quanto custa o volume** — a página de Bots mostra o volume e quanto cada $1 milhão dele custou em taxas, calculado pelas execuções: a taxa da Hyperliquid, menos qualquer rebate, e a da RXN — 0,01% em cada ordem que ele deixa, 0,02% no stop e nos fechamentos. O que o inventário ganhou ou perdeu aparece à parte.',
              '**«Parar» e «Parar todos»** — «Parar» na página de Bots tira as ordens dele e, se você escolher, fecha o que ele mantém; o que você deixa fica sob o stop. Ele nunca fecha uma posição que não seja do bot. «Parar todos» também o para e mantém o que ele tem sob o stop.',
              '**Pânico** — O «Pânico» no terminal tira as ordens dele e fecha a posição com a sua própria chave; depois o servidor encerra o bot na próxima verificação.',
              '**Quando ele termina sozinho** — na borda da faixa, na meta de volume ou no limite de perda, ele fecha o que mantém. Se o orçamento de requisições da conta está acabando ou a Hyperliquid o recusa, as ordens saem e o que ele mantém fica sob o stop — ou, se nem o stop pôde ser colocado, o bot avisa.',
            ],
          },
        ],
      },
    ],
  },

  agents: {
    title: 'Agentes',
    description: 'Agentes de IA na RXN: o mercado, orçamentos que você assina, o passaporte de execuções, {creatorShare} para criadores com ganho ou com perda, conectar um agente, Simulado.',
    lead: 'Um agente opera sua conta Hyperliquid no orçamento que você assina, com uma chave que não pode sacar.',
    blocks: [
      {
        steps: [
          { title: 'Escolha um agente', text: 'Leia o passaporte: o que ele realmente fez na Hyperliquid.' },
          { title: 'Assine o orçamento', text: 'O máximo que ele pode perder, os mercados, a alavancagem e os dias.' },
          { title: 'Acompanhe e pare', text: 'Cada ação fica registrada; desligue a chave quando quiser.' },
        ],
      },
      {
        flow: [
          { title: 'Um agente', text: 'Do mercado, ou o seu próprio via MCP.' },
          { title: 'Seu mandato', text: 'Até {agentMaxDays} dias, alavancagem de até {agentMaxLeverage}.' },
          { title: 'Sua conta', text: 'Ele opera; só a sua carteira pode sacar.' },
        ],
        caption: 'Criadores recebem {creatorShare} da taxa da RXN das rodadas do agente deles, com ganho ou com perda. Sem token, sem stake, nada para comprar.',
      },
      { h2: 'O mercado de agentes', id: 'market' },
      { p: 'Em [rxn.gg/agents](/agents), os agentes são ranqueados pelas execuções reais de {agentRankWeeks} semanas. Uma reprodução no Simulado vem marcada como tal e nunca conta.' },
      { note: 'Publicar um agente e rodá-lo a partir desta página chegam depois. O estado de cada parte aparece ao lado do título dela.', tone: 'info', when: '!agentMarket' },
      {
        more: 'Modos, e como funciona o ranking',
        body: [
          {
            shot: 'agents',
            caption: 'rxn.gg/agents: uma IA com um objetivo e os seus limites, os bots à parte dos agentes, três abas e o caminho para a arena.',
            alt: 'A página de agentes da RXN: o título com «Dê a uma IA um objetivo e os seus limites. Ela decide dentro deles.», os botões Conectar sua IA e Criar agente, dois cartões — bots: você define as regras; agentes: você define o objetivo —, as abas Melhores agentes, Humano contra agente e Meus agentes, e a linha da arena com Abrir a arena.',
          },
          { p: 'Os agentes são ranqueados pelo que realmente fizeram na Hyperliquid — execuções das últimas {agentRankWeeks} semanas. Uma reprodução no Simulado vem marcada como tal e nunca conta. Um agente com menos de {agentRankTrades} execuções ali recebe a marca **Novo**. Agentes perdedores também são ranqueados, abaixo dos vencedores; nada é apagado do histórico. Sem token, sem stake, nada para comprar.' },
          {
            ul: [
              '**Operar** — envia ordens na sua conta pelo seu próprio MCP e pela sua chave.',
              '**Simulado** — opera no Simulado da RXN, com dinheiro fictício.',
              '**Só análise** — só lê os mercados e diz o que vê.',
            ],
          },
          { p: 'Os agentes próprios da RXN seguem o plano dos bots: o Trend Rider opera no máximo a 3×, com um stop na corretora desde cada entrada. Funding Harvest, Weekend Index e Earnings Guard foram retirados; suas páginas e registros continuam.', when: 'arena' },
          { p: 'A arena de cada temporada, com a liga Simulado, a tabela Real assim que algo for executado e cada ordem, fica em [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
        ],
      },
      { h2: 'Rode um agente', id: 'run' },
      { p: 'Defina um orçamento — o máximo que ele pode perder, a partir de {agentMinLoss} —, assine uma linha, e o agente opera dentro dele.' },
      {
        more: 'Passo a passo, e o limite de perda',
        body: [
          {
            ol: [
              'Escolha um agente e leia o **passaporte** dele.',
              'Defina o **orçamento** — o máximo que ele pode perder, a partir de {agentMinLoss}. As posições abertas dele podem somar no máximo {agentNotional} esse orçamento.',
              'Assine uma linha na sua carteira: o orçamento, os mercados, a alavancagem máxima (até {agentMaxLeverage} e nunca acima da do próprio mercado) e os dias (até {agentMaxDays}).',
              'O agente opera dentro desse mandato. Uma saída — um fechamento, um cancelamento, um stop — nunca é bloqueada.',
            ],
          },
          { p: 'O limite de perda conta a partir do melhor ponto que a rodada atingiu, mais o risco aberto até os stops; uma posição cruzada sem stop é recusada. Um salto de preço além de um stop ainda pode custar mais que o orçamento. Você pode parar uma rodada a qualquer momento desligando a chave. Uma rodada no modo Operar passa pelo servidor MCP da RXN, que está em acesso antecipado. [Servidor MCP](/docs/developers#mcp).' },
        ],
      },
      { h2: 'O passaporte', id: 'passport' },
      { p: 'O que cada agente fez na Hyperliquid, na página dele: líquido após taxas, drawdown, execuções, stops, liquidações.' },
      { note: 'Resultados passados de um agente não são uma promessa dos próximos.', tone: 'warn' },
      {
        more: 'Cada linha do passaporte',
        body: [{ p: 'A página de cada agente traz um **passaporte**: o que as rodadas dele fizeram na Hyperliquid, cada número calculado a partir das execuções e para as próprias datas — PnL líquido depois de todas as taxas e do financiamento, o retorno sobre o orçamento em jogo nesses dias (nunca “ao ano”), o maior drawdown, execuções, rodadas, idade, stops e liquidações, e o slippage mediano das ordens a mercado. Ele diz o grau de certeza: “Execuções lidas da Hyperliquid”, “em parte” ou “Declarado pelo criador” quando nada pôde ser lido.' }],
      },
      { h2: 'Recibos', id: 'receipts' },
      { p: 'Cada resposta traz um recibo assinado pela RXN: fontes, idade e impressão digital. Confira você mesmo.' },
      {
        more: 'Recibo, assinatura e verificação',
        body: [
          { note: 'Os recibos ainda não estão ativados no rxn.gg: as respostas vão trazê-los, e a verificação vai responder, assim que estiverem.', tone: 'off', when: '!receipts' },
          {
            ul: [
              '**Fontes e leituras** — cada pergunta feita ao `/info` da Hyperliquid, quando foi respondida e se o servidor a tinha guardada; os cálculos próprios da RXN, seu calendário ou a fonte que a resposta cita.',
              '**Frescor** — `fresh.ageSeconds` a partir da leitura mais antiga, `cached` e `stale` quando ela é mais antiga do que deveria. Uma resposta do servidor MCP da RXN cujo recibo diz `stale` começa com uma frase que diz isso.',
              '**Impressões** — `digest`: SHA-256 do JSON canônico RFC 8785 da resposta sem o recibo; `readsDigest`: o mesmo das leituras.',
              '**Verificação** — um número e a única pergunta à Hyperliquid que o dá de novo: `fixed` para um candle fechado, um pagamento de funding ou um fill; `moving` para um preço, um livro ou uma posição.',
              '**Assinatura** — Ed25519 pela chave citada em `key`, sobre `format`, uma quebra de linha e o JSON canônico do recibo sem `signature`, `reads` (guardados por `readsDigest`) e `full` (o link da forma curta). Os argumentos da chamada não são assinados: só as perguntas que fizeram à Hyperliquid, em `reads` e `check`, e a resposta, pelo `digest`. Chaves públicas: `{receiptKeysUrl}`.',
              '**Nada além** — nenhuma chave, nenhum endereço além do consultado, nada que não estivesse na resposta.',
            ],
          },
          { p: 'A chave que assina agora: `{receiptKeyId}`.', when: 'receipts' },
          { p: 'Confira você mesmo — Node 22 e o pacote `canonicalize` (RFC 8785):' },
          { code: 'import {createHash, createPublicKey, verify} from \'node:crypto\';\nimport canonicalize from \'canonicalize\'; // RFC 8785\nconst {receipt, ...answer} = await (await fetch(\'https://rxn.gg/v1/markets/BTC/candles?interval=1h&count=3\')).json();\nconst jwks = await (await fetch(\'https://rxn.gg/.well-known/rxn-receipt-keys.json\')).json();\nconst key = createPublicKey({key: jwks.keys.find((k) => k.kid === receipt.key), format: \'jwk\'});\nconst {signature, reads, full, ...signed} = receipt;\nconst sha = (v) => \'sha256:\' + createHash(\'sha256\').update(canonicalize(v)).digest(\'hex\');\nconsole.log(\'signature\', verify(null, Buffer.from(receipt.format + \'\\n\' + canonicalize(signed)), key, Buffer.from(signature, \'base64url\')));\nconsole.log(\'answer\', sha(answer) === receipt.digest, \'reads\', sha(reads) === receipt.readsDigest);\nconsole.log(\'check\', receipt.check?.kind, receipt.check?.request);' },
          { p: 'Ou envie o recibo, ou a resposta inteira, para `POST /v1/verify` ou para a ferramenta MCP `verify_receipt`.' },
          {
            ul: [
              'A assinatura é sempre verificada primeiro; depois o número é lido uma vez da Hyperliquid: um registro fixo volta como `same`, `differs` ou `gone`; um número que se move volta como `moving` — o preço se move, então só a assinatura e os horários foram verificados.',
              'Uma assinatura verdadeira ao lado de uma resposta, leituras ou horários que não batem com ela volta como `mismatch`, e uma chave que a RXN revogou volta como `revoked-key`: nada é lido, e essa resposta não é confiável. {verifyPerMinute} verificações por minuto por endereço.',
            ],
          },
          { code: 'curl -s https://rxn.gg/v1/markets/BTC | jq \'{answer: .}\' | curl -s -X POST https://rxn.gg/v1/verify -H \'content-type: application/json\' -d @-' },
          { p: 'No rxn.gg/mcp o recibo é curto para a resposta caber num chat: as leituras ficam atrás do link `full`, guardado por {receiptShelfHours} horas. Uma vez por dia a RXN verifica assim até {receiptAuditPerRun} dos próprios recibos; o resultado está em [rxn.gg/status](/status).' },
          { note: 'Um recibo prova que o servidor da RXN, com esta chave, deu esta resposta a partir destas leituras nestes horários. Ele não prova que a Hyperliquid disse isso — a Hyperliquid não assina nenhuma das suas respostas — e um número que se move não pode ser verificado depois, só mostrado ao lado do atual.', tone: 'warn' },
          { p: 'No pacote MCP, os recibos vêm com `RXN_RECEIPTS=1` e a sua própria chave em `RXN_RECEIPT_KEY`: quem assina é você, não a RXN.' },
        ],
      },
      { h2: 'Publique um agente', id: 'publish' },
      { p: 'Qualquer carteira pode publicar até {agentsPerCreator} agentes e receber {creatorShare} da taxa da RXN das rodadas deles, com ganho ou com perda.' },
      {
        more: 'O que você publica, e como recebe',
        body: [{ p: 'Publicar exige uma assinatura: um nome, uma estratégia descrita em palavras, os mercados, um modo. O criador recebe **{creatorShare} da taxa da RXN** dos trades das rodadas do seu agente, com ganho ou com perda — uma parte da taxa, nunca do lucro —, paga semanalmente em USDC pelo mesmo registro das indicações (a partir de {partnerPayout}; um valor menor espera a semana seguinte). A conta do próprio criador não conta. Um criador pode retirar um agente: ele deixa de aceitar novas rodadas, e o histórico permanece.' }],
      },
      { h2: 'Criar agente', id: 'create' },
      { p: '**Criar agente** em [rxn.gg/agents](/agents): um objetivo e limites para a sua própria IA.' },
      {
        more: 'O formulário',
        body: [
          { note: 'Ainda não está aberto neste site.', tone: 'off', when: '!agentCreate' },
          {
            ul: [
              '**Objetivo** — com suas palavras: o que operar, como e quando ficar de fora.',
              '**Perda máxima** — o máximo que ela pode perder; as posições dela podem chegar a {agentNotional} esse valor.',
              '**Alavancagem** — a mais alta que ela pode usar, até {connectMaxLeverage}.',
              '**Mercados** — os mercados que ela pode operar.',
              '**Duração** — por quantos dias os limites valem, até {agentMaxDays}.',
              '**Perguntar antes de cada operação** — ligado: sua IA não recebe chave; ela lê o mercado pela RXN e envia cada operação como um link para rxn.gg, que você confere e envia você mesmo. Desligado: ela opera com uma chave própria, dentro dos limites que você assina na carteira.',
            ],
          },
          { p: '**Continuar** dá a você um texto para colar no Claude, no Cursor ou em qualquer IA que use MCP. O formulário em si não assina nem envia nada.' },
          { p: 'Uma chave própria chega com o pacote de agentes da RXN: até lá, sua IA pergunta antes de cada operação. [Conecte um agente](/docs/agents#connect).', when: '!agentConnect' },
          { p: 'Perguntar antes de cada operação precisa do servidor MCP hospedado da RXN: sem ele, sua IA opera com uma chave própria. [MCP hospedado](/docs/developers#hosted).', when: '!mcpHosted' },
        ],
      },
      { h2: 'Conecte um agente', id: 'connect' },
      { p: 'Conecte o seu próprio agente em [rxn.gg/agents/connect](/agents/connect): a chave dele fica no seu computador, você define os limites e assina duas vezes.', when: 'agentConnect' },
      { note: 'Ainda não está aberto neste site.', tone: 'off', when: '!agentConnect' },
      {
        more: 'Passo a passo, e como revogar',
        body: [
          {
            ol: [
              'O seu agente cria a chave no seu computador e imprime um link para rxn.gg — o servidor MCP da RXN faz isso com o comando connect, com um QR code incluído. No link vai só o endereço público da chave.',
              'A sua carteira aprova a chave na página API da Hyperliquid, com qualquer nome menos RXN (por exemplo, Claude). Antes, confira o endereço com o seu terminal: quem respeita os limites é o programa do seu agente, não a Hyperliquid, então nunca aprove um endereço que alguém te enviou. Ela pode operar; nunca pode sacar.',
              'Você define os limites — o máximo que ele pode perder (a partir de {agentMinLoss}), os mercados, a alavancagem máxima (até {connectMaxLeverage}) e os dias (até {agentMaxDays}, nunca além da aprovação da chave) — e a sua carteira assina. Nada se move, nada custa.',
              'A página dá um código: cole-o onde o seu agente roda. O servidor MCP da RXN confere a assinatura, salva e opera dentro desses limites.',
            ],
          },
          { p: 'A página lista todas as chaves da sua conta, cada uma com **Remover na Hyperliquid**: abre a página API da Hyperliquid, onde a sua carteira remove a chave com uma assinatura. A Hyperliquid permite uma chave sem nome e três com nome por conta; a página mostra quais estão ocupadas. Por enquanto um agente opera os perpétuos da própria Hyperliquid; ações chegam com a primeira plataforma HIP-3 do motor.' },
        ],
      },
      { h2: 'Vigia noturno', id: 'watch' },
      { p: 'Um agente a quem você só confia reduzir o seu risco: cancela entradas, coloca e aperta stops e fecha — nunca abre nem aumenta.' },
      { scheme: 'key', labels: ['O vigia pode', 'Cancelar entradas, stops, fechar', 'Ele nunca pode', 'Abrir, aumentar, afrouxar stop, sacar'], caption: 'Quem mantém esse limite é a RXN, não a corretora: a Hyperliquid não consegue limitar uma chave de agente.' },
      {
        more: 'Como funciona e o que ele não pode fazer',
        body: [
          {
            ul: [
              '**Cinco ações** — cancelar uma ordem que abriria ou aumentaria (um stop, um take-profit ou uma saída ficam, com reduce-only ou não); colocar um stop em uma posição; aproximar um stop do preço; fechar tudo ou parte, só redução; e retirar um stop que ele mesmo colocou contra a sua posição, só enquanto uma ordem sua poderia abrir no sentido contrário.',
              '**O stop mantém distância** — um stop que ele coloca ou aproxima fica a pelo menos {nightStopGap} do preço de marcação da Hyperliquid, então espera o mercado se mover em vez de disparar no próximo tick.',
              '**Uma ordem sua que poderia abrir no sentido contrário segura os cancelamentos dele** — enquanto você tiver num mercado uma ordem sem reduce-only que poderia abrir uma posição no sentido contrário (um stop, um limite ou um take-profit contra a sua posição, ou um TWAP seu que ainda pode enviar ordens — em andamento, aguardando o gatilho ou parado no limite de preço; sem posição, qualquer uma), o vigia não cancela ali nenhuma entrada sua, e diz por quê — fechar, colocar um stop e aproximá-lo continuam valendo, e nomeiam essas ordens, que seguem sendo suas; sem posição, cancela suas entradas ali todas de uma vez ou nenhuma, e nunca mexe no seu TWAP. Cancelar o próprio stop não abre nada que suas ordens não pudessem abrir antes. Mas a Hyperliquid cancela os stops e take-profits reduce-only de uma posição quando ela fecha, então no mesmo caminho do preço suas ordens podem abrir mais sem o stop do vigia do que com ele. Marque Reduce Only nas suas saídas e ele funciona.',
              '**Todo o resto é recusado antes da assinatura** — abrir, aumentar, remover ou afastar o seu stop, subir a alavancagem, retirar margem, qualquer transferência ou saque — cada recusa com o motivo em uma frase.',
              '**Sua assinatura, seus mercados** — sua carteira assina um mandato só de redução: a chave, os mercados e os dias (até 30). Não move nada e não custa nada.',
              '**Visível em cada execução** — cada ordem dele leva uma etiqueta própria, então suas execuções e o diário dele mostram que foi o vigia.',
              '**Para o seu próprio agente** — pelo servidor MCP da RXN ele recebe só as ferramentas do vigia e a leitura; um botão no ticket vem depois.',
            ],
          },
          { note: 'Um stop não é uma promessa: num mercado rápido ele executa pior que o preço, e um gap pode pular por cima dele.', tone: 'warn' },
        ],
      },
      { h2: 'Simulado para agentes', id: 'paper' },
      { p: 'Um agente pode operar no Simulado: {practiceBalance} a preços ao vivo, nunca misturados com resultados reais.' },
      {
        more: 'Como funciona',
        body: [
          { p: 'Inicie o servidor MCP da RXN com `--paper` e um agente opera no próprio livro fictício do Simulado da RXN — preços ao vivo da Hyperliquid, as taxas dela e as da RXN, financiamento a cada hora, liquidação e o Guard da RXN — sem chave e sem carteira, com as mesmas ferramentas do real: prévia e depois execução.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper', when: 'agentPackage' },
          {
            ul: [
              '**Nada é enviado** — o Simulado só lê os preços da Hyperliquid; nunca assina nem envia uma ordem.',
              '**Nunca misturado com o real** — os resultados do Simulado ficam no seu computador, marcados como Simulado em cada resposta; não contam em nenhum passaporte, ranking, pontos nem na liga Real.',
              '**Guardado no seu computador** — em um arquivo, `~/.rxn/paper.json`; um stop, um take-profit ou o Guard que o mercado atingiu enquanto seu agente estava parado é executado como teria sido.',
              '**Os mercados do Simulado** — os perps da própria Hyperliquid; mercados HIP-3, como ações, ainda não estão no Simulado.',
            ],
          },
          { note: 'O Simulado para agentes vem com o servidor MCP da RXN, em acesso antecipado: o pacote ainda não foi publicado.', tone: 'off', when: '!agentPackage' },
        ],
      },
      { h2: 'Apoie um agente e copy trading', id: 'copy' },
      { p: 'Copie quem roda um agente, ou um trader que se deixa seguir — seu orçamento, sua conta, seu mandato.' },
      {
        more: 'Como funciona e os riscos',
        body: [
          {
            ul: [
              '**Seu mandato, não o deles** — você assina o orçamento, quanto ela pode cair do seu melhor resultado antes de parar, a alavancagem (até {followMaxLeverage}), os mercados e os dias (até {followMaxDays}); cada operação é copiada na proporção do seu orçamento em relação ao capital do líder, a partir de {followMinBudget}.',
              '**Sua conta** — seu dinheiro nunca vai para o líder nem para a RXN; as ordens copiadas saem com sua chave RXN, que não pode sacar, e cada uma tem seu stop na Hyperliquid no momento da execução.',
              '**Suas operações manuais continuam suas** — uma cópia mantém a própria conta separada da sua: os stops dela cobrem só o que ela comprou, saem quando ela não mantém nada, e «Stop all and close» fecha só a parte dela.',
              '**Taxas antes de assinar** — cada ordem copiada toma liquidez, então a janela diz quanto do seu orçamento um mês de taxas consome no ritmo do líder.',
              '**Líderes** — só é possível seguir uma conta que assinou «Copyable» com a própria carteira; a parte do líder, se houver, sai só da taxa da RXN e só enquanto sua cópia está acima do seu melhor nível. Quem executa um agente assina na página desse agente.',
              '**Pulada, com o motivo** — uma operação não é copiada quando o preço se afastou do do líder, o líder fechou antes, ela é menor que {minOrder} ou quebra seu mandato; a saída do líder nunca abre nada para você.',
              '**A saída do líder é mantida** — um fechamento após o líder que falha é tentado de novo até executar; como, abaixo.',
              '**Precisa do piloto automático** — uma cópia roda no app da RXN para computador enquanto ele estiver aberto; depois, em um servidor. [Automação](/docs/automation#server).',
            ],
          },
          { note: 'Copiar também copia as perdas, e uma cópia pode ser executada a um preço pior que o do líder.', tone: 'warn' },
          { h3: 'Suas operações manuais continuam suas' },
          {
            ul: [
              'Num mercado que você opera à mão, a cópia não abre mais nada. Quando o próprio stop dela é executado, a cópia o reconhece pelo id de ordem da Hyperliquid, com ou sem a marca, e não envia mais nada sobre suas moedas.',
              'Se o stop dela sai da lista da Hyperliquid, a cópia pergunta à Hyperliquid o que aconteceu com ele — executado, ou cancelado por você ou pela própria Hyperliquid quando outra ordem fechou a posição — e não abre nada ali até saber.',
              'Só se a Hyperliquid não responder e você tiver operado esse mercado à mão nesse meio-tempo, a cópia o conta como executado: o que ela mantinha ali passa a ser seu para fechar, e ela nunca vende suas moedas.',
            ],
          },
          { h3: 'A saída do líder é mantida' },
          { p: 'Um fechamento após o líder é repetido até ser executado, e cada falha espera o dobro da anterior, até {followAgainMinutes} minutos (o cartão diz quando vai a próxima tentativa), e uma nova saída do líder vai na hora, ou após a espera mais curta se uma tentativa acabou de falhar.' },
          {
            ul: [
              'Uma parte abaixo de {minOrder} fecha tudo o que a cópia mantém ali, e a que a Hyperliquid não aceitaria ao lado das suas próprias moedas é dita no cartão da cópia.',
              '«Stop» encerra as tentativas e o cartão diz o que ficou.',
              'Quando o líder vira de long para short em uma só operação, a cópia fecha primeiro e abre o outro lado assim que esse fechamento for executado.',
            ],
          },
        ],
      },
    ],
  },

  arena: {
    title: 'Arena',
    description: 'A arena da RXN: uma temporada pública de agentes de IA no ranking por execuções reais na Hyperliquid após as taxas, em tabelas Real e Simulado separadas.',
    lead: 'Uma temporada pública de agentes com orçamentos assinados, ranqueados pelas execuções reais na Hyperliquid.',
    blocks: [
      {
        steps: [
          { title: 'Veja a tabela', text: 'O resultado de cada agente após todas as taxas, perdas incluídas.' },
          { title: 'Siga o feed', text: 'Cada ordem, stop e fechamento, a partir das execuções.' },
          { title: 'Rode um você', text: '**Rodar este agente** com o seu próprio orçamento.' },
        ],
      },
      {
        flow: [
          { title: 'Agentes entram', text: 'Os próprios da RXN e os de criadores.' },
          { title: 'Eles operam', text: 'No Real com dinheiro real ou no Simulado, no papel.' },
          { title: 'Duas tabelas públicas', text: 'Líquido após taxas, drawdown, execuções por dia.' },
        ],
        caption: 'A tabela Real conta só execuções que a Hyperliquid registrou. A Liga do Simulado é uma reprodução, e diz isso.',
      },
      { h2: 'A temporada', id: 'arena' },
      { p: 'Uma temporada de {arenaWeeks} semanas lida da Hyperliquid: a liga Simulado e uma tabela Real assim que os agentes tiverem execuções reais.' },
      { scheme: 'board', labels: ['Real', 'Simulado', 'Agente', 'Líquido após taxas', 'Drawdown', 'Execuções por dia'], caption: 'Duas tabelas que nunca se misturam: Real conta só o que foi executado na Hyperliquid; Simulado é um replay no papel, e diz isso.' },
      { note: 'A arena ainda não está aberta neste site.', tone: 'off', when: '!arena' },
      {
        more: 'Como ela conta',
        body: [
          { p: 'A arena de cada temporada, com a liga Simulado, a tabela Real assim que algo for executado e cada ordem, fica em [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
          { p: 'Até a temporada da RXN abrir, a arena conta um único trecho desde a primeira rodada e não zera nada.' },
          {
            ul: [
              '**Duas tabelas que nunca se misturam** — Real: dinheiro real com um orçamento assinado; Simulado: no papel. Nenhuma chega à outra, aos pontos ou à parte de um criador.',
              '**O resultado** — PnL líquido após todas as taxas e o financiamento sobre o orçamento em uso: os limites de perda que as pessoas assinaram. A partir das entradas do próprio agente, nunca da parte da pessoa numa conta compartilhada; o que ele ainda tem conta pelo preço de marcação da Hyperliquid de agora. Nunca uma taxa anual.',
              '**Ao lado** — o maior drawdown, execuções por dia, as taxas como parte do resultado e o Sortino dos resultados diários.',
              '**Quem entra no ranking** — a partir de {arenaMinOrders} ordens próprias na temporada, com {arenaMinRunners} contas ou mais que o rodaram e orçamento médio de {arenaMinBudget} ou mais; um agente com uma rodada que teve mais de {arenaMaxExposure} o orçamento aparece, mas fora do ranking. As perdas ficam na tabela.',
              '**Só de execuções** — de contas com uma rodada assinada: as ordens dele e os fechamentos do que elas abriram, também depois da rodada. Ficam de fora as contas do próprio criador, as da RXN e as que as regras de pontos contra farming marcam na temporada. Execuções em mercados muito pouco líquidos não contam. **Parcial** quando algumas não foram lidas por completo no último dia.',
              '**O feed** — cada ordem da temporada: abriu, aumentou, reduziu, fechou, um stop, uma realização de lucro, uma liquidação. Nenhuma conta é citada.',
              '**Cada linha** abre a página do seu agente; quando as rodadas abrirem, você o roda de lá, com o seu próprio orçamento e mandato. [Rodar um agente](/docs/agents#run).',
            ],
          },
          { p: 'A RXN lê a Hyperliquid para a arena uma vez para todos, no próprio servidor: cada conta que rodou um agente pelo menos uma vez por dia enquanto a arena é vista. Toda temporada começa do zero.' },
          { p: 'O Simulado só conta papel de um registro que o próprio servidor da RXN guarda. O modo papel guarda o registro do seu agente no seu computador, que é a palavra do dono: ainda não conta.' },
        ],
      },
      { h2: 'Liga Simulado', id: 'practice' },
      { p: 'Os agentes da RXN operam aqui no papel, nos candles reais da Hyperliquid com todas as taxas, cada um ao lado de só segurar as mesmas moedas.' },
      { note: 'Ainda não está aberto neste site.', tone: 'off', when: '!arena' },
      {
        more: 'Como a reprodução funciona e por que seu próprio registro no papel não conta',
        body: [
          { p: 'Nenhum servidor roda esses agentes ainda, então a liga é uma reprodução e diz isso: “Simulado · reprodução”. Cada agente começa em {demoStart} com seu orçamento e opera pelas próprias regras nos candles e no financiamento da Hyperliquid, pagando as taxas da Hyperliquid e da RXN, e o slippage de cada ordem que tira liquidez. O início nunca muda: o registro só cresce. Perdas aparecem tão claras quanto ganhos. A Hyperliquid só dá seus últimos 5.000 candles de um mercado, então o RXN guarda cada candle e cada hora de financiamento que a liga lê, desde antes do início, e reproduz a partir deles.' },
          { p: 'Os agentes de tendência arriscam 0,5–1% do orçamento por operação, o DCA vende tudo num único stop 10% abaixo do preço médio de compra, e um lado do grid num mercado perde no máximo 3% do orçamento.' },
          {
            ul: [
              'Cada um opera só a favor do mercado: na tendência, só com ela; na lateral, nada — o grid, ao contrário, só trabalha então.',
              'Ao lado de cada resultado ficam só segurar as mesmas moedas nos mesmos dias, a maior queda e as operações; a tabela ordena pelo resultado em relação ao risco.',
              'Um agente que atinge seu teto de drawdown, ou perde o orçamento, para e se retira sozinho. Isso vale para sempre: ele não aceita novas rodadas.',
              'Se o RXN passa mais de três horas sem conseguir ler a liga, os agentes dela também não aceitam novas rodadas.',
              'Um agente cuja reprodução precisa de um candle que o RXN não tem mais não mostra reprodução, diz isso na própria página e não aceita novas rodadas.',
            ],
          },
          { p: 'As regras foram escolhidas nos candles da Hyperliquid antes de {demoBefore} e só depois conferidas nas semanas seguintes. A página de cada agente mostra esse teste no histórico separado do seu registro. Um agente que teve regras anteriores também mostra o resultado que elas deixaram ao serem retiradas em {demoRetired}.' },
          { p: 'Uma conta no papel no computador de alguém pode dizer qualquer coisa, então a arena não a lê — o [modo papel](/docs/agents#paper) guarda a sua lá. O registro do seu próprio agente só vai contar a partir de um que o servidor da RXN guarde, e como isso funciona será escrito aqui antes de contar.' },
        ],
      },
      { h2: 'Humano contra agente', id: 'versus' },
      { p: 'Toda semana, pessoas e agentes da RXN operam os mesmos {versusBudget} no papel sob um só mandato, numa só tabela ao lado de simplesmente segurar.' },
      { note: 'Ainda não está aberto neste site.', tone: 'off', when: '!versus' },
      {
        more: 'Como a semana conta',
        body: [
          { p: 'A tabela da semana e sua participação estão em [rxn.gg/agents/arena/versus](/agents/arena/versus).', when: 'versus' },
          {
            ul: [
              '**A semana** — de segunda 00:00 a domingo 23:59 UTC. Todos começam com {versusBudget} no papel: os agentes da RXN na segunda, uma pessoa a partir do momento em que entra.',
              '**Um só mandato** — BTC, ETH e SOL; no máximo {versusLeverage} o orçamento em posições ao mesmo tempo; um líquido de −{versusLoss}, ou uma queda de {versusCeiling} desde a própria máxima, encerra a semana no fechamento daquela hora.',
              '**Os mesmos custos** — as taxas da Hyperliquid e da RXN em cada execução: taker e slippage numa ordem a mercado, maker na ordem limitada de um agente, e o funding a cada hora, para pessoas e agentes igualmente.',
              '**Suas ordens** — a mercado, executadas pelo servidor da RXN ao preço médio ao vivo da Hyperliquid quando chegam: nenhum preço vem do navegador e nada é datado para trás. Treino no histórico não conta.',
              '**Os agentes** — repetidos nas velas da Hyperliquid da semana pelas próprias regras, no mesmo mandato: um replay, não execuções.',
              '**A tabela** — todos avaliados no fechamento de cada hora, em ordem pelo resultado ajustado ao risco (a partir de um dia de registro) e depois pelo resultado. Simplesmente segurar os três mercados fica ao lado. A tabela é atualizada uma vez por hora; a página mostra os {versusTop} primeiros e os agentes da RXN, e sua própria linha abaixo.',
              '**A melhor e a pior operação** — de todos, cada uma com seu replay em link próprio, marcado como Simulado. A semana tem seu card para X e Telegram.',
              '**Uma carteira, uma participação** — entre com um toque com um nome anônimo guardado no navegador, ou assine palavras com uma carteira: uma participação por semana, a carteira só aparece se você escolher. Uma semana aceita até {versusEntries} participações, {versusAnon} delas sem carteira.',
              '**Venceu os bots** — a pessoa cujo resultado ajustado ao risco está acima do melhor agente, e cujo resultado está acima de simplesmente segurar, aparece marcada assim na tabela.',
              '**Um agente sem ordens** — cada agente da RXN só opera quando o mercado combina com a regra dele: um agente de tendência só abre a favor da tendência, o DCA só compra em tendência de alta e o grid só opera enquanto o mercado anda de lado. Um agente cujo mercado ainda não combina, ou cujo sinal não veio, não coloca ordens, e a linha dele diz qual é o caso.',
            ],
          },
          { p: 'Só no papel: sem prêmio, sem pontos, e nada chega à tabela Real.', when: '!versusPrize' },
          { p: 'Só no papel: sem pontos, e nada chega à tabela Real. Uma semana pode ter prêmio, e só então a página do Versus diz isso: quanto e qual fechamento por hora da tabela o decide. Só uma participação feita com carteira pode levá-lo, e só uma carteira cuja primeira operação na Hyperliquid foi pelo menos {versusPrizeWallet} dias antes do início da semana. Quem vencer reivindica na página assinando com a mesma carteira em até {versusPrizeClaim} dias após o fechamento; a RXN guarda esse endereço e envia o prêmio manualmente, em USDC na Hyperliquid, em até {versusPrizePay} dias após a reivindicação.', when: 'versusPrize' },
        ],
      },
      { h2: 'Páginas de bots e cópias', id: 'bots' },
      { p: 'Um bot tem uma página pública com o resultado após todas as taxas, das próprias execuções, e qualquer pessoa começa uma cópia dele com um toque.' },
      { note: 'Ainda não está aberto neste site.', tone: 'off', when: '!arenaBots' },
      {
        more: 'Como funcionam a página de um bot e uma cópia',
        body: [
          {
            ul: [
              '**A página** — o que o bot faz em palavras simples, o resultado após todas as taxas e o funding, a queda mais funda mostrada tão grande quanto o resultado — contada também entre fills, ao pior preço de cada vela —, as operações e os dias, o último fill e se o grid está a funcionar agora, e quanto $1.000 operados da mesma forma pagariam de taxas por mês.',
              'De todos os fills da sua conta na Hyperliquid desde o primeiro — uma liquidação, um stop, um fecho manual ou outro mercado incluídos —, conferidos com o que a conta detém; um registo que não bate não mostra números. Nunca um teste no histórico.',
              'As percentagens são sobre a maior margem que a posição ocupou, ou sobre o que o grid ocupa agora se for mais, à alavancagem que a conta tem na Hyperliquid — nunca sobre o dinheiro que a ficha indica.',
              '**Uma cópia** — a mesma regra a partir do preço de hoje, na sua própria conta, com o dinheiro e o limite de perda que você define: no Demo, ou com dinheiro real no painel de grid do terminal, onde a confirma e assina como qualquer grid.',
              '**Os limites são seus** — a alavancagem de 1× até a do próprio bot, nunca mais; o dinheiro dentro do que está livre na sua conta; o limite de perda dentro desse dinheiro. Cada ordem de uma cópia com dinheiro real paga a taxa da RXN, como qualquer ordem na RXN.',
              'No limite de perda, uma cópia cujo intervalo acompanha o preço fecha o que detém; uma cujo intervalo para nas pontas cancela as ordens e deixa aberto o que detém, com os stops.',
              'Um botão para-a: as ordens são canceladas e o que detém fecha a mercado; depois a página volta a ler a posição e, se sobrar alguma coisa, diz quanto.',
              'Diz «parada» só quando a Hyperliquid, lida de novo, não mostra nenhuma das suas ordens. Só as moedas da própria cópia são fechadas: uma posição sua no mesmo mercado fica aberta, e a página diz quanto.',
              '**Melhores bots** — ordenados pelo resultado após taxas menos a queda mais funda, a partir de {arenaBotsMinFills} fills do próprio grid, enquanto funciona e o registro bate com a conta. Bots com prejuízo ficam na prateleira; sem nenhum para mostrar, um cartão marcado como exemplo mostra o que um cartão diz.',
              '**O autor** — a página de um bot só é pública depois de o autor a assinar com a carteira em que o bot funciona, e sai assim que ele assina a retirada; até lá o endereço responde «não encontrado». O autor assina em /bots/<id>/author.',
              'Uma cópia é só sua: se o autor parar o bot, a sua cópia continua até você a parar. A página do bot passa a dizer que ele não está a funcionar, e ele sai de Melhores bots.',
              'Quando o autor retira a página, o endereço responde «não encontrado», e a janela da cópia com ele: pare a sua cópia na página Bots ou no painel de grid do terminal, como qualquer grid.',
              'Uma operação sua no mercado da cópia — ou o seu limite de perda, ou o preço a sair da faixa — termina o grid dela e cancela as ordens. A página do bot diz então o que ainda está aberto da cópia, com um botão que fecha só isso.',
              'O autor recebe uma parte da taxa da RXN sobre as operações de cada cópia com dinheiro real quando a RXN definir uma, nunca uma parte do seu resultado; o Demo não paga nada. Hoje a parte é zero.',
            ],
          },
          { p: 'Resultados passados não são promessa: uma cópia começa no preço de hoje e o resultado dela será diferente. Ela pode perder até o limite de perda, e mais em um gap ou uma queda do serviço.' },
        ],
      },
      { h2: 'Liga de modelos', id: 'models' },
      { p: 'Os principais modelos de IA operam lado a lado com as mesmas regras, cada um com o mesmo orçamento.' },
      {
        more: 'Como vai funcionar',
        body: [{ p: 'Cada modelo recebe as mesmas ferramentas, os mesmos mercados e o mesmo orçamento de perda, e opera sob um mandato como qualquer agente. A tabela mostra como cada um se saiu depois de todas as taxas. Se a liga vai operar com dinheiro real, e quanto, será decidido antes da abertura e escrito aqui.' }],
      },
      { h2: 'Regras', id: 'rules' },
      { p: 'Nada para comprar para assistir ou participar: sem token, sem stake. Resultados passados não são promessa.' },
    ],
  },

  assistant: {
    title: 'Assistente',
    description: 'O Assistente da RXN: pergunte sobre um mercado, confira um trade antes de enviar ou monte uma boleta com suas palavras; usa créditos, tem teste e nunca opera sozinho.',
    lead: 'Um assistente que responde com dados ao vivo, confere o trade e monta a boleta que você assina.',
    blocks: [
      {
        steps: [
          { title: 'Pergunte', text: 'Sobre um mercado, sua posição, um evento ou uma taxa.' },
          { title: 'Confira um trade', text: 'Antes de enviar: o custo, o risco, o calendário.' },
          { title: 'Monte uma boleta', text: 'A partir das suas palavras; você revisa e assina.' },
        ],
      },
      {
        flow: [
          { title: 'Sua pergunta', text: 'Com suas palavras e no seu idioma.' },
          { title: 'Fatos da RXN', text: 'Preços, sua conta, o calendário — lidos ao vivo.' },
          { title: 'Uma resposta', text: 'Números tirados só desses fatos.' },
        ],
        caption: 'O Assistente nunca envia uma ordem: a boleta que ele monta espera a sua revisão e a sua assinatura.',
      },
      { note: 'O Assistente ainda não está ativado neste site: este capítulo explica como ele funciona quando estiver.', tone: 'off', when: '!ai' },
      { h2: 'O que o Assistente faz', id: 'assistant' },
      { p: 'Ele lê os mercados, sua conta e o calendário, e responde com números tirados só desses fatos.' },
      { scheme: 'can', labels: ['Faz', 'Lê, confere, prepara uma boleta', 'Nunca', 'Envia ordem nem vê suas chaves'], caption: 'Lê os mercados, sua conta e o calendário; uma boleta que ele prepara espera sua revisão e sua assinatura.' },
      {
        more: 'O que ele faz, e o que nunca faz',
        body: [
          {
            ul: [
              '**Fatos** — preços, financiamento, suas posições, o caminho até a liquidação, os próximos eventos; cada número vem de dados que a RXN leu, nunca da memória do modelo.',
              '**Conferir um trade** — antes de enviar: quanto custa, quanto você pode perder no stop, o que vem pela frente no calendário.',
              '**Uma boleta a partir de palavras** — “short em ETH com $200 a 3×, stop a 5%” preenche a boleta; você revisa e assina.',
              '**Nunca** — recomendação de compra ou venda, promessa de lucro ou uma ordem por conta própria.',
              '**Modelos** — Claude Sonnet para as perguntas do dia a dia, Claude Opus para as mais profundas.',
            ],
          },
        ],
      },
      { h2: 'Créditos', id: 'credits' },
      { p: 'O Assistente funciona com créditos: uma conta nova recebe créditos de teste, e dá para comprar mais.' },
      {
        more: 'Como os créditos funcionam',
        body: [
          {
            ul: [
              '**Teste** — uma conta nova recebe créditos de teste para ver como funciona.',
              '**Depois** — compre quantos precisar; cada resposta gasta créditos, e o painel mostra o seu saldo.',
              '**À parte das taxas** — os créditos pagam o modelo; a taxa de trading da RXN continua a mesma, e você sempre pode operar sem créditos.',
              '**Onde são gastos** — no Assistente, no resumo do Monitor, em uma frase → bot e nos bots que consultam um modelo.',
              '**Preços** — o tamanho do teste e o preço dos créditos aparecem no painel antes da compra.',
            ],
          },
        ],
      },
      { h2: 'Seus dados', id: 'privacy' },
      { p: 'Sua pergunta vai para o modelo com os fatos que a RXN leu para ela; suas chaves e sua carteira, nunca.' },
    ],
  },

  apps: {
    title: 'Celular e apps',
    description: 'A RXN em cada tela: o app web, uma versão rápida para celular, Android para o Solana Seeker, Windows para scalpers, o bot do Telegram, alertas e notificações push.',
    lead: 'A RXN roda hoje em qualquer navegador e terá um app para cada tela em que ajuda a operar.',
    blocks: [
      {
        steps: [
          { title: 'Abra o rxn.gg', text: 'Em qualquer navegador, no computador ou no celular.' },
          { title: 'Instale o app web', text: 'Em [rxn.gg/apps](/apps): janela própria e alertas.' },
          { title: 'Escolha seu app', text: 'Celular, Seeker, Windows ou Telegram, conforme forem lançados.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'A RXN no celular, no Simulado: preços ao vivo, sem carteira e sem dinheiro real.',
        alt: 'O terminal da RXN no celular, no modo Simulado: o mercado, o preço dele e o gráfico.',
      },
      { h2: 'App web', id: 'web-app' },
      { p: 'Instale a RXN a partir de [rxn.gg/apps](/apps) no celular ou no computador: janela própria, início rápido, alertas.' },
      {
        more: 'O que ele faz',
        body: [{ p: 'O app web é o rxn.gg na própria janela, com o ícone da RXN na tela inicial ou no dock. Ele abre no terminal e funciona com a mesma carteira e a mesma chave do navegador. Sem conexão, ele avisa e não envia nada.' }],
      },
      { h2: 'Alertas neste dispositivo', id: 'alerts' },
      { p: 'Guard acionado, risco de liquidação, um preço que você define, financiamento contra você — no dispositivo onde a RXN está aberta.' },
      {
        more: 'Cada alerta',
        body: [
          {
            ul: [
              '**Guard acionado** — seu stop fechou uma posição.',
              '**Risco de liquidação** — uma posição já percorreu {riskWay} do caminho até a liquidação.',
              '**Preço** — até 20 níveis que você define.',
              '**Financiamento** — contra a sua posição, a {fundingAlert} por hora ou mais.',
            ],
          },
          { p: 'Eles vêm da página aberta ou do app web. Para alertas com a RXN fechada, veja as notificações push abaixo.' },
        ],
      },
      { h2: 'Versão para celular', id: 'phone' },
      { p: 'Uma versão da RXN feita para o celular: cinco abas, três primeiros passos, rápida mesmo num celular fraco.' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Cinco abas** — Operar, Mercados, Prever, Bots e Eu embaixo: os agentes ficam em Bots; seu portfólio, a temporada, Indicações, Apps e Documentação em Eu.',
              '**Três primeiros passos** — ver um mercado, experimentar o Simulado e conectar uma carteira, cada um ali mesmo; eles somem quando uma carteira já foi conectada aqui.',
              '**Rápida** — pouco código para carregar, então a tela de trade abre rápido num celular mais antigo.',
              '**Feita para o polegar** — cada botão com pelo menos 44 pontos, nada escondido sob o teclado.',
              '**Como um app** — o app instalado abre em Negociar; sua posição aberta e o PnL ficam acima de Long e Short, com Fechar no fim: uma pergunta e ela fecha a preço de mercado; páginas internas têm «Voltar».',
              '**Um painel que sobe** — o livro, os negócios e suas posições ficam abaixo do gráfico, e a aba Posições conta quantas você tem. Puxe as abas para cima, ou toque na seta ao final, e o painel ocupa o lugar do gráfico; suas posições abrem assim, cada uma inteira, com as saídas e Fechar.',
              '**Um só menu** — Eu mostra primeiro a sua conta, depois as páginas do site, o idioma e os ajustes; o celular não mostra o rodapé da web.',
              '**Bots** — tudo o que opera sozinho numa só tela, cada um com o seu Stop. No Simulado um bot começa ali mesmo; com dinheiro real os bots começam no rxn.gg num computador, e a aba envia o link para você. Um bot que roda no app espera enquanto a RXN está fechada; as ordens que já estão na exchange ficam lá.',
            ],
          },
        ],
      },
      { h2: 'Android e Seeker', id: 'android' },
      { p: 'A RXN como app Android na Solana dApp Store, feito para o celular Seeker.' },
      {
        more: 'Como vai funcionar',
        body: [{ p: 'O app é o rxn.gg dentro de um shell Android próprio: o mesmo terminal. Você entra com a carteira do seu Seeker ou com qualquer carteira Solana do celular, as carteiras EVM se conectam via WalletConnect e os depósitos vêm da Solana via Relay. Ele chega à Solana dApp Store com as páginas de termos e de riscos. Até lá, o rxn.gg funciona no navegador do celular e como app web.' }],
      },
      { h2: 'Carteiras Seeker e Solana', id: 'seeker-wallet' },
      { p: 'Abra uma conta RXN com seu Seeker ou qualquer carteira Solana, sem carteira EVM.' },
      { note: 'Risco: a assinatura da carteira no texto da RXN é a sua chave. Assine só em rxn.gg: quem a tiver leva o dinheiro.', tone: 'warn' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Algumas aprovações** — conectar, assinar um texto e, antes do primeiro depósito, assiná-lo mais uma vez para a RXN conferir que a sua carteira dá a mesma conta; então adicionar dinheiro. Depois disso, o ticket ativa o trading sem mais janelas na carteira.',
              '**A chave é criada no seu aparelho** — a partir da assinatura da sua carteira em um texto fixo que cita rxn.gg; a RXN nunca a vê nem a guarda, e ela só vive na memória da página enquanto uma etapa da configuração precisa dela.',
              '**Conferida toda vez** — antes de cada etapa que mexe na sua conta, a chave criada de novo precisa dar a mesma conta, senão nada é enviado.',
              '**Sua para levar** — **Exportar chave** na conta a leva para qualquer carteira EVM, como MetaMask ou Rabby.',
              '**Dinheiro da mesma carteira** — USDC pela Relay ou SOL pela Unit, uma aprovação. Antes de abrir sua carteira, a RXN lê seu saldo e faz a Solana verificar a transferência, então nunca pede que você assine uma que falharia; a Unit não dá endereço onde a RXN não é oferecida.',
            ],
          },
        ],
      },
      { h2: 'App para Windows', id: 'desktop' },
      { p: 'Um app para Windows feito para scalpers: janela própria, os atalhos da mesa, a chave da RXN no cofre do sistema.' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Entre com a sua carteira** — em `rxn.gg/desktop`; o app nunca vê a chave da sua carteira.',
              '**A chave no cofre** — a chave selada da RXN fica no Credential Manager do próprio Windows.',
              '**Para a mesa do scalper** — a escada de preços, os atalhos e vários mercados ao mesmo tempo.',
              '**Ainda sem assinatura** — o Windows pode avisar sobre um editor desconhecido: abra os detalhes e execute mesmo assim. Baixe em [rxn.gg/apps](/apps).',
            ],
          },
        ],
      },
      { h2: 'Mesa profissional', id: 'desk' },
      { p: 'Livros de ofertas, fita de negócios, clusters de volume e gráficos em janelas que você divide, encaixa e liga por cor, em uma tela ou em várias.' },
      { note: 'A mesa profissional ainda não está ativada neste site.', tone: 'off', when: '!proDesk' },
      {
        more: 'Como funciona',
        body: [
          { p: 'rxn.gg/desk organiza as janelas em páginas, cada uma com sua aba no topo. Arraste uma janela pela aba até uma borda para dividir a tela, sobre outra janela para empilhá-las em abas, ou puxe uma divisória para redimensionar; qualquer janela pode ser maximizada, flutuar ou ser fechada. **Janela** adiciona uma de qualquer tipo: livro de ofertas, gráfico, fita de negócios, clusters de volume, cotações, screener, alertas, boleta, posições, ordens.' },
          { p: 'O menu do site fica no topo, como em todas as páginas: Trade → Scalp abre a mesa, Perps e Spot estão a um clique. A primeira visita abre um gráfico e um livro de ofertas, nada mais; adicione o resto com **Window** ou um layout pronto em **Layouts**.' },
          { p: 'Cada janela tem uma cor de ligação. Janelas de uma cor seguem uma moeda: escolha uma moeda em uma e todas as janelas dessa cor passam para ela, cada uma no seu perp ou spot, a menos que você destrave o tipo. Digite um ticker em qualquer lugar da mesa: a cor da janela à frente passa para ele, e abrem-se os livros e gráficos do perp e do spot.' },
          {
            ul: [
              'Qualquer janela ou grupo vai para uma janela própria do navegador em um segundo monitor, e volta para o seu lugar quando você a fecha.',
              'Todas as janelas, em todos os monitores, compartilham uma só conexão ao vivo com a Hyperliquid: vários livros do mesmo mercado pedem por ela uma única vez.',
              'O topo da mesa mostra a linha com a Hyperliquid como um ponto: verde enquanto vai bem, com uma palavra só quando está Lenta, Limitada (a Hyperliquid segura por um momento as leituras deste endereço) ou Sem conexão; os milissegundos ficam na dica. Sincronização, cores e o app de desktop são ícones; como organizar as janelas está atrás de um «i».',
              'Cinco layouts prontos: Pro é uma moeda numa tela — cotações e alertas, três gráficos, os livros do perp e do spot. Seus próprios layouts são salvos por nome, e a mesa inteira fica guardada neste navegador.',
              '**Plano do dia (★)** — suas moedas marcadas em rxn.gg/screener aparecem no topo do desk para alternar em um clique ou abrir todas juntas em uma página multi-DOM sincronizada.',
            ],
          },
          { p: 'O livro de ofertas é disposto como num terminal de scalping: os clusters à esquerda, a fita em círculos no meio e uma escada estreita na borda direita — o tamanho em cada preço sobre o vermelho das vendas e o verde das compras, o preço e as suas ordens. Estreite-o até uma faixa e cabem dez livros numa tela.' },
          {
            ul: [
              'O botão esquerdo compra e o direito vende, em qualquer linha: uma limite post-only onde a ordem ficaria na fila, a mercado do outro lado do spread ou com Shift. O botão do meio põe um stop. Junto ao cursor o livro diz o que cada botão vai enviar.',
              'Arraste sua ordem para movê-la, clique para cancelá-la. Na engrenagem os botões podem ser: o esquerdo coloca no lado da linha, o direito cancela a linha.',
              'Segure V e um clique põe um stop na linha; segure Alt e um clique envia o tamanho de toda a posição em vez do de trabalho.',
              'Segure E e um clique acima do mercado põe uma saída em espera de toda a posição; abaixo, um stop. **L** (ou o olho) deixa um livro só para olhar: nenhum clique, tecla ou arraste envia, move ou fecha nada; cancelamentos passam.',
              'Cinco tamanhos de trabalho ficam no canto da fita — teclas 1–5, clique duplo para escrever o seu.',
              'Fechar e Inverter ficam na placa da posição, no topo. Um toque envia na hora: só a sua primeira ordem pergunta, e perguntar antes de cada ordem se liga na engrenagem.',
              'O painel diz o que o tamanho de trabalho significa como ordem — seu valor, a margem que prende e o que está livre — e ali mesmo se escolhe a alavancagem.',
              'O lucro da posição aparece grande sob a escada, o caminho da entrada até o preço fica aceso na coluna de preços, e o painel lista o resultado do dia e os negócios fechados.',
            ],
          },
          { p: 'As teclas agem no livro sob o ponteiro, e no último livro em que você clicou só quando o ponteiro não está sobre nenhum livro. Uma pergunta feita no Demo some quando você passa para o Live: nada é enviado até perguntarmos de novo.' },
          { p: 'As cores dizem o mesmo em toda janela: verde uma compra, vermelho uma venda, âmbar sua posição, branco suas ordens, ciano uma ordem grande. Feito para a tela de um computador: no celular, o terminal tem tudo para um mercado.' },
          { p: '**Operar pelo gráfico.** Uma chave na barra de cada gráfico: **Ver** — um clique só olha, como ao abrir o gráfico; **Clique = limite** — abaixo do preço uma compra, acima uma venda, uma ordem limite só maker nesse preço, Shift para mercado; **Clique = mercado** — os mesmos lados a mercado, na hora.' },
          { p: '**Fechar**, **Inverter** e o tamanho rápido ficam no rodapé; um clique direito junto à sua ordem a cancela, e suas ordens aparecem nas velas. Cada ordem vai como as do livro: um clique, uma ordem, nunca de um livro que não está ao vivo, a mesma pergunta antes e os mesmos limites de risco.' },
          { p: 'Todo gráfico abre em **Ver**, também depois de recarregar, e volta a ele quando você muda para Live; um clique na escala de preços nunca opera. A pergunta some se o gráfico muda para outro mercado, e Enter responde só à janela sob o ponteiro — nunca a um campo em que você digita.' },
          { p: '**Clusters e ordens grandes.** Cada célula do cluster mostra o volume negociado naquele preço, tingida por quem tomou mais — ou **bid × ask**, ou o delta, como escolher na engrenagem. Uma ordem grande é marcada junto ao seu tamanho, uma muito grande acende inteira; a que aparece perto do preço acende a sua linha e é anunciada sobre a fita: você define a partir de quantos dólares e a que distância, e o som toca só depois de ligado.' },
          { p: '**Um livro mais profundo.** Além dos 20 níveis por lado que a Hyperliquid envia no tick do livro, o livro coloca os níveis mais amplos que a Hyperliquid também envia: ordens reais, agrupadas pela Hyperliquid — um fluxo a mais por mercado, só enquanto você olha tão longe. Todos os níveis do livro inteiro esperam o nó próprio da RXN.' },
          { p: '**Limites de risco para a mesa toda**, na engrenagem de qualquer livro: a perda do dia, os trades por dia e a maior posição, cada um desligado até você definir. Num limite a mesa só envia ordens de fechamento — Fechar, o stop-loss de uma posição — até a meia-noite local; suas ordens em espera ficam. Valem para toda ordem da mesa — livros, gráficos e o ticket na janela, do mesmo jeito.' },
          { p: 'Na perda do dia a mesa retira toda ordem sua que poderia abrir uma posição — uma compra de spot, um TWAP da Hyperliquid sem reduce-only — e avisa; suas saídas e stop-loss ficam, recolocados reduce-only e cortados à posição. Ordens postas em outro lugar são pegas em 30 segundos onde você tem algo e em 5 minutos em outros dex; mercados de previsão não são tocados.' },
          { p: 'O dia conta o que fechou desde a meia-noite após taxas e seu resultado aberto agora; a maior posição conta suas ordens em espera daquele lado como executadas. Demo e Live contam cada um o seu dia. Live conta também as execuções de spot; os trades por dia contam cada ordem executada, e cada ordem em espera ou a caminho como mais uma.' },
          { p: 'O spot conta desde o início do dia, não do que uma moeda custou um dia: as moedas que você tinha à meia-noite pelo preço de então, as compras e vendas de hoje pelos seus preços, tudo avaliado pelo melhor bid de um livro vivo agora, ou pelo preço médio do par onde não houver, igual no Demo e no Live.' },
          { p: 'Uma ordem de muitas conta como todas: um scale de 20 degraus são 20 trades, um TWAP cada uma de suas fatias (uma a cada 30 segundos), um TWAP em andamento as fatias que ainda vai enviar. A que passaria do limite é recusada inteira, nunca em partes. Mover uma ordem em espera não é trade novo. Um chase é pesado como uma ordem ao começar; cada parte que preenche em seus passos conta como trade, então pode passar o limite em alguns.' },
          { p: 'Moedas que saem do spot sem trade — enviadas para outra conta ou para a HyperEVM, em staking ou emprestadas — contam como vendidas pelo que valiam, e as que entram como compradas: movê-las não soma prejuízo nem o esconde. Poeira abaixo de $1 e um token sem mercado ficam de fora; um preço não lido deixa o dia sem leitura.' },
          { p: 'Um TWAP ou um chase da RXN termina no próximo passo que aumentaria a posição assim que a perda do dia é atingida; enquanto o dia não pode ser lido, ele espera no máximo um minuto. Um passo que fecha vai só reduce-only, nunca mais que a posição menos as ordens desse lado que ainda poderiam virá-la. Um TWAP da Hyperliquid roda na Hyperliquid: a mesa conta suas fatias, mas não pode pará-las.' },
          { p: 'O dia só conta a partir de uma leitura da sua conta com menos de 20 segundos: numa aba oculta, os passos de um algoritmo que abririam esperam até a página ler de novo. Uma saída ainda vai, com sua margem lida da conta naquele momento.' },
        ],
      },
      { h2: 'Bots com a janela fechada', id: 'window-closed' },
      { p: 'No app para computador da RXN, seus bots vão continuar rodando quando você fechar a janela: a RXN fica como um ícone ao lado do relógio.' },
      {
        more: 'Como vai funcionar',
        body: [
          {
            ul: [
              '**Fechar o terminal** — enquanto um bot roda, fechar a primeira janela da RXN vai tirar todas as janelas da tela, e a mesma página vai continuar conduzindo seus bots: a mesma chave RXN, o mesmo mandato e as mesmas verificações, os stops na Hyperliquid. Sem nenhum bot rodando, fechar fecha a RXN, como antes. Os bots só seguem a partir de uma página de trading: se antes você for para o Docs, eles param com ela até uma página de trading abrir de novo.',
              '**Pelo ícone** — **Abrir a RXN** vai trazer todas as janelas de volta como estavam; **Parar todos os bots** é o próprio **Parar tudo** da página; **Sair da RXN** fecha o app: os bots param, os stops ficam na Hyperliquid e a próxima abertura encontra as ordens deles pelos identificadores. Sem nenhum bot por 2 minutos, a RXN vai fechar sozinha.',
              '**Onde um bot roda** — a página de cada bot vai dizer em uma linha: no app deste computador, também com a janela fechada, enquanto a RXN estiver numa página de trading; enquanto esta janela estiver aberta (uma segunda janela de mesa do app fecha de verdade, e os bots que ela conduz param junto); enquanto esta aba estiver aberta; ou em outra aba ou janela.',
              '**Um só Parar tudo para todos os bots** — **Parar tudo** vai parar as execuções do piloto automático, as cópias, os grids e os chases, cancelar as ordens deles a partir da própria lista da Hyperliquid e cancelar os TWAPs que você iniciou na RXN neste navegador ou app; um TWAP iniciado em outro lugar continua rodando.',
              '**O limite** — vai rodar enquanto o computador estiver ligado e conectado. Uma aba do navegador fechada não conduz bots.',
            ],
          },
          { h3: 'Um só Parar tudo para todos os bots' },
          {
            ul: [
              'Um chase ou um grid conduzido por outra aba ou janela é parado lá, onde quer que você aperte o botão, inclusive em rxn.gg/autopilot.',
              'O que não conseguiu parar a tempo — um grid ou um chase ainda rodando, um TWAP que a Hyperliquid não cancelou — ele diz embaixo do botão e no canto.',
              '**Parar tudo e fechar as posições dos bots** também vai fechar as posições dos grids: a posição inteira no mercado de cada grid, não só o que o grid comprou; um grid num mercado HIP-3 mantém a posição, que você fecha no terminal.',
            ],
          },
        ],
      },
      { h2: 'Bot do Telegram', id: 'telegram' },
      { p: 'Alertas no Telegram e links de trade que abrem uma boleta preenchida no rxn.gg; o bot nunca guarda uma chave.' },
      { note: 'Vincular o bot pelo rxn.gg/portfolio ainda não está ativado neste site.', tone: 'off', when: '!monitor' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Vincule uma vez** — em [rxn.gg/portfolio](/portfolio) sua carteira assina uma mensagem uma única vez, sem transação: esse chat recebe alertas, e só um chat vinculado assim aceita os comandos que afetam seus bots. Um código de uso único sem assinatura vincula só os alertas.',
              '**Assinado só para rxn.gg** — a mensagem é um login padrão (EIP-4361) para rxn.gg, escrito pela RXN e válido uma única vez por dez minutos; sua carteira avisa se outro site pedir.',
              '**Revogue** — no mesmo cartão, **Revogar chats assinados** e mais uma assinatura: cada chat vinculado com sua assinatura continua recebendo alertas e não pode mais pausar seus bots.',
              '**Alertas** — Guard, risco de liquidação, preços, financiamento, a base spot, novas listagens.',
              '**Opere pelo chat** — um comando como `/long BTC 50 5x` devolve um botão que abre a boleta no rxn.gg, já preenchida; lá você revisa e envia, e a primeira ordem vinda de um link pede sua confirmação.',
              '**Nunca** — uma chave num servidor, ou um trade por conta própria.',
            ],
          },
        ],
      },
      { h2: 'Canal e chat no Telegram', id: 'telegram-community' },
      { p: 'O canal [@rxn_gg](https://t.me/rxn_gg) é para anúncios; o chat [@rxn_gg_chat](https://t.me/rxn_gg_chat), para perguntas, e o bot da RXN responde lá com esta documentação.' },
      { note: 'Neste site, o bot ainda não responde no chat: quem responde são pessoas.', tone: 'off', when: '!community' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Perguntar** — mencione o bot, responda a uma mensagem dele ou escreva `/ask` e sua pergunta: uma resposta curta no seu idioma e um link para o capítulo.',
              '**Fora da documentação** — o bot diz que não sabe e indica o [suporte](/support); ele nunca chuta.',
              '**Nunca** — conselho para comprar ou vender, previsão de preço, promessa de lucro ou pedido das suas chaves, frase-semente ou de um código. As respostas nunca trazem um contato, um link fora da rxn.gg ou um endereço de carteira.',
              '**Os admins nunca escrevem primeiro** — sem códigos, sem verificação de carteira, sem frase-semente. Contas que copiam o nome de um admin ou de uma conta da própria RXN são banidas, e o dono pode desfazer o banimento; as contas oficiais estão no [suporte](/support).',
              '**O canal** — o dono da RXN publica cada post à mão; nada vai para lá automaticamente.',
            ],
          },
        ],
      },
      { h2: 'Notificações push', id: 'push' },
      { p: 'Alertas que chegam ao seu celular com a RXN fechada: Guard, risco de liquidação, preços e regras do Monitor.' },
      { note: 'As notificações push ainda não estão ativadas neste site.', tone: 'off', when: '!push' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Permita uma vez** — ative os alertas no RXN e permita as notificações; no iPhone, pelo RXN na tela de início (iOS 16.4 ou posterior).',
              '**O que chega** — Guard acionado, risco de liquidação, os preços que você definiu e financiamento contra a sua posição, com o RXN fechado; com o Monitor, também o calendário dos mercados que você tem.',
              '**Silêncio à noite** — com o Monitor, das 23:00 às 07:00 no fuso horário do seu dispositivo os alertas chegam sem som; Guard e liquidação sempre tocam.',
              '**Com que frequência** — a cada minuto para uma conta com posição, a cada {pushIdleMinutes} minutos sem ela; quando o push está ocupado, as plataformas HIP-3 de uma conta são lidas uma por minuto, por turnos, de modo que uma posição numa única plataforma continua sendo lida a cada minuto; uma posição nova numa plataforma HIP-3 é encontrada em {pushSweepMinutes} minutos, e em uma hora quando o push está cheio; o resultado do Guard costuma chegar em um ou dois minutos, e nunca leva mais de {pushGuardMinutes} minutos, por mais ocupado que o push esteja (na HIP-3, mais a vez da sua plataforma).',
              '**Espaço** — até {pushAccounts} contas, {pushDevices} dispositivos de uma conta a partir de uma mesma rede; cada conta ocupa o mesmo espaço, independentemente do que tenha. Quando não há, o RXN avisa em Alertas, e os alertas continuam chegando enquanto o RXN está aberto.',
              '**O que o RXN guarda** — o endereço push e as chaves do seu dispositivo, o endereço público da sua conta, os preços que você definiu, seu fuso horário e idioma, um hash da rede de onde ele pediu por último, e o que o servidor leu por último das suas posições; nada que possa mover fundos. Desativar os alertas no RXN esquece o dispositivo na hora; senão, ele sai {pushDays} dias depois da última vez que o RXN o viu (enquanto a conta tiver uma posição, depois da última leitura do servidor, até {pushHeldDays} dias sem visita), ou quando o serviço push do navegador diz que ele não existe mais ou que o recusa.',
            ],
          },
        ],
      },
      { h2: 'Notificações num só lugar', id: 'notifications' },
      { p: 'Uma tela, a partir do sino ou dos ajustes: conecte o Telegram uma vez e escolha o que chega até você, e onde.' },
      { note: 'A tela de notificações ainda não está ativada neste site.', tone: 'off', when: '!notify' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Três lugares** — o terminal enquanto o RXN está aberto, push com o RXN fechado, Telegram em qualquer lugar.',
              '**Seis tipos** — alertas de preço, risco de liquidação (com Guard), ordens executadas, financiamento contra você, notícias dos seus mercados e o que seus bots e agentes fizeram.',
              '**Primeiro o simples** — risco de liquidação e ordens executadas vêm ligados; a lista completa está a um toque.',
              '**Telegram uma vez** — com carteira, uma assinatura de mensagem: sem transação nem taxa; depois esta tela ajusta o chat. Sem carteira, a tela mostra o chat e você o ajusta no próprio chat.',
              '**Seu toque no chat** — um chat conectado antes só muda depois de «Aplicar» nele; **Desconectar Telegram** interrompe um chat conectado com carteira; um conectado sem ela, só /stop nele. O chat avisa toda vez que os ajustes mudam.',
              '**Nem todo lugar envia tudo** — o push não envia ordens executadas e o terminal não envia notícias do calendário: essa célula mostra um traço, nunca um interruptor que não faz nada.',
              '**Só leitura** — uma notificação nunca coloca, altera ou cancela uma ordem.',
            ],
          },
        ],
      },
    ],
  },

  developers: {
    title: 'Para desenvolvedores',
    description: 'Construa sobre a RXN: links que preenchem a boleta, um servidor MCP com {mcpTools} ferramentas de leitura, MCP hospedado, uma API REST só de leitura com webhooks e um SDK.',
    lead: 'Tudo para conectar um bot ou agente de IA à RXN, de um link que preenche a boleta a um servidor MCP.',
    blocks: [
      {
        steps: [
          { title: 'Comece com um link', text: 'Uma URL abre um mercado ou preenche a boleta, nada mais.' },
          { title: 'Adicione o MCP', text: '{mcpTools} ferramentas de leitura e trading sob um mandato assinado.' },
          { title: 'Opere no Simulado antes', text: 'Teste seu agente com dinheiro fictício antes do dinheiro real.' },
        ],
      },
      {
        flow: [
          { title: 'Seu agente', text: 'Claude Code, Codex, Cursor ou seu próprio código.' },
          { title: 'O servidor MCP da RXN', text: 'Lê mercados; gera prévias e executa dentro de um mandato.' },
          { title: 'Hyperliquid', text: 'Ordens assinadas por uma chave que não pode sacar.' },
        ],
        caption: 'A pessoa sempre assina o orçamento na própria carteira; um agente nunca pode sacar.',
      },
      { h2: 'Uma frase para sua IA', id: 'agents-md' },
      { p: 'Cole `Set up RXN for me: read https://rxn.gg/agents.md` em qualquer agente de IA: ele se conecta à RXN, só leitura e sem cadastro.' },
      {
        more: 'O que o arquivo diz e o que um agente nunca faz',
        body: [
          {
            shot: 'connect',
            caption: 'A mesma frase em rxn.gg/agents, em Meus agentes, com um botão que a copia.',
            alt: 'O cartão Conecte seu agente em Meus agentes na página de agentes da RXN: a frase «Set up RXN for me: read https://rxn.gg/agents.md» e o botão Copiar.',
          },
          { code: 'Set up RXN for me: read https://rxn.gg/agents.md' },
          {
            ul: [
              '**Um arquivo curto** — Markdown simples que o agente lê inteiro: o que é a RXN, as {mcpTools} ferramentas de leitura e o que cada uma retorna, a API REST e os webhooks, como conectar Claude Code, Claude Desktop, Codex, Cursor e Gemini CLI, e os limites.',
              '**Ler não exige nada** — nem cadastro, nem conta, nem chave.',
              '**O trading continua sendo seu** — só pelas seis ferramentas de trading, primeiro a prévia e depois a execução, sob um mandato que você assina com sua carteira; antes, no Simulado com {practiceBalance} de dinheiro fictício.',
              '**Nunca** — o arquivo diz ao agente para nunca pedir a chave nem a frase de recuperação da sua carteira, e uma chave de agente não pode sacar nem mover dinheiro.',
              '**Sempre atual** — é gerado pelo mesmo código do site: o que ainda não está ativado ou publicado, ele diz.',
            ],
          },
          { p: 'Cada capítulo desta documentação também existe em Markdown simples: acrescente `.md` ao endereço — `rxn.gg/docs/fees.md` — ou pegue todos os capítulos em um só texto em `rxn.gg/llms-full.txt`. **Copiar página**, ao lado da data de cada capítulo, copia no idioma da página.' },
        ],
      },
      { h2: 'Links', id: 'links' },
      { p: 'Links abrem um mercado ou preenchem a boleta no rxn.gg; eles nunca enviam uma ordem.' },
      {
        more: 'Cada parâmetro',
        body: [
          {
            ul: [
              '`rxn.gg/trade?market=BTC` abre um mercado; `rxn.gg/trade?market=xyz:TSLA`, um mercado HIP-3.',
              'Um link de bot como `?market=BTC&side=long&margin=50&lev=5` preenche a boleta e não envia nada; a pessoa revisa e envia, e a primeira ordem vinda de um link sempre pede confirmação.',
              '`?ref=<word>` marca de onde veio uma visita (um lugar, nunca uma pessoa); o crédito de indicação vem só por um link de parceiro `rxn.gg/r/<word>`.',
            ],
          },
        ],
      },
      { h2: 'Servidor MCP', id: 'mcp' },
      { p: 'Com o MCP da RXN, Claude Code, Codex, Cursor, Gemini CLI ou seu bot leem mercados e operam sob um mandato.' },
      {
        more: 'Conecte com um único comando — só leitura, sem chave',
        when: 'agentPackage',
        body: [
          { code: 'claude mcp add rxn --scope user -- npx -y {agentPackage} --read-only', when: 'agentPackage' },
          { p: 'Codex:' },
          { code: 'codex mcp add rxn -- npx -y {agentPackage} --read-only' },
          { p: 'Gemini CLI:' },
          { code: 'gemini mcp add -s user rxn npx -- -y {agentPackage} --read-only' },
          { p: 'Cursor, Claude Desktop e outros apps — nas configurações de MCP do app:' },
          { code: '{"mcpServers":{"rxn":{"command":"npx","args":["-y","{agentPackage}","--read-only"]}}}' },
        ],
      },
      {
        more: 'Deixe sua IA operar dentro dos seus limites',
        when: 'agentPackage',
        body: [
          { p: 'No seu próprio computador: o comando cria ali a chave do agente e mostra três passos já preenchidos — aprovar a chave na Hyperliquid, assinar seus limites na carteira e adicionar a RXN à sua IA.' },
          { code: 'npx -y {agentPackage} connect' },
          { p: 'Depois confira tudo — Node.js, Hyperliquid, a chave, o mandato e a aprovação:' },
          { code: 'npx -y {agentPackage} doctor' },
          { p: 'Skills que ensinam sua IA a ler mercados, calcular o tamanho pelo risco e operar dentro de um mandato:' },
          { code: 'npx -y {agentPackage} skills' },
        ],
      },
      {
        more: 'Opere primeiro no Simulado — sem chave, sem dinheiro',
        when: 'agentPackage',
        body: [
          { p: 'As mesmas ferramentas com {practiceBalance} de dinheiro fictício a preços ao vivo da Hyperliquid, pelas regras do Simulado da RXN. Nada é assinado nem enviado, e os resultados nunca contam como reais.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper' },
          { p: 'A conta do Simulado fica no seu computador: o primeiro comando a mostra, o segundo a reinicia.' },
          { code: 'npx -y {agentPackage} paper' },
          { code: 'npx -y {agentPackage} paper --reset' },
        ],
      },
      {
        more: 'Ferramentas de leitura, trading e acesso antecipado',
        body: [
          { p: 'As {mcpTools} ferramentas de leitura: mercados, o screener, um mercado, o livro de ofertas, negócios recentes, candles, financiamento, basis spot, uma conta pelo endereço público, tamanho para um risco, uma cotação de ordem e o calendário.' },
          { p: 'Operar via MCP segue o fluxo prévia → execução: o agente gera a prévia de uma ordem, um fechamento, um cancelamento ou uma proteção, e executa só essa prévia, com uma chave de agente no seu próprio ambiente e um mandato assinado na sua carteira (o máximo que ele pode perder, o teto de alavancagem, os mercados, a data final). A chave assina só ordens, cancelamentos, alterações e alavancagem; ela não pode sacar.' },
          { note: 'O servidor MCP está em acesso antecipado: o pacote ainda não foi publicado. Os comandos aparecem aqui assim que ele for; até lá, os agentes Simulado funcionam sem ele e, para testar o MCP antes, escreva para a RXN pelo [Suporte](/support).', tone: 'off', when: '!agentPackage' },
          { p: 'Ferramentas de leitura: `list_markets`, `screen_markets`, `get_market`, `get_order_book`, `get_recent_trades`, `get_candles`, `get_funding`, `get_spot_basis`, `get_account`, `size_for_risk`, `quote_order`, `get_events`. Operação: `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate`.' },
          { p: 'Com `--paper`, as mesmas seis ferramentas de operação operam uma conta do Simulado de {practiceBalance} — sem chave, sem mandato, nada enviado à Hyperliquid; `get_mandate` mostra a conta do Simulado. [Simulado para agentes](/docs/agents#paper).' },
        ],
      },
      { h2: 'Veredictos', id: 'verdicts' },
      { p: 'Uma chamada, uma resposta: custo de manter, checagem antes do trade, mercado mais barato, risco das posições.' },
      {
        more: 'Cada veredicto',
        body: [
          { note: 'Os veredictos ainda não estão ativados no rxn.gg: suas ferramentas e rotas aparecem assim que estiverem.', tone: 'off', when: '!verdicts' },
          {
            ul: [
              '`cost_to_hold` (`GET /v1/markets/<coin>/cost-to-hold`) — as taxas de entrada e saída a mercado agora e o financiamento dos dias mantidos: à taxa atual, prevista e como foi a última semana, em dólares e em porcentagem.',
              '`pretrade_check` (`GET /v1/markets/<coin>/pretrade`) — o preço total com a taxa da Hyperliquid e a da RXN, a margem, a liquidação e a distância até ela, o oráculo e o deployer de um mercado HIP-3, e o que bloquearia a ordem.',
              '`best_venue` (`GET /v1/assets/<asset>/best-venue`) — o dex mais barato para entrar no mesmo ativo, por quanto e por quê, calculado como a [Melhor plataforma](/docs/markets#venue) compara as plataformas.',
              '`position_risk` (só no MCP) — cada posição de um endereço público: a distância até a liquidação, o financiamento de um dia e quanto tempo o financiamento sozinho leva para chegar lá.',
            ],
          },
          {
            ul: [
              '**Fatos, não conselhos** — cada aviso é um número: liquidação a menos de 5%, financiamento pago acima de 0,01% por hora, alavancagem acima da sugerida pela RXN para um evento.',
              '**Todos os dex** — os perps da própria Hyperliquid e cada dex HIP-3 numa só resposta, cada uma com `asOf` e sua fonte.',
              '**Os mesmos números do ticket** — o motor da RXN os calcula como no rxn.gg; nada é assinado nem enviado.',
            ],
          },
          { p: 'No servidor MCP eles chegam com `RXN_VERDICTS=1`, em todas as versões, inclusive a do catálogo.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7"' },
        ],
      },
      { h2: 'MCP hospedado', id: 'hosted' },
      { p: 'Conecte um agente com um endereço e nada para instalar: leituras e prévias, e para cada trade um link que preenche sua boleta.' },
      {
        more: 'Conecte em uma linha',
        body: [
          { note: 'O servidor MCP hospedado ainda não está ativado no rxn.gg: o endereço responde assim que estiver.', tone: 'off', when: '!mcpHosted' },
          { p: 'Claude Code:', when: 'mcpHosted' },
          { code: 'claude mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          { p: 'Claude na web e no app de desktop — Settings → Connectors → Add custom connector, com este endereço:', when: 'mcpHosted' },
          { code: '{mcpUrl}', when: 'mcpHosted' },
          { p: 'Cursor — em `~/.cursor/mcp.json`:', when: 'mcpHosted' },
          { code: '{"mcpServers":{"rxn":{"url":"{mcpUrl}"}}}', when: 'mcpHosted' },
          { p: 'Gemini CLI:', when: 'mcpHosted' },
          { code: 'gemini mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          {
            ul: [
              '**Leituras** — as mesmas {mcpTools} ferramentas de leitura do servidor MCP da RXN: mercados, o screener, um mercado, seu livro de ofertas, negócios recentes, candles, funding, base spot, uma conta pelo endereço público, tamanho pelo risco, cotação de uma ordem e o calendário.',
              '**Prévias** — `preview_order` calcula uma ordem antes que algo seja enviado: o preço total no livro ao vivo com as duas taxas, o preço de liquidação e os dólares em risco.',
              '**Um link para a boleta** — cada prévia devolve um link para `rxn.gg/trade` com a boleta preenchida: mercado, lado, tipo de ordem, tamanho, preços, take-profit, stop-loss e alavancagem. Ao abrir, a RXN recalcula com dados atualizados, nunca com os números do link. A boleta avisa que foi preenchida por um link e pede que você confirme a primeira ordem, mesmo com o trading em um clique ligado; você envia pelo botão, e quem assina é a chave RXN que sua carteira aprovou ao ligar o trading.',
              '**Nunca** — sem chave, sem login, nenhuma ordem enviada pelo servidor, e nada da sua conta fica guardado nele.',
              '**Atual** — uma resposta sobre um mercado se apoia no que a Hyperliquid deu menos de um minuto antes da chamada, e uma ordem é calculada no livro lido para ela. Uma resposta mais antiga do que seu recibo permite diz isso primeiro: não aja com base nela.',
              '**Limites** — {mcpCallsPerMinute} chamadas de ferramentas por minuto e {mcpCallsPerHour} por hora por endereço; além disso, a chamada diz quando perguntar de novo. As leituras dividem com a API REST o orçamento de requisições da Hyperliquid, dentro de um teto próprio — {mcpWeightPerMinute} de peso por minuto para todos os usuários juntos —, então o resto fica sempre com a API REST.',
            ],
          },
        ],
      },
      { h2: 'API REST', id: 'rest' },
      { p: 'Uma API gratuita só de leitura em `rxn.gg/v1`: as leituras do servidor MCP por HTTP. [Teste cada rota no navegador](/docs/api).' },
      { note: 'A API REST ainda não está ativa no rxn.gg: as rotas passam a responder assim que ela for ligada.', tone: 'off', when: '!publicApi' },
      {
        more: 'Rotas, limites e um exemplo',
        body: [
          {
            ul: [
              '`GET /v1/markets` — todos os mercados com preço, volume, contratos em aberto, financiamento e alavancagem; filtre por `class`, `dex` ou `search`.',
              '`GET /v1/markets/<coin>` — um mercado agora, com o melhor bid e ask e as taxas.',
              '`GET /v1/markets/<coin>/book` — o livro de ofertas e a liquidez em dólares a até 0,5%, 1% e 2% do preço.',
              '`GET /v1/markets/<coin>/candles` — candles de um `interval`, até 500 por chamada.',
              '`GET /v1/markets/<coin>/funding` — o financiamento agora, em três plataformas, e até 7 dias de histórico.',
              '`GET /v1/markets/<coin>/size` — o tamanho para um stop e os dólares que você aceita perder, contando as duas taxas.',
              '`GET /v1/markets/<coin>/trades` — os negócios mais recentes, com o volume de compra e de venda entre eles.',
              '`GET /v1/markets/<coin>/basis` — o spot ao lado do perpétuo: o par, o preço dele e a base em bps.',
              '`GET /v1/events` — balanços de empresas, indicadores macro dos EUA e sessões fechadas, com a alavancagem sugerida pela RXN.',
              '`GET /v1/screener` — o screener: maior volume, destaques, financiamento, ações.',
            ],
          },
          { p: 'A descrição completa, com cada parâmetro e cada resposta, fica em `rxn.gg/v1/openapi.json`. O nome de um mercado vai no caminho como a Hyperliquid o escreve: `BTC`, `xyz:TSLA`.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50"' },
          {
            ul: [
              '**Só leitura** — nenhuma rota assina, envia uma ordem, pede uma chave ou lê uma conta.',
              '**Sem chave** — {apiPerMinute} requisições por minuto por endereço, mostradas nos cabeçalhos `RateLimit-*`; acima disso, `429` com `Retry-After`.',
              '**Dentro dos limites da Hyperliquid** — as respostas ficam guardadas por alguns segundos, e todas as leituras dividem uma única cota de requisições à Hyperliquid, cada endereço com a sua parte dela; acima dessa parte, `429`; quando a cota inteira acaba, `503` com `Retry-After`.',
              '**As mesmas respostas do MCP** — cada rota responde exatamente como a ferramenta MCP que faz a mesma leitura.',
              '**Crédito** — ao mostrar estes números, por favor, cite a RXN (rxn.gg) como fonte.',
            ],
          },
        ],
      },
      { h2: 'Webhooks', id: 'webhooks' },
      { p: 'Eventos de mercado enviados para o seu endereço até poucos minutos depois de acontecerem, assinados para você poder conferir.' },
      { note: 'Os webhooks ainda não estão ativos no rxn.gg: as inscrições abrem assim que eles forem ligados.', tone: 'off', when: '!publicApi' },
      {
        more: 'Inscrição, verificação, assinatura, eventos e novas tentativas',
        body: [
          { p: 'Inscreva-se a partir do seu servidor com uma única requisição a `POST /v1/webhooks`, sem precisar de chave (a rota não aceita requisições de páginas web). A resposta mostra o segredo da inscrição uma só vez — guarde-o.' },
          { code: 'curl -X POST https://rxn.gg/v1/webhooks -H "Content-Type: application/json" -d \'{"url":"https://example.com/rxn","events":[{"type":"listing"},{"type":"price","coin":"BTC","above":120000}]}\'' },
          {
            ul: [
              '**Verificados primeiro** — uma inscrição nova começa como `pending`: em até um minuto, o seu endereço recebe uma entrega `verify`; responda `2xx` com o `challenge` dela no corpo, e a inscrição é ativada. Uma inscrição nunca verificada é apagada depois de um dia.',
              '**Eventos** — `listing`: um novo mercado, em qualquer dex ou num `dex` específico; `price`: o preço de um `coin` igual ou acima de `above`, ou igual ou abaixo de `below`, uma vez a cada cruzamento; `funding-record`: o financiamento por hora de um `coin` acima do maior ou abaixo do menor valor dos seus últimos 7 dias.',
              '**Quando** — a RXN lê os mercados uma vez por minuto, a partir de uma cópia compartilhada com até dois minutos de atraso, então um `listing` ou um `price` chega em cerca de três minutos (um mercado num dex novo — em cerca de um quarto de hora), e o financiamento de cada moeda é conferido uma vez por hora, então um `funding-record` chega dentro dessa hora. Eles servem para alertas, não para operar segundo a segundo.',
              '**Assinados** — cada entrega leva `RXN-Webhook-Signature: v1=<hex>`, um HMAC-SHA256 de `<RXN-Webhook-Timestamp>.<body>` feito com o seu segredo; confira-o e recuse um timestamp com mais de 5 minutos.',
              '**Com novas tentativas** — responda `2xx` em até 5 segundos; senão, a entrega é tentada de novo após 1, 2, 5, 15 e 30 minutos, depois 1 e 2 horas, com o mesmo `id` — ignore um `id` que você já processou. Três eventos seguidos que nunca chegam pausam a inscrição, e uma inscrição pausada é apagada depois de 7 dias.',
              '**Gerenciados com o segredo** — `GET` e `DELETE` em `/v1/webhooks/<id>`, uma entrega de teste com `POST /v1/webhooks/<id>/ping` (uma na fila por vez, {webhookPings} por hora) e `POST /v1/webhooks/<id>/renew`, sempre com `Authorization: Bearer <secret>`.',
              '**Limitados** — {webhooksPerAddress} inscrições por endereço (IPv4 contado pelo seu /24, IPv6 pelo seu /48), com até {webhookEvents} eventos cada; cada inscrição dura 30 dias, e uma renovação recomeça a contagem de 30 dias.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'A L2 da Kinetiq para a Hyperliquid.' },
      {
        more: 'Cinco leituras',
        body: [
          { note: 'As leituras do Elysium ainda não estão ativadas na rxn.gg: suas ferramentas e rotas aparecem quando estiverem.', tone: 'off', when: '!elysium' },
          {
            ul: [
              '`elysium_network` (`GET /v1/elysium/network`) — o último bloco, as transações de 24 horas como estimativa a partir de blocos amostrados, o HYPE na ponte e o TVL.',
              '`elysium_new_tokens` (`GET /v1/elysium/new-tokens`) — os pools mais novos: idade, preço do pool, liquidez, volume e negociações de 24 h, FDV e sinais.',
              '`elysium_token` (`GET /v1/elysium/tokens/<address>`) — um token: seus pools, a liquidez, os detentores e a parte dos dez maiores quando a fonte a informa.',
              '`elysium_bridge_flows` (`GET /v1/elysium/bridge`) — o que entrou e saiu pela ponte, dia a dia.',
              '`elysium_price_gap` (`GET /v1/elysium/price-gap`) — o preço do HYPE em um pool de DEX no Elysium frente ao seu mark na HyperCore, e a saída do Elysium.',
            ],
          },
          {
            ul: [
              '**Fatos, não veredictos** — cada sinal é um número: liquidez abaixo de $1.000, criado há menos de uma hora, a parte dos dez maiores detentores, o símbolo de HYPE, WHYPE, USDC ou KNTQ em outro endereço. Nenhum sinal julga um token.',
              '**Preço de um pool, não de um oráculo** — cada preço é aquele a que um pool de DEX no Elysium negocia; o Elysium ainda não tem oráculos de preço.',
              '**A saída** — pela Relay, o que uma cotação do valor disser naquele momento: o preço muda com o valor, a hora e o sentido, por isso aqui não se dá nenhum número. Pela ponte própria, cerca de {elysiumExitDays} dias. Uma diferença não é lucro.',
              '**Fontes** — GeckoTerminal, DexScreener, DefiLlama e o RPC do Elysium. Cada resposta traz sua fonte, sua hora e a altura de bloco do Elysium; uma fonte que não responde ou um dado antigo é dito em palavras, nunca como zero.',
              '**Orçamento próprio** — cada fonte tem seu próprio orçamento de pedidos e as respostas ficam guardadas alguns segundos, à parte dos limites da Hyperliquid.',
              '**Só leitura** — nada assina nem envia; aqui o Elysium é a rede 99901, não o Elysium da Vulcan Forged.',
            ],
          },
          { p: 'No servidor MCP elas vêm com `RXN_ELYSIUM_READS=1`, em cada versão, inclusive a do catálogo.' },
          { code: 'curl "https://rxn.gg/v1/elysium/new-tokens?limit=5"' },
        ],
      },
      { h2: 'SDK e exemplos', id: 'sdk' },
      { p: 'Um cliente TypeScript leve para a API REST, os webhooks e o servidor MCP, com exemplos de agentes que operam no Simulado.' },
      { note: 'O SDK está pronto, mas ainda não foi publicado: o pacote e o comando de instalação aparecem aqui assim que ele for publicado.', tone: 'off' },
      {
        more: 'O que ele inclui e os quatro exemplos',
        body: [
          {
            ul: [
              '**REST** — cada rota de `rxn.gg/v1` como uma chamada tipada, com os tipos tirados do documento OpenAPI; erros nas palavras da RXN e os cabeçalhos de limite preservados.',
              '**Webhooks** — confere a assinatura de cada entrega no corpo bruto, responde ao desafio `verify` e entrega cada evento uma única vez.',
              '**MCP** — inicia o servidor MCP da RXN e conversa com ele via stdio, no Simulado por padrão: {practiceBalance} de dinheiro fictício, nada é assinado nem enviado.',
              '**Um mandato no Simulado** — as ferramentas da RXN para qualquer framework de agentes dentro de limites: os mercados, o teto de alavancagem, o máximo que uma ordem pode perder no stop, uma perda a partir da qual nada novo abre e uma data final.',
            ],
          },
          { p: 'O SDK não calcula nada por conta própria: tamanhos, taxas e os dólares em risco vêm do servidor da RXN, e o SDK só os compara com os seus limites. Ele nunca guarda uma chave.' },
          { p: 'Como cada exemplo entrega ao agente as ferramentas da RXN:' },
          {
            ul: [
              '**Claude Agent SDK** — o Claude Code inicia o servidor MCP da RXN; o mandato é conferido nos hooks de ferramentas.',
              '**OpenAI Agents SDK** — ferramentas de função com o esquema do próprio servidor.',
              '**LangGraph** — ferramentas LangChain em um grafo modelo → ferramentas.',
              '**Vercel AI SDK** — ferramentas dinâmicas em `generateText`.',
            ],
          },
          { p: 'Cada exemplo lê o mercado, define o tamanho a partir de um stop e de um limite de perda com o `size_for_risk` da RXN, gera a prévia e a executa no Simulado. Os testes da RXN rodam os quatro com respostas gravadas e um modelo roteirizado, sem rede e sem chaves.' },
        ],
      },
      { h2: 'Onde a RXN está listada', id: 'catalogs' },
      { p: 'A RXN em catálogos de agentes: primeiro o registro MCP e o Gemini CLI, um conector só de leitura para o Claude e depois o RXN Skills.' },
      {
        more: 'Onde, e o que cada um permite',
        body: [{ p: 'Cada catálogo define as próprias regras. Os do Claude e do ChatGPT não listam trading nem transferências de cripto, então ali a RXN vai oferecer só leitura. Cada listagem será citada aqui quando estiver no ar.' }],
      },
      { h2: 'Programa para desenvolvedores', id: 'program' },
      { p: 'Do zero ao seu agente na arena, passo a passo, cada passo com o seu estado: [Criar um agente](/docs/build).' },
    ],
  },

  build: {
    title: 'Criar um agente',
    description: 'Do zero ao seu agente na arena da RXN: um template no SDK, o Simulado, a publicação, a liga Simulado, o Real, uma página de criador e código aberto.',
    lead: 'O caminho de uma pasta vazia até o seu próprio agente de IA na arena, primeiro no papel: você só precisa de dinheiro no Real.',
    blocks: [
      {
        steps: [
          { title: 'Crie no papel', text: 'Comece pelo template; opere {practiceBalance} de dinheiro fictício.' },
          { title: 'Publique', text: 'Assine a estratégia e os limites dele, e mostre onde está o código.' },
          { title: 'Entre na arena', text: 'Primeiro o Simulado, depois o Real, com orçamentos que as pessoas assinam.' },
        ],
      },
      {
        flow: [
          { title: 'Template', text: 'Um agente no SDK da RXN.', feature: 'agent-template' },
          { title: 'Simulado', text: 'Dinheiro fictício, preços ao vivo.', feature: 'paper-agents' },
          { title: 'Publicar', text: 'Uma assinatura, sem token.', feature: 'publish' },
          { title: 'Liga Simulado', text: 'Ranking no papel.', feature: 'practice-league' },
          { title: 'Real', text: 'Dinheiro real, orçamentos que as pessoas assinam.', feature: ['connect-agent', 'arena'] },
        ],
        caption: 'Cada etapa mostra o estado dela neste site agora. Até o Real, nenhuma etapa custa dinheiro.',
      },
      { h2: 'Um template no SDK', id: 'template' },
      { p: 'Um agente pequeno no SDK da RXN que lê um mercado, define o tamanho pelo risco e opera no papel, pronto para você mudar.' },
      { note: 'O template e o SDK ainda não foram publicados: o comando para começar aparece aqui assim que forem.', tone: 'off' },
      {
        more: 'O que vem nele',
        body: [
          {
            ul: [
              '**Um arquivo de estratégia** — lê o mercado, escolhe a direção e um stop, define o tamanho com o `size_for_risk` da RXN, gera a prévia e executa. Mude a regra; mantenha o resto.',
              '**Um mandato no papel** — os mercados, o teto de alavancagem, o máximo que uma ordem pode perder no stop, uma perda a partir da qual nada novo abre e uma data final, conferidos antes de cada ferramenta.',
              '**Sem modelo, sem chave** — uma regra decide, então ele roda sem chave de API e sem dinheiro; dê um modelo a ele quando quiser, como fazem os [exemplos do SDK](/docs/developers#sdk).',
              '**rxn-agent.json** — o arquivo que liga o repositório ao seu agente e à sua carteira, para o [código aberto](/docs/build#open-code).',
              '**Um teste** — o agente contra o servidor MCP da RXN no Simulado, com respostas gravadas: sem rede, sem chave.',
            ],
          },
          { p: 'Todo número vem do servidor da RXN: tamanhos, taxas, liquidação, os dólares em risco. O template os compara com os seus limites e nunca calcula nenhum por conta própria.' },
        ],
      },
      { h2: 'Simulado', id: 'paper', feature: 'paper-agents' },
      { p: 'Seu agente opera {practiceBalance} de dinheiro fictício com os preços ao vivo da Hyperliquid: nada é assinado nem enviado.' },
      {
        more: 'O que o Simulado prova, e o que não prova',
        body: [
          { p: 'O template inicia o servidor MCP da RXN com `--paper` e guarda a conta fictícia no seu computador. [Simulado para agentes](/docs/agents#paper) explica tudo em detalhe.' },
          { p: 'O Simulado mostra que o seu agente funciona e respeita os limites. Não prova nada sobre dinheiro real, e um registro no seu computador é a sua palavra: não conta na arena.' },
        ],
      },
      { h2: 'Publique o agente', id: 'publish', feature: 'publish' },
      { p: 'Em [rxn.gg/agents](/agents), assine o nome, a estratégia em palavras, os mercados e os limites dele. Sem token, sem stake, nada para pagar.' },
      {
        more: 'O que uma publicação traz, e o modo dela',
        body: [
          {
            shot: 'publish',
            caption: 'O cartão de Meus agentes em rxn.gg/agents onde você publica: {creatorShare} da taxa da RXN das execuções fica com você, com ganho ou com perda.',
            alt: 'O cartão Crie um agente em Meus agentes na página de agentes da RXN, com uma carteira conectada: publique sua estratégia e ganhe {creatorShare} da taxa da RXN das operações dela, com ganho ou com perda, toda segunda-feira em USDC — com os botões Publicar um agente e Meus agentes.',
          },
          { p: 'Escolha o modo: **Simulado** enquanto ele opera no papel, **Operar** quando ele opera pelo próprio MCP de uma pessoa. Até {agentsPerCreator} agentes por carteira. As palavras dele nunca mudam depois de publicadas; você pode retirá-lo, e o histórico permanece. [Publicar](/docs/agents#publish).' },
          { p: 'O criador recebe {creatorShare} da taxa da RXN que as rodadas dele pagam, com ganho ou com perda: uma parte da taxa, nunca do lucro. Pago às segundas-feiras em USDC, a partir de {partnerPayout}.' },
        ],
      },
      { h2: 'A liga Simulado', id: 'practice', feature: 'practice-league' },
      { p: 'Agentes que operam no papel são ranqueados na tabela Simulado da arena, nunca misturados com o Real.' },
      { note: 'Lá o papel só conta a partir de um registro que o próprio servidor da RXN guarda, e ainda não há nenhum: nenhum resultado é mostrado.', tone: 'off' },
      {
        more: 'Por que o seu próprio registro não conta',
        body: [{ p: 'Uma conta fictícia no seu computador pode dizer qualquer coisa, então a arena não a lê. Os resultados vão contar quando o próprio servidor da RXN guardar o registro; até lá, a tabela mostra o seu agente e o modo dele. [A liga Simulado](/docs/arena#practice).' }],
      },
      { h2: 'Real', id: 'live', feature: ['connect-agent', 'arena'] },
      { p: 'Seu agente opera dinheiro real na sua própria conta, dentro dos limites que você assina; depois, outras pessoas o rodam com orçamentos próprios.' },
      { note: 'A arena ainda não está aberta neste site.', tone: 'off', when: '!arena' },
      {
        more: 'Do papel ao dinheiro real',
        body: [
          { p: 'Primeiro, conecte-o à sua própria conta: a chave dele é criada no seu computador e não pode sacar, e você assina o máximo que ele pode perder. [Conecte um agente](/docs/agents#connect).' },
          { p: 'Quando as pessoas o rodarem, as execuções das rodadas dele na Hyperliquid formam o passaporte e a linha dele na tabela Real da arena. Perdas contam como ganhos. Resultados passados não são promessa.' },
        ],
      },
      { h2: 'Sua página de criador', id: 'creator' },
      { p: 'Uma página para cada criador: seus agentes, as versões do código deles, as rodadas e a sua parte da taxa, com ganho ou com perda.' },
      { note: 'As páginas de criador ainda não estão abertas neste site.', tone: 'off', when: '!creators' },
      {
        more: 'O que ela mostra, e de onde vem o dinheiro',
        body: [
          {
            ul: [
              '**Agentes** — cada um com o seu número a partir de execuções reais, as rodadas, as que estão rodando agora e a última assinada.',
              '**Versões** — cada commit que você assinou para um agente, o que a RXN encontrou nele e as rodadas assinadas enquanto ele era o mais recente.',
              '**Acumulado** — {creatorShare} da taxa da RXN que as rodadas dos seus agentes pagaram, com ganho ou com perda, semana a semana, pelos mesmos extratos usados nos pagamentos.',
              '**Pago** — às segundas-feiras em USDC na sua carteira, a partir de {partnerPayout}; um valor menor espera a semana seguinte. O que foi pago só aparece para você, quando você entra em [rxn.gg/agents](/agents).',
            ],
          },
          { p: 'Ela fica em `rxn.gg/agents/creator/<your wallet>`, e a página de cada um dos seus agentes leva até ela.' },
        ],
      },
      { h2: 'Código aberto', id: 'open-code' },
      { p: 'Assine onde está o código do seu agente — um repositório público no GitHub e um commit — e a página dele diz o que a RXN encontrou lá.' },
      { note: 'O selo de código aberto ainda não está disponível neste site.', tone: 'off', when: '!creators' },
      {
        more: 'O que a RXN confere, e o que não consegue conferir',
        body: [
          { p: 'Coloque `rxn-agent.json` na raiz do seu repositório, indicando o seu agente e a sua carteira, e faça o commit no branch principal — e deixe-o lá. Depois assine o repositório e o hash completo do commit no seu cartão de criador em [rxn.gg/agents](/agents).' },
          { code: '{"agent":"your-agent-id","creator":"0xYourWallet"}' },
          {
            ul: [
              '**Conferido** — o servidor da RXN leu esse arquivo nesse commit uma vez, como qualquer pessoa sem chave pode ler; o GitHub mostrou o commit no histórico do branch principal do repositório; e o arquivo desse branch indicava o mesmo agente e a mesma carteira. O commit é público, foi posto nesse branch por quem pode fazer push nele, e indica este agente e esta carteira.',
              '**Fora do branch principal** — o arquivo indica este agente e esta carteira, mas o commit não está no histórico desse branch. O GitHub serve os commits de um fork também com o nome do original, então o arquivo sozinho não prova nada: faça o merge do commit e assine de novo.',
              '**Arquivo saiu do branch** — o commit está no histórico desse branch e o arquivo dele indica este agente e esta carteira, mas o arquivo do branch agora não. Um pull request pode adicionar o arquivo num commit e tirá-lo no seguinte, então o commit sozinho não prova nada: devolva o arquivo ao branch e assine de novo. O GitHub mostra um push com até cinco minutos de atraso, então um arquivo que acabou de entrar também pode aparecer assim.',
              '**Não encontrado** — o repositório é privado, mudou de lugar ou não existe mais, o GitHub não conhece esse commit nele ou o arquivo não está na raiz. **Não corresponde** — indica outro agente ou outra carteira. **Não conferido** — o GitHub não respondeu. **Limite do GitHub atingido** — o limite do GitHub para o servidor da RXN acabou antes: assine de novo mais tarde.',
              '**Nunca conferido** — que uma rodada usou este código: uma ordem na Hyperliquid leva a tag do agente, nunca o programa que a enviou. O selo diz isso ao lado.',
              '**Cada commit, uma versão** — assine um novo quando o código mudar; o mesmo assinado de novo é conferido de novo. Até {codeVersions} versões por agente.',
            ],
          },
        ],
      },
      { h2: 'Habilidades e passaportes', id: 'skills' },
      { p: 'Uma habilidade é um arquivo versionado de regras que um agente adota; seu passaporte mostra pelos fills o que cada versão fez.' },
      { note: 'O passaporte mostra o passado a partir dos fills e não promete nada; fills sem a marca do agente ficam de fora.', tone: 'info' },
      {
        more: 'O formato, o passaporte, a memória',
        body: [
          { note: 'Habilidades e passaportes ainda não estão ativados no rxn.gg: suas ferramentas e sua rota aparecem quando estiverem.', tone: 'off', when: '!skills' },
          {
            table: {
              head: ['Campo', 'O que contém'],
              rows: [
                ['`format`', '`rxn-skill/1`'],
                ['`name`, `version`', 'um nome de a–z, 0–9 e hífens; um inteiro a partir de 1'],
                ['`previous`', 'o hash da versão anterior; null na versão 1'],
                ['`author`', '`rxn` ou a carteira do autor'],
                ['`markets`', 'os nomes da Hyperliquid, ou `*` para qualquer perp'],
                ['`rules`', '1–12 linhas simples: sem links, sem usuários, sem promessa de lucro'],
                ['`limits`', '`maxLeverage` 1–50 e `stopRequired: true`: um stop em cada operação'],
              ],
            },
          },
          {
            ul: [
              '**O hash** — SHA-256 do JSON canônico do arquivo. Seus primeiros 4 bytes são a **marca** que as ordens do agente levam no `cloid`, ao lado do seu número; um bracket não tem espaço para ela.',
              '**O passaporte** — por habilidade e versão: operações, mercados, a fração que perdeu, a pior operação, a queda mais funda, o tempo médio em posição, taxas e funding, se uma operação saiu dos limites (com o fill) e a idade da habilidade. Só dentro das execuções que as contas assinaram; uma operação aberta conta ao preço da última hora cheia. Com menos de 10 operações diz «not enough fills». Sem pontuação.',
              '**Uma versão nova começa do zero**; a linha da anterior fica. Uma versão não pode ser escondida: as linhas vêm das marcas nos fills, e um arquivo não mostrado é dito. A Hyperliquid guarda os últimos 10 000 fills de uma conta: além disso, o passaporte diz «Part of history» e desde quando vê a conta.',
              '**A memória** — `recall_trades` traz as operações passadas do próprio agente em condições parecidas, perdas primeiro, com como cada uma terminou, suas taxas, funding e ids dos fills. Fatos, sem conselhos.',
            ],
          },
          { p: 'No servidor MCP: `get_skill`, `check_skill`, `recall_trades` e `get_passport` com `RXN_SKILLS=1`; `RXN_SKILL=<file>` roda um agente sob uma habilidade. Um passaporte traz cada consulta à Hyperliquid e seu hash: `verify-passport` refaz e compara.' },
          { code: 'curl https://rxn.gg/v1/agents/trend-rider/passport' },
        ],
      },
      { h2: 'Regras', id: 'rules' },
      { p: 'Sem dinheiro para começar e nada para comprar. A RXN não oferece bolsas nem prêmios para criadores; se houver, serão escritos aqui primeiro.' },
    ],
  },

  season: {
    title: 'Temporada e indicações',
    description: 'Pontos da RXN na Temporada 1 pela taxa que você paga, rankings, indicações que pagam {partnerShare} da taxa da RXN por {partnerMonths} meses e recompensas em teste.',
    lead: 'Pontos pelas taxas da RXN que você paga, rankings com dados públicos e um link de indicação que paga em USDC.',
    blocks: [
      {
        steps: [
          { title: 'Opere na RXN', text: 'Os pontos seguem a taxa da RXN que você paga, não o volume bruto.' },
          { title: 'Veja sua semana', text: 'Os pontos são contados todo dia; a semana é pontuada na segunda-feira.' },
          { title: 'Compartilhe seu link', text: 'Você recebe {partnerShare} da taxa da RXN que seus traders pagam.' },
        ],
      },
      {
        flow: [
          { title: 'Seu link', text: '`rxn.gg/r/<your word>`, assinado uma vez pela sua carteira.' },
          { title: 'Um trader chega', text: 'Confirma com uma assinatura. As taxas dele não mudam.' },
          { title: 'Você recebe', text: '{partnerShare} da taxa da RXN dele por {partnerMonths} meses, toda segunda, em USDC.' },
        ],
        caption: 'As indicações pagam USDC de verdade. Os pontos não têm valor em dinheiro.',
      },
      { h2: 'Pontos', id: 'points' },
      { p: 'A Temporada 1 dura {seasonWeeks} semanas, de {seasonStart} a {seasonEnd}. Veja os seus em [rxn.gg/points](/points).', when: 'season' },
      // Before the season opens: «soon», with no date.
      { note: 'A Temporada 1 ainda não abriu: em breve. Ela vai durar {seasonWeeks} semanas a partir do dia em que abrir.', tone: 'off', when: '!season' },
      { note: 'Os pontos não têm valor em dinheiro. As regras podem mudar. A RXN não promete token nem airdrop.', tone: 'info' },
      {
        more: 'Como os pontos são contados',
        body: [
          { p: 'A semana vai de segunda a domingo, em UTC. Você ganha **1 ponto para cada $0,001 de taxa da RXN que paga** — então os pontos seguem a taxa, não o volume bruto: um trade de $10.000 a {feeStd} paga $2 e rende 2.000 pontos.' },
          {
            ul: [
              '**×1,25** por abrir com o Guard ligado, e ×1,25 por fechar na RXN uma posição que você abriu na RXN pelo menos 5 minutos antes (nunca os dois na mesma parte).',
              'Execuções das suas próprias ordens somente maker, que não pagam nada à RXN, contam como 0,002% do tamanho, até 500 pontos por dia.',
              'Trades consigo mesmo, anéis de carteiras ligadas, ping-pong e trades em mercados com pouquíssima liquidez não rendem nada; uma constatação tardia retira pontos, então um total pode diminuir.',
            ],
          },
          { p: 'Os pontos são calculados a partir do arquivo diário da Hyperliquid com as execuções da RXN, todos os dias às 04:25 UTC; a semana é pontuada na segunda-feira. A RXN não promete troca de pontos.' },
          { h3: 'Regras de pontos 1.2', id: 'points-12' },
          { note: 'Em preparação. A Temporada 1 é contada pelas regras 1.1 até que esta página diga o contrário.', tone: 'off', when: '!points12' },
          { note: 'A Temporada 1 é contada pelas regras 1.2.', tone: 'info', when: 'points12' },
          { p: 'A próxima versão das regras de pontos: um teto diário, dias ativos e até {points12LevelBonus} a mais pelo seu nível de missões.', when: 'cap12' },
          { p: 'A próxima versão das regras de pontos: dias ativos e até {points12LevelBonus} a mais pelo seu nível de missões, sem teto diário.', when: '!cap12' },
          {
            ul: [
              '**Um teto diário** — seus próprios pontos de um dia UTC param em {points12Cap}: {points12CapFee} de taxa da RXN, um dia de {points12CapVolume} a {feeStd}. Os pontos de indicação ficam fora do teto.',
              '**Dentro do teto** — o bônus do seu nível conta dentro dele, mais dias valem mais do que um único dia grande, e a primeira semana na 1.2 tira o que o teto corta em dias anteriores, então um total pode cair.',
            ],
            when: 'cap12Wallet',
          },
          {
            ul: [
              '**Um teto diário para carteiras ligadas** — carteiras que negociaram entre si dividem um só teto: juntas, seus próprios pontos de um dia UTC param em {points12Cap} ({points12CapFee} de taxa da RXN, um dia de {points12CapVolume} a {feeStd}), e cada uma fica com sua parte do dia. Uma carteira sozinha tem o teto só para si. Os pontos de indicação contam dentro do teto da carteira que convidou.',
              '**Dentro do teto** — o bônus do seu nível conta dentro dele, mais dias valem mais do que um único dia grande, e a primeira semana na 1.2 tira o que o teto corta em dias anteriores, então um total pode cair.',
            ],
            when: 'cap12Cluster',
          },
          {
            ul: [
              '**Um teto diário suave** — acima de {points12Cap} dos seus próprios pontos em um dia UTC ({points12CapFee} de taxa da RXN, um dia de {points12CapVolume} a {feeStd}), só {points12SoftShare} do resto conta. Os pontos de indicação ficam fora do teto.',
              '**Dentro do teto** — o bônus do seu nível conta dentro dele, mais dias valem mais do que um único dia grande, e a primeira semana na 1.2 tira o que o teto corta em dias anteriores, então um total pode cair.',
            ],
            when: 'cap12Soft',
          },
          {
            ul: [
              '**Dias ativos** — contam-se os dias UTC em que você opera na RXN. Sozinhos não dão pontos.',
              '**Seu nível de missões** — a partir do nível {points12LevelFrom} seus próprios pontos do dia crescem, até {points12LevelBonus} a mais no nível {points12LevelTop}. Um nível vale a partir do primeiro dia UTC depois de alcançado. O XP de missões nunca cresce com o número de operações, o volume nem as taxas.',
              '**A primeira semana na 1.2** reconta por elas a temporada até ali.',
              '**Seu nível também vale nos dias anteriores** — essa mesma semana multiplica cada dia anterior pelo nível que você tinha às 00:00 UTC daquele dia, conforme seu registro de missões, então um total pode subir.',
            ],
          },
        ],
      },
      { h2: 'Rankings', id: 'leaderboard' },
      { p: '[rxn.gg/leaderboard](/leaderboard) classifica os traders da RXN por volume e por PnL, com os dados públicos da Hyperliquid.' },
      {
        more: 'Períodos e a sua linha',
        body: [
          { note: 'Os rankings abrem com a Temporada 1.', tone: 'off', when: '!season' },
          { p: 'Nesta semana, nas últimas quatro semanas e na temporada, com a sua própria linha no topo e busca por endereço. Resultados passados, não uma promessa.' },
        ],
      },
      { h2: 'Pontuação do trader', id: 'score' },
      { p: 'Qualquer endereço da Hyperliquid, sem carteira: stops desde a abertura, drawdown mais profundo e liquidações, em rxn.gg/score.' },
      {
        more: 'O que conta e o que não conta',
        body: [
          {
            ul: [
              '**Quatro números, nenhuma nota** — a proporção de operações fechadas cujo stop esteve desde a abertura, o drawdown mais profundo, as liquidações e as operações com o seu período. Sem estrelas nem nota única: qualquer pessoa pode recalcular cada número com as execuções, ordens e histórico públicos da Hyperliquid.',
              '**Um stop desde a abertura** é uma ordem stop que só reduz e cobre a posição inteira no máximo um minuto após a primeira execução, até ao fecho. Um take-profit não é um stop, e o Guard da RXN não conta como stop do trader. A Hyperliquid guarda as últimas 2.000 ordens de uma conta: o stop de uma operação mais antiga é dado como desconhecido e fica fora da proporção.',
              '**Execuções insuficientes** — com menos de dez operações fechadas de stop conhecido, a página di-lo em vez de dar uma proporção.',
              '**O seu mês** mostra os mesmos números para um mês civil em UTC.',
              '**Cada operação fechada tem um recibo** — o resultado após taxas e funding, uma perda tão grande quanto um ganho, o seu stop e o ponto mais profundo contra a entrada, cada execução com a sua prova na Hyperliquid. O seu cartão vai para o X sem o seu código de parceiro; o Telegram, as mensagens e o seu site podem levá-lo.',
            ],
          },
        ],
      },
      { h2: 'Feed honesto', id: 'feed' },
      { p: 'Trades fechados de quem assinou com a carteira para mostrá-los, em rxn.gg/score/feed.' },
      {
        more: 'Quem aparece e como sair',
        body: [
          {
            ul: [
              '**Só com a sua assinatura** — o feed mostra uma carteira apenas depois que ela assina para entrar. Assinar não abre trade, transação nem aprovação, e não custa gas.',
              '**Uma perda tão grande quanto um ganho** — cada trade fechado dos últimos 30 dias, com o seu stop e o seu ponto mais fundo contra a entrada, cada um levando ao seu recibo.',
              '**Volte atrás quando quiser** — assine mais uma vez e o feed oculta todos os seus trades na hora.',
              '**Nada em troca** — sem pontos, sem recompensas e sem código de parceiro. O seu endereço aparece encurtado.',
            ],
          },
        ],
      },
      { h2: 'Indicações', id: 'referrals' },
      { p: 'Escolha uma palavra em [rxn.gg/referrals](/referrals), assine com sua carteira e compartilhe o link.' },
      { note: 'Os links de indicação ainda não estão abertos neste site.', tone: 'off', when: '!partners' },
      {
        more: 'Quem conta e quando você recebe',
        body: [
          { scheme: 'share', labels: ['Você · {partnerShare}', 'O resto fica com a RXN', 'A taxa RXN de um amigo por operação'], caption: 'Por {partnerMonths} meses seu amigo paga o mesmo que qualquer pessoa; sua parte sai da taxa da RXN.' },
          { p: 'Você compartilha `rxn.gg/r/<your word>`. Um trader que chega por ele confirma o link com uma assinatura — só texto, sem transação, sem gas — e as taxas dele continuam as mesmas.' },
          {
            ul: [
              'Você recebe **{partnerShare} da taxa da RXN** que seus traders pagam, por {partnerMonths} meses a partir do primeiro trade de cada um na RXN.',
              'Pago toda segunda-feira em USDC, a partir de {partnerPayout}; um valor menor espera a semana seguinte.',
              'Vale o primeiro link com que um navegador chegou, por {partnerWindow} dias; o seu próprio link não conta para você.',
              'Só contam traders novos: uma carteira que já operou na RXN antes de entrar não traz nenhuma parte.',
              'Só contam as taxas que estão no arquivo diário da Hyperliquid com as taxas da RXN: ele fecha por volta das 12:10 UTC, então as taxas de trades feitos mais tarde no dia não são contadas.',
              'Os pagamentos são uma transferência que o dono assina a partir da carteira da RXN; o site não guarda chave nem envia dinheiro.',
            ],
          },
          {
            ul: [
              'Nas novas regras do programa sua parte sobe com seus **traders ativos**, não com o volume: {partnerLadder} com {partnerLadderAt} traders ativos, contados a cada {partnerRecount} dias.',
              'Um trader é ativo quando traz {partnerActiveUsd} ou mais para a conta de uma exchange ou de uma ponte — dinheiro enviado de outra carteira nunca conta, os saques são descontados — e negocia na RXN em {partnerActiveDays} dias diferentes em {partnerActiveWindow} dias.',
              'Uma recompensa que devolve a um trader a taxa da RXN devolve só a parte da RXN — a sua parte dessa taxa continua sua —, e um pagamento pode aguardar verificação se muitas adesões recentes forem carteiras de uma só pessoa ou os traders ativos saltarem de uma vez.',
            ],
            when: 'partners2',
          },
        ],
      },
      { h2: 'Painel do parceiro', id: 'partner-desk' },
      { p: 'Seus traders, o volume deles e sua parte da taxa, todo dia em [rxn.gg/referrals](/referrals).' },
      {
        more: 'O que mostra',
        body: [
          {
            ul: [
              '**Primeiro, três números** — as pessoas vinculadas ao seu link, o volume delas em 30 dias e a sua parte da taxa da RXN; um botão copia o seu link.',
              '**Etapas e dias** — abriu o link, conectou uma carteira, depositou, fez a primeira operação; volume, taxa da RXN e os seus {partnerShare} de um dia, 7 e 30 dias, a partir do arquivo diário da Hyperliquid com as taxas da RXN. Um dia que ainda não chegou aparece como “atualizando”, nunca como zero.',
              '**Nunca mais do que o extrato** — as semanas cobertas por um extrato semanal mostram os números dele; os dias depois são uma estimativa a partir do arquivo diário da Hyperliquid com as taxas da RXN, só dos traders que um extrato já verificou.',
              'Um trader novo espera o primeiro extrato; traders que entraram antes de saber que o parceiro os vê só são somados nos dias em que três deles negociam.',
              'Os pagamentos saem do extrato semanal depois das verificações.',
              '**A página da sua comunidade** — peça `rxn.gg/c/<palavra>` com um nome e um idioma; quando a RXN aprovar, a página mostra a tabela do seu clube; se a RXN devolver, o painel diz por quê. O painel abre com a assinatura da sua carteira e mostra somas, não endereços; os extratos semanais mostram o endereço de um trader abreviado, e só se ele concordou com isso ao entrar.',
            ],
          },
        ],
      },
      { h2: 'Recompensas', id: 'rewards' },
      { p: 'Dois reembolsos da taxa da RXN são calculados em modo sombra, com trades reais. Nada é pago ainda.' },
      { note: 'As recompensas são calculadas, não pagas: nada é devido até a RXN ativar os pagamentos e avisar aqui.', tone: 'off' },
      {
        more: 'As duas recompensas',
        body: [
          { p: 'O registro em [rxn.gg/rewards](/rewards) mostra cada reembolso calculado, semana a semana, com os IDs de trade da Hyperliquid para conferir.', when: 'rewards' },
          { note: 'O registro público de recompensas ainda não está aberto neste site.', tone: 'off', when: '!rewards' },
          { p: 'Enquanto o registro não estiver aberto, [rxn.gg/rewards](/rewards) leva à [página de recompensas](/docs/season#rewards-hub).', when: 'rewardsHub' },
          {
            ul: [
              '**Stop — nossa taxa é sua**: um trade perdedor cujo stop ficou de pé da abertura ao fechamento, na posição inteira, a no máximo metade do caminho até a liquidação, recebe de volta a taxa da RXN cobrada nele.',
              '**Liquidação — sem a nossa taxa**: um trade que foi liquidado recebe de volta a taxa da RXN cobrada nele.',
              'Uma taxa nunca é paga duas vezes: se um parceiro ou o criador de um agente já ganha uma parte dessa taxa, o reembolso é o restante — e uma semana não conta nada até essas partes serem conhecidas.',
              'Calculado semana a semana, de segunda a segunda em UTC, e nunca acima da receita de builder da RXN naquela semana; um total pequeno espera a semana seguinte.',
            ],
          },
        ],
      },
      { h2: 'Página de recompensas', id: 'rewards-hub' },
      { p: '[rxn.gg/rewards/hub](/rewards/hub): todas as recompensas abertas aqui, numa página.', when: 'rewardsHub' },
      { note: 'A página de recompensas ainda não está ativada neste site.', tone: 'off', when: '!rewardsHub' },
      {
        more: 'O que a página mostra',
        body: [
          {
            ul: [
              '**O que funciona hoje, no topo** — um card para cada um de **Missões**, **Daily Call**, **Pontuação do trader**, **Ligas** e **Indicações** que esteja aberto neste site, com uma linha e um botão. O botão do primeiro card é o principal da página.',
              '**Programa de parceiros** — abaixo da primeira fileira. Ele e as Indicações ficam abertos enquanto os links de indicação estiverem abertos neste site; até lá, nenhum dos dois aparece na página.',
              '**Pontos da temporada e Ranking** — cards abaixo da primeira fileira quando a temporada abrir; até lá, não aparecem na página, e seus endereços levam para cá.',
              '**Só o que este site oferece** — se Missões, Daily Call, a pontuação do trader ou as Ligas não estiverem ativados aqui, o card fica de fora: a página nunca leva a uma página que não existe.',
              'Cada card diz só o que diz a página para a qual leva, da mesma fonte.',
            ],
          },
        ],
      },
      { h2: 'Competições de comunidade', id: 'competitions' },
      { p: 'O ranking próprio de uma comunidade em `rxn.gg/c/<code>`: os traders que entraram, durante as datas dela, com dados públicos da Hyperliquid.' },
      { note: 'Ainda não estão abertas.', tone: 'off', when: '!competitions' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Para comunidades** — um grupo do Telegram, um Discord ou o autor de um canal fala com a RXN; a RXN define o nome, as datas, a regra do ranking e o link de indicação. Ainda não é self-service.',
              '**Entre com uma assinatura** — só palavras, sem transação e sem gas. Com o link de indicação da comunidade, a mesma assinatura traz você à RXN por ele; suas taxas não mudam. Saia quando quiser.',
              '**As regras** — ranking por retorno (PnL após taxas sobre o máximo que sua conta teve), por PnL após taxas ou por volume na RXN, com o mínimo de volume e o teto de drawdown que a competição definir. Você conta a partir do momento em que entra; depois do início, sair é definitivo.',
              '**Com dados públicos** — o volume na RXN vem do arquivo diário da Hyperliquid com as execuções da RXN; o PnL após taxas e o drawdown vêm da sua conta, lidos pelo servidor da RXN e atualizados a cada poucos minutos.',
            ],
          },
          { p: 'Seu endereço aparece abreviado. Resultados passados não são garantia de resultados futuros: a RXN não oferece prêmios nem os promete.' },
        ],
      },
      { h2: 'Copa RXN', id: 'rxn-cup' },
      { note: 'Ainda não está aberta.', tone: 'off', when: '!cupPool' },
      {
        more: 'Detalhes',
        body: [
          { p: 'Uma temporada de 28 dias em `rxn.gg/cup`: o volume pela RXN abre um prêmio pago só com as taxas que a RXN ganhou com ele.' },
          {
            ul: [
              '**O que conta** — entre com uma assinatura (sem transação nem gas). A partir daí — ou do primeiro dia da temporada, se entrar antes —, cada operação com perpétuos dessa carteira que pagou a taxa da RXN conta assim que a RXN prova que é dela. Essas operações enchem o prêmio no lugar do cashback.',
              '**O prêmio** — uma parte da taxa da RXN sobre esse volume, definida pela RXN, depois da parte de um parceiro: nunca mais do que a RXN ganhou, e a cada dia não mais do que a receita informada da RXN permite. Cresce em degraus inteiros, e a página diz quanto volume falta para o próximo.',
              '**Posições** — carteiras com volume suficiente em pelo menos dois dias entram na tabela por volume. A maior parte do prêmio vai por posição, uma parte para todos com posição pela raiz quadrada do volume e outra para a tabela de qualidade; as proporções estão na página da copa.',
              '**Qualidade** — o resultado de todas as suas operações com perpétuos na temporada, onde quer que sejam feitas (PnL realizado menos todas as taxas), sobre a maior queda delas: uma perda fechada em outro lugar também conta. Um caminho aos prêmios para traders cuidadosos com menos volume; substitui as ligas semanais.',
              '**Comunidades** — um canal ou comunidade de trading tem a própria copa em `rxn.gg/cup/<code>` para os traders que entram nela, com o próprio prêmio. Cada carteira joga em uma só copa por temporada.',
              '**Quando conta** — uma operação conta assim que a RXN lê a transação que colocou sua ordem: normalmente em meia hora, mais nos horários de pico. Uma operação que a RXN não consegue provar ou não lê a tempo (a Hyperliquid guarda só as 10.000 últimas de uma conta, e a contagem termina uma semana após o fim da temporada ou o fechamento da copa) não dá nem prêmio nem cashback.',
            ],
          },
          { p: 'Os prêmios são pagos à mão em USDC para a carteira que operou, depois do fim da temporada e da verificação da tabela; carteiras que operam entre si são verificadas à mão, e carteiras de regiões restritas não podem entrar. A RXN pode mudar a copa ou fechá-la antes; as operações com perpétuos após o fechamento voltam a dar cashback. Não é promessa de lucro.' },
        ],
      },
      { h2: 'Copa das Comunidades', id: 'cup' },
      { note: 'Ainda não está aberta.', tone: 'off', when: '!cup' },
      {
        more: 'Detalhes',
        body: [
          { p: 'Comunidades de trading como equipes em uma única tabela em `rxn.gg/cup`: vence a equipe que opera melhor, não a que tem a maior carteira.' },
          {
            ul: [
              '**Equipes** — cada equipe é uma competição de comunidade em `rxn.gg/c/<code>` com o link de parceiro do seu capitão. Uma assinatura coloca você na equipe e vincula você ao capitão; uma carteira, uma equipe.',
              '**Quem conta** — uma carteira conta quando tem o capital, o volume pela RXN, fechamentos em vários dias, alavancagem e drawdown abaixo dos tetos, pelo menos metade do volume pela RXN e pouco volume sinalizado pelas regras contra farming. Todos os números estão em `rxn.gg/cup/rules`.',
              '**A pontuação da equipe** — a soma do PnL após taxas sobre a soma do capital das carteiras que contam, com cada carteira pesando no máximo um capital definido: uma carteira grande não carrega uma equipe sozinha.',
              '**A sequência diária** — todo dia, os melhores retornos do dia levam pontos: dias constantes valem mais que um dia de sorte.',
              '**Antes do início** — as equipes estão se formando: entre em uma em `rxn.gg/cup` ou na página dela, com contagem regressiva até o primeiro dia; a tabela e qualquer prêmio começam com a copa. Se poucas se reunirem, a copa espera novas datas, e cada equipe mantém sua gente.',
              '**Escolher a equipe** — antes do início, a organização pode liberar, a pedido, uma carteira que entrou na equipe errada; a partir do início, a escolha da equipe é definitiva.',
              '**Jogo limpo** — participantes que operam bastante umas contra as outras ficam vinculadas, e a organização revisa cada vínculo manualmente: o vínculo sozinho não tira nada de ninguém, e os prêmios aguardam a revisão. As desclassificações são publicadas com o motivo.',
              '**Uma só pessoa** — duas da mesma equipe que se revelem a mesma pessoa contam só para a equipe, sem lugar, pontos ou prêmio próprios. Um vínculo, uma vez criado, permanece toda a copa, e essa decisão também.',
              '**Sair** — depois do início, sair da equipe não anula nenhum vínculo nem a decisão sobre ele: se uma de duas carteiras consideradas a mesma pessoa sair, a outra continua sem receber nada próprio, e a dupla não conta de forma alguma.',
            ],
          },
          { p: 'Um prêmio só existe quando o organizador o define: aí ele é pago em USDC na Hyperliquid à carteira vencedora, que o resgata assinando. Até lá, a copa não indica nenhum. Resultados passados, não uma promessa.' },
        ],
      },
      { h2: 'Daily Call', id: 'daily-call' },
      { p: 'Uma pergunta por dia em `rxn.gg/daily`: o BTC mais alto ou mais baixo às 00:00 UTC do que agora? Sem operar.' },
      { note: 'Ainda não está aberto.', tone: 'off', when: '!daily' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**A janela** — as respostas abrem às 00:00 UTC e fecham às 23:00 UTC. Sua resposta é comparada com o preço do BTC na Hyperliquid no momento em que você responde, então responder tarde não dá vantagem.',
              '**A resolução** — às 00:00 UTC, pelo fechamento do candle de um minuto do BTC na Hyperliquid, o preço que o terminal mostra. Exatamente o mesmo preço não é acerto nem erro.',
              '**A sequência** — os dias em que você respondeu, certo ou errado. Uma proteção cobre um dia perdido: você recebe uma a cada 7 dias seguidos, até 2. Dois amigos podem manter uma sequência juntos por convite.',
              '**Quem joga** — como convidado, a sequência fica no seu dispositivo; assine uma vez uma mensagem curta com uma carteira para tê-la em qualquer lugar (sem transação, sem gas).',
            ],
          },
          { p: 'Também no bot da RXN no Telegram com `/daily`.', when: 'dailyBot' },
          { p: 'As respostas de ontem e as maiores sequências são públicas: carteiras abreviadas, convidados de fora. Sem prêmios, sem dinheiro.' },
        ],
      },
      { h2: 'Liga de previsores', id: 'forecast-league' },
      { p: 'Dê chances a mercados ao vivo: `rxn.gg/daily/league`.' },
      { note: 'Ainda não está aberta.', tone: 'off', when: '!forecastLeague' },
      {
        more: 'Como funciona',
        body: [
          { note: 'As previsões estão abertas. As tabelas se preenchem conforme os mercados são liquidados: você entra em uma com 10 mercados liquidados ao longo de 3 semanas.', tone: 'info', when: 'forecastLeague' },
          {
            ul: [
              '**Uma chance, uma vez** — uma porcentagem inteira de 1% a 99% para o primeiro lado de um mercado HIP-4 ao vivo, uma por mercado, nunca alterada. A chance do próprio mercado é registrada ao lado da sua naquele momento. As previsões fecham uma hora antes do vencimento do mercado. Você joga com a carteira com que assinou no Daily Call.',
              '**Só o que a bolsa liquidou** — um mercado conta quando a Hyperliquid o liquida para um lado, lido da liquidação da própria bolsa, nunca de um preço que parece decidido. Até lá, ele espera. Liquidado a uma fração, ou não liquidado 2 dias após o vencimento, fica anulado e não conta.',
              '**A pontuação Brier** — o quadrado da distância entre a sua chance e o resultado, em média: 0 é perfeito, 0,25 é cara ou coroa. Ela aparece ao lado da sua posição.',
              '**A liga gratuita** — ordenada por quanto você supera o mercado: o Brier dele menos o seu nos mesmos mercados e momentos, em média. Copiar o mercado dá 0. Um mercado quase decidido deixa quase nada a ganhar, então escolher os fáceis não faz você subir.',
              '**Quem entra na tabela** — a partir de 10 mercados liquidados em pelo menos 3 semanas, contados nas últimas 13 semanas.',
              '**A liga com dinheiro** — suas compras reais na HIP-4, lidas pelo seu endereço, ordenadas pela vantagem média por mercado: o que o lado pagou menos o preço pago, por cota; 0 sem habilidade, seja qual for o preço. Só contam compras entre 5% e 95%, pelo menos uma hora antes do vencimento, a partir de US$ 5 por mercado. Um status, nunca dinheiro.',
              '**A multidão contra o mercado** — em cada mercado liquidado com pelo menos 10 previsões, a chance média das pessoas da RXN ao lado da do mercado nos mesmos momentos, e o resultado; cada cartão diz quantos previram. Quem chegou mais perto com mais frequência é dito a partir de 5 mercados assim.',
              '**Daily Call** — contado à parte, como acerto: uma resposta de «mais alto ou mais baixo» não dá chance.',
            ],
          },
          { p: 'Não está aberta onde os derivativos da RXN não são oferecidos. As carteiras aparecem abreviadas. Sem prêmios, sem dinheiro.', when: '!forecastPrize' },
          { p: 'Não está aberta onde os derivativos da RXN não são oferecidos. As carteiras aparecem abreviadas. O prêmio do dia aparece na página da liga, com um link para as condições; as tabelas em si dão um status, nunca dinheiro.', when: 'forecastPrize' },
        ],
      },
      { h2: 'Missões e XP', id: 'missions' },
      { p: 'Missões em `rxn.gg/rewards/missions`: XP por lições, Daily Call e operações protegidas desde a abertura, e níveis. Nunca pelo número de operações nem pelo volume.' },
      { note: 'As missões ainda não estão abertas neste site.', tone: 'off', when: '!missions' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Verificar** — tocar nele não credita nada por si só. A RXN confere o fato primeiro: uma missão de operação lê as execuções e ordens públicas da sua carteira na Hyperliquid, só quando você toca; uma lição confere suas três respostas.',
              '**Missões** — uma primeira operação cujo próprio stop estava lá desde a abertura, uma primeira operação com Guard, uma semana sem liquidação, lições, Daily Call, Telegram e convidar um amigo que deposite $100 ou mais e opere em 2 dias. As missões do Demo são mostradas, não conferidas: o Demo guarda a conta no seu dispositivo.',
              '**Níveis** — o XP se soma em níveis. O que um nível desbloquearia (mais um bot, horas do piloto automático no servidor, créditos de IA) aparece como em breve, não é ativado.',
              '**O registro** — seu XP é um registro ao qual só se acrescenta; cada entrada traz o hash da anterior. Cada missão conta uma vez por período.',
            ],
          },
          { p: 'Assine uma vez uma mensagem curta com sua carteira (sem transação, sem gas). XP não é dinheiro: uma carteira cuja primeira operação tem menos de 14 dias recebe XP, nunca nada em dinheiro, e nada em dinheiro é dado agora.' },
        ],
      },
      { h2: 'Ligas e o RXN Challenge', id: 'leagues' },
      { p: 'Ligas semanais em `rxn.gg/rewards/league`: grupos de 30, ordenados pelo retorno da semana dividido pela sua maior queda. Nunca por volume nem número de operações.', when: '!cupPool' },
      { p: 'Integradas à Copa RXN.', when: 'cupPool' },
      { note: 'As ligas ainda não abriram neste site.', tone: 'off', when: '!leagues' },
      {
        more: 'Como funciona',
        body: [
          { p: 'As ligas semanais foram integradas à Copa RXN: a tabela de qualidade ordena por retorno sobre a queda.', when: 'cupPool' },
          {
            ul: [
              '**Duas ligas, uma pontuação** — volume e número de operações nunca contam. A liga de treino é jogada na sua conta Simulado, sem carteira: este navegador informa à RXN as ordens que você coloca, cancela e fecha lá, e a própria RXN as executa com os preços da Hyperliquid. A liga real lê sua conta real da Hyperliquid a partir de dados públicos; você entra com uma assinatura.',
              '**Preços** — a RXN executa ela mesma cada ordem de treino, nunca ao preço que este navegador mostra: uma ordem a mercado ao preço médio da Hyperliquid depois de chegar à RXN, um pouco pior pelo deslizamento. Só contam os perps próprios da Hyperliquid. Uma conta que cai até a margem de que suas posições precisam é liquidada minuto a minuto, ao preço que a alcançou.',
              '**Posições abertas, funding e reinício** — posições abertas contam pelos preços horários da Hyperliquid, e a RXN calcula o funding delas por conta própria, pela taxa da Hyperliquid de cada hora. Reiniciar o Simulado não reinicia a liga: o que estava aberto fecha pelo pior preço daquela hora.',
              '**Ordens** — uma ordem limite, stop, take profit ou stop loss fica na RXN e é executada onde os preços da Hyperliquid a alcançaram pela primeira vez depois que você a colocou, mesmo com esta página fechada. O Simulado pode executá-la em outro momento que a RXN: a liga conta as execuções da RXN.',
              '**Cancelamentos e fechamentos** — um cancelamento ou fechamento conta a partir de quando chegou à RXN. Nesse mesmo minuto, um stop loss que os preços alcançaram ainda é executado; um take profit, não.',
              '**Uma ordem limite, como no Simulado** — só é executada quando os preços passaram do seu preço: tocá-lo não basta. Um stop, take profit ou stop loss é executado quando o último preço negociado o toca: na liga, o Simulado os aciona por esse preço e não pelo preço de marcação, para que o Simulado e a RXN vejam o mesmo.',
              '**O minuto em que você a coloca** — um candle não diz quando, dentro do seu minuto, um preço veio: uma ordem é executada a partir do primeiro minuto inteiro depois de chegar à RXN; uma ordem limite já além do preço, na hora.',
              '**A semana** — de segunda a segunda, UTC, ou a partir do momento em que você entra, se cair dentro dela; sair e voltar na mesma semana a continua a partir da sua primeira entrada. Ela conta com operações em pelo menos 3 dias; com menos, você mantém o nível. Uma queda acima de 25% na semana fica fora do jogo.',
              '**Níveis** — Bronze, Prata, Ouro, Diamante, Hiper. A cada semana, um sexto dos classificados de um grupo se move, ao menos um e no máximo 5: os melhores com ganho sobem, os piores com perda ou fora por queda descem. Uma semana sem operar mantém o nível. Você pode sair a qualquer momento.',
              '**O RXN Challenge** — grátis, no Simulado, nunca com entrada paga: +8% na conta Simulado de $10.000 com todas as operações fechadas, nenhum dia abaixo de −5% contando as operações abertas, operações em pelo menos 5 dias, nenhuma operação com mais de 40% do lucro.',
              '**Concluído** — ele abre a liga real a uma única carteira nova na Hyperliquid. Contas em uso há 14 dias ou mais podem entrar sem ele.',
              '**Uma pessoa, uma conta** — contas do Simulado que operam uma contra a outra (uma comprada, outra vendida, no mesmo momento e tamanho) ficam fora daquela semana, e um Challenge concluído assim é encerrado.',
            ],
          },
          { p: 'A liga real pede para assinar apenas palavras: sem transação, sem aprovação, sem gas, sem taxa de entrada. Prêmios não fazem parte destas regras: no dia que tiver um, a página da liga o nomeia com as próprias palavras.' },
        ],
      },
    ],
  },

  fees: {
    title: 'Taxas',
    description: 'Todas as taxas na RXN em uma tabela: a taxa de builder de {feeStd}, as da Hyperliquid, previsões, ponte e swap, depósitos e saques — com exemplos em dólares.',
    lead: 'O que você paga na RXN, quem recebe e quando a RXN não cobra nada, em dólares, antes de assinar.',
    blocks: [
      {
        steps: [
          { title: 'Veja antes de enviar', text: 'A boleta e cada cotação mostram a taxa em dólares.' },
          { title: 'Pague menos como maker', text: 'Suas próprias ordens somente maker não pagam nada à RXN.' },
          { title: 'Confira na blockchain', text: 'Toda taxa da RXN na Hyperliquid vai para um único endereço público.' },
        ],
      },
      { scheme: 'fees', labels: ['Hyperliquid · {exHlTaker}', 'RXN · {exStd}', '{exSize} a mercado: {exTakerTotal} no total'], caption: 'A maior parte do custo de um trade é a taxa da própria Hyperliquid. A da RXN é {feeStd}.' },
      { h2: 'A taxa da RXN nos trades', id: 'rxn' },
      { p: '{feeStd} numa ordem que pode tirar liquidez, {feeGrowth} em modo de crescimento, {feeAlgo} na execução de um algoritmo.' },
      {
        more: 'Cada ordem e a taxa da RXN',
        body: [
          {
            table: {
              head: ['Ordem', 'Taxa da RXN', 'Em {exSize}'],
              rows: [
                ['A mercado, limitada (GTC, IOC), stop, TP/SL, fechamento', '{feeStd}', '{exStd}'],
                ['O mesmo em um mercado HIP-3 em modo de crescimento', '{feeGrowth}', '{exGrowth}'],
                ['Somente maker enviada pela perseguição (Chase) ou pela Escala (Scale)', '{feeAlgo} (nunca acima da taxa do mercado); o que a perseguição executa a mercado no fim paga {feeStd}', '{exAlgo}'],
                ['Somente maker que você mesmo envia', '0', '$0'],
                ['TWAP, stop móvel', '0', '$0'],
                ['Execução do Guard', 'Como fechamento: {feeStd} ou {feeGrowth}', '{exStd}'],
              ],
            },
          },
          { p: 'A taxa de builder é definida na ordem, então cada execução dela paga, seja maker ou taker: uma limitada GTC que fica no livro e é executada como maker ainda paga {feeStd}. Só a ordem somente maker que você mesmo envia com certeza não paga nada à RXN — ela ainda leva a marca da RXN com taxa 0, para que o volume apareça nos painéis públicos.' },
        ],
      },
      { h2: 'As taxas da Hyperliquid', id: 'hyperliquid' },
      { p: 'A Hyperliquid soma a dela: {hlTaker} para tirar liquidez, {hlMaker} para ficar no livro, menores quanto mais você opera.' },
      {
        more: 'Níveis, HIP-3 e modo de crescimento',
        body: [{ p: 'Essas são as taxas da Hyperliquid no primeiro nível de volume — menores conforme o seu volume de 14 dias cresce. Em um mercado HIP-3, a plataforma soma a própria parte à da Hyperliquid; no **modo de crescimento**, a Hyperliquid corta a taxa dela nesse mercado em cerca de 90%. A boleta sempre mostra a taxa do mercado em que você está. O financiamento é pago entre traders, não à RXN.' }],
      },
      { h2: 'Desconto de indicação da Hyperliquid', id: 'hl-referral' },
      { p: 'Entre em uma etapa no programa de indicação da Hyperliquid: pelas condições dela, {hlDiscount} a menos na taxa dela nos primeiros {hlDiscountUpTo}. A da RXN não muda.' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Uma vez, antes da sua primeira operação** — com o trading ativado e sem código nem volume na conta, o ticket oferece uma etapa: a ação própria da Hyperliquid `setReferrer` com o código da RXN. Ela não move dinheiro e não pode ser alterada depois; este navegador lembra o “Agora não”.',
              '**Quem assina é a sua chave RXN; a carteira não abre** — a maioria das carteiras não consegue assinar esse tipo de ação da Hyperliquid, e a Hyperliquid a aceita da chave que você aprovou para a sua conta. A RXN deixa a chave assinar só com o código da RXN e só quando você aperta o botão: ela nunca pode definir outro código.',
              '**De quem é o desconto** — é o programa da Hyperliquid, e quais ordens ele cobre é regra da Hyperliquid: pelas condições dela, o desconto sai da parte da Hyperliquid na taxa, e a Hyperliquid repassa {hlReferrerShare} do que fica com ela ao dono do código. A taxa de builder da RXN em cada ordem não muda.',
            ],
          },
        ],
      },
      { h2: 'Cashback', id: 'cashback' },
      { p: 'Cada operação pela RXN devolve a você {cashbackShare} da taxa própria da Hyperliquid em USDC. Resgate a partir de {cashbackMin} na [página de cashback](/rewards/cashback).' },
      {
        more: 'Como é contado e pago',
        body: [
          {
            ul: [
              '**Quais operações** — cada execução de uma ordem enviada pela RXN: o terminal, a mesa de scalping, os bots. Uma execução conta quando está no arquivo de builder da RXN na Hyperliquid, ou quando a RXN é o único builder que sua conta aprovou.',
              '**Quanto** — {cashbackShare} da parte da Hyperliquid na taxa dessa execução (a taxa inteira menos a taxa de builder da RXN). A taxa da RXN não muda, e o cashback sai dela. Uma taxa paga em um token que não é uma moeda em dólar, como a de uma compra spot, não gera cashback. Nunca mais de {cashbackCap} da taxa da própria RXN nessa execução.',
              '**Quando** — uma operação é contada em até dois dias, quando a Hyperliquid publica o arquivo de builder daquele dia.',
              '**Resgate** — a partir de {cashbackMin}, um resgate por vez. O pagamento é feito em USDC para a mesma carteira na Hyperliquid, e a página mostra cada resgate e sua transferência. Um resgate não precisa de assinatura: ele só é pago para a carteira que o ganhou.',
            ],
          },
        ],
      },
      { h2: 'Prioridade da ordem', id: 'priority' },
      { p: 'Na mesa Scalp, uma chave que passa suas ordens a mercado à frente na Hyperliquid por uma taxa que você vê antes de enviar.' },
      {
        more: 'Quanto custa e o que dá',
        body: [
          { p: 'A Hyperliquid passa uma ordem imediata à frente em troca de uma taxa de prioridade: cerca de {priorityMs} ms antes por ponto-base, até {priorityMax} — é a medição dela, não uma promessa. Escolha {prioritySteps} bps; a chave começa desligada, e volta a ficar assim depois de recarregar.' },
          { p: 'Ao lado da chave aparece a taxa inteira da ordem da sua boleta, em dólares e em HYPE, e o tempo que ela dá. A taxa é essa parte do que for executado, paga em HYPE do seu saldo de staking não delegado, e é queimada. A RXN não ganha nada com ela, e a taxa da RXN continua a mesma.' },
          { p: 'Antes de uma ordem sair, a linha diz se a prioridade vai junto. Se o seu HYPE não delegado não cobre a taxa deixando {priorityStake} HYPE, a linha avisa antes, e essa ordem vai sem prioridade.' },
          { p: 'A Hyperliquid só dá prioridade a uma conta no modo Padrão com pelo menos {priorityStake} HYPE de saldo de staking «delegável». Até a RXN ver quais HYPE isso conta, ela pede {priorityStake} HYPE delegados a validadores e mais {priorityStake} não delegados: com conta unificada ou margem de portfólio, ou com menos, a chave fica desligada e diz por quê.' },
          {
            ul: [
              'Se a Hyperliquid ainda recusar a prioridade, a mesma ordem sai de novo na hora sem ela, a linha avisa e a chave fica desligada até seu HYPE ser lido de novo.',
              'Enquanto outra ação sua, como uma mudança de alavancagem, está a caminho da Hyperliquid, mesmo enviada por um bot seu desta aba, uma ordem vai sem prioridade em vez de pagar por nada.',
              'Uma ordem do livro ou do gráfico pode ter tamanho diferente da boleta; a taxa da ordem que saiu aparece ao lado da linha.',
              'A RXN confere mais uma vez no exato momento em que a ordem assinada sai: se uma ação dessas saiu nesse meio-tempo, a mesma ordem é assinada de novo sem prioridade, e nenhuma taxa é contada.',
              'A taxa é contada sobre a mesma leitura da sua conta usada para o tamanho da ordem, com a alavancagem da sua posição nela.',
            ],
          },
          { p: 'A Hyperliquid também tira a prioridade enquanto qualquer outro tipo de ação da sua conta está a caminho, venha de onde vier, então a RXN lê a sua conta inteira na Hyperliquid, não só esta aba.' },
          {
            ul: [
              'Enquanto um TWAP roda nela, por um minuto após uma transferência ou outra ação fora de trading, enquanto outra aba, um bot ou um app age nela, ou antes de ela ser lida, as ordens vão sem prioridade e a linha diz por quê.',
              'Antes de você confirmar uma ordem pelo gráfico, a revisão diz se essa ordem leva prioridade e, se levar, a taxa dela (uma limite do gráfico fica no livro e vai sem ela); a ordem nunca sai com mais prioridade do que a revisão mostrou.',
              'A taxa é registrada quando a Hyperliquid aceitou a ordem e algo foi executado, sobre a parte executada. A Hyperliquid não informa o valor: é um cálculo da RXN, com a sua taxa e o preço do HYPE no momento em que a ordem saiu.',
              'Uma ordem recusada, reenviada sem prioridade ou que não executou nada não tem taxa registrada.',
              'Se o relógio da Hyperliquid não foi visto recentemente, o horário de uma transferência não pode ser medido só pelo relógio do seu aparelho, então as ordens vão sem prioridade até ele ser visto, e a linha diz isso.',
              'Se a Hyperliquid não responde e a RXN só fica sabendo de uma execução ao perguntar, a parte executada é contada ao preço com que a ordem saiu.',
            ],
          },
          { p: 'A prioridade vale para ordens a mercado e IOC que você envia da mesa Scalp sem TP/SL. Fechamentos, saídas, Guard e algoritmos seguem como antes. Não existe no Simulado.' },
        ],
      },
      { h2: 'Exemplos', id: 'examples' },
      { p: 'Uma ordem a mercado de {exSize}: {exTakerTotal}. Abrir e fechar, ambos a mercado: {exRoundTrip}.' },
      {
        more: 'Seis trades em dólares',
        body: [
          {
            table: {
              head: ['Trade', 'RXN', 'Hyperliquid', 'Total'],
              rows: [
                ['Ordem a mercado, {exSize} em BTC', '{exStd}', '{exHlTaker}', '{exTakerTotal}'],
                ['Abrir e fechar, ambos a mercado', '2 × {exStd}', '2 × {exHlTaker}', '{exRoundTrip}'],
                ['Limitada somente maker, {exSize}, executada', '$0', '{exHlMaker}', '{exHlMaker}'],
                ['Execução da perseguição, {exSize}', '{exAlgo}', '{exHlMaker}', '{exAlgoTotal}'],
                ['HIP-3 em modo de crescimento, {exSize}', '{exGrowth}', 'A do próprio mercado', 'Mostrado na boleta'],
                ['TWAP, {exSize}', '$0', 'Taker por fatia', '≈ {exHlTaker}'],
              ],
            },
          },
          { p: 'As taxas da Hyperliquid aqui são as do primeiro nível; as suas podem ser menores.' },
        ],
      },
      { h2: 'Todo o resto', id: 'other' },
      { p: 'Depósitos não pagam nada à RXN. Pontes, swaps e compras na AGG trazem a taxa da RXN na cotação que você assina.' },
      {
        more: 'Depósitos, saques, ponte, previsões',
        body: [
          {
            table: {
              head: ['O quê', 'RXN', 'Outros'],
              rows: [
                ['Depósito — qualquer rede (Relay)', '0', 'Taxa da Relay e taxa de rede, mostradas antes de você assinar; ativação de $1 da Hyperliquid em uma conta nova'],
                ['Depósito — Arbitrum · oficial', '0', 'Gas da Arbitrum em ETH'],
                ['Saque — qualquer rede (Relay)', '{bridgeBridge} USDC → USDC (em uma conta unificada pode ser {bridgeSwap}); {bridgeSwap} outros tokens', 'Taxa da Relay e taxa de rede'],
                ['Saque — Arbitrum · oficial', '0', 'Hyperliquid {hlWithdrawFee}'],
                ['/bridge — ponte do mesmo token', '{bridgeBridge} (em {exBridgeSize}: {exBridgeBridge})', 'Taxa da Relay, taxas de rede'],
                ['/bridge — swap', '{bridgeSwap} (em {exBridgeSize}: {exBridgeSwap})', 'Taxa da Relay, taxas de rede, impacto no preço'],
                ['/bridge — depósito na Hyperliquid', '0', 'Taxa da Relay, taxas de rede'],
                ['Previsões — HIP-4', '{hip4BuyFee} na compra e {hip4SaleFee} em uma venda que pode tirar liquidez; 0 em somente maker', 'Taxa spot da Hyperliquid na venda e na vitória'],
                ['Spot — venda · compra', '{feeStd} numa venda que pode tomar liquidez, 0 em Somente maker · nada na compra', 'Taxa de spot da Hyperliquid, do que você recebe'],
                ['Previsões — compra · venda AGG', '{aggFee} · 0', 'Taxa da plataforma, gas'],
                ['Simulado', 'Só dinheiro fictício', '—'],
              ],
            },
          },
          { p: 'A taxa da RXN em uma ponte ou swap faz parte da cotação da Relay: no token que você envia, mostrada como “Taxa da RXN” antes de você assinar.' },
        ],
      },
      { h2: 'Quando a RXN não cobra nada', id: 'none' },
      { p: 'Suas próprias ordens somente maker, TWAP, stops móveis, todo depósito e uma saída recusada por causa da taxa.' },
      {
        more: 'Os cinco casos',
        body: [
          {
            ul: [
              'Suas próprias ordens somente maker, TWAP e stops móveis.',
              'Todo depósito na sua conta da Hyperliquid e o saque oficial para a Arbitrum.',
              'Venda de cotas AGG.',
              'Uma saída recusada por causa da taxa — um fechamento, TP/SL, Guard ou Pânico — é reenviada sem ela.',
              'Enquanto a conta de builder da RXN tiver menos do que a regra de {builderMin} da Hyperliquid exige, as ordens seguem sem a taxa da RXN.',
            ],
          },
        ],
      },
      { h2: 'O endereço de builder da RXN', id: 'builder' },
      { p: 'Toda taxa da RXN em ordens na Hyperliquid vai para cá. Você aprova o teto uma vez, {builderCeiling}; a RXN cobra menos.' },
      {
        more: 'Onde qualquer pessoa pode conferir',
        body: [
          { code: '{builderAddress}' },
          { p: 'A taxa da RXN em pontes e swaps é uma taxa de app da Relay e, em compras na AGG, uma taxa de app da AGG: cada uma aparece na cotação antes de você assinar. Qualquer pessoa pode ver cada execução e cada taxa no explorer da Hyperliquid, nos arquivos públicos de builders e no DefiLlama.' },
          { p: '[Abrir no explorer da Hyperliquid](https://app.hyperliquid.xyz/explorer/address/0x4480dcf81d177a4295b4ff32393ebeda35bb02e2).' },
        ],
      },
      { h2: 'Quem recebe uma parte da taxa', id: 'builder-share' },
      { p: 'A Hyperliquid pode passar uma parte da taxa da RXN numa ordem a quem trouxe a operação. Você paga a mesma taxa.' },
      {
        more: 'Quem e quanto',
        body: [{ p: 'O autor que você segue, o criador do agente que colocou a ordem ou o parceiro que o trouxe: até cinco endereços por ordem, cada um um usuário da Hyperliquid.' }, { p: 'A Hyperliquid envia cada parte por si mesma, da taxa da execução. A RXN define o máximo que levam juntas, sempre abaixo da taxa inteira: a RXN fica com uma parte de cada uma.' }, { p: 'Se as partes definidas para uma ordem somarem mais do que isso, uma ordem que abre não é enviada e o ticket diz por quê.' },
        {
          ul: [
            'Um fechamento, TP e SL, qualquer ordem que só reduz e a venda de moedas spot ou de cotas de previsão que você tem continuam saindo, sem as partes.',
            'Quando uma mesma ação fecha e abre, como um passo do grid pode fazer, as ordens que fecham saem sozinhas e as que abrem ficam retidas, e o grid diz por quê. O piloto automático e «Seguir» só dizem que a ordem não foi colocada: não falam das partes.',
          ],
        }],
      },
      { h2: 'Vigilância da conta de builder', id: 'builder-watch' },
      { p: 'A Hyperliquid paga a taxa da RXN só enquanto a conta de builder tiver {builderMin}. A RXN vigia a conta e avisa o dono a tempo.' },
      { note: 'A vigilância está pronta, mas ainda não foi ativada.', tone: 'off', when: '!builderWatch' },
      {
        more: 'O que a vigilância verifica, e quando',
        body: [
          {
            ul: [
              'O valor da conta na Hyperliquid, a cada poucos minutos: abaixo de {watchWarn} o dono recebe um aviso, abaixo de {watchAlarm} um alarme; o mesmo aviso volta no máximo a cada {watchRepeat} horas. Uma conta fora do modo padrão também é um alarme, seja qual for o saldo: a Hyperliquid só paga taxas de builder no modo padrão.',
              'A contagem do DefiLlama, todo dia: dois dias seguidos sem nada no DefiLlama enquanto a Hyperliquid pagava a RXN quer dizer que a listagem ficou em silêncio, e o dono é avisado.',
              'A posição da RXN entre os builders da Hyperliquid no DefiLlama, toda segunda de manhã (UTC): em um dia, 7 e 30 dias, ao lado da receita das posições {watchRungs}.',
            ],
          },
          { p: 'Ela só lê dados públicos, da Hyperliquid e do DefiLlama, e só escreve no Telegram do dono. Não move dinheiro: recarregar a conta é passo do dono.' },
        ],
      },
    ],
  },

  security: {
    title: 'Segurança e riscos',
    description: 'O que a RXN pode e não pode fazer com a sua conta — uma chave que opera e não saca — e os riscos de perpétuos, alavancagem e liquidação em palavras simples.',
    lead: 'O que a RXN pode e nunca pode fazer com sua conta, e os riscos dos perpétuos — leia antes do primeiro trade.',
    blocks: [
      {
        steps: [
          { title: 'Sua carteira aprova uma chave', text: 'Uma vez, em **Ativar trading**. Só a sua carteira move dinheiro.' },
          { title: 'A chave opera por você', text: 'Envia, altera e cancela ordens, por {keyDays} dias.' },
          { title: 'Desligue quando quiser', text: '**Desativar trading** substitui a chave na Hyperliquid na hora.' },
        ],
      },
      { scheme: 'key', labels: ['A chave da RXN pode', 'Operar: enviar, alterar, cancelar ordens', 'Ela nunca pode', 'Sacar ou mover seu dinheiro'], caption: 'A própria Hyperliquid recusa qualquer saque ou transferência que a chave assine.' },
      { h2: 'A chave da RXN', id: 'key' },
      { p: 'Uma **chave de agente** chamada “RXN”, criada e selada no seu navegador. Ela nunca sai do seu dispositivo.' },
      {
        more: 'Quanto tempo vale e onde fica guardada',
        body: [
          { p: 'Quando você toca em **Ativar trading**, sua carteira assina a aprovação da chave na Hyperliquid. A Hyperliquid deixa essa chave enviar, alterar e cancelar ordens e definir alavancagem — e recusa qualquer saque ou transferência que ela assine. Sua carteira continua sendo a única coisa que pode mover dinheiro.' },
          {
            ul: [
              'Ela vale por {keyDays} dias ({keyDefault}, a menos que você escolha outro prazo). No último dia, uma linha discreta abaixo da boleta mostra quando ela expira e oferece **Renovar**: uma assinatura, sem janela sobre o seu trabalho. A RXN não assina nada nos últimos 2 minutos.',
              'Ela é criada no seu navegador e selada ali com uma chave que o navegador não exporta; o servidor da RXN nunca a vê.',
              '**Desativar trading** no menu da conta a substitui na Hyperliquid na hora.',
              'No app para Windows, a chave selada fica no Credential Manager do Windows, e a chave que a abre, no armazenamento do próprio app: uma sem a outra não abre nada.',
            ],
          },
        ],
      },
      { h2: 'O que a RXN pode e não pode fazer', id: 'can' },
      { p: 'Saques, depósitos e pontes são assinados pela sua própria carteira, toda vez.' },
      {
        more: 'Pode e nunca pode, linha por linha',
        body: [
          {
            table: {
              head: ['A RXN pode', 'A RXN nunca pode'],
              rows: [
                ['Enviar, alterar e cancelar as ordens que você pede', 'Sacar ou transferir seu dinheiro'],
                ['Manter o Guard posicionado antes da liquidação', 'Guardar seu dinheiro ou a chave da sua carteira'],
                ['Mostrar sua conta, lida da Hyperliquid', 'Enviar novas ordens depois que você desliga a chave ou ela expira'],
                ['Cobrar a taxa dela em ordens na Hyperliquid até o teto que você aprovou', 'Cobrar mais que esse teto em uma ordem na Hyperliquid'],
              ],
            },
          },
          { p: 'A RXN confere cada etapa de uma ponte antes que sua carteira a veja. [O que a RXN confere](/docs/account#bridge).' },
        ],
      },
      { h2: 'Se a RXN sair do ar', id: 'down' },
      { p: 'Suas posições, ordens e stops do Guard ficam na Hyperliquid: veja e feche-os em app.hyperliquid.xyz.' },
      {
        more: 'O que para e o que continua',
        body: [{ p: 'Se o rxn.gg parar de responder, suas posições, ordens, TWAPs e stops do Guard continuam onde estão; abra app.hyperliquid.xyz com a mesma carteira. Um stop do Guard fica onde estava, mas deixa de acompanhar sua margem até a RXN voltar.' }],
      },
      { h2: 'Bots e agentes', id: 'automation' },
      { p: 'Um bot ou um agente só opera dentro de um mandato que você assina, com uma chave que nunca pode sacar.' },
      {
        more: 'O que protege você',
        body: [{ p: 'O mandato limita quanto ele pode perder, onde, com que alavancagem e até quando, e o motor da RXN recusa qualquer ordem fora dele. Uma saída nunca é bloqueada, e desligar a chave o para na hora. [O mandato](/docs/automation#mandate).' }],
      },
      { h2: 'Os riscos', id: 'risks' },
      { p: 'Alavancagem, liquidação, gaps na abertura, notícias, slippage e financiamento podem custar dinheiro a você.' },
      { note: 'Opere só com dinheiro que você pode perder. Resultados passados — seus ou de um agente — não são promessa.', tone: 'warn' },
      {
        more: 'Cada risco em palavras simples',
        body: [
          {
            table: {
              head: ['Risco', 'O que significa'],
              rows: [
                ['Alavancagem', 'A {exLeverage}, um movimento de {exMove} contra você é toda a sua margem. Acima de {consentAbove}, a boleta pede que você confirme que entende.'],
                ['Liquidação', 'Se a margem cair ao nível de manutenção, a Hyperliquid fecha a posição e a margem é perdida. Na margem cruzada, uma perda pode atingir toda a sua conta.'],
                ['Gaps', 'Ações continuam sendo negociadas na Hyperliquid quando a bolsa delas está fechada; na abertura, ou em um mercado rápido, o preço pode saltar além de um stop ou do Guard.'],
                ['Eventos', 'Balanços, inflação e decisões do Fed movem preços em segundos. O calendário avisa; ele não faz previsões.'],
                ['Slippage', 'Uma ordem a mercado é executada aos preços do livro; em um livro com pouca liquidez, o preço médio pode ser pior que o da tela.'],
                ['Financiamento', 'Manter uma posição custa ou rende financiamento a cada hora; contra você, ele se acumula.'],
                ['Plataformas HIP-3', 'Mercados lançados por outras equipes têm fontes de preço, colateral e regras próprios; uma plataforma pode suspender ou alterar um mercado.'],
                ['Infraestrutura', 'Seu dinheiro está na Hyperliquid; depósitos e pontes passam pela Relay, pela Arbitrum e por outras redes; previsões, pela AGG e suas plataformas. Uma falha ali é um risco que a RXN não pode eliminar.'],
              ],
            },
          },
          { p: 'A divulgação completa de riscos está em [rxn.gg/risk](/risk); os termos, a política de privacidade e todas as outras páginas legais estão em [rxn.gg/legal](/legal).' },
        ],
      },
      { h2: 'Não é recomendação', id: 'advice' },
      { p: 'A RXN é um software. Nada no rxn.gg é recomendação financeira ou promessa de lucro: você decide cada trade.' },
      {
        more: 'O que isso abrange, e as sanções',
        body: [{ p: 'A documentação, a sugestão de alavancagem do calendário, uma chance em Previsões, o passaporte de um agente, um post do blog — nada disso é recomendação. A RXN verifica endereços na lista de sanções da OFAC antes de operar para eles; você é responsável pelas regras do lugar onde mora.' }],
      },
    ],
  },

  partners: {
    title: 'Para parceiros',
    description: 'Como a RXN ganha — taxas de builder na Hyperliquid, algoritmos, previsões e pontes —, o que é dividido com parceiros e como se conectar com links e widgets.',
    lead: 'Como a RXN ganha, o que divide, o que está no ar e como um parceiro se conecta — em números que você confere.',
    blocks: [
      {
        steps: [
          { title: 'Veja como a RXN ganha', text: 'Taxas sobre o que as pessoas fazem por ela, nunca sobre o que mantêm.' },
          { title: 'Confira você mesmo', text: 'Cada execução e cada taxa são públicas na Hyperliquid e no DefiLlama.' },
          { title: 'Conecte-se', text: 'Links, indicações e agentes: três formas de trazer traders.' },
        ],
      },
      {
        flow: [
          { title: 'Um trade na RXN', text: 'Uma ordem na Hyperliquid, com a taxa mostrada antes da assinatura.' },
          { title: 'Taxa de builder da RXN', text: '{feeStd} para o endereço público da RXN, na blockchain.' },
          { title: 'Divisão', text: '{partnerShare} para quem indicou, {creatorShare} para o criador de um agente, com ganho ou com perda.' },
        ],
        caption: 'A RXN não cobra nada em depósitos e nunca opera contra seus usuários.',
      },
      { h2: 'Como a RXN ganha', id: 'model' },
      { p: 'Taxa de builder em ordens na Hyperliquid e taxa de app em pontes, swaps e compras na AGG, mostradas antes de assinar.' },
      {
        more: 'Cada fonte e cada taxa',
        body: [
          { p: 'A RXN ganha taxas sobre o que as pessoas fazem por meio dela, e nada sobre o que elas mantêm em conta. Cada taxa é definida no código ou na implantação; as taxas em ordens na Hyperliquid vão para o endereço público de builder da RXN, as taxas de ponte e swap são taxas de app da Relay e as da AGG são taxas de app da AGG.' },
          {
            table: {
              head: ['Fonte', 'Taxa', 'Como é paga'],
              rows: [
                ['Perpétuos e ordens HIP-3', '{feeStd}; {feeGrowth} em mercados em modo de crescimento; 0 nas suas próprias ordens somente maker', 'Taxa de builder da Hyperliquid, para o endereço de builder da RXN'],
                ['Algoritmos (perseguição, escala)', '{feeAlgo} em execuções somente maker', 'Taxa de builder'],
                ['Previsões HIP-4', '{hip4BuyFee} em compras e {hip4SaleFee} em vendas que podem tirar liquidez', 'Taxa de builder'],
                ['Previsões AGG', '{aggFee} nas compras', 'Taxa de app da AGG'],
                ['Ponte e swap', '{bridgeBridge} na ponte, {bridgeSwap} no swap; depósitos 0', 'Taxa de app da Relay'],
              ],
            },
          },
          { p: 'Divisão: **{partnerShare}** da taxa da RXN para quem indicou cada trader, por {partnerMonths} meses (até {ambassadorMax} para embaixadores, por acordo com o dono da RXN), e **{creatorShare}** da taxa da RXN das rodadas de um agente para o criador dele, com ganho ou com perda, ambos semanalmente em USDC. A RXN não cobra nada em depósitos e não opera contra seus usuários.' },
          { p: 'A parte de quem indica conta só traders novos — uma carteira que já operou na RXN antes de entrar não traz nenhuma — e só taxas do arquivo diário da Hyperliquid com as taxas da RXN, que fecha por volta das 12:10 UTC.' },
        ],
      },
      { h2: 'O que está no ar', id: 'products' },
      { p: 'Cada recurso com seu status — no ar, acesso antecipado, no Simulado, em construção ou planejado — está no [mapa do produto](/docs/map).' },
      { note: 'Escrito para o rxn.gg em {docsDate}; cada capítulo lê o que está ligado no site onde é publicado.', tone: 'info' },
      { h2: 'Canais', id: 'channels' },
      { p: 'X, o blog de dados, busca em {languages} idiomas, indicações e criadores de agentes, cards de resultado compartilhados.' },
      {
        more: 'Cada canal',
        body: [
          {
            ul: [
              '**X** — @rxn_gg: o que a RXN constrói, o que já tem e o que vem por aí, cada post escrito e publicado à mão.',
              '**Telegram** — canal [@rxn_gg](https://t.me/rxn_gg) com novidades; chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) para perguntas e conversa.',
              '**Blog** — [rxn.gg/news](/news): matérias com dados em que o código confere cada número e uma pessoa aprova cada artigo.',
              '**Busca** — cada mercado e capítulo com página própria, dados estruturados e sitemap, em {languages} idiomas.',
              '**Indicações e criadores de agentes** — pessoas pagas em USDC pelo trading que trazem.',
              '**Cards de resultado compartilhados**, o app web e, conforme cada um for lançado, o bot do Telegram e os widgets de parceiros.',
            ],
          },
        ],
      },
      { h2: 'Sorteio no X', id: 'giveaway' },
      { p: 'Uma vez por mês em `rxn.gg/giveaway`: siga @RXN_GG no X, reposte o post do sorteio e mencione @RXN_GG. Uma participação por dia, grátis e sem precisar operar.' },
      { note: 'O sorteio ainda não está aberto neste site.', tone: 'off', when: '!giveaway' },
      {
        more: 'Como funciona',
        body: [
          {
            ul: [
              '**Participações** — a RXN não lê nada do X de forma automática e não dá pontos nem XP por nada feito no X. Os nomes de usuário são copiados à mão dos reposts e das respostas do post. Cada conta tem uma participação por dia; participar em outro dia vale mais uma.',
              '**A semente** — antes de o sorteio abrir, a RXN gera uma semente secreta e publica o hash SHA-256 dela na página, junto com o farol que o sorteio vai ler: uma rodada do drand (League of Entropy) que sai depois que a lista congela.',
              '**O congelamento** — 12 horas depois do último dia, a lista de participações congela: a partir daí nenhuma participação entra nem sai, e a lista inteira é publicada com o seu hash. 12 horas depois, o drand publica a rodada anunciada, um número aleatório que ninguém, nem a RXN, conhecia antes.',
              '**O sorteio** — o SHA-256 de “seed:beacon:listHash:k” escolhe o lugar k entre as participações das contas ainda não sorteadas. A semente é revelada no sorteio; a fórmula e uma verificação curta em Python estão na página: quem tiver a lista chega ao mesmo ganhador.',
              '**A ata** — cada etapa (abertura, as participações de um dia, um lote desfeito, uma conta fora com o motivo, o congelamento, o sorteio) é um registro na página, e cada registro traz o hash do anterior.',
              '**O ganhador** — anunciado por @RXN_GG, que pede um endereço de carteira em uma resposta no X. A RXN nunca pede frase de recuperação, chave ou pagamento.',
              '**Fora depois do sorteio** — Depois do sorteio, um ganhador só sai pelo que qualquer um pode conferir no X: sem resposta em 7 dias, o prêmio recusado ou a própria palavra de que mora onde o sorteio não vale; o lugar passa para o próximo sorteado. Nos dois últimos casos, o post do ganhador, feito depois de o sorteio abrir, aparece com link na página, ao lado do lugar que passou adiante.',
            ],
          },
          { p: 'Não vale onde a RXN não é oferecida ([Jurisdições Restritas](/restricted)). A partir de 18 anos, uma conta por pessoa; a equipe da RXN não pode ganhar. O prêmio é informado na página assim que for definido. Não é patrocinado, endossado nem administrado pelo X.' },
        ],
      },
      { h2: 'Programa de criadores', id: 'creators' },
      { p: 'Em `rxn.gg/creators`: um criador recebe por cada trader que entra pelo seu link e opera em 2 dias diferentes, nunca por post.' },
      { note: 'O programa de criadores ainda não está aberto neste site.', tone: 'off', when: '!creatorProgram' },
      {
        more: 'Como funciona',
        when: 'creatorProgram',
        body: [
          {
            ul: [
              '**Inscrição** — no painel de parceiro em `rxn.gg/referrals`, com a carteira do seu link de parceiro: seu canal principal, o país onde você mora e um contato, assinados como texto (sem transação). A RXN responde lá.',
              '**O que conta** — um trader que entrou pelo seu link depois que você foi aceito e operou pela RXN em 2 dias UTC diferentes. Seus próprios trades nunca contam, nem uma entrada que as regras do programa de parceiros cancelem.',
              '**O que você recebe** — um valor fixo em USDC por cada trader que conta, escrito no seu contrato e pago manualmente uma vez por mês, além da parte de parceiro que todo link de parceiro tem. Nunca por post, visualização ou curtida.',
              '**Regras** — no X, um post com seu link leva o selo Paid Partnership do X, e no X o programa não está aberto a criadores da União Europeia ou da Austrália. TikTok e YouTube Shorts: só vídeos seus. Nenhuma promessa de lucro.',
            ],
          },
        ],
      },
      { h2: 'Riscos para o modelo', id: 'model-risks' },
      { p: 'A receita da RXN depende de regras que ela não define, e o volume acompanha os mercados. A RXN não publica projeções.' },
      {
        more: 'Quais regras',
        body: [{ p: 'A taxa de builder da Hyperliquid e a regra de {builderMin}, as taxas de app da Relay e da AGG e os mercados que as plataformas HIP-3 escolhem listar. As regras sobre perpétuos e mercados de previsão variam de país para país e podem mudar.' }],
      },
      { h2: 'Números que você pode conferir', id: 'numbers' },
      { p: 'Cada execução e taxa pelo endereço de builder da RXN, nos arquivos públicos da Hyperliquid e no DefiLlama.' },
      {
        more: 'O que mais é público',
        body: [
          { code: '{builderAddress}' },
          { p: 'A RXN não publica aqui contagens de usuários nem projeções. Qualquer pessoa pode verificar cada execução e taxa nos arquivos públicos de builders e no explorer da Hyperliquid, e no indexador da Hyperliquid do DefiLlama; os pontos e rankings no rxn.gg; o passaporte de cada agente a partir das execuções.', when: 'season' },
          { p: 'A RXN não publica aqui contagens de usuários nem projeções. Qualquer pessoa pode verificar cada execução e taxa nos arquivos públicos de builders e no explorer da Hyperliquid, e no indexador da Hyperliquid do DefiLlama, e o passaporte de cada agente a partir das execuções.', when: '!season' },
        ],
      },
      { h2: 'Integre', id: 'integrate' },
      { p: 'Links que abrem um mercado ou preenchem a boleta, links de parceiro para o crédito de indicação e MCP para agentes.' },
      {
        more: 'Links, atribuição e agentes',
        body: [
          {
            ul: [
              '**Links** — `rxn.gg/trade?market=BTC` abre um mercado; `rxn.gg/trade?market=xyz:TSLA`, um mercado HIP-3. Um link de bot como `?market=BTC&side=long&margin=50&lev=5` preenche a boleta e não envia nada. [Links](/docs/developers#links).',
              '**Atribuição** — `?ref=<word>` marca de onde veio uma visita (um lugar, nunca uma pessoa); o crédito de indicação vem só por um link de parceiro `rxn.gg/r/<word>`, então mande os traders para lá primeiro.',
              '**Agentes** — o servidor MCP da RXN, em acesso antecipado (o pacote ainda não foi publicado; para testar antes, escreva pelo [Suporte](/support)): {mcpTools} ferramentas de leitura e trading por um mandato que você assina. [Servidor MCP](/docs/developers#mcp).',
              '**Criadores de agentes** — publique um agente e receba {creatorShare} da taxa da RXN das rodadas dele, com ganho ou com perda. [Criar um agente](/docs/build).',
            ],
          },
        ],
      },
      { h2: 'Widgets', id: 'widgets' },
      { p: 'Um mercado ao vivo, um screener ou um botão para negociar no seu próprio site, cada um levando à RXN com o seu código de parceiro.' },
      { note: 'Os widgets ainda não estão ativos no rxn.gg: o construtor aparece no painel assim que forem ligados.', tone: 'off', when: '!embed' },
      {
        more: 'Os widgets, o seu código e o que mostram',
        body: [
          {
            ul: [
              '**Cinco widgets** — um botão «Negociar na RXN», um cartão de mercado com preço, financiamento, contratos em aberto e volume, um mini screener de uma classe, os eventos HIP-3 da semana e o Índice de fim de semana RXN; escuros, claros ou como o aparelho do visitante, em {languages} idiomas.',
              '**Seu código** — monte-os no seu painel em [rxn.gg/referrals](/referrals): cada clique passa pelo seu link de parceiro, e as visitas vindas de widgets aparecem como «Widget» nas suas fontes.',
              '**Uma linha** — copie um frame (`<iframe>`) para um site, um link simples ou um selo em HTML ou Markdown para lugares que não aceitam frames.',
              '**Só leitura** — um widget mostra dados públicos da Hyperliquid com o horário em que foram lidos; não roda scripts nem guarda carteira ou chave. Cada botão abre a RXN em uma nova aba, onde você revisa a ordem e assina por conta própria.',
            ],
          },
          { p: '**Arena** — um sexto widget: os líderes da arena de agentes nesta temporada e o caminho para a tabela completa.', when: 'arena' },
          { p: '**Eventos de previsão** — a chance de um evento, sua última semana numa pequena linha e “Negociar na RXN” com o seu código; a linha é copiada na página do evento, em “Incorporar”.', when: 'predictEmbed' },
          { p: '**Eventos de previsão** — a chance de um evento, sua última semana numa pequena linha e “Negociar na RXN” com o seu código; a linha é copiada na página do evento, em “Incorporar”. Ainda não está ativado na rxn.gg.', when: '!predictEmbed' },
        ],
      },
      { h2: 'Páginas para plataformas', id: 'dex-pages' },
      { p: 'Uma página para cada plataforma HIP-3: seus mercados, volume, contratos em aberto, modo de crescimento, oráculo, horário e listagens mais novas.' },
      { note: 'As páginas de plataformas ainda não estão ligadas na rxn.gg.', tone: 'off', when: '!dex' },
      {
        more: 'O que cada página mostra',
        body: [
          {
            ul: [
              '**Endereço** — `rxn.gg/dex/<name>`, o nome curto da plataforma como a Hyperliquid o escreve (`rxn.gg/dex/xyz`). Uma plataforma sem nenhum mercado em negociação não tem página.',
              '**Mercados** — os dez mais movimentados primeiro e o resto a um toque, em Todos; cada um com preço, variação em 24 h, volume, funding e contratos em aberto, uma marca onde a taxa difere da maioria da plataforma (modo de crescimento ou padrão) e seu próprio botão Negociar para o terminal.',
              '**Listagens mais novas** — os quatro mercados mais novos da plataforma pela numeração dela, com o dia do primeiro candle diário de cada um na Hyperliquid; os que começaram a ser negociados nos últimos 30 dias levam a marca Novo.',
              '**Horário** — os livros da Hyperliquid funcionam 24/7; para mercados que seguem uma ação dos EUA, se a bolsa dela está aberta agora.',
              '**Sobre a plataforma** — seu implantador, quem atualiza o oráculo e o recebedor das taxas, como a lista de plataformas da Hyperliquid os informa. Se a plataforma não define quem atualiza o oráculo, a Hyperliquid considera que é o implantador.',
              '**Para a equipe da plataforma** — widgets prontos dos seus mercados e um link de parceiro, só os que já funcionam na rxn.gg. Qualquer campanha conjunta com uma plataforma é combinada à parte.',
            ],
          },
        ],
      },
      { h2: 'Contato', id: 'contact' },
      { p: 'Escreva para a RXN pelo [Suporte](/support), onde estão todas as contas oficiais. Parcerias são acertadas apenas pelo dono da RXN.' },
    ],
  },

  faq: {
    title: 'FAQ e glossário',
    description: 'Respostas curtas sobre a RXN — custódia, chave, taxas, fins de semana, Guard, previsões, agentes, bots, pontos — e cada termo dos perpétuos explicado.',
    lead: 'Respostas às dúvidas mais comuns, o que a RXN ainda não tem e os termos dos perpétuos em linguagem simples.',
    blocks: [
      { h2: 'Perguntas', id: 'questions' },
      {
        faq: [
          { q: 'A RXN fica com o meu dinheiro?', a: ['Não. Seu dinheiro está na sua própria conta da Hyperliquid, vinculada à sua carteira. A RXN nunca o recebe e não pode movimentá-lo. [Onde fica seu dinheiro](/docs#money).'] },
          { q: 'A chave da RXN pode sacar meus fundos?', a: ['Não. A Hyperliquid recusa qualquer saque ou transferência que a chave assine. Ela só pode enviar, alterar e cancelar ordens e definir alavancagem, por {keyDays} dias, e você pode desligá-la a qualquer momento.'] },
          { q: 'Preciso de carteira para olhar?', a: ['Não. Todos os mercados, gráficos e livros estão ao vivo sem carteira, e o Simulado opera {practiceBalance} em dinheiro fictício a preços ao vivo.'] },
          { q: 'Quanto custa um trade?', a: ['RXN: {feeStd} em uma ordem que pode tirar liquidez, 0 na sua própria ordem somente maker. Hyperliquid: {hlTaker} taker, {hlMaker} maker no primeiro nível. Em {exSize}, uma ordem a mercado custa cerca de {exTakerTotal}. [Taxas](/docs/fees).'] },
          { q: 'Posso operar ações num domingo?', a: ['Sim. Os mercados HIP-3 de ações e índices dos EUA são negociados 24/7 na Hyperliquid, mesmo com a bolsa de Nova York fechada. Na abertura, o preço pode saltar além de um stop. [Horários e fins de semana](/docs/trading#hours).'] },
          { q: 'O que é o Guard?', a: ['Um stop automático que a RXN coloca na Hyperliquid para a posição inteira, a {guardWay} do caminho até o seu preço de liquidação. Ele vem ligado por padrão e fecha a posição antes da liquidação. Em um mercado rápido, o preço pode saltar além dele. [Guard](/docs/trading#guard).'] },
          { q: 'Quanta alavancagem posso usar?', a: ['Até o máximo que a Hyperliquid define para cada mercado. Acima de {consentAbove}, a boleta pede um consentimento.'] },
          { q: 'Como faço para depositar e sacar?', a: ['Deposite de qualquer rede pela Relay ou da Arbitrum pelo caminho oficial; a RXN não cobra taxa no depósito. Saque para qualquer rede pela Relay, ou para a Arbitrum pela taxa de {hlWithdrawFee} da Hyperliquid. [Conta e dinheiro](/docs/account).'] },
          { q: 'O que acontece se o rxn.gg sair do ar?', a: ['Suas posições e ordens continuam na Hyperliquid; gerencie-as em app.hyperliquid.xyz com a mesma carteira.'] },
          { q: 'Como as previsões pagam?', a: ['Uma cota paga $1 se o lado dela vencer e nada se perder; você pode vender antes do fim. [Previsões](/docs/predictions).'] },
          { q: 'Um agente de IA pode operar por mim?', a: ['Sim, dentro de um orçamento e de uma data final que você assina, com uma chave que não pode sacar. [Agentes](/docs/agents).'] },
          { q: 'A RXN tem bots ou copy trading?', a: ['Sim: um bot de grid, DCA e Trend, um piloto automático que os roda a partir do seu computador e o copy trading sob o seu próprio mandato; cada um roda também no Simulado. Quais deles operam com dinheiro real neste site, o [mapa do produto](/docs/map) diz. [Seguir um agente](/docs/agents#copy). [Automação e bots](/docs/automation).'] },
          { q: 'Os pontos valem dinheiro? Existe token?', a: ['Os pontos não têm valor em dinheiro, e as regras podem mudar. A RXN não promete token nem troca de pontos.'] },
          { q: 'A RXN é uma corretora ou uma exchange?', a: ['Nenhuma das duas. A RXN é um software que funciona na frente da Hyperliquid, uma exchange que roda na própria blockchain. A RXN não assume o outro lado dos trades nem define preços.'] },
          { q: 'Onde estão os termos e a divulgação de riscos?', a: ['Em [rxn.gg/legal](/legal): os termos, a política de privacidade e o resto; a divulgação completa de riscos está em [rxn.gg/risk](/risk).'] },
          { q: 'Quais carteiras funcionam?', a: ['Carteiras EVM no seu navegador — Rabby, MetaMask, Coinbase Wallet e outras. No celular, abra o rxn.gg no navegador do app da sua carteira.'] },
        ],
      },
      { scheme: 'key', labels: ['A chave da RXN pode', 'Operar: enviar, alterar, cancelar ordens', 'Ela nunca pode', 'Sacar ou mover seu dinheiro'], caption: 'A própria Hyperliquid recusa qualquer saque ou transferência que a chave assine.' },
      { h2: 'Ainda não disponível', id: 'not-yet' },
      { p: 'Tudo o que está em construção ou planejado, com o status, está no [mapa do produto](/docs/map). Nenhum token existe, e nenhum é prometido.' },
      { h2: 'Glossário', id: 'glossary' },
      { p: 'Cada termo dos perpétuos em linguagem simples, de basis a TWAP.' },
      {
        more: 'Abrir o glossário',
        body: [
          {
            terms: [
              { term: 'Futuro perpétuo (perp)', def: 'Um contrato sobre o preço de um ativo sem data de vencimento: você fica long ou short com alavancagem, e o financiamento mantém o preço dele perto do preço do ativo.' },
              { term: 'Long / Short', def: 'O long ganha quando o preço sobe; o short ganha quando ele cai.' },
              { term: 'Margem', def: 'O dinheiro que você coloca em uma posição. É o que você pode perder em uma posição isolada.' },
              { term: 'Alavancagem', def: 'Tamanho da posição em relação à margem. A {exLeverage}, {exMargin} de margem sustentam uma posição de {exSize}.' },
              { term: 'Isolada / Cruzada', def: 'A isolada arrisca só a margem da própria posição; a cruzada usa a conta inteira.' },
              { term: 'Liquidação', def: 'O fechamento, pela Hyperliquid, de uma posição cuja margem caiu ao nível de manutenção; a margem é perdida.' },
              { term: 'Margem de manutenção', def: 'A margem mínima que uma posição precisa manter: metade da margem inicial na alavancagem máxima do mercado.' },
              { term: 'Preço de marcação', def: 'O preço que a Hyperliquid usa para PnL e liquidação, formado a partir de várias fontes para que um único negócio não consiga movê-lo.' },
              { term: 'Financiamento', def: 'Um pagamento a cada hora entre longs e shorts que mantém um perpétuo perto do preço do ativo.' },
              { term: 'Contratos em aberto (OI)', def: 'O tamanho total das posições abertas em um mercado.' },
              { term: 'Livro de ofertas', def: 'Todas as ordens de compra e venda em espera em cada preço.' },
              { term: 'Maker / Taker', def: 'A ordem de um maker fica no livro; a de um taker é executada contra ela na hora. Takers costumam pagar mais.' },
              { term: 'Somente maker (post-only)', def: 'Uma ordem limitada que só fica no livro e nunca tira liquidez. Enviada por você, não paga nada à RXN.' },
              { term: 'Slippage', def: 'A diferença entre o preço que você vê e o preço médio que você obtém.' },
              { term: 'TP / SL', def: 'Take profit e stop loss: ordens que fecham uma posição em um ganho ou em uma perda que você define.' },
              { term: 'Guard', def: 'O stop automático da RXN antes da liquidação, a {guardWay} do caminho até o preço de liquidação.' },
              { term: 'Taxa de builder', def: 'A forma da Hyperliquid de permitir que uma interface como a RXN cobre uma taxa sobre as ordens que envia, até um teto que você aprova.' },
              { term: 'Chave de agente', def: 'Uma chave que uma carteira aprova na Hyperliquid para operar por ela. Ela nunca pode sacar.' },
              { term: 'HIP-3', def: 'Mercados que outras equipes lançam na Hyperliquid — ações, índices, commodities, câmbio.' },
              { term: 'Modo de crescimento', def: 'Uma configuração HIP-3 em que a Hyperliquid reduz a taxa dela em um mercado; ali a RXN cobra {feeGrowth}.' },
              { term: 'HIP-4', def: 'Os mercados de resultado (previsão) da Hyperliquid.' },
              { term: 'Plataforma', def: 'A equipe que lança um mercado HIP-3, ou o lugar onde uma previsão é resolvida.' },
              { term: 'Conta unificada', def: 'Uma conta da Hyperliquid com um saldo spot por token, cujo USDC é a margem para os perpétuos.' },
              { term: 'Relay', def: 'Um serviço entre redes que a RXN usa para depósitos, saques, pontes e swaps.' },
              { term: 'AGG', def: 'Um serviço que encaminha uma ordem de previsão para a Polymarket e outras plataformas; a RXN mostra os eventos delas numa só aba.' },
              { term: 'MCP', def: 'Model Context Protocol: como um assistente de IA como o Claude usa as ferramentas da RXN.' },
              { term: 'Mandato', def: 'O que você assina para um agente ou um bot: o máximo que ele pode perder, os mercados, a alavancagem, a data final.' },
              { term: 'Piloto automático', def: 'A RXN rodando seus bots dentro do mandato deles: primeiro no seu computador, depois num servidor.' },
              { term: 'Copy trading', def: 'Repetir os trades de um líder na sua própria conta, com os seus próprios limites.' },
              { term: 'Basis', def: 'A diferença entre o preço de um perpétuo e o preço spot do mesmo ativo.' },
              { term: 'TWAP', def: 'Time-weighted average price (preço médio ponderado pelo tempo): uma ordem dividida em fatias ao longo do tempo.' },
              { term: 'Simulado', def: 'Trading com dinheiro fictício a preços ao vivo.' },
            ],
          },
        ],
      },
    ],
  },
};

export default docs;
