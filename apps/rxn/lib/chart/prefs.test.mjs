import { test } from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_LOOK, frameAt, MAX_PINNED, modeAt, pinnedAt, readChoices, readLook, tickCount, togglePin, ZONES } from "./prefs.ts";

test("the intervals on chips: each place's own until the person pins theirs; what the device kept is checked", () => {
  assert.deepEqual(pinnedAt({}, "trade"), ["1m", "5m", "15m", "1h", "4h", "1D"]);
  assert.deepEqual(pinnedAt({}, "scalp"), ["1s", "5s", "15s", "1m", "5m", "15m"]);
  assert.deepEqual(pinnedAt({ trade: { pinned: ["5m"] } }, "trade"), ["5m"]);
  // A list that is not one, a frame that is not one, a bar of trades off Scalp, the same frame twice: gone.
  const kept = readChoices(JSON.stringify({ trade: { pinned: ["1h", "<b>", "100T", "1h", 5] }, scalp: { pinned: ["100T", "1m"] }, research: { pinned: "1h" } }));
  assert.deepEqual(kept, { trade: { pinned: ["1h"] }, scalp: { pinned: ["100T", "1m"] }, research: {} });
  const long = Array.from({ length: 20 }, (_, i) => `${i + 1}m`);
  assert.equal(readChoices(JSON.stringify({ trade: { pinned: long } })).trade.pinned.length, MAX_PINNED);
});

test("a pin goes on at the end and comes off; past the most the bar holds the oldest gives way", () => {
  assert.deepEqual(togglePin(["1m", "1h"], "4h"), ["1m", "1h", "4h"]);
  assert.deepEqual(togglePin(["1m", "1h"], "1m"), ["1h"]);
  const full = Array.from({ length: MAX_PINNED }, (_, i) => `${i + 1}m`);
  const next = togglePin(full, "1D");
  assert.equal(next.length, MAX_PINNED);
  assert.equal(next.at(-1), "1D");
  assert.equal(next.includes("1m"), false);
});

test("the look starts with the candles alone under the volume: funding, open interest and the spot's level wait for the person", () => {
  assert.deepEqual(DEFAULT_LOOK, { volume: true, funding: false, interest: false, grid: true, spot: false, colors: "mint", zone: null, candle: "candles", scale: "linear", show: { position: true, orders: true, liquidation: true, guard: true }, tags: "compact", measure: "price" });
  for (const bad of [null, "", "{", "[]", "1", "null"]) assert.deepEqual(readLook(bad), DEFAULT_LOOK);
});

test("the look the device kept is read field by field: what is not one stands at its default", () => {
  const kept = readLook(JSON.stringify({ volume: false, funding: true, interest: "yes", grid: false, spot: true, colors: "contrast", zone: "Asia/Tokyo", candle: "hollow", scale: "log", show: { orders: false, guard: "no" }, tags: "full", measure: "cap", extra: 1 }));
  assert.deepEqual(kept, { volume: false, funding: true, interest: false, grid: false, spot: true, colors: "contrast", zone: "Asia/Tokyo", candle: "hollow", scale: "log", show: { position: true, orders: false, liquidation: true, guard: true }, tags: "full", measure: "cap" });
  const bad = readLook(JSON.stringify({ colors: "<b>", zone: "Mars/Olympus", candle: "kagi", scale: 3, show: [false], tags: "huge", measure: "fdv" }));
  assert.deepEqual(bad, DEFAULT_LOOK);
});

test("every zone the menu offers is one this runtime can draw in", () => {
  for (const [zone] of ZONES) assert.doesNotThrow(() => new Intl.DateTimeFormat("en", { timeZone: zone }), zone);
});

test("the chart's choices per place: candles everywhere, the tick line one chip away; what the device kept is checked", () => {
  assert.equal(modeAt({}, "scalp"), "candles");
  assert.equal(modeAt({}, "trade"), "candles");
  assert.equal(modeAt({}, "phone"), "candles");
  assert.equal(frameAt({}, "trade"), "1h");
  const kept = readChoices(JSON.stringify({ scalp: { mode: "candles", frame: "5s" }, trade: { mode: "lines", frame: "<b>" }, other: { mode: "ticks" } }));
  assert.deepEqual(kept, { scalp: { mode: "candles", frame: "5s" }, trade: {} });
  assert.equal(modeAt(kept, "scalp"), "candles");
  assert.equal(frameAt(kept, "trade"), "1h");
  for (const bad of [null, "", "{", "[]", "1"]) assert.deepEqual(readChoices(bad), {});
  // Bars of a count of trades: only Scalp's chart has them.
  assert.deepEqual(readChoices(JSON.stringify({ scalp: { frame: "100T" }, trade: { frame: "100T" }, research: { frame: "0T" } })), { scalp: { frame: "100T" }, trade: {}, research: {} });
  assert.deepEqual([tickCount("500T"), tickCount("1m"), tickCount("0T"), tickCount("T")], [500, null, null, null]);
});
