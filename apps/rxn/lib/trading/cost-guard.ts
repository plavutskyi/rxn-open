/**
 * The cost guard (F2): what a round trip costs as a share of the margin put up — open and close fees, the
 * price impact both ways, and what staying open costs for the hours counted — and the refusal of a ticket above a
 * threshold. At high leverage the fees are taken on the whole size while the margin is a sliver of it: a 250× position
 * whose round trip eats a third of its margin before the price moves is no trade to offer. Built for «Буст» first.
 *
 * A cost the venue did not give is not counted as zero: the share is unknown and the ticket is refused, since a guard
 * that passes what it cannot see guards nothing. Pure.
 *
 * Ported from RXN's earlier perps code (`cost-guard.ts`) for the
 * arithmetic and the threshold word for word; the one change is the quote it reads — there the facade's `PerpsQuote`
 * (Phoenix, Jupiter Perps), here `CostQuote`, the same fields of it, which RXN fills from Hyperliquid's ticket and book
 * (`tools/quote.ts`). No adapter comes with it.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** The fields of a quote the guard reads — a structural slice of the earlier `PerpsQuote`. */
export type CostQuote = Readonly<{
  collateralUsd: number;
  fees: Readonly<{
    openUsd: number | null;
    closeUsd: number | null;
    /** The price impact of opening and of closing at this size, dollars. */
    priceImpactOpenUsd: number | null;
    priceImpactCloseUsd: number | null;
    /** What staying open costs an hour, dollars at this size: on Hyperliquid, the funding at what it would pay. */
    hourlyUsd: number | null;
  }>;
}>;

/** The share of the margin a round trip may take unless configured otherwise: a tenth. */
export const DEFAULT_MAX_COST_SHARE = 0.1;
/** How long a position is counted open for its hourly cost unless said otherwise: one day. */
export const DEFAULT_HOLD_HOURS = 24;
/** The environment variable that sets the threshold (a fraction, 0 < x ≤ 1). */
export const MAX_COST_SHARE_ENV = "RYNTRA_PERPS_MAX_COST_SHARE";

export type RoundTripCost = Readonly<{
  openFeeUsd: number | null;
  closeFeeUsd: number | null;
  priceImpactOpenUsd: number | null;
  priceImpactCloseUsd: number | null;
  /** What staying open costs an hour; a funding the position may as well receive counts at what it would pay. */
  hourlyUsd: number | null;
  holdHours: number;
  marginUsd: number;
}>;

const finite = (value: number | null): value is number => value !== null && Number.isFinite(value) && value >= 0;

/** The round trip's cost over the margin, a fraction (0.12 = 12 %); null when a part of it, or the margin, is unknown. */
export function roundTripCostShareOfMargin(cost: RoundTripCost): number | null {
  const parts = [cost.openFeeUsd, cost.closeFeeUsd, cost.priceImpactOpenUsd, cost.priceImpactCloseUsd, cost.hourlyUsd];
  if (!parts.every(finite) || !(cost.marginUsd > 0) || !Number.isFinite(cost.marginUsd) || !(cost.holdHours >= 0)) return null;
  const [open, close, impactIn, impactOut, hourly] = parts as number[];
  return (open! + close! + impactIn! + impactOut! + hourly! * cost.holdHours) / cost.marginUsd;
}

/** A quote's round trip, from its own figures. */
export function roundTripOfQuote(quote: CostQuote, holdHours = DEFAULT_HOLD_HOURS): RoundTripCost {
  return {
    openFeeUsd: quote.fees.openUsd,
    closeFeeUsd: quote.fees.closeUsd,
    priceImpactOpenUsd: quote.fees.priceImpactOpenUsd,
    priceImpactCloseUsd: quote.fees.priceImpactCloseUsd,
    hourlyUsd: quote.fees.hourlyUsd,
    holdHours,
    marginUsd: quote.collateralUsd,
  };
}

/** The threshold from the environment, or the default; a value that is not a share in (0, 1] is not taken. */
export function maxCostShareOf(env: Readonly<Record<string, string | undefined>>): number {
  const raw = env[MAX_COST_SHARE_ENV];
  const value = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  return Number.isFinite(value) && value > 0 && value <= 1 ? value : DEFAULT_MAX_COST_SHARE;
}

export type CostVerdict =
  | Readonly<{ ok: true; share: number; maxShare: number }>
  | Readonly<{ ok: false; code: "COST_TOO_HIGH" | "COST_UNKNOWN"; share: number | null; maxShare: number }>;

/** A ticket's verdict: under the threshold it goes; above it, or with a cost not known, it is refused. */
export function guardTicket(quote: CostQuote, options: Readonly<{ maxShare?: number; holdHours?: number }> = {}): CostVerdict {
  const maxShare = options.maxShare ?? DEFAULT_MAX_COST_SHARE;
  const share = roundTripCostShareOfMargin(roundTripOfQuote(quote, options.holdHours ?? DEFAULT_HOLD_HOURS));
  if (share === null) return { ok: false, code: "COST_UNKNOWN", share: null, maxShare };
  return share > maxShare ? { ok: false, code: "COST_TOO_HIGH", share, maxShare } : { ok: true, share, maxShare };
}
