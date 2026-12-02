/**
 * The market's trend: one reading for the whole product — the three lights beside the buy and sell buttons
 * (one hour · four hours · a day), the assistant's view of the market, the trade plan's checks (`plan.ts`) and RXN's own
 * trend agents, which open only the trend's way (`regime.ts`, `agent-pro.ts`). Everyone reads the same numbers the same way.
 *
 * - **Trending or not** — Wilder's ADX of `TREND_PERIOD` candles of the frame: at or above `rule.adx` the market trends;
 *   under it, it goes sideways — `flat`.
 * - **Which way** — the last close against the mean of the last `rule.closes` closes: above — `up`, below — `down`, on it
 *   — `flat`.
 * - **Too few candles** — no reading (`null`), never `flat`: not read is not sideways.
 * - **Closed candles only** (`closedBars`): the candle still running is not a candle yet, so a reading never moves inside
 *   one. A frame whose newest closed candle is missing is not read either (`trendFrames`): an old reading is no reading.
 *
 * The rule is the one RXN's trend agents trade with (`TREND_RULE`: ADX 20, the mean of 50 closes), on every frame: on
 * daily candles it is their regime, candle for candle. What the trend agents read to enter — the cross of two means of
 * closes (`crossOf`) and the breakout of a range (`breakoutOf`) — is here too, so a bot, a light and a plan never count
 * a mean twice in two ways.
 *
 * A trend is what the price did, not a forecast: nothing here says what it will do next.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Bar } from "./backtest.ts";

export type TrendWay = "up" | "down" | "flat";

/** The frames the product reads a trend on: an hour, four hours, a day — Hyperliquid's own candle intervals. */
export type TrendFrame = "1h" | "4h" | "1d";
export const TREND_FRAMES: readonly TrendFrame[] = ["1h", "4h", "1d"];
export const TREND_FRAME_MS: Readonly<Record<TrendFrame, number>> = { "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };

/** A rule of the trend: the ADX that says «a trend», and how many closes the direction is read against. */
export type TrendRule = Readonly<{ adx: number; closes: number }>;

/** Wilder's period for the ADX, in candles of the frame. */
export const TREND_PERIOD = 14;

/** The rule RXN's trend agents trade with: a trend from an ADX of 20, its way against the mean of the last 50 closes. */
export const TREND_RULE: TrendRule = { adx: 20, closes: 50 };

/** Candles a rule needs before its first reading: the direction's closes, and the ADX's two smoothings. */
export const trendBars = (rule: TrendRule): number => Math.max(rule.closes, 2 * TREND_PERIOD + 1) + 1;

/** The mean of the `n` closes before `end` (the last `n`, by default). */
export function closeMean(bars: readonly Bar[], n: number, end: number = bars.length): number {
  let s = 0;
  for (let i = end - n; i < end; i += 1) s += bars[i]!.c;
  return s / n;
}

/** Wilder's average directional index over `period` candles, from 0 to 100; null with too few. */
export function adxOf(bars: readonly Bar[], period: number = TREND_PERIOD): number | null {
  if (bars.length < 2 * period + 1) return null;
  let tr = 0;
  let plus = 0;
  let minus = 0;
  const dx: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    const b = bars[i]!;
    const prev = bars[i - 1]!;
    const up = b.h - prev.h;
    const down = prev.l - b.l;
    const range = Math.max(b.h - b.l, Math.abs(b.h - prev.c), Math.abs(b.l - prev.c));
    const pdm = up > down && up > 0 ? up : 0;
    const mdm = down > up && down > 0 ? down : 0;
    if (i <= period) {
      tr += range;
      plus += pdm;
      minus += mdm;
      if (i < period) continue;
    } else {
      tr = tr - tr / period + range;
      plus = plus - plus / period + pdm;
      minus = minus - minus / period + mdm;
    }
    const pdi = tr > 0 ? (100 * plus) / tr : 0;
    const mdi = tr > 0 ? (100 * minus) / tr : 0;
    dx.push(pdi + mdi > 0 ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0);
  }
  if (dx.length < period) return null;
  let adx = dx.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < dx.length; i += 1) adx = (adx * (period - 1) + dx[i]!) / period;
  return adx;
}

/** A trend as read on one frame, with the numbers behind it. */
export type TrendRead = Readonly<{
  way: TrendWay;
  /** The ADX of the frame: how strongly it trends, whichever way (0–100). */
  adx: number;
  /** The last close, and the mean of the last `rule.closes` closes it is read against. */
  close: number;
  mean: number;
  /**
   * Candles in a row, the last among them, whose close stood on the trend's side of the mean of its own last
   * `rule.closes` closes: «down for the third day» on daily candles is 3. Zero when the way is flat.
   */
  streak: number;
  /** The open time of the last candle read. */
  at: number;
}>;

