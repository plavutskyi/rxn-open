/**
 * Levels on a chart: where the price stopped more than once, the day's high and low, the sloped lines through
 * three turns, and the big orders resting in the book — one reading for the terminal's chart, the screener, the alerts
 * and an agent, so every surface counts a level the same way.
 *
 * - **A turn** is a candle whose high stands over the `window` candles on each side of it (a high turn), or whose low
 *   stands under them (a low turn). Strictly over the candles before it and at least level with those after: of a run of
 *   equal highs only the first is a turn, and a market that stood still has none. The last `window` candles are no turn
 *   yet — what comes next may still pass them. Closed candles only.
 * - **A level** is a band of turns, highs and lows alike: the price came there and turned back. Its width is the
 *   tolerance (`toleranceOf`): a share of the frame's average true range, never narrower than `floorPct` of the price
 *   nor wider than `capPct`. A turn counts as a touch only `window` candles or more after the touch before it, so one
 *   swing is never two touches. A level needs `minTouches`; its price is the middle turn of the band.
 * - **Frames** (1 hour, 4 hours, a day) are read one by one and joined (`joinLevels`): levels of two frames closer than
 *   the wider tolerance are one level, with the price of the higher frame and the most touches either frame counted.
 * - **Too few candles** (`minBars`) — no levels (`few`), never «no level here». **A thin market** — where more than
 *   `thinShare` of the candles over the span are missing or have one price (no range: a single print or none) — no
 *   levels either (`thin`): turns of scattered prints are noise.
 * - **A trend line** runs through two turns of one kind — lows for support, highs for resistance — and holds
 *   `minLineTouches` of them within the tolerance; no candle has closed beyond it by more than the tolerance since its
 *   first touch (wicks may cross). A line flatter than the tolerance over its span is a level, not a line.
 * - **The day** is the venue's day (UTC, as Hyperliquid's daily candle): its high and low from the hourly candles that
 *   opened today and the prices seen since they were read.
 * - **A big order** is a level of the book worth at least the floor (`bigOrderFloor`): five times the average level of
 *   the book held, a share of the market's day of volume, and never under `minUsd` — within `withinPct` of the middle
 *   of the book. Its life (`trackBigOrders`) runs while its dollars stay within half of what they were when it was first
 *   seen; one that left the book for a moment keeps its life, one gone longer is gone. The time to eat it is its dollars
 *   over the market's usual pace of trading (the day's volume spread over the day).
 *
 * A level is where the price did something, not a forecast: nothing here says what it will do next. A book shows only
 * what the venue publishes of it — Hyperliquid gives twenty levels a side at any grouping, so a big order is seen only
 * as far as the book held reaches.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Bar } from "./backtest.ts";
import { nearestLevel } from "./near-level.ts";
import { closedBars } from "./trend.ts";

export type { Bar } from "./backtest.ts";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

/** The frames levels are read on: an hour, four hours, a day — Hyperliquid's own candle intervals. */
export type LevelFrame = "1h" | "4h" | "1d";
export const LEVEL_FRAMES: readonly LevelFrame[] = ["1h", "4h", "1d"];
export const LEVEL_FRAME_MS: Readonly<Record<LevelFrame, number>> = { "1h": HOUR_MS, "4h": 4 * HOUR_MS, "1d": DAY_MS };
const FRAME_RANK: Readonly<Record<LevelFrame, number>> = { "1h": 1, "4h": 2, "1d": 3 };

export type LevelRule = Readonly<{
  /** Candles on each side a turn must stand over. */
  window: number;
  /** The tolerance as a share of the average true range… */
  atrShare: number;
  /** …never narrower than this, % of the price, nor wider than `capPct`. */
  floorPct: number;
  capPct: number;
  /** Touches a level needs. */
  minTouches: number;
  /** Turns a trend line needs. */
  minLineTouches: number;
  /** Closed candles a frame needs before any level is read on it. */
  minBars: number;
  /** The share of missing or one-price candles over the span past which a market is too thin to read. */
  thinShare: number;
}>;

/** Average true range period, in candles of the frame. */
export const ATR_PERIOD = 14;

export const LEVEL_RULES: Readonly<Record<LevelFrame, LevelRule>> = {
  "1h": { window: 5, atrShare: 0.25, floorPct: 0.1, capPct: 1, minTouches: 2, minLineTouches: 3, minBars: 48, thinShare: 0.5 },
  "4h": { window: 4, atrShare: 0.25, floorPct: 0.2, capPct: 1.5, minTouches: 2, minLineTouches: 3, minBars: 30, thinShare: 0.5 },
  "1d": { window: 3, atrShare: 0.25, floorPct: 0.4, capPct: 2.5, minTouches: 2, minLineTouches: 3, minBars: 20, thinShare: 0.5 },
};

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

