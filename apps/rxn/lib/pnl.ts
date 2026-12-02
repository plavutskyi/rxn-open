/**
 * A position's P/L — one definition for every place that shows it: the position's row, the entry line on the
 * chart and the account's head, live and in practice. Unrealised, at the mark, before fees — the figure Hyperliquid
 * counts a position by. What closing it now would leave after the fee paid in and the fee out is another figure, and is
 * always said as «after fees».
 *
 * Pure: tested by `pnl.test.mjs`. Relative imports only.
 */

/** Unrealised P/L at the mark: the move from the entry times the signed size (above zero long). */
export function openPnl(size: number, entry: number, mark: number): number {
  if (!Number.isFinite(size) || !(entry > 0) || !(mark > 0)) return 0;
  return (mark - entry) * size;
}

/**
 * What closing the whole position at the mark now would leave: the open P/L less a fee on the way in and one on the way
 * out at `rate` (a fraction, the taker's). An estimate: the fee paid in may have been a maker's, and funding is not in it.
 */
export function pnlAfterFees(size: number, entry: number, mark: number, rate: number): number {
  const fee = Number.isFinite(rate) && rate >= 0 && rate < 1 ? rate : 0;
  return openPnl(size, entry, mark) - (entry + mark) * Math.abs(size) * fee;
}

/** The open P/L in percent of the margin at the entry (`leverage`), or of the notional without one. */
export function pnlPercent(size: number, entry: number, pnl: number, leverage: number | null): number | null {
  const notional = Math.abs(size) * entry;
  if (!(notional > 0)) return null;
  const base = leverage && leverage > 0 ? notional / leverage : notional;
  return (pnl / base) * 100;
}

/**
 * Whether a P/L reads as a gain or a loss: under half a cent it is neither — «$0.00» is never green nor red. One rule for
 * Positions' rows and the phone's strip of the position over Long and Short.
 */
export function pnlTone(value: number | null): 'up' | 'down' | null {
  return value === null || !Number.isFinite(value) || Math.abs(value) < 0.005 ? null : value > 0 ? 'up' : 'down';
}
