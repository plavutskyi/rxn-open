import type { Messages } from '../index.ts';

const chart = {
  label: 'График {market}',
  tickLine: 'Тиковая линия {market}',

  intervals: {
    seconds: 'Секунды',
    minutes: 'Минуты',
    hours: 'Часы',
    days: 'Дни и дольше',
    trades: 'По числу сделок',
    tick: 'Тик',
    tickLabel: 'Тиковая линия',
    all: 'Все интервалы',
    pin: 'Закрепить {interval}',
    unpin: 'Открепить {interval}',
  },

  settings: {
    label: 'Настройки графика',
    volume: 'Объём',
    funding: 'Финансирование',
    interest: 'Открытый интерес',
    grid: 'Сетка',
    spot: 'Уровень спота',
    candles: 'Свечи',
    scale: 'Шкала',
    colours: 'Цвета',
    zone: 'Часовой пояс',
    device: 'Это устройство',
    styles: {
      candles: 'Свечи',
      hollow: 'Полые',
      bars: 'Бары',
      line: 'Линия',
    },
    scales: {
      linear: 'Лин',
      log: 'Лог',
      percent: '%',
    },
    colors: {
      mint: 'Мятный и алый',
      classic: 'Бирюзовый и розовый',
      contrast: 'Синий и янтарный',
      mono: 'Белый и графит',
    },
    zones: {
      utc: 'UTC',
      newYork: 'Нью-Йорк',
      chicago: 'Чикаго',
      london: 'Лондон',
      kyiv: 'Киев',
      dubai: 'Дубай',
      singapore: 'Сингапур',
      hongKong: 'Гонконг',
      tokyo: 'Токио',
      sydney: 'Сидней',
    },
  },

  layers: {
    label: 'Линии на графике',
    labelHidden: 'Линии на графике: скрыто {n}',
    head: 'Что из вашего счёта стоит над свечами. Скрытое здесь остаётся в «Позициях» и «Ордерах».',
    kinds: {
      position: 'Позиция и PnL',
      orders: 'Ордера, TP и SL',
      liquidation: 'Ликвидация',
      guard: 'Guard',
    },
    fills: 'Мои покупки и продажи',
    tags: 'Метки',
    tagStyles: { compact: 'Компактные', full: 'Полные' },
    showAll: 'Показать всё',
    hideAll: 'Скрыть всё',
  },

  menu: {
    label: 'Меню графика',
    order: 'Ордер по {price}',
    notLive: 'Данные графика не обновляются в реальном времени.',
    alert: 'Алерт на {price}',
    removeAlert: 'Удалить алерт на {price}',
    blocked: 'Уведомления в этом браузере заблокированы.',
    reading: 'Читаем рынок…',
    copy: 'Копировать {price}',
    copied: 'Скопировано',
    reset: 'Сбросить вид',
  },

  alertAbove: 'Выше',
  alertBelow: 'Ниже',

  tick: {
    lastPrice: 'Последняя цена {market}',
    lastPriceAt: 'Последняя цена {market}: {price}',
    entry: 'Вход',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Ликв.',
  },

  bigTrades: {
    label: 'Крупные сделки от {threshold}',
    title: 'Крупные сделки',
    from: 'от {threshold}',
    seconds: '{n}с',
    minutes: '{n}м',
    hours: '{n}ч',
  },
  draft: { buy: 'Покупка', sell: 'Продажа', shown: 'Черновик ордера', hide: 'Скрыть', guard: 'Guard после отправки' },
} satisfies Messages['chart'];

export default chart;
