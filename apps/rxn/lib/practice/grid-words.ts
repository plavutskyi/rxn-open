/**
 * What a grid that leads its range says: one sentence for each move of its range, on its panel and — in
 * practice — as the page's line, from the grid's own dictionary (`i18n/messages/<lang>/grid.ts`). The page's language
 * once the grid's panel has drawn (`speakGrid`, `components/grid/GridPanel.tsx`), English before that and in the tests.
 * One way to say a move, so the panel and the line never differ.
 *
 * Pure but for the language it was handed. Relative imports only: `node --test` imports this module directly.
 */

import type { FollowMove } from '../../engine/grid-range.ts';
import grid from '../../i18n/messages/en/grid.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import { figure } from '../bar/display.ts';

export type GridT = T<'grid'>;

const ENGLISH: GridT = translator('en', { grid } as unknown as Messages, 'grid');
let spoken: GridT = ENGLISH;
/** The page's language the words were handed for (`<html lang>` then); null — English, never handed. */
let spokenFor: string | null = null;
let clock: (at: number) => string = (at) => new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

const pageLang = (): string | null => (typeof document === 'undefined' ? null : document.documentElement.lang || null);

/** The page's language — its words and its clock — for every line the grid says from now on (one page, one language). */
export function speakGrid(t: GridT, intl?: string): void {
  spoken = t;
  spokenFor = pageLang();
  if (intl) clock = (at) => new Date(at).toLocaleTimeString(intl, { hour: '2-digit', minute: '2-digit' });
}

/**
 * Whether the grid's words are the page's now: handed by its panel on this page, or English on an English page. Not yet
 * (the grid's panel has not drawn on a page in another language) — a line of the grid's own is not said: its panel says
 * it when opened, never English on a Ukrainian page.
 */
export function gridSpeaks(): boolean {
  const lang = pageLang();
  if (lang === null) return true;
  return spokenFor !== null ? spokenFor === lang : lang === 'en' || lang.startsWith('en-');
}

/** The grid's words in the page's language. */
export const gridSay: GridT = (key, values) => spoken(key, values);

/** A moment of today as the page's clock writes it: «14:05». */
export const gridClock = (at: number): string => clock(at);

/** Dollars as the grid's panel writes them: «$30.00». */
export function gridDollars(value: number): string {
  const cents = Math.round(Math.max(0, value) * 100);
  return figure(`$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
}

/**
 * A move in one sentence: which way the price left and the new range — or, at the stop, that the stop closed the
 * position first and what the new range risks of the loss left (with fewer orders, when it was cut to fit). `px` — a
 * price as the market writes it.
 */
export function gridMoveWords(move: FollowMove, px: (value: number) => string, t: GridT = gridSay, time: (at: number) => string = gridClock): string {
  return t('moved', {
    stopped: move.stopped ? 'yes' : 'no',
    cut: move.share < 1 - 1e-9 ? 'yes' : 'no',
    way: move.way,
    time: time(move.at),
    lower: px(move.to.lower),
    upper: px(move.to.upper),
    left: gridDollars(move.lossLeft),
    n: move.orders,
    of: move.of,
  });
}
