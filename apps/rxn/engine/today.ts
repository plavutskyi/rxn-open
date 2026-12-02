/**
 * Today: the morning read of the market and the day's list, in one place. What the page says comes from here:
 * the market's mood in one line, today's and tomorrow's scheduled events in the person's own calendar, three to five
 * markets worth a look today across every class RXN lists (crypto, stocks, indices, commodities), each with one plain
 * reason and the price where the situation it names is over (or, with no direction, the last four hours' range) — and the
 * day's list, one to three markets.
 *
 * Observable facts only. Every reason is a measured figure of the market (its move, its funding, a level its price
 * touched, its volume); nothing here forecasts a direction, scores a chance of success or says buy or sell. A quiet or
 * mixed market is said to be one: «be selective today» is an allowed answer.
 *
 * The picks are ranked by the screener's own In-play score (`screener-pro.ts` `inPlayScoreOf`), with a few points for a
 * scheduled event of the market today, and spread over the classes so a stock or an index stands beside the coins
 * whenever one is in play.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Candle } from './movers.ts';
import type { NearLevel } from './near-level.ts';
import {
  btcCorrelationOf,
  candleSummaryOf,
  inPlayScoreOf,
  isTradfiClass,
  squeezeSideOf,
  type MarketPulse,
  type ProRow,
  type SqueezeSide,
} from './screener-pro.ts';

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);
const positive = (n: number | null | undefined): n is number => finite(n) && n > 0;

const HOUR_MS = 3_600_000;

// ---------- The day's list ----------

/** The day's list holds one to three markets: more is not a plan for one day. */
export const DAY_LIST_MAX = 3;

/** How many markets the morning read offers. */
export const TODAY_PICKS = 5;

/**
 * Whether `coin` can go into the day's list that holds `coins`: it is there already (then it can only come out), or the
 * list has room left.
 */
export function dayListRoom(coins: readonly string[], coin: string, max: number = DAY_LIST_MAX): 'in' | 'room' | 'full' {
  const key = coin.toUpperCase();
  if (coins.some((c) => c.toUpperCase() === key)) return 'in';
  return coins.length < max ? 'room' : 'full';
}

// ---------- The market's mood ----------

/** Which way most markets went over 24 hours: up, down, or no common way. */
export type TodayTone = 'up' | 'down' | 'mixed';

export type TodayMood = Readonly<{
  btcPrice: number | null;
  btcChange: number | null;
  /** Of the markets that moved more than 0.15% either way, the share that went up, 0–100. */
  breadthPct: number | null;
  advancing: number;
  declining: number;
  /** The most extreme hourly funding among markets with at least $1M open: which side pays, and how much an hour. */
  funding: Readonly<{ coin: string; symbol: string; funding: number; pays: 'longs' | 'shorts' }> | null;
  tone: TodayTone;
  /** No common way: the read says to be selective today. */
  selective: boolean;
}>;

/** Breadth at or past this share of rising markets (or at or under its mirror) gives the market one way. */
export const BREADTH_ONE_WAY = 60;

/**
 * The market's mood from the screener's pulse (`marketPulseOf`): BTC, how many markets rose against fell, and the most
 * extreme funding. One way when the breadth leans past `BREADTH_ONE_WAY`% and BTC does not go against it; otherwise
 * mixed — and then the read says to be selective.
 */
export function todayMoodOf(pulse: MarketPulse): TodayMood {
  const btc = pulse.btcChange;
  const b = pulse.breadthPct;
  let tone: TodayTone = 'mixed';
  if (b !== null && b >= BREADTH_ONE_WAY && !(finite(btc) && btc < 0)) tone = 'up';
  else if (b !== null && b <= 100 - BREADTH_ONE_WAY && !(finite(btc) && btc > 0)) tone = 'down';
  const hot = pulse.hottestFunding;
  return {
    btcPrice: pulse.btcPrice,
    btcChange: btc,
    breadthPct: b,
    advancing: pulse.advancing,
    declining: pulse.declining,
    funding: hot && hot.funding !== 0 ? { ...hot, pays: hot.funding > 0 ? 'longs' : 'shorts' } : null,
    tone,
    selective: tone === 'mixed',
  };
}

// ---------- The day's events ----------

export const TODAY_EVENT_KINDS = ['cpi', 'jobs', 'fomc', 'eia', 'opec', 'earnings'] as const;
export type TodayEventKind = (typeof TODAY_EVENT_KINDS)[number];

/**
 * How sure the hour of an event is: `exact` — a release at its published minute (CPI, Fed, crude stocks); `pre` and
 * `post` — a company that reports before the US open or after its close, at no published minute; `day` — only the date
 * is known. Only `exact` is ever said as a time.
 */
