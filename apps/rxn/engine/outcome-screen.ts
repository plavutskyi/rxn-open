/**
 * The prediction screener's figures over Hyperliquid's outcome markets (HIP-4): what moved, what trades more
 * than it usually does, what can take a large order, what ends soon, where an event stands against its perp, and what is
 * all but decided or even. Every figure is the market's own; none is a forecast, and none says what to buy.
 *
 * - **Chance** — the middle of the outcome's best bid and ask while the spread is at most 10 points (the tab's own rule,
 *   `THIN_POINTS`); past that, or with one side only, the market is thin and has no chance figure. Before a book is read,
 *   the venue's own middle of the day stands in, as the Predictions tab does.
 * - **Moves** — in points of chance, never in percent of the price: 41% → 47% is +6 points. Over the last hour (the chance
 *   an hour ago, read from the venue's hourly closes or the reader's own samples) and over the venue's day (`prevDayPx`).
 * - **Against its usual** — the day's volume over the median of the same rolling day on the days before, from hourly
 *   candles. Fewer than `USUAL_MIN_DAYS` days of history: no usual, so no figure.
 * - **Passes up to** — the most dollars one buy of the shown side can spend before its average price stands `SLIP` (1%)
 *   above the best price, walked level by level through the book as it rests now (the last level taken in part).
 * - **Spread** — best ask less best bid, in cents. Yes and No trade on one merged book, so both sides share it.
 * - **Against the perp** — for an «above a level at a time» event only: the event's chance less the chance the perp's
 *   price and recent volatility imply under a lognormal walk with no drift (`engine/radar.ts` `perpChance`). A model of
 *   the perp's moves, not a market.
 *
 * Lenses are fixed picks over these figures, each with its own order; the table sorts by any column, nulls last.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { perpChance, THIN_POINTS } from "./radar.ts";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** The average-price shift «passes up to» allows: 1%. */
export const SLIP = 0.01;
/** The usual day is read over this many days before the last one. */
export const USUAL_DAYS = 6;
/** With fewer days than this behind a market, it has no usual. */
export const USUAL_MIN_DAYS = 3;
/** A usual under this many dollars counts as this: a market that never traded and now trades is a surge, not a division by zero. */
export const USUAL_FLOOR_USD = 100;

/** Lens «Moving now»: at least this many points in the last hour, or `MOVE_DAY_POINTS` over the day. */
export const MOVE_HOUR_POINTS = 1;
export const MOVE_DAY_POINTS = 3;
/** An hour's move counts this many times a day's when moves are ranked. */
export const HOUR_WEIGHT = 4;
/** Lens «Volume surge»: the day at least this many times its usual, and at least `SURGE_MIN_USD` traded. */
export const SURGE_TIMES = 2;
export const SURGE_MIN_USD = 1_000;
/** Lens «Ends soon»: the result due within a day. */
export const SOON_MS = DAY_MS;
/** Lens «Takes size»: at least this many dollars pass within `SLIP`, with a spread of at most `SIZE_SPREAD_CENTS`. */
export const SIZE_USD = 1_000;
export const SIZE_SPREAD_CENTS = 1;
/** Lens «Event vs perp»: a gap of at least this many points; a smaller one is the two agreeing. */
export const PERP_GAP_POINTS = 1;
/** Lens «Almost decided»: one side at this chance or more. */
export const DECIDED = 0.9;
/** Lens «50 / 50»: the chance within this of one half. */
export const EVEN_BAND = 0.05;

export type Level = Readonly<{ price: number; size: number }>;
export type Book = Readonly<{ bids: readonly Level[]; asks: readonly Level[] }>;
/** An hourly candle as the venue gives it: start and end (ms), open and close (0–1 a share), volume in shares. */
export type Candle = Readonly<{ t: number; T: number; o: number; c: number; v: number }>;
export type Point = Readonly<{ t: number; p: number }>;

/** The screener's classes: sport, crypto, stocks and commodities (`markets`), rate decisions, and the rest. */
export const SCREEN_CLASSES = ["sports", "crypto", "markets", "rate", "other"] as const;
export type ScreenClass = (typeof SCREEN_CLASSES)[number];

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const share = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1;
const positive = (v: unknown): v is number => finite(v) && v > 0;

