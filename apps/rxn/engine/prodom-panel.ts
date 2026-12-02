/**
 * The trade panel of the pro order book: the buttons a scalper's terminal keeps beside the ladder — buy and sell
 * at the market, buy at the best bid and sell at the best ask, cancel the bids, the asks or all, and the position's box
 * with its size, average entry and result. Every button is one plan of the book's own rules (`prodom.ts`): the same
 * sizes, the same refusals, the same post-only limits — nothing a click on a row could not send.
 *
 * - **BUY MKT / SELL MKT** — an order at the market of the size picked, counted at the other side's best (what it meets).
 *   It opens or adds; it is never reduce-only.
 * - **BUY LMT / SELL LMT** — a post-only limit joining the best bid (a buy) or the best ask (a sale): it waits in the book.
 * - **Cancel bids / asks / all** — the person's resting limits of that side, and stops that open a position of that side;
 *   never a take-profit or a stop-loss guarding the position.
 * - **CLOSE / Reverse** are `closePlan` and `reversePlan`: one order each.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { domPnl, type DomSide } from "./dom.ts";
import { bookRefusal, priceOnTick, priceText, sizeAt, type ProBook, type ProMarket, type ProOrder, type ProPlan, type ProPosition, type QuickSize } from "./prodom.ts";

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The panel's order buttons. */
export const PANEL_ORDERS = ["buyMarket", "sellMarket", "buyLimit", "sellLimit"] as const;
export type PanelOrder = (typeof PANEL_ORDERS)[number];

/** The side a panel order trades. */
export const panelSide = (act: PanelOrder): DomSide => (act === "buyMarket" || act === "buyLimit" ? "buy" : "sell");

/**
 * The plan of a panel order button: at the market meeting the other side's best, or a post-only limit joining its own
 * side's best — of the quick size, never from an old book, never under the minimum.
 */
export function panelPlan(act: PanelOrder, input: Readonly<{ book: ProBook | null; quick: QuickSize; market: ProMarket }>): ProPlan {
  const stale = bookRefusal(input.book);
  if (stale) return { kind: "refuse", reason: stale };
  const book = input.book as ProBook;
  const side = panelSide(act);
  const { kind, szDecimals } = input.market;
  if (act === "buyMarket" || act === "sellMarket") {
    const meets = side === "buy" ? book.ask : book.bid;
    if (!positive(meets)) return { kind: "refuse", reason: "NO_PRICE" };
    const sized = sizeAt(input.quick, meets, szDecimals);
    return sized ? { kind: "market", side, price: meets, size: sized.size, usd: sized.usd, reduceOnly: false } : { kind: "refuse", reason: "MINIMUM" };
  }
  /* A limit joins its own side's best: a buy at the bid, a sale at the ask — it never takes. */
  const best = side === "buy" ? book.bid : book.ask;
  if (!positive(best)) return { kind: "refuse", reason: "NO_PRICE" };
  const on = priceOnTick(best, kind, szDecimals, side === "buy" ? "down" : "up");
  if (!positive(on)) return { kind: "refuse", reason: "NO_PRICE" };
  const sized = sizeAt(input.quick, on, szDecimals);
  if (!sized) return { kind: "refuse", reason: "MINIMUM" };
  return { kind: "limit", side, price: priceText(on, kind, szDecimals), size: sized.size, usd: sized.usd };
}

/** A stop resting on the market as the panel weighs it for a cancel. */
export type PanelStop = Readonly<{ oid: number; kind: "stop" | "tp" | "sl"; side: DomSide }>;

/**
 * What Cancel bids (`buy`), Cancel asks (`sell`) or Cancel all (`null`) takes off: the resting limits of that side and the
 * stops that open one — a take-profit or a stop-loss keeps guarding the position. Each order once, in the list's order.
 */
export function panelCancelOids(orders: readonly ProOrder[], stops: readonly PanelStop[], side: DomSide | null): readonly number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  const add = (oid: number) => {
    if (seen.has(oid)) return;
    seen.add(oid);
    out.push(oid);
  };
  for (const o of orders) if (side === null || o.side === side) add(o.oid);
  for (const s of stops) if (s.kind === "stop" && (side === null || s.side === side)) add(s.oid);
  return out;
}

/** The position's box: side and coins, the average entry, the result before and after the closing fee and funding. */
export type PositionBox = Readonly<{
  side: "long" | "short";
  /** Coins held, always above zero. */
  size: number;
  entry: number;
  /** The price a close would get now: a long sells into the bid, a short buys from the ask. */
  at: number;
  /** What the price moved is worth on the position, dollars. */
  pnl: number;
  /** `pnl` in percent of what the position cost at its entry. */
  pct: number;
  /** What closing it all now leaves: `pnl` less the closing fee and the funding paid. */
  net: number;
}>;

/** The box of a position; null without one, without its entry, or with no price on the side it would close into. */
export function positionBox(position: ProPosition | null, top: Readonly<{ bid: number | null; ask: number | null }>, exitRate: number): PositionBox | null {
  if (!position || position.size === 0 || !positive(position.entry)) return null;
  const long = position.size > 0;
  const at = long ? top.bid : top.ask;
  if (!positive(at)) return null;
  const size = Math.abs(position.size);
  const pnl = (long ? at - position.entry : position.entry - at) * size;
  const net = domPnl(position, at, exitRate);
  if (net === null) return null;
  return { side: long ? "long" : "short", size, entry: position.entry, at, pnl, pct: (pnl / (size * position.entry)) * 100, net };
}

/* ---------------------------------------------------- what an order ties up -- */

/**
 * What an order of a worth ties up at a leverage: its initial margin, dollars — the worth itself at 1×, a twentieth of it
 * at 20×. Null for a worth or a leverage that is no number above zero. A spot order ties up its whole worth: leverage 1.
 */
export function orderMargin(usd: number, leverage: number): number | null {
  if (!positive(usd) || !positive(leverage)) return null;
  return usd / leverage;
}

/**
 * How many dollars the free balance is short of an order's margin: 0 — it is enough; null — one of the two is not known,
 * and nothing is said. A cent's rounding is not a lack.
 */
export function marginLack(margin: number | null, free: number | null): number | null {
  if (margin === null || free === null || !Number.isFinite(margin) || !Number.isFinite(free)) return null;
  const lack = margin - Math.max(0, free);
  return lack > 0.005 ? lack : 0;
}
