/**
 * RXN Assistant's numbers: the model fills a ticket from the person's words — market, side, the
 * risk or the margin, the stop — and this module makes the real one, the same arithmetic the terminal's ticket runs
 * (`buildOrderTicket`), or says why not. The model never sizes, never prices, never decides a leverage: everything
 * here is code.
 *
 * - **Leverage** is the person's word, or 2× without one (`ASSISTANT_DEFAULT_LEVERAGE`) — never more than the venue
 *   allows.
 * - **The stop is required** and may not sit inside the market's noise: closer than max(0.3 × the hour's ATR,
 *   3 × the spread + the fees of a round trip) the ticket is refused with the distance it needs.
 * - **Slippage** is walked through the book on this very size; a book too thin for it refuses an order that takes
 *   liquidity.
 * - **Drift**: the ticket keeps the price it was worked out from (`refPrice`) and the room the person allows
 *   (`maxDriftBps`); past it the ticket is stale and is worked out again, the change in size in plain sight.
 * - **RXN's fee is said** with the ticket: what RXN earns on the way in and on the way out, win or lose.
 *
 * «Check my trade» (`checkTrade`) and a held position's facts (`positionFacts`) are the same numbers with no refusal:
 * the risk to the person's stop, the distance to liquidation, funding over the person's horizon, the slippage of the
 * size. Facts only — no «do this».
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { holdingCost } from "./funding.ts";
import { HYPERLIQUID_BASE_TAKER_RATE, leverageCeiling, type MarginTier, type PerpSide } from "./market.ts";
import { buildOrderTicket, ryntraTenthsFor, type Holding, type OrderTicketProblem, type OrderType, type Tif } from "./ticket.ts";

/** The leverage of an Assistant ticket when the person names none: 2× — the careful start, and the retail cap of CFD-like products in much of Europe. */
export const ASSISTANT_DEFAULT_LEVERAGE = 2;
/** How far the price may move before a ticket is stale, when the person says nothing: 0.5 %. */
export const DEFAULT_DRIFT_BPS = 50;
/** The room the person may allow, bounded. */
export const DRIFT_BPS_RANGE = [5, 200] as const;
/** A stop nearer than this many hours of ATR is inside the noise. */
export const STOP_ATR_SHARE = 0.3;
/** …or nearer than this many spreads plus the fees of the round trip. */
export const STOP_SPREADS = 3;
/** A book that cannot fill the size within this many bps of the middle is too thin for an order that takes. */
export const MAX_SLIPPAGE_BPS = 100;

export type AssistantOrderType = "market" | "limit" | "post-only";

export type ProposalSizing =
  | Readonly<{ kind: "risk"; riskUsd: number; stop: number }>
  | Readonly<{ kind: "margin"; marginUsd: number; stop: number }>
  /** A size in coins — «long 1 ETH» — for «Check my trade». */
  | Readonly<{ kind: "coins"; coins: number; stop: number }>;

/** What the model may fill — and only that; market and side are checked against the person's words before this. */
export type TicketProposal = Readonly<{
  market: string;
  side: PerpSide;
  orderType: AssistantOrderType;
  /** The limit, for a limit or a post-only order. */
  price: number | null;
  sizing: ProposalSizing;
  /** The leverage the person said; null — none said. */
  leverage: number | null;
  takeProfit: number | null;
  /** The person's horizon in hours, for funding and events; null — not said. */
  horizonHours: number | null;
  maxDriftBps: number | null;
}>;

export type Level = Readonly<{ price: number; size: number }>;

/** The market as the server read it a moment ago. */
export type AssistantMarket = Readonly<{
  coin: string;
  szDecimals: number;
  marketMax: number;
  tiers: readonly MarginTier[] | null;
  mid: number | null;
  bids: readonly Level[];
  asks: readonly Level[];
  /** The average range of the last hours' hourly candles, in price; null — not read. */
  atrHour: number | null;
  fundingHourly: number | null;
  /** A HIP-3 market in growth mode: RXN's growth rate. */
  growth: boolean;
  takerRate?: number | null;
  makerRate?: number | null;
}>;

