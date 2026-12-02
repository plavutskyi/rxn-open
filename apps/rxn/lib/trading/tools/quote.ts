/**
 * The quote of an order before it is signed — every figure the engine's ticket works out (`engine/ticket.ts`: the size
 * from dollars, coins or the risk at the stop, both fees, the margin, where it would be liquidated), what is at risk,
 * what an hour of funding costs, and the cost guard over the round trip (`../cost-guard.ts`). Pure: the ticket
 * on the page, the chart, a proof and an agent through MCP read the same numbers.
 *
 * - **Hyperliquid's fee** on a HIP-3 market is its own there (`hyperliquidRateOn`): the deployer's share on top, a tenth
 *   of the whole in growth mode.
 * - **RXN's fee** is the engine's rate: 0.02 % on an order that may take liquidity, 0.005 % on a HIP-3
 *   market in growth mode (`market.growth`), 0 on post-only — and 0 on any order when RXN's builder does not ride (not
 *   paid by Hyperliquid yet, or the person's approved ceiling does not cover it). A post-only order an algorithm sends
 *   (`request.algo`) pays 0.01 % — 0.005 % in growth mode (`../algo/fee.ts`).
 * - **At risk**: with a stop-loss, the loss at the stop with both fees on both sides; on isolated margin without one, the
 *   whole of what the order puts up; on cross without one, the whole account — it all stands behind the position.
 * - **The round trip** of what the order opens: both fees, the price impact both ways read off the book now, and a day
 *   of funding at what it would pay — over the margin it puts up. Above a tenth of it the ticket does not open; a cost
 *   the book cannot price (a book not read, or too thin for the size) is unknown, and the ticket does not open either.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { PerpAccount, PerpMarket } from '../../../engine/info.ts';
import type { IntentOrder } from '../../../engine/intent.ts';
import { HYPERLIQUID_BASE_TAKER_RATE, leverageCeiling, MIN_ORDER_USD } from '../../../engine/market.ts';
import { moneyOfShare, orderOfMoney } from '../../../engine/ticket-money.ts';
import { buildOrderTicket, HYPERLIQUID_BASE_MAKER_RATE, ryntraTenthsFor, ticketOrders, type Holding, type OrderTicket, type OrderTicketProblem, type SizeMode } from '../../../engine/ticket.ts';
import { algoPassiveTenths } from '../algo/fee.ts';
import { DEFAULT_HOLD_HOURS, DEFAULT_MAX_COST_SHARE, guardTicket, type CostQuote, type CostVerdict } from '../cost-guard.ts';
import type { MarginMode, OrderRequest, SizeSpec } from './types.ts';

/** One side of a book, best first. */
export type DepthLevel = Readonly<{ price: number; size: number }>;
export type DepthBook = Readonly<{ bids: readonly DepthLevel[]; asks: readonly DepthLevel[] }>;

export type QuoteRates = Readonly<{
  /** The person's own rates on Hyperliquid, as fractions; the base rates while not read. */
  taker: number | null;
  maker: number | null;
  /** Whether RXN's builder rides on the order: Hyperliquid pays it and the person's approved ceiling covers it. */
  builderRides: boolean;
}>;

export type QuoteProblem =
  | OrderTicketProblem
  | 'NO_MARKET'
  /** Cross margin on a market Hyperliquid trades isolated only. */
  | 'ISOLATED_ONLY'
  /** The position here is on the other margin mode: Hyperliquid does not switch it while it is open. */
  | 'MARGIN_MODE'
  | 'COST_TOO_HIGH'
  | 'COST_UNKNOWN';

