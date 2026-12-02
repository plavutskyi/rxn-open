/**
 * RXN's public REST with its Redis spent (11.11.2026: Upstash's free plan out of commands, every `/v1` answer a
 * 503). Wired as `server.ts` wires it — the callers' window, Hyperliquid's shared weight, the kept answers and the
 * webhooks all in one Redis behind its fuse — on recorded Hyperliquid answers. A Redis that fails is never a failed
 * answer: the routes answer from this instance's own count and memory, Hyperliquid's weight within the instance's own
 * smaller budget (`V1_LIMITS.localWeightPerMinute`), and Redis is asked once, not once a call. And what goes to Redis
 * while it answers: a book's two seconds stay in the instance. No network.
 */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { quietRedis, resetFuses } from "../redis/quiet.ts";
import { sharedWeight } from "./budget.ts";
import { memoryCache, SHARED_FROM_MS, sharedCache } from "./cache.ts";
import { elysiumShared, halfBudgets } from "./elysium.ts";
import { sharedReader } from "./fixed.ts";
import { V1_LIMITS } from "./limits.ts";
import { NOW, recordedHyperliquid } from "./recorded.mjs";
import { reserve, serveV1 } from "./serve.ts";
import { redisWebhookStore } from "./webhooks/store.ts";
import { fallbackWindow, memoryWindow, redisWindow } from "./window.ts";
import { ElysiumSpentError } from "../reads/elysium/sources.ts";

/** Hyperliquid's own dex as recorded (`recorded.mjs`): its markets' names. */
const MAIN = JSON.parse(readFileSync(new URL("../../engine/fixtures/meta-main.json", import.meta.url), "utf8"));

const SPENT = "redis EVAL: ERR max requests limit exceeded. Limit: 500000, Usage: 500000. See https://upstash.com/docs/redis/troubleshooting/max_requests_limit for details";

beforeEach(() => resetFuses());

/** The REST as `server.ts` makes it, over a Redis of the test's own (`redis` — a transport) behind the fuse. */
function deployed(transport) {
  const venue = recordedHyperliquid();
  const clock = { now: NOW };
  const now = () => clock.now;
  const lines = [];
  const redis = quietRedis(transport, { name: "rest", now, log: (l) => lines.push(l) });
  const window = fallbackWindow(redisWindow(redis, "p:"), memoryWindow());
  const shared = sharedWeight(redisWindow(redis, "p:"), now, V1_LIMITS.weightPerMinute);
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: V1_LIMITS.weightPerMinute, reserve: 0, shared });
  const hl = sharedReader({ base, cache: sharedCache(redis, "p:", memoryCache(300)), now, reserve });
  const deps = { on: true, reads: { hl, markets: createMarketData(hl, now), now }, window, cache: sharedCache(redis, "p:answer:", memoryCache()), now, callerOf: (r) => r.headers.get("x-test-caller") ?? "one", origin: "https://rxn.gg", webhooks: redisWebhookStore(redis, "p:wh:") };
  const get = async (path, caller, method = "GET") => {
    const url = new URL(path, "https://rxn.gg");
    const headers = { ...(caller ? { "x-test-caller": caller } : {}), ...(method === "POST" ? { "content-type": "application/json" } : {}) };
    const body = method === "POST" ? JSON.stringify({ url: "https://hooks.example.com/rxn", events: [{ type: "listing" }] }) : undefined;
    const response = await serveV1(new Request(url, { method, headers, body }), url.pathname.split("/").slice(2).filter(Boolean).map(decodeURIComponent), deps);
    return { status: response.status, headers: response.headers, body: await response.json().catch(() => null) };
  };
  return { get, venue, base, clock, lines };
}

/** A Redis whose plan is spent: every command refused with Upstash's words — counted. */
function spentRedis() {
  const state = { asked: 0, spent: true };
  const call = async () => {
    state.asked += 1;
    if (state.spent) throw new Error(SPENT);
    return null;
  };
  return { call, state };
}

test("Redis spent: every route still answers 200 — from this instance's own count, kept answers and budget; Redis is asked once", async () => {
  const redis = spentRedis();
  const api = deployed(redis.call);
  /* Every dex's list weighs about 260 (as on 01.11): with the candles, within the instance's 300. */
  for (const path of ["/v1/markets", "/v1/markets/BTC", "/v1/markets/BTC/book?levels=5", "/v1/markets/ETH/candles?interval=1h&count=24", "/v1/screener"]) {
    const r = await api.get(path);
    assert.equal(r.status, 200, `${path}: ${JSON.stringify(r.body)}`);
    assert.equal(r.headers.get("ratelimit-limit"), String(V1_LIMITS.perMinute), "the caller's limit is still said");
  }
  assert.equal((await api.get("/v1/markets/BTC/book?levels=5")).headers.get("x-rxn-cache"), "hit", "kept in this instance's memory");
  assert.ok(api.base.spent() <= V1_LIMITS.localWeightPerMinute, `spent ${api.base.spent()}`);
  assert.equal(redis.state.asked, 1, "the first refusal opened the fuse: nothing more was sent");
  assert.equal(api.lines.length, 1, "one line in the log, not one a call");
  assert.match(api.lines[0], /"redis":"down"/);
});

