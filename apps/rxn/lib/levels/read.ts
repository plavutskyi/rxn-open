/**
 * The candles the levels on a chart are read from: one hour, four hours and a day of a market from
 * Hyperliquid's public `candleSnapshot`, asked exactly as the trend's three lights ask them (`lib/plan/trend-read.ts`,
 * `candleBody`, the same window) — the page's reader keys a history by its bars (`lib/market/info.ts`), so a read the trend made a moment
 * ago, or is making now, is this read too: the levels add no read of their own while the lights are on screen.
 *
 * - **A frame is read again only once a candle of it closed** (`stillFresh`, the trend's own rule): the hourly frame once
 *   an hour, four hours' once in four, the day's once a day. Weight about 32 + 22 + 22 a market at the most.
 * - **Trading first.** A read goes only while the tabs of this browser have spent under `LEVELS_ROOM` of Hyperliquid's
 *   weight the last minute (the page's budget is 900, the venue's limit 1 200) and no pause after a 429 runs — so a
 *   ticket, a ladder or a bot always finds room; otherwise it waits and looks again (`LOOK_AGAIN_MS`).
 * - **A read that fails** is asked again after `RETRY_MS`; the frame keeps the candles it had, if any — they are still
 *   the market's history, only shorter by the candles since.
 * - **One read at a time per frame.**
 * - **The last few markets kept** (`KEEP_MARKETS`): a market read before them is let go, and read again when it comes back.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { candlesOf, type Bar } from '../../engine/backtest.ts';
import { LEVEL_FRAME_MS, LEVEL_FRAMES, type LevelFrame } from '../../engine/levels.ts';
import { PLAN } from '../../engine/plan.ts';
import { TREND_RULE, trendBars } from '../../engine/trend.ts';
import { weightOf } from '../market/info.ts';

/**
 * The window the trend's three lights read (`lib/plan/trend-read.ts`, `TREND_READ`), as the levels read it too: what the
 * trend's rule needs, its streak and a few spare candles; the hourly frame back over the last nights. Kept in step with
 * the lights by a test: the same body is the same read for the page's reader.
 */
export const SHARED_READ = { spare: 6, streak: 63, nightDays: PLAN.nightDays + 1, lagMs: 15_000 } as const;

/** How many candles a frame's read asks for: the trend's own count, so one read serves both. */
export function candlesAsked(frame: LevelFrame): number {
  const rule = trendBars(TREND_RULE) + SHARED_READ.streak + SHARED_READ.spare;
  return frame === '1h' ? Math.max(rule, SHARED_READ.nightDays * 24 + SHARED_READ.spare) : rule;
}

/** The read of one frame of a market: from the start of the candle `candlesAsked` back, to now. */
export function candleBody(coin: string, frame: LevelFrame, now: number): Readonly<{ type: 'candleSnapshot'; req: Readonly<{ coin: string; interval: LevelFrame; startTime: number; endTime: number }> }> {
  const ms = LEVEL_FRAME_MS[frame];
  return { type: 'candleSnapshot', req: { coin, interval: frame, startTime: (Math.floor(now / ms) - candlesAsked(frame)) * ms, endTime: now } };
}

/** Whether candles of `frame` read at `at` still hold every candle that closed by `now`: none closed between the two. */
export function stillFresh(frame: LevelFrame, at: number, now: number): boolean {
  const ms = LEVEL_FRAME_MS[frame];
  return Math.floor((at - SHARED_READ.lagMs) / ms) === Math.floor((now - SHARED_READ.lagMs) / ms);
}

/** The weight all tabs may have spent the last minute for a read of the levels to go: of the page's budget of 900. */
export const LEVELS_ROOM = 600;
/** How long a read that found no room waits before it looks again. */
export const LOOK_AGAIN_MS = 10_000;
/** After a pause, how much longer the levels wait than the pause itself. */
export const AFTER_PAUSE_MS = 5_000;
/** A frame whose read failed is asked again after this long. */
export const RETRY_MS = 30_000;
/** The candles of this many markets are kept, the ones read last: a visit through many markets holds no more. */
export const KEEP_MARKETS = 8;

/** How full the venue's minute is for this browser (`hlLoad`, `lib/market/info.ts`); null — not a page. */
export type Load = Readonly<{ spent: number; pausedFor: number; peers: number }>;

/** How long a read of `weight` waits: 0 — it goes now. */
export function waitFor(load: Load | null, weight: number): number {
  if (!load) return 0;
  if (load.pausedFor > 0) return load.pausedFor + AFTER_PAUSE_MS;
  return load.spent + weight > LEVELS_ROOM ? LOOK_AGAIN_MS : 0;
}