export const EVENT_TIMINGS = ['exact', 'pre', 'post', 'day'] as const;
export type EventTiming = (typeof EVENT_TIMINGS)[number];

export type TodayEvent = Readonly<{
  id: string;
  kind: TodayEventKind;
  /** The market it is about: the company's symbol (`NVDA`) for a report, oil's (`CL`) for a crude report; none for macro. */
  market: string | null;
  /** When it is, as the calendar keeps it: the minute for `exact`; for the others a stand-in on its date, never said. */
  at: number;
  timing: EventTiming;
  /** Its calendar day for the person: 0 — today, 1 — tomorrow, in their own time zone (`eventDayOf`). */
  day: 0 | 1;
  href: string;
}>;

/** A headline of the screener's catalysts (`lib/movers/catalysts.ts`): the fields this module reads. */
export type CatalystLine = Readonly<{ id: string; at: number; market: string | null; href: string; kind?: string; timing?: string }>;

const isKind = (v: string): v is TodayEventKind => (TODAY_EVENT_KINDS as readonly string[]).includes(v);
const isTiming = (v: unknown): v is EventTiming => typeof v === 'string' && (EVENT_TIMINGS as readonly string[]).includes(v);

/** A timed release that has been this long already is no longer the morning's. */
export const EVENTS_PAST_MS = 3 * HOUR_MS;

const DAY_MS = 24 * HOUR_MS;
/** A date `YYYY-MM-DD` as a day number. */
const dayNumber = (date: string): number | null => {
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.round(ms / DAY_MS) : null;
};
/** The person's calendar day of a moment, `tzOffsetMin` as `Date.prototype.getTimezoneOffset` gives it. */
const localDayNumber = (ms: number, tzOffsetMin: number): number => Math.floor((ms - tzOffsetMin * 60_000) / DAY_MS);

/**
 * An event's calendar day against the person's today, in days: a timed release by its minute in their time zone; a
 * report before the open, after the close or on a date alone by the US trading date it is filed under (its id), since
 * that is the day it belongs to wherever the person is. Null when its date cannot be read.
 */
export function eventDayOf(id: string, at: number, timing: EventTiming, now: number, tzOffsetMin: number): number | null {
  const today = localDayNumber(now, tzOffsetMin);
  if (timing === 'exact') return finite(at) ? localDayNumber(at, tzOffsetMin) - today : null;
  const date = id.split(':')[2] ?? '';
  const day = dayNumber(date);
  return day === null ? null : day - today;
}

/**
 * The scheduled events of today and tomorrow, in the person's own calendar, from the screener's catalysts — the US
 * macro releases, the crude reports and the company reports (`macro:<kind>:<date>`, `energy:<kind>:<date>`,
 * `earn:<SYMBOL>:<date>`); news is not an event. A timed release that has been more than `EVENTS_PAST_MS` ago is left
 * out; today's reports stay all day. Today's first, then by the hour.
 */
export function todayEventsOf(lines: readonly CatalystLine[], now: number, tzOffsetMin = 0): readonly TodayEvent[] {
  const out: TodayEvent[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (!finite(line.at)) continue;
    const [source, what] = line.id.split(':');
    if (!what || seen.has(line.id)) continue;
    let kind: TodayEventKind | null = null;
    let market: string | null = null;
    if (source === 'macro' && isKind(what)) kind = what;
    else if (source === 'energy' && isKind(what)) {
      kind = what;
      market = line.market;
    } else if (source === 'earn') {
      kind = 'earnings';
      market = what;
    }
    if (!kind) continue;
    // A line of the calendar that does not say how sure its hour is: a release has its minute, a report only its date.
    const timing: EventTiming = isTiming(line.timing) ? line.timing : kind === 'earnings' ? 'day' : 'exact';
    const day = eventDayOf(line.id, line.at, timing, now, tzOffsetMin);
    if (day !== 0 && day !== 1) continue;
    if (timing === 'exact' && line.at < now - EVENTS_PAST_MS) continue;
    seen.add(line.id);
    out.push({ id: line.id, kind, market, at: line.at, timing, day, href: line.href });
  }
  return out.sort((a, b) => a.day - b.day || a.at - b.at);
}

/** Today's event that is about this market, if one is: by its symbol (`NVDA` for `xyz:NVDA`). Tomorrow's is not today's. */
export function eventOfMarket(events: readonly TodayEvent[], coin: string, symbol: string): TodayEvent | null {
  const c = coin.toUpperCase();
  const s = symbol.toUpperCase();
  for (const e of events) {
    if (!e.market || e.day !== 0) continue;
    const m = e.market.toUpperCase();
    if (m === s || m === c || c.endsWith(`:${m}`)) return e;
  }
  return null;
}

