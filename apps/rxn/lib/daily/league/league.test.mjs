import assert from 'node:assert/strict';
import test from 'node:test';

import { CROWD_MIN, LEAGUE_MIN_MARKETS, LEAGUE_WINDOW_MS } from '../../../engine/brier.ts';
import { memoryRedis } from '../../memory-redis.ts';
import { budgetedInfo, scoreBudget } from '../../score/budget.ts';
import { sha } from '../http.ts';
import { newPlayer, redisDailyStore } from '../store.ts';
import { ALL_LISTED } from '../../earn/listed.ts';
import { boardOf, drawBoard } from './board.ts';
import { CURSOR_LAG_MS, GIVE_UP_MS, LOOK_EVERY_MS, PAGE, PAGE_MOST, READ_EVERY_MS, SETTLE_EARLY_MS, TURN_WEIGHT, VOID_AFTER_MS, covers, fillsOf, readSome } from './fills.ts';
import { EMPTY_MEMBER, FIXTURE_KEY, MONEY_WALLETS, fixtureWallet, leagueFixtureRead, seedLeague } from './fixtures.ts';
import { leagueModeOf, prizeOf, PRIZE_MAX, witnessesOf } from './flag.ts';
import { LEAGUE_LIMITS, LEAGUE_REFUSALS, leagueMeOf, leagueRoute, placeOpen } from './http.ts';
import { bookMidOf, CLOSE_BEFORE_MS, liveMarkets, outcomeMidsOf, parseLiveList, seenMarkets, takes, takingOf } from './markets.ts';
import { CHANCE_FRESH_MS, LIST_SHARE, liveListOf, SEEN_EVERY_MS } from './shared.ts';
import { forecastCronRoute } from './cron.ts';
import { KNOWN } from './client.ts';
import { dayOf } from '../../../engine/daily-call.ts';
import { flagsOf } from '../../docs/facts.ts';
import { MAX_MEMBERS, redisLeagueStore } from './store.ts';
import { LEAGUE_PATH } from './page.ts';
import { CHANCE_WEIGHT, leagueServed } from './wire.ts';
import { hubOf } from '../../earn/hub.ts';
import { FORECAST_LEAGUE_PATH } from '../../places.ts';
import { existsSync, readFileSync } from 'node:fs';
import { isLocalizedPath, LIVE_LOCALES } from '../../../i18n/config.ts';

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

// The forecasters' league — a wallet's named chances, the venue's own settlements, the money league by its
// edge, the crowd; every read of the venue within the score's weight.

const DAY = 86_400_000;
const HOUR = 3_600_000;
const KEY = 'k'.repeat(43);
const GUEST_KEY = 'g'.repeat(43);
const WALLET = fixtureWallet('7');
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

/** A fill in the venue's own shape (`userFillsByTime`), each with a trade id, an order id and a hash of its own. */
let tid = 900_000_000_000_000;
const fill = (market, side, dir, px, sz, time, start = 0) => {
  tid += 17;
  return { coin: `#${market * 10 + side}`, px: String(px), sz: `${sz}.0`, side: dir === 'Buy' ? 'B' : 'A', time, startPosition: `${start}.0`, dir, closedPnl: '0.0', hash: `0x${tid.toString(16).padStart(64, '0')}`, oid: tid % 1e9, crossed: true, fee: '0.0', tid, feeToken: 'USDC', twapId: null };
};

/** A witness's or a member's fills as the venue answers them: the oldest first from `startTime`, a page of `PAGE` at most. */
const venue = (fills, asked = []) => async (body) => {
  if (body?.type !== 'userFillsByTime') return leagueFixtureRead(body);
  asked.push(body);
  return (fills[body.user] ?? [])
    .filter((f) => f.time >= body.startTime && f.time <= body.endTime)
    .sort((a, b) => a.time - b.time)
    .slice(0, PAGE);
};

/**
 * A settle on Hyperliquid's testnet in the shape `userFills` answered it, newest first: a buy of No, a part sold,
 * the rest settled at 0. Its prices, sizes and times as they were; its ids and hashes made up.
 */
const SETTLED_ON_TESTNET = [
  {
    "coin": "#258951",
    "px": "0.0",
    "sz": "7.0",
    "side": "A",
    "time": 1793588407600,
    "startPosition": "7.0",
    "dir": "Settlement",
    "closedPnl": "-6.22958",
    "hash": "0xa1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1",
    "oid": 11000001,
    "crossed": true,
    "fee": "0.0",
    "tid": 22000000001,
    "feeToken": "USDC",
    "twapId": null
  },
  {
    "coin": "#258951",
    "px": "0.82994",
    "sz": "6.0",
    "side": "A",
    "time": 1793554816035,
    "startPosition": "13.0",
    "dir": "Sell",
    "closedPnl": "-0.36",
    "hash": "0xb2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2",
    "oid": 11000003,
    "crossed": true,
    "fee": "0.00448166",
    "builderFee": "0.00099592",
    "tid": 22000000003,
    "cloid": "0xd4d4d4d4d4d4d4d4d4d4d4d4d4d4d4d4",
    "feeToken": "USDC",
    "twapId": null
  },
  {
    "coin": "#258951",
    "px": "0.88994",
    "sz": "13.0",
    "side": "B",
    "time": 1793554801055,
    "startPosition": "0.0",
    "dir": "Buy",
    "closedPnl": "0.0",
    "hash": "0xc3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3",
    "oid": 11000005,
    "crossed": true,
    "fee": "0.00231384",
    "builderFee": "0.00231384",
    "tid": 22000000005,
    "cloid": "0xe5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5",
    "feeToken": "USDC",
    "twapId": null
  }
];

