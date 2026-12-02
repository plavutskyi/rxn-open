/**
 * The autopilot's journal: every action of a run — its start, each order it sent and why, each refusal
 * of its signer with the check that refused, each fill it counted, its stop — one line each, append-only, chained by
 * hashes: a line names the sha256 of the one before it, so a line taken out or changed shows (`journalWhole`). Kept in
 * this browser or app with the run; on a device that is a check, not a proof — Hyperliquid's fills are the truth.
 *
 * The practice bots keep the same shape (`lib/practice/bot-store.ts`) under their own domain string, so a practice line
 * never passes as a live one. A run in shadow (`shadow.ts`) keeps this very journal — the same lines, the same
 * chain — under its own domain too: a shadow line never passes as a live one, nor a live one as a shadow's.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { canonicalJson } from '../../engine/canonical-json.ts';
import { sha256Hex } from '../../engine/sha256.ts';

export type JournalDetail = Readonly<Record<string, string | number | null>>;
export type JournalLine = Readonly<{ t: number; what: string; detail: JournalDetail; prev: string; hash: string }>;

/** Lines kept a run: the newest; the chain's head stays when older ones are let go. */
export const PILOT_JOURNAL_KEPT = 500;
export const GENESIS = `0x${'0'.repeat(64)}`;

/** The journal's domain: a live run's, or a run's in shadow. */
export const JOURNAL_DOMAIN = { live: 'RXN pilot journal v1', shadow: 'RXN shadow journal v1' } as const;

export function pilotLineHash(prev: string, t: number, what: string, detail: JournalDetail, shadow = false): string {
  return sha256Hex(`${shadow ? JOURNAL_DOMAIN.shadow : JOURNAL_DOMAIN.live}\n${prev}\n${canonicalJson({ t, what, detail })}`);
}

/** `shadow` — a run in shadow: its lines under the shadow's domain. */
type Journaled = Readonly<{ journal: readonly JournalLine[]; head: string; shadow?: true }>;

/** One more line, chained to the head. */
export function withLine<T extends Journaled>(run: T, t: number, what: string, detail: JournalDetail = {}): T {
  const prev = run.head || GENESIS;
  const line: JournalLine = { t, what, detail, prev, hash: pilotLineHash(prev, t, what, detail, run.shadow === true) };
  const journal = [...run.journal, line];
  return { ...run, journal: journal.length > PILOT_JOURNAL_KEPT ? journal.slice(-PILOT_JOURNAL_KEPT) : journal, head: line.hash };
}

/** Whether the kept journal is whole: every line hashes to itself and names the one before it, and the last is the head. */
export function journalWhole(run: Journaled): boolean {
  let prev: string | null = null;
  for (const line of run.journal) {
    if (prev !== null && line.prev !== prev) return false;
    if (pilotLineHash(line.prev, line.t, line.what, line.detail, run.shadow === true) !== line.hash) return false;
    prev = line.hash;
  }
  return run.journal.length === 0 ? run.head === '' || run.head === GENESIS : prev === run.head;
}
