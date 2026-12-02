/**
 * The person's Guard on this device: which markets they turned it on or off for, by account. A market they
 * never chose follows `GUARD.defaultOn` — the one place that says whether the Guard is on by default. The keeper's
 * pace lives here too: one try per market at a time, and after a refusal a longer wait each time, so a Guard that cannot
 * stand never spends the account's rate on Hyperliquid.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { GUARD } from './tools/guard.ts';

export const GUARD_STORE = 'rxn.guard.v1';

/** The person's choices for an account: market → on or off. */
export type GuardChoices = Readonly<Record<string, boolean>>;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const local = (): Store | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

function readAll(store: Store | null): Record<string, Record<string, boolean>> {
  try {
    const all = JSON.parse(store?.getItem(GUARD_STORE) ?? '{}') as unknown;
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Record<string, Record<string, boolean>>) : {};
  } catch {
    return {};
  }
}

/** Choices this browser would not keep (no storage, or full): they hold for this visit, over what it keeps. */
const visit = new Map<string, Record<string, boolean>>();

/** What the person chose for this account, market by market; only `true` and `false` are kept. */
export function guardChoices(owner: string, store: Store | null = local()): GuardChoices {
  const mine = readAll(store)[owner.toLowerCase()];
  const out: Record<string, boolean> = {};
  if (mine && typeof mine === 'object') for (const [coin, on] of Object.entries(mine)) if (typeof on === 'boolean') out[coin] = on;
  return { ...out, ...visit.get(owner.toLowerCase()) };
}

/** Remember one choice; on a browser that keeps nothing, it holds for this visit only. */
export function rememberGuard(owner: string, coin: string, on: boolean, store: Store | null = local()): GuardChoices {
  const all = readAll(store);
  const key = owner.toLowerCase();
  const { [coin]: _, ...rest } = visit.get(key) ?? {};
  try {
    if (!store) throw new Error('no storage');
    store.setItem(GUARD_STORE, JSON.stringify({ ...all, [key]: { ...all[key], [coin]: on } }));
    visit.set(key, rest);
  } catch {
    visit.set(key, { ...rest, [coin]: on });
  }
  return guardChoices(owner, store);
}

/** Whether the person wants this market guarded: their choice, else the default. */
export function guardWanted(choices: GuardChoices, coin: string, defaultOn: boolean = GUARD.defaultOn): boolean {
  return choices[coin] ?? defaultOn;
}

/** After a refusal the keeper waits this long before trying the same market again: 30 s, a minute, five. */
export const GUARD_RETRY_MS = [30_000, 60_000, 300_000] as const;

/**
 * A move that can wait — the Guard only further from the liquidation than it need be — goes at most this often per
 * market: a cross position whose liquidation breathes with the market would otherwise spend the address's actions.
 */
export const GUARD_SETTLE_MS = 30_000;

/** The keeper's pace, by market: when it last failed and how many times in a row, and when it last moved a Guard. */
export class GuardPace {
  private tries = new Map<string, { failures: number; until: number }>();
  private moved = new Map<string, number>();

  /** Not before the wait after its last refusal; a step that can wait, not within `GUARD_SETTLE_MS` of the last move. */
  due(coin: string, now: number, urgent = true): boolean {
    const entry = this.tries.get(coin);
    if (entry && now < entry.until) return false;
    const last = this.moved.get(coin);
    return urgent || last === undefined || now - last >= GUARD_SETTLE_MS;
  }

  /** Nothing to do this time: not tried again for `GUARD_SETTLE_MS` — a rest, not a refusal. */
  rest(coin: string, now: number): void {
    const entry = this.tries.get(coin);
    this.tries.set(coin, { failures: entry?.failures ?? 0, until: Math.max(entry?.until ?? 0, now + GUARD_SETTLE_MS) });
  }

  failed(coin: string, now: number): void {
    const failures = (this.tries.get(coin)?.failures ?? 0) + 1;
    this.tries.set(coin, { failures, until: now + GUARD_RETRY_MS[Math.min(failures, GUARD_RETRY_MS.length) - 1]! });
  }

  /** A step went; `movedAt` — when, if it moved the Guard. */
  went(coin: string, movedAt: number | null = null): void {
    this.tries.delete(coin);
    if (movedAt !== null) this.moved.set(coin, movedAt);
  }

  clear(): void {
    this.tries.clear();
    this.moved.clear();
  }
}
