/**
 * The trader score's server: `/score/<address>`, its month, the receipt of a closed trade, their cards and
 * `/api/score/<address>` all ask here, so a page, its picture and its JSON say the same numbers.
 *
 * - **Off** while `NEXT_PUBLIC_RXN_TRADER_SCORE` is not `on` (`lib/network.ts` `traderScoreOf`): every answer is null and
 *   the routes are the site's 404.
 * - **Reads** go through the score's own budget of Hyperliquid's weight (`budget.ts` `scoreInfoOf`), apart from the one
 *   the public REST and push spend: a busy minute of scores never takes theirs. A spent budget is `busy`, never a queue;
 *   a venue that does not answer is `down`.
 * - **Kept** a few minutes on this instance (`SCORE_KEPT_MS`, a closed trade's receipt longer): many visitors of one
 *   shared link read Hyperliquid once. Nothing about the visitor is kept, and the address only with its public numbers.
 * - **Recorded answers** (`recorded.ts`) stand in for Hyperliquid where a deployment that is not Production names
 *   `RXN_SCORE_FIXTURES=on`: the cloud that builds a preview may not reach the venue.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { addressOf, monthOf, parseTradeKey, type Discipline, type TradeReceipt } from '../../engine/discipline.ts';
import { TRADER_SCORE } from '../network.ts';
import { scoreInfoOf } from './budget.ts';
import { readReceipt, readScore, type Info } from './read.ts';
import { recordedInfo, RECORDED_AT } from './recorded.ts';

export const SCORE_KEPT_MS = 5 * 60_000;
export const RECEIPT_KEPT_MS = 60 * 60_000;
const KEPT_MOST = 500;

/** The CDN keeps a page and its card as long as this instance keeps its numbers. */
export const SCORE_CACHE = 'public, max-age=0, s-maxage=300, stale-while-revalidate=600';

export type Why = 'busy' | 'down';
export type Answer<T> = Readonly<{ ok: true; value: T } | { ok: false; why: Why }>;

type Env = Readonly<Record<string, string | undefined>>;

/** Recorded answers instead of Hyperliquid: only where a deployment that is not Production names them. */
export const fixturesOf = (env: Env = process.env): boolean => env.RXN_SCORE_FIXTURES?.trim().toLowerCase() === 'on' && env.VERCEL_ENV !== 'production';

export const infoOf = (env: Env = process.env): Info => (fixturesOf(env) ? recordedInfo : scoreInfoOf(env));
export const nowOf = (env: Env = process.env): number => (fixturesOf(env) ? RECORDED_AT : Date.now());

const kept = new Map<string, { at: number; ttl: number; value: Promise<unknown> }>();

function keep<T>(key: string, ttl: number, now: number, make: () => Promise<T>): Promise<T> {
  const was = kept.get(key);
  if (was && now - was.at < was.ttl) return was.value as Promise<T>;
  const value = make();
  kept.set(key, { at: now, ttl, value });
  // A read that failed is not kept: the next visitor asks again.
  value.catch(() => kept.delete(key));
  while (kept.size > KEPT_MOST) kept.delete(kept.keys().next().value!);
  return value;
}

async function answer<T>(read: () => Promise<T>): Promise<Answer<T>> {
  try {
    return { ok: true, value: await read() };
  } catch (error) {
    // The reader's own word for a spent budget (`lib/reads/hl.ts` `WeightSpentError`): busy, try again in a minute.
    if ((error as { code?: unknown } | null)?.code === 'WEIGHT_SPENT') return { ok: false, why: 'busy' };
    console.error('[score]', error instanceof Error ? error.message : 'unknown');
    return { ok: false, why: 'down' };
  }
}

/** A month a page may ask: `2026-11`, not after this one; null — all fills read. */
export function askedMonth(raw: unknown, now: number): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return null;
  return raw <= monthOf(now) && raw >= '2023-01' ? raw : null;
}

/** The score of an address, all fills or a month; null — off, or not an address. */
export async function scoreFor(rawAddress: unknown, rawMonth: unknown = null, env: Env = process.env): Promise<Answer<Discipline> | null> {
  const address = addressOf(rawAddress);
  if (!TRADER_SCORE || !address) return null;
  const now = nowOf(env);
  const month = askedMonth(rawMonth, now);
  return answer(() => keep(`s|${address}|${month ?? 'all'}`, SCORE_KEPT_MS, Date.now(), () => readScore(infoOf(env), address, month, now)));
}

/** The receipt of a closed trade; null — off, not an address or a trade's key; `ok` with null — no such trade. */
export async function receiptFor(rawAddress: unknown, rawKey: unknown, env: Env = process.env): Promise<Answer<TradeReceipt | null> | null> {
  const address = addressOf(rawAddress);
  const key = parseTradeKey(rawKey);
  if (!TRADER_SCORE || !address || !key) return null;
  const now = nowOf(env);
  if (key.closedAt > now + 60_000) return null;
  return answer(() => keep(`r|${address}|${rawKey as string}`, RECEIPT_KEPT_MS, Date.now(), () => readReceipt(infoOf(env), address, key, now)));
}

/** The moment the numbers are for: now, or the recorded answers' own. */
export const scoreNow = (env: Env = process.env): number => nowOf(env);
