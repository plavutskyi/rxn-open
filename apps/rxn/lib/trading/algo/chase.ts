/**
 * Chase: a post-only limit kept at the best price of its side — a buy at the best bid, a sell at the best ask —
 * until it fills, up to the worst price the person allows. Each move takes the old order off first and places the rest
 * anew only once the old one is final: what filled meanwhile is read off the cancelled order, so a chase never fills
 * more than it was asked for (a change in place could, with a fill between the read and the change).
 *
 * - **What it pays**: every order it rests is post-only — RXN's algorithm rate on it (`fee.ts`). «Take the
 *   rest» after a time sends what is left at the market, within the same worst price, at the rate of an order that takes.
 * - **Where it runs**: in this page. Closed, the last order stays on Hyperliquid as a plain post-only limit; the page
 *   remembers the chase and, opened again, offers to go on or to cancel it (`store.ts`).
 * - **What stops it**: filled; what is left under Hyperliquid's $10 (its order stays resting); stopped by the person or
 *   by «Panic»; the order cancelled elsewhere; the worst price
 *   reached with nothing filling stays resting there; too many moves; the address's request budget (`budget.ts`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice, wireSize } from '../../../engine/market.ts';
import { passivePrice } from '../../../engine/smart-order.ts';

export type ChaseSide = 'long' | 'short';

/** The fewest milliseconds between two moves: a chase follows the book, it does not race it. */
export const MOVE_EVERY_MS = 1_000;
/** A chase moves at most this many times; then it stops and says so — its order stays where it rests. */
export const MAX_MOVES = 120;
/** How far the worst price stands from the price at the start when the person does not say: 1 %. */
export const DEFAULT_CAP_SHARE = 0.01;
/** «Take the rest» choices, in seconds; null — never, the chase rests until it fills or is stopped. */
export const TAKE_AFTER_CHOICES = [null, 30, 120, 600] as const;

export type ChasePlan = Readonly<{
  coin: string;
  side: ChaseSide;
  /** Coins in all. */
  total: number;
  szDecimals: number;
  reduceOnly: boolean;
  /** The worst price it may rest at: a buy never above, a sell never below. */
  cap: number;
  /** When the rest goes at the market; null — never. */
  takeAt: number | null;
}>;

/** What a chase does next. */
export type ChaseStep =
  | Readonly<{ kind: 'wait' }>
  | Readonly<{ kind: 'place'; price: string; size: string }>
  | Readonly<{ kind: 'move'; price: string; size: string }>
  | Readonly<{ kind: 'take'; size: string }>
  | Readonly<{ kind: 'done' }>
  /** What is left is under Hyperliquid's $10: no new order can carry it — the order resting now, if any, stays as it is. */
  | Readonly<{ kind: 'short' }>
  | Readonly<{ kind: 'stop'; code: 'MOVES' }>;

