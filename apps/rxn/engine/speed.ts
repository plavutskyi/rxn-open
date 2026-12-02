/**
 * How fast the terminal trades, honestly: from the click — the moment the
 * engine took the intent — to Hyperliquid's answer, the median of the last 20
 * actions. Only actions Hyperliquid answered and confirmed count: one settled
 * by asking after a silence says how long the engine waited, a refusal comes
 * back before any block — neither is how fast an order is confirmed.
 *
 * Pure. Relative imports only.
 */

import type { Intent } from "./intent.ts";

export const SPEED_SAMPLES = 20;
/** The gate of the «Skeleton» phase: the median from click to confirmation at most half a second. */
export const SPEED_GATE_MS = 500;

/** Milliseconds from the click to Hyperliquid's answer, or null when the venue did not answer it. */
export function clickToAnswerMs(intent: Pick<Intent, "createdAt" | "answeredAt" | "settledBy" | "state">): number | null {
  if (intent.settledBy !== "answer" || intent.answeredAt === null) return null;
  /* Only what Hyperliquid confirmed: a refusal comes back before a block, and would make the venue look faster than it is. */
  if (intent.state !== "confirmed") return null;
  const ms = intent.answeredAt - intent.createdAt;
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The last `limit` answers' times and their median. */
export class SpeedMeter {
  private samples: number[] = [];
  private readonly limit: number;

  constructor(limit: number = SPEED_SAMPLES) {
    this.limit = limit;
  }

  /** Records a settled intent; true when it counted. */
  record(intent: Pick<Intent, "createdAt" | "answeredAt" | "settledBy" | "state">): boolean {
    const ms = clickToAnswerMs(intent);
    if (ms === null) return false;
    this.samples = [...this.samples, ms].slice(-this.limit);
    return true;
  }

  get median(): number | null {
    return median(this.samples);
  }

  get count(): number {
    return this.samples.length;
  }
}
