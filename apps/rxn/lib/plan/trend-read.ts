/**
 * The trend's three lights as the page reads them: one hour, four hours and a day of a market's candles from
 * Hyperliquid's public `candleSnapshot`, read by the engine's one rule (`engine/trend.ts`, `trendFrames`) — the same
 * reading RXN's trend agents trade with. Nothing here reads a trend of its own: it only asks for the candles and keeps them.
 *
 * - **A frame is read again only once a candle of it closed** (`stillFresh`): an hour's candles once an hour, four hours'
 *   once in four, a day's once a day — a light only ever moves when a candle closes. `TREND_READ.lagMs` past the close, so
 *   the candle Hyperliquid just closed is in the answer.
 * - **The hourly frame reaches back over the last nights** (`TREND_READ.nightDays`): the plan's night check reads the
 *   largest move of the last 30 nights from the same candles, so one read serves the light and the check.
 * - **A read that fails is not a reading**: the frame says nothing (null — never «flat») and is asked again after
 *   `TREND_READ.retryMs`; the other frames stand as read.
 * - **One read at a time per frame**: a light shown twice on a page (the ticket and its phone sheet) asks once.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { candlesOf, type Bar } from '../../engine/backtest.ts';
import { PLAN } from '../../engine/plan.ts';
import { TREND_FRAME_MS, TREND_FRAMES, TREND_RULE, trendBars, trendFrames, type TrendBoard, type TrendFrame } from '../../engine/trend.ts';

export const TREND_READ = {
  /** Candles asked past what the rule needs: one still running, and a few Hyperliquid may not have written yet. */
  spare: 6,
  /** Candles of a streak a frame can count past the rule's need: a read of 120 candles a frame weighs 22. */
  streak: 63,
  /** The hourly frame reads this many days back: the night check's 30 nights and the night under way. */
  nightDays: PLAN.nightDays + 1,
  /** A frame is read again this long after one of its candles closed, not at the very second. */
  lagMs: 15_000,
  /** A frame whose read failed is asked again after this long. */
  retryMs: 30_000,
} as const;

/**
 * How many candles a frame's read asks for: what the rule needs, and room for its streak — «down for the 9th day» is
 * counted only over the candles read, so a frame reads `TREND_READ.streak` candles past the rule's need. The hourly frame
 * reaches back over the last nights.
 */
export function candlesAsked(frame: TrendFrame): number {
  const rule = trendBars(TREND_RULE) + TREND_READ.streak + TREND_READ.spare;
  return frame === '1h' ? Math.max(rule, TREND_READ.nightDays * 24 + TREND_READ.spare) : rule;
}

/** The read of one frame of a market: from the start of the candle `candlesAsked` back, to now. */
export function candleBody(coin: string, frame: TrendFrame, now: number): Readonly<{ type: 'candleSnapshot'; req: Readonly<{ coin: string; interval: TrendFrame; startTime: number; endTime: number }> }> {
  const ms = TREND_FRAME_MS[frame];
  return { type: 'candleSnapshot', req: { coin, interval: frame, startTime: (Math.floor(now / ms) - candlesAsked(frame)) * ms, endTime: now } };
}

/** Whether candles of `frame` read at `at` still hold every candle that closed by `now`: none closed between the two. */
export function stillFresh(frame: TrendFrame, at: number, now: number): boolean {
  const ms = TREND_FRAME_MS[frame];
  return Math.floor((at - TREND_READ.lagMs) / ms) === Math.floor((now - TREND_READ.lagMs) / ms);
}

export type TrendRead = Readonly<{
  /** The three lights at the moment asked: each frame's reading, or null — not read. */
  board: TrendBoard;
  /** The hourly candles as read, oldest first (the night check reads them); empty — not read. */
  hours: readonly Bar[];
  /** Frames whose last read failed. */
  failed: readonly TrendFrame[];
}>;

export type TrendReaderOptions = Readonly<{
  /** One read of Hyperliquid's `/info`: the answer's body, or a throw. */
  info: (body: unknown) => Promise<unknown>;
  now?: () => number;
}>;

type Kept = { at: number; bars: Bar[] | null; failedAt: number | null };

export function createTrendReader(options: TrendReaderOptions) {
  const now = options.now ?? Date.now;
  const kept = new Map<string, Kept>();
  const flying = new Map<string, Promise<void>>();
  const key = (coin: string, frame: TrendFrame) => `${coin}|${frame}`;

  /** Whether a frame wants a read now: never read, a candle closed since, or a failure's wait is over. */
  const due = (coin: string, frame: TrendFrame, at: number): boolean => {
    const k = kept.get(key(coin, frame));
    if (!k) return true;
    if (k.failedAt !== null) return at - k.failedAt >= TREND_READ.retryMs;
    return !stillFresh(frame, k.at, at);
  };

  function readFrame(coin: string, frame: TrendFrame): Promise<void> {
    const k = key(coin, frame);
    const running = flying.get(k);
    if (running) return running;
    const at = now();
    const done = Promise.resolve()
      .then(() => options.info(candleBody(coin, frame, at)))
      .then((body) => candlesOf(body))
      .catch(() => null)
      .then((bars) => {
        /* A failed read is no reading at all: an older one is not shown as this hour's. */
        kept.set(k, bars ? { at, bars, failedAt: null } : { at, bars: null, failedAt: now() });
      })
      .finally(() => flying.delete(k));
    flying.set(k, done);
    return done;
  }

  /** What is kept for a market, read at `at`: a frame whose read failed has no reading. */
  function view(coin: string, at: number = now()): TrendRead {
    const candles: Partial<Record<TrendFrame, readonly Bar[]>> = {};
    const failed: TrendFrame[] = [];
    for (const frame of TREND_FRAMES) {
      const k = kept.get(key(coin, frame));
      if (k?.failedAt != null) failed.push(frame);
      else if (k?.bars) candles[frame] = k.bars;
    }
    return { board: trendFrames(candles, at), hours: candles['1h'] ?? [], failed };
  }

  /** The market's frames read where due — at most one read of each at a time — then what is kept. */
  async function read(coin: string): Promise<TrendRead> {
    const at = now();
    await Promise.all(TREND_FRAMES.filter((frame) => due(coin, frame, at)).map((frame) => readFrame(coin, frame)));
    return view(coin);
  }

  return { read, view, due: (coin: string, frame: TrendFrame) => due(coin, frame, now()) };
}

export type TrendReader = ReturnType<typeof createTrendReader>;
