import assert from "node:assert/strict";
import test from "node:test";

import { HOUR_MS } from "./funding.ts";
import { HttpError, Pacer, binanceShapeSource, bybitSource, dydxSource, hyperliquidSource, okxSource } from "./history-sources.ts";
import { readSettings } from "./history-main.ts";

const H = HOUR_MS;
const NOW = 500_000 * H + 20 * 60_000;
const free = () => new Pacer(1e9, () => 0, async () => undefined);

test("the pacer spends a minute's budget evenly and waits a whole minute after «slow down»", async () => {
  let now = 0;
  const waits = [];
  const pacer = new Pacer(60, () => now, async (ms) => {
    waits.push(ms);
    now += ms;
  });
  for (let i = 0; i < 60; i += 1) await pacer.take();
  assert.deepEqual(waits, []);
  await pacer.take();
  assert.deepEqual(waits, [1_000]);
  await pacer.take(45);
  assert.equal(waits.at(-1), 45_000);
  pacer.pause();
  const before = now;
  await pacer.take();
  assert.ok(now - before >= 60_000);
});

test("a venue's «slow down» pauses its budget, and the read fails rather than asks again", async () => {
  let paused = false;
  const pacer = free();
  pacer.pause = () => {
    paused = true;
  };
  const source = binanceShapeSource("binance", async (url) => {
    throw new HttpError(429, url);
  }, pacer);
  await assert.rejects(source.settled("BTCUSDT", NOW - 24 * H, NOW), /429/);
  assert.equal(paused, true);
});

test("Hyperliquid and Binance page forward from the last row; an answer of another shape fails the read", async () => {
  const asked = [];
  const hl = hyperliquidSource(async (_url, init) => {
    asked.push(init.body.startTime);
    const start = init.body.startTime;
    const rows = [];
    for (let hour = Math.ceil(start / H) * H; hour <= NOW && rows.length < 500; hour += H) rows.push({ coin: "BTC", fundingRate: "0.0000125", premium: "0", time: hour + 40 });
    return rows;
  }, free());
  const rows = await hl.settled("BTC", NOW - 900 * H, NOW);
  assert.equal(rows.length, 900);
  assert.equal(asked.length, 2);

  const binance = binanceShapeSource("binance", async () => ({ code: -1, msg: "nope" }), free());
  await assert.rejects(binance.settled("BTCUSDT", NOW - 24 * H, NOW), /another shape/);
});

test("Bybit is read in ranges of 200 hours — a range never holds more rows than one answer", async () => {
  const ranges = [];
  const bybit = bybitSource(async (url) => {
    const params = new URL(url).searchParams;
    const start = Number(params.get("startTime"));
    const end = Number(params.get("endTime"));
    ranges.push(end - start + 1);
    const list = [];
    for (let hour = Math.ceil(start / H) * H; hour <= end; hour += H) list.unshift({ symbol: "XUSDT", fundingRate: "0.0001", fundingRateTimestamp: String(hour) });
    return { retCode: 0, result: { category: "linear", list } };
  }, free());
  const rows = await bybit.settled("XUSDT", NOW - 450 * H, NOW);
  assert.ok(ranges.every((span) => span <= 200 * H));
  assert.equal(rows.length, 450);
  assert.deepEqual(rows.map((row) => row.time), [...rows.map((row) => row.time)].sort((a, b) => a - b));
});

test("OKX and dYdX are read newest first, a page older at a time, until the page reaches what is kept", async () => {
  const okxAsked = [];
  const okx = okxSource(async (url) => {
    const after = new URL(url).searchParams.get("after");
    okxAsked.push(after);
    const top = after ? Number(after) - 8 * H : Math.floor(NOW / (8 * H)) * 8 * H;
    const data = Array.from({ length: 100 }, (_, i) => ({ instId: "BTC-USDT-SWAP", fundingTime: String(top - i * 8 * H), realizedRate: "0.0001", fundingRate: "0.0001" }));
    return { code: "0", data };
  }, free());
  const rows = await okx.settled("BTC-USDT-SWAP", NOW - 90 * 24 * H, NOW);
  assert.equal(rows.length, 270);
  assert.equal(okxAsked.length, 3);
  assert.ok(rows.every((row, i) => !i || row.time > rows[i - 1].time));

  const dydxAsked = [];
  const dydx = dydxSource(async (url) => {
    const before = Date.parse(new URL(url).searchParams.get("effectiveBeforeOrAt"));
    dydxAsked.push(before);
    const top = Math.floor((before - 300) / H) * H;
    return { historicalFunding: Array.from({ length: 100 }, (_, i) => ({ ticker: "BTC-USD", rate: "0", effectiveAt: new Date(top - i * H + 300).toISOString() })) };
  }, free());
  const hourly = await dydx.settled("BTC-USD", NOW - 150 * H, NOW);
  assert.equal(hourly.length, 150);
  assert.equal(dydxAsked.length, 2);
  /* Always with a moment: the indexer may answer 500 without one. */
  assert.ok(dydxAsked.every(Number.isFinite));
});

test("the collector's settings are read strictly: without a database only a dry run starts", () => {
  assert.throws(() => readSettings({}, []), /PERPS_HISTORY_DATABASE_URL/);
  const dry = readSettings({}, ["--dry-run"]);
  assert.deepEqual(dry, { databaseUrl: null, dryRun: true, backfillDays: 90, trades: true, tradeCoins: "all", keepDays: null, port: 8080 });
  const set = readSettings({ PERPS_HISTORY_DATABASE_URL: "postgres://u@h/db", PERPS_HISTORY_TRADE_COINS: "BTC, ETH", PERPS_HISTORY_TRADES_KEEP_DAYS: "7", PERPS_HISTORY_TRADES: "off", PORT: "9000" }, []);
  assert.deepEqual(set, { databaseUrl: "postgres://u@h/db", dryRun: false, backfillDays: 90, trades: false, tradeCoins: ["BTC", "ETH"], keepDays: 7, port: 9000 });
  assert.throws(() => readSettings({ PERPS_HISTORY_DATABASE_URL: "x", PERPS_HISTORY_BACKFILL_DAYS: "0" }, []), /BACKFILL_DAYS/);
  assert.throws(() => readSettings({ PERPS_HISTORY_DATABASE_URL: "x", PERPS_HISTORY_TRADE_COINS: "BTC;DROP" }, []), /TRADE_COINS/);
});

test("a venue's own wait is kept: Retry-After, and minutes after a ban", async () => {
  const pauses = [];
  const pacer = free();
  pacer.pause = (ms) => pauses.push(ms);
  const source = binanceShapeSource("binance", async (url) => {
    throw new HttpError(pauses.length ? 418 : 429, url, pauses.length ? null : 120_000);
  }, pacer);
  await assert.rejects(source.settled("BTCUSDT", NOW - H, NOW));
  await assert.rejects(source.settled("BTCUSDT", NOW - H, NOW));
  assert.deepEqual(pauses, [120_000, 300_000]);
});
