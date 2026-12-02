/**
 * What can be done to a month's giveaway, each step under the round's lock and written into its protocol:
 * open a round (its seed made here, only its hash shown, the beacon's drand round named), set the prize, enter a day's
 * pasted handles, take a paste back, take an account out or back in — all only while the list is open — freeze the list,
 * draw with the beacon once drand has published it, take a winner out for a reason anyone can check, draw one more
 * place. RXN's console calls these; nothing here reads X or posts anything.
 *
 * Whoever runs the round knows the seed from the start. What keeps them from steering it: the list stops changing at
 * the freeze — by the clock, written or not — and the draw also reads a drand round no one knows until after that.
 *
 * A step reads the clock again inside the lock, right before it writes (`clock`): a step asked a moment before the freeze
 * that only got its lock or its reads after it writes nothing. A paste goes in, or is taken back, in one script that
 * writes only while the lock is still the step's own — a lock that ran out halfway is never written past.
 *
 * Every refusal is a word of `Why`, so the console says it in its own language.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { randomBytes } from 'node:crypto';
import {
  accountsOf,
  addOf,
  ALTERNATES,
  ANSWER_MS,
  beaconRoundOf,
  commitOf,
  dayOfMs,
  dayTakes,
  DRAND,
  drandTimeOf,
  drawOf,
  freezeByOf,
  freezesAt,
  entryKey,
  handleOf,
  handlesOf,
  hashOf,
  listOf,
  listOpen,
  listText,
  MONTH,
  PASTE_MAX,
  seedOpens,
  windowOk,
  winnersOf,
  WINNERS_MAX,
  wonAt,
  type Window,
} from '../../engine/giveaway.ts';
import { OFFICIAL } from '../official.ts';
import { beaconHolds } from './drand.ts';
import { prizeLabelOf } from './flag.ts';
import { AFTER_DRAW, BEFORE_DRAW, nextNote, OUT_REASONS, PROOF_REASONS, proofAgeOf, proofOf, type BeaconValue, type Batch, type Note, type NoteBody, type OutReason, type Round } from './round.ts';
import type { GiveawayStore } from './store.ts';

/** The accounts RXN runs: never entered, whoever pastes them. */
export const RXN_HANDLES: ReadonlySet<string> = new Set([OFFICIAL.x.handle.slice(1).toLowerCase(), 'rxn_wire']);

const LOCK_MS = 15_000;

export type Why =
  | 'busy'
  | 'month'
  | 'window'
  | 'past'
  | 'winners'
  | 'prize'
  | 'exists'
  | 'none'
  | 'drawn'
  | 'day'
  | 'empty'
  | 'tooMany'
  | 'batch'
  | 'undone'
  | 'handle'
  | 'reason'
  | 'proof'
  | 'proofOld'
  | 'proofAhead'
  | 'already'
  | 'notOut'
  | 'noPlace'
  | 'early'
  | 'open'
  | 'frozen'
  | 'notYet'
  | 'late'
  | 'lateFreeze'
  | 'notFrozen'
  | 'beaconSoon'
  | 'beacon'
  | 'noEntries'
  | 'seed'
  | 'list'
  | 'full'
  | 'hasEntries';

export type Fail = Readonly<{ ok: false; why: Why }>;
export type Done<T extends object = {}> = Readonly<{ ok: true } & T> | Fail;

const no = (why: Why): Fail => ({ ok: false, why });

/** One step at a time on a round: its lock, the step (which may hand the lock's token on to a write), the lock let go. */
async function locked<T>(store: GiveawayStore, month: string, step: (token: string) => Promise<T>): Promise<T | Fail> {
  const token = await store.lock(month, LOCK_MS);
  if (!token) return no('busy');
  try {
    return await step(token);
  } finally {
    await store.unlock(month, token).catch(() => undefined);
  }
}

/** A step's clock: the moment it was asked, moved on by the time the step has taken since — in production, `Date.now()`. */
export const clockFrom = (now: number, real: () => number = Date.now): (() => number) => {
  const started = real();
  return () => now + (real() - started);
};

async function note(store: GiveawayStore, month: string, body: NoteBody, at: number): Promise<void> {
  const notes = await store.notes(month);
  await store.pushNote(month, nextNote(notes.at(-1) ?? null, body, at));
}

/** Accounts out before the draw: their entries stay out of the list. */
export const shutOf = (round: Round): Set<string> => new Set([...RXN_HANDLES, ...round.out.filter((o) => o.place === null).map((o) => o.handle)]);

/** The list the draw reads now: every entry, accounts out before the draw and RXN's own left out. */
export const roundList = (round: Round, entries: ReadonlyMap<string, number>): string[] => listOf(entries.keys(), shutOf(round));

