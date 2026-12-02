/**
 * The terminal's wire on an instance that counts alone — a deployment with no Redis, and one whose Redis is spent
 *. Wired as `lib/v1/server.ts` wires both: the REST's routes and `/api/wire` on one reader, one window and the
 * wire's part (`PartBudget`). The instance's own budget is then 300 at most, not the 600 every instance shares: the
 * wire's part must be a third of that, so a sweep of markets through the wire never leaves `/v1` a 503 — and, in the
 * other order, after `/v1` has read every dex's list (262 of the 300), the wire never reads into the instance's last third
 * (`partRoom`): `/v1`'s next reads answer as they would with no sweep at all. Recorded Hyperliquid answers, no network.
 */

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { createHlReader, weightOf } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { quietRedis, resetFuses } from "../redis/quiet.ts";
import { minuteSpent, partCeiling, partedWeight, partRoom, sharedWeight } from "../v1/budget.ts";
import { memoryCache, sharedCache } from "../v1/cache.ts";
import { sharedReader } from "../v1/fixed.ts";
import { V1_LIMITS } from "../v1/limits.ts";
import { NOW, recordedHyperliquid } from "../v1/recorded.mjs";
import { reserve, serveV1 } from "../v1/serve.ts";
import { fallbackWindow, memoryWindow, redisWindow } from "../v1/window.ts";
import { serveWire, WIRE_LIMITS } from "./serve.ts";

beforeEach(() => resetFuses());

/** A deployment as `lib/v1/server.ts` makes it: `redis` — a transport behind the fuse, or none at all. */
function deployed(transport, ownOf) {
  const venue = recordedHyperliquid();
  const clock = { now: NOW };
  const now = () => clock.now;
  const redis = transport ? quietRedis(transport, { name: "rest", now, log: () => undefined }) : null;
  const local = memoryWindow();
  const window = redis ? fallbackWindow(redisWindow(redis, "p:"), local) : local;
  const shared = redis ? sharedWeight(redisWindow(redis, "p:"), now, V1_LIMITS.weightPerMinute) : null;
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: redis ? V1_LIMITS.weightPerMinute : V1_LIMITS.localWeightPerMinute, reserve: 0, shared: partedWeight(shared, now) });
  const hl = sharedReader({ base, cache: redis ? sharedCache(redis, "p:", memoryCache(300)) : memoryCache(300), now, reserve });
  const cache = redis ? sharedCache(redis, "p:answer:", memoryCache()) : memoryCache();
  const parts = { shared: redis ? redisWindow(redis, "p:") : null, local, own: ownOf ?? (shared ? () => shared.own() : () => V1_LIMITS.localWeightPerMinute), alone: shared ? () => shared.alone() : () => true };
  const reads = { hl, markets: createMarketData(hl, now), now };
  const callerOf = (r) => r.headers.get("x-test-caller") ?? "one";
  const v1 = { on: true, reads, window, cache, now, callerOf, origin: "https://rxn.gg", webhooks: null, parts };
  const rest = async (path, caller) => {
    const url = new URL(path, "https://rxn.gg");
    const response = await serveV1(new Request(url, { headers: caller ? { "x-test-caller": caller } : {} }), url.pathname.split("/").slice(2).filter(Boolean).map(decodeURIComponent), v1);
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  /* The route as `app/api/wire/route.ts` builds it on the same deps. */
  const wire = async (coin, caller) => {
    const response = await serveWire(new Request(`https://rxn.gg/api/wire?coin=${encodeURIComponent(coin)}&lang=en`, { headers: { "x-test-caller": caller } }), { on: true, reads: { ...reads, keep: cache, extras: null }, now, window, budget: parts, callerOf });
    return { status: response.status, body: await response.json() };
  };
  return { rest, wire, venue, base, clock };
}

/** A Redis whose plan is spent: every command refused. */
const spent = async () => {
  throw new Error("redis EVAL: ERR max requests limit exceeded.");
};

/** Markets of both dexes the recorded venue knows: more than the wire's part reads whole in a minute. */
const SWEEP = ["xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:SP500", "xyz:EUR", "BTC", "ETH", "SOL", "HYPE", "kPEPE"];

/**
 * What /v1 is asked after the sweep: its routes that read every dex's list — about 240 of the instance's 300 on the
 * recorded venue, 262 on mainnet — and what they share it with. Before the wire's part followed the instance's
 * own budget, the wire left too little for that one reading and every one of them was a 503.
 */
const ROUTES = ["/v1/markets", "/v1/markets/BTC", "/v1/markets/BTC/book?levels=5", "/v1/screener"];

const slowWeight = (venue) => venue.asked.filter((b) => b.type === "candleSnapshot" || b.type === "fundingHistory").reduce((sum, b) => sum + weightOf(b), 0);

async function sweep(api) {
  const answers = [];
  /* Each from an address of its own: only the wire's part stops the sweep. */
  for (const [i, coin] of SWEEP.entries()) answers.push(await api.wire(coin, `sweep-${i}`));
  return answers;
}

