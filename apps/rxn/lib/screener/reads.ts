import { HOUR_MS } from './history.ts';
import { candlesRead, sightOf, type Listings } from './listings.ts';

/**
 * Which of the venue's candles the screener reads next, and when a read may be asked again — the reader's choices,
 * apart from its clock and its network. Pure: tested by `reads.test.mjs`.
 */

/** One read: a market's 5-minute candles of the last hour (`hour`) or its daily candles of the last 90 days (`listed`). */
export type Read = Readonly<{ kind: 'hour' | 'listed'; coin: string }>;

export const readKey = (read: Read) => `${read.kind}:${read.coin}`;

/** The share of each dex's list, from its end, whose listing is read before the hour of the rest: the newest stand last. */
const NEWEST_SHARE = 0.25;
/** A read that failed is asked again after this long. */
export const FAILED_AGAIN_MS = 10 * 60_000;
/**
 * A read that left the hour unknown — no candles, or none an hour old (a market younger than an hour, a quiet one) — is
 * asked again after an hour: by then the page's own minutes hold it.
 */
export const EMPTY_AGAIN_MS = HOUR_MS;

export type ReadsInput = Readonly<{
  lists: Readonly<Record<string, readonly Readonly<{ coin: string }>[]>>;
  volume: (coin: string) => number;
  hasHour: (coin: string) => boolean;
  listings: Listings;
  /** When each read may be asked again. */
  again: ReadonlyMap<string, number>;
  now: number;
  /** The markets the screeners on screen show at their top, in order. */
  wanted: readonly string[];
  /** New is on screen: every listing comes first. */
  listingsFirst: boolean;
  /** Whether the price an hour ago is read at all; no list shows the move over the hour now. */
  hours?: boolean;
}>;

/** Every listed market's place from the end of its dex's list, as a share of the list: 0 — the last, the newest. */
function fromEnd(lists: ReadsInput['lists']): Map<string, number> {
  const out = new Map<string, number>();
  for (const list of Object.values(lists)) list.forEach(({ coin }, i) => out.set(coin, (list.length - 1 - i) / list.length));
  return out;
}

/**
 * The next read and what is left: the hour of markets on screen, the listing of the newest (a market seen to arrive,
 * then the last quarter of each list), the hour of the busiest, then every other listing. Only markets the venue
 * listed are read.
 */
export function nextRead(input: ReadsInput): Readonly<{ next: Read | null; left: Readonly<{ hour: number; listed: number }> }> {
  const { listings, again, now } = input;
  const place = fromEnd(input.lists);
  const free = (read: Read) => (again.get(readKey(read)) ?? 0) <= now;
  const needsHour = (coin: string) => input.hours !== false && !input.hasHour(coin) && free({ kind: 'hour', coin });
  const needsListing = (coin: string) => !candlesRead(listings, coin) && free({ kind: 'listed', coin });
  const arrived = (coin: string) => sightOf(listings, coin) !== null;
  const listed = [...place.keys()].filter(needsListing).sort((a, b) => Number(arrived(b)) - Number(arrived(a)) || place.get(a)! - place.get(b)!);
  const hours = [...place.keys()].filter(needsHour).sort((a, b) => input.volume(b) - input.volume(a));
  const left = { hour: hours.length, listed: listed.length };
  const read = (kind: Read['kind'], coin: string | undefined) => ({ next: coin ? { kind, coin } : null, left });

  if (input.listingsFirst && listed[0]) return read('listed', listed[0]);
  const onScreen = input.wanted.find((coin) => place.has(coin) && needsHour(coin));
  if (onScreen) return read('hour', onScreen);
  const newest = listed.find((coin) => arrived(coin) || place.get(coin)! < NEWEST_SHARE);
  if (newest) return read('listed', newest);
  if (hours[0]) return read('hour', hours[0]);
  return read('listed', listed[0]);
}

/**
 * When the same read may be asked again, from its answer; null — never in this visit (its answer is kept). A failure
 * waits a little; an answer that leaves the hour unknown, or holds no candles, waits an hour.
 */
export function againAfter(read: Read, answer: Readonly<{ ok: boolean; candles: number; hourKnown: boolean }>, now: number): number | null {
  if (!answer.ok) return now + FAILED_AGAIN_MS;
  if (answer.candles === 0) return now + EMPTY_AGAIN_MS;
  if (read.kind === 'hour' && !answer.hourKnown) return now + EMPTY_AGAIN_MS;
  return null;
}
