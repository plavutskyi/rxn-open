/**
 * The honest feed in the browser: whether a wallet is in it, and its `show` or `hide` — the words written here
 * (`feed-sign.ts`), signed by the wallet (`personal_sign`), sent to `POST /api/score/feed`. Nothing is kept in the browser:
 * the feed itself says who is in it. The wallet signs words only — no transaction, no approval, no gas.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { feedMessageOf, isSignature, signedAtOf, type FeedWord } from './feed-sign.ts';

export const FEED_API = '/api/score/feed';

export type FeedError = 'off' | 'bad' | 'busy' | 'stale' | 'signer' | 'unsigned' | 'full' | 'declined' | 'noAnswer';

const KNOWN: readonly string[] = ['off', 'bad', 'busy', 'stale', 'signer', 'unsigned', 'full'];

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

export type Standing = Readonly<{ in: boolean; since: number | null }>;

const standingOf = (v: Record<string, unknown>): Standing => ({ in: v.in === true, since: typeof v.since === 'number' ? v.since : null });

/** Whether an address is in the feed; null — not known now. */
export async function feedStanding(address: string): Promise<Standing | null> {
  try {
    const res = await fetch(`${FEED_API}?address=${encodeURIComponent(address.toLowerCase())}`, { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return null;
    return standingOf((await res.json()) as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** The wallet's word: signed, sent, and the feed's answer. */
export async function sayWord(signer: Signer, address: string, word: FeedWord, host: string = location.host, now: number = Date.now()): Promise<{ ok: true; standing: Standing } | { ok: false; error: FeedError }> {
  const wallet = address.toLowerCase();
  const signedAt = signedAtOf(now);
  let signature: unknown;
  try {
    signature = await signer.request({ method: 'personal_sign', params: [hexOf(feedMessageOf({ word, host, address: wallet, signedAt })), address] });
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return { ok: false, error: code === 4001 || code === 'ACTION_REJECTED' ? 'declined' : 'unsigned' };
  }
  if (!isSignature(signature)) return { ok: false, error: 'unsigned' };
  try {
    const res = await fetch(FEED_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ word, address: wallet, signedAt, signature }), credentials: 'same-origin', cache: 'no-store' });
    const value = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, standing: standingOf(value) };
    return { ok: false, error: KNOWN.includes(value.code as string) ? (value.code as FeedError) : 'noAnswer' };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}