// ---------- A market's row ----------

/** One market as the list of markets gives it, with the screener's hour and open-interest reads. */
export type TodayMarket = Readonly<{
  coin: string;
  symbol: string;
  name: string;
  cls: string | null;
  price: number | null;
  szDecimals: number;
  maxLeverage: number;
  change: number | null;
  change1h: number | null;
  volume: number;
  openInterest: number;
  oiChange: number | null;
  funding: number | null;
  fundingYear: number | null;
  listedAt: number | null;
  fresh: boolean;
}>;

/** The candle figures a market's day of 5-minute candles gives (`movers.ts` `figuresOf`). */
export type TodayFigures = Readonly<{ natr: number | null; burst: number | null; trades: number | null }>;

/**
 * A market as the screener's analytics see it (`ProRow`), from its row, its day of 5-minute candles where read, BTC's
 * candles and move, its candle figures and its nearest level: the same figures and the same In-play score the screener
 * shows, so both pages say one thing.
 */
export function todayRowOf(
  m: TodayMarket,
  x: Readonly<{
    candles: readonly Candle[] | null;
    btcCandles: readonly Candle[] | null;
    btcChange: number | null;
    figures: TodayFigures | null;
    nearLevel: NearLevel | null;
    pinned: boolean;
  }>,
): ProRow {
  const sum = candleSummaryOf(x.candles, m.price);
  const corrBtc = m.coin === 'BTC' ? 1 : btcCorrelationOf(x.candles, x.btcCandles);
  const rsVsBtc = finite(m.change) && finite(x.btcChange) ? (m.coin === 'BTC' ? 0 : m.change - x.btcChange) : null;
  const change1h = m.change1h ?? sum.move1h;
  const natr = x.figures?.natr ?? null;
  const burst = x.figures?.burst ?? null;
  const inPlay = inPlayScoreOf({
    volume: m.volume,
    openInterest: m.openInterest,
    change24h: m.change,
    change1h,
    oiChange: m.oiChange,
    funding1h: m.funding,
    natr,
    burst,
    rsVsBtc,
    corrBtc,
    nearLevelPct: x.nearLevel?.pct ?? null,
  });
  return {
    coin: m.coin,
    symbol: m.symbol,
    name: m.name,
    cls: m.cls,
    price: m.price,
    szDecimals: m.szDecimals,
    maxLeverage: m.maxLeverage,
    change5m: sum.move5m,
    change1h,
    change24h: m.change,
    refMove: null,
    volume: m.volume,
    openInterest: m.openInterest,
    oiChange: m.oiChange,
    funding: m.funding,
    fundingYear: m.fundingYear,
    squeeze: squeezeSideOf(m.funding),
    natr,
    burst,
    trades: x.figures?.trades ?? null,
    corrBtc,
    rsVsBtc,
    rangePos: sum.rangePos,
    dayHigh: sum.dayHigh,
    dayLow: sum.dayLow,
    avgVol5mUsd: sum.avgVol5mUsd,
    spark: sum.spark,
    nearLevel: x.nearLevel,
    inPlay,
    listedAt: m.listedAt,
    fresh: m.fresh,
    favourite: false,
    pinned: x.pinned,
  };
}

// ---------- Why a market, today ----------

/** A level counts as near within this share of the price, with at least `LEVEL_TOUCHES` touches. */
export const LEVEL_NEAR_PCT = 1;
export const LEVEL_TOUCHES = 2;
/** Closer to a level than this share of the price is being at it: a distance that rounds to nothing is not said. */
export const AT_LEVEL_PCT = 0.005;
/** A move over 24 hours counts as the reason from this many percent either way. */
export const MOVE_PCT = 3;
/** Moving on its own: this many points apart from BTC over 24 hours. */
export const OWN_PCT = 4;
/** A volume burst: the last 5 minutes at this many times the usual pace. */
export const BURST_X = 2.5;

/**
 * The one plain reason a market is worth a look today — the first that holds, in this order: its scheduled event today;
 * its price near a level it touched before; one side crowded (the funding past the screener's squeeze marks); a big move
 * over 24 hours; a move of its own, apart from BTC; a burst of volume; else that it is among the busiest markets.
 */
