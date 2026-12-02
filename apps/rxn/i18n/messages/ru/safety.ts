import type { Messages } from '../index.ts';

/**
 * Слова предохранителя по-русски; источник — `en/safety.ts`. Граница сдерживает, а не обещает.
 */
const safety = {
  group: 'Предохранитель',
  strict: {
    label: 'Строгий режим',
    hint: 'Нарушенная граница останавливает новую сделку',
  },
  trades: {
    label: 'Сделок в день',
    hint: 'Больше всего новых сделок с полуночи',
    empty: 'Без границы',
  },
  streak: {
    label: 'Минусов подряд',
    hint: 'Потом пауза без новых сделок',
    off: 'Выкл.',
    pause: 'Пауза',
    hours: '{h} ч',
  },
  honest: 'Граница не ограничивает сам убыток: проскальзывание и ликвидация могут забрать больше стопа. Она держит только ордера, отправленные через RXN.',
  warns: 'Всегда скажет: сделка крупнее после минуса и доливка в позицию в минусе.',
  glance: {
    strict: 'строго',
    trades: '{n, plural, one {# сделка} few {# сделки} many {# сделок} other {# сделки}} в день',
    streak: 'пауза после {n, plural, one {# минуса} few {# минусов} many {# минусов} other {# минуса}}',
  },
  find: {
    RISK_OVER: 'Риск {risk} — больше ваших {limit} на сделку',
    RISK_OVER_MARGIN: 'Без стопа: под риском {risk} маржи — больше ваших {limit} на сделку',
    RISK_OVER_ACCOUNT: 'Без стопа: под риском весь счёт — ваша граница {limit} на сделку',
    TRADES_DAY: 'Сделок сегодня: {n} из {limit} — новые с {when}',
    LOSS_STREAK: '{n, plural, one {# минус} few {# минуса} many {# минусов} other {# минуса}} подряд — пауза до {when}',
    SIZE_UP: 'Крупнее сделки, что только что в минусе: {usd} против {last}',
    ADD_TO_LOSER: 'Доливка в убыточный {side, select, long {лонг} other {шорт}}: сейчас {usd}',
    UNREAD: 'Читаю сегодняшние сделки…',
    UNREAD_POSITION: 'Читаю позицию…',
    UNREAD_PRICE: 'Считаю цену ордера…',
  },
  held: 'Строгий режим: {say}. Закрыть позицию можно.',
  open: 'Мои правила',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Самая длинная серия минусов: {n, plural, one {# сделка} few {# сделки} many {# сделок} other {# сделки}} подряд, {usd}',
    make: 'Сделать правилом',
  },
} satisfies Messages['safety'];

export default safety;
