/**
 * The account's day limit on this device: what the person set, by account, kept in this browser — one limit
 * for everything RXN sends from here (the ticket, the algorithms, the grid; the agent through MCP takes the same line,
 * `dayLimitText`, in its own configuration). The rule is the engine's (`engine/day-limit.ts`): a stricter limit holds at
 * once, a looser one — or none — from the next local midnight (`tighterDayLimit`), so a day the limit stopped is never
 * opened again by turning it down.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { DAY_LIMIT_NONE, dayBounds, sameDayLimit, sanitizeDayLimit, tighterDayLimit, type DayLimit, type DayOffset } from '../../engine/day-limit.ts';

export const DAY_LIMIT_STORE = 'rxn.daylimit.v1';

/** What is kept for an account: the limit in force, and a looser one waiting for the next midnight. */
export type DayLimitKept = Readonly<{ limit: DayLimit; next: DayLimit | null; from: number | null }>;

const NOTHING: DayLimitKept = { limit: DAY_LIMIT_NONE, next: null, from: null };

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const local = (): Store | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

function readAll(store: Store | null): Record<string, unknown> {
  try {
    const all = JSON.parse(store?.getItem(DAY_LIMIT_STORE) ?? '{}') as unknown;
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A limit this browser would not keep (no storage, or full): it holds for this visit, over what it keeps. */
const visit = new Map<string, DayLimitKept>();

function sanitizeKept(raw: unknown): DayLimitKept {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (!value) return NOTHING;
  const limit = sanitizeDayLimit(value.limit);
  const from = typeof value.from === 'number' && Number.isFinite(value.from) ? value.from : null;
  const next = from !== null && value.next && typeof value.next === 'object' ? sanitizeDayLimit(value.next) : null;
  return { limit, next: next && from !== null ? next : null, from: next ? from : null };
}

/** What is kept for the account, a waiting change applied once its midnight has come. */
export function dayLimitKept(owner: string, now: number = Date.now(), store: Store | null = local()): DayLimitKept {
  const key = owner.toLowerCase();
  const kept = visit.get(key) ?? sanitizeKept(readAll(store)[key]);
  if (kept.next && kept.from !== null && now >= kept.from) return { limit: kept.next, next: null, from: null };
  return kept;
}

/** The limit in force for the account now. */
export function dayLimitFor(owner: string, now: number = Date.now(), store: Store | null = local()): DayLimit {
  return dayLimitKept(owner, now, store).limit;
}

/**
 * The person's new limit: what holds today is the stricter of the one in force and the new, part by part; the new one
 * whole from the next real local midnight (`offset` — the device's `Date#getTimezoneOffset()`, at each moment), when it is
 * looser.
 */
export function saveDayLimit(owner: string, wanted: DayLimit, now: number = Date.now(), offset: DayOffset = (at) => new Date(at).getTimezoneOffset(), store: Store | null = local()): DayLimitKept {
  const key = owner.toLowerCase();
  const asked = sanitizeDayLimit(wanted);
  const today = tighterDayLimit(dayLimitFor(owner, now, store), asked);
  const kept: DayLimitKept = sameDayLimit(today, asked) ? { limit: asked, next: null, from: null } : { limit: today, next: asked, from: dayBounds(now, offset).until };
  try {
    if (!store) throw new Error('no storage');
    store.setItem(DAY_LIMIT_STORE, JSON.stringify({ ...readAll(store), [key]: kept }));
    visit.delete(key);
  } catch {
    visit.set(key, kept);
  }
  return kept;
}
