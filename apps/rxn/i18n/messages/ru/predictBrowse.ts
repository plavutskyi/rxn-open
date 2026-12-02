/** Слова витрины прогнозов — по-русски, ключ в ключ с английским. */
const predictBrowse = {
  names: {
    draw: 'Ничья',
    tie: 'Ничья',
    other: 'Другое',
    none: 'Ни один из них',
    yes: 'Да',
    no: 'Нет',
    over: 'Больше',
    under: 'Меньше',
    up: 'Вверх',
    down: 'Вниз',
  },
  lines: {
    over: 'Больше {line}',
    under: 'Меньше {line}',
    higher: 'Выше',
    lower: 'Ниже',
  },
  viewOnly: 'Только просмотр',
  viewOnlyTitle: 'Торгуется только на {venues}: RXN не может купить там за вас',
  fastAll: 'Все',
  embed: {
    action: 'Встроить',
    title: 'Встроить событие',
    line: 'Одна строка для любого сайта или блога: вероятность, небольшой график и кнопка торговли на RXN.',
    code: 'Код партнёра',
    optional: 'необязательно',
    copy: 'Копировать',
    copied: 'Скопировано',
  },
  widget: {
    chance: 'вероятность',
    week: '7 дней',
    ends: 'Завершение {date}',
    thin: 'Низкая ликвидность',
    none: 'Цены пока нет',
    lost: 'Этого события сейчас нет на RXN.',
    down: 'Площадка не ответила. Попробуйте через минуту.',
    open: 'Открыть на RXN',
    sourceAgg: '{venues} через AGG · {time} UTC',
    title: '{title} — вероятность на RXN',
  },
};

export default predictBrowse;
