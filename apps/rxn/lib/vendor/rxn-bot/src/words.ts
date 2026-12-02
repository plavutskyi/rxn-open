/**
 * The Monitor's words in the twelve languages of rxn.gg: every notification — the Guard, a liquidation and
 * its risk, a price, funding or basis alert, a listing, funding against a position, a move, a calendar event, a stalled
 * bot — and the replies to the Monitor's own commands. A chat speaks the language Telegram reports for the person
 * (`language_code`) once the Monitor is on (`RXN_MONITOR=on`); with it off, every chat is English, word for word as
 * before.
 *
 * The terms are the site's: RXN, Hyperliquid, Guard, USDC, PnL and tickers stay as they
 * are; numbers are written the way each language writes them. No promise of profit anywhere.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const LANGS = ['en', 'es', 'fr', 'id', 'ja', 'ko', 'pt', 'ru', 'tr', 'uk', 'vi', 'zh'] as const;
export type Lang = (typeof LANGS)[number];

/** Telegram's `language_code` (`uk`, `pt-br`, `zh-hans`) as one of RXN's languages; English for any other. */
export function langOf(code: unknown): Lang {
  if (typeof code !== 'string') return 'en';
  const base = code.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  return (LANGS as readonly string[]).includes(base) ? (base as Lang) : 'en';
}

export const isLang = (value: unknown): value is Lang => typeof value === 'string' && (LANGS as readonly string[]).includes(value);

/* ------------------------------------------------------------ numbers -- */

const TAGS: Readonly<Record<Lang, string>> = {
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  id: 'id-ID',
  ja: 'ja-JP',
  ko: 'ko-KR',
  pt: 'pt-BR',
  ru: 'ru-RU',
  tr: 'tr-TR',
  uk: 'uk-UA',
  vi: 'vi-VN',
  zh: 'zh-CN',
};

/** The decimal mark each language writes. */
const COMMA: ReadonlySet<Lang> = new Set<Lang>(['es', 'fr', 'id', 'pt', 'ru', 'tr', 'uk', 'vi']);
const MINUS = '−';
const decimal = (text: string, lang: Lang): string => (COMMA.has(lang) ? text.replace('.', ',') : text);

/** A price as a trader reads it: five significant figures, thousands grouped as the language groups them. */
export function price(value: number, lang: Lang = 'en'): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const whole = abs >= 1 ? Math.floor(Math.log10(abs)) + 1 : 1;
  const decimals = abs >= 1 ? Math.max(0, 5 - whole) : Math.min(8, 4 - Math.floor(Math.log10(abs || 1)));
  const text = abs.toLocaleString(TAGS[lang], { minimumFractionDigits: 0, maximumFractionDigits: decimals });
  return value < 0 ? `${MINUS}${text}` : text;
}

