/**
 * A month's giveaway as it is kept: the round, the pastes that entered people, and its protocol — every step
 * from the opening (the seed's hash and the beacon's round named) through the freeze (the list's hash) and the draw (the
 * seed and the beacon opened) to the last place passed on, each note carrying the hash of the one before, so a note
 * changed or taken out afterwards breaks every hash after it. The notes are facts with no words: each page says them in
 * its own language.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { canonicalJson } from '../../engine/canonical-json.ts';
import { BEACON, beaconRoundOf, DAY, DRAND, HANDLE, HEX64, hashOf, MONTH, SEED, WINNERS_MAX, type Place } from '../../engine/giveaway.ts';

/** Why an account is out — the protocol says one of these, never words someone typed. */
export const OUT_REASONS = ['rules', 'accounts', 'country', 'staff', 'answer', 'declined'] as const;
export type OutReason = (typeof OUT_REASONS)[number];
/** Before the list freezes: an account that broke the rules, ran more than one account, lives where it does not run, or is RXN's. */
export const BEFORE_DRAW: ReadonlySet<OutReason> = new Set(['rules', 'accounts', 'country', 'staff']);
/**
 * After the draw a winner is out only for what anyone can check on X: no answer in 7 days, the prize declined, or a
 * country where the giveaway does not run in their own words.
 */
export const AFTER_DRAW: ReadonlySet<OutReason> = new Set(['answer', 'declined', 'country']);
/**
 * After the draw these take a winner out only with the winner's own words: a link to their post or reply on X, made after
 * the round opened, kept in the round and its protocol and shown beside the place that passed on. «No answer» needs
 * none — the 7 days are its proof.
 */
export const PROOF_REASONS: ReadonlySet<OutReason> = new Set(['declined', 'country']);

export type Out = Readonly<{
  handle: string;
  reason: OutReason;
  at: number;
  /** After the draw: the place it held. */
  place: number | null;
  /** After the draw, for a reason in `PROOF_REASONS`: the winner's own post or reply on X that says it. */
  proof: string | null;
}>;

/** A post's link as the protocol keeps it: x.com, the author's handle in lower case, the post's number. */
const PROOF = /^https:\/\/x\.com\/([a-z0-9_]{1,15})\/status\/(\d{1,25})$/;
const X_HOSTS: ReadonlySet<string> = new Set(['x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com']);

/**
 * A link to a post or reply on X with `handle` in its path — as X shares it, with or without its scheme, from
 * twitter.com too, with anything after the post's number — kept as `https://x.com/<handle>/status/<number>`; or null: a
 * post under another account's name, a profile, a search, a link anywhere but X. X opens a post by its number whatever
 * name stands in the path, so the author and the words are what anyone who opens it sees; its time is read from the
 * number (`proofAgeOf`).
 */
export function proofOf(raw: unknown, handle: string): string | null {
  if (typeof raw !== 'string' || !HANDLE.test(handle)) return null;
  const text = raw.trim();
  if (text === '' || text.length > 300 || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || url.port || !X_HOSTS.has(url.hostname.toLowerCase())) return null;
  const m = /^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{1,25})(?:\/.*)?$/.exec(url.pathname);
  if (!m || m[1]!.toLowerCase() !== handle) return null;
  return `https://x.com/${handle}/status/${m[2]}`;
}

/** Whether a kept link is a post of that handle, as `proofOf` keeps it. */
const proofHolds = (v: unknown, handle: string): v is string => typeof v === 'string' && PROOF.exec(v)?.[1] === handle;

/** X's epoch, in ms: a post's number (a snowflake) carries the milliseconds since it above its low 22 bits. */
export const X_EPOCH_MS = 1288834974657n;

/**
 * When a post on X was made, read from its number alone — nothing is read from X: `(number >> 22) + X's epoch`, in ms.
 * Takes the number or a link as `proofOf` keeps it; null for anything else. A number from before X's snowflakes (late
 * 2010) reads as a moment in 2010.
 */
export function postTimeOf(idOrLink: string): number | null {
  const id = /^\d{1,25}$/.test(idOrLink) ? idOrLink : PROOF.exec(idOrLink)?.[2];
  return id ? Number((BigInt(id) >> 22n) + X_EPOCH_MS) : null;
}

