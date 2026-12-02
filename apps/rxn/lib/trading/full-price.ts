/**
 * The full price of an order before the button: what filling this size against the live book costs beyond the
 * middle — the average fill from walking the book level by level, the slippage from the middle — and both fees on what
 * fills: Hyperliquid's at the person's rate (taker for what takes, maker for what rests) and RXN's builder rate. All in,
 * in basis points of the size at the middle and in dollars.
 *
 * Never better than what the order will meet:
 * - a size the visible book does not hold (Hyperliquid shows 20 levels a side), or does not hold within the order's own
 *   price bound (a market order goes as an IOC limit 2 % from the middle, rounded as it is sent), is «too thin» — no
 *   figure is extrapolated;
 * - a fill better than the middle counts as none (a crossed or stale level is not a gift);
 * - what rests counts the distance from the middle to its price when that price is the worse one, never a gain — rung by
 *   rung for a scale;
 * - a chase follows the book up to its worst price, and may take the rest at the market: it is counted at that worst
 *   price, and with «take» at the rates of an order that takes;
 * - fees are taken on what fills at the fill price, as Hyperliquid takes them, not on the middle;
 * - a post-only order the book would cross is refused by Hyperliquid: no price.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { MARKET_SLIPPAGE, marketLimitPrice, wirePrice } from '../../engine/market.ts';
import { personRates, type PersonRates } from '../../engine/person-rates.ts';
import { TRIGGER_SLIPPAGE } from '../../engine/ticket.ts';
import { hyperliquidRateOn, type DepthBook, type DepthLevel, type QuoteMarket } from './tools/quote.ts';

/** The sizes a ticket compares, in dollars at the middle. */
export const COMPARE_USD = [1_000, 100_000, 1_000_000] as const;

/** A price and the coins resting there. */
export type Rung = Readonly<{ price: number; coins: number }>;

/**
 * How an order meets the book: it takes up to `bound` (the worst price it accepts; null — any visible level); it is a
 * limit at `price` that takes what the book offers at that price or better and rests the rest; or it only rests, at its
 * rungs — refused when one would cross the book, unless it `follows` the book (a chase, priced at its worst price).
 */
export type Meeting =
  | Readonly<{ kind: 'take'; bound: number | null }>
  | Readonly<{ kind: 'limit'; price: number }>
  | Readonly<{ kind: 'rest'; rungs: readonly Rung[]; follows?: boolean }>;

export type FullPriceInput = Readonly<{
  side: 'long' | 'short';
  book: DepthBook | null;
  coins: number;
  how: Meeting;
  /** Hyperliquid's rates on this market as fractions — a HIP-3 market's own already (`hyperliquidRateOn`). */
  takerRate: number;
  makerRate: number;
  /** RXN's builder rate on this order, a fraction: Hyperliquid takes it on every fill of the order, taking or resting. */
  rxnRate: number;
  /** The price the dollars are counted at when it is not the middle now (a stop fills where it fires); null — the middle. */
  at?: number | null;
}>;

export type FullPrice =
  | Readonly<{
      ok: true;
      mid: number;
      coins: number;
      /** The average price of what fills, the resting part at its own price. */
      average: number;
      /** The share of the size that takes liquidity now; the rest rests. */
      taken: number;
      slippageUsd: number;
      slippageBps: number;
      exchangeUsd: number;
      exchangeBps: number;
      /** Whether Hyperliquid's fee is all maker. */
      maker: boolean;
      rxnUsd: number;
      rxnBps: number;
      allInUsd: number;
      allInBps: number;
    }>
  | Readonly<{ ok: false; why: 'NO_BOOK' | 'NO_SIZE' | 'NO_RATE' | 'THIN' | 'CROSSES' }>;

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** The middle of the book: half-way between its best bid and best ask; null without both. */
export function bookMid(book: DepthBook | null): number | null {
  const bid = book?.bids[0]?.price;
  const ask = book?.asks[0]?.price;
  return positive(bid) && positive(ask) && ask > bid ? (bid + ask) / 2 : null;
}

/**
 * Walking one side of the book for `coins`, best level first, never past `bound`: the coins taken and what they cost.
 * `exhausted` — the visible side ran out within the bound (beyond it the book is not known).
 */
export function walkBook(levels: readonly DepthLevel[], coins: number, isBuy: boolean, bound: number | null): Readonly<{ coins: number; cost: number; exhausted: boolean }> {
  let left = coins;
  let cost = 0;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    if (bound !== null && (isBuy ? level.price > bound : level.price < bound)) return { coins: coins - left, cost, exhausted: false };
    const take = Math.min(left, level.size);
    cost += take * level.price;
    left -= take;
    if (left <= coins * 1e-12) return { coins, cost, exhausted: false };
  }
  return { coins: coins - left, cost, exhausted: true };
}

