/**
 * The terminal's ticket: market, limit (good till
 * cancelled, immediate-or-cancel, post-only), stop-market and stop-limit, a
 * trailing stop, reduce-only, TP and SL as a bracket, a size in dollars, in
 * coins or from the dollars the person is ready to lose at the stop — on
 * isolated or cross margin — and before the button the liquidation and both
 * fees, in percent and dollars.
 *
 * - **RXN's fee** — by the market, wherever the order is placed
 *   from: 0.02 % on every order that may take liquidity, 0.005 % on a HIP-3
 *   market in growth mode, 0 on post-only. Hyperliquid takes the
 *   builder per order, not per fill, so a resting limit pays it even when it
 *   fills as a maker: only post-only is sure to pay none, and the ticket says
 *   so in words. The ceiling the person approves stays 0.05 %. A trailing stop
 *   carries no builder at all — Hyperliquid's action has no field for it.
 * - **Hyperliquid's fee**: the person's taker rate for what takes liquidity
 *   (market, IOC, a stop when it fires, TP and SL), the maker rate for
 *   post-only; a resting limit may become either, so its fee is said as «up
 *   to» the taker rate.
 * - **Trigger orders** — a stop, TP and SL — fill at the market once they
 *   fire; their limit sits 10 % beyond the trigger, Hyperliquid's own room for
 *   a triggered market order.
 *
 * Pure: the page, the proof on Hyperliquid's testnet and `node --test` run
 * the same arithmetic. Relative imports only.
 */

import type { OrderKind } from "./actions.ts";
import type { IntentOrder } from "./intent.ts";
import { orderSizeWanted } from "./order-size.ts";
import {
  HYPERLIQUID_BASE_TAKER_RATE,
  MIN_ORDER_USD,
  crossLiquidationPrice,
  isolatedLiquidationPrice,
  leverageCeiling,
  marketLimitPrice,
  maintenanceAt,
  maxLeverageAt,
  wirePrice,
  wireSize,
  type MarginTier,
  type PerpSide,
} from "./market.ts";

/** Hyperliquid's base maker rate on perps, when the person's own is not known yet. */
export const HYPERLIQUID_BASE_MAKER_RATE = 0.00015;

/** Ryntra's rates in Hyperliquid's tenths of a basis point: 0.02 % on an order, post-only and a trailing stop 0. */
export const RYNTRA_FEE_TENTHS = { order: 20, maker: 0 } as const;

/**
 * RXN's rate on a HIP-3 market in growth mode: 0.005 % — Hyperliquid cuts its own fee there by 90 % or
 * more (trading/fees: 0.9 bps taker on trade[XYZ]), and 0.02 % would be the dearest part of the trade.
 */
export const RYNTRA_GROWTH_TENTHS = 5;

export type OrderType = "market" | "limit" | "stop" | "trailing";
export type Tif = "Gtc" | "Ioc" | "Alo";
/** The amount as typed: dollars put up (margin and fees), coins, or dollars lost if the stop is hit. */
export type SizeMode = "margin" | "size" | "risk";
export type MarginMode = "isolated" | "cross";

/** Room a triggered order has to fill beyond its trigger — Hyperliquid's own for a triggered market order. */
export const TRIGGER_SLIPPAGE = 0.1;

/** Ryntra's fee on one order, in tenths of a basis point — the same on every view, the phone and the default page; on a HIP-3 market in growth mode (`growth`), RXN's growth rate. */
export function ryntraTenthsFor(type: OrderType, tif: Tif, growth = false): number {
  if (type === "trailing") return 0;
  if (type === "limit" && tif === "Alo") return RYNTRA_FEE_TENTHS.maker;
  return growth ? RYNTRA_GROWTH_TENTHS : RYNTRA_FEE_TENTHS.order;
}

export type Holding = Readonly<{ size: number; entry: number | null; margin: number | null; marginMode: MarginMode; leverage: number | null }>;

