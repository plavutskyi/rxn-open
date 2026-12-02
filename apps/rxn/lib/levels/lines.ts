/**
 * The levels of a market as a chart draws them and its card names them: the engine's reading (`engine/levels.ts`)
 * turned into rows at a price — the nearest levels each side with their touches, the day's high and low, one trend line
 * of each kind at its price now, the big orders with their dollars and life — each with its distance from the price,
 * only the kinds the person keeps on. Every number is the engine's; this only picks and orders them.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { DAY_MS, levelsNear, lineAt, SHOWN_LEVELS, shownLines, type Bar, type DayRange, type LevelFrame, type LevelsReading, type ShownBigOrder } from '../../engine/levels.ts';
import type { LevelKind } from './prefs.ts';

export type LevelRow = Readonly<
  {
    /** Stable across reads while it is the same thing at the same place: a chart keeps its line. */
    id: string;
    price: number;
    /** From the price, % (below it negative); null without a price. */
    pct: number | null;
  } & (
    | { kind: 'level'; touches: number; frames: readonly LevelFrame[] }
    | { kind: 'dayHigh' | 'dayLow' }
    | { kind: 'line'; line: 'support' | 'resistance'; way: 'up' | 'down'; touches: number; frame: LevelFrame }
    | { kind: 'big'; side: 'bid' | 'ask'; usd: number; since: number; eatMs: number | null }
  )
>;

export type RowsInput = Readonly<{
  reading: LevelsReading | null;
  day: DayRange | null;
  big: readonly ShownBigOrder[];
  show: Readonly<Record<LevelKind, boolean>>;
  /** The market's price now; null before it is known: then no level is picked (nearest to what?). */
  price: number | null;
  /** The moment; a trend line is priced at the start of its minute (`LINE_EVERY_MS`). */
  now: number;
  /** Levels each side of the price: two on a desk, one on a phone's short chart. */
  each?: number;
}>;

const pctOf = (price: number, now: number | null) => (now !== null && now > 0 ? ((price - now) / now) * 100 : null);

/**
 * A trend line is priced where it stands at the start of the minute: a sloped line moves at every moment, and a price
 * of the moment would hand the chart new lines at every tick of the card.
 */
export const LINE_EVERY_MS = 60_000;

/** Every row the chart draws, highest price first. */
export function levelRows(input: RowsInput): LevelRow[] {
  const { reading, day, big, show, price, now } = input;
  const rows: LevelRow[] = [];
  if (show.levels && reading && price !== null) {
    const near = levelsNear(reading.levels, price, { each: input.each ?? SHOWN_LEVELS.each, withinPct: SHOWN_LEVELS.withinPct });
    for (const level of [...near.above, ...near.below]) {
      rows.push({ id: `level:${level.first}:${level.price}`, kind: 'level', price: level.price, pct: pctOf(level.price, price), touches: level.touches, frames: level.frames });
    }
  }
  if (show.day && day) {
    rows.push({ id: 'day:high', kind: 'dayHigh', price: day.high, pct: pctOf(day.high, price) });
    rows.push({ id: 'day:low', kind: 'dayLow', price: day.low, pct: pctOf(day.low, price) });
  }
  if (show.lines && reading && price !== null) {
    const minute = Math.floor(now / LINE_EVERY_MS) * LINE_EVERY_MS;
    for (const line of shownLines(reading.lines, price, minute)) {
      const at = lineAt(line, minute);
      rows.push({ id: `line:${line.kind}:${line.frame}:${line.from.t}`, kind: 'line', line: line.kind, way: line.to.price >= line.from.price ? 'up' : 'down', price: at, pct: pctOf(at, price), touches: line.touches, frame: line.frame });
    }
  }
  if (show.big) {
    for (const order of big) rows.push({ id: `big:${order.side}:${order.price}`, kind: 'big', side: order.side, price: order.price, pct: pctOf(order.price, price), usd: order.usd, since: order.since, eatMs: order.eatMs });
  }
  return rows.sort((a, b) => b.price - a.price);
}

/** Rows closer than this share of the price stand on the chart as one line: their names would lie over each other. */
export const NEAR_LINE_PCT = 0.1;
/** The hourly candles a chart of an hour shows when it opens: about three days. */
export const VIEW_HOURS = 72;
/** A line's name over the height of the chart's candles: a desk's chart, a phone's shorter one. */
export const NAME_SHARE = { desk: 0.04, phone: 0.07 } as const;

/**
 * How close two rows may stand before their names lie over each other, % of the price: the share of the chart's height a
 * name takes, times the range the chart shows — the last `VIEW_HOURS` hourly candles' — and never under `NEAR_LINE_PCT`.
 */
export function nearPctFor(hours: readonly Bar[], price: number | null, share: number): number {
  const view = hours.slice(-VIEW_HOURS);
  if (!view.length || price === null || !(price > 0)) return NEAR_LINE_PCT;
  const range = ((Math.max(...view.map((b) => b.h)) - Math.min(...view.map((b) => b.l))) / price) * 100;
  return Math.max(NEAR_LINE_PCT, range * share);
}
/** Which row of a group the line is drawn at, its words first: an order in the book, a level, a line, the day. */
const LEAD: Readonly<Record<LevelRow['kind'], number>> = { big: 0, level: 1, line: 2, dayHigh: 3, dayLow: 3 };

/**
 * The rows as the chart's lines: those within `nearPct` of the price of each other stand as one, at its leading row's
 * price, the leading row first. Highest first. The card keeps every row apart.
 */
export function chartGroups(rows: readonly LevelRow[], price: number | null, nearPct: number = NEAR_LINE_PCT): LevelRow[][] {
  const groups: LevelRow[][] = [];
  for (const row of [...rows].sort((a, b) => b.price - a.price)) {
    const group = groups.at(-1);
    const ref = price !== null && price > 0 ? price : row.price;
    if (group && ((group[0]!.price - row.price) / ref) * 100 <= nearPct) group.push(row);
    else groups.push([row]);
  }
  return groups.map((group) => [...group].sort((a, b) => LEAD[a.kind] - LEAD[b.kind] || b.price - a.price));
}

/** The prices a page saw of a market on a day (UTC), counted by the day number since the epoch. */
export type Seen = Readonly<{ coin: string; day: number; high: number; low: number }>;

/**
 * The prices seen since the page opened, as the day's range takes them: the same market's, and today's alone — past
 * 00:00 UTC yesterday's high and low are not today's, though the price has not moved since.
 */
export function seenToday(seen: Seen | null, coin: string, now: number): Seen | null {
  return seen && seen.coin === coin && seen.day === Math.floor(now / DAY_MS) ? seen : null;
}

/** A span of time as the card says it, in whole minutes and hours: «<1m», «7m», «2h 5m». */
export function spanParts(ms: number): Readonly<{ h: number; m: number }> {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  return { h: Math.floor(minutes / 60), m: minutes % 60 };
}
