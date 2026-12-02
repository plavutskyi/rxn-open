/**
 * Scalper auto-brackets, hold-key SL/TP, cancel-on-close, 2-tier wall thresholds & 1-click breakeven math
 * (RXN Pro DOM v2): pure, deterministic calculations for fee-adjusted Breakeven (BE) stop-loss placement,
 * automatic SL stop / TP reduce-only post-only limit brackets, hold-key (`E + click`) SL/TP placement,
 * automatic limit-cancel on position close, and 2-tier wall highlighting.
 *
 * Pure: relative imports only, so `node --test` runs directly with zero browser or signing dependencies.
 */

import type { DomSide } from "./dom.ts";
import { wireSize } from "./market.ts";
import { bookRefusal, priceOnTick, priceText, type ProBook, type ProMarket, type ProPosition } from "./prodom.ts";

const positive = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

export type BracketRefusal = "NO_POSITION" | "SPOT_STOP" | "NO_BOOK" | "DOWN" | "STALE" | "NOT_IN_PROFIT" | "NO_PRICE" | "MINIMUM" | "WRONG_SIDE";

export type StopBracketPlan = Readonly<{
  kind: "stop";
  role: "be" | "sl";
  side: DomSide;
  trigger: string;
  triggerPrice: number;
  size: string;
  usd: number;
  reduceOnly: true;
}>;

export type LimitBracketPlan = Readonly<{
  kind: "limit";
  role: "tp";
  side: DomSide;
  price: string;
  priceNum: number;
  size: string;
  usd: number;
  reduceOnly: true;
}>;

export type BracketPlan = StopBracketPlan | LimitBracketPlan;
export type BracketResult = StopBracketPlan | Readonly<{ kind: "refuse"; reason: BracketRefusal }>;
export type HoldBracketResult = BracketPlan | Readonly<{ kind: "refuse"; reason: BracketRefusal }>;

/**
 * Computes a fee-adjusted Breakeven (BE) reduce-only stop-loss for an open perpetual position:
 * - Long: `entry * (1 + roundTripRate)`, rounded up to the next valid tick; valid only while `bid > trigger`.
 * - Short: `entry * (1 - roundTripRate)`, rounded down to the next valid tick; valid only while `ask < trigger`.
 */
export function breakevenPlan(input: Readonly<{
  position: ProPosition | null;
  book: ProBook | null;
  market: ProMarket;
  /** Round-trip fee rate as a decimal (e.g. 0.0013 = 13 bps covering entry + exit + builder). */
  roundTripRate: number;
}>): BracketResult {
  const { position, book, market } = input;
  if (market.kind === "spot") return { kind: "refuse", reason: "SPOT_STOP" };
  if (!position || position.size === 0 || !positive(position.entry)) return { kind: "refuse", reason: "NO_POSITION" };
  const stale = bookRefusal(book);
  if (stale) return { kind: "refuse", reason: stale };
  const b = book as ProBook;
  const isLong = position.size > 0;
  const side: DomSide = isLong ? "sell" : "buy";
  const rate = Number.isFinite(input.roundTripRate) && input.roundTripRate >= 0 ? Math.min(0.05, input.roundTripRate) : 0;
  const rawBe = isLong ? position.entry * (1 + rate) : position.entry * (1 - rate);
  const triggerPrice = priceOnTick(rawBe, market.kind, market.szDecimals, isLong ? "up" : "down");
  if (!positive(triggerPrice)) return { kind: "refuse", reason: "NO_PRICE" };
  /* Stop-market must stay behind current market so it does not fire immediately. */
  if (isLong) {
    if (!positive(b.bid) || b.bid <= triggerPrice) return { kind: "refuse", reason: "NOT_IN_PROFIT" };
  } else {
    if (!positive(b.ask) || b.ask >= triggerPrice) return { kind: "refuse", reason: "NOT_IN_PROFIT" };
  }
  const size = wireSize(Math.abs(position.size), market.szDecimals);
  if (!(Number(size) > 0)) return { kind: "refuse", reason: "MINIMUM" };
  return {
    kind: "stop",
    role: "be",
    side,
    trigger: priceText(triggerPrice, market.kind, market.szDecimals),
    triggerPrice,
    size,
    usd: Number(size) * triggerPrice,
    reduceOnly: true,
  };
}

/**
 * Computes automatic SL (reduce-only stop-market) and/or TP (reduce-only post-only limit) bracket orders from an open
 * perpetual position and user percentages (e.g. `slPct = 0.3` => 0.3% against entry; `tpPct = 1.2` => 1.2% in favor).
 */