/**
 * The trend of closed candles of one frame, oldest first: `up`, `down` or `flat`, with the numbers it stands on — or
 * null with fewer candles than the rule needs (`trendBars`).
 */
export function trendOf(bars: readonly Bar[], rule: TrendRule = TREND_RULE): TrendRead | null {
  if (bars.length < trendBars(rule)) return null;
  const adx = adxOf(bars);
  if (adx === null) return null;
  const last = bars.at(-1)!;
  const mean = closeMean(bars, rule.closes);
  const way: TrendWay = adx < rule.adx ? "flat" : last.c > mean ? "up" : last.c < mean ? "down" : "flat";
  let streak = 0;
  if (way !== "flat") {
    const sign = way === "up" ? 1 : -1;
    for (let end = bars.length; end >= rule.closes; end -= 1) {
      const c = bars[end - 1]!.c;
      if (Math.sign(c - closeMean(bars, rule.closes, end)) !== sign) break;
      streak += 1;
    }
  }
  return { way, adx, close: last.c, mean, streak, at: last.t };
}

/** The candles of `frameMs` that closed by `now`: Hyperliquid's candle snapshot ends with the one still running. */
export function closedBars(bars: readonly Bar[], frameMs: number, now: number): Bar[] {
  return bars.filter((b) => b.t + frameMs <= now);
}

/** The trend on every frame: a reading of each, or null where it could not be read. */
export type TrendBoard = Readonly<Record<TrendFrame, TrendRead | null>>;

/**
 * The three lights: each frame's candles as Hyperliquid gave them (`candleSnapshot` through `candlesOf`), read at `now`
 * on its closed candles. A frame with no candles, too few, or without the candle that closed last (the read is older than
 * one candle) has no reading.
 */
export function trendFrames(candles: Readonly<Partial<Record<TrendFrame, readonly Bar[]>>>, now: number, rule: TrendRule = TREND_RULE): TrendBoard {
  const one = (frame: TrendFrame): TrendRead | null => {
    const ms = TREND_FRAME_MS[frame];
    const closed = closedBars(candles[frame] ?? [], ms, now);
    const last = closed.at(-1);
    if (!last || last.t + 2 * ms <= now) return null;
    return trendOf(closed, rule);
  };
  return { "1h": one("1h"), "4h": one("4h"), "1d": one("1d") };
}

/** The way every frame agrees on — up or down on all three, each of them read — or null. */
export function trendAll(board: TrendBoard): "up" | "down" | null {
  const ways = TREND_FRAMES.map((f) => board[f]?.way ?? null);
  return ways.every((w) => w === "up") ? "up" : ways.every((w) => w === "down") ? "down" : null;
}

/** A side as a trend's way: a long goes with `up`, a short with `down`. */
export const wayOfSide = (side: "long" | "short"): "up" | "down" => (side === "long" ? "up" : "down");

/**
 * The cross of two means of closes on the last candle: the fast (a third of `slow`, at least 2) over the slow — `up`;
 * under it — `down`; no cross — null. Needs `slow + 2` candles.
 */
export function crossOf(bars: readonly Bar[], slow: number): "up" | "down" | null {
  if (bars.length < slow + 2) return null;
  const fast = Math.max(2, Math.round(slow / 3));
  const fNow = closeMean(bars, fast);
  const sNow = closeMean(bars, slow);
  const fBefore = closeMean(bars, fast, bars.length - 1);
  const sBefore = closeMean(bars, slow, bars.length - 1);
  if (fBefore <= sBefore && fNow > sNow) return "up";
  if (fBefore >= sBefore && fNow < sNow) return "down";
  return null;
}

/** The last close out of the range of the `n` candles before it: over its high — `up`, under its low — `down`; else null. Needs `n + 2` candles. */
export function breakoutOf(bars: readonly Bar[], n: number): "up" | "down" | null {
  if (bars.length < n + 2) return null;
  const last = bars.at(-1)!;
  let high = -Infinity;
  let low = Infinity;
  for (let i = bars.length - 1 - n; i < bars.length - 1; i += 1) {
    high = Math.max(high, bars[i]!.h);
    low = Math.min(low, bars[i]!.l);
  }
  return last.c > high ? "up" : last.c < low ? "down" : null;
}