/** Whether the round's list is shut: frozen or drawn in writing, or past the freeze's moment by the clock. */
const shut = (round: Round, now: number): boolean => !listOpen(round, round.frozen !== null || round.draw !== null, now);

export type OpenAsk = Readonly<{ month: string; from: string; to: string; winners: number; prize: string | null }>;

/**
 * A new round: a fresh seed kept apart, its hash the commit shown from this moment, and the beacon named — the drand
 * round the rule gives for its days (`beaconRoundOf`). Its first day is today at the earliest — no day may take entries
 * before the commit and the beacon are public — and every day is inside its month.
 */
export async function openRound(store: GiveawayStore, ask: OpenAsk, now: number, random: (n: number) => Buffer = randomBytes): Promise<Done<{ round: Round }>> {
  if (!MONTH.test(ask.month)) return no('month');
  const w: Window = { from: ask.from, to: ask.to };
  if (!windowOk(ask.month, w)) return no('window');
  if (ask.from < dayOfMs(now)) return no('past');
  if (!Number.isInteger(ask.winners) || ask.winners < 1 || ask.winners > WINNERS_MAX) return no('winners');
  const prize = ask.prize === null || ask.prize.trim() === '' ? null : prizeLabelOf(ask.prize);
  if (ask.prize !== null && ask.prize.trim() !== '' && prize === null) return no('prize');
  return locked(store, ask.month, async () => {
    const seed = random(32).toString('hex');
    const beacon = { chain: DRAND.chain, round: beaconRoundOf(w) };
    const round: Round = { v: 2, month: ask.month, from: w.from, to: w.to, winners: ask.winners, prize, commit: commitOf(seed), beacon, openedAt: now, frozen: null, draw: null, out: [] };
    if (!(await store.create(round, seed))) return no('exists');
    await note(store, round.month, { kind: 'open', from: round.from, to: round.to, winners: round.winners, commit: round.commit, beacon: beacon.round }, now);
    if (prize) await note(store, round.month, { kind: 'prize', prize }, now);
    return { ok: true, round } as const;
  });
}

/** The prize's label, until the draw; empty — the page says it is announced on X. */
export async function setPrize(store: GiveawayStore, month: string, raw: string, now: number, clock: () => number = clockFrom(now)): Promise<Done> {
  const prize = raw.trim() === '' ? null : prizeLabelOf(raw);
  if (raw.trim() !== '' && prize === null) return no('prize');
  return locked(store, month, async () => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.draw) return no('drawn');
    // From the freeze the prize stands: once the beacon is out the winner is known before the draw is written.
    if (round.frozen || clock() >= freezesAt(round)) return no('frozen');
    await store.putRound({ ...round, prize });
    await note(store, month, { kind: 'prize', prize }, now);
    return { ok: true } as const;
  });
}

export type Entered = Readonly<{ added: readonly string[]; repeats: readonly string[]; shut: readonly string[]; skipped: readonly string[]; batch: number }>;

/**
 * A day's pasted handles: one entry per account a day, only while the list is open. Lines that are not @handles alone
 * are skipped and named back; an account RXN runs or one taken out is not entered; a handle already in that day is a
 * repeat — whoever pasted it first holds the entry (`HSETNX`), so two pastes at once never enter one twice. The whole
 * paste is one write, after the clock is read again: nothing goes in from the freeze's moment on.
 */
export async function addEntries(store: GiveawayStore, month: string, day: string, text: string, now: number, clock: () => number = clockFrom(now)): Promise<Done<Entered>> {
  const { handles, skipped } = handlesOf(text);
  if (handles.length === 0) return no('empty');
  if (handles.length > PASTE_MAX) return no('tooMany');
  return locked(store, month, async (token) => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.draw) return no('drawn');
    if (shut(round, now)) return no('frozen');
    if (!dayTakes(round, day, false, now)) return no('day');
    const [entries, batches] = await Promise.all([store.entries(month), store.batches(month)]);
    const n = (batches.at(-1)?.n ?? 0) + 1;
    // Keys already held by this paste's number are a paste sent again after its answer was lost: no paste of that number
    // was written, so they are this paste's own — entered, never repeats (the script gives them back too).
    const planned = addOf(new Set([...entries].filter(([, by]) => by !== n).map(([k]) => k)), day, handles, shutOf(round));
    if (clock() >= freezesAt(round)) return no('frozen');
    const keys = await store.enter(month, planned.added.map((h) => entryKey(day, h)), n, token);
    if (!keys) return no('busy');
    const added = keys.map((k) => k.slice(k.indexOf(' ') + 1));
    const lost = planned.added.filter((h) => !added.includes(h));
    const repeats = [...planned.repeats, ...lost];
    const batch: Batch = { n, day, at: now, added, repeats: repeats.length, skipped: skipped.length, undone: null };
    await store.putBatch(month, batch);
    await note(store, month, { kind: 'entries', day, batch: n, added: added.length, repeats: repeats.length }, now);
    return { ok: true, added, repeats, shut: planned.shut, skipped, batch: n } as const;
  });
}