/** Dollars with their sign: `+12.34 USDC`, `−0,85 USDC`. */
export function usdc(value: number, lang: Lang = 'en'): string {
  const text = Math.abs(value).toLocaleString(TAGS[lang], { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${value < 0 ? MINUS : value > 0 ? '+' : ''}${text} USDC`;
}

/** A share as a percent: `4.2%`, `4,2%`, `%4,2` in Turkish. */
export function percent(share: number, decimals = 1, lang: Lang = 'en'): string {
  const body = decimal(Math.abs(share * 100).toFixed(decimals), lang);
  const sign = share < 0 ? MINUS : '';
  return lang === 'tr' ? `${sign}%${body}` : `${sign}${body}%`;
}

/** A change with its sign: `+2.4%`, `−3,1%`. */
export const change = (share: number, lang: Lang = 'en', decimals = 1): string => `${share >= 0 ? '+' : ''}${percent(share, decimals, lang)}`;

const PER_HOUR: Readonly<Record<Lang, string>> = { en: '/h', es: '/h', fr: '/h', id: '/jam', ja: '/時間', ko: '/시간', pt: '/h', ru: '/ч', tr: '/sa', uk: '/год', vi: '/giờ', zh: '/小时' };

/** Funding an hour: `0.0125%/h`, `0,0125%/год`. */
export const fundingRate = (hourly: number, lang: Lang = 'en'): string => `${percent(hourly, 4, lang)}${PER_HOUR[lang]}`;

/** A size in coins, as the venue gives it. */
export const coins = (size: number, lang: Lang = 'en'): string => decimal(String(Number(size.toPrecision(8))), lang);

/** Minutes of the day as a clock: `23:00`. */
export const clock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/* -------------------------------------------------------------- words -- */

type Side = 'long' | 'short';
type Op = 'above' | 'below';
export type AlertWhat = 'price' | 'funding' | 'basis';
export type EventWhat = Readonly<{ kind: 'earnings'; symbol: string }> | Readonly<{ kind: 'cpi' | 'jobs' | 'fomc' }>;
export type Usage = 'watch' | 'unwatch' | 'quiet' | 'funding' | 'events';

export type Words = Readonly<{
  /** A position in a line: `BTC long`, `лонг BTC`. */
  position: (coin: string, side: Side) => string;
  /** Between the items of a list: `, `; `、` in Japanese and Chinese. */
  sep: string;
  open: string;
  openRxn: string;
  long: (coin: string) => string;
  short: (coin: string) => string;
  remove: (n: number) => string;
  removed: string;
  gone: string;

  guardClosed: (coin: string, side: Side) => string;
  liquidated: (coin: string, side: Side) => string;
  closeLine: (size: string, symbol: string, price: string, pnl: string) => string;
  minAgo: (n: number) => string;
  hAgo: (n: number) => string;
  risk: (coin: string, side: Side, pct: string) => string;
  markLiq: (mark: string | null, liq: string | null) => string;

  alertHead: (what: AlertWhat, coin: string, op: Op, value: string) => string;
  markLine: (mark: string) => string;
  fundingNow: (rate: string, year: string) => string;
  perpSpot: (perp: string, spot: string) => string;

  newOne: (coin: string) => string;
  upTo: (n: number) => string;
  newMany: string;
  more: (n: number) => string;

  fundingAgainst: (coin: string, side: Side) => string;
  fundingLine: (rate: string, year: string) => string;
  move: (coin: string, change: string, minutes: number) => string;

  hours: (n: number) => string;
  minutes: (n: number) => string;
  event: (what: EventWhat) => string;
  eventSoon: (title: string, when: string) => string;
  closes: (when: string) => string;
  closedNow: string;
  holding: (list: string) => string;

  stalled: (coin: string) => string;
  stalledLine: (minutes: number) => string;

  watching: (what: string, mark: string) => string;
  watches: string;
  noWatches: string;
  removedWatch: (what: string) => string;
  watchesCleared: string;
  noWatch: (n: number) => string;
  watchMax: (n: number) => string;
  noMarket: (coin: string) => string;
  busy: string;
  silent: string;
  quietOn: (from: string, to: string, zone: string) => string;
  quietOff: string;
  funding: (on: boolean) => string;
  events: (on: boolean) => string;
  stopNeedsSignature: string;
  stopNothing: string;
  /** The address's owner revoked this chat's signature on rxn.gg: alerts stay, the commands that touch bots do not. */
  revoked: string;
  usage: Readonly<Record<Usage, string>>;
}>;

const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const EN: Words = {
  position: (coin, side) => `${coin} ${side}`,
  sep: ', ',
  open: 'Open in RXN',
  openRxn: 'Open RXN',
  long: (coin) => `Long ${coin}`,
  short: (coin) => `Short ${coin}`,
  remove: (n) => `Remove ${n}`,
  removed: 'Removed',
  gone: 'Already gone',
  guardClosed: (coin, side) => `Guard closed your ${coin} ${side}`,
  liquidated: (coin, side) => `Your ${coin} ${side} was liquidated`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} at ${p} · PnL ${pnl}`,
  minAgo: (n) => `${n} min ago`,
  hAgo: (n) => `${n} h ago`,
  risk: (coin, side, pct) => `${coin} ${side} is ${pct} from liquidation`,
  markLiq: (mark, liq) => [mark !== null ? `Mark ${mark}` : null, liq !== null ? `Liq ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : ` ${what}`} is ${op} ${value}`,
  markLine: (mark) => `Mark ${mark}`,
  fundingNow: (rate, year) => `Now ${rate} · ${year} a year`,
  perpSpot: (perp, spot) => `Perp ${perp} · Spot ${spot}`,
  newOne: (coin) => `New on Hyperliquid: ${coin}`,
  upTo: (n) => `Up to ${n}× leverage`,
  newMany: 'New on Hyperliquid',
  more: (n) => `+${n} more`,
  fundingAgainst: (coin, side) => `Your ${coin} ${side} pays funding`,
  fundingLine: (rate, year) => `${rate} · about ${year} a year`,
  move: (coin, ch, m) => `${coin} ${ch} in ${m} min`,
  hours: (n) => `${n} h`,
  minutes: (n) => `${n} min`,
  event: (what) => (what.kind === 'earnings' ? `${what.symbol} earnings` : what.kind === 'cpi' ? 'US CPI' : what.kind === 'jobs' ? 'US jobs report' : 'Fed rate decision'),
  eventSoon: (title, when) => `${title} in ${when}`,
  closes: (when) => `US market closes in ${when}`,
  closedNow: 'US market is closed',
  holding: (list) => `You hold ${list} · prices can jump`,
  stalled: (coin) => `${coin} grid has stopped`,
  stalledLine: (m) => `A line filled ${m} min ago and the next order isn’t placed. Open RXN to let the grid go on.`,
  watching: (what, mark) => `Watching ${what} · now ${mark}`,
  watches: 'Watches',
  noWatches: 'No watches. Set one: /watch BTC 2% 15m',
  removedWatch: (what) => `Removed: ${what}.`,
  watchesCleared: 'Watches cleared.',
  noWatch: (n) => `No watch ${n}. /watches`,
  watchMax: (n) => `${n} watches is the most. Remove one: /watches`,
  noMarket: (coin) => `No market ${coin} on Hyperliquid.`,
  busy: 'Busy right now. Try again in a minute.',
  silent: 'Hyperliquid did not answer. Try again in a minute.',
  quietOn: (from, to, zone) => `Quiet ${from}–${to} · ${zone}\nAlerts come without a sound then. Liquidation, the Guard and a stopped bot always ring.`,
  quietOff: 'Quiet hours off: every alert rings.',
  funding: (on) => `Funding alerts ${on ? 'on' : 'off'}.`,
  events: (on) => `Calendar alerts ${on ? 'on' : 'off'}.`,
  stopNeedsSignature: 'Only a chat linked with your wallet’s signature can stop bots. This chat was linked without one.',
  stopNothing: 'No bot of yours runs on RXN’s server. A bot in RXN on your device is stopped there.',
  revoked: 'The owner of this address revoked this chat’s signature on rxn.gg. Alerts stay; this chat can no longer pause bots. To sign again, connect Telegram on rxn.gg/portfolio.',
  usage: {
    watch: 'Write it as /watch BTC 2% 15m — +2% for a rise only, -2% for a fall only.',
    unwatch: 'Write it as /unwatch 2 or /unwatch all.',
    quiet: 'Write it as /quiet 23-7, /quiet Europe/Kyiv or /quiet off.',
    funding: 'Write it as /funding on or /funding off.',
    events: 'Write it as /events on or /events off.',
  },
};

const UK_SIDE: Readonly<Record<Side, string>> = { long: 'лонг', short: 'шорт' };
const UK: Words = {
  position: (coin, side) => `${UK_SIDE[side]} ${coin}`,
  sep: ', ',
  open: 'Відкрити в RXN',
  openRxn: 'Відкрити RXN',
  long: (coin) => `Лонг ${coin}`,
  short: (coin) => `Шорт ${coin}`,
  remove: (n) => `Прибрати ${n}`,
  removed: 'Прибрано',
  gone: 'Вже прибрано',
  guardClosed: (coin, side) => `Guard закрив ваш ${UK_SIDE[side]} ${coin}`,
  liquidated: (coin, side) => `Ваш ${UK_SIDE[side]} ${coin} ліквідовано`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} за ${p} · PnL ${pnl}`,
  minAgo: (n) => `${n} хв тому`,
  hAgo: (n) => `${n} год тому`,
  risk: (coin, side, pct) => `${cap(UK_SIDE[side])} ${coin}: ${pct} до ліквідації`,
  markLiq: (mark, liq) => [mark !== null ? `Марк-ціна ${mark}` : null, liq !== null ? `ліквідація ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ': фінансування' : ': базис'} ${op === 'above' ? 'вище' : 'нижче'} ${value}`,
  markLine: (mark) => `Марк-ціна ${mark}`,
  fundingNow: (rate, year) => `Зараз ${rate} · ${year} на рік`,
  perpSpot: (perp, spot) => `Ф'ючерс ${perp} · спот ${spot}`,
  newOne: (coin) => `Нове на Hyperliquid: ${coin}`,
  upTo: (n) => `Плече до ${n}×`,
  newMany: 'Нове на Hyperliquid',
  more: (n) => `ще +${n}`,
  fundingAgainst: (coin, side) => `${cap(UK_SIDE[side])} ${coin} платить фінансування`,
  fundingLine: (rate, year) => `${rate} · близько ${year} на рік`,
  move: (coin, ch, m) => `${coin} ${ch} за ${m} хв`,
  hours: (n) => `${n} год`,
  minutes: (n) => `${n} хв`,
  event: (what) => (what.kind === 'earnings' ? `Звіт ${what.symbol}` : what.kind === 'cpi' ? 'Інфляція в США (CPI)' : what.kind === 'jobs' ? 'Звіт про ринок праці США' : 'Рішення ФРС щодо ставки'),
  eventSoon: (title, when) => `${title} через ${when}`,
  closes: (when) => `Біржа США закривається через ${when}`,
  closedNow: 'Біржа США закрита',
  holding: (list) => `У вас ${list} · ціна може стрибнути`,
  stalled: (coin) => `Грід ${coin} зупинився`,
  stalledLine: (m) => `Лінія виконалась ${m} хв тому, а наступного ордера немає. Відкрийте RXN, щоб грід продовжив.`,
  watching: (what, mark) => `Стежу: ${what} · зараз ${mark}`,
  watches: 'Нагляди',
  noWatches: 'Наглядів немає. Додати: /watch BTC 2% 15m',
  removedWatch: (what) => `Прибрано: ${what}.`,
  watchesCleared: 'Усі нагляди прибрано.',
  noWatch: (n) => `Нагляду ${n} немає. /watches`,
  watchMax: (n) => `Найбільше — ${n} наглядів. Приберіть один: /watches`,
  noMarket: (coin) => `На Hyperliquid немає ринку ${coin}.`,
  busy: 'Зараз зайнято. Спробуйте за хвилину.',
  silent: 'Hyperliquid не відповів. Спробуйте за хвилину.',
  quietOn: (from, to, zone) => `Тиша ${from}–${to} · ${zone}\nУ цей час сповіщення приходять без звуку. Ліквідація, Guard і зупинений бот — завжди зі звуком.`,
  quietOff: 'Тишу вимкнено: усі сповіщення зі звуком.',
  funding: (on) => `Сповіщення про фінансування ${on ? 'увімкнено' : 'вимкнено'}.`,
  events: (on) => `Сповіщення календаря ${on ? 'увімкнено' : 'вимкнено'}.`,
  stopNeedsSignature: 'Зупиняти ботів можна лише з чату, прив’язаного підписом гаманця. Цей чат прив’язано без підпису.',
  stopNothing: 'На сервері RXN ваших ботів немає. Бот у RXN на вашому пристрої зупиняється там.',
  revoked: 'Власник цієї адреси відкликав підпис цього чату на rxn.gg. Сповіщення лишаються; ставити ботів на паузу з цього чату більше не можна. Щоб підписати знову, підключіть Telegram на rxn.gg/portfolio.',
  usage: {
    watch: 'Напишіть так: /watch BTC 2% 15m. +2% — лише ріст, -2% — лише падіння.',
    unwatch: 'Напишіть так: /unwatch 2 або /unwatch all.',
    quiet: 'Напишіть так: /quiet 23-7, /quiet Europe/Kyiv або /quiet off.',
    funding: 'Напишіть так: /funding on або /funding off.',
    events: 'Напишіть так: /events on або /events off.',
  },
};

const RU_SIDE: Readonly<Record<Side, string>> = { long: 'лонг', short: 'шорт' };
const RU: Words = {
  position: (coin, side) => `${RU_SIDE[side]} ${coin}`,
  sep: ', ',
  open: 'Открыть в RXN',
  openRxn: 'Открыть RXN',
  long: (coin) => `Лонг ${coin}`,
  short: (coin) => `Шорт ${coin}`,
  remove: (n) => `Убрать ${n}`,
  removed: 'Убрано',
  gone: 'Уже убрано',
  guardClosed: (coin, side) => `Guard закрыл ваш ${RU_SIDE[side]} ${coin}`,
  liquidated: (coin, side) => `Ваш ${RU_SIDE[side]} ${coin} ликвидирован`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} по ${p} · PnL ${pnl}`,
  minAgo: (n) => `${n} мин назад`,
  hAgo: (n) => `${n} ч назад`,
  risk: (coin, side, pct) => `${cap(RU_SIDE[side])} ${coin}: ${pct} до ликвидации`,
  markLiq: (mark, liq) => [mark !== null ? `Марк-цена ${mark}` : null, liq !== null ? `ликвидация ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ': финансирование' : ': базис'} ${op === 'above' ? 'выше' : 'ниже'} ${value}`,
  markLine: (mark) => `Марк-цена ${mark}`,
  fundingNow: (rate, year) => `Сейчас ${rate} · ${year} в год`,
  perpSpot: (perp, spot) => `Фьючерс ${perp} · спот ${spot}`,
  newOne: (coin) => `Новое на Hyperliquid: ${coin}`,
  upTo: (n) => `Плечо до ${n}×`,
  newMany: 'Новое на Hyperliquid',
  more: (n) => `ещё +${n}`,
  fundingAgainst: (coin, side) => `${cap(RU_SIDE[side])} ${coin} платит финансирование`,
  fundingLine: (rate, year) => `${rate} · около ${year} в год`,
  move: (coin, ch, m) => `${coin} ${ch} за ${m} мин`,
  hours: (n) => `${n} ч`,
  minutes: (n) => `${n} мин`,
  event: (what) => (what.kind === 'earnings' ? `Отчёт ${what.symbol}` : what.kind === 'cpi' ? 'Инфляция в США (CPI)' : what.kind === 'jobs' ? 'Отчёт по рынку труда США' : 'Решение ФРС по ставке'),
  eventSoon: (title, when) => `${title} через ${when}`,
  closes: (when) => `Биржа США закрывается через ${when}`,
  closedNow: 'Биржа США закрыта',
  holding: (list) => `У вас ${list} · цена может резко сдвинуться`,
  stalled: (coin) => `Грид ${coin} остановился`,
  stalledLine: (m) => `Линия исполнилась ${m} мин назад, а следующего ордера нет. Откройте RXN, чтобы грид продолжил.`,
  watching: (what, mark) => `Слежу: ${what} · сейчас ${mark}`,
  watches: 'Наблюдения',
  noWatches: 'Наблюдений нет. Добавить: /watch BTC 2% 15m',
  removedWatch: (what) => `Убрано: ${what}.`,
  watchesCleared: 'Все наблюдения убраны.',
  noWatch: (n) => `Наблюдения ${n} нет. /watches`,
  watchMax: (n) => `Максимум — ${n} наблюдений. Уберите одно: /watches`,
  noMarket: (coin) => `На Hyperliquid нет рынка ${coin}.`,
  busy: 'Сейчас занято. Попробуйте через минуту.',
  silent: 'Hyperliquid не ответил. Попробуйте через минуту.',
  quietOn: (from, to, zone) => `Тишина ${from}–${to} · ${zone}\nВ это время уведомления приходят без звука. Ликвидация, Guard и остановленный бот — всегда со звуком.`,
  quietOff: 'Тишина выключена: все уведомления со звуком.',
  funding: (on) => `Уведомления о финансировании ${on ? 'включены' : 'выключены'}.`,
  events: (on) => `Уведомления календаря ${on ? 'включены' : 'выключены'}.`,
  stopNeedsSignature: 'Останавливать ботов можно только из чата, привязанного подписью кошелька. Этот чат привязан без подписи.',
  stopNothing: 'На сервере RXN ваших ботов нет. Бот в RXN на вашем устройстве останавливается там.',
  revoked: 'Владелец этого адреса отозвал подпись этого чата на rxn.gg. Уведомления остаются; ставить ботов на паузу из этого чата больше нельзя. Чтобы подписать снова, подключите Telegram на rxn.gg/portfolio.',
  usage: {
    watch: 'Напишите так: /watch BTC 2% 15m. +2% — только рост, -2% — только падение.',
    unwatch: 'Напишите так: /unwatch 2 или /unwatch all.',
    quiet: 'Напишите так: /quiet 23-7, /quiet Europe/Kyiv или /quiet off.',
    funding: 'Напишите так: /funding on или /funding off.',
    events: 'Напишите так: /events on или /events off.',
  },
};

const ES: Words = {
  position: (coin, side) => `${side} en ${coin}`,
  sep: ', ',
  open: 'Abrir en RXN',
  openRxn: 'Abrir RXN',
  long: (coin) => `Long ${coin}`,
  short: (coin) => `Short ${coin}`,
  remove: (n) => `Quitar ${n}`,
  removed: 'Quitado',
  gone: 'Ya no está',
  guardClosed: (coin, side) => `Guard cerró tu ${side} en ${coin}`,
  liquidated: (coin, side) => `Tu ${side} en ${coin} fue liquidado`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} a ${p} · PnL ${pnl}`,
  minAgo: (n) => `hace ${n} min`,
  hAgo: (n) => `hace ${n} h`,
  risk: (coin, side, pct) => `Tu ${side} en ${coin} está a ${pct} de la liquidación`,
  markLiq: (mark, liq) => [mark !== null ? `Precio de marca ${mark}` : null, liq !== null ? `liquidación ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ': financiación' : ': base'} ${op === 'above' ? 'por encima de' : 'por debajo de'} ${value}`,
  markLine: (mark) => `Precio de marca ${mark}`,
  fundingNow: (rate, year) => `Ahora ${rate} · ${year} al año`,
  perpSpot: (perp, spot) => `Perpetuo ${perp} · spot ${spot}`,
  newOne: (coin) => `Nuevo en Hyperliquid: ${coin}`,
  upTo: (n) => `Apalancamiento de hasta ${n}×`,
  newMany: 'Nuevo en Hyperliquid',
  more: (n) => `+${n} más`,
  fundingAgainst: (coin, side) => `Tu ${side} en ${coin} paga financiación`,
  fundingLine: (rate, year) => `${rate} · cerca del ${year} al año`,
  move: (coin, ch, m) => `${coin} ${ch} en ${m} min`,
  hours: (n) => `${n} h`,
  minutes: (n) => `${n} min`,
  event: (what) => (what.kind === 'earnings' ? `Resultados de ${what.symbol}` : what.kind === 'cpi' ? 'IPC de EE. UU.' : what.kind === 'jobs' ? 'Informe de empleo de EE. UU.' : 'Decisión de tipos de la Fed'),
  eventSoon: (title, when) => `${title} en ${when}`,
  closes: (when) => `La bolsa de EE. UU. cierra en ${when}`,
  closedNow: 'La bolsa de EE. UU. está cerrada',
  holding: (list) => `Posiciones abiertas: ${list} · el precio puede saltar`,
  stalled: (coin) => `El grid de ${coin} se detuvo`,
  stalledLine: (m) => `Una línea se ejecutó hace ${m} min y la siguiente orden no está puesta. Abre RXN para que el grid siga.`,
  watching: (what, mark) => `Vigilando ${what} · ahora ${mark}`,
  watches: 'Vigilancias',
  noWatches: 'No hay vigilancias. Crea una: /watch BTC 2% 15m',
  removedWatch: (what) => `Quitado: ${what}.`,
  watchesCleared: 'Vigilancias borradas.',
  noWatch: (n) => `No hay vigilancia ${n}. /watches`,
  watchMax: (n) => `Máximo ${n} vigilancias. Quita una: /watches`,
  noMarket: (coin) => `No hay mercado ${coin} en Hyperliquid.`,
  busy: 'Ahora mismo hay mucha carga. Inténtalo en un minuto.',
  silent: 'Hyperliquid no respondió. Inténtalo en un minuto.',
  quietOn: (from, to, zone) => `Silencio ${from}–${to} · ${zone}\nEn ese horario los avisos llegan sin sonido. La liquidación, Guard y un bot detenido siempre suenan.`,
  quietOff: 'Silencio desactivado: todos los avisos suenan.',
  funding: (on) => `Avisos de financiación ${on ? 'activados' : 'desactivados'}.`,
  events: (on) => `Avisos del calendario ${on ? 'activados' : 'desactivados'}.`,
  stopNeedsSignature: 'Solo un chat vinculado con la firma de tu billetera puede detener bots. Este chat se vinculó sin firma.',
  stopNothing: 'No tienes bots en el servidor de RXN. Un bot en RXN en tu dispositivo se detiene allí.',
  revoked: 'El dueño de esta dirección revocó la firma de este chat en rxn.gg. Las alertas siguen; este chat ya no puede pausar bots. Para firmar de nuevo, conecta Telegram en rxn.gg/portfolio.',
  usage: {
    watch: 'Escríbelo así: /watch BTC 2% 15m. +2% solo subidas, -2% solo bajadas.',
    unwatch: 'Escríbelo así: /unwatch 2 o /unwatch all.',
    quiet: 'Escríbelo así: /quiet 23-7, /quiet Europe/Madrid o /quiet off.',
    funding: 'Escríbelo así: /funding on o /funding off.',
    events: 'Escríbelo así: /events on o /events off.',
  },
};

