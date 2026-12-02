import assert from "node:assert/strict";
import test from "node:test";

import { HOUR_MS } from "./funding.ts";
import { averageHourly, readRates, readVenues } from "./history-wire.ts";

const H = HOUR_MS;

test("the venues' history read strictly: a row of another shape is left out, never a zero", () => {
  const body = {
    coin: "BTC",
    recording: true,
    venues: [
      { venue: "binance", symbol: "BTCUSDT", rows: [[500_008, 0.0001, 8], [500_000, 0.00005, 8], [500_016, "x", 8], [500_024, 0.0001, 3]], coverage: { source: "recorder", from: 499_992, to: 500_008, gaps: [] }, current: { rate: 0.0002, intervalHours: 8, next: 1, at: 2 } },
      { venue: "lighter", rows: [] },
      { venue: "binance", rows: [[1, 1, 1]] },
      { venue: "okx", symbol: null, rows: [], coverage: null, current: { rate: "0.1", intervalHours: 8, at: 2 } },
    ],
  };
  const read = readVenues(body, "BTC");
  assert.equal(read.recording, true);
  assert.deepEqual(read.venues.map((entry) => entry.venue), ["binance", "okx"]);
  assert.deepEqual(read.venues[0].rows, [
    { time: 500_000 * H, rate: 0.00005, intervalHours: 8 },
    { time: 500_008 * H, rate: 0.0001, intervalHours: 8 },
  ]);
  assert.deepEqual(read.venues[0].current, { rate: 0.0002, intervalHours: 8, next: 1, at: 2 });
  assert.equal(read.venues[1].current, null);
  assert.equal(readVenues({ ...body, coin: "ETH" }, "BTC"), null);
  assert.equal(readVenues({ coin: "BTC", venues: [] }, "BTC"), null);
});

test("current rates read strictly", () => {
  const read = readRates({ recording: true, at: "2026-10-15T20:00:00.000Z", rows: { BTC: { okx: [0.0001, 8, 5], dydx: [0.00001, 1, null], lighter: [1, 1, 1], bybit: ["1", 8, 1] } } });
  assert.deepEqual(read, { recording: true, at: Date.parse("2026-10-15T20:00:00.000Z"), rows: { BTC: { okx: [0.0001, 8, 5], dydx: [0.00001, 1, null] } } });
  assert.deepEqual(readRates({ recording: false, at: null, rows: {} }), { recording: false, at: null, rows: {} });
  assert.equal(readRates({ recording: true, rows: [] }), null);
});

test("a venue's average per hour weighs each rate by the hours it paid for", () => {
  const now = 1_000 * H;
  const rows = [
    { time: now - 40 * 24 * H, rate: 1, intervalHours: 8 },
    { time: now - 16 * H, rate: 0.0008, intervalHours: 8 },
    { time: now - 8 * H, rate: 0.0004, intervalHours: 4 },
    { time: now - 4 * H, rate: 0.0004, intervalHours: 4 },
  ];
  const month = averageHourly(rows, 720, now);
  assert.equal(month.settlements, 3);
  assert.equal(month.hours, 16);
  assert.ok(Math.abs(month.hourly - 0.0016 / 16) < 1e-15);
  assert.equal(averageHourly(rows, 2, now), null);
});