/* ------------------------------------------------------------- class -- */

/**
 * An event's class as the screener groups it, from the class the venue's words give (`hip4.ts` `read`): economics is
 * rate decisions, the only economics Hyperliquid lists; politics, culture and the rest are «other».
 */
export function screenClass(cls: string): ScreenClass {
  if (cls === "sports" || cls === "crypto" || cls === "markets") return cls;
  if (cls === "economics" || cls === "macro") return "rate";
  return "other";
}

/* ------------------------------------------------------------ chance -- */

/** The chance a book's top gives: the middle of bid and ask while the spread is at most 10 points; else null (thin). */
export function topChance(bid: number | null, ask: number | null): number | null {
  if (!share(bid) || !share(ask) || ask < bid) return null;
  return ask - bid > THIN_POINTS + 1e-9 ? null : (bid + ask) / 2;
}

/** The spread in cents, or null without both sides. */
export function spreadCents(bid: number | null, ask: number | null): number | null {
  return share(bid) && share(ask) && ask >= bid ? (ask - bid) * 100 : null;
}

/** A move in points of chance: 0.41 → 0.47 is +6. Null when either end is not known. */
export function pointsMove(now: number | null, then: number | null): number | null {
  return share(now) && share(then) ? (now - then) * 100 : null;
}

/** The side a row shows: Yes for a Yes / No outcome; for two named sides (two teams), the one at even or better. */
export function shownSide(chance: number | null, named: boolean): 0 | 1 {
  return named && share(chance) && chance < 0.5 ? 1 : 0;
}

/** A chance of the first side as the shown side's. */
export const sideChance = (chance: number | null, side: 0 | 1): number | null => (share(chance) ? (side === 0 ? chance : 1 - chance) : null);

/* ----------------------------------------------------------- history -- */

/** Hourly candles as points of chance at each candle's end (a running candle's at `now`), oldest first. */
export function closesOf(candles: readonly Candle[], now: number): readonly Point[] {
  return candles
    .filter((c) => finite(c.T) && share(c.c))
    .map((c) => ({ t: Math.min(c.T, now), p: c.c }))
    .sort((a, b) => a.t - b.t);
}

/**
 * The chance at a moment, from points: between two points, the line between them; at or after the last, the last; a
 * moment before the first point by more than `reach` has none.
 */
export function chanceAt(points: readonly Point[], at: number, reach: number = HOUR_MS): number | null {
  const ps = points.filter((p) => finite(p.t) && share(p.p));
  if (ps.length === 0 || !finite(at)) return null;
  if (at < ps[0]!.t) return ps[0]!.t - at <= reach ? ps[0]!.p : null;
  for (let i = ps.length - 1; i >= 0; i -= 1) {
    const a = ps[i]!;
    if (a.t > at) continue;
    const b = ps[i + 1];
    if (!b || b.t === a.t) return a.p;
    return a.p + ((b.p - a.p) * (at - a.t)) / (b.t - a.t);
  }
  return null;
}

/** The chance an hour before `now`, from points. */
export const hourAgo = (points: readonly Point[], now: number): number | null => chanceAt(points, now - HOUR_MS);

/**
 * A row's small chart: at most `count` points over the last day, evenly spaced, each the chance at its moment, ending with
 * the chance now where it is known. Fewer than two points: what is known — the day's first price and now — or nothing.
 */
export function sparkOf(points: readonly Point[], now: number, chance: number | null, prevDay: number | null, count = 24): readonly number[] {
  const out: number[] = [];
  const start = now - DAY_MS;
  for (let i = 0; i < count; i += 1) {
    const p = chanceAt(points, start + (i * DAY_MS) / count, 0);
    if (p !== null) out.push(p);
  }
  if (share(chance)) out.push(chance);
  if (out.length >= 2) return out;
  return share(prevDay) && share(chance) ? [prevDay, chance] : [];
}

/* ------------------------------------------------------------ volume -- */

/**
 * Dollars traded in each rolling day before the last one, from hourly candles: day k spans [now − (k+1)·24h, now − k·24h),
 * each candle by its start and priced at the middle of its open and close. Only days the candles cover whole are counted
 * (the first candle starts at or before the day's start), so a market listed yesterday has none.
 */
