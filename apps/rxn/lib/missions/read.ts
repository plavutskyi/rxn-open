/**
 * Missions' reads of Hyperliquid, by RXN's server from public answers only and only when Verify is pressed —
 * never on a view of the page. Each read goes through `Info`, the score's own window of Hyperliquid's weight
 * (`lib/score/budget.ts` `scoreInfoOf`, 300 a minute — never the 600 that trading's REST and push read from): `userFills`
 * and `historicalOrders` of 2,000 rows weigh about 120 each — so a wallet's reads are kept here a few minutes
 * (`READ_KEPT_MS`), and two Verifies of one wallet in that time (its stop, then its Guard) read once. How often a wallet
 * may read at all is `http.ts`'s
 * (`LIMITS.reads`).
 *
 * - **A wallet's trades**: `userFills` (its last 2,000 fills: a full page — the oldest read bounds what is known) and
 *   `historicalOrders` (its last 2,000 orders, every row as Hyperliquid tells it). The orders may fail alone: then the
 *   facts say they were not read, never «no stop».
 * - **A friend**: its `userNonFundingLedgerUpdates` (deposits) and `userFills`, and the inviter's fills (a trade between
 *   the two is not counted).
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { tradeFactsOf, type TradeFacts } from '../../engine/missions.ts';

/** One read of Hyperliquid's `/info`: the body in, the answer's JSON out; throws when the venue does not answer. */
export type Info = (body: Readonly<Record<string, unknown>>) => Promise<unknown>;

export const FILLS_PAGE = 2_000;
export const READ_KEPT_MS = 3 * 60_000;
const KEPT_MOST = 300;

const kept = new Map<string, { at: number; value: Promise<unknown> }>();

/** One answer a few minutes for the same ask: a read that failed is not kept. */
function keep<T>(name: string, now: number, make: () => Promise<T>): Promise<T> {
  const was = kept.get(name);
  if (was && now - was.at < READ_KEPT_MS) return was.value as Promise<T>;
  const value = make();
  kept.set(name, { at: now, value });
  value.catch(() => kept.delete(name));
  while (kept.size > KEPT_MOST) kept.delete(kept.keys().next().value!);
  return value;
}

/** Forgets every kept answer: for the tests. */
export const forgetReads = (): void => kept.clear();

async function fillsOf(info: Info, user: string, now: number): Promise<unknown[]> {
  return keep(`fills|${user}`, now, async () => {
    const answer = await info({ type: 'userFills', user, aggregateByTime: false });
    if (!Array.isArray(answer)) throw new Error('missions: not an answer');
    return answer;
  });
}

async function ordersOf(info: Info, user: string, now: number): Promise<unknown> {
  return keep(`orders|${user}`, now, async () => {
    const answer = await info({ type: 'historicalOrders', user });
    if (!Array.isArray(answer)) throw new Error('missions: not an answer');
    return answer;
  });
}

/** A wallet's trade facts: its fills must answer, its orders may fail alone. */
export async function readTradeFacts(info: Info, wallet: string, now: number): Promise<TradeFacts> {
  const user = wallet.toLowerCase();
  const [fills, orders] = await Promise.all([fillsOf(info, user, now), ordersOf(info, user, now).catch(() => null)]);
  return tradeFactsOf({ address: user, fills: [fills], fillsWhole: fills.length < FILLS_PAGE, orders, readAt: now });
}

export type FriendRead = Readonly<{ ledger: unknown; friendFills: unknown[]; inviterFills: unknown[] }>;

/** What an invitation is checked on: the friend's deposits and fills, and the inviter's fills. */
export async function readFriend(info: Info, inviter: string, friend: string, now: number): Promise<FriendRead> {
  const [ledger, friendFills, inviterFills] = await Promise.all([
    keep(`ledger|${friend}`, now, async () => {
      const answer = await info({ type: 'userNonFundingLedgerUpdates', user: friend, startTime: 0 });
      if (!Array.isArray(answer)) throw new Error('missions: not an answer');
      return answer;
    }),
    fillsOf(info, friend, now),
    fillsOf(info, inviter, now),
  ]);
  return { ledger, friendFills, inviterFills };
}
