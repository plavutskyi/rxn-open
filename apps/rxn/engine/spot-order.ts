/**
 * A trade on Hyperliquid's spot: buy or sell a pair's base token for its quote (UBTC for USDC), at the
 * market or at a limit, the size in coins or in dollars — worked out before anything is signed, and the order the
 * engine sends for it. Pure: the ticket on the page, the proof on Hyperliquid's testnet and `node --test` run the same
 * arithmetic. The pairs themselves are read by `spot.ts`.
 *
 * How Hyperliquid trades spot (its docs — trading/builder-codes, trading/fees, trading/tick-and-lot-size,
 * for-developers/api/asset-ids — as recorded 6.11.2026):
 * - **The order is Hyperliquid's ordinary `order`** on the pair's id, `10000 + index`, through the same RXN key and
 *   engine as a perp (`IntentEngine`: its preflight, ids, expiry, «never sent twice»). No leverage, no margin, no
 *   liquidation: a buy is paid in full from the account's spot balance of the quote, a sale needs the base token held —
 *   there is nothing to sell short and nothing reduce-only.
 * - **A size** is cut, never rounded up, to the base token's `szDecimals` (`spotSize`). **An order is worth at least 10**
 *   of the quote token at the price it names (`MIN_ORDER_USD`).
 * - **A price** takes at most five significant figures — a whole number always — and at most `8 − szDecimals`
 *   decimals on spot (`spotTickValid`). RXN writes a spot price on that very grid (`spotPrice`, `spotStep`), and every
 *   order is checked on it before it is signed (`intent.ts` `validTick` with `spot-rules.ts` `priceDecimalsFor`: a
 *   spot id takes 8, a perp 6), so a cheap token is priced to its own last decimal — 0.00057612, not 0.0005 — and the
 *   ticket, the book and the check never disagree.
 * - **Hyperliquid's fee** is its spot rate — 0.07 % taking and 0.04 % resting at the base tier, or the account's own
 *   (`userFees.userSpotCrossRate`, `userSpotAddRate`) — and a fifth of it on a pair between two quote assets
 *   (`spot-rules.ts` `pairRate`: USDT0/USDC pays at most 0.014 %). It is taken from what the order receives: the base
 *   token on a buy, the quote on a sale.
 * - **RXN's fee — on a sale only.** Builder codes do not apply to the buying side of spot trades (trading/builder-codes:
 *   «builder codes do not apply to the buying side of spot trades»), and Hyperliquid's ceiling for a builder on spot is
 *   1 % (`HYPERLIQUID_SPOT_FEE_CAP_TENTHS`). RXN's rate on a sale is its rate on every market — 0.02 % on an order
 *   that may take liquidity, 0 on post-only (`ticket.ts` `ryntraTenthsFor`) — far under that ceiling and under the
 *   0.05 % the person approves. A buy carries the builder at 0 (`SPOT_BUY_TAGGED`): no fee, its volume still the
 *   builder's, as a post-only order on a perp.
 *
 * A market order is an immediate-or-cancel limit a little past the deepest price the book needs for the size
 * (`SPOT_ROOM`): it fills now or not at all and never at a worse price than named. A buy typed in dollars is cut so that
 * even at that price it costs no more than the dollars typed — what Hyperliquid holds for it fits in them.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { IntentBuilder, IntentOrder } from "./intent.ts";
import { MARKET_SLIPPAGE, MIN_ORDER_USD, wireSize } from "./market.ts";
import { HYPERLIQUID_SPOT_RATES } from "./spot-rates.ts";
import { pairRate, SPOT_PRICE_DECIMALS } from "./spot-rules.ts";
import { ryntraTenthsFor } from "./ticket.ts";

/** Hyperliquid's decimals for a spot price: at most `8 − szDecimals` (perps: 6). */
export const SPOT_MAX_DECIMALS = SPOT_PRICE_DECIMALS;
/** Hyperliquid's ceiling for a builder's fee on spot: 1 %, in tenths of a basis point. */
export const HYPERLIQUID_SPOT_FEE_CAP_TENTHS = 1_000;
/** Hyperliquid's base spot rates, when the account's own are not known yet (`spot-rates.ts`). */
export { HYPERLIQUID_SPOT_RATES };
/** The room a market order has past the deepest price the book needs: 0.5 %, at least one step. */
export const SPOT_ROOM = 0.005;
/** A buy carries RXN's builder at 0: no fee — builder codes do not apply to a buy — and its volume still the builder's. */
export const SPOT_BUY_TAGGED = true;