export type LevelCandles = Readonly<{
  /** Each frame's candles as read, oldest first; a frame not read yet is absent. */
  candles: Readonly<Partial<Record<LevelFrame, readonly Bar[]>>>;
  /** Frames whose last read failed. */
  failed: readonly LevelFrame[];
  /** Frames due but held back for room: trading reads first. */
  waiting: readonly LevelFrame[];
}>;

export type LevelsReaderOptions = Readonly<{
  /** One read of Hyperliquid's `/info`: the answer's body, or a throw. */
  info: (body: unknown) => Promise<unknown>;
  /** How full the venue's minute is now; none — always room (a test, a server). */
  load?: () => Load | null;
  now?: () => number;
}>;

type Kept = { at: number; bars: Bar[] | null; failedAt: number | null };

export function createLevelsReader(options: LevelsReaderOptions) {
  const now = options.now ?? Date.now;
  const kept = new Map<string, Kept>();
  const flying = new Map<string, Promise<void>>();
  /** Frames held back for room, and until when. */
  const held = new Map<string, number>();
  const key = (coin: string, frame: LevelFrame) => `${coin}|${frame}`;
  /** The markets kept, the one read last at the end. */
  const recent: string[] = [];

  const touch = (coin: string) => {
    const at = recent.indexOf(coin);
    if (at >= 0) recent.splice(at, 1);
    recent.push(coin);
    while (recent.length > KEEP_MARKETS) {
      const gone = recent.shift()!;
      for (const frame of LEVEL_FRAMES) {
        kept.delete(key(gone, frame));
        held.delete(key(gone, frame));
      }
    }
  };

  const due = (coin: string, frame: LevelFrame, at: number): boolean => {
    const k = kept.get(key(coin, frame));
    if (!k) return true;
    if (k.failedAt !== null) return at - k.failedAt >= RETRY_MS;
    return !stillFresh(frame, k.at, at);
  };

  function readFrame(coin: string, frame: LevelFrame, at: number): Promise<void> {
    const k = key(coin, frame);
    const running = flying.get(k);
    if (running) return running;
    const done = Promise.resolve()
      .then(() => options.info(candleBody(coin, frame, at)))
      .then((body) => candlesOf(body))
      .catch(() => null)
      .then((bars) => {
        // A market let go while its read flew keeps nothing of it.
        if (!recent.includes(coin)) return;
        kept.set(k, bars ? { at, bars, failedAt: null } : { at, bars: kept.get(k)?.bars ?? null, failedAt: now() });
      })
      .finally(() => flying.delete(k));
    flying.set(k, done);
    return done;
  }

  function view(coin: string): LevelCandles {
    const candles: Partial<Record<LevelFrame, readonly Bar[]>> = {};
    const failed: LevelFrame[] = [];
    const waiting: LevelFrame[] = [];
    const at = now();
    for (const frame of LEVEL_FRAMES) {
      const k = kept.get(key(coin, frame));
      if (k?.bars) candles[frame] = k.bars;
      if (k?.failedAt != null) failed.push(frame);
      if ((held.get(key(coin, frame)) ?? 0) > at) waiting.push(frame);
    }
    return { candles, failed, waiting };
  }

  /**
   * The market's frames read where due and where there is room — the finest first, one read of each at a time — then what
   * is kept. A frame held back is tried again at the next call once its wait is over.
   */
  async function read(coin: string): Promise<LevelCandles> {
    touch(coin);
    const reads: Promise<void>[] = [];
    let spent = 0;
    for (const frame of LEVEL_FRAMES) {
      const at = now();
      const k = key(coin, frame);
      if (!due(coin, frame, at) || flying.has(k)) continue;
      if ((held.get(k) ?? 0) > at) continue;
      const weight = weightOf(candleBody(coin, frame, at));
      const load = options.load?.() ?? null;
      const wait = waitFor(load ? { ...load, spent: load.spent + spent } : null, weight);
      if (wait > 0) {
        held.set(k, at + wait);
        continue;
      }
      held.delete(k);
      spent += weight;
      reads.push(readFrame(coin, frame, at));
    }
    await Promise.all(reads);
    return view(coin);
  }

  return { read, view, due: (coin: string, frame: LevelFrame) => due(coin, frame, now()) };
}

export type LevelsReader = ReturnType<typeof createLevelsReader>;
