/**
 * A TWAP's slices as Hyperliquid cuts them (practice's paper TWAP): the size over the minutes, one slice every
 * 30 seconds, the first at once; each slice is what is left over the slices left, so a slice that filled short is caught
 * up by the next ones — never more than three slices' worth at once; the last takes what is left. Each slice goes at the
 * market within Hyperliquid's 3 % of the price.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** Hyperliquid's TWAP: a slice every 30 seconds… */
export const TWAP_SLICE_MS = 30_000;
/** …catching up at most three slices' worth at once… */
export const TWAP_CATCH_UP = 3;
/** …each within 3 % of the price. */
export const TWAP_SLICE_SLIPPAGE = 0.03;

/** How many slices a TWAP of these minutes has. */
export function twapSlices(minutes: number): number {
  return Number.isFinite(minutes) && minutes > 0 ? Math.max(1, Math.round((minutes * 60_000) / TWAP_SLICE_MS)) : 0;
}

/** Whether the next slice is due: the first at once, then every 30 seconds from the start. */
export function twapDue(startedAt: number, made: number, now: number): boolean {
  return now >= startedAt + made * TWAP_SLICE_MS;
}

/**
 * The coins of the next slice, down to the market's lot: what is left over the slices left, at most `TWAP_CATCH_UP`
 * slices' worth; the last one takes what is left. Zero — nothing left, or less than a lot.
 */
export function twapSlice(args: Readonly<{ total: number; filled: number; slices: number; made: number; szDecimals: number }>): number {
  const { total, filled, slices, made } = args;
  if (!(total > 0) || !(slices > 0)) return 0;
  const left = total - filled;
  if (!(left > 0)) return 0;
  const lot = 10 ** args.szDecimals;
  const last = made + 1 >= slices;
  const want = last ? left : Math.min(left / Math.max(1, slices - made), (total / slices) * TWAP_CATCH_UP);
  return Math.floor(Math.min(want, left) * lot + 1e-9) / lot;
}
