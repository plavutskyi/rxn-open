/**
 * The market wire: what is new on one market, as one feed — for the line beside the chart, the full feed a tap
 * away, and an agent's read (`lib/reads/wire.ts`). Every item is a fact with its time and its source; nothing is guessed,
 * nothing is advice. Only sources RXN already reads:
 *
 * - **the calendar** (`events.ts`): the company's earnings (Nasdaq), US CPI, jobs and the Fed's decision (BLS, the Fed),
 *   oil's EIA report and OPEC+ meetings, US market holidays (NYSE) — for every class but crypto, as the calendar says;
 * - **a listing**: the market's first daily candle on Hyperliquid, within `WIRE.listingDays`;
 * - **unusual funding**: a settled hour — or this hour's rate — past the highest or below the lowest of the week behind it
 *   (the webhooks' rule, `lib/v1/webhooks/events.ts` `fundingRecordOf`: at least `RECORD_HOURS` of history behind);
 * - **a big move**: the day's change of a HIP-3 market that is not crypto, by the editor's own thresholds (`WIRE.move` —
 *   `lib/editor/collect.ts` `COLLECT.move`, held equal by a test);
 * - **the editor's facts**: an SEC filing the editor read for the market (its log);
 * - **news**: an article on rxn.gg/news about the market, published by a person.
 *
 * An item is in the feed while it is recent (`WIRE.pastHours`) or due soon (`WIRE.aheadHours`); the line beside the chart
 * is the one that matters most now (`lineOf`) — and no line at all when the feed is empty.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { inUnit } from '../../engine/funding.ts';
import { EARNINGS, type EarningsRead } from './earnings.ts';
import { eventsFor, type CalendarClass, type MarketEvent } from './events.ts';
import { ENERGY, SOURCES, type EnergyDate } from './schedule.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The wire's settings — the one place to change them. */
export const WIRE = {
  /** How long a past item stays in the feed, by kind: hours. */
  pastHours: { earnings: 72, macro: 24, holiday: 24, listing: 7 * 24, funding: 72, move: 24, filing: 7 * 24, news: 7 * 24 },
  /** How far ahead a scheduled item comes into the feed, by kind: hours. */
  aheadHours: { earnings: 7 * 24, macro: 48, holiday: 72 },
  /** A listing is news this many days after the market's first daily candle. */
  listingDays: 7,
  /** The line takes what is due or happened within this many hours first. */
  lineHours: 24,
  /** Settled hours of funding a record needs behind it: a market listed yesterday has no week to beat. */
  recordHours: 48,
  /** The week a funding record is measured against: hours. */
  recordWindowHours: 168,
  /** A move worth a line: the editor's own (`COLLECT.move`) — the day's change and what traded in it. */
  move: { minChange: 0.05, minVolume: 1_000_000 },
  /** Items in one answer, at most. */
  most: 40,
} as const;

export const WIRE_KINDS = ['earnings', 'macro', 'holiday', 'listing', 'funding', 'move', 'filing', 'news'] as const;
export type WireKind = (typeof WIRE_KINDS)[number];

/**
 * What the plain line says, in any language: a key and its values (`i18n/messages/*\/marketWire.ts` `say.<key>`). The
 * numbers are as read; the page writes them in its language.
 */
export type WireSay =
  | Readonly<{ key: 'earnings'; symbol: string; when: 'pre' | 'post' | 'day' }>
  | Readonly<{ key: 'cpi' | 'jobs' | 'fomc' | 'eia' | 'opec' }>
  | Readonly<{ key: 'holiday'; name: string; day: HolidayDay }>
  | Readonly<{ key: 'listing'; symbol: string }>
  | Readonly<{ key: 'fundingHigh' | 'fundingLow'; symbol: string; hourly: number; yearly: number; payer: 'longs' | 'shorts'; days: number }>
  | Readonly<{ key: 'moveUp' | 'moveDown'; symbol: string; change: number }>
  | Readonly<{ key: 'filing'; symbol: string; form: string | null; results: boolean }>
  | Readonly<{ key: 'news'; title: string }>;

export type WireSource = Readonly<{ name: string; url: string | null }>;

/** The NYSE holidays by their own day, so a page names each in its language; `other` — one the list does not know (its name as read). */
export const HOLIDAY_DAYS = ['newYear', 'mlk', 'washington', 'goodFriday', 'memorial', 'juneteenth', 'independence', 'labor', 'thanksgiving', 'christmas', 'other'] as const;
export type HolidayDay = (typeof HOLIDAY_DAYS)[number];

