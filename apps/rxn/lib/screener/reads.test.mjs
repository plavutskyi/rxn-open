import { test } from "node:test";
import assert from "node:assert/strict";

import { MarketHistory } from "./history.ts";
import { NO_LISTINGS, noteCandles, observe } from "./listings.ts";
import { againAfter, EMPTY_AGAIN_MS, FAILED_AGAIN_MS, nextRead, readKey } from "./reads.ts";

const MIN = 60_000;
const DAY = 86_400_000;
const NOW = 1_793_462_400_000;
const list = (...coins) => coins.map((coin) => ({ coin }));
const LISTS = { "": list("BTC", "ETH", "SOL", "XTEN"), xyz: list("xyz:TSLA", "xyz:GOLD", "xyz:ICE"), flx: [] };
const VOLUME = { BTC: 1e9, ETH: 5e8, SOL: 1e8, XTEN: 1e6, "xyz:TSLA": 2e7, "xyz:GOLD": 3e7, "xyz:ICE": 3e4 };
const base = (over = {}) => ({
  lists: LISTS,
  volume: (coin) => VOLUME[coin] ?? 0,
  hasHour: () => false,
  listings: NO_LISTINGS,
  again: new Map(),
  now: NOW,
  wanted: [],
  listingsFirst: false,
  ...over,
});

test("the hour of the rows on screen comes first, then the listing of each list's newest, then the hour of the busiest", () => {
  assert.deepEqual(nextRead(base({ wanted: ["xyz:GOLD", "ETH"] })).next, { kind: "hour", coin: "xyz:GOLD" });
  // The last quarter of each list, newest first: XTEN, then xyz:ICE (both the last of their lists).
  const first = nextRead(base()).next;
  assert.equal(first.kind, "listed");
  assert.ok(["XTEN", "xyz:ICE"].includes(first.coin));
  const read = new Map([["listed:XTEN", 0], ["listed:xyz:ICE", 0]]);
  let listings = noteCandles(NO_LISTINGS, "XTEN", NOW - 4 * DAY, NOW - 90 * DAY);
  listings = noteCandles(listings, "xyz:ICE", NOW - 2 * DAY, NOW - 90 * DAY);
  assert.deepEqual(nextRead(base({ listings, again: read })).next, { kind: "hour", coin: "BTC" }, "then the busiest market's hour");
  assert.deepEqual(nextRead(base({ listings })).left, { hour: 7, listed: 5 });
});

test("a market seen to arrive has its listing read before every other; with New open, every listing comes first", () => {
  let listings = observe(NO_LISTINGS, { "": list("BTC", "ETH") }, NOW - DAY);
  listings = observe(listings, { "": list("BTC", "ETH", "SOL") }, NOW - MIN);
  const lists = { "": list("BTC", "SOL", "ETH") };
  assert.deepEqual(nextRead(base({ lists, listings })).next, { kind: "listed", coin: "SOL" }, "SOL arrived, though not last in the list");
  assert.deepEqual(nextRead(base({ wanted: ["BTC"], listingsFirst: true })).next.kind, "listed");
});

test("only markets the venue listed are read, and none waiting its turn again", () => {
  const out = nextRead(base({ wanted: ["xyz:NOPE", "BTC"] })).next;
  assert.deepEqual(out, { kind: "hour", coin: "BTC" }, "a market on screen the venue does not list is never asked for");
  const again = new Map([[readKey({ kind: "hour", coin: "BTC" }), NOW + MIN]]);
  assert.deepEqual(nextRead(base({ wanted: ["BTC", "ETH"], again })).next, { kind: "hour", coin: "ETH" });
  const done = nextRead(base({ lists: { "": list("BTC") }, hasHour: () => true, listings: noteCandles(NO_LISTINGS, "BTC", 0, NOW - 90 * DAY) }));
  assert.deepEqual(done, { next: null, left: { hour: 0, listed: 0 } });
});

test("a read that leaves the hour unknown waits an hour, never loops: a market younger than an hour, a quiet one", () => {
  const h = new MarketHistory();
  // Listed 30 minutes ago: six candles, none an hour old.
  h.seed("XTEN", Array.from({ length: 6 }, (_, i) => [NOW - 30 * MIN + i * 5 * MIN, 0.28]), NOW);
  const hourKnown = h.hasHour("XTEN", NOW);
  assert.equal(hourKnown, false);
  const read = { kind: "hour", coin: "XTEN" };
  assert.equal(againAfter(read, { ok: true, candles: 6, hourKnown }, NOW), NOW + EMPTY_AGAIN_MS);
  const again = new Map([[readKey(read), NOW + EMPTY_AGAIN_MS]]);
  assert.equal(nextRead(base({ lists: { "": list("XTEN") }, wanted: ["XTEN"], again, listings: noteCandles(NO_LISTINGS, "XTEN", NOW - DAY, NOW - 90 * DAY) })).next, null, "the same read is not asked again at once");
  assert.equal(againAfter(read, { ok: true, candles: 13, hourKnown: true }, NOW), null, "an hour known is kept");
  assert.equal(againAfter({ kind: "listed", coin: "XTEN" }, { ok: true, candles: 0, hourKnown: false }, NOW), NOW + EMPTY_AGAIN_MS);
  assert.equal(againAfter({ kind: "listed", coin: "XTEN" }, { ok: true, candles: 4, hourKnown: false }, NOW), null, "a listing read is kept for good");
  assert.equal(againAfter(read, { ok: false, candles: 0, hourKnown: false }, NOW), NOW + FAILED_AGAIN_MS);
});

test("with the hours off (no list shows the move over the hour), only listings are read, the rows on screen too", () => {
  const off = nextRead(base({ hours: false, wanted: ["xyz:GOLD", "ETH"] }));
  assert.equal(off.next.kind, "listed");
  assert.equal(off.left.hour, 0);
  const all = new Map(Object.values(LISTS).flat().map(({ coin }) => [`listed:${coin}`, NOW + DAY]));
  assert.equal(nextRead(base({ hours: false, again: all })).next, null, "nothing left: no hour is ever read");
});