export type SpotSide = "buy" | "sell";
export type SpotOrderType = "market" | "limit";
export type SpotTif = "Gtc" | "Ioc" | "Alo";

/** The pair an order names, as `spot.ts` reads it. */
export type SpotTicketPair = Readonly<{
  /** The id an order names: 10000 + the pair's index. */
  asset: number;
  /** What its book is asked by: «@142», «PURR/USDC». */
  coin: string;
  base: string;
  quote: string;
  /** The base token's lot: a size has at most this many decimals. */
  szDecimals: number;
  /** A pair between two quote assets (USDT0/USDC): Hyperliquid takes a fifth of its spot fee (`spot-rules.ts`). */
  stable?: boolean;
}>;

export type SpotLevel = Readonly<{ price: number; size: number }>;
export type SpotBook = Readonly<{ bids: readonly SpotLevel[]; asks: readonly SpotLevel[] }>;

export type SpotRequest = Readonly<{
  side: SpotSide;
  type: SpotOrderType;
  /** A limit's time in force; «Gtc» when not said. A market order is immediate-or-cancel. */
  tif?: SpotTif;
  /** Coins of the base token, or dollars — the quote token — of it. */
  amount: Readonly<{ coins: number }> | Readonly<{ usd: number }>;
  /** A limit's price, in the quote token. */
  price?: number | null;
}>;

export type SpotProblem =
  | "NO_AMOUNT"
  | "NO_PRICE"
  /** A sale with none of the token held. */
  | "NO_TOKEN"
  /** A sale of more of the token than is free. */
  | "NOT_ENOUGH_TOKEN"
  /** A buy that needs more of the quote than is free. */
  | "NOT_ENOUGH"
  | "BELOW_MINIMUM"
  | "POST_ONLY_CROSSES"
  /** The book on screen holds less than asked within the room: the order would fill in part. */
  | "DEPTH";

export type SpotQuote = Readonly<{
  problem: SpotProblem | null;
  side: SpotSide;
  type: SpotOrderType;
  tif: SpotTif;
  /** The size as the wire takes it, in coins of the base. */
  size: string;
  sizeNumber: number;
  /** The coins the amount asked for comes to before the cut to the lot; `sizeNumber` is what the cut leaves. */
  uncut: number;
  /** The price the order names: a limit's, or a market order's furthest. */
  price: string | null;
  /** What a coin is expected to fill at: the book's walk for a market order, the limit for a limit. */
  average: number | null;
  /** The coins at the expected price, in the quote token. */
  notional: number;
  /** A market order's cost of walking the book: the expected price against the middle, in dollars; 0 on a limit. */
  slippage: number;
  hyperliquidRate: number;
  /** Hyperliquid's fee in dollars; it is taken in `hyperliquidFeeToken`. */
  hyperliquidFee: number;
  /** What Hyperliquid's fee is taken from: the base on a buy, the quote on a sale. */
  hyperliquidFeeToken: string;
  /** A resting limit may fill as maker or taker: its Hyperliquid fee is at most this. */
  feeUpTo: boolean;
  ryntraTenths: number;
  ryntraRate: number;
  /** RXN's fee in dollars — on a sale only. */
  ryntraFee: number;
  /** What leaves the balance at most: a buy's quote at the price named, a sale's coins. */
  held: number;
  heldToken: string;
  /** What arrives, fees taken: a buy's coins, a sale's quote. */
  receive: number;
  receiveToken: string;
  /** The whole cost of the trade in dollars: both fees and the slippage. */
  cost: number;
  orders: readonly IntentOrder[] | null;
}>;

export type SpotQuoteInput = Readonly<{
  request: SpotRequest;
  pair: SpotTicketPair;
  /** The middle of the pair's book; null before it is known. */
  mid: number | null;
  /** The pair's own book; null when not read. */
  book?: SpotBook | null;
  /** What is free to trade with: the base and the quote token; null before the account answers. */
  balances: Readonly<{ base: number | null; quote: number | null }>;
  /** The account's own spot rates; null — Hyperliquid's base tier. */
  rates?: Readonly<{ taker: number | null; maker: number | null }> | null;
  /** Whether RXN's builder rides (Hyperliquid pays it and the person's approved ceiling covers it). */
  builderRides: boolean;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/* ------------------------------------------------------------ the rules -- */

/** A price Hyperliquid's spot takes for a pair of this lot: whole numbers always; else ≤ 5 significant figures and ≤ 8 − szDecimals decimals. */
export function spotTickValid(price: string, szDecimals: number): boolean {
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(price) || !(Number(price) > 0)) return false;
  if (!price.includes(".")) return true;
  const [whole, fraction] = price.split(".");
  if (fraction.length > Math.max(0, SPOT_MAX_DECIMALS - szDecimals)) return false;
  const digits = (whole === "0" ? fraction.replace(/^0+/, "") : whole + fraction).replace(/0+$/, "");
  return digits.length <= 5;
}

