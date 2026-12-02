/**
 * 1H realized volatility for the terminal market header (RXN Step 2).
 * Pure engine math: computes both the 1-hour close-to-close RMS volatility (scaled to a 1-hour horizon, ±%)
 * and the 1-hour high-low range %, from recent 5m candles. Zero UI or network dependencies.
 */

export type CandleBar = Readonly<{
  h: number;
  l: number;
  c: number;
}>;

export type Volatility1h = Readonly<{
  /** Realized 1h volatility (±%), standard deviation of 5m returns scaled by sqrt(N). */
  pct: number;
  /** High-to-low 1h span as a percentage of the latest close. */
  rangePct: number;
  /** Number of 5m candles included (up to 12 = 1 hour). */
  samples: number;
}>;

/**
 * Computes realized 1-hour volatility from 5-minute candles (latest 12 bars = 60 minutes).
 * Returns null when fewer than 3 valid candles exist or prices are non-positive.
 */
export function volatility1hOf(candles: readonly CandleBar[]): Volatility1h | null {
  const valid = candles.filter((b) => Number.isFinite(b.h) && Number.isFinite(b.l) && Number.isFinite(b.c) && b.c > 0 && b.h >= b.l);
  if (valid.length < 3) return null;
  const recent = valid.slice(-12);
  let high = -Infinity;
  let low = Infinity;
  for (const bar of recent) {
    if (bar.h > high) high = bar.h;
    if (bar.l < low) low = bar.l;
  }
  const lastClose = recent[recent.length - 1]!.c;
  const rangePct = ((high - low) / lastClose) * 100;

  const returns: number[] = [];
  for (let i = 1; i < recent.length; i += 1) {
    const prev = recent[i - 1]!.c;
    const curr = recent[i]!.c;
    if (prev > 0 && curr > 0) returns.push(Math.log(curr / prev));
  }
  if (returns.length < 2) return null;
  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
  // Scale per-bar std dev to a 12-bar (1-hour) window.
  const std1h = Math.sqrt(variance * 12) * 100;
  // Blend gently: if bars are flat, fall back cleanly to 0; clamp extreme noise glitches.
  const pct = Number.isFinite(std1h) ? Math.min(99.99, Math.max(0, std1h)) : 0;
  return {
    pct: Math.round(pct * 100) / 100,
    rangePct: Math.round(Math.min(99.99, Math.max(0, rangePct)) * 100) / 100,
    samples: recent.length,
  };
}
