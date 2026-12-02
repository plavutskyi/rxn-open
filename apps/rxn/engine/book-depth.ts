/**
 * A deeper order book from what Hyperliquid gives to anyone: at most twenty levels a side of each book a
 * socket asks for, at the market's own tick or grouped coarser by significant figures (`nSigFigs` 5 … 2, at 5 a
 * `mantissa` of 2 or 5). The market's own book shows twenty ticks a side; the same twenty levels of a coarser grouping
 * reach far further. So a book that shows more than its own twenty levels asks for one coarser book beside its own and
 * lays the coarser levels past where its own book ends — every level the venue gives, none invented, none counted twice.
 * Past that, the whole book is a node's of its own.
 *
 * - **Which grouping** (`deepGrouping`): the finest coarser than the tick whose twenty levels reach as far from the price
 *   as the book asks to see (`reach`); none where the market's own twenty ticks already reach. One per market however
 *   many windows show it: nothing more is asked than one book.
 * - **Which message** (`isDeepMessage`): a book message does not say its grouping. A grouped book has every price on its
 *   step and its bids rounded down and asks up, so its spread is never under the step; the market's own book of a
 *   market deep enough to be grouped has neither.
 * - **Laid past the own book** (`deepBook`): a side of the own book shorter than twenty levels is the whole side —
 *   nothing lies past it. On a full side, a coarse level wholly past the own book's last level is laid as it is; the one
 *   that holds that last level keeps only what the own book has not counted (bids: the step at or above its price; asks:
 *   at or below), at its own price, so the venue's rounding stays: a bid down, an ask up.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { tickAt, type ProKind } from "./tick.ts";

/** How many levels a side Hyperliquid's book gives — at any grouping. */
export const BOOK_DEPTH = 20;

/** The groupings coarser than the market's own, finest first: five significant figures (×1, ×2, ×5), four, three, two. */
export const DEEP_GROUPINGS = ["5", "5x2", "5x5", "4", "3", "2"] as const;
export type DeepGrouping = (typeof DEEP_GROUPINGS)[number];

export const isDeepGrouping = (value: unknown): value is DeepGrouping => typeof value === "string" && (DEEP_GROUPINGS as readonly string[]).includes(value);

export type Level = Readonly<{ price: number; size: number }>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const clean = (value: number): number => Number(value.toPrecision(12));

/** A grouping as the socket asks for it. */
export function deepWire(grouping: DeepGrouping): Readonly<{ nSigFigs: number; mantissa: number | null }> {
  if (grouping === "5x2") return { nSigFigs: 5, mantissa: 2 };
  if (grouping === "5x5") return { nSigFigs: 5, mantissa: 5 };
  return { nSigFigs: Number(grouping), mantissa: null };
}

/** The step between a grouping's levels at a price: its significant figures, never finer than the market's tick. */
export function deepStep(price: number, grouping: DeepGrouping, kind: ProKind, szDecimals: number): number {
  if (!positive(price)) return 0;
  const tick = tickAt(price, kind, szDecimals);
  const { nSigFigs, mantissa } = deepWire(grouping);
  const figures = clean(10 ** (Math.floor(Math.log10(price) + 1e-12) - nSigFigs + 1) * (mantissa ?? 1));
  return Math.max(tick, figures);
}

/**
 * The grouping a book asks for beside its own to see `reach` (a distance in price) from the price on either side: the
 * finest coarser than the tick whose twenty levels reach that far; the coarsest there is when none does; null when the
 * market's own twenty ticks already reach, or no grouping is coarser than its tick.
 */