/**
 * Whether a post could be the winner's words about this round: made from the moment the round opened (`openedAt`, when
 * its seed's hash went public) — `old` before that — and not after `now`, which no real post's number says (`ahead`).
 * Null: it could.
 */
export function proofAgeOf(link: string, openedAt: number, now: number): 'old' | 'ahead' | null {
  const made = postTimeOf(link);
  if (made === null || made < openedAt) return 'old';
  return made > now ? 'ahead' : null;
}

/** The beacon a round names when it opens: drand's chain and the round whose randomness the draw reads. */
export type Beacon = Readonly<{ chain: string; round: number }>;

/** A drand round as drand publishes it: its randomness is SHA-256 of its signature. */
export type BeaconValue = Readonly<{ round: number; randomness: string; signature: string }>;

/** The list as it froze: its size and hash, public from this moment. */
export type Frozen = Readonly<{ at: number; entries: number; accounts: number; listHash: string }>;

export type Draw = Readonly<{
  at: number;
  /** Entries and accounts the list held. */
  entries: number;
  accounts: number;
  listHash: string;
  /** Opened at the draw: its hash is the round's commit. */
  seed: string;
  /** The named drand round, as drand published it. */
  beacon: BeaconValue;
  /** Winners first, then the alternates, in order; more may be drawn later by the same formula. */
  places: readonly Place[];
}>;

export type Round = Readonly<{
  v: 2;
  month: string;
  from: string;
  to: string;
  winners: number;
  prize: string | null;
  commit: string;
  beacon: Beacon;
  openedAt: number;
  frozen: Frozen | null;
  draw: Draw | null;
  out: readonly Out[];
}>;

/** One paste: the day it entered, who it entered, what it did not, and whether it was taken back. */
export type Batch = Readonly<{ n: number; day: string; at: number; added: readonly string[]; repeats: number; skipped: number; undone: number | null }>;

export type NoteBody =
  | Readonly<{ kind: 'open'; from: string; to: string; winners: number; commit: string; /** The drand round named; absent only in a round opened before beacons. */ beacon?: number }>
  | Readonly<{ kind: 'prize'; prize: string | null }>
  | Readonly<{ kind: 'entries'; day: string; batch: number; added: number; repeats: number }>
  | Readonly<{ kind: 'undo'; batch: number; removed: number }>
  | Readonly<{ kind: 'out'; handle: string; reason: OutReason; place: number | null; /** The winner's own post that says it; absent when none was needed. */ proof?: string }>
  | Readonly<{ kind: 'back'; handle: string }>
  | Readonly<{ kind: 'freeze'; entries: number; accounts: number; listHash: string }>
  | Readonly<{ kind: 'draw'; entries: number; accounts: number; listHash: string; seed: string; drand: number; beacon: string; places: readonly string[] }>
  | Readonly<{ kind: 'more'; place: number; handle: string }>;

export type Note = NoteBody & Readonly<{ n: number; at: number; prev: string; hash: string }>;

export const GENESIS = '0'.repeat(64);

/** A note's hash: SHA-256 of its canonical JSON (RFC 8785) without the hash itself. */
export function noteHashOf(note: Omit<Note, 'hash'>): string {
  return hashOf(canonicalJson(note));
}

/** The next note after `last`. */
export function nextNote(last: Note | null, body: NoteBody, at: number): Note {
  const head = { ...body, n: (last?.n ?? 0) + 1, at, prev: last?.hash ?? GENESIS } as Omit<Note, 'hash'>;
  return { ...head, hash: noteHashOf(head) } as Note;
}

/** Whether a protocol holds: numbered from 1, each note pointing at the one before and hashed as it says. */
export function chainHolds(notes: readonly Note[]): boolean {
  let prev = GENESIS;
  for (const [i, note] of notes.entries()) {
    const { hash, ...head } = note;
    if (note.n !== i + 1 || note.prev !== prev || noteHashOf(head as Omit<Note, 'hash'>) !== hash) return false;
    prev = hash;
  }
  return true;
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v: unknown, min = 0): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min;
const isHandle = (v: unknown): v is string => typeof v === 'string' && HANDLE.test(v);
const isDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v);
const isReason = (v: unknown): v is OutReason => typeof v === 'string' && (OUT_REASONS as readonly string[]).includes(v);