export function autoBracketPlans(input: Readonly<{
  position: ProPosition | null;
  book: ProBook | null;
  market: ProMarket;
  slPct: number | null;
  tpPct: number | null;
}>): readonly BracketPlan[] {
  const { position, book, market, slPct, tpPct } = input;
  if (market.kind === "spot" || !position || position.size === 0 || !positive(position.entry)) return [];
  if (bookRefusal(book) !== null) return [];
  const b = book as ProBook;
  const isLong = position.size > 0;
  const side: DomSide = isLong ? "sell" : "buy";
  const size = wireSize(Math.abs(position.size), market.szDecimals);
  if (!(Number(size) > 0)) return [];
  const out: BracketPlan[] = [];

  if (positive(slPct) && slPct <= 50) {
    const raw = isLong ? position.entry * (1 - slPct / 100) : position.entry * (1 + slPct / 100);
    const triggerPrice = priceOnTick(raw, market.kind, market.szDecimals, isLong ? "down" : "up");
    const safe = isLong ? positive(b.bid) && triggerPrice < b.bid : positive(b.ask) && triggerPrice > b.ask;
    if (positive(triggerPrice) && safe) {
      out.push({
        kind: "stop",
        role: "sl",
        side,
        trigger: priceText(triggerPrice, market.kind, market.szDecimals),
        triggerPrice,
        size,
        usd: Number(size) * triggerPrice,
        reduceOnly: true,
      });
    }
  }

  if (positive(tpPct) && tpPct <= 500) {
    const raw = isLong ? position.entry * (1 + tpPct / 100) : position.entry * (1 - tpPct / 100);
    const tpPrice = priceOnTick(raw, market.kind, market.szDecimals, isLong ? "up" : "down");
    const safe = isLong ? positive(b.ask) && tpPrice > b.ask : positive(b.bid) && tpPrice < b.bid;
    if (positive(tpPrice) && safe) {
      out.push({
        kind: "limit",
        role: "tp",
        side,
        price: priceText(tpPrice, market.kind, market.szDecimals),
        priceNum: tpPrice,
        size,
        usd: Number(size) * tpPrice,
        reduceOnly: true,
      });
    }
  }
  return out;
}

/**
 * Vataga-style hold-key (`E + click`) SL/TP placement for an open perpetual position:
 * - Long (`size > 0`): clicking above best ask places a reduce-only resting TP limit sell; clicking below best bid places a reduce-only SL stop-market sell.
 * - Short (`size < 0`): clicking below best bid places a reduce-only resting TP limit buy; clicking above best ask places a reduce-only SL stop-market buy.
 * - Clicking inside the spread refuses (`WRONG_SIDE`) so no accidental market fill happens.
 */
export function holdBracketPlan(input: Readonly<{
  price: number;
  position: ProPosition | null;
  book: ProBook | null;
  market: ProMarket;
}>): HoldBracketResult {
  const { price, position, book, market } = input;
  if (market.kind === "spot") return { kind: "refuse", reason: "SPOT_STOP" };
  if (!position || position.size === 0) return { kind: "refuse", reason: "NO_POSITION" };
  const stale = bookRefusal(book);
  if (stale) return { kind: "refuse", reason: stale };
  if (!positive(price)) return { kind: "refuse", reason: "NO_PRICE" };
  const b = book as ProBook;
  const isLong = position.size > 0;
  const side: DomSide = isLong ? "sell" : "buy";
  const size = wireSize(Math.abs(position.size), market.szDecimals);
  if (!(Number(size) > 0)) return { kind: "refuse", reason: "MINIMUM" };

  if (isLong) {
    if (positive(b.ask) && price > b.ask) {
      const p = priceOnTick(price, market.kind, market.szDecimals, "up");
      if (!positive(p) || p <= b.ask) return { kind: "refuse", reason: "WRONG_SIDE" };
      return { kind: "limit", role: "tp", side, price: priceText(p, market.kind, market.szDecimals), priceNum: p, size, usd: Number(size) * p, reduceOnly: true };
    }
    if (positive(b.bid) && price < b.bid) {
      const p = priceOnTick(price, market.kind, market.szDecimals, "down");
      if (!positive(p) || p >= b.bid) return { kind: "refuse", reason: "WRONG_SIDE" };
      return { kind: "stop", role: "sl", side, trigger: priceText(p, market.kind, market.szDecimals), triggerPrice: p, size, usd: Number(size) * p, reduceOnly: true };
    }
    return { kind: "refuse", reason: "WRONG_SIDE" };
  }

  /* Short position */
  if (positive(b.bid) && price < b.bid) {
    const p = priceOnTick(price, market.kind, market.szDecimals, "down");
    if (!positive(p) || p >= b.bid) return { kind: "refuse", reason: "WRONG_SIDE" };
    return { kind: "limit", role: "tp", side, price: priceText(p, market.kind, market.szDecimals), priceNum: p, size, usd: Number(size) * p, reduceOnly: true };
  }
  if (positive(b.ask) && price > b.ask) {
    const p = priceOnTick(price, market.kind, market.szDecimals, "up");
    if (!positive(p) || p <= b.ask) return { kind: "refuse", reason: "WRONG_SIDE" };
    return { kind: "stop", role: "sl", side, trigger: priceText(p, market.kind, market.szDecimals), triggerPrice: p, size, usd: Number(size) * p, reduceOnly: true };
  }
  return { kind: "refuse", reason: "WRONG_SIDE" };
}

