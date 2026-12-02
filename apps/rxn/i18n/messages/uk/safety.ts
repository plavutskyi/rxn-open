import type { Messages } from '../index.ts';

/**
 * Слова запобіжника українською; джерело — `en/safety.ts`. Межа стримує, а не обіцяє.
 */
const safety = {
  group: 'Запобіжник',
  strict: {
    label: 'Суворий режим',
    hint: 'Порушена межа зупиняє нову угоду',
  },
  trades: {
    label: 'Угод на день',
    hint: 'Найбільше нових угод від опівночі',
    empty: 'Без межі',
  },
  streak: {
    label: 'Мінусів поспіль',
    hint: 'Потім пауза без нових угод',
    off: 'Вимк.',
    pause: 'Пауза',
    hours: '{h} год',
  },
  honest: 'Межа не обмежує сам збиток: прослизання й ліквідація можуть забрати більше за стоп. Вона тримає лише ордери, надіслані через RXN.',
  warns: 'Завжди скаже: більша угода після мінуса й доливка в позицію, що в мінусі.',
  glance: {
    strict: 'суворо',
    trades: '{n, plural, one {# угода} few {# угоди} many {# угод} other {# угоди}} на день',
    streak: 'пауза після {n, plural, one {# мінуса} few {# мінусів} many {# мінусів} other {# мінуса}}',
  },
  find: {
    RISK_OVER: 'Ризик {risk} — більше за ваші {limit} на угоду',
    RISK_OVER_MARGIN: 'Без стопу: під ризиком {risk} маржі — більше за ваші {limit} на угоду',
    RISK_OVER_ACCOUNT: 'Без стопу: під ризиком увесь рахунок — ваша межа {limit} на угоду',
    TRADES_DAY: 'Угод сьогодні: {n} з {limit} — нові з {when}',
    LOSS_STREAK: '{n, plural, one {# мінус} few {# мінуси} many {# мінусів} other {# мінуса}} поспіль — пауза до {when}',
    SIZE_UP: 'Більша за угоду, що щойно в мінусі: {usd} проти {last}',
    ADD_TO_LOSER: 'Доливка в збитковий {side, select, long {лонг} other {шорт}}: зараз {usd}',
    UNREAD: 'Читаю сьогоднішні угоди…',
    UNREAD_POSITION: 'Читаю позицію…',
    UNREAD_PRICE: 'Рахую ціну ордера…',
  },
  held: 'Суворий режим: {say}. Закрити позицію можна.',
  open: 'Мої правила',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Найдовша серія мінусів: {n, plural, one {# угода} few {# угоди} many {# угод} other {# угоди}} поспіль, {usd}',
    make: 'Зробити правилом',
  },
} satisfies Messages['safety'];

export default safety;
