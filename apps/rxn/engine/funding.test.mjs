import assert from "node:assert/strict";
import test from "node:test";

import {
  BASELINE_HOURLY,
  HOUR_MS,
  THIN_SAMPLE,
  alertHolds,
  atBaseline,
  basis,
  fundingFromPremium,
  fundingStats,
  historyDue,
  holdingBand,
  holdingCost,
  inUnit,
  mergeHours,
  mergeOwnFunding,
  nextHourly,
  ownTotal,
  packHours,
  parseFundingHistory,
  parsePredicted,
  parseUserFunding,
  percentile,
  perHour,
  parseAmount,
  sanitizeAlerts,
  spreadOf,
  unpackHours,
} from "./funding.ts";

const close = (actual, expected, eps = 1e-12) => assert.ok(Math.abs(actual - expected) < eps, `${actual} ≉ ${expected}`);

test("the documented formula gives what Hyperliquid paid (BTC, 11.10 18:00 UTC, live)", () => {
  /* premium −0.0004212683 → I − P = 0.000521 → clamped to 0.0005 → F8h 0.0000787317 → hourly 0.0000098415 */
  close(fundingFromPremium(-0.0004212683), 0.0000098415, 1e-10);
  close(fundingFromPremium(0), BASELINE_HOURLY);
  /* A rich perp pays above the baseline once the premium leaves the clamp. */
  close(fundingFromPremium(0.001), (0.001 - 0.0005) / 8);
  /* The cap: 4 % an hour. */
  assert.equal(fundingFromPremium(10), 0.04);
});

test("the baseline is 10.95 % a year simple, the same from every venue's interval", () => {
  close(inUnit(BASELINE_HOURLY, "year"), 0.1095);
  close(inUnit(BASELINE_HOURLY, "8h"), 0.0001);
  close(perHour(0.00005, 4), BASELINE_HOURLY);
  close(perHour(0.0001, 8), BASELINE_HOURLY);
  assert.equal(perHour(0.0001, 0), null);
  assert.ok(atBaseline(0.0000125));
  assert.ok(!atBaseline(0.0000098415));
});

test("history rows go into their hour, ascending; another coin's rows and broken rows are left out", () => {
  const rows = parseFundingHistory(
    [
      { coin: "BTC", fundingRate: "0.0000125", premium: "-0.0002", time: 1785816000044 },
      { coin: "BTC", fundingRate: "0.0000098415", premium: "-0.0004212683", time: 1785812400061 },
      { coin: "ETH", fundingRate: "0.0000125", premium: "0", time: 1785812400061 },
      { coin: "BTC", fundingRate: "x", time: 1785812400061 },
    ],
    "BTC",
  );
  assert.deepEqual(rows.map((row) => row.hour), [1785812400000, 1785816000000]);
  assert.equal(rows[0].premium, -0.0004212683);
  assert.equal(parseFundingHistory({}), null);
});

test("hours read twice are kept once, the newer reading wins, only the window before the newest stays", () => {
  const h = (i, rate = 1) => ({ hour: i * HOUR_MS, rate, premium: null });
  const merged = mergeHours([h(1), h(2), h(3)], [h(3, 5), h(4)], 3);
  assert.deepEqual(merged.map((row) => [row.hour / HOUR_MS, row.rate]), [[2, 1], [3, 5], [4, 1]]);
  assert.deepEqual(unpackHours(packHours(merged)), merged);
  assert.deepEqual(unpackHours([[0, 1, null], ["x"], [5, "0.1", null]]).map((row) => row.hour / HOUR_MS), [5]);
});

test("percentiles between neighbours; a window counts the settled hours before now", () => {
  assert.equal(percentile([], 0.5), null);
  assert.equal(percentile([1, 2, 3, 4, 5], 0.5), 3);
  close(percentile([1, 2, 3, 4, 5], 0.1), 1.4);
  const now = 1_000 * HOUR_MS + 30 * 60_000;
  /* 100 settled hours: 900 … 1000, rates 0..100 µ; the hour 900 is outside a 100-hour window. */
  const rows = Array.from({ length: 101 }, (_, i) => ({ hour: (900 + i) * HOUR_MS, rate: i * 1e-6, premium: null }));
  const day = fundingStats(rows, 24, now);
  assert.equal(day.hours, 24);
  assert.equal(day.thin, true);
  close(day.min, 77e-6);
  close(day.max, 100e-6);
  const hundred = fundingStats(rows, 100, now);
  assert.equal(hundred.hours, 100);
  assert.equal(hundred.thin, false);
  close(hundred.p50, 50.5e-6, 1e-15);
  assert.equal(fundingStats(rows, 24, 2_000 * HOUR_MS), null);
  assert.ok(THIN_SAMPLE === 72);
});

