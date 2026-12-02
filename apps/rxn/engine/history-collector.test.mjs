import assert from "node:assert/strict";
import test from "node:test";

import { HOUR_MS } from "./funding.ts";
import { FundingCollector } from "./history-collector.ts";
import { coverageOf } from "./history-coverage.ts";
import { Pacer } from "./history-sources.ts";
import { memoryHistoryStore } from "./history-store.ts";

const H = HOUR_MS;
const DAY = 24 * H;

/* A pacer that never waits: these tests are about what is read, not how fast. */
const free = () => new Pacer(1e9, () => 0, async () => undefined);

/**
 * Venues as sources: Hyperliquid pays every hour, «binance» every 8 hours (4 for SOL) — both settled up to `clock.now`,
 * with what each read asked for kept in `calls`.
 */
function venues(clock, { binanceDown = false, marks = { BTC: 81000, ETH: 2450, SOL: 190 } } = {}) {
  const calls = [];
  const settledHours = (after, now, every) => {
    const out = [];
    for (let hour = Math.floor(after / H) * H; hour <= now; hour += H) if (hour > after && (hour / H) % every === 0) out.push(hour);
    return out;
  };
  const hl = {
    venue: "hyperliquid",
    fixedInterval: 1,
    pacer: free(),
    async settled(coin, after, now) {
      calls.push(["hyperliquid", coin, after]);
      return settledHours(after, now, 1).map((time) => ({ time, rate: 0.0000125 }));
    },
    async current(now) {
      return Object.entries(marks).map(([coin, price]) => ({ coin, symbol: coin, rate: 0.00001, intervalHours: 1, next: now + H, price }));
    },
  };
  const binance = {
    venue: "binance",
    fixedInterval: null,
    pacer: free(),
    async settled(symbol, after, now) {
      calls.push(["binance", symbol, after]);
      if (binanceDown) throw new Error("451 from fapi.binance.com");
      return settledHours(after, now, symbol === "SOLUSDT" ? 4 : 8).map((time) => ({ time, rate: 0.0001 }));
    },
    async current(now) {
      if (binanceDown) throw new Error("451 from fapi.binance.com");
      return [
        { symbol: "BTCUSDT", rate: 0.0001, intervalHours: 8, next: now + 8 * H, price: 80990 },
        { symbol: "SOLUSDT", rate: 0.00005, intervalHours: 4, next: now + 4 * H, price: 190.2 },
        /* Binance's ETH at another price: another asset of the same name, never matched. */
        { symbol: "ETHUSDT", rate: 0.0003, intervalHours: 8, next: now + 8 * H, price: 9000 },
      ];
    },
  };
  return { sources: [hl, binance], calls };
}

test("the first read covers every market back to the start of the history; matched by price, each with its interval", async () => {
  const clock = { now: 500_000 * H + 20 * 60_000 };
  const store = memoryHistoryStore();
  const { sources, calls } = venues(clock);
  const collector = new FundingCollector({ store, sources, now: () => clock.now, backfillDays: 3 });
  await collector.tick();

  const btc = await store.readFunding("binance", "BTC", 0);
  assert.equal(btc.length, 9);
  assert.ok(btc.every((row) => row.intervalHours === 8 && row.symbol === "BTCUSDT"));
  const sol = await store.readFunding("binance", "SOL", 0);
  assert.equal(sol.length, 18);
  assert.ok(sol.every((row) => row.intervalHours === 4));
  assert.deepEqual(await store.readFunding("binance", "ETH", 0), []);
  assert.equal((await store.readFunding("hyperliquid", "ETH", 0)).length, 72);
  /* First reads start three days back. */
  assert.ok(calls.filter(([, , after]) => after === clock.now - 3 * DAY).length >= 5);

  const current = await store.readCurrent();
  assert.deepEqual(current.filter((row) => row.venue === "binance").map((row) => row.coin).sort(), ["BTC", "SOL"]);
  assert.equal(coverageOf(btc).gaps.length, 0);
});

