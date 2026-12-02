/**
 * The smart order: one order, three ways to meet the book — Passive, Balanced, Urgent — and the
 * full price of each for this size on the live book, so the difference is seen before the button. Nothing new goes to
 * Hyperliquid: each way is an order RXN already sends.
 *
 * - **Passive** — one post-only limit at the best price of its own side: a buy at the best bid, a sell at the best ask
 *   (`passivePrice`). It waits in the book: Hyperliquid's maker fee, RXN's rate on post-only placed by hand. It may never
 *   fill — the price can move away and leave it waiting.
 * - **Balanced** — a chase: post-only at the best price of its side, moved there as the book goes past it, up
 *   to its worst price; after `BALANCED_TAKE_AFTER_S` what is left goes at the market, within that same worst price.
 *   Its resting orders pay the maker fee and RXN's rate on an algorithm's post-only; what it takes pays
 *   the taker fee and RXN's rate on an order that takes. So its price is a range: all of it resting at the best price
 *   now, or all of it taken at the end on this book. A market gone past its worst price leaves the rest unfilled.
 * - **Urgent** — the ticket's market order as it is today: an immediate-or-cancel limit 2 % from the middle
 *   (`MARKET_SLIPPAGE`), walking the book now — the taker fee and RXN's rate on an order that takes.
 *
 * Counted the way the ticket's full price counts (`lib/trading/full-price.ts`), never better than the order
 * will meet: a size the visible book does not hold within the way's own bound is «too thin», no figure extrapolated; a
 * price better than the middle counts as none, never a gain; fees are taken on what fills, at the fill price; a rate
 * not known is no figure rather than a kinder one. The engine imports nothing outside its folder, so its walk of the
 * book is its own; the app's test holds both counts equal (`lib/trading/smart-order.test.mjs`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { priceStep } from "./price-step.ts";
import { MARKET_SLIPPAGE, marketLimitPrice, wirePrice } from "./market.ts";

/** The three ways, in the order the ticket shows them: the cheapest and least sure first. */
export const FILL_WAYS = ["passive", "balanced", "urgent"] as const;
export type FillWay = (typeof FILL_WAYS)[number];

/** The way until the person picks one: the market order the ticket has always sent — it never changes by itself. */
export const DEFAULT_FILL_WAY: FillWay = "urgent";

/** Seconds after which Balanced takes what is left at the market — one of the chase's own choices. */
export const BALANCED_TAKE_AFTER_S = 30;

/** A way as remembered on a device, or read from anywhere else; anything that is not one is the default. */
export function fillWayOf(value: unknown): FillWay {
  return (FILL_WAYS as readonly unknown[]).includes(value) ? (value as FillWay) : DEFAULT_FILL_WAY;
}

/** A price and the coins there; the best level of a side first. */
export type SmartLevel = Readonly<{ price: number; size: number }>;
export type SmartBook = Readonly<{ bids: readonly SmartLevel[]; asks: readonly SmartLevel[] }>;

export type SmartRates = Readonly<{
  /** Hyperliquid's rates on this market, fractions — a HIP-3 market's own already. */
  takerRate: number;
  makerRate: number;
  /** RXN's rate on post-only placed by hand, a fraction. */
  rxnPostOnly: number;
  /** RXN's rate on the post-only orders an algorithm rests. */
  rxnAlgoRest: number;
  /** RXN's rate on an order that takes. */
  rxnTake: number;
}>;

export type SmartInput = Readonly<{
  side: "long" | "short";
  /** The order's size, the same for every way. */
  coins: number;
  book: SmartBook | null;
  /** The middle a market order's bound is taken from — the one it is sent with; null — the book's own. */
  orderMid: number | null;
  szDecimals: number;
  /** Balanced's worst price — the chase's own (1 % past the best price of its side, `lib/trading/algo/chase.ts`). */
  cap: number | null;
  /** The market's middle the ticket checks a post-only against (`market.mid`); null — the book's own. */
  marketMid?: number | null;
  rates: SmartRates;
}>;

/** What one outcome of a way costs: its average price, the slippage from the middle and both fees — all in. */
export type WayCost = Readonly<{
  /** The average price of what fills. */
  price: number;
  slippageUsd: number;
  slippageBps: number;
  hyperliquidUsd: number;
  hyperliquidBps: number;
  /** Whether Hyperliquid's fee is all maker. */
  maker: boolean;
  rxnUsd: number;
  rxnBps: number;
  allInUsd: number;
  allInBps: number;
}>;

