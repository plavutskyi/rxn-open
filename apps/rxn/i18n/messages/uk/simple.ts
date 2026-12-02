import type { Messages } from '../index.ts';

/**
 * Слова простого квитка: одна сума й дві кнопки — «Купити NVDA на $50» — з плечем 1×, ізольовано; три
 * рядки під ними, паспорт ринку за «i», перемикач на повний квиток. Наживо й у демо. `{coin}` — тікер, `{usd}` і `{fee}` —
 * уже записані долари, `{time}` — день і година за годинником читача.
 */
const simple = {
  view: {
    label: 'Квиток',
    simple: 'Простий',
    pro: 'Профі',
  },
  terms: '1× · ізольована',
  guard: '{on, select, yes {Guard увімкнено} other {Guard вимкнено}}',
  noLiquidation: 'без ліквідації',
  guardTurnOn: 'Увімкнути',
  amount: 'Сума',
  free: 'Вільно {usd}',
  act: '{way, select, buy {Купити {coin}} sell {Продати {coin}} long {Лонг {coin}} close {Закрити {coin}} other {Шорт {coin}}}',
  actFor: '{way, select, buy {Купити {coin} на {usd}} sell {Продати {coin} на {usd}} long {Лонг {coin} · {usd}} other {Шорт {coin} · {usd}}}',
  close: 'Закрити {coin} · {usd}',
  lines: {
    lose: 'Найбільше можете втратити ≈ {usd}',
    loseAbout: 'З плечем 1× та ізольованою маржею ви втрачаєте щонайбільше те, що вклали: {usd} разом із комісією за відкриття.',
    noLiquidation: '{way, select, buy {Купівля} sell {Продаж} long {Лонг} other {Шорт}} з плечем 1× не має ціни ліквідації, тому автоматичний стоп не ставиться.',
    guardAbout: '{way, select, buy {На купівлі} sell {На продажу} long {На лонгу} other {На шорті}} Guard закриває позицію до ліквідації, але ціна, що стрибає — на відкритті, на новинах, — може пройти повз нього.',
    pay: 'Заплатите ≈ {usd}',
    payAbout: 'За відкриття зараз, на живій книзі: комісія Hyperliquid, комісія RXN і те, що додає глибина книги для цього розміру. Закриття коштує приблизно стільки ж; утримання — фінансування.',
    counting: 'Рахуємо на живій книзі…',
    open: 'Біржа відкрита до {time}',
    closed: 'Біржа закрита до {time}: ціна йде за книгою, спред ширший',
    hoursAbout: 'Hyperliquid торгує {coin} цілодобово. Поки його біржа в США зачинена, ціна йде лише за книгою Hyperliquid: спред ширший, а відкриття може перестрибнути стоп.',
  },
  held: 'У вас {coin} з плечем {leverage}×, {mode, select, cross {крос} other {ізольована}}: цю позицію ведіть у Профі.',
  passport: {
    about: 'Про {coin}',
    what: 'Що це',
    future: '{stock, select, yes {Безстроковий ф\'ючерс, а не акція: без володіння й дивідендів} other {Безстроковий ф\'ючерс: самої монети у вас немає}}',
    listed: 'Хто вивів',
    price: 'Звідки ціна',
    oracleDeployer: 'Оракул деплоєра',
    oracleHyperliquid: 'Оракул Hyperliquid: медіана великих бірж',
    growth: 'Режим росту',
    growthYes: 'Увімкнено: нижчі комісії на цьому ринку',
    holding: 'Доба утримання {usd}',
    holdingPays: '{stock, select, yes {купівля платить ≈ {fee}, продаж отримує} other {лонг платить ≈ {fee}, шорт отримує}}',
    holdingGets: '{stock, select, yes {купівля отримує ≈ {fee}, продаж платить} other {лонг отримує ≈ {fee}, шорт платить}}',
  },
} satisfies Messages['simple'];

export default simple;
