/** Figures as «Mine» writes them: dollars to the cent, a minus that is a minus, a sign on a result. */

const MINUS = '−';

export const usd = (v: number): string => `${v < 0 && Math.abs(v) >= 0.005 ? MINUS : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A result: «+$1.20», «−$0.40», «$0.00». */
export const signedUsd = (v: number): string => (Math.abs(v) < 0.005 ? usd(0) : `${v > 0 ? '+' : MINUS}${usd(Math.abs(v))}`);

/** A result in per cent: «+15.6%», «−4.2%». */
export const signedPct = (v: number): string => {
  const p = Math.round(v * 1000) / 10;
  return p === 0 ? '0%' : `${p > 0 ? '+' : MINUS}${Math.abs(p).toFixed(1)}%`;
};

/** A fee under a cent as a cent's fraction («$0.004»), never «$0.00». */
export const fee = (v: number): string => (v > 0 && v < 0.005 ? `$${v.toFixed(3)}` : usd(v));

/** Shares: whole on Hyperliquid, to the hundredth through AGG. */
export const shares = (v: number): string => v.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** The tone of a result: a gain, a loss, or none. */
export const tone = (v: number | null, up: string, down: string): string => (v === null || Math.abs(v) < 0.005 ? '' : v > 0 ? up : down);
