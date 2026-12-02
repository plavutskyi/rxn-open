/**
 * What to trade now: the figures a grid of live charts ranks Hyperliquid's markets by, and how a person picks
 * among them — pure, so the page, a test and an agent read the same numbers the same way.
 *
 * - **Volatility** is the NATR: the average true range of the last `NATR_PERIOD` closed candles (14 of 5 minutes),
 *   divided by the last close, in percent. Closed candles only: the one still running is not a range yet.
 * - **A burst of volume** is the volume of the last `BURST_WINDOW_MS` (5 minutes) against the usual 5 minutes of the two
 *   hours before them (`BURST_BASE_MS`): 1 — as usual, 3 — three times. A candle's volume is taken as spread evenly over
 *   the time it covers, so a window that starts inside a candle takes its share, and the candle still running counts
 *   only up to now.
 * - **Trades** are the venue's own count of trades in each candle (`n`), over the last day.
 * - **A pick** is a view (Gainers, Losers, Volume burst, Volatility, New, Favourites), a class of market and three floors
 *   (volume over the day, the day's move either way, trades over the day). A person keeps their own picks on the device
 *   (`parsePicks`). Where the build shows levels on the chart, a seventh view: Near a level (`LEVEL_VIEW`) — the markets
 *   whose price stands within `NEAR_LEVEL_PCT` of a level, the nearest first (`engine/near-level.ts`).
 *
 * A figure that cannot be read yet — too few candles, none read for the market — is null, never zero: not read is not
 * calm. Nothing here says what a price will do next.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { NEAR_LEVEL_PCT } from './near-level.ts';

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** A candle as the screener keeps it: open time (ms), open, high, low, close, volume in the market's units, trades. */
export type Candle = readonly [t: number, o: number, h: number, l: number, c: number, v: number, n: number];

/** The candles the screener reads every market by: 5 minutes, a day of them (288 — one read of the venue each). */
export const CANDLE_MS = 5 * MINUTE_MS;
export const CANDLE_SPAN_MS = DAY_MS;

// ---------- Volatility ----------

/** Candles the average true range is taken over. */
export const NATR_PERIOD = 14;

/** The candles whose period has ended by `now`. */
export function closedOf(candles: readonly Candle[], periodMs: number, now: number): readonly Candle[] {
  let end = candles.length;
  while (end > 0 && candles[end - 1]![0] + periodMs > now) end -= 1;
  return end === candles.length ? candles : candles.slice(0, end);
}

/**
 * The NATR in percent: the mean true range of the last `period` closed candles over the last close. Each range reaches
 * back to the close before it, so a gap counts. Null with fewer than `period + 1` closed candles.
 */
export function natrOf(candles: readonly Candle[], now: number, periodMs: number = CANDLE_MS, period: number = NATR_PERIOD): number | null {
  const closed = closedOf(candles, periodMs, now);
  if (closed.length < period + 1) return null;
  let sum = 0;
  for (let i = closed.length - period; i < closed.length; i += 1) {
    const [, , h, l] = closed[i]!;
    const before = closed[i - 1]![4];
    sum += Math.max(h - l, Math.abs(h - before), Math.abs(l - before));
  }
  const last = closed[closed.length - 1]![4];
  return last > 0 ? (sum / period / last) * 100 : null;
}

// ---------- Volume and trades over a span ----------

/**
 * A candle's figure (`v` or `n`) that falls in `[from, to)`: the candle's share of the span it covers — up to `now` for the
 * one still running — taken as spread evenly over it.
 */
function inSpan(candles: readonly Candle[], field: 5 | 6, from: number, to: number, periodMs: number, now: number): number {
  let sum = 0;
  for (const c of candles) {
    const start = c[0];
    const end = Math.min(start + periodMs, now);
    if (end <= from || start >= to || end <= start) continue;
    const share = (Math.min(end, to) - Math.max(start, from)) / (end - start);
    sum += c[field] * share;
  }
  return sum;
}

/** Whether the candles reach back to `from`: a span the read does not cover is not known. */
const covers = (candles: readonly Candle[], from: number): boolean => candles.length > 0 && candles[0]![0] <= from;

/** The window a burst is read over, and the span its usual is taken from, just before it. */
export const BURST_WINDOW_MS = 5 * MINUTE_MS;
export const BURST_BASE_MS = 2 * HOUR_MS;

/**
 * The volume of the last `BURST_WINDOW_MS` against the usual volume of such a window over the `BURST_BASE_MS` before it.
 * Null while the candles do not reach back over the whole span, or the market did not trade in it.
 */
