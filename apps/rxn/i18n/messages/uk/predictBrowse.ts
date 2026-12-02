/** Слова вітрини прогнозів — українською, ключ у ключ з англійським. */
const predictBrowse = {
  names: {
    draw: 'Нічия',
    tie: 'Нічия',
    other: 'Інше',
    none: 'Жоден із них',
    yes: 'Так',
    no: 'Ні',
    over: 'Більше',
    under: 'Менше',
    up: 'Вгору',
    down: 'Вниз',
  },
  lines: {
    over: 'Більше {line}',
    under: 'Менше {line}',
    higher: 'Вище',
    lower: 'Нижче',
  },
  viewOnly: 'Лише перегляд',
  viewOnlyTitle: 'Торгується лише на {venues}: RXN не може купити там за вас',
  fastAll: 'Усі',
  embed: {
    action: 'Вбудувати',
    title: 'Вбудувати подію',
    line: 'Один рядок для будь-якого сайту чи блогу: ймовірність, маленький графік і кнопка торгівлі на RXN.',
    code: 'Код партнера',
    optional: 'необов’язково',
    copy: 'Копіювати',
    copied: 'Скопійовано',
  },
  widget: {
    chance: 'ймовірність',
    week: '7 днів',
    ends: 'Завершення {date}',
    thin: 'Низька ліквідність',
    none: 'Ціни ще немає',
    lost: 'Цієї події зараз немає на RXN.',
    down: 'Майданчик не відповів. Спробуйте за хвилину.',
    open: 'Відкрити на RXN',
    sourceAgg: '{venues} через AGG · {time} UTC',
    title: '{title} — ймовірність на RXN',
  },
};

export default predictBrowse;
