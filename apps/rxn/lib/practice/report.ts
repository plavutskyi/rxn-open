import type { ReportDate } from '../../engine/bots/earnings-guard.ts';
import { EARNINGS, type EarningsRead } from '../calendar/earnings.ts';
import { earningsFresh, eventsFor } from '../calendar/events.ts';
import { momentsOf, startOf } from '../calendar/playbook.ts';

/**
 * The report Earnings Guard waits for: a HIP-3 stock's next earnings as RXN's calendar has them
 * (`lib/calendar/`, Nasdaq's calendar read by `scripts/calendar.mjs`) — its moment, when its risk starts and when the
 * price can jump (the playbook's own `startOf`, `momentsOf`), its source and when it was read. Nothing guessed: no date in
 * the calendar — null; a read gone stale — the date as it was read, which the guard calls stale and does not act on.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */
export function reportOf(coin: string, now: number, read: EarningsRead = EARNINGS): ReportDate | null {
  const at = coin.indexOf(':');
  if (at < 0) return null;
  const symbol = coin.slice(at + 1);
  if (!Object.hasOwn(read.earnings, symbol)) return null;
  const readAt = Date.parse(read.fetchedAt);
  if (!Number.isFinite(readAt)) return null;
  /* A stale read shows no date on the calendar; the guard is told the date it had, and that it is stale. */
  const seenAt = earningsFresh(now, read) ? now : Math.min(now, readAt + 1_000);
  const event = eventsFor({ coin, cls: 'stocks', now: seenAt, days: 60 }, read).find((e) => e.kind === 'earnings');
  if (!event) return null;
  const moments = momentsOf(event, null);
  if (moments.length === 0) return null;
  return { symbol, at: event.at, start: startOf(event, moments), moments, source: event.source, readAt };
}
