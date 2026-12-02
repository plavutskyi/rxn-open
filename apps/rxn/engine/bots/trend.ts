/**
 * Trend: on closed candles only, a breakout of the last N candles' range or a cross of two moving
 * averages opens a position at the market (IOC as a taker, 0.02 % RXN) with its stop on the exchange at k × ATR — the
 * size from the risk the person sets per trade (`riskPerTradeUsd`), never above the mandate's notional or leverage. The
 * stop trails at k × ATR when the person asks; the opposite signal closes it. It never turns a long into a short in one
 * order: it closes, and a later candle may open the other way.
 *
 * Where it loses, said before the start: a market that goes sideways — a run of small stops, each `riskPerTradeUsd` and
 * its fees. That is the cost of being in the trends it catches; the test on history shows how many there were.
 *
 * Pure: candles and the bot's state in, its actions out — the same in Practice, in the test on history and live.
 * Relative imports only: `node --test` imports this module directly.
 */

import { MIN_ORDER_USD, wirePrice, wireSize } from "../market.ts";
import type { Bar, BotFrame, SimBot } from "../backtest.ts";
import { MANDATE } from "../mandate.ts";
import { breakoutOf, crossOf } from "../trend.ts";

export const TREND_VERSION = 1;
export const TREND = {
  frames: ["15m", "1h", "4h"] as const satisfies readonly BotFrame[],
  lookbackMin: 5,
  lookbackMax: 100,
  atrPeriod: 14,
  atrStopMin: 1,
  atrStopMax: 5,
  leverageMax: 3,
} as const;

/** What a trend starts with until the person says otherwise — the one place the form (`components/bots/form.ts`) and the words → bot check (`sentence.ts`) read it. */
export const TREND_START = { mode: "breakout", frame: "1h", lookback: 20, atrStop: 2, trail: true, sides: "both", riskPerTradeUsd: 5, maxLossUsd: 50, leverage: 3 } as const;

export type TrendMode = "breakout" | "cross";
export type TrendSides = "long" | "short" | "both";

export type TrendParams = Readonly<{
  coin: string;
  szDecimals: number;
  frame: BotFrame;
  mode: TrendMode;
  /** Breakout: the candles whose range a close must leave. Cross: the slow average; the fast is a third of it. */
  lookback: number;
  /** The stop's distance in ATRs of 14 candles. */
  atrStop: number;
  trail: boolean;
  sides: TrendSides;
  riskPerTradeUsd: number;
  leverage: number;
  maxNotionalUsd: number;
  /** A taker's fee of one fill, as a fraction: Hyperliquid's and RXN's. */
  takerRate: number;
}>;

export type TrendProblem = "LOOKBACK" | "ATR" | "RISK" | "LEVERAGE" | "NOTIONAL";

export function trendProblem(p: TrendParams): TrendProblem | null {
  if (!Number.isInteger(p.lookback) || p.lookback < TREND.lookbackMin || p.lookback > TREND.lookbackMax) return "LOOKBACK";
  if (!(p.atrStop >= TREND.atrStopMin && p.atrStop <= TREND.atrStopMax)) return "ATR";
  if (!(p.riskPerTradeUsd > 0)) return "RISK";
  if (!(Number.isInteger(p.leverage) && p.leverage >= 1 && p.leverage <= TREND.leverageMax)) return "LEVERAGE";
  if (!(p.maxNotionalUsd >= MIN_ORDER_USD)) return "NOTIONAL";
  return null;
}

/** What a trend may hold: 20 × its loss limit (the ceiling). */
export const trendNotional = (maxLossUsd: number): number => Math.max(0, maxLossUsd) * MANDATE.notionalPerLoss;

/** Candles the bot needs before its first signal. */
export const trendWarmup = (p: TrendParams) => Math.max(p.lookback, TREND.atrPeriod) + 2;

/** The average true range of the last `n` candles (Wilder's true range, a plain mean); null with too few. */
export function atr(bars: readonly Bar[], n: number = TREND.atrPeriod): number | null {
  if (bars.length < n + 1) return null;
  let sum = 0;
  for (let i = bars.length - n; i < bars.length; i += 1) {
    const b = bars[i]!;
    const prev = bars[i - 1]!.c;
    sum += Math.max(b.h - b.l, Math.abs(b.h - prev), Math.abs(b.l - prev));
  }
  return sum / n;
}

/**
 * The signal of the last closed candle: a breakout of the range before it, or a cross of the averages on it — the
 * product's own reading of the two (`trend.ts`, `breakoutOf` and `crossOf`).
 */
export function trendSignal(p: Pick<TrendParams, "mode" | "lookback">, bars: readonly Bar[]): "long" | "short" | null {
  const way = p.mode === "breakout" ? breakoutOf(bars, p.lookback) : crossOf(bars, p.lookback);
  return way === "up" ? "long" : way === "down" ? "short" : null;
}

/** Coins for a trade: what loses `riskUsd` at the stop with both fees and 10 bps of slippage each way, cut to the lot, never above the notional or the leverage's margin. */
/** Slippage the size reserves on each side of a trade — the entry at the market and the stop's market order: 10 bps. */
export const TREND_SLIPPAGE = 0.001;

export function trendSize(p: TrendParams, entry: number, stop: number, equityUsd: number): number {
  const perCoin = Math.abs(entry - stop) + (entry + stop) * (p.takerRate + TREND_SLIPPAGE);
  if (!(perCoin > 0)) return 0;
  const byRisk = p.riskPerTradeUsd / perCoin;
  const byNotional = p.maxNotionalUsd / entry;
  const byLeverage = (Math.max(0, equityUsd) * p.leverage) / entry;
  const lot = 10 ** p.szDecimals;
  const coins = Math.floor(Math.min(byRisk, byNotional, byLeverage) * lot + 1e-9) / lot;
  return coins * entry >= MIN_ORDER_USD ? Number(wireSize(coins, p.szDecimals)) : 0;
}