/** French typography: a narrow no-break space before a colon. */
const NB = ' ';
const FR: Words = {
  position: (coin, side) => `${side} ${coin}`,
  sep: ', ',
  open: 'Ouvrir dans RXN',
  openRxn: 'Ouvrir RXN',
  long: (coin) => `Long ${coin}`,
  short: (coin) => `Short ${coin}`,
  remove: (n) => `Retirer ${n}`,
  removed: 'Retiré',
  gone: 'Déjà retiré',
  guardClosed: (coin, side) => `Guard a clôturé votre ${side} ${coin}`,
  liquidated: (coin, side) => `Votre ${side} ${coin} a été liquidé`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} à ${p} · PnL ${pnl}`,
  minAgo: (n) => `il y a ${n} min`,
  hAgo: (n) => `il y a ${n} h`,
  risk: (coin, side, pct) => `Votre ${side} ${coin} est à ${pct} de la liquidation`,
  markLiq: (mark, liq) => [mark !== null ? `Prix de marque ${mark}` : null, liq !== null ? `liquidation ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? `${NB}: financement` : `${NB}: base`} ${op === 'above' ? 'au-dessus de' : 'en dessous de'} ${value}`,
  markLine: (mark) => `Prix de marque ${mark}`,
  fundingNow: (rate, year) => `Actuellement ${rate} · ${year} par an`,
  perpSpot: (perp, spot) => `Perpétuel ${perp} · spot ${spot}`,
  newOne: (coin) => `Nouveau sur Hyperliquid${NB}: ${coin}`,
  upTo: (n) => `Levier jusqu’à ${n}×`,
  newMany: 'Nouveau sur Hyperliquid',
  more: (n) => `+${n} autres`,
  fundingAgainst: (coin, side) => `Votre ${side} ${coin} paie le financement`,
  fundingLine: (rate, year) => `${rate} · environ ${year} par an`,
  move: (coin, ch, m) => `${coin} ${ch} en ${m} min`,
  hours: (n) => `${n} h`,
  minutes: (n) => `${n} min`,
  event: (what) => (what.kind === 'earnings' ? `Résultats de ${what.symbol}` : what.kind === 'cpi' ? 'IPC américain' : what.kind === 'jobs' ? 'Rapport sur l’emploi américain' : 'Décision de taux de la Fed'),
  eventSoon: (title, when) => `${title} dans ${when}`,
  closes: (when) => `La Bourse américaine ferme dans ${when}`,
  closedNow: 'La Bourse américaine est fermée',
  holding: (list) => `Positions ouvertes${NB}: ${list} · le prix peut bondir`,
  stalled: (coin) => `Le grid ${coin} s’est arrêté`,
  stalledLine: (m) => `Une ligne a été exécutée il y a ${m} min et l’ordre suivant n’est pas placé. Ouvrez RXN pour que le grid reprenne.`,
  watching: (what, mark) => `Surveillance${NB}: ${what} · actuellement ${mark}`,
  watches: 'Surveillances',
  noWatches: `Aucune surveillance. En créer une${NB}: /watch BTC 2% 15m`,
  removedWatch: (what) => `Retiré${NB}: ${what}.`,
  watchesCleared: 'Surveillances supprimées.',
  noWatch: (n) => `Pas de surveillance ${n}. /watches`,
  watchMax: (n) => `${n} surveillances au maximum. Retirez-en une${NB}: /watches`,
  noMarket: (coin) => `Pas de marché ${coin} sur Hyperliquid.`,
  busy: 'Trop de demandes en ce moment. Réessayez dans une minute.',
  silent: 'Hyperliquid n’a pas répondu. Réessayez dans une minute.',
  quietOn: (from, to, zone) => `Silence ${from}–${to} · ${zone}\nPendant ces heures, les alertes arrivent sans son. La liquidation, Guard et un bot arrêté sonnent toujours.`,
  quietOff: `Silence désactivé${NB}: toutes les alertes sonnent.`,
  funding: (on) => `Alertes de financement ${on ? 'activées' : 'désactivées'}.`,
  events: (on) => `Alertes du calendrier ${on ? 'activées' : 'désactivées'}.`,
  stopNeedsSignature: 'Seul un chat lié par la signature de votre wallet peut arrêter des bots. Ce chat a été lié sans signature.',
  stopNothing: 'Aucun de vos bots ne tourne sur le serveur de RXN. Un bot dans RXN sur votre appareil s’arrête là-bas.',
  revoked: 'Le titulaire de cette adresse a révoqué la signature de ce chat sur rxn.gg. Les alertes restent ; ce chat ne peut plus mettre de bots en pause. Pour signer à nouveau, connectez Telegram sur rxn.gg/portfolio.',
  usage: {
    watch: `Écrivez${NB}: /watch BTC 2% 15m. +2% pour une hausse seulement, -2% pour une baisse seulement.`,
    unwatch: `Écrivez${NB}: /unwatch 2 ou /unwatch all.`,
    quiet: `Écrivez${NB}: /quiet 23-7, /quiet Europe/Paris ou /quiet off.`,
    funding: `Écrivez${NB}: /funding on ou /funding off.`,
    events: `Écrivez${NB}: /events on ou /events off.`,
  },
};

const PT: Words = {
  position: (coin, side) => `${side} em ${coin}`,
  sep: ', ',
  open: 'Abrir na RXN',
  openRxn: 'Abrir a RXN',
  long: (coin) => `Long ${coin}`,
  short: (coin) => `Short ${coin}`,
  remove: (n) => `Remover ${n}`,
  removed: 'Removido',
  gone: 'Já removido',
  guardClosed: (coin, side) => `O Guard fechou seu ${side} em ${coin}`,
  liquidated: (coin, side) => `Seu ${side} em ${coin} foi liquidado`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} a ${p} · PnL ${pnl}`,
  minAgo: (n) => `há ${n} min`,
  hAgo: (n) => `há ${n} h`,
  risk: (coin, side, pct) => `Seu ${side} em ${coin} está a ${pct} da liquidação`,
  markLiq: (mark, liq) => [mark !== null ? `Preço de marcação ${mark}` : null, liq !== null ? `liquidação ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ': financiamento' : ': base'} ${op === 'above' ? 'acima de' : 'abaixo de'} ${value}`,
  markLine: (mark) => `Preço de marcação ${mark}`,
  fundingNow: (rate, year) => `Agora ${rate} · ${year} ao ano`,
  perpSpot: (perp, spot) => `Perpétuo ${perp} · spot ${spot}`,
  newOne: (coin) => `Novo na Hyperliquid: ${coin}`,
  upTo: (n) => `Alavancagem de até ${n}×`,
  newMany: 'Novo na Hyperliquid',
  more: (n) => `+${n} outros`,
  fundingAgainst: (coin, side) => `Seu ${side} em ${coin} paga financiamento`,
  fundingLine: (rate, year) => `${rate} · cerca de ${year} ao ano`,
  move: (coin, ch, m) => `${coin} ${ch} em ${m} min`,
  hours: (n) => `${n} h`,
  minutes: (n) => `${n} min`,
  event: (what) => (what.kind === 'earnings' ? `Balanço da ${what.symbol}` : what.kind === 'cpi' ? 'CPI dos EUA' : what.kind === 'jobs' ? 'Relatório de emprego dos EUA' : 'Decisão de juros do Fed'),
  eventSoon: (title, when) => `${title} em ${when}`,
  closes: (when) => `A bolsa dos EUA fecha em ${when}`,
  closedNow: 'A bolsa dos EUA está fechada',
  holding: (list) => `Posições abertas: ${list} · o preço pode saltar`,
  stalled: (coin) => `O grid de ${coin} parou`,
  stalledLine: (m) => `Uma linha foi executada há ${m} min e a próxima ordem não foi colocada. Abra a RXN para o grid continuar.`,
  watching: (what, mark) => `Monitorando ${what} · agora ${mark}`,
  watches: 'Monitoramentos',
  noWatches: 'Nenhum monitoramento. Crie um: /watch BTC 2% 15m',
  removedWatch: (what) => `Removido: ${what}.`,
  watchesCleared: 'Monitoramentos removidos.',
  noWatch: (n) => `Não há monitoramento ${n}. /watches`,
  watchMax: (n) => `No máximo ${n} monitoramentos. Remova um: /watches`,
  noMarket: (coin) => `Não há mercado ${coin} na Hyperliquid.`,
  busy: 'Muita demanda agora. Tente de novo em um minuto.',
  silent: 'A Hyperliquid não respondeu. Tente de novo em um minuto.',
  quietOn: (from, to, zone) => `Silêncio ${from}–${to} · ${zone}\nNesse horário os alertas chegam sem som. Liquidação, Guard e bot parado sempre tocam.`,
  quietOff: 'Silêncio desativado: todos os alertas tocam.',
  funding: (on) => `Alertas de financiamento ${on ? 'ativados' : 'desativados'}.`,
  events: (on) => `Alertas do calendário ${on ? 'ativados' : 'desativados'}.`,
  stopNeedsSignature: 'Só um chat vinculado com a assinatura da sua carteira pode parar bots. Este chat foi vinculado sem assinatura.',
  stopNothing: 'Nenhum bot seu roda no servidor da RXN. Um bot na RXN no seu dispositivo é parado por lá.',
  revoked: 'O dono deste endereço revogou a assinatura deste chat no rxn.gg. Os alertas continuam; este chat não pode mais pausar bots. Para assinar de novo, conecte o Telegram em rxn.gg/portfolio.',
  usage: {
    watch: 'Escreva assim: /watch BTC 2% 15m. +2% só para alta, -2% só para queda.',
    unwatch: 'Escreva assim: /unwatch 2 ou /unwatch all.',
    quiet: 'Escreva assim: /quiet 23-7, /quiet America/Sao_Paulo ou /quiet off.',
    funding: 'Escreva assim: /funding on ou /funding off.',
    events: 'Escreva assim: /events on ou /events off.',
  },
};

