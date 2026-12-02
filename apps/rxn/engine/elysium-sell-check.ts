/**
 * Can a token bought on Elysium be sold again — and what does the whole round trip cost? Read from a sale
 * simulated on Elysium itself (`lib/reads/elysium/sell-check.ts`: one `eth_call`, the token moved from its pool to a
 * buyer, from the buyer to another wallet, and back into its pool) and from the two quotes of RXN's bridge.
 *
 * - **What the simulation says** (`sellCheckOf`): `passed` — all three moves went through, with each move's tax as
 *   the share that did not arrive; `failed` — the token refused one of them (`at`: the buy, the transfer or the sale);
 *   `unchecked` — the simulation did not run or could not be read (`why`). Only `passed` is «can be sold»: a check that
 *   did not run is never «yes».
 * - **The round trip** (`roundTripOf`): what goes in (the buy's dollars) against what comes back — the sale's quote less
 *   the token's own tax on the sale (the bridge's quote does not know it) and less the gas of the sale on Elysium, which
 *   the person pays in HYPE from their own balance there. Unpriced is null, never a zero.
 * - **The way back over the limit** (`backOver`): the sale alone, with its tax and gas, against the bridge's own limit
 *   for a route out of Elysium — a route over it is not offered, as the bridge refuses one.
 * - **Gas for the sale** (`gasFor`): the sale's gas in HYPE at a pool's price, and whether the wallet's HYPE on Elysium
 *   covers it `GAS_MARGIN` times — a gas price moves between now and the sale.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { routeCost, type RouteCost } from "./route-cost.ts";

/** Where a simulated run stopped: 0 — the pool holds none; 1 — the buy; 2 — the transfer; 3 — the sale; 4 — all went through. */
export type SellRun = Readonly<{ stage: 0 | 1 | 2 | 3 | 4; sent: bigint; bought: bigint; moved: bigint; sold: bigint }>;

/** Why a sale was not simulated. */
export type UncheckedWhy = "no-pool" | "no-manager" | "pool-empty" | "not-read" | "spent";

export type SellCheck = Readonly<
  | { verdict: "passed"; buyTaxPct: number; transferTaxPct: number; sellTaxPct: number }
  | { verdict: "failed"; at: "buy" | "transfer" | "sale" }
  | { verdict: "unchecked"; why: UncheckedWhy }
>;

/** How many times the sale's quoted gas the wallet's HYPE must cover. */
export const GAS_MARGIN = 2;

/** The share of `sent` that did not arrive, in percent to a hundredth; 0 when all of it did. */
export function taxPct(sent: bigint, got: bigint): number {
  if (sent <= 0n || got >= sent) return 0;
  const lostBp = ((sent - got) * 10_000n) / sent;
  return Number(lostBp) / 100;
}

/** The simulation's answer as the page says it; null — it did not run, said as `why`. */
export function sellCheckOf(run: SellRun | null, why: UncheckedWhy = "not-read"): SellCheck {
  if (!run) return { verdict: "unchecked", why };
  if (run.stage === 0) return { verdict: "unchecked", why: "pool-empty" };
  if (run.stage === 1) return { verdict: "failed", at: "buy" };
  if (run.stage === 2) return { verdict: "failed", at: "transfer" };
  if (run.stage === 3) return { verdict: "failed", at: "sale" };
  return { verdict: "passed", buyTaxPct: taxPct(run.sent, run.bought), transferTaxPct: taxPct(run.bought, run.moved), sellTaxPct: taxPct(run.moved, run.sold) };
}

/** What a buy of `units` leaves in the wallet after the token's own tax on the buy. */
export function keptAfterBuy(units: bigint, check: SellCheck): bigint {
  if (check.verdict !== "passed" || check.buyTaxPct <= 0) return units;
  return (units * BigInt(Math.round((100 - check.buyTaxPct) * 100))) / 10_000n;
}

const finite = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);

/** The sale's dollars back after the token's tax on the sale and the sale's gas; null — a side not priced. */
export function backNetUsd(input: Readonly<{ backUsd: number | null; gasUsd: number | null; sellTaxPct: number }>): number | null {
  if (!finite(input.backUsd) || !finite(input.gasUsd)) return null;
  /* To a millionth of a dollar: the tax's fraction leaves no float dust in a figure the page shows. */
  return Math.round((input.backUsd * (1 - Math.min(100, Math.max(0, input.sellTaxPct)) / 100) - input.gasUsd) * 1e6) / 1e6;
}

/** The whole round trip: the buy's dollars in, the sale's net dollars back (`backNetUsd`). */
export function roundTripOf(input: Readonly<{ payUsd: number | null; backUsd: number | null; gasUsd: number | null; sellTaxPct: number }>): RouteCost | null {
  return routeCost(input.payUsd, backNetUsd(input));
}

/** Whether the sale alone — what the token is worth going in, what comes back net — costs more than `limitPct`. Unpriced — over. */
export function backOver(input: Readonly<{ fromUsd: number | null; backUsd: number | null; gasUsd: number | null; sellTaxPct: number; limitPct: number }>): boolean {
  const cost = routeCost(input.fromUsd, backNetUsd(input));
  return cost === null || cost.lossPct > input.limitPct;
}

/** The sale's gas in HYPE and whether the wallet's HYPE covers it; unknown where a figure was not read. */
export function gasFor(input: Readonly<{ gasUsd: number | null; hypeUsd: number | null; heldHype: number | null }>): Readonly<{ needHype: number | null; covered: boolean | null }> {
  const needHype = finite(input.gasUsd) && finite(input.hypeUsd) && input.hypeUsd > 0 ? input.gasUsd / input.hypeUsd : null;
  if (needHype === null || !finite(input.heldHype)) return { needHype, covered: null };
  return { needHype, covered: input.heldHype >= needHype * GAS_MARGIN };
}