export type TodayWhy =
  | Readonly<{ key: 'event'; event: TodayEvent }>
  | Readonly<{ key: 'level'; pct: number; touches: number; side: NearLevel['side'] }>
  | Readonly<{ key: 'crowded'; side: Exclude<SqueezeSide, null>; funding: number }>
  | Readonly<{ key: 'move'; change: number; volume: number }>
  | Readonly<{ key: 'own'; vsBtc: number }>
  | Readonly<{ key: 'burst'; x: number }>
  | Readonly<{ key: 'busy'; volume: number }>;

export function whyOf(row: ProRow, event: TodayEvent | null): TodayWhy {
  if (event) return { key: 'event', event };
  const lvl = row.nearLevel;
  if (lvl && lvl.pct <= LEVEL_NEAR_PCT && lvl.touches >= LEVEL_TOUCHES) return { key: 'level', pct: lvl.pct, touches: lvl.touches, side: lvl.pct < AT_LEVEL_PCT ? 'at' : lvl.side };
  if (row.squeeze && finite(row.funding) && row.openInterest >= 1_000_000) return { key: 'crowded', side: row.squeeze, funding: row.funding };
  if (finite(row.change24h) && Math.abs(row.change24h) >= MOVE_PCT) return { key: 'move', change: row.change24h, volume: row.volume };
  if (finite(row.rsVsBtc) && Math.abs(row.rsVsBtc) >= OWN_PCT) return { key: 'own', vsBtc: row.rsVsBtc };
  if (finite(row.burst) && row.burst >= BURST_X) return { key: 'burst', x: row.burst };
  return { key: 'busy', volume: row.volume };
}

// ---------- Where the picture breaks ----------

/** The window a market's own extremes are taken over: the last four hours of 5-minute candles. */
export const EDGE_WINDOW_MS = 4 * HOUR_MS;
/** Under this many 5-minute candles in the window (an hour) there are no four hours to speak of. */
export const EDGE_MIN_CANDLES = 12;
/**
 * A boundary nearer the price than its own noise is no boundary: at least `EDGE_MIN_PCT` of the price, and at least
 * `EDGE_NOISE_X` times the market's usual 5-minute range (`natr`, in percent of the price).
 */
export const EDGE_MIN_PCT = 0.3;
export const EDGE_NOISE_X = 3;

/**
 * Where the situation the reason names is over — never a signal, and never «where to enter»:
 * - `support` / `resistance` — the price trades over (under) a level it touched before: the level gives way beyond the
 *   far edge of its band;
 * - `rise` / `fall` — a big move over 24 hours: the rise breaks under the lowest price of the last four hours, the fall
 *   over the highest;
 * - `range` — every other reason names no direction (an event, a crowded side, a move against BTC, a burst, a busy
 *   market): the last four hours' low and high, side by side, and no side taken. A crowded side is never given a
 *   boundary in the crowd's direction.
 * A level's edge nearer than the market's noise (`edgeMinPct`) gives way to the four hours' extreme on the same side —
 * the situation is still the level's (`basis: 'four'`); with none clear of the noise either, the range.
 * `pct` — how far from the price, in percent (negative under it); `basis` — the level's band, or the four hours' extreme.
 */
export type TodayEdge =
  | Readonly<{ kind: 'support' | 'rise'; px: number; pct: number; basis: 'level' | 'four' }>
  | Readonly<{ kind: 'resistance' | 'fall'; px: number; pct: number; basis: 'level' | 'four' }>
  | Readonly<{ kind: 'range'; low: number; high: number }>;

/** The least distance a boundary of this market stands from its price, in percent. */
export function edgeMinPct(natr: number | null): number {
  return Math.max(EDGE_MIN_PCT, finite(natr) && natr > 0 ? natr * EDGE_NOISE_X : 0);
}

/** The lowest and highest price of the last four hours of 5-minute candles; null under an hour of them. */
export function fourHoursOf(candles: readonly Candle[] | null | undefined): Readonly<{ low: number; high: number }> | null {
  if (!candles || candles.length === 0) return null;
  const from = candles[candles.length - 1]![0] - EDGE_WINDOW_MS;
  let low = Infinity;
  let high = -Infinity;
  let n = 0;
  for (let i = candles.length - 1; i >= 0; i -= 1) {
    const c = candles[i]!;
    if (c[0] <= from) break;
    if (positive(c[3]) && c[3] < low) low = c[3];
    if (positive(c[2]) && c[2] > high) high = c[2];
    n += 1;
  }
  return n >= EDGE_MIN_CANDLES && high > low ? { low, high } : null;
}

