/**
 * The market wire's line as this moment reads it: what the page shows of a market's answer of `/api/wire` —
 * the items still in their windows, the one fact that matters most now, and whether a part of it could not be read.
 * The page's own clock decides what is past: an answer read a while ago may have seen a report still to come.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { feedOf, lineOf, WIRE, type WireItem } from '../calendar/wire.ts';

/**
 * What the page reads of `/api/wire`: the market, when, its items as the wire holds them, the line's id, what was not
 * read, and which parts were asked of a source that can fail (`asked`; an answer without it is read as asked of none:
 * a hole in it is then a part, never the whole).
 */
export type WireAnswer = Readonly<{ coin: string; at: number; items: readonly WireItem[]; line: string | null; unread: readonly string[]; asked?: readonly string[] }>;

/**
 * An answer older than this is not shown: while the server is silent the line says it could not read, rather than keep
 * an hour-old «in 2 hours» that has since come and gone.
 */
export const WIRE_STALE_MS = 10 * 60_000;

/**
 * A market's answer as the page holds it: when it was last asked for, how that went, and the last answer that came.
 * `missed` — a read since that answer failed (kept while the next one is on its way): what is shown is not the last word
 * of every source, so the line carries the quiet mark until a read comes back.
 */
export type WireEntry = Readonly<{ at: number; status: 'loading' | 'ready' | 'failed'; answer: WireAnswer | null; missed?: boolean }>;

/** Whether the answer the page holds is older than its last read, which failed (or is being asked again after one did). */
export const missedOf = (entry: WireEntry | null): boolean => entry !== null && entry.answer !== null && (entry.status === 'failed' || entry.missed === true);

/** Whether an answer is too old to show (`WIRE_STALE_MS`): the server has not answered for a while. */
export const isStale = (answer: WireAnswer | null, now: number): boolean => answer !== null && now - answer.at > WIRE_STALE_MS;

/** A market's items as this moment reads them: those still in their windows, in the feed's order; none of a stale answer. */
export const itemsNow = (answer: WireAnswer | null, now: number): readonly WireItem[] => (answer && !isStale(answer, now) ? feedOf(answer.items, now) : []);

/**
 * How long ago a fact may have happened and still be the line's: past it, the line beside the chart no longer leads with
 * it — a day-old article is no news on a terminal — and says «nothing new» instead; the feed still holds it, a tap away.
 */
export const LINE_FRESH_MS = 6 * 3_600_000;

/** What is due is the line's while it is this near: the wire's own window (`WIRE.lineHours`). */
const LINE_AHEAD_MS = WIRE.lineHours * 3_600_000;

/** Whether an item may lead the line now: due within the wire's window, or happened within `LINE_FRESH_MS`. */
export const freshForLine = (item: WireItem, now: number): boolean => (item.at > now ? item.at - now <= LINE_AHEAD_MS : now - item.at <= LINE_FRESH_MS);

/** The line's item now: the wire's own rule (`lineOf`) on the fresh items as this moment reads them, or nothing. */
export const lineItemOf = (answer: WireAnswer | null, now: number): WireItem | null => lineOf(itemsNow(answer, now).filter((item) => freshForLine(item, now)), now);

/**
 * What the line offers when nothing is fresh: the soonest fact still ahead in the feed's window (a report within the
 * week, a release within two days, a market holiday within three) — said calmly, with its «in 4 days». None ahead — null,
 * and the line is the feed's door with its count instead.
 */
export const nextOf = (answer: WireAnswer | null, now: number): WireItem | null => itemsNow(answer, now).find((item) => item.at > now) ?? null;

/**
 * Whether no source of an answer was read this time: every part asked of a source that can fail is in `unread`. Then
 * the wire knows nothing of the market, and «nothing new» would be a guess.
 */
export const noneRead = (answer: WireAnswer): boolean => {
  const asked = answer.asked ?? [];
  return asked.length > 0 && asked.every((part) => answer.unread.includes(part));
};

/**
 * What the line says of a market now — always the freshest fact read, whatever else went unread:
 *
 * - `item` — a fact, and whether a source beside it did not answer this time (`partly`: a quiet mark, never the text) —
 *   a source of the answer, or the server itself, when the page's last read failed and it shows the answer before it;
 * - `nothing` — nothing new on the market, and whether a source did not answer (`partly`, as above): a calm empty line,
 *   with the mark;
 * - `unread` — no fact, and nothing was read to say so: the first read failed, every source asked failed, or the server
 *   has been silent past `WIRE_STALE_MS` (its last answer is not shown as if it were fresh).
 *
 * Null while the first answer is on its way.
 */
export type LineState = Readonly<{ kind: 'item'; item: WireItem; partly: boolean }> | Readonly<{ kind: 'nothing'; partly: boolean }> | Readonly<{ kind: 'unread' }> | null;

export function lineStateOf(entry: WireEntry | null, now: number): LineState {
  const answer = entry?.answer ?? null;
  if (!answer) return entry?.status === 'failed' ? { kind: 'unread' } : null;
  if (isStale(answer, now)) return { kind: 'unread' };
  const item = lineItemOf(answer, now);
  /* A part of the answer unread, or the answer itself the one before a read that failed: not everything is this read's. */
  const partly = answer.unread.length > 0 || missedOf(entry);
  if (item) return { kind: 'item', item, partly };
  return noneRead(answer) ? { kind: 'unread' } : { kind: 'nothing', partly };
}

/** The origin a path of the site's own is read against: only to parse it — the link stays a path. */
const OWN = 'https://rxn.gg';

/**
 * What a fact's source link becomes in the page (`href`): the URL parsed and written back, never the raw string — a
 * path of the site's own (`/news/…`, opened in place), or an `https` address with no credentials and no port of its own
 * (opened in a new tab). Anything else — another scheme, a `//host` written as a path, a string no URL parser takes —
 * is no link: the source is named without one.
 */
export function linkOf(url: string | null | undefined): Readonly<{ href: string; internal: boolean }> | null {
  if (!url) return null;
  if (url.startsWith('/')) {
    if (url.startsWith('//') || url.startsWith('/\\')) return null;
    let parsed: URL;
    try {
      parsed = new URL(url, OWN);
    } catch {
      return null;
    }
    return parsed.origin === OWN ? { href: `${parsed.pathname}${parsed.search}${parsed.hash}`, internal: true } : null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '' || parsed.port !== '') return null;
  return { href: parsed.href, internal: false };
}
