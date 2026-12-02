/**
 * Versus in the browser: this browser's entry of each week — its id and its key, which never leave it but with
 * its own orders — and the asks of `serve.ts`: join (with a wallet's signature of `sign.ts`'s words, or without), an
 * order, the entry's week, and a week's prize claimed with the wallet's signature. Kept under `rxn.versus.v1`,
 * the last few weeks only.
 *
 * `entriesOf` and `errorOf` are pure; the rest touch the browser or a wallet. Relative imports only: `node --test`
 * imports this module.
 */

import type { VersusAsk, VersusFill, VersusRefusal } from '../../engine/versus.ts';
import type { PrizeStatus, WalletAge } from '../../engine/versus-prize.ts';
import type { ClaimRefusal, PrizeMe, VersusError } from './serve.ts';
import { isSignature, signedAtOf, versusClaimMessageOf, versusMessageOf } from './sign.ts';

export const ENTRY_KEY = 'rxn.versus.v1';
const WEEKS_KEPT = 4;

export type Entry = Readonly<{ week: string; id: string; key: string; name: string; signed: boolean; wallet: string | null; joinedAt: number }>;

const isId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{16}$/.test(v);
const isKey = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
const isWeek = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The entries kept, checked: anything that is not one is dropped. */
export function entriesOf(raw: string | null): Entry[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter((e): e is Entry => !!e && isWeek(e.week) && isId(e.id) && isKey(e.key) && typeof e.name === 'string' && typeof e.signed === 'boolean' && (e.wallet === null || typeof e.wallet === 'string') && typeof e.joinedAt === 'number');
  } catch {
    return [];
  }
}

function load(): Entry[] {
  try {
    return entriesOf(localStorage.getItem(ENTRY_KEY));
  } catch {
    return [];
  }
}

/** This browser's entry of a week, or null. */
export const entryOf = (week: string): Entry | null => load().find((e) => e.week === week) ?? null;

/** Keeps an entry. Private mode: it plays on while the page is open, and is gone after. */
export function keepEntry(entry: Entry): void {
  try {
    const rest = load().filter((e) => e.week !== entry.week);
    localStorage.setItem(ENTRY_KEY, JSON.stringify([...rest, entry].sort((a, b) => (a.week < b.week ? -1 : 1)).slice(-WEEKS_KEPT)));
  } catch {
    /* private mode */
  }
}

/** Forgets a week's entry: its key no longer answers. */
export function dropEntry(week: string): void {
  try {
    localStorage.setItem(ENTRY_KEY, JSON.stringify(load().filter((e) => e.week !== week)));
  } catch {
    /* private mode */
  }
}

/** Why there is no answer: the server's word, the mandate's, or the wallet's — `declined` (it said no), `silent` (none). */
export type PlayError = VersusError | VersusRefusal | 'declined' | 'silent';

const SAID: readonly PlayError[] = ['off', 'bad', 'busy', 'key', 'gone', 'unsigned', 'signature', 'stale', 'full', 'crowded', 'walletOnly', 'down', 'week', 'stopped', 'loss', 'market', 'price', 'small', 'lever', 'flat'];
const CLAIM_REFUSALS: readonly ClaimRefusal[] = ['noPrize', 'early', 'late', 'entry', 'unplaced'];

/** What the page says of a refusal: the server's word, or what its status means when it said none. */
export function errorOf(status: number, body: unknown): PlayError {
  const said = body && typeof body === 'object' ? (body as { error?: unknown }).error : null;
  if (typeof said === 'string' && (SAID as readonly string[]).includes(said)) return said as PlayError;
  return status === 429 || status === 409 ? 'busy' : status === 403 ? 'key' : status === 404 ? 'gone' : 'down';
}

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;
const refused = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED';
};

const ask = async (path: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> | null }> => {
  const res = await fetch(path, { ...init, credentials: 'same-origin', cache: 'no-store' });
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
};

