import type { Messages } from '../index.ts';

/** Каркас rxn.gg/docs: меню, пошук, шлях між розділами. Самі розділи — у `lib/docs/content/uk.ts`. */
const docs = {
  name: "Документація",
  groups: { basics: "Основи", use: "Користування RXN", auto: "Автоматизація й агенти", reference: "Довідка", company: "Компанія" },
  menu: "Розділи",
  menuButton: "Розділи",
  search: {
    label: "Пошук у документації",
    placeholder: "Пошук у документації",
    empty: "Нічого не знайдено за «{query}»",
    keys: "Натисніть /, щоб шукати",
    count: "{n, plural, one {# результат} few {# результати} many {# результатів} other {# результату}}",
  },
  onThisPage: "На цій сторінці",
  prev: "Назад",
  next: "Далі",
  updated: "Оновлено {date}",
  readTime: "{n} хв читання",
  fallback: "Цього розділу ще немає мовою «{language}». Ось він англійською.",
  anchor: "Посилання на цю частину",
  notes: { info: "Варто знати", warn: "Ризик", off: "Ще не ввімкнено" },
  stateLabel: "Стан",
  states: { live: "Працює", early: "Ранній доступ", practice: "У демо", building: "Будуємо", planned: "У планах" },
  stateHints: { live: "Працює на rxn.gg уже зараз", early: "Відкрито першим людям; ще може змінитися", practice: "Працює в демо, на ігрові гроші", building: "Будуємо зараз; на rxn.gg ще немає", planned: "Описано повністю; роботу ще не почато" },
  mapEmpty: "Зараз на цьому сайті нічого в цьому стані.",
  mapCount: "{n, plural, one {# функція} few {# функції} many {# функцій} other {# функції}}",
  mapFeature: "Функція",
  mapWhere: "Розділ",
  copy: "Копіювати",
  copied: "Скопійовано",
  copyLabel: "Копіювати адресу",
  copyCommand: "Копіювати команду",
  copyPage: "Копіювати сторінку",
  copyPageLabel: "Скопіювати цю сторінку як Markdown — для ШІ чи нотаток",
  markdown: "Markdown",
  markdownLabel: "Відкрити цю сторінку як Markdown",
  foot: "RXN — це програмне забезпечення, а не порада. Ніщо тут не обіцяє прибутку. Торгівля ф’ючерсами може принести більші втрати, ніж ви очікуєте.",
} satisfies Messages['docs'];

export default docs;