export type OrderQuote = Readonly<{
  problem: QuoteProblem | null;
  ticket: OrderTicket;
  /** The leverage the order goes with: whole, at least 1, never above the market's own maximum. */
  leverage: number;
  ceiling: number;
  /** RXN's rate on this order, in Hyperliquid's tenths of a basis point: 20, 5 on a HIP-3 market in growth mode, or 0. */
  ryntraTenths: number;
  /** How far the mark may move against the position before it is liquidated, a fraction of the mark. */
  liquidationDistance: number | null;
  atRisk: Readonly<{ usd: number | null; kind: 'stop' | 'margin' | 'account' }>;
  /** Dollars an hour of funding costs what the order opens at the rate now: above zero — it pays; below — it receives. */
  fundingHourlyUsd: number | null;
  /** The cost guard over what the order opens; null when it opens nothing. */
  roundTrip: CostVerdict | null;
  /** The orders Hyperliquid takes, with TP and SL as a bracket; null while the quote has a problem. */
  orders: readonly IntentOrder[] | null;
  grouping: 'na' | 'normalTpsl';
  /**
   * The orders the ticket would send but for the quote's own problem — what Hyperliquid's own rules are asked of (`venue-order.ts`), so a dex that takes nothing from this account is said beside «not enough», the minimum or the cost:
   * money moved there would not open it. With no problem — `orders` itself; absent with no size or no price to build from.
   */
  asked?: Readonly<{ orders: readonly IntentOrder[]; grouping: 'na' | 'normalTpsl' }>;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

export function sizeModeOf(size: SizeSpec): Readonly<{ mode: SizeMode; amount: number }> {
  if ('risk' in size) return { mode: 'risk', amount: size.risk };
  if ('coins' in size) return { mode: 'size', amount: size.coins };
  return { mode: 'margin', amount: size.margin };
}

/**
 * What filling `size` coins against one side of the book costs beyond the middle, in dollars; null when the book does
 * not hold that much — a size the book cannot price.
 */
export function impactUsd(levels: readonly DepthLevel[] | null | undefined, size: number, mid: number): number | null {
  if (!(size > 0)) return 0;
  if (!levels || !positive(mid)) return null;
  let left = size;
  let cost = 0;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    const take = Math.min(left, level.size);
    cost += take * level.price;
    left -= take;
    if (left <= 1e-12) return Math.abs(cost / size - mid) * size;
  }
  return null;
}

/** The position this market holds, as the ticket reads it. */
export function holdingOf(account: PerpAccount | null, coin: string): Holding | null {
  const position = account?.positions.find((p) => p.coin === coin && p.size !== 0);
  if (!position) return null;
  return { size: position.size, entry: position.entry, margin: position.margin, marginMode: position.leverage?.type === 'cross' ? 'cross' : 'isolated', leverage: position.leverage?.value ?? null };
}

/** The leverage and margin mode of the position this market holds — what an order adds at; null with none. */
export function heldTerms(account: PerpAccount | null, coin: string): Readonly<{ leverage: number; margin: MarginMode }> | null {
  const held = holdingOf(account, coin);
  return held && held.leverage !== null ? { leverage: held.leverage, margin: held.marginMode } : null;
}

/** A request at the held position's terms: an order on a market with a position goes at its leverage and margin mode. */
export function atHeldTerms(request: OrderRequest, account: PerpAccount | null): OrderRequest {
  const held = heldTerms(account, request.coin);
  return held ? { ...request, leverage: held.leverage, margin: held.margin } : request;
}

/** A market as an order names it: on a HIP-3 dex, whether it is in growth mode and its deployer's share of the fee (`dexes.ts`). */
export type QuoteMarket = PerpMarket & Readonly<{ growth?: boolean; feeScale?: number | null }>;

/**
 * Hyperliquid's own rate on a market, from the person's rate on its own perps (`userFees`): on a HIP-3 market the
 * deployer adds its share (`feeScale`, at most 1 in growth mode; above 1 the protocol's part grows to match it), and
 * growth mode cuts the whole to a tenth (trading/fees). A rebate (below zero) is cut the same, never multiplied.
 * Read off Hyperliquid's own fills on 01.11: xyz:TSLA (growth, share 1) — taker 4.5 bps → 0.9 bps (0.864 with a referral
 * code); xyz:GOLD (no growth, share 1) — maker 1.5 bps → 3 bps. A share not said counts as 1 — the dearer reading.
 */
export function hyperliquidRateOn(rate: number, market: QuoteMarket): number {
  if (!market.coin.includes(':')) return rate;
  const cut = market.growth === true ? 0.1 : 1;
  if (rate <= 0) return rate * cut;
  const share = typeof market.feeScale === 'number' && market.feeScale >= 0 ? market.feeScale : 1;
  return rate * cut * (share <= 1 ? 1 + share : 2 * share);
}

/**
 * The fee to open at the market on this market, as a fraction of the order's value: Hyperliquid's taker rate as the market
 * scales it — the base rate while the person's own is not read, as the quote counts it — and RXN's when its builder
 * rides. What a share of the balance keeps inside it for the fee (`engine/ticket-money.ts`).
 */
export function openRateOn(rates: QuoteRates, market: QuoteMarket): number {
  const taker = hyperliquidRateOn(positive(rates.taker) ? rates.taker : HYPERLIQUID_BASE_TAKER_RATE, market);
  return taker + (rates.builderRides ? ryntraTenthsFor('market', 'Ioc', market.growth === true) / 100_000 : 0);
}

/**
 * The coins a share (0…1) of the free balance opens at `price`, as the engine counts a share in either ticket
 * (`engine/ticket-money.ts`): that part of the free dollars as the person's money, held where the money and this market's
 * own fee to open would ask more than is free — down to the lot. Null with nothing free or no price.
 */