export type OrderTicketInput = Readonly<{
  coin: string;
  side: PerpSide;
  type: OrderType;
  tif: Tif;
  /** A stop that fills at the market once it fires; else at `limitPrice`. */
  stopMarket: boolean;
  sizeMode: SizeMode;
  amount: number;
  limitPrice: number | null;
  triggerPrice: number | null;
  trailPercent: number | null;
  tp: number | null;
  sl: number | null;
  reduceOnly: boolean;
  leverage: number;
  marginMode: MarginMode;
  mid: number | null;
  szDecimals: number;
  marketMax: number;
  tiers?: readonly MarginTier[] | null;
  takerRate?: number | null;
  makerRate?: number | null;
  ryntraTenths: number;
  /** Dollars free to trade with, or null before a wallet answers. */
  available?: number | null;
  /** The cross account: its value and the maintenance its other cross positions need. */
  cross?: Readonly<{ accountValue: number; maintenance: number }> | null;
  /** The position this market holds now. */
  holding?: Holding | null;
}>;

export type OrderTicketProblem =
  | "NO_AMOUNT"
  | "NO_PRICE"
  | "BELOW_MINIMUM"
  | "ABOVE_CEILING"
  | "NOT_ENOUGH"
  | "POST_ONLY_CROSSES"
  | "STOP_SIDE"
  | "TP_SIDE"
  | "SL_SIDE"
  | "SL_PAST_LIQUIDATION"
  | "RISK_NEEDS_STOP"
  | "NO_POSITION"
  /** Reduce-only on the side of the position held: it would only add. */
  | "SAME_SIDE"
  /** A trailing stop with no usable distance. */
  | "NO_TRAIL";

export type OrderTicket = Readonly<{
  /** The price the order is expected to fill at: the middle of the book, the limit, or the trigger. */
  entry: number;
  size: string;
  sizeNumber: number;
  notional: number;
  /** The margin this order adds (none when it only reduces). */
  margin: number;
  liquidationPrice: number | null;
  /** Cross: an estimate — other positions move it too. */
  liquidationEstimate: boolean;
  hyperliquidRate: number;
  hyperliquidFee: number;
  /** A resting limit may fill as maker: its Hyperliquid fee is at most this. */
  feeUpTo: boolean;
  ryntraRate: number;
  ryntraFee: number;
  /** The rate a TP or an SL riding with the order pays to leave at the market: Hyperliquid's taker rate and RXN's. */
  exitRate: number;
  /** What leaves the free balance: the margin and both fees. */
  total: number;
  /** Dollars lost if the SL fires, both fees on both sides included; null without one. */
  lossAtStop: number | null;
  /** Dollars made if the TP fires, after both fees on both sides; null without one. */
  gainAtTarget: number | null;
  /** The order works against the position this market holds: it shrinks it, and past it opens the other way. */
  reduces: boolean;
  /** What of the order opens a position: all of it, what goes past the position it works against, or nothing. */
  opening: number;
  /** It closes the position held and opens the other way. */
  flips: boolean;
  /** TP and SL ride with it — only on what it opens, as wire sizes. */
  bracket: boolean;
  bracketSize: string;
  problem: OrderTicketProblem | null;
}>;

const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** The price an order is worked out at. */
function entryOf(input: OrderTicketInput): number | null {
  if (input.type === "market" || input.type === "trailing") return positive(input.mid) ? input.mid : null;
  if (input.type === "limit") return positive(input.limitPrice) ? input.limitPrice : null;
  /* A stop: at its trigger when it fills at the market; at its limit otherwise. */
  if (!positive(input.triggerPrice)) return null;
  if (input.stopMarket) return input.triggerPrice;
  return positive(input.limitPrice) ? input.limitPrice : null;
}

