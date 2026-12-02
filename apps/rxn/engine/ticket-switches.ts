/**
 * The ticket's switches: take profit and stop loss as a price or as a percent from the entry, take profit in
 * several targets; the stop moved to breakeven once the profit reaches a threshold; DCA orders — N orders every X % against the entry, each the one before times a
 * multiplier, laid out as the ticket's Scale ladder lays its rungs (`dcaWeights` is the weight that ladder takes).
 *
 * What each switch places is an order the engine already knows: TP and SL ride with the order or stand on the position
 * in parts (`ladderOrders`), the breakeven stop is `breakevenPrice`, the trailing stop is Hyperliquid's own
 * (`trailingPercent`, at most `TRAILING_MAX_PCT`), the DCA orders are post-only limits of a Scale. Only the arithmetic of
 * the switches lives here: a percent to a price and back, the rungs and what they add up to. The amount — the person's own
 * money, the position it opens and its shares of the balance — is `ticket-money.ts`.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice } from "./market.ts";

export type SwitchSide = "long" | "short";
export type ExitKind = "tp" | "sl";

/** The quick shares of what a spot order may spend on rxn.gg/spot, in percent; the perp ticket's are `MONEY_SHARES` (`ticket-money.ts`). */
export const SHARE_STEPS = [5, 10, 25, 50, 100] as const;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Down to whole lots: a hair of the float's error does not cost a whole lot. */
function lotsOf(coins: number, szDecimals: number): number {
  return Math.floor(coins * 10 ** szDecimals + 1e-9);
}

/**
 * Whether an exit at `price` stands on its side of `entry`: a take profit above a long's entry (below a short's), a stop
 * below it (above a short's).
 */
export function onItsSide(side: SwitchSide, kind: ExitKind, entry: number, price: number): boolean {
  const above = price > entry;
  const up = (side === "long") === (kind === "tp");
  return price !== entry && above === up;
}

/**
 * An exit's price `percent` from the entry, on its side, as Hyperliquid writes a price; null for no entry, no percent,
 * or a move that would take the price to zero or below.
 */
export function exitPrice(side: SwitchSide, kind: ExitKind, entry: number | null, percent: number | null, szDecimals: number): number | null {
  if (!positive(entry) || !positive(percent)) return null;
  const up = (side === "long") === (kind === "tp");
  const raw = entry * (1 + ((up ? 1 : -1) * percent) / 100);
  if (!positive(raw)) return null;
  return Number(wirePrice(raw, szDecimals));
}

/** How far an exit's price stands from the entry, in percent, on its side; null for a price on the wrong side or none. */
export function exitPercent(side: SwitchSide, kind: ExitKind, entry: number | null, price: number | null): number | null {
  if (!positive(entry) || !positive(price) || !onItsSide(side, kind, entry, price)) return null;
  return (Math.abs(price - entry) / entry) * 100;
}

/** What closing `coins` at `price` makes (above zero) or loses (below) against `entry`, before fees. */
export function exitPnl(side: SwitchSide, entry: number | null, price: number | null, coins: number | null): number | null {
  if (!positive(entry) || !positive(price) || !positive(coins)) return null;
  return (side === "long" ? price - entry : entry - price) * coins;
}

/** At most this many take-profit targets: the engine's ladder of exits takes five rungs. */
export const TARGETS_MAX = 5;

/** The share of the position each target closes: equal parts adding up to one; the last takes what the others left. */
export function targetShares(count: number): readonly number[] {
  if (!Number.isInteger(count) || count < 1 || count > TARGETS_MAX) return [];
  const each = Math.floor((1 / count) * 10_000) / 10_000;
  const shares = Array.from({ length: count }, () => each);
  shares[count - 1] = Math.round((1 - each * (count - 1)) * 10_000) / 10_000;
  return shares;
}

export type TargetsProblem = "TP_SIDE" | "TP_ORDER";

/**
 * Several targets, nearest first: each on the take profit's side of the entry and further than the one before it — a
 * target that fires before the one listed ahead of it is a typo, said, not sent.
 */
export function targetsProblem(side: SwitchSide, entry: number | null, prices: readonly (number | null)[]): TargetsProblem | null {
  if (!positive(entry)) return null;
  let before = entry;
  for (const price of prices) {
    if (!positive(price) || !onItsSide(side, "tp", entry, price)) return "TP_SIDE";
    if (side === "long" ? price <= before : price >= before) return "TP_ORDER";
    before = price;
  }
  return null;
}

/** The price at which the profit reaches `percent` of the entry: where the stop moves to breakeven. */
export function breakevenTrigger(side: SwitchSide, entry: number | null, percent: number | null): number | null {
  if (!positive(entry) || !positive(percent)) return null;
  const raw = entry * (1 + ((side === "long" ? 1 : -1) * percent) / 100);
  return positive(raw) ? raw : null;
}

/** Whether the price now has reached the breakeven threshold of a position: the stop may move to its entry. */
export function breakevenDue(side: SwitchSide, entry: number | null, mark: number | null, percent: number | null): boolean {
  const trigger = breakevenTrigger(side, entry, percent);
  if (trigger === null || !positive(mark)) return false;
  return side === "long" ? mark >= trigger : mark <= trigger;
}

