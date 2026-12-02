import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Шлях у Демо',
  of: '{n} з {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Крок {n} з {total}: {title}',
  close: 'Закрити шлях у Демо назавжди',
  fold: 'Згорнути шлях у Демо',
  folded: 'Шлях у Демо',
  skip: 'Пропустити',
  done: 'зроблено',
  skipped: 'пропущено',
  steps: {
    trade: 'Угода',
    stop: 'Стоп',
    exit: 'Вихід',
    plan: 'План',
    bot: 'Бот',
  },
  trade: {
    title: 'Ваша перша угода',
    do: 'Виберіть суму, потім Лонг або Шорт.',
    why: 'До кліку квиток показує, скільки найбільше можете втратити й скільки заплатите.',
    go: 'Відкрити квиток',
    glow: 'Прочитайте до кліку',
  },
  stop: {
    title: 'Не дайте збитку рости',
    do: 'Поставте стоп на свою позицію.',
    why: 'Він обмежить збиток біля вашої ціни; на швидкому ринку може спрацювати трохи гірше.',
    at: 'Позиція закриється за {price}.',
    none: 'Спершу відкрийте угоду: крок 1.',
    go: 'Поставити стоп',
    change: 'Змінити стоп',
    glow: 'Ваш стоп',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Ваша позиція',
  },
  exit: {
    title: 'Як вийти',
    do: 'Закрийте половину, потім решту — на своїй позиції.',
    why: 'Закрита половина фіксує частину результату; решта лишається відкритою.',
    go: 'Відкрити мою позицію',
    glow: 'Закрити половину чи все',
  },
  plan: {
    title: 'Ваш власний план',
    do: 'Три рядки перед наступною угодою.',
    why: 'Вирішіть, де ви неправі, до того як ринок це перевірить.',
    lights: 'Рух ціни',
    lightsAbout: 'Куди йшла ціна за 1 годину, 4 години й день. Що вона зробила, а не прогноз.',
    frame: '{frame, select, 1h {1г} 4h {4г} other {1д}}',
    way: '{way, select, up {вгору} down {вниз} flat {вбік} other {не прочитано}}',
    side: 'Сторона',
    long: 'Лонг',
    short: 'Шорт',
    whyLabel: 'Чому входжу',
    whys: {
      trend: 'Тренд',
      level: 'Рівень',
      news: 'Новина',
      other: 'Інше',
    },
    wrong: 'Де я неправий',
    take: 'Де забираю',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Тут Guard закриє за ринком; ціна може проскочити.',
    keep: 'Зберегти план',
    kept: 'План збережено. Стоп і тейк — на вашій позиції.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'План збережено. Стоп — на вашій позиції.',
    keptNoPosition: 'План збережено. Наступна угода може його взяти.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Цей браузер не зберіг план: він діє лише до кінця візиту.',
    notKeptOnPosition: 'Стоп і тейк — на вашій позиції, але цей браузер не зберіг план.',
    notKeptOnPositionStop: 'Стоп — на вашій позиції, але цей браузер не зберіг план.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Ціни підігнано до кроку ринку. Перевірте їх і натисніть ще раз.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Далі',
    change: 'Змінити',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Якщо спрацює стоп, позиція втратить близько {usd} разом із комісіями.',
    lossShare: 'Якщо спрацює стоп, угода втратить близько {pct} свого розміру разом із комісіями.',
    problems: {
      price: 'Чекаємо на ціну…',
      wrong: 'Для лонга стоп — нижче ціни, для шорта — вище.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard закриє позицію раніше за цей стоп. Поставте стоп ближче до ціни.',
      take: 'Для лонга тейк — вище ціни, для шорта — нижче.',
    },
  },
  bot: {
    title: 'Віддайте план боту',
    do: 'Запустіть бота в Демо.',
    doPlanTake: 'Одне речення передасть боту в Демо ваш план зі стопом і тейком.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Одне речення передасть боту в Демо ваш план зі стопом.',
    why: 'Боти працюють, поки RXN відкрито, — спершу на папері.',
    sentence: 'Бот з одного речення',
    grid: 'Сітка в квитку',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Відкрити Боти',
    say: '{side} {coin}, стоп на {wrong}',
    sayTake: '{side} {coin}, стоп на {wrong}, тейк на {take}',
    sayTrend: '{side} {coin}, коли тренд згоден, стоп на {wrong}',
    sayTrendTake: '{side} {coin}, коли тренд згоден, стоп на {wrong}, тейк на {take}',
    glow: 'Боти в Демо',
  },
  end: {
    title: 'П’ять із п’яти',
    line: 'Готові до справжніх грошей? Підключіть гаманець. Демо-рахунок лишається.',
    wallet: 'Підключити гаманець',
    learn: 'Як працює гаманець',
    finish: 'Завершити',
  },
  offer: {
    title: 'Вперше у ф’ючерсах?',
    line: 'П’ять коротких кроків у Демо з {amount} тестових грошей.',
    go: 'Почати в Демо',
    close: 'Не зараз',
  },
} satisfies Messages['path'];

export default path;
