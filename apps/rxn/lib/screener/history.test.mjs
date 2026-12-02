import { test } from "node:test";
import assert from "node:assert/strict";

import { HOUR_MS, KEEP_MS, MarketHistory } from "./history.ts";

const MIN = 60_000;
const NOW = 1_793_462_400_000;

test("the move over the hour starts from the last point at least an hour old, and only when it is not much older", () => {
  const h = new MarketHistory();
  assert.equal(h.move("BTC", NOW, 100), null, "nothing read yet");
  h.record("BTC", NOW - 62 * MIN, 80, null);
  h.record("BTC", NOW - 61 * MIN, 90, null);
  h.record("BTC", NOW - 59 * MIN, 95, null);
  assert.equal(h.move("BTC", NOW, 99), 10, "from 90, the last point an hour old or more");
  assert.ok(h.hasHour("BTC", NOW));
  const gap = new MarketHistory();
  gap.record("ETH", NOW - 72 * MIN, 50, null);
  gap.record("ETH", NOW - 30 * MIN, 52, null);
  assert.equal(gap.move("ETH", NOW, 55), null, "a point 72 minutes old does not start the hour");
  assert.equal(gap.hasHour("ETH", NOW), false);
});

test("the venue's 5-minute candles seed the hour; a point the page read itself near a candle's start stays", () => {
  const h = new MarketHistory();
  h.record("BTC", NOW - 60 * MIN + 20_000, 101, 5);
  const opens = Array.from({ length: 14 }, (_, i) => [NOW - 65 * MIN + i * 5 * MIN, 100 + i]);
  h.seed("BTC", opens, NOW);
  // The candle at −65 min opens at 100, at −60 min at 101 — the page's own point at −59:40 is within a minute of it.
  assert.equal(h.move("BTC", NOW, 110), 10, "from the candle that opened 65 minutes ago");
  h.seed("ETH", [[NOW - 61 * MIN, -1], [Number.NaN, 5], [NOW + MIN, 7], [NOW - 2 * HOUR_MS, 9]], NOW);
  assert.equal(h.hasHour("ETH", NOW), false, "nothing that is not a price of the last hour and a quarter is taken");
});

test("open interest changes over the hour, or since the first reading while the page has read less than an hour", () => {
  const h = new MarketHistory();
  assert.equal(h.oiWindow(NOW), 0);
  h.record("BTC", NOW - 12 * MIN, 77_000, 40_000);
  h.record("BTC", NOW - 30_000, 77_100, 40_500);
  const short = h.oiChange("BTC", NOW, 41_000);
  assert.deepEqual([short.pct.toFixed(2), short.span], ["2.50", 12 * MIN]);
  assert.equal(h.oiWindow(NOW), 12 * MIN, "the window is the longest span read");
  h.record("BTC", NOW - 64 * MIN, 76_000, 50_000);
  const full = h.oiChange("BTC", NOW, 40_000);
  assert.deepEqual([full.pct, full.span], [-20, HOUR_MS]);
  assert.equal(h.oiWindow(NOW), HOUR_MS);
  assert.equal(h.oiChange("BTC", NOW, 0), null, "no count, no change");
  const fresh = new MarketHistory();
  fresh.record("SOL", NOW - 20_000, 95, 1_000);
  assert.equal(fresh.oiChange("SOL", NOW, 1_100), null, "a reading under a minute old is no span");
});

test("points older than an hour and a quarter fall away; points arriving out of order stand in order", () => {
  const h = new MarketHistory();
  h.record("BTC", NOW - 80 * MIN, 1, 1);
  h.record("BTC", NOW, 2, 2);
  h.record("BTC", NOW - 61 * MIN, 3, 3);
  const kept = h.kept(NOW).coins.BTC;
  assert.deepEqual(
    kept.map(([s]) => s * 1000),
    [NOW - 61 * MIN, NOW].map((t) => Math.round(t / 1000) * 1000),
  );
  assert.ok(KEEP_MS > HOUR_MS + 10 * MIN);
});

test("the device keeps a point every five minutes and reads back only plain coins and figures", () => {
  const h = new MarketHistory();
  for (let m = 70; m >= 0; m -= 1) h.record("xyz:TSLA", NOW - m * MIN, 400 + m / 1000, 90_000 + m);
  const kept = h.kept(NOW);
  assert.ok(kept.coins["xyz:TSLA"].length <= 16, "about one point every five minutes");
  const back = MarketHistory.from(JSON.parse(JSON.stringify(kept)), NOW);
  assert.ok(back.hasHour("xyz:TSLA", NOW));
  assert.ok(back.oiChange("xyz:TSLA", NOW, 90_000).span === HOUR_MS);
  const junk = MarketHistory.from({ v: 1, coins: { "<script>": [[NOW / 1000, 1, 1]], BTC: [["x", 1, 1], [NOW / 1000 + 3600, 1, 1], [(NOW - 2 * HOUR_MS) / 1000, 1, 1]] } }, NOW);
  assert.equal(junk.kept(NOW).coins.BTC, undefined);
  assert.equal(Object.keys(junk.kept(NOW).coins).length, 0);
  assert.equal(MarketHistory.from({ v: 2, coins: {} }, NOW).oiWindow(NOW), 0);
  assert.equal(MarketHistory.from("nonsense", NOW).oiWindow(NOW), 0);
});

test("what the device keeps holds the open contracts of each step, though prices alone were noted in between", () => {
  const h = new MarketHistory();
  for (let m = 70; m >= 0; m -= 1) {
    // Prices alone each minute at :00, the list's reading with open contracts at :20.
    h.record("BTC", NOW - m * MIN, 77_000 + m, null);
    h.record("BTC", NOW - m * MIN + 20_000, 77_000 + m, 40_000 + m);
  }
  const kept = h.kept(NOW).coins.BTC;
  assert.ok(kept.every(([, , oi]) => oi !== null), "every step kept has its open contracts");
  const back = MarketHistory.from(JSON.parse(JSON.stringify(h.kept(NOW))), NOW);
  assert.equal(back.oiChange("BTC", NOW, 40_000).span, HOUR_MS, "the hour of open interest survives");
});

test("what another page kept is taken in where this page holds nothing near it", () => {
  const mine = new MarketHistory();
  mine.record("BTC", NOW - 5 * MIN, 77_500, 41_000);
  const theirs = new MarketHistory();
  theirs.seed("BTC", [[NOW - 65 * MIN, 77_000], [NOW - 60 * MIN, 77_100]], NOW);
  theirs.record("BTC", NOW - 5 * MIN + 10_000, 77_600, 41_100);
  theirs.seed("ETH", [[NOW - 62 * MIN, 2_300]], NOW);
  mine.merge(theirs, NOW);
  assert.ok(mine.hasHour("BTC", NOW), "its hour comes from the other page");
  assert.ok(mine.hasHour("ETH", NOW));
  assert.equal(mine.kept(NOW).coins.BTC.filter(([s]) => s * 1000 > NOW - 10 * MIN).length, 1, "the point near this page's own stays this page's");
});

test("another page's open contracts come in where this page noted prices alone", () => {
  const hidden = new MarketHistory();
  const shown = new MarketHistory();
  for (let m = 64; m >= 0; m -= 1) {
    hidden.record("BTC", NOW - m * MIN, 77_000 + m, null);
    shown.record("BTC", NOW - m * MIN + 15_000, 77_000 + m, 40_000 + m);
  }
  assert.equal(hidden.oiChange("BTC", NOW, 40_000), null);
  hidden.merge(shown, NOW);
  assert.equal(hidden.oiChange("BTC", NOW, 40_000).span, HOUR_MS);
});
