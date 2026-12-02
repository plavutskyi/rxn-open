import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from "./hip4.ts";
import { chanceFor, classesOf, hasBook, listChance, listPriced, pricedFirst, rankedMarkets, settledLead, shownEvents, untilWords, usePredictions, whenWords } from "./store.ts";
import { historyOf } from "./feed.ts";

// The tab's state: the classes as the events carry them, the list's search and order, a question's outcomes by
// their chance now, the time left in words, the candles read as the river's points, a live point from the book's top.

const FIX = JSON.parse(readFileSync(new URL("./fixtures/outcomes.json", import.meta.url), "utf8"));
const events = eventsOf(parseOutcomeMeta(FIX.outcomeMeta), parseOutcomeCtxs([{}, FIX.ctxs]), {}, templatesOf(FIX.outcomeTemplates));
const NOW = Date.UTC(2026, 10, 1, 15, 0);

test("the classes as the events carry them, the largest first", () => {
  assert.deepEqual(classesOf(events), [{ id: "sports", count: 2 }, { id: "economics", count: 1 }, { id: "crypto", count: 6 }, { id: "markets", count: 1 }], "one order everywhere");
});

test("the list: a class, a search over titles and outcomes' names, by volume, the soonest result or the newest outcome", () => {
  assert.deepEqual(shownEvents(events, "sports", "", "volume", NOW).map((e) => e.id), ["o4667", "q198"]);
  assert.deepEqual(shownEvents(events, "all", "liverpool", "volume", NOW).map((e) => e.id), ["q198"], "an outcome's name finds its question");
  assert.deepEqual(shownEvents(events, "all", "eagles", "volume", NOW).map((e) => e.id), ["o4667"], "a side's name finds its outcome");
  const ending = shownEvents(events, "all", "", "ending", NOW);
  assert.equal(ending[0].closesAt, Date.UTC(2026, 10, 2, 6, 0));
  assert.equal(ending.at(-1).id, "q198", "the furthest result last");
  assert.equal(shownEvents(events, "all", "", "volume", NOW)[0].id, "o6297", "the day's biggest first");
  assert.equal(shownEvents(events, "all", "", "new", NOW)[0].id, "q462", "the newest outcome on the list first");
});

test("a question's outcomes by their chance now — «Other» last, those with no chance in their order", () => {
  const epl = events.find((e) => e.id === "q198");
  const state = { tops: { "#14740": { bid: 0.4, ask: 0.41, at: 1 }, "#14730": { bid: 0.3, ask: 0.31, at: 1 }, "#14720": { bid: 0.5, ask: 0.51, at: 1 } }, lasts: {} };
  assert.deepEqual(rankedMarkets(epl, state).map((r) => r.market.label), ["Manchester City", "Arsenal", "Liverpool", "Chelsea", "Other"], "a high fallback still stands last");
  assert.equal(chanceFor(state, "#14740").kind, "mid");
  assert.equal(chanceFor({ tops: {}, lasts: { "#14750": { price: 0.2, at: 5 } } }, "#14750").kind, "last");
});

test("the time left in words; past the time — settling", () => {
  assert.equal(untilWords(NOW + 15 * 60_000, NOW), "in 15m");
  assert.equal(untilWords(NOW + (14 * 60 + 58) * 60_000, NOW), "in 14h 58m");
  assert.equal(untilWords(NOW + 5 * 86_400_000, NOW), "in 5d");
  assert.equal(untilWords(Date.UTC(2026, 11, 20, 12), NOW), "Dec 20");
  assert.equal(untilWords(Date.UTC(2027, 5, 5, 12), NOW), "Jun 5, 2027", "another year says its year");
  assert.equal(untilWords(NOW - 1, NOW), "Settling");
  assert.equal(untilWords(null, NOW), "—");
});

