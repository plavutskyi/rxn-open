/**
 * The simple ticket's third line: whether the market's own exchange is shut now, and until when. Only for a
 * stock or an index listed in the US — the calendar's own list (`EARNINGS.us`, Nasdaq Trader's directory) — and only
 * while that read is fresh and New York's calendars cover today: past either, nothing is said and the line is not drawn.
 * What it means when shut: the price follows Hyperliquid's book alone, its spread is wider, and the open can jump.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { EARNINGS, type EarningsRead } from '../calendar/earnings.ts';
import { earningsFresh } from '../calendar/events.ts';
import { usSession } from '../calendar/sessions.ts';
import { symbolOf, type MarketClass } from '../market/classes.ts';

export type Hours =
  | Readonly<{ open: true; until: number }>
  | Readonly<{ open: false; until: number; why: 'night' | 'weekend' | 'holiday'; holiday: string | null }>;

/** The exchange's state at `now` for a market of this class; null where its hours are not known fresh. */
export function hoursOf(coin: string, cls: MarketClass | null, now: number, read: EarningsRead = EARNINGS): Hours | null {
  if (cls !== 'stocks' && cls !== 'indices') return null;
  if (!read.us.includes(symbolOf(coin)) || !earningsFresh(now, read)) return null;
  const session = usSession(now);
  if (!session) return null;
  return session.open ? { open: true, until: session.closesAt } : { open: false, until: session.opensAt, why: session.why, holiday: session.holiday };
}
