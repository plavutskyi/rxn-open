/**
 * A week's prize in Versus: what the operator set for it (`RXN_VERSUS_PRIZE`), how old a wallet is on Hyperliquid,
 * the table the prize was decided at, the winners' claims and the payouts written down — everything but the rules
 * themselves, which are the engine's (`engine/versus-prize.ts`). Nothing here pays: a prize is sent by hand, from the
 * owner's own wallet, and the desk only writes it down with its transfer's hash.
 *
 * - **The setting** (`parsePrizes`) — `RXN_VERSUS_PRIZE`, JSON: one week or a list of them, each
 *   `{"week":"2026-11-23","usdc":[20],"close":"2026-11-27T12:00:00Z","note":{"en":"…"}}`: the week's Monday, the USDC of
 *   each place in order (a number for one place), the hourly close of the table that decides it (the week's end when left
 *   out), and an optional line of the operator's own — one text, or one per language, English standing in for a language it
 *   lacks. A setting with anything wrong in it is refused whole, so a half-read prize is never shown; the desk says why.
 *   No setting — no prize, and no line on the page.
 * - **A wallet's age** (`readWalletAge`) — its fills before the cutoff, then, with none, its fills since, from Hyperliquid's
 *   public info (`userFillsByTime`), in pages, up to as many as the venue serves.
 * - **The close** (`closeOf`) — the people of the table at the prize's close, in its order, kept once for good: the first
 *   kept stands on every server.
 * - **Claims and payouts** — a claim: the wallet, the entrant it joined as, and its age read again then; a payout: the
 *   place, the USDC sent and its transfer's hash.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { claimsUntilOf, NOT_A_TRADE, PRIZE, prizeCloseOf, prizeStanding, walletAgeOf, walletCutoffOf, type PrizeLine, type WalletAge } from '../../engine/versus-prize.ts';
import { weekAt, type VersusEnd, type VersusWeek } from '../../engine/versus.ts';
import type { VersusBoard, VersusRow } from './board.ts';

type Env = Readonly<Record<string, string | undefined>>;

/** A prize's records outlive the week's own sixty days: a payout is the books. */
export const PRIZE_KEEP_DAYS = 400;
/** The longest line of the operator's own a prize may carry. */
export const NOTE_MAX = 240;

/** One week's prize as the operator set it. */
export type PrizeWeek = Readonly<{
  week: string;
  /** USDC of each place, in order. */
  usdc: readonly number[];
  /** The hourly close of the table that decides it. */
  close: number;
  /** The operator's own line, by language; null — none. */
  note: Readonly<Record<string, string>> | null;
}>;

export type PrizeSetting = Readonly<{ weeks: readonly PrizeWeek[]; problem: string | null }>;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A USDC amount a prize may pay: above zero, at most `PRIZE.maxUsdc`, two places at most. */
const isUsdc = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= PRIZE.maxUsdc && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const plain = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= NOTE_MAX && !/[\u0000-\u001f\u007f<>]/.test(v);

/** One week of the setting, or why not. */
function weekOfSetting(raw: unknown): PrizeWeek | string {
  if (!isObject(raw)) return 'each week is an object';
  const unknown = Object.keys(raw).filter((k) => !['week', 'usdc', 'close', 'note'].includes(k));
  if (unknown.length) return `unknown field «${unknown[0]}»`;
  const week = typeof raw.week === 'string' ? weekAt(raw.week) : null;
  if (!week) return '«week» is a Monday: «2026-11-23»';
  const usdc = typeof raw.usdc === 'number' ? [raw.usdc] : raw.usdc;
  if (!Array.isArray(usdc) || !usdc.length || usdc.length > PRIZE.places || !usdc.every(isUsdc)) return `«usdc» is 1–${PRIZE.places} amounts of USDC above zero, at most ${PRIZE.maxUsdc} each, two places after the point`;
  let at: number | null = null;
  if (raw.close !== undefined) {
    if (typeof raw.close !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:00:00(\.000)?Z$/.test(raw.close)) return '«close» is a whole hour in UTC: «2026-11-27T12:00:00Z»';
    at = Date.parse(raw.close);
  }
  const close = prizeCloseOf(week, at);
  if (close === null) return '«close» is a whole hour after Monday 00:00 and no later than the week’s end';
  let note: Record<string, string> | null = null;
  if (raw.note !== undefined) {
    if (plain(raw.note)) note = { en: raw.note.trim() };
    else if (isObject(raw.note) && Object.keys(raw.note).length && Object.entries(raw.note).every(([k, v]) => /^[a-z]{2}$/.test(k) && plain(v)) && plain(raw.note.en)) note = Object.fromEntries(Object.entries(raw.note).map(([k, v]) => [k, (v as string).trim()]));
    else return `«note» is one line of text, or one per language with «en» among them, at most ${NOTE_MAX} characters, no markup`;
  }
  return { week: week.key, usdc, close, note };
}

