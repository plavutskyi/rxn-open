/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'Trades',
  lead: 'Seus próprios trades, cada um com o mercado na entrada.',
  device: 'Suas notas ficam só neste dispositivo.',
  empty: 'Nenhum trade seu nos últimos 30 dias.',
  more: 'Ver mais',
  open: 'Aberto',
  capped: 'A Hyperliquid fornece as últimas 2.000 execuções: trades mais antigos não estão aqui.',
  partial: 'Alguns dados de mercado não carregaram: esses registros dizem «Não lido».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'sem financiamento',
  noFunding: 'Parte do financiamento não carregou: esses trades são após taxas, sem financiamento. Carrega na sua próxima visita.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Carregando o financiamento: até lá, resultados após taxas.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Alguns mercados de outras plataformas: após taxas, sem financiamento — a Hyperliquid não o fornece por inteiro.',
  entry: 'Preço de entrada',
  funding: 'Financiamento',
  fundingRate: '{rate} por hora',
  trend: 'Tendência',
  frames: {
    h1: '1 h',
    h4: '4 h',
    d1: '1 d',
  },
  way: {
    up: 'Alta',
    down: 'Baixa',
    flat: 'Lateral',
    unread: 'Não lido',
  },
  align: {
    with: 'A favor da tendência',
    against: 'Contra a tendência',
    mixed: 'Misto',
    unread: 'Não lido',
  },
  checks: {
    AGAINST_TREND: 'Contra a tendência',
    REENTRY_AFTER_GUARD: 'Reentrada após o Guard',
    TOPUP_AFTER_LIMIT: 'Depósito após o limite diário',
    OVERNIGHT: 'Aberto durante a noite',
  },
  plan: 'Plano',
  noPlan: 'Sem plano',
  why: {
    trend: 'Tendência',
    level: 'Nível',
    news: 'Notícia',
    other: 'Outro',
  },
  planLine: '{why} · stop {stop} · risco {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Resultado',
  resultLine: {
    funded: 'PnL {pnl} · taxas {fees} · financiamento {funding}',
    reading: 'PnL {pnl} · taxas {fees} · financiamento carregando',
    unread: 'PnL {pnl} · taxas {fees} · financiamento não carregado',
    hip3: 'PnL {pnl} · taxas {fees} · a Hyperliquid não fornece por inteiro o financiamento deste mercado',
  },
  news: 'Notícias daquela hora',
  noNews: 'Sem manchetes naquela hora',
  note: 'Minha nota',
  add: 'Adicionar nota',
  edit: 'Editar',
  save: 'Salvar',
  cancel: 'Cancelar',
  placeholder: 'Por que entrei, o que vi',
  notSaved: 'Este navegador não guarda nada: a nota dura só esta visita.',
  mirror: {
    title: 'Esta semana',
    with: 'A favor da tendência',
    against: 'Contra a tendência',
    afterGuard: 'Após o Guard',
    kept: 'Plano cumprido',
    broken: 'Plano quebrado',
    mixed: 'Misto',
    unread: 'Não lido',
    closed: 'Fechados',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} sem financiamento',
    reading: 'carregando financiamento',
    planPending: 'quando o financiamento carregar',
    open: 'Abertos',
    none: 'Nenhum trade fechado nesta semana.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Não contados: {count} fechados nesta semana, abertos há mais de 30 dias ou antes da execução mais antiga lida.',
    before: 'A Hyperliquid fornece as últimas 2.000 execuções: esta semana antes de {date} não é contada.',
    about: 'Como a semana é contada',
    about1: 'A favor da tendência: na entrada, 1 h, 4 h e 1 d iam na direção do trade. Contra: os três ao contrário. Misto: o resto.',
    about2: 'Após o Guard: aberto depois que o Guard fechou o mesmo mercado e lado duas vezes em 6 horas.',
    about3: 'Trades fechados nesta semana, de segunda a domingo pelo relógio deste dispositivo, e o resultado após taxas e financiamento.',
    about3Fees: 'Trades fechados nesta semana, de segunda a domingo pelo relógio deste dispositivo, e o resultado após taxas; o financiamento só onde carregou.',
    about4: 'Uma tendência é o que o preço fez, não uma previsão.',
    // {times}: «1.5».
    about5: 'Plano quebrado: um trade aberto com plano passou do tamanho do plano ou perdeu mais de {times}× o risco do plano.',
  },
};

export default journal;