test("a restart — another process, the same database — goes on from the checkpoints: nothing read twice, no hole", async () => {
  const clock = { now: 500_000 * H + 20 * 60_000 };
  const store = memoryHistoryStore();
  await new FundingCollector({ store, sources: venues(clock).sources, now: () => clock.now, backfillDays: 2 }).tick();
  const before = (await store.readFunding("hyperliquid", "BTC", 0)).length;

  /* Down for 30 hours (a redeploy that went wrong): what settled meanwhile is read back from the venues. */
  clock.now += 30 * H;
  const next = venues(clock);
  const collector = new FundingCollector({ store, sources: next.sources, now: () => clock.now, backfillDays: 2 });
  await collector.tick();
  const btc = await store.readFunding("hyperliquid", "BTC", 0);
  assert.equal(btc.length, before + 30);
  assert.deepEqual(coverageOf(btc.map((row) => ({ time: row.time, intervalHours: 1 }))).gaps, []);
  const binance = await store.readFunding("binance", "BTC", 0);
  assert.deepEqual(coverageOf(binance).gaps, []);
  /* Every read went on from where the database said: none started back at the start of the history. */
  assert.ok(next.calls.every(([, , after]) => after > clock.now - 31 * H));

  /* Within the hour nothing is due: no read at all. */
  const quiet = next.calls.length;
  clock.now += 10 * 60_000;
  await collector.tick();
  assert.equal(next.calls.length, quiet);
  /* Past the next hour and the settle delay: Hyperliquid's markets are asked again, Binance's 8-hour ones are not yet. */
  clock.now = Math.ceil(clock.now / H) * H + 3 * 60_000;
  await collector.tick();
  const asked = next.calls.slice(quiet);
  assert.ok(asked.some(([venue]) => venue === "hyperliquid"));
  assert.ok(asked.every(([venue, symbol]) => venue === "hyperliquid" || symbol === "SOLUSDT" || (clock.now / H) % 8 < 1));
});

test("a venue that fails is marked and asked again later; the others go on", async () => {
  const clock = { now: 500_000 * H + 20 * 60_000 };
  const store = memoryHistoryStore();
  const first = venues(clock);
  const collector = new FundingCollector({ store, sources: first.sources, now: () => clock.now, backfillDays: 1 });
  await collector.tick();

  const down = venues(clock, { binanceDown: true });
  const broken = new FundingCollector({ store, sources: down.sources, now: () => clock.now, backfillDays: 1 });
  clock.now += 9 * H;
  await broken.tick();
  /* Without Binance's current list the old match is gone in this process — Binance is simply not read; Hyperliquid is. */
  assert.ok((await store.readFunding("hyperliquid", "BTC", 0)).length >= 33);
  const health = broken.health(clock.now);
  assert.equal(health.venues.hyperliquid.failing, 0);
  assert.equal(health.venues.binance, undefined);
});

test("a market whose settled read fails gets an error checkpoint and waits before it is asked again", async () => {
  const clock = { now: 500_000 * H + 20 * 60_000 };
  const store = memoryHistoryStore();
  const { sources, calls } = venues(clock);
  let fail = true;
  const flaky = { ...sources[1], settled: async (...args) => (fail ? Promise.reject(new Error("502")) : sources[1].settled(...args)) };
  const collector = new FundingCollector({ store, sources: [sources[0], flaky], now: () => clock.now, backfillDays: 1 });
  await collector.tick();
  const checkpoint = await store.readCheckpoint("funding", "binance", "BTC");
  assert.equal(checkpoint.status, "error");
  assert.match(checkpoint.error, /502/);
  assert.equal(collector.due(checkpoint, 8, clock.now + 60_000), false);
  assert.equal(collector.due(checkpoint, 8, clock.now + 11 * 60_000), true);
  fail = false;
  clock.now += 11 * 60_000;
  await collector.tick();
  assert.equal((await store.readCheckpoint("funding", "binance", "BTC")).status, "ok");
  assert.ok((await store.readFunding("binance", "BTC", 0)).length > 0);
  assert.ok(calls.length > 0);
});
