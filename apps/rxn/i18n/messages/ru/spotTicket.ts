import type { Messages } from '../index.ts';

/**
 * Слова спота в тикете: покупка и продажа спотовой пары фьючерса на Hyperliquid (UBTC/USDC рядом с BTC) тем же ключом RXN. Спот покупает сам токен: без плеча и без ликвидации — сказано просто, без обещаний. Комиссия RXN — только на продаже.
 */
const spotTicket = {
  market: { label: 'Фьючерс или спот', perp: 'Фьючерс', spot: 'Спот' },
  head: { about: 'О паре {pair}' },
  about: 'Спот: вы покупаете сам {base} и платите полностью из спотовых {quote}. Без плеча, без ликвидации, без фандинга. Чтобы продать, нужен {base}, который у вас есть. Комиссию спота Hyperliquid берёт из того, что вы получаете; комиссия RXN — только на продаже.',
  side: { label: 'Купить или продать', buy: 'Купить', sell: 'Продать' },
  unit: { label: 'Сумма в', coins: '{base}', usd: 'USD' },
  amount: 'Сумма',
  held: 'На споте: {coins} {base} · {usd} {quote}',
  reading: 'Читаем ваш спотовый баланс…',
  lines: { pay: 'Вы платите', get: 'Вы получаете', hyperliquid: 'Комиссия Hyperliquid', hyperliquidUpTo: 'Комиссия Hyperliquid, до', rxn: 'Комиссия RXN', rxnNone: 'нет на покупке', slippage: 'Проскальзывание', total: 'Полная цена', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd} в {base}', worst: 'Исполнится не хуже {price}' },
  linesAbout: 'Сколько стоит этот ордер',
  linesAboutText: 'Hyperliquid берёт комиссию спота из того, что получает ордер: {base} на покупке, {quote} на продаже. Комиссия RXN — {rate} на продаже, которая может забрать ликвидность, 0 на «только мейкер» и никакой на покупке. Проскальзывание — проход по книге на экране относительно её середины. Рыночный ордер исполняется сейчас не хуже показанной цены или не исполняется вовсе.',
  act: { buy: 'Купить {base}', sell: 'Продать {base}', buyFor: 'Купить {base} на {usd}', sellFor: 'Продать {base} на {usd}' },
  simple: { cost: 'Комиссии и проскальзывание до {usd}', none: 'У вас нет {base} для продажи' },
  problem: { NO_AMOUNT: 'Введите сумму', NO_PRICE: 'Цены {pair} пока нет', NO_TOKEN: 'У вас нет {base} для продажи', NOT_ENOUGH_TOKEN: 'У вас меньше {base}, чем в этой продаже', NOT_ENOUGH: 'На споте мало {quote} для этой покупки', BELOW_MINIMUM: 'Hyperliquid принимает ордера от $10', POST_ONLY_CROSSES: '«Только мейкер» по этой цене забрал бы ликвидность: его отменят', DEPTH: 'В книге сейчас меньше этого размера', NOT_ENABLED: 'Торговля спотом в этой сборке не включена', NO_BOOK: 'Сейчас нет живой книги {pair}: ничего не отправлено', STALE: 'Книга {pair} не обновлялась несколько секунд: ничего не отправлено' },
  move: { needed: 'На споте меньше {quote}, чем нужно для этой покупки. Сначала переведите {usd} с фьючерсов.', act: 'Перевести {usd} на спот', confirm: 'Подтвердите в кошельке', after: 'Переведено. Баланс обновится через мгновение.' },
  done: { bought: 'Куплено {size} {base} по {price}', sold: 'Продано {size} {base} по {price}', boughtSize: 'Куплено {size} {base}', soldSize: 'Продано {size} {base}', resting: 'Ваш ордер стоит по {price}', unmatched: 'Ничего не исполнено: в книге не нашлось встречного ордера в пределах цены', silent: 'Hyperliquid ещё не ответил. Проверьте спотовый баланс, прежде чем пробовать снова', expired: 'Hyperliquid отклонил ордер как запоздавший. Ничего не куплено и не продано', cancelled: 'Ордер отменён' },
  orders: { title: 'Открытые ордера спота', cancel: 'Отменить', cancelLabel: 'Отменить ордер: {side} {size} по {price}', side: { buy: 'Покупка', sell: 'Продажа' } },
  confirm: { title: '{act}?', send: 'Отправить' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: 'Спот',
    sub: 'Покупайте и держите токены на Hyperliquid. Без плеча, без ликвидации.',
    metaTitle: 'Спот: покупайте и продавайте токены на Hyperliquid | RXN',
    metaDescription: 'Покупайте и продавайте токены на споте Hyperliquid со своего кошелька. Без плеча, без ликвидации, комиссия видна до нажатия.',
    pairs: 'Пары',
    noLeverage: 'Без плеча',
    available: 'Доступно {amount}',
    shares: 'Доля того, что у вас есть',
    unit: 'Сумма в {unit}. Сменить',
    youGet: 'Вы получаете',
    fee: 'Комиссия',
    details: 'Детали',
    hide: 'Скрыть',
    go: '{side, select, buy {Купить} other {Продать}} {base} · {amount}',
    reading: 'Читаем спотовые пары Hyperliquid…',
    none: 'Сейчас нет спотовых пар для показа. Попробуйте через минуту.',
    perp: 'Торговать {coin} с плечом →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
