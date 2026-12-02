import { defaultRange, gridLeverage, gridPlan, gridPreview, type GridPlan, type GridPreview, type GridSide, type GridSpacing } from '../../lib/trading/algo/grid.ts';
import { sideAt, type DraftPicture, type GridRecipe } from '../chart/draft-lines.ts';

/**
 * The grid as the form says it, and its picture on the chart — one way to count both: the panel
 * counts its figures and lays its lines out with it, and the chart does the same from the form alone while the phone's
 * ticket is laid aside (`../chart/draft.ts`, `peek`) and the panel is not there. Every figure is `lib/trading/algo/grid`'s.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** The grid's fields as typed (`form.ts`). */
export type GridFields = Readonly<{ lower: string; upper: string; lines: number; spacing: GridSpacing; perOrder: string; leverage: number; cap: string }>;

/** What the grid is laid out on: the side, the price now, the market's lot and leverage, one fill's maker fee. */
export type GridTerms = Readonly<{ side: GridSide; price: number | null; szDecimals: number; maxLeverage: number; makerRate: number }>;

/** A typed number, or null while it is not one. */
export function typedNumber(value: string): number | null {
  const n = Number(value.replace(/[\s,]/g, ''));
  return value.trim() !== '' && Number.isFinite(n) ? n : null;
}

/** The grid of the form: the range (2 % either way when none is typed), its plan or why not, and what it holds, pays and risks. */
export function gridOf(fields: GridFields, terms: GridTerms) {
  const around = terms.price ? defaultRange(terms.price, terms.szDecimals) : null;
  const lower = typedNumber(fields.lower) ?? around?.lower ?? null;
  const upper = typedNumber(fields.upper) ?? around?.upper ?? null;
  const perOrder = typedNumber(fields.perOrder) ?? 0;
  /* The person's own, whole, up to the market's maximum: no list and no ceiling of RXN's. */
  const leverage = gridLeverage(fields.leverage, terms.maxLeverage);
  const cap = typedNumber(fields.cap);
  const { plan, problem } = gridPlan({ side: terms.side, lower: lower ?? 0, upper: upper ?? 0, lines: fields.lines, spacing: fields.spacing, perOrderUsd: perOrder, cap: cap !== null && cap > 0 ? cap : null, szDecimals: terms.szDecimals }, terms.price);
  /* The ways through the range start from the price now: a short grid's sells over it fill first, a long grid's buys under it. */
  const preview: GridPreview | null = plan ? gridPreview(plan, { makerRate: terms.makerRate, leverage, maxLeverage: terms.maxLeverage, price: terms.price }) : null;
  return { around, lower, upper, leverage, plan, problem, preview };
}

/**
 * The recipe of a grid that leads its range: the word for its far end, where the range moves instead of
 * stopping. And the words of its liquidation's line by how many orders have filled there: `liquidationAfter[n −
 * 1]` — «Liq. after 6 orders» — the count is the form's, so the chart's own copy lays it out again with the right one.
 * Both ride in the picture's recipe as extra fields, so the chart's own copy (`../chart/peek.ts`) keeps them.
 */
export type GridFollowRecipe = GridRecipe & Readonly<{ move?: string | null; liquidationAfter?: readonly string[] | null }>;

/** The words of the liquidation's line: after so many orders when the recipe has them, else its one word. */
function liquidationLabel(recipe: GridFollowRecipe, orders: number): string {
  const after = Array.isArray(recipe.liquidationAfter) ? recipe.liquidationAfter[orders - 1] : undefined;
  return typeof after === 'string' && after ? after : recipe.liquidation;
}

/**
 * The grid on the chart before it starts: every line it would rest on — the two ends to drag — where it stops and, with
 * a preview, where its position is liquidated as the price runs through the range, named by the orders filled by then.
 * `recipe` rides with it: what the chart needs to lay it out again from the form. A grid that leads its range marks its
 * far end with the recipe's `move`: there it moves, never stops.
 */
export function gridPicture(plan: GridPlan, preview: GridPreview | null, args: Readonly<{ coin: string; practice: boolean; recipe: GridFollowRecipe }>): DraftPicture {
  const { recipe } = args;
  const move = typeof recipe.move === 'string' && recipe.move ? recipe.move : null;
  const below = move && plan.side === 'short' ? move : recipe.stop;
  const above = move && plan.side === 'long' ? move : recipe.stop;
  const lines = plan.lines;
  const at = (i: number) => ({ price: lines[i]!, side: sideAt(lines[i]!, recipe.price), size: plan.size });
  return {
    coin: args.coin,
    practice: args.practice,
    kind: 'grid',
    ends: [
      { ...at(0), field: 'lower' },
      { ...at(lines.length - 1), field: 'upper' },
    ],
    orders: lines.slice(1, -1).map((_, i) => at(i + 1)),
    marks: [
      { id: 'stop-below', price: plan.stopBelow, kind: 'stop', label: below },
      { id: 'stop-above', price: plan.stopAbove, kind: 'stop', label: above },
      ...(preview?.liquidation ? [{ id: 'liquidation', price: preview.liquidation, kind: 'liquidation' as const, label: liquidationLabel(recipe, preview.liquidationOrders) }] : []),
    ],
    recipe,
  };
}

/** The picture again from the form, as it stands now: the lines follow a drag even with the panel away. */
export function gridPictureFrom(fields: GridFields, args: Readonly<{ coin: string; practice: boolean; recipe: GridFollowRecipe }>): DraftPicture | null {
  const { recipe } = args;
  const { plan, preview } = gridOf(fields, { side: recipe.side, price: recipe.price, szDecimals: recipe.szDecimals, maxLeverage: recipe.maxLeverage, makerRate: recipe.makerRate });
  return plan ? gridPicture(plan, preview, args) : null;
}
