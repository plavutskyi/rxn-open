/**
 * A market's levels from one read of its hourly candles, for the screener's «Near a level»: so a grid of every
 * market can be ordered by the levels the terminal's chart draws, at the weight of a single read a market.
 *
 * - **The chart's own hourly read.** The hours are the read the chart makes for its hourly frame (the same body, the same
 *   window: about a month of candles), so the hourly levels are the chart's exactly.
 * - **Four hours and a day joined from them** (`joinBars`), as Hyperliquid's own candles of those lengths are: each
 *   starts on a whole multiple of its length (UTC). The four-hour frame keeps the window the chart reads
 *   (`FOUR_HOUR_BARS`), so its levels are the chart's too; the day has only the month the hours cover — the chart reads
 *   four months of days, so a daily level older than the month is on the chart, not here. A first candle the hours do
 *   not cover from its start is left out: its high and low would be the hours' only.
 * - **A thin market or a new one** — its hourly frame `thin` or `few` — has no levels.
 *
 * How far the price stands from them is `engine/near-level.ts`. Pure. Relative imports only: `node --test` imports this
 * module directly.
 */

import { HOUR_MS, LEVEL_FRAME_MS, levelsReading, type Bar } from "./levels.ts";
import type { HourLevels } from "./near-level.ts";

/** The four-hour candles the chart's own read of that frame holds: the joined ones are cut to the same window. */
export const FOUR_HOUR_BARS = 120;

/**
 * Candles of `periodMs` joined into candles `times` as long: open of the first, highest high, lowest low, close of the
 * last. Each joined candle starts on a whole multiple of its length; one whose first period the candles do not hold —
 * the first, cut by where the read began — is left out. Gaps inside (hours without a trade) join what there is, as the
 * venue's own longer candle would.
 */
export function joinBars(bars: readonly Bar[], periodMs: number, times: number): Bar[] {
  if (times <= 1) return [...bars];
  const span = periodMs * times;
  const out: Bar[] = [];
  for (const b of bars) {
    const t = Math.floor(b.t / span) * span;
    const last = out.at(-1);
    if (last && last.t === t) out[out.length - 1] = { t, o: last.o, h: Math.max(last.h, b.h), l: Math.min(last.l, b.l), c: b.c };
    else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c });
  }
  if (bars.length && out.length && bars[0]!.t !== out[0]!.t) out.shift();
  return out;
}

/** The frames read from the hours: the hours as they are, the chart's window of four-hour candles, and the days they cover. */
export function framesOfHours(hours: readonly Bar[], now: number): Readonly<{ "1h": Bar[]; "4h": Bar[]; "1d": Bar[] }> {
  const fourMs = LEVEL_FRAME_MS["4h"];
  const fourFrom = (Math.floor(now / fourMs) - FOUR_HOUR_BARS) * fourMs;
  return {
    "1h": [...hours],
    "4h": joinBars(hours, HOUR_MS, 4).filter((b) => b.t >= fourFrom),
    "1d": joinBars(hours, HOUR_MS, 24),
  };
}

/** A market's levels from its hourly candles at `now`: none (and why) where the hourly frame is thin or too short. */
export function hourLevels(hours: readonly Bar[], now: number): HourLevels {
  const reading = levelsReading(framesOfHours(hours, now), now);
  const state = reading.frames["1h"] ?? "few";
  return { state, levels: state === "ok" ? reading.levels : [] };
}