// ---------- Turns ----------

export type Turn = Readonly<{ i: number; t: number; price: number; kind: "high" | "low" }>;

/** Every high and low turn of the candles, in time order (a candle can be both). */
export function turnsOf(bars: readonly Bar[], window: number): Turn[] {
  const out: Turn[] = [];
  if (!(window >= 1)) return out;
  for (let i = window; i + window < bars.length; i += 1) {
    const b = bars[i]!;
    let high = true;
    let low = true;
    for (let j = i - window; j <= i + window && (high || low); j += 1) {
      if (j === i) continue;
      const o = bars[j]!;
      if (j < i ? o.h >= b.h : o.h > b.h) high = false;
      if (j < i ? o.l <= b.l : o.l < b.l) low = false;
    }
    if (high) out.push({ i, t: b.t, price: b.h, kind: "high" });
    if (low) out.push({ i, t: b.t, price: b.l, kind: "low" });
  }
  return out;
}

// ---------- Tolerance and thin markets ----------

/** The average true range of the last `period` candles, each reaching back to the close before it; null with too few. */
export function atrOf(bars: readonly Bar[], period: number = ATR_PERIOD): number | null {
  if (bars.length < period + 1) return null;
  let sum = 0;
  for (let i = bars.length - period; i < bars.length; i += 1) {
    const b = bars[i]!;
    const prev = bars[i - 1]!.c;
    sum += Math.max(b.h - b.l, Math.abs(b.h - prev), Math.abs(b.l - prev));
  }
  return sum / period;
}

/** Half the width of a level's band at `price`: a share of the ATR, inside the rule's floor and cap. */
export function toleranceOf(bars: readonly Bar[], price: number, rule: LevelRule): number {
  const atr = atrOf(bars) ?? 0;
  return Math.min((price * rule.capPct) / 100, Math.max((price * rule.floorPct) / 100, atr * rule.atrShare));
}

/** The share of candles over the span from the first to the last that are missing or have a single price. */
export function thinShareOf(bars: readonly Bar[], frameMs: number): number {
  if (bars.length < 2) return 1;
  const expected = Math.floor((bars.at(-1)!.t - bars[0]!.t) / frameMs) + 1;
  if (expected <= 0) return 1;
  let flat = 0;
  for (const b of bars) if (b.h === b.l) flat += 1;
  return Math.min(1, (flat + Math.max(0, expected - bars.length)) / expected);
}

// ---------- Levels ----------

export type Level = Readonly<{
  /** The middle turn of the band. */
  price: number;
  /** The band the touches lie in. */
  low: number;
  high: number;
  touches: number;
  /** Of the touches, how many were high turns (the price turned down here) and how many low (it turned up). */
  highs: number;
  lows: number;
  /** When the first and the last touch were (the open of their candles), ms. */
  first: number;
  last: number;
  /** The frames the level was read on, the lowest first. */
  frames: readonly LevelFrame[];
}>;

export type FrameState = "ok" | "few" | "thin";

export type FrameLevels = Readonly<{
  frame: LevelFrame;
  state: FrameState;
  levels: readonly Level[];
  /** Half the band of a level on this frame, in price; null when the frame is not read. */
  tolerance: number | null;
  /** The last close read on the frame; null when not read. */
  close: number | null;
}>;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

/** The turns of a band that count as touches: in time order, each `window` candles or more after the one before. */
function touchesOf(turns: readonly Turn[], window: number): Turn[] {
  const out: Turn[] = [];
  for (const turn of [...turns].sort((a, b) => a.i - b.i || (a.kind === "high" ? -1 : 1))) {
    const prev = out.at(-1);
    if (prev && turn.i - prev.i < window) continue;
    out.push(turn);
  }
  return out;
}