const HOLIDAY_NAMES: Readonly<Record<string, HolidayDay>> = {
  'New Year’s Day': 'newYear',
  'Martin Luther King, Jr. Day': 'mlk',
  'Washington’s Birthday': 'washington',
  'Good Friday': 'goodFriday',
  'Memorial Day': 'memorial',
  Juneteenth: 'juneteenth',
  'Independence Day': 'independence',
  'Labor Day': 'labor',
  'Thanksgiving Day': 'thanksgiving',
  'Christmas Day': 'christmas',
};

/** A holiday's day of its NYSE name — «Christmas Day (observed)» is Christmas. */
export const holidayDayOf = (name: string): HolidayDay => HOLIDAY_NAMES[name.replace(/\s*\(observed\)$/u, '').replace(/'/g, '’')] ?? 'other';

/**
 * The hosts a filing's link may name: SEC EDGAR, the one source of filings the editor reads (its white list,
 * `lib/editor/facts.ts` `ALLOWED_HOSTS`, held to it by a test). A link anywhere else is no filing.
 */
export const FILING_HOSTS: ReadonlySet<string> = new Set(['www.sec.gov']);

/**
 * Whether a filing's link is one the feed may open: https, a host of `FILING_HOSTS`, no other port, no credentials — and
 * written in plain ASCII with no backslash, so every reader of the link (a browser, an agent's own URL parser) finds the
 * same host in it: `https://www.sec.gov\@evil.example` is the SEC's to a browser and evil.example's to a parser that
 * reads a backslash as a letter; a full-width `＠` or `。` is read differently by one parser and another.
 */
export function isFilingUrl(url: string): boolean {
  if (!/^[\x21-\x7e]+$/u.test(url) || url.includes('\\')) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:' && FILING_HOSTS.has(parsed.hostname) && parsed.port === '' && parsed.username === '' && parsed.password === '';
}

export type WireItem = Readonly<{
  /** Stable for the same happening, whatever market it is read for: `cal:cpi:2026-12-10`, `listing:xyz:NEW`. */
  id: string;
  kind: WireKind;
  /** The market it is about — for a macro release, the market it was read for. */
  coin: string;
  /** When it happens or happened (ms). */
  at: number;
  /**
   * What `at` is: the event's own moment, or the moment RXN read it — a day's move, this hour's funding, a filing the
   * editor read within its run.
   */
  timed: 'event' | 'read';
  /** Scheduled and not yet. */
  ahead: boolean;
  /** One plain line in English, from the source: what an agent reads and the professional feed shows. */
  title: string;
  say: WireSay;
  source: WireSource;
}>;

const symbolOf = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);
const iso = (ms: number) => new Date(ms).toISOString();
const dayOf = (ms: number) => iso(ms).slice(0, 10);

/* ----------------------------------------------------------------- calendar -- */

const MACRO_KEYS = new Set(['cpi', 'jobs', 'fomc', 'eia', 'opec']);

/** A calendar event as an item: earnings, a release, a holiday; an overnight or a weekend closure is the calendar's own line, not news. */
export function calendarItem(e: MarketEvent, coin: string, now: number): WireItem | null {
  const symbol = symbolOf(coin);
  const source = { name: SOURCES[e.source].name, url: SOURCES[e.source].url };
  const ahead = e.at > now;
  if (e.kind === 'earnings') {
    const when = e.when ?? 'day';
    const words = when === 'pre' ? 'before the US open' : when === 'post' ? 'after the US close' : 'during the day';
    return { id: `cal:earnings:${symbol}:${dayOf(e.at)}`, kind: 'earnings', coin, at: e.at, timed: 'event', ahead, title: `${symbol} earnings ${words}, ${dayOf(e.at)}`, say: { key: 'earnings', symbol, when }, source };
  }
  if (MACRO_KEYS.has(e.kind)) {
    return { id: `cal:${e.kind}:${dayOf(e.at)}`, kind: 'macro', coin, at: e.at, timed: 'event', ahead, title: e.title, say: { key: e.kind as 'cpi' | 'jobs' | 'fomc' | 'eia' | 'opec' }, source };
  }
  /* A closure: only a holiday is news — a night or a weekend is every week's, and the calendar's line says it already. */
  const holiday = /^US market closed · (.+)$/.exec(e.title)?.[1];
  if (e.kind === 'closed' && holiday && holiday !== 'weekend' && holiday !== 'overnight' && holiday !== 'holiday') {
    return { id: `cal:holiday:${dayOf(e.at)}`, kind: 'holiday', coin, at: e.at, timed: 'event', ahead, title: e.title, say: { key: 'holiday', name: holiday, day: holidayDayOf(holiday) }, source };
  }
  return null;
}

/**
 * The calendar's items of a market around now: the past `WIRE.pastHours` and the coming `WIRE.aheadHours`, by kind. The
 * calendar's own rules decide what a market has (`eventsFor`): nothing for crypto; a stock's earnings while the read is
 * fresh; oil's dates for an oil market.
 */
export function calendarItems(coin: string, cls: CalendarClass, now: number, read: EarningsRead = EARNINGS, energy: readonly EnergyDate[] = ENERGY): readonly WireItem[] {
  const back = Math.max(WIRE.pastHours.earnings, WIRE.pastHours.macro, WIRE.pastHours.holiday) * HOUR;
  const ahead = Math.max(...Object.values(WIRE.aheadHours)) * HOUR;
  const from = now - back;
  const events = eventsFor({ coin, cls, now: from, days: Math.ceil((back + ahead) / DAY) }, read, energy);
  const out: WireItem[] = [];
  for (const e of events) {
    const item = calendarItem(e, coin, now);
    if (item && within(item, now)) out.push(item);
  }
  return out;
}

/* ------------------------------------------------------------------ listing -- */

const HL_SOURCE: WireSource = { name: 'Hyperliquid', url: 'https://app.hyperliquid.xyz/trade' };

/** A market's listing as an item: its first daily candle on Hyperliquid, while it is `WIRE.listingDays` old or younger. */
export function listingItem(coin: string, firstCandle: number | null, now: number): WireItem | null {
  if (firstCandle === null || !Number.isFinite(firstCandle) || firstCandle > now || now - firstCandle > WIRE.listingDays * DAY) return null;
  const symbol = symbolOf(coin);
  const dex = coin.includes(':') ? coin.slice(0, coin.indexOf(':')) : null;
  return { id: `listing:${coin}`, kind: 'listing', coin, at: firstCandle, timed: 'event', ahead: false, title: `${symbol} perps listed on Hyperliquid${dex ? ` (${dex})` : ''}, first trading day ${dayOf(firstCandle)}`, say: { key: 'listing', symbol }, source: HL_SOURCE };
}

/**
 * The first daily candle of a market's history, when that history starts inside the span read — a market whose candles
 * reach back to the span's first day is older than it: null.
 */
export function firstCandleOf(times: readonly number[], spanStart: number): number | null {
  const valid = times.filter((t) => Number.isFinite(t));
  if (!valid.length) return null;
  const first = Math.min(...valid);
  return first < spanStart + DAY ? null : first;
}

/* ------------------------------------------------------------------ funding -- */

/** One settled hour of funding: its hour (ms) and its rate, a fraction an hour. */
export type FundingHour = Readonly<{ hour: number; rate: number }>;

/** A record: the hour, the rate, and the week's highest (or lowest) it went past. */
export type FundingRecord = Readonly<{ at: number; rate: number; previous: number; direction: 'high' | 'low'; hours: number; settled: boolean }>;

/**
 * Whether `rate` is past the highest — or below the lowest — of the settled hours behind `at` within the week. The
 * webhooks' rule (`fundingRecordOf`): a week of at least `WIRE.recordHours` settled hours, strictly past its extreme.
 */
export function recordAt(rate: number, at: number, history: readonly FundingHour[], settled: boolean): FundingRecord | null {
  const behind = history.filter((h) => h.hour < at && h.hour >= at - WIRE.recordWindowHours * HOUR).map((h) => h.rate);
  if (behind.length < WIRE.recordHours || !Number.isFinite(rate)) return null;
  const max = Math.max(...behind);
  const min = Math.min(...behind);
  if (rate > max) return { at, rate, previous: max, direction: 'high', hours: behind.length, settled };
  if (rate < min) return { at, rate, previous: min, direction: 'low', hours: behind.length, settled };
  return null;
}

/**
 * The newest funding record of a market: this hour's rate first (`now`, as the market's day says it), else the newest
 * settled hour within `WIRE.pastHours.funding` that went past the week behind it.
 */
export function fundingRecordOf(history: readonly FundingHour[], current: number | null, now: number): FundingRecord | null {
  if (current !== null) {
    const live = recordAt(current, now, history, false);
    if (live) return live;
  }
  const from = now - WIRE.pastHours.funding * HOUR;
  const recent = history.filter((h) => h.hour >= from && h.hour <= now).sort((a, b) => b.hour - a.hour);
  for (const h of recent) {
    const found = recordAt(h.rate, h.hour, history, true);
    if (found) return found;
  }
  return null;
}

/** A funding record as an item: who pays whom, an hour and a year, and the week's extreme it went past. */
export function fundingItem(coin: string, record: FundingRecord): WireItem {
  const symbol = symbolOf(coin);
  const pct = (x: number, d = 4) => `${x < 0 ? '-' : '+'}${Math.abs(x * 100).toFixed(d)}%`;
  /* The yearly figure is the engine's: an hourly rate a year of hours long (`inUnit`). */
  const yearly = inUnit(record.rate, 'year');
  const days = Math.max(1, Math.round(record.hours / 24));
  const payer = record.rate >= 0 ? 'longs' : 'shorts';
  const word = record.direction === 'high' ? 'highest' : 'lowest';
  const when = record.settled ? 'settled' : 'this hour';
  return {
    id: `funding:${coin}:${record.direction}:${record.at}`,
    kind: 'funding',
    coin,
    at: record.at,
    timed: record.settled ? 'event' : 'read',
    ahead: false,
    title: `${symbol} funding ${pct(record.rate)} an hour (${pct(yearly, 1)} a year, ${when}) — the ${word} of the ${days} days before, which was ${pct(record.previous)}`,
    say: { key: record.direction === 'high' ? 'fundingHigh' : 'fundingLow', symbol, hourly: record.rate, yearly, payer, days },
    source: { name: 'Hyperliquid funding history', url: 'https://hyperliquid.gitbook.io/hyperliquid-docs/trading/funding' },
  };
}

/* --------------------------------------------------------------------- move -- */

/**
 * The day's move as an item, by the editor's rule: a HIP-3 market that is not crypto, past `WIRE.move.minChange` either
 * way with at least `WIRE.move.minVolume` traded in the day. Timed when it was read: the day is the 24 hours behind it.
 */
export function moveItem(coin: string, cls: CalendarClass, change: number | null, volume: number | null, readAt: number): WireItem | null {
  if (!coin.includes(':') || cls === null || cls === 'crypto' || change === null || volume === null) return null;
  if (Math.abs(change) < WIRE.move.minChange || volume < WIRE.move.minVolume) return null;
  const symbol = symbolOf(coin);
  const up = change > 0;
  return {
    id: `move:${coin}:${dayOf(readAt)}`,
    kind: 'move',
    coin,
    at: readAt,
    timed: 'read',
    ahead: false,
    title: `${symbol} perps ${up ? 'up' : 'down'} ${Math.abs(change * 100).toFixed(1)}% over 24 hours on Hyperliquid`,
    say: { key: up ? 'moveUp' : 'moveDown', symbol, change },
    source: HL_SOURCE,
  };
}

/* ------------------------------------------------------- the editor and news -- */

/** A line of the editor's log (`lib/editor/log.ts` `EditorEntry`), as much of it as the wire reads. */
export type EditorFact = Readonly<{ at: string; factId: string; kind: string; title: string; source: string; url: string; market: string | null }>;

/** The SEC filings the editor read for a market: the fact's own line, timed when the editor read it (within its run). */
export function filingItems(entries: readonly EditorFact[], coin: string, now: number): readonly WireItem[] {
  const seen = new Set<string>();
  const out: WireItem[] = [];
  for (const e of entries) {
    if (e.kind !== 'filing' || e.market !== coin || seen.has(e.factId)) continue;
    const at = Date.parse(e.at);
    /* A link off SEC EDGAR is no filing: the feed opens only the source the editor reads. */
    if (!Number.isFinite(at) || at > now || !isFilingUrl(e.url)) continue;
    seen.add(e.factId);
    const form = /\((S-1\/A|S-1|8-K)\)/.exec(e.title)?.[1] ?? null;
    const item: WireItem = { id: `filing:${e.factId}`, kind: 'filing', coin, at, timed: 'read', ahead: false, title: e.title, say: { key: 'filing', symbol: symbolOf(coin), form, results: /Item 2\.02/.test(e.title) }, source: { name: e.source || 'SEC EDGAR', url: e.url } };
    if (within(item, now)) out.push(item);
  }
  return out;
}

/** An article of rxn.gg/news as the wire reads it: live, about one market. */
export type NewsArticle = Readonly<{ slug: string; title: string; published: string | null; market: string | null; author: string }>;

/** The live articles about a market, each linked to its page; `title` may be the page's language's (a fresh translation). */
export function newsItems(articles: readonly NewsArticle[], coin: string, now: number, site = ''): readonly WireItem[] {
  const out: WireItem[] = [];
  for (const a of articles) {
    if (a.market !== coin || !a.published) continue;
    const at = Date.parse(a.published);
    if (!Number.isFinite(at) || at > now) continue;
    const item: WireItem = { id: `news:${a.slug}`, kind: 'news', coin, at, timed: 'event', ahead: false, title: a.title, say: { key: 'news', title: a.title }, source: { name: a.author, url: `${site}/news/${a.slug}` } };
    if (within(item, now)) out.push(item);
  }
  return out;
}

/* ----------------------------------------------------------- the feed itself -- */

/** Whether an item belongs in the feed now: recent enough, or due soon enough. */
export function within(item: Pick<WireItem, 'kind' | 'at'>, now: number): boolean {
  if (item.at > now) {
    const ahead = (WIRE.aheadHours as Readonly<Record<string, number>>)[item.kind];
    return ahead !== undefined && item.at - now <= ahead * HOUR;
  }
  return now - item.at <= WIRE.pastHours[item.kind] * HOUR;
}

/**
 * The feed: one item per happening (the first said wins — a release read for two markets is one), each in its window,
 * what is coming soonest first, then what happened newest first; at most `WIRE.most`.
 */
export function feedOf(items: readonly WireItem[], now: number): readonly WireItem[] {
  const seen = new Set<string>();
  const kept: WireItem[] = [];
  for (const item of items) {
    if (seen.has(item.id) || !within(item, now)) continue;
    seen.add(item.id);
    kept.push(item);
  }
  const ahead = kept.filter((i) => i.at > now).sort((a, b) => a.at - b.at);
  const past = kept.filter((i) => i.at <= now).sort((a, b) => b.at - a.at);
  return [...ahead, ...past].slice(0, WIRE.most);
}

/**
 * The one line beside the chart: what is due within `WIRE.lineHours` (soonest), else what happened within it (newest),
 * else what is coming (soonest), else the newest. Null when the feed is empty: then there is no line at all.
 */
export function lineOf(feed: readonly WireItem[], now: number): WireItem | null {
  const soon = WIRE.lineHours * HOUR;
  const ahead = feed.filter((i) => i.at > now).sort((a, b) => a.at - b.at);
  const past = feed.filter((i) => i.at <= now).sort((a, b) => b.at - a.at);
  return ahead.find((i) => i.at - now <= soon) ?? past.find((i) => now - i.at <= soon) ?? ahead[0] ?? past[0] ?? null;
}

/** Several markets' feeds as one — «all my positions»: each happening once, in the feed's order. */
export function mergeFeeds(feeds: readonly (readonly WireItem[])[], now: number): readonly WireItem[] {
  return feedOf(feeds.flat(), now);
}

/** An item as an agent reads it: ISO times, hours from now, the source — and nothing to act on. */
export function itemView(item: WireItem, now: number): Readonly<Record<string, unknown>> {
  const hours = Math.round(((item.at - now) / HOUR) * 10) / 10;
  return {
    kind: item.kind,
    title: item.title,
    at: iso(item.at),
    timed: item.timed,
    ...(item.ahead ? { inHours: hours } : { hoursAgo: Math.abs(hours) }),
    source: item.source,
    ...(item.say.key === 'fundingHigh' || item.say.key === 'fundingLow' ? { fundingHourlyPct: round(item.say.hourly * 100, 5), fundingYearlyPct: round(item.say.yearly * 100, 2), pays: item.say.payer } : {}),
    ...(item.say.key === 'moveUp' || item.say.key === 'moveDown' ? { change24hPct: round(item.say.change * 100, 2) } : {}),
  };
}

const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;
