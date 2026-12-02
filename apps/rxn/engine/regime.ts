/**
 * The market's regime: is the market trending up, trending down, or going sideways — read on daily candles
 * built from the closed candles a bot already has, so every agent of RXN's reads one regime the same way, whatever its
 * own frame. A professional trades with the regime: in a trend only its way, in a range not at all (a trend bot), or only
 * there (a grid).
 *
 * - **Trend or range** — Wilder's ADX of `period` days: at or above `adx` the market trends, under it it does not.
 * - **Which way** — the last daily close against the mean of the last `days` daily closes: above — up, below — down.
 * - **Too little history** — no regime (`null`): a bot that needs one waits, as in a range.
 *
 * Only whole UTC days count: a day whose last candle has not closed yet is left out, so the regime never moves inside a
 * day and a replay read twice in one day says the same.
 *
 * The reading itself is the product's one trend (`trend.ts`, `trendOf`) on daily candles: a trend `flat` there is a
 * range here. The lights beside the buttons read the same rule on their own frames.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { Bar } from "./backtest.ts";
import { adxOf, TREND_PERIOD, trendBars, trendOf } from "./trend.ts";

export { adxOf };

export type Regime = "up" | "down" | "range";

/** One rule of the regime: the ADX that says «a trend», and the daily closes the direction is read against. */
export type RegimeRule = Readonly<{ adx: number; days: number }>;

export const REGIME = {
  /** Wilder's period for the ADX, in days: the trend's own. */
  period: TREND_PERIOD,
  /** The bounds a rule may take: an ADX of 15–40, a direction of 10–100 days. */
  adxMin: 15,
  adxMax: 40,
  daysMin: 10,
  daysMax: 100,
} as const;

const DAY_MS = 86_400_000;

/** Why a rule cannot be read, or null. */
export function regimeProblem(rule: RegimeRule): "ADX" | "DAYS" | null {
  if (!(rule.adx >= REGIME.adxMin && rule.adx <= REGIME.adxMax)) return "ADX";
  if (!Number.isInteger(rule.days) || rule.days < REGIME.daysMin || rule.days > REGIME.daysMax) return "DAYS";
  return null;
}

/** A regime's rule as the trend's: the same ADX, its direction read against `days` daily closes. */
export const trendRuleOf = (rule: RegimeRule) => ({ adx: rule.adx, closes: rule.days });

/** Whole days a rule needs before its first reading: the direction's closes, and the ADX's two smoothings. */
export const regimeDays = (rule: RegimeRule): number => trendBars(trendRuleOf(rule));

/**
 * Candles of `frameMs` as daily candles on the UTC day: the open of its first, the close of its last, the range of all.
 * Only days whose last candle closed are kept — the day still running is not a day yet.
 */
export function dailyOf(bars: readonly Bar[], frameMs: number): Bar[] {
  const out: Bar[] = [];
  let lastEnd = 0;
  for (const b of bars) {
    const t = Math.floor(b.t / DAY_MS) * DAY_MS;
    const last = out.at(-1);
    if (last && last.t === t) out[out.length - 1] = { t, o: last.o, h: Math.max(last.h, b.h), l: Math.min(last.l, b.l), c: b.c };
    else if (!last || t > last.t) out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c });
    lastEnd = Math.max(lastEnd, b.t + frameMs);
  }
  const last = out.at(-1);
  if (last && lastEnd < last.t + DAY_MS) out.pop();
  return out;
}

/** The average daily true range of the last `n` whole days, as a share of the last close; null with too few. */
export function dailyRangeShare(days: readonly Bar[], n: number = REGIME.period): number | null {
  if (days.length < n + 1) return null;
  let sum = 0;
  for (let i = days.length - n; i < days.length; i += 1) {
    const b = days[i]!;
    const prev = days[i - 1]!.c;
    sum += Math.max(b.h - b.l, Math.abs(b.h - prev), Math.abs(b.l - prev));
  }
  const last = days.at(-1)!.c;
  return last > 0 ? sum / n / last : null;
}

/** The regime of whole days already built (`dailyOf`): up, down or range — or null with too few of them. */
export function regimeOfDays(days: readonly Bar[], rule: RegimeRule): Regime | null {
  const read = trendOf(days, trendRuleOf(rule));
  return read === null ? null : read.way === "flat" ? "range" : read.way;
}

/** The regime on closed candles of `frameMs`, as `regimeOfDays` reads it. */
export const regimeOf = (bars: readonly Bar[], frameMs: number, rule: RegimeRule): Regime | null => regimeOfDays(dailyOf(bars, frameMs), rule);

/**
 * A reader that builds the days once a day: a bot asks at every candle, the answer changes only when a day closes.
 * `read(bars)` — the closed candles so far, oldest first; the same array grown, as the test on history hands them.
 */
export function regimeReader(frameMs: number, rule: RegimeRule) {
  let day = Number.NaN;
  let regime: Regime | null = null;
  let range: number | null = null;
  return {
    read(bars: readonly Bar[]): Readonly<{ regime: Regime | null; rangeShare: number | null }> {
      const last = bars.at(-1);
      if (!last) return { regime: null, rangeShare: null };
      const today = Math.floor((last.t + frameMs) / DAY_MS);
      if (today !== day) {
        day = today;
        const days = dailyOf(bars, frameMs);
        regime = regimeOfDays(days, rule);
        range = dailyRangeShare(days);
      }
      return { regime, rangeShare: range };
    },
  };
}
