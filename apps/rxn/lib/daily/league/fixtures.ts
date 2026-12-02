/**
 * The forecasters' league's fixtures, for a machine of one's own (`RXN_FORECAST_LEAGUE=fixtures` with Daily
 * Call's fixtures, never on a deployment) and the tests: made-up wallets (one hex digit forty times) with named chances
 * on made-up settled markets over six weeks — enough of them on each market for the crowd's cards — and six in the money
 * league: five with made-up fills in the venue's own shape, one with none (it stands in no table). The fills are as
 * `userFillsByTime` answers and as a settle recorded on Hyperliquid's testnet shows them: `coin`
 * `#<10 · outcome + side>`, `side` `B` / `A`, `dir` `Buy` / `Sell` / `Settlement`, `px`, `sz`, `startPosition`,
 * `closedPnl` and `fee` as text, a trade id (`tid`), an order id and a hash of their own on each; a buy, sometimes a part
 * sold before the settle, then the `Settlement` of what was held at `px` 1.0 or 0.0. Each wallet also bought a few
 * favourites at 0.97 an hour or two before the settle — what the money league no longer counts. The live list comes from
 * `fixtures/list.ts` with its times moved to after today. The same figures on every run.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

import { advance, addDays, dayOf, dayResultOf, priceQuestion, type Answer } from '../../../engine/daily-call.ts';
import { memoryRedis } from '../../memory-redis.ts';
import { fixtureRead as dailyRead, fixtureStore as dailyFixtureStore } from '../fixtures.ts';
import { sha } from '../http.ts';
import type { Read } from '../source.ts';
import type { DailyStore } from '../store.ts';
import { readMember } from './fills.ts';
import { LIST_FIXTURE } from './fixtures/list.ts';
import { liveMarkets } from './markets.ts';
import { redisLeagueStore, type LeagueStore } from './store.ts';

const DAY = 86_400_000;

/** Made-up wallets: one hex digit forty times. */
export const fixtureWallet = (digit: string): string => `0x${digit.repeat(40)}`;
const WALLETS = '123456789abcdef'.split('');
/** The money league's made-up wallets with fills… */
export const MONEY_WALLETS = ['a', 'b', 'c', 'd', 'e'].map(fixtureWallet);
/** …and one that joined with none: in the league, in no table. */
export const EMPTY_MEMBER = fixtureWallet('f');
/** A key that opens wallet `0x1111…` in the fixtures alone: what the eyes put in the browser. */
export const FIXTURE_KEY = 'fixtureKeyForTheForecastersLeagueEyes000001';

/** A made-up settled market: its number, title, sides, the market's chance and its result. */
type Made = Readonly<{ market: number; title: string; sides: readonly [string, string]; chance: number; o: 0 | 1; settles: number }>;

/** The same numbers on every run. */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const COINS = ['BTC', 'ETH', 'SOL', 'HYPE'];
const LEVELS: Readonly<Record<string, number>> = { BTC: 92_000, ETH: 3_200, SOL: 180, HYPE: 42 };

/** Twenty-four made-up markets settled over the last six weeks, the newest yesterday. */
export function madeMarkets(now: number): readonly Made[] {
  const rnd = lcg(228);
  const today = Date.parse(`${dayOf(now)}T06:00:00Z`);
  return Array.from({ length: 24 }, (_, i) => {
    const coin = COINS[i % COINS.length];
    const level = LEVELS[coin] * (0.95 + rnd() * 0.1);
    const target = coin === 'HYPE' || coin === 'SOL' ? Math.round(level) : Math.round(level / 100) * 100;
    const settles = today - (42 - i * 1.75) * DAY;
    const when = new Date(settles).toISOString();
    const chance = Math.round((0.18 + rnd() * 0.64) * 100) / 100;
    const o: 0 | 1 = rnd() < chance ? 1 : 0;
    return { market: 90_001 + i, title: `${coin} above $${target.toLocaleString('en-US')} at ${when.slice(5, 10).replace('-', '/')} ${when.slice(11, 16)} UTC`, sides: ['Yes', 'No'] as const, chance, o, settles: Math.round(settles) };
  });
}

/** Sixty-four made-up hex digits from the generator: a hash of a fill's own. */
const hashOf = (rnd: () => number) => `0x${Array.from({ length: 8 }, () => Math.floor(rnd() * 2 ** 32).toString(16).padStart(8, '0')).join('')}`;

/**
 * The made-up fills of a money-league wallet, newest first as the venue answers: a buy on most made-up markets, now and
 * then a part sold before the settle, then the venue's `Settlement` of what was held; and a few late buys at 0.97.
 */
