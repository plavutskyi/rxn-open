import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Путь в Демо',
  of: '{n} из {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Шаг {n} из {total}: {title}',
  close: 'Закрыть путь в Демо навсегда',
  fold: 'Свернуть путь в Демо',
  folded: 'Путь в Демо',
  skip: 'Пропустить',
  done: 'сделано',
  skipped: 'пропущено',
  steps: {
    trade: 'Сделка',
    stop: 'Стоп',
    exit: 'Выход',
    plan: 'План',
    bot: 'Бот',
  },
  trade: {
    title: 'Ваша первая сделка',
    do: 'Выберите сумму, затем Лонг или Шорт.',
    why: 'До нажатия тикет показывает, сколько больше всего можете потерять и сколько заплатите.',
    go: 'Открыть тикет',
    glow: 'Прочитайте до нажатия',
  },
  stop: {
    title: 'Не дайте убытку расти',
    do: 'Поставьте стоп на свою позицию.',
    why: 'Он ограничит убыток около вашей цены; на быстром рынке может исполниться чуть хуже.',
    at: 'Позиция закроется по {price}.',
    none: 'Сначала откройте сделку: шаг 1.',
    go: 'Поставить стоп',
    change: 'Изменить стоп',
    glow: 'Ваш стоп',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Ваша позиция',
  },
  exit: {
    title: 'Как выйти',
    do: 'Закройте половину, затем остальное — на своей позиции.',
    why: 'Закрытая половина фиксирует часть результата; остальное остаётся открытым.',
    go: 'Открыть мою позицию',
    glow: 'Закрыть половину или всё',
  },
  plan: {
    title: 'Ваш собственный план',
    do: 'Три строки перед следующей сделкой.',
    why: 'Решите, где вы неправы, до того как рынок это проверит.',
    lights: 'Движение цены',
    lightsAbout: 'Куда шла цена за 1 час, 4 часа и день. Что она сделала, а не прогноз.',
    frame: '{frame, select, 1h {1ч} 4h {4ч} other {1д}}',
    way: '{way, select, up {вверх} down {вниз} flat {вбок} other {не прочитано}}',
    side: 'Сторона',
    long: 'Лонг',
    short: 'Шорт',
    whyLabel: 'Почему вхожу',
    whys: {
      trend: 'Тренд',
      level: 'Уровень',
      news: 'Новость',
      other: 'Другое',
    },
    wrong: 'Где я неправ',
    take: 'Где забираю',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Здесь Guard закроет по рынку; цена может проскочить.',
    keep: 'Сохранить план',
    kept: 'План сохранён. Стоп и тейк — на вашей позиции.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'План сохранён. Стоп — на вашей позиции.',
    keptNoPosition: 'План сохранён. Следующая сделка может его взять.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Этот браузер не сохранил план: он действует только до конца визита.',
    notKeptOnPosition: 'Стоп и тейк стоят на позиции, но этот браузер не сохранил план.',
    notKeptOnPositionStop: 'Стоп стоит на позиции, но этот браузер не сохранил план.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Цены подогнаны к шагу рынка. Проверьте их и нажмите ещё раз.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Далее',
    change: 'Изменить',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Если сработает стоп, позиция потеряет около {usd} вместе с комиссиями.',
    lossShare: 'Если сработает стоп, сделка потеряет около {pct} своего размера вместе с комиссиями.',
    problems: {
      price: 'Ждём цену…',
      wrong: 'Для лонга стоп — ниже цены, для шорта — выше.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard закроет позицию раньше этого стопа. Поставьте стоп ближе к цене.',
      take: 'Для лонга тейк — выше цены, для шорта — ниже.',
    },
  },
  bot: {
    title: 'Отдайте план боту',
    do: 'Запустите бота в Демо.',
    doPlanTake: 'Одно предложение передаст боту в Демо ваш план со стопом и тейком.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Одно предложение передаст боту в Демо ваш план со стопом.',
    why: 'Боты работают, пока RXN открыт, — сначала на бумаге.',
    sentence: 'Бот из одного предложения',
    grid: 'Сетка в тикете',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Открыть Боты',
    say: '{side} {coin}, стоп на {wrong}',
    sayTake: '{side} {coin}, стоп на {wrong}, тейк на {take}',
    sayTrend: '{side} {coin}, когда тренд согласен, стоп на {wrong}',
    sayTrendTake: '{side} {coin}, когда тренд согласен, стоп на {wrong}, тейк на {take}',
    glow: 'Боты в Демо',
  },
  end: {
    title: 'Пять из пяти',
    line: 'Готовы к настоящим деньгам? Подключите кошелёк. Демо-счёт остаётся.',
    wallet: 'Подключить кошелёк',
    learn: 'Как работает кошелёк',
    finish: 'Завершить',
  },
  offer: {
    title: 'Впервые во фьючерсах?',
    line: 'Пять коротких шагов в Демо с {amount} тестовых денег.',
    go: 'Начать в Демо',
    close: 'Не сейчас',
  },
} satisfies Messages['path'];

export default path;
