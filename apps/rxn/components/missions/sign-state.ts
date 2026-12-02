/**
 * The missions' sign-in, as plain state: what the one button says, the level bar's share, and the sign-in's
 * intent — what a press before the sign-in asked for — kept in this tab's session storage so it outlives a page the phone
 * dropped while the person was in the wallet app. The intent holds a mission's id and the few plain fields its Verify
 * sends (a lesson's picks, a friend's address); never a key, a signature or a login's answer. The signature itself is
 * only ever asked for by a press: nothing here signs, and nothing reads the intent as a reason to sign.
 *
 * Pure: storage and the clock come in as arguments. Relative imports only: `node --test` imports this module directly.
 */

import type { LevelNow } from '../../engine/missions.ts';

/** What a press before the sign-in asked for: run once the wallet signed. */
export type Pending = Readonly<{ id: string; extra?: Readonly<Record<string, unknown>> }>;

export type Intent = Readonly<{ at: number; then: Pending | null }>;

/** Where the intent stands in this tab's session storage. */
export const INTENT_KEY = 'rxn.missions.intent';

/** How long an intent waits: a sign-in left for longer than this starts over. */
export const INTENT_LASTS_MS = 30 * 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** This tab's session storage, or null where the browser keeps none (a private window, a blocked site). */
export function sessionStore(): Store | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** The fields of a Verify the intent keeps: a lesson's picks and a friend's public address — nothing that proves anything. */
const plainExtra = (extra: Readonly<Record<string, unknown>> | undefined): Record<string, unknown> | undefined => {
  if (!extra) return undefined;
  const out: Record<string, unknown> = {};
  const answers = extra.answers;
  if (Array.isArray(answers) && answers.length <= 8 && answers.every((a) => a === null || (Number.isInteger(a) && (a as number) >= 0 && (a as number) < 16))) out.answers = answers;
  if (typeof extra.friend === 'string' && /^0x[0-9a-fA-F]{40}$/.test(extra.friend)) out.friend = extra.friend;
  return Object.keys(out).length ? out : undefined;
};

const pendingOf = (then: Pending | null): Pending | null => {
  if (!then || typeof then.id !== 'string' || !/^[a-z0-9:-]{1,80}$/i.test(then.id)) return null;
  const extra = plainExtra(then.extra);
  return extra ? { id: then.id, extra } : { id: then.id };
};

/** Keeps the intent: the sign-in was asked for at `now`, and what to run once it is done. */
export function keepIntent(store: Store | null, then: Pending | null, now: number): void {
  try {
    store?.setItem(INTENT_KEY, JSON.stringify({ at: now, then: pendingOf(then) }));
  } catch {
    /* a full or blocked storage: the intent lives for this page only */
  }
}

/** The intent kept in this tab, or null: none, unreadable or older than `INTENT_LASTS_MS` (then dropped). */
export function readIntent(store: Store | null, now: number): Intent | null {
  let raw: string | null = null;
  try {
    raw = store?.getItem(INTENT_KEY) ?? null;
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    const was = JSON.parse(raw) as { at?: unknown; then?: unknown };
    const at = typeof was.at === 'number' && Number.isFinite(was.at) ? was.at : null;
    if (at === null || at > now || now - at > INTENT_LASTS_MS) throw new Error('stale');
    const then = was.then && typeof was.then === 'object' ? pendingOf(was.then as Pending) : null;
    return { at, then };
  } catch {
    dropIntent(store);
    return null;
  }
}

export function dropIntent(store: Store | null): void {
  try {
    store?.removeItem(INTENT_KEY);
  } catch {
    /* nothing to drop */
  }
}

/**
 * The wallet window closed with no wallet connected: the sign-in it was opened for is over. Closed by a connection, the
 * intent stays, and the page's button asks for the signature.
 */
export const shutWithoutWallet = (wasOpen: boolean, isOpen: boolean, connected: boolean): boolean => wasOpen && !isOpen && !connected;

export type Face = 'sign' | 'continue' | 'checking';

/** What the one button says: the wallet asked → «Check your wallet…»; a wallet connected → «Continue — sign in». */
export function faceOf(at: Readonly<{ signing: boolean; connected: boolean }>): Face {
  if (at.signing) return 'checking';
  return at.connected ? 'continue' : 'sign';
}

/**
 * The level bar: the wallet's own level and the engine's share of the way to the next (`levelOf`: XP into this level of
 * the level's span — a level just reached is an empty bar, the top level a full one); a guest is at the first level with
 * an empty bar. `share` is a whole percent.
 */
export function barOf(level: LevelNow | null, levels: readonly Readonly<{ n: number; from: number }>[]): Readonly<{ n: number; xp: number; next: Readonly<{ n: number; from: number }> | null; share: number }> {
  if (!level) return { n: levels[0]?.n ?? 1, xp: 0, next: levels[1] ?? null, share: 0 };
  const share = Number.isFinite(level.share) ? Math.min(1, Math.max(0, level.share)) : 0;
  return { n: level.level.n, xp: level.xp, next: level.next ? { n: level.next.n, from: level.next.from } : null, share: Math.round(share * 100) };
}
