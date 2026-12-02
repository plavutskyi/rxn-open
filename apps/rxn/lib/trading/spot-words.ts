/**
 * What the page says after a spot order — a few plain words in the page's language (`i18n/messages/<lang>/
 * spotTicket.ts`), said through `saySpot`: the page's own once the spot ticket has drawn (`speakSpot`), English before
 * that and in the tests. What the spot words do not cover — the account's day limit, a key refused — is the terminal's
 * own line (`words.ts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { LegOutcome } from '../../engine/intent.ts';
import spotTicket from '../../i18n/messages/en/spotTicket.ts';
import type { Messages } from '../../i18n/messages/index.ts';
import { translator, type T } from '../../i18n/t.ts';
import type { ToolOutcome } from './tools/types.ts';
import { outcomeWords, problemWords } from './words.ts';

export type SpotT = T<'spotTicket'>;
export type SpotKey = Parameters<SpotT>[0];

const ENGLISH: SpotT = translator('en', { spotTicket } as unknown as Messages, 'spotTicket');
let spoken: SpotT = ENGLISH;

/** The page's language for every line the spot ticket says from now on. */
export function speakSpot(t: SpotT): void {
  spoken = t;
}

export const saySpot: SpotT = (key, values) => spoken(key, values);

/** The pair's names, as the words say them. */
export type SpotNames = Readonly<{ base: string; quote: string; pair: string }>;

/** Why a spot order cannot go: the spot ticket's own words, or the terminal's for what it does not cover. */
export function spotProblemWords(code: string, names: SpotNames, t: SpotT = saySpot): string {
  return Object.hasOwn(spotTicket.problem, code) ? t(`problem.${code}` as SpotKey, names) : problemWords(code);
}

/** A spot order's end in a line: what filled and at what price, or why nothing did. `price` writes a price as the pair does. */
export function spotTradeWords(outcome: ToolOutcome & Readonly<{ quote?: Readonly<{ price: string | null }> | null }>, side: 'buy' | 'sell', names: SpotNames, price: (value: number) => string = String, t: SpotT = saySpot): string {
  if (outcome.state === 'refused') return spotProblemWords(outcome.problems[0] ?? '', names, t);
  if (outcome.state === 'unknown' || (outcome.state === 'sent' && !outcome.ok)) return t('done.silent');
  if (outcome.state === 'expired') return t('done.expired');
  const first = outcome.legs[0];
  if (!outcome.ok) {
    const error = outcome.legs.find((leg): leg is Extract<LegOutcome, { kind: 'error' }> => leg.kind === 'error');
    const detail = error?.detail ?? outcome.detail ?? '';
    if (/could not immediately match/i.test(detail)) return t('done.unmatched');
    if (/insufficient spot balance/i.test(detail)) return spotProblemWords(side === 'buy' ? 'NOT_ENOUGH' : 'NOT_ENOUGH_TOKEN', names, t);
    if (/minimum value/i.test(detail)) return spotProblemWords('BELOW_MINIMUM', names, t);
    return outcomeWords(outcome, 'order', names.pair);
  }
  if (first?.kind === 'filled') {
    /* A fill read back by its id after a lost answer carries no average price: the size alone, never «at NaN». */
    if (!(Number.isFinite(first.averagePrice) && first.averagePrice > 0)) return t(side === 'buy' ? 'done.boughtSize' : 'done.soldSize', { ...names, size: String(first.size) });
    return t(side === 'buy' ? 'done.bought' : 'done.sold', { ...names, size: String(first.size), price: price(first.averagePrice) });
  }
  if (first?.kind === 'resting') return t('done.resting', { price: outcome.quote?.price ? price(Number(outcome.quote.price)) : '—' });
  return outcomeWords(outcome, 'order', names.pair);
}