function placeOf(v: unknown): Place | null {
  if (!isObj(v) || !isInt(v.place, 1) || !isHandle(v.handle) || !isInt(v.index) || !isInt(v.of, 1) || v.index >= v.of) return null;
  return { place: v.place, handle: v.handle, index: v.index, of: v.of };
}

function outOf(v: unknown): Out | null {
  if (!isObj(v) || !isHandle(v.handle) || !isReason(v.reason) || !isInt(v.at)) return null;
  if (v.place !== null && !isInt(v.place, 1)) return null;
  // Kept before proofs were asked: no proof. One kept is a post of that very account, or the round does not read.
  if (v.proof !== undefined && v.proof !== null && !proofHolds(v.proof, v.handle)) return null;
  return { handle: v.handle, reason: v.reason, at: v.at, place: v.place as number | null, proof: (v.proof as string | null | undefined) ?? null };
}

function beaconValueOf(v: unknown): BeaconValue | null {
  if (!isObj(v) || !isInt(v.round, 1) || typeof v.randomness !== 'string' || !BEACON.test(v.randomness) || typeof v.signature !== 'string' || !/^[0-9a-f]{96}$/.test(v.signature)) return null;
  return { round: v.round, randomness: v.randomness, signature: v.signature };
}

function frozenOf(v: unknown): Frozen | null {
  if (!isObj(v) || !isInt(v.at) || !isInt(v.entries, 1) || !isInt(v.accounts, 1) || typeof v.listHash !== 'string' || !HEX64.test(v.listHash)) return null;
  return { at: v.at, entries: v.entries, accounts: v.accounts, listHash: v.listHash };
}

/**
 * A round as kept. A round opened before beacons (`v: 1`) and not drawn reads with the beacon the rule names for its days
 * and no freeze yet — the same round the opening would have named; one drawn by the old formula does not read at all.
 */
export function parseRound(v: unknown): Round | null {
  if (!isObj(v) || (v.v !== 1 && v.v !== 2) || typeof v.month !== 'string' || !MONTH.test(v.month) || !isDay(v.from) || !isDay(v.to)) return null;
  if (!isInt(v.winners, 1) || v.winners > WINNERS_MAX || typeof v.commit !== 'string' || !HEX64.test(v.commit) || !isInt(v.openedAt)) return null;
  if (v.prize !== null && typeof v.prize !== 'string') return null;
  let beacon: Beacon;
  let frozen: Frozen | null = null;
  if (v.v === 1) {
    if (v.draw !== null) return null;
    beacon = { chain: DRAND.chain, round: beaconRoundOf({ from: v.from, to: v.to }) };
  } else {
    const b = v.beacon;
    if (!isObj(b) || typeof b.chain !== 'string' || !HEX64.test(b.chain) || !isInt(b.round, 1)) return null;
    beacon = { chain: b.chain, round: b.round };
    if (v.frozen !== null) {
      frozen = frozenOf(v.frozen);
      if (!frozen) return null;
    }
  }
  let draw: Draw | null = null;
  if (v.draw !== null) {
    const d = v.draw;
    if (!isObj(d) || !isInt(d.at) || !isInt(d.entries) || !isInt(d.accounts) || typeof d.listHash !== 'string' || !HEX64.test(d.listHash) || typeof d.seed !== 'string' || !SEED.test(d.seed) || !Array.isArray(d.places)) return null;
    const value = beaconValueOf(d.beacon);
    const places = d.places.map(placeOf);
    if (!value || places.some((p) => p === null)) return null;
    draw = { at: d.at, entries: d.entries, accounts: d.accounts, listHash: d.listHash, seed: d.seed, beacon: value, places: places as Place[] };
  }
  const out = Array.isArray(v.out) ? v.out.map(outOf) : null;
  if (!out || out.some((o) => o === null)) return null;
  return { v: 2, month: v.month, from: v.from, to: v.to, winners: v.winners, prize: v.prize as string | null, commit: v.commit, beacon, openedAt: v.openedAt, frozen, draw, out: out as Out[] };
}