/** How sure the way is to fill: now; in part only after a wait (Balanced); maybe never (Passive). */
export type FillRisk = "now" | "after" | "mayNot";

export type WayPrice =
  | Readonly<{
      way: FillWay;
      ok: true;
      /** The cheaper outcome on this book, and the dearer one; the same for a way with one outcome. */
      low: WayCost;
      high: WayCost;
      /** The price it never goes past: its own (Passive), its worst (Balanced), the market order's limit (Urgent). */
      bound: number;
      risk: FillRisk;
    }>
  /* PAST_CAP: Balanced's worst price stands inside the spread — the other side's best is already past it, nothing to take. */
  | Readonly<{ way: FillWay; ok: false; why: "NO_BOOK" | "NO_SIZE" | "NO_RATE" | "THIN" | "PAST_CAP" }>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The middle of the book: half-way between its best bid and best ask; null without both, or with the two crossed. */
export function smartMid(book: SmartBook | null): number | null {
  const bid = book?.bids[0]?.price;
  const ask = book?.asks[0]?.price;
  return positive(bid) && positive(ask) && ask > bid ? (bid + ask) / 2 : null;
}

/** One side of the book walked for `coins`, best level first, never past `bound`: the coins it holds there and their cost. */
function walk(levels: readonly SmartLevel[], coins: number, isBuy: boolean, bound: number): Readonly<{ coins: number; cost: number }> {
  let left = coins;
  let cost = 0;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    if (isBuy ? level.price > bound : level.price < bound) break;
    const take = Math.min(left, level.size);
    cost += take * level.price;
    left -= take;
    if (left <= coins * 1e-12) return { coins, cost };
  }
  return { coins: coins - left, cost };
}

/** Every coin filled at `price`, at these rates, counted from the middle. */
function costAt(mid: number, coins: number, price: number, isBuy: boolean, hyperliquidRate: number, rxnRate: number, maker: boolean): WayCost {
  const base = coins * mid;
  const filled = coins * price;
  const slippageUsd = coins * Math.max(0, isBuy ? price - mid : mid - price);
  const hyperliquidUsd = filled * hyperliquidRate;
  const rxnUsd = filled * Math.max(0, rxnRate);
  const allInUsd = slippageUsd + hyperliquidUsd + rxnUsd;
  const bps = (usd: number) => (usd / base) * 10_000;
  return { price, slippageUsd, slippageBps: bps(slippageUsd), hyperliquidUsd, hyperliquidBps: bps(hyperliquidUsd), maker, rxnUsd, rxnBps: bps(rxnUsd), allInUsd, allInBps: bps(allInUsd) };
}

/** Taking all of it now, never past `bound`: its average on this book; null when the book does not hold it there. */
function takeNow(book: SmartBook, coins: number, isBuy: boolean, bound: number): number | null {
  const walked = walk(isBuy ? book.asks : book.bids, coins, isBuy, bound);
  return walked.coins < coins * (1 - 1e-12) ? null : walked.cost / coins;
}

/** The limit of the ticket's market order for this side: 2 % from the middle it is sent with, as Hyperliquid takes it. */
export function urgentBound(side: "long" | "short", mid: number, szDecimals: number): number {
  return Number(marketLimitPrice(mid, side === "long", szDecimals, MARKET_SLIPPAGE));
}

/**
 * Where Passive rests: the best price of its side — but never at or through the market's middle, where the ticket's own
 * check refuses a post-only before it goes (`engine/ticket.ts`, POST_ONLY_CROSSES). A middle a moment behind the book can
 * stand at the best bid: then it waits one step inside that middle, still never past the best price. Null without a book.
 */
export function passivePrice(side: "long" | "short", bid: number | null, ask: number | null, mid: number | null, szDecimals: number): number | null {
  if (!positive(bid) || !positive(ask) || ask <= bid) return null;
  const isBuy = side === "long";
  const own = isBuy ? bid : ask;
  if (!positive(mid) || (isBuy ? own < mid : own > mid)) return own;
  const step = priceStep(mid, szDecimals);
  if (!(step > 0)) return null;
  let inside = isBuy ? Math.floor(mid / step + 1e-9) * step : Math.ceil(mid / step - 1e-9) * step;
  if (isBuy ? inside >= mid - step * 1e-9 : inside <= mid + step * 1e-9) inside += isBuy ? -step : step;
  if (!positive(inside)) return null;
  const price = Number(wirePrice(inside, szDecimals));
  return isBuy ? Math.min(price, own) : Math.max(price, own);
}

