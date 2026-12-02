/**
 * Daily Call in the browser: this device's key — a guest's streak, or the wallet's once it signed — kept under
 * `rxn.daily.v1`, and the asks of `http.ts`. The key never leaves the device but with its own asks; a private window
 * plays while it is open and forgets after. The wallet signs words only (`sign.ts`): no transaction, no approval, no gas.
 *
 * `keptOf` is pure; the rest touch the browser or a wallet. Relative imports only: `node --test` imports this module.
 */

import type { Answer } from '../../engine/daily-call.ts';
import type { Me, Refusal } from './http.ts';
import { dailyMessageOf, isSignature, signedAtOf } from './sign.ts';

export const KEPT_KEY = 'rxn.daily.v1';

export type Kept = Readonly<{ key: string; wallet: string | null }>;

/** What the device keeps, checked; anything else is nothing. */
export function keptOf(raw: string | null): Kept | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (typeof v.key !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(v.key)) return null;
    return { key: v.key, wallet: typeof v.wallet === 'string' && /^0x[0-9a-f]{40}$/.test(v.wallet) ? v.wallet : null };
  } catch {
    return null;
  }
}

export function loadKept(): Kept | null {
  try {
    return keptOf(localStorage.getItem(KEPT_KEY));
  } catch {
    return null;
  }
}

export function keepKept(kept: Kept): void {
  try {
    localStorage.setItem(KEPT_KEY, JSON.stringify(kept));
  } catch {
    /* private mode: it plays while the page is open */
  }
}

export type DailyError = Refusal | 'declined' | 'noAnswer';

export type Answered = Readonly<{ answer: Answer; milestone: 3 | 7 | 30 | null; spent: number; earned: boolean; broke: boolean; me: Me }>;

const KNOWN: readonly string[] = ['off', 'bad', 'busy', 'shut', 'answered', 'venue', 'nobody', 'stale', 'signer', 'unsigned', 'code', 'self', 'paired'];

async function post(body: unknown): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; error: DailyError }> {
  try {
    const res = await fetch('/api/daily', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
    const value = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, value };
    return { ok: false, error: KNOWN.includes(value.code as string) ? (value.code as Refusal) : 'noAnswer' };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}

/** The player's day: null when this device has no streak yet. */
export async function loadMe(kept: Kept | null): Promise<{ ok: true; me: Me | null } | { ok: false; error: DailyError }> {
  if (!kept) return { ok: true, me: null };
  const r = await post({ step: 'me', key: kept.key });
  return r.ok ? { ok: true, me: (r.value.me as Me | null) ?? null } : r;
}

/** Today's answer; a device without a key gets one back and keeps it. */
export async function sendAnswer(kept: Kept | null, pick: string): Promise<{ ok: true; answered: Answered; kept: Kept } | { ok: false; error: DailyError }> {
  const r = await post({ step: 'answer', key: kept?.key, pick });
  if (!r.ok) return r;
  const next = kept ?? (typeof r.value.key === 'string' ? { key: r.value.key, wallet: null } : null);
  if (!next) return { ok: false, error: 'noAnswer' };
  if (!kept) keepKept(next);
  return { ok: true, answered: r.value as unknown as Answered, kept: next };
}

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

/** Signs in with a wallet: the words signed, a key for the wallet's streak back — the guest's moves to it when it has none. */
export async function signIn(signer: Signer, address: string, kept: Kept | null, host: string = location.host, now: number = Date.now()): Promise<{ ok: true; me: Me; kept: Kept } | { ok: false; error: DailyError }> {
  const wallet = address.toLowerCase();
  const signedAt = signedAtOf(now);
  let signature: unknown;
  try {
    signature = await signer.request({ method: 'personal_sign', params: [hexOf(dailyMessageOf({ host, address: wallet, signedAt })), address] });
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return { ok: false, error: code === 4001 || code === 'ACTION_REJECTED' ? 'declined' : 'unsigned' };
  }
  if (!isSignature(signature)) return { ok: false, error: 'unsigned' };
  const r = await post({ step: 'sign', address: wallet, signedAt, signature, key: kept?.key });
  if (!r.ok) return r;
  if (typeof r.value.key !== 'string') return { ok: false, error: 'noAnswer' };
  const next: Kept = { key: r.value.key, wallet };
  keepKept(next);
  return { ok: true, me: r.value.me as Me, kept: next };
}

export async function invite(kept: Kept): Promise<{ ok: true; code: string; until: number } | { ok: false; error: DailyError }> {
  const r = await post({ step: 'invite', key: kept.key });
  return r.ok ? { ok: true, code: String(r.value.code), until: Number(r.value.until) } : r;
}

export async function accept(kept: Kept, code: string): Promise<{ ok: true; me: Me } | { ok: false; error: DailyError }> {
  const r = await post({ step: 'accept', key: kept.key, code });
  return r.ok ? { ok: true, me: r.value.me as Me } : r;
}

export async function unpair(kept: Kept): Promise<{ ok: true; me: Me } | { ok: false; error: DailyError }> {
  const r = await post({ step: 'unpair', key: kept.key });
  return r.ok ? { ok: true, me: r.value.me as Me } : r;
}
