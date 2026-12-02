/**
 * The new grid on one screen: what the person sets — the side, a ready grid or a range of their own, the
 * lines and their spacing, the money in it and the leverage, the stop — and what it comes to: the grid's own plan and
 * preview (`lib/trading/algo/grid.ts`), the dollars an order the investment is (`engine/bot-board.ts` `gridOrderUsd`),
 * the ready grids read from the price's history, profit per grid after fees, a thin grid and the least investment
 * (`engine/grid-presets.ts`), and how a grid did over a period of history: the engine's test (`engine/backtest.ts`)
 * playing the grid's own arithmetic (`grid-sim.ts`, or `grid-follow-sim.ts` when its range moves with the price) —
 * and, until the person picks a side, each ready grid's side: the one that did better against its worst drop.
 * Long and Short only: the grid's runners hold one side.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { backtest, FRAME_MS, type Bar, type FundingRow } from '../../engine/backtest.ts';
import { gridOrderUsd, testShares } from '../../engine/bot-board.ts';
import { GRID_PRESET_IDS, gridMinInvestment, gridStepRange, gridTestScore, gridThin, type GridPreset, type GridPresetId } from '../../engine/grid-presets.ts';
import { followTerms } from '../../engine/grid-range.ts';
import { wirePrice } from '../../engine/market.ts';
import { defaultRange, gridLines, gridLossLimit, gridPaysFees, gridPlan, gridPreview, type GridPlan, type GridPreview, type GridProblem, type GridSpacing } from '../trading/algo/grid.ts';
import { gridFollowSimBot } from '../trading/algo/grid-follow-sim.ts';
import { gridSimBot } from '../trading/algo/grid-sim.ts';

export type NewGridSide = 'long' | 'short';

export type NewGridFields = Readonly<{
  side: NewGridSide;
  /** A ready grid lays the range and the lines out itself; null — the typed ones stand. */
  preset: GridPresetId | null;
  lower: string;
  upper: string;
  lines: number;
  spacing: GridSpacing;
  /** The margin it may put up, dollars as typed. */
  investment: string;
  leverage: number;
  /** The range moves with the price; off, the grid stops a step past either end. */
  follow: boolean;
  /** A stop of the person's own, dollars; off, the grid's default loss limit stands. */
  stopLoss: boolean;
  maxLoss: string;
}>;

/** A ready grid a month long until the person picks another: the middle of the three. */
export const NEW_GRID: NewGridFields = { side: 'long', preset: 'month', lower: '', upper: '', lines: 20, spacing: 'arithmetic', investment: '', leverage: 3, follow: true, stopLoss: false, maxLoss: '' };

/** The leverages offered in one tap; the market's own maximum cuts the list. */
export const NEW_GRID_LEVERAGES = [1, 2, 3, 5, 10] as const;

/** What a grid's figures and its test are counted on while no investment is typed, or one under its minimum: shares hold. */
export const NOMINAL_USD = 1_000;

/** The period a range of the person's own is tested over. */
export const CUSTOM_DAYS = 30;

const DAY = 86_400_000;

export type NewGridTerms = Readonly<{
  price: number | null;
  szDecimals: number;
  maxLeverage: number;
  /** One side's fee on a grid's order, as a fraction. */
  makerRate: number;
  /** The ready grids read from history (`gridPresets`); null while the history is being read. */
  presets: Readonly<Record<GridPresetId, GridPreset | null>> | null;
}>;

export type NewGridProblem = GridProblem | 'FEES' | 'LOSS' | 'HISTORY';

export type NewGrid = Readonly<{
  lower: number | null;
  upper: number | null;
  lines: number;
  /** The lines as the grid would lay them, whatever else is missing: what the chart draws. */
  prices: readonly number[];
  investment: number;
  perOrderUsd: number;
  leverage: number;
  plan: GridPlan | null;
  preview: GridPreview | null;
  /** What one closed pair makes after both fees, as a share of its buy: the lowest and the highest step, from the lines alone. */
  stepRange: Readonly<{ min: number; max: number }> | null;
  /** Its thinnest step keeps less than twice its fees. */
  thin: boolean;
  /** The least investment whose every order is $10, at this leverage and side. */
  minimum: number | null;
  /** The loss it stops at: the person's own, or the grid's default. */
  maxLoss: number | null;
  problem: NewGridProblem | null;
}>;