test("most hours at the baseline say so: the share of hours off it", () => {
  const rows = [BASELINE_HOURLY, BASELINE_HOURLY, BASELINE_HOURLY, 0.00002, -0.00001].map((rate, i) => ({ hour: (10 + i) * HOUR_MS, rate, premium: null }));
  const stats = fundingStats(rows, 24, 14 * HOUR_MS + 1);
  close(stats.offBaselineShare, 0.4);
  close(stats.positiveShare, 0.8);
  close(stats.p50, BASELINE_HOURLY);
});

test("holding cost: a long pays a positive rate, a short receives it — on the oracle notional", () => {
  close(holdingCost("long", 10_000, BASELINE_HOURLY, 24), 3);
  close(holdingCost("short", 10_000, BASELINE_HOURLY, 24), -3);
  close(holdingCost("long", -10_000, -0.0001, 1), -1);
  assert.equal(Object.is(holdingCost("short", 1_000, 0, 5), -0), false);
});

test("the band for a short turns round: the dear rates are its cheap end", () => {
  const stats = { window: 720, hours: 720, mean: 0, p10: -0.00001, p50: BASELINE_HOURLY, p90: 0.00005, min: 0, max: 0, positiveShare: 0, offBaselineShare: 0, thin: false };
  const long = holdingBand("long", 1_000, 10, stats, 0.00002);
  close(long.low, -0.1);
  close(long.high, 0.5);
  close(long.now, 0.2);
  const short = holdingBand("short", 1_000, 10, stats, null);
  close(short.low, -0.5);
  close(short.high, 0.1);
  assert.equal(short.now, null);
  assert.equal(holdingBand("long", 0, 10, stats, null), null);
  assert.equal(holdingBand("long", 1_000, 10, null, null), null);
  /* No history yet, or too little: this hour's rate alone, never a range. */
  const bare = holdingBand("short", 1_000, 10, null, 0.00002);
  close(bare.now, -0.2);
  assert.deepEqual([bare.low, bare.mid, bare.high, bare.thin], [null, null, null, true]);
  const thin = holdingBand("long", 1_000, 10, { ...stats, hours: 20, thin: true }, 0.00002);
  assert.deepEqual([thin.low, thin.mid, thin.high, thin.thin, thin.hours], [null, null, null, true, 20]);
});

test("basis is mark over oracle", () => {
  close(basis(83530, 83568), 83530 / 83568 - 1);
  assert.equal(basis(null, 1), null);
  assert.equal(basis(1, 0), null);
});

test("Hyperliquid pays at the next full hour, never at the hour it already settled", () => {
  assert.equal(nextHourly(5 * HOUR_MS), 6 * HOUR_MS);
  assert.equal(nextHourly(5 * HOUR_MS + 56 * 60_000), 6 * HOUR_MS);
});

/* The live answer of 12.10, cut down: a delisted coin, a venue without the coin, Binance's «0.0» without an interval. */
const PREDICTED = [
  ["BTC", [["BinPerp", { fundingRate: "0.00002594", nextFundingTime: 1791820800000, fundingIntervalHours: 8 }], ["HlPerp", { fundingRate: "0.0000098352", nextFundingTime: 1791792000000, fundingIntervalHours: 1 }], ["BybitPerp", { fundingRate: "0.00002439", nextFundingTime: 1791820800000, fundingIntervalHours: 8 }]]],
  ["ETH", [["BinPerp", { fundingRate: "0.00000069", nextFundingTime: 1791820800000, fundingIntervalHours: 4 }], ["HlPerp", { fundingRate: "0.000009789", nextFundingTime: 1791792000000, fundingIntervalHours: 1 }], ["BybitPerp", null]]],
  ["DOGE", [["BinPerp", { fundingRate: "0.0" }], ["HlPerp", { fundingRate: "0.0000125", nextFundingTime: 1791792000000, fundingIntervalHours: 1 }], ["BybitPerp", { fundingRate: "-0.0004", nextFundingTime: 1791806400000, fundingIntervalHours: 4 }]]],
  ["MATIC", [["HlPerp", { fundingRate: "0.0000125", nextFundingTime: 1791792000000, fundingIntervalHours: 1 }]]],
];

test("predictions: each venue per its own interval; delisted coins, missing venues and «0.0» without an interval are no data", () => {
  const now = 1791795600000 + 60_000;
  const rows = parsePredicted(PREDICTED, new Set(["BTC", "ETH", "DOGE"]), now);
  assert.deepEqual([...rows.keys()], ["BTC", "ETH", "DOGE"]);
  const btc = rows.get("BTC").venues;
  close(btc.binance.hourly, 0.00002594 / 8);
  assert.equal(btc.binance.intervalHours, 8);
  /* Hyperliquid's own `nextFundingTime` is the hour it already settled: the next full hour instead. */
  assert.equal(btc.hyperliquid.next, 1791799200000);
  close(rows.get("ETH").venues.binance.hourly, 0.00000069 / 4);
  assert.equal(rows.get("ETH").venues.bybit, null);
  assert.equal(rows.get("DOGE").venues.binance, null);
  /* A venue time already past (it lags): the rate stays, the time is not said. */
  const late = parsePredicted(PREDICTED, null, 1791820800000 + 1);
  close(late.get("BTC").venues.binance.hourly, 0.00002594 / 8);
  assert.equal(late.get("BTC").venues.binance.next, null);
  assert.equal(parsePredicted({}, null, now), null);
});

