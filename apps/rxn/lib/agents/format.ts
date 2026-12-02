/**
 * The market's figures in the page's language: a return, dollars, a day — through the `Format`
 * (`getFormat` on the server, `useFormat` in the browser), never a format written by hand. Pure.
 */

import type { Format } from '../../i18n/format.ts';
import type { T } from '../../i18n/t.ts';
import type { AgentRecord } from './ledger.ts';
import type { AgentMode } from './listing.ts';


/** «+12.4%», «-3.1%», «0%» — in the page's own separators. */
export function returnOf(bps: number, f: Format): string {
  const fraction = bps / 10_000;
  return f.percent(fraction, { signDisplay: 'exceptZero', maximumFractionDigits: Math.abs(fraction) >= 1 ? 0 : 1 });
}

/** Dollars from micro-USDC: «$1,284», «$12.40», «-$18.50», «$0». */
export function usdOf(micro: number, f: Format): string {
  const n = micro / 1_000_000;
  if (n === 0) return f.usd(0, { maximumFractionDigits: 0 });
  return Math.abs(n) >= 1_000 ? f.usd(n, { maximumFractionDigits: 0 }) : f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * PnL with its sign: «+$304.10», «-$41.20», «$0» — the sign in front of the dollars in every language, as
 * `usd` puts a minus (a «+» from `signDisplay` would stay behind the «$» where the language writes it after the number).
 */
export function pnlOf(micro: number, f: Format): string {
  const n = micro / 1_000_000;
  if (Math.round(n * 100) === 0) return f.usd(0, { maximumFractionDigits: 0 });
  const said = Math.abs(n) >= 1_000 ? f.usd(n, { maximumFractionDigits: 0 }) : f.usd(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n > 0 ? `+${said}` : said;
}

/** Basis points as a number: «0.8», «12», «0» — the unit is the dictionary's (`passport.bps`). */
export const bpsOf = (bps: number, f: Format): string => f.number(bps, { maximumFractionDigits: bps < 10 ? 1 : 0 });

/** Whole dollars of a budget: «$50». */
export const dollarsOf = (usd: number, f: Format): string => f.usd(usd, { maximumFractionDigits: 0 });

/** «0x5a1e…ffee», or «RXN» — a name, the same in every language — for a house agent. */
export const creatorOf = (creator: string | null): string => (creator ? `${creator.slice(0, 6)}…${creator.slice(-4)}` : 'RXN');

/**
 * The card's one number, in the page's words (`agents.card`): the return over the weeks counted; with too few fills of
 * late, the return over its whole record (once it had them, never «New» again); before that, «New». One that
 * places no orders says its mode.
 */
export function headlineOf(record: AgentRecord | null, t: T<'agents'>, f: Format, mode: AgentMode = 'trade'): Readonly<{ value: string; tone: 'up' | 'down' | 'new'; label: string }> {
  // One that places no orders has no number to show: its mode is its headline.
  if (mode !== 'trade') return { value: mode === 'research' ? t('passport.modeResearch') : t('passport.modePractice'), tone: 'new', label: t('card.noOrders') };
  if (record?.ranked && record.returnBps !== null) return { value: returnOf(record.returnBps, f), tone: record.returnBps >= 0 ? 'up' : 'down', label: t('card.returnLine', { weeks: record.weeks }) };
  if (record?.proven && record.allReturnBps != null) return { value: returnOf(record.allReturnBps, f), tone: record.allReturnBps >= 0 ? 'up' : 'down', label: t('card.allLine') };
  return { value: t('card.fresh'), tone: 'new', label: t('card.freshLine') };
}

/** A span's days in words: «Oct 5 – Nov 1», or none yet (`passport.noPeriod`). */
export const periodOf = (span: Readonly<{ from: string | null; through: string | null }>, t: T<'agents'>, f: Format): string =>
  span.from && span.through ? t('passport.period', { from: dayOf(span.from, f), to: dayOf(span.through, f) }) : t('passport.noPeriod');

/**
 * «Nov 8» — a day of a statement, `YYYY-MM-DD`, or a moment in ms; one word on a narrow screen: its spaces don't break,
 * and a day written without spaces («10月8日») is held together by word joiners, since such a script breaks anywhere.
 */
export function dayOf(day: string | number, f: Format): string {
  const said = f.date(typeof day === 'string' ? `${day}T00:00:00Z` : day, { month: 'short', day: 'numeric' });
  return said.includes(' ') ? said.replace(/ /g, '\u00a0') : Array.from(said).join('\u2060');
}

/**
 * An agent's own words on the page: a creator's as written (not translated — `i18n/allowed.ts`), RXN's own agents' from
 * the dictionary (`agents.house`), in the page's language.
 */
export function wordsOfListing(listing: Readonly<{ id: string; pitch: string; strategy: string; creator: string | null; plan?: boolean }>, t: T<'agents'>, plan?: T<'arena'>): Readonly<{ pitch: string; strategy: string }> {
  if (listing.creator !== null) return { pitch: listing.pitch, strategy: listing.strategy };
  // A house agent to the house plan (only with the arena): its words are the arena's dictionary's.
  // So are the Demo league's (`demo-agents.ts`).
  if (listing.plan) {
    const id = listing.id as 'trend-rider';
    return plan ? { pitch: plan(`house.${id}.pitch`), strategy: plan(`house.${id}.strategy`) } : { pitch: listing.pitch, strategy: listing.strategy };
  }
  const key = listing.id as 'funding-harvest';
  return { pitch: t(`house.${key}.pitch`), strategy: t(`house.${key}.strategy`) };
}