async function world({ fills = {}, onVercel = false, call = null, asked = [] } = {}) {
  const daily = redisDailyStore(memoryRedis().call);
  const redis = memoryRedis();
  const league = redisLeagueStore(call ? call(redis.call) : redis.call);
  const now = Date.now();
  await daily.putPlayer(newPlayer(`w:${WALLET}`, now));
  await daily.putKey(sha(KEY), `w:${WALLET}`, DAY);
  await daily.putPlayer(newPlayer('g:guestguestguest1', now));
  await daily.putKey(sha(GUEST_KEY), 'g:guestguestguest1', DAY);
  const read = venue(fills, asked);
  const deps = (more = {}) => ({ league, daily, read, chance: read, now, onVercel, ...more });
  const ask = async (body, { headers = {}, more = {} } = {}) => {
    const res = await leagueRoute(deps(more), new Request('https://rxn.gg/api/daily/league', { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }, body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  return { daily, league, redis, read, now, ask, asked };
}

test('the switch: «on» only with Daily Call on; the fixtures only with its fixtures, never on a deployment', () => {
  assert.equal(leagueModeOf({ RXN_FORECAST_LEAGUE: 'on', RXN_DAILY_CALL: 'on' }), 'on');
  assert.equal(leagueModeOf({ RXN_FORECAST_LEAGUE: 'on' }), 'off');
  assert.equal(leagueModeOf({ RXN_FORECAST_LEAGUE: 'yes', RXN_DAILY_CALL: 'on' }), 'off');
  assert.equal(leagueModeOf({ RXN_FORECAST_LEAGUE: 'fixtures', RXN_DAILY_CALL: 'fixtures' }), 'fixtures');
  assert.equal(leagueModeOf({ RXN_FORECAST_LEAGUE: 'fixtures', RXN_DAILY_CALL: 'fixtures', VERCEL_ENV: 'production' }), 'off');
  assert.deepEqual(witnessesOf({ RXN_FORECAST_WITNESSES: ` ${fixtureWallet('A')}, nope, ${fixtureWallet('a')}` }), [fixtureWallet('a')]);
});

test('the way in: a card on the Rewards page and a line on Daily Call, only where the league’s page answers', async () => {
  const on = { RXN_FORECAST_LEAGUE: 'on', RXN_DAILY_CALL: 'on', KV_REST_API_URL: 'https://example.upstash.io', KV_REST_API_TOKEN: 'made-up' };
  assert.equal(leagueServed(on), true);
  // Switched on without a store, or without Daily Call: its page is the 404, so nothing links it.
  assert.equal(leagueServed({ RXN_FORECAST_LEAGUE: 'on', RXN_DAILY_CALL: 'on' }), false);
  assert.equal(leagueServed({ ...on, RXN_DAILY_CALL: 'off' }), false);
  assert.equal(leagueServed({ ...on, RXN_FORECAST_LEAGUE: '' }), false);
  assert.equal(leagueServed({ RXN_FORECAST_LEAGUE: 'fixtures', RXN_DAILY_CALL: 'fixtures' }), true);
  // The Rewards page: right after Daily Call where it is served, nowhere where it is not.
  const served = { missions: true, daily: true, score: true, referrals: true, season: false, listed: ALL_LISTED };
  assert.deepEqual(hubOf({ ...served, forecast: true }).today.map((p) => p.id), ['missions', 'daily', 'forecast', 'score', 'referrals']);
  assert.equal(hubOf({ ...served, forecast: true }).today.find((p) => p.id === 'forecast').path, LEAGUE_PATH);
  const off = hubOf({ ...served, forecast: false });
  assert.ok(![...off.today, ...off.more].some((p) => p.id === 'forecast'));
  assert.equal(FORECAST_LEAGUE_PATH, LEAGUE_PATH);
  // A page every language has: the language menu keeps it, and each language's own route is there.
  assert.ok(isLocalizedPath(LEAGUE_PATH));
  for (const locale of LIVE_LOCALES) assert.ok(existsSync(new URL(`../../../app/${locale === 'en' ? '(site)' : locale}/daily/league/page.tsx`, import.meta.url)), locale);
  // Daily Call's page draws its line from the same test.
  const daily = read('lib/daily/page.ts');
  assert.match(daily, /league: !leagueServed\(env\) \? null :/);
  assert.match(read('components/rewards/Hub.tsx'), /forecast: leagueServed\(env\)/);
});

test('off — 404; another site — 403; every answer private', async () => {
  const w = await world();
  assert.equal((await w.ask({ step: 'me', key: KEY }, { more: { league: null } })).status, 404);
  const other = await w.ask({ step: 'me', key: KEY }, { headers: { 'sec-fetch-site': 'cross-site' } });
  assert.equal(other.status, 403);
  assert.match(other.headers.get('cache-control'), /no-store/);
});

test('a request is checked whole before it counts against the limits', async () => {
  const w = await world();
  for (let i = 0; i < LEAGUE_LIMITS.caller + 5; i++) assert.equal((await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.625 })).status, 400);
  assert.equal((await w.ask({ step: 'me', key: KEY })).status, 200);
});

test('a guest names nothing: the league is a signed wallet’s', async () => {
  const w = await world();
  assert.deepEqual((await w.ask({ step: 'me', key: GUEST_KEY })).body, { me: null });
  const r = await w.ask({ step: 'forecast', key: GUEST_KEY, market: 6297, p: 0.6 });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'wallet');
});

test('a wallet names a chance once a market; the market’s own chance stamped beside it; the same chance again is a retry', async () => {
  const w = await world();
  const live = await liveMarkets(w.read, w.now);
  assert.ok(live.length >= 3);
  assert.ok(live.every((m) => m.chance >= 0.05 && m.chance <= 0.95));
  const r = await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  assert.equal(r.status, 201);
  assert.equal(r.body.forecast.p, 0.6);
  assert.equal(r.body.forecast.marketP, 0.43);
  assert.equal(r.body.me.free.pending, 1);
  assert.equal(r.body.me.forecasts[0].title.startsWith('BTC above'), true);
  // The same chance once more — a retry whose first answer was lost — is answered as written; another is refused.
  assert.equal((await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 })).status, 201);
  const again = await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.3 });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'named');
  assert.equal((await w.league.forecastsOf(WALLET)).length, 1);
  assert.equal((await w.league.forecastsOf(WALLET))[0].p, 0.6);
  // A chance that is no whole percent, a sure one, a market not on the list.
  assert.equal((await w.ask({ step: 'forecast', key: KEY, market: 6298, p: 0.555 })).status, 400);
  assert.equal((await w.ask({ step: 'forecast', key: KEY, market: 6298, p: 1 })).status, 400);
  assert.equal((await w.ask({ step: 'forecast', key: KEY, market: 424242, p: 0.5 })).body.code, 'shut');
});

test('a forecast is one script: written whole or not at all, and an answer lost on the way never blocks the retry', async () => {
  let lose = true;
  // A transport that runs the script and then loses its answer, once.
  const call = (inner) => async (command) => {
    const answer = await inner(command);
    if (lose && command[0] === 'EVAL' && String(command[1]).startsWith('-- rxnleague:forecast')) {
      lose = false;
      throw new Error('the answer was lost');
    }
    return answer;
  };
  const w = await world({ call });
  await assert.rejects(w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 }));
  // Everything the script writes is there: the market's hash, the wallet's, the players, the open markets.
  assert.equal((await w.league.forecastsOf(WALLET))[0].p, 0.6);
  assert.equal(await w.league.playerCount(w.now), 1);
  assert.deepEqual(await w.league.open(), [6297]);
  const retry = await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  assert.equal(retry.status, 201);
  assert.equal(retry.body.me.forecasts.length, 1);
  // One write for the forecast: no HSETNX, SADD or PEXPIRE of its own outside the script.
  const writes = w.redis.commands.filter((c) => ['HSET', 'HSETNX', 'SADD', 'ZADD', 'PEXPIRE'].includes(c));
  assert.deepEqual(writes, []);
});

test('places closed to RXN’s derivatives are outside the league; on Vercel an unknown place too', async () => {
  const headers = (country, region) => ({ get: (n) => (n === 'x-vercel-ip-country' ? (country ?? null) : n === 'x-vercel-ip-country-region' ? (region ?? null) : null) });
  assert.equal(placeOpen(headers('DE'), true), true);
  assert.equal(placeOpen(headers('US'), true), false);
  assert.equal(placeOpen(headers('GB'), true), false);
  assert.equal(placeOpen(headers('CA'), true), false);
  assert.equal(placeOpen(headers('UA', '43'), true), false);
  assert.equal(placeOpen(headers('UA', '30'), true), true);
  assert.equal(placeOpen(headers(null), true), false);
  assert.equal(placeOpen(headers(null), false), true);
  const w = await world({ onVercel: true });
  const us = await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 }, { headers: { 'x-vercel-ip-country': 'US', 'x-real-ip': '1.2.3.4' } });
  assert.equal(us.status, 451);
  assert.equal((await w.ask({ step: 'join', key: KEY }, { headers: { 'x-vercel-ip-country': 'GB', 'x-real-ip': '1.2.3.4' } })).status, 451);
  assert.equal((await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 }, { headers: { 'x-vercel-ip-country': 'DE', 'x-real-ip': '1.2.3.4' } })).status, 201);
});

