import type { SentenceGridRules } from '../../engine/sentence.ts';
import { defaultRange, GRID_LINES_DEFAULT, GRID_LINES_MAX, GRID_LINES_MIN, GRID_PER_ORDER_DEFAULT, gridPaysFees, gridPlan, gridPreview } from '../trading/algo/grid.ts';

/**
 * The grid as «one sentence → a bot» hands it to the engine: the grid's own arithmetic and its template's values
 * (`lib/trading/algo/grid.ts`) — its plan or why there is none, a grid whose pair pays less than its fees refused before it
 * starts, the range around the price when the person names none, its lines. Its leverage is the person's, up to the
 * market's own (the engine holds it there, `leverageOf`). The engine imports nothing of the app, so this is given to it (`engine/sentence.ts`, `SentenceGridRules`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
export const SENTENCE_GRID: SentenceGridRules = {
  lines: { min: GRID_LINES_MIN, max: GRID_LINES_MAX, default: GRID_LINES_DEFAULT },
  perOrderUsd: GRID_PER_ORDER_DEFAULT,
  range: defaultRange,
  plan(input, price, rates) {
    const { plan, problem } = gridPlan(input, price);
    if (!plan) return { plan: null, problem };
    return gridPaysFees(gridPreview(plan, rates)) ? { plan, problem: null } : { plan: null, problem: 'FEES' };
  },
};
