import type { Messages } from '../index.ts';

/** Contador de taxas em rxn.gg/portfolio: os últimos 30 dias e o resumo da semana. Só fatos: sem julgamentos e sem «opere mais». */
const meter = {
  month: 'Últimos 30 dias',
  week: 'Últimos 7 dias',
  since: 'Desde {day}',
  volume: 'Volume',
  fees: 'Taxas',
  funding: 'Financiamento',
  net: 'Resultado líquido',
  netNote: '{funding, select, part {negociações fechadas, após taxas; financiamento parcial} other {negociações fechadas, após taxas e financiamento}}',
  share: 'Taxas = {pct} do valor médio da conta ({value})',
  perDay: 'Trades por dia',
  closed: '{n, plural, one {# trade fechado} many {# trades fechados} other {# trades fechados}}',
  makerTaker: 'Maker · Taker',
  ofVolume: 'parcela do volume',
  guard: 'Guard acionado',
  times: '{n, plural, one {# vez} many {# vezes} other {# vezes}}',
  noneMonth: 'Nenhum trade nos últimos 30 dias.',
  noneWeek: 'Nenhum trade nos últimos 7 dias.',
  about: 'Como esses números são calculados',
  about1: 'Das suas execuções e do seu financiamento na Hyperliquid: os mesmos números do seu card de Resultados. Apenas posições fechadas.',
  about2: 'Taxas: todas as de perpétuos, da Hyperliquid e da RXN. Volume: o número da própria Hyperliquid, perpétuos e spot.',
  about3: 'Maker: sua ordem esperou no livro de ofertas. Taker: foi executada na hora contra o livro.',
  about4: 'Guard: o stop da RXN antes da liquidação. Acionado: fechou uma posição.',
  about5: 'Cada número é arredondado para o lado menos favorável a você.',
  about6: 'O Resultado líquido conta só negociações fechadas; o PnL acima também conta as posições abertas.',
} satisfies Messages['meter'];

export default meter;
