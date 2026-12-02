/**
 * The public REST under load it should not let through: one address asking
 * the same market many ways costs Hyperliquid one read; `BTC`, `btc` and `Btc` are one answer; an address's misses are
 * held to its share of the weight while what is kept is still answered; the market lists are read once for all
 * instances, and what was read before a spent budget is not read again; without the shared budget — none, or a Redis
 * that fails — each instance keeps to half; numbers past the REST's bounds are refused; a browser may ask with its ordinary headers.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader, WeightSpentError } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { readInputs } from "../reads/read.ts";
import { sharedWeight } from "./budget.ts";
import { memoryCache } from "./cache.ts";
import { sharedReader } from "./fixed.ts";
import { V1_LIMITS } from "./limits.ts";
import { NOW, recordedHyperliquid } from "./recorded.mjs";
import { ALLOWED_HEADERS, reserve, serveV1 } from "./serve.ts";
import { memoryWindow, redisWindow } from "./window.ts";
import { HAS_REDIS, realRedis } from "../agents/test-redis.mjs";

/** One instance of the REST; `hlCache` stands for the project's Redis when two instances share it. */
function instance({ budget = V1_LIMITS.weightPerMinute, hlCache = memoryCache(300), clock = { now: NOW }, shared = null, window = memoryWindow(), alter = null } = {}) {
  const venue = recordedHyperliquid();
  const now = () => clock.now;
  /* `alter` — Hyperliquid answers otherwise than on the record: (body, answer) → another answer, or throws. */
  const fetch = alter
    ? async (url, init) => {
        const asked = JSON.parse(String(init.body));
        const answer = await (await venue.fetch(url, init)).json();
        return new Response(JSON.stringify(alter(asked, answer)), { status: 200 });
      }
    : venue.fetch;
  const base = createHlReader({ network: "mainnet", fetch, now, budget, reserve: 0, shared });
  const hl = sharedReader({ base, cache: hlCache, now, reserve });
  const deps = { on: true, reads: { hl, markets: createMarketData(hl, now), now }, window, cache: memoryCache(), now, callerOf: (r) => r.headers.get("x-test-caller") ?? "one", origin: "https://rxn.gg" };
  const get = async (path, caller) => {
    const url = new URL(path, "https://rxn.gg");
    const response = await serveV1(new Request(url, { headers: caller ? { "x-test-caller": caller } : {} }), url.pathname.split("/").slice(2).filter(Boolean).map(decodeURIComponent), deps);
    return { status: response.status, headers: response.headers, body: await response.json().catch(() => null) };
  };
  const asked = (type) => venue.asked.filter((b) => b.type === type).length;
  return { get, venue, asked, base, clock, window };
}

test("17 asks of one market's funding, hours 1…17, from one address: Hyperliquid is read once, the budget barely moves, nobody gets 503", async () => {
  const api = instance();
  await api.get("/v1/markets");
  const before = api.base.spent();
  for (let hours = 1; hours <= 17; hours++) {
    const r = await api.get(`/v1/markets/BTC/funding?hours=${hours}`, "flood");
    assert.equal(r.status, 200, `hours=${hours}`);
    assert.equal(r.body.history.hours, hours);
  }
  assert.equal(api.asked("fundingHistory"), 1, "one fixed question: the last 168 hours");
  const spent = api.base.spent() - before;
  assert.ok(spent <= 60, `weight spent by the 17: ${spent}`);
  assert.equal((await api.get("/v1/markets/ETH/book", "someone-else")).status, 200, "everyone else is still answered");
});

test("BTC, btc and Btc are one answer; candles of any count and books of any depth are one read per market", async () => {
  const api = instance();
  const first = await api.get("/v1/markets/BTC/book?levels=5");
  assert.equal(first.headers.get("x-rxn-cache"), "miss");
  for (const name of ["btc", "Btc"]) {
    const r = await api.get(`/v1/markets/${name}/book?levels=5`);
    assert.equal(r.headers.get("x-rxn-cache"), "hit", name);
    assert.deepEqual(r.body, first.body);
  }
  for (const levels of [1, 10, 20]) assert.equal((await api.get(`/v1/markets/BTC/book?levels=${levels}`)).status, 200);
  assert.equal(api.asked("l2Book"), 1, "the whole book once");
  for (const count of [1, 3, 100, 250, 500]) {
    const r = await api.get(`/v1/markets/ETH/candles?interval=1h&count=${count}`, `c${count}`);
    assert.equal(r.body.candles.length, count);
  }
  assert.equal(api.asked("candleSnapshot"), 1, `the last ${500} candles once`);
});

