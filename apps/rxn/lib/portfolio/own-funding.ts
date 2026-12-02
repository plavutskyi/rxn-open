import { DAY_FUNDING_PAGE, nextPageFrom } from '../../engine/day-limit.ts';
import { mergeOwnFunding, parseUserFunding, type OwnFunding } from '../../engine/funding.ts';
import { joinSpans, noHourMark, type Span } from '../../engine/trade-journal.ts';

/**
 * An account's own funding as Hyperliquid's `userFunding` serves it — oldest first from `startTime`, 500 rows a page — read
 * over the spans its trades stand on (`engine/trade-journal.ts` `ownFundingSpans`, the newest first), for both journals:
 * the portfolio's (`trader-journal.ts`) and rxn.gg/journal's (`journal-funding.ts`). What was read whole stays with the
 * spans it covers (`KeptFunding`), so the next visit reads only what is left (`unreadParts`).
 *
 * Relative imports only: `node --test` imports this module directly.
 */

/** A read of the venue's `/info`, however the caller makes it (its own pace, its own budget). */
export type FundingAsk = (body: Readonly<Record<string, unknown>>) => Promise<unknown>;

/** The rows read and the spans they cover whole. */
export type KeptFunding = Readonly<{ rows: readonly OwnFunding[]; read: readonly Span[] }>;

/**
 * The account's `userFunding` over `parts`: each span from its start to its end (`endTime`), page by page while a page
 * comes full (`nextPageFrom`), at most `most` reads in all; a span with no hour mark in it is read without asking (nothing
 * is paid in it). What a span read before it failed, broke off or ran out of reads is kept up to just before its last
 * page's newest moment — the hours wholly read — and the next visit goes on from there; the rest is not among `read`: its
 * trades stay after fees only, and say so — never a part of a trade's funding as if it were all of it. A row read twice
 * where pages meet counts once.
 */
export async function readOwnFundingWith(ask: FundingAsk, address: string, parts: readonly Span[], most: number): Promise<Readonly<{ rows: readonly OwnFunding[]; read: readonly Span[]; whole: boolean; reads: number }>> {
  let rows: readonly OwnFunding[] = [];
  const read: Span[] = [];
  let reads = 0;
  let whole = true;
  for (const part of parts) {
    /* No hour mark in it: nothing to pay, read without asking. */
    if (noHourMark(part)) {
      read.push(part);
      continue;
    }
    let span: readonly OwnFunding[] = [];
    let at: number | null = Math.floor(part.from);
    try {
      while (at !== null && reads < most) {
        reads += 1;
        const body = await ask({ type: 'userFunding', user: address.toLowerCase(), startTime: at, endTime: Math.ceil(part.to) });
        const page = parseUserFunding(body);
        if (!page || !Array.isArray(body)) throw new Error('funding');
        let newest: number | null = null;
        for (const row of body) {
          const time = Number((row as { time?: unknown } | null)?.time);
          if (Number.isFinite(time)) newest = newest === null ? time : Math.max(newest, time);
        }
        const next = nextPageFrom({ rows: body.length, newest }, DAY_FUNDING_PAGE);
        /* A full page that does not move on would be asked for again and again. */
        if (next !== null && next <= at) throw new Error('funding');
        span = mergeOwnFunding(span, page);
        at = next;
      }
    } catch {
      /* What came before the failed page stands; the page itself and the rest do not. */
    }
    if (at === null) {
      rows = mergeOwnFunding(rows, span);
      read.push(part);
      continue;
    }
    whole = false;
    /* The moment the next page would start from may hold more rows than the page had room for: read up to just before it. */
    const upTo = at - 1;
    if (upTo > part.from) {
      rows = mergeOwnFunding(rows, span.filter((r) => r.time <= upTo));
      read.push({ from: part.from, to: upTo });
    }
  }
  return { rows, read, whole, reads };
}

/** What was read before and what was read now, as one. Pure. */
export const withFunding = (kept: KeptFunding, now: Readonly<{ rows: readonly OwnFunding[]; read: readonly Span[] }>): KeptFunding => ({ rows: mergeOwnFunding(kept.rows, now.rows), read: joinSpans([...kept.read, ...now.read]) });
