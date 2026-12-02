/**
 * A grid's position on isolated margin, at any leverage up to its market's own — where it is liquidated as the
 * price runs through its range, after how many of its orders, and whether that comes before the grid's own stop line (a
 * step past the range). A grid has no ceiling of its own on leverage: what the person picks is what it runs at, and this
 * is what that picks with it.
 *
 * - **The way through the range.** A long grid's buys fill from its highest line down as the price falls through the
 *   range, a short grid's sells from its lowest line up: that is the way its position grows the most. Isolated, each
 *   order puts up its own margin (its value at its line over the leverage); the position is liquidated where what it holds
 *   — that margin and the price's move against its average entry — falls to the maintenance margin
 *   (`isolatedLiquidationPrice`: half the initial margin at the market's own maximum).
 * - **Step by step**, not as one whole: after each fill the position's liquidation price is counted again, and if the
 *   price reaches it before the next line — or, after the last, before the stop line — the position is liquidated there,
 *   with only the orders filled so far. A part is liquidated sooner and nearer the price than the whole position would be,
 *   and from a high line a grid may be liquidated after its first two orders, above the price it started at.
 * - **Liquidated first** — before the stop line: the stop never closes anything. What it can lose then is not the way to
 *   the stop but what it put up for the orders filled by then: their margin, the fees they paid to open in and the funding
 *   of its horizon. Isolated, so never more than that.
 * - **Not liquidated first**: every order fills by the stop line, and the whole position's liquidation lies past it.
 * - **Every way, not one** (`gridWorst`). Where the price turns before it runs against the grid decides which orders it
 *   holds: a short grid's sells fill from the first line over the price — or, the price having dipped first, from any
 *   lower line — up; a long grid's buys from the first line under the price, or from any higher one, down. Each such way
 *   is walked as above, at most as many orders as the grid holds at once, and the worst of the grid is the way that
 *   loses the most: a short grid's way from its bottom line is liquidated soonest and loses the least, the way up from
 *   the price holds its dearest sells and loses the most.
 * - **Down at the liquidation**: what the position holds then is the maintenance margin at that price (`maintenanceAt`),
 *   so it is down its margin less that, with the fees it paid to open in — where a loss limit has to stand to come
 *   before the liquidation.
 *
 * Pure: the market's rules only. Relative imports only: `node --test` imports this module directly, and practice reaches
 * it through the grid's own arithmetic (`lib/trading/algo/grid.ts`).
 */

import { isolatedLiquidationPrice } from "./market.ts";

/** An entry the grid may hold: its line and its size in coins. */
export type HeldEntry = Readonly<{ price: number; size: number }>;

export type IsolatedHold = Readonly<{
  side: "long" | "short";
  /** Its entries, in any order: they are taken the way the price runs through the range — a long's highest first. */
  entries: readonly HeldEntry[];
  /** The grid's stop line: a long's under its range, a short's over it. */
  stopLine: number;
  /** The leverage the grid runs at, isolated; under 1 — counted as 1. */
  leverage: number;
  /** The market's own maximum: what its maintenance margin is counted from. */
  maxLeverage: number;
  /** One opening fill's fee, as a fraction. */
  entryRate: number;
  /** The funding its horizon may cost, in dollars; none — nothing. */
  fundingUsd?: number;
}>;

/** The position after one more of its orders filled, on the way through the range. */
export type PathStep = Readonly<{
  /** Orders filled so far. */
  orders: number;
  /** Coins held, and their average entry. */
  size: number;
  entry: number;
  /** What those orders put up, dollars. */
  margin: number;
  /** Where that position is liquidated; null — never. */
  liquidation: number | null;
  /** The price the way goes on to next: the next order's line, or the stop line after the last. */
  next: number;
}>;

export type IsolatedEnd = Readonly<{
  /** Where the position is liquidated on the way, the first time — or, not before the stop, the whole position's; null — never. */
  liquidation: number | null;
  /** How many orders filled by then: liquidated first — those before it; else every one. */
  orders: number;
  /** The liquidation comes before the stop line: the stop never fires. */
  first: boolean;
  /** What the orders filled by then put up, dollars. */
  margin: number;
  /** The fees those orders paid to open in, dollars. */
  entryFees: number;
  /** All it can lose when liquidated: that margin, those fees and the funding. */
  lost: number;
  /**
   * Liquidated first: the maintenance margin the position needs at its liquidation price — what it still holds there.
   * Null when it is not liquidated before the stop.
   */
  maintenance: number | null;
  /** Liquidated first: what it is down the moment it is liquidated — its margin less that maintenance, and the fees to open in. Null — not first. */
  down: number | null;
  /** What the whole position puts up, every order filled: what its orders need free. */
  wholeMargin: number;
  /** Each step of the way, one an order, up to the end. */
  path: readonly PathStep[];
}>;

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/**
 * The maintenance margin a position needs at a price: half its initial margin at the market's own maximum, on what it is
 * worth there — the requirement `isolatedLiquidationPrice` meets at the liquidation.
 */
