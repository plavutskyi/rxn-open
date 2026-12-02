/**
 * The two ways out of Elysium, as a person weighs them before a click: a fast route — a solver pays on the other
 * chain at once and takes its price for it, the route's own cost (`route-cost.ts`) — and Elysium's own bridge back, which
 * waits its days and takes nothing for speed (only the network's fees on each side, which neither way avoids).
 *
 * - **The fast way's price is the quote's**: what goes in less what comes out, in dollars and percent — never a figure
 *   written once, which is wrong the day the route's price moves.
 * - **Above the yellow line** (`warnPct`) the fast way says so with its figure: `warn`. Exactly the line is still quiet.
 * - **The slow way costs time, not a fee**: `days`, and `speedFeeUsd` 0 — said as nothing, not as «free».
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { costOver, type RouteCost } from "./route-cost.ts";

export type ExitPaths = Readonly<{
  fast: Readonly<{ lossUsd: number; lossPct: number; warn: boolean }>;
  native: Readonly<{ days: number; speedFeeUsd: 0 }>;
  /** The yellow line the fast way was held to, in percent. */
  warnPct: number;
}>;

/** Both ways out for a route of this cost: the fast one's price and whether it is above `warnPct`; the slow one's days. */
export function exitPaths(cost: RouteCost, o: Readonly<{ days: number; warnPct: number }>): ExitPaths {
  return {
    fast: { lossUsd: cost.lossUsd, lossPct: cost.lossPct, warn: costOver(cost, o.warnPct) },
    native: { days: o.days, speedFeeUsd: 0 },
    warnPct: o.warnPct,
  };
}