export type TrendPosition = Readonly<{ side: "long" | "short"; entry: number; size: number; stop: number }>;

export type TrendState = Readonly<{
  /** The open time of the last closed candle read. */
  lastBar: number | null;
  position: TrendPosition | null;
  trades: number;
  wins: number;
  /** Entries skipped: too small for $10 at the risk set. */
  small: number;
}>;

export const trendStart = (): TrendState => ({ lastBar: null, position: null, trades: 0, wins: 0, small: 0 });

export type TrendAction =
  | Readonly<{ kind: "enter"; side: "long" | "short"; size: number; stop: number }>
  | Readonly<{ kind: "move_stop"; stop: number }>
  | Readonly<{ kind: "exit"; why: "SIGNAL" }>;

/**
 * What the trend bot does on a new closed candle: with a position — the trail moved (never back) or the opposite signal
 * closing it; flat — a signal on an allowed side opens one, its stop at k × ATR from the close. Nothing between candles:
 * the stop on the exchange does that.
 */
export function trendStep(p: TrendParams, s: TrendState, closed: readonly Bar[], equityUsd: number): Readonly<{ state: TrendState; actions: readonly TrendAction[] }> {
  const last = closed.at(-1);
  if (!last || last.t === s.lastBar) return { state: s, actions: [] };
  const next: TrendState = { ...s, lastBar: last.t };
  if (closed.length < trendWarmup(p)) return { state: next, actions: [] };
  const range = atr(closed);
  if (range === null || !(range > 0)) return { state: next, actions: [] };
  const signal = trendSignal(p, closed);
  const pos = s.position;
  if (pos) {
    if (signal && signal !== pos.side) return { state: next, actions: [{ kind: "exit", why: "SIGNAL" }] };
    if (p.trail) {
      const trail = Number(wirePrice(pos.side === "long" ? last.c - p.atrStop * range : last.c + p.atrStop * range, p.szDecimals));
      const better = pos.side === "long" ? trail > pos.stop : trail < pos.stop;
      if (better) return { state: { ...next, position: { ...pos, stop: trail } }, actions: [{ kind: "move_stop", stop: trail }] };
    }
    return { state: next, actions: [] };
  }
  if (!signal || (p.sides !== "both" && p.sides !== signal)) return { state: next, actions: [] };
  const stop = Number(wirePrice(signal === "long" ? last.c - p.atrStop * range : last.c + p.atrStop * range, p.szDecimals));
  if (!(stop > 0)) return { state: next, actions: [] };
  const size = trendSize(p, last.c, stop, equityUsd);
  if (!(size > 0)) return { state: { ...next, small: s.small + 1 }, actions: [] };
  return { state: next, actions: [{ kind: "enter", side: signal, size, stop }] };
}

/** An entry filled: the position the bot holds, its stop where it was asked. */
export function trendEntered(s: TrendState, fill: Readonly<{ side: "long" | "short"; price: number; size: number; stop: number }>): TrendState {
  return { ...s, position: { side: fill.side, entry: fill.price, size: fill.size, stop: fill.stop } };
}

/** The position closed — by its stop, the signal or a hand: a trade counted, a win when it made more than its fees. */
export function trendExited(s: TrendState, net: number): TrendState {
  return { ...s, position: null, trades: s.trades + 1, wins: s.wins + (net > 0 ? 1 : 0) };
}

/** The trend bot on history: decisions at each candle's open on the candles closed before it; the stop rests on the exchange. */
export function trendSimBot(p: TrendParams, equityUsd: number): SimBot & { state(): TrendState } {
  let s = trendStart();
  let openCost = 0;
  let realised = 0;
  return {
    state: () => s,
    onBar(ctx) {
      const out = trendStep(p, s, ctx.history, equityUsd + realised);
      s = out.state;
      for (const a of out.actions) {
        if (a.kind === "enter") {
          s = { ...s, position: { side: a.side, entry: ctx.price, size: a.size, stop: a.stop } };
          ctx.market(a.side === "long" ? "buy" : "sell", a.size, "ENTER");
        }
        if (a.kind === "move_stop" && s.position) ctx.place({ id: "trend:stop", side: s.position.side === "long" ? "sell" : "buy", kind: "stop", price: a.stop, size: s.position.size, reduceOnly: true });
        if (a.kind === "exit" && ctx.position !== 0) ctx.market(ctx.position > 0 ? "sell" : "buy", Math.abs(ctx.position), "SIGNAL");
      }
    },
    onFill(fill, ctx) {
      const pos = s.position;
      if (!pos) return;
      const opening = (fill.side === "buy") === (pos.side === "long");
      if (opening) {
        s = trendEntered(s, { side: pos.side, price: fill.price, size: fill.size, stop: pos.stop });
        openCost = fill.fee;
        if (pos.stop > 0) ctx.place({ id: "trend:stop", side: pos.side === "long" ? "sell" : "buy", kind: "stop", price: pos.stop, size: fill.size, reduceOnly: true });
        return;
      }
      if (ctx.position === 0) {
        const move = (fill.price - s.position!.entry) * s.position!.size * (pos.side === "long" ? 1 : -1);
        const net = move - openCost - fill.fee;
        realised += net;
        s = trendExited(s, net);
        ctx.cancel("trend:stop");
      }
    },
  };
}