export function burstOf(candles: readonly Candle[], now: number, periodMs: number = CANDLE_MS): number | null {
  const windowFrom = now - BURST_WINDOW_MS;
  const baseFrom = windowFrom - BURST_BASE_MS;
  if (!covers(candles, baseFrom)) return null;
  const base = (inSpan(candles, 5, baseFrom, windowFrom, periodMs, now) * BURST_WINDOW_MS) / BURST_BASE_MS;
  if (!(base > 0)) return null;
  return inSpan(candles, 5, windowFrom, now, periodMs, now) / base;
}

/** The venue's count of trades over the last day; null while the candles do not reach back a day. */
export function tradesOf(candles: readonly Candle[], now: number, periodMs: number = CANDLE_MS): number | null {
  const from = now - DAY_MS;
  // A day of 5-minute candles reads from the first candle after `from`: the venue answers whole candles.
  if (!covers(candles, from + periodMs)) return null;
  return Math.round(inSpan(candles, 6, from, now, periodMs, now));
}

/** The three figures a tile shows from its candles. */
export type CandleFigures = Readonly<{ natr: number | null; burst: number | null; trades: number | null }>;

export const figuresOf = (candles: readonly Candle[], now: number, periodMs: number = CANDLE_MS): CandleFigures => ({
  natr: natrOf(candles, now, periodMs),
  burst: burstOf(candles, now, periodMs),
  trades: tradesOf(candles, now, periodMs),
});

// ---------- The venue's clock ----------

/**
 * Now, as the venue's candles tell it: the device's clock, held inside the newest candle the venue sent — it opened at
 * or before now and closes after it. A device clock running minutes ahead would otherwise read the last five minutes as
 * empty, a burst as none. `newestOpen` — when the newest live candle opened; null — none heard lately: the device's clock.
 */
export function venueNowOf(deviceNow: number, newestOpen: number | null, periodMs: number = CANDLE_MS): number {
  if (newestOpen === null) return deviceNow;
  return Math.min(Math.max(deviceNow, newestOpen), newestOpen + periodMs - 1);
}

// ---------- Candles kept live ----------

/** A candle from the socket into the kept ones: the running candle replaced, a new one added, an older one ignored. */
export function withCandle(candles: readonly Candle[], next: Candle, most: number = Math.ceil(CANDLE_SPAN_MS / CANDLE_MS) + 2): readonly Candle[] {
  const last = candles[candles.length - 1];
  if (!last) return [next];
  if (next[0] === last[0]) return [...candles.slice(0, -1), next];
  if (next[0] < last[0]) return candles;
  const out = [...candles, next];
  return out.length > most ? out.slice(out.length - most) : out;
}

/**
 * Candles of `periodMs` joined into candles `times` as long, for a picture over a longer span: open of the first, highest
 * high, lowest low, close of the last, volumes and trades added. Each joined candle starts on a whole multiple of its own
 * length, as the venue's own would.
 */
export function joinCandles(candles: readonly Candle[], periodMs: number, times: number): readonly Candle[] {
  if (times <= 1) return candles;
  const span = periodMs * times;
  const out: Candle[] = [];
  for (const c of candles) {
    const t = Math.floor(c[0] / span) * span;
    const last = out[out.length - 1];
    if (last && last[0] === t) out[out.length - 1] = [t, last[1], Math.max(last[2], c[2]), Math.min(last[3], c[3]), c[4], last[5] + c[5], last[6] + c[6]];
    else out.push([t, c[1], c[2], c[3], c[4], c[5], c[6]]);
  }
  return out;
}

// ---------- Picks ----------

export const VIEWS = ['gainers', 'losers', 'burst', 'volatility', 'new', 'favourites'] as const;
/** Near a level: only where the build shows levels on the chart (`viewsOf`). */
export const LEVEL_VIEW = 'level';
export type View = (typeof VIEWS)[number] | typeof LEVEL_VIEW;

/** The views a build offers: the six, and Near a level last where it shows levels. */
export const viewsOf = (levels: boolean): readonly View[] => (levels ? [...VIEWS, LEVEL_VIEW] : VIEWS);

/** The views whose figure comes from the candles: they fill in as the markets are read. */
export const CANDLE_VIEWS: readonly View[] = ['burst', 'volatility'];

/** At or above this a burst stands in Volume burst: twice the usual. */
export const BURST_MIN = 2;

/** A market listed within this many days stands in New. */
export const NEW_DAYS = 30;

