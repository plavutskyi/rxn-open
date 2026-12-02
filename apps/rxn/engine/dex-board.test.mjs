import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { dexTotals, listingOf, NEW_DAYS, NEWEST, newestOf, openInterestUsdOf } from "./dex-board.ts";
import { growthMarkets, parseDexMarkets, parsePerpDexs } from "./dexes.ts";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 8, 15, 30);
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

test("a dex's day: its markets' volume and open interest at the mark added up, growth mode counted, the busiest named", () => {
  const dex = parsePerpDexs(fixture("perp-dexs.json")).find((d) => d.name === "xyz");
  const body = fixture("meta-xyz.json");
  const growing = growthMarkets(body);
  const [meta, ctxs] = body;
  const live = meta.universe.map((u, i) => ({ u, c: ctxs[i] })).filter(({ u }) => u.isDelisted !== true);
  const listed = new Set(parseDexMarkets(body, dex).map((m) => m.coin));
  const markets = live
    .filter(({ u }) => listed.has(u.name))
    .map(({ u, c }) => ({ coin: u.name, dayNtlVlm: Number(c.dayNtlVlm), openInterest: Number(c.openInterest), markPx: Number(c.markPx), growth: growing.has(u.name) }));
  const totals = dexTotals(markets);
  assert.equal(totals.markets, markets.length);
  assert.equal(Math.round(totals.volumeUsd), Math.round(live.reduce((s, { c }) => s + Number(c.dayNtlVlm), 0)), "the venue's own day, dollars, added once");
  assert.equal(Math.round(totals.openInterestUsd), Math.round(live.reduce((s, { c }) => s + Number(c.openInterest) * Number(c.markPx), 0)), "contracts at the mark");
  assert.equal(totals.growth, live.filter(({ u }) => u.growthMode === "enabled").length, "growth mode exactly as the meta says it");
  assert.equal(totals.busiest, [...markets].sort((a, b) => b.dayNtlVlm - a.dayNtlVlm)[0].coin, "the largest day's volume");
});

test("nothing traded is no busiest market, and a figure that is not one counts nothing", () => {
  assert.deepEqual(dexTotals([]), { markets: 0, volumeUsd: 0, openInterestUsd: 0, growth: 0, busiest: null });
  const totals = dexTotals([
    { coin: "abc:A", dayNtlVlm: 0, openInterest: 10, markPx: 2, growth: false },
    { coin: "abc:B", dayNtlVlm: Number.NaN, openInterest: Number.NaN, markPx: 5, growth: true },
  ]);
  assert.equal(totals.volumeUsd, 0);
  assert.equal(totals.openInterestUsd, 20);
  assert.equal(totals.growth, 1);
  assert.equal(totals.busiest, null, "a market with no volume is never the busiest");
  assert.equal(openInterestUsdOf({ openInterest: -3, markPx: 10 }), 0);
});

test("the newest markets are the dex's last by its own numbering, newest first", () => {
  const list = ["a", "b", "c", "d", "e", "f"];
  assert.deepEqual(newestOf(list), ["f", "e", "d", "c"]);
  assert.equal(NEWEST, 4, "each one read of the venue's candles");
  assert.deepEqual(newestOf(list, 2), ["f", "e"]);
  assert.deepEqual(newestOf(["a"], 3), ["a"]);
  assert.deepEqual(newestOf(list, 0), []);
  assert.deepEqual(list, ["a", "b", "c", "d", "e", "f"], "the venue's order is left as it came");
});

test("a listing's day is its first daily candle's; new within 30 days, never from a candle that is not one", () => {
  const first = NOW - 5 * DAY - 3_600_000;
  const listed = listingOf(first, NOW);
  assert.equal(listed.since, Math.floor(first / DAY) * DAY, "the start of that UTC day");
  assert.equal(listed.fresh, true);
  assert.equal(listingOf(NOW - NEW_DAYS * DAY, NOW).fresh, true, "the 30th day still new");
  assert.equal(listingOf(NOW - (NEW_DAYS + 1) * DAY, NOW).fresh, false);
  assert.equal(listingOf(null, NOW), null);
  assert.equal(listingOf(NOW + DAY, NOW), null, "a candle from the future is no day");
  assert.equal(listingOf(Number.NaN, NOW), null);
});