export function pastDays(candles: readonly Candle[], now: number, days: number = USUAL_DAYS): readonly number[] {
  const cs = candles.filter((c) => finite(c.t) && share(c.o) && share(c.c) && finite(c.v) && c.v >= 0);
  if (cs.length === 0) return [];
  const first = Math.min(...cs.map((c) => c.t));
  const out: number[] = [];
  for (let k = 1; k <= days; k += 1) {
    const from = now - (k + 1) * DAY_MS;
    const to = now - k * DAY_MS;
    if (first > from + HOUR_MS) break;
    let usd = 0;
    for (const c of cs) if (c.t >= from && c.t < to) usd += c.v * ((c.o + c.c) / 2);
    out.push(usd);
  }
  return out;
}

/** The usual day: the median of the past days, or null with fewer than `USUAL_MIN_DAYS` of them. */
export function usualOf(days: readonly number[]): number | null {
  const ds = days.filter((d) => finite(d) && d >= 0).sort((a, b) => a - b);
  if (ds.length < USUAL_MIN_DAYS) return null;
  const mid = Math.floor(ds.length / 2);
  return ds.length % 2 === 1 ? ds[mid]! : (ds[mid - 1]! + ds[mid]!) / 2;
}

/** The day's volume against its usual (×), or null without both. */
export function surgeOf(volume: number | null, usual: number | null): number | null {
  if (!finite(volume) || volume < 0 || !finite(usual) || usual < 0) return null;
  return volume / Math.max(usual, USUAL_FLOOR_USD);
}

/* -------------------------------------------------------------- book -- */

/**
 * What one buy of a side meets, best first: Yes from the asks at their prices; No from the bids, each at one less its
 * price (a No share costs a dollar less the Yes bid it fills against).
 */
export function buyLevels(book: Book, side: 0 | 1): readonly Level[] {
  const levels = side === 0 ? book.asks.map((l) => ({ price: l.price, size: l.size })) : book.bids.map((l) => ({ price: 1 - l.price, size: l.size }));
  return levels.filter((l) => share(l.price) && l.price > 0 && positive(l.size)).sort((a, b) => a.price - b.price);
}

/**
 * The most dollars one buy can spend through `levels` (best first) before its average price stands `slip` above the best:
 * every level at or under that line whole, the first one past it in part, to where the average reaches the line. Null
 * when the book is not read; 0 when that side is empty.
 */
export function passesUsd(levels: readonly Level[] | null, slip: number = SLIP): number | null {
  if (!levels) return null;
  if (levels.length === 0) return 0;
  const line = levels[0]!.price * (1 + slip);
  let cost = 0;
  let shares = 0;
  for (const l of levels) {
    if (l.price <= line + 1e-12) {
      cost += l.price * l.size;
      shares += l.size;
      continue;
    }
    const room = (line * shares - cost) / (l.price - line);
    const take = Math.max(0, Math.min(l.size, room));
    cost += l.price * take;
    break;
  }
  return cost;
}

/* -------------------------------------------------------------- perp -- */

/** The chance an «above a level at a time» event's perp implies now, or null without its price, volatility or time. */
export function perpModel(input: Readonly<{ price: number | null; level: number | null; closesAt: number | null; vol: number | null; now: number }>): number | null {
  const { price, level, closesAt, vol, now } = input;
  if (!positive(price) || !positive(level) || !positive(vol) || !finite(closesAt)) return null;
  return perpChance({ price, level, msLeft: closesAt - now, vol });
}

/* -------------------------------------------------------------- rows -- */

/** A row's facts as read: the first side's figures, as the venue and the reader give them. */
export type ScreenFacts = Readonly<{
  key: string;
  cls: ScreenClass;
  /** Two named sides (two teams), not Yes and No. */
  named: boolean;
  /** The first side's best bid and ask from a book read; null where none was. */
  bid: number | null;
  ask: number | null;
  /** The venue's middle of the day (`midPx`), until a book is read. */
  dayMid: number | null;
  prevDay: number | null;
  /** The first side's chance an hour ago. */
  hourAgo: number | null;
  /** Dollars traded in the venue's day, and its usual. */
  volume: number | null;
  usual: number | null;
  /** Dollars that pass within `SLIP`, buying each side; null where no book was read. */
  passes: readonly [number | null, number | null];
  closesAt: number | null;
  /** The first side's chance its perp implies; null off a price event. */
  model: number | null;
  /** A price event (`above a level at a time`): the only ones the perp lens reads. */
  price: boolean;
}>;