test('a result only from the venue’s Settlement fill, read from a witness over the stretch around the market’s due time', async () => {
  const witness = fixtureWallet('9');
  const fills = {};
  const asked = [];
  const w = await world({ fills, asked });
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  await w.ask({ step: 'forecast', key: KEY, market: 6298, p: 0.7 });
  assert.deepEqual([...(await w.league.open())].sort(), [6297, 6298]);
  const due = (await w.league.market(6297)).due;
  const settled = due + 20 * 60_000;
  fills[witness] = [fill(6297, 1, 'Buy', 0.6, 20, due - 3 * DAY), fill(6297, 1, 'Settlement', '1.0', 20, settled, 20)];
  // Hours before any market is due: no witness is read at all.
  assert.equal((await readSome(w.league, w.read, [witness], w.now)).pages, 0);
  assert.equal(asked.length, 0);
  const at = due + HOUR;
  const turn = await readSome(w.league, w.read, [witness], at);
  assert.equal(turn.read, 1);
  assert.equal(turn.stopped, null);
  // From two hours before the market was due — never the witness's whole history.
  assert.equal(asked[0].startTime, due - SETTLE_EARLY_MS);
  assert.equal(asked[0].endTime, at);
  // No paid 1 a share: Yes settled at 0.
  assert.deepEqual(await w.league.result(6297), { market: 6297, o: 0, at: settled });
  assert.equal(await w.league.result(6298), null);
  assert.deepEqual(await w.league.open(), [6298]);
  const player = await w.daily.player(`w:${WALLET}`);
  const me = await leagueMeOf(w.league, w.daily, player, at);
  assert.equal(me.free.n, 1);
  assert.equal(me.free.goal, LEAGUE_MIN_MARKETS);
  assert.equal(me.free.pending, 1);
  close(me.free.brier, 0.36);
  close(me.free.marketBrier, 0.43 ** 2);
  close(me.free.beat, 0.43 ** 2 - 0.36);
  // Each forecast's own score is the engine's (`judgeOf`): beside the result while in the window, none once out of it.
  close(me.forecasts.find((f) => f.market === 6297).brier, 0.36);
  const late = await leagueMeOf(w.league, w.daily, player, w.now + LEAGUE_WINDOW_MS + DAY);
  const old = late.forecasts.find((f) => f.market === 6297);
  assert.equal(old.o, 0);
  assert.equal(old.brier, null);
  assert.equal(late.free.n, 0);
  // A turn a minute: the same minute reads nobody again.
  assert.equal((await readSome(w.league, w.read, [witness], at)).pages, 0);
  assert.deepEqual(
    fillsOf([{ coin: 'BTC', dir: 'Open Long', px: '1', sz: '1', time: 1 }, { coin: '#62970', dir: 'Split Outcome', px: '1', sz: '1', time: 1 }]),
    [],
  );
});

test('void only when sure: every witness read over the market’s stretch with no settle — a witness not read keeps it waiting', async () => {
  const [a, b] = [fixtureWallet('8'), fixtureWallet('9')];
  const down = new Set([b]);
  const w = await world();
  // The venue fails for witness b while it is «down».
  const read = async (body) => {
    if (body?.type === 'userFillsByTime' && down.has(body.user)) throw new Error('Hyperliquid answered 500');
    return w.read(body);
  };
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const due = (await w.league.market(6297)).due;
  // Still waiting the day after it was due.
  await readSome(w.league, read, [a, b], due + DAY);
  assert.deepEqual(await w.league.open(), [6297]);
  // Two days on: a was read over the whole stretch, b never — not sure, so not void.
  const late = due + VOID_AFTER_MS + 60_000;
  assert.equal((await readSome(w.league, read, [a, b], late)).voided, 0);
  assert.deepEqual(await w.league.open(), [6297]);
  const looks = await w.league.looks([a, b]);
  assert.ok(covers(looks.get(a), due));
  assert.equal(looks.get(b), undefined);
  // b answers again: read too, and only now the market is void.
  down.clear();
  const turn = await readSome(w.league, read, [a, b], late + LOOK_EVERY_MS + 60_000);
  assert.equal(turn.voided, 1);
  assert.deepEqual(await w.league.open(), []);
  assert.equal((await w.league.result(6297)).o, null);
  const me = await leagueMeOf(w.league, w.daily, await w.daily.player(`w:${WALLET}`), late + 5 * 60_000);
  assert.equal(me.free.pending, 0);
  assert.equal(me.free.n, 0);
  assert.equal(me.forecasts[0].void, true);
  assert.equal(me.forecasts[0].brier, null);
  // The venue's settle read after all replaces the void.
  await w.league.keepResult({ market: 6297, o: 1, at: due + 10_000 });
  assert.equal((await w.league.result(6297)).o, 1);
  // A witness the venue never answers for holds a market no longer than two weeks.
  const stuck = await world();
  await stuck.ask({ step: 'forecast', key: KEY, market: 6298, p: 0.6 });
  const due2 = (await stuck.league.market(6298)).due;
  const never = async (body) => (body?.type === 'userFillsByTime' ? Promise.reject(new Error('down')) : stuck.read(body));
  assert.equal((await readSome(stuck.league, never, [b], due2 + GIVE_UP_MS - DAY)).voided, 0);
  assert.equal((await readSome(stuck.league, never, [b], due2 + GIVE_UP_MS)).voided, 1);
  // Without witnesses, two days after it was due: void, as Daily Call's outcomes.
  const alone = await world();
  await alone.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  assert.equal((await readSome(alone.league, alone.read, [], due + VOID_AFTER_MS + 60_000)).voided, 1);
  // A settle at a fraction is void: never counted as a result.
  const witness = fixtureWallet('7');
  const halfFills = {};
  const half = await world({ fills: halfFills });
  await half.ask({ step: 'forecast', key: KEY, market: 6298, p: 0.7 });
  halfFills[witness] = [fill(6298, 0, 'Buy', 0.5, 10, due2 - DAY), fill(6298, 0, 'Settlement', '0.5', 10, due2 + 60_000, 10)];
  await readSome(half.league, half.read, [witness], due2 + HOUR);
  assert.equal((await half.league.result(6298)).o, null);
  assert.deepEqual(await half.league.open(), []);
});

test('a void is worked out after the turn’s reads: a settle read in the same turn wins', async () => {
  const witness = fixtureWallet('9');
  const fills = {};
  const w = await world({ fills });
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const due = (await w.league.market(6297)).due;
  // The settle came late — a day and a half after the due time — and is read only now, two days and more after it.
  fills[witness] = [fill(6297, 0, 'Settlement', '1.0', 5, due + 36 * HOUR, 5)];
  const turn = await readSome(w.league, w.read, [witness], due + VOID_AFTER_MS + HOUR);
  assert.equal(turn.voided, 0);
  assert.equal((await w.league.result(6297)).o, 1);
});

