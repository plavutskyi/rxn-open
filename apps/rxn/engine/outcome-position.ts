/**
 * A held outcome position (HIP-4), in figures: what its shares bring if sold now — at the best bid, less the sale's own
 * fees — and the profit against what they cost; and how «Sell all» sells them so that the order is one Hyperliquid
 * takes. One place for both the portfolio's rows and the ticket's line, so the two never disagree.
 *
 * - **The sale's fees.** Hyperliquid's spot taker rate times `scale + max(scale, 1)` (the event's fee scale), and RXN's
 *   own rate on a sale at the market (`outcome-fee.ts`, by the deployment's switch).
 * - **«Sell all».** A sale at the market is priced 1 % past the bid, and Hyperliquid's least order (10 of the quote token)
 *   is counted at the price the order names — so 14 shares bid 72¢ ($10.08) would be refused. The plan prices the sale
 *   at the higher of the bid less 1 % and the least price at which all the shares still make the least order, and only
 *   where the bid itself reaches it; the book's own depth at that price decides whether all of them go, part, or none.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { outcomeSaleRxnRate } from "./outcome-fee.ts";
import { HYPERLIQUID_SPOT_RATES } from "./spot-rates.ts";

/** Hyperliquid's base spot rates, from which a sale's fee on an outcome is worked: spot's own. */
export const OUTCOME_SPOT_RATES = HYPERLIQUID_SPOT_RATES;
/** The least order Hyperliquid takes, in the quote token, at the price the order names. */
export const OUTCOME_LEAST_ORDER = 10;
/** A sale at the market is priced this far past the bid. */
export const OUTCOME_SALE_ROOM = 0.01;
/** Prices are in steps of 0.00001, between one step and one step short of 1. */
export const OUTCOME_TICKS = 100_000;

/** A price on the tick, up or down; never outside the book's range. */
export function outcomeTickOf(price: number, way: "up" | "down"): number {
  const ticks = way === "up" ? Math.ceil(price * OUTCOME_TICKS - 1e-6) : Math.floor(price * OUTCOME_TICKS + 1e-6);
  return Math.min(1 - 1 / OUTCOME_TICKS, Math.max(1 / OUTCOME_TICKS, ticks / OUTCOME_TICKS));
}

/** Hyperliquid's fee on a sale of an outcome, taking or making: its spot rate times `scale + max(scale, 1)`. */
export function outcomeSaleRate(feeScale: number | null, making = false): number {
  const scale = typeof feeScale === "number" && Number.isFinite(feeScale) && feeScale >= 0 ? feeScale : 0;
  return (making ? OUTCOME_SPOT_RATES.maker : OUTCOME_SPOT_RATES.taker) * (scale + Math.max(scale, 1));
}

/**
 * Every fee a sale of held shares at the market takes, as a share of it: Hyperliquid's for the event's scale, and RXN's
 * own on a sale where its builder rides the order (`rides`), at the rate the deployment's switch gives (`buyFee`,
 * `outcome-fee.ts`). One rate for the portfolio and the ticket.
 */
export function heldSaleRate(feeScale: number | null, rides: boolean, buyFee: boolean): number {
  return outcomeSaleRate(feeScale) + outcomeSaleRxnRate(buyFee, rides);
}

export type HeldWorth = Readonly<{
  /** What the shares bring sold at the bid now, less the sale's fees; null with no bid. */
  value: number | null;
  /** That, less what they cost; null without a bid or a cost. */
  pnl: number | null;
  /** The same against the cost; null where the cost is unknown. */
  pnlPct: number | null;
}>;

/**
 * The worth of held shares now: `bid` — the best bid of their own side; `cost` — what they cost (Hyperliquid's
 * `entryNtl`); `saleRate` — every fee a sale at the market takes, as a share of it.
 */
export function heldWorth(input: Readonly<{ shares: number; cost: number | null; bid: number | null; saleRate: number }>): HeldWorth {
  const shares = Number.isFinite(input.shares) && input.shares > 0 ? input.shares : 0;
  const rate = Number.isFinite(input.saleRate) && input.saleRate > 0 ? input.saleRate : 0;
  const bid = input.bid !== null && Number.isFinite(input.bid) && input.bid > 0 ? input.bid : null;
  const value = bid === null ? null : shares * bid * (1 - rate);
  const cost = input.cost !== null && Number.isFinite(input.cost) && input.cost > 0 ? input.cost : null;
  const pnl = value !== null && cost !== null ? value - cost : null;
  return { value, pnl, pnlPct: pnl !== null && cost !== null ? pnl / cost : null };
}

export type SellAllPlan =
  /**
   * Every share, as a limit at `price` that takes what is there and nothing more (`Ioc`): the book takes them all at
   * that price or better, and the order is one Hyperliquid takes — never a resting order left behind.
   */
  | Readonly<{ kind: "all"; shares: number; price: number; tif: "Ioc" }>
  /** Part of them: the book takes only `shares` at `price` or better now; the rest stay held. */
  | Readonly<{ kind: "part"; shares: number; price: number; held: number; tif: "Ioc" }>
  /**
   * None can be sold at once: even at the bid the shares make less than the least order, or the book is too thin for
   * one. They are held to the outcome's settlement, or offered at `limitAt` or higher, where they would make it —
   * rounded up to the tick, so a limit at it does make the least order; null where no price under 1 would (too few
   * shares), and then they are held.
   */
  | Readonly<{ kind: "hold"; why: "below-least" | "thin" | "no-bid"; limitAt: number | null }>;

/**
 * How «Sell all» sells `free` shares into `bids` (best first): whole shares only; the price the higher of the bid less
 * the room and the least price at which they still make the least order; never below what the book holds there.
 */
export function sellAllPlan(input: Readonly<{ free: number; bids: readonly Readonly<{ price: number; size: number }>[]; least?: number; room?: number }>): SellAllPlan {
  const least = input.least ?? OUTCOME_LEAST_ORDER;
  const room = input.room ?? OUTCOME_SALE_ROOM;
  const shares = Math.floor(input.free + 1e-9);
  /* The least price at which these shares, all of them, make the least order — up to the tick; none past the book's top. */
  const raw = shares > 0 ? least / shares : Infinity;
  const limitAt = raw <= 1 - 1 / OUTCOME_TICKS + 1e-12 ? outcomeTickOf(raw, "up") : null;
  const bid = input.bids.find((l) => Number.isFinite(l.price) && l.price > 0 && Number.isFinite(l.size) && l.size > 0)?.price ?? null;
  if (shares <= 0 || bid === null) return { kind: "hold", why: "no-bid", limitAt };
  if (limitAt === null || shares * bid < least - 1e-9 || limitAt > bid + 1e-12) return { kind: "hold", why: "below-least", limitAt };
  const price = Math.max(outcomeTickOf(bid * (1 - room), "down"), limitAt);
  const depth = input.bids.filter((l) => l.price >= price - 1e-12).reduce((sum, l) => sum + (Number.isFinite(l.size) ? l.size : 0), 0);
  if (depth >= shares) return { kind: "all", shares, price, tif: "Ioc" };
  const take = Math.floor(depth + 1e-9);
  if (take > 0 && take * price >= least - 1e-9) return { kind: "part", shares: take, price, held: shares - take, tif: "Ioc" };
  return { kind: "hold", why: "thin", limitAt };
}
