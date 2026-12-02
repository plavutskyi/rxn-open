/**
 * A spot limit against the book: whether its price would fill at once, and the price a ticket opens a limit at so that
 * it never does — on Hyperliquid's spot grid (`spot-order.ts`), in the side's favour.
 *
 * A limit is an order that waits. A buy at or over the best ask, or a sale at or under the best bid, is no wait: it
 * fills on the spot as a taker, at the book's prices. The ticket may still send one the person typed — it says so
 * first (`spotLimitCrosses`) — but whatever the ticket fills in itself (the middle when Limit is picked, a level picked
 * in the book, the «Mid» button) is a price that rests (`spotRestingPrice`): a buy at most one step under the best ask,
 * a sale at least one step over the best bid. A limit that does go through the book is walked as the venue fills it
 * (`spotLimitThrough`): every level within its price, best first, each at its own price — how many it takes, how deep,
 * the true average, and what is left to rest at the limit.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { spotDecimals, spotPrice, spotPriceOn, type SpotBook, type SpotSide } from "./spot-order.ts";

/** The best prices of a book now; null — that side is empty or not known. */
export type SpotTop = Readonly<{ bid: number | null; ask: number | null }>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Nearly the same price: a float's last bits never decide which side of the book an order is on. */
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 1e-12;

/** Whether a limit at this price would fill at once: a buy at or over the best ask, a sale at or under the best bid. */
export function spotLimitCrosses(side: SpotSide, price: number, top: SpotTop): boolean {
  if (!positive(price)) return false;
  if (side === "buy") return positive(top.ask) && (price > top.ask || near(price, top.ask));
  return positive(top.bid) && (price < top.bid || near(price, top.bid));
}

/** The grid's price one step under this one (the step of the level just under it: under 1 it is 0.99999, not 0.9999). */
export function spotStepUnder(price: number, szDecimals: number): number {
  if (!positive(price)) return 0;
  const decimals = spotDecimals(price * (1 - 1e-9), szDecimals);
  const factor = 10 ** decimals;
  return (Math.ceil(price * factor - 1e-6) - 1) / factor;
}

/** The grid's price one step over this one. */
export function spotStepOver(price: number, szDecimals: number): number {
  if (!positive(price)) return 0;
  const decimals = spotDecimals(price, szDecimals);
  const factor = 10 ** decimals;
  return (Math.floor(price * factor + 1e-6) + 1) / factor;
}

/**
 * The price a ticket opens a limit at, as the wire takes it: on the grid in the side's favour — a buy cut down, a sale
 * up — and never one that would fill at once. Null when there is no price, or no price under the best ask is left.
 */
export function spotRestingPrice(price: number, side: SpotSide, top: SpotTop, szDecimals: number): string | null {
  if (!positive(price)) return null;
  const buying = side === "buy";
  let on = spotPriceOn(price, szDecimals, buying ? "down" : "up");
  if (spotLimitCrosses(side, on, top)) on = buying ? spotStepUnder(top.ask as number, szDecimals) : spotStepOver(top.bid as number, szDecimals);
  if (!(on > 0)) return null;
  return spotPrice(on, szDecimals, buying ? "down" : "up");
}

/** What a limit through the book fills at once, and what of it rests (`spotLimitThrough`). */
export type SpotThrough = Readonly<{
  /** The coins that fill at once, against the other side's levels within the limit. */
  coins: number;
  /** What they cost (a buy) or bring (a sale) in the quote, before fees: each level at its own price. */
  cost: number;
  /** `cost` over `coins`: the true average of what fills at once. */
  average: number;
  /** How many of the book's levels it takes, whole or in part. */
  levels: number;
  /** The deepest price it reaches: never past the limit. */
  deepest: number;
  /** The coins left over, resting in the book at the limit; 0 when the book within the limit holds it all. */
  rests: number;
}>;

/**
 * A limit of `size` coins at `price` through the book, walked as the venue fills it: the other side's levels at or
 * within its price, best first, each at its own price, until the size is filled or the levels within the limit run out
 * — the rest waits at the limit. Null when it fills nothing at once (it does not cross, or there is no book).
 */
export function spotLimitThrough(side: SpotSide, price: number, size: number, book: SpotBook | null | undefined): SpotThrough | null {
  if (!positive(price) || !positive(size) || !book) return null;
  const buying = side === "buy";
  const within = (buying ? book.asks : book.bids)
    .filter((l) => positive(l.price) && positive(l.size) && (buying ? l.price < price || near(l.price, price) : l.price > price || near(l.price, price)))
    .slice()
    .sort((a, b) => (buying ? a.price - b.price : b.price - a.price));
  let coins = 0;
  let cost = 0;
  let levels = 0;
  let deepest = 0;
  for (const level of within) {
    const left = size - coins;
    if (!(left > size * 1e-12)) break;
    const take = Math.min(level.size, left);
    coins += take;
    cost += take * level.price;
    levels += 1;
    deepest = level.price;
  }
  if (!(coins > 0)) return null;
  const rests = size - coins > size * 1e-9 ? size - coins : 0;
  return { coins, cost, average: cost / coins, levels, deepest, rests };
}