/** A typed number, or null while it is not one. */
export function typed(value: string): number | null {
  const n = Number(value.replace(/[\s,]/g, ''));
  return value.trim() !== '' && Number.isFinite(n) ? n : null;
}

/**
 * The person's own stop as the 24/7 panel counts with it: `none` — the switch is off, the server lays its own
 * limit over the worst case; `own` — the stop as typed, to the cent, under a dollar too, so the panel counts with the
 * person's stop and never as if there were none (the start waits on the screen's own `LOSS`); `untyped` — the switch is
 * on with no number in it: no limit is counted until one is typed.
 */
export type OwnStop = Readonly<{ stop: 'none' } | { stop: 'own'; usd: number } | { stop: 'untyped' }>;

export function ownStopOf(fields: Pick<NewGridFields, 'stopLoss' | 'maxLoss'>): OwnStop {
  if (!fields.stopLoss) return { stop: 'none' };
  const usd = typed(fields.maxLoss);
  return usd === null || !(usd > 0) ? { stop: 'untyped' } : { stop: 'own', usd: Math.round(usd * 100) / 100 };
}

/** The leverages offered on a market: the list up to its maximum, the maximum itself when the list stops short of it. */
export function leveragesOn(maxLeverage: number): readonly number[] {
  const max = Math.max(1, Math.floor(maxLeverage));
  const list = NEW_GRID_LEVERAGES.filter((x) => x <= max);
  return list.length > 0 ? list : [max];
}

/**
 * A ready grid's range on the market's tick, and its lines. Null while the history is read; a period the history does
 * not cover (a young market, or no history) — around the price by 2 %, as the terminal's grid starts.
 */
export function presetRange(terms: NewGridTerms, id: GridPresetId): Readonly<{ lower: number; upper: number; lines: number }> | null {
  if (!terms.price || terms.presets === null) return null;
  const preset = terms.presets[id];
  if (!preset) return { ...defaultRange(terms.price, terms.szDecimals), lines: NEW_GRID.lines };
  return { lower: Number(wirePrice(preset.lower, terms.szDecimals)), upper: Number(wirePrice(preset.upper, terms.szDecimals)), lines: preset.lines };
}

/** The grid of the screen: its range, lines, dollars an order, plan and preview, its figures before the start — or why not. */
export function newGridOf(fields: NewGridFields, terms: NewGridTerms): NewGrid {
  const ready = fields.preset ? presetRange(terms, fields.preset) : null;
  const spacing: GridSpacing = fields.preset ? 'arithmetic' : fields.spacing;
  const lower = fields.preset ? (ready?.lower ?? null) : typed(fields.lower);
  const upper = fields.preset ? (ready?.upper ?? null) : typed(fields.upper);
  const lines = ready?.lines ?? fields.lines;
  const leverage = Math.max(1, Math.min(Math.floor(fields.leverage), Math.max(1, Math.floor(terms.maxLeverage))));
  const investment = Math.max(0, typed(fields.investment) ?? 0);
  const prices = lower !== null && upper !== null && lower > 0 && upper > lower && Number.isInteger(lines) && lines >= 2 && lines <= 200 ? (gridLines(lower, upper, lines, spacing, terms.szDecimals) ?? []) : [];
  const base = {
    lower,
    upper,
    lines,
    prices,
    investment,
    perOrderUsd: 0,
    leverage,
    plan: null,
    preview: null,
    stepRange: gridStepRange(prices, terms.makerRate),
    thin: gridThin(prices, terms.makerRate),
    minimum: gridMinInvestment({ side: fields.side, lines: prices, leverage, szDecimals: terms.szDecimals }),
    maxLoss: null,
  };
  if (fields.preset && !terms.price) return { ...base, problem: 'NO_PRICE' };
  if (fields.preset && terms.presets === null) return { ...base, problem: 'HISTORY' };
  if (lower === null || upper === null || !(lower > 0) || !(upper > lower)) return { ...base, problem: 'RANGE' };
  if (prices.length === 0) return { ...base, problem: lines >= 3 && lines <= 41 ? 'TOO_DENSE' : 'LINES' };
  const perOrderUsd = gridOrderUsd({ side: fields.side, lines: prices, investmentUsd: investment, leverage, szDecimals: terms.szDecimals });
  const { plan, problem } = gridPlan({ side: fields.side, lower, upper, lines, spacing, perOrderUsd: investment > 0 ? Math.max(perOrderUsd, 0.01) : 0, cap: null, szDecimals: terms.szDecimals }, terms.price);
  if (!plan) return { ...base, perOrderUsd, problem: problem ?? 'RANGE' };
  const preview = gridPreview(plan, { makerRate: terms.makerRate, leverage, maxLeverage: terms.maxLeverage, price: terms.price });
  /* The person's own loss limit by the grid's one rule (`gridLossLimit`): to the cent, a dollar at least —
     under it, or none typed, the grid is refused; never raised or rounded behind their back. */
  const own = fields.stopLoss ? gridLossLimit(typed(fields.maxLoss)) : null;
  const maxLoss = fields.stopLoss ? own : preview.maxLoss;
  const out = { ...base, perOrderUsd, plan, preview, maxLoss };
  if (!gridPaysFees(preview)) return { ...out, problem: 'FEES' };
  if (fields.stopLoss && own === null) return { ...out, problem: 'LOSS' };
  return { ...out, problem: null };
}

