/**
 * The chart core's own words in every language of rxn.gg. The core (`@ryntra/core`, a closed package) writes its chart —
 * the toolbar, the states, the OHLCV line, the intervals, the indicators, the drawing tools, the trading layer, the
 * perpetual panels, the scalper's book and tape, practice and replay — in Ukrainian and English alone, and in English
 * for every other language. A pack is all of those words in one more language (`./<locale>.ts`), shaped as the core's
 * English, function for function.
 *
 * The page's language is the document's (each language has its own root, so changing it loads a new page): once its
 * pack is in the browser, `teach` writes it over the core's English tables, which the core reads for every language
 * but Ukrainian. The chart is then handed `en` as before (`components/chart/lang.ts`) and speaks the page's language,
 * while its figures keep the format they had: `80,260.0`, which the core keys on the same `en`. Only the browser is
 * taught: the server draws no chart, and the core's tables there are shared by every page it writes.
 *
 * Pure: read by the browser and the tests (relative imports only).
 */
import type { ChartWords, DrawingWords, IndicatorWords, PerpWords, TradingWords } from '@ryntra/core/chart';
import type { ScalpWords } from '@ryntra/core/chart/scalp';
import type { PracticeWords, ReplayWords } from '@ryntra/core/chart/replay';
import type { Locale } from '../../../i18n/config.ts';

/** Every word the chart core prints on rxn.gg, in one language. */
export type ChartPack = Readonly<{
  /** The chart's frame: toolbar, states, OHLCV, intervals, keys (`chartWords`). */
  chart: ChartWords;
  /** Orders, positions and the price ladder on the chart (`tradingWords`). */
  trading: TradingWords;
  /** The scalper's book, tape, clusters and keys (`scalpWords`). */
  scalp: ScalpWords;
  /** The drawing tools (`drawingWords`). */
  drawings: DrawingWords;
  /** The indicators' menu, names and parameters (`indicatorWords`). */
  indicators: IndicatorWords;
  /** Replay of a past day (`replayWords`). */
  replay: ReplayWords;
  /** Practice's bar, tickets and notes (`practiceWords`). */
  practice: PracticeWords;
  /** Funding, open interest and the price bases (`perpWords`). */
  perps: PerpWords;
}>;

export type ChartPart = keyof ChartPack;

export const CHART_PARTS = ['chart', 'trading', 'scalp', 'drawings', 'indicators', 'replay', 'practice', 'perps'] as const satisfies readonly ChartPart[];

/** The languages the core speaks itself: no pack. */
export const CORE_LANGS = ['en', 'uk'] as const satisfies readonly Locale[];

/** The languages a pack teaches the chart. */
export type PackLocale = Exclude<Locale, (typeof CORE_LANGS)[number]>;

export const PACK_LOCALES = ['es', 'tr', 'ru', 'zh', 'ko', 'pt', 'vi', 'ja', 'id', 'fr'] as const satisfies readonly PackLocale[];

/** The core's English table for each part: the objects the core reads its words from for every language but Ukrainian. */
export type ChartTables = { readonly [P in ChartPart]: object };

/**
 * Writes a pack over the core's English tables, part by part and key by key: every reader of those tables — the core's
 * components and RXN's own (`chartWords('en')` beside the chart, practice's notes) — reads the pack's words from then on.
 */
export function teach(tables: ChartTables, pack: ChartPack): void {
  for (const part of CHART_PARTS) Object.assign(tables[part], pack[part]);
}

/**
 * RXN's note on an order placed outside RXN, over the core's own in both its languages: the core's names
 * another product. A pack carries its language's note in `trading.foreign`.
 */
export function teachForeign(trading: Readonly<Record<'en' | 'uk', object>>, words: Readonly<Record<'en' | 'uk', string>>): void {
  Object.assign(trading.en, { foreign: words.en });
  Object.assign(trading.uk, { foreign: words.uk });
}