export function fullPrice(input: FullPriceInput): FullPrice {
  const { side, book, coins, how } = input;
  if (!(coins > 0) || !Number.isFinite(coins)) return { ok: false, why: 'NO_SIZE' };
  /* A rate not known is not zero: no figure rather than a kinder one. */
  if (![input.takerRate, input.makerRate, input.rxnRate].every(Number.isFinite)) return { ok: false, why: 'NO_RATE' };
  const mid = bookMid(book);
  if (mid === null || !book) return { ok: false, why: 'NO_BOOK' };
  const isBuy = side === 'long';
  const against = isBuy ? book.asks : book.bids;
  /* How much worse than the middle a price is for this side, in dollars a coin; a better price counts as none. */
  const worse = (price: number) => Math.max(0, isBuy ? price - mid : mid - price);
  const short = (filled: number) => filled < coins * (1 - 1e-12);

  let takenCoins = 0;
  let takenCost = 0;
  let rungs: readonly Rung[] = [];
  if (how.kind === 'take') {
    const walked = walkBook(against, coins, isBuy, how.bound);
    if (short(walked.coins)) return { ok: false, why: 'THIN' };
    takenCoins = coins;
    takenCost = walked.cost;
  } else if (how.kind === 'limit') {
    if (!positive(how.price)) return { ok: false, why: 'NO_BOOK' };
    const walked = walkBook(against, coins, isBuy, how.price);
    /* Every visible level at the price taken and still short: what lies beyond the twentieth level is not known. */
    if (walked.exhausted && short(walked.coins)) return { ok: false, why: 'THIN' };
    takenCoins = walked.coins;
    takenCost = walked.cost;
    if (short(walked.coins)) rungs = [{ price: how.price, coins: coins - walked.coins }];
  } else {
    if (how.rungs.length === 0 || how.rungs.some((r) => !positive(r.price) || !positive(r.coins))) return { ok: false, why: 'NO_SIZE' };
    const best = against[0]?.price;
    if (!how.follows && positive(best) && how.rungs.some((r) => (isBuy ? r.price >= best : r.price <= best))) return { ok: false, why: 'CROSSES' };
    rungs = how.rungs;
  }

  const restCoins = rungs.reduce((sum, r) => sum + r.coins, 0);
  const restCost = rungs.reduce((sum, r) => sum + r.coins * r.price, 0);
  const restWorse = rungs.reduce((sum, r) => sum + r.coins * worse(r.price), 0);
  const filledCoins = takenCoins + restCoins;
  const takenAverage = takenCoins > 0 ? takenCost / takenCoins : 0;
  const scale = positive(input.at) ? input.at / mid : 1;
  const base = filledCoins * mid * scale;
  const slippageUsd = (takenCoins * worse(takenAverage) + restWorse) * scale;
  const filledUsd = (takenCost + restCost) * scale;
  const exchangeUsd = (takenCost * input.takerRate + restCost * input.makerRate) * scale;
  const rxnUsd = filledUsd * Math.max(0, input.rxnRate);
  const allInUsd = slippageUsd + exchangeUsd + rxnUsd;
  const bps = (usd: number) => (usd / base) * 10_000;
  return {
    ok: true,
    mid,
    coins: filledCoins,
    average: (takenCost + restCost) / filledCoins,
    taken: takenCoins / filledCoins,
    slippageUsd,
    slippageBps: bps(slippageUsd),
    exchangeUsd,
    exchangeBps: bps(exchangeUsd),
    maker: takenCoins === 0,
    rxnUsd,
    rxnBps: bps(rxnUsd),
    allInUsd,
    allInBps: bps(allInUsd),
  };
}

/** An order as the full price reads it: what kind it is and the prices it names. */
export type PricedOrder = Readonly<
  {
    side: 'long' | 'short';
    coins: number;
    /** The middle a market order's price bound is taken from — the one the order is sent with. */
    orderMid: number | null;
    szDecimals: number;
  } & (
    | Readonly<{ type: 'market' }>
    | Readonly<{ type: 'limit'; tif: 'Gtc' | 'Ioc' | 'Alo'; price: number | null }>
    /** A stop: its trigger, and a stop-limit's limit. */
    | Readonly<{ type: 'stop'; trigger: number | null; stopMarket: boolean; price: number | null }>
    /** A chase: its worst price, and whether it takes what is left at the market at the end. */
    | Readonly<{ type: 'chase'; cap: number | null; take: boolean }>
    /** A scale: its rungs, every one post-only. */
    | Readonly<{ type: 'scale'; rungs: readonly Rung[] }>
  )
>;

export type Rates = Readonly<{
  takerRate: number;
  makerRate: number;
  /** RXN's rate on this order. */
  rxnRate: number;
  /** RXN's rate on an order that takes on this market — the sizes compared, a chase's «take». */
  rxnMarketRate: number;
}>;

/**
 * Hyperliquid's rates on a market for this person, fractions: their own (the base until read — `engine/person-rates.ts`)
 * with the market's share and growth mode on a HIP-3 dex. One count for the professional ticket, the simple one and the
 * best venue. Only the market's coin, growth mode and share are read.
 */