test("Redis spent: the caller's limit holds in the instance's memory — the 61st request of a minute is 429", async () => {
  const api = deployed(spentRedis().call);
  for (let i = 0; i < V1_LIMITS.perMinute; i++) assert.equal((await api.get("/v1/markets", "loop")).status, 200, `request ${i + 1}`);
  const over = await api.get("/v1/markets", "loop");
  assert.equal(over.status, 429);
  assert.ok(Number(over.headers.get("retry-after")) >= 1);
  assert.equal((await api.get("/v1/markets", "someone-else")).status, 200, "another address is not held");
});

test("Redis spent: Hyperliquid's weight within the instance's own half — misses past it wait with 503 and Retry-After, never past 300", async () => {
  const api = deployed(spentRedis().call);
  assert.equal((await api.get("/v1/markets")).status, 200);
  const markets = MAIN[0].universe.map((u) => u.name).slice(0, 30);
  let answered = 0;
  let refused = null;
  for (const [i, coin] of markets.entries()) {
    /* Each from an address of its own: the callers' shares are not what stops them. */
    const r = await api.get(`/v1/markets/${coin}/candles?interval=1h&count=10`, `caller-${i}`);
    if (r.status === 200) answered += 1;
    else {
      refused = r;
      break;
    }
  }
  assert.ok(answered >= 1, `answered ${answered}`);
  assert.ok(refused, "the instance's own budget ran out");
  assert.equal(refused.status, 503);
  assert.match(refused.body.error, /share of Hyperliquid’s request weight is spent/);
  assert.ok(Number(refused.headers.get("retry-after")) >= 1);
  assert.ok(api.base.spent() <= V1_LIMITS.localWeightPerMinute, `spent ${api.base.spent()} in the minute`);
  // A minute on, the instance's budget is whole again: the lists are read anew and the next market with them.
  api.clock.now += 61_000;
  assert.equal((await api.get(`/v1/markets/${markets[answered]}/candles?interval=1h&count=10`, "later")).status, 200);
});

test("Redis back after the fuse's wait: asked again, answered, said once", async () => {
  const redis = spentRedis();
  const api = deployed(redis.call);
  assert.equal((await api.get("/v1/markets")).status, 200);
  assert.equal(redis.state.asked, 1);
  redis.state.spent = false;
  api.clock.now += 5 * 60_000;
  /* A Redis of the test's that answers null to everything: the window's script answers nothing it should — a fallback, not a failure. */
  assert.equal((await api.get("/v1/markets/BTC")).status, 200);
  assert.ok(redis.state.asked > 1, "asked again once the wait was over");
  assert.match(api.lines.at(-1), /"redis":"back"/);
});

test("the webhooks with their store down: 503 with Retry-After — never a crash", async () => {
  const api = deployed(spentRedis().call);
  const r = await api.get("/v1/webhooks", "hooks", "POST");
  assert.equal(r.status, 503);
  assert.equal(r.headers.get("retry-after"), "30");
  assert.match(r.body.error, /store does not answer/);
});

test("Elysium's sources with Redis down: each instance keeps to half of each budget, counted with what it spent before", async () => {
  let down = false;
  const shared = memoryWindow();
  const window = { take: (...a) => (down ? Promise.reject(new Error("redis down")) : shared.take(...a)), give: (...a) => shared.give(...a) };
  const half = halfBudgets();
  const budget = elysiumShared(window, () => NOW);
  for (let i = 0; i < half.geckoterminal - 1; i++) await budget.take("geckoterminal", 1);
  down = true;
  await budget.take("geckoterminal", 1);
  await assert.rejects(budget.take("geckoterminal", 1), (e) => e instanceof ElysiumSpentError && e.retryInMs >= 1_000);
  await budget.take("dexscreener", 1);
});

