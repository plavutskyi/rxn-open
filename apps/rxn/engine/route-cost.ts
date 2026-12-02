/**
 * What a route costs the person who takes it: what goes in and what comes out, both in dollars as the router
 * priced them, and the difference — in dollars and as a percent of what goes in. Everything taken on the way is in that
 * one difference: the router's fee, the gas on both chains, RXN's own fee, the loss on the price.
 *
 * - **Unpriced is unpriced.** A side the router did not price, or an input priced at nothing, gives no cost (null) —
 *   never a zero a person could read as «free».
 * - **A gain costs nothing.** More out than in is a loss of 0, as the page writes it; it is never a negative cost.
 * - **The limit is the caller's.** `costOver` only compares: the bridge holds the routes of one chain to that chain's
 *   own limit (`lib/bridge/elysium.ts` `ELYSIUM_MAX_LOSS_PCT`).
 *
 * This is the quote's own cost — what the router says arrives. The slippage floor under it is held apart
 * (`lib/bridge/check.ts` `MIN_FILL`) and shown on its own line.
 *
 * Pure, no imports: `node --test` imports this module directly.
 */

export type RouteCost = Readonly<{
  /** What goes in, in dollars. */
  payUsd: number;
  /** What comes out, in dollars. */
  getUsd: number;
  /** What is lost on the way: `payUsd − getUsd`, never below 0. */
  lossUsd: number;
  /** The same as a percent of what goes in: 5.6 is 5.6 %. */
  lossPct: number;
}>;

const dollars = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The cost of a route from its two dollar amounts, or null when either is not priced (the input must be above 0). */
export function routeCost(payUsd: number | null | undefined, getUsd: number | null | undefined): RouteCost | null {
  const pay = dollars(payUsd);
  const get = dollars(getUsd);
  if (pay === null || get === null || pay <= 0 || get < 0) return null;
  const lossUsd = Math.max(0, pay - get);
  /* Times a hundred first: 25 lost of 250 is 10 %, not a hair over it. */
  return { payUsd: pay, getUsd: get, lossUsd, lossPct: (lossUsd * 100) / pay };
}

/** Whether the route loses more than `limitPct` percent of what goes in. Exactly the limit is still within it. */
export const costOver = (cost: RouteCost, limitPct: number): boolean => cost.lossPct > limitPct;