function moneyFills(address: string, now: number): Record<string, unknown>[] {
  const i = MONEY_WALLETS.indexOf(address);
  if (i < 0) return [];
  const rnd = lcg(900 + i);
  let tid = 400_000_000_000_000 + i * 10_000_000_000;
  let oid = 64_000_000_000 + i * 1_000_000;
  const row = (coin: string, side: 'B' | 'A', dir: 'Buy' | 'Sell' | 'Settlement', px: string, sz: number, time: number, start: number, pnl: number, fee: number) => {
    const builder = dir === 'Settlement' ? {} : { builderFee: (fee / 2).toFixed(8), cloid: hashOf(rnd).slice(0, 34) };
    return { coin, px, sz: `${sz}.0`, side, time, startPosition: `${start}.0`, dir, closedPnl: pnl.toFixed(5), hash: hashOf(rnd), oid: (oid += 7), crossed: true, fee: fee.toFixed(8), ...builder, tid: (tid += 13), feeToken: 'USDC', twapId: null };
  };
  const out: Record<string, unknown>[] = [];
  for (const [n, m] of madeMarkets(now).entries()) {
    if (rnd() < 0.3 - i * 0.04) continue;
    const skill = 0.5 - i * 0.12;
    const lean = m.chance + skill * (m.o - m.chance) + (rnd() - 0.5) * 0.3;
    const side = lean >= 0.5 ? 0 : 1;
    const price = Math.min(0.97, Math.max(0.03, side === 0 ? m.chance + (rnd() - 0.5) * 0.06 : 1 - m.chance + (rnd() - 0.5) * 0.06));
    const px = Number(price.toFixed(5));
    const sz = 10 + Math.floor(rnd() * 40);
    const coin = `#${m.market * 10 + side}`;
    const bought = m.settles - Math.round((1 + rnd() * 2) * DAY);
    const won = (side === 0 ? m.o : 1 - m.o) === 1;
    out.push(row(coin, 'B', 'Buy', px.toFixed(5), sz, bought, 0, 0, sz * px * 0.0007));
    // A part sold before the settle now and then: the settle pays only what was held.
    const sold = rnd() < 0.25 ? Math.floor(sz / 3) : 0;
    if (sold) {
      const exit = Math.min(0.97, Math.max(0.03, px + (rnd() - 0.5) * 0.1));
      out.push(row(coin, 'A', 'Sell', exit.toFixed(5), sold, bought + Math.round(rnd() * 6 * 3_600_000), sz, sold * (exit - px), sold * exit * 0.0007));
    }
    const held = sz - sold;
    out.push(row(coin, 'A', 'Settlement', won ? '1.0' : '0.0', held, m.settles + 7_600, held, won ? held * (1 - px) : -held * px, 0));
    // Every fourth market: the favourite bought at 0.97 an hour and a half before the settle — not counted.
    if (n % 4 === 0) {
      const fav = m.o === 1 ? 0 : 1;
      const favCoin = `#${m.market * 10 + fav}`;
      out.push(row(favCoin, 'B', 'Buy', '0.97000', 100, m.settles - 5_400_000, 0, 0, 100 * 0.97 * 0.0007));
      out.push(row(favCoin, 'A', 'Settlement', '1.0', 100, m.settles + 7_600, 100, 100 * 0.03, 0));
    }
  }
  return out.sort((a, b) => (b.time as number) - (a.time as number));
}

const STAMP = /(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/g;
const FIRST = Date.UTC(2026, 10, 2, 6, 0);

/** The recorded list with every time moved by the same amount, so its soonest market is due tomorrow at 06:00 UTC. */
function listNow(now: number): unknown {
  const shift = Date.parse(`${dayOf(now)}T06:00:00Z`) + DAY - FIRST;
  const move = (text: string) =>
    text.replace(STAMP, (_all, y, mo, d, h, mi) => {
      const t = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)) + shift).toISOString();
      return `${t.slice(0, 4)}${t.slice(5, 7)}${t.slice(8, 10)}-${t.slice(11, 13)}${t.slice(14, 16)}`;
    });
  const meta = LIST_FIXTURE.outcomeMeta;
  return { ...meta, outcomes: meta.outcomes.map((o) => ({ ...o, description: move(o.description) })) };
}

/** One ask of the info API answered from the recorded shapes and the made-up fills. */
export const leagueFixtureRead: Read = async (body) => {
  const b = (body ?? {}) as { type?: string; user?: string };
  if (b.type === 'outcomeMeta') return listNow(Date.now());
  if (b.type === 'outcomeTemplates') return LIST_FIXTURE.outcomeTemplates;
  if (b.type === 'spotMetaAndAssetCtxs') return LIST_FIXTURE.spotMetaAndAssetCtxs;
  if (b.type === 'userFillsByTime') return moneyFills(String(b.user ?? '').toLowerCase(), Date.now());
  if (b.type === 'allMids') {
    const mids: Record<string, string> = { ...((await dailyRead(body)) as Record<string, string>) };
    for (const c of LIST_FIXTURE.spotMetaAndAssetCtxs[1]) if (c.midPx) mids[c.coin] = c.midPx;
    return mids;
  }
  return dailyRead(body);
};