export function buildOrderTicket(input: OrderTicketInput): OrderTicket {
  const isBuy = input.side === "long";
  const sign = isBuy ? 1 : -1;
  const ceiling = leverageCeiling(input.coin, input.marketMax);
  const leverage = Math.min(Math.max(1, Math.floor(input.leverage)), ceiling);
  const taker = positive(input.takerRate) ? input.takerRate : HYPERLIQUID_BASE_TAKER_RATE;
  /* A maker rate may be zero or a rebate (below zero): taken as it is, never replaced by the base fee. */
  const maker = typeof input.makerRate === "number" && Number.isFinite(input.makerRate) && input.makerRate > -0.01 ? input.makerRate : HYPERLIQUID_BASE_MAKER_RATE;
  const making = input.type === "limit" && input.tif === "Alo";
  const hyperliquidRate = making ? maker : taker;
  const feeUpTo = input.type === "limit" && input.tif === "Gtc";
  const ryntraRate = Math.max(0, input.ryntraTenths) / 100_000;
  const openRate = hyperliquidRate + ryntraRate;
  /* Leaving at a TP or an SL takes liquidity. Its legs go in the same action as this order and carry the same builder,
     so Ryntra's part is this order's rate: none when it is post-only. */
  const exitRate = taker + (input.type === "trailing" ? 0 : Math.max(0, input.ryntraTenths) / 100_000);
  const holding = input.holding && input.holding.size !== 0 ? input.holding : null;
  const holdingSide: PerpSide | null = holding ? (holding.size > 0 ? "long" : "short") : null;
  const reduces = holding !== null && holdingSide !== input.side;
  const onlyReduces = input.reduceOnly || input.type === "trailing";

  const empty = (problem: OrderTicketProblem, entry = 0): OrderTicket => ({
    entry,
    size: "0",
    sizeNumber: 0,
    notional: 0,
    margin: 0,
    liquidationPrice: null,
    liquidationEstimate: false,
    hyperliquidRate,
    hyperliquidFee: 0,
    feeUpTo,
    ryntraRate,
    ryntraFee: 0,
    exitRate,
    total: 0,
    lossAtStop: null,
    gainAtTarget: null,
    reduces,
    opening: 0,
    flips: false,
    bracket: false,
    bracketSize: "0",
    problem,
  });

  if (onlyReduces && !holding) return empty("NO_POSITION");
  if (onlyReduces && !reduces) return empty("SAME_SIDE");
  if (input.type === "trailing" && !trailingPercent(input.trailPercent ?? 0)) return empty("NO_TRAIL");
  const entry = entryOf(input);
  if (entry === null) return empty("NO_PRICE");

  /* The size, three ways. */
  let sizeWanted = 0;
  if (input.type === "trailing") sizeWanted = Math.abs(holding?.size ?? 0);
  else {
    const wanted = orderSizeWanted({ way: input.sizeMode, amount: input.amount, entry, leverage, openRate, exitRate, sl: input.sl });
    if (wanted.problem) return empty(wanted.problem, entry);
    sizeWanted = wanted.coins;
  }
  /* A reduce-only order is never larger than the position it reduces. */
  if (onlyReduces && holding) sizeWanted = Math.min(sizeWanted, Math.abs(holding.size));
  const size = wireSize(sizeWanted, input.szDecimals);
  const sizeNumber = Number(size);
  const notional = sizeNumber * entry;
  const hyperliquidFee = notional * hyperliquidRate;
  const ryntraFee = notional * ryntraRate;

  /* What of the order opens a position: all of it, or what goes past the position it works against. */
  const opening = onlyReduces ? 0 : reduces && holding ? Math.max(0, Number(wireSize(sizeNumber - Math.abs(holding.size), input.szDecimals))) : sizeNumber;
  const flips = reduces && opening > 0;
  const margin = (opening * entry) / leverage;
  const total = margin + hyperliquidFee + ryntraFee;
  /* TP and SL protect what the order opens; an order that only shrinks a position carries none of its own. */
  const bracket = opening > 0;
  const bracketSize = bracket ? wireSize(opening, input.szDecimals) : "0";
  const tp = bracket && positive(input.tp) ? input.tp : null;
  const sl = bracket && positive(input.sl) ? input.sl : null;

  /* Where the position after this order is liquidated — worked from the market's price now, as Hyperliquid marks it:
     the part opening at another price brings its profit or loss to now; what is held is already at the mark (its margin,
     the cross account's value and the maintenance its cross positions need). The order's fee comes out of the money
     behind the position — Hyperliquid takes an isolated position's fee out of its own margin (testnet) — and
     the position is weighed in the tier it is worth at its liquidation (`market.ts`, `liquidationAcross`). */
  let liquidationPrice: number | null = null;
  const crossMode = input.marginMode === "cross";
  if (opening > 0) {
    const mark = positive(input.mid) ? input.mid : entry;
    const adding = holding !== null && !reduces;
    const heldSize = adding && holding ? Math.abs(holding.size) : 0;
    const finalSize = heldSize + opening;
    const tierMax = maxLeverageAt(finalSize * mark, input.marketMax, input.tiers);
    const carried = opening * sign * (mark - entry);
    const fees = hyperliquidFee + ryntraFee;
    if (crossMode) {
      const cross = input.cross;
      if (cross) {
        const heldMaintenance = heldSize > 0 ? maintenanceAt(heldSize * mark, input.marketMax, input.tiers).margin : 0;
        liquidationPrice = crossLiquidationPrice({ side: input.side, entry: mark, size: finalSize, accountValue: cross.accountValue - fees + carried, otherMaintenance: Math.max(0, cross.maintenance - heldMaintenance), maxLeverage: tierMax, tiers: input.tiers });
      }
    } else {
      const heldMargin = adding && holding ? (holding.margin ?? 0) : 0;
      /* A long at 1× — its money the whole value at its entry, a market buy, a limit under the mark, or more bought to one
         held at 1× — is liquidated only by the fee taken out of it, a few hundredths of a percent of the price (testnet: an
         ETH long at 1×, Hyperliquid's liquidationPx 0.78 at 1709): said as none, and the Guard stands nothing there. */
      const covered = input.side === "long" && leverage <= 1 && (!adding || (holding?.leverage ?? leverage) <= 1);
      liquidationPrice = covered ? null : isolatedLiquidationPrice({ side: input.side, entry: mark, size: finalSize, margin: heldMargin + margin + carried - fees, maxLeverage: tierMax, tiers: input.tiers });
    }
  }

  const lossAtStop = sl !== null ? opening * (Math.abs(entry - sl) + entry * openRate + sl * exitRate) : null;
  const gainAtTarget = tp !== null ? opening * (Math.abs(tp - entry) - entry * openRate - tp * exitRate) : null;

  let problem: OrderTicketProblem | null = null;
  const tierMax = maxLeverageAt(notional, input.marketMax, input.tiers);
  if (!(sizeNumber > 0)) problem = "NO_AMOUNT";
  else if (opening > 0 && opening * entry < MIN_ORDER_USD && !reduces) problem = "BELOW_MINIMUM";
  /* What only reduces is never stopped by what opening would need: the ceiling, the free balance. */
  else if (opening > 0 && (input.leverage > ceiling || leverage > tierMax)) problem = "ABOVE_CEILING";
  else if (making && positive(input.mid) && (isBuy ? entry >= input.mid : entry <= input.mid)) problem = "POST_ONLY_CROSSES";
  else if (input.type === "stop" && positive(input.mid) && positive(input.triggerPrice) && (isBuy ? input.triggerPrice <= input.mid : input.triggerPrice >= input.mid)) problem = "STOP_SIDE";
  else if (tp !== null && (tp - entry) * sign <= 0) problem = "TP_SIDE";
  else if (sl !== null && (sl - entry) * sign >= 0) problem = "SL_SIDE";
  else if (sl !== null && liquidationPrice !== null && (sl - liquidationPrice) * sign <= 0) problem = "SL_PAST_LIQUIDATION";
  else if (opening > 0 && typeof input.available === "number" && total > input.available + 1e-9) problem = "NOT_ENOUGH";

  return {
    entry,
    size,
    sizeNumber,
    notional,
    margin,
    liquidationPrice,
    liquidationEstimate: crossMode && liquidationPrice !== null,
    hyperliquidRate,
    hyperliquidFee,
    feeUpTo,
    ryntraRate,
    ryntraFee,
    exitRate,
    total,
    lossAtStop,
    gainAtTarget,
    reduces,
    opening,
    flips,
    bracket,
    bracketSize,
    problem,
  };
}