/** A row's figures, of its shown side. */
export type ScreenFigures = Readonly<{
  side: 0 | 1;
  chance: number | null;
  /** No chance figure: a spread past 10 points, one side quoted, or nothing. */
  thin: boolean;
  /** Nothing quoted and nothing traded in the day: hidden unless asked for. */
  quiet: boolean;
  move1h: number | null;
  move24h: number | null;
  surge: number | null;
  spread: number | null;
  passes: number | null;
  leftMs: number | null;
  perpGap: number | null;
  volume: number | null;
}>;

/** A row's figures from its facts at `now`. */
export function figuresOf(f: ScreenFacts, now: number): ScreenFigures {
  const booked = share(f.bid) || share(f.ask);
  const first = booked ? topChance(f.bid, f.ask) : share(f.dayMid) ? f.dayMid : null;
  const side = shownSide(first, f.named);
  const chance = sideChance(first, side);
  const move = (then: number | null) => {
    const m = pointsMove(first, then);
    return m === null ? null : side === 0 ? m : -m;
  };
  const left = finite(f.closesAt) ? f.closesAt - now : null;
  const gap = f.price && first !== null && share(f.model) ? (first - f.model) * 100 * (side === 0 ? 1 : -1) : null;
  const traded = finite(f.volume) && f.volume > 0;
  return {
    side,
    chance,
    thin: chance === null,
    quiet: !booked && !share(f.dayMid) && !traded,
    move1h: move(f.hourAgo),
    move24h: move(f.prevDay),
    surge: surgeOf(f.volume, f.usual),
    spread: spreadCents(f.bid, f.ask),
    passes: f.passes[side],
    leftMs: left,
    perpGap: gap,
    volume: finite(f.volume) ? f.volume : null,
  };
}

/* ------------------------------------------------------------ lenses -- */

export const LENSES = ["moving", "surge", "soon", "size", "perp", "decided", "even"] as const;
export type Lens = (typeof LENSES)[number];

/** How far a row moved, an hour's points weighing `HOUR_WEIGHT` of a day's: what «Moving now» ranks by. */
export function moveScore(f: Pick<ScreenFigures, "move1h" | "move24h">): number | null {
  if (f.move1h === null && f.move24h === null) return null;
  return Math.max(Math.abs(f.move1h ?? 0), Math.abs(f.move24h ?? 0) / HOUR_WEIGHT);
}

/** Whether a row belongs in a lens. A thin market has no chance and belongs in none; one already past its time in none. */
export function inLens(f: ScreenFigures, lens: Lens, price = false): boolean {
  if (f.chance === null || (f.leftMs !== null && f.leftMs <= 0)) return false;
  switch (lens) {
    case "moving":
      return (f.move1h !== null && Math.abs(f.move1h) >= MOVE_HOUR_POINTS - 1e-9) || (f.move24h !== null && Math.abs(f.move24h) >= MOVE_DAY_POINTS - 1e-9);
    case "surge":
      return f.surge !== null && f.surge >= SURGE_TIMES - 1e-9 && (f.volume ?? 0) >= SURGE_MIN_USD;
    case "soon":
      return f.leftMs !== null && f.leftMs <= SOON_MS;
    case "size":
      return f.passes !== null && f.passes >= SIZE_USD && f.spread !== null && f.spread <= SIZE_SPREAD_CENTS + 1e-9;
    case "perp":
      return price && f.perpGap !== null && Math.abs(f.perpGap) >= PERP_GAP_POINTS - 1e-9;
    case "decided":
      return f.chance >= DECIDED - 1e-9;
    case "even":
      return Math.abs(f.chance - 0.5) <= EVEN_BAND + 1e-9;
  }
}

/* -------------------------------------------------------------- sort -- */