/** The league's store in memory: forecasters, results, the money league, and wallet `0x1111…`'s Daily Call days. */
export async function seedLeague(store: LeagueStore, daily: DailyStore, now: number): Promise<void> {
  const made = madeMarkets(now);
  for (const m of made) await store.keepMarket({ market: m.market, title: m.title, sides: m.sides, due: m.settles });
  for (const [w, digit] of WALLETS.entries()) {
    const wallet = fixtureWallet(digit);
    const rnd = lcg(100 + w);
    // The first few forecast well, the last few worse than the market; two of them too little for the league. Enough
    // forecast each market for the crowd's cards (10 a market).
    const skill = 0.45 - w * 0.06;
    const share = w >= 13 ? 0.25 : 0.92;
    for (const m of made) {
      if (rnd() > share) continue;
      const raw = m.chance + skill * (m.o - m.chance) + (rnd() - 0.5) * 0.2;
      const p = Math.min(99, Math.max(1, Math.round(raw * 100))) / 100;
      const at = m.settles - Math.round((0.5 + rnd() * 3) * DAY);
      await store.forecast(wallet, { market: m.market, p, at, marketP: m.chance }, m.settles);
    }
  }
  for (const m of made) await store.keepResult({ market: m.market, o: m.o, at: m.settles });
  // Two forecasts still waiting on the live list's markets.
  const live = await liveMarkets(leagueFixtureRead, now);
  for (const m of live) await store.keepMarket({ market: m.market, title: m.title, sides: m.sides, due: m.due });
  for (const [i, market] of [6297, 1210].entries()) {
    const c = LIST_FIXTURE.spotMetaAndAssetCtxs[1].find((x) => x.coin === `#${market * 10}`);
    const due = live.find((m) => m.market === market)?.due ?? now + DAY;
    await store.forecast(fixtureWallet('1'), { market, p: 0.55 + i * 0.1, at: now - (i + 1) * 3_600_000, marketP: Number(c?.midPx ?? 0.5) }, due);
  }
  for (const w of [...MONEY_WALLETS, EMPTY_MEMBER]) {
    await store.join(w, now - 50 * DAY);
    await readMember(store, leagueFixtureRead, w, null, now, { weight: 0, pages: 0, stopped: null });
  }
  // Wallet `0x1111…` plays Daily Call too: three weeks of answers and settled days, its key the eyes' own.
  const id = `w:${fixtureWallet('1')}`;
  const today = dayOf(now);
  const player = await daily.player(id);
  let streak = player?.streak;
  for (let i = 21; i >= 2; i--) {
    const day = addDays(today, -i);
    const a: Answer = { pick: i % 3 === 0 ? 'lower' : 'higher', at: Date.parse(`${day}T10:00:00Z`), ref: 91_000, via: 'wallet' };
    await daily.answer(day, id, a);
    const q = await daily.keepQuestion(priceQuestion(day));
    await daily.keepResult(dayResultOf(q, [a], { kind: 'price', price: i % 4 === 0 ? 90_500 : 91_500 }, Date.parse(`${addDays(day, 1)}T00:01:00Z`)));
    if (streak) streak = advance(streak, day)?.streak ?? streak;
  }
  if (player && streak) await daily.putPlayer({ ...player, streak: { ...streak, days: [...new Set([...streak.days, ...player.streak.days])].sort() } });
  await daily.putKey(sha(FIXTURE_KEY), id, 30 * DAY);
}

const HELD = Symbol.for('rxn-league-fixtures');

/** One fixtures store for the whole process, beside Daily Call's. */
export function leagueFixtureStore(): Readonly<{ league: LeagueStore; daily: DailyStore; ready: Promise<void> }> {
  const held = globalThis as unknown as Record<symbol, { league: LeagueStore; daily: DailyStore; ready: Promise<void> } | undefined>;
  if (!held[HELD]) {
    const league = redisLeagueStore(memoryRedis().call);
    const daily = dailyFixtureStore();
    // Daily Call's own seeding runs first: wait for its wallet `0x1111…`, then add the league's on top.
    const ready = (async () => {
      for (let i = 0; i < 40 && !(await daily.player(`w:${fixtureWallet('1')}`)); i++) await new Promise((done) => setTimeout(done, 25));
      await seedLeague(league, daily, Date.now());
    })();
    held[HELD] = { league, daily, ready };
  }
  return held[HELD]!;
}
