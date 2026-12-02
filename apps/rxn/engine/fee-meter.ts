/**
 * The fee meter: what a span of an account's own fills says about how it traded — facts, never a verdict.
 * rxn.gg/portfolio shows them beside the results of the same span (`lib/portfolio/meter.ts`).
 *
 * - **Maker and taker**: the dollars traded by orders that rested in the book (maker) and by orders that took from it
 *   (taker), as Hyperliquid marks each fill (`crossed` — taker). A fill the record does not mark is in neither share,
 *   and the shares are of the marked dollars alone.
 * - **The Guard fired**: how many of RXN's Guard orders (`lib/trading/tools/guard.ts`, an id tagged «rxnguard») filled in
 *   the span. One order is one time, however many fills it took.
 * - **Trades a day**: trades closed in the span over the span's days.
 * - **Fees of the account's value**: every fee of the span over the account's average value in it, in percent.
 *
 * Nothing here rounds: the page cuts each figure toward its worse side, as the results card does.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const DAY_MS = 86_400_000;

/** A fill as the meter reads it: when, how much, and what the record says of it. */
export type MeterFill = Readonly<{
  time: number;
  price: number;
  /** Coins, above zero. */
  size: number;
  /** Took from the book (Hyperliquid's `crossed`); null or absent — the record does not say. */
  taker?: boolean | null;
  /** A fill of RXN's Guard. */
  guard?: boolean;
  /** The order it filled (Hyperliquid's `oid`). */
  order?: number | null;
}>;

export type MakerTaker = Readonly<{
  /** Dollars traded in the span: resting orders, orders that took, and fills the record does not mark. */
  maker: number;
  taker: number;
  unmarked: number;
  /** Shares of the marked dollars, 0 to 1; null when nothing marked was traded. */
  makerShare: number | null;
  takerShare: number | null;
}>;

const inSpan = (f: MeterFill, from: number, to: number) => f.time >= from && f.time <= to;

/** The dollars of a span's fills by who made the price: maker, taker, and the unmarked. */
export function makerTaker(fills: readonly MeterFill[], from: number, to: number): MakerTaker {
  let maker = 0;
  let taker = 0;
  let unmarked = 0;
  for (const f of fills) {
    if (!inSpan(f, from, to)) continue;
    const usd = Math.abs(f.price * f.size);
    if (f.taker === true) taker += usd;
    else if (f.taker === false) maker += usd;
    else unmarked += usd;
  }
  const marked = maker + taker;
  return { maker, taker, unmarked, makerShare: marked > 0 ? maker / marked : null, takerShare: marked > 0 ? taker / marked : null };
}

/** How many Guard orders filled in the span: each order once, by its id (by its moment where the record has none). */
export function guardFires(fills: readonly MeterFill[], from: number, to: number): number {
  const orders = new Set<string>();
  for (const f of fills) if (f.guard === true && inSpan(f, from, to)) orders.add(f.order !== null && f.order !== undefined && Number.isFinite(f.order) ? `o${f.order}` : `t${f.time}`);
  return orders.size;
}

/** A count over a span, a day: null for a span of no length. */
export function perDay(count: number, from: number, to: number): number | null {
  const days = (to - from) / DAY_MS;
  return days > 0 && Number.isFinite(count) ? count / days : null;
}

/** Fees as a percent of the account's average value over the same span: null without a value to be a share of. */
export function feesOfValue(fees: number, average: number | null): number | null {
  return average !== null && average > 0 && Number.isFinite(fees) ? (fees / average) * 100 : null;
}
