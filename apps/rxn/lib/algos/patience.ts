/**
 * How long a run of RXN's own waits to learn what became of an order whose answer it lacks — a TWAP's child, a trailing
 * run's stop on its way — before it stops not knowing: counted from this tab's own asking, never from when the order
 * went, so a tab reloaded a minute and a half after it still asks its full time before it gives up; and in asks as well
 * as in time, so a tab whose timer the browser slowed is not out of patience after one or two.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { OwnRun } from './types.ts';

/** How long this tab asks what became of an order before the run stops not knowing it: nothing more is sent meanwhile. */
export const UNSURE_MS = 90_000;
/** And at least this many asks in that time. */
export const UNSURE_READS = 5;

/** One more ask of this tab's own about an order whose fate is not known. */
export function asked<R extends OwnRun>(run: R, now: number): R {
  return { ...run, askFrom: run.askFrom ?? now, asks: (run.asks ?? 0) + 1 };
}

/** A fate known: this tab's asking ends. */
export function answered<R extends OwnRun>(run: R): R {
  return run.askFrom == null && !run.asks ? run : { ...run, askFrom: null, asks: 0 };
}

/** Whether this tab has asked long enough, and often enough, what became of an order — and still does not know. */
export function patienceOver(run: OwnRun, now: number): boolean {
  return run.askFrom != null && now - run.askFrom >= UNSURE_MS && (run.asks ?? 0) >= UNSURE_READS;
}

/** A run as a new tab finds it: its asking starts again from this tab's own first ask. */
export function askAgain<R extends OwnRun>(run: R): R {
  return run.askFrom == null && !run.asks && run.askedAt == null ? run : { ...run, askFrom: null, asks: 0, askedAt: null };
}
