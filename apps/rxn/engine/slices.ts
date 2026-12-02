/**
 * RXN's own TWAP: one large order cut in time into child orders, each sent as an ordinary order that carries RXN's
 * builder. Hyperliquid's own TWAP action has no builder field, so its slices pay RXN nothing and count for nothing in
 * the builder's volume; a child order here pays RXN's fee of an order that takes liquidity — the same as an order by
 * hand (`ticket.ts`) — and passes every check an order passes before it is signed.
 *
 * - **The plan** (`slicePlan`): the size, the time it runs and the step between children give the children — when each
 *   goes and its size, in whole lots, the first at once; the last takes what the lots left over. Each is worth
 *   Hyperliquid's $10 at least, but where the run only reduces a position.
 * - **The price limit** (`sliceLimit`): each child is immediate-or-cancel and never worse than `bandBps` from the middle
 *   of the book when it goes — a buy at most that far above the middle, a sell at most that far below — on Hyperliquid's
 *   price grid, rounded towards the middle.
 * - **What a child did not fill is carried** (`sliceSize`): the next children take what is left over the children left,
 *   never more than `SLICE_CATCH_UP` children's worth at once — the last one too. What is still left after the last is
 *   the remainder: said, never sent.
 * - **A run that fell behind sends one child, not a burst** (`sliceDue`): children whose time passed while the run could
 *   not send — no price, a tab the browser slowed, a pause shorter than the executor's limit — go as one child of their
 *   worth together, within the same cap; the next one waits for its own time.
 * - **The loss limit** (`runLoss`): once what the run filled is worth `maxLossUsd` less than it cost — valued at the
 *   middle now, with the fees it paid — it stops and sends nothing more. A run that only reduces has none: what it sells
 *   or buys back closes a position, it opens nothing that could lose.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice, wireSize } from "./market.ts";
import { priceStep } from "./price-step.ts";

export type SliceSide = "long" | "short";

/** The fewest and the most milliseconds between two children: a run follows the time, it does not race the book. */
export const SLICE_STEP_MIN_MS = 10_000;
export const SLICE_STEP_MAX_MS = 3_600_000;
/** How long a run may last: from a minute to a day — it runs in an open tab. */
export const SLICE_DURATION_MIN_MS = 60_000;
export const SLICE_DURATION_MAX_MS = 86_400_000;
/** How many children a run has: two at least, and few enough for the address's request budget. */
export const SLICE_PARTS_MIN = 2;
export const SLICE_PARTS_MAX = 240;
/** How far from the middle of the book a child may fill, in basis points; past 3 % it is no limit (Hyperliquid's TWAP takes 3 %). */
export const SLICE_BAND_MIN_BPS = 1;
export const SLICE_BAND_MAX_BPS = 300;
/** The limit when none is named: 0.3 % from the middle. */
export const SLICE_BAND_BPS = 30;
/** A child catches up at most this many children's worth: a run that fell behind never sends it all at once. */
export const SLICE_CATCH_UP = 3;

export type SliceInput = Readonly<{
  side: SliceSide;
  /** Coins in all. */
  total: number;
  durationMs: number;
  stepMs: number;
  bandBps: number;
  /** The middle of the book at the start: each child's $10 and its first limit are weighed at it. */
  mid: number | null;
  szDecimals: number;
  startAt: number;
  /** Dollars the run may lose before it stops; null — no limit. */
  maxLossUsd?: number | null;
  /** The run only makes a position smaller: no $10 a child, no loss limit. */
  reduceOnly?: boolean;
}>;

/** One child of the plan: when it goes, its coins, and its limit at the middle the plan was made with. */
export type SliceChild = Readonly<{ index: number; at: number; size: number; limit: number | null }>;

export type SliceProblem = "NO_AMOUNT" | "NO_PRICE" | "DURATION" | "STEP" | "PARTS" | "BAND" | "LOSS" | "BELOW_MINIMUM";

