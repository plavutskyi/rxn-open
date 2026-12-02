/**
 * Leagues' fixtures, for a machine of one's own (`RXN_LEAGUES=fixtures`, never on a deployment) and the tests: a
 * store in memory (`lib/memory-redis.ts`) seeded with this week's groups — a Practice group of made-up players whose lines
 * went through the same price check as anyone's, and a Silver and a Bronze live group of made-up wallets read from made-up answers in the
 * venue's shapes (`recorded.ts`) — and those answers in place of Hyperliquid. A new Practice player on such a machine
 * arrives with six days of made-up lines and a Challenge started before them (`seedPlayer`), so the page can be seen as
 * it is once the lines are in. Made-up names, made-up figures.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { LEAGUE, liveWeekOf, MARK_MS, weekOf } from '../../engine/league.ts';
import { memoryRedis } from '../memory-redis.ts';
import { candlesOf, priceOk } from '../../engine/league-fills.ts';
import type { Info } from './read.ts';
import { CHALLENGE_DAYS, liveAccountOf, liveWalletOf, practiceLinesOf, recordedLeagueInfo } from './recorded.ts';
import { levsOf, marksOf, ratesOf, refreshPractice } from './run.ts';
import { redisLeagueStore, type LeagueStore } from './store.ts';

const DAY = 86_400_000;

export const fixtureInfo: Info = recordedLeagueInfo(() => Date.now());

/** Lines checked as the run checks them: each fill against the path's own one-minute candles. */
async function checkAll(store: LeagueStore, info: Info, id: string): Promise<void> {
  const lines = await store.lines(id);
  const verdicts = new Map<string, boolean>();
  for (const l of lines) {
    if (l.what === 'funding' || l.what === 'reset') continue;
    const candles = candlesOf(await info({ type: 'candleSnapshot', req: { coin: l.coin, interval: '1m', startTime: l.t - 120_000, endTime: l.t + 60_000 } }));
    verdicts.set(l.id, priceOk(l, candles) === true);
  }
  await store.putVerdicts(id, verdicts);
}

/** The markets as the run reads them: their own leverage, and the hours of this week and the last one on the one path, with their funding. */
export async function seedMarkets(store: LeagueStore, now: number, info: Info = fixtureInfo, coins: readonly string[] = ['BTC', 'ETH', 'SOL', 'HYPE']): Promise<void> {
  await store.putLevs(levsOf(await info({ type: 'meta' })), now);
  const week = weekOf(now);
  for (const w of [weekOf(week.from - 1), week]) {
    const end = Math.min(now, w.to - 1);
    for (const coin of coins) {
      const rates = ratesOf(await info({ type: 'fundingHistory', coin, startTime: w.from, endTime: end }));
      const marks = marksOf(await info({ type: 'candleSnapshot', req: { coin, interval: '1h', startTime: w.from, endTime: end } }), rates).filter((m) => m.t >= w.from && m.t < w.to && m.t + MARK_MS <= now);
      await store.putMarks(coin, w.name, marks, now);
    }
  }
}

/** A new Practice player's made-up week: six days of lines and the Challenge started just before them. */
export async function seedPlayer(store: LeagueStore, id: string, now: number, info: Info = fixtureInfo): Promise<void> {
  const from = Math.floor(now / DAY) * DAY - CHALLENGE_DAYS.length * DAY;
  const lines = practiceLinesOf(7, from, CHALLENGE_DAYS).filter((l) => l.t < now);
  await store.addLines(id, lines.map((l) => ({ ...l, at: l.t + 30_000 })));
  await checkAll(store, info, id);
  if (!(await store.levs())) await seedMarkets(store, now, info);
  const player = await store.player(id);
  if (player) await store.swapChallenge(id, player.challenge, { startedAt: from, state: 'running', endedAt: null });
}

/** This week's seeded groups. */
export async function seedFixtures(store: LeagueStore, now: number, info: Info = fixtureInfo, minFeeRate = 0.00015): Promise<void> {
  const week = weekOf(now);
  await seedMarkets(store, now, info);
  const r = (i: number, k: number) => ((i * 9301 + k * 49297) % 233280) / 233280;
  for (let i = 0; i < 23; i += 1) {
    const id = `fx${String(i).padStart(2, '0')}${'abcdefghijklmnopqrstuvw'[i]}Q7`;
    await store.putPlayer({ id, at: now - 20 * DAY, challenge: null, wallet: null });
    await store.putPlace('practice', id, { tier: 'bronze', joinedAt: now - 20 * DAY, seenAt: now });
    await store.seat('practice', week.name, id, 'bronze', LEAGUE.groupSize);
    const days = Math.max(0, Math.floor((now - week.from) / DAY) + 1);
    const results = Array.from({ length: Math.min(days, 2 + (i % 5)) }, (_, d) => Math.round((r(i, d) - 0.42) * (i % 7 === 3 ? 2_400 : 500)));
    const lines = practiceLinesOf(100 + i, week.from, results).filter((l) => l.t < now);
    await store.addLines(id, lines.map((l) => ({ ...l, at: l.t + 30_000 })));
    await checkAll(store, info, id);
    await refreshPractice(store, id, now, minFeeRate);
  }
  // A Silver group of 17, and a Bronze group of 12 a new live player joins.
  for (let i = 0; i < 29; i += 1) {
    const wallet = liveWalletOf(i);
    const tier = i < 17 ? 'silver' : 'bronze';
    await store.putPlace('live', wallet, { tier, joinedAt: now - 30 * DAY, seenAt: now });
    await store.seat('live', week.name, wallet, tier, LEAGUE.groupSize);
    const a = liveAccountOf(wallet, now);
    await store.putWeekLine('live', wallet, liveWeekOf({ address: wallet, week, portfolio: a.portfolio, fills: [a.fills], fillsAll: true, readAt: now }));
    await store.putReadTime(wallet, now);
  }
}

const FIXTURES = Symbol.for('rxn-league-fixtures');

/** One fixtures store for the whole process, seeded once. */
export function fixtureStore(): Readonly<{ store: LeagueStore; ready: Promise<void> }> {
  const held = globalThis as unknown as Record<symbol, { store: LeagueStore; ready: Promise<void> } | undefined>;
  if (!held[FIXTURES]) {
    const store = redisLeagueStore(memoryRedis().call);
    held[FIXTURES] = { store, ready: seedFixtures(store, Date.now()) };
  }
  return held[FIXTURES]!;
}