test('the reads stay within the score’s weight: each page weighed, a spent budget ends the turn without failing', async () => {
  const witness = fixtureWallet('9');
  const fills = {};
  const asked = [];
  const w = await world({ fills, asked });
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const due = (await w.league.market(6297)).due;
  // 2,500 fills of the witness from before the market was due: more than one page; the settle after them.
  const many = [];
  for (let i = 0; i < 2_500; i++) many.push(fill(7_000 + (i % 50), 0, 'Buy', 0.5, 1, due - SETTLE_EARLY_MS + i * 60_000));
  many.push(fill(6297, 0, 'Settlement', '1.0', 1, due + 2_600 * 60_000, 1));
  fills[witness] = many;
  assert.equal(PAGE_MOST, 120);
  // The score's pages spent 290 of the minute's 300: the league's first page does not fit — the turn ends, nothing fails.
  let t = due + 2_700 * 60_000;
  const budget = scoreBudget(null, undefined, () => t);
  await budget.take(290);
  const read = budgetedInfo(w.read, budget);
  const spent = await readSome(w.league, read, [witness], t);
  assert.equal(spent.pages, 0);
  assert.equal(spent.stopped, 'budget');
  assert.equal(asked.length, 0);
  // The next minute: one full page — its own 20 before, its 2,000 rows after: 120 — and the turn's share is used.
  t += 61_000;
  const first = await readSome(w.league, read, [witness], t);
  assert.equal(first.pages, 1);
  assert.equal(first.weight, 120);
  assert.equal(first.stopped, 'turn');
  assert.equal(await w.league.result(6297), null);
  // The minute after: the read goes on from where it stopped, never from the start.
  t += 61_000;
  const second = await readSome(w.league, read, [witness], t);
  assert.equal(second.read, 1);
  assert.equal(asked.at(-1).startTime, many.slice().sort((a, b) => a.time - b.time)[PAGE - 1].time);
  assert.equal((await w.league.result(6297)).o, 1);
  // A turn's own share: two full pages would pass `TURN_WEIGHT`, so the second waits for the next turn.
  assert.ok(2 * PAGE_MOST > TURN_WEIGHT);
});

test('a look that reached the present asks only what came since; a member’s read too', async () => {
  const witness = fixtureWallet('9');
  const asked = [];
  const w = await world({ fills: { [witness]: [], [WALLET]: [fill(6297, 1, 'Buy', 0.6, 20, Date.now() - 3 * DAY)] }, asked });
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const due = (await w.league.market(6297)).due;
  const at = due + 10 * 60_000;
  await readSome(w.league, w.read, [witness], at);
  assert.equal(asked[0].startTime, due - SETTLE_EARLY_MS);
  // Not looked at again within two minutes; then from the last look, less a quarter of an hour.
  assert.equal((await readSome(w.league, w.read, [witness], at + 60_000)).pages, 0);
  await readSome(w.league, w.read, [witness], at + LOOK_EVERY_MS);
  assert.equal(asked[1].startTime, at - CURSOR_LAG_MS);
  // A member: its first read from the league's window back, then — half an hour on — only what came since.
  const m = [];
  const member = await world({ fills: { [WALLET]: [fill(6297, 1, 'Buy', 0.6, 20, Date.now() - 3 * DAY)] }, asked: m });
  await member.ask({ step: 'join', key: KEY });
  await readSome(member.league, member.read, [], member.now);
  assert.equal(m[0].startTime, member.now - LEAGUE_WINDOW_MS);
  assert.equal((await readSome(member.league, member.read, [], member.now + 10 * 60_000)).pages, 0);
  await readSome(member.league, member.read, [], member.now + READ_EVERY_MS);
  assert.equal(m[1].startTime, member.now - CURSOR_LAG_MS);
});

test('the witnesses keep their place: a queue of members never read does not starve them', async () => {
  const witness = fixtureWallet('9');
  const fills = {};
  const asked = [];
  const w = await world({ fills, asked });
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const due = (await w.league.market(6297)).due;
  fills[witness] = [fill(6297, 1, 'Buy', 0.6, 20, due - DAY), fill(6297, 1, 'Settlement', '1.0', 20, due + 60_000, 20)];
  for (const d of '0123456abcdef') await w.league.join(fixtureWallet(d), w.now - DAY);
  await readSome(w.league, w.read, [witness], due + HOUR);
  assert.equal(asked[0].user, witness);
  assert.equal((await w.league.result(6297)).o, 0);
});

/**
 * A venue that answers only an address's newest 10 000 fills, as Hyperliquid does: of those, the ones from `startTime`
 * to `endTime`, the oldest first, a page of `PAGE` at most. Fills sorted by time once; each ask found by halving.
 */
const cappedVenue = (sorted, asked = []) => {
  const firstAt = (t, lo = 0) => {
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].time < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return async (body) => {
    if (body?.type !== 'userFillsByTime') return leagueFixtureRead(body);
    asked.push(body);
    const end = firstAt(body.endTime + 1);
    const from = Math.max(end - 10_000, firstAt(body.startTime));
    return sorted.slice(from, Math.min(end, from + PAGE));
  };
};

test('a witness that trades all day: its settle is read minutes after it, inside the venue’s newest 10 000 fills', async () => {
  const witness = fixtureWallet('9');
  const w = await world();
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const due = (await w.league.market(6297)).due;
  // 400 fills a minute — 10 000 in 25 minutes — for the day before the due time and the hours after; the settle among them.
  const sorted = [];
  const from = due - DAY;
  for (let t = from; t < due + 3 * HOUR; t += 150) sorted.push({ coin: '#70000', px: '0.5', sz: '1.0', side: 'B', time: t, dir: 'Buy', tid: t });
  const settledAt = due + 37 * 60_000;
  sorted.push({ coin: '#62971', px: '1.0', sz: '20.0', side: 'A', time: settledAt, dir: 'Settlement', tid: 1 });
  sorted.sort((a, b) => a.time - b.time);
  const asked = [];
  const read = cappedVenue(sorted, asked);
  // A turn every minute, from two hours before the due time, as the cron takes them.
  let found = null;
  for (let t = due - SETTLE_EARLY_MS; t <= due + 2 * HOUR && found === null; t += 60_000) {
    await readSome(w.league, read, [witness], t);
    if (await w.league.result(6297)) found = t;
  }
  assert.ok(found !== null, 'the settle was read');
  assert.ok(found - settledAt <= 5 * 60_000, `read ${(found - settledAt) / 60_000} minutes after the settle`);
  assert.equal((await w.league.result(6297)).o, 0);
  // Never asked from further back than the stretch: the witness's earlier day is never read.
  assert.ok(asked.every((b) => b.startTime >= due - SETTLE_EARLY_MS));
});

test('the money league: joined by the wallet, scored by the edge of its real buys; a buy at 0.97 counts for nothing', async () => {
  const t = Date.now() - 40 * DAY;
  const fills = [];
  for (let i = 0; i < 12; i++) {
    const at = t + i * 3 * DAY;
    // Yes bought at 0.30; it won one market in three: an edge of 0.70 or −0.30.
    const won = i % 3 === 0;
    fills.push(fill(70_000 + i, 0, 'Buy', 0.3, 20, at), fill(70_000 + i, 0, 'Settlement', won ? '1.0' : '0.0', 20, at + DAY, 20));
    // And the favourite of each, at 0.97 an hour and a half before the settle: not counted.
    fills.push(fill(71_000 + i, 0, 'Buy', 0.97, 100, at + DAY - 90 * 60_000), fill(71_000 + i, 0, 'Settlement', '1.0', 100, at + DAY, 100));
  }
  // The testnet settle as the venue answered it: No bought at 0.88994, 6 of 13 sold, the rest settled at 0.
  const shift = Date.now() - 20 * DAY - SETTLED_ON_TESTNET.at(-1).time;
  for (const f of SETTLED_ON_TESTNET) fills.push({ ...f, time: f.time + shift });
  const w = await world({ fills: { [WALLET]: fills } });
  const joined = await w.ask({ step: 'join', key: KEY });
  assert.equal(joined.status, 200);
  assert.equal(joined.body.me.money.joined, true);
  assert.equal(joined.body.me.money.read, false);
  await readSome(w.league, w.read, [], w.now);
  const me = (await w.ask({ step: 'me', key: KEY })).body.me;
  assert.equal(me.money.n, 13);
  assert.equal(me.money.qualifies, true);
  close(me.money.edge, (4 * 0.7 + 8 * -0.3 - 0.88994) / 13);
  assert.equal(me.money.status, null);
  // The money league's results are kept for the league too.
  assert.equal((await w.league.result(70_000)).o, 1);
  const left = await w.ask({ step: 'leave', key: KEY });
  assert.equal(left.body.me.money.joined, false);
  assert.deepEqual(await w.league.members(), []);
  assert.equal(await w.league.positions(WALLET), null);
});