export type ChaseNow = Readonly<{
  plan: ChasePlan;
  /** Coins filled so far, every order of the chase together. */
  filled: number;
  /** The order resting now — its price — or null between two orders. */
  resting: number | null;
  moves: number;
  lastMoveAt: number;
  now: number;
  bestBid: number | null;
  bestAsk: number | null;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** What is left to fill, down to the market's lot; '0' when less than a lot is left. */
export function remaining(total: number, filled: number, szDecimals: number): string {
  const left = total - filled;
  if (!(left > 0)) return '0';
  const lot = 10 ** szDecimals;
  const down = Math.floor(left * lot + 1e-9) / lot;
  return down > 0 ? wireSize(down, szDecimals) : '0';
}

/** The worst price when the person names none: 1 % past the price at the start, on the side the chase goes. */
export function defaultCap(side: ChaseSide, start: number, szDecimals: number): number {
  return Number(wirePrice(side === 'long' ? start * (1 + DEFAULT_CAP_SHARE) : start * (1 - DEFAULT_CAP_SHARE), szDecimals));
}

/**
 * The price a chase rests at now: the best price of its own side, never past the worst it may go to, and never through
 * the other side of the book (post-only would be refused). Null without a book.
 */
export function chasePrice(side: ChaseSide, bestBid: number | null, bestAsk: number | null, cap: number, szDecimals: number): number | null {
  if (!positive(bestBid) || !positive(bestAsk) || bestBid >= bestAsk) return null;
  const best = side === 'long' ? Math.min(bestBid, cap) : Math.max(bestAsk, cap);
  return Number(wirePrice(best, szDecimals));
}

/**
 * Where a chase's first order goes: the best price of its side within its worst (`chasePrice`), and never at or past the
 * market's middle the order's check reads — a middle that comes a moment after the book's top would refuse it before it
 * goes (the engine's `passivePrice`). Null without a book.
 */
export function startPrice(side: ChaseSide, bestBid: number | null, bestAsk: number | null, cap: number, mid: number | null, szDecimals: number): number | null {
  const best = chasePrice(side, bestBid, bestAsk, cap, szDecimals);
  if (best === null) return null;
  const rest = passivePrice(side, bestBid, bestAsk, mid, szDecimals);
  return rest === null ? best : side === 'long' ? Math.min(best, rest) : Math.max(best, rest);
}

/**
 * The first order's size, never more coins than the order the chase was asked as. A chase sized by margin buys
 * more coins the lower its first price: a buy rests at the bid, under the price its ticket or key quoted it at (the
 * chase's price then, or the middle), and the book may move between the press and the start. The person's rules and
 * the ticket's line saw the coins at that quoted price: the first order carries those coins at most, so it is never
 * larger than the plan's size and never turns a close into a flip by a crumb. `asked` — the coins at the quoted price;
 * `atFirst` — the coins the margin buys at the first order's price. A size in coins is the size as typed.
 */
export function firstSizeWithin<S extends Readonly<{ margin: number }> | Readonly<{ coins: number }> | Readonly<{ risk: number }>>(size: S, asked: number, atFirst: number): S | Readonly<{ coins: number }> {
  if ('coins' in size) return size;
  return positive(asked) && positive(atFirst) && atFirst > asked ? { coins: asked } : size;
}

/** The next step of a chase, from what it knows now. */
export function nextStep(at: ChaseNow): ChaseStep {
  const { plan } = at;
  const left = remaining(plan.total, at.filled, plan.szDecimals);
  if (left === '0') return { kind: 'done' };
  const target = chasePrice(plan.side, at.bestBid, at.bestAsk, plan.cap, plan.szDecimals);
  /* A part fill can leave less than Hyperliquid's $10: no order opening it would be taken, so nothing is moved or taken —
     the order resting now (its size is all that is left) stays, and the chase ends. What only reduces has no minimum. */
  const price = at.resting ?? target;
  if (!plan.reduceOnly && price !== null && Number(left) * price < MIN_ORDER_USD - 1e-9) return { kind: 'short' };
  if (plan.takeAt !== null && at.now >= plan.takeAt) return { kind: 'take', size: left };
  if (target === null) return { kind: 'wait' };
  if (at.resting === null) return at.now - at.lastMoveAt >= MOVE_EVERY_MS ? { kind: 'place', price: wirePrice(target, plan.szDecimals), size: left } : { kind: 'wait' };
  /* Only when the book went past it: a buy outbid, a sell undercut. At the best already, or held at the worst price, it waits. */
  const behind = plan.side === 'long' ? target > at.resting : target < at.resting;
  if (!behind) return { kind: 'wait' };
  if (at.now - at.lastMoveAt < MOVE_EVERY_MS) return { kind: 'wait' };
  /* Out of moves: with «take the rest» still to come it rests where it is until then; without, it stops. */
  if (at.moves >= MAX_MOVES) return plan.takeAt !== null ? { kind: 'wait' } : { kind: 'stop', code: 'MOVES' };
  return { kind: 'move', price: wirePrice(target, plan.szDecimals), size: left };
}

/** Whether what is left can no longer go as an order of its own: under Hyperliquid's $10 at this price — what only reduces has no minimum. */
export function underMinimum(plan: Pick<ChasePlan, 'reduceOnly'>, left: string, price: number | null): boolean {
  return !plan.reduceOnly && price !== null && Number(left) > 0 && Number(left) * price < MIN_ORDER_USD - 1e-9;
}

/** The price «Take the rest» goes with: the market's with slippage, never past the chase's worst price. */
export function takePrice(side: ChaseSide, marketLimit: number, cap: number, szDecimals: number): string {
  return wirePrice(side === 'long' ? Math.min(marketLimit, cap) : Math.max(marketLimit, cap), szDecimals);
}

/** What an order of the chase filled, by Hyperliquid's word on it: its first size less what still rests. */
export function filledOf(order: Readonly<{ originalSize: number; size: number; status: string }>): number {
  if (order.status === 'filled') return order.originalSize;
  return Math.max(0, order.originalSize - order.size);
}

/**
 * A post-only order that would have taken: Hyperliquid's words for it, or RXN's own check before it goes (the price at or
 * past a middle read a moment after the book's top — Balanced's first order met it). Placed again at the next
 * price, never taken; nothing was sent on RXN's refusal.
 */
export function crossed(detail: string | null | undefined, problems: readonly string[] = []): boolean {
  return problems.includes('POST_ONLY_CROSSES') || (typeof detail === 'string' && /post only|would have immediately matched/i.test(detail));
}