test("the spread against Hyperliquid names which venue pays more", () => {
  const rows = parsePredicted(PREDICTED, null, 1791795600000);
  const btc = spreadOf(rows.get("BTC"));
  /* Per 8 h Binance and Bybit look higher; per hour Hyperliquid pays more — and Bybit is the furthest from it. */
  assert.equal(btc.high, "hyperliquid");
  assert.equal(btc.low, "bybit");
  close(btc.hourly, 0.0000098352 - 0.00002439 / 8);
  const doge = spreadOf(rows.get("DOGE"));
  assert.equal(doge.high, "hyperliquid");
  assert.equal(doge.low, "bybit");
  close(doge.hourly, 0.0000125 + 0.0001);
  assert.equal(spreadOf(rows.get("MATIC")), null);
});

test("own funding: paid and received as positive dollars, the net signed; a page overlap counted once", () => {
  const body = [
    { delta: { type: "funding", coin: "ETH", usdc: "-0.5", szi: "1", fundingRate: "0.0000125", nSamples: null }, hash: "0x0", time: 2_000 },
    { delta: { type: "funding", coin: "BTC", usdc: "0.25", szi: "-0.01", fundingRate: "0.00001" }, hash: "0x0", time: 1_000 },
    { delta: { type: "deposit", usdc: "100" }, time: 1_500 },
  ];
  const rows = parseUserFunding(body);
  assert.deepEqual(rows.map((row) => row.coin), ["BTC", "ETH"]);
  const merged = mergeOwnFunding(rows, rows.slice(1));
  assert.equal(merged.length, 2);
  assert.deepEqual(ownTotal(merged, 0), { paid: 0.5, received: 0.25, net: -0.25, payments: 2 });
  assert.deepEqual(ownTotal(merged, 0, "BTC"), { paid: 0, received: 0.25, net: 0.25, payments: 1 });
  assert.deepEqual(ownTotal(merged, 1_500), { paid: 0.5, received: 0, net: -0.5, payments: 1 });
});

test("alerts: only well-formed ones survive storage; a condition never holds on an unknown number", () => {
  const good = { id: "abc123", coin: "BTC", metric: "funding", op: "above", value: 0.00005, unit: "year", createdAt: 1 };
  const kept = sanitizeAlerts([good, { ...good }, { ...good, id: "x" }, { ...good, id: "def456", coin: "<b>" }, { ...good, id: "ghi789", value: 5 }, null]);
  assert.deepEqual(kept, [good]);
  assert.deepEqual(sanitizeAlerts("nope"), []);
  assert.equal(alertHolds(good, { fundingHourly: 0.00006, basis: null }), true);
  assert.equal(alertHolds(good, { fundingHourly: 0.00004, basis: null }), false);
  assert.equal(alertHolds(good, { fundingHourly: null, basis: null }), false);
  assert.equal(alertHolds({ ...good, metric: "basis", op: "below", value: -0.001 }, { fundingHourly: null, basis: -0.002 }), true);
});

test("a sum as typed in either language; «1,000» is a thousand, never one", () => {
  assert.equal(parseAmount("1000"), 1000);
  assert.equal(parseAmount("1,000"), 1000);
  assert.equal(parseAmount("10,000"), 10000);
  assert.equal(parseAmount("1,000.50"), 1000.5);
  assert.equal(parseAmount("1 000,50"), 1000.5);
  assert.equal(parseAmount("1.000,50"), 1000.5);
  assert.equal(parseAmount("12,5"), 12.5);
  assert.equal(parseAmount("$250"), 250);
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("1e9"), null);
  assert.equal(parseAmount("-5"), null);
});

test("the history is read again: after a failure in 30 s, while the hour just struck is missing every minute, else next hour", () => {
  const h = 1_000 * HOUR_MS;
  assert.equal(historyDue(null, h), true);
  assert.equal(historyDue({ newest: h, triedAt: h + 5_000, failed: true }, h + 20_000), false);
  assert.equal(historyDue({ newest: h, triedAt: h + 5_000, failed: true }, h + 35_000), true);
  /* At 12:00:45 an answer without 12:00: asked again at 12:01:45, not at 13:00. */
  assert.equal(historyDue({ newest: h - HOUR_MS, triedAt: h + 45_000, failed: false }, h + 90_000), false);
  assert.equal(historyDue({ newest: h - HOUR_MS, triedAt: h + 45_000, failed: false }, h + 106_000), true);
  /* With 12:00 in: nothing until 13:00. */
  assert.equal(historyDue({ newest: h, triedAt: h + 45_000, failed: false }, h + 50 * 60_000), false);
  assert.equal(historyDue({ newest: h, triedAt: h + 45_000, failed: false }, h + HOUR_MS), true);
});
