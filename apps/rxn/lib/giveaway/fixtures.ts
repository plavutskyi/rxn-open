/**
 * The giveaway's fixtures, for a machine of one's own (`RXN_GIVEAWAY=fixtures`, or the console's own fixtures)
 * and the tests: a store in memory (`lib/memory-redis.ts`) with two months drawn — in one the winner declined in a post
 * on X, in the other never answered — last month's list frozen and waiting for its draw, and this month open, made with
 * the same steps the console takes. Made-up handles (`demo_entrant01` …), made-up seeds and beacons from a fixed phrase
 * (the same on every run), and a made-up post number dated a few hours before the winner was taken out (`fixturePostId`).
 * A made-up beacon is no drand round — it is let through here alone, and the page's link to drand shows the real one
 * differs. Never on a deployment — the switch reads as off there.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { createHash } from 'node:crypto';
import { beaconRoundOf, commitOf, dayOfMs, DRAND, drandTimeOf, entryKey, freezeByOf, freezesAt, hashOf, monthWindow } from '../../engine/giveaway.ts';
import { memoryRedis } from '../memory-redis.ts';
import { drawRound, freezeRound, takeOut } from './ops.ts';
import { nextNote, X_EPOCH_MS, type BeaconValue, type Batch, type NoteBody, type Round } from './round.ts';
import { redisGiveawayStore, type GiveawayStore } from './store.ts';

const DAY_MS = 86_400_000;

/** A made-up handle: never anyone's. */
export const demoHandle = (i: number): string => `demo_entrant${String(i).padStart(2, '0')}`;

/**
 * A made-up post number for a post made at `ms` (X's snowflake: the time above the low 22 bits): the last sequence number
 * of its millisecond on worker 0, which X's own numbers practically never reach — so it opens no one's post.
 */
export const fixturePostId = (ms: number): string => String(((BigInt(ms) - X_EPOCH_MS) << 22n) | 0xfffn);

const monthOf = (ms: number): string => new Date(ms).toISOString().slice(0, 7);
const monthBefore = (month: string, n: number): string => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7);
};

/**
 * A round written as the console would have written it, from its first day: its seed, its pastes day by day (a few
 * handles each day, some coming back on later days), its protocol.
 */
async function seedRound(store: GiveawayStore, month: string, until: number, prize: string | null, salt: number): Promise<Round> {
  const { from, to } = monthWindow(month);
  const seed = hashOf(`rxn giveaway fixture ${month}`);
  const openedAt = Date.parse(`${from}T00:00:00Z`) - 3 * DAY_MS;
  const beacon = { chain: DRAND.chain, round: beaconRoundOf({ from, to }) };
  const round: Round = { v: 2, month, from, to, winners: 1, prize, commit: commitOf(seed), beacon, openedAt, frozen: null, draw: null, out: [] };
  await store.create(round, seed);
  const notes: NoteBody[] = [{ kind: 'open', from, to, winners: 1, commit: round.commit, beacon: beacon.round }];
  if (prize) notes.push({ kind: 'prize', prize });
  let n = 0;
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Math.min(until, Date.parse(`${to}T00:00:00Z`)); t += DAY_MS) {
    const day = dayOfMs(t);
    const date = Number(day.slice(8));
    const handles = Array.from({ length: 3 + ((date * 7 + salt) % 6) }, (_, i) => demoHandle(((date * 5 + i * 11 + salt) % 38) + 1));
    const unique = [...new Set(handles)];
    n += 1;
    const keys = (await store.enter(month, unique.map((h) => entryKey(day, h)), n)) ?? [];
    const batch: Batch = { n, day, at: t + 20 * 3_600_000, added: keys.map((k) => k.slice(11)), repeats: handles.length - unique.length, skipped: 2, undone: null };
    await store.putBatch(month, batch);
    notes.push({ kind: 'entries', day, batch: n, added: keys.length, repeats: batch.repeats });
  }
  let last = null;
  for (const [i, body] of notes.entries()) {
    const at = i === 0 ? openedAt : body.kind === 'entries' ? Date.parse(`${body.day}T20:00:00Z`) : openedAt + 60_000;
    last = nextNote(last, body, at);
    await store.pushNote(month, last);
  }
  return round;
}

/** A made-up beacon for a round: shaped as drand's — its randomness SHA-256 of its signature — but signed by no one. */
export function fixtureBeacon(round: Round): BeaconValue {
  const signature = `${hashOf(`rxn giveaway fixture beacon ${round.month}`)}${hashOf(round.month).slice(0, 32)}`;
  return { round: round.beacon.round, randomness: createHash('sha256').update(Buffer.from(signature, 'hex')).digest('hex'), signature };
}

let built: Promise<GiveawayStore> | null = null;

/**
 * The store of a machine of one's own: two months drawn (one place passed on), last month frozen and waiting for its
 * draw once its freeze's window has shut — inside the window it waits for the operator's press, as the console's reminder
 * shows — and this month open; made once per process.
 */
export function fixtureStore(now: number = Date.now()): Promise<GiveawayStore> {
  built ??= (async () => {
    const store = redisGiveawayStore(memoryRedis().call, 'giveaway:fixtures:');
    const month = monthOf(now);
    const [oldest, older, last] = [monthBefore(month, 3), monthBefore(month, 2), monthBefore(month, 1)];
    const drawn = async (m: string, prize: string, salt: number) => {
      const round = await seedRound(store, m, now, prize, salt);
      await freezeRound(store, m, freezesAt(round) + 5 * 60_000);
      return drawRound(store, m, fixtureBeacon(round), drandTimeOf(round.beacon.round) + 10 * 3_600_000, () => true);
    };
    const declined = await drawn(oldest, '50 USDC', 7);
    // A winner who declined the prize in a reply on X: the link to it stands beside the place passed on.
    if (declined.ok && declined.round.draw) {
      const first = declined.round.draw.places[0]!.handle;
      const out = declined.round.draw.at + 2 * DAY_MS;
      await takeOut(store, oldest, first, 'declined', out, `https://x.com/${first}/status/${fixturePostId(out - 3 * 3_600_000)}`);
    }
    const passed = await drawn(older, '100 USDC', 8);
    // A winner who never answered: the place passed to the next one drawn, as the protocol shows.
    if (passed.ok && passed.round.draw) await takeOut(store, older, passed.round.draw.places[0]!.handle, 'answer', passed.round.draw.at + 8 * DAY_MS);
    const frozen = await seedRound(store, last, now, '100 USDC', 11);
    if (freezeByOf(frozen.beacon.round) <= now) await freezeRound(store, last, freezesAt(frozen) + 5 * 60_000);
    await seedRound(store, month, now, null, 13);
    return store;
  })();
  return built;
}

/** For the tests: forget the store made, so the next one starts again. */
export function resetFixtures(): void {
  built = null;
}
