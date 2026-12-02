/**
 * Missions in the browser: this device's key for a wallet's missions — given once the wallet signed — kept under
 * `rxn.missions.v1`, and the asks of `http.ts`. The key never leaves the device but with its own asks; a private window
 * keeps it while it is open. The wallet signs words only (`sign.ts`): no transaction, no approval, no gas.
 *
 * `keptOf` is pure; the rest touch the browser or a wallet. Relative imports only: `node --test` imports this module.
 */

import type { XpEntry } from '../../engine/missions.ts';
import type { MeView, Refusal } from './http.ts';
import { isSignature, missionsMessageOf, signedAtOf } from './sign.ts';

export const KEPT_KEY = 'rxn.missions.v1';

export type Kept = Readonly<{ key: string; wallet: string }>;

/** What the device keeps, checked; anything else is nothing. */
export function keptOf(raw: string | null): Kept | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (typeof v.key !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(v.key)) return null;
    if (typeof v.wallet !== 'string' || !/^0x[0-9a-f]{40}$/.test(v.wallet)) return null;
    return { key: v.key, wallet: v.wallet };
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

function keepKept(kept: Kept | null): void {
  try {
    if (kept) localStorage.setItem(KEPT_KEY, JSON.stringify(kept));
    else localStorage.removeItem(KEPT_KEY);
  } catch {
    /* private mode: kept while the page is open */
  }
}

export type MissionsError = Refusal | 'declined' | 'noAnswer';

const KNOWN: readonly string[] = ['off', 'bad', 'busy', 'nobody', 'stale', 'signer', 'unsigned', 'device', 'hidden', 'venue', 'daily-off', 'code', 'self', 'invited', 'circle', 'login', 'taken', 'friend'];

type Posted = { ok: true; value: Record<string, unknown> } | { ok: false; error: MissionsError };

async function post(body: unknown): Promise<Posted> {
  try {
    const res = await fetch('/api/missions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
    const value = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, value };
    return { ok: false, error: KNOWN.includes(value.code as string) ? (value.code as Refusal) : 'noAnswer' };
  } catch {
    return { ok: false, error: 'noAnswer' };
  }
}

/** The wallet's missions; null when this device has no key, or its key opens nothing any more (then it is forgotten). */
export async function loadMe(kept: Kept | null): Promise<{ ok: true; me: MeView | null } | { ok: false; error: MissionsError }> {
  if (!kept) return { ok: true, me: null };
  const r = await post({ step: 'me', key: kept.key });
  if (!r.ok) return r;
  const me = (r.value.me as MeView | null) ?? null;
  if (!me) keepKept(null);
  return { ok: true, me };
}

/** A wallet's provider (EIP-1193), as far as signing words needs it. */
export type Signer = Readonly<{ request(args: Readonly<{ method: string; params?: readonly unknown[] }>): Promise<unknown> }>;

const hexOf = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, '0')).join('')}`;

/** Signs in: the words signed, a key for the wallet's missions back. */
export async function signIn(signer: Signer, address: string, host: string = location.host, now: number = Date.now()): Promise<{ ok: true; me: MeView; kept: Kept } | { ok: false; error: MissionsError }> {
  const wallet = address.toLowerCase();
  const signedAt = signedAtOf(now);
  let signature: unknown;
  try {
    signature = await signer.request({ method: 'personal_sign', params: [hexOf(missionsMessageOf({ host, address: wallet, signedAt })), address] });
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return { ok: false, error: code === 4001 || code === 'ACTION_REJECTED' ? 'declined' : 'unsigned' };
  }
  if (!isSignature(signature)) return { ok: false, error: 'unsigned' };
  const r = await post({ step: 'sign', address: wallet, signedAt, signature });
  if (!r.ok) return r;
  if (typeof r.value.key !== 'string') return { ok: false, error: 'noAnswer' };
  const next: Kept = { key: r.value.key, wallet };
  keepKept(next);
  return { ok: true, me: r.value.me as MeView, kept: next };
}

export function signOut(): void {
  keepKept(null);
}

export type Verified =
  | Readonly<{ result: 'credited'; entry: XpEntry; freeze: boolean; me: MeView }>
  | Readonly<{ result: 'already'; entry: XpEntry; me: MeView }>
  | Readonly<{ result: 'not-yet'; reason: string; have: number | null; need: number | null }>;

/** Verify: the server checks the fact. `extra` — a lesson's answers, Telegram's login, a friend. */
export async function verify(kept: Kept, mission: string, extra: Readonly<Record<string, unknown>> = {}): Promise<{ ok: true; verified: Verified } | { ok: false; error: MissionsError }> {
  const r = await post({ ...extra, step: 'verify', key: kept.key, mission });
  return r.ok ? { ok: true, verified: r.value as unknown as Verified } : r;
}

export async function invite(kept: Kept): Promise<{ ok: true; code: string; until: number } | { ok: false; error: MissionsError }> {
  const r = await post({ step: 'invite', key: kept.key });
  return r.ok ? { ok: true, code: String(r.value.code), until: Number(r.value.until) } : r;
}

export async function accept(kept: Kept, code: string): Promise<{ ok: true; me: MeView } | { ok: false; error: MissionsError }> {
  const r = await post({ step: 'accept', key: kept.key, code });
  return r.ok ? { ok: true, me: r.value.me as MeView } : r;
}
