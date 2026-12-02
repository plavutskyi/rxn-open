import type { RyntraChartProps } from '@ryntra/core/chart';
import { openPnl, pnlPercent } from '../pnl.ts';
import type { ChartLevel, PositionLines, PriceBasis, TradingLayerState } from './contract.ts';

/**
 * The one seam for the perps layers of the core chart (`@ryntra/core` 0.11.0+; RXN takes 0.12.0) — the
 * liquidation line, the entry with its PnL, funding, open interest, and last · mark · oracle. The core draws every one
 * of them; RXN draws none over the chart. What meets the chart here:
 *
 * - **funding and open interest** — `perpsLayersFor(coin)` turns the layers on (`perps`); their numbers come from the
 *   chart's source (`source.ts`: `perp` / `subscribePerp` from Hyperliquid's `activeAssetCtx`, funding paid as a series
 *   from `fundingHistory`, open interest as it changes);
 * - **last · mark · oracle** — the prices of the perp context, and the prices the trading layer checks against
 *   (`layerPrices`);
 * - **the entry with its PnL and the liquidation** — `positionLinesOf`: a position as Hyperliquid says it, its PnL
 *   counted at the mark as the row and the account count it (`pnl.ts`), and the liquidation labelled with its distance
 *   from the mark;
 * - **the spot beside the perp** — `spotLevelOf`: its spot's price now as a level across the candles, so the
 *   gap between the last price and that line is the basis; the core draws it as it draws every level.
 *
 * Read only and pure: the account comes in from trading code, which alone holds it.
 */

export type PerpsLayerProps = Partial<Pick<RyntraChartProps, 'perps'>>;

/**
 * The perps layers for a market on the chart: funding and open interest, drawn by the core — on a desk, as the person
 * turned them on (off until then: `prefs.ts` says why), each in one line with its words behind an «i». Funding brings
 * its payments on the candles with it: the two are one switch. A phone's chart is a few hundred pixels high and its
 * header already says the funding and the open interest: the two panels would leave the candles a sliver, so a phone
 * shows the candles alone. Scalp's chart carries the buying and selling under its bars in the upper half of the view:
 * there the two panels give way too — the header says them — and the price switch (last · mark · oracle) stays.
 */
export function perpsLayersFor(coin: string, place: string = 'trade', look: Readonly<{ funding: boolean; interest: boolean }> = { funding: false, interest: false }): PerpsLayerProps {
  void coin;
  if (place === 'phone') return {};
  if (place === 'scalp') return { perps: { funding: false, interest: false } };
  return { perps: { funding: look.funding, interest: look.interest, quiet: true } };
}

/** Whether a place's chart has room for the two panels: the menu offers them only there. */
export const hasPerpPanels = (place: string) => place !== 'phone' && place !== 'scalp';

/** A decimal as the chart's contract writes it: no exponent, no trailing zeros. */
export function decimal(value: number, digits = 12): string {
  if (!Number.isFinite(value)) return '0';
  const fixed = value.toFixed(digits);
  const trimmed = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
  return trimmed === '-0' ? '0' : trimmed;
}

/** The prices the trading layer checks a ghost against and shows: the book's middle, the mark, the oracle — those known. */
export function layerPrices(input: Readonly<{ mid: number | null; mark: number | null; oracle: number | null }>): NonNullable<TradingLayerState['prices']> {
  const out: Record<string, string> = {};
  if (input.mid !== null && input.mid > 0) out.mid = decimal(input.mid);
  if (input.mark !== null && input.mark > 0) out.mark = decimal(input.mark);
  if (input.oracle !== null && input.oracle > 0) out.oracle = decimal(input.oracle);
  return out;
}

export type PositionInput = Readonly<{
  /** Signed: above zero long. */
  size: number;
  /** Where the entry line stands: Hyperliquid's `entryPx`. */
  entry: number;
  /** The entry the PnL is counted from (`PerpPosition.exactEntry`); the line's entry without it. */
  countFrom?: number | null;
  liquidation: number | null;
  breakEven: number | null;
  leverage: number | null;
  /** Hyperliquid's unrealized PnL now, its return on the margin (a fraction), and the price step at the entry. */
  pnl: number | null;
  roe: number | null;
  step: number | null;
  mark: number | null;
}>;

/**
 * A position for the chart's trading layer: the entry with its PnL, the liquidation and the breakeven; the price
 * Hyperliquid liquidates on — the mark. The PnL is the one every place shows (`pnl.ts`): unrealised at the mark now,
 * before fees — counted here each time the mark moves, never by the core's own count after fees in and out, which
 * would put a third figure on the entry line.
 */
export function positionLinesOf(position: PositionInput): PositionLines | null {
  if (!position.size || !(position.entry > 0)) return null;
  const atMark = position.mark !== null && position.mark > 0;
  const from = position.countFrom && position.countFrom > 0 ? position.countFrom : position.entry;
  const pnl = atMark ? openPnl(position.size, from, position.mark!) : (position.pnl ?? 0);
  const percent = atMark ? pnlPercent(position.size, from, pnl, position.leverage) : (position.roe ?? 0) * 100;
  const moved = position.mark !== null && position.step ? (position.mark - position.entry) * Math.sign(position.size) : null;
  return {
    size: decimal(position.size),
    entry: decimal(position.entry),
    liquidation: position.liquidation !== null && position.liquidation > 0 ? decimal(position.liquidation) : null,
    break_even: position.breakEven !== null && position.breakEven > 0 ? decimal(position.breakEven) : null,
    leverage: position.leverage,
    pnl: {
      quote: decimal(pnl, 6),
      percent: decimal(percent ?? 0, 4),
      percent_of: 'margin',
      pips: moved !== null && position.step ? decimal(Math.round(moved / position.step), 0) : '0',
      after_fees: false,
      estimate: true,
    },
    liquidation_kind: 'mark',
  };
}

/**
 * The perp's spot on its chart: the spot's price now as a level in the chart's trading basis — both are prices
 * in the same dollar — labelled «Spot» and the basis, so the distance from the candles to the line reads as the basis
 * itself. Null without a spot price.
 */
export function spotLevelOf(spot: number | null, basis: PriceBasis, label = 'Spot'): ChartLevel | null {
  if (spot === null || !(spot > 0) || !Number.isFinite(spot)) return null;
  return { id: 'spot', kind: 'level', price: decimal(spot), basis, label };
}