/** One market as the grid weighs it. */
export type MoverRow = Readonly<{
  coin: string;
  /** Its class (`crypto`, `stocks`…), or null where none is known. */
  cls: string | null;
  /** Dollars traded over the last day. */
  volume: number;
  /** The day's move, in percent; null while not known. */
  change: number | null;
  /** When it was listed, ms; null while not known. */
  listedAt: number | null;
  favourite: boolean;
  /** From its candles; null — not read yet, or too few. */
  natr: number | null;
  burst: number | null;
  trades: number | null;
  /** Whether its candles have been read. */
  read: boolean;
  /** How far its price stands from its nearest level, % (`nearLevelOf`); null — none, or not read; absent — not asked. */
  level?: number | null;
  /** Whether its hourly candles — its levels — have been read. */
  levelRead?: boolean;
}>;

export type Floors = Readonly<{
  /** The least volume over the day, dollars. */
  volume: number;
  /** The least move over the day either way, percent. */
  move: number;
  /** The least trades over the day. */
  trades: number;
}>;

/** The floors a first visit starts with: markets that trade at least $1M a day. */
export const DEFAULT_FLOORS: Floors = { volume: 1_000_000, move: 0, trades: 0 };
export const NO_FLOORS: Floors = { volume: 0, move: 0, trades: 0 };

/** The steps each floor offers. */
export const FLOOR_STEPS: Readonly<Record<keyof Floors, readonly number[]>> = {
  volume: [0, 100_000, 1_000_000, 10_000_000, 100_000_000],
  move: [0, 2, 5, 10, 20],
  trades: [0, 1_000, 10_000, 100_000],
};

/** A class to keep, or every class (`all`). */
export type ClassPick = string;
export const ALL_CLASSES: ClassPick = 'all';

export type MoverPick = Readonly<{ view: View; cls: ClassPick; floors: Floors }>;

export const DEFAULT_PICK: MoverPick = { view: 'gainers', cls: ALL_CLASSES, floors: DEFAULT_FLOORS };

/** How many floors are raised above none. */
export const floorsOn = (f: Floors): number => (f.volume > 0 ? 1 : 0) + (f.move > 0 ? 1 : 0) + (f.trades > 0 ? 1 : 0);

/**
 * Whether a market clears the floors. A floor on trades needs the market's candles: one not read yet is left out until
 * it is, never let through on a figure it does not have.
 */
export function passesFloors(row: MoverRow, f: Floors): boolean {
  if (row.volume < f.volume) return false;
  if (f.move > 0 && (row.change === null || Math.abs(row.change) < f.move)) return false;
  if (f.trades > 0 && (row.trades === null || row.trades < f.trades)) return false;
  return true;
}

/** Whether a market belongs to a view (before its floors). */
export function inView(row: MoverRow, view: View, now: number): boolean {
  switch (view) {
    case 'gainers':
      return row.change !== null && row.change > 0;
    case 'losers':
      return row.change !== null && row.change < 0;
    case 'burst':
      return row.burst !== null && row.burst >= BURST_MIN;
    case 'volatility':
      return row.natr !== null;
    case 'new':
      return row.listedAt !== null && row.listedAt <= now && now - row.listedAt <= NEW_DAYS * DAY_MS;
    case 'favourites':
      return row.favourite;
    case 'level':
      return row.level != null && row.level <= NEAR_LEVEL_PCT;
  }
}

/** A view's own order; ties go to the busier market. */
function viewOrder(view: View): (a: MoverRow, b: MoverRow) => number {
  const busier = (a: MoverRow, b: MoverRow) => b.volume - a.volume || a.coin.localeCompare(b.coin);
  switch (view) {
    case 'gainers':
      return (a, b) => (b.change ?? 0) - (a.change ?? 0) || busier(a, b);
    case 'losers':
      return (a, b) => (a.change ?? 0) - (b.change ?? 0) || busier(a, b);
    case 'burst':
      return (a, b) => (b.burst ?? 0) - (a.burst ?? 0) || busier(a, b);
    case 'volatility':
      return (a, b) => (b.natr ?? 0) - (a.natr ?? 0) || busier(a, b);
    case 'new':
      return (a, b) => (b.listedAt ?? 0) - (a.listedAt ?? 0) || busier(a, b);
    case 'favourites':
      return busier;
    case 'level':
      return (a, b) => (a.level ?? Infinity) - (b.level ?? Infinity) || busier(a, b);
  }
}

/** What a pick shows, in its view's order: the class kept, over the floors, in the view. */
export function pickRows(rows: readonly MoverRow[], pick: MoverPick, now: number): MoverRow[] {
  return rows.filter((r) => (pick.cls === ALL_CLASSES || r.cls === pick.cls) && passesFloors(r, pick.floors) && inView(r, pick.view, now)).sort(viewOrder(pick.view));
}