export type AssistantAccount = Readonly<{
  /** Dollars free to trade with; null — no wallet read. */
  available: number | null;
  holding: Holding | null;
  /** The cross account, for a position held on cross. */
  cross?: Readonly<{ accountValue: number; maintenance: number }> | null;
}>;

export type AssistantProblem =
  | OrderTicketProblem
  | "NO_STOP"
  | "STOP_TOO_CLOSE"
  | "BOOK_TOO_THIN"
  | "NO_MARKET_PRICE"
  | "BAD_PRICE"
  /** The hour's ATR or the book was not read: the stop's distance cannot be checked now. */
  | "NOISE_NOT_READ"
  /** The market holds a position at a higher leverage than the person said (or RXN's 2×): Hyperliquid would trade at it. */
  | "POSITION_LEVERAGE"
  /** Against a held position, the order would only shrink it — no position of the asked side, no stop. */
  | "ONLY_REDUCES"
  /** Against a held position, the order would close it and open the other way: only part of it would carry the risk said. */
  | "FLIPS"
  /** A limit priced through the book: it fills at once, at the book, not at the price said — no ticket of it. */
  | "LIMIT_THROUGH_BOOK";

export type AssistantTicket = Readonly<{
  market: string;
  side: PerpSide;
  orderType: AssistantOrderType;
  leverage: number;
  /** The leverage came from the person's words. */
  leverageSaid: boolean;
  leverageFrom: LeverageFrom;
  marginMode: "isolated" | "cross";
  entry: number;
  size: string;
  sizeNumber: number;
  notional: number;
  margin: number;
  liquidation: number | null;
  stop: number;
  takeProfit: number | null;
  /** Dollars lost if the stop fills at its price, every fee in; a gap can take more. */
  atRisk: number | null;
  hyperliquidFee: number;
  /** A resting limit may fill as maker: Hyperliquid's fee is at most this. */
  feeUpTo: boolean;
  rxnFee: number;
  rxnRate: number;
  /** What RXN earns on the way out at the stop (its rate on the closing leg), win or lose. */
  rxnExit: number;
  /** Walked through the book on this size, in bps from the middle; null for a resting order. */
  slippageBps: number | null;
  /** The stop sells (or buys back) these coins through the book too: the walk of today's book for them, in bps, is in the risk. Null: the book does not hold them. */
  exitSlippageBps: number | null;
  /** The least distance the stop needs, in price. */
  minStopDistance: number;
  /** The price the ticket was worked out from, and the room it allows. */
  refPrice: number;
  maxDriftBps: number;
  /** Funding over the person's horizon at this hour's rate: above zero paid, below received; null — no horizon. */
  fundingOverHorizon: number | null;
  /** What the ticket does to a position the market holds now: adds to it, shrinks it, or closes it and opens the other way. */
  onHolding: "adds" | "reduces" | "flips" | null;
  /** A limit priced through the book: it fills at once, as a taker. */
  fillsNow: boolean;
  /** Cross margin: the liquidation is an estimate — other positions move it. */
  liquidationEstimate: boolean;
  /** What leaves the free balance: the margin and both fees. */
  total: number;
  problem: AssistantProblem | null;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The leverage of an Assistant ticket: the person's, else 2× — never past what the venue allows on this market. */
export function assistantLeverage(said: number | null, marketMax: number, coin: string): number {
  const ceiling = leverageCeiling(coin, marketMax);
  const wanted = positive(said) ? Math.floor(said) : ASSISTANT_DEFAULT_LEVERAGE;
  return Math.max(1, Math.min(ceiling, wanted));
}

export function clampDrift(bps: number | null): number {
  if (!positive(bps)) return DEFAULT_DRIFT_BPS;
  return Math.min(DRIFT_BPS_RANGE[1], Math.max(DRIFT_BPS_RANGE[0], Math.round(bps)));
}

/** Of the distance to the stop, the most a market ticket's price may run before its risk is no longer the one shown. */
export const STALE_SHARE_OF_STOP = 0.1;

/**
 * The room a ticket's price has, in bps: its own `maxDriftBps`, and for a market order no more than a tenth of the
 * distance to its stop — the size is fixed in coins, so a stop 0.6 % away at a 0.5 % run would lose 80 % more.
 */
export function staleRoomBps(ticket: Pick<AssistantTicket, "refPrice" | "maxDriftBps"> & Partial<Pick<AssistantTicket, "orderType" | "entry" | "stop">>): number {
  if (ticket.orderType !== "market" || !positive(ticket.entry) || !positive(ticket.stop) || !positive(ticket.refPrice)) return ticket.maxDriftBps;
  const stopBps = (Math.abs(ticket.entry - ticket.stop) / ticket.refPrice) * 10_000;
  return Math.min(ticket.maxDriftBps, Math.max(1, Math.floor(stopBps * STALE_SHARE_OF_STOP)));
}

/** Whether the price has moved past the ticket's room since it was worked out. */
export function isStale(ticket: Pick<AssistantTicket, "refPrice" | "maxDriftBps"> & Partial<Pick<AssistantTicket, "orderType" | "entry" | "stop">>, mid: number | null): boolean {
  if (!positive(mid) || !positive(ticket.refPrice)) return true;
  return (Math.abs(mid - ticket.refPrice) / ticket.refPrice) * 10_000 > staleRoomBps(ticket);
}

/**
 * The average fill of `size` coins taken from one side of the book, in bps from the middle (always ≥ 0), or null when the
 * book does not hold that much.
 */
export function slippageOf(size: number, isBuy: boolean, market: Pick<AssistantMarket, "bids" | "asks" | "mid">): number | null {
  if (!(size > 0) || !positive(market.mid)) return null;
  const levels = isBuy ? market.asks : market.bids;
  let left = size;
  let cost = 0;
  for (const level of levels) {
    if (!positive(level.price) || !positive(level.size)) continue;
    const take = Math.min(left, level.size);
    cost += take * level.price;
    left -= take;
    if (left <= 1e-12) break;
  }
  if (left > 1e-12) return null;
  const average = cost / size;
  return Math.max(0, ((isBuy ? average - market.mid : market.mid - average) / market.mid) * 10_000);
}

/** The spread now, in price; null without both sides. */
export function spreadOf(market: Pick<AssistantMarket, "bids" | "asks">): number | null {
  const bid = market.bids[0]?.price;
  const ask = market.asks[0]?.price;
  return positive(bid) && positive(ask) && ask > bid ? ask - bid : null;
}

/** The least distance a stop needs: max(0.3 × ATR of the hour, 3 × spread + the fees of a round trip at this price). */
export function minStopDistance(market: AssistantMarket, entry: number, rxnRate: number): number {
  const taker = positive(market.takerRate) ? market.takerRate : HYPERLIQUID_BASE_TAKER_RATE;
  const roundTrip = entry * 2 * (taker + rxnRate);
  const spread = spreadOf(market) ?? 0;
  const atr = positive(market.atrHour) ? market.atrHour * STOP_ATR_SHARE : 0;
  return Math.max(atr, STOP_SPREADS * spread + roundTrip);
}

function wireOf(type: AssistantOrderType): Readonly<{ type: OrderType; tif: Tif }> {
  if (type === "post-only") return { type: "limit", tif: "Alo" };
  if (type === "limit") return { type: "limit", tif: "Gtc" };
  return { type: "market", tif: "Ioc" };
}

type Mode = Readonly<{ refuse: boolean }>;

/** Where the ticket's leverage came from: the person's words, a position held (Hyperliquid keeps its leverage), the venue's cap over what they said, or RXN's 2×. */
export type LeverageFrom = "person" | "position" | "venue-cap" | "default";

function leverageOf(p: TicketProposal, m: AssistantMarket, account: AssistantAccount): Readonly<{ leverage: number; from: LeverageFrom; marginMode: "isolated" | "cross"; aboveWord?: boolean }> {
  const held = account.holding && account.holding.size !== 0 ? account.holding : null;
  /* A market that holds a position trades at that position's leverage and margin mode — as the terminal's ticket does —
     and never above what the person said (or RXN's 2× without a word): then the ticket is refused, not raised. */
  if (held && positive(held.leverage)) {
    const word = positive(p.leverage) ? Math.floor(p.leverage) : ASSISTANT_DEFAULT_LEVERAGE;
    return { leverage: Math.floor(held.leverage), from: "position", marginMode: held.marginMode, aboveWord: Math.floor(held.leverage) > word };
  }
  const leverage = assistantLeverage(p.leverage, m.marketMax, m.coin);
  const from: LeverageFrom = positive(p.leverage) ? (leverage < Math.floor(p.leverage) ? "venue-cap" : "person") : "default";
  return { leverage, from, marginMode: "isolated" };
}

/** The middle of the book read now; the market's own price only without both sides. */
const freshMid = (m: AssistantMarket): number | null => {
  const bid = m.bids[0]?.price;
  const ask = m.asks[0]?.price;
  return positive(bid) && positive(ask) && ask > bid ? (bid + ask) / 2 : m.mid;
};

function work(p: TicketProposal, m0: AssistantMarket, account: AssistantAccount, mode: Mode): AssistantTicket {
  const m: AssistantMarket = { ...m0, mid: freshMid(m0) };
  const { leverage, from, marginMode, aboveWord } = leverageOf(p, m, account);
  const { type, tif } = wireOf(p.orderType);
  const tenths = ryntraTenthsFor(type, tif, m.growth);
  const rxnRate = tenths / 100_000;
  const stop = p.sizing.stop;
  const refPrice = positive(m.mid) ? m.mid : 0;
  const maxDriftBps = clampDrift(p.maxDriftBps);
  const isBuy = p.side === "long";
  const blank = (problem: AssistantProblem): AssistantTicket => ({
    market: m.coin,
    side: p.side,
    orderType: p.orderType,
    leverage,
    leverageSaid: from === "person",
    leverageFrom: from,
    marginMode,
    entry: 0,
    size: "0",
    sizeNumber: 0,
    notional: 0,
    margin: 0,
    liquidation: null,
    stop,
    takeProfit: p.takeProfit,
    atRisk: null,
    hyperliquidFee: 0,
    feeUpTo: false,
    rxnFee: 0,
    rxnRate,
    rxnExit: 0,
    slippageBps: null,
    exitSlippageBps: null,
    minStopDistance: 0,
    refPrice,
    maxDriftBps,
    fundingOverHorizon: null,
    onHolding: null,
    fillsNow: false,
    liquidationEstimate: false,
    total: 0,
    problem,
  });
  if (!positive(m.mid)) return blank("NO_MARKET_PRICE");
  if (!positive(stop)) return blank("NO_STOP");
  if (p.orderType !== "market" && !positive(p.price)) return blank("BAD_PRICE");
  const amount = p.sizing.kind === "risk" ? p.sizing.riskUsd : p.sizing.kind === "margin" ? p.sizing.marginUsd : p.sizing.coins;
  const build = (mid: number, fill: number | null = null, size: number = amount) =>
    buildOrderTicket({
      coin: m.coin,
      side: p.side,
      /* At the average fill: an immediate-or-cancel limit there, so the entry is the fill and the mark stays the market's. */
      type: fill !== null ? "limit" : type,
      tif: fill !== null ? "Ioc" : tif,
      stopMarket: true,
      sizeMode: p.sizing.kind === "risk" ? "risk" : p.sizing.kind === "margin" ? "margin" : "size",
      amount: size,
      limitPrice: fill !== null ? fill : p.orderType === "market" ? null : p.price,
      triggerPrice: null,
      trailPercent: null,
      tp: positive(p.takeProfit) ? p.takeProfit : null,
      sl: stop,
      reduceOnly: false,
      leverage,
      marginMode,
      mid,
      szDecimals: m.szDecimals,
      marketMax: m.marketMax,
      tiers: m.tiers,
      takerRate: m.takerRate ?? null,
      makerRate: m.makerRate ?? null,
      ryntraTenths: tenths,
      available: account.available,
      holding: account.holding,
      cross: account.cross ?? null,
    });
  /* A market order fills through the book, not at its middle: the size, the risk and the liquidation are worked out
     again at the average fill the book gives this size — the slippage is in the risk, not beside it. */
  /* A limit priced through the book fills at once, at the book — worked out like a market order at its average fill (never
     past its own price), so the stop's side and distance are checked against the price it really trades at. */
  const fillsNow = p.orderType === "limit" && positive(p.price) && (isBuy ? p.price >= (m.asks[0]?.price ?? Infinity) : p.price <= (m.bids[0]?.price ?? 0));
  let ticket = build(m.mid);
  let slippageBps: number | null = null;
  let fillAt: number | null = null;
  if ((p.orderType === "market" || fillsNow) && ticket.sizeNumber > 0) {
    slippageBps = slippageOf(ticket.sizeNumber, isBuy, m);
    if (slippageBps !== null) {
      const atBook = m.mid * (1 + ((isBuy ? 1 : -1) * slippageBps) / 10_000);
      const fill = fillsNow ? (isBuy ? Math.min(atBook, p.price!) : Math.max(atBook, p.price!)) : atBook;
      fillAt = fill;
      ticket = build(m.mid, fill);
      slippageBps = slippageOf(ticket.sizeNumber, isBuy, m) ?? slippageBps;
    }
  }
  /* The stop closes the same coins through the book: today's walk for them on the closing side is added to the risk — on a thin
     book a stop never fills at its own price (every order type, not only market). */
  let exitSlippageBps = ticket.opening > 0 ? slippageOf(ticket.opening, !isBuy, m) : null;
  /* Sized by the risk: the size shrinks so the risk the person set holds with the stop's own walk in it. */
  if (p.sizing.kind === "risk" && exitSlippageBps !== null && exitSlippageBps > 0 && ticket.lossAtStop !== null && ticket.lossAtStop > 0) {
    const walk = (ticket.opening * stop * exitSlippageBps) / 10_000;
    ticket = build(m.mid, fillAt, amount * (ticket.lossAtStop / (ticket.lossAtStop + walk)));
    exitSlippageBps = ticket.opening > 0 ? slippageOf(ticket.opening, !isBuy, m) ?? exitSlippageBps : null;
  }
  const exitCost = exitSlippageBps !== null ? (ticket.opening * stop * exitSlippageBps) / 10_000 : 0;
  const noise = noiseRead(m);
  const need = minStopDistance(m, ticket.entry || m.mid, rxnRate);
  const horizon = positive(p.horizonHours) ? p.horizonHours : null;
  const fundingOverHorizon = horizon !== null && m.fundingHourly !== null && ticket.notional > 0 ? holdingCost(p.side, ticket.notional, m.fundingHourly, horizon) : null;
  /* The closing leg carries the same builder as the order (TP and SL ride in the same action). */
  const rxnExit = ticket.opening * stop * rxnRate;
  /* A limit on the far side of the book is no resting order: it takes liquidity at once. */
  /* A stop inside the noise is said first: it is why the size came out as it did. */
  const sideOk = ticket.problem !== "SL_SIDE" && ticket.problem !== "NO_PRICE";
  let problem: AssistantProblem | null = ticket.problem;
  if (mode.refuse && aboveWord) problem = "POSITION_LEVERAGE";
  else if (mode.refuse && ticket.reduces && ticket.opening <= 0) problem = "ONLY_REDUCES";
  else if (mode.refuse && ticket.flips) problem = "FLIPS";
  else if (mode.refuse && fillsNow) problem = "LIMIT_THROUGH_BOOK";
  else if (mode.refuse && sideOk && !noise) problem = "NOISE_NOT_READ";
  else if (mode.refuse && sideOk && ticket.entry > 0 && Math.abs(ticket.entry - stop) < need) problem = "STOP_TOO_CLOSE";
  else if (problem === null && mode.refuse && p.orderType === "market" && ticket.sizeNumber > 0 && (slippageBps === null || slippageBps > MAX_SLIPPAGE_BPS)) problem = "BOOK_TOO_THIN";
  /* The book does not hold the stop's exit either: the risk said would not be the risk taken — for a limit or post-only too. */
  else if (problem === null && mode.refuse && ticket.opening > 0 && (exitSlippageBps === null || exitSlippageBps > MAX_SLIPPAGE_BPS)) problem = "BOOK_TOO_THIN";
  return {
    market: m.coin,
    side: p.side,
    orderType: p.orderType,
    leverage,
    leverageSaid: from === "person",
    leverageFrom: from,
    marginMode,
    entry: ticket.entry,
    size: ticket.size,
    sizeNumber: ticket.sizeNumber,
    notional: ticket.notional,
    margin: ticket.margin,
    liquidation: ticket.liquidationPrice,
    stop,
    takeProfit: positive(p.takeProfit) ? p.takeProfit : null,
    atRisk: ticket.lossAtStop === null ? null : ticket.lossAtStop + exitCost,
    hyperliquidFee: ticket.hyperliquidFee,
    feeUpTo: ticket.feeUpTo,
    rxnFee: ticket.ryntraFee,
    rxnRate,
    rxnExit,
    slippageBps,
    exitSlippageBps,
    minStopDistance: need,
    refPrice,
    maxDriftBps,
    fundingOverHorizon,
    onHolding: account.holding && account.holding.size !== 0 ? (ticket.flips ? "flips" : ticket.reduces ? "reduces" : "adds") : null,
    fillsNow,
    liquidationEstimate: ticket.liquidationEstimate,
    total: ticket.total,
    problem,
  };
}

/** Whether the market's noise was read: the hour's ATR and both sides of the book — the stop's floor needs both. */
export function noiseRead(m: Pick<AssistantMarket, "atrHour" | "bids" | "asks">): boolean {
  return positive(m.atrHour) && spreadOf(m) !== null;
}

/** The real ticket of a proposal, or the same numbers with the reason it is refused. */
export function assistantTicket(p: TicketProposal, m: AssistantMarket, account: AssistantAccount): AssistantTicket {
  return work(p, m, account, { refuse: true });
}

/**
 * «Check my trade»: the person's own trade, worked out the same way — facts, never a refusal: the risk to their stop,
 * the liquidation, the fees, the slippage, funding over their horizon, and whether the stop sits inside the noise.
 */
export type TradeCheck = AssistantTicket &
  Readonly<{
    /** Null — the market's noise was not read now. */
    stopInsideNoise: boolean | null;
    /** How far the liquidation is from the entry, in percent of it. */
    liquidationDistancePct: number | null;
    /** The stop fires before the liquidation (on its side of it). */
    stopBeforeLiquidation: boolean | null;
  }>;

export function checkTrade(p: TicketProposal, m: AssistantMarket, account: AssistantAccount): TradeCheck {
  const t = work(p, m, account, { refuse: false });
  const sign = p.side === "long" ? 1 : -1;
  const liquidationDistancePct = t.liquidation !== null && t.entry > 0 ? (Math.abs(t.entry - t.liquidation) / t.entry) * 100 : null;
  const stopBeforeLiquidation = t.liquidation !== null ? (t.stop - t.liquidation) * sign > 0 : null;
  return { ...t, stopInsideNoise: !noiseRead(m) ? null : t.entry > 0 && Math.abs(t.entry - t.stop) < t.minStopDistance, liquidationDistancePct, stopBeforeLiquidation };
}

/** A position held now, as the account reads it. */
export type HeldPosition = Readonly<{
  coin: string;
  /** Signed: above zero long. */
  size: number;
  entry: number | null;
  liquidation: number | null;
  /** The person's own stop, if one rests (not Guard) — taken as covering the whole position. */
  stop: number | null;
  /** Every stop that rests (not Guard), each with the coins it closes — null for one on the whole position. Wins over `stop`. */
  stops?: readonly Readonly<{ price: number | null; size: number | null; trailing?: boolean; reduceOnly?: boolean }>[];
}>;

export type PositionFacts = Readonly<{
  coin: string;
  side: PerpSide;
  notional: number;
  liquidationDistancePct: number | null;
  /** Funding a day at this hour's rate: above zero paid, below received. */
  fundingPerDay: number | null;
  /** Dollars lost from here to the person's stops, on the coins they close, the close's fees in; null without a stop. */
  toStop: number | null;
  /** Coins no stop closes before liquidation — they ride to it (or to Guard); 0 when the stops cover it all. */
  unprotectedSize: number;
  /** Stops at or past the liquidation price: liquidation comes first, so they never fire. */
  stopsPastLiquidation: readonly number[];
  /** Never true now: a trailing stop not yet armed protects nothing (kept for the shape). */
  toStopPartial: boolean;
  /** The visible book does not hold the stops' coins: a stop would fill well past its price, more than the loss said. */
  stopsWalkUnread: boolean;
  /** Trailing stops not yet armed — they arm only in profit, at this price (null: not read): their coins are unprotected. */
  trailingUnarmed: readonly (number | null)[];
  /** Stops that are not reduce-only and larger than what is left to close: past it they open the other way, with no stop. */
  flips: readonly Readonly<{ price: number; size: number }>[];
  /** The result at the stops against the entry, fees in: above zero the stops lock in a profit. Null — no entry or no stop. */
  resultAtStops: number | null;
  /** Bps of slippage to close it all now at the market; null — the book does not hold it. */
  closeSlippageBps: number | null;
}>;

/** A held position's facts — the «Check my ETH» numbers. */
export function positionFacts(position: HeldPosition, m0: AssistantMarket): PositionFacts | null {
  const m: AssistantMarket = { ...m0, mid: freshMid(m0) };
  if (position.size === 0 || !positive(m.mid)) return null;
  const side: PerpSide = position.size > 0 ? "long" : "short";
  const size = Math.abs(position.size);
  const notional = size * m.mid;
  const sign = side === "long" ? 1 : -1;
  const taker = positive(m.takerRate) ? m.takerRate : HYPERLIQUID_BASE_TAKER_RATE;
  const rxnRate = ryntraTenthsFor("market", "Ioc", m.growth) / 100_000;
  const liquidationDistancePct = positive(position.liquidation) ? (Math.abs(m.mid - position.liquidation) / m.mid) * 100 : null;
  /* Each stop closes its own coins, the nearest first; what none closes is said apart — never put behind the first stop. */
  /* A stop at or past the liquidation never fires — liquidation comes first: it protects nothing. */
  const past = (price: number) => positive(position.liquidation) && (price - position.liquidation) * sign <= 0;
  const all = position.stops ?? (positive(position.stop) ? [{ price: position.stop, size: null }] : []);
  /* A trailing stop arms only when the price reaches its activation, in profit: until then it protects nothing on the way down.
     Counted only once armed — a trigger on the loss side of the price. */
  const armed = (s: { price: number | null; trailing?: boolean }) => !s.trailing || (positive(s.price) && positive(m.mid) && (m.mid - s.price) * sign > 0);
  const trailingUnarmed = all.filter((s) => !armed(s)).map((s) => (positive(s.price) ? s.price : null));
  const priced = all.filter((s): s is { price: number; size: number | null; trailing?: boolean; reduceOnly?: boolean } => armed(s) && positive(s.price));
  const moving: typeof all = [];
  const stopsPastLiquidation = priced.filter((s) => past(s.price)).map((s) => s.price);
  const stops = priced
    .filter((s) => !past(s.price))
    .slice()
    .sort((a, b) => (b.price - a.price) * sign);
  /* Coins counted on the market's own lot: 0.7 + 0.3 closes 1 exactly — no float residue said as «unprotected». */
  const lot = 10 ** -Math.max(0, m.szDecimals);
  const snap = (x: number) => (x < lot / 2 ? 0 : Number((Math.round(x / lot) * lot).toFixed(Math.max(0, m.szDecimals))));
  let left = size;
  let toStop: number | null = stops.length ? 0 : null;
  let resultAtStops: number | null = stops.length && positive(position.entry) ? 0 : null;
  const flips: { price: number; size: number }[] = [];
  /* Each stop sells (or buys back) its coins through the book: today's walk for the coins closed so far is in the loss — a stop
     never fills at its own price on a thin book. Null walk: the book does not hold them. */
  let walked = 0;
  let stopsWalkUnread = false;
  for (const s of stops) {
    const coins = left <= 0 ? 0 : s.size === null || !(s.size > 0) ? left : Math.min(left, s.size);
    /* Not reduce-only and bigger than what it closes: the rest opens a position the other way, unprotected. */
    if (s.reduceOnly === false && s.size !== null && s.size > coins + lot / 2) flips.push({ price: s.price, size: snap(s.size - coins) });
    if (coins <= 0) continue;
    const walkBps = slippageOf(walked + coins, side === "short", m);
    if (walkBps === null) stopsWalkUnread = true;
    const walk = walkBps === null ? 0 : (coins * s.price * walkBps) / 10_000;
    walked += coins;
    toStop! += coins * ((m.mid - s.price) * sign + s.price * (taker + rxnRate)) + walk;
    if (resultAtStops !== null) resultAtStops += coins * ((s.price - position.entry!) * sign - s.price * (taker + rxnRate)) - walk;
    left = snap(left - coins);
  }
  /* A trailing stop not yet armed has no price to work a loss from — but its coins are covered, never «unprotected». */
  let toStopPartial = false;
  for (const s of moving) {
    if (left <= 0) break;
    left = snap(left - (s.size === null || !(s.size > 0) ? left : Math.min(left, s.size)));
    toStopPartial = true;
  }
  return {
    coin: m.coin,
    side,
    notional,
    liquidationDistancePct,
    fundingPerDay: m.fundingHourly === null ? null : holdingCost(side, notional, m.fundingHourly, 24),
    toStop,
    unprotectedSize: Math.max(0, left),
    stopsPastLiquidation,
    toStopPartial,
    stopsWalkUnread,
    trailingUnarmed,
    flips,
    resultAtStops,
    closeSlippageBps: slippageOf(size, side === "short", m),
  };
}

/**
 * The ATR of the hour: the average true range of hourly candles (each candle's high − low, widened to the previous
 * close), over the last `count`. Null with fewer than two candles.
 */
export function atrOf(candles: readonly Readonly<{ high: number; low: number; close: number }>[], count = 14): number | null {
  const rows = candles.slice(-(count + 1));
  if (rows.length < 2) return null;
  let sum = 0;
  let n = 0;
  for (let i = 1; i < rows.length; i += 1) {
    const c = rows[i]!;
    const prev = rows[i - 1]!.close;
    sum += Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev));
    n += 1;
  }
  return n > 0 ? sum / n : null;
}
