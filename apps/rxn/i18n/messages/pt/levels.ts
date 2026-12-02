import type { Messages } from '../index.ts';

/** Níveis no gráfico do terminal: onde o preço virou, a faixa do dia, linhas de tendência e ordens grandes do livro. */
const levels = {
  label: 'Níveis',
  show: 'Níveis no gráfico',
  head: 'Onde o preço já virou, a faixa do dia, linhas de tendência e ordens grandes no livro. O que o preço fez, não uma previsão.',
  kinds: {
    levels: 'Níveis',
    day: 'Máxima e mínima do dia',
    lines: 'Linhas de tendência',
    big: 'Ordens grandes',
  },
  hints: {
    levels: 'Preços onde ele virou pelo menos duas vezes, em velas de 1h, 4h e 1d: os dois mais próximos acima e abaixo.',
    day: 'Hoje desde 00:00 UTC, como a Hyperliquid conta o dia.',
    lines: 'Uma linha inclinada por três viradas. O gráfico mostra onde ela está agora.',
    big: 'Um nível do livro várias vezes maior que os outros, a até {pct} do preço.',
  },
  line: {
    level: 'Nível · {n, plural, one {# toque} many {# toques} other {# toques}}',
    dayHigh: 'Máxima do dia',
    dayLow: 'Mínima do dia',
    support: 'Suporte da tendência {arrow}',
    resistance: 'Resistência da tendência {arrow}',
    bid: 'Ordem grande de compra {usd} · {pct} · {age}',
    ask: 'Ordem grande de venda {usd} · {pct} · {age}',
    bidCard: 'Ordem grande de compra {usd}',
    askCard: 'Ordem grande de venda {usd}',
  },
  age: {
    under: '<1 min',
    m: '{m} min',
    hm: '{h} h {m} min',
  },
  touches: '{n, plural, one {# toque} many {# toques} other {# toques}}',
  stands: 'está há {age}',
  eats: '≈{age} de negociação normal',
  now: 'Agora no gráfico',
  pick: 'O que mostrar',
  states: {
    off: 'Ative para ver os níveis deste mercado.',
    reading: 'Lendo velas…',
    waiting: 'Primeiro as negociações: níveis em instantes.',
    thin: 'Este mercado tem poucas negociações para níveis.',
    few: 'Este mercado ainda tem pouco histórico para níveis.',
    failed: 'A Hyperliquid não respondeu. Tentando de novo.',
    none: 'Nenhum nível perto do preço.',
    noBig: 'Agora não há ordem grande perto do preço.',
    noBook: 'Abra o livro de ofertas deste mercado para ver as ordens grandes.',
  },
  frames: {
    h1: '1h',
    h4: '4h',
    d1: '1d',
  },
} satisfies Messages['levels'];

export default levels;