export const SORT_KEYS = ["title", "cls", "chance", "move1h", "move24h", "volume", "surge", "spread", "passes", "left", "perp", "moved"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type Sort = Readonly<{ key: SortKey; dir: "asc" | "desc" }>;

/** Each lens's own order. */
export const LENS_SORT: Readonly<Record<Lens, Sort>> = {
  moving: { key: "moved", dir: "desc" },
  surge: { key: "surge", dir: "desc" },
  soon: { key: "left", dir: "asc" },
  size: { key: "passes", dir: "desc" },
  perp: { key: "perp", dir: "desc" },
  decided: { key: "volume", dir: "desc" },
  even: { key: "volume", dir: "desc" },
};

/** The figure a key sorts by: a move and a gap by their size, whichever way they went; a word key (title, class) has none. */
export function sortValue(f: ScreenFigures, key: SortKey): number | null {
  switch (key) {
    case "title":
    case "cls":
      return null;
    case "chance":
      return f.chance;
    case "move1h":
      return f.move1h === null ? null : Math.abs(f.move1h);
    case "move24h":
      return f.move24h === null ? null : Math.abs(f.move24h);
    case "volume":
      return f.volume;
    case "surge":
      return f.surge;
    case "spread":
      return f.spread;
    case "passes":
      return f.passes;
    case "left":
      return f.leftMs !== null && f.leftMs > 0 ? f.leftMs : null;
    case "perp":
      return f.perpGap === null ? null : Math.abs(f.perpGap);
    case "moved":
      return moveScore(f);
  }
}

/**
 * Rows in an order: by the key's figure, a row without one after every row with one; by a word key, in the order of the
 * alphabet (`title`, its class `cls`); ties by volume, then key.
 */
export function sortRows<T extends Readonly<{ key: string; figures: ScreenFigures; title?: string; cls?: string }>>(rows: readonly T[], sort: Sort): readonly T[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const words = sort.key === "title" || sort.key === "cls";
  return [...rows].sort((a, b) => {
    if (words) {
      const wa = (sort.key === "title" ? a.title : a.cls) ?? "";
      const wb = (sort.key === "title" ? b.title : b.cls) ?? "";
      const by = wa.localeCompare(wb, "en", { sensitivity: "base" });
      if (by !== 0) return by * sign;
    }
    const va = sortValue(a.figures, sort.key);
    const vb = sortValue(b.figures, sort.key);
    if (va === null && vb !== null) return 1;
    if (vb === null && va !== null) return -1;
    if (va !== null && vb !== null && va !== vb) return (va - vb) * sign;
    const da = a.figures.volume ?? -1;
    const db = b.figures.volume ?? -1;
    if (da !== db) return db - da;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
}

/** A header pressed: the same key turns the order round; another starts with the larger first — the sooner, the narrower, A before Z. */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "desc" ? "asc" : "desc" };
  return { key, dir: key === "left" || key === "spread" || key === "title" || key === "cls" ? "asc" : "desc" };
}

/* ------------------------------------------------------------ filter -- */

export type ScreenFilter = Readonly<{
  /** Classes shown; empty — every class. */
  classes: readonly ScreenClass[];
  /** Words a row's title or side holds, any case; empty — any. */
  query: string;
  /** The day's volume at least this. */
  minVolume: number;
  /** Thin and quiet markets too. */
  thin: boolean;
}>;

export const DEFAULT_FILTER: ScreenFilter = { classes: [], query: "", minVolume: 0, thin: false };

/** Whether a row passes the filter; `words` is what a query is matched in (its title, its outcome, its sides). */
export function passesFilter(row: Readonly<{ cls: ScreenClass; figures: ScreenFigures; words: string }>, filter: ScreenFilter): boolean {
  if (filter.classes.length > 0 && !filter.classes.includes(row.cls)) return false;
  if (!filter.thin && (row.figures.thin || row.figures.quiet)) return false;
  if (filter.minVolume > 0 && (row.figures.volume ?? 0) < filter.minVolume) return false;
  const query = filter.query.trim().toLowerCase();
  if (query && !query.split(/\s+/).every((w) => row.words.toLowerCase().includes(w))) return false;
  return true;
}