/** A size Hyperliquid's spot takes: positive, at most `szDecimals` decimals. */
export function spotLotValid(size: string, szDecimals: number): boolean {
  if (!/^(0|[1-9]\d*)(\.\d+)?$/.test(size) || !(Number(size) > 0)) return false;
  return (size.split(".")[1] ?? "").length <= szDecimals;
}

/** How many decimals a price at this level is written with: five significant figures, at most `8 − szDecimals`. */
export function spotDecimals(price: number, szDecimals: number): number {
  const most = Math.max(0, SPOT_MAX_DECIMALS - szDecimals);
  if (!positive(price)) return most;
  return Math.min(most, Math.max(0, 4 - Math.floor(Math.log10(price) + 1e-12)));
}

/** The price step at this level: one unit of its last decimal (a whole one from five figures up). */
export function spotStep(price: number, szDecimals: number): number {
  return 1 / 10 ** spotDecimals(price, szDecimals);
}

function trim(text: string): string {
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

/** A price on the grid, cut down or up — in the person's favour by the caller's choice: a buy never names more, a sale never less. */
export function spotPriceOn(price: number, szDecimals: number, way: "down" | "up"): number {
  if (!positive(price)) return 0;
  const decimals = spotDecimals(price, szDecimals);
  const factor = 10 ** decimals;
  const steps = way === "down" ? Math.floor(price * factor + 1e-9) : Math.ceil(price * factor - 1e-9);
  const on = steps / factor;
  /* Crossing a power of ten changes the step: written again at the new level, in the same direction. */
  const again = spotDecimals(on, szDecimals);
  if (again === decimals) return on;
  const f2 = 10 ** again;
  return (way === "down" ? Math.floor(price * f2 + 1e-9) : Math.ceil(price * f2 - 1e-9)) / f2;
}

/** A price as the wire takes it: on the grid, no exponent, no trailing zeros. */
export function spotPrice(price: number, szDecimals: number, way: "down" | "up" = "down"): string {
  const on = spotPriceOn(price, szDecimals, way);
  if (!(on > 0)) throw new Error("No price.");
  return trim(on.toFixed(spotDecimals(on, szDecimals)));
}

/** A size as the wire takes it: cut, never rounded up, to the base token's lot. */
export function spotSize(size: number, szDecimals: number): string {
  return wireSize(size, szDecimals);
}

/** Hyperliquid's fee on a spot order: its taker rate for what takes liquidity, its maker rate for post-only. */
export function spotHyperliquidRate(making: boolean, rates?: Readonly<{ taker: number | null; maker: number | null }> | null): number {
  const own = making ? rates?.maker : rates?.taker;
  if (typeof own === "number" && Number.isFinite(own) && own > -0.01 && own < 0.01) return own;
  return making ? HYPERLIQUID_SPOT_RATES.maker : HYPERLIQUID_SPOT_RATES.taker;
}

/** RXN's fee on a spot order, in tenths of a basis point: a sale's is RXN's rate on any order of its kind; a buy pays none. */
export function spotRyntraTenths(side: SpotSide, type: SpotOrderType, tif: SpotTif): number {
  if (side === "buy") return 0;
  return spotBuilderFee(ryntraTenthsFor(type, tif));
}

/** RXN's rate on a spot order as a fraction: its tenths of a basis point over 100 000. */
export function spotRyntraRate(side: SpotSide, type: SpotOrderType, tif: SpotTif): number {
  return spotRyntraTenths(side, type, tif) / 100_000;
}

/** A builder's fee on spot as Hyperliquid takes it: a whole number of tenths of a bp, at most 1 %. */
export function spotBuilderFee(tenthsBps: number): number {
  if (!Number.isInteger(tenthsBps) || tenthsBps < 0 || tenthsBps > HYPERLIQUID_SPOT_FEE_CAP_TENTHS) {
    throw new Error("A builder's fee on spot is at most 1 %.");
  }
  return tenthsBps;
}

/** The builder an order carries: a sale at RXN's rate, a buy at 0 (tagged, no fee) — or none when RXN's builder does not ride. */
export function spotBuilder(side: SpotSide, tenthsBps: number, address: string | null): IntentBuilder | null {
  if (!address) return null;
  if (side === "buy") return SPOT_BUY_TAGGED ? { address, tenthsBps: 0 } : null;
  return { address, tenthsBps: spotBuilderFee(tenthsBps) };
}

/* ------------------------------------------------------------ the book -- */

/**
 * What a market order gets from one side of the book, best level first: the coins it fills, their cost, and the
 * deepest price it reaches. `usd` takes coins while the dollars last.
 */
export function walkSpot(levels: readonly SpotLevel[], want: Readonly<{ coins: number }> | Readonly<{ usd: number }>): Readonly<{ coins: number; cost: number; deepest: number | null; exhausted: boolean }> {
  let coins = 0;
  let cost = 0;
  let deepest: number | null = null;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    const left = "coins" in want ? want.coins - coins : (want.usd - cost) / level.price;
    if (!(left > 1e-12)) return { coins, cost, deepest, exhausted: false };
    const take = Math.min(level.size, left);
    coins += take;
    cost += take * level.price;
    deepest = level.price;
    if (take < level.size - 1e-12) return { coins, cost, deepest, exhausted: false };
  }
  const exhausted = "coins" in want ? want.coins - coins > 1e-12 : want.usd - cost > 1e-9;
  return { coins, cost, deepest, exhausted };
}

