import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseAggHeld } from "./held-agg.ts";
import { heldViews } from "./held.ts";
import { mineRows } from "./held-mine.ts";

// «Mine» as one list: a made-up account's Hyperliquid shares beside its AGG positions (composed answers).
const ACCOUNT = JSON.parse(readFileSync(new URL("./fixtures/held-agg-account.json", import.meta.url), "utf8"));
const FIX = JSON.parse(readFileSync(new URL("./fixtures/held-lakers.json", import.meta.url), "utf8"));
import { eventsOf, parseOutcomeMeta, templatesOf } from "./hip4.ts";

const events = eventsOf(parseOutcomeMeta(FIX.outcomeMeta), new Map(), {}, templatesOf(FIX.outcomeTemplates));
const hl = heldViews(
  [
    { coin: "#358930", shares: 14, cost: 11.86, free: 14 },
    /* Worth under $10 at the bid: held to the result. */
    { coin: "#358931", shares: 20, cost: 3.1, free: 20 },
  ],
  events,
  { "#358930": 0.86, "#358931": 0.155 },
  { "#358930": [{ price: 0.86, size: 100 }], "#358931": [{ price: 0.155, size: 500 }] },
);

test("one list from both sources, the most worth first; a decided AGG market apart", () => {
  const { rows, settled, sums } = mineRows(hl, parseAggHeld(ACCOUNT).rows);
  assert.deepEqual(rows.map((r) => [r.source, r.side]), [["agg", "Yes"], ["hl", "LAL"], ["agg", "Yes"], ["hl", "UTA"]]);
  assert.equal(settled.length, 1);
  assert.equal(settled[0].question, "Snow in New York City before November 20?");
  assert.equal(sums.hl.count + sums.agg.count, 4);
});

test("the sums are each source's, never one: Hyperliquid's after fees, AGG's at its price — and on paper, said so", () => {
  const { rows, sums } = mineRows(hl, parseAggHeld(ACCOUNT).rows);
  const of = (source) => rows.filter((r) => r.source === source);
  for (const source of ["hl", "agg"]) {
    const value = of(source).reduce((s, r) => s + r.value, 0);
    const pnl = of(source).reduce((s, r) => s + r.pnl, 0);
    assert.ok(Math.abs(sums[source].value - value) < 1e-9, source);
    assert.ok(Math.abs(sums[source].pnl - pnl) < 1e-9, source);
    assert.ok(sums[source].pnlPct !== null);
    assert.equal(sums[source].count, 2);
  }
  /* AGG's made-up dollars never in Hyperliquid's real ones. */
  assert.ok(Math.abs(sums.hl.value - of("hl").reduce((s, r) => s + r.value, 0)) < 1e-9);
  assert.equal(sums.agg.paper, true, "the mode not known: paper");
  assert.ok(of("agg").every((r) => r.paper), "each AGG row says «Paper»");
  assert.ok(of("hl").every((r) => !r.paper), "Hyperliquid's never");
  const live = mineRows(hl, parseAggHeld(ACCOUNT).rows, false);
  assert.equal(live.sums.agg.paper, false);
  assert.ok(live.rows.every((r) => !r.paper));
});

test("each row says whether it can be cashed out now, or why it is held to the result", () => {
  const { rows } = mineRows(hl, parseAggHeld(ACCOUNT).rows);
  const by = Object.fromEntries(rows.map((r) => [`${r.source}:${r.side}:${r.title.slice(0, 8)}`, r]));
  assert.equal(by["hl:LAL:Los Ange"].hold, null, "14 bid 86¢ — $12 — goes");
  assert.equal(by["hl:UTA:Los Ange"].hold, "below-least", "20 bid 15.5¢ — $3.10 — under Hyperliquid's $10");
  assert.equal(by["agg:Yes:Fed cuts"].hold, null);
  assert.equal(by["agg:Yes:Bitcoin "].hold, null, "$4.50 through AGG: above its dollar");
  /* A loss is a row like a gain. */
  assert.ok(by["agg:Yes:Bitcoin "].pnl < 0);
  assert.equal(by["hl:LAL:Los Ange"].venues[0], "hyperliquid");
  assert.deepEqual(by["agg:Yes:Fed cuts"].venues, ["polymarket", "limitless"]);
});

test("an AGG position under a dollar, or with no venue to sell on, is held to the result", () => {
  const read = parseAggHeld({ balance: { cashBalance: 0 }, positions: [{ question: "Q", eventId: "e", outcomes: [{ label: "Yes", totalSize: 2, avgEntryPrice: 0.5, currentPrice: 0.3, totalValue: 0.6, venues: [{ venue: "polymarket", size: 2, outcomeId: "o" }] }, { label: "No", totalSize: 5, avgEntryPrice: 0.5, currentPrice: 0.6, totalValue: 3, venues: [] }] }] });
  const { rows } = mineRows([], read.rows);
  assert.deepEqual(rows.map((r) => [r.side, r.hold]), [["No", "no-bid"], ["Yes", "below-least"]]);
});

test("nothing held: no rows, sums of nothing", () => {
  const { sums } = mineRows([], []);
  assert.deepEqual(sums.hl, { value: 0, pnl: null, pnlPct: null, count: 0 });
  assert.deepEqual(sums.agg, { value: 0, pnl: null, pnlPct: null, count: 0, paper: true });
});
