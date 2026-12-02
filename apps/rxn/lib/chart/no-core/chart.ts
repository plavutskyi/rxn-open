/**
 * The site's stand-in for the chart core's chart (`@ryntra/core/chart`) in a build without the core — an optional
 * dependency of the site, another product's closed package. rxn.gg is built with the core and never loads this; a tree
 * whose `npm ci` did not install the core builds with it in the core's place (`next.config.ts`, `NO_CORE`). It draws no
 * chart: where the chart stands, a quiet note says it is not in this build. The intervals keep the site's own keys
 * (`lib/chart/prefs.ts`: `1m`, `4h`, `1D`, `100T`), so the controls around the chart still read and keep them.
 *
 * Nothing here is the core's code: only the names the site imports from it, each doing as little as it can.
 */

import { createElement, type ReactNode } from 'react';
import type { Resolution } from '../contract.ts';

/** The words the site reads from the chart's own: none to say. */
const WORDS = Object.freeze({ states: { live: '', stale: '' }, stateHints: { live: '', stale: '' }, toolbar: '', timeframe: '' });
export const chartWords = (_lang?: string) => WORDS;

/**
 * The core's tables of words a page's language is written into (`lib/chart/words/`): empty, and open to that writing —
 * nothing here reads them.
 */
export const CHART_WORDS = { en: {}, uk: {} };
export const TRADING_WORDS = { en: { foreign: '' }, uk: { foreign: '' } };
export const DRAWING_WORDS = { en: {}, uk: {} };
export const INDICATOR_WORDS = { en: {}, uk: {} };
const PERP_WORDS = {};
export const perpWords = (_lang?: string) => PERP_WORDS;

const UNIT = { s: 'second', m: 'minute', h: 'hour', D: 'day', W: 'week', M: 'month' } as const;
const LETTER = Object.fromEntries(Object.entries(UNIT).map(([letter, unit]) => [unit, letter])) as Record<string, string>;
const NAME: Readonly<Record<string, string>> = { second: 'second', minute: 'minute', hour: 'hour', day: 'day', week: 'week', month: 'month' };

/** `5m` → five minutes; `100T` → a bar of a hundred trades; anything else — none. */
export function parseResolution(key: string): Resolution | null {
  const time = /^(\d+)([smhDWM])$/.exec(key);
  if (time) return { kind: 'time', unit: UNIT[time[2] as keyof typeof UNIT], span: Number(time[1]) } as Resolution;
  const tick = /^(\d+)T$/.exec(key);
  return tick ? ({ kind: 'tick', trades: Number(tick[1]) } as Resolution) : null;
}

/** The key of an interval, as `parseResolution` reads it. */
export function resolutionKey(r: Resolution): string {
  const any = r as { kind: string; unit?: string; span?: number; trades?: number };
  return any.kind === 'tick' ? `${any.trades}T` : `${any.span}${LETTER[any.unit ?? ''] ?? '?'}`;
}

/** An interval on its chip: its key. */
export const resolutionLabel = (r: Resolution, _words?: unknown): string => resolutionKey(r);

/** An interval in words, for a reader of the screen. */
export function resolutionName(r: Resolution, _words?: unknown): string {
  const any = r as { kind: string; unit?: string; span?: number; trades?: number };
  if (any.kind === 'tick') return `${any.trades} trades`;
  const unit = NAME[any.unit ?? ''] ?? 'interval';
  return `${any.span} ${unit}${any.span === 1 ? '' : 's'}`;
}

/** The chart: a note in its place. `onReady` is never called — there is no chart to hand over. */
export function RyntraChart(props: { className?: string; children?: ReactNode }) {
  return createElement('div', { className: props.className, role: 'note', 'data-no-chart-core': '' }, 'The chart is not in this build: it needs the chart core.');
}

/** The indicators' worker: nothing to count. */
export function startIndicatorWorker(_scope: unknown): void {}

/** No drawing engine to load ahead: nothing to wait for. */
export const loadChartEngine = (): Promise<void> => Promise.resolve();

/** Whether a book is newer than the one shown: every book, in a build with none. */
export const newerBook = (_shown: unknown, _next: unknown): boolean => true;

/** The person's drawings: none are kept in a build with no chart to draw them on. */
export const DRAWINGS_SCHEMA = 'ryntra.drawings/1';
export const drawingsKey = (instrument: string, _basis?: unknown): string => instrument;
export const localKeyOf = (_profile: string | null, key: string): string => `ryntra.chart.drawings/1:${key}`;
type NoDrawing = Readonly<{ id: string; tool: string; points: readonly Readonly<{ t: number; price: string }>[]; hidden?: boolean; createdAt?: number }>;
export const readDrawingsFile = (key: string, _text: string | null) => ({ schema: DRAWINGS_SCHEMA, key, drawings: [] as readonly NoDrawing[], removed: {}, imported: [] as readonly string[], foreign: [] as readonly unknown[] });
export const writeDrawingsFile = (file: unknown): string => JSON.stringify(file);