test('a market nobody forecast is held to an hour before it was due once seen live — never to its late settle', async () => {
  const due = Date.now() - 10 * DAY;
  // Yes bought at 0.60 half an hour after the market was due, its settle two hours later still to come.
  const fills = { [WALLET]: [fill(72_000, 0, 'Buy', 0.6, 20, due + 30 * 60_000), fill(72_000, 0, 'Settlement', '1.0', 20, due + 3 * HOUR, 20)] };
  const scored = async (seen) => {
    const w = await world({ fills });
    await w.ask({ step: 'join', key: KEY });
    if (seen) await w.league.keepMarkets([{ market: 72_000, title: 'BTC above $90,000', sides: ['Yes', 'No'], due }]);
    await readSome(w.league, w.read, [], w.now);
    return (await w.league.positions(WALLET)).edges.map((e) => e.market);
  };
  // Its due time unknown, the settle stands for it: the buy came more than an hour before that.
  assert.deepEqual(await scored(false), [72_000]);
  // Seen live, its due time is known: a buy after it counts for nothing.
  assert.deepEqual(await scored(true), []);
  // The live list keeps every market's due time, whatever its chance: one all but decided too.
  const seen = await seenMarkets(leagueFixtureRead);
  assert.deepEqual(takingOf(seen, Date.now()).map((m) => m.market), (await liveMarkets(leagueFixtureRead, Date.now())).map((m) => m.market));
  const decided = [{ ...seen[0], chance: 0.99 }, { ...seen[0], market: 1, chance: Number.NaN }, seen[0]];
  assert.deepEqual(takingOf(decided, Date.now()).map((m) => m.market), [seen[0].market]);
  // Kept once: a market already known keeps the first word on it.
  const w = await world();
  await w.league.keepMarkets([{ market: 5, title: 'First', sides: ['Yes', 'No'], due: 1 }]);
  await w.league.keepMarkets([{ market: 5, title: 'Second', sides: ['Yes', 'No'], due: 2 }, { market: 6, title: 'Six', sides: ['A', 'B'], due: 3 }]);
  assert.equal((await w.league.market(5)).title, 'First');
  assert.equal((await w.league.market(6)).due, 3);
});

test('the money league holds at most its number of wallets: one more is told it is full', async () => {
  const w = await world();
  for (let i = 0; i < MAX_MEMBERS; i++) await w.redis.call(['ZADD', 'forecast:members', i, `0x${i.toString(16).padStart(40, '0')}`]);
  const full = await w.ask({ step: 'join', key: KEY });
  assert.equal(full.status, 409);
  assert.equal(full.body.code, 'full');
  assert.equal((await w.league.members()).length, MAX_MEMBERS);
});

test('a member’s edges stay until its next read; only wallets with HIP-4 fills stand in the money table', async () => {
  const daily = redisDailyStore(memoryRedis().call);
  const league = redisLeagueStore(memoryRedis().call);
  const now = Date.now();
  await daily.putPlayer(newPlayer(`w:${fixtureWallet('1')}`, now - 50 * DAY));
  await seedLeague(league, daily, now);
  const kept = await league.positions(MONEY_WALLETS[0]);
  assert.ok(kept.edges.length >= LEAGUE_MIN_MARKETS);
  // A day on, every member is due again: their edges are still there — old, never gone — and still on the table.
  const later = now + DAY;
  assert.deepEqual(await league.positions(MONEY_WALLETS[0]), kept);
  const board = await drawBoard(league, later);
  assert.ok(board.money.length >= 3);
  // The member with no HIP-4 fill is in the league, in no table and not counted.
  assert.ok((await league.members()).includes(EMPTY_MEMBER));
  assert.equal((await league.positions(EMPTY_MEMBER)).hip4, 0);
  assert.equal(board.moneyMembers, MONEY_WALLETS.length);
  assert.ok(!board.moneyOrder.includes(EMPTY_MEMBER));
});

test('the players are a sorted set by their last forecast: out of the window, out of the set', async () => {
  const w = await world();
  const at = w.now - 10 * DAY;
  await w.league.forecast(fixtureWallet('1'), { market: 1, p: 0.5, at, marketP: 0.5 }, at + DAY);
  await w.league.forecast(fixtureWallet('2'), { market: 2, p: 0.5, at: w.now - HOUR, marketP: 0.5 }, w.now + DAY);
  assert.equal(await w.league.playerCount(w.now), 2);
  assert.equal(await w.league.playerCount(at + LEAGUE_WINDOW_MS + 1), 1);
  // Trimmed for good, not only filtered.
  assert.deepEqual(await w.redis.call(['ZRANGE', 'forecast:players', 0, -1]), [fixtureWallet('2')]);
});

test('the tables: by the beat of the market from 10 settled markets over 3 weeks; the crowd from 10 forecasts with n said', async () => {
  const w = await world();
  const now = w.now;
  // Twelve forecasters on twelve markets, the market at 50 %, each settled Yes. Wallet 1 says 90 %, wallet 2 75 %…
  const wallets = '123456789abc'.split('').map(fixtureWallet);
  for (let m = 0; m < 12; m++) {
    const market = 80_000 + m;
    const due = now - (30 - m * 2) * DAY;
    await w.league.keepMarket({ market, title: `Market ${m}`, sides: ['Yes', 'No'], due });
    for (const [i, wallet] of wallets.entries()) {
      if (i === 11 && m >= LEAGUE_MIN_MARKETS - 1) continue;
      await w.league.forecast(wallet, { market, p: Math.max(0.01, Math.round((0.9 - i * 0.15) * 100) / 100), at: now - (32 - m * 2) * DAY, marketP: 0.5 }, due);
    }
    await w.league.keepResult({ market, o: 1, at: due });
  }
  const board = await drawBoard(w.league, now);
  assert.deepEqual(board.free.slice(0, 3).map((r) => r.wallet), ['0x1111…1111', '0x2222…2222', '0x3333…3333']);
  assert.equal(board.freePlayers, 12);
  close(board.free[0].beat, 0.25 - 0.01);
  close(board.free[0].brier, 0.01);
  assert.equal(board.free[0].marketBrier, 0.25);
  // The twelfth has only 9 markets: no place.
  assert.equal(board.free.length, 11);
  assert.ok(board.free.at(-1).beat < 0);
  // Eleven forecasts on the last three markets, twelve before: the cards say so.
  assert.equal(board.crowd.length, 3);
  assert.equal(board.crowd[0].title, 'Market 11');
  assert.equal(board.crowd[0].n, 11);
  assert.ok(board.crowd.every((c) => c.n >= CROWD_MIN));
  assert.deepEqual(board.crowdSum, { markets: 12, crowd: 0, market: 12 });
  // Kept a while: drawn again only after it.
  await w.league.putBoard(board);
  assert.equal((await boardOf(w.league, now + 1000)).at, board.at);
});

