/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'Сделки',
  lead: 'Ваши собственные сделки — каждая с рынком на момент входа.',
  device: 'Ваши строки хранятся только на этом устройстве.',
  empty: 'За последние 30 дней собственных сделок нет.',
  more: 'Показать ещё',
  open: 'Открыта',
  capped: 'Hyperliquid отдаёт последние 2 000 исполнений: более старых сделок здесь нет.',
  partial: 'Часть рыночных данных не загрузилась: в этих записях — «Не прочитано».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'без финансирования',
  noFunding: 'Часть финансирования не загрузилась: эти сделки после комиссий, без финансирования. Остальное загрузится при следующем визите.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Финансирование загружается: до тех пор результаты — после комиссий.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Некоторые рынки других площадок: после комиссий, без финансирования — Hyperliquid не отдаёт его полностью.',
  entry: 'Цена входа',
  funding: 'Финансирование',
  fundingRate: '{rate} в час',
  trend: 'Тренд',
  frames: {
    h1: '1ч',
    h4: '4ч',
    d1: '1д',
  },
  way: {
    up: 'Вверх',
    down: 'Вниз',
    flat: 'Вбок',
    unread: 'Не прочитано',
  },
  align: {
    with: 'По тренду',
    against: 'Против тренда',
    mixed: 'Смешанно',
    unread: 'Не прочитано',
  },
  checks: {
    AGAINST_TREND: 'Против тренда',
    REENTRY_AFTER_GUARD: 'Повторный вход после Guard',
    TOPUP_AFTER_LIMIT: 'Пополнение после дневного лимита',
    OVERNIGHT: 'Позиция на ночь',
  },
  plan: 'План',
  noPlan: 'Без плана',
  why: {
    trend: 'Тренд',
    level: 'Уровень',
    news: 'Новость',
    other: 'Другое',
  },
  planLine: '{why} · стоп {stop} · риск {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Результат',
  resultLine: {
    funded: 'PnL {pnl} · комиссии {fees} · финансирование {funding}',
    reading: 'PnL {pnl} · комиссии {fees} · финансирование загружается',
    unread: 'PnL {pnl} · комиссии {fees} · финансирование не загрузилось',
    hip3: 'PnL {pnl} · комиссии {fees} · финансирование этого рынка Hyperliquid полностью не отдаёт',
  },
  news: 'Новости того часа',
  noNews: 'В тот час новостей не было',
  note: 'Моя строка',
  add: 'Дописать строку',
  edit: 'Изменить',
  save: 'Сохранить',
  cancel: 'Отмена',
  placeholder: 'Почему вошёл, что видел',
  notSaved: 'Этот браузер ничего не хранит: строка проживёт до конца визита.',
  mirror: {
    title: 'Эта неделя',
    with: 'По тренду',
    against: 'Против тренда',
    afterGuard: 'После Guard',
    kept: 'План выдержан',
    broken: 'План нарушен',
    mixed: 'Смешанно',
    unread: 'Не прочитано',
    closed: 'Закрыто',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} без финансирования',
    reading: 'финансирование загружается',
    planPending: 'когда загрузится финансирование',
    open: 'Открыто',
    none: 'На этой неделе закрытых сделок нет.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Не учтено: {count} закрытых на этой неделе, открытых более 30 дней назад или до самого старого прочитанного исполнения.',
    before: 'Hyperliquid отдаёт последние 2 000 исполнений: эта неделя до {date} не учтена.',
    about: 'Как считается неделя',
    about1: 'По тренду: на входе 1ч, 4ч и 1д шли в сторону сделки. Против: все три — в другую. Смешанно: остальное.',
    about2: 'После Guard: открыта после того, как Guard дважды за 6 часов закрыл тот же рынок в ту же сторону.',
    about3: 'Сделки, закрытые на этой неделе — с понедельника по воскресенье по часам этого устройства, — и что они дали после комиссий и финансирования.',
    about3Fees: 'Сделки, закрытые на этой неделе — с понедельника по воскресенье по часам этого устройства, — и что они дали после комиссий; финансирование — только там, где оно загрузилось.',
    about4: 'Тренд — это то, что цена уже сделала, а не прогноз.',
    // {times}: «1.5».
    about5: 'План нарушен: сделка с планом выросла больше размера плана или потеряла больше {times}× риска плана.',
  },
};

export default journal;
