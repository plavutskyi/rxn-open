/** Words of «one sentence → a bot» in Ukrainian, from `../en/sentence.ts`: the same keys, the same placeholders. */
const sentence = {
  /** rxn.gg/autopilot's line under its title where this is the page's only part. */
  pageSub: 'Скажіть одним реченням. RXN зробить бота, перевірить його на останніх 30 днях і запустить у демо, без грошей.',
  title: 'Скажіть, що має робити ваш бот',
  placeholder: 'Купуй BTC по $50 щодня, поки не впаде на 10 %',
  build: 'Зробити бота',
  reading: 'Читаємо…',
  /** Three sentences to tap; the grid's two prices come from the price now. */
  examples: 'Спробуйте',
  example: {
    dca: 'Купуй BTC по $50 щодня, поки не впаде на 10 %',
    trend: 'Йди за трендом на SOL, ризикуй $5 на угоду',
    grid: 'Тримай грід на ETH між {lower} і {upper}',
  },
  note: 'Ваше речення читає ШІ-модель компанії Anthropic. Вона отримує лише речення, без гаманця. RXN його не зберігає. Рушій RXN перевіряє кожне число, і нічого не запуститься, доки ви не натиснете кнопку.',
  /** Under the note: the way to the Privacy Policy's row on who reads the sentence. */
  privacy: 'Що відбувається з реченням',
  /** The card. */
  understood: 'Ось що ми зрозуміли',
  bot: '{template, select, dca {DCA на {coin}} trend {Тренд на {coin}} other {Грід на {coin}}}',
  about: '{template, select, dca {Купує задану суму за розкладом і продає все на своїй стоп-ціні.} trend {Відкриває угоду, коли ціна пробиває діапазон, і закриває її на своєму стопі.} other {Купує нижче й продає вище на лініях між двома цінами.}}',
  rows: {
    buys: 'Покупки',
    buysValue: '{coin} на {amount} {every, select, 1 {щогодини} 4 {кожні 4 години} 8 {кожні 8 годин} 24 {щодня} other {щотижня}}, {buys, plural, one {# раз} few {# рази} many {# разів} other {# рази}}: усього {budget}',
    stop: 'Зупиняється на',
    stopValue: '{price}. Там продає все.',
    cap: 'Не купує вище',
    trades: 'Угоди',
    tradesValue: '{sides, select, long {Лише лонг} short {Лише шорт} other {Лонг і шорт}}, свічки {frame}, {signal, select, cross {на перетині двох середніх} other {на пробої останніх 20 свічок}}',
    perTrade: 'Ризик угоди',
    leverage: 'Плече',
    leverageValue: '{leverage}×, ізольована',
    range: 'Діапазон',
    rangeValue: 'від {lower} до {upper}, {lines, plural, one {# лінія} few {# лінії} many {# ліній} other {# лінії}}',
    order: 'Кожен ордер',
    orderValue: '{amount}. {side, select, short {Спершу продає.} other {Спершу купує.}}',
    gridStop: 'Зупиняється на',
    gridStopValue: '{price}. Там закриває все.',
    loss: 'Найбільша можлива втрата',
    lossValue: '{loss}. Більше при гепі чи збої.',
  },
  assumed: 'Ви не вказали {fields}. Шаблон задав {count, plural, one {це значення} few {ці значення} many {ці значення} other {ці значення}}.',
  field: {
    amount: 'суму',
    every: 'як часто купувати',
    buys: 'скільки покупок',
    cap: 'межу ціни',
    stop: 'стоп-ціну',
    maxLoss: 'ліміт втрати',
    range: 'діапазон',
    lines: 'кількість ліній',
    leverage: 'плече',
    side: 'напрям',
    perTrade: 'ризик угоди',
    frame: 'розмір свічок',
    signal: 'сигнал',
  },
  /** A number the person wrote in words was not taken. */
  digits: 'Пишіть числа цифрами: «$30», а не «тридцять доларів».',
  test: {
    reading: 'Перевіряємо на останніх 30 днях…',
    line: '{days, plural, one {Останній # день} few {Останні # дні} many {Останні # днів} other {Останні # дня}}: {net} після {fees} комісій. Найглибше просідання: {drawdown}.',
    badge: 'Симуляція, не результат',
    limit: 'Він дійшов би до ліміту втрати {date} і зупинився б там.',
    anchored: 'Тест ставить свої ціни так само далеко від ціни 30 днів тому, як вони стоять від ціни зараз.',
    idle: 'За ці 30 днів — жодної угоди.',
    failed: 'Не вдалося прочитати тест на історії.',
    again: 'Перевірити ще раз',
  },
  startDemo: 'Запустити в демо',
  demoNote: 'Демо торгує на папері за живими цінами. Без грошей.',
  change: 'Змінити',
  goLive: 'Наживо: п’ять кроків і ваш підпис',
  /** One question back to the person. */
  ask: '{ask, select, MARKET {Який ринок? Назвіть один, наприклад BTC чи ETH.} TEMPLATE {Що має робити бот: купувати за розкладом, іти за трендом чи тримати грід між двома цінами?} other {Ми не зрозуміли. Скажіть, чим торгувати, на якому ринку й на яку суму.}}',
  error: '{code, select, limit {Забагато спроб. Спробуйте за {minutes, plural, one {# хвилину} few {# хвилини} many {# хвилин} other {# хвилини}}.} unavailable {Читання речень зараз недоступне. Спробуйте пізніше.} markets {Не вдалося прочитати ринки Hyperliquid. Спробуйте за мить.} other {Не вийшло. Спробуйте ще раз.}}',
  /** The engine's refusals, one a line. */
  refused: 'RXN не може зробити такого бота',
  refusal:
    '{code, select, MARKET_UNKNOWN {{market} — не ринок на Hyperliquid, яким можуть торгувати боти.} MARKET_DEX {{market} — не власний ф’ючерс Hyperliquid. Ці боти торгують лише ними.} MARKET_THIN {{market} затонкий для бота: замало торгівлі й відкритого інтересу.} NO_PRICE {Не вдалося прочитати ціну {market}. Спробуйте за мить.} LEVERAGE {{asked}× вище за ліміт. {bot, select, dca {DCA-бот працює на {max}×.} trend {Тренд-бот працює щонайбільше на {max}× на цьому ринку.} other {Грід працює щонайбільше на {max}× на цьому ринку.}}} BELOW_MINIMUM {{asked} менше за мінімум Hyperliquid — {min} на ордер.} BUYS {DCA-бот робить від 1 до {max} покупок.} TOTAL {{total} не вистачає на одну покупку на {amount}.} HORIZON {Це {asked, plural, one {# день} few {# дні} many {# днів} other {# дня}} покупок. Бот працює щонайбільше {days, plural, one {# день} few {# дні} many {# днів} other {# дня}}.} CAP {Межа ціни має бути ціною, більшою за нуль.} STOP_LINE {Стоп-ціна ({stop}) має бути нижчою за ціну зараз ({price}) і нижчою за межу ціни.} STOP_DROP {Падіння на {asked}% — не стоп. Воно має бути меншим за 100%.} PER_TRADE {Ризик угоди ({risk}) більший за ліміт втрати ({limit}).} LOSS_SMALL {Ліміт втрати {limit} замалий навіть для одного ордера. Поставте щонайменше {min}.} RANGE {Гріду потрібні дві ціни: низ і верх діапазону.} OUTSIDE {Ціна зараз ({price}) поза діапазоном від {lower} до {upper}. Грід запускається, коли ціна всередині діапазону.} LINES {Грід має від {min} до {max, plural, one {# лінії} few {# ліній} many {# ліній} other {# лінії}}. Ви попросили {asked}.} TOO_DENSE {Ці лінії ближчі одна до одної, ніж крок ціни ринку. Візьміть менше ліній або ширший діапазон.} FEES {Кожен крок заробив би менше, ніж його комісії. Візьміть менше ліній або ширший діапазон.} WORST_CASE {Найгірший випадок — {worst}, більше за ваш ліміт втрати {limit}. Підніміть ліміт або зменште бота.} HOLDS {Він тримав би {holds}. Бот тримає щонайбільше 20 × ліміт втрати, тож {limit} замало. Поставте щонайменше {need}.} ACCOUNT {Він міг би втратити {limit} — більше, ніж є на рахунку ({account}).} MARKET_TAKEN {На {market} уже працює інший бот. Один ринок — один бот.} other {Рушій відмовив ({code}).}}',
  /** In the terminal, when «Start in Demo» could not start it there. */
  demoRefused:
    '{code, select, NOT_FLAT {У демо є позиція чи ордер на {coin}. Закрийте їх, потім запустіть бота в «Алго».} RUNNING {На {coin} у демо вже працює бот. Спершу зупиніть його.} ELSEWHERE {Демо відкрите в іншій вкладці. Запустіть бота там.} LOST {Частина бота не дійшла: {fields}. Нічого не запущено. Налаштуйте його в «Алго».} LATE {Бот чекав надто довго й не запустився. Створіть його знову або налаштуйте в «Алго».} TIMEOUT {Демо не відкрило {coin} вчасно. Запустіть бота в «Алго».} other {Бот не запустився в демо. Налаштуйте його в «Алго».}}',
};

export default sentence;
