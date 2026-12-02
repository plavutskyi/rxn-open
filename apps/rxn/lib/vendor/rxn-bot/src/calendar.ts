/**
 * What the calendar holds for the markets a person holds: RXN's own calendar (`apps/rxn/lib/calendar`)
 * — a US stock's earnings, the US macro releases, the US exchange's weekend and holiday closures — for the HIP-3 markets
 * whose symbol trades in the US, at the lead the terminal warns with (`CALENDAR.leadHours`). Crypto has no calendar
 * there, and a market whose symbol the calendar does not know gets nothing: the bot says only what the terminal shows.
 * The exchange's ordinary night is not news — it closes every day.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { EARNINGS, type EarningsRead } from '../../../calendar/earnings.ts';
import { eventsFor, warningsOf, type MarketEvent } from '../../../calendar/events.ts';
import { dexOf, type Side } from './links.ts';
import type { EventWhat } from './words.ts';

/** A closure longer than a night (16:00 to 9:30 is 17.5 h): a weekend or a holiday. */
const NIGHT_MS = 18 * 3_600_000;

export type CalendarNews = Readonly<{
  /** One event, told once per chat: its kind, its moment and, for earnings, the company. A closure's moment is its end: under way it starts at `now`, so its start is new on every tick. */
  key: string;
  what: EventWhat | 'closed';
  at: number;
  /** The person's positions it touches. */
  held: readonly Readonly<{ coin: string; side: Side }>[];
}>;

const symbolOf = (coin: string): string => coin.slice(coin.indexOf(':') + 1);

function newsOf(e: MarketEvent, symbol: string): Omit<CalendarNews, 'held'> | null {
  if (e.kind === 'closed') return e.until !== null && e.until - e.at > NIGHT_MS ? { key: `closed:${e.until}`, what: 'closed', at: e.at } : null;
  if (e.kind === 'earnings') return { key: `earnings:${symbol}:${e.at}`, what: { kind: 'earnings', symbol }, at: e.at };
  /* Oil's reports stay on the position's card: the bot has no words for them. */
  if (e.kind === 'eia' || e.kind === 'opec') return null;
  return { key: `${e.kind}:${e.at}`, what: { kind: e.kind }, at: e.at };
}

/** The events whose warning shows now for these positions, one per event, soonest first. */
export function calendarNews(positions: readonly Readonly<{ coin: string; side: Side }>[], now: number, read: EarningsRead = EARNINGS): readonly CalendarNews[] {
  const byKey = new Map<string, CalendarNews>();
  for (const p of positions) {
    const symbol = symbolOf(p.coin);
    // Hyperliquid's own perps are crypto; a HIP-3 market counts only when its symbol trades in the US.
    if (!dexOf(p.coin) || !read.us.includes(symbol)) continue;
    for (const e of warningsOf(eventsFor({ coin: p.coin, cls: 'stocks', now }, read), now)) {
      const news = newsOf(e, symbol);
      if (!news) continue;
      const kept = byKey.get(news.key);
      byKey.set(news.key, { ...news, held: [...(kept?.held ?? []), { coin: p.coin, side: p.side }] });
    }
  }
  return [...byKey.values()].sort((a, b) => a.at - b.at);
}