/** The DCA switch's bounds: two to ten orders, a step of at most 20 %, each order up to three times the one before. */
export const DCA = { minCount: 2, maxCount: 10, maxStep: 20, minMultiplier: 1, maxMultiplier: 3 } as const;

/**
 * The weight of each DCA order, nearest first: the multiplier to the power of its place (1, m, m², …) — so the first
 * order is the entry's size times the multiplier and each further one the one before times it again.
 */
export function dcaWeights(count: number, multiplier: number): readonly number[] {
  if (!Number.isInteger(count) || count < 1 || !positive(multiplier)) return [];
  return Array.from({ length: count }, (_, at) => multiplier ** at);
}

export type DcaInput = Readonly<{
  side: SwitchSide;
  /** The entry the orders step from: the middle of the book for a market order, the limit for a limit. */
  entry: number | null;
  /** The entry order's coins. */
  coins: number | null;
  count: number;
  /** Percent between orders, from the entry. */
  stepPct: number;
  multiplier: number;
  szDecimals: number;
}>;

export type DcaRung = Readonly<{ price: number; coins: number }>;

export type DcaProblem = "NO_AMOUNT" | "NO_PRICE" | "RANGE" | "BELOW_MINIMUM";

export type DcaLadder = Readonly<{
  problem: DcaProblem | null;
  rungs: readonly DcaRung[];
  /** The nearest order's price and the furthest: the Scale's two ends. */
  from: number | null;
  to: number | null;
  /** Coins the orders add, all filled. */
  added: number;
  /** Coins held with the entry, all filled. */
  total: number;
  /** The orders' value and the entry's, all filled. */
  totalUsd: number;
  /** The average price of the entry and every order, all filled. */
  average: number | null;
}>;

/**
 * The DCA orders of an entry: `count` post-only limits, the first `stepPct` against the entry (below a long, above a
 * short), each further one another step on; sized by `dcaWeights` from the entry's coins times the multiplier. The
 * rungs stand as the Scale lays them (`lib/trading/algo/scale.ts`): evenly from the nearest price to the furthest, whole
 * lots to each by its weight and the rest of the cut to the last — so what this shows is what the ladder sends.
 * Every order is at least Hyperliquid's $10.
 */
export function dcaLadder(input: DcaInput): DcaLadder {
  const none = (problem: DcaProblem): DcaLadder => ({ problem, rungs: [], from: null, to: null, added: 0, total: 0, totalUsd: 0, average: null });
  const { side, entry, coins, count, stepPct, multiplier, szDecimals } = input;
  if (!positive(coins)) return none("NO_AMOUNT");
  if (!positive(entry)) return none("NO_PRICE");
  if (!Number.isInteger(count) || count < DCA.minCount || count > DCA.maxCount) return none("RANGE");
  if (!positive(stepPct) || stepPct > DCA.maxStep) return none("RANGE");
  if (!(multiplier >= DCA.minMultiplier) || multiplier > DCA.maxMultiplier) return none("RANGE");
  const sign = side === "long" ? -1 : 1;
  const furthest = entry * (1 + (sign * stepPct * count) / 100);
  if (!positive(furthest)) return none("RANGE");
  const from = Number(wirePrice(entry * (1 + (sign * stepPct) / 100), szDecimals));
  const to = Number(wirePrice(furthest, szDecimals));
  const weights = dcaWeights(count, multiplier);
  const sum = weights.reduce((a, b) => a + b, 0);
  const lot = 10 ** szDecimals;
  /* The orders add the entry's size times the multiplier, then times it again, and on: m + m² + … + mⁿ entries. */
  const addedLots = lotsOf(coins * multiplier * sum, szDecimals);
  const parts = weights.map((w) => Math.floor((addedLots * w) / sum));
  parts[parts.length - 1]! += addedLots - parts.reduce((a, b) => a + b, 0);
  const rungs: DcaRung[] = [];
  for (let at = 0; at < count; at += 1) {
    const price = Number(wirePrice(from + ((to - from) * at) / (count - 1), szDecimals));
    const size = parts[at]! / lot;
    if (!(size > 0) || size * price < MIN_ORDER_USD - 1e-9) return none("BELOW_MINIMUM");
    rungs.push({ price, coins: size });
  }
  const added = addedLots / lot;
  const rungUsd = rungs.reduce((a, r) => a + r.coins * r.price, 0);
  const total = coins + added;
  const totalUsd = coins * entry + rungUsd;
  return { problem: null, rungs, from, to, added, total, totalUsd, average: totalUsd / total };
}

/**
 * A quick share of what a spot order may spend (rxn.gg/spot): a buy's dollars of the quote token free, to the cent; a
 * sale's coins of the token free, cut to its lot. Null where there is nothing to spend or the share is no share.
 */
export function spotShare(side: "buy" | "sell", balances: Readonly<{ base: number | null; quote: number | null }>, pct: number, szDecimals: number): Readonly<{ usd: number }> | Readonly<{ coins: number }> | null {
  if (!positive(pct) || pct > 100) return null;
  if (side === "buy") {
    if (!positive(balances.quote)) return null;
    const usd = Math.floor(((balances.quote * pct) / 100) * 100 + 1e-9) / 100;
    return usd > 0 ? { usd } : null;
  }
  if (!positive(balances.base)) return null;
  const lots = lotsOf((balances.base * pct) / 100, szDecimals);
  return lots > 0 ? { coins: lots / 10 ** szDecimals } : null;
}
