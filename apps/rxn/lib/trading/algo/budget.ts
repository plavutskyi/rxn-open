/**
 * Hyperliquid's request budget of an address, and what of it RXN's algorithms may spend. Hyperliquid's rules
 * (for-developers/api/rate-limits-and-user-limits, read 02.11):
 *
 * - one request per 1 USDC traded since the address began, plus 10 000 to start with; past it, one request every 10 s;
 * - a batch of n orders or n cancels is n requests; the limit counts actions, not reads;
 * - cancels have their own, larger limit: `min(limit + 100 000, limit × 2)` — an order can always be taken off.
 *
 * `userRateLimit` says where the address stands: `nRequestsCap` (10 000 + volume), `nRequestsUsed` and
 * `nRequestsSurplus` (requests reserved and not yet used). An algorithm never spends the last `RESERVE` requests: they
 * are kept for what protects the account — the Guard moving its stop, «Panic» closing every position, a close by hand.
 * An algorithm that reaches the reserve stops and says why; it never goes quiet.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { say } from '../words.ts';

/** Requests no algorithm spends: the Guard's moves and a «Panic» over a dozen positions, with room to spare. */
export const RESERVE = 200;

export type RateLimit = Readonly<{ cap: number; used: number; surplus: number; volume: number }>;

/** `userRateLimit`, or null when the answer is not one. */
export function parseRateLimit(body: unknown): RateLimit | null {
  const record = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  const num = (value: unknown) => {
    const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
    return Number.isFinite(n) ? n : null;
  };
  const cap = num(record?.nRequestsCap);
  const used = num(record?.nRequestsUsed);
  if (cap === null || used === null) return null;
  return { cap, used, surplus: num(record?.nRequestsSurplus) ?? 0, volume: num(record?.cumVlm) ?? 0 };
}

/** Requests the address may still send now, before Hyperliquid's one-in-ten-seconds. */
export function requestsLeft(limit: RateLimit): number {
  return Math.max(0, limit.cap + limit.surplus - limit.used);
}

/** Cancels the address may still send: their own limit, `min(limit + 100 000, limit × 2)`. */
export function cancelsLeft(limit: RateLimit): number {
  const cap = Math.min(limit.cap + 100_000, limit.cap * 2);
  return Math.max(0, cap + limit.surplus - limit.used);
}

/**
 * The budget an algorithm works against: the address's requests as last read, less what was sent since (`spent`), less
 * the reserve. Null `limit` — not read: an algorithm does not start blind.
 */
export type Budget = Readonly<{ limit: RateLimit | null; spent: number }>;

export function spendable(budget: Budget): number | null {
  if (!budget.limit) return null;
  return requestsLeft(budget.limit) - budget.spent - RESERVE;
}

export type BudgetVerdict = Readonly<{ ok: true }> | Readonly<{ ok: false; code: 'BUDGET_UNREAD' | 'BUDGET_RESERVE'; left: number | null }>;

/** Whether `cost` more requests may go from an algorithm now. Cancels are never weighed here: they have their own limit. */
export function maySpend(budget: Budget, cost: number): BudgetVerdict {
  const left = spendable(budget);
  if (left === null) return { ok: false, code: 'BUDGET_UNREAD', left: null };
  if (left < cost) return { ok: false, code: 'BUDGET_RESERVE', left: Math.max(0, left + RESERVE) };
  return { ok: true };
}

/** Hyperliquid's words when the address's requests ran out. */
export function isRateLimited(detail: string | null | undefined): boolean {
  return typeof detail === 'string' && /too many (cumulative )?requests|rate limit/i.test(detail);
}

/** The line an algorithm stops with when the budget does not let it go on. */
export function budgetWords(verdict: Exclude<BudgetVerdict, { ok: true }>): string {
  if (verdict.code === 'BUDGET_UNREAD') return say('budget.unread');
  return say('budget.reserve', { left: String(verdict.left ?? 0) });
}
