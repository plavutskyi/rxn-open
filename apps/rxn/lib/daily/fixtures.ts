/**
 * Daily Call's fixtures, for a machine of one's own (`RXN_DAILY_CALL=fixtures`, never on a deployment) and the
 * tests: Hyperliquid's answers from `fixtures/btc.ts` — written in the venue's own shapes — with the candles moved to
 * whatever minute is asked for, and a store in memory (`lib/memory-redis.ts`) with made-up wallets and a settled
 * yesterday. Made-up addresses (one digit forty times), made-up figures, the same on every run.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { NEW_STREAK, addDays, advance, dayOf, dayResultOf, priceQuestion, type Answer, type Streak } from '../../engine/daily-call.ts';
import { memoryRedis } from '../memory-redis.ts';
import { BTC_FIXTURE } from './fixtures/btc.ts';
import type { Read } from './source.ts';
import { newPlayer, redisDailyStore, type DailyStore } from './store.ts';

const FIX: Readonly<{ allMids: Readonly<Record<string, string>>; candleSnapshot: readonly Readonly<Record<string, unknown>>[] }> = BTC_FIXTURE;

/** One ask of the info API answered from the recorded shapes: the mids as they are, the candles moved to the minutes asked. */
export const fixtureRead: Read = async (body) => {
  const b = (body ?? {}) as { type?: string; req?: { startTime?: number; endTime?: number } };
  if (b.type === 'allMids') return FIX.allMids;
  if (b.type === 'candleSnapshot') {
    const from = Math.ceil(Number(b.req?.startTime) / 60_000) * 60_000;
    const to = Number(b.req?.endTime);
    const out: Record<string, unknown>[] = [];
    for (let t = from, i = 0; t <= to; t += 60_000, i++) {
      const c = FIX.candleSnapshot[i % FIX.candleSnapshot.length];
      out.push({ ...c, t, T: t + 59_999 });
    }
    return out;
  }
  throw new Error(`no fixture for ${String(b.type)}`);
};

/** Made-up wallets: one digit forty times. */
export const fixtureWallet = (digit: number): string => `0x${String(digit).repeat(40)}`;

const run = (from: string, n: number): Streak => {
  let s = NEW_STREAK;
  for (let i = 0; i < n; i++) s = advance(s, addDays(from, i))?.streak ?? s;
  return s;
};

/** A store in memory with eight made-up wallets on streaks and yesterday settled. */
export async function seedFixtures(store: DailyStore, now: number): Promise<void> {
  const today = dayOf(now);
  const yesterday = addDays(today, -1);
  const lengths = [41, 23, 12, 9, 7, 5, 3, 2];
  const answers: Answer[] = [];
  for (const [i, n] of lengths.entries()) {
    const wallet = fixtureWallet(i + 1);
    const streak = run(addDays(yesterday, -(n - 1)), n);
    await store.putPlayer({ ...newPlayer(`w:${wallet}`, now - n * 86_400_000), streak });
    await store.putBoard(wallet, streak.current, yesterday, streak.freezes);
    const a: Answer = { pick: i % 3 === 2 ? 'lower' : 'higher', at: Date.parse(`${yesterday}T${String(8 + i).padStart(2, '0')}:00:00Z`), ref: 90_800 + i * 75, via: 'wallet' };
    await store.answer(yesterday, `w:${wallet}`, a);
    answers.push(a);
  }
  for (let i = 0; i < 17; i++) {
    const a: Answer = { pick: i % 2 ? 'lower' : 'higher', at: Date.parse(`${yesterday}T12:00:00Z`) + i * 60_000, ref: 91_000 + i * 10, via: 'guest' };
    await store.answer(yesterday, `g:fixtureguest${String(i).padStart(4, '0')}`, a);
    answers.push(a);
  }
  const q = await store.keepQuestion(priceQuestion(yesterday));
  await store.keepResult(dayResultOf(q, answers, { kind: 'price', price: 91_188 }, Date.parse(`${today}T00:01:00Z`)));
  for (let i = 0; i < 6; i++) await store.answer(today, `g:fixturetoday${String(i).padStart(3, '0')}`, { pick: i % 3 ? 'higher' : 'lower', at: now - (i + 1) * 600_000, ref: 91_234.5, via: 'guest' });
}

const FIXTURES = Symbol.for('rxn-daily-fixtures');

/** One fixtures store for the whole process. */
export function fixtureStore(): DailyStore {
  const held = globalThis as unknown as Record<symbol, DailyStore | undefined>;
  if (!held[FIXTURES]) {
    const store = redisDailyStore(memoryRedis().call);
    void seedFixtures(store, Date.now());
    held[FIXTURES] = store;
  }
  return held[FIXTURES]!;
}