/** Joins `week`: with a wallet — its signature of the words first — or without; the entry kept in this browser. */
export async function joinWeek(week: string, wallet: Readonly<{ signer: Signer; address: string; show: boolean }> | null, host: string = location.host, now: number = Date.now()): Promise<{ ok: true; entry: Entry } | { ok: false; error: PlayError }> {
  let body: unknown = {};
  if (wallet) {
    const address = wallet.address.toLowerCase();
    const signedAt = signedAtOf(now);
    const words = versusMessageOf({ host, address, week, show: wallet.show, signedAt });
    let signature: unknown;
    try {
      signature = await wallet.signer.request({ method: 'personal_sign', params: [hexOf(words), address] });
    } catch (error) {
      return { ok: false, error: refused(error) ? 'declined' : 'silent' };
    }
    if (!isSignature(signature)) return { ok: false, error: 'silent' };
    body = { wallet: { address, show: wallet.show, signedAt, signature } };
  }
  try {
    const r = await ask('/api/versus/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const b = r.body;
    if ((r.status !== 201 && r.status !== 200) || !b || !isId(b.id) || !isKey(b.key) || !isWeek(b.week)) return { ok: false, error: errorOf(r.status, b) };
    const entry: Entry = { week: b.week, id: b.id, key: b.key, name: String(b.name ?? ''), signed: b.signed === true, wallet: typeof b.wallet === 'string' ? b.wallet : null, joinedAt: Number(b.joinedAt) };
    keepEntry(entry);
    return { ok: true, entry };
  } catch {
    return { ok: false, error: 'down' };
  }
}

const headersOf = (entry: Entry) => ({ 'x-versus-id': entry.id, 'x-versus-key': entry.key });

export type Live = Readonly<{ positions: readonly Readonly<{ coin: string; size: number; entry: number; mid: number; notionalUsd: number; pnlUsd: number }>[]; realisedUsd: number; feesUsd: number; openUsd: number; heldUsd: number; netUsd: number }>;

export type Me = Readonly<{
  name: string;
  joinedAt: number;
  signed: boolean;
  /** Its wallet's age for the week's prize, as its join read it; null — not read, or no wallet. */
  age: Readonly<{ v: WalletAge; first: number | null }> | null;
  /** Where it stands for the week's prize; null — the week has none. */
  prize: PrizeMe | null;
  over: boolean;
  fills: readonly VersusFill[];
  /** Its orders in the last hour, as the server counts them. */
  hour: number;
  live: Live | null;
  /** Its row on the table, wherever it stands: its place among everyone, at the hour the table goes to, and whether it beat RXN's agents. */
  row: Readonly<{ place: number; of: number; at: number; beat?: boolean; run: MeRun }> | null;
}>;

/** One's own week as the table counts it — every figure of a row but its curve. */
export type MeRun = Readonly<{ returnBps: number; netUsd: number; drawdownUsd: number; drawdownBps: number; trades: number; wins: number; losses: number; score: number | null; ended: 'CEILING' | 'LOSS_LIMIT' | null; orders: number }>;

/** The event the entry card sends each time it has read the entry's week: the table's own row listens for it. */
export const ME_EVENT = 'rxn:versus-me';

/** The entry's week as RXN's server counts it now; `gone` / `key` — this browser's entry no longer answers. */
export async function readMe(entry: Entry): Promise<{ ok: true; me: Me } | { ok: false; error: PlayError }> {
  try {
    const r = await ask(`/api/versus/me?week=${entry.week}`, { method: 'GET', headers: headersOf(entry) });
    if (r.status !== 200 || !r.body) return { ok: false, error: errorOf(r.status, r.body) };
    return { ok: true, me: r.body as unknown as Me };
  } catch {
    return { ok: false, error: 'down' };
  }
}

/** One order: filled at the live mid by RXN's server, or the mandate's refusal. */
export async function sendOrder(entry: Entry, order: VersusAsk): Promise<{ ok: true; fill: VersusFill; live: Live } | { ok: false; error: PlayError }> {
  try {
    const r = await ask('/api/versus/order', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headersOf(entry) }, body: JSON.stringify(order) });
    // The mandate's no comes as an answer of its own: 200 and its reason.
    if (r.status === 200 && typeof r.body?.refused === 'string') return { ok: false, error: errorOf(422, { error: r.body.refused }) };
    if (r.status !== 201 || !r.body || !r.body.fill) return { ok: false, error: errorOf(r.status, r.body) };
    return { ok: true, fill: r.body.fill as VersusFill, live: r.body.live as Live };
  } catch {
    return { ok: false, error: 'down' };
  }
}

/** A claim taken: where it stands now, its place's USDC, and the wallet's age as it was read again. */
export type Claimed = Readonly<{ status: PrizeStatus; usdc: number | null; age: Readonly<{ v: WalletAge; first: number | null }>; cutoff: number }>;

/** Claims a week's prize: the wallet's signature of the claim's words first, then the server's answer. */
export async function claimPrize(week: string, wallet: Readonly<{ signer: Signer; address: string }>, host: string = location.host, now: number = Date.now()): Promise<{ ok: true; claimed: Claimed } | { ok: false; error: PlayError | ClaimRefusal }> {
  const address = wallet.address.toLowerCase();
  const signedAt = signedAtOf(now);
  const words = versusClaimMessageOf({ host, address, week, signedAt });
  let signature: unknown;
  try {
    signature = await wallet.signer.request({ method: 'personal_sign', params: [hexOf(words), address] });
  } catch (error) {
    return { ok: false, error: refused(error) ? 'declined' : 'silent' };
  }
  if (!isSignature(signature)) return { ok: false, error: 'silent' };
  try {
    const r = await ask('/api/versus/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ week, address, signedAt, signature }) });
    // The claim's own no comes as an answer of its own: 200 and its reason.
    if (r.status === 200 && typeof r.body?.refused === 'string' && (CLAIM_REFUSALS as readonly string[]).includes(r.body.refused)) return { ok: false, error: r.body.refused as ClaimRefusal };
    if (r.status !== 200 || r.body?.claimed !== true) return { ok: false, error: errorOf(r.status, r.body) };
    const b = r.body as Record<string, unknown>;
    return { ok: true, claimed: { status: b.status as PrizeStatus, usdc: typeof b.usdc === 'number' ? b.usdc : null, age: b.age as Claimed['age'], cutoff: Number(b.cutoff) } };
  } catch {
    return { ok: false, error: 'down' };
  }
}
