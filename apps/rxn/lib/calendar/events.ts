/**
 * The calendar of a market: what is coming that can move it past a stop — its company's earnings, the US macro
 * releases, and the hours its own exchange is shut — with RXN's advice on leverage and a warning before each. For the
 * markets of HIP-3 only: a stock (its earnings and its exchange's hours), and every class but crypto for the macro.
 *
 * - **Nothing is guessed.** Earnings come from `earnings.ts` (Nasdaq's calendar, read by `scripts/calendar.mjs`) and are
 *   shown only while that read is fresh (`CALENDAR.earningsFreshDays`); the exchange's hours only for a symbol listed in
 *   the US (the same read, from Nasdaq Trader's directory); macro dates from BLS and the Fed, oil's from the EIA and OPEC
 *   (`schedule.ts`). What is not known is not shown.
 * - **Advice, not a forecast**: through an event RXN suggests at most `CALENDAR.leverage[kind]` — said with how far a
 *   move against the position liquidates it at its own leverage.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { EARNINGS, type EarningsRead } from './earnings.ts';
import { MACRO, SOURCES, US_CLOSE, US_OPEN, type EnergyDate, type SourceId } from './schedule.ts';
import { nyMoment, nyParts, usClosures, usSession, type Closure } from './sessions.ts';

/** The calendar's settings — the one place to change them. */
export const CALENDAR = {
  /** How far ahead the calendar looks: three weeks — an earnings season's dates are known about that far. */
  days: 21,
  /** How long before an event its warning shows: hours. */
  leadHours: { earnings: 24, macro: 6, closed: 2 },
  /** RXN's suggested leverage at most, through each kind of event. */
  leverage: { earnings: 3, macro: 5, closed: 5 },
  /** Earnings dates are shown only while their read is younger than this. */
  earningsFreshDays: 30,
} as const;

export type EventKind = 'earnings' | 'cpi' | 'jobs' | 'fomc' | 'eia' | 'opec' | 'closed';
export type EventGroup = 'earnings' | 'macro' | 'closed';

export type MarketEvent = Readonly<{
  kind: EventKind;
  /** When it happens (a release), or when it starts (a closure). */
  at: number;
  /** When a closure ends — the next open; null for a release. */
  until: number | null;
  title: string;
  /** Earnings: before the open, after the close, or a day without a time. */
  when: 'pre' | 'post' | 'day' | null;
  source: SourceId;
}>;

export const groupOf = (kind: EventKind): EventGroup => (kind === 'earnings' ? 'earnings' : kind === 'closed' ? 'closed' : 'macro');

type Earnings = EarningsRead;

/** The oil markets: the EIA's report and OPEC+ meetings are theirs — `CL`, `OIL`, `USOIL` (WTI), `BRENTOIL`. */
export const OIL_SYMBOLS: ReadonlySet<string> = new Set(['BRENT', 'BRENTOIL', 'CL', 'OIL', 'USOIL', 'WTI']);

/** A coin's symbol without its dex: `NVDA` of `xyz:NVDA`. */
const symbolOf = (coin: string) => (coin.includes(':') ? coin.slice(coin.indexOf(':') + 1) : coin);

/** The class a market's calendar follows: a stock or an index has an exchange; crypto has no calendar here. */
export type CalendarClass = 'crypto' | 'stocks' | 'indices' | 'preipo' | 'commodities' | 'fx' | 'rates' | null;

/** The moment an earnings report lands: before the open — 9:30 a.m. ET; after the close — 4 p.m.; a day without a time — its first minute. */
function earningsMoment(date: string, time: 'pre' | 'post' | null): number {
  return nyMoment(date, time === 'post' ? US_CLOSE : time === 'pre' ? US_OPEN : '00:00');
}

/**
 * Until when an event is news: a release, its first hour; a report before the open, the session's first hour; a report
 * after the close, or a day without a time, the first hour after the next open — across a weekend or a holiday too.
 * Past the calendars, the hours known for an ordinary night (18 h, 34 h).
 */
export function endOf(e: Pick<MarketEvent, 'kind' | 'when' | 'at'>): number {
  const hour = 3_600_000;
  if (e.kind !== 'earnings' || e.when === 'pre') return e.at + hour;
  const close = e.when === 'post' ? e.at : nyMoment(nyParts(e.at).date, US_CLOSE);
  const next = usSession(close + 60_000);
  if (next && !next.open) return next.opensAt + hour;
  return e.at + (e.when === 'post' ? 18 : 34) * hour;
}