test("a contest's next moment is its start, then «Started»: its closing time is only the last day to settle", () => {
  const match = { startsAt: NOW + 2 * 3_600_000, closesAt: NOW + 7 * 86_400_000 };
  assert.equal(whenWords(match, NOW), "in 2h 0m");
  assert.equal(whenWords(match, NOW + 3 * 3_600_000), "Started");
  assert.equal(whenWords(match, NOW + 8 * 86_400_000), "Settling");
  assert.equal(whenWords({ startsAt: null, closesAt: NOW + 15 * 60_000 }, NOW), "in 15m", "a price's own time");
});

test("candles as the river's points: each hour's close in 0–1, in time order; anything else left out", () => {
  const candles = [{ t: 7_200_000, T: 10_799_999, c: "0.44" }, { t: 3_600_000, T: 7_199_999, c: "0.41" }, { t: 0, T: 3_599_999, c: "1.4" }, { t: 1, c: "x" }];
  assert.deepEqual(historyOf(candles), [{ t: 7_199_999, p: 0.41 }, { t: 10_799_999, p: 0.44 }]);
  assert.deepEqual(historyOf({ error: "x" }), []);
  assert.deepEqual(historyOf(candles, 9_000_000), [{ t: 7_199_999, p: 0.41 }, { t: 9_000_000, p: 0.44 }], "the running hour's end is ahead of now: its point stands at now");
});

test("the open event's chance runs between candles: a tight top adds a point, a thin one does not, the same top twice is one", () => {
  const coin = "#62970";
  usePredictions.getState().historyIn(coin, [{ t: 1_000, p: 0.4 }]);
  usePredictions.getState().topIn(coin, { bid: 0.43, ask: 0.44, at: 60_000 });
  usePredictions.getState().topIn(coin, { bid: 0.43, ask: 0.44, at: 61_000 });
  usePredictions.getState().topIn(coin, { bid: 0.2, ask: 0.6, at: 120_000 });
  const points = usePredictions.getState().history[coin];
  assert.deepEqual(points.map((p) => p.t), [1_000, 60_000]);
  assert.ok(Math.abs(points[1].p - 0.435) < 1e-12);
  // New candles keep the page's own points after their last.
  usePredictions.getState().historyIn(coin, [{ t: 1_000, p: 0.4 }, { t: 30_000, p: 0.42 }]);
  assert.deepEqual(usePredictions.getState().history[coin].map((p) => p.t), [1_000, 30_000, 60_000]);
});

test("«Ending soon»: the soonest first, then those past their time (settling), then those with no time", () => {
  const at = (id, closesAt) => ({ id, kind: "binary", title: id, subtitle: null, cls: "crypto", closesAt, startsAt: null, resolution: null, markets: [{ outcome: Number(id.slice(1)), label: id, yes: { label: "Yes", coin: `#${id.slice(1)}0`, asset: 0 }, no: { label: "No", coin: `#${id.slice(1)}1`, asset: 0 }, quote: "USDC", feeScale: null, mid: null, mark: null, prevDay: null, volume: null, fallback: false }], volume: null, quote: "USDC" });
  const list = [at("o1", null), at("o2", NOW - 60_000), at("o3", NOW + 3_600_000), at("o4", NOW + 60_000)];
  assert.deepEqual(shownEvents(list, "all", "", "ending", NOW).map((e) => e.id), ["o4", "o3", "o2", "o1"]);
});

test("a top no one holds is forgotten: never shown later as if live", () => {
  usePredictions.getState().topIn("#99990", { bid: 0.3, ask: 0.31, at: 1 });
  assert.ok(usePredictions.getState().tops["#99990"]);
  usePredictions.getState().topOut("#99990");
  assert.equal(usePredictions.getState().tops["#99990"], undefined);
  assert.equal(chanceFor(usePredictions.getState(), "#99990").kind, "none");
});