export function deepGrouping(input: Readonly<{ price: number; reach: number; kind: ProKind; szDecimals: number }>): DeepGrouping | null {
  const { price, reach, kind, szDecimals } = input;
  if (!positive(price) || !positive(reach) || !Number.isInteger(szDecimals) || szDecimals < 0) return null;
  const tick = tickAt(price, kind, szDecimals);
  if (tick * BOOK_DEPTH >= reach) return null;
  let coarsest: DeepGrouping | null = null;
  for (const grouping of DEEP_GROUPINGS) {
    const step = deepStep(price, grouping, kind, szDecimals);
    if (!(step > tick * (1 + 1e-9))) continue;
    if (coarsest !== null && step <= deepStep(price, coarsest, kind, szDecimals) * (1 + 1e-9)) continue;
    coarsest = grouping;
    if (step * BOOK_DEPTH >= reach) return grouping;
  }
  return coarsest;
}

/**
 * The grouping a ladder of rows asks for beside the market's own book. Rows of several ticks take the venue's own
 * grouping of that very step where it has one — every row then a level the venue gives, twenty a side, none laid over
 * several rows. Without one, the coarsest grouping that fits a whole number of times in a row, when its twenty levels
 * reach as far as the rows shown; with neither — rows of one tick among them — the finest that reaches
 * (`deepGrouping`): its levels then stand over a few rows each.
 */
export function rowGrouping(input: Readonly<{ price: number; rowStep: number; reach: number; kind: ProKind; szDecimals: number }>): DeepGrouping | null {
  const { price, rowStep, reach, kind, szDecimals } = input;
  if (!positive(price) || !positive(rowStep) || !positive(reach) || !Number.isInteger(szDecimals) || szDecimals < 0) return null;
  const tick = tickAt(price, kind, szDecimals);
  if (rowStep > tick * (1 + 1e-9)) {
    let fits: { grouping: DeepGrouping; step: number } | null = null;
    for (const grouping of DEEP_GROUPINGS) {
      const step = deepStep(price, grouping, kind, szDecimals);
      if (!(step > tick * (1 + 1e-9)) || step > rowStep * (1 + 1e-9)) continue;
      const times = rowStep / step;
      if (Math.abs(times - Math.round(times)) > 1e-6) continue;
      if (!fits || step > fits.step * (1 + 1e-9)) fits = { grouping, step };
    }
    if (fits && (Math.abs(fits.step - rowStep) <= rowStep * 1e-9 || fits.step * BOOK_DEPTH >= reach)) return fits.grouping;
  }
  return deepGrouping({ price, reach, kind, szDecimals });
}

/** Whether a price lies on a step. */
function onStep(price: number, step: number): boolean {
  if (!positive(step)) return false;
  const units = price / step;
  return Math.abs(units - Math.round(units)) < 1e-6;
}

/**
 * Whether a book message is a grouping's: every price on the grouping's step at that price, and the spread — the best
 * ask less the best bid — no less than the step there (a grouped book rounds its bids down and asks up). A message with
 * an empty side is judged by its prices alone.
 */
export function isDeepMessage(book: Readonly<{ bids: readonly Level[]; asks: readonly Level[] }>, grouping: DeepGrouping, kind: ProKind, szDecimals: number): boolean {
  const levels = [...book.bids, ...book.asks];
  if (!levels.length) return false;
  for (const level of levels) if (!onStep(level.price, deepStep(level.price, grouping, kind, szDecimals))) return false;
  const bid = book.bids[0]?.price;
  const ask = book.asks[0]?.price;
  if (positive(bid) && positive(ask)) {
    const step = deepStep((bid + ask) / 2, grouping, kind, szDecimals);
    if (ask - bid < step * (1 - 1e-9)) return false;
  }
  return true;
}

/**
 * The coarser tail grouping past a primary deep grouping whose twenty levels end short of `reach`: the finest grouping
 * coarser than `primary` whose twenty levels cover `reach`, or the coarsest available when none does; null when
 * `primary` already covers `reach` or no coarser grouping exists. Works for BOTH 1-tick rows and multi-tick rows so
 * visible ladder rows never drop into empty voids.
 */