export type SlicePlan = Readonly<{
  problem: SliceProblem | null;
  side: SliceSide;
  /** Coins in all, down to the market's lot. */
  total: number;
  /** What the lot could not take of the size asked: never sent. */
  dust: number;
  /** Coins of one child; the last takes what the lots left over. */
  each: number;
  children: readonly SliceChild[];
  stepMs: number;
  durationMs: number;
  bandBps: number;
  maxLossUsd: number | null;
  reduceOnly: boolean;
  szDecimals: number;
  startAt: number;
  /** When the last child is due. */
  lastAt: number;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** Whole lots of `coins`: a hair of the float's error never costs a whole lot. */
function lotsOf(coins: number, szDecimals: number): number {
  return Math.floor(coins * 10 ** szDecimals + 1e-9);
}

/** How many children a duration and a step give: whole steps, the first child at once. */
export function sliceCount(durationMs: number, stepMs: number): number {
  if (!positive(durationMs) || !positive(stepMs)) return 0;
  return Math.floor(durationMs / stepMs + 1e-9);
}

/**
 * The worst price a child may fill at: `bandBps` from the middle, against the side — a buy above it, a sell below — on
 * Hyperliquid's price grid, rounded towards the middle, so the limit is never past the band. Null without a middle or a band.
 */
export function sliceLimit(side: SliceSide, mid: number | null, bandBps: number, szDecimals: number): number | null {
  if (!positive(mid) || !positive(bandBps)) return null;
  const isBuy = side === "long";
  const bound = mid * (1 + ((isBuy ? 1 : -1) * bandBps) / 10_000);
  if (!positive(bound)) return null;
  const step = priceStep(bound, szDecimals);
  if (!(step > 0)) return null;
  const onGrid = isBuy ? Math.floor(bound / step + 1e-9) * step : Math.ceil(bound / step - 1e-9) * step;
  return positive(onGrid) ? Number(wirePrice(onGrid, szDecimals)) : null;
}

/** The children of a run, or why there are none: the problem first a person would fix. */
export function slicePlan(input: SliceInput): SlicePlan {
  const { side, durationMs, stepMs, bandBps, mid, szDecimals, startAt } = input;
  const reduceOnly = input.reduceOnly === true;
  const maxLoss = input.maxLossUsd ?? null;
  const lots = positive(input.total) ? lotsOf(input.total, szDecimals) : 0;
  const lot = 10 ** szDecimals;
  const total = lots / lot;
  const count = sliceCount(durationMs, stepMs);
  const base = {
    side,
    total,
    dust: positive(input.total) ? Math.max(0, input.total - total) : 0,
    stepMs,
    durationMs,
    bandBps,
    maxLossUsd: reduceOnly ? null : maxLoss,
    reduceOnly,
    szDecimals,
    startAt,
  };
  const none = (problem: SliceProblem): SlicePlan => ({ ...base, problem, each: 0, children: [], lastAt: startAt });
  if (lots <= 0) return none("NO_AMOUNT");
  if (!(durationMs >= SLICE_DURATION_MIN_MS && durationMs <= SLICE_DURATION_MAX_MS)) return none("DURATION");
  if (!(stepMs >= SLICE_STEP_MIN_MS && stepMs <= SLICE_STEP_MAX_MS)) return none("STEP");
  if (count < SLICE_PARTS_MIN || count > SLICE_PARTS_MAX) return none("PARTS");
  if (!(bandBps >= SLICE_BAND_MIN_BPS && bandBps <= SLICE_BAND_MAX_BPS)) return none("BAND");
  if (!reduceOnly && maxLoss !== null && !positive(maxLoss)) return none("LOSS");
  if (!positive(mid)) return none("NO_PRICE");
  const eachLots = Math.floor(lots / count);
  if (eachLots <= 0) return none("BELOW_MINIMUM");
  const each = eachLots / lot;
  if (!reduceOnly && each * mid < MIN_ORDER_USD - 1e-9) return none("BELOW_MINIMUM");
  const limit = sliceLimit(side, mid, bandBps, szDecimals);
  const children: SliceChild[] = [];
  for (let index = 0; index < count; index += 1) {
    const last = index === count - 1;
    const size = (last ? lots - eachLots * (count - 1) : eachLots) / lot;
    children.push({ index, at: startAt + index * stepMs, size, limit });
  }
  return { ...base, problem: null, each, children, lastAt: startAt + (count - 1) * stepMs };
}

/**
 * The coins of the next child, down to the lot: what is left over the children left, `covers` children's share of it
 * (the ones whose time passed together), at most `SLICE_CATCH_UP` children's worth — the last child as well. While a
 * lot is left a child takes one at least: fewer lots than children left go a lot a child, and the run ends filled before
 * its last children — never «filled» with lots still to buy. Zero — nothing left, or less than a lot.
 */
export function sliceSize(plan: Pick<SlicePlan, "total" | "each" | "children" | "szDecimals">, filled: number, made: number, covers = 1): number {
  const lot = 10 ** plan.szDecimals;
  const leftLots = lotsOf(plan.total - Math.max(0, filled), plan.szDecimals);
  if (leftLots <= 0) return 0;
  const childrenLeft = Math.max(1, plan.children.length - made);
  const share = Math.min(Math.max(1, Math.floor(covers)), childrenLeft);
  const want = share >= childrenLeft ? leftLots : Math.max(1, Math.floor((leftLots * share) / childrenLeft));
  const cap = Math.max(1, Math.round(plan.each * lot) * SLICE_CATCH_UP);
  return Math.min(leftLots, want, cap) / lot;
}

/** How many children not yet made are due at `now`: their time has come. */
export function sliceDue(plan: Pick<SlicePlan, "children">, made: number, now: number): number {
  let due = 0;
  for (let i = made; i < plan.children.length && plan.children[i]!.at <= now; i += 1) due += 1;
  return due;
}

/**
 * What a run's fills add up to: the coins, their average price and the fees paid on them (Hyperliquid's and RXN's
 * together, in dollars). A fill with coins and no price said still counts its coins — valued at `bound`, the worst it
 * could fill at, while there is one — so a run never buys again what filled; `unpriced` says how many such coins there are.
 */
export function sliceFilled(fills: readonly Readonly<{ price: number | null; size: number; fee: number; bound?: number | null }>[]): Readonly<{ coins: number; averagePrice: number | null; feesUsd: number; unpriced: number }> {
  let coins = 0;
  let cost = 0;
  let valued = 0;
  let feesUsd = 0;
  let unpriced = 0;
  for (const fill of fills) {
    if (!positive(fill.size)) continue;
    coins += fill.size;
    feesUsd += Number.isFinite(fill.fee) ? fill.fee : 0;
    const at = positive(fill.price) ? fill.price : positive(fill.bound) ? fill.bound : null;
    if (!positive(fill.price)) unpriced += fill.size;
    if (at !== null) {
      cost += fill.size * at;
      valued += fill.size;
    }
  }
  return { coins, averagePrice: valued > 0 ? cost / valued : null, feesUsd, unpriced };
}

/**
 * Dollars a run has lost so far: what it filled valued at the middle now against what it paid, the fees in — zero while
 * it is not behind. Without fills or a middle it has lost nothing that can be said.
 */
export function runLoss(side: SliceSide, filled: number, averagePrice: number | null, mid: number | null, feesUsd: number): number {
  if (!positive(filled) || !positive(averagePrice) || !positive(mid)) return 0;
  const moved = (side === "long" ? mid - averagePrice : averagePrice - mid) * filled;
  return Math.max(0, -(moved - Math.max(0, feesUsd)));
}

/** Where a run stands: the share of its size filled, the children sent of all, the coins still to fill. */
export function sliceProgress(plan: Pick<SlicePlan, "total" | "children" | "szDecimals">, filled: number, made: number): Readonly<{ share: number; made: number; children: number; left: number }> {
  const lot = 10 ** plan.szDecimals;
  const left = plan.total > 0 ? lotsOf(plan.total - Math.max(0, filled), plan.szDecimals) / lot : 0;
  return { share: plan.total > 0 ? Math.min(1, Math.max(0, filled) / plan.total) : 0, made: Math.min(made, plan.children.length), children: plan.children.length, left };
}

export type SliceNow = Readonly<{
  plan: SlicePlan;
  /** Coins its children filled so far. */
  filled: number;
  /** Children sent or passed over so far. */
  made: number;
  /** The average price of what filled, and the fees paid on it. */
  averagePrice: number | null;
  feesUsd: number;
  /** The middle of the book now. */
  mid: number | null;
  now: number;
}>;

export type SliceStep =
  /** The next child is not due yet. */
  | Readonly<{ kind: "wait" }>
  /**
   * Send child `index`: immediate-or-cancel, `size` coins, no worse than `limit` — both as Hyperliquid writes them.
   * `covers` — the children it goes for: more than one when the time of several passed; the run has made `index + 1`.
   */
  | Readonly<{ kind: "send"; index: number; covers: number; size: string; limit: string }>
  /** Children up to `index` would be under $10: they are passed over, and the next one catches them up. */
  | Readonly<{ kind: "skip"; index: number }>
  /** A child is due and there is no price to limit it by: it waits. */
  | Readonly<{ kind: "hold" }>
  | Readonly<{ kind: "done"; code: "FILLED" }>
  /** Every child went; `left` coins did not fill («PART»), or what was left was under $10 for the last child («SHORT»). */
  | Readonly<{ kind: "end"; code: "PART" | "SHORT"; left: number }>
  /** The loss limit was reached: nothing more goes. */
  | Readonly<{ kind: "stop"; code: "LOSS"; loss: number }>;

/** What a run does next: filled, past its loss limit, out of children, or the next child — when it is due. */
export function sliceNext(input: SliceNow): SliceStep {
  const { plan, filled, made, mid, now } = input;
  const lot = 10 ** plan.szDecimals;
  const left = lotsOf(plan.total - Math.max(0, filled), plan.szDecimals) / lot;
  if (!(left > 0)) return { kind: "done", code: "FILLED" };
  if (plan.maxLossUsd !== null && filled > 0) {
    const loss = runLoss(plan.side, filled, input.averagePrice, mid, input.feesUsd);
    if (loss >= plan.maxLossUsd - 1e-9) return { kind: "stop", code: "LOSS", loss };
  }
  if (made >= plan.children.length) return { kind: "end", code: "PART", left };
  const due = sliceDue(plan, made, now);
  if (due === 0) return { kind: "wait" };
  const child = plan.children[made + due - 1]!;
  if (!positive(mid)) return { kind: "hold" };
  const size = sliceSize(plan, filled, made, due);
  /* Lots are left (above), so a child takes one at least: «filled» is said only once nothing is left. */
  if (!(size > 0)) return { kind: "end", code: "PART", left };
  const last = child.index + 1 >= plan.children.length;
  if (!plan.reduceOnly && size * mid < MIN_ORDER_USD - 1e-9) return last ? { kind: "end", code: "SHORT", left } : { kind: "skip", index: child.index };
  const limit = sliceLimit(plan.side, mid, plan.bandBps, plan.szDecimals);
  if (limit === null) return { kind: "hold" };
  return { kind: "send", index: child.index, covers: due, size: wireSize(size, plan.szDecimals), limit: wirePrice(limit, plan.szDecimals) };
}