/** The most an order may be: a buy — all the quote free, in dollars; a sale — all the token free, cut to its lot. */
export function spotMax(side: SpotSide, balances: SpotQuoteInput["balances"], szDecimals: number): Readonly<{ usd: number }> | Readonly<{ coins: number }> | null {
  if (side === "buy") return positive(balances.quote) ? { usd: Math.floor(balances.quote * 100 + 1e-9) / 100 } : null;
  const coins = Number(spotSize(balances.base ?? 0, szDecimals));
  return coins > 0 ? { coins } : null;
}

/* ----------------------------------------------------------- the quote -- */

export function quoteSpot(input: SpotQuoteInput): SpotQuote {
  const { request, pair } = input;
  const sz = pair.szDecimals;
  const buying = request.side === "buy";
  const type = request.type;
  const tif: SpotTif = type === "market" ? "Ioc" : (request.tif ?? "Gtc");
  const making = type === "limit" && tif === "Alo";
  const hyperliquidRate = pairRate(spotHyperliquidRate(making, input.rates), pair.stable === true);
  const ryntraTenths = input.builderRides ? spotRyntraTenths(request.side, type, tif) : 0;
  const ryntraRate = ryntraTenths / 100_000;
  const feeUpTo = type === "limit" && tif === "Gtc";
  const book = input.book ?? null;
  const levels = buying ? (book?.asks ?? []) : (book?.bids ?? []);
  const opposite = buying ? (book?.bids ?? []) : (book?.asks ?? []);
  const top = levels.find((l) => positive(l.price) && positive(l.size))?.price ?? null;
  const ownTop = opposite.find((l) => positive(l.price) && positive(l.size))?.price ?? null;
  const mid = positive(input.mid) ? input.mid : top !== null && ownTop !== null ? (top + ownTop) / 2 : top;
  const baseFree = input.balances.base;
  const quoteFree = input.balances.quote;

  const blank = (problem: SpotProblem, price: string | null = null): SpotQuote => ({
    problem,
    side: request.side,
    type,
    tif,
    size: "0",
    sizeNumber: 0,
    uncut: 0,
    price,
    average: null,
    notional: 0,
    slippage: 0,
    hyperliquidRate,
    hyperliquidFee: 0,
    hyperliquidFeeToken: buying ? pair.base : pair.quote,
    feeUpTo,
    ryntraTenths,
    ryntraRate,
    ryntraFee: 0,
    held: 0,
    heldToken: buying ? pair.quote : pair.base,
    receive: 0,
    receiveToken: buying ? pair.base : pair.quote,
    cost: 0,
    orders: null,
  });

  /* Nothing to sell: said before anything else, whatever was typed. */
  if (!buying && baseFree !== null && !(Number(spotSize(Math.max(0, baseFree), sz)) > 0)) return blank("NO_TOKEN");
  const typed = "coins" in request.amount ? request.amount.coins : request.amount.usd;
  if (!positive(typed)) return blank("NO_AMOUNT");

  let price: number;
  let coins: number;
  let average: number;
  let short = false;
  if (type === "limit") {
    if (!positive(request.price)) return blank("NO_PRICE");
    /* On the grid, in the person's favour: a buy never names more than typed, a sale never less. */
    price = spotPriceOn(request.price, sz, buying ? "down" : "up");
    if (!(price > 0)) return blank("NO_PRICE");
    /* Post-only would take liquidity — and be cancelled — at or through the other side's best. */
    if (making && top !== null && (buying ? price >= top - 1e-12 : price <= top + 1e-12)) return blank("POST_ONLY_CROSSES", spotPrice(price, sz, buying ? "down" : "up"));
    coins = "coins" in request.amount ? request.amount.coins : request.amount.usd / price;
    average = price;
  } else if (top !== null) {
    /* The walk first, then the room past its deepest level. */
    const first = walkSpot(levels, request.amount);
    if (first.deepest === null) return blank("NO_PRICE");
    const room = Math.max(first.deepest * SPOT_ROOM, spotStep(first.deepest, sz));
    price = spotPriceOn(buying ? first.deepest + room : first.deepest - room, sz, buying ? "up" : "down");
    if (!(price > 0)) return blank("NO_PRICE");
    /* A buy in dollars costs no more than typed even at the furthest price; a sale in dollars sells what the walk found. */
    coins = "coins" in request.amount ? request.amount.coins : buying ? Math.min(first.coins, request.amount.usd / price) : first.coins;
    short = first.exhausted;
    average = 0;
  } else {
    /* No book on screen: the middle, moved against the person by the market slippage, is the furthest price. */
    if (mid === null) return blank("NO_PRICE");
    price = spotPriceOn(mid * (buying ? 1 + MARKET_SLIPPAGE : 1 - MARKET_SLIPPAGE), sz, buying ? "up" : "down");
    if (!(price > 0)) return blank("NO_PRICE");
    coins = "coins" in request.amount ? request.amount.coins : buying ? request.amount.usd / price : request.amount.usd / mid;
    average = mid;
  }

  const size = spotSize(coins, sz);
  const sizeNumber = Number(size);
  const priceText = spotPrice(price, sz, buying ? "up" : "down");
  /* An amount was typed but makes no whole lot: too small, not missing. */
  if (!(sizeNumber > 0)) return { ...blank("BELOW_MINIMUM", priceText), uncut: coins };
  if (type === "market" && top !== null) {
    const filled = walkSpot(levels, { coins: sizeNumber });
    short ||= filled.exhausted;
    average = filled.coins > 0 ? filled.cost / filled.coins : price;
  }

  const notional = sizeNumber * average;
  const slippage = type === "market" && mid !== null ? Math.max(0, (buying ? average - mid : mid - average) * sizeNumber) : 0;
  const hyperliquidFee = notional * hyperliquidRate;
  const ryntraFee = notional * ryntraRate;
  const held = buying ? sizeNumber * Number(priceText) : sizeNumber;
  /* A buy receives its coins less Hyperliquid's fee in coins; a sale its dollars less both fees. */
  const receive = buying ? sizeNumber * (1 - hyperliquidRate) : notional - hyperliquidFee - ryntraFee;
  const order: IntentOrder = { asset: pair.asset, coin: pair.coin, szDecimals: sz, isBuy: buying, price: priceText, size, reduceOnly: false, kind: { limit: { tif } } };

  let problem: SpotProblem | null = null;
  if (!buying && baseFree !== null && sizeNumber > baseFree + 1e-12) problem = "NOT_ENOUGH_TOKEN";
  else if (short) problem = "DEPTH";
  /* Hyperliquid's minimum, at the price the order names. */
  else if (sizeNumber * Number(priceText) < MIN_ORDER_USD - 1e-9) problem = "BELOW_MINIMUM";
  else if (buying && quoteFree !== null && held > quoteFree + 1e-9) problem = "NOT_ENOUGH";

  return {
    problem,
    side: request.side,
    type,
    tif,
    size,
    sizeNumber,
    uncut: coins,
    price: priceText,
    average,
    notional,
    slippage,
    hyperliquidRate,
    hyperliquidFee,
    hyperliquidFeeToken: buying ? pair.base : pair.quote,
    feeUpTo,
    ryntraTenths,
    ryntraRate,
    ryntraFee,
    held,
    heldToken: buying ? pair.quote : pair.base,
    receive,
    receiveToken: buying ? pair.base : pair.quote,
    cost: hyperliquidFee + ryntraFee + slippage,
    orders: problem ? null : [order],
  };
}
