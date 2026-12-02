import type { ChartLevel, TradingLayerState } from './contract.ts';

/**
 * What of the account stands over the candles: the position (its entry with the PnL and its break-even), its
 * liquidation, the resting orders and the Guard — each shown or hidden by the chart's «eye», kept on this device with
 * the chart's look (`prefs.ts`). The ticket's own draft always stands: it is what the hand is doing now. Hiding a line
 * hides a picture, never a fact — the row in «Positions» says the same figures, and the orders stay where they rest.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const LAYER_KINDS = ['position', 'orders', 'liquidation', 'guard'] as const;
export type LayerKind = (typeof LAYER_KINDS)[number];
export type LayerShow = Readonly<Record<LayerKind, boolean>>;

export const SHOW_ALL: LayerShow = { position: true, orders: true, liquidation: true, guard: true };

/** What the device kept, field by field; a field that is not a yes or a no stands shown. */
export function readShow(raw: unknown): LayerShow {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(LAYER_KINDS.map((k) => [k, typeof r[k] === 'boolean' ? r[k] : true])) as LayerShow;
}

/** How many of the layers are hidden: the eye says so on itself. */
export const hiddenCount = (show: LayerShow): number => LAYER_KINDS.filter((k) => !show[k]).length;

/** The trading layer as the eye leaves it: the same object when everything stands, so the chart is not handed it again. */
export function shownLayer(state: TradingLayerState, show: LayerShow): TradingLayerState {
  if (hiddenCount(show) === 0) return state;
  const lines = show.orders ? state.lines : state.lines.filter((l) => l.state === 'draft');
  const position = !state.position || !show.position ? null : show.liquidation ? state.position : { ...state.position, liquidation: null };
  return { ...state, lines, position };
}

/** The Guard's levels (`guard:<oid>`, `lib/trading/chart-layer.ts`) leave with the Guard; every other level stays. */
export function shownLevels(levels: readonly ChartLevel[] | undefined, show: LayerShow): readonly ChartLevel[] | undefined {
  if (!levels || show.guard) return levels;
  return levels.filter((l) => !l.id.startsWith('guard:'));
}