/**
 * How far Passive's price may move between the row drawn and the press and still go: past both — more steps of
 * Hyperliquid's price than these, and more basis points than these — the cost the person read is no longer the cost, and
 * nothing is sent. Steps alone would stop BTC, a dollar a step, at half a basis point; points alone, a coin whose step is a
 * basis point, at two steps.
 */
export const PASSIVE_DRIFT_STEPS = 5;
export const PASSIVE_DRIFT_BPS = 2;

/** Whether Passive's price moved from the one shown past what a press still sends (`PASSIVE_DRIFT_STEPS`, `PASSIVE_DRIFT_BPS`). */
export function passiveMoved(price: number | null, shown: number | null, szDecimals: number): boolean {
  if (!positive(price) || !positive(shown)) return true;
  return stepsApart(price, shown, szDecimals) > PASSIVE_DRIFT_STEPS && (Math.abs(price - shown) / shown) * 10_000 > PASSIVE_DRIFT_BPS;
}

/** Two prices apart, in steps of Hyperliquid's price at the dearer one (five significant figures); Infinity without both. */
export function stepsApart(a: number | null, b: number | null, szDecimals: number): number {
  if (!positive(a) || !positive(b)) return Number.POSITIVE_INFINITY;
  const step = priceStep(Math.max(a, b), szDecimals);
  return step > 0 ? Math.round(Math.abs(a - b) / step) : Number.POSITIVE_INFINITY;
}

/** One way's full price for this order on this book. */
export function wayPrice(way: FillWay, input: SmartInput): WayPrice {
  const { side, coins, book, rates } = input;
  if (!positive(coins)) return { way, ok: false, why: "NO_SIZE" };
  /* A rate not known is not zero: no figure rather than a kinder one. */
  if (![rates.takerRate, rates.makerRate, rates.rxnPostOnly, rates.rxnAlgoRest, rates.rxnTake].every(Number.isFinite)) return { way, ok: false, why: "NO_RATE" };
  const mid = smartMid(book);
  if (mid === null || !book) return { way, ok: false, why: "NO_BOOK" };
  const isBuy = side === "long";
  /* The best price of its own side: where a post-only order waits first. */
  const own = isBuy ? book.bids[0]!.price : book.asks[0]!.price;
  const market = urgentBound(side, positive(input.orderMid) ? input.orderMid : mid, input.szDecimals);

  if (way === "passive") {
    const at = passivePrice(side, book.bids[0]!.price, book.asks[0]!.price, positive(input.marketMid) ? input.marketMid : null, input.szDecimals);
    if (at === null) return { way, ok: false, why: "NO_BOOK" };
    const rests = costAt(mid, coins, at, isBuy, rates.makerRate, rates.rxnPostOnly, true);
    return { way, ok: true, low: rests, high: rests, bound: at, risk: "mayNot" };
  }
  if (way === "urgent") {
    const average = takeNow(book, coins, isBuy, market);
    if (average === null) return { way, ok: false, why: "THIN" };
    const takes = costAt(mid, coins, average, isBuy, rates.takerRate, rates.rxnTake, false);
    return { way, ok: true, low: takes, high: takes, bound: market, risk: "now" };
  }
  const cap = input.cap;
  if (!positive(cap)) return { way, ok: false, why: "NO_BOOK" };
  /* A spread wider than its worst price: the other side's best is past it, and the take at the end has nothing to reach. */
  const other = isBuy ? book.asks[0]!.price : book.bids[0]!.price;
  if (isBuy ? other > cap : other < cap) return { way, ok: false, why: "PAST_CAP" };
  /* It rests at the best price of its side, never past its worst; what it takes at the end goes no further either. */
  const restsAt = isBuy ? Math.min(own, cap) : Math.max(own, cap);
  const takeBound = isBuy ? Math.min(market, cap) : Math.max(market, cap);
  const average = takeNow(book, coins, isBuy, takeBound);
  if (average === null) return { way, ok: false, why: "THIN" };
  const rests = costAt(mid, coins, restsAt, isBuy, rates.makerRate, rates.rxnAlgoRest, true);
  const takes = costAt(mid, coins, average, isBuy, rates.takerRate, rates.rxnTake, false);
  const [low, high] = rests.allInUsd <= takes.allInUsd ? [rests, takes] : [takes, rests];
  return { way, ok: true, low, high, bound: cap, risk: "after" };
}

/** The three ways' full prices for this order on this book, in the ticket's order. */
export function smartPrices(input: SmartInput): readonly WayPrice[] {
  return FILL_WAYS.map((way) => wayPrice(way, input));
}