/** `RXN_VERSUS_PRIZE` read: every week it sets, or nothing at all and why. */
export function parsePrizes(raw: string | undefined): PrizeSetting {
  const text = raw?.trim() ?? '';
  if (!text) return { weeks: [], problem: null };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { weeks: [], problem: 'RXN_VERSUS_PRIZE is not JSON' };
  }
  const list = Array.isArray(value) ? value : [value];
  if (list.length > 60) return { weeks: [], problem: 'at most 60 weeks' };
  const weeks: PrizeWeek[] = [];
  for (const item of list) {
    const week = weekOfSetting(item);
    if (typeof week === 'string') return { weeks: [], problem: week };
    if (weeks.some((w) => w.week === week.week)) return { weeks: [], problem: `the week ${week.week} twice` };
    weeks.push(week);
  }
  return { weeks: weeks.sort((a, b) => (a.week < b.week ? -1 : 1)), problem: null };
}

/** The prize of a week, or null: none set, or a setting refused. */
export function prizeOf(week: string, env: Env = process.env): PrizeWeek | null {
  return parsePrizes(env.RXN_VERSUS_PRIZE).weeks.find((w) => w.week === week) ?? null;
}

/** The operator's own line in a language: its own, English standing in; null — none. */
export const noteIn = (prize: Pick<PrizeWeek, 'note'>, locale: string): string | null => prize.note?.[locale] ?? prize.note?.en ?? null;

/* ---------------------------------------------------------- wallet age -- */

/** A wallet's age as last read: its verdict, its first trade when it was seen, when it was read. */
export type AgeRead = Readonly<{ v: WalletAge; first: number | null; at: number }>;

const AGES: readonly WalletAge[] = ['old', 'new', 'none', 'unknown'];

/** An age as a record holds it, checked; anything else is none. */
export function parseAge(raw: unknown): AgeRead | null {
  if (!isObject(raw)) return null;
  if (!AGES.includes(raw.v as WalletAge) || !(raw.first === null || (typeof raw.first === 'number' && Number.isFinite(raw.first))) || typeof raw.at !== 'number' || !Number.isFinite(raw.at)) return null;
  return { v: raw.v as WalletAge, first: raw.first as number | null, at: raw.at };
}

/** One ask of Hyperliquid's public info: JSON, or a throw. */
export type InfoRead = (body: unknown) => Promise<unknown>;

/** Hyperliquid answers a wallet's fills 2 000 at a time. */
const FILL_PAGE = 2_000;

/** The times of the fills an answer holds, and of those that are the wallet's own trades. */
function timesOf(raw: unknown): Readonly<{ all: number[]; trades: number[] }> {
  if (!Array.isArray(raw)) throw new Error('userFillsByTime: not a list');
  const all: number[] = [];
  const trades: number[] = [];
  for (const f of raw) {
    const t = isObject(f) ? Number(f.time) : Number.NaN;
    if (!Number.isFinite(t)) continue;
    all.push(t);
    if (!NOT_A_TRADE.includes(String((f as Record<string, unknown>).dir ?? ''))) trades.push(t);
  }
  return { all: all.sort((a, b) => a - b), trades: trades.sort((a, b) => a - b) };
}

/**
 * How old a wallet is for a week's prize, from Hyperliquid's public info: its trades before `cutoff` (one is enough), and
 * with none, its fills since, page by page, up to as many as the venue serves at all (`engine/versus-prize.ts`
 * `walletAgeOf`). Throws when the venue does not answer.
 */
