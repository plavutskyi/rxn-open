/**
 * The monthly giveaway on X: which entries a pasted list of handles makes — one per account a day — and a draw
 * anyone can check without trusting RXN's server. RXN reads nothing from X: the list is pasted by hand from the giveaway
 * post's reposts and replies, and the draw only ever reads that list.
 *
 * The draw, in full (the page prints the same):
 *
 *   seed      64 hex digits (32 random bytes), made when the round is opened and kept secret until the draw
 *   commit    = SHA-256(seed)                                  published before the round opens
 *   beacon    the randomness of drand's quicknet round R (League of Entropy), R named when the giveaway opens: the
 *             earliest drand round published `BEACON_GAP_MS` after the list freezes, so no one — RXN included — knows it
 *             while the list may still change
 *   list      = each entry as «YYYY-MM-DD handle», sorted, joined by «\n» (no newline at the end), frozen
 *               `FREEZE_GRACE_MS` after the last day ends and published whole with its hash from that moment
 *   listHash  = SHA-256(list)
 *   place k   = h_k mod n_k, h_k = SHA-256(«seed:beacon:listHash:k») read as a 256-bit number (k = 1, 2, …), where n_k
 *               is how many entries of the list belong to accounts not drawn at an earlier place; the winner of place k
 *               is the account of the entry at that index, counted in the list's order with those accounts' entries
 *               left out
 *
 * Every hash is of the text's UTF-8 bytes, written as 64 lower-case hex digits. Whoever runs the round knows the seed
 * from the start, so the seed alone would let them pick a list that wins for someone; the beacon is what they cannot
 * know until the list is frozen and public. A seed whose hash is public before the first entry cannot be picked after
 * the list is known either. An account that entered on more days holds more entries; one account wins one place.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { sha256Hex } from './sha256.ts';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** An X handle as X allows it: 1–15 letters, digits or underscores. Kept lower case: X reads them so. */
export const HANDLE = /^[a-z0-9_]{1,15}$/;
/** A handle as it is pasted: with its @. */
const PASTED = /^@[A-Za-z0-9_]{1,15}$/;
export const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export const SEED = /^[0-9a-f]{64}$/;
export const HEX64 = /^[0-9a-f]{64}$/;
/** A drand beacon's randomness: SHA-256 of its signature, 64 lower-case hex digits. */
export const BEACON = /^[0-9a-f]{64}$/;

/** The most places a round gives: winners, before alternates. */
export const WINNERS_MAX = 10;
/** Places drawn after the winners, in order, to take a place a winner is out of. */
export const ALTERNATES = 3;
/** The longest list a paste may make: more is pasted in parts. */
export const PASTE_MAX = 2_000;

/** SHA-256 of a text, as 64 lower-case hex digits. */
export const hashOf = (text: string): string => sha256Hex(text).slice(2);

/** The hash published before a round opens. */
export const commitOf = (seed: string): string => hashOf(seed);

/** Whether a seed is the one a commit was made of. */
export const seedOpens = (seed: string, commit: string): boolean => SEED.test(seed) && commitOf(seed) === commit;

/** A handle from what was typed — with or without its @, any case — or null. */
export function handleOf(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const h = raw.trim().replace(/^@/, '').toLowerCase();
  return HANDLE.test(h) ? h : null;
}

/**
 * The handles a pasted text names. A line counts only when every word of it is an @handle (several on a line, split by
 * spaces or commas, are fine); a line with anything else — a display name, a bio, «Follow», a date — is skipped whole and
 * named back, so a mention inside a bio or a reply never becomes an entry. Each handle once, in the order first met.
 */
export function handlesOf(text: string): Readonly<{ handles: readonly string[]; skipped: readonly string[] }> {
  const handles: string[] = [];
  const seen = new Set<string>();
  const skipped: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const words = line.split(/[\s,;]+/).filter(Boolean);
    if (!words.every((w) => PASTED.test(w))) {
      skipped.push(line.slice(0, 80));
      continue;
    }
    for (const w of words) {
      const h = w.slice(1).toLowerCase();
      if (!seen.has(h)) {
        seen.add(h);
        handles.push(h);
      }
    }
  }
  return { handles, skipped };
}

/** An entry's key and its line of the list: the day, then the handle. */
export const entryKey = (day: string, handle: string): string => `${day} ${handle}`;

/** The day and handle of a key, or null. */
export function entryOf(key: string): Readonly<{ day: string; handle: string }> | null {
  const [day, handle, ...rest] = key.split(' ');
  return day && handle && rest.length === 0 && DAY.test(day) && HANDLE.test(handle) ? { day, handle } : null;
}