test("an address's share: its misses past 100 of weight a minute wait with 429 — what is kept is still answered, others are not held", async () => {
  const api = instance();
  await api.get("/v1/markets/BTC/candles?interval=1h", "warm");
  const coins = ["BTC", "ETH", "SOL", "HYPE", "kPEPE", "xyz:TSLA", "xyz:NVDA", "xyz:SP500", "xyz:GOLD"];
  const intervals = ["1m", "5m", "15m", "1h", "4h", "1d"];
  let refused = null;
  let asked = 0;
  for (const coin of coins) {
    for (const interval of intervals) {
      if (refused) break;
      const r = await api.get(`/v1/markets/${coin}/candles?interval=${interval}`, "greedy");
      asked += 1;
      if (r.status === 429) refused = r;
    }
  }
  assert.ok(refused, "held past its share");
  assert.match(refused.body.error, /asked Hyperliquid for 100 of its weight this minute/);
  assert.ok(Number(refused.headers.get("retry-after")) >= 1);
  assert.equal(asked, 5, "BTC 1h was kept: three misses of 28 fit, the fourth is refused");
  assert.equal((await api.get("/v1/markets/BTC/candles?interval=1h", "greedy")).status, 200, "a kept answer is still its");
  assert.equal((await api.get("/v1/markets/SOL/candles?interval=1d", "patient")).status, 200, "another address is not held");
});

test("31 asks at once, 31 markets' funding, one address: each read reserves its weight first — 3 go, 28 wait with 429, nobody gets 503", async () => {
  const api = instance();
  const coins = (await api.get("/v1/markets?limit=100", "lister")).body.markets.map((m) => m.coin);
  assert.ok(coins.length >= 31, `${coins.length} markets`);
  const before = api.base.spent();
  const answers = await Promise.all(coins.slice(0, 31).map((coin) => api.get(`/v1/markets/${coin}/funding`, "burst")));
  const count = (status) => answers.filter((a) => a.status === status).length;
  assert.equal(count(503), 0, "the shared budget is never reached");
  assert.equal(count(200), 3, "28 of weight each: three fit in the share of 100, a fourth would not");
  assert.equal(count(429), 28);
  assert.ok(answers.filter((a) => a.status === 429).every((a) => /its share/.test(a.body.error) && Number(a.headers.get("retry-after")) >= 1));
  assert.equal(api.asked("fundingHistory"), 3);
  assert.ok(api.base.spent() - before <= 3 * 28 + 20, `weight ${api.base.spent() - before}`);
  assert.equal((await api.get(`/v1/markets/${coins[5]}/funding`, "someone-else")).status, 200, "another address is not held");
});

test("asOf is when Hyperliquid answered the lists — on this instance or another — not when the list was put together", async () => {
  const redis = memoryCache(300);
  const one = instance({ hlCache: redis, clock: { now: NOW } });
  await one.get("/v1/markets");
  const later = { now: NOW + 40_000 };
  const two = instance({ hlCache: redis, clock: later });
  const list = await two.get("/v1/markets");
  assert.equal(list.body.asOf, new Date(NOW).toISOString(), "the copy in the store was read 40 s ago");
  assert.equal(two.asked("metaAndAssetCtxs"), 0);
  assert.equal((await two.get("/v1/screener")).body.asOf, new Date(NOW).toISOString());
});

test("asOf is the oldest list the reading has — not a dex with no market, read only every ten minutes, nor one gone from Hyperliquid's list", async () => {
  let gone = null;
  const clock = { now: NOW };
  const alter = (asked, answer) => (asked.type === "perpDexs" && gone ? answer.filter((d) => d?.name !== gone) : answer);
  const api = instance({ clock, alter });
  assert.equal((await api.get("/v1/markets")).body.asOf, new Date(NOW).toISOString());
  const empties = api.asked("metaAndAssetCtxs");
  // Two minutes on: the dexes with markets are read again; the empty ones wait their ten minutes.
  clock.now = NOW + 120_000;
  assert.equal((await api.get("/v1/screener")).body.asOf, new Date(NOW + 120_000).toISOString(), "not the empty dexes' first read");
  const reread = api.asked("metaAndAssetCtxs") - empties;
  assert.ok(reread > 0 && reread < empties, `${reread} of ${empties} dexes read again`);
  // Eleven minutes on, a dex with markets (xyz) is gone from Hyperliquid's list: its last list does not hold asOf back.
  const xyz = () => api.venue.asked.filter((b) => b.type === "metaAndAssetCtxs" && b.dex === "xyz").length;
  const xyzBefore = xyz();
  assert.equal(xyzBefore, 2, "xyz has markets: read at the start and two minutes on");
  gone = "xyz";
  clock.now = NOW + 660_000;
  assert.equal((await api.get("/v1/markets")).body.asOf, new Date(NOW + 660_000).toISOString());
  assert.equal(xyz(), xyzBefore, "xyz is not asked any more");
});