export function coinsOfShare(part: number, free: number, rates: QuoteRates, market: QuoteMarket, leverage: number, price: number): number | null {
  const at = { leverage, price, szDecimals: market.szDecimals, openRate: openRateOn(rates, market), maxLeverage: market.maxLeverage };
  return orderOfMoney('money', moneyOfShare(part * 100, free, at), at)?.coins ?? null;
}

export type QuoteInput = Readonly<{
  request: OrderRequest;
  /** The market as an order names it, with its live middle and mark. */
  market: QuoteMarket;
  account: PerpAccount | null;
  rates: QuoteRates;
  book: DepthBook | null;
  maxCostShare?: number;
  holdHours?: number;
}>;

export function quoteOrder(input: QuoteInput): OrderQuote {
  const { request, market, account, rates, book } = input;
  const type = request.type;
  const tif = type === 'limit' ? (request.tif ?? 'Gtc') : 'Ioc';
  const ceiling = leverageCeiling(market.coin, market.maxLeverage);
  const leverage = Math.min(Math.max(1, Math.floor(request.leverage)), ceiling);
  const growth = market.growth === true;
  /* An algorithm's post-only order pays RXN's algorithm rate; one placed by hand, nothing. */
  const ryntraTenths = rates.builderRides ? (request.algo === true && type === 'limit' && tif === 'Alo' ? algoPassiveTenths(growth) : ryntraTenthsFor(type, tif, growth)) : 0;
  const taker = hyperliquidRateOn(positive(rates.taker) ? rates.taker : HYPERLIQUID_BASE_TAKER_RATE, market);
  const maker = typeof rates.maker === 'number' && Number.isFinite(rates.maker) ? hyperliquidRateOn(rates.maker, market) : hyperliquidRateOn(HYPERLIQUID_BASE_MAKER_RATE, market);
  const mid = market.mid ?? market.mark;
  const { mode, amount } = sizeModeOf(request.size);
  const holding = holdingOf(account, market.coin);
  const ticket = buildOrderTicket({
    coin: market.coin,
    side: request.side,
    type,
    tif,
    stopMarket: request.stopMarket ?? true,
    sizeMode: mode,
    amount,
    limitPrice: request.price ?? null,
    triggerPrice: request.trigger ?? null,
    trailPercent: null,
    tp: request.tp ?? null,
    sl: request.sl ?? null,
    reduceOnly: request.reduceOnly === true,
    leverage: request.leverage,
    marginMode: request.margin,
    mid,
    szDecimals: market.szDecimals,
    marketMax: market.maxLeverage,
    tiers: market.tiers,
    takerRate: taker,
    makerRate: maker,
    ryntraTenths,
    available: account?.withdrawable ?? null,
    cross: account ? { accountValue: account.crossValue ?? account.accountValue, maintenance: account.crossMaintenance ?? 0 } : null,
    holding,
  });

  const mark = market.mark ?? mid;
  const opening = ticket.opening;
  const isBuy = request.side === 'long';
  const liquidationDistance = ticket.liquidationPrice !== null && positive(mark) ? Math.abs(mark - ticket.liquidationPrice) / mark : null;
  const marginMode: MarginMode = request.margin;
  const atRisk: OrderQuote['atRisk'] =
    ticket.lossAtStop !== null ? { usd: ticket.lossAtStop, kind: 'stop' } : marginMode === 'cross' && opening > 0 ? { usd: account?.accountValue ?? null, kind: 'account' } : { usd: opening > 0 ? ticket.total : 0, kind: 'margin' };
  const fundingHourlyUsd = market.fundingHourly !== null && positive(mark) ? (isBuy ? 1 : -1) * market.fundingHourly * opening * mark : null;

  let roundTrip: CostVerdict | null = null;
  if (opening > 0 && ticket.sizeNumber > 0) {
    const entry = ticket.entry;
    /* What takes on the way in: a market order, a stop once it fires, IOC — and a resting limit priced through the book. */
    const limitPx = request.price ?? null;
    const marketable = type === 'limit' && tif === 'Gtc' && limitPx !== null && (isBuy ? limitPx >= (book?.asks[0]?.price ?? Infinity) : limitPx <= (book?.bids[0]?.price ?? 0));
    const takes = type === 'market' || type === 'stop' || tif === 'Ioc' || marketable;
    /* The way out is at the market: the taker rate, Hyperliquid's base one while the person's is not read — never the maker's. */
    const exitRate = taker + (rates.builderRides ? ryntraTenthsFor('market', 'Ioc', growth) / 100_000 : 0);
    const quote: CostQuote = {
      collateralUsd: ticket.margin,
      fees: {
        openUsd: opening * entry * (ticket.hyperliquidRate + ticket.ryntraRate),
        closeUsd: opening * entry * exitRate,
        priceImpactOpenUsd: takes ? impactUsd(isBuy ? book?.asks : book?.bids, opening, mid ?? entry) : 0,
        priceImpactCloseUsd: impactUsd(isBuy ? book?.bids : book?.asks, opening, mid ?? entry),
        hourlyUsd: fundingHourlyUsd === null ? null : Math.abs(fundingHourlyUsd),
      },
    };
    roundTrip = guardTicket(quote, { maxShare: input.maxCostShare ?? DEFAULT_MAX_COST_SHARE, holdHours: input.holdHours ?? DEFAULT_HOLD_HOURS });
  }

  let problem: QuoteProblem | null = ticket.problem;
  /* Hyperliquid weighs its $10 at its own price, which may sit a little under the book's middle: both must clear it. */
  if (!problem && opening > 0 && !ticket.reduces && positive(market.mark) && opening * Math.min(ticket.entry, market.mark) < MIN_ORDER_USD) problem = 'BELOW_MINIMUM';
  if (!problem && opening > 0 && marginMode === 'cross' && market.isolatedOnly) problem = 'ISOLATED_ONLY';
  if (!problem && opening > 0 && holding && !ticket.reduces && holding.marginMode !== marginMode) problem = 'MARGIN_MODE';
  if (!problem && roundTrip && !roundTrip.ok) problem = roundTrip.code;

  const build = (at: number) =>
    ticketOrders(
      { side: request.side, type, tif, stopMarket: request.stopMarket ?? true, limitPrice: request.price ?? null, triggerPrice: request.trigger ?? null, tp: request.tp ?? null, sl: request.sl ?? null, reduceOnly: request.reduceOnly === true },
      ticket,
      { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals },
      at,
    );
  let orders: readonly IntentOrder[] | null = null;
  let grouping: 'na' | 'normalTpsl' = 'na';
  if (!problem && positive(mid)) {
    const built = build(mid);
    orders = built.orders;
    grouping = built.grouping;
  } else if (!problem) problem = 'NO_PRICE';
  /* What it would send but for its own problem: Hyperliquid's own rules are asked of that all the same. Built
     only from a size and a price — a form not filled in builds nothing, and nothing is made up for it. */
  let asked: OrderQuote['asked'] = orders ? { orders, grouping } : undefined;
  if (!asked && problem && positive(mid) && ticket.sizeNumber > 0) {
    try {
      asked = build(mid);
    } catch {
      asked = undefined;
    }
  }

  return { problem, ticket, leverage, ceiling, ryntraTenths, liquidationDistance, atRisk, fundingHourlyUsd, roundTrip, orders, grouping, ...(asked ? { asked } : {}) };
}