export function exchangeRates(rates: PersonRates, market: Pick<QuoteMarket, 'coin' | 'growth' | 'feeScale'>): Readonly<{ takerRate: number; makerRate: number }> {
  const own = personRates(rates);
  const terms = market as QuoteMarket;
  return { takerRate: hyperliquidRateOn(own.taker, terms), makerRate: hyperliquidRateOn(own.maker, terms) };
}

/** How an order meets the book now, the rates it pays and the price its dollars are counted at; null when it cannot be priced. */
export function meetingOf(order: PricedOrder, mid: number | null, rates: Rates): Readonly<{ how: Meeting; rates: Rates; at: number | null }> | null {
  const isBuy = order.side === 'long';
  if (order.type === 'market') {
    const from = positive(order.orderMid) ? order.orderMid : mid;
    return positive(from) ? { how: { kind: 'take', bound: Number(marketLimitPrice(from, isBuy, order.szDecimals, MARKET_SLIPPAGE)) }, rates, at: null } : null;
  }
  if (order.type === 'limit') {
    if (!positive(order.price)) return null;
    if (order.tif === 'Ioc') return { how: { kind: 'take', bound: order.price }, rates, at: null };
    if (order.tif === 'Alo') return { how: { kind: 'rest', rungs: [{ price: order.price, coins: order.coins }] }, rates, at: null };
    return { how: { kind: 'limit', price: order.price }, rates, at: null };
  }
  if (order.type === 'chase') {
    if (!positive(order.cap)) return null;
    /* With «take» the rest goes at the market within the same worst price: all of it counted as taking. */
    const worst = order.take ? { ...rates, makerRate: Math.max(rates.makerRate, rates.takerRate), rxnRate: Math.max(rates.rxnRate, rates.rxnMarketRate) } : rates;
    return { how: { kind: 'rest', rungs: [{ price: order.cap, coins: order.coins }], follows: true }, rates: worst, at: null };
  }
  if (order.type === 'scale') return order.rungs.length ? { how: { kind: 'rest', rungs: order.rungs }, rates, at: null } : null;
  /* A stop fills at the market when it fires — at a book not seen yet: today's book, as if it fired now, counted at the
     dearer of its trigger and the middle. A stop-limit may take up to its limit: the same. */
  const fires = order.stopMarket ? order.trigger : order.price;
  if (!positive(fires) || !positive(mid)) return null;
  return { how: { kind: 'take', bound: Number(wirePrice(mid * (isBuy ? 1 + TRIGGER_SLIPPAGE : 1 - TRIGGER_SLIPPAGE), order.szDecimals)) }, rates, at: Math.max(fires, mid) };
}

/** The order's full price on this book. */
export function orderFullPrice(order: PricedOrder, book: DepthBook | null, rates: Rates): FullPrice {
  const mid = bookMid(book);
  if (mid === null) return { ok: false, why: 'NO_BOOK' };
  const meeting = meetingOf(order, mid, rates);
  if (!meeting) return { ok: false, why: 'NO_BOOK' };
  return fullPrice({ side: order.side, book, coins: order.coins, how: meeting.how, at: meeting.at, ...meeting.rates });
}

/** The same side at the sizes compared — $1K, $100K, $1M at the middle — taking at the market, at the rates of an order that takes. */
export function compareSizes(side: 'long' | 'short', book: DepthBook | null, orderMid: number | null, szDecimals: number, rates: Rates): readonly Readonly<{ usd: number; price: FullPrice }>[] {
  const mid = bookMid(book);
  const market = { ...rates, rxnRate: rates.rxnMarketRate };
  return COMPARE_USD.map((usd) => {
    if (mid === null) return { usd, price: { ok: false, why: 'NO_BOOK' } as const };
    return { usd, price: orderFullPrice({ side, type: 'market', coins: usd / mid, orderMid, szDecimals }, book, market) };
  });
}

/**
 * Basis points as said: one decimal, rounded up — the figure said is never the smaller one. A rate reads as itself, though:
 * a fee is taken on the fill and said against the reference price, so 0.5 bps comes here as 0.50002, and 0.005 bps of slack
 * keeps it from reading 0.6 while the rows above it add up to the total below. `unit` writes the figure with the language's
 * own word («4.7 б. п.», «4.7 pb»); English's by default.
 */
export function bpsWord(bps: number, unit: (n: string) => string = (n) => `${n} bps`): string {
  const up = Math.ceil(bps * 10 - 0.05) / 10;
  return unit(`${up < 0 ? '−' : ''}${Math.abs(up).toFixed(1)}`);
}

/** Dollars as said, rounded up at the place shown: a cent, a tenth of one under a dollar. */
export function usdUp(usd: number): string {
  let places = Math.abs(usd) < 1 && usd !== 0 ? 3 : 2;
  let up = Math.ceil(usd * 10 ** places - 1e-9) / 10 ** places;
  if (places === 3 && Math.abs(up) >= 1) {
    places = 2;
    up = Math.ceil(usd * 100 - 1e-9) / 100;
  }
  return `${up < 0 ? '−' : ''}$${Math.abs(up).toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places })}`;
}