/**
 * How far the candles of a pick are read: of the markets over its class and volume floor — the ones that could stand in
 * it — how many have been read: their hourly candles in Near a level (with a floor on trades, their day of candles too),
 * their day of candles elsewhere. A view that needs no candles, and no floor on trades, is whole at once.
 */
export function readProgress(rows: readonly MoverRow[], pick: MoverPick): Readonly<{ read: number; of: number; whole: boolean }> {
  const hours = pick.view === LEVEL_VIEW;
  const needs = hours || CANDLE_VIEWS.includes(pick.view) || pick.floors.trades > 0;
  const pool = rows.filter((r) => (pick.cls === ALL_CLASSES || r.cls === pick.cls) && r.volume >= pick.floors.volume);
  const read = pool.filter((r) => (hours ? r.levelRead === true && (pick.floors.trades === 0 || r.read) : r.read)).length;
  return { read, of: pool.length, whole: !needs || read >= pool.length };
}

// ---------- Kept picks ----------

/** The most picks a person keeps. */
export const MOST_PICKS = 8;

/** A pick a person kept: its settings and an id to tell it by. */
export type KeptPick = MoverPick & Readonly<{ id: string }>;

const isView = (v: unknown, views: readonly View[]): v is View => typeof v === 'string' && (views as readonly string[]).includes(v);

/** A floor kept: one of its steps, else none. */
function floorOf(key: keyof Floors, raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number.NaN;
  return FLOOR_STEPS[key].includes(n) ? n : 0;
}

/**
 * A pick as kept on a device, checked: anything not a pick — null. `classes` are the classes a pick may keep; `views` the
 * views the build offers (`viewsOf`) — a pick of Near a level kept where levels were on is none where they are off.
 */
export function parsePick(raw: unknown, classes: readonly string[], views: readonly View[] = VIEWS): MoverPick | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isView(r.view, views)) return null;
  const cls = typeof r.cls === 'string' && (r.cls === ALL_CLASSES || classes.includes(r.cls)) ? r.cls : ALL_CLASSES;
  const f = (r.floors && typeof r.floors === 'object' ? r.floors : {}) as Record<string, unknown>;
  return { view: r.view, cls, floors: { volume: floorOf('volume', f.volume), move: floorOf('move', f.move), trades: floorOf('trades', f.trades) } };
}

/** The picks kept on a device, checked: at most `MOST_PICKS`, each once, the same settings kept once. */
export function parsePicks(raw: unknown, classes: readonly string[], views: readonly View[] = VIEWS): KeptPick[] {
  if (!Array.isArray(raw)) return [];
  const out: KeptPick[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const pick = parsePick(item, classes, views);
    const id = (item as { id?: unknown } | null)?.id;
    if (!pick || typeof id !== 'string' || !/^[a-z0-9]{1,16}$/.test(id) || seen.has(id)) continue;
    if (out.some((p) => samePick(p, pick))) continue;
    seen.add(id);
    out.push({ ...pick, id });
    if (out.length >= MOST_PICKS) break;
  }
  return out;
}

export const samePick = (a: MoverPick, b: MoverPick): boolean =>
  a.view === b.view && a.cls === b.cls && a.floors.volume === b.floors.volume && a.floors.move === b.floors.move && a.floors.trades === b.floors.trades;

// ---------- The picture ----------

/** The picture's frames: 1 minute (its own read), 5 minutes, and 15 minutes and an hour joined from the 5-minute candles. */
export const FRAMES = ['1m', '5m', '15m', '1h'] as const;
export type Frame = (typeof FRAMES)[number];

export const FRAME_MS: Readonly<Record<Frame, number>> = { '1m': MINUTE_MS, '5m': 5 * MINUTE_MS, '15m': 15 * MINUTE_MS, '1h': HOUR_MS };

/**
 * The frame a view's picture opens on, so the picture shows the move its figure tells of: the day's move on 15 minutes
 * (the whole day in one picture) — on an hour where the tile is narrow (a phone), so the day still fits — a burst and
 * volatility on 5.
 */
export const frameOfView = (view: View, narrow = false): Frame => (CANDLE_VIEWS.includes(view) ? '5m' : narrow ? '1h' : '15m');

/** The 1-minute candles a picture reads: two hours, one read of the venue for each market on screen. */
export const MINUTE_SPAN_MS = 2 * HOUR_MS;
