import { test } from "node:test";
import assert from "node:assert/strict";

import { newDexesOf, parseDexAnswer } from "./hyperliquid.ts";
import { rowsOf } from "./markets.ts";
import { pickerRows } from "./picker.ts";
import { allMarkets, useMarket } from "./store.ts";
import { snapshotsOf } from "./streams.ts";
import { marketsOf } from "../markets/data.ts";
import { listPage } from "../markets/pages.ts";
import { KEEP_MS } from "../markets/read.ts";
import { LIVE_CACHE } from "../markets/serve.ts";

/*
 * A market the venue starts this minute: no word of it in RXN's names, classes or logos, none in the venue's notes yet,
 * nothing traded and no price a day ago — only its ticker and a mark. It must stand in every list and every search at once.
 */
const NEW = "xyz:ZQNEW";
const universe = (extra = []) => [
  { name: "xyz:NVDA", szDecimals: 3, maxLeverage: 10 },
  { name: "xyz:OLD", szDecimals: 2, maxLeverage: 5, isDelisted: true },
  ...extra,
];
const day = (over = {}) => ({ markPx: "154.5", midPx: "154.53", prevDayPx: "150", dayNtlVlm: "570415127.3", openInterest: "2105688", funding: "0.00003", oraclePx: "154.4", ...over });
const answer = (withNew) => [
  { universe: universe(withNew ? [{ name: NEW, szDecimals: 1, maxLeverage: 10, onlyIsolated: true, marginMode: "noCross" }] : []) },
  [day(), day({ markPx: "1" }), ...(withNew ? [day({ markPx: "12.5", midPx: null, prevDayPx: "0", dayNtlVlm: "0.0", openInterest: "0.0", oraclePx: "12.49" })] : [])],
];
const NOTES = { "xyz:NVDA": { category: "stocks", displayName: "NVIDIA", keywords: [] } };
const q = (query) => ({ tab: "all", quick: null, query, sort: null, favourites: new Set(), notes: NOTES, capOf: () => null });

test("a market the venue lists this minute is on rxn.gg/markets, in its search and on its dex's page — under the venue's own ticker", () => {
  const snap = parseDexAnswer(answer(true));
  assert.ok(snap.assets.some((a) => a.coin === NEW), "the venue's answer keeps it: a mark is enough");
  const markets = marketsOf("xyz", "XYZ", snap, NOTES);
  const fresh = markets.find((m) => m.coin === NEW);
  assert.ok(fresh, "a page and a row from the first minute, before its first trade");
  assert.equal(fresh.slug, "xyz-zqnew");
  assert.equal(fresh.change, 0, "no price a day ago: no move yet");
  assert.equal(fresh.cls, null, "no class known: it stands under Other, not hidden");
  assert.ok(!markets.some((m) => m.coin === "xyz:OLD"), "a delisted market stays out");

  const html = listPage(markets, null);
  const row = html.match(/<a class="mrow" href="\/markets\/xyz-zqnew" data-k="([^"]*)"[^>]*>([\s\S]*?)<\/a>/);
  assert.ok(row, "its row on the list");
  assert.ok(row[1].includes("zqnew"), "the list's search finds it by its ticker (the row's words hold it)");
  assert.match(row[2], /ZQNEW-USD/, "named as the venue names it");
  assert.match(row[2], /class="lg lt"/, "no logo: a monogram, the row still drawn");
});

test("the same market is in the terminal's picker and its search, with no name or logo of RXN's", () => {
  const before = parseDexAnswer(answer(false));
  const after = parseDexAnswer(answer(true));
  useMarket.setState({ lists: {}, dexList: [], known: {}, ctx: {} });
  useMarket.getState().dexSnapshot("xyz", before);
  assert.ok(!allMarkets(useMarket.getState()).some((a) => a.coin === NEW));
  useMarket.getState().dexSnapshot("xyz", after);
  const st = useMarket.getState();
  const rows = rowsOf(allMarkets(st), st.ctx, {}, NOTES);
  const row = rows.find((r) => r.coin === NEW);
  assert.ok(row, "in the picker's list on the dex's next read");
  assert.equal(row.name, "ZQNEW", "named by the venue's ticker");
  for (const typed of ["ZQNEW", "zqnew", "zqn", "xyz:ZQNEW", "ZQNEW-USD"]) assert.equal(pickerRows(rows, q(typed))[0]?.coin, NEW, typed);
  assert.ok(pickerRows(rows, { ...q(""), tab: "other" }).some((r) => r.coin === NEW), "under Other until the venue files it");
  assert.ok(pickerRows(rows, { ...q(""), quick: null }).some((r) => r.coin === NEW), "in All");
});

test("the one stream tells a market or a dex started since the lists were read: they are read again", () => {
  const meta = answer(false)[0];
  const metas = [{ dex: "xyz", meta, size: meta.universe.length }];
  const days = answer(true)[1];
  assert.equal(snapshotsOf(metas, [{ dex: "xyz", ctxs: days.slice(0, 2) }]).stale, false);
  assert.equal(snapshotsOf(metas, [{ dex: "xyz", ctxs: days }]).stale, true, "one more day than the list names: a market listed since");
  assert.equal(snapshotsOf(metas, [{ dex: "xyz", ctxs: days.slice(0, 2) }, { dex: "newdex", ctxs: [day()] }]).stale, true, "a dex the lists don't name");
});

test("a dex the venue starts is read by the page on the next minute", () => {
  const dexes = [{ name: "xyz", fullName: "XYZ" }, { name: "newdex", fullName: "New Dex" }];
  assert.deepEqual(newDexesOf(dexes, { "": [], xyz: [] }), ["newdex"]);
  assert.deepEqual(newDexesOf(dexes, { "": [], xyz: [], newdex: [] }), [], "a dex read with no markets is not read again here");
  assert.deepEqual(newDexesOf([{ name: "constructor", fullName: "c" }], {}), ["constructor"], "a name that is a word of objects is still a dex");
});

test("no copy of the list or of the venue's lists is older than two minutes while the venue answers", () => {
  assert.ok(KEEP_MS.dexes <= 60_000, "the list of dexes");
  assert.ok(KEEP_MS.notes <= 60_000, "the venue's notes");
  assert.ok(KEEP_MS.meta <= 60_000, "a dex's markets");
  const age = (word) => Number(LIVE_CACHE.match(new RegExp(`${word}=(\\d+)`))?.[1]);
  assert.ok(age("s-maxage") + age("stale-while-revalidate") <= 120, LIVE_CACHE);
});
