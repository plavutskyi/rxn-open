/**
 * Whether an order can open anything, told before anything else is asked of it: from the position held and
 * the order alone — no market's terms, no fees, no book — so a way out (a close, a reduce) is known as one at once, even
 * while the rest of the page is still being read. The size is taken at its largest: fees only ever make an order
 * smaller, so an order whose largest size stays within the position it works against only reduces it. Where the size
 * cannot be told (a size in dollars with no price yet), the order counts as one that may open — the person's own rules
 * are then asked of it as of any other.
 *
 * Pure: relative imports only, so `node --test` imports this module directly.
 */

import { orderSizeWanted, type SizeWay } from "./order-size.ts";
import { orderOpens } from "./venue-rules.ts";

export type OpensAsk = Readonly<{
  /** The position held on the order's market, signed coins (above zero long); 0 — none; null — the account is not read yet. */
  held: number | null;
  side: "long" | "short";
  type: "market" | "limit" | "stop" | "trailing";
  reduceOnly: boolean;
  /** The size as typed: the dollars it may take (margin), coins (size), or the loss at its stop (risk). */
  way: SizeWay;
  amount: number | null;
  /** A limit's price; a stop-limit's limit. */
  price?: number | null;
  /** A stop's trigger. */
  trigger?: number | null;
  /** A stop fills at the market once it fires (true when not said). */
  stopMarket?: boolean;
  /** The middle of the book now: a market order's price. */
  mid?: number | null;
  leverage: number;
  /** The stop a size by risk loses at. */
  sl?: number | null;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The price the order is worked out at, as the ticket takes it; null — not known yet. */
function priceOf(ask: OpensAsk): number | null {
  if (ask.type === "market" || ask.type === "trailing") return positive(ask.mid) ? ask.mid : null;
  if (ask.type === "limit") return positive(ask.price) ? ask.price : null;
  if (!positive(ask.trigger)) return null;
  if (ask.stopMarket !== false) return ask.trigger;
  return positive(ask.price) ? ask.price : null;
}

/** The most coins the order can come to: its size with no fee taken; null — it cannot be told yet. */
export function coinsAtMost(ask: OpensAsk): number | null {
  if (ask.way === "size") return positive(ask.amount) ? ask.amount : 0;
  const entry = priceOf(ask);
  if (entry === null) return null;
  const wanted = orderSizeWanted({ way: ask.way, amount: ask.amount, entry, leverage: Math.max(1, Math.floor(ask.leverage)), openRate: 0, exitRate: 0, sl: ask.sl ?? null });
  return wanted.problem ? null : wanted.coins;
}

/**
 * Whether the order may open or add: false only where it surely does not — it carries reduce-only, it trails a position
 * (a trailing stop only closes), or it works against the position held and its largest size stays within it.
 */
export function mayOpen(ask: OpensAsk): boolean {
  if (ask.reduceOnly || ask.type === "trailing") return false;
  if (ask.held === null) return true;
  if (!(Math.abs(ask.held) > 0) || ask.held > 0 === (ask.side === "long")) return true;
  const coins = coinsAtMost(ask);
  if (coins === null) return true;
  return orderOpens({ held: ask.held, isBuy: ask.side === "long", size: coins, reduceOnly: false });
}