test('the crowd’s tally waits for 5 markets; a market with 9 forecasts has no card', async () => {
  const w = await world();
  const now = w.now;
  for (let m = 0; m < 4; m++) {
    const market = 81_000 + m;
    await w.league.keepMarket({ market, title: `Market ${m}`, sides: ['Yes', 'No'], due: now - DAY });
    for (let i = 0; i < 10; i++) await w.league.forecast(fixtureWallet(String(i)), { market, p: 0.6, at: now - 2 * DAY, marketP: 0.5 }, now - DAY);
    await w.league.keepResult({ market, o: 1, at: now - DAY });
  }
  await w.league.keepMarket({ market: 81_009, title: 'Thin', sides: ['Yes', 'No'], due: now - DAY });
  for (let i = 0; i < 9; i++) await w.league.forecast(fixtureWallet(String(i)), { market: 81_009, p: 0.6, at: now - 2 * DAY, marketP: 0.5 }, now - DAY);
  await w.league.keepResult({ market: 81_009, o: 1, at: now - HOUR });
  const board = await drawBoard(w.league, now);
  assert.equal(board.crowd.length, 3);
  assert.ok(board.crowd.every((c) => c.title !== 'Thin'));
  assert.equal(board.crowdSum, null);
});

test('a drawing reads by settled market, never by forecaster: a hundred forecasters or ten cost the same reads', async () => {
  const reads = async (forecasters) => {
    const w = await world();
    const now = w.now;
    for (let m = 0; m < 3; m++) {
      const market = 82_000 + m;
      const due = now - (5 - m) * DAY;
      await w.league.keepMarket({ market, title: `Market ${m}`, sides: ['Yes', 'No'], due });
      for (let i = 0; i < forecasters; i++) await w.league.forecast(`0x${i.toString(16).padStart(40, '0')}`, { market, p: 0.6, at: due - DAY, marketP: 0.5 }, due);
      await w.league.keepResult({ market, o: 1, at: due });
    }
    // A forecast still waiting changes no place: its market is not read.
    await w.league.forecast(fixtureWallet('e'), { market: 82_009, p: 0.6, at: now - HOUR, marketP: 0.5 }, now + DAY);
    const before = w.redis.commands.length;
    const board = await drawBoard(w.league, now);
    assert.equal(board.freePlayers, forecasters + 1);
    assert.equal(board.crowd.length, forecasters >= CROWD_MIN ? 3 : 0);
    return w.redis.commands.slice(before);
  };
  const few = await reads(10);
  const many = await reads(100);
  assert.equal(many.length, few.length);
  assert.equal(many.filter((c) => c === 'HGETALL').length, 3);
  // The settled markets come from their own sorted set, trimmed to the window.
  const w = await world();
  await w.league.forecast(WALLET, { market: 1, p: 0.6, at: w.now - 100 * DAY, marketP: 0.5 }, w.now - 99 * DAY);
  await w.league.keepResult({ market: 1, o: 1, at: w.now - 99 * DAY });
  await w.league.forecast(WALLET, { market: 2, p: 0.6, at: w.now - 3 * DAY, marketP: 0.5 }, w.now - 2 * DAY);
  await w.league.keepResult({ market: 2, o: 1, at: w.now - 2 * DAY });
  // A market nobody forecast, settled: not on it. A void one: not on it until a settle is read.
  await w.league.keepResult({ market: 3, o: 0, at: w.now - DAY });
  await w.league.forecast(WALLET, { market: 4, p: 0.6, at: w.now - 4 * DAY, marketP: 0.5 }, w.now - 3 * DAY);
  await w.league.keepResult({ market: 4, o: null, at: w.now - HOUR });
  assert.deepEqual(await w.league.settledSince(w.now - LEAGUE_WINDOW_MS), [2]);
  await w.league.keepResult({ market: 4, o: 1, at: w.now });
  assert.deepEqual(await w.league.settledSince(w.now - LEAGUE_WINDOW_MS), [4, 2]);
});

test('the first drawing of the tables is one caller’s: the others meanwhile get none rather than all drawing at once', async () => {
  const w = await world();
  let draws = 0;
  const counted = { ...w.league, playerCount: async (now) => (draws++, w.league.playerCount(now)) };
  const all = await Promise.all(Array.from({ length: 5 }, () => boardOf(counted, w.now)));
  assert.equal(draws, 1);
  assert.equal(all.filter((b) => b !== null).length, 1);
  // Once drawn, every caller sees it.
  assert.ok(await boardOf(counted, w.now + 1000));
  assert.equal(draws, 1);
});

test('the fixtures: made-up forecasters in both leagues, the crowd, and wallet 0x1111…’s key on Daily Call', async () => {
  const daily = redisDailyStore(memoryRedis().call);
  const league = redisLeagueStore(memoryRedis().call);
  const now = Date.now();
  await daily.putPlayer(newPlayer(`w:${fixtureWallet('1')}`, now - 50 * DAY));
  await seedLeague(league, daily, now);
  const board = await drawBoard(league, now);
  assert.ok(board.free.length >= 8);
  assert.ok(board.money.length >= 3);
  assert.equal(board.moneyMembers, MONEY_WALLETS.length);
  assert.equal(board.crowd.length, 3);
  assert.ok(board.crowd.every((c) => c.n >= CROWD_MIN));
  assert.ok(board.crowdSum && board.crowdSum.markets >= 5);
  assert.equal(board.pending, 2);
  // The favourites at 0.97 the fixtures bought are in no edge.
  const edges = (await league.positions(MONEY_WALLETS[0])).edges;
  assert.ok(edges.every((e) => e.usd / e.shares <= 0.95 + 1e-9));
  const player = await daily.player(await daily.owner(sha(FIXTURE_KEY)));
  const me = await leagueMeOf(league, daily, player, now);
  assert.equal(me.wallet, '0x1111…1111');
  assert.equal(me.free.qualifies, true);
  assert.equal(typeof me.free.beat, 'number');
  assert.equal(me.free.pending, 2);
  assert.ok(me.daily.hits + me.daily.misses >= 15);
});