test("weight reserved for a read the shared budget or Hyperliquid then refuses is given back to the address", async () => {
  const used = async (api, caller) => (await api.window.take(`share:${caller}`, 0, V1_LIMITS.callerWeightPerMinute, 60_000, NOW)).used;
  /* The lists read once, into the store every instance below shares: only the market's own read is left to each. */
  const store = memoryCache(300);
  await instance({ hlCache: store }).get("/v1/markets");
  const refusing = { take: async (weight, after) => { if (!after) throw new WeightSpentError(5_000); } };
  const refused = instance({ hlCache: store, shared: refusing });
  const answer = await refused.get("/v1/markets/BTC/funding", "asker");
  assert.equal(answer.status, 503, "the shared budget refused the read");
  assert.equal(await used(refused, "asker"), 0, "nothing of the address's share is kept for it");
  // Hyperliquid refuses: the same.
  const failing = instance({ hlCache: store, alter: (asked, answer) => { if (asked.type === "fundingHistory") throw new Error("Hyperliquid fell over"); return answer; } });
  const broken = await failing.get("/v1/markets/BTC/funding", "asker");
  assert.equal(broken.status, 502);
  assert.equal(await used(failing, "asker"), 0);
  // A read that is made keeps its weight.
  const fine = instance({ hlCache: store });
  assert.equal((await fine.get("/v1/markets/BTC/funding", "asker")).status, 200);
  assert.ok((await used(fine, "asker")) > 0);
});

test("the market lists: read once for every instance that shares the store; dexes read before a spent budget are not read again", async () => {
  const redis = memoryCache(300);
  const one = instance({ hlCache: redis });
  assert.equal((await one.get("/v1/markets")).status, 200);
  const dexes = one.asked("metaAndAssetCtxs");
  assert.ok(dexes >= 5);
  const two = instance({ hlCache: redis });
  assert.equal((await two.get("/v1/screener")).status, 200);
  assert.equal(two.asked("metaAndAssetCtxs"), 0, "a cold instance reads the lists from the store, not from Hyperliquid");
  assert.equal(two.asked("perpDexs"), 0);
  // A budget that runs out half-way through the lists: what was read is kept for the next try.
  const store = memoryCache(300);
  const tight = instance({ hlCache: store, budget: 20 * 4 });
  assert.equal((await tight.get("/v1/markets")).status, 503);
  const readFirst = tight.asked("metaAndAssetCtxs");
  assert.ok(readFirst > 0 && readFirst < dexes);
  const next = instance({ hlCache: store });
  assert.equal((await next.get("/v1/markets")).status, 200);
  assert.equal(readFirst + next.asked("metaAndAssetCtxs"), dexes, "each dex read once across the two");
});

test("a shared budget that cannot be read: this instance keeps to its own half — a miss is read and answered, never 503 for Redis; with no Redis at all, each instance keeps to half", async () => {
  const failing = { take: async () => { throw new Error("redis down"); } };
  const weight = sharedWeight(failing, () => NOW);
  await weight.take(20);
  await weight.take(5, true);
  const store = memoryCache(300);
  const before = instance({ hlCache: store });
  assert.equal((await before.get("/v1/markets/BTC/book")).status, 200);
  const down = instance({ hlCache: store, shared: weight });
  assert.equal((await down.get("/v1/markets/BTC/book")).status, 200, "kept a moment ago: still answered");
  const miss = await down.get("/v1/markets/ETH/candles?interval=1d");
  assert.equal(miss.status, 200, "a miss is read within the instance's own budget, not refused");
  assert.equal(down.asked("candleSnapshot"), 1);
  // Its own budget is the smaller one: past it, 503 with when to ask again — the same as a spent shared budget.
  const tight = sharedWeight(failing, () => NOW, V1_LIMITS.weightPerMinute, { window: memoryWindow(), limit: 30 });
  await tight.take(20);
  await assert.rejects(tight.take(20), (e) => e instanceof WeightSpentError && e.retryInMs >= 1_000);
  await tight.take(20, true);
  // No Redis at all: half the budget each — every dex's list fits, two instances stay within 600.
  assert.equal(V1_LIMITS.localWeightPerMinute * 2, V1_LIMITS.weightPerMinute);
  const alone = instance({ budget: V1_LIMITS.localWeightPerMinute });
  assert.equal((await alone.get("/v1/markets")).status, 200);
  assert.ok(alone.base.spent() <= V1_LIMITS.localWeightPerMinute);
});

