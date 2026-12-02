/**
 * Demo's spot account for the pro order book: a paper balance in dollars and the coins bought with it, the
 * limits resting on each pair, and how they fill — nothing of it leaves the page. The perpetuals' Demo is Practice's own
 * paper account; spot has none, so the order book keeps this one, by the same rules as the venue's spot:
 *
 * - **A post-only limit** reserves what it would spend — a buy its dollars, a sale its coins — and fills once a trade
 *   prints through its price, or prints at it from the other side (a sale into the bids at a buy's price); it pays the
 *   maker's rate.
 * - **An order at the market** walks the other side of the book and pays the taker's rate; one the book cannot fill whole
 *   is refused, as an immediate-or-cancel order would leave the rest.
 * - **A sale** needs the coins (spot cannot go short); a buy, the dollars.
 * - **The entry** of the coins held is their average price, fees apart (they come off the dollars), as the venue states
 *   a position's entry: what the order book's line shows.
 *
 * Pure: every function takes the account and returns a new one. Relative imports only, so `node --test` imports it.
 */

import type { DomSide } from "./dom.ts";
import { HYPERLIQUID_SPOT_RATES } from "./spot-rates.ts";

/** Demo's spot dollars at the start. */
export const PAPER_SPOT_START = 10_000;

export type PaperSpotOrder = Readonly<{ oid: number; coin: string; side: DomSide; price: number; size: number }>;
export type PaperHeld = Readonly<{ coins: number; cost: number }>;
/**
 * A fill of the paper account, kept for the desk's day (`desk-risk.ts`): when, the order it was (null for an
 * order at the market), the pair, side, coins and price, the fee in dollars, and what a sale realised against the coins'
 * average cost — 0 for a buy.
 */
export type PaperSpotFill = Readonly<{ time: number; oid: number | null; coin: string; side: DomSide; price: number; size: number; fee: number; realised: number }>;
export type PaperSpot = Readonly<{
  usd: number;
  held: Readonly<Record<string, PaperHeld>>;
  orders: readonly PaperSpotOrder[];
  next: number;
  /** The newest fills, oldest first (at most `FILLS_KEPT`): written only when a fill is booked with its time. */
  fills?: readonly PaperSpotFill[];
}>;

/** The paper fills kept: more than any day of a scalper's clicks needs, little for a device to keep. */
export const FILLS_KEPT = 500;

export type PaperRates = Readonly<{ taker: number; maker: number }>;
export const PAPER_RATES: PaperRates = HYPERLIQUID_SPOT_RATES;

export function paperSpot(usd: number = PAPER_SPOT_START): PaperSpot {
  return { usd, held: {}, orders: [], next: 1 };
}

export type PaperRefusal = "NO_PRICE" | "NO_SIZE" | "NOT_ENOUGH" | "NO_COINS" | "THIN" | "NO_ORDER";
export type PaperAnswer = Readonly<{ ok: true; state: PaperSpot; oid?: number }> | Readonly<{ ok: false; reason: PaperRefusal; state: PaperSpot }>;

const positive = (value: number): boolean => Number.isFinite(value) && value > 0;

/** What an order at the market gets from one side of the book, best level first: the coins it fills and their cost. */
export function walk(levels: readonly Readonly<{ price: number; size: number }>[], coins: number): Readonly<{ coins: number; cost: number; exhausted: boolean }> {
  let got = 0;
  let cost = 0;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    const left = coins - got;
    if (!(left > 1e-12)) break;
    const take = Math.min(level.size, left);
    got += take;
    cost += take * level.price;
  }
  return { coins: got, cost, exhausted: coins - got > 1e-12 };
}
const no = (state: PaperSpot, reason: PaperRefusal): PaperAnswer => ({ ok: false, reason, state });

/** The dollars free: the balance less what resting buys reserve. */
export function freeUsd(state: PaperSpot): number {
  return state.usd - state.orders.reduce((sum, o) => sum + (o.side === "buy" ? o.price * o.size : 0), 0);
}

/** A pair's coins free: those held less what resting sales reserve. */
export function freeCoins(state: PaperSpot, coin: string): number {
  return (state.held[coin]?.coins ?? 0) - state.orders.reduce((sum, o) => sum + (o.coin === coin && o.side === "sell" ? o.size : 0), 0);
}

/** A fill written into the account's list when its time is known: the newest `FILLS_KEPT` kept. */
function logged(state: PaperSpot, fill: PaperSpotFill | null): PaperSpot {
  if (!fill) return state;
  const fills = [...(state.fills ?? []), fill];
  return { ...state, fills: fills.length > FILLS_KEPT ? fills.slice(fills.length - FILLS_KEPT) : fills };
}

/**
 * A fill booked: dollars and coins moved, the fee paid in dollars, the coins' cost at their price kept (a sale takes its
 * share of the cost off). With its time (`at`), the fill is written into the account's list with what a sale realised.
 */
