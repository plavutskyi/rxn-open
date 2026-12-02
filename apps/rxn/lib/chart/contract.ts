import type { RyntraChartProps } from '@ryntra/core/chart';

/**
 * The chart contract (`ryntra.chart/2.6`) as RXN reads it — every type taken from the core chart's own props, so RXN
 * reaches the core through `@ryntra/core/chart` alone (the guard lets nothing else of the core in). Types only.
 */

export type ChartSource = RyntraChartProps['source'];
export type Instrument = Awaited<ReturnType<ChartSource['instrument']>>;
export type HistoryRequest = Parameters<ChartSource['history']>[0];
export type HistoryPage = Awaited<ReturnType<ChartSource['history']>>;
export type LiveRequest = Parameters<ChartSource['subscribe']>[0];
export type LiveEvent = Parameters<Parameters<ChartSource['subscribe']>[1]>[0];
export type Bar = HistoryPage['bars'][number];
export type DataStatus = HistoryPage['status'];
export type DataGap = HistoryPage['gaps'][number];
export type Resolution = HistoryRequest['resolution'];
export type TimeResolution = Extract<Resolution, { kind: 'time' }>;
/** A bar of a count of trades (2.6, the scalper's desk builds them from trades). */
export type TickResolution = Extract<Resolution, { kind: 'tick' }>;
export type PriceBasis = HistoryRequest['basis'];
export type ChartMark = NonNullable<RyntraChartProps['marks']>['marks'][number];
export type ChartLevel = NonNullable<NonNullable<RyntraChartProps['marks']>['levels']>[number];
export type SeriesSpec = Awaited<ReturnType<ChartSource['series']>>[number];
export type SeriesPage = Awaited<ReturnType<ChartSource['seriesHistory']>>;
export type MarksPage = Awaited<ReturnType<ChartSource['marks']>>;
export type SeriesRequest = Parameters<ChartSource['seriesHistory']>[0];
export type SeriesPoint = Parameters<Parameters<NonNullable<ChartSource['subscribeSeries']>>[1]>[0];
export type PerpContext = NonNullable<Awaited<ReturnType<NonNullable<ChartSource['perp']>>>>;
export type TradingLayerState = NonNullable<RyntraChartProps['trading']>;
export type OrderLine = TradingLayerState['lines'][number];
export type PositionLines = NonNullable<TradingLayerState['position']>;
export type NewOrderTerms = NonNullable<TradingLayerState['new_orders']>;
export type ChartIntentDraft = Parameters<NonNullable<RyntraChartProps['onIntent']>>[0];
/** The book a ladder reads, with the steps the source gives it at and the venue's cut (contract 2.6). */
export type DomBook = NonNullable<Awaited<ReturnType<ChartSource['book']>>>;
export type BookLevel = DomBook['bids'][number];
/** The market's trades as they come (contract 2.6): what the desk's tape, clusters and bars of trades count. */
export type TradesUpdate = Parameters<Parameters<NonNullable<ChartSource['subscribeTrades']>>[1]>[0];
export type MarketTrade = TradesUpdate['trades'][number];

/**
 * The contract this source writes: 2.6 (core 0.14.0) — the perp context and the funding and open-interest series of
 * 2.4 are what the core's perps layers read; 2.5 adds the replay and practice, which RXN offers (`lib/practice/`);
 * 2.6 is the scalper's desk: the book's steps and the venue's cut (`DomBook.steps`, `max_levels`) and the trades as they
 * come (`subscribeTrades`).
 */
export const CHART_CONTRACT = 'ryntra.chart/2.6';
