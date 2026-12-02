/**
 * What a stop costs if it is hit, for the newcomer's plan in Demo: the plan's own loss per coin
 * (`plan.ts` `lossPerCoin` — the move to the stop, both taker fees and the slippage each way), for the position held,
 * in dollars, and for any size as a share of the trade's value at entry. The same figure the plan's sizing uses: one
 * rule, never a second reading of it.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { lossPerCoin } from "./plan.ts";

export type StopCost = Readonly<{
  /** The loss for the size held, in dollars; null — no size given. */
  usd: number | null;
  /** The loss as a share of the trade's value at entry (0.023 — 2.3 %), the same for any size. */
  share: number;
}>;

const positive = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x) && x > 0;

/** The cost of a stop hit, from the entry; null — no entry price or no stop to read. Size is in coins, either sign. */
export function stopCost(entry: number | null, stop: number | null, takerRate: number, size: number | null = null): StopCost | null {
  if (!positive(entry) || !positive(stop) || !(takerRate >= 0)) return null;
  const perCoin = lossPerCoin(entry, stop, takerRate);
  const coins = size === null ? null : Math.abs(size);
  return { usd: positive(coins) ? coins * perCoin : null, share: perCoin / entry };
}