/**
 * Returns all resting limit order OIDs on the coin to cancel automatically when closing a position (`cancelOnClose`),
 * deduplicated and sorted ascending so stray resting take-profits never accidentally reverse a closed trade.
 */
export function restingOidsToCancelOnClose(orders: readonly Readonly<{ oid: number }>[]): readonly number[] {
  const seen = new Set<number>();
  for (const o of orders) {
    if (Number.isSafeInteger(o.oid) && o.oid > 0) seen.add(o.oid);
  }
  return [...seen].sort((a, b) => a - b);
}

/**
 * Computes Tier-1 (`bigOne`) and Tier-2 (`bigTwo`) wall highlight thresholds in the active ladder display unit (`usd` or `coin`).
 * When `densityTwoUsd` is configured and strictly greater than Tier-1, it sets Tier-2 directly (Vataga Large Vol 1 / Large Vol 2);
 * otherwise Tier-2 defaults to `2.5 × Tier-1`.
 */
export function wallTierThresholds(input: Readonly<{
  baseThresholdUsd: number | null;
  densityTwoUsd: number | null;
  unit: "usd" | "coin";
  refPrice: number;
}>): Readonly<{ bigOne: number; bigTwo: number }> {
  const { baseThresholdUsd, densityTwoUsd, unit, refPrice } = input;
  if (!positive(baseThresholdUsd) || !positive(refPrice)) return { bigOne: Infinity, bigTwo: Infinity };
  const scale = unit === "usd" ? 1 : 1 / refPrice;
  const bigOne = baseThresholdUsd * scale;
  const twoUsd = positive(densityTwoUsd) && densityTwoUsd > baseThresholdUsd ? densityTwoUsd : baseThresholdUsd * 2.5;
  return { bigOne, bigTwo: twoUsd * scale };
}

/** Whether an open position has reached the user's auto-breakeven profit threshold (`autoBePct`%). */
export function shouldAutoBreakeven(position: ProPosition | null, book: ProBook | null, autoBePct: number | null, roundTripRate = 0): boolean {
  if (!position || position.size === 0 || !positive(position.entry) || !positive(autoBePct)) return false;
  if (!book) return false;
  /* Never before the profit covers the round trip of fees: a breakeven under it would be refused (`breakevenPlan`). */
  const threshold = Math.max(autoBePct, breakevenFloorPct(roundTripRate));
  if (position.size > 0) {
    if (!positive(book.bid)) return false;
    return ((book.bid - position.entry) / position.entry) * 100 >= threshold;
  }
  if (!positive(book.ask)) return false;
  return ((position.entry - book.ask) / position.entry) * 100 >= threshold;
}

/** The least profit, in %, at which a breakeven can stand: the round trip of fees `breakevenPlan` puts the stop past. */
export function breakevenFloorPct(roundTripRate: number): number {
  return Number.isFinite(roundTripRate) && roundTripRate > 0 ? Math.min(5, roundTripRate * 100) : 0;
}

/** A stop as the order book holds it, for the breakeven's look at what already stands. */
export type BreakevenStop = Readonly<{ oid: number; kind: "stop" | "tp" | "sl"; side: DomSide; trigger: number; reduceOnly: boolean }>;

/**
 * What a breakeven at `triggerPrice` finds among the position's stops:
 * - `covered` — a stop-loss on the closing side already stands at the breakeven or better (a long's at or above it, a
 *   short's at or below): nothing to move, and nothing of the person's own is taken back;
 * - `replace` — the stop-losses it takes the place of once it stands: those on the closing side behind it. A take-profit
 *   is never one of them, nor a stop that opens a position.
 */
export function breakevenAgainst(input: Readonly<{ position: ProPosition | null; stops: readonly BreakevenStop[]; triggerPrice: number }>): Readonly<{ covered: boolean; replace: readonly number[] }> {
  const { position, stops, triggerPrice } = input;
  if (!position || position.size === 0) return { covered: false, replace: [] };
  const long = position.size > 0;
  const closing: DomSide = long ? "sell" : "buy";
  const losses = stops.filter((s) => s.side === closing && s.kind !== "tp" && (s.kind === "sl" || s.reduceOnly));
  const atOrBetter = (s: BreakevenStop) => (long ? s.trigger >= triggerPrice : s.trigger <= triggerPrice);
  if (losses.some(atOrBetter)) return { covered: true, replace: [] };
  return { covered: false, replace: losses.map((s) => s.oid) };
}
