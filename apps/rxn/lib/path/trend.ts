/**
 * The trend's three lights for the newcomer's plan in Demo: one hour, four hours and a day of a market's candles
 * from Hyperliquid's public `candleSnapshot`, read by the engine's one rule (`engine/trend.ts` `trendFrames`) — the same
 * reading as the ticket's lights and RXN's trend agents. Only the candles are asked for here; nothing reads a trend of
 * its own. A read that fails is no reading: the light says «not read», never «sideways». A market's lights are kept a
 * few minutes, so the plan's step asks Hyperliquid three times at most while it is in sight.
 *
 * Pure but for the `info` it is handed. Relative imports only: `node --test` imports this module directly.
 */

import { candlesOf, type Bar } from '../../engine/backtest.ts';
import { TREND_FRAME_MS, TREND_FRAMES, TREND_RULE, trendBars, trendFrames, type TrendBoard, type TrendFrame } from '../../engine/trend.ts';

/** Candles asked past what the rule needs: one still running, and a few Hyperliquid may not have written yet. */
const SPARE = 6;
/** How long a market's lights stand before they are read again. */
export const PATH_TREND_KEEP_MS = 5 * 60_000;

/** The read of one frame of a market: as many candles as the rule needs, to now. */
export function pathCandleBody(coin: string, frame: TrendFrame, now: number) {
  const ms = TREND_FRAME_MS[frame];
  return { type: 'candleSnapshot', req: { coin, interval: frame, startTime: (Math.floor(now / ms) - (trendBars(TREND_RULE) + SPARE)) * ms, endTime: now } } as const;
}

export function createPathTrend(info: (body: unknown) => Promise<unknown>, clock: () => number = Date.now) {
  const kept = new Map<string, { at: number; board: TrendBoard }>();
  const flying = new Map<string, Promise<TrendBoard>>();
  async function read(coin: string): Promise<TrendBoard> {
    const now = clock();
    const held = kept.get(coin);
    if (held && now - held.at < PATH_TREND_KEEP_MS) return held.board;
    const running = flying.get(coin);
    if (running) return running;
    const done = Promise.all(TREND_FRAMES.map((frame) => info(pathCandleBody(coin, frame, now)).then(candlesOf, () => null)))
      .then((frames) => {
        const candles: Partial<Record<TrendFrame, readonly Bar[]>> = {};
        TREND_FRAMES.forEach((frame, i) => {
          const bars = frames[i];
          if (bars) candles[frame] = bars;
        });
        const board = trendFrames(candles, now);
        /* A frame that failed is asked again next time: only a whole reading is kept. */
        if (frames.every((bars) => bars !== null)) kept.set(coin, { at: now, board });
        return board;
      })
      .finally(() => flying.delete(coin));
    flying.set(coin, done);
    return done;
  }
  return { read };
}
