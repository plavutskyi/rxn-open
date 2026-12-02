/**
 * Which event the live start stands on. The list of events re-sorts every few seconds and drops an event in its last
 * minutes, so the form holds to the event the person picked by its id: while it is listed, the form stands on it; once
 * it is gone, the form stands on nothing — no event, no market, no side — and the start says why, never sliding onto
 * whatever event is first now. Only before anything is picked does the form show the first event; the first pick of a
 * market or a side on it holds it (`holdEvent`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { LIVE_LEAST_MS } from './live.ts';

/** An event as the form weighs it: its id and when it is due (null — AGG states no time). */
export type FormEvent = Readonly<{ id: string; closesAt: number | null }>;

export type LiveForm<E extends FormEvent> = Readonly<{
  /** The events offered, best first; the one picked stays among them while it may still be bought on. */
  listed: readonly E[];
  /** The event the form stands on; null — none: nothing listed, or the one picked is gone. */
  event: E | null;
  /** The event picked is no longer listed: the form is empty and the start blocked until another is picked. */
  gone: boolean;
}>;

/** An event a run may still start on: its end, if it states one, far enough away for the shortest run. */
export const liveOpen = (e: FormEvent, now: number): boolean => e.closesAt === null || e.closesAt - now > LIVE_LEAST_MS;

/**
 * The events a live start offers — those `fits` takes that a run may still start on, the first `most` of them — and the
 * one the form stands on. The event picked stays listed past the first `most` while it may still be bought on; once it
 * may not, or it is not in `events` at all, the form stands on nothing (`gone`).
 */
export function liveForm<E extends FormEvent>(input: Readonly<{ events: readonly E[]; fits: (e: E) => boolean; picked: string | null; now: number; most: number }>): LiveForm<E> {
  const open = input.events.filter((e) => input.fits(e) && liveOpen(e, input.now));
  const top = open.slice(0, Math.max(0, input.most));
  const kept = input.picked !== null && !top.some((e) => e.id === input.picked) ? open.find((e) => e.id === input.picked) : undefined;
  const listed = kept ? [...top, kept] : top;
  if (input.picked === null) return { listed, event: listed[0] ?? null, gone: false };
  const event = listed.find((e) => e.id === input.picked) ?? null;
  return { listed, event, gone: event === null };
}

/** The event to hold once the person picks a market or a side on it: the one picked, or the one the form shows. */
export const holdEvent = (picked: string | null, shown: FormEvent | null): string | null => picked ?? shown?.id ?? null;