/** The candles of one frame as levels: the closed candles at `now`, their turns banded by the frame's tolerance. */
export function frameLevels(bars: readonly Bar[], frame: LevelFrame, now: number, rule: LevelRule = LEVEL_RULES[frame]): FrameLevels {
  const ms = LEVEL_FRAME_MS[frame];
  const closed = closedBars(bars, ms, now);
  // Gaps first: a thin market's candles are few because hours went by without a trade, not because it is new.
  if (closed.length >= 2 && thinShareOf(closed, ms) > rule.thinShare) return { frame, state: "thin", levels: [], tolerance: null, close: null };
  if (closed.length < rule.minBars) return { frame, state: "few", levels: [], tolerance: null, close: null };
  const close = closed.at(-1)!.c;
  const tolerance = toleranceOf(closed, close, rule);
  const turns = turnsOf(closed, rule.window).sort((a, b) => a.price - b.price || a.i - b.i);
  const levels: Level[] = [];
  let band: Turn[] = [];
  const flush = () => {
    const touches = touchesOf(band, rule.window);
    if (touches.length >= rule.minTouches) {
      const prices = touches.map((t) => t.price);
      levels.push({
        price: median(prices),
        low: Math.min(...prices),
        high: Math.max(...prices),
        touches: touches.length,
        highs: touches.filter((t) => t.kind === "high").length,
        lows: touches.filter((t) => t.kind === "low").length,
        first: touches[0]!.t,
        last: touches.at(-1)!.t,
        frames: [frame],
      });
    }
    band = [];
  };
  for (const turn of turns) {
    if (band.length && turn.price - band[0]!.price > 2 * tolerance) flush();
    band.push(turn);
  }
  flush();
  return { frame, state: "ok", levels, tolerance, close };
}

/**
 * Levels of every frame as one list, by price: two levels closer than the wider of their tolerances are one — the
 * higher frame's price, the most touches either counted, the band and the times of both.
 */
export function joinLevels(frames: readonly FrameLevels[]): Level[] {
  const all = frames
    .filter((f) => f.state === "ok" && f.tolerance !== null)
    .flatMap((f) => f.levels.map((level) => ({ level, tolerance: f.tolerance!, rank: FRAME_RANK[f.frame] })))
    .sort((a, b) => a.level.price - b.level.price);
  const out: { level: Level; tolerance: number; rank: number }[] = [];
  for (const next of all) {
    const prev = out.at(-1);
    if (!prev || next.level.price - prev.level.price > Math.max(prev.tolerance, next.tolerance)) {
      out.push(next);
      continue;
    }
    const a = prev.level;
    const b = next.level;
    const lead = next.rank > prev.rank || (next.rank === prev.rank && b.touches > a.touches) ? b : a;
    const most = b.touches > a.touches ? b : a;
    prev.level = {
      price: lead.price,
      low: Math.min(a.low, b.low),
      high: Math.max(a.high, b.high),
      touches: most.touches,
      highs: most.highs,
      lows: most.lows,
      first: Math.min(a.first, b.first),
      last: Math.max(a.last, b.last),
      frames: [...new Set([...a.frames, ...b.frames])].sort((x, y) => FRAME_RANK[x] - FRAME_RANK[y]),
    };
    prev.tolerance = Math.max(prev.tolerance, next.tolerance);
    prev.rank = Math.max(prev.rank, next.rank);
  }
  return out.map((o) => o.level);
}

/** How many levels each side of the price a chart shows, and how far from the price at most, %. */
export const SHOWN_LEVELS = { each: 2, withinPct: 12 } as const;

/**
 * The levels a chart shows: the nearest `each` over the price and under it, within `withinPct`, nearest first. A level
 * whose band holds the price is the price's own: it goes with the side its middle is on.
 */
export function levelsNear(levels: readonly Level[], price: number, shown: Readonly<{ each: number; withinPct: number }> = SHOWN_LEVELS): Readonly<{ above: Level[]; below: Level[] }> {
  if (!positive(price)) return { above: [], below: [] };
  const near = levels.filter((l) => (Math.abs(l.price - price) / price) * 100 <= shown.withinPct);
  const above = near.filter((l) => l.price >= price).sort((a, b) => a.price - b.price);
  const below = near.filter((l) => l.price < price).sort((a, b) => b.price - a.price);
  return { above: above.slice(0, shown.each), below: below.slice(0, shown.each) };
}

/** The level nearest the price and how far it is (`engine/near-level.ts`, light enough for the screener to load alone). */
export { nearestLevel };

// ---------- Trend lines ----------

export type LinePoint = Readonly<{ t: number; price: number }>;

export type TrendLine = Readonly<{
  /** Through lows — the price bounced up off it; through highs — it turned down. */
  kind: "support" | "resistance";
  frame: LevelFrame;
  /** The two turns the line runs through: the first touch and a later one. */
  from: LinePoint;
  to: LinePoint;
  touches: number;
  /** When the last touch was, ms. */
  last: number;
  /** Half the band a touch lies in, in price. */
  tolerance: number;
}>;

