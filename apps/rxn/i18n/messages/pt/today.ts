/**
 * Today, rxn.gg/today, in Brazilian Portuguese: every key of `en/today.ts`, the same values in braces. Plain
 * words a newcomer reads at a glance; never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: 'Hoje: o que acompanhar no mercado',
  metaDescription: 'O mercado em uma linha, os eventos de hoje e de amanhã e os mercados que valem uma olhada. Escolha de um a três para o seu dia.',
  title: 'Hoje',
  lead: 'O mercado em uma linha, os eventos do dia e os mercados que valem uma olhada. Escolha de um a três para o seu dia.',
  // {time}: «09:14».
  readAt: 'Lido às {time}',
  readAgain: 'Ler de novo',
  reading: 'Lendo o mercado…',
  offline: 'Sem conexão com a Hyperliquid: os números voltam junto com ela.',
  fullScreener: 'Rastreador completo',
  mood: {
    label: 'O mercado',
    up: 'A maioria dos mercados sobe',
    down: 'A maioria dos mercados cai',
    mixed: 'Não há direção comum',
    selective: 'seja seletivo hoje',
    // {pct}: «62%».
    breadth: '{pct} dos mercados em alta',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: 'Mais apostas na alta: {market}, os longs pagam {rate} por hora',
    fundingShorts: 'Mais apostas na queda: {market}, os shorts pagam {rate} por hora',
  },
  events: {
    label: 'Eventos',
    none: 'Nenhuma divulgação ou relatório agendado para hoje ou amanhã',
    failed: 'Não foi possível ler os eventos do dia.',
    retry: 'Tentar de novo',
    cpi: 'Inflação dos EUA (CPI)',
    jobs: 'Relatório de emprego dos EUA',
    fomc: 'Decisão de juros do Fed',
    eia: 'Estoques de petróleo dos EUA',
    opec: 'Reunião da OPEP',
    // {market}: «NVDA».
    earnings: 'Resultados da {market}',
    // {n}: «2».
    more: '+{n} mais',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: 'hoje',
    tomorrow: 'amanhã',
    // {time}: «16:30».
    todayAt: 'hoje às {time}',
    tomorrowAt: 'amanhã às {time}',
    pre: 'antes da abertura nos EUA',
    post: 'após o fechamento nos EUA',
    todayPre: 'hoje antes da abertura nos EUA',
    todayPost: 'hoje após o fechamento nos EUA',
    tomorrowPre: 'amanhã antes da abertura nos EUA',
    tomorrowPost: 'amanhã após o fechamento nos EUA',
  },
  picks: {
    title: 'Vale uma olhada hoje',
    note: 'Ordenados por atividade: volume, movimento, financiamento e níveis. Não é sinal de compra ou venda.',
    empty: 'O mercado está calmo: nada se destaca agora. Ser seletivo também é um plano.',
    why: {
      // {when}: «today after the US close».
      earnings: 'Divulga resultados {when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind} {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: 'Está {pct} acima de um nível tocado {n, plural, one {# vez} many {# vezes} other {# vezes}}',
      levelAbove: 'Está {pct} abaixo de um nível tocado {n, plural, one {# vez} many {# vezes} other {# vezes}}',
      levelAt: 'Está exatamente em um nível tocado {n, plural, one {# vez} many {# vezes} other {# vezes}}',
      // {rate}: «0.031%».
      crowdedShort: 'Muitos apostam na queda: os shorts pagam {rate} por hora',
      crowdedLong: 'Muitos apostam na alta: os longs pagam {rate} por hora',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: 'Sobe {pct} em 24 horas com {volume} negociados',
      moveDown: 'Cai {pct} em 24 horas com {volume} negociados',
      // {pct}: «5.2%».
      ownUp: 'Anda por conta própria: {pct} à frente do BTC hoje',
      ownDown: 'Anda por conta própria: {pct} atrás do BTC hoje',
      // {x}: «3.1».
      burst: 'Volume em {x} vezes o ritmo habitual neste momento',
      // {volume}: «$310M».
      busy: 'Um dos mercados mais movimentados hoje: {volume} negociados',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: 'A alta se desfaz abaixo de {price}',
      fall: 'A queda se desfaz acima de {price}',
      support: 'O nível cede abaixo de {price}',
      resistance: 'O nível cede acima de {price}',
      // {low}: «$176.20»; {high}: «$184.90».
      range: 'Últimas 4 horas: {low} – {high}',
    },
    edgeWhy: {
      rise: 'o menor preço das últimas 4 horas',
      fall: 'o maior preço das últimas 4 horas',
      support: 'a borda inferior do nível',
      resistance: 'a borda superior do nível',
    },
    edgeWait: 'Lendo as velas…',
    edgeNone: 'Ainda sem um limite claro',
    add: 'Adicionar ao meu dia',
    added: 'Na lista de hoje',
    // {max}: «3».
    full: 'Lista cheia ({max})',
    details: 'Detalhes',
    figures: {
      volume: 'Volume 24h',
      funding: 'Financiamento por hora',
      oi: 'Contratos em aberto',
      activity: 'Índice de atividade',
      range: 'Faixa do dia',
    },
    open: 'Abrir no terminal',
    // {market}: «NVDA».
    chart: '{market}: preço nas últimas 24 horas',
  },
  list: {
    title: 'Lista de hoje',
    // {n}: «2»; {max}: «3».
    count: '{n} de {max}',
    empty: 'Adicione de um a três mercados da leitura. Neste dispositivo, eles ficam fixados com ★ no terminal e na mesa de scalping.',
    pinned: 'Fixados com ★ no terminal e na mesa de scalping, neste dispositivo.',
    // {n}: «5».
    many: 'Sua lista tem {n}: o dia rende mais com um a três.',
    // {market}: «NVDA».
    remove: 'Remover {market}',
    start: 'Começar no terminal',
    desk: 'Abrir a mesa de scalping',
  },
  rules: {
    title: 'Minhas regras de hoje',
    connect: 'Conecte uma carteira para ver suas regras: elas ficam guardadas por carteira neste dispositivo.',
  },
  disclaimer: 'Os números são dados ao vivo da Hyperliquid, calculados pelo motor da RXN. Não é recomendação de compra ou venda; nenhum resultado é prometido.',
};

export default today;
