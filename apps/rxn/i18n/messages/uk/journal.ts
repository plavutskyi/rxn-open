/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'Угоди',
  lead: 'Ваші власні угоди — кожна з ринком на момент входу.',
  device: 'Ваші рядки зберігаються лише на цьому пристрої.',
  empty: 'За останні 30 днів власних угод немає.',
  more: 'Показати ще',
  open: 'Відкрита',
  capped: 'Hyperliquid віддає останні 2 000 виконань: старіших угод тут немає.',
  partial: 'Частина ринкових даних не завантажилась: у цих записах — «Не прочитано».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'без фінансування',
  noFunding: 'Частина фінансування не завантажилась: ці угоди після комісій, без фінансування. Решта дочитається під час наступного візиту.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Фінансування дочитується: доти результати — після комісій.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Деякі ринки інших майданчиків: після комісій, без фінансування — Hyperliquid не віддає його повністю.',
  entry: 'Ціна входу',
  funding: 'Фінансування',
  fundingRate: '{rate} за годину',
  trend: 'Тренд',
  frames: {
    h1: '1г',
    h4: '4г',
    d1: '1д',
  },
  way: {
    up: 'Вгору',
    down: 'Вниз',
    flat: 'Убік',
    unread: 'Не прочитано',
  },
  align: {
    with: 'За трендом',
    against: 'Проти тренду',
    mixed: 'Змішано',
    unread: 'Не прочитано',
  },
  checks: {
    AGAINST_TREND: 'Проти тренду',
    REENTRY_AFTER_GUARD: 'Повторний вхід після Guard',
    TOPUP_AFTER_LIMIT: 'Поповнення після денного ліміту',
    OVERNIGHT: 'Позиція на ніч',
  },
  plan: 'План',
  noPlan: 'Без плану',
  why: {
    trend: 'Тренд',
    level: 'Рівень',
    news: 'Новина',
    other: 'Інше',
  },
  planLine: '{why} · стоп {stop} · ризик {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Результат',
  resultLine: {
    funded: 'PnL {pnl} · комісії {fees} · фінансування {funding}',
    reading: 'PnL {pnl} · комісії {fees} · фінансування дочитується',
    unread: 'PnL {pnl} · комісії {fees} · фінансування не завантажилось',
    hip3: 'PnL {pnl} · комісії {fees} · фінансування цього ринку Hyperliquid повністю не віддає',
  },
  news: 'Новини тієї години',
  noNews: 'Тієї години новин не було',
  note: 'Мій рядок',
  add: 'Дописати рядок',
  edit: 'Змінити',
  save: 'Зберегти',
  cancel: 'Скасувати',
  placeholder: 'Чому зайшов, що бачив',
  notSaved: 'Цей браузер нічого не зберігає: рядок проживе до кінця візиту.',
  mirror: {
    title: 'Цей тиждень',
    with: 'За трендом',
    against: 'Проти тренду',
    afterGuard: 'Після Guard',
    kept: 'План витримано',
    broken: 'План порушено',
    mixed: 'Змішано',
    unread: 'Не прочитано',
    closed: 'Закрито',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} без фінансування',
    reading: 'фінансування дочитується',
    planPending: 'коли дочитається фінансування',
    open: 'Відкрито',
    none: 'Цього тижня закритих угод немає.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Не враховано: {count} закритих цього тижня, відкритих понад 30 днів тому або до найстарішого прочитаного виконання.',
    before: 'Hyperliquid віддає останні 2 000 виконань: цей тиждень до {date} не враховано.',
    about: 'Як рахується тиждень',
    about1: 'За трендом: на вході 1г, 4г і 1д ішли в бік угоди. Проти: усі три — в інший бік. Змішано: решта.',
    about2: 'Після Guard: відкрито після того, як Guard двічі за 6 годин закрив той самий ринок у той самий бік.',
    about3: 'Угоди, закриті цього тижня — з понеділка до неділі за годинником цього пристрою, — і що вони дали після комісій і фінансування.',
    about3Fees: 'Угоди, закриті цього тижня — з понеділка до неділі за годинником цього пристрою, — і що вони дали після комісій; фінансування — лише там, де воно завантажилось.',
    about4: 'Тренд — це те, що ціна вже зробила, а не прогноз.',
    // {times}: «1.5».
    about5: 'План порушено: угода з планом виросла понад розмір плану або втратила більше ніж {times}× ризику плану.',
  },
};

export default journal;