/** The limit of a triggered order that fills at the market: 10 % beyond the trigger, against the side. */
export function triggerLimit(trigger: number, isBuy: boolean, szDecimals: number): string {
  return wirePrice(trigger * (isBuy ? 1 + TRIGGER_SLIPPAGE : 1 - TRIGGER_SLIPPAGE), szDecimals);
}

export type TicketMarket = Readonly<{ asset: number; coin: string; szDecimals: number }>;

/**
 * The orders Hyperliquid takes for a ticket: the order itself and, when TP or
 * SL is set on an order that opens, both as its bracket (`normalTpsl`) — legs
 * that only reduce, filled at the market once they fire. `mid` — the middle
 * of the book at the click, for a market order's limit.
 */
export function ticketOrders(
  input: Pick<OrderTicketInput, "side" | "type" | "tif" | "stopMarket" | "limitPrice" | "triggerPrice" | "tp" | "sl" | "reduceOnly">,
  ticket: Pick<OrderTicket, "size"> & Partial<Pick<OrderTicket, "bracket" | "bracketSize">>,
  market: TicketMarket,
  mid: number,
): Readonly<{ orders: readonly IntentOrder[]; grouping: "na" | "normalTpsl" }> {
  if (input.type === "trailing") throw new Error("A trailing stop is its own action.");
  const isBuy = input.side === "long";
  const base = { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals };
  let price: string;
  let kind: OrderKind;
  if (input.type === "market") {
    price = marketLimitPrice(mid, isBuy, market.szDecimals);
    kind = { limit: { tif: "Ioc" } };
  } else if (input.type === "limit") {
    if (!positive(input.limitPrice)) throw new Error("A limit order names its price.");
    price = wirePrice(input.limitPrice, market.szDecimals);
    kind = { limit: { tif: input.tif } };
  } else {
    if (!positive(input.triggerPrice)) throw new Error("A stop names its trigger.");
    const trigger = wirePrice(input.triggerPrice, market.szDecimals);
    if (input.stopMarket) price = triggerLimit(input.triggerPrice, isBuy, market.szDecimals);
    else if (positive(input.limitPrice)) price = wirePrice(input.limitPrice, market.szDecimals);
    else throw new Error("A stop-limit names its limit.");
    /* A stop to enter or leave: buying above the market or selling below it — Hyperliquid's «sl» trigger (testnet, 11.10). */
    kind = { trigger: { isMarket: input.stopMarket, triggerPx: trigger, tpsl: "sl" } };
  }
  const orders: IntentOrder[] = [{ ...base, isBuy, price, size: ticket.size, reduceOnly: input.reduceOnly, kind }];
  /* TP and SL ride only on what the order opens (`bracket`), sized to it; an order that only reduces carries none. */
  const legSize = ticket.bracketSize ?? ticket.size;
  if (!input.reduceOnly && ticket.bracket !== false && Number(legSize) > 0) {
    for (const [at, tpsl] of [
      [input.tp, "tp"],
      [input.sl, "sl"],
    ] as const) {
      if (!positive(at)) continue;
      orders.push({ ...base, isBuy: !isBuy, price: triggerLimit(at, !isBuy, market.szDecimals), size: legSize, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: wirePrice(at, market.szDecimals), tpsl } } });
    }
  }
  return { orders, grouping: orders.length > 1 ? "normalTpsl" : "na" };
}