test("three instances, then Redis fails — counting alone, together they keep within the shared 600, not three halves of it", { skip: !HAS_REDIS && "redis-server is not installed" }, async () => {
  const redis = await realRedis();
  try {
    let down = false;
    const call = (command) => (down ? Promise.reject(new Error("redis down")) : redis.call(command));
    const clock = { now: NOW };
    // Three instances of the server, each its own tag in the shared window and its own memory.
    const instances = ["a1", "b2", "c3"].map((tag) => sharedWeight(redisWindow(call, "p:", tag), () => clock.now, V1_LIMITS.weightPerMinute));
    const spent = [0, 0, 0];
    const take = async (i, w) => {
      try {
        await instances[i].take(w);
        spent[i] += w;
        return true;
      } catch (error) {
        if (!(error instanceof WeightSpentError)) throw error;
        return false;
      }
    };
    // While Redis answers, each reads a little, in turns: by its last read each has heard that three spend in the minute.
    for (let round = 0; round < 2; round += 1) for (let i = 0; i < 3; i += 1) assert.equal(await take(i, 20), true);
    clock.now += 1_000;
    down = true;
    // Redis fails: each reads all it may on its own, within the same minute.
    for (let i = 0; i < 3; i += 1) while (await take(i, 20)) clock.now += 10;
    const total = spent.reduce((a, b) => a + b, 0);
    assert.ok(total <= V1_LIMITS.weightPerMinute, `three instances spent ${total} in the minute`);
    assert.ok(spent.every((n) => n >= 180), `each still reads its share: ${spent.join(", ")}`);
    // Alone in the window, an instance keeps the half it always had.
    down = false;
    clock.now += 61_000;
    const alone = sharedWeight(redisWindow(call, "p:", "d4"), () => clock.now, V1_LIMITS.weightPerMinute);
    await alone.take(20);
    down = true;
    let mine = 20;
    for (;;) {
      try {
        await alone.take(20);
        mine += 20;
      } catch {
        break;
      }
    }
    assert.equal(mine, V1_LIMITS.localWeightPerMinute);
  } finally {
    await redis.stop();
  }
});

test("the window counts the instances that spent in it — a take of another kind (the overlays' part) is no instance", { skip: !HAS_REDIS && "redis-server is not installed" }, async () => {
  const redis = await realRedis();
  try {
    const window = (tag) => redisWindow(redis.call, "p:", tag);
    assert.equal((await window("a1").take("hl-weight", 20, 600, 60_000, NOW)).peers, 1);
    assert.equal((await window("b2").take("hl-weight", 20, 600, 60_000, NOW + 1)).peers, 2);
    // A member written with no tag, as the overlays' part writes its own.
    await redis.call(["ZADD", "p:hl-weight", NOW + 2, "30:0123456789abcdef"]);
    const third = await window("c3").take("hl-weight", 20, 600, 60_000, NOW + 3);
    assert.deepEqual([third.peers, third.used], [3, 90]);
    assert.equal((await window("a1").take("hl-weight", 0, 600, 60_000, NOW + 4)).peers, 3, "a look counts no new instance");
    // Refused, the instance asking is still one of those that spend.
    assert.equal((await window("d4").take("hl-weight", 600, 600, 60_000, NOW + 5)).peers, 4);
    // A minute on, those that spent nothing since are gone from it.
    assert.equal((await window("a1").take("hl-weight", 20, 600, 60_000, NOW + 61_000)).peers, 1);
  } finally {
    await redis.stop();
  }
});

test("numbers within the REST's bounds — 1e300 is a 400 — while the MCP server's schema stays as it is; a browser asks with its ordinary headers", async () => {
  const api = instance();
  const huge = await api.get("/v1/markets/BTC/size?side=long&stop=100000&riskUsd=1e300");
  assert.equal(huge.status, 400);
  assert.match(huge.body.error, /riskUsd must be at most 1000000000/);
  assert.equal((await api.get("/v1/screener?minVolumeUsd=1e20")).status, 400);
  assert.equal(readInputs(false).size_for_risk.properties.riskUsd.maximum, undefined, "the MCP's own schema has no such bound");
  const url = new URL("/v1/markets", "https://rxn.gg");
  const preflight = await serveV1(new Request(url, { method: "OPTIONS", headers: { "access-control-request-headers": "accept, if-none-match" } }), ["markets"], { on: true });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-headers"), ALLOWED_HEADERS);
  assert.doesNotMatch(ALLOWED_HEADERS, /Authorization|Cookie/i, "nothing that carries a key");
});
