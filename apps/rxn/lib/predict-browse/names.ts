/**
 * The Predictions cards' own readings of an event, as rules the tests read:
 *
 * - **A generic name** (`readName`) — the words venues write in English for an outcome or a side that is no one's name:
 *   «Draw», «Tie», «Other», «Yes», «No», «Over», «Under», «Up», «Down», and a price bucket's ends «Below $60,000»,
 *   «Above $120,000», and «None of these» (a venue's «None», as the AGG feed names it). Read as a word, or a bound and
 *   its price, so the page says it in its own language; any other name — a team, a person, «$60,000 – $70,000» — is a
 *   name, kept as the venue gives it.
 * - **View only** (`viewOnly`) — an AGG event RXN can buy on none of its venues: the one rule the ticket reads too,
 *   `agg-custody.ts` `canBuyOn` — every venue needs the person's own key there (Kalshi, Novig, ProphetX), or is not
 *   open on this deployment (`buyVenues` of the status, when it names them). Its card shows the chance and no button to
 *   buy, and its event page no ticket to buy.
 * - **The venues in order** (`venuesInOrder`) — those RXN can buy on first, Hyperliquid among AGG's after them, the
 *   keyed ones last: a card's mark names a venue where the buy goes.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { canBuyOn, KEYED_VENUES } from '../predictions/agg-custody.ts';

export const NAME_WORDS = ['draw', 'tie', 'other', 'none', 'yes', 'no', 'over', 'under', 'up', 'down'] as const;
export type NameWord = (typeof NAME_WORDS)[number];

export type NameReading = Readonly<{ word: NameWord }> | Readonly<{ bound: 'above' | 'below'; price: string }> | null;

const BOUND = /^\s*(Below|Above)\s+(\$\s?\d[\d,.]*\s*[KMB]?)\s*$/i;

/** A generic outcome or side name, read; null for a name that is someone's or something's own. */
export function readName(label: string): NameReading {
  const word = label.trim().toLowerCase();
  if (word === 'none of these') return { word: 'none' };
  if ((NAME_WORDS as readonly string[]).includes(word)) return { word: word as NameWord };
  const bound = BOUND.exec(label);
  if (bound) return { bound: bound[1]!.toLowerCase() === 'above' ? 'above' : 'below', price: bound[2]!.replace(/\s+/g, '') };
  return null;
}

/**
 * Whether RXN can buy none of an AGG event's venues — `canBuyOn`'s answer, the ticket's own: `open`, the venues a buy
 * fills on here when the status names them (`buyVenuesOf`); without them, every venue but the keyed ones.
 */
export const viewOnly = (venues: readonly string[] | null | undefined, open: readonly string[] | null = null): boolean => (venues?.length ?? 0) > 0 && !canBuyOn(venues!, open);

const KEYED: readonly string[] = KEYED_VENUES;

/** An AGG event's venues, those RXN buys on first, Hyperliquid after them, the keyed ones last; else as AGG lists them. */
export function venuesInOrder(venues: readonly string[]): readonly string[] {
  const rank = (v: string) => (KEYED.includes(v) ? 2 : v === 'hyperliquid' ? 1 : 0);
  return [...venues].map((v, i) => ({ v, i })).sort((a, b) => rank(a.v) - rank(b.v) || a.i - b.i).map((x) => x.v);
}