/**
 * What a day's paste adds: each handle at most once a day — a handle already entered that day, or twice in the paste, is
 * a repeat; an account RXN runs, or one taken out of the round, is not entered at all.
 */
export function addOf(
  entered: ReadonlySet<string>,
  day: string,
  handles: readonly string[],
  shut: ReadonlySet<string> = new Set(),
): Readonly<{ added: readonly string[]; repeats: readonly string[]; shut: readonly string[] }> {
  const added: string[] = [];
  const repeats: string[] = [];
  const out: string[] = [];
  const now = new Set<string>();
  for (const raw of handles) {
    const h = handleOf(raw);
    if (!h) continue;
    if (shut.has(h)) {
      if (!out.includes(h)) out.push(h);
      continue;
    }
    const key = entryKey(day, h);
    if (entered.has(key) || now.has(key)) repeats.push(h);
    else {
      now.add(key);
      added.push(h);
    }
  }
  return { added, repeats, shut: out };
}

/** The list the draw reads: every entry's line, accounts out of the round left out, sorted by code unit — no locale. */
export function listOf(keys: Iterable<string>, out: ReadonlySet<string> = new Set()): string[] {
  const lines = new Set<string>();
  for (const key of keys) {
    const e = entryOf(key);
    if (e && !out.has(e.handle)) lines.add(entryKey(e.day, e.handle));
  }
  return [...lines].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The list as the text its hash is taken over. */
export const listText = (lines: readonly string[]): string => lines.join('\n');

/** One place of a draw: its number, the account, and the index it fell on among how many entries. */
export type Place = Readonly<{ place: number; handle: string; index: number; of: number }>;

/** Place k's hash: SHA-256 of «seed:beacon:listHash:k». */
export const placeHashOf = (seed: string, beacon: string, listHash: string, k: number): string => hashOf(`${seed}:${beacon}:${listHash}:${k}`);

/**
 * The first `count` places of a draw, by the formula above — fewer when the list runs out of accounts. The same seed,
 * beacon and list give the same places for any count: a longer draw only adds places after these.
 */
export function drawOf(seed: string, beacon: string, lines: readonly string[], count: number): Place[] {
  if (!SEED.test(seed)) throw new Error('A seed is 64 lower-case hex digits.');
  if (!BEACON.test(beacon)) throw new Error('A beacon is 64 lower-case hex digits.');
  const listHash = hashOf(listText(lines));
  const places: Place[] = [];
  const drawn = new Set<string>();
  let left = lines.map((line) => line.slice(line.indexOf(' ') + 1));
  for (let k = 1; k <= count && left.length > 0; k += 1) {
    const index = Number(BigInt(`0x${placeHashOf(seed, beacon, listHash, k)}`) % BigInt(left.length));
    const handle = left[index]!;
    places.push({ place: k, handle, index, of: left.length });
    drawn.add(handle);
    left = left.filter((h) => !drawn.has(h));
  }
  return places;
}

/** How many different accounts a list holds. */
export const accountsOf = (lines: readonly string[]): number => new Set(lines.map((line) => line.slice(line.indexOf(' ') + 1))).size;

/**
 * The winners after the draw: the first `winners` places whose account is still in, in order — a place a winner is out
 * of (no answer in 7 days, the prize declined, a country where the giveaway does not run by their own word) passes to the
 * next place drawn. `short` — how many winners
 * the places drawn so far cannot fill.
 */
export function winnersOf(places: readonly Place[], winners: number, out: ReadonlySet<string>): Readonly<{ won: readonly Place[]; short: number }> {
  const won = places.filter((p) => !out.has(p.handle)).slice(0, winners);
  return { won, short: Math.max(0, winners - won.length) };
}

/** How long a winner has to answer: past it, «no answer» takes them out. */
export const ANSWER_MS = 7 * DAY_MS;

/**
 * When each account that holds a winner's place now came to hold it: the draw, an account out before it whose place
 * passed on, or one more place drawn. `drawnAt` — when each place was drawn; `outs` — accounts taken out after the draw.
 * «No answer» counts from this moment, never from the draw, for a place that passed on later.
 */
export function wonAt(
  places: readonly Place[],
  winners: number,
  outs: readonly Readonly<{ handle: string; at: number }>[],
  drawnAt: ReadonlyMap<string, number>,
): Map<string, number> {
  const since = new Map<string, number>();
  const times = [...new Set([...drawnAt.values(), ...outs.map((o) => o.at)])].sort((a, b) => a - b);
  for (const t of times) {
    const drawn = places.filter((p) => (drawnAt.get(p.handle) ?? Infinity) <= t);
    const out = new Set(outs.filter((o) => o.at <= t).map((o) => o.handle));
    for (const p of winnersOf(drawn, winners, out).won) if (!since.has(p.handle)) since.set(p.handle, t);
  }
  return since;
}

/** A round's days: from and to, both in, as UTC days. */
export type Window = Readonly<{ from: string; to: string }>;

/** The whole calendar month, UTC. */
export function monthWindow(month: string): Window {
  if (!MONTH.test(month)) throw new Error('A month is YYYY-MM.');
  const [y, m] = month.split('-').map(Number) as [number, number];
  const from = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { from, to };
}

/** The first moment of a day, and the first moment after a window: entries close then. */
export const dayStart = (day: string): number => Date.parse(`${day}T00:00:00Z`);
export const closesAt = (w: Window): number => dayStart(w.to) + DAY_MS;
export const dayOfMs = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * How long after the close the last day's entries may still be pasted — its reposts come in until midnight UTC and are
 * copied by hand — before the list freezes. From then on no entry goes in or out.
 */
export const FREEZE_GRACE_MS = 12 * HOUR_MS;
/** How long after the freeze the beacon comes out: time to publish the frozen list before anyone can know the beacon. */
export const BEACON_GAP_MS = 12 * HOUR_MS;

/** The moment a round's list freezes. */
export const freezesAt = (w: Window): number => closesAt(w) + FREEZE_GRACE_MS;

/**
 * drand's quicknet (League of Entropy): a public random number every 3 seconds, signed by a threshold of independent
 * operators, unchained — round R's signature is BLS on G1 over SHA-256 of R as 8 bytes big-endian, its randomness the
 * SHA-256 of that signature. Its key and times are fixed: anyone checks a round against them.
 */
export const DRAND = {
  name: 'quicknet',
  chain: '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971',
  publicKey:
    '83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a',
  scheme: 'bls-unchained-g1-rfc9380',
  dst: 'BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_',
  /** When drand's chain began (its genesis), in seconds since 1970. */
  genesis: 1_692_803_367,
  /** Seconds between rounds. */
  period: 3,
} as const;

/** When drand publishes a round. */
export const drandTimeOf = (round: number): number => (DRAND.genesis + (round - 1) * DRAND.period) * 1000;

/** The first drand round published at or after a moment. */
export function drandRoundAt(ms: number): number {
  const s = ms / 1000 - DRAND.genesis;
  return s <= 0 ? 1 : Math.ceil(s / DRAND.period) + 1;
}

/** The beacon a round's draw reads, named when it opens: the first drand round `BEACON_GAP_MS` after its list freezes. */
export const beaconRoundOf = (w: Window): number => drandRoundAt(freezesAt(w) + BEACON_GAP_MS);

/** How long before the beacon the freeze must be written at the latest: the frozen list is public before anyone can know the beacon. */
export const FREEZE_BY_MS = HOUR_MS;

/** The latest moment a round's freeze may be written; a freeze written later is no freeze — its draw is refused. */
export const freezeByOf = (beaconRound: number): number => drandTimeOf(beaconRound) - FREEZE_BY_MS;

/** A window that holds: real days, in order, inside one month (the round's), at most a month long. */
export function windowOk(month: string, w: Window): boolean {
  if (!MONTH.test(month) || !DAY.test(w.from) || !DAY.test(w.to)) return false;
  if (dayOfMs(dayStart(w.from)) !== w.from || dayOfMs(dayStart(w.to)) !== w.to) return false;
  return w.from <= w.to && w.from.slice(0, 7) === month && w.to.slice(0, 7) === month;
}

export type Phase = 'soon' | 'open' | 'closed' | 'frozen' | 'drawn';

/**
 * Where a round stands: before its first day, open, closed (the last day's entries still going in until the freeze),
 * frozen (the list published, the beacon awaited), or drawn.
 */
export function phaseOf(w: Window, frozen: boolean, drawn: boolean, now: number): Phase {
  if (drawn) return 'drawn';
  if (frozen) return 'frozen';
  if (now < dayStart(w.from)) return 'soon';
  return now < closesAt(w) ? 'open' : 'closed';
}

/**
 * Whether the list may still change — an entry in, a paste taken back, an account out or back: not once it is frozen or
 * drawn, and never from the freeze's moment on, whether or not the freeze is written yet.
 */
export const listOpen = (w: Window, frozen: boolean, now: number): boolean => !frozen && now < freezesAt(w);

/** Whether a day may take entries now: a day of the window that has begun, while the list is open. */
export function dayTakes(w: Window, day: string, frozen: boolean, now: number): boolean {
  return listOpen(w, frozen, now) && DAY.test(day) && day >= w.from && day <= w.to && dayStart(day) <= now;
}
