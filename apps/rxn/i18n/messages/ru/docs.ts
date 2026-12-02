import type { Messages } from '../index.ts';

/** Каркас rxn.gg/docs: меню, поиск, путь между разделами. Разделы — в `lib/docs/content/ru.ts`. */
const docs = {
  name: "Документация",
  groups: { basics: "Основы", use: "Работа с RXN", auto: "Автоматизация и агенты", reference: "Справка", company: "Компания" },
  menu: "Разделы",
  menuButton: "Разделы",
  search: {
    label: "Поиск по документации",
    placeholder: "Поиск по разделам",
    empty: "Ничего не найдено по запросу «{query}»",
    keys: "Нажмите /, чтобы искать",
    count: "{n, plural, one {# результат} few {# результата} many {# результатов} other {# результата}}",
  },
  onThisPage: "На этой странице",
  prev: "Назад",
  next: "Далее",
  updated: "Обновлено {date}",
  readTime: "{n} мин чтения",
  fallback: "Этого раздела ещё нет на языке «{language}». Вот он на английском.",
  anchor: "Ссылка на эту часть",
  notes: { info: "Полезно знать", warn: "Риск", off: "Ещё не включено" },
  stateLabel: "Статус",
  states: { live: "Работает", early: "Ранний доступ", practice: "В демо", building: "Строим", planned: "В планах" },
  stateHints: { live: "Уже работает на rxn.gg", early: "Открыто первым людям; ещё может измениться", practice: "Работает в демо, на игровые деньги", building: "Строим сейчас; на rxn.gg пока нет", planned: "Описано полностью; работа ещё не начата" },
  mapEmpty: "Сейчас на этом сайте нет ничего в этом статусе.",
  mapCount: "{n, plural, one {# функция} few {# функции} many {# функций} other {# функции}}",
  mapFeature: "Функция",
  mapWhere: "Раздел",
  copy: "Копировать",
  copied: "Скопировано",
  copyLabel: "Копировать адрес",
  copyCommand: "Копировать команду",
  copyPage: "Копировать страницу",
  copyPageLabel: "Скопировать эту страницу как Markdown — для ИИ или заметок",
  markdown: "Markdown",
  markdownLabel: "Открыть эту страницу как Markdown",
  foot: "RXN — это программа, а не совет. Ничто здесь не обещает прибыли. Торговля фьючерсами может принести больше потерь, чем вы ожидаете.",
} satisfies Messages['docs'];

export default docs;