export function maintenanceAt(size: number, price: number, maxLeverage: number): number {
  return (Math.abs(size) * price) / (2 * Math.max(1, positive(maxLeverage) ? maxLeverage : 1));
}

/** The order its entries fill in as the price runs through the range: a long's highest line first, a short's lowest. */
export function pathOrder(side: "long" | "short", entries: readonly HeldEntry[]): readonly HeldEntry[] {
  const held = entries.filter((e) => positive(e.price) && positive(e.size));
  return [...held].sort((a, b) => (side === "long" ? b.price - a.price : a.price - b.price));
}

/**
 * The position of a grid on its way through the range, isolated: where it is liquidated the first time, after how many
 * orders, whether before its stop, and what that loses.
 */
export function isolatedEnd(input: IsolatedHold): IsolatedEnd {
  const entries = pathOrder(input.side, input.entries);
  const funding = Math.max(0, input.fundingUsd ?? 0);
  const rate = Math.max(0, input.entryRate || 0);
  const leverage = Math.max(1, positive(input.leverage) ? input.leverage : 1);
  const maxLeverage = Math.max(1, positive(input.maxLeverage) ? input.maxLeverage : 1);
  const long = input.side === "long";
  const wholeMargin = entries.reduce((sum, e) => sum + e.price * e.size, 0) / leverage;
  const path: PathStep[] = [];
  let coins = 0;
  let notional = 0;
  for (let at = 0; at < entries.length; at += 1) {
    coins += entries[at]!.size;
    notional += entries[at]!.price * entries[at]!.size;
    const margin = notional / leverage;
    const liquidation = isolatedLiquidationPrice({ side: input.side, entry: notional / coins, size: coins, margin, maxLeverage });
    const next = at + 1 < entries.length ? entries[at + 1]!.price : input.stopLine;
    path.push({ orders: at + 1, size: coins, entry: notional / coins, margin, liquidation, next });
    /* The price reaches the liquidation before the next line — or before the stop line, after the last order. */
    const reached = liquidation !== null && positive(next) && (long ? liquidation >= next : liquidation <= next);
    if (reached) {
      /* What it holds there is the maintenance margin at that price: the rest of its margin is what it is down. */
      const maintenance = maintenanceAt(coins, liquidation, maxLeverage);
      return { liquidation, orders: at + 1, first: true, margin, entryFees: notional * rate, lost: margin + notional * rate + funding, maintenance, down: Math.max(0, margin - maintenance) + notional * rate, wholeMargin, path };
    }
  }
  if (path.length === 0) return { liquidation: null, orders: 0, first: false, margin: 0, entryFees: 0, lost: funding, maintenance: null, down: null, wholeMargin: 0, path };
  const last = path[path.length - 1]!;
  return { liquidation: last.liquidation, orders: last.orders, first: false, margin: last.margin, entryFees: notional * rate, lost: last.margin + notional * rate + funding, maintenance: null, down: null, wholeMargin, path };
}

/**
 * The worst of a grid on its way through the range, honest at its leverage: liquidated first — all the orders filled by
 * then put up (`isolatedEnd`, `lost`); otherwise the worst counted to its stop (`stopWorst`, the caller's: the way there,
 * the fees, a gap, the funding).
 */
export function isolatedWorst(stopWorst: number, end: IsolatedEnd): number {
  return end.first ? end.lost : stopWorst;
}

/** A grid as its ways through the range are counted: its lines, its orders, where the price is now, its stop and leverage. */
export type GridLayout = Readonly<{
  side: "long" | "short";
  /** Its lines, lowest first: a long grid buys at every one but the highest, a short grid sells at every one but the lowest. */
  lines: readonly number[];
  /** Coins every order is. */
  size: number;
  /** Orders it holds filled at once, at most — its cap in orders; under one — one. */
  held: number;
  /**
   * The price now. A way starts at the first order the price meets from here — or further out, where the price went the
   * other way first and turned: a long grid's at any buy line from the first one under the price up, a short grid's at
   * any sell line from the first one over the price down. Null — at any order.
   */
  price: number | null;
  /** The grid's stop line: a long's under its range, a short's over it. */
  stopLine: number;
  leverage: number;
  maxLeverage: number;
  /** One opening fill's fee, as a fraction. */
  entryRate: number;
  /** The funding its horizon may cost, as a share of what a way's orders are worth; none — nothing. */
  fundingShare?: number;
}>;

