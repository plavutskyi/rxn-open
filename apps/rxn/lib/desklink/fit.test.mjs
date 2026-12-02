import assert from "node:assert/strict";
import test from "node:test";
import { fitColumns } from "./fit.ts";

/** The quotes' columns, their widths and what a narrow window gives up first (`components/quotes/Quotes.tsx`). */
const WIDTH = { star: 26, coin: 100, price: 80, change: 64, volume: 66, funding: 78, openInterest: 66, maxLeverage: 40 };
const ON = ["star", "coin", "price", "change", "volume", "funding"];
const GIVE_UP = ["maxLeverage", "openInterest", "funding", "volume", "change", "star"];
const widthOf = (c) => WIDTH[c];
const fit = (room, wanted = ON) => fitColumns(wanted, widthOf, room, GIVE_UP, 22);

test("a window wide enough keeps every column turned on", () => {
  assert.deepEqual(fit(1000), ON);
  assert.deepEqual(fit(436), ON, "to the pixel: 414 of columns and 22 of edge");
});

test("a narrow window gives up the least needed first and never scrolls sideways", () => {
  assert.deepEqual(fit(435), ["star", "coin", "price", "change", "volume"], "funding first");
  assert.deepEqual(fit(340), ["star", "coin", "price", "change"], "then the volume — Pro's quotes at 2000 px");
  assert.deepEqual(fit(240), ["star", "coin", "price"], "then the change");
  assert.deepEqual(fit(150), ["coin", "price"], "the market and its price stay whatever the room");
  for (const room of [150, 240, 300, 340, 400, 435]) {
    const cols = fit(room);
    const used = cols.reduce((s, c) => s + widthOf(c), 22);
    assert.ok(used <= room || cols.join() === "coin,price", `${room}: ${used}`);
  }
});

test("the columns keep their order, and nothing goes while the room is not known", () => {
  assert.deepEqual(fit(0), ON);
  assert.deepEqual(fit(Number.NaN), ON);
  const all = ["star", "coin", "price", "change", "volume", "funding", "openInterest", "maxLeverage"];
  assert.deepEqual(fit(500, all), ["star", "coin", "price", "change", "volume", "funding"]);
});
