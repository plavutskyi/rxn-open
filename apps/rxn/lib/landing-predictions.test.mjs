import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { FRESH_MS, miniOf, miniStateOf } from "./landing-predictions.ts";
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from "./predictions/hip4.ts";
import { shownEvents, usePredictions } from "./predictions/store.ts";

// The landing's Predictions card — one live event from the tab's own read, or an honest state, never empty.

const FIX = JSON.parse(readFileSync(new URL("./predictions/fixtures/outcomes.json", import.meta.url), "utf8"));
const events = eventsOf(parseOutcomeMeta(FIX.outcomeMeta), parseOutcomeCtxs([{}, FIX.ctxs]), {}, templatesOf(FIX.outcomeTemplates));
const NOW = Date.UTC(2026, 10, 1, 15, 0);
const books = { tops: {}, lasts: {} };
/** The day's prices read a moment ago: the card's events are live. */
const fresh = { ...books, dayAt: NOW - 1_000, aggAt: {} };

test("before the list is read: «loading»; the venue down or no event with a price: «none» — never an empty card", () => {
  assert.deepEqual(miniStateOf({ status: "loading", events: [], ...fresh, dayAt: null }, NOW), { kind: "loading" });
  assert.deepEqual(miniStateOf({ status: "down", events: [], ...fresh, dayAt: null }, NOW), { kind: "none" });
  assert.deepEqual(miniStateOf({ status: "live", events: [], ...fresh }, NOW), { kind: "none" });
  // Events with no price anywhere — no book, no trade, no day's middle — are not shown as a card of dashes.
  const priceless = events.map((e) => ({ ...e, markets: e.markets.map((m) => ({ ...m, mid: null })) }));
  assert.deepEqual(miniStateOf({ status: "live", events: priceless, ...fresh }, NOW), { kind: "none" });
});

test("the event the tab's list puts first, with its two likeliest lines and their chance", () => {
  const state = miniStateOf({ status: "live", events, ...fresh }, NOW);
  assert.equal(state.kind, "event");
  const first = shownEvents(events, "all", "", "volume", NOW).find((e) => miniOf(e, books) !== null);
  assert.equal(state.event.id, first.id, "the list's own order");
  assert.equal(state.event.outcomes.length, 2);
  for (const o of state.event.outcomes) assert.ok(o.p >= 0 && o.p <= 1 && o.label.length > 0, JSON.stringify(o));
  // A yes-or-no question: its two sides, their chances adding to one.
  const binary = events.find((e) => e.kind === "binary" && miniOf(e, books));
  const mini = miniOf(binary, books);
  assert.equal(Math.round((mini.outcomes[0].p + mini.outcomes[1].p) * 1e9), 1e9);
  // A question of many: its two likeliest, the likelier first, «Other» never in their place while named ones have a price.
  const multi = events.find((e) => e.kind === "multi" && miniOf(e, books));
  if (multi) {
    const two = miniOf(multi, books).outcomes;
    assert.ok(two[0].p >= two[1].p);
    assert.ok(!two.some((o) => o.label === "Other"));
  }
  // The book's top, once read, is the chance the card says (the tab's one rule).
  const side = binary.markets[0].yes.coin;
  assert.equal(miniOf(binary, { tops: { [side]: { bid: 0.61, ask: 0.63, at: 1 } }, lasts: {} }).outcomes[0].p, 0.62);
});

test("prices that stopped answering are never «Live now»: the reads fail after one that answered, the card says there is no live price", () => {
  // The list read once at NOW; every read after it fails. The store keeps the list — and the time its prices answered.
  usePredictions.setState({ status: "loading", dayAt: null, aggAt: {}, meta: null, hip: [], aggList: [], aggWhole: {}, events: [] });
  usePredictions.getState().listIn(parseOutcomeMeta(FIX.outcomeMeta), parseOutcomeCtxs([{}, FIX.ctxs]), NOW);
  const read = () => {
    const st = usePredictions.getState();
    return { status: st.status, events: st.events, tops: st.tops, lasts: st.lasts, dayAt: st.dayAt, aggAt: st.aggAt };
  };
  assert.equal(read().status, "live", "a list read once stays on screen");
  assert.equal(miniStateOf(read(), NOW + 60_000).kind, "event", "a minute on, the next read not yet due: live");
  assert.equal(miniStateOf(read(), NOW + FRESH_MS).kind, "event");
  assert.deepEqual(miniStateOf(read(), NOW + FRESH_MS + 1), { kind: "none" }, "the reads after it failed: the old chances are not called live");
  // The list answers again, the day does not: the list is new, its prices are the old day's — still not live.
  usePredictions.getState().listIn(parseOutcomeMeta(FIX.outcomeMeta), null, NOW + 5 * 60_000);
  assert.equal(read().dayAt, NOW, "a list without its day leaves the day's time as it was");
  assert.deepEqual(miniStateOf(read(), NOW + 5 * 60_000), { kind: "none" });
  // The day answers: live again.
  usePredictions.getState().listIn(parseOutcomeMeta(FIX.outcomeMeta), parseOutcomeCtxs([{}, FIX.ctxs]), NOW + 6 * 60_000);
  assert.equal(miniStateOf(read(), NOW + 6 * 60_000 + 1_000).kind, "event");
});

test("an AGG event is live by its own read: one kept from an earlier read is passed over for one read just now", () => {
  const priced = events.find((e) => miniOf(e, books));
  const old = { ...priced, id: "agg:old", volume: 9e12, agg: { venues: ["polymarket"], image: null, rules: null, marketCount: 1 } };
  const now = { ...priced, id: "agg:now", volume: 8e12, agg: old.agg };
  const state = { status: "live", events: [old, now], ...books, dayAt: null, aggAt: { "agg:old": NOW - 10 * 60_000, "agg:now": NOW - 30_000 } };
  assert.equal(miniStateOf(state, NOW).event.id, "agg:now", "the busier one's prices are ten minutes old");
  assert.deepEqual(miniStateOf({ ...state, aggAt: { "agg:old": NOW - 10 * 60_000 } }, NOW), { kind: "none" });
  // The store stamps what a read brought, and only that.
  usePredictions.setState({ aggAt: {}, hip: [], aggList: [], aggWhole: {}, events: [] });
  usePredictions.getState().aggIn([old, now], ["agg:now"], NOW);
  assert.deepEqual(usePredictions.getState().aggAt, { "agg:now": NOW });
  usePredictions.getState().aggWholeIn(old, NOW + 1);
  assert.equal(usePredictions.getState().aggAt["agg:old"], NOW + 1, "an event read whole answered for its prices too");
});
