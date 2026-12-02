/**
 * What the Predictions grid lists, as rules the tests read:
 *
 * - **The shelves** (`onShelf`) — with the second shelf off (`shelf.ts`), Hyperliquid's own events only: an AGG event
 *   (`agg` set) is never a card, a search result or a related event. On, both, as before.
 * - **One card an event** (`oneEach`) — an event is listed once: the same id once, and the same question — two
 *   deployers listing «NBA Champion 2027», AGG and Hyperliquid each carrying a match — once, the one with the larger
 *   day's volume kept; a tie keeps Hyperliquid's own, then the one listed first. The question is its title with case,
 *   punctuation, spacing and a trailing «?» set aside: «Lakers vs. Celtics» and «lakers vs celtics» are one.
 *
 * Pure, type imports only: `node --test` imports this module directly.
 */

import type { PredictionEvent } from '../predictions/hip4.ts';

type Listed = Pick<PredictionEvent, 'id' | 'title' | 'volume' | 'agg'>;

/** The events of the shelves this deployment lists: Hyperliquid's alone while the second shelf is off. */
export function onShelf<E extends Pick<PredictionEvent, 'agg'>>(events: readonly E[], shelf2: boolean): readonly E[] {
  if (shelf2) return events;
  return events.some((e) => e.agg) ? events.filter((e) => !e.agg) : events;
}

/** A question as one key: its words in small letters, without punctuation, runs of spaces, or the closing «?». */
export function questionKey(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Of two listings of one question, the one to keep: the busier, then Hyperliquid's own, then the first. */
const better = (a: Listed, b: Listed): boolean => {
  const va = a.volume ?? -1;
  const vb = b.volume ?? -1;
  if (va !== vb) return va > vb;
  return !a.agg && Boolean(b.agg);
};

/** Each event once — by id, then by question — in the order given, the kept listing standing where the first stood. */
export function oneEach<E extends Listed>(events: readonly E[]): readonly E[] {
  const byKey = new Map<string, number>();
  const out: E[] = [];
  const ids = new Set<string>();
  for (const e of events) {
    if (ids.has(e.id)) continue;
    ids.add(e.id);
    const key = questionKey(e.title);
    const at = key ? byKey.get(key) : undefined;
    if (at === undefined) {
      if (key) byKey.set(key, out.length);
      out.push(e);
    } else if (better(e, out[at]!)) out[at] = e;
  }
  return out.length === events.length ? events : out;
}
