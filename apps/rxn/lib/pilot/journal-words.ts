/**
 * A run's journal for a person to read (no technical text on the page). The
 * journal itself keeps every step as the executor wrote it — a code, its fields, the hash of the line before
 * (`journal.ts`); a card shows what happened in the reader's own words: started, a buy placed, bought, the stop line set,
 * stopped, the result counted. This module says which words a line reads as — the dictionary's key and its values — and
 * nothing of how they are written: the page formats them in its language. A line with no words here is the executor's own
 * bookkeeping (a stop found by its price, a read asked again): it stays in the journal as recorded, one press deeper.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { JournalLine } from './journal.ts';

/** Which dictionary a line's words are in: the bots' own journal lines (`bots.lines.*`, shared with Practice) or the autopilot's (`pilot.*`). */
export type LineWords = Readonly<{ ns: 'bots' | 'pilot'; key: string; values: Readonly<Record<string, string | number>> }>;

/** What the page knows of the run a line belongs to. */
export type LineRun = Readonly<{ bot: 'dca' | 'trend'; stopLine: number | null }>;

const text = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * The words of a journal line, or null — a line of the executor's own bookkeeping. `{price}`, `{stop}`, `{size}` go out as
 * numbers for the page to write in the reader's digits; `{result}` and `{fees}` as dollars for it to write as money.
 */
export function lineWords(line: Pick<JournalLine, 'what' | 'detail'>, run: LineRun): LineWords | null {
  const d = line.detail;
  const bots = (key: string, values: Record<string, string | number> = {}): LineWords => ({ ns: 'bots', key: `lines.${key}`, values });
  const pilot = (key: string, values: Record<string, string | number> = {}): LineWords => ({ ns: 'pilot', key, values });
  switch (line.what) {
    case 'start':
      return bots('start');
    case 'leverage':
      return pilot('lines.leverage', { leverage: num(d.leverage) ?? 1 });
    case 'stop_line_set':
      /* The line keeps the stop order's limit; what a person set is the stop line itself. */
      return run.stopLine !== null ? bots('stop_line', { price: run.stopLine }) : null;
    case 'place': {
      const price = num(d.price);
      const size = num(d.size);
      const stop = num(d.stop);
      if (run.bot === 'trend') return size !== null && stop !== null ? bots('enter', { side: d.side === 'buy' ? 'long' : 'short', size, stop }) : null;
      return price !== null ? bots('place', { price }) : null;
    }
    case 'filled':
    case 'entered': {
      const price = num(d.price);
      const size = num(d.size);
      if (price === null || size === null) return null;
      return bots('fill', { side: d.side === 'short' || d.side === 'sell' ? 'sell' : 'buy', size, price });
    }
    case 'closed':
      return pilot('lines.closed', { result: num(d.net) ?? 0 });
    case 'close':
      return d.why === 'GUARD' ? pilot('lines.closeGuard') : d.why === 'SIGNAL' ? bots('exit') : d.why === 'STOP_LINE' ? bots('close') : pilot('lines.closing');
    case 'guard':
      return pilot('lines.guard');
    case 'guard_failed':
      return pilot('lines.guardFailed');
    case 'stops_off':
      return pilot('lines.stopsOff');
    case 'cancel':
      return run.bot === 'dca' ? bots('cancel') : null;
    case 'move_stop': {
      const stop = num(d.stop);
      return stop !== null ? bots('move_stop', { stop }) : null;
    }
    case 'stop_kept':
      return pilot('lines.stopKept');
    case 'refused':
      return d.layer === 'MARKET' ? pilot('lines.offList') : d.layer === 'MANDATE' ? bots('mandate', { code: text(d.code) }) : pilot('lines.refused');
    case 'hold':
      return pilot('lines.hold', { minutes: num(d.minutes) ?? 15 });
    case 'resume':
      return bots('resume');
    case 'missed':
      return bots('missed', { buys: num(d.buys) ?? 1 });
    case 'skip':
      return d.why === 'SIZE' ? pilot('lines.skipSize') : bots('skip');
    case 'not_placed':
      return bots('rejected');
    case 'unfilled':
      return bots('unfilled');
    case 'venue_said':
      return pilot('lines.venue');
    case 'stop_line':
      return pilot('ended', { why: 'STOP_LINE' });
    case 'end':
      return pilot('ended', { why: text(d.why) || 'other' });
    case 'settled':
      return pilot('lines.settled', { result: num(d.result) ?? 0, fees: num(d.fees) ?? 0 });
    default:
      return null;
  }
}

/** The kinds of line the executor writes for its own bookkeeping: no words for a reader, by choice. */
export const BOOKKEEPING: ReadonlySet<string> = new Set(['stop_by_price', 'stop_unseen', 'stop_line_waits', 'gap', 'away']);