/** A paste taken back whole, while the list is open: its entries go, the protocol keeps both. */
export async function undoBatch(store: GiveawayStore, month: string, n: number, now: number, clock: () => number = clockFrom(now)): Promise<Done<{ removed: number }>> {
  return locked(store, month, async (token) => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.draw) return no('drawn');
    if (shut(round, now)) return no('frozen');
    const batch = (await store.batches(month)).find((b) => b.n === n);
    if (!batch) return no('batch');
    if (batch.undone !== null) return no('undone');
    if (clock() >= freezesAt(round)) return no('frozen');
    const removed = await store.unenter(month, batch.added.map((h) => entryKey(batch.day, h)), n, token);
    if (removed === null) return no('busy');
    await store.putBatch(month, { ...batch, undone: now });
    await note(store, month, { kind: 'undo', batch: n, removed }, now);
    return { ok: true, removed } as const;
  });
}

/** When each place was drawn: the draw's own places at the draw, each one more at its note. */
export function drawnAtOf(round: Round, notes: readonly Note[]): Map<string, number> {
  const d = round.draw;
  const at = new Map<string, number>();
  if (!d) return at;
  for (const p of d.places) at.set(p.handle, d.at);
  for (const n of notes) if (n.kind === 'more') at.set(n.handle, n.at);
  return at;
}

/**
 * An account out, with one of the reasons. Before the draw — only while the list is open — its entries leave the list,
 * for breaking the rules, more than one account, a closed country or being RXN's. After the draw only a winner goes
 * out, and only for what anyone can check on X: no answer for 7 days since they came to hold the place, or — with a link
 * to the winner's own post or reply on X that says so (`proof`, `PROOF_REASONS`), made after the round opened by the time
 * its number carries — the prize declined or a closed country; the place passes to the next place drawn, and the link is
 * kept in the round and its protocol for anyone.
 */
export async function takeOut(
  store: GiveawayStore,
  month: string,
  raw: string,
  reason: string,
  now: number,
  proof = '',
  clock: () => number = clockFrom(now),
): Promise<Done<{ place: number | null; proof: string | null }>> {
  const handle = handleOf(raw);
  if (!handle) return no('handle');
  if (!(OUT_REASONS as readonly string[]).includes(reason)) return no('reason');
  const why = reason as OutReason;
  return locked(store, month, async () => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.out.some((o) => o.handle === handle)) return no('already');
    let place: number | null = null;
    let link: string | null = null;
    const d = round.draw;
    if (d) {
      if (!AFTER_DRAW.has(why)) return no('reason');
      const outs = round.out.filter((o) => o.place !== null);
      const won = winnersOf(d.places, round.winners, new Set(outs.map((o) => o.handle))).won;
      const p = won.find((x) => x.handle === handle);
      if (!p) return no('noPlace');
      if (why === 'answer') {
        const since = wonAt(d.places, round.winners, outs, drawnAtOf(round, await store.notes(month))).get(handle) ?? d.at;
        if (now < since + ANSWER_MS) return no('early');
      }
      if (PROOF_REASONS.has(why)) {
        link = proofOf(proof, handle);
        if (!link) return no('proof');
        // The post's time is in its number: words from before this round opened are not about it, and none is made after now.
        const age = proofAgeOf(link, round.openedAt, now);
        if (age === 'old') return no('proofOld');
        if (age === 'ahead') return no('proofAhead');
      }
      place = p.place;
    } else {
      if (!BEFORE_DRAW.has(why)) return no('reason');
      if (shut(round, now) || clock() >= freezesAt(round)) return no('frozen');
    }
    await store.putRound({ ...round, out: [...round.out, { handle, reason: why, at: now, place, proof: link }] });
    await note(store, month, { kind: 'out', handle, reason: why, place, ...(link ? { proof: link } : {}) }, now);
    return { ok: true, place, proof: link } as const;
  });
}

/** An account taken out by mistake, back in — only while the list is open, and the protocol keeps both. */
export async function bringBack(store: GiveawayStore, month: string, raw: string, now: number, clock: () => number = clockFrom(now)): Promise<Done> {
  const handle = handleOf(raw);
  if (!handle) return no('handle');
  return locked(store, month, async () => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.draw) return no('drawn');
    if (shut(round, now)) return no('frozen');
    if (!round.out.some((o) => o.handle === handle)) return no('notOut');
    if (clock() >= freezesAt(round)) return no('frozen');
    await store.putRound({ ...round, out: round.out.filter((o) => o.handle !== handle) });
    await note(store, month, { kind: 'back', handle }, now);
    return { ok: true } as const;
  });
}

