import { test } from "node:test";
import assert from "node:assert/strict";

import { CANDLE_SPAN_MS, candlesRead, isNew, keptListings, listedOf, listingsFrom, mergeListings, NEW_MS, NO_LISTINGS, noteCandles, observe, sightOf } from "./listings.ts";

const DAY = 86_400_000;
const NOW = 1_793_462_400_000;
const list = (...coins) => coins.map((coin) => ({ coin }));

test("a market not in its dex's previous list is new by sight; the markets of a list seen for the first time are not", () => {
  let m = observe(NO_LISTINGS, { "": list("BTC", "ETH"), xyz: list("xyz:TSLA"), flx: [] }, NOW - 10 * DAY);
  assert.equal(sightOf(m, "BTC"), null, "seen with the list itself");
  assert.equal(m.dexes.flx, undefined, "an empty list is not a list seen");
  const later = NOW - 2 * DAY;
  m = observe(m, { "": list("BTC", "ETH", "XTEN"), xyz: list("xyz:TSLA", "xyz:ICE"), flx: list("flx:GOLD") }, later);
  assert.equal(sightOf(m, "XTEN"), later);
  assert.equal(sightOf(m, "xyz:ICE"), later);
  assert.equal(sightOf(m, "flx:GOLD"), null, "a dex's first markets come with its first list: no previous list to compare");
  assert.equal(observe(m, { "": list("BTC") }, NOW), m, "nothing new, the same memory");
});

test("the first daily candle dates a market younger than the span read; candles from the span's start say older", () => {
  const start = NOW - CANDLE_SPAN_MS;
  let m = noteCandles(NO_LISTINGS, "xyz:ANT", NOW - 5 * DAY, start);
  m = noteCandles(m, "BTC", start - 7 * 3_600_000, start);
  m = noteCandles(m, "para:SOFI", start + 3 * 3_600_000, start);
  m = noteCandles(m, "mkts:BVIV", null, start);
  assert.deepEqual(listedOf(m, "xyz:ANT"), { t: NOW - 5 * DAY, source: "candle" });
  assert.equal(listedOf(m, "BTC"), null, "older than the span");
  assert.equal(listedOf(m, "para:SOFI"), null, "a candle in the span's first day is the span's start");
  assert.ok(candlesRead(m, "BTC"));
  assert.equal(candlesRead(m, "mkts:BVIV"), false, "no candles tell nothing — read again later");
});

test("the listing is the earlier of the first candle and the first sight; New is the last 30 days", () => {
  let m = observe(NO_LISTINGS, { xyz: list("xyz:TSLA") }, NOW - 40 * DAY);
  m = observe(m, { xyz: list("xyz:TSLA", "xyz:JIO", "xyz:ICE") }, NOW - 3 * DAY);
  m = noteCandles(m, "xyz:JIO", NOW - 8 * DAY, NOW - CANDLE_SPAN_MS);
  m = noteCandles(m, "xyz:ICE", NOW - 1 * DAY, NOW - CANDLE_SPAN_MS);
  assert.deepEqual(listedOf(m, "xyz:JIO"), { t: NOW - 8 * DAY, source: "candle" }, "traded before this device saw it");
  assert.deepEqual(listedOf(m, "xyz:ICE"), { t: NOW - 3 * DAY, source: "sight" }, "listed before its first trade");
  assert.ok(isNew(listedOf(m, "xyz:ICE"), NOW));
  assert.equal(isNew({ t: NOW - NEW_MS - 1, source: "candle" }, NOW), false);
  assert.equal(isNew(null, NOW), false);
});

test("the device reads back only plain coins, dexes and moments, and keeps the newest markets", () => {
  let m = observe(NO_LISTINGS, { "": list("BTC"), xyz: list("xyz:TSLA") }, NOW - DAY);
  m = noteCandles(m, "BTC", 1, NOW - CANDLE_SPAN_MS);
  const back = listingsFrom(JSON.parse(JSON.stringify(keptListings(m))), NOW);
  assert.deepEqual(back, m);
  const junk = listingsFrom({ v: 1, seen: { "<b>": 1, BTC: NOW + 2 * DAY, ETH: "x", SOL: NOW }, dexes: { "XYZ!": 1, "": 5 }, candles: { BTC: 0, ETH: -4 } }, NOW);
  assert.deepEqual(junk, { seen: { SOL: NOW }, dexes: { "": 5 }, candles: { BTC: 0 } });
  assert.deepEqual(listingsFrom({ v: 9 }, NOW), NO_LISTINGS);
  assert.deepEqual(listingsFrom(null, NOW), NO_LISTINGS);
});

test("candles older than the span outweigh a sight: a market back in its list after a while is not new", () => {
  let m = observe(NO_LISTINGS, { xyz: list("xyz:TSLA") }, NOW - 20 * DAY);
  m = observe(m, { xyz: list("xyz:TSLA", "xyz:SOFI") }, NOW - DAY);
  assert.deepEqual(listedOf(m, "xyz:SOFI"), { t: NOW - DAY, source: "sight" }, "before its candles are read, the sight dates it");
  m = noteCandles(m, "xyz:SOFI", NOW - CANDLE_SPAN_MS - DAY, NOW - CANDLE_SPAN_MS);
  assert.equal(listedOf(m, "xyz:SOFI"), null, "its candles reach back past the span");
  assert.equal(isNew(listedOf(m, "xyz:SOFI"), NOW), false);
});

test("a first candle on a later day than the device first saw the market only says when it first traded", () => {
  let m = observe(NO_LISTINGS, { para: list("para:TREAD") }, NOW - 25 * DAY);
  m = noteCandles(m, "para:TREAD", NOW - 6 * DAY, NOW - CANDLE_SPAN_MS);
  assert.equal(listedOf(m, "para:TREAD"), null, "it stood in the list 25 days ago: not listed six days ago");
  const sameDay = noteCandles(observe(NO_LISTINGS, { para: list("para:DRV") }, NOW - 3 * DAY), "para:DRV", Math.floor((NOW - 3 * DAY) / DAY) * DAY, NOW - CANDLE_SPAN_MS);
  assert.equal(listedOf(sameDay, "para:DRV").source, "candle", "a first candle on the day it was first seen dates it");
});

test("two pages' memories merge into the earliest sights and every candle read; nothing new — the same memory", () => {
  const a = noteCandles(observe(NO_LISTINGS, { "": list("BTC", "XTEN") }, NOW - DAY), "BTC", 0, NOW - CANDLE_SPAN_MS);
  const b = noteCandles(observe(NO_LISTINGS, { "": list("BTC", "XTEN") }, NOW - 2 * DAY), "XTEN", NOW - 4 * DAY, NOW - CANDLE_SPAN_MS);
  const both = mergeListings(a, b);
  assert.deepEqual(both.seen, { BTC: NOW - 2 * DAY, XTEN: NOW - 2 * DAY });
  assert.deepEqual(both.candles, { BTC: 0, XTEN: NOW - 4 * DAY });
  assert.equal(mergeListings(both, a), both, "the first memory comes back when the second adds nothing");
  assert.equal(mergeListings(both, NO_LISTINGS), both);
});