function booked(state: PaperSpot, coin: string, side: DomSide, size: number, price: number, rate: number, at?: number, oid: number | null = null): PaperSpot {
  const notional = size * price;
  const fee = notional * rate;
  const was = state.held[coin] ?? { coins: 0, cost: 0 };
  const fill = (realised: number): PaperSpotFill | null => (typeof at === "number" && Number.isFinite(at) ? { time: at, oid, coin, side, price, size, fee, realised } : null);
  if (side === "buy") {
    const held = { coins: was.coins + size, cost: was.cost + notional };
    return logged({ ...state, usd: state.usd - notional - fee, held: { ...state.held, [coin]: held } }, fill(0));
  }
  const share = was.coins > 0 ? Math.min(1, size / was.coins) : 0;
  const left = { coins: Math.max(0, was.coins - size), cost: Math.max(0, was.cost * (1 - share)) };
  const held = { ...state.held };
  if (left.coins <= 1e-12) delete held[coin];
  else held[coin] = left;
  /* What the sale made against the average cost of the coins it sold, fees apart. */
  const realised = notional - was.cost * share;
  return logged({ ...state, usd: state.usd + notional - fee, held }, fill(realised));
}

/** A post-only limit placed: refused without the dollars (a buy) or the coins (a sale) free for it. */
export function placeLimit(state: PaperSpot, order: Readonly<{ coin: string; side: DomSide; price: number; size: number }>): PaperAnswer {
  if (!positive(order.price)) return no(state, "NO_PRICE");
  if (!positive(order.size)) return no(state, "NO_SIZE");
  if (order.side === "buy" && order.price * order.size > freeUsd(state) + 1e-9) return no(state, "NOT_ENOUGH");
  if (order.side === "sell" && order.size > freeCoins(state, order.coin) + 1e-12) return no(state, "NO_COINS");
  const oid = state.next;
  return { ok: true, oid, state: { ...state, orders: [...state.orders, { oid, ...order }], next: oid + 1 } };
}

/** An order at the market: the other side's levels walked for `size` coins at the taker's rate; refused where they run out. */
export function placeMarket(state: PaperSpot, order: Readonly<{ coin: string; side: DomSide; size: number; levels: readonly Readonly<{ price: number; size: number }>[] }>, rates: PaperRates = PAPER_RATES, at?: number): PaperAnswer {
  if (!positive(order.size)) return no(state, "NO_SIZE");
  if (order.side === "sell" && order.size > freeCoins(state, order.coin) + 1e-12) return no(state, "NO_COINS");
  const met = walk(order.levels, order.size);
  if (met.exhausted || !(met.coins > 0)) return no(state, "THIN");
  const price = met.cost / met.coins;
  if (order.side === "buy" && met.cost * (1 + rates.taker) > freeUsd(state) + 1e-9) return no(state, "NOT_ENOUGH");
  return { ok: true, state: booked(state, order.coin, order.side, met.coins, price, rates.taker, at) };
}

export function cancel(state: PaperSpot, oid: number): PaperAnswer {
  if (!state.orders.some((o) => o.oid === oid)) return no(state, "NO_ORDER");
  return { ok: true, state: { ...state, orders: state.orders.filter((o) => o.oid !== oid) } };
}

/** A resting order moved: the same size at a new price, under a new id — as cancelling and placing again. */
export function move(state: PaperSpot, oid: number, price: number): PaperAnswer {
  const order = state.orders.find((o) => o.oid === oid);
  if (!order) return no(state, "NO_ORDER");
  const gone = cancel(state, oid);
  return placeLimit(gone.state, { coin: order.coin, side: order.side, price, size: order.size });
}

/**
 * A trade printed on a pair: each resting limit it reaches fills whole at its own price at the maker's rate — a buy once
 * the print is under its price, or at it from a sale; a sale once the print is over its price, or at it from a buy.
 */
export function onPrint(state: PaperSpot, coin: string, print: Readonly<{ price: number; side: DomSide; time?: number }>, rates: PaperRates = PAPER_RATES): Readonly<{ state: PaperSpot; filled: readonly PaperSpotOrder[] }> {
  let next = state;
  const filled: PaperSpotOrder[] = [];
  for (const order of state.orders) {
    if (order.coin !== coin) continue;
    const reached = order.side === "buy" ? print.price < order.price || (print.price === order.price && print.side === "sell") : print.price > order.price || (print.price === order.price && print.side === "buy");
    if (!reached) continue;
    next = { ...next, orders: next.orders.filter((o) => o.oid !== order.oid) };
    next = booked(next, coin, order.side, order.size, order.price, rates.maker, print.time, order.oid);
    filled.push(order);
  }
  return { state: next, filled };
}

/** The coins held on a pair as a position: their count and average cost a coin; null with none. */
export function heldAsPosition(state: PaperSpot, coin: string): Readonly<{ size: number; entry: number }> | null {
  const held = state.held[coin];
  if (!held || !(held.coins > 0)) return null;
  return { size: held.coins, entry: held.cost / held.coins };
}