/** Whether the earnings read is fresh enough to show a date from it. */
export function earningsFresh(now: number, read: Earnings = EARNINGS): boolean {
  const at = Date.parse(read.fetchedAt);
  return Number.isFinite(at) && now - at <= CALENDAR.earningsFreshDays * 86_400_000 && now >= at - 86_400_000;
}

/** When the earnings were read — said under the «i». */
export const earningsReadAt = (read: Earnings = EARNINGS): string => read.fetchedAt;

/** Whether the calendar has anything to say for a market of this class: never for crypto or a market whose class is not known. */
export const hasCalendar = (cls: CalendarClass): boolean => cls !== null && cls !== 'crypto';

/**
 * What is coming for a market in the next `CALENDAR.days`: its earnings (a stock), the US macro releases (every class
 * but crypto), the closures of its US exchange (a stock or an index listed in the US) — soonest first. A closure under
 * way counts from `now`. Oil's own dates (`energy`) only where the caller brings them: the playbook, behind its flag; the
 * calendar's own line stays as it is.
 */
export function eventsFor(input: Readonly<{ coin: string; cls: CalendarClass; now: number; days?: number }>, read: Earnings = EARNINGS, energy: readonly EnergyDate[] = []): readonly MarketEvent[] {
  if (!hasCalendar(input.cls)) return [];
  const { now } = input;
  const to = now + (input.days ?? CALENDAR.days) * 86_400_000;
  const symbol = symbolOf(input.coin);
  const out: MarketEvent[] = [];
  if (input.cls === 'stocks' && earningsFresh(now, read)) {
    const e = read.earnings[symbol];
    if (e) {
      const at = earningsMoment(e.date, e.time);
      /* A report is the next session's move: it stays on the calendar until that open (`lasts`). */
      const event: MarketEvent = { kind: 'earnings', at, until: null, title: `${symbol} earnings`, when: e.time ?? 'day', source: 'nasdaq' };
      if (endOf(event) > now && at < to) out.push(event);
    }
  }
  for (const m of MACRO) {
    const at = nyMoment(m.date, m.time);
    const event: MarketEvent = { kind: m.kind, at, until: null, title: m.title, when: null, source: m.source };
    /* A release stays on the calendar its first hour — the move is then. */
    if (endOf(event) > now && at < to) out.push(event);
  }
  /* Oil's own: the EIA's weekly report and OPEC+ meetings, for an oil market only. */
  if (input.cls === 'commodities' && OIL_SYMBOLS.has(symbol.toUpperCase())) {
    for (const d of energy) {
      const at = nyMoment(d.date, d.time);
      const event: MarketEvent = { kind: d.kind, at, until: null, title: d.title, when: null, source: d.source };
      if (endOf(event) > now && at < to) out.push(event);
    }
  }
  if ((input.cls === 'stocks' || input.cls === 'indices') && read.us.includes(symbol)) {
    for (const c of usClosures(now, to)) out.push(closureEvent(c));
  }
  return out.sort((a, b) => a.at - b.at);
}

/** A closure as the calendar names it: the night, a weekend, or a holiday by its own name. */
export function closureEvent(c: Closure): MarketEvent {
  const title = c.why === 'holiday' ? `US market closed · ${c.holiday ?? 'holiday'}` : c.why === 'weekend' ? 'US market closed · weekend' : 'US market closed · overnight';
  return { kind: 'closed', at: c.from, until: c.until, title, when: null, source: 'nyse' };
}

/** The events whose warning shows now: within their lead, or — a closure — under way. */
export function warningsOf(events: readonly MarketEvent[], now: number): readonly MarketEvent[] {
  return events.filter((e) => {
    const lead = CALENDAR.leadHours[groupOf(e.kind)] * 3_600_000;
    if (e.kind === 'closed') return (e.at <= now && (e.until ?? 0) > now) || (e.at > now && e.at - now <= lead);
    return e.at - now <= lead && endOf(e) > now;
  });
}

export type Advice = Readonly<{
  /** RXN's suggested leverage at most through the event. */
  cap: number;
  /** The leverage asked about is above it. */
  over: boolean;
  /** How far a move against the position liquidates it, a share of the price; null without one. */
  liquidationMove: number | null;
}>;

/** RXN's advice through an event for a position or an order at `leverage`, with how far a move liquidates it. */
export function adviceFor(event: MarketEvent, leverage: number | null, liquidationMove: number | null = null): Advice {
  const cap = CALENDAR.leverage[groupOf(event.kind)];
  return { cap, over: leverage !== null && leverage > cap, liquidationMove };
}

export { SOURCES };
export type { SourceId };