/**
 * The size for a risk: «I can lose $X at this stop» → coins, the value of the position and what it puts up at the
 * leverage — the ticket's own arithmetic (both fees on both sides inside the loss). A limit entry at `entry`.
 */
export function sizeForRisk(input: Readonly<{ market: QuoteMarket; side: OrderRequest['side']; entry: number; stop: number; risk: number; leverage: number; margin: MarginMode; rates: QuoteRates }>): Readonly<{
  size: string;
  coins: number;
  notional: number;
  margin: number;
  lossAtStop: number | null;
  problem: OrderTicketProblem | null;
}> {
  const ticket = buildOrderTicket({
    coin: input.market.coin,
    side: input.side,
    type: 'limit',
    tif: 'Gtc',
    stopMarket: true,
    sizeMode: 'risk',
    amount: input.risk,
    limitPrice: input.entry,
    triggerPrice: null,
    trailPercent: null,
    tp: null,
    sl: input.stop,
    reduceOnly: false,
    leverage: input.leverage,
    marginMode: input.margin,
    mid: input.entry,
    szDecimals: input.market.szDecimals,
    marketMax: input.market.maxLeverage,
    tiers: input.market.tiers,
    takerRate: hyperliquidRateOn(positive(input.rates.taker) ? input.rates.taker : HYPERLIQUID_BASE_TAKER_RATE, input.market),
    makerRate: hyperliquidRateOn(typeof input.rates.maker === 'number' && Number.isFinite(input.rates.maker) ? input.rates.maker : HYPERLIQUID_BASE_MAKER_RATE, input.market),
    ryntraTenths: input.rates.builderRides ? ryntraTenthsFor('limit', 'Gtc', input.market.growth === true) : 0,
  });
  /* A stop on the wrong side of the entry is the ticket's «SL_SIDE»; one too close for a whole lot is «NO_AMOUNT». */
  return { size: ticket.size, coins: ticket.sizeNumber, notional: ticket.notional, margin: ticket.margin, lossAtStop: ticket.lossAtStop, problem: ticket.problem };
}
