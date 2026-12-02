import assert from "node:assert/strict";
import test from "node:test";

import { HOUR_MS } from "./funding.ts";
import { historyReader, readerOver } from "./history-read.ts";
import { memoryHistoryStore } from "./history-store.ts";
import { readRates, readVenues } from "./history-wire.ts";

const H = HOUR_MS;
const NOW = 500_000 * H + 20 * 60_000;

async function seeded() {
  const store = memoryHistoryStore();
  const hours = Array.from({ length: 48 }, (_, i) => NOW - (48 - i) * H + 40 * 60_000 - 20 * 60_000).map((time) => Math.floor(time / H) * H);
  /* Hyperliquid every hour but two; Binance every 8 hours. */
  await store.writeFunding(hours.filter((_, i) => i !== 10 && i !== 11).map((time) => ({ venue: "hyperliquid", coin: "BTC", symbol: "BTC", time, rate: 0.0000125, intervalHours: 1 })));
  await store.writeFunding(hours.filter((time) => (time / H) % 8 === 0).map((time) => ({ venue: "binance", coin: "BTC", symbol: "BTCUSDT", time, rate: 0.0001, intervalHours: 8 })));
  await store.writeCheckpoint({ stream: "funding", venue: "hyperliquid", coin: "BTC", coveredFrom: NOW - 90 * 24 * H, lastTime: hours.at(-1), heartbeatAt: NOW, status: "ok", error: null });
  await store.writeCheckpoint({ stream: "funding", venue: "binance", coin: "BTC", coveredFrom: NOW - 200 * 24 * H, lastTime: hours.at(-1), heartbeatAt: NOW, status: "ok", error: null });
  await store.writeCurrent([{ venue: "okx", coin: "BTC", symbol: "BTC-USDT-SWAP", rate: 0.00008, intervalHours: 8, next: NOW + H, price: 81000, at: NOW - 60_000 }]);
  return { store, hours };
}

test("Hyperliquid's hours from the recorder, with their gap; behind by hours — not used, the venue is read instead", async () => {
  const { store, hours } = await seeded();
  const reader = readerOver(store);
  const kept = await reader.hyperliquid("BTC", NOW);
  assert.equal(kept.hours.length, 46);
  assert.deepEqual(kept.coverage, { source: "recorder", from: hours[0] / H - 1, to: hours.at(-1) / H, gaps: [[hours[9] / H, hours[11] / H]] });
  assert.equal(await reader.hyperliquid("BTC", NOW + 5 * H), null);
  assert.equal(await reader.hyperliquid("ETH", NOW), null);
  /* A recorder that holds less than the venue's 90 days is not used: the venue gives more. */
  await store.writeCheckpoint({ stream: "funding", venue: "hyperliquid", coin: "BTC", coveredFrom: NOW - 7 * 24 * H, lastTime: hours.at(-1), heartbeatAt: NOW, status: "ok", error: null });
  assert.equal(await reader.hyperliquid("BTC", NOW), null);
});

test("every other venue is answered — recorded or not — and the page reads it back strictly", async () => {
  const { store } = await seeded();
  const reader = readerOver(store);
  const venues = JSON.parse(JSON.stringify({ coin: "BTC", recording: true, venues: await reader.venues("BTC", NOW) }));
  const read = readVenues(venues, "BTC");
  assert.deepEqual(read.venues.map((entry) => entry.venue), ["binance", "bybit", "okx", "dydx", "aster"]);
  const binance = read.venues[0];
  assert.equal(binance.rows.length, 6);
  assert.ok(binance.rows.every((row) => row.intervalHours === 8));
  assert.deepEqual(binance.coverage.gaps, []);
  /* «Since» is where the recording starts, not the start of the month sent. */
  assert.equal(binance.coverage.from, Math.floor((NOW - 200 * 24 * H) / H) * H);
  const okx = read.venues[2];
  assert.deepEqual(okx.rows, []);
  assert.equal(okx.coverage.from, null);
  assert.deepEqual(okx.current, { rate: 0.00008, intervalHours: 8, next: NOW + H, at: NOW - 60_000 });

  const rates = readRates(JSON.parse(JSON.stringify({ recording: true, at: new Date(NOW).toISOString(), ...(await reader.current(NOW)), at: null })));
  assert.deepEqual(rates.rows, { BTC: { okx: [0.00008, 8, NOW + H] } });
});

test("without the database the site has no reader — nothing is recorded, and nothing pretends to be", () => {
  assert.equal(historyReader({}), null);
  assert.equal(historyReader({ PERPS_HISTORY_DATABASE_URL: "  " }), null);
});

test("a current rate read long ago is not current, and a history that stopped ends in a gap", async () => {
  const store = memoryHistoryStore();
  await store.writeCurrent([
    { venue: "okx", coin: "BTC", symbol: "BTC-USDT-SWAP", rate: 0.0001, intervalHours: 8, next: null, price: 1, at: NOW - 2 * 60_000 },
    { venue: "aster", coin: "BTC", symbol: "BTCUSDT", rate: 0.0003, intervalHours: 8, next: null, price: 1, at: NOW - 3 * H },
  ]);
  const last = Math.floor(NOW / H) * H - 48 * H;
  await store.writeFunding([0, 8, 16].map((h) => ({ venue: "bybit", coin: "BTC", symbol: "BTCUSDT", time: last - 16 * H + h * H, rate: 0.0001, intervalHours: 8 })));
  const reader = readerOver(store);
  assert.deepEqual(Object.keys((await reader.current(NOW)).rows.BTC), ["okx"]);
  const venues = await reader.venues("BTC", NOW);
  assert.equal(venues.find((entry) => entry.venue === "aster").current, null);
  const bybit = venues.find((entry) => entry.venue === "bybit");
  assert.deepEqual(bybit.coverage.gaps, [[last / H, Math.floor(NOW / H)]]);
});

test("a connection string that is not one leaves the site without a reader — the rest of the API still loads", () => {
  assert.equal(historyReader({ PERPS_HISTORY_DATABASE_URL: "not a url" }), null);
  assert.equal(historyReader({ PERPS_HISTORY_DATABASE_URL: "mysql://u@h/db" }), null);
});
