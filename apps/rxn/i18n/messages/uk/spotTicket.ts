import type { Messages } from '../index.ts';

/**
 * Слова споту в квитку: купівля й продаж спотової пари ф’ючерса на Hyperliquid (UBTC/USDC поруч із BTC) тим самим ключем RXN. Спот купує сам токен: без плеча й без ліквідації — сказано просто, без обіцянок. Комісія RXN — лише на продажу.
 */
const spotTicket = {
  market: { label: 'Ф’ючерс чи спот', perp: 'Ф’ючерс', spot: 'Спот' },
  head: { about: 'Про {pair}' },
  about: 'Спот: ви купуєте сам {base} і платите повністю зі спотових {quote}. Без плеча, без ліквідації, без фандингу. Щоб продати, потрібен {base}, який у вас є. Комісію споту Hyperliquid бере з того, що ви отримуєте; комісія RXN — лише на продажу.',
  side: { label: 'Купити чи продати', buy: 'Купити', sell: 'Продати' },
  unit: { label: 'Сума в', coins: '{base}', usd: 'USD' },
  amount: 'Сума',
  held: 'На споті: {coins} {base} · {usd} {quote}',
  reading: 'Читаємо ваш спотовий баланс…',
  lines: { pay: 'Ви платите', get: 'Ви отримуєте', hyperliquid: 'Комісія Hyperliquid', hyperliquidUpTo: 'Комісія Hyperliquid, до', rxn: 'Комісія RXN', rxnNone: 'немає на купівлі', slippage: 'Проковзування', total: 'Повна ціна', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd} у {base}', worst: 'Виконається не гірше за {price}' },
  linesAbout: 'Скільки коштує цей ордер',
  linesAboutText: 'Hyperliquid бере комісію споту з того, що отримує ордер: {base} на купівлі, {quote} на продажу. Комісія RXN — {rate} на продажу, що може забрати ліквідність, 0 на «лише мейкер» і жодної на купівлі. Проковзування — прохід книгою на екрані відносно її середини. Ринковий ордер виконується зараз не гірше за показану ціну або не виконується зовсім.',
  act: { buy: 'Купити {base}', sell: 'Продати {base}', buyFor: 'Купити {base} на {usd}', sellFor: 'Продати {base} на {usd}' },
  simple: { cost: 'Комісії й проковзування до {usd}', none: 'У вас немає {base} для продажу' },
  problem: { NO_AMOUNT: 'Введіть суму', NO_PRICE: 'Ціни {pair} ще немає', NO_TOKEN: 'У вас немає {base} для продажу', NOT_ENOUGH_TOKEN: 'У вас менше {base}, ніж у цьому продажу', NOT_ENOUGH: 'На споті замало {quote} для цієї купівлі', BELOW_MINIMUM: 'Hyperliquid приймає ордери від $10', POST_ONLY_CROSSES: '«Лише мейкер» за цією ціною забрав би ліквідність: його скасують', DEPTH: 'У книзі зараз менше, ніж цей розмір', NOT_ENABLED: 'Торгівлю спотом у цій збірці не ввімкнено', NO_BOOK: 'Зараз немає живої книги {pair}: нічого не надіслано', STALE: 'Книга {pair} не оновлювалась кілька секунд: нічого не надіслано' },
  move: { needed: 'На споті менше {quote}, ніж потрібно для цієї купівлі. Спершу перемістіть {usd} з ф’ючерсів.', act: 'Перемістити {usd} на спот', confirm: 'Підтвердіть у гаманці', after: 'Переміщено. Баланс оновиться за мить.' },
  done: { bought: 'Куплено {size} {base} за {price}', sold: 'Продано {size} {base} за {price}', boughtSize: 'Куплено {size} {base}', soldSize: 'Продано {size} {base}', resting: 'Ваш ордер стоїть за {price}', unmatched: 'Нічого не виконано: у книзі не знайшлося зустрічного ордера в межах ціни', silent: 'Hyperliquid ще не відповів. Перевірте спотовий баланс, перш ніж пробувати знову', expired: 'Hyperliquid відхилив ордер як запізнілий. Нічого не куплено й не продано', cancelled: 'Ордер скасовано' },
  orders: { title: 'Відкриті ордери споту', cancel: 'Скасувати', cancelLabel: 'Скасувати ордер: {side} {size} за {price}', side: { buy: 'Купівля', sell: 'Продаж' } },
  confirm: { title: '{act}?', send: 'Надіслати' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: 'Спот',
    sub: 'Купуйте й тримайте токени на Hyperliquid. Без плеча, без ліквідації.',
    metaTitle: 'Спот: купуйте й продавайте токени на Hyperliquid | RXN',
    metaDescription: 'Купуйте й продавайте токени на споті Hyperliquid зі свого гаманця. Без плеча, без ліквідації, комісію видно до натискання.',
    pairs: 'Пари',
    noLeverage: 'Без плеча',
    available: 'Доступно {amount}',
    shares: 'Частка того, що у вас є',
    unit: 'Сума в {unit}. Змінити',
    youGet: 'Ви отримуєте',
    fee: 'Комісія',
    details: 'Деталі',
    hide: 'Сховати',
    go: '{side, select, buy {Купити} other {Продати}} {base} · {amount}',
    reading: 'Читаємо спотові пари Hyperliquid…',
    none: 'Зараз немає спотових пар для показу. Спробуйте за хвилину.',
    perp: 'Торгувати {coin} з плечем →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
