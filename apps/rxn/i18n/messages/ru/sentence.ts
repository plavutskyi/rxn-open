/** Words of «one sentence → a bot» in Russian, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: 'Скажите одной фразой. RXN соберёт бота, проверит его на последних 30 днях и запустит в демо, без денег.',
  title: 'Скажите, что должен делать ваш бот',
  placeholder: 'Покупай BTC на $50 каждый день, пока не упадёт на 10%',
  build: 'Собрать бота',
  reading: 'Читаем…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: 'Попробуйте',
  example: {
    dca: 'Покупай BTC на $50 каждый день, пока не упадёт на 10%',
    trend: 'Следуй за трендом на SOL, риск $5 на сделку',
    grid: 'Держи грид на ETH между {lower} и {upper}',
  },
  note: 'Ваше предложение читает ИИ-модель компании Anthropic. Она получает только предложение, без кошелька. RXN его не хранит. Движок RXN проверяет каждое число, и ничего не запустится, пока вы не нажмёте кнопку.',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: 'Что происходит с предложением',
  /** The card. */
  understood: 'Вот что мы поняли',
  bot: '{template, select, dca {DCA на {coin}} trend {Тренд на {coin}} other {Грид на {coin}}}',
  about: '{template, select, dca {Покупает заданную сумму по расписанию и продаёт всё по своей стоп-цене.} trend {Открывает сделку, когда цена пробивает диапазон, и закрывает её по своему стопу.} other {Покупает ниже и продаёт выше на линиях между двумя ценами.}}',
  rows: {
    buys: 'Покупки',
    buysValue: '{coin} на {amount} {every, select, 1 {каждый час} 4 {каждые 4 часа} 8 {каждые 8 часов} 24 {каждый день} other {каждую неделю}}, {buys, plural, one {# раз} few {# раза} many {# раз} other {# раза}}: всего {budget}',
    stop: 'Остановится на',
    stopValue: '{price}. Там продаёт всё.',
    cap: 'Не покупает выше',
    trades: 'Сделки',
    tradesValue: '{sides, select, long {Только лонг} short {Только шорт} other {Лонг и шорт}}, свечи {frame}, {signal, select, cross {по пересечению двух средних} other {по пробою последних 20 свечей}}',
    perTrade: 'Риск на сделку',
    leverage: 'Плечо',
    leverageValue: '{leverage}×, изолированная',
    range: 'Диапазон',
    rangeValue: 'от {lower} до {upper}, {lines, plural, one {# линия} few {# линии} many {# линий} other {# линии}}',
    order: 'Каждый ордер',
    orderValue: '{amount}. {side, select, short {Сначала продаёт.} other {Сначала покупает.}}',
    gridStop: 'Остановится на',
    gridStopValue: '{price}. Там закрывает всё.',
    loss: 'Максимальный убыток',
    lossValue: '{loss}. Больше при гэпе или сбое.',
  },
  assumed: 'Вы не указали {fields}. Шаблон задал {count, plural, one {это значение} few {эти значения} many {эти значения} other {эти значения}}.',
  field: {
    amount: 'сумму',
    every: 'как часто покупать',
    buys: 'сколько покупок',
    cap: 'потолок цены',
    stop: 'стоп-цену',
    maxLoss: 'лимит убытка',
    range: 'диапазон',
    lines: 'число линий',
    leverage: 'плечо',
    side: 'направление',
    perTrade: 'риск на сделку',
    frame: 'размер свечей',
    signal: 'сигнал',
  },
  /** A number the person wrote in words was not taken. */
  digits: 'Пишите числа цифрами: «$30», а не «тридцать долларов».',
  test: {
    reading: 'Проверяем на последних 30 днях…',
    line: '{days, plural, one {Последний # день} few {Последние # дня} many {Последние # дней} other {Последние # дня}}: {net} после {fees} комиссий. Самая глубокая просадка: {drawdown}.',
    badge: 'Это симуляция, а не результаты',
    limit: 'Он дошёл бы до лимита убытка {date} и остановился бы там.',
    anchored: 'Тест ставит свои цены так же далеко от цены 30 дней назад, как они стоят от цены сейчас.',
    idle: 'За эти 30 дней — ни одной сделки.',
    failed: 'Не удалось прочитать тест на истории.',
    again: 'Проверить ещё раз',
  },
  startDemo: 'Запустить в демо',
  demoNote: 'Демо торгует на бумаге по живым ценам. Без денег.',
  change: 'Изменить',
  goLive: 'Вживую: пять шагов и ваша подпись',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {Какой рынок? Назовите один, например BTC или ETH.} TEMPLATE {Что должен делать бот: покупать по расписанию, следовать за трендом или держать грид между двумя ценами?} other {Мы не поняли. Скажите, чем торговать, на каком рынке и на какую сумму.}}',
  error: '{code, select, limit {Слишком много попыток. Попробуйте через {minutes, plural, one {# минуту} few {# минуты} many {# минут} other {# минуты}}.} unavailable {Чтение фраз сейчас недоступно. Попробуйте позже.} markets {Не удалось прочитать рынки Hyperliquid. Попробуйте через мгновение.} other {Не получилось. Попробуйте ещё раз.}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN не может собрать такого бота',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market} — не рынок на Hyperliquid, которым могут торговать боты.} MARKET_DEX {{market} — не собственный фьючерс Hyperliquid. Эти боты торгуют только ими.} MARKET_THIN {{market} слишком тонкий для бота: мало торгов и открытого интереса.} NO_PRICE {Не удалось прочитать цену {market}. Попробуйте через мгновение.} LEVERAGE {{asked}× выше лимита. {bot, select, dca {DCA-бот работает на {max}×.} trend {Тренд-бот работает максимум на {max}× на этом рынке.} other {Грид работает максимум на {max}× на этом рынке.}}} BELOW_MINIMUM {{asked} меньше минимума Hyperliquid — {min} на ордер.} BUYS {DCA-бот делает от 1 до {max} покупок.} TOTAL {{total} не хватает на одну покупку на {amount}.} HORIZON {Это {asked, plural, one {# день} few {# дня} many {# дней} other {# дня}} покупок. Бот работает максимум {days, plural, one {# день} few {# дня} many {# дней} other {# дня}}.} CAP {Потолок цены должен быть ценой больше нуля.} STOP_LINE {Стоп-цена ({stop}) должна быть ниже текущей цены ({price}) и ниже потолка цены.} STOP_DROP {Падение на {asked}% — не стоп. Оно должно быть меньше 100%.} PER_TRADE {Риск на сделку ({risk}) выше лимита убытка ({limit}).} LOSS_SMALL {Лимит убытка {limit} слишком мал даже для одного ордера. Поставьте хотя бы {min}.} RANGE {Гриду нужны две цены: низ и верх диапазона.} OUTSIDE {Текущая цена ({price}) вне диапазона от {lower} до {upper}. Грид запускается, когда цена внутри диапазона.} LINES {У грида от {min} до {max, plural, one {# линии} few {# линий} many {# линий} other {# линии}}. Вы попросили {asked}.} TOO_DENSE {Эти линии ближе друг к другу, чем шаг цены рынка. Возьмите меньше линий или диапазон шире.} FEES {Каждый шаг заработал бы меньше своих комиссий. Возьмите меньше линий или диапазон шире.} WORST_CASE {Худший случай — {worst}, больше вашего лимита убытка {limit}. Поднимите лимит или уменьшите бота.} HOLDS {Он держал бы {holds}. Бот держит не больше 20 × лимит убытка, поэтому {limit} мало. Поставьте хотя бы {need}.} ACCOUNT {Он мог бы потерять {limit} — больше, чем есть на счёте ({account}).} MARKET_TAKEN {На {market} уже работает другой бот. Один рынок — один бот.} other {Движок отказал ({code}).}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {В демо есть позиция или ордер по {coin}. Закройте их, затем запустите бота в «Алго».} RUNNING {На {coin} в демо уже работает бот. Сначала остановите его.} ELSEWHERE {Демо открыто в другой вкладке. Запустите бота там.} LOST {Часть бота не дошла: {fields}. Ничего не запущено. Настройте его в «Алго».} LATE {Бот ждал слишком долго и не запустился. Создайте его снова или настройте в «Алго».} TIMEOUT {Демо не открыло {coin} вовремя. Запустите бота в «Алго».} other {Бот не запустился в демо. Настройте его в «Алго».}}',
};

export default sentence;
