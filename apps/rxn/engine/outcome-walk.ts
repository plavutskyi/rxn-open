/**
 * A market order on an outcome's book (HIP-4): what it fills, at what average, and the price it names — the book walked
 * once, for the live ticket (`lib/trading/tools/outcome.ts`) and practice (`lib/predictions/paper.ts`) alike, so a sum
 * buys the same shares on both.
 *
 * - **The walk.** Whole shares, best level first: a number of shares, or as many as a sum buys with RXN's rate on top
 *   (`rate`, a share of the order — 0 where nothing is charged on the buy).
 * - **The price it names.** An immediate-or-cancel limit at the deepest price the walk reached, with a little room past it
 *   (1 %, at least a tick, on the tick towards the person's worse side): it fills now or not at all, never worse.
 * - **A buy's size** is cut so that even at that price the shares and RXN's fee cost no more than the sum named.
 * - **Short.** The book on screen holds fewer shares than asked within the room: said, never bought quietly smaller.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { OUTCOME_SALE_ROOM, OUTCOME_TICKS, outcomeTickOf } from "./outcome-position.ts";

/** The room a market order has past the deepest price the book needs: the same 1 % as a sale's, at least one tick. */
export const OUTCOME_ROOM = OUTCOME_SALE_ROOM;

export type OutcomeLevel = Readonly<{ price: number; size: number }>;

const positive = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/**
 * What a market order of `shares` (or of `usd` on a buy) gets from one side of the book, best level first: the shares it
 * fills, their cost, and the deepest price it reaches. `usd` buys whole shares while the dollars last, RXN's fee in.
 */
export function outcomeWalk(levels: readonly OutcomeLevel[], want: Readonly<{ shares: number }> | Readonly<{ usd: number; rate: number }>): Readonly<{ shares: number; cost: number; deepest: number | null; exhausted: boolean }> {
  let shares = 0;
  let cost = 0;
  let deepest: number | null = null;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    let take = Math.floor(level.size + 1e-9);
    if ("shares" in want) take = Math.min(take, want.shares - shares);
    else take = Math.min(take, Math.floor((want.usd - cost * (1 + want.rate)) / (level.price * (1 + want.rate)) + 1e-9));
    if (take <= 0) return { shares, cost, deepest, exhausted: false };
    shares += take;
    cost += take * level.price;
    deepest = level.price;
    if ("shares" in want && shares >= want.shares) return { shares, cost, deepest, exhausted: false };
  }
  /* The book ran out before the size did: the dollars could still buy a share at its last price, or shares are left. */
  const exhausted = "shares" in want ? shares < want.shares : deepest !== null && want.usd - cost * (1 + want.rate) >= deepest * (1 + want.rate);
  return { shares, cost, deepest, exhausted };
}

/** The price a market order names past the walk's deepest level: 1 % of it, at least a tick, on the tick towards the person's worse side. */
export function outcomeRoomPrice(deepest: number, buying: boolean): number {
  const room = Math.max(deepest * OUTCOME_ROOM, 1 / OUTCOME_TICKS);
  return outcomeTickOf(buying ? deepest + room : deepest - room, buying ? "up" : "down");
}

export type OutcomeMarketFill = Readonly<{
  /** Whole shares the order names: what the sum covers even at `price`, or the shares asked. */
  shares: number;
  /** The limit the order names. */
  price: number;
  /** Shares the book on screen fills of them, and what they cost there. */
  filled: number;
  cost: number;
  /** What a share is expected to fill at; the named price where nothing fills. */
  average: number;
  /** The book holds fewer than `shares` within the room. */
  short: boolean;
}>;

/**
 * A market order off one side of `levels` (asks for a buy, bids for a sale): a sum (`usd`, RXN's `rate` on top) or a
 * number of shares. Null where the book offers nothing to walk, or the sum buys not one share at its best level.
 */
export function outcomeMarketFill(levels: readonly OutcomeLevel[], want: Readonly<{ shares: number }> | Readonly<{ usd: number; rate: number }>, buying: boolean): OutcomeMarketFill | null {
  const first = outcomeWalk(levels, "shares" in want ? { shares: Math.floor(want.shares + 1e-9) } : want);
  if (first.shares <= 0 || first.deepest === null) return null;
  const price = outcomeRoomPrice(first.deepest, buying);
  /* The walk first, then the room past its deepest level: the size is what the dollars buy even at the furthest price. */
  const shares = "usd" in want ? Math.min(first.shares, Math.floor(want.usd / (price * (1 + want.rate)) + 1e-9)) : Math.floor(want.shares + 1e-9);
  const filled = outcomeWalk(levels, { shares });
  return { shares, price, filled: filled.shares, cost: filled.cost, average: filled.shares > 0 ? filled.cost / filled.shares : price, short: first.exhausted || filled.shares < shares };
}