test('the league’s words say nothing of money to win or a trade to make; a prize only in its own sentence, only when set', async () => {
  const { default: en } = await import('../../../i18n/messages/en/daily.ts');
  const { prize: _p, prizeTerms: _t, ...rest } = en.league;
  const words = JSON.stringify(rest).toLowerCase();
  for (const bad of ['prize', 'earn', 'win money', 'risk-free', 'no risk', 'insurance', 'guarantee', '10x', 'profit']) assert.equal(words.includes(bad), false, bad);
  // The prize's place: nothing without the setting; a short label in the page's sentence; its terms only over https.
  assert.equal(prizeOf({}), null);
  assert.equal(prizeOf({ RXN_FORECAST_PRIZE: '   ' }), null);
  assert.equal(prizeOf({ RXN_FORECAST_PRIZE: 'x'.repeat(PRIZE_MAX + 1) }), null);
  assert.deepEqual(prizeOf({ RXN_FORECAST_PRIZE: ' 50  USDC ' }), { label: '50 USDC', url: null });
  assert.deepEqual(prizeOf({ RXN_FORECAST_PRIZE: '50 USDC', RXN_FORECAST_PRIZE_URL: 'https://x.com/rxn/status/1' }), { label: '50 USDC', url: 'https://x.com/rxn/status/1' });
  assert.equal(prizeOf({ RXN_FORECAST_PRIZE: '50 USDC', RXN_FORECAST_PRIZE_URL: 'javascript:alert(1)' }).url, null);
  assert.equal(prizeOf({ RXN_FORECAST_PRIZE: '<b>50</b>' }).label, 'b 50 /b');
  // The docs say «no prizes» until one is set with the league on; then that it is said on the league's page.
  const on = { RXN_FORECAST_LEAGUE: 'on', RXN_DAILY_CALL: 'on', KV_REST_API_URL: 'https://example.upstash.io', KV_REST_API_TOKEN: 'made-up' };
  assert.equal(flagsOf(on).forecastPrize, false);
  assert.equal(flagsOf({ ...on, RXN_FORECAST_PRIZE: '50 USDC' }).forecastPrize, true);
  assert.equal(flagsOf({ RXN_FORECAST_PRIZE: '50 USDC' }).forecastPrize, false);
  // The page draws it only from that setting.
  const page = read('lib/daily/league/page.ts');
  assert.match(page, /prize: l\.prize \? \{ text: t\('league\.prize'/);
  assert.match(read('components/daily/League.tsx'), /\{view\.prize && \(/);
});

test('from the first day the page says forecasts are open and the tables come later, and counts the reader’s «N of 10»', async () => {
  const { default: en } = await import('../../../i18n/messages/en/daily.ts');
  assert.match(en.league.openNow, /Forecasts are open now\. The tables fill in later/);
  assert.match(en.league.noTable, /Forecasts are open now/);
  assert.equal(en.league.progress, 'Settled: {n} of {goal}');
  assert.match(read('lib/daily/league/page.ts'), /openNow: t\('league\.openNow'\)/);
  assert.match(read('components/daily/League.tsx'), /\{view\.openNow\}/);
  assert.match(read('components/daily/Forecast.tsx'), /<progress className=\{l\.bar\} max=\{me\.free\.goal\}/);
  // The count is the engine's: settled markets of the reader's against the 10 the table needs.
  const w = await world();
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const me = (await w.ask({ step: 'me', key: KEY })).body.me;
  assert.deepEqual([me.free.n, me.free.goal, me.free.markets, me.free.qualifies], [0, 10, 10, false]);
});

/** A venue whose `allMids` says what `mids` holds now, counting what it is asked. */
const liveVenue = (base, mids = {}, counts = {}) => async (body) => {
  counts[body?.type] = (counts[body?.type] ?? 0) + 1;
  if (body?.type === 'allMids') {
    if (mids.fail) throw new Error('Hyperliquid answered 429');
    return { ...(await base(body)), ...mids.now };
  }
  if (body?.type === 'l2Book') {
    if (mids.book === undefined) throw new Error('no book');
    return mids.book;
  }
  return base(body);
};

test('M1: a forecast is stamped with the chance read fresh, never the list’s minute-old one or a kept read', async () => {
  const w = await world();
  const mids = { now: {} };
  const counts = {};
  const chance = liveVenue(w.read, mids, counts);
  // The page read the list a moment ago at 43 %; the market moved to 55 % since.
  await liveListOf(w.league, w.read, w.now);
  mids.now = { '#62970': '0.55' };
  const r = await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 }, { more: { chance } });
  assert.equal(r.status, 201);
  assert.equal(r.body.forecast.marketP, 0.55);
  // Read once for the forecast, within the chance's own reader — not the league's.
  assert.equal(counts.allMids, 1);
  // A chance read three seconds ago or more is not used: with the venue failing now, no forecast — nothing written.
  const later = w.now + CHANCE_FRESH_MS;
  mids.fail = true;
  const refused = await w.ask({ step: 'forecast', key: KEY, market: 6298, p: 0.6 }, { more: { chance, now: later } });
  assert.equal(refused.status, 503);
  assert.equal(refused.body.code, 'chance');
  assert.match(refused.body.error, /could not be read just now, so the forecast was not taken/);
  assert.equal((await w.league.forecastsOf(WALLET)).length, 1);
  // A side missing from `allMids` is read from its own book: halfway between the best bid and ask.
  mids.fail = false;
  mids.now = {};
  const noMid = liveVenue(async (body) => (body?.type === 'allMids' ? {} : w.read(body)), { now: {}, book: { coin: '#62980', levels: [[{ px: '0.30', sz: '10', n: 1 }], [{ px: '0.34', sz: '5', n: 1 }]] } });
  const booked = await w.ask({ step: 'forecast', key: KEY, market: 6298, p: 0.6 }, { more: { chance: noMid, now: later + 60_000 } });
  assert.equal(booked.status, 201);
  close(booked.body.forecast.marketP, 0.32);
  // Neither answers: refused, as above.
  const none = await w.ask({ step: 'forecast', key: KEY, market: 6299, p: 0.6 }, { more: { chance: liveVenue(async (body) => (body?.type === 'allMids' ? {} : w.read(body)), {}), now: later + 120_000 } });
  assert.equal(none.body.code, 'chance');
  assert.equal(bookMidOf({ levels: [[], [{ px: '0.4' }]] }), null);
  assert.deepEqual(outcomeMidsOf({ BTC: '95000.5', '#62970': '0.43', '#62971': 'x', '@107': '0.5' }), { '#62970': 0.43 });
});

test('the free league’s window: a market at 5–95 % at the moment of the forecast, more than an hour before it is due', async () => {
  const due = Date.now() + 5 * HOUR;
  const at = (chance, now = due - 2 * HOUR) => takes({ due, chance }, now);
  assert.equal(at(0.05), true);
  assert.equal(at(0.95), true);
  assert.equal(at(0.0499), false);
  assert.equal(at(0.9501), false);
  assert.equal(takes({ due, chance: 0.5 }, due - CLOSE_BEFORE_MS - 1), true);
  assert.equal(takes({ due, chance: 0.5 }, due - CLOSE_BEFORE_MS), false);
  // Through the door: the fresh chance decides, whatever the list said.
  const w = await world();
  const mids = { now: { '#62970': '0.97' } };
  const shut = await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 }, { more: { chance: liveVenue(w.read, mids) } });
  assert.equal(shut.status, 409);
  assert.equal(shut.body.code, 'shut');
  mids.now = { '#62970': '0.95' };
  assert.equal((await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 }, { more: { chance: liveVenue(w.read, mids), now: w.now + 60_000 } })).status, 201);
  // Fifty-nine minutes before it is due: closed, though the venue still lists it.
  const due6298 = (await liveListOf(w.league, w.read, w.now)).value.find((m) => m.market === 6298).due;
  const tooLate = await w.ask({ step: 'forecast', key: KEY, market: 6298, p: 0.6 }, { more: { now: due6298 - 59 * 60_000 } });
  assert.equal(tooLate.body.code, 'shut');
});