/**
 * The list frozen in writing, from the freeze's moment (`freezesAt`): its size and hash go into the round and the
 * protocol, and the list is public from now — before the beacon is out. Late or not, it is the list as the clock froze
 * it: nothing could change after that moment.
 *
 * The clock is read inside the lock, as every step that writes reads it: a press a moment before the limit that only got
 * its lock or its list after it is `late`, and the freeze is dated by the clock at its write, not by the press.
 */
export async function freezeRound(store: GiveawayStore, month: string, now: number, clock: () => number = clockFrom(now)): Promise<Done<{ round: Round }>> {
  return locked(store, month, async () => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.draw) return no('drawn');
    if (round.frozen) return no('frozen');
    const by = freezeByOf(round.beacon.round);
    const asked = clock();
    if (asked < freezesAt(round)) return no('notYet');
    if (asked >= by) return no('late');
    const lines = roundList(round, await store.entries(month));
    if (lines.length === 0) return no('noEntries');
    const at = clock();
    if (at >= by) return no('late');
    const frozen = { at, entries: lines.length, accounts: accountsOf(lines), listHash: hashOf(listText(lines)) };
    const next: Round = { ...round, frozen };
    await store.putRound(next);
    await note(store, month, { kind: 'freeze', entries: frozen.entries, accounts: frozen.accounts, listHash: frozen.listHash }, at);
    return { ok: true, round: next } as const;
  });
}

/**
 * The draw, once the list is frozen and the named drand round is out: the beacon is checked as drand's (its signature
 * against drand's key — whoever fetched or pasted it), the seed against the commit, the list against the hash it froze
 * with; then the winners and `ALTERNATES` more places are drawn by the formula (`engine/giveaway.ts`) and the seed and
 * the beacon go into the protocol.
 */
export async function drawRound(
  store: GiveawayStore,
  month: string,
  beacon: BeaconValue | null,
  now: number,
  holds: (b: BeaconValue) => boolean = beaconHolds,
): Promise<Done<{ round: Round }>> {
  return locked(store, month, async () => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.draw) return no('drawn');
    const frozen = round.frozen;
    if (!frozen) return no('notFrozen');
    if (frozen.at >= freezeByOf(round.beacon.round)) return no('lateFreeze');
    if (now < drandTimeOf(round.beacon.round)) return no('beaconSoon');
    if (!beacon || beacon.round !== round.beacon.round || !holds(beacon)) return no('beacon');
    const [seed, entries] = await Promise.all([store.seed(month), store.entries(month)]);
    if (!seed || !seedOpens(seed, round.commit)) return no('seed');
    const lines = roundList(round, entries);
    if (hashOf(listText(lines)) !== frozen.listHash) return no('list');
    const places = drawOf(seed, beacon.randomness, lines, round.winners + ALTERNATES);
    const drawn: Round = { ...round, draw: { at: now, entries: frozen.entries, accounts: frozen.accounts, listHash: frozen.listHash, seed, beacon, places } };
    await store.putRound(drawn);
    await note(store, month, { kind: 'draw', entries: frozen.entries, accounts: frozen.accounts, listHash: frozen.listHash, seed, drand: beacon.round, beacon: beacon.randomness, places: places.map((p) => p.handle) }, now);
    return { ok: true, round: drawn } as const;
  });
}

/** One more place by the same formula, only while the winners' places are not all filled by accounts still in. */
export async function drawMore(store: GiveawayStore, month: string, now: number): Promise<Done<{ place: number; handle: string }>> {
  return locked(store, month, async () => {
    const round = await store.round(month);
    if (!round) return no('none');
    const d = round.draw;
    if (!d) return no('open');
    if (winnersOf(d.places, round.winners, new Set(round.out.map((o) => o.handle))).short === 0) return no('full');
    const lines = roundList(round, await store.entries(month));
    if (hashOf(listText(lines)) !== d.listHash) return no('list');
    const next = drawOf(d.seed, d.beacon.randomness, lines, d.places.length + 1)[d.places.length];
    if (!next) return no('full');
    await store.putRound({ ...round, draw: { ...d, places: [...d.places, next] } });
    await note(store, month, { kind: 'more', place: next.place, handle: next.handle }, now);
    return { ok: true, place: next.place, handle: next.handle } as const;
  });
}

/** A round opened by mistake, taken away whole — only while it has no entry and no draw. */
export async function removeRound(store: GiveawayStore, month: string): Promise<Done> {
  return locked(store, month, async () => {
    const round = await store.round(month);
    if (!round) return no('none');
    if (round.draw) return no('drawn');
    if ((await store.entries(month)).size > 0) return no('hasEntries');
    await store.remove(month);
    return { ok: true } as const;
  });
}
