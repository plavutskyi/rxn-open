/**
 * The giveaway as anyone may read it: every round with its entry count, its beacon, its frozen list and its
 * draw once made, who is out, and on asking its protocol. The seed is never here before the draw — it is kept apart
 * (`store.ts`) and only the draw copies it into the round. The list of entries is public from the freeze, before the
 * beacon is out. The page, the JSON and the list of entries all read through here.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { drandTimeOf, freezesAt, hashOf, listText, phaseOf, winnersOf, type Phase, type Place } from '../../engine/giveaway.ts';
import { beaconUrl } from './drand.ts';
import { roundList } from './ops.ts';
import { chainHolds, type Note, type Round } from './round.ts';
import type { GiveawayStore } from './store.ts';

export type RoundRead = Readonly<{
  round: Round;
  phase: Phase;
  /** The round's own prize, else the deployment's; null — announced on X. */
  prize: string | null;
  count: number;
  /** The winners as they stand: places whose account is still in, in order. */
  won: readonly Place[];
  /** The protocol, when asked for, and whether its chain of hashes holds. */
  notes: readonly Note[] | null;
  holds: boolean | null;
}>;

/** One round, or null. */
export async function readRound(store: GiveawayStore, month: string, fallbackPrize: string | null, now: number, withNotes = false): Promise<RoundRead | null> {
  const round = await store.round(month);
  if (!round) return null;
  const [count, notes] = await Promise.all([store.count(month), withNotes ? store.notes(month) : Promise.resolve(null)]);
  const out = new Set(round.out.map((o) => o.handle));
  return {
    round,
    phase: phaseOf(round, round.frozen !== null, round.draw !== null, now),
    prize: round.prize ?? fallbackPrize,
    count,
    won: round.draw ? winnersOf(round.draw.places, round.winners, out).won : [],
    notes,
    holds: notes ? chainHolds(notes) : null,
  };
}

/** Every round, the newest month first. */
export async function readRounds(store: GiveawayStore, fallbackPrize: string | null, now: number, withNotes = false): Promise<RoundRead[]> {
  const months = (await store.months()).reverse();
  const rounds = await Promise.all(months.map((m) => readRound(store, m, fallbackPrize, now, withNotes)));
  return rounds.filter((r): r is RoundRead => r !== null);
}

/**
 * The rounds the page leads with: every round not drawn yet, the newest first — a month's round frozen and waiting for
 * its beacon stays in sight while the next month's is already open.
 */
export const currentOf = (rounds: readonly RoundRead[]): RoundRead[] => rounds.filter((r) => r.phase !== 'drawn');

/** The list's file, as the JSON serves it and the page's check opens it. */
export const entriesFile = (month: string): string => `rxn-giveaway-${month}-entries.txt`;

/** The hash the list froze with, once it did. */
export const frozenHashOf = (round: Round): string | null => round.frozen?.listHash ?? round.draw?.listHash ?? null;

/**
 * The list the draw reads, as text — from the moment it froze, and only when it still hashes exactly as it froze: a
 * list that changed afterwards is never served as the one the draw read.
 */
export async function entriesText(store: GiveawayStore, month: string): Promise<string | null> {
  const round = await store.round(month);
  const listHash = round ? frozenHashOf(round) : null;
  if (!round || !listHash) return null;
  const text = listText(roundList(round, await store.entries(month)));
  return hashOf(text) === listHash ? text : null;
}

/**
 * A round as its JSON says it: no seed before the draw (the round never holds one), the beacon's drand round with when
 * it comes out and where to read it, the freeze once written, the protocol when asked.
 */
export function roundJson(r: RoundRead): Record<string, unknown> {
  const { round } = r;
  return {
    month: round.month,
    from: round.from,
    to: round.to,
    winners: round.winners,
    prize: r.prize,
    phase: r.phase,
    commit: round.commit,
    freezesAt: new Date(freezesAt(round)).toISOString(),
    beacon: { network: 'drand', chain: round.beacon.chain, round: round.beacon.round, at: new Date(drandTimeOf(round.beacon.round)).toISOString(), url: beaconUrl(round.beacon.round, undefined, round.beacon.chain) },
    entries: r.count,
    frozen: round.frozen,
    draw: round.draw,
    out: round.out,
    won: r.won,
    ...(r.notes ? { protocol: r.notes, chainHolds: r.holds } : {}),
  };
}
