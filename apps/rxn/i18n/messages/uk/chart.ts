import type { Messages } from '../index.ts';

/** Слова довкола графіка: інтервали, налаштування, меню правого кліку, тікова лінія й великі угоди. */
const chart = {
  label: 'Графік {market}',
  tickLine: 'Тікова лінія {market}',

  intervals: {
    seconds: 'Секунди',
    minutes: 'Хвилини',
    hours: 'Години',
    days: 'Дні й довше',
    trades: 'За кількістю угод',
    tick: 'Тік',
    tickLabel: 'Тікова лінія',
    all: 'Усі інтервали',
    pin: 'Закріпити {interval}',
    unpin: 'Відкріпити {interval}',
  },

  settings: {
    label: 'Налаштування графіка',
    volume: 'Обсяг',
    funding: 'Фінансування',
    interest: 'Відкритий інтерес',
    grid: 'Сітка',
    spot: 'Рівень споту',
    candles: 'Свічки',
    scale: 'Шкала',
    colours: 'Кольори',
    zone: 'Часовий пояс',
    device: 'Цей пристрій',
    styles: {
      candles: 'Свічки',
      hollow: 'Порожні',
      bars: 'Бари',
      line: 'Лінія',
    },
    scales: {
      linear: 'Лін',
      log: 'Лог',
      percent: '%',
    },
    colors: {
      mint: 'М’ятний і вогняний',
      classic: 'Бірюзовий і рожевий',
      contrast: 'Синій і бурштиновий',
      mono: 'Білий і сланцевий',
    },
    zones: {
      utc: 'UTC',
      newYork: 'Нью-Йорк',
      chicago: 'Чикаго',
      london: 'Лондон',
      kyiv: 'Київ',
      dubai: 'Дубай',
      singapore: 'Сінгапур',
      hongKong: 'Гонконг',
      tokyo: 'Токіо',
      sydney: 'Сідней',
    },
  },

  layers: {
    label: 'Лінії на графіку',
    labelHidden: 'Лінії на графіку: приховано {n}',
    head: 'Що з вашого рахунку стоїть над свічками. Приховане тут лишається в «Позиціях» і «Ордерах».',
    kinds: {
      position: 'Позиція і PnL',
      orders: 'Ордери, TP і SL',
      liquidation: 'Ліквідація',
      guard: 'Guard',
    },
    fills: 'Мої купівлі й продажі',
    tags: 'Мітки',
    tagStyles: { compact: 'Компактні', full: 'Повні' },
    showAll: 'Показати все',
    hideAll: 'Сховати все',
  },

  menu: {
    label: 'Меню графіка',
    order: 'Ордер за {price}',
    notLive: 'Дані графіка зараз не оновлюються наживо.',
    alert: 'Сповіщення на {price}',
    removeAlert: 'Видалити сповіщення на {price}',
    blocked: 'Сповіщення заблоковано в цьому браузері.',
    reading: 'Читаємо ринок…',
    copy: 'Копіювати {price}',
    copied: 'Скопійовано',
    reset: 'Скинути вигляд',
  },

  alertAbove: 'Вище',
  alertBelow: 'Нижче',

  tick: {
    lastPrice: 'Остання ціна {market}',
    lastPriceAt: 'Остання ціна {market}, {price}',
    entry: 'Вхід',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Лікв.',
  },

  bigTrades: {
    label: 'Великі угоди від {threshold}',
    title: 'Великі угоди',
    from: '{threshold}+',
    seconds: '{n}с',
    minutes: '{n}хв',
    hours: '{n}год',
  },
  draft: { buy: 'Купівля', sell: 'Продаж', shown: 'Чернетка квитка', hide: 'Сховати', guard: 'Guard після відправки' },
} satisfies Messages['chart'];

export default chart;
