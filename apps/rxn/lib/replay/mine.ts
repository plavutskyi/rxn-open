/**
 * The window's side of a replay: the account's wallet signs the short words of `sign.ts` — that this trade is
 * the person's own and what its link shows, no transaction, no approval, no gas — and the page sends them with the trade
 * to RXN's server, which reads the trade from Hyperliquid itself. Every press of «Sign and create link» signs words of its
 * own moment, with the switches as they stand.
 *
 * And the replays this browser made, each with its delete key: the key is the only way to take a replay back, and it
 * never leaves this browser but to delete. The page rxn.gg/replay/<id> reads the same list (`page.ts` `REPLAY_SCRIPT`)
 * and offers «Delete this link» to the browser that holds its key. The newest hundred are kept.
 *
 * `mineOf` and `makeError` are pure; the rest touch the browser or a wallet. Relative imports only: `node --test` imports
 * this module.
 */

import type { ReplaySide } from '../../engine/replay.ts';
import { isReplayId } from './link.ts';
import type { MakeError } from './serve.ts';
import { isSignature, replayMessageOf, signedAtOf } from './sign.ts';

export const MINE_KEY = 'rxn.replay.mine.v1';
const MOST = 100;

export type MyReplay = Readonly<{ id: string; key: string; link: string; at: number }>;

const isKey = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

/** The list as kept, checked: anything that is not one of ours is dropped. */
export function mineOf(raw: string | null): MyReplay[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter((m): m is MyReplay => !!m && isReplayId(m.id) && isKey(m.key) && typeof m.link === 'string' && /^https?:\/\/[^/]+\/replay\/[A-Za-z0-9_-]{16}$/.test(m.link) && typeof m.at === 'number');
  } catch {
    return [];
  }
}

function load(): MyReplay[] {
  try {
    return mineOf(localStorage.getItem(MINE_KEY));
  } catch {
    return [];
  }
}

/** Keeps a replay this browser made. Private mode: the link works, and the page cannot offer to delete it later. */
export function keepMine(replay: MyReplay): void {
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify([...load().filter((m) => m.id !== replay.id), replay].slice(-MOST)));
  } catch {
    /* private mode */
  }
}

export type MadeReplay = Readonly<{ id: string; link: string; key: string; pct: number; usd: number | null }>;

/**
 * Why the window has no link: the server's word (`MakeError`), or the wallet's — `declined` (it said no), `silent` (it
 * gave no signature), `nowallet` (no wallet of this browser holds the account).
 */
export type ReplayError = MakeError | 'declined' | 'silent' | 'nowallet';

const SAID: readonly MakeError[] = ['off', 'bad', 'unsigned', 'signature', 'stale', 'busy', 'spent', 'missing', 'long', 'down'];

/** What the window says of a refusal: the server's word, or what its status means when it said none. */
export function makeError(status: number, body: unknown): MakeError {
  const said = body && typeof body === 'object' ? (body as { error?: unknown }).error : null;
  if (typeof said === 'string' && (SAID as readonly string[]).includes(said)) return said as MakeError;
  return status === 429 ? 'busy' : status === 422 ? 'missing' : status === 401 ? 'unsigned' : status === 403 ? 'signature' : 'down';
}

/** A wallet's provider (EIP-1193), as far as asking its accounts and signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;
const refused = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED';
};

/** Whether a wallet of this browser holds `address`: it is asked for its accounts (`eth_requestAccounts`). */
export async function walletHolds(signer: Signer, address: string): Promise<'yes' | 'no' | 'declined' | 'silent'> {
  try {
    const accounts = await signer.request({ method: 'eth_requestAccounts' });
    return Array.isArray(accounts) && accounts.some((a) => typeof a === 'string' && a.toLowerCase() === address.toLowerCase()) ? 'yes' : 'no';
  } catch (error) {
    return refused(error) ? 'declined' : 'silent';
  }
}

export type ReplayAskOf = Readonly<{ address: string; coin: string; side: ReplaySide; openedAt: number; closedAt: number; show: Readonly<{ address: boolean; usd: boolean }> }>;

/**
 * The account's wallet signs that the trade is its own (`sign.ts`), and RXN's server reads the trade from Hyperliquid and
 * makes the replay: the link, or why there is none.
 */
export async function makeReplay(signer: Signer, ask: ReplayAskOf, host: string = location.host, now: number = Date.now(), onSigned?: () => void): Promise<{ ok: true; made: MadeReplay } | { ok: false; error: ReplayError }> {
  const address = ask.address.toLowerCase();
  const signedAt = signedAtOf(now);
  const words = replayMessageOf({ host, address, coin: ask.coin, side: ask.side, openedAt: ask.openedAt, closedAt: ask.closedAt, show: ask.show, signedAt });
  let signature: unknown;
  try {
    signature = await signer.request({ method: 'personal_sign', params: [hexOf(words), address] });
  } catch (error) {
    return { ok: false, error: refused(error) ? 'declined' : 'silent' };
  }
  if (!isSignature(signature)) return { ok: false, error: 'silent' };
  onSigned?.();
  try {
    const res = await fetch('/api/replay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...ask, address, signedAt, signature }), credentials: 'same-origin', cache: 'no-store' });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.status !== 201 || !body || !isReplayId(body.id) || typeof body.link !== 'string' || !isKey(body.key)) return { ok: false, error: makeError(res.status, body) };
    const made: MadeReplay = { id: body.id, link: body.link, key: body.key, pct: Number(body.pct), usd: typeof body.usd === 'number' ? body.usd : null };
    keepMine({ id: made.id, key: made.key, link: made.link, at: Date.now() });
    return { ok: true, made };
  } catch {
    return { ok: false, error: 'down' };
  }
}