export async function readWalletAge(read: InfoRead, address: string, cutoff: number, now: number): Promise<AgeRead> {
  const user = address.toLowerCase();
  const early = timesOf(await read({ type: 'userFillsByTime', user, startTime: 0, endTime: cutoff - 1, aggregateByTime: false }));
  if (early.trades.length) return { v: 'old', first: early.trades[0]!, at: now };
  let served = 0;
  const trades: number[] = [];
  for (let from = cutoff; served < PRIZE.venueFills; ) {
    const page = timesOf(await read({ type: 'userFillsByTime', user, startTime: from, endTime: now, aggregateByTime: false }));
    served += page.all.length;
    trades.push(...page.trades);
    if (page.all.length < FILL_PAGE) break;
    from = page.all.at(-1)! + 1;
  }
  const v = walletAgeOf({ before: 0, after: trades.length, capped: served >= PRIZE.venueFills });
  return { v, first: v === 'new' ? Math.min(...trades) : null, at: now };
}

/* -------------------------------------------------------------- close -- */

/** One person of the table at the prize's close: who, where, the figures the table had, and the wallet's age then. */
export type ClosePerson = Readonly<{
  id: string;
  name: string;
  /** Its place among everyone on the table, agents with them. */
  place: number;
  signed: boolean;
  returnBps: number;
  netUsd: number;
  score: number | null;
  beat: boolean;
  ended: VersusEnd | null;
  age: WalletAge | null;
}>;

/** The table a week's prize was decided at: its people in the table's order, at the close `at`. */
export type PrizeClose = Readonly<{ v: 1; week: string; at: number; people: readonly ClosePerson[]; ranked: number }>;

/** The people of a board, in its order, as a prize reads them. */
export function closeOf(board: VersusBoard): PrizeClose {
  const people = [...board.everyone.values()]
    .filter((r) => r.kind === 'person')
    .sort((a, b) => a.place - b.place)
    .map((r: VersusRow): ClosePerson => ({ id: r.id, name: r.name, place: r.place, signed: r.signed, returnBps: r.run.returnBps, netUsd: r.run.netUsd, score: r.run.score, beat: r.beat, ended: r.run.ended, age: r.age }));
  return { v: 1, week: board.week.key, at: board.at, people, ranked: board.ranked };
}

const ENDS: readonly (VersusEnd | null)[] = ['CEILING', 'LOSS_LIMIT', null];
const ID = /^[A-Za-z0-9_-]{16}$/;

/** A close as the store holds it, checked; anything else is none. */
export function parseClose(raw: unknown): PrizeClose | null {
  let r: unknown = raw;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isObject(r) || r.v !== 1 || typeof r.week !== 'string' || !weekAt(r.week) || typeof r.at !== 'number' || !Array.isArray(r.people) || typeof r.ranked !== 'number') return null;
  const people: ClosePerson[] = [];
  for (const p of r.people) {
    if (!isObject(p) || typeof p.id !== 'string' || !ID.test(p.id) || typeof p.name !== 'string' || typeof p.place !== 'number' || typeof p.signed !== 'boolean' || typeof p.returnBps !== 'number' || typeof p.netUsd !== 'number' || !(p.score === null || typeof p.score === 'number') || typeof p.beat !== 'boolean' || !ENDS.includes(p.ended as VersusEnd | null) || !(p.age === null || AGES.includes(p.age as WalletAge))) return null;
    people.push({ id: p.id, name: p.name, place: p.place, signed: p.signed, returnBps: p.returnBps, netUsd: p.netUsd, score: p.score as number | null, beat: p.beat, ended: p.ended as VersusEnd | null, age: p.age as WalletAge | null });
  }
  return { v: 1, week: r.week, at: r.at, people, ranked: r.ranked };
}

/* ------------------------------------------------------ claims, payouts -- */

/** A winner's claim: the wallet that signed it, the entrant it joined as, and its age read again when it claimed. */
export type PrizeClaim = Readonly<{ v: 1; id: string; address: string; at: number; age: AgeRead }>;
/** A payout written down: to whom (the entrant, its wallet), for which place, the micro-USDC sent and the transfer's hash. */
export type PrizePaid = Readonly<{ v: 1; id: string; address: string; place: number; micro: number; tx: string; at: number }>;

const ADDRESS = /^0x[0-9a-f]{40}$/;
const TX = /^0x[0-9a-f]{64}$/;

const objectOf = (raw: unknown): Record<string, unknown> | null => {
  try {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return isObject(o) ? o : null;
  } catch {
    return null;
  }
};