/** The problems that only the amount causes: the grid is whole but for its money. */
const AMOUNT: readonly NewGridProblem[] = ['NO_AMOUNT', 'BELOW_MINIMUM', 'CAP'];

/**
 * The grid as its figures are counted before the money is in it: as typed — or, while no amount is typed or one under
 * its minimum, on `NOMINAL_USD` (or the minimum, when that is more). Where a position is liquidated and what a test makes
 * as a share do not hang on the amount; the dollars an order and in positions do, and the screen says those only of a
 * typed amount.
 */
export function probeOf(fields: NewGridFields, terms: NewGridTerms, grid: NewGrid = newGridOf(fields, terms)): NewGrid {
  if (!grid.problem || !AMOUNT.includes(grid.problem)) return grid;
  const amount = Math.max(NOMINAL_USD, Math.ceil(grid.minimum ?? 0));
  return newGridOf({ ...fields, investment: String(amount) }, terms);
}

/** A market's past: hourly candles and funding, oldest first. */
export type GridHistory = Readonly<{ bars: readonly Bar[]; funding: readonly FundingRow[] }>;

/** How the grid would run: its range moving with the price or not, its spacing, the fees and the market's maximum leverage. */
export type GridRun = Readonly<{ follows: boolean; spacing: GridSpacing; makerRate: number; takerRate: number; maxLeverage: number }>;

/** What a grid did over a period of history: its result and deepest fall as shares of its investment, the pairs it closed. */
export type GridTested = Readonly<{ days: number; result: number; drop: number; pairs: number; ended: string | null }>;

/**
 * A grid played over history from `from` to the last candle, as it would run: its range moving with the price when that
 * is on — with its loss limit, as the engine's range counts it — else stopping past either end; every fee, the funding.
 * Null without a plan or with less than a day of candles.
 */
export function gridTestOf(grid: NewGrid, run: GridRun, history: GridHistory, from: number): GridTested | null {
  const { plan } = grid;
  if (!plan || grid.maxLoss === null || !(grid.investment > 0)) return null;
  const bars = history.bars.filter((b) => b.t >= from);
  if (bars.length < 24) return null;
  try {
    const bot =
      run.follows && grid.perOrderUsd > 0
        ? gridFollowSimBot({ plan, terms: followTerms(plan, { spacing: run.spacing, perOrderUsd: grid.perOrderUsd, maxLoss: grid.maxLoss, rates: { maker: run.makerRate, taker: run.takerRate }, leverage: grid.leverage, maxLeverage: run.maxLeverage }) })
        : gridSimBot(plan);
    const report = backtest({ bars, funding: history.funding, bot, step: FRAME_MS['1h'], from });
    const shares = testShares(report, grid.investment);
    const to = bars[bars.length - 1]!.t + FRAME_MS['1h'];
    return { days: Math.round((to - from) / DAY), result: shares.result, drop: shares.drop, pairs: bot.state().pairs, ended: report.ended };
  } catch {
    return null;
  }
}

