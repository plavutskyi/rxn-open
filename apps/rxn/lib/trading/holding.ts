/**
 * What a position is worth, as its row in «Positions» says it: the size in coins, its value in dollars at the
 * mark now, the margin that holds it, the P/L at the mark and its return on that margin (ROE), the liquidation and how
 * far it is — the figures a trader reads first on Hyperliquid, Binance or Bybit, from the one account Hyperliquid gives.
 *
 * Every figure counts at the mark of the moment, so the row moves with the chart's entry line (`pnl.ts`); before a mark
 * is known it falls back to what Hyperliquid said when the account was last read (`positionValue`, `marginUsed`,
 * `unrealizedPnl`, `returnOnEquity`). Nothing here is a new rule of money: the P/L and its percent are `pnl.ts`'s, the
 * isolated margin `share/leverage.ts`'s — the margin as Hyperliquid writes it (`marginUsed`): an isolated position's own
 * deposit with its P/L in it, a cross position's value over its leverage.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PerpPosition } from '../../engine/info.ts';
import { openPnl, pnlPercent } from '../pnl.ts';
import { isolatedMargin } from '../share/leverage.ts';

export type Holding = Readonly<{
  side: 'long' | 'short';
  /** Coins held, never signed. */
  size: number;
  /** Its value in dollars at the mark (the notional); Hyperliquid's own until a mark. */
  value: number | null;
  /** The margin that holds it now; null where Hyperliquid said none. */
  margin: number | null;
  mode: 'isolated' | 'cross' | null;
  leverage: number | null;
  entry: number | null;
  mark: number | null;
  /** Unrealised P/L at the mark, before fees. */
  pnl: number | null;
  /** The P/L in percent of the margin at the entry (ROE), as Hyperliquid counts it. */
  roe: number | null;
  liquidation: number | null;
  /** How far the liquidation is from the mark, as a fraction of the mark. */
  away: number | null;
}>;

const finite = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value);

export function holdingOf(p: PerpPosition, markNow: number | null): Holding {
  const size = Math.abs(p.size);
  const mark = finite(markNow) && markNow > 0 ? markNow : finite(p.value) && size > 0 ? p.value / size : null;
  const live = finite(markNow) && markNow > 0;
  /* The PnL from the entry Hyperliquid counts it from (`exactEntry`); the entry said and kept is `entryPx` as written. */
  const from = finite(p.exactEntry) && p.exactEntry > 0 ? p.exactEntry : p.entry;
  const pnl = live && finite(from) && from > 0 ? openPnl(p.size, from, markNow) : finite(p.pnl) ? p.pnl : null;
  const value = live ? size * markNow : finite(p.value) ? Math.abs(p.value) : null;
  const leverage = p.leverage && p.leverage.value > 0 ? p.leverage.value : null;
  const mode = p.leverage ? (p.leverage.type === 'isolated' ? 'isolated' : 'cross') : null;
  /* Isolated: its own deposit (what Hyperliquid holds less the P/L it counted) and the P/L now. Cross: the value over the leverage. */
  const deposit = isolatedMargin(p);
  const margin = mode === 'isolated' && deposit !== null ? Math.max(0, deposit + (pnl ?? 0)) : mode === 'cross' && value !== null && leverage ? value / leverage : finite(p.margin) ? p.margin : null;
  // ROE is a return on margin: without a leverage there is no margin to count it on, and no ROE.
  const roe = live && finite(from) && from > 0 && pnl !== null && leverage ? pnlPercent(p.size, from, pnl, leverage) : finite(p.roe) ? p.roe * 100 : null;
  const liquidation = finite(p.liquidation) && p.liquidation > 0 ? p.liquidation : null;
  const away = mark !== null && liquidation !== null ? Math.abs(mark - liquidation) / mark : null;
  return { side: p.size > 0 ? 'long' : 'short', size, value, margin, mode, leverage, entry: finite(p.entry) ? p.entry : null, mark, pnl, roe, liquidation, away };
}