export function edgeOf(row: ProRow, why: TodayWhy, candles: readonly Candle[] | null | undefined): TodayEdge | null {
  const price = row.price;
  if (!positive(price)) return null;
  const pct = (px: number) => ((px - price) / price) * 100;
  const min = edgeMinPct(row.natr);
  const far = (px: number) => Math.abs(pct(px)) >= min;
  const four = fourHoursOf(candles);
  const range: TodayEdge | null = four ? { kind: 'range', low: four.low, high: four.high } : null;
  const under = (kind: 'support' | 'rise', px: number | null, basis: 'level' | 'four'): TodayEdge | null => (px !== null && positive(px) && px < price && far(px) ? { kind, px, pct: pct(px), basis } : null);
  const over = (kind: 'resistance' | 'fall', px: number | null, basis: 'level' | 'four'): TodayEdge | null => (px !== null && positive(px) && px > price && far(px) ? { kind, px, pct: pct(px), basis } : null);
  const lvl = row.nearLevel;
  if (why.key === 'level' && lvl && why.side !== 'at') {
    if (why.side === 'below') return under('support', lvl.low, 'level') ?? under('support', four?.low ?? null, 'four') ?? range;
    return over('resistance', lvl.high, 'level') ?? over('resistance', four?.high ?? null, 'four') ?? range;
  }
  if (why.key === 'move') return (why.change >= 0 ? under('rise', four?.low ?? null, 'four') : over('fall', four?.high ?? null, 'four')) ?? range;
  return range;
}

/** A mark stands on a market's chart of the day only this near its price, in percent: one far off would flatten the line. */
export const CHART_MARK_PCT = 6;
export const markInView = (px: number | null | undefined, price: number): boolean => positive(px) && positive(price) && (Math.abs(px - price) / price) * 100 <= CHART_MARK_PCT;

// ---------- The picks ----------

/** A market counts from this much volume over 24 hours: crypto from $1M, a stock, an index or a commodity from $500K. */
export const MIN_VOLUME_CRYPTO = 1_000_000;
export const MIN_VOLUME_TRADFI = 500_000;
/** A scheduled event of the market today adds this to its In-play score. */
export const EVENT_POINTS = 15;
/** A stock, an index or a commodity is kept a place among the picks from this In-play score (at most `TRADFI_PLACES`). */
export const TRADFI_FLOOR = 25;
export const TRADFI_PLACES = 2;

export type TodayPick = Readonly<{
  coin: string;
  symbol: string;
  cls: string | null;
  /** The In-play score with the event's points: what the picks are ordered by. */
  score: number;
  event: TodayEvent | null;
}>;

const scoreOf = (row: ProRow, event: TodayEvent | null) => row.inPlay + (event ? EVENT_POINTS : 0);
/** A pre-IPO contract is priced in a unit of its own: it is not read here. */
const eligible = (row: ProRow) => row.cls !== 'preipo' && positive(row.price) && row.volume >= (isTradfiClass(row.cls) ? MIN_VOLUME_TRADFI : MIN_VOLUME_CRYPTO);

/**
 * The markets worth a look today, `limit` at most: the highest In-play score first (with `EVENT_POINTS` for an event of
 * the market today), with up to `TRADFI_PLACES` places kept for a stock, an index or a commodity scoring
 * `TRADFI_FLOOR` or more — so the read spans every class RXN lists whenever one of them is in play. Ties go to volume.
 */
export function todayPicksOf(rows: readonly ProRow[], events: readonly TodayEvent[], limit: number = TODAY_PICKS): readonly TodayPick[] {
  const ranked = rows
    .filter(eligible)
    .map((row) => {
      const event = eventOfMarket(events, row.coin, row.symbol);
      return { row, event, score: scoreOf(row, event) };
    })
    .sort((a, b) => b.score - a.score || b.row.volume - a.row.volume);
  const strongTradfi = ranked.filter((r) => isTradfiClass(r.row.cls) && r.score >= TRADFI_FLOOR).slice(0, TRADFI_PLACES);
  const kept = new Set(strongTradfi.map((r) => r.row.coin));
  const others = Math.max(0, limit - kept.size);
  const picked = new Set<string>(kept);
  let taken = 0;
  for (const r of ranked) {
    if (taken >= others) break;
    if (picked.has(r.row.coin)) continue;
    picked.add(r.row.coin);
    taken += 1;
  }
  return ranked
    .filter((r) => picked.has(r.row.coin))
    .slice(0, limit)
    .map((r) => ({ coin: r.row.coin, symbol: r.row.symbol, cls: r.row.cls, score: r.score, event: r.event }));
}

/** Whether the list of markets is read enough to pick from: BTC priced, and at least `min` liquid markets. */
export function readyToPick(rows: readonly ProRow[], min = 12): boolean {
  return rows.some((r) => r.coin === 'BTC' && positive(r.price)) && rows.filter(eligible).length >= min;
}