test("an event with no book is left out of the list; a quoted or traded one stays", () => {
  const leg = (mid, volume, fallback = false) => ({ yes: { coin: "#10" }, mid, volume, fallback });
  assert.equal(hasBook({ markets: [leg(null, 0), leg(0.4, 0, true)] }), false, "only «Other» quoted is no book");
  assert.equal(hasBook({ markets: [leg(null, null)] }), false);
  assert.equal(hasBook({ markets: [leg(0.31, 0)] }), true, "quoted on both sides");
  assert.equal(hasBook({ markets: [leg(null, 120)] }), true, "traded in the day");
});

test("the list's chance falls back on the day's middle, and ranks by it — the row's likeliest is the card's", () => {
  const epl = events.find((e) => e.id === "q198");
  const day = { ...epl, markets: epl.markets.map((m, i) => ({ ...m, mid: [0.2, 0.6, 0.1, 0.05, 0.3][i] })) };
  assert.equal(listChance({ tops: {}, lasts: {} }, day.markets[1]).kind, "day", "said as the venue's middle, not as a live book");
  assert.equal(listChance({ tops: {}, lasts: {} }, { ...day.markets[1], mid: null }).kind, "none", "no book, no day: still nothing made up");
  assert.equal(rankedMarkets(day, { tops: {}, lasts: {} }, true)[0].market.label, day.markets[1].label, "before the books answer, the day's likeliest");
  assert.equal(rankedMarkets(day, { tops: {}, lasts: {} })[0].market.label, day.markets[0].label, "the card's own reading waits for the books");
});

test("a question opened from the list settles on its likeliest once every book has answered; a choice is kept", () => {
  const epl = events.find((e) => e.id === "q198");
  const named = epl.markets.filter((m) => !m.fallback);
  const tops = Object.fromEntries(named.map((m, i) => [m.yes.coin, { bid: 0.1 * (i + 1), ask: 0.1 * (i + 1) + 0.01, at: 1 }]));
  assert.equal(settledLead(epl, { tops: { [named[0].yes.coin]: tops[named[0].yes.coin] }, lasts: {} }), null, "one book has not answered: nothing settled");
  assert.equal(settledLead(epl, { tops, lasts: {} }), named.length - 1, "every book answered: the likeliest");
  assert.equal(settledLead(events.find((e) => e.kind === "binary"), { tops, lasts: {} }), null, "a lone outcome has nothing to settle");
  const st = usePredictions.getState();
  st.openEvent("q198");
  assert.equal(usePredictions.getState().picked, false, "opened from the list: the likeliest to come");
  st.settleLeg(2);
  assert.deepEqual([usePredictions.getState().leg, usePredictions.getState().picked], [2, true]);
  st.openEvent("q198", 3, 0, false);
  st.hold();
  st.settleLeg(0);
  assert.equal(usePredictions.getState().leg, 3, "a ticket touched (a figure typed, a review open): the books never move its outcome");
  st.openEvent("q198", 1, 1);
  assert.deepEqual([usePredictions.getState().leg, usePredictions.getState().side, usePredictions.getState().picked], [1, 1, true], "a press on an outcome is a choice");
  st.openEvent(null);
});

test("a card the list prices nothing for comes after every card with a price, whatever the order", () => {
  const unpriced = (e) => ({ ...e, markets: e.markets.map((m) => ({ ...m, mid: null })) });
  const [a, b, c, d] = events;
  assert.ok(listPriced(a) && listPriced(c), "the fixture prices these");
  const list = [a, unpriced(b), c, unpriced(d)];
  assert.deepEqual(pricedFirst(list).map((e) => [e.id, listPriced(e)]), [[a.id, true], [c.id, true], [b.id, false], [d.id, false]], "the priced keep their order, the unpriced theirs, after them");
  const all = [a, c];
  assert.equal(pricedFirst(all), all, "nothing to move: the same list");
  /* «Other» with a price does not make a question priced: only a named outcome does. */
  const q = events.find((e) => e.kind === "multi");
  const onlyOther = { ...q, markets: q.markets.map((m) => ({ ...m, mid: m.fallback ? 0.3 : null })) };
  assert.equal(listPriced(onlyOther), false);
});