test('M3: the live list is read once a minute for every instance together, and stands in while the venue fails', async () => {
  const w = await world();
  const counts = {};
  // Six instances, each its own reader of the venue, one store between them.
  const instances = Array.from({ length: 6 }, () => liveVenue(w.read, {}, counts));
  for (const [i, read] of instances.entries()) await liveListOf(w.league, read, w.now + i * 1_000);
  assert.equal(counts.outcomeMeta, 1);
  // A minute on: once more, for all of them.
  for (const [i, read] of instances.entries()) await liveListOf(w.league, read, w.now + 61_000 + i * 1_000);
  assert.equal(counts.outcomeMeta, 2);
  // The venue fails: the list read a minute or more ago stands in for up to ten.
  const failing = async (body) => (body?.type === 'outcomeMeta' ? Promise.reject(new Error('Hyperliquid answered 429')) : w.read(body));
  const kept = await liveListOf(w.league, failing, w.now + 5 * 60_000);
  assert.equal(kept.at, w.now + 61_000);
  await assert.rejects(liveListOf(w.league, failing, w.now + 61_000 + LIST_SHARE.keepMs));
  // While another caller reads it, the others use the kept list rather than all asking at once.
  const slow = await world();
  let asks = 0;
  let release;
  const gate = new Promise((done) => (release = done));
  const held = async (body) => {
    if (body?.type === 'outcomeMeta') {
      asks += 1;
      await gate;
    }
    return slow.read(body);
  };
  const first = liveListOf(slow.league, held, slow.now);
  const waiting = liveListOf(slow.league, held, slow.now, async () => {
    release();
    await new Promise((done) => setTimeout(done, 5));
  });
  assert.ok((await first).value.length > 0);
  assert.deepEqual((await waiting).value, (await first).value);
  assert.equal(asks, 1);
  // A kept list of another shape is read again, never shown.
  assert.equal(parseLiveList([{ market: 'x' }]), null);
  await slow.league.putCached('list', { value: [{ market: 'x' }], at: slow.now + 120_000 }, 60_000);
  assert.ok((await liveListOf(slow.league, slow.read, slow.now + 125_000)).value.length > 0);
  assert.equal(asks, 1);
});

test('M3: a forecast is never refused for the score’s spent minute — its chance has a window of its own', async () => {
  const w = await world();
  // The page kept the list; then the score's pages and the fills spent the whole minute.
  await liveListOf(w.league, w.read, w.now);
  const budget = scoreBudget(null, undefined, () => w.now);
  await budget.take(300);
  const spent = budgetedInfo(w.read, budget);
  await assert.rejects(spent({ type: 'allMids' }), /weight|spent|WEIGHT/i);
  const own = scoreBudget(null, undefined, () => w.now, CHANCE_WEIGHT);
  const r = await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 }, { more: { read: spent, chance: budgetedInfo(w.read, own) } });
  assert.equal(r.status, 201);
  // Three-second sharing asks `allMids` at most 20 times a minute: 40 of weight, within the chance's 60.
  assert.ok((60_000 / CHANCE_FRESH_MS) * 2 <= CHANCE_WEIGHT.perMinute);
  // The league's reads keep nothing in an instance's memory any more.
  assert.doesNotMatch(read('lib/daily/league/wire.ts'), /\bkeep\(/);
});

test('the cron reads the settles every minute: closed without its secret, nothing while the league is off', async () => {
  const get = (auth) => new Request('https://rxn.gg/api/cron/forecast', { headers: auth ? { authorization: auth } : {} });
  const env = { CRON_SECRET: 'made-up-secret' };
  const lines = [];
  assert.equal((await forecastCronRoute(get('Bearer made-up-secret'), { league: null, now: Date.now() }, {})).status, 503);
  assert.equal((await forecastCronRoute(get('Bearer nope'), { league: null, now: Date.now() }, env)).status, 401);
  const off = await forecastCronRoute(get('Bearer made-up-secret'), { league: null, now: Date.now() }, env);
  assert.deepEqual(await off.json(), { ran: false, why: 'the league is off' });
  const witness = fixtureWallet('9');
  const fills = {};
  const w = await world({ fills });
  await w.ask({ step: 'forecast', key: KEY, market: 6297, p: 0.6 });
  const due = (await w.league.market(6297)).due;
  fills[witness] = [fill(6297, 0, 'Settlement', '1.0', 5, due + 60_000, 5)];
  // The first minute of ten: the turn, and the live list with every market's due time.
  const at = Math.ceil((due + 5 * 60_000) / SEEN_EVERY_MS) * SEEN_EVERY_MS + 30_000;
  const res = await forecastCronRoute(get('Bearer made-up-secret'), { league: { league: w.league, read: w.read, witnesses: [witness] }, now: at, log: (l) => lines.push(l) }, env);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ran, true);
  assert.equal(body.turn.read, 1);
  assert.ok(body.markets >= 3);
  assert.equal((await w.league.result(6297)).o, 1);
  assert.equal(JSON.parse(lines[0]).job, 'forecast');
  // Every live market's due time kept by the cron too.
  assert.ok((await w.league.market(4667)).due > 0);
  // Any other minute: only the turn — the list is the page's to read while people look at it.
  const counts = {};
  const quiet = await forecastCronRoute(get('Bearer made-up-secret'), { league: { league: w.league, read: liveVenue(w.read, {}, counts), witnesses: [witness] }, now: at + 3 * 60_000, log: () => undefined }, env);
  assert.equal((await quiet.json()).markets, null);
  assert.equal(counts.outcomeMeta, undefined);
  // The schedule: every minute.
  const crons = JSON.parse(read('vercel.json')).crons;
  assert.deepEqual(crons.filter((c) => c.path === '/api/cron/forecast'), [{ path: '/api/cron/forecast', schedule: '* * * * *' }]);
  assert.match(read('app/api/cron/forecast/route.ts'), /forecastCronRoute\(request, \{ league: await leagueOf\(\)/);
});

test('leaving the money league is one script: off the members and every key of the wallet’s, together', async () => {
  const w = await world({ fills: { [WALLET]: [fill(6297, 0, 'Buy', 0.4, 20, Date.now() - DAY)] } });
  await w.ask({ step: 'join', key: KEY });
  await readSome(w.league, w.read, [], w.now);
  assert.ok(await w.league.positions(WALLET));
  const before = w.redis.commands.length;
  await w.league.leave(WALLET);
  assert.deepEqual(w.redis.commands.slice(before), ['EVAL']);
  assert.deepEqual(await w.league.members(), []);
  for (const k of ['j', 'pos', 'hf', 'cur']) assert.equal(w.redis.str(`forecast:${k}:${WALLET}`), null, k);
});

test('«me» reads Daily Call’s 13 weeks in two calls, not one a day', async () => {
  const dailyRedis = memoryRedis();
  const daily = redisDailyStore(dailyRedis.call);
  const league = redisLeagueStore(memoryRedis().call);
  const now = Date.now();
  await daily.putPlayer(newPlayer(`w:${fixtureWallet('1')}`, now - 120 * DAY));
  await seedLeague(league, daily, now);
  const player = await daily.player(`w:${fixtureWallet('1')}`);
  assert.ok(player.streak.days.length >= 15);
  const before = dailyRedis.commands.length;
  const me = await leagueMeOf(league, daily, player, now);
  const calls = dailyRedis.commands.slice(before);
  assert.ok(me.daily.hits + me.daily.misses >= 15);
  assert.deepEqual(calls.sort(), ['EVAL', 'MGET']);
  // The same verdicts as one day at a time.
  const from = dayOf(now - LEAGUE_WINDOW_MS);
  const today = dayOf(now);
  let judged = 0;
  for (const day of player.streak.days.filter((d) => d >= from && d < today)) if ((await daily.answerOf(day, player.id)) && (await daily.result(day))) judged += 1;
  assert.equal(me.daily.days, judged);
});

test('the browser knows every refusal the door answers', () => {
  assert.deepEqual([...KNOWN].sort(), [...LEAGUE_REFUSALS].sort());
});