export function tailGrouping(input: Readonly<{ price: number; primary: DeepGrouping; reach: number; kind: ProKind; szDecimals: number }>): DeepGrouping | null {
  const { price, primary, reach, kind, szDecimals } = input;
  if (!positive(price) || !positive(reach) || !Number.isInteger(szDecimals) || szDecimals < 0) return null;
  const primaryStep = deepStep(price, primary, kind, szDecimals);
  if (!(primaryStep > 0) || primaryStep * BOOK_DEPTH >= reach) return null;
  let coarsest: DeepGrouping | null = null;
  for (const grouping of DEEP_GROUPINGS) {
    const step = deepStep(price, grouping, kind, szDecimals);
    if (!(step > primaryStep * (1 + 1e-9))) continue;
    if (coarsest !== null && step <= deepStep(price, coarsest, kind, szDecimals) * (1 + 1e-9)) continue;
    coarsest = grouping;
    if (step * BOOK_DEPTH >= reach) return grouping;
  }
  return coarsest;
}

/** Whether a side of the market's own book reaches the venue's twenty levels: past it the book goes on. */
export const fullSide = (levels: readonly Level[]): boolean => levels.length >= BOOK_DEPTH;

/**
 * One side of the coarse book laid past the own book's: the coarse levels wholly past its last level as they are, and
 * the one holding that last level with only what the own book has not counted. Best first, as a book side is.
 *
 * When `cut` is true, the venue's raw `l2Book` had all 20 levels before a newer `bbo` trimmed crossed top levels off
 * `own` — so `own.length` may temporarily be < 20 on a fast move while deep liquidity still rests beneath it.
 */
export function deepSide(own: readonly Level[], deep: readonly Level[], side: "bid" | "ask", grouping: DeepGrouping, kind: ProKind, szDecimals: number, cut = false): Level[] {
  if ((!cut && !fullSide(own)) || !deep.length) return [];
  const prices = own.map((l) => l.price).filter(positive);
  if (!prices.length) {
    if (!cut) return [];
    return deep.filter((l) => positive(l.price) && positive(l.size)).sort((a, b) => (side === "bid" ? b.price - a.price : a.price - b.price));
  }
  const edge = side === "bid" ? Math.min(...prices) : Math.max(...prices);
  const out: Level[] = [];
  for (const level of deep) {
    if (!positive(level.price) || !positive(level.size)) continue;
    const step = deepStep(level.price, grouping, kind, szDecimals);
    /* A bid level holds [price, price + step), an ask level (price − step, price]. */
    const low = side === "bid" ? level.price : level.price - step;
    const high = side === "bid" ? level.price + step : level.price;
    const past = side === "bid" ? high <= edge * (1 + 1e-12) : low >= edge * (1 - 1e-12);
    if (past) {
      out.push({ price: level.price, size: level.size });
      continue;
    }
    /* Holds the own book's last level: only what lies past it — the own book counted everything from its best to its edge. */
    const holdsEdge = side === "bid" ? level.price < edge && high > edge : level.price > edge && low < edge;
    if (!holdsEdge) continue;
    let counted = 0;
    for (const l of own) if (positive(l.size) && (side === "bid" ? l.price >= low && l.price < high : l.price > low && l.price <= high)) counted += l.size;
    const left = level.size - counted;
    if (left > level.size * 1e-9 && left > 0) out.push({ price: level.price, size: left });
  }
  return out.sort((a, b) => (side === "bid" ? b.price - a.price : a.price - b.price));
}

/** The coarse book laid past the own book on both sides: what a deeper ladder adds. */
export function deepBook(
  own: Readonly<{ bids: readonly Level[]; asks: readonly Level[] }>,
  deep: Readonly<{ bids: readonly Level[]; asks: readonly Level[] }>,
  grouping: DeepGrouping,
  kind: ProKind,
  szDecimals: number,
  cut?: Readonly<{ bids?: boolean; asks?: boolean }>,
): Readonly<{ bids: Level[]; asks: Level[] }> {
  return {
    bids: deepSide(own.bids, deep.bids, "bid", grouping, kind, szDecimals, cut?.bids === true),
    asks: deepSide(own.asks, deep.asks, "ask", grouping, kind, szDecimals, cut?.asks === true),
  };
}