test("what goes to Redis while it answers: a book's or trades' two seconds stay in the instance; the lists and longer answers are shared", async () => {
  const sent = [];
  const call = async (command) => {
    sent.push(command.map(String));
    return command[0] === "EVAL" ? [1, 1, 0, 60_000] : null;
  };
  const api = deployed(call);
  assert.equal((await api.get("/v1/markets/BTC/book?levels=5")).status, 200);
  const keys = (verb) => sent.filter((c) => c[0] === verb).map((c) => c[1]);
  assert.ok(!keys("GET").some((k) => k.startsWith("p:answer:get_order_book") || k === "p:hl:book:BTC"), "the book is never asked of Redis");
  assert.ok(!keys("SET").some((k) => k.startsWith("p:answer:get_order_book") || k === "p:hl:book:BTC"), "nor kept there");
  assert.ok(keys("SET").includes("p:hl:perpDexs"), "the dexes' list is shared");
  assert.ok(keys("SET").some((k) => k.startsWith("p:hl:meta:")), "and each dex's");
  assert.ok(SHARED_FROM_MS > 2_000);
  sent.length = 0;
  assert.equal((await api.get("/v1/markets/BTC/funding?hours=24", "two")).status, 200);
  assert.ok(keys("SET").includes("p:hl:funding:BTC"), "a minute of funding is shared");
});

test("the webhooks' minute with the store down: skipped quietly — 200, one line, nothing read from Hyperliquid", async () => {
  const { serveWebhookRun } = await import("./webhooks/cron.ts");
  const { RedisDownError } = await import("../redis/quiet.ts");
  const venue = recordedHyperliquid();
  const now = () => NOW;
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: V1_LIMITS.weightPerMinute, reserve: 0 });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const reads = { hl, markets: createMarketData(hl, now), now };
  const ask = new Request("https://rxn.gg/api/cron/v1-webhooks", { headers: { authorization: "Bearer s3cret" } });
  const lines = [];
  const down = { empty: async () => { throw new RedisDownError("the plan's commands are spent", 300_000); } };
  const deps = (over) => ({ on: true, secret: "s3cret", reads, store: down, deliver: async () => ({ ok: true, status: 200 }), now, log: (l) => lines.push(l), ...over });
  // The fuse open before the minute: nothing is asked of anyone.
  const before = await serveWebhookRun(ask, deps({ storeDown: () => "the plan's commands are spent" }));
  assert.equal(before.status, 200);
  assert.match((await before.json()).why, /store does not answer/);
  // Down during the minute: the same — not «Hyperliquid did not answer» (502).
  const during = await serveWebhookRun(ask, deps({ storeDown: () => null }));
  assert.equal(during.status, 200);
  assert.equal((await during.json()).ran, false);
  assert.equal(lines.length, 2, "one line a minute");
  assert.deepEqual(JSON.parse(lines[0]), { job: "v1-webhooks", skipped: "the plan's commands are spent" });
  assert.equal(venue.asked.length, 0, "nothing read from Hyperliquid");
});

test("however many instances shared the minute, a close's reads still fit while Redis is down", async () => {
  const { CLOSE_READS, CLOSE_WEIGHT, fallbackShare } = await import("./budget.ts");
  const { weightOf, WeightSpentError } = await import("../reads/hl.ts");
  /* The reads a close takes: the account, the markets' list, the book — the list is the heaviest of them. */
  assert.deepEqual(CLOSE_READS.map((body) => body.type), ["clearinghouseState", "metaAndAssetCtxs", "l2Book"]);
  assert.equal(CLOSE_WEIGHT, 24);
  assert.ok(CLOSE_WEIGHT >= Math.max(...CLOSE_READS.map(weightOf)), "enough for the heaviest of them");
  /* The share: the whole over the instances heard, never below a close, never above the instance's own ceiling. */
  assert.equal(fallbackShare(600, 1, 300), 300);
  assert.equal(fallbackShare(600, 3, 300), 200);
  assert.equal(fallbackShare(600, 25, 300), 24);
  assert.equal(fallbackShare(600, 100, 300), CLOSE_WEIGHT, "a hundred instances: ⌊600/100⌋ is 6, a close still fits");
  assert.equal(fallbackShare(600, 0, 300), 300, "no instance heard is one");
  assert.equal(fallbackShare(600, 100, 10), 10, "never above what the instance may spend alone");

  /* The budget itself: the window last said a hundred instances spent; then it fails. */
  let at = NOW;
  let down = false;
  const window = {
    async take(_key, weight, limit, _ms, _at, after) {
      if (down) throw new Error("Redis is down");
      return { ok: after || weight <= limit, waitMs: 0, peers: 100, used: weight };
    },
  };
  const shared = sharedWeight(window, () => at, V1_LIMITS.weightPerMinute, { window: memoryWindow(), limit: V1_LIMITS.localWeightPerMinute });
  await shared.take(0);
  down = true;
  at += 61_000;
  for (const body of CLOSE_READS) await shared.take(weightOf(body));
  await assert.rejects(shared.take(2), WeightSpentError, "past a close's reads, the minute's share is spent");
});