/** TP and SL on a whole position (`positionTpsl`): legs that only reduce, sized to the position, at the market once they fire. */
export function positionTpslOrders(market: TicketMarket, positionSize: number, tp: number | null, sl: number | null): readonly IntentOrder[] {
  const isBuy = positionSize < 0;
  const size = wireSize(Math.abs(positionSize), market.szDecimals);
  const orders: IntentOrder[] = [];
  for (const [at, tpsl] of [
    [tp, "tp"],
    [sl, "sl"],
  ] as const) {
    if (!positive(at)) continue;
    orders.push({ asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy, price: triggerLimit(at, isBuy, market.szDecimals), size, reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: wirePrice(at, market.szDecimals), tpsl } } });
  }
  return orders;
}

/** Turn a position round in one order: the other side, twice its size, at the market — not reduce-only (testnet, 11.10). */
export function reverseOrder(market: TicketMarket, positionSize: number, mid: number): IntentOrder {
  const isBuy = positionSize < 0;
  return { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy, price: marketLimitPrice(mid, isBuy, market.szDecimals), size: wireSize(Math.abs(positionSize) * 2, market.szDecimals), reduceOnly: false, kind: { limit: { tif: "Ioc" } } };
}

/** A trailing distance as Hyperliquid's wire takes it: a plain decimal of at most two places, «1.5». */
export function trailingPercent(value: number): string | null {
  if (!positive(value)) return null;
  const text = (Math.round(value * 100) / 100).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return Number(text) > 0 ? text : null;
}