/** The line's price at a moment: straight in price through its two turns, and on past them. */
export const lineAt = (line: Pick<TrendLine, "from" | "to">, t: number): number => line.from.price + ((line.to.price - line.from.price) * (t - line.from.t)) / (line.to.t - line.from.t);

/** How many of a kind's latest turns a line is looked for among: pairs of them, so the work stays small. */
export const LINE_TURNS = 10;

/**
 * The best line of each kind on one frame, if any: through two of the last `LINE_TURNS` turns of its kind, holding the
 * most touches, unbroken since its first; among equals the one touched last, then the longer.
 */
export function frameLines(bars: readonly Bar[], frame: LevelFrame, now: number, rule: LevelRule = LEVEL_RULES[frame]): TrendLine[] {
  const ms = LEVEL_FRAME_MS[frame];
  const closed = closedBars(bars, ms, now);
  if (closed.length < rule.minBars || thinShareOf(closed, ms) > rule.thinShare) return [];
  const tolerance = toleranceOf(closed, closed.at(-1)!.c, rule);
  const lastT = closed.at(-1)!.t;
  const turns = turnsOf(closed, rule.window);
  const out: TrendLine[] = [];
  for (const kind of ["support", "resistance"] as const) {
    const own = turns.filter((t) => t.kind === (kind === "support" ? "low" : "high")).slice(-LINE_TURNS);
    let best: (TrendLine & { span: number }) | null = null;
    for (let a = 0; a < own.length; a += 1) {
      for (let b = a + 1; b < own.length; b += 1) {
        const A = own[a]!;
        const B = own[b]!;
        if (B.t === A.t) continue;
        const line = { from: { t: A.t, price: A.price }, to: { t: B.t, price: B.price } };
        // A line that moves less than the tolerance from its first touch to now is a level, not a line.
        if (Math.abs(lineAt(line, lastT) - A.price) < tolerance) continue;
        let touches = 0;
        let last = A.t;
        let lastI = -Infinity;
        for (let k = a; k < own.length; k += 1) {
          const turn = own[k]!;
          if (Math.abs(turn.price - lineAt(line, turn.t)) > tolerance || turn.i - lastI < rule.window) continue;
          touches += 1;
          last = turn.t;
          lastI = turn.i;
        }
        if (touches < rule.minLineTouches) continue;
        let held = true;
        for (let i = A.i; i < closed.length && held; i += 1) {
          const bar = closed[i]!;
          const at = lineAt(line, bar.t);
          if (kind === "support" ? bar.c < at - tolerance : bar.c > at + tolerance) held = false;
        }
        if (!held) continue;
        const span = lastT - A.t;
        if (!best || touches > best.touches || (touches === best.touches && (last > best.last || (last === best.last && span > best.span)))) {
          best = { kind, frame, ...line, touches, last, tolerance, span };
        }
      }
    }
    if (best) {
      const { span: _span, ...line } = best;
      out.push(line);
    }
  }
  return out;
}

/**
 * Of the lines of every frame, the one a chart shows of each kind: the most touches, then the higher frame, then the
 * one touched last — and only where its price now is within `withinPct` of the price.
 */
export function shownLines(lines: readonly TrendLine[], price: number, now: number, withinPct: number = SHOWN_LEVELS.withinPct): TrendLine[] {
  if (!positive(price)) return [];
  const out: TrendLine[] = [];
  for (const kind of ["support", "resistance"] as const) {
    const near = lines.filter((l) => l.kind === kind && positive(lineAt(l, now)) && (Math.abs(lineAt(l, now) - price) / price) * 100 <= withinPct);
    near.sort((a, b) => b.touches - a.touches || FRAME_RANK[b.frame] - FRAME_RANK[a.frame] || b.last - a.last);
    if (near[0]) out.push(near[0]);
  }
  return out;
}

// ---------- The day ----------

export type DayRange = Readonly<{ high: number; low: number; /** The day's start, ms UTC. */ from: number }>;

/**
 * The venue's day so far: the highest high and lowest low of the hourly candles that opened today (UTC) by `now`, and of
 * the prices seen since they were read (`seen`). Null before anything of today is known.
 */