export function parseBatch(v: unknown): Batch | null {
  if (!isObj(v) || !isInt(v.n, 1) || !isDay(v.day) || !isInt(v.at) || !Array.isArray(v.added) || !v.added.every(isHandle) || !isInt(v.repeats) || !isInt(v.skipped)) return null;
  if (v.undone !== null && !isInt(v.undone)) return null;
  return { n: v.n, day: v.day, at: v.at, added: v.added as string[], repeats: v.repeats, skipped: v.skipped, undone: v.undone as number | null };
}

function bodyOf(v: Record<string, unknown>): NoteBody | null {
  switch (v.kind) {
    case 'open': {
      if (!isDay(v.from) || !isDay(v.to) || !isInt(v.winners, 1) || typeof v.commit !== 'string' || !HEX64.test(v.commit)) return null;
      if (v.beacon !== undefined && !isInt(v.beacon, 1)) return null;
      // The note's hash covers exactly the fields it was written with: no beacon is added to one written without it.
      return { kind: 'open', from: v.from, to: v.to, winners: v.winners, commit: v.commit, ...(v.beacon !== undefined ? { beacon: v.beacon as number } : {}) };
    }
    case 'prize':
      return v.prize === null || typeof v.prize === 'string' ? { kind: 'prize', prize: v.prize as string | null } : null;
    case 'entries':
      return isDay(v.day) && isInt(v.batch, 1) && isInt(v.added) && isInt(v.repeats) ? { kind: 'entries', day: v.day, batch: v.batch, added: v.added, repeats: v.repeats } : null;
    case 'undo':
      return isInt(v.batch, 1) && isInt(v.removed) ? { kind: 'undo', batch: v.batch, removed: v.removed } : null;
    case 'out': {
      if (!isHandle(v.handle) || !isReason(v.reason) || (v.place !== null && !isInt(v.place, 1))) return null;
      if (v.proof !== undefined && !proofHolds(v.proof, v.handle)) return null;
      // As with the opening's beacon: the hash covers exactly the fields written, so no proof is added to a note without one.
      return { kind: 'out', handle: v.handle, reason: v.reason, place: v.place as number | null, ...(v.proof !== undefined ? { proof: v.proof as string } : {}) };
    }
    case 'back':
      return isHandle(v.handle) ? { kind: 'back', handle: v.handle } : null;
    case 'freeze':
      return isInt(v.entries, 1) && isInt(v.accounts, 1) && typeof v.listHash === 'string' && HEX64.test(v.listHash) ? { kind: 'freeze', entries: v.entries, accounts: v.accounts, listHash: v.listHash } : null;
    case 'draw':
      return isInt(v.entries) &&
        isInt(v.accounts) &&
        typeof v.listHash === 'string' &&
        HEX64.test(v.listHash) &&
        typeof v.seed === 'string' &&
        SEED.test(v.seed) &&
        isInt(v.drand, 1) &&
        typeof v.beacon === 'string' &&
        BEACON.test(v.beacon) &&
        Array.isArray(v.places) &&
        v.places.every(isHandle)
        ? { kind: 'draw', entries: v.entries, accounts: v.accounts, listHash: v.listHash, seed: v.seed, drand: v.drand, beacon: v.beacon, places: v.places as string[] }
        : null;
    case 'more':
      return isInt(v.place, 1) && isHandle(v.handle) ? { kind: 'more', place: v.place, handle: v.handle } : null;
    default:
      return null;
  }
}

export function parseNote(v: unknown): Note | null {
  if (!isObj(v) || !isInt(v.n, 1) || !isInt(v.at) || typeof v.prev !== 'string' || !HEX64.test(v.prev) || typeof v.hash !== 'string' || !HEX64.test(v.hash)) return null;
  const body = bodyOf(v);
  return body ? ({ ...body, n: v.n, at: v.at, prev: v.prev, hash: v.hash } as Note) : null;
}