const TR_SIDE: Readonly<Record<Side, string>> = { long: 'Long', short: 'Short' };
const TR: Words = {
  position: (coin, side) => `${coin} ${TR_SIDE[side]}`,
  sep: ', ',
  open: 'RXN’de aç',
  openRxn: 'RXN’i aç',
  long: (coin) => `Long ${coin}`,
  short: (coin) => `Short ${coin}`,
  remove: (n) => `${n}. kaldır`,
  removed: 'Kaldırıldı',
  gone: 'Zaten kaldırılmış',
  guardClosed: (coin, side) => `Guard, ${coin} ${TR_SIDE[side]} pozisyonunuzu kapattı`,
  liquidated: (coin, side) => `${coin} ${TR_SIDE[side]} pozisyonunuz likide edildi`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol}, fiyat ${p} · PnL ${pnl}`,
  minAgo: (n) => `${n} dk önce`,
  hAgo: (n) => `${n} sa önce`,
  risk: (coin, side, pct) => `${coin} ${TR_SIDE[side]} pozisyonunuz likidasyona ${pct} uzaklıkta`,
  markLiq: (mark, liq) => [mark !== null ? `İşaret fiyatı ${mark}` : null, liq !== null ? `likidasyon ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ' fonlama' : ' baz farkı'} ${value} ${op === 'above' ? 'üzerinde' : 'altında'}`,
  markLine: (mark) => `İşaret fiyatı ${mark}`,
  fundingNow: (rate, year) => `Şu an ${rate} · yıllık ${year}`,
  perpSpot: (perp, spot) => `Vadeli ${perp} · spot ${spot}`,
  newOne: (coin) => `Hyperliquid’de yeni: ${coin}`,
  upTo: (n) => `${n}× kaldıraca kadar`,
  newMany: 'Hyperliquid’de yeni',
  more: (n) => `+${n} daha`,
  fundingAgainst: (coin, side) => `${coin} ${TR_SIDE[side]} pozisyonunuz fonlama ödüyor`,
  fundingLine: (rate, year) => `${rate} · yıllık yaklaşık ${year}`,
  move: (coin, ch, m) => `${coin} ${m} dakikada ${ch}`,
  hours: (n) => `${n} sa`,
  minutes: (n) => `${n} dk`,
  event: (what) => (what.kind === 'earnings' ? `${what.symbol} bilançosu` : what.kind === 'cpi' ? 'ABD TÜFE' : what.kind === 'jobs' ? 'ABD istihdam raporu' : 'Fed faiz kararı'),
  eventSoon: (title, when) => `${title}: ${when} sonra`,
  closes: (when) => `ABD borsası ${when} sonra kapanıyor`,
  closedNow: 'ABD borsası kapalı',
  holding: (list) => `Açık pozisyonunuz: ${list} · fiyat sert hareket edebilir`,
  stalled: (coin) => `${coin} grid’i durdu`,
  stalledLine: (m) => `Bir çizgi ${m} dk önce gerçekleşti ve sonraki emir verilmedi. Grid’in devam etmesi için RXN’i açın.`,
  watching: (what, mark) => `İzleniyor: ${what} · şu an ${mark}`,
  watches: 'İzlemeler',
  noWatches: 'İzleme yok. Eklemek için: /watch BTC 2% 15m',
  removedWatch: (what) => `Kaldırıldı: ${what}.`,
  watchesCleared: 'İzlemeler temizlendi.',
  noWatch: (n) => `${n} numaralı izleme yok. /watches`,
  watchMax: (n) => `En fazla ${n} izleme. Birini kaldırın: /watches`,
  noMarket: (coin) => `Hyperliquid’de ${coin} piyasası yok.`,
  busy: 'Şu an yoğun. Bir dakika sonra tekrar deneyin.',
  silent: 'Hyperliquid yanıt vermedi. Bir dakika sonra tekrar deneyin.',
  quietOn: (from, to, zone) => `Sessiz saatler ${from}–${to} · ${zone}\nBu saatlerde bildirimler sessiz gelir. Likidasyon, Guard ve duran bot her zaman sesli gelir.`,
  quietOff: 'Sessiz saatler kapalı: tüm bildirimler sesli.',
  funding: (on) => `Fonlama bildirimleri ${on ? 'açık' : 'kapalı'}.`,
  events: (on) => `Takvim bildirimleri ${on ? 'açık' : 'kapalı'}.`,
  stopNeedsSignature: 'Botları yalnızca cüzdan imzasıyla bağlanmış bir sohbet durdurabilir. Bu sohbet imzasız bağlandı.',
  stopNothing: 'RXN sunucusunda çalışan botunuz yok. Cihazınızdaki RXN’de çalışan bot orada durdurulur.',
  revoked: 'Bu adresin sahibi, bu sohbetin imzasını rxn.gg’de iptal etti. Uyarılar sürüyor; bu sohbet artık botları duraklatamaz. Yeniden imzalamak için Telegram’ı rxn.gg/portfolio’da bağlayın.',
  usage: {
    watch: 'Şöyle yazın: /watch BTC 2% 15m. Yalnızca yükseliş için +2%, yalnızca düşüş için -2%.',
    unwatch: 'Şöyle yazın: /unwatch 2 veya /unwatch all.',
    quiet: 'Şöyle yazın: /quiet 23-7, /quiet Europe/Istanbul veya /quiet off.',
    funding: 'Şöyle yazın: /funding on veya /funding off.',
    events: 'Şöyle yazın: /events on veya /events off.',
  },
};

const ZH_SIDE: Readonly<Record<Side, string>> = { long: '多仓', short: '空仓' };
const ZH: Words = {
  position: (coin, side) => `${coin} ${ZH_SIDE[side]}`,
  sep: '、',
  open: '在 RXN 中打开',
  openRxn: '打开 RXN',
  long: (coin) => `做多 ${coin}`,
  short: (coin) => `做空 ${coin}`,
  remove: (n) => `移除 ${n}`,
  removed: '已移除',
  gone: '已不存在',
  guardClosed: (coin, side) => `Guard 已平掉您的 ${coin} ${ZH_SIDE[side]}`,
  liquidated: (coin, side) => `您的 ${coin} ${ZH_SIDE[side]}已被强平`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol}，价格 ${p} · 盈亏 ${pnl}`,
  minAgo: (n) => `${n} 分钟前`,
  hAgo: (n) => `${n} 小时前`,
  risk: (coin, side, pct) => `您的 ${coin} ${ZH_SIDE[side]}距强平价仅 ${pct}`,
  markLiq: (mark, liq) => [mark !== null ? `标记价格 ${mark}` : null, liq !== null ? `强平价格 ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin} ${what === 'price' ? '' : what === 'funding' ? '资金费率' : '基差'}${op === 'above' ? '高于' : '低于'} ${value}`,
  markLine: (mark) => `标记价格 ${mark}`,
  fundingNow: (rate, year) => `当前 ${rate} · 年化 ${year}`,
  perpSpot: (perp, spot) => `永续 ${perp} · 现货 ${spot}`,
  newOne: (coin) => `Hyperliquid 新上线：${coin}`,
  upTo: (n) => `最高 ${n}倍杠杆`,
  newMany: 'Hyperliquid 新上线',
  more: (n) => `另有 ${n} 个`,
  fundingAgainst: (coin, side) => `您的 ${coin} ${ZH_SIDE[side]}正在支付资金费用`,
  fundingLine: (rate, year) => `${rate} · 年化约 ${year}`,
  move: (coin, ch, m) => `${coin} ${m} 分钟内 ${ch}`,
  hours: (n) => `${n} 小时`,
  minutes: (n) => `${n} 分钟`,
  event: (what) => (what.kind === 'earnings' ? `${what.symbol} 财报` : what.kind === 'cpi' ? '美国 CPI' : what.kind === 'jobs' ? '美国非农就业报告' : '美联储利率决议'),
  eventSoon: (title, when) => `${when}后：${title}`,
  closes: (when) => `美股将在 ${when}后休市`,
  closedNow: '美股休市中',
  holding: (list) => `您持有 ${list} · 价格可能大幅跳动`,
  stalled: (coin) => `${coin} 网格已停止`,
  stalledLine: (m) => `一条网格线 ${m} 分钟前已成交，下一笔委托尚未挂出。打开 RXN 即可让网格继续。`,
  watching: (what, mark) => `已开始盯盘：${what} · 当前 ${mark}`,
  watches: '盯盘提醒',
  noWatches: '暂无盯盘提醒。添加：/watch BTC 2% 15m',
  removedWatch: (what) => `已移除：${what}`,
  watchesCleared: '已清空盯盘提醒。',
  noWatch: (n) => `没有第 ${n} 条。/watches`,
  watchMax: (n) => `最多 ${n} 条。请先移除一条：/watches`,
  noMarket: (coin) => `Hyperliquid 上没有 ${coin} 市场。`,
  busy: '当前繁忙，请一分钟后再试。',
  silent: 'Hyperliquid 未响应，请一分钟后再试。',
  quietOn: (from, to, zone) => `免打扰 ${from}–${to} · ${zone}\n此时段提醒静音送达。强平、Guard 和机器人停止始终有提示音。`,
  quietOff: '已关闭免打扰：所有提醒都有提示音。',
  funding: (on) => `资金费用提醒已${on ? '开启' : '关闭'}。`,
  events: (on) => `日历提醒已${on ? '开启' : '关闭'}。`,
  stopNeedsSignature: '只有通过钱包签名绑定的聊天才能停止机器人。此聊天未经签名绑定。',
  stopNothing: 'RXN 服务器上没有运行您的机器人。在您设备上的 RXN 中运行的机器人，请在那里停止。',
  revoked: '此地址的所有者已在 rxn.gg 上撤销此聊天的签名。提醒照常；此聊天不能再暂停机器人。如需重新签名，请在 rxn.gg/portfolio 连接 Telegram。',
  usage: {
    watch: '请这样输入：/watch BTC 2% 15m。+2% 仅提醒上涨，-2% 仅提醒下跌。',
    unwatch: '请这样输入：/unwatch 2 或 /unwatch all。',
    quiet: '请这样输入：/quiet 23-7、/quiet Asia/Shanghai 或 /quiet off。',
    funding: '请这样输入：/funding on 或 /funding off。',
    events: '请这样输入：/events on 或 /events off。',
  },
};

