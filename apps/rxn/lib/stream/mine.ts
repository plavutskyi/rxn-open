/**
 * The terminal's side of a stream overlay: the account's wallet signs the short words of `sign.ts` — that the
 * overlay is of the person's own account and whether it hides the sizes, the dollars and the wallet; no transaction, no
 * approval, no gas — and the page sends them to RXN's server, which answers the link and its key. The key never leaves
 * this browser but to change the switch or turn the link off; one link an account is kept here (`rxn.stream.mine.v1`),
 * the newest replacing the last, as the server does.
 *
 * `mineOf` and `makeError` are pure; the rest touch the browser or a wallet. Relative imports only: `node --test`
 * imports this module.
 */

import type { Locale } from '../../i18n/config.ts';
import { isStreamId, isStreamKey } from './link.ts';
import type { MakeError, StreamStatus } from './serve.ts';
import { isSignature, signedAtOf, streamMessageOf } from './sign.ts';

export const MINE_KEY = 'rxn.stream.mine.v1';

export type MyStream = Readonly<{ address: string; id: string; key: string; link: string; at: number }>;

const LINK = /^https?:\/\/[^/]+\/stream\/[A-Za-z0-9_-]{16}$/;

/** The list as kept, checked: anything that is not one of ours is dropped; one link an account, the newest. */
export function mineOf(raw: string | null): MyStream[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    const ok = list.filter((m): m is MyStream => !!m && typeof m.address === 'string' && /^0x[0-9a-f]{40}$/.test(m.address) && isStreamId(m.id) && isStreamKey(m.key) && typeof m.link === 'string' && LINK.test(m.link) && typeof m.at === 'number');
    const newest = new Map<string, MyStream>();
    for (const m of ok) if ((newest.get(m.address)?.at ?? -1) <= m.at) newest.set(m.address, m);
    return [...newest.values()];
  } catch {
    return [];
  }
}

function load(): MyStream[] {
  try {
    return mineOf(localStorage.getItem(MINE_KEY));
  } catch {
    return [];
  }
}

function save(list: readonly MyStream[]): void {
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(list));
  } catch {
    /* private mode: the link works, and this browser cannot change it later */
  }
}

/** The account's link this browser made, if it still keeps it. */
export const myStreamOf = (address: string): MyStream | null => load().find((m) => m.address === address.toLowerCase()) ?? null;

/** Keeps the account's link, in the place of its last. */
export const keepMine = (stream: MyStream): void => save([...load().filter((m) => m.address !== stream.address), stream]);

/** Forgets the account's link: turned off, or found gone. */
export const forgetMine = (address: string): void => save(load().filter((m) => m.address !== address.toLowerCase()));

/** Why the window has no link: the server's word (`MakeError`), or the wallet's — `declined`, `silent`. */
export type StreamError = MakeError | 'declined' | 'silent';

const SAID: readonly MakeError[] = ['off', 'bad', 'unsigned', 'signature', 'stale', 'busy', 'down'];

/** What the window says of a refusal: the server's word, or what its status means when it said none. */
export function makeError(status: number, body: unknown): MakeError {
  const said = body && typeof body === 'object' ? (body as { error?: unknown }).error : null;
  if (typeof said === 'string' && (SAID as readonly string[]).includes(said)) return said as MakeError;
  return status === 429 ? 'busy' : status === 401 ? 'unsigned' : status === 403 ? 'signature' : 'down';
}

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;
const refused = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4001 || code === 'ACTION_REJECTED';
};

/** The account's wallet signs; RXN's server makes the link. The link and its key, or why there is none. */
export async function makeStream(signer: Signer, ask: Readonly<{ address: string; hidden: boolean; locale: Locale }>, host: string = location.host, now: number = Date.now()): Promise<{ ok: true; mine: MyStream } | { ok: false; error: StreamError }> {
  const address = ask.address.toLowerCase();
  const signedAt = signedAtOf(now);
  const words = streamMessageOf({ host, address, hidden: ask.hidden, signedAt });
  let signature: unknown;
  try {
    signature = await signer.request({ method: 'personal_sign', params: [hexOf(words), address] });
  } catch (error) {
    return { ok: false, error: refused(error) ? 'declined' : 'silent' };
  }
  if (!isSignature(signature)) return { ok: false, error: 'silent' };
  try {
    const res = await fetch('/api/stream', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address, hidden: ask.hidden, locale: ask.locale, signedAt, signature }), credentials: 'same-origin', cache: 'no-store' });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.status !== 201 || !body || !isStreamId(body.id) || typeof body.link !== 'string' || !isStreamKey(body.key)) return { ok: false, error: makeError(res.status, body) };
    const mine: MyStream = { address, id: body.id, key: body.key, link: body.link, at: Date.now() };
    keepMine(mine);
    return { ok: true, mine };
  } catch {
    return { ok: false, error: 'down' };
  }
}

/** The link as the server holds it now: its status, `gone` (turned off or replaced elsewhere), or null when it did not answer. */
export async function streamStatus(id: string): Promise<StreamStatus | 'gone' | null> {
  try {
    const res = await fetch(`/api/stream/${id}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const body = (await res.json()) as StreamStatus | { gone?: unknown };
    if ('gone' in body && body.gone === true) return 'gone';
    return typeof (body as StreamStatus)?.hidden === 'boolean' ? (body as StreamStatus) : null;
  } catch {
    return null;
  }
}

/** The switch or the language changed by the key: the status after, `gone`, or null when it did not take. */
export async function changeStream(mine: MyStream, change: Readonly<{ hidden?: boolean; locale?: Locale }>): Promise<StreamStatus | 'gone' | null> {
  try {
    const res = await fetch(`/api/stream/${mine.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'x-stream-key': mine.key }, body: JSON.stringify(change), credentials: 'same-origin', cache: 'no-store' });
    if (res.status === 404) return 'gone';
    if (!res.ok) return null;
    return (await res.json()) as StreamStatus;
  } catch {
    return null;
  }
}

/** The link turned off by the key; true once it is gone. */
export async function dropStream(mine: MyStream): Promise<boolean> {
  try {
    const res = await fetch(`/api/stream/${mine.id}`, { method: 'DELETE', headers: { 'x-stream-key': mine.key }, credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) return false;
    forgetMine(mine.address);
    return true;
  } catch {
    return false;
  }
}