export function parseClaim(raw: unknown): PrizeClaim | null {
  const o = objectOf(raw);
  const age = o ? parseAge(o.age) : null;
  if (!o || o.v !== 1 || typeof o.id !== 'string' || !ID.test(o.id) || typeof o.address !== 'string' || !ADDRESS.test(o.address) || typeof o.at !== 'number' || !age) return null;
  return { v: 1, id: o.id, address: o.address, at: o.at, age };
}

export function parsePaid(raw: unknown): PrizePaid | null {
  const o = objectOf(raw);
  if (!o || o.v !== 1 || typeof o.id !== 'string' || !ID.test(o.id) || typeof o.address !== 'string' || !ADDRESS.test(o.address) || typeof o.place !== 'number' || !Number.isInteger(o.place) || o.place < 0) return null;
  if (typeof o.micro !== 'number' || !Number.isSafeInteger(o.micro) || o.micro <= 0 || typeof o.tx !== 'string' || !TX.test(o.tx) || typeof o.at !== 'number') return null;
  return { v: 1, id: o.id, address: o.address, place: o.place, micro: o.micro, tx: o.tx, at: o.at };
}

/* ----------------------------------------------------------- standing -- */

/** Where a week's prize stands: before its close, its claims open, or closed. */
export type PrizePhase = 'before' | 'claims' | 'over';

export const phaseOf = (prize: Pick<PrizeWeek, 'close'>, now: number): PrizePhase => (now < prize.close ? 'before' : now < claimsUntilOf(prize.close) ? 'claims' : 'over');

/**
 * One person as the prize sees them now: the table's figures, what the prize says, when they claimed and when the last
 * payout to them was written down — never the address a claim gave, which only the desk reads (`claims`).
 */
export type PrizeRow = Readonly<{ person: ClosePerson; line: PrizeLine; claimedAt: number | null; paidAt: number | null }>;

/**
 * Who stands to take a week's prize now, from the people of a table in its order — the close kept, or before it, the
 * table of the hour — each wallet's age as its claim read it, else as its entry read it.
 */
export function standingOf(prize: PrizeWeek, people: readonly ClosePerson[], claims: readonly PrizeClaim[], paid: readonly PrizePaid[], now: number): PrizeRow[] {
  const claimOf = new Map(claims.map((c) => [c.id, c]));
  const paidAt = new Map<string, number>();
  for (const p of paid) paidAt.set(p.id, Math.max(paidAt.get(p.id) ?? 0, p.at));
  const over = phaseOf(prize, now) === 'over';
  const lines = prizeStanding(people.map((p) => ({ id: p.id, signed: p.signed, age: claimOf.get(p.id)?.age.v ?? p.age, claimed: claimOf.has(p.id) })), prize.usdc.length, over);
  return people.map((person, i) => ({ person, line: lines[i]!, claimedAt: claimOf.get(person.id)?.at ?? null, paidAt: paidAt.get(person.id) ?? null }));
}

/** A week's prize as a page and the desk say it: the setting, its dates, its phase, the table it stands on and who stands to take it. */
export type PrizeView = Readonly<{
  prize: PrizeWeek;
  phase: PrizePhase;
  cutoff: number;
  until: number;
  /** The close kept, once its hour has passed; null before it, or while it could not be counted yet. */
  close: PrizeClose | null;
  rows: readonly PrizeRow[];
}>;

/** The people of a live board as a prize reads them, before its close. */
export const livePeople = (board: VersusBoard | null): readonly ClosePerson[] => (board ? closeOf(board).people : []);

export function prizeViewOf(prize: PrizeWeek, week: VersusWeek, close: PrizeClose | null, live: VersusBoard | null, claims: readonly PrizeClaim[], paid: readonly PrizePaid[], now: number): PrizeView {
  const phase = phaseOf(prize, now);
  const people = phase === 'before' ? livePeople(live) : (close?.people ?? []);
  return { prize, phase, cutoff: walletCutoffOf(week), until: claimsUntilOf(prize.close), close, rows: standingOf(prize, people, phase === 'before' ? [] : claims, phase === 'before' ? [] : paid, now) };
}

/** How long, after a close, an hour's own board is still read for it: the hour's orders have their lock's time to land. */
export const closeReadyAt = (prize: Pick<PrizeWeek, 'close'>, lockMs: number): number => prize.close + lockMs;