const KO_SIDE: Readonly<Record<Side, string>> = { long: '롱', short: '숏' };
const KO: Words = {
  position: (coin, side) => `${coin} ${KO_SIDE[side]}`,
  sep: ', ',
  open: 'RXN에서 열기',
  openRxn: 'RXN 열기',
  long: (coin) => `${coin} 롱`,
  short: (coin) => `${coin} 숏`,
  remove: (n) => `${n} 삭제`,
  removed: '삭제했어요',
  gone: '이미 삭제됐어요',
  guardClosed: (coin, side) => `Guard가 ${coin} ${KO_SIDE[side]} 포지션을 종료했어요`,
  liquidated: (coin, side) => `${coin} ${KO_SIDE[side]} 포지션이 청산됐어요`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} · 가격 ${p} · 손익 ${pnl}`,
  minAgo: (n) => `${n}분 전`,
  hAgo: (n) => `${n}시간 전`,
  risk: (coin, side, pct) => `${coin} ${KO_SIDE[side]} 포지션, 청산가까지 ${pct}`,
  markLiq: (mark, liq) => [mark !== null ? `마크 가격 ${mark}` : null, liq !== null ? `청산가 ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ' 펀딩비' : ' 베이시스'} ${value} ${op === 'above' ? '이상' : '이하'}`,
  markLine: (mark) => `마크 가격 ${mark}`,
  fundingNow: (rate, year) => `현재 ${rate} · 연 ${year}`,
  perpSpot: (perp, spot) => `무기한 ${perp} · 현물 ${spot}`,
  newOne: (coin) => `Hyperliquid 신규 상장: ${coin}`,
  upTo: (n) => `최대 ${n}배 레버리지`,
  newMany: 'Hyperliquid 신규 상장',
  more: (n) => `외 ${n}개`,
  fundingAgainst: (coin, side) => `${coin} ${KO_SIDE[side]} 포지션이 펀딩비를 내고 있어요`,
  fundingLine: (rate, year) => `${rate} · 연 약 ${year}`,
  move: (coin, ch, m) => `${coin} ${m}분 동안 ${ch}`,
  hours: (n) => `${n}시간`,
  minutes: (n) => `${n}분`,
  event: (what) => (what.kind === 'earnings' ? `${what.symbol} 실적 발표` : what.kind === 'cpi' ? '미국 CPI' : what.kind === 'jobs' ? '미국 고용 보고서' : '연준 금리 결정'),
  eventSoon: (title, when) => `${when} 후 ${title}`,
  closes: (when) => `미국 증시 ${when} 후 휴장`,
  closedNow: '미국 증시 휴장 중',
  holding: (list) => `보유 중: ${list} · 가격이 크게 움직일 수 있어요`,
  stalled: (coin) => `${coin} 그리드가 멈췄어요`,
  stalledLine: (m) => `${m}분 전 그리드 라인이 체결됐지만 다음 주문이 없어요. RXN을 열면 그리드가 이어서 진행돼요.`,
  watching: (what, mark) => `감시 시작: ${what} · 현재 ${mark}`,
  watches: '감시 목록',
  noWatches: '감시 항목이 없어요. 추가: /watch BTC 2% 15m',
  removedWatch: (what) => `삭제했어요: ${what}`,
  watchesCleared: '감시 목록을 비웠어요.',
  noWatch: (n) => `${n}번 항목이 없어요. /watches`,
  watchMax: (n) => `최대 ${n}개까지예요. 하나를 삭제해 주세요: /watches`,
  noMarket: (coin) => `Hyperliquid에 ${coin} 마켓이 없어요.`,
  busy: '지금은 요청이 많아요. 1분 후 다시 시도해 주세요.',
  silent: 'Hyperliquid가 응답하지 않았어요. 1분 후 다시 시도해 주세요.',
  quietOn: (from, to, zone) => `방해 금지 ${from}–${to} · ${zone}\n이 시간에는 알림이 무음으로 와요. 청산, Guard, 봇 정지는 항상 소리가 나요.`,
  quietOff: '방해 금지를 껐어요: 모든 알림에 소리가 나요.',
  funding: (on) => `펀딩비 알림을 ${on ? '켰어요' : '껐어요'}.`,
  events: (on) => `캘린더 알림을 ${on ? '켰어요' : '껐어요'}.`,
  stopNeedsSignature: '지갑 서명으로 연결한 채팅에서만 봇을 멈출 수 있어요. 이 채팅은 서명 없이 연결됐어요.',
  stopNothing: 'RXN 서버에서 실행 중인 봇이 없어요. 기기의 RXN에서 실행 중인 봇은 그곳에서 멈춰 주세요.',
  revoked: '이 주소의 소유자가 rxn.gg에서 이 채팅의 서명을 철회했어요. 알림은 그대로 오지만, 이 채팅에서 더 이상 봇을 일시 정지할 수 없어요. 다시 서명하려면 rxn.gg/portfolio에서 Telegram을 연결하세요.',
  usage: {
    watch: '이렇게 입력해 주세요: /watch BTC 2% 15m. 상승만 +2%, 하락만 -2%.',
    unwatch: '이렇게 입력해 주세요: /unwatch 2 또는 /unwatch all.',
    quiet: '이렇게 입력해 주세요: /quiet 23-7, /quiet Asia/Seoul 또는 /quiet off.',
    funding: '이렇게 입력해 주세요: /funding on 또는 /funding off.',
    events: '이렇게 입력해 주세요: /events on 또는 /events off.',
  },
};

const JA_SIDE: Readonly<Record<Side, string>> = { long: 'ロング', short: 'ショート' };
const JA: Words = {
  position: (coin, side) => `${coin}の${JA_SIDE[side]}`,
  sep: '、',
  open: 'RXNで開く',
  openRxn: 'RXNを開く',
  long: (coin) => `${coin} ロング`,
  short: (coin) => `${coin} ショート`,
  remove: (n) => `${n}を削除`,
  removed: '削除しました',
  gone: 'すでに削除されています',
  guardClosed: (coin, side) => `Guardが${coin}の${JA_SIDE[side]}ポジションを決済しました`,
  liquidated: (coin, side) => `${coin}の${JA_SIDE[side]}ポジションが清算されました`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol}・価格 ${p}・損益 ${pnl}`,
  minAgo: (n) => `${n}分前`,
  hAgo: (n) => `${n}時間前`,
  risk: (coin, side, pct) => `${coin}の${JA_SIDE[side]}ポジション、清算価格まで${pct}`,
  markLiq: (mark, liq) => [mark !== null ? `マーク価格 ${mark}` : null, liq !== null ? `清算価格 ${liq}` : null].filter(Boolean).join('・'),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? 'の資金調達率' : 'のベーシス'}が${value}を${op === 'above' ? '上回りました' : '下回りました'}`,
  markLine: (mark) => `マーク価格 ${mark}`,
  fundingNow: (rate, year) => `現在 ${rate}・年率 ${year}`,
  perpSpot: (perp, spot) => `無期限先物 ${perp}・現物 ${spot}`,
  newOne: (coin) => `Hyperliquidに新規上場：${coin}`,
  upTo: (n) => `最大${n}倍のレバレッジ`,
  newMany: 'Hyperliquidに新規上場',
  more: (n) => `ほか${n}件`,
  fundingAgainst: (coin, side) => `${coin}の${JA_SIDE[side]}ポジションが資金調達料を支払っています`,
  fundingLine: (rate, year) => `${rate}・年率 約${year}`,
  move: (coin, ch, m) => `${coin} ${m}分で${ch}`,
  hours: (n) => `${n}時間`,
  minutes: (n) => `${n}分`,
  event: (what) => (what.kind === 'earnings' ? `${what.symbol}の決算` : what.kind === 'cpi' ? '米国CPI' : what.kind === 'jobs' ? '米国雇用統計' : 'FRBの政策金利発表'),
  eventSoon: (title, when) => `${when}後に${title}`,
  closes: (when) => `米国市場は${when}後に休場`,
  closedNow: '米国市場は休場中です',
  holding: (list) => `保有中：${list}・価格が急変する可能性があります`,
  stalled: (coin) => `${coin}のグリッドが停止しています`,
  stalledLine: (m) => `${m}分前にラインが約定しましたが、次の注文が出ていません。RXNを開くとグリッドが再開します。`,
  watching: (what, mark) => `監視中：${what}・現在 ${mark}`,
  watches: '監視リスト',
  noWatches: '監視はありません。追加：/watch BTC 2% 15m',
  removedWatch: (what) => `削除しました：${what}`,
  watchesCleared: '監視をすべて削除しました。',
  noWatch: (n) => `${n}番の監視はありません。/watches`,
  watchMax: (n) => `監視は最大${n}件です。1件削除してください：/watches`,
  noMarket: (coin) => `Hyperliquidに${coin}の市場はありません。`,
  busy: 'ただいま混み合っています。1分後にもう一度お試しください。',
  silent: 'Hyperliquidから応答がありません。1分後にもう一度お試しください。',
  quietOn: (from, to, zone) => `おやすみモード ${from}–${to}・${zone}\nこの時間の通知は音なしで届きます。清算、Guard、ボット停止は常に音が鳴ります。`,
  quietOff: 'おやすみモードをオフにしました：すべての通知で音が鳴ります。',
  funding: (on) => `資金調達料の通知を${on ? 'オン' : 'オフ'}にしました。`,
  events: (on) => `カレンダー通知を${on ? 'オン' : 'オフ'}にしました。`,
  stopNeedsSignature: 'ボットを停止できるのは、ウォレットの署名で連携したチャットだけです。このチャットは署名なしで連携されています。',
  stopNothing: 'RXNのサーバーで動いているボットはありません。端末のRXNで動くボットは、そちらで停止してください。',
  revoked: 'このアドレスの所有者が rxn.gg でこのチャットの署名を取り消しました。通知は届きますが、このチャットからボットを一時停止することはできなくなりました。もう一度署名するには、rxn.gg/portfolio で Telegram を接続してください。',
  usage: {
    watch: '次のように入力してください：/watch BTC 2% 15m。上昇のみは+2%、下落のみは-2%。',
    unwatch: '次のように入力してください：/unwatch 2 または /unwatch all。',
    quiet: '次のように入力してください：/quiet 23-7、/quiet Asia/Tokyo または /quiet off。',
    funding: '次のように入力してください：/funding on または /funding off。',
    events: '次のように入力してください：/events on または /events off。',
  },
};

const VI: Words = {
  position: (coin, side) => `${side === 'long' ? 'Long' : 'Short'} ${coin}`,
  sep: ', ',
  open: 'Mở trong RXN',
  openRxn: 'Mở RXN',
  long: (coin) => `Long ${coin}`,
  short: (coin) => `Short ${coin}`,
  remove: (n) => `Xóa ${n}`,
  removed: 'Đã xóa',
  gone: 'Đã xóa trước đó',
  guardClosed: (coin, side) => `Guard đã đóng vị thế ${side === 'long' ? 'Long' : 'Short'} ${coin} của bạn`,
  liquidated: (coin, side) => `Vị thế ${side === 'long' ? 'Long' : 'Short'} ${coin} của bạn đã bị thanh lý`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} giá ${p} · PnL ${pnl}`,
  minAgo: (n) => `${n} phút trước`,
  hAgo: (n) => `${n} giờ trước`,
  risk: (coin, side, pct) => `Vị thế ${side === 'long' ? 'Long' : 'Short'} ${coin} cách giá thanh lý ${pct}`,
  markLiq: (mark, liq) => [mark !== null ? `Giá đánh dấu ${mark}` : null, liq !== null ? `giá thanh lý ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ': phí funding' : ': basis'} ${op === 'above' ? 'trên' : 'dưới'} ${value}`,
  markLine: (mark) => `Giá đánh dấu ${mark}`,
  fundingNow: (rate, year) => `Hiện tại ${rate} · ${year} mỗi năm`,
  perpSpot: (perp, spot) => `Vĩnh cửu ${perp} · Spot ${spot}`,
  newOne: (coin) => `Mới trên Hyperliquid: ${coin}`,
  upTo: (n) => `Đòn bẩy tối đa ${n}×`,
  newMany: 'Mới trên Hyperliquid',
  more: (n) => `+${n} khác`,
  fundingAgainst: (coin, side) => `Vị thế ${side === 'long' ? 'Long' : 'Short'} ${coin} của bạn đang trả phí funding`,
  fundingLine: (rate, year) => `${rate} · khoảng ${year} mỗi năm`,
  move: (coin, ch, m) => `${coin} ${ch} trong ${m} phút`,
  hours: (n) => `${n} giờ`,
  minutes: (n) => `${n} phút`,
  event: (what) => (what.kind === 'earnings' ? `Báo cáo kết quả kinh doanh ${what.symbol}` : what.kind === 'cpi' ? 'CPI Mỹ' : what.kind === 'jobs' ? 'Báo cáo việc làm Mỹ' : 'Quyết định lãi suất của Fed'),
  eventSoon: (title, when) => `${title} sau ${when}`,
  closes: (when) => `Sàn Mỹ đóng cửa sau ${when}`,
  closedNow: 'Sàn Mỹ đang đóng cửa',
  holding: (list) => `Bạn đang giữ ${list} · giá có thể biến động mạnh`,
  stalled: (coin) => `Grid ${coin} đã dừng`,
  stalledLine: (m) => `Một đường lưới khớp ${m} phút trước nhưng chưa có lệnh tiếp theo. Mở RXN để grid chạy tiếp.`,
  watching: (what, mark) => `Đang theo dõi ${what} · hiện tại ${mark}`,
  watches: 'Danh sách theo dõi',
  noWatches: 'Chưa có mục theo dõi. Thêm: /watch BTC 2% 15m',
  removedWatch: (what) => `Đã xóa: ${what}.`,
  watchesCleared: 'Đã xóa hết mục theo dõi.',
  noWatch: (n) => `Không có mục ${n}. /watches`,
  watchMax: (n) => `Tối đa ${n} mục. Hãy xóa bớt một mục: /watches`,
  noMarket: (coin) => `Không có thị trường ${coin} trên Hyperliquid.`,
  busy: 'Hệ thống đang bận. Hãy thử lại sau một phút.',
  silent: 'Hyperliquid không phản hồi. Hãy thử lại sau một phút.',
  quietOn: (from, to, zone) => `Giờ yên lặng ${from}–${to} · ${zone}\nTrong giờ này thông báo đến không có âm thanh. Thanh lý, Guard và bot dừng luôn có âm thanh.`,
  quietOff: 'Đã tắt giờ yên lặng: mọi thông báo đều có âm thanh.',
  funding: (on) => `Đã ${on ? 'bật' : 'tắt'} thông báo phí funding.`,
  events: (on) => `Đã ${on ? 'bật' : 'tắt'} thông báo lịch sự kiện.`,
  stopNeedsSignature: 'Chỉ cuộc trò chuyện liên kết bằng chữ ký ví mới dừng được bot. Cuộc trò chuyện này được liên kết không có chữ ký.',
  stopNothing: 'Không có bot nào của bạn chạy trên máy chủ RXN. Bot chạy trong RXN trên thiết bị của bạn được dừng tại đó.',
  revoked: 'Chủ sở hữu địa chỉ này đã thu hồi chữ ký của cuộc trò chuyện này trên rxn.gg. Cảnh báo vẫn giữ nguyên; cuộc trò chuyện này không thể tạm dừng bot nữa. Để ký lại, hãy kết nối Telegram tại rxn.gg/portfolio.',
  usage: {
    watch: 'Hãy viết: /watch BTC 2% 15m. +2% chỉ khi tăng, -2% chỉ khi giảm.',
    unwatch: 'Hãy viết: /unwatch 2 hoặc /unwatch all.',
    quiet: 'Hãy viết: /quiet 23-7, /quiet Asia/Ho_Chi_Minh hoặc /quiet off.',
    funding: 'Hãy viết: /funding on hoặc /funding off.',
    events: 'Hãy viết: /events on hoặc /events off.',
  },
};

