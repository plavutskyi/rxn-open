import type { Messages } from '../index.ts';

const leaderboard = {
  title: 'Рейтинг',
  past: 'Прошлые результаты не гарантируют будущих.',
  card: {
    kicker: 'СЕЗОН {season} · {metric, select, volume {ОБЪЁМ} other {PNL}} · {period, select, week {ЭТА НЕДЕЛЯ} month {ПОСЛЕДНИЕ 4 НЕДЕЛИ} other {СЕЗОН}}',
  },
  post: '{metric, select, volume {Объём {figure}} other {PnL {figure}}} на RXN {period, select, week {за неделю {week}} month {за последние 4 недели} other {за сезон {season} на сегодня}}: место #{rank} из {of}.',
  sub: 'Сезон {n} · трейдеры RXN',
  volume: 'Объём',
  pnl: 'PnL',
  week: 'Неделя',
  month: 'Месяц',
  season: 'Сезон',
  table: 'Таблица',
  period: 'Период',
  search: 'Поиск кошелька 0x…',
  searchLabel: 'Поиск кошелька',
  you: 'Вы',
  notOn: 'Пока нет в этой таблице',
  share: 'Поделиться',
  rank: 'Место',
  trader: 'Трейдер',
  showMore: 'Показать ещё',
  noMatch: 'В этой таблице нет подходящего кошелька.',
  noOne: 'В этой таблице пока никого нет.',
  ranked: 'В рейтинге: {n}',
  top: 'Топ-{shown} из {of}',
  how: 'Как считается',
  rule1: 'Объём — то, что вы проторговали через RXN. Неделя, в которой правила баллов пометили десятую часть ваших собственных исполнений или больше, не засчитывается.',
  rule2: 'PnL — доллары каждой недели, прошедшей в недельную таблицу PnL: $1000 на счёте, $25 000 оборота на RXN, 5 закрывающих сделок в 2 разных дня, плечо никогда не выше 20×.',
  rule3: '«Месяц» — последние четыре недели сезона; «Сезон» — все недели на сегодня. Обновляется раз в неделю, после подсчёта недели.',
  rule4: 'Считается по публичным данным Hyperliquid о сделках RXN.',
  notYetLine: 'Торгуйте на RXN на этой неделе, чтобы попасть в первые таблицы: объём и PnL.',
  openTerminal: 'Открыть терминал',
} satisfies Messages['leaderboard'];

export default leaderboard;
