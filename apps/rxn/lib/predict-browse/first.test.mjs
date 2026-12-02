import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { firstCoins, FIRST_CARDS } from "./first.ts";
import { predictionsFirst, stateFrom, usePredictions } from "../predictions/store.ts";

// The first screen comes from the server — its cards in the page's markup, their prices with them.

const market = (outcome, mid, { fallback = false, volume = 1_000 } = {}) => ({ outcome, label: `o${outcome}`, fallback, mid, volume, prevDay: null, yes: { coin: `#${outcome}0` }, no: { coin: `#${outcome}1` } });
const event = (id, volume, markets, kind = markets.length > 1 ? "multi" : "binary") => ({ id, title: `Event ${id}`, volume, kind, markets });

test("the first screen's tops: the day's event with its three likeliest, then the first cards' two each — priced first, by the day's volume", () => {
  const list = [
    event("o1", 500, [market(1, 0.4)]),
    event("q2", 9_000, [market(21, 0.1), market(22, 0.6), market(23, 0.2), market(24, 0.05), market(29, 0.05, { fallback: true })]),
    event("q3", 4_000, [market(31, 0.3), market(32, 0.5), market(33, 0.2)]),
    event("o4", 99_000, [market(4, null, { volume: 0 })]),
    event("o5", 50, [market(5, null, { volume: 10 })]),
  ];
  assert.deepEqual(firstCoins(list), ["#220", "#230", "#210", "#320", "#310", "#10", "#50"], "the day's event first (three outcomes), the next two each, Yes-or-No one; no book — no card");
  assert.deepEqual(firstCoins(list, 1), ["#220", "#230", "#210", "#320", "#310"], "as many cards as asked");
  assert.ok(FIRST_CARDS >= 12, "two rows of a monitor six cards wide");
  const twice = [event("q1", 10, [market(1, 0.5)]), { ...event("q9", 5, [market(9, 0.5)]), title: "event Q1" }];
  assert.deepEqual(firstCoins(twice), ["#10"], "one card an event: the same question once");
});

test("the store reads the first screen's state while the server draws and the browser takes it over; elsewhere, as it always did", () => {
  const drawn = stateFrom((st) => st.topIn("#10", { bid: 0.4, ask: 0.42, at: 1 }));
  assert.equal(drawn.tops["#10"].ask, 0.42);
  assert.equal(usePredictions.getState().tops["#10"], undefined, "the store itself untouched");
  const Ask = () => createElement("b", null, String(usePredictions((st) => st.tops["#10"]?.ask ?? "none")));
  assert.equal(renderToStaticMarkup(createElement(predictionsFirst().Provider, { value: drawn }, createElement(Ask))), "<b>0.42</b>");
  assert.equal(renderToStaticMarkup(createElement(Ask)), "<b>none</b>", "no first screen given: the store's state at its creation, as zustand's own hook");
  assert.equal(typeof usePredictions.getState, "function");
  assert.equal(typeof usePredictions.subscribe, "function");
});

test("the page reads the first screen on the server, never the second shelf, and keeps it seconds", () => {
  const first = readFileSync(new URL("./first.ts", import.meta.url), "utf8");
  assert.match(first, /export const LIST_MS = 10_000;/);
  assert.match(first, /export const TOP_MS = 15_000;/);
  assert.doesNotMatch(first, /agg/i, "Hyperliquid's own list only");
  assert.doesNotMatch(first, /from '\.\.\/predictions\/store\.ts'/, "the server's module holds none of the browser's store");
  const page = readFileSync(new URL("../../components/predictions/SitePage.tsx", import.meta.url), "utf8");
  assert.match(page, /const \[first, head\] = await Promise\.all\(\[readFirst\(\), headers\(\)\]\);/);
  assert.match(page, /<Suspense>\n\s+<PredictionsSiteDoor first=\{first\}/);
});