const ID: Words = {
  position: (coin, side) => `${side === 'long' ? 'Long' : 'Short'} ${coin}`,
  sep: ', ',
  open: 'Buka di RXN',
  openRxn: 'Buka RXN',
  long: (coin) => `Long ${coin}`,
  short: (coin) => `Short ${coin}`,
  remove: (n) => `Hapus ${n}`,
  removed: 'Dihapus',
  gone: 'Sudah dihapus',
  guardClosed: (coin, side) => `Guard menutup posisi ${side === 'long' ? 'Long' : 'Short'} ${coin} Anda`,
  liquidated: (coin, side) => `Posisi ${side === 'long' ? 'Long' : 'Short'} ${coin} Anda terlikuidasi`,
  closeLine: (size, symbol, p, pnl) => `${size} ${symbol} di ${p} · PnL ${pnl}`,
  minAgo: (n) => `${n} menit lalu`,
  hAgo: (n) => `${n} jam lalu`,
  risk: (coin, side, pct) => `Posisi ${side === 'long' ? 'Long' : 'Short'} ${coin} berjarak ${pct} dari likuidasi`,
  markLiq: (mark, liq) => [mark !== null ? `Harga mark ${mark}` : null, liq !== null ? `likuidasi ${liq}` : null].filter(Boolean).join(' · '),
  alertHead: (what, coin, op, value) => `${coin}${what === 'price' ? '' : what === 'funding' ? ': funding' : ': basis'} ${op === 'above' ? 'di atas' : 'di bawah'} ${value}`,
  markLine: (mark) => `Harga mark ${mark}`,
  fundingNow: (rate, year) => `Sekarang ${rate} · ${year} per tahun`,
  perpSpot: (perp, spot) => `Perpetual ${perp} · Spot ${spot}`,
  newOne: (coin) => `Baru di Hyperliquid: ${coin}`,
  upTo: (n) => `Leverage hingga ${n}×`,
  newMany: 'Baru di Hyperliquid',
  more: (n) => `+${n} lainnya`,
  fundingAgainst: (coin, side) => `Posisi ${side === 'long' ? 'Long' : 'Short'} ${coin} Anda membayar funding`,
  fundingLine: (rate, year) => `${rate} · sekitar ${year} per tahun`,
  move: (coin, ch, m) => `${coin} ${ch} dalam ${m} menit`,
  hours: (n) => `${n} jam`,
  minutes: (n) => `${n} menit`,
  event: (what) => (what.kind === 'earnings' ? `Laporan keuangan ${what.symbol}` : what.kind === 'cpi' ? 'CPI AS' : what.kind === 'jobs' ? 'Laporan tenaga kerja AS' : 'Keputusan suku bunga The Fed'),
  eventSoon: (title, when) => `${title} dalam ${when}`,
  closes: (when) => `Bursa AS tutup dalam ${when}`,
  closedNow: 'Bursa AS sedang tutup',
  holding: (list) => `Anda memegang ${list} · harga bisa melonjak`,
  stalled: (coin) => `Grid ${coin} berhenti`,
  stalledLine: (m) => `Satu garis tereksekusi ${m} menit lalu dan order berikutnya belum dipasang. Buka RXN agar grid berlanjut.`,
  watching: (what, mark) => `Memantau ${what} · sekarang ${mark}`,
  watches: 'Pantauan',
  noWatches: 'Belum ada pantauan. Tambah: /watch BTC 2% 15m',
  removedWatch: (what) => `Dihapus: ${what}.`,
  watchesCleared: 'Semua pantauan dihapus.',
  noWatch: (n) => `Pantauan ${n} tidak ada. /watches`,
  watchMax: (n) => `Maksimal ${n} pantauan. Hapus satu: /watches`,
  noMarket: (coin) => `Tidak ada pasar ${coin} di Hyperliquid.`,
  busy: 'Sedang sibuk. Coba lagi dalam satu menit.',
  silent: 'Hyperliquid tidak menjawab. Coba lagi dalam satu menit.',
  quietOn: (from, to, zone) => `Jam senyap ${from}–${to} · ${zone}\nSelama jam ini notifikasi masuk tanpa suara. Likuidasi, Guard, dan bot yang berhenti selalu berbunyi.`,
  quietOff: 'Jam senyap mati: semua notifikasi berbunyi.',
  funding: (on) => `Notifikasi funding ${on ? 'aktif' : 'nonaktif'}.`,
  events: (on) => `Notifikasi kalender ${on ? 'aktif' : 'nonaktif'}.`,
  stopNeedsSignature: 'Hanya chat yang ditautkan dengan tanda tangan wallet yang bisa menghentikan bot. Chat ini ditautkan tanpa tanda tangan.',
  stopNothing: 'Tidak ada bot Anda yang berjalan di server RXN. Bot di RXN pada perangkat Anda dihentikan di sana.',
  revoked: 'Pemilik alamat ini mencabut tanda tangan chat ini di rxn.gg. Notifikasi tetap berjalan; chat ini tidak bisa lagi menjeda bot. Untuk menandatangani lagi, hubungkan Telegram di rxn.gg/portfolio.',
  usage: {
    watch: 'Tulis seperti ini: /watch BTC 2% 15m. +2% hanya saat naik, -2% hanya saat turun.',
    unwatch: 'Tulis seperti ini: /unwatch 2 atau /unwatch all.',
    quiet: 'Tulis seperti ini: /quiet 23-7, /quiet Asia/Jakarta atau /quiet off.',
    funding: 'Tulis seperti ini: /funding on atau /funding off.',
    events: 'Tulis seperti ini: /events on atau /events off.',
  },
};

export const WORDS: Readonly<Record<Lang, Words>> = { en: EN, es: ES, fr: FR, id: ID, ja: JA, ko: KO, pt: PT, ru: RU, tr: TR, uk: UK, vi: VI, zh: ZH };