for (const [name, transport] of [
  ["no Redis at all", null],
  ["Redis spent", spent],
]) {
  test(`${name}: a sweep of markets through the wire stays in a third of the instance's own budget — /v1 then answers, never 503`, async () => {
    const api = deployed(transport);
    const answers = await sweep(api);
    assert.ok(answers.every((a) => a.status === 200), JSON.stringify(answers.map((a) => a.status)));
    assert.ok(answers.some((a) => a.body.unread?.length), "past its part, a market's slow parts are said unread");
    const third = partCeiling(WIRE_LIMITS.weightPerMinute, V1_LIMITS.localWeightPerMinute);
    assert.equal(third, 100, "min(200, 300 / 3)");
    /* Everything the sweep made Hyperliquid read — the lists every caller shares among it — is the wire's third, past it by one read at most. */
    const biggest = Math.max(...api.venue.asked.map((b) => weightOf(b)));
    assert.ok(api.base.spent() <= third + biggest, `the sweep spent ${api.base.spent()} of the instance's ${V1_LIMITS.localWeightPerMinute}`);
    assert.ok(slowWeight(api.venue) <= third, `the wire's own reads: ${slowWeight(api.venue)}`);
    for (const path of ROUTES) {
      const r = await api.rest(path, "after");
      assert.equal(r.status, 200, `${path}: ${JSON.stringify(r.body)}`);
    }
    assert.ok(api.base.spent() <= V1_LIMITS.localWeightPerMinute, `spent ${api.base.spent()}`);
  });
}

test("the fault this answers: a part sized for the 600 every instance shares, counted by one instance alone — /v1 is a 503", async () => {
  const api = deployed(null, () => V1_LIMITS.weightPerMinute);
  await sweep(api);
  assert.equal((await api.rest("/v1/markets", "after")).status, 503);
});

test("Redis answering: the wire's part is its 200 for every instance, not a third of one instance's own", () => {
  assert.equal(partCeiling(WIRE_LIMITS.weightPerMinute, V1_LIMITS.weightPerMinute), WIRE_LIMITS.weightPerMinute);
  /* An instance that heard three peers keeps to 200 of its own while Redis fails: the wire to a third of that. */
  assert.equal(partCeiling(WIRE_LIMITS.weightPerMinute, 200), 66);
});

/** A market's own reads in /v1 after its lists: what the 38 the lists leave of the instance's 300 pays for. */
const OWN_ROUTES = ["/v1/markets/ETH/book", "/v1/markets/SOL/book", "/v1/markets/ETH/candles?interval=1h&count=10"];

/**
 * The reverse order: /v1 reads every dex's list first (262 of the instance's 300), then — with `between`, or nothing — a
 * second later a sweep of markets through the wire; then /v1 reads a market's own data, and a minute on, when its lists
 * have left both the window and the cache, reads them again. What /v1 answered, and the instance's weight after each step.
 */
async function listsFirst(transport, between) {
  const api = deployed(transport);
  const first = [];
  for (const path of ROUTES) first.push((await api.rest(path, "first")).status);
  const lists = api.base.spent();
  api.clock.now += 1_000;
  const answers = between ? await sweep(api) : [];
  const afterSweep = api.base.spent();
  api.clock.now += 1_000;
  const own = [];
  for (const path of OWN_ROUTES) own.push((await api.rest(path, "own")).status);
  const afterOwn = api.base.spent();
  api.clock.now += 60_000;
  const asked = api.venue.asked.length;
  const again = [];
  for (const path of ROUTES) again.push((await api.rest(path, "again")).status);
  const reread = api.venue.asked.slice(asked).filter((b) => b.type === "metaAndAssetCtxs").length;
  return { first, lists, answers, afterSweep, own, afterOwn, again, reread };
}

for (const [name, transport] of [
  ["no Redis at all", null],
  ["Redis spent", spent],
]) {
  test(`${name}: /v1's lists first, then a sweep through the wire — the wire takes none of the last third, /v1 answers as it would without the sweep`, async () => {
    const alone = await listsFirst(transport, false);
    const swept = await listsFirst(transport, true);
    assert.deepEqual(swept.first, [200, 200, 200, 200]);
    assert.equal(swept.lists, 262, "one reading of every dex's list (260) and BTC's book: as on mainnet");
    assert.ok(swept.lists > partRoom(V1_LIMITS.localWeightPerMinute), "the lists alone are past two thirds of the instance's own budget");
    /* The sweep is answered — each market with its slow parts said unread — and reads nothing: the rest is /v1's. */
    assert.ok(swept.answers.every((a) => a.status === 200), JSON.stringify(swept.answers.map((a) => a.status)));
    assert.ok(swept.answers.every((a) => a.body.unread?.length), "a market whose slow parts were not read says so");
    assert.equal(swept.afterSweep, swept.lists, `the sweep spent ${swept.afterSweep - swept.lists}`);
    /* A market's own reads in /v1 and, a minute on, its lists again: what /v1 answers without the sweep, every one a 200. */
    assert.deepEqual(swept.own, [200, 200, 200]);
    assert.deepEqual(swept.own, alone.own);
    assert.equal(swept.afterOwn, alone.afterOwn);
    assert.ok(swept.afterOwn <= V1_LIMITS.localWeightPerMinute, `spent ${swept.afterOwn}`);
    assert.ok(swept.reread > 0, "the lists left the cache and were read again");
    assert.deepEqual(swept.again, [200, 200, 200, 200]);
    assert.deepEqual(swept.again, alone.again);
  });
}

test("an instance's minute (`Spent`): what it read, and when enough of it leaves for a read to fit", () => {
  const clock = { now: NOW };
  const minute = minuteSpent(() => clock.now);
  minute.add(150);
  clock.now += 10_000;
  minute.add(60);
  assert.equal(minute.used(), 210);
  assert.equal(minute.waitMs(200, 0), 50_000, "the 150 leaves first");
  assert.equal(minute.waitMs(300, 20), 0);
  assert.equal(minute.waitMs(200, 200), 60_000, "both must leave");
  assert.equal(minute.waitMs(100, 200), 60_000, "never fits: a minute");
  clock.now += 50_000;
  assert.equal(minute.used(), 60);
  assert.equal(partRoom(300), 200);
  assert.equal(partRoom(200), 134);
});
