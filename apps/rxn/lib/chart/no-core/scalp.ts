/**
 * The site's stand-in for the core chart's scalper's desk (`@ryntra/core/chart/scalp`) in a build without the chart
 * core (see `chart.ts` here): no book, no tape, no keys of its own. The keys' list is empty, so the site's dialog of
 * keys lists none of the desk's; the desk's own blocks are empty.
 */

import type { ReactNode } from 'react';

/** The desk's keys: none in this build. */
export const SCALP_KEYS: readonly Readonly<{ action: string; code: string; label: string }>[] = Object.freeze([]);

/** The table a page's language is written into (`lib/chart/words/`): empty, and nothing here reads it. */
export const SCALP_WORDS = { en: {}, uk: {} };

/** The keys' words: none to say. */
export const scalpWords = (_lang?: string) => Object.freeze({ keys: Object.freeze({ actions: Object.freeze({}) as Readonly<Record<string, string>> }) });

/** The book's age, as the keys read it: never measured. */
export const useBookAge = (): null => null;

/** The keys around the desk: the desk alone. */
export const ScalpKeys = (props: { children?: ReactNode }): ReactNode => props.children ?? null;

/** The book and the tape: nothing drawn. */
export const ScalpBook = (_props: unknown): null => null;
export const ScalpTape = (_props: unknown): null => null;

/** The trades the desk counts in bars: none kept. */
export class TradeFlow {}

/** A source with bars of trades: the source as it is. */
export const withTradeBars = <T>(source: T, _options?: unknown): T => source;

/** The book summed onto a step: no book in this build. */
export const stepBook = (..._args: unknown[]): null => null;

/** The rows of a stepped book: none. */
export const bookRows = (_input: unknown) => ({ step: '', rows: [] as const, bestBid: null, bestAsk: null, mid: null, spread: null, spreadPercent: null, tradedMax: { n: BigInt(0), s: 0 } });