export function dayRangeOf(hours: readonly Bar[], now: number, seen?: Readonly<{ high: number; low: number }> | null): DayRange | null {
  const from = Math.floor(now / DAY_MS) * DAY_MS;
  let high = -Infinity;
  let low = Infinity;
  for (const b of hours) {
    if (b.t < from || b.t > now) continue;
    high = Math.max(high, b.h);
    low = Math.min(low, b.l);
  }
  if (seen && positive(seen.high) && positive(seen.low)) {
    high = Math.max(high, seen.high);
    low = Math.min(low, seen.low);
  }
  return positive(high) && positive(low) && Number.isFinite(low) ? { high, low, from } : null;
}

// ---------- Big orders ----------

export type BookRow = Readonly<{ price: number; size: number }>;
export type BookSides = Readonly<{ bids: readonly BookRow[]; asks: readonly BookRow[] }>;

export type BigOrderRule = Readonly<{
  /** Times the average level of the book held. */
  timesAvg: number;
  /** Share of the market's day of volume, as a fraction. */
  dayShare: number;
  /** Never under this many dollars. */
  minUsd: number;
  /** How far from the middle of the book, % of it. */
  withinPct: number;
  /** A big order once shown stays big while it holds this share of the floor: a floor that moves does not blink it. */
  keepShare: number;
  /** Its life runs while its dollars stay within this share of what they were when first seen (±). */
  sizeBand: number;
  /** One away from the book this long is gone; shorter, it was a moment (a book read between two of its updates). */
  goneMs: number;
  /** Shown once it has stood this long: an order put up and pulled in a second is not one to trade by. */
  showAfterMs: number;
  /** How many a side a chart shows, the largest first. */
  each: number;
}>;

export const BIG_ORDER: BigOrderRule = { timesAvg: 5, dayShare: 0.0005, minUsd: 25_000, withinPct: 5, keepShare: 0.6, sizeBand: 0.5, goneMs: 6_000, showAfterMs: 5_000, each: 1 };

/** The dollars a level of the book must hold to be a big order: the largest of the rule's three floors. */
export function bigOrderFloor(book: BookSides, dayVolumeUsd: number | null, rule: BigOrderRule = BIG_ORDER): number {
  let sum = 0;
  let count = 0;
  for (const row of [...book.bids, ...book.asks]) {
    if (!positive(row.price) || !positive(row.size)) continue;
    sum += row.price * row.size;
    count += 1;
  }
  const avg = count ? sum / count : 0;
  return Math.max(rule.minUsd, avg * rule.timesAvg, positive(dayVolumeUsd) ? dayVolumeUsd * rule.dayShare : 0);
}

/** The middle of a book: between its best bid and best ask; null with a side empty. */
export function midOf(book: BookSides): number | null {
  const bid = book.bids.reduce((best, r) => (positive(r.price) && positive(r.size) && r.price > best ? r.price : best), 0);
  const ask = book.asks.reduce((best, r) => (positive(r.price) && positive(r.size) && r.price < best ? r.price : best), Infinity);
  return bid > 0 && Number.isFinite(ask) && ask > bid ? (bid + ask) / 2 : null;
}

export type BigOrder = Readonly<{
  side: "bid" | "ask";
  price: number;
  usd: number;
  /** From the middle of the book, % (below it negative). */
  pct: number;
}>;

/** The levels of a book worth at least `floor` dollars within the rule's distance of the middle, the largest first. */
export function bigOrdersOf(book: BookSides, floor: number, rule: BigOrderRule = BIG_ORDER): BigOrder[] {
  const mid = midOf(book);
  if (mid === null || !positive(floor)) return [];
  const out: BigOrder[] = [];
  for (const side of ["bid", "ask"] as const) {
    for (const row of side === "bid" ? book.bids : book.asks) {
      if (!positive(row.price) || !positive(row.size)) continue;
      const usd = row.price * row.size;
      const pct = ((row.price - mid) / mid) * 100;
      if (usd >= floor && Math.abs(pct) <= rule.withinPct) out.push({ side, price: row.price, usd, pct });
    }
  }
  return out.sort((a, b) => b.usd - a.usd);
}

type Tracked = Readonly<{ side: "bid" | "ask"; price: number; usd: number; firstUsd: number; since: number; awayFrom: number | null }>;
export type BigTrack = ReadonlyMap<string, Tracked>;
export const NO_BIG_TRACK: BigTrack = new Map();

export type ShownBigOrder = BigOrder &
  Readonly<{
    /** Since when it has stood, ms. */
    since: number;
    /** How long the market's usual pace of trading would take to fill it, ms; null without a day of volume. */
    eatMs: number | null;
  }>;