export type PresetCard = Readonly<{ preset: GridPreset; side: NewGridSide; grid: NewGrid; test: GridTested | null }>;

/**
 * The three ready grids as cards: each one's range and lines as the screen would lay them for this leverage and money,
 * and how it did over its own period. `sides` — the person's side, or `auto`: each card then plays both and takes the
 * side that did better against its worst drop (`gridTestScore`); a loss on both sides stays a loss. A period the history
 * does not cover has no card.
 */
export function presetCards(fields: NewGridFields, terms: NewGridTerms, history: GridHistory | null, run: Omit<GridRun, 'spacing'>, sides: NewGridSide | 'auto' = fields.side): Readonly<Record<GridPresetId, PresetCard | null>> {
  const out: Record<GridPresetId, PresetCard | null> = { week: null, month: null, quarter: null };
  for (const id of GRID_PRESET_IDS) out[id] = presetCard(id, fields, terms, history, run, sides);
  return out;
}

/**
 * One ready grid as its card (`presetCards`): its range and lines for this leverage and money, and how it did over its own
 * period — on the person's side, or with `auto` on the side that did better against its worst drop. Null where the
 * history does not cover its period. The bots page shows it on the popular coins, the new grid on its market.
 */
export function presetCard(id: GridPresetId, fields: NewGridFields, terms: NewGridTerms, history: GridHistory | null, run: Omit<GridRun, 'spacing'>, sides: NewGridSide | 'auto' = fields.side): PresetCard | null {
  const preset = terms.presets?.[id];
  if (!preset) return null;
  const on = (side: NewGridSide): PresetCard => {
    const grid = probeOf({ ...fields, side, preset: id, spacing: 'arithmetic' }, terms);
    return { preset, side, grid, test: history ? gridTestOf(grid, { ...run, spacing: 'arithmetic' }, history, preset.from) : null };
  };
  if (sides !== 'auto') return on(sides);
  if (!history) return on(fields.side);
  const long = on('long');
  const short = on('short');
  return long.test && short.test ? (gridTestScore(long.test) >= gridTestScore(short.test) ? long : short) : long.test ? long : short.test ? short : on(fields.side);
}

/** The ready grid that did best against its worst drop (`gridTestScore`), of the cards tested; null while none is. */
export function bestPreset(cards: Readonly<Record<GridPresetId, PresetCard | null>>): GridPresetId | null {
  let best: GridPresetId | null = null;
  let score = Number.NEGATIVE_INFINITY;
  for (const id of GRID_PRESET_IDS) {
    const test = cards[id]?.test;
    if (!test) continue;
    const s = gridTestScore(test);
    if (s > score) {
      best = id;
      score = s;
    }
  }
  return best;
}

/** The test of a range of the person's own: the last `CUSTOM_DAYS` of history. */
export function customTest(grid: NewGrid, run: GridRun, history: GridHistory): GridTested | null {
  const last = history.bars[history.bars.length - 1];
  if (!last) return null;
  return gridTestOf(grid, run, history, last.t + FRAME_MS['1h'] - CUSTOM_DAYS * DAY);
}

/** Candles put together `n` at a time — the chart's longer candles from hourly ones, oldest first. */
export function barsEvery(bars: readonly Bar[], n: number): Bar[] {
  const out: Bar[] = [];
  const step = Math.max(1, Math.floor(n));
  for (let at = 0; at < bars.length; at += step) {
    const part = bars.slice(at, at + step);
    out.push({ t: part[0]!.t, o: part[0]!.o, h: Math.max(...part.map((b) => b.h)), l: Math.min(...part.map((b) => b.l)), c: part[part.length - 1]!.c });
  }
  return out;
}
