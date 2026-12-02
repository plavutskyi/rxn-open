import type { Messages } from '../index.ts';

/** rxn.gg/leaderboard, in Brazilian Portuguese. A week's PnL is a record of the past — never a promise. */
const leaderboard = {
  title: 'Ranking',
  past: 'Resultados passados não são garantia de resultados futuros.',
  card: {
    kicker: 'TEMPORADA {season} · {metric, select, volume {VOLUME} other {PNL}} · {period, select, week {ESTA SEMANA} month {ÚLTIMAS 4 SEMANAS} other {TEMPORADA}}',
  },
  post: '{metric, select, volume {{figure} negociados} other {{figure} de PnL}} na RXN {period, select, week {na semana {week}} month {nas últimas 4 semanas} other {na temporada {season} até agora}}: posição #{rank} de {of}.',
  sub: 'Temporada {n} · traders da RXN',
  volume: 'Volume',
  pnl: 'PnL',
  week: 'Semana',
  month: 'Mês',
  season: 'Temporada',
  table: 'Tabela',
  period: 'Período',
  search: 'Buscar carteira 0x…',
  searchLabel: 'Buscar carteira',
  you: 'Você',
  notOn: 'Ainda não está nesta tabela',
  share: 'Compartilhar',
  rank: 'Posição',
  trader: 'Carteira',
  showMore: 'Mostrar mais',
  noMatch: 'Nenhuma carteira desta tabela corresponde.',
  noOne: 'Ninguém nesta tabela ainda.',
  ranked: '{n} no ranking',
  top: 'Top {shown} de {of}',
  how: 'Como é calculado',
  rule1: 'Volume é o que você negociou pela RXN. Uma semana em que as regras de pontos sinalizaram um décimo ou mais das suas próprias execuções não é contada.',
  rule2: 'O PnL soma os dólares de cada semana que se qualifica para a tabela semanal de PnL: $1.000 na conta, $25.000 negociados na RXN, 5 execuções de fechamento em 2 dias diferentes e alavancagem nunca acima de 20×.',
  rule3: 'Mês são as últimas quatro semanas da temporada; Temporada são todas as semanas até agora. Atualizado uma vez por semana, depois que a semana é apurada.',
  rule4: 'Contado a partir dos dados públicos da Hyperliquid sobre as execuções da RXN.',
  notYetLine: 'Opere na RXN esta semana para entrar nas primeiras tabelas: volume e PnL.',
  openTerminal: 'Abrir o terminal',
} satisfies Messages['leaderboard'];

export default leaderboard;