/** How long the market's usual pace of trading takes to trade `usd`: the day's volume spread evenly over the day. */
export function eatMsOf(usd: number, dayVolumeUsd: number | null): number | null {
  return positive(usd) && positive(dayVolumeUsd) ? (usd / dayVolumeUsd) * DAY_MS : null;
}

/**
 * The big orders of a book as it comes, with their lives: the book now, the market's day of volume and the moment.
 * `track` is what the caller keeps between books; what is shown are the orders that have stood `showAfterMs`, `each` a
 * side, the largest first.
 */
export function trackBigOrders(track: BigTrack, book: BookSides, dayVolumeUsd: number | null, at: number, rule: BigOrderRule = BIG_ORDER): Readonly<{ track: BigTrack; shown: ShownBigOrder[] }> {
  const mid = midOf(book);
  const floor = bigOrderFloor(book, dayVolumeUsd, rule);
  const next = new Map<string, Tracked>();
  if (mid === null) {
    // A book with no middle says nothing of any order: they are all away from now.
    for (const [key, t] of track) if (at - (t.awayFrom ?? at) < rule.goneMs) next.set(key, { ...t, awayFrom: t.awayFrom ?? at });
    return { track: next, shown: [] };
  }
  const rows = new Map<string, number>();
  for (const side of ["bid", "ask"] as const) {
    for (const row of side === "bid" ? book.bids : book.asks) if (positive(row.price) && positive(row.size)) rows.set(`${side}:${row.price}`, row.price * row.size);
  }
  // Orders already followed: alive while their level holds the keeping share of the floor.
  for (const [key, t] of track) {
    const usd = rows.get(key);
    const within = (Math.abs(t.price - mid) / mid) * 100 <= rule.withinPct;
    if (usd !== undefined && usd >= floor * rule.keepShare && within) {
      const restart = Math.abs(usd - t.firstUsd) > t.firstUsd * rule.sizeBand;
      next.set(key, { ...t, usd, firstUsd: restart ? usd : t.firstUsd, since: restart ? at : t.since, awayFrom: null });
    } else if (at - (t.awayFrom ?? at) < rule.goneMs) {
      next.set(key, { ...t, awayFrom: t.awayFrom ?? at });
    }
  }
  // New ones.
  for (const found of bigOrdersOf(book, floor, rule)) {
    const key = `${found.side}:${found.price}`;
    if (!next.has(key)) next.set(key, { side: found.side, price: found.price, usd: found.usd, firstUsd: found.usd, since: at, awayFrom: null });
  }
  const shown: ShownBigOrder[] = [];
  for (const side of ["bid", "ask"] as const) {
    const live = [...next.values()].filter((t) => t.side === side && t.awayFrom === null && at - t.since >= rule.showAfterMs).sort((a, b) => b.usd - a.usd);
    for (const t of live.slice(0, rule.each)) shown.push({ side, price: t.price, usd: t.usd, pct: ((t.price - mid) / mid) * 100, since: t.since, eatMs: eatMsOf(t.usd, dayVolumeUsd) });
  }
  return { track: next, shown: shown.sort((a, b) => b.usd - a.usd) };
}

// ---------- All of it ----------

export type LevelsReading = Readonly<{
  /** Each frame's state: read, too few candles, or too thin a market. */
  frames: Readonly<Record<LevelFrame, FrameState | null>>;
  /** Every frame's levels joined, by price. */
  levels: readonly Level[];
  /** The best line of each kind across frames, before any is picked to show. */
  lines: readonly TrendLine[];
}>;

/**
 * A market's levels and lines from its candles of every frame (as Hyperliquid's `candleSnapshot` gives them, through
 * `candlesOf`), read at `now`. A frame not read is null in `frames` and adds nothing.
 */
export function levelsReading(candles: Readonly<Partial<Record<LevelFrame, readonly Bar[]>>>, now: number): LevelsReading {
  const frames: Record<LevelFrame, FrameState | null> = { "1h": null, "4h": null, "1d": null };
  const read: FrameLevels[] = [];
  const lines: TrendLine[] = [];
  for (const frame of LEVEL_FRAMES) {
    const bars = candles[frame];
    if (!bars) continue;
    const one = frameLevels(bars, frame, now);
    frames[frame] = one.state;
    read.push(one);
    lines.push(...frameLines(bars, frame, now));
  }
  return { frames, levels: joinLevels(read), lines };
}
