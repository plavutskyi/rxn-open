/**
 * What is new about an event: one line over its chart — the latest fact from RXN's own wire of the market the
 * event follows (`lib/calendar/wire.ts`: the calendar, a listing, unusual funding, a big move, a filing, an article on
 * rxn.gg/news), or, for a question about the Fed, US inflation or jobs, the calendar's own date of that release. Nothing
 * new — no line at all. Facts only, never a word on which side to take.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { calendarItems, type WireItem } from '../../calendar/wire.ts';
import type { PredictionEvent } from '../hip4.ts';
import { coinOfText } from '../radar.ts';

/** What an event's news is read by: the market it follows, or a US release it is about. */
export type NewsTopic = Readonly<{ kind: 'coin'; coin: string }> | Readonly<{ kind: 'macro'; key: 'fomc' | 'cpi' | 'jobs' }>;

const FED = /\b(fed|fomc|federal reserve|interest rates?|rates? (?:cut|hike|decision)|powell)\b/i;
const CPI = /\b(cpi|inflation)\b/i;
const JOBS = /\b(jobs report|payrolls?|non-?farm|unemployment rate)\b/i;

/** Classes whose questions may be about a coin or a market by name. */
const PRICED: ReadonlySet<string> = new Set(['crypto', 'markets']);

/**
 * The topic of an event: the perp a Hyperliquid event follows; else one coin its words name, on crypto and markets; else
 * the Fed's decision, inflation (CPI) or jobs, outside sports; else none.
 */
export function newsTopicOf(event: Pick<PredictionEvent, 'title' | 'subtitle' | 'cls' | 'subject'>): NewsTopic | null {
  if (event.subject.underlying) return { kind: 'coin', coin: event.subject.underlying };
  const text = [event.title, event.subtitle].filter(Boolean).join(' ');
  if (PRICED.has(event.cls)) {
    const coin = coinOfText(text);
    if (coin) return { kind: 'coin', coin };
  }
  if (event.cls === 'sports') return null;
  if (event.subject.template === 'policyRateDecision' || FED.test(text)) return { kind: 'macro', key: 'fomc' };
  if (CPI.test(text)) return { kind: 'macro', key: 'cpi' };
  if (JOBS.test(text)) return { kind: 'macro', key: 'jobs' };
  return null;
}

/** A fact is news over an event while it happened within this. */
export const NEWS_PAST_MS = 24 * 3_600_000;

/**
 * The one line: what is due within a day (the soonest), else what happened within a day (the newest), else what is
 * coming further out within the wire's own window (the soonest). Null — nothing new: no line.
 */
export function eventLineOf(items: readonly WireItem[], now: number): WireItem | null {
  const ahead = items.filter((i) => i.at > now).sort((a, b) => a.at - b.at);
  const past = items.filter((i) => i.at <= now && now - i.at <= NEWS_PAST_MS).sort((a, b) => b.at - a.at);
  return ahead.find((i) => i.at - now <= NEWS_PAST_MS) ?? past[0] ?? ahead[0] ?? null;
}

/** A US release's items around now, as the calendar has them for any market it covers (the wire's own windows). */
export function macroItems(key: 'fomc' | 'cpi' | 'jobs', now: number): readonly WireItem[] {
  return calendarItems('US', 'rates', now).filter((i) => i.say.key === key);
}
