import type { Messages } from '../index.ts';

/** Words of landing, in Brazilian Portuguese. Honest words only: no promise of gain. */
const landing = {
  nav: {
    label: 'Principal',
    brand: 'RXN, topo da página',
    x: 'RXN no X',
    menu: 'Abrir menu',
    leaderboard: 'Ranking',
  },
  cta: {
    open: 'Abrir terminal',
    start: 'Começar a operar',
    demo: 'Experimentar o Simulado',
    openFull: 'Abrir o terminal',
    practice: 'Treinar no simulado',
    more: 'Ver mais',
  },
  invite: {
    line: 'Convite de {code}. Experimente primeiro o Simulado: Bitcoin a preços ao vivo, sem carteira.',
  },
  hero: {
    title: '<line>{market} {when, select, sat {num sábado} sun {num domingo} other {a qualquer hora}}.</line> <line>Sem folga.</line>',
    titlePlain: 'NVDA a qualquer hora. Sem folga.',
    rotate: 'NVDA · Ouro · Tesla · Petróleo · S&P 500',
    sub: 'Todos os mercados da Hyperliquid em um só terminal. Guard antes da liquidação, o custo todo antes do clique.',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {aberta} other {fechada}}',
    newYork: 'Nova York {time}',
    timeFallback: 'Seg 9:30',
    rxn: 'RXN aberta',
  },
  ticker: {
    label: 'Mercados ao vivo da Hyperliquid',
  },
  safety: {
    title: 'Terminal, sim.\nCustódia, não.',
    link: 'Como funciona a chave de trading',
    wallet: { tag: 'Sua carteira', title: 'Você assina tudo', line: 'Depósitos e saques acontecem só na Hyperliquid, assinados por você. Uma assinatura ativa uma chave de trading.' },
    terminal: { tag: 'Terminal RXN', title: 'Opera, nunca saca', line: 'Gráficos, livro, boleta e Guard. Ele usa uma chave que só opera e vale de {min} a {max} dias; depois você assina de novo.' },
    account: { tag: 'Conta na Hyperliquid', title: 'Seu dinheiro fica aqui', line: 'Sua margem e suas posições ficam na sua própria conta na Hyperliquid, no seu nome. O casamento das ordens e a compensação acontecem lá.' },
    signs: 'Assina a chave',
    sends: 'Envia ordens',
    fine: 'Operar tem risco: num mercado rápido, o Guard pode ser executado a um preço pior.',
    can: {
      title: 'A chave RXN pode',
      orders: 'Enviar e cancelar suas ordens',
      guard: 'Colocar um stop Guard',
      close: 'Fechar posições',
    },
    never: {
      title: 'Ela nunca pode',
      withdraw: 'Sacar fundos',
      transfer: 'Transferir fundos',
      outlive: 'Valer além de {max, plural, one {# dia} many {# dias} other {# dias}}',
    },
  },
  markets: {
    title: 'Todos os mercados.\nUm só screener.',
    shares: 'Ações e índices aqui são perpétuos que acompanham o preço, não ações de verdade.',
    seeAll: 'Ver todos os mercados',
    live: 'Ao vivo da Hyperliquid',
  },
  screener: {
    counts: {
      all: '{n, plural, one {mercado} many {mercados} other {mercados}}',
      stocks: '{n, plural, one {ação americana} many {ações americanas} other {ações americanas}}, 24/7',
      crypto: '{n, plural, one {perpétuo} many {perpétuos} other {perpétuos}} de cripto',
      other: '{n, plural, one {índices, commodities, câmbio e mais} many {índices, commodities, câmbio e mais} other {índices, commodities, câmbio e mais}}',
    },
    label: 'Mercados ao vivo da Hyperliquid',
    kinds: 'Tipo de mercado',
    tabs: { all: 'Todos', crypto: 'Cripto', stocks: 'Ações', indices: 'Índices', commodities: 'Commodities', fx: 'Câmbio' },
    kind: { crypto: 'Cripto', stocks: 'Ação', indices: 'Índice', commodities: 'Commodity', fx: 'Câmbio', preipo: 'Pré‑IPO', rates: 'Juros' },
    market: 'Mercado',
    price: 'Preço',
    change: '24h',
    volume: 'Volume 24h',
    funding: 'Financ. / h',
    loading: 'Lendo os mercados…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: 'Bitcoin', nvda: 'NVIDIA', gold: 'Ouro', sp500: 'S&P 500', eth: 'Ether', oil: 'Petróleo WTI', tsla: 'Tesla', eur: 'EUR/USD' },
  },
  weekend: {
    title: 'Aberto\nsábado e domingo.',
    hours: 'horas do fechamento de sexta à abertura de segunda. Ações, ouro e petróleo seguem negociando.',
  },
  clock: {
    dayShort: '{day, select, fri {Sex} sat {Sáb} sun {Dom} other {Seg}}',
    when: '{day} às {time}',
  },
  moments: {
    closed: {
      tag: '24/7',
      title: 'Wall Street fecha. A RXN, não.',
      line: 'Ações, ouro e petróleo continuam sendo negociados de madrugada e no fim de semana. A boleta avisa quando o pregão americano abre de novo.',
    },
    scalp: {
      tag: 'Scalping',
      title: 'Velas de um segundo às 3 da manhã.',
      line: 'Gráficos de tick e de um segundo, o livro e o times & trades — ao vivo enquanto a cidade dorme.',
    },
    guard: {
      tag: 'Guard',
      title: 'Seu stop fica de guarda.',
      line: 'Onde uma posição pode ser liquidada, o Guard a acompanha entre a sua entrada e a liquidação. Ligado por padrão.',
    },
    practice: {
      tag: 'Simulado',
      title: 'Ensaie com dinheiro fictício.',
      line: 'Os perpétuos da própria Hyperliquid a preços ao vivo, com a boleta do terminal e as taxas dela, antes de colocar o seu dinheiro.',
    },
    bell: {
      tag: 'Sua conta',
      title: 'O sino tocou. Você já está dentro.',
      line: 'O mesmo gráfico, o mesmo livro, a mesma conta, do fechamento de sexta à abertura de segunda.',
    },
  },
  figure: {
    times: '{n}×',
    upTo: 'até {n}×',
    days: '{n, plural, one {# dia} many {# dias} other {# dias}}',
    daysShort: '{n}d',
  },
  tools: {
    title: 'Feito para\no próximo tick.',
    scalp: {
      tag: 'Visão Scalping',
      title: 'Velas de um segundo. Negócios em cada preço.',
      alt: 'A visão Scalp do RXN: o livro de ofertas no passo da própria exchange, com os negócios em cada preço',
    },
    risk: {
      tag: 'Tamanho pelo risco',
      title: 'Escolha seu risco. A boleta calcula o tamanho.',
      result: '= {size}',
      stop: 'stop em {stop}',
    },
    guard: {
      tag: 'Guard',
      title: 'Um stop a {share} do caminho até a liquidação.',
      line: 'Colocado na própria Hyperliquid, em toda posição que pode ser liquidada. Ligado por padrão.',
      entry: 'Entrada',
      liq: 'Liq.',
    },
    chase: {
      tag: 'Perseguição e escalonadas',
      title: 'Ordens somente maker que seguem o preço.',
      alt: 'Perseguir em Mais opções do ticket do RXN: uma ordem post-only que segue o preço até um limite',
    },
    desk: {
      tag: 'Sua mesa',
      title: 'Monte uma vez. Fica salva.',
      alt: 'O terminal da RXN no computador: gráfico, livro de ofertas, negócios e boleta numa só tela',
    },
  },
  predictions: {
    eyebrow: 'Previsões',
    title: 'Opere o evento também.',
    open: 'Abrir Previsões',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'Ao vivo',
    loading: 'Lendo os mercados…',
    none: 'Agora não há preço ao vivo para mostrar. A lista completa está a um toque.',
  },
  cost: {
    title: 'Todo o custo\nantes do clique.',
    cap: 'A taxa da RXN é cobrada além da taxa da própria Hyperliquid. Ordens TWAP não pagam taxa da RXN.',
    more: 'Como a taxa funciona',
  },
  fees: {
    what: {
      standard: 'cripto e mercados padrão',
      growth: 'mercados em modo de crescimento, entre eles a maioria das ações',
      postOnly: 'ordens limitadas somente maker que você envia',
      algo: 'ordens somente maker de uma perseguição ou de uma ordem escalonada',
    },
  },
  calc: {
    title: 'Quanto a RXN cobraria?',
    size: 'Tamanho da posição',
    kind: 'Tipo de ordem',
    kinds: { standard: 'Mercado padrão', growth: 'Modo de crescimento', algo: 'Perseguição / escalonada', postOnly: 'Sua limitada somente maker' },
    fee: 'Taxa da RXN',
    of: '{rate} de {size}',
  },
  agents: {
    eyebrow: 'Agentes',
    early: 'Acesso antecipado',
    readOnly: 'Por enquanto só leitura',
    title: 'Dê um orçamento.\nNão as chaves.',
    figures: {
      tools: 'ferramentas para ler mercados',
      days: 'mandato mais longo',
      withdraw: 'formas de sacar',
    },
    mandate: {
      label: 'Um exemplo dos limites que você assina para um agente',
      head: 'Limites do agente',
      tag: 'Exemplo',
      loss: 'Limite de perda',
      size: 'Posições até',
      guard: 'Guard',
      guardValue: 'Antes de qualquer liquidação',
      note: 'Assinado uma vez pela sua carteira. Fechar é sempre permitido.',
    },
    board: {
      title: 'Ou escolha um do ranking',
      ranked: 'Classificados após {n} execuções reais',
      fresh: 'Novo',
      'funding-harvest': 'Qualquer mercado',
      'trend-rider': 'BTC e ETH',
      'earnings-guard': 'Perpétuos de ações americanas',
      'weekend-index': 'Perpétuo do S&P 500',
    },
    link: 'Ver agentes',
  },
  practice: {
    eyebrow: 'Simulado',
    title: 'Treine antes de operar de verdade.',
    line: '{balance} simulados nos perpétuos da própria Hyperliquid. Sem carteira.',
    figures: {
      balance: 'saldo simulado',
      replay: 'velocidade máxima do replay do mercado de ontem',
    },
  },
  partners: {
    title: 'Traga traders.\nGanhe {share} da taxa.',
    line: 'da taxa da RXN que seus indicados pagam, por {months, plural, one {# mês} many {# meses} other {# meses}} desde o primeiro trade deles.',
    fine: 'Só contam traders novos. Suas próprias carteiras, não.',
    steps: {
      share: { title: 'Compartilhe seu link' },
      trade: { title: 'Ele opera na RXN' },
      paid: { title: 'Você recebe em USDC' },
    },
    go: 'Abrir Indicações',
    creators: {
      tag: 'Criadores de agentes',
      line: 'da taxa da RXN que os trades do seu agente pagam, com ganho ou com perda. Classificado por execuções reais.',
      go: 'Criar um agente',
    },
  },
  blog: {
    eyebrow: 'Blog',
    title: 'Mercados em números.',
    all: 'Todos os posts',
    english: 'Em inglês',
    day: '{day} de {month} de {year}',
  },
  start: {
    title: 'Quatro passos até o seu primeiro trade.',
    connect: { title: 'Conecte', line: 'A carteira EVM que você já usa — Rabby, MetaMask ou qualquer outra.' },
    fund: { title: 'Adicione dinheiro', line: 'De qualquer rede, em cerca de um minuto. O dinheiro fica na sua própria conta da Hyperliquid.' },
    enable: { title: 'Ative o trading', line: 'Uma assinatura. Uma chave que opera e não saca.' },
    trade: { title: 'Opere', line: 'Tamanho pelo risco que você escolhe. Guard antes da liquidação, por padrão.' },
    paused: 'O trading abre em breve',
    pausedLine: 'Todos os mercados já estão ao vivo no terminal. Para olhar, não precisa de carteira.',
  },
  faq: {
    title: 'Perguntas',
    docs: 'Ler a documentação',
    money: {
      q: 'Onde fica o meu dinheiro?',
      a: 'Na sua própria conta na Hyperliquid, no seu nome. A RXN nunca guarda esse dinheiro. Depósitos e saques acontecem só na Hyperliquid, assinados pela sua carteira.',
    },
    key: {
      q: 'A chave RXN pode sacar?',
      a: 'Não. Ela pode operar; não pode sacar nem transferir, e vale de {min} a {max} dias. Os trades que ela abre ainda podem perder margem.',
    },
    wallet: {
      q: 'Preciso de carteira para olhar?',
      a: 'Não. Todos os mercados, o gráfico e o livro abrem sem carteira, e o Simulado dá {balance} para operar a preços ao vivo. Conecte só quando quiser operar com dinheiro real.',
    },
    cost: {
      q: 'Quanto custa?',
      a: 'A taxa da Hyperliquid mais a da RXN: {standard} em cripto e mercados padrão, {growth} em mercados em modo de crescimento, entre eles a maioria das ações, {algo} em ordens somente maker de uma perseguição ou de uma ordem escalonada e {postOnly} em ordens limitadas somente maker que você envia. A boleta mostra o total antes de você assinar.',
    },
    stocks: {
      q: 'As ações aqui são ações de verdade?',
      a: 'Não. São contratos perpétuos que acompanham o preço: sem propriedade, dividendos nem direito a voto.',
    },
    sunday: {
      q: 'Como dá para negociar ações num domingo?',
      a: 'Os perpétuos de ações em exchanges construídas sobre a Hyperliquid funcionam 24 horas por dia. Fora do pregão americano, o preço vem dos próprios livros de ofertas, então as variações e os spreads podem ser maiores. A boleta avisa quando o pregão americano abre de novo.',
    },
    guard: {
      q: 'Com o Guard, a saída é certa?',
      a: 'Não. O Guard é um stop na Hyperliquid, a {share} do caminho entre a entrada e a liquidação. Num mercado rápido, um stop pode ser executado a um preço pior.',
    },
    independent: {
      q: 'A RXN faz parte da Hyperliquid?',
      a: 'Não. A RXN é um terminal independente construído sobre a API pública da Hyperliquid. As ordens vão para a Hyperliquid e são executadas e compensadas lá.',
    },
  },
  final: {
    closed: 'Bolsa fechada.\nRXN aberta.',
    open: 'Bolsa aberta.\nA RXN também.',
  },
} satisfies Messages['landing'];

export default landing;