/** One way the price can run through the range against the grid. */
export type GridWay = Readonly<{
  /** The line its first order fills at: where the price turned and ran against the grid. */
  from: number;
  /** Its orders as they fill, one after another, from that line through the range: as many as the grid holds at most. */
  entries: readonly HeldEntry[];
  /** What those orders are worth at their lines, dollars. */
  notional: number;
  /** The way walked (`isolatedEnd`): where it is liquidated, after how many orders, before the stop or not. */
  end: IsolatedEnd;
  /**
   * Every one of its orders held to the stop line: the caller's own count when it has one — else the way there, the fees
   * to open in and the funding, before the fee to close.
   */
  toStop: number;
  /** What it can lose: liquidated first — all its orders put up by then (`end.lost`); else `toStop`. */
  loss: number;
}>;

export type GridWorst = Readonly<{
  /** Every way the price can run through the range from where it is, the nearest the price first. */
  ways: readonly GridWay[];
  /** The way that loses the most; null — none (no order). */
  worst: GridWay | null;
  /** Of the ways liquidated before the stop, the one that loses the most; null — none is. */
  liquidated: GridWay | null;
  /** Of those, the one liquidated the least down (`end.down`): where a loss limit must stand to come first; null — none. */
  soonest: GridWay | null;
}>;

/** The lines a grid opens at, lowest first: a long grid's buys, a short grid's sells. */
function opensOf(side: "long" | "short", lines: readonly number[]): readonly number[] {
  return side === "long" ? lines.slice(0, -1) : lines.slice(1);
}

/**
 * Where a way can start — indexes into the lines a grid opens at (`opensOf`), the nearest the price first. A long grid:
 * the highest buy at or under the price, then every buy over it (the price rose first, then fell). A short grid: the
 * lowest sell at or over the price, then every sell under it. No price, or none of its lines on that side of it: any line.
 */
function startsOf(side: "long" | "short", opens: readonly number[], price: number | null): readonly number[] {
  const count = opens.length;
  const out: number[] = [];
  if (side === "long") {
    let first = 0;
    if (positive(price)) for (let i = 0; i < count; i += 1) if (opens[i]! <= price) first = i;
    for (let i = first; i < count; i += 1) out.push(i);
    return out;
  }
  let first = count - 1;
  if (positive(price)) for (let i = count - 1; i >= 0; i -= 1) if (opens[i]! >= price) first = i;
  for (let i = first; i >= 0; i -= 1) out.push(i);
  return out;
}

/** Two losses the same to a billionth of a dollar: the nearer way keeps its place. */
const MORE = 1e-9;

/**
 * Every way the price can run through a grid's range from where it is, each walked as `isolatedEnd` walks one, and the
 * worst of them: the most a grid can lose at its leverage is the largest of those, not the loss of the way its position
 * grows the most. `toStop` — the caller's own count of a way held to the stop line (the fee to close, a gap, its
 * funding); null from it — that way cannot be counted, and its loss is no figure.
 */
export function gridWorst(layout: GridLayout, toStop?: (entries: readonly HeldEntry[]) => number | null): GridWorst {
  const ways: GridWay[] = [];
  if (!positive(layout.size)) return { ways, worst: null, liquidated: null, soonest: null };
  const long = layout.side === "long";
  const opens = opensOf(layout.side, layout.lines);
  const held = Math.max(1, positive(layout.held) ? Math.floor(layout.held) : 1);
  const rate = Math.max(0, layout.entryRate || 0);
  const share = Math.max(0, layout.fundingShare ?? 0);
  for (const at of startsOf(layout.side, opens, layout.price)) {
    const entries: HeldEntry[] = [];
    for (let k = 0; k < held; k += 1) {
      const i = long ? at - k : at + k;
      if (i < 0 || i >= opens.length) break;
      entries.push({ price: opens[i]!, size: layout.size });
    }
    const notional = entries.reduce((sum, e) => sum + e.price * e.size, 0);
    const fundingUsd = share * notional;
    const end = isolatedEnd({ side: layout.side, entries, stopLine: layout.stopLine, leverage: layout.leverage, maxLeverage: layout.maxLeverage, entryRate: rate, fundingUsd });
    const own = toStop ? toStop(entries) : entries.reduce((sum, e) => sum + Math.abs(e.price - layout.stopLine) * e.size + e.price * e.size * rate, 0) + fundingUsd;
    const counted = own !== null && Number.isFinite(own) ? own : Number.POSITIVE_INFINITY;
    ways.push({ from: opens[at]!, entries, notional, end, toStop: counted, loss: end.first ? end.lost : counted });
  }
  let worst: GridWay | null = null;
  let liquidated: GridWay | null = null;
  let soonest: GridWay | null = null;
  for (const way of ways) {
    if (!worst || way.loss > worst.loss + MORE) worst = way;
    if (!way.end.first) continue;
    if (!liquidated || way.loss > liquidated.loss + MORE) liquidated = way;
    if (!soonest || (way.end.down ?? 0) < (soonest.end.down ?? 0) - MORE) soonest = way;
  }
  return { ways, worst, liquidated, soonest };
}
