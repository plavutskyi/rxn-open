/**
 * Per-market bounds of the tick chart: how big a trade must be to stand out. Pure. No cross-check of the mark against
 * another oracle: Hyperliquid's trades are the venue's own, and its oracle is shown by the perps layers of the core chart.
 */

/** A big trade is a thousandth of the market's day volume, never under $2,500 and never over $250,000. */
export const BIG_TRADE_SHARE = 0.001;
export const BIG_TRADE_MIN_USD = 2_500;
export const BIG_TRADE_MAX_USD = 250_000;

/** The threshold rounded to a figure a person reads at a glance: 1, 2 or 5 times a power of ten. */
export function niceUsd(value: number): number {
  if (!(value > 0)) return BIG_TRADE_MIN_USD;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = value / power;
  return (step < 1.5 ? 1 : step < 3.5 ? 2 : step < 7.5 ? 5 : 10) * power;
}

export function bigTradeUsd(dayVolumeUsd: number | null): number {
  if (dayVolumeUsd === null || !(dayVolumeUsd > 0)) return BIG_TRADE_MIN_USD;
  return Math.min(BIG_TRADE_MAX_USD, Math.max(BIG_TRADE_MIN_USD, niceUsd(dayVolumeUsd * BIG_TRADE_SHARE)));
}
