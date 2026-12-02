import type { Messages } from '../index.ts';

/** rxn.gg/leaderboard: обсяг і PnL за тиждень, місяць і сезон, правила за «i». Минуле — не обіцянка. */
const leaderboard = {
  title: 'Рейтинг',
  past: 'Минулі результати, а не обіцянка.',
  card: {
    kicker: 'СЕЗОН {season} · {metric, select, volume {ОБСЯГ} other {PNL}} · {period, select, week {ЦЕЙ ТИЖДЕНЬ} month {ОСТАННІ 4 ТИЖНІ} other {СЕЗОН}}',
  },
  post: '{metric, select, volume {Обсяг {figure}} other {PnL {figure}}} на RXN {period, select, week {за тиждень {week}} month {за останні 4 тижні} other {у сезоні {season} дотепер}}: місце #{rank} з {of}.',
  sub: 'Сезон {n} · трейдери RXN',
  volume: 'Обсяг',
  pnl: 'PnL',
  week: 'Тиждень',
  month: 'Місяць',
  season: 'Сезон',
  table: 'Таблиця',
  period: 'Період',
  search: 'Пошук гаманця 0x…',
  searchLabel: 'Пошук гаманця',
  you: 'Ви',
  notOn: 'Поки немає в цій таблиці',
  share: 'Поділитися',
  rank: 'Місце',
  trader: 'Трейдер',
  showMore: 'Показати ще',
  noMatch: 'У цій таблиці немає такого гаманця.',
  noOne: 'У цій таблиці поки нікого немає.',
  ranked: '{n} у рейтингу',
  top: 'Топ {shown} з {of}',
  how: 'Як рахується',
  rule1: 'Обсяг — це те, що ви проторгували через RXN. Тиждень, у якому правила балів позначили десяту частину ваших власних виконань або більше, не зараховується.',
  rule2: 'PnL — це долари кожного тижня, що відповідає умовам тижневої таблиці PnL: $1000 на рахунку, $25 000 проторгованих на RXN, 5 закриттів у 2 різні дні, плече ніколи не більше 20×.',
  rule3: 'Місяць — останні чотири тижні сезону; Сезон — усі тижні дотепер. Оновлюється раз на тиждень, після підрахунку тижня.',
  rule4: 'Рахується за публічними даними Hyperliquid про виконання на RXN.',
  notYetLine: 'Торгуйте на RXN цього тижня, щоб потрапити в перші таблиці: обсяг і PnL.',
  openTerminal: 'Відкрити термінал',
} satisfies Messages['leaderboard'];

export default leaderboard;
