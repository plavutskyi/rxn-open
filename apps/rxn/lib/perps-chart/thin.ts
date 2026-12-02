import type { Step } from './ease.ts';
import type { MarketFill } from './fill.ts';

/**
 * When the running line gives way to candles. A long-tail market prints rarely: a line that sits flat
 * for minutes and then jumps says less than bars do. A market opens on candles when its day is thin, and switches either
 * way only after the new state has held for a while, so the chart never flickers between the two.
 */

export type ChartMode = 'ticks' | 'candles';

/** A day under this is a long-tail market: it opens on candles. */
export const THIN_VOLUME_USD = 200_000;
/** A market back over this (with the hysteresis between) may run the line again. */
export const LIVELY_VOLUME_USD = 300_000;
/** How long a new state must hold before the chart follows it, ms. */
export const MODE_DWELL_MS = 20_000;

export type Liveliness = Readonly<{
  dayVolumeUsd: number | null;
  /** How many times the price moved in the last minute. */
  movesPerMinute: number;
  /** Fills in the last five minutes. */
  fillsPerFive: number;
}>;

/** How many times the line stepped in the last `window` ms of the playback clock. */
export function movesIn(steps: readonly Step[], now: number, window = 60_000): number {
  let count = 0;
  for (let i = steps.length - 1; i > 0 && steps[i]!.t > now - window; i -= 1) count += 1;
  return count;
}

export function fillsIn(fills: readonly MarketFill[], now: number, window = 5 * 60_000): number {
  let count = 0;
  for (let i = fills.length - 1; i >= 0 && fills[i]!.t > now - window; i -= 1) count += 1;
  return count;
}

export function looksThin(live: Liveliness): boolean {
  if (live.dayVolumeUsd !== null && live.dayVolumeUsd < THIN_VOLUME_USD) return true;
  return live.movesPerMinute < 4 && live.fillsPerFive < 2;
}

export function looksLively(live: Liveliness): boolean {
  if (live.dayVolumeUsd !== null && live.dayVolumeUsd < LIVELY_VOLUME_USD) return false;
  return live.movesPerMinute >= 8 || live.fillsPerFive >= 4;
}

/** The mode a market opens on, from its day alone: unknown is the line, which waits for the reads to say otherwise. */
export function openingMode(dayVolumeUsd: number | null): ChartMode {
  return dayVolumeUsd !== null && dayVolumeUsd < THIN_VOLUME_USD ? 'candles' : 'ticks';
}

export type ModeState = Readonly<{ mode: ChartMode; pendingSince: number | null }>;

/**
 * One look at the market: the mode stays unless the other one's condition has held for the dwell. A lull on a busy
 * market does not switch it; a long-tail market that wakes up runs the line once it has stayed awake.
 */
export function modeStep(state: ModeState, live: Liveliness, now: number, dwell = MODE_DWELL_MS): ModeState {
  const wants = state.mode === 'ticks' ? looksThin(live) : looksLively(live);
  if (!wants) return state.pendingSince === null ? state : { mode: state.mode, pendingSince: null };
  if (state.pendingSince === null) return { mode: state.mode, pendingSince: now };
  if (now - state.pendingSince < dwell) return state;
  return { mode: state.mode === 'ticks' ? 'candles' : 'ticks', pendingSince: null };
}