/** An open order as the page reads it — the fields a move needs (`PerpOrder` of `info.ts`). */
export type MovableOrder = Readonly<{
  side: "buy" | "sell";
  type: "limit" | "stopMarket" | "stopLimit" | "takeProfitMarket" | "takeProfitLimit" | "trailing" | "market" | "unknown";
  limitPrice: number;
  triggerPrice: number | null;
  size: number;
  reduceOnly: boolean;
  tif: string | null;
}>;

/**
 * An open order moved to a new price, as one `modify` takes it: a limit to its
 * new limit; a trigger to its new trigger — at the market with the usual room,
 * or a stop-limit keeping the gap between its trigger and its limit. What is
 * left of it, not what it started as. Null for what does not move in place: a
 * trailing stop (it follows the price itself) and anything else.
 */
export function movedOrder(order: MovableOrder, market: TicketMarket, price: number): IntentOrder | null {
  if (!positive(price)) return null;
  const isBuy = order.side === "buy";
  const base = { asset: market.asset, coin: market.coin, szDecimals: market.szDecimals, isBuy, size: wireSize(order.size, market.szDecimals), reduceOnly: order.reduceOnly };
  /* A limit is changed only as maker-only: Hyperliquid places the new one only if the old one was still there to cancel,
     and such a change must be post-only — so a change never fills at once and never doubles an order that filled a
     moment before. */
  if (order.type === "limit") return { ...base, price: wirePrice(price, market.szDecimals), kind: { limit: { tif: "Alo" } } };
  const tpsl = order.type === "takeProfitMarket" || order.type === "takeProfitLimit" ? "tp" : order.type === "stopMarket" || order.type === "stopLimit" ? "sl" : null;
  /* A trigger changes only with «always place», which puts the new one even when the old one already fired: only an exit
     that reduces is safe so — an entry stop that fired a moment before would open the position twice. */
  if (!tpsl || order.triggerPrice === null || !order.reduceOnly) return null;
  const triggerPx = wirePrice(price, market.szDecimals);
  if (order.type === "stopMarket" || order.type === "takeProfitMarket") return { ...base, price: triggerLimit(price, isBuy, market.szDecimals), kind: { trigger: { isMarket: true, triggerPx, tpsl } } };
  const limit = order.limitPrice + (price - order.triggerPrice);
  if (!positive(limit)) return null;
  return { ...base, price: wirePrice(limit, market.szDecimals), kind: { trigger: { isMarket: false, triggerPx, tpsl } } };
}
