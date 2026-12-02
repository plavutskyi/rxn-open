/**
 * Maker or taker on practice's paper book: Hyperliquid's rule where a paper book knows only its last price.
 *
 * - **How the paper fills a limit.** The core's paper account fills a limit the price reaches after the order arrives
 *   (its latency on the way) at its own price, as a maker; one the last price already went past when it arrives, at the
 *   market there, as a taker. With practice's `through` a price that only stands at the limit fills nothing; with `touch`
 *   it does. `paperLimitTakes` says which a limit is now.
 * - **A post-only order never takes.** Hyperliquid refuses one that would. Practice's Chase rests only post-only orders,
 *   as the live chase does: one the paper would fill as a taker is refused instead, and the chase places it again at the
 *   next price, as the live chase does on Hyperliquid's refusal; one the paper would not rests there at once
 *   (`PracticeBook.takePostOnly`), and fills at its own price, at the maker's rate.
 * - **What a fill paid says how it met the book.** The paper charges the maker's rate on a limit that rested and the
 *   taker's on one that took: `paperFillTook` reads it back, so the journal's maker share and its fees are one fact.
 * - **A resting limit pays its own maker rate.** Live, RXN's fee is set on each order: a desk's post-only limit
 *   pays Hyperliquid's maker and no RXN fee, a ticket's limit pays RXN's 2 bps beside it. The core's paper account
 *   charges one maker rate on a bar, so `paperBarMaker` names the rate of the resting limits the bar can reach.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type PaperLimitFill = "through" | "touch";

const positive = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/**
 * Whether a limit at `price` would take on a paper book whose last price is `last`: a buy the price is already under, a
 * sell it is already over — or at it, with `touch`. False with no last price: there is nothing to take from.
 */
export function paperLimitTakes(side: "buy" | "sell", price: number, last: number | null, fill: PaperLimitFill = "through"): boolean {
  if (!positive(price) || !positive(last)) return false;
  if (fill === "touch") return side === "buy" ? last <= price : last >= price;
  return side === "buy" ? last < price : last > price;
}

/**
 * Whether a limit's paper fill took from the book, by the fee the paper charged on it: nearer the taker's rate than the
 * maker's on its value. False where the two rates are one (nothing to tell them by) or the fill says nothing.
 */
export function paperFillTook(args: Readonly<{ fee: number; notional: number; maker: number; taker: number }>): boolean {
  const { fee, notional, maker, taker } = args;
  if (!positive(notional) || !Number.isFinite(fee) || !Number.isFinite(maker) || !Number.isFinite(taker) || maker === taker) return false;
  return Math.abs(fee - notional * taker) < Math.abs(fee - notional * maker);
}

/** A resting limit of a paper book as a bar's maker rate weighs it: its side, its limit price, the maker rate it pays. */
export type PaperResting = Readonly<{ side: "buy" | "sell"; price: number; maker: number }>;

/**
 * The maker rate a paper bar charges. The core's paper account charges one maker rate on whatever rests and fills in a
 * bar, while each order pays its own live — so a bar is charged the rate of the resting limits it can reach: a buy the
 * price comes down to (from the price before the bar, `from`, through its low), a sell it comes up to — at the price too,
 * a wider net that never charges less.
 *
 * - None in reach: the book's own rate (`book`).
 * - All in reach at one rate: that rate — a desk's post-only limit pays Hyperliquid's maker alone, as live.
 * - At different rates in one bar: the dearest of them — Demo never charges an order less than it pays live.
 *
 * A rate that is no rate counts as the book's.
 */
export function paperBarMaker(resting: readonly PaperResting[], bar: Readonly<{ from: number | null; low: number; high: number }>, book: number): number {
  const low = positive(bar.from) ? Math.min(bar.from, bar.low) : bar.low;
  const high = positive(bar.from) ? Math.max(bar.from, bar.high) : bar.high;
  let rate: number | null = null;
  for (const order of resting) {
    if (!positive(order.price)) continue;
    const reached = order.side === "buy" ? low <= order.price : high >= order.price;
    if (!reached) continue;
    const own = Number.isFinite(order.maker) && order.maker >= 0 ? order.maker : book;
    rate = rate === null ? own : Math.max(rate, own);
  }
  return rate ?? book;
}
