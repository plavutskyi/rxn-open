/**
 * A prediction position in model v2 and the one state machine every venue's
 * position walks.
 *
 *   Signed → Filling → Open | Partial → Locked → Resolving → Disputed → Settled → Paid | Refunded
 *
 * plus `Cancelled` (nothing filled and the order is gone), `Expired` (the
 * signed order was never filled before its deadline) and `Closed` (the whole
 * position was sold before the result — the market's states never reach it
 * then). A step may skip states a venue does not have (an atomic Forecast
 * swap is `Open` the moment it lands; a round with no dispute window goes
 * from `Resolving` to `Settled`), but never goes back, apart from a dispute
 * returning the market to `Resolving` and a partial fill filling further.
 *
 * The mark is the sellable price — what the position would fetch if sold now
 * (the best bid / the venue's sell quote) — never the mid: a position marked
 * at the mid shows money the person cannot take out.
 *
 * Pure: no network, no store. RXN's copy of the earlier `position.ts`, unchanged.
 */

import type { AdapterId, ChainId, Tier } from "./types.ts";

export const POSITION_STATES = [
  "Signed",
  "Filling",
  "Open",
  "Partial",
  "Locked",
  "Resolving",
  "Disputed",
  "Settled",
  "Paid",
  "Refunded",
  "Cancelled",
  "Expired",
  "Closed",
] as const;
export type PositionState = (typeof POSITION_STATES)[number];

const NEXT: Readonly<Record<PositionState, readonly PositionState[]>> = {
  Signed: ["Filling", "Open", "Partial", "Cancelled", "Expired"],
  Filling: ["Open", "Partial", "Cancelled", "Expired", "Refunded"],
  Partial: ["Filling", "Open", "Locked", "Resolving", "Settled", "Closed", "Refunded"],
  Open: ["Locked", "Resolving", "Settled", "Closed", "Refunded"],
  Locked: ["Resolving", "Settled", "Refunded"],
  Resolving: ["Disputed", "Settled", "Refunded"],
  Disputed: ["Resolving", "Settled", "Refunded"],
  Settled: ["Paid"],
  Paid: [],
  Refunded: [],
  Cancelled: [],
  Expired: [],
  Closed: [],
};

export function nextStates(from: PositionState): readonly PositionState[] {
  return NEXT[from];
}

export function canTransition(from: PositionState, to: PositionState): boolean {
  return NEXT[from].includes(to);
}

/** No step leads out of it. A `Settled` position that lost is final too — see `isFinal`. */
export function isTerminal(state: PositionState): boolean {
  return NEXT[state].length === 0;
}

export type TransitionResult = Readonly<{ ok: true; state: PositionState }> | Readonly<{ ok: false; from: PositionState; to: PositionState; reason: string }>;

export function transition(from: PositionState, to: PositionState): TransitionResult {
  if (from === to) return { ok: true, state: to };
  if (canTransition(from, to)) return { ok: true, state: to };
  return { ok: false, from, to, reason: `${from} cannot become ${to}` };
}

/** Walks a sequence of observed states from `start`; stops at the first refused step. */
export function replay(start: PositionState, steps: readonly PositionState[]): TransitionResult {
  let state = start;
  for (const to of steps) {
    const r = transition(state, to);
    if (!r.ok) return r;
    state = r.state;
  }
  return { ok: true, state };
}

/* ------------------------------------------------------------- the position */

export type PositionLeg = Readonly<{
  marketId: string;
  outcomeId: string;
  /** The outcome's label as the venue writes it (`Yes`, `No`, `Up`…). */
  label: string;
  contracts: number;
  /** Average entry per share, 0–1. */
  avgPrice: number | null;
  costUsd: number | null;
}>;

export type PositionMark = Readonly<{
  /** Per share, 0–1, at the price the position sells for now; null when no one buys. */
  price: number | null;
  valueUsd: number | null;
  basis: "sell" | "bid" | "none";
  at: string;
}>;

export type PositionV2 = Readonly<{
  id: string;
  adapter: AdapterId;
  /** The venue the position fills on (`polymarket`, `bisonfi`…). */
  venue: string;
  chain: ChainId;
  tier: Tier;
  owner: string;
  state: PositionState;
  legs: readonly PositionLeg[];
  costBasisUsd: number | null;
  mark: PositionMark;
  /** Mark value less cost basis; null when either is unknown. */
  unrealizedPnlUsd: number | null;
  realizedPnlUsd: number | null;
  feesPaidUsd: number | null;
  /** What the position pays if it wins ($1 a share). */
  payoutIfWinUsd: number | null;
  claimable: boolean;
  openedAt: string | null;
  updatedAt: string | null;
}>;

/**
 * Marks legs at their sellable prices. A leg without a sell price makes the
 * whole mark `none`: a combo is worth what all its legs fetch together, and a
 * missing leg is not worth zero — it is unknown.
 */
export function markAtSell(legs: readonly PositionLeg[], sellPriceOf: (leg: PositionLeg) => number | null, at: string, basis: "sell" | "bid" = "sell"): PositionMark {
  if (legs.length === 0) return { price: null, valueUsd: null, basis: "none", at };
  let value = 0;
  for (const leg of legs) {
    const p = sellPriceOf(leg);
    if (p === null || !Number.isFinite(p) || p < 0 || p > 1) return { price: null, valueUsd: null, basis: "none", at };
    value += p * leg.contracts;
  }
  const price = legs.length === 1 ? sellPriceOf(legs[0]!) : null;
  return { price, valueUsd: round6(value), basis, at };
}

export function unrealizedPnl(mark: PositionMark, costBasisUsd: number | null): number | null {
  if (mark.valueUsd === null || costBasisUsd === null) return null;
  return round6(mark.valueUsd - costBasisUsd);
}

/** True once nothing more can happen to the position: a terminal state, or settled with nothing to pay. */
export function isFinal(position: Pick<PositionV2, "state" | "claimable">, payoutUsd: number | null): boolean {
  if (isTerminal(position.state)) return true;
  return position.state === "Settled" && !position.claimable && payoutUsd === 0;
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}
