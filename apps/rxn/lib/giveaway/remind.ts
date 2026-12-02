/**
 * When a month's list waits for the operator's freeze. The list stops changing by the clock at `freezesAt`, but
 * the freeze — its hash and file made public — is written by hand, and only until an hour before the beacon
 * (`freezeByOf`): a window of about 11 hours, the day after the last day. Missed, the console refuses the freeze and the
 * month cannot be drawn honestly. The console reads this on every section and the operator's chat is told when the window
 * opens, so the window is not missed.
 *
 * Facts only, no words: the console and the chat say them in their own.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { freezeByOf, freezesAt } from '../../engine/giveaway.ts';
import type { Round } from './round.ts';
import type { GiveawayStore } from './store.ts';

const HOUR_MS = 3_600_000;

/** How long before the limit the last call goes: time to open the console and press once. */
export const LAST_CALL_MS = 2 * HOUR_MS;
/** How long a missed freeze is still said across the console; after that only the round's own section says it. */
export const LATE_SAID_MS = 7 * 24 * HOUR_MS;

/**
 * A round waiting for its freeze: when the window opened and when it shuts, and whether it is still open (`due`) or was
 * missed (`late`).
 */
export type FreezeWait = Readonly<{ month: string; opens: number; by: number; state: 'due' | 'late' }>;

/** The same, with how many entries the list holds: none — nothing to freeze, the round is for taking away. */
export type FreezeDue = FreezeWait & Readonly<{ entries: number }>;

/** Whether a round waits for its freeze now: its moment has come, and it is neither frozen nor drawn. */
export function freezeWaitOf(round: Round, now: number): FreezeWait | null {
  if (round.frozen || round.draw) return null;
  const opens = freezesAt(round);
  if (now < opens) return null;
  const by = freezeByOf(round.beacon.round);
  return { month: round.month, opens, by, state: now < by ? 'due' : 'late' };
}

/** Which call a waiting round is at: the window just opened, its last hours, or missed. */
export const callOf = (wait: FreezeWait, now: number): 'open' | 'last' | 'late' => (wait.state === 'late' ? 'late' : now >= wait.by - LAST_CALL_MS ? 'last' : 'open');

const monthBefore = (ms: number): string => {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
};

/**
 * The rounds waiting for their freeze now — open, or missed in the last `LATE_SAID_MS` — each with its count of entries.
 * Only this month's round and last month's can be waiting (a round's freeze comes at most a day after its month ends,
 * and a missed one is said a week), so only theirs are read: a handful of reads, made on every section of the console.
 */
export async function freezeDues(store: GiveawayStore, now: number): Promise<FreezeDue[]> {
  const since = monthBefore(now);
  const months = (await store.months()).filter((m) => m >= since);
  const rounds = await Promise.all(months.map((m) => store.round(m)));
  const waits = rounds.flatMap((r) => {
    const wait = r ? freezeWaitOf(r, now) : null;
    return wait && (wait.state === 'due' || now < wait.by + LATE_SAID_MS) ? [wait] : [];
  });
  return Promise.all(waits.map(async (w) => ({ ...w, entries: await store.count(w.month) })));
}
