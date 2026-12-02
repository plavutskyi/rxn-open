import { test } from "node:test";
import assert from "node:assert/strict";

import { readName, venuesInOrder, viewOnly } from "./names.ts";
import { canBuyOn } from "../predictions/agg-custody.ts";

// What a card reads of a venue's words and venues.

test("a generic name is read as a word in any case; a bucket's end as its bound and price; a name of someone stays a name", () => {
  for (const [label, word] of [["Draw", "draw"], ["draw", "draw"], [" Tie ", "tie"], ["Other", "other"], ["Yes", "yes"], ["NO", "no"], ["Over", "over"], ["Under", "under"], ["Up", "up"], ["Down", "down"], ["None of these", "none"], ["none", "none"]]) assert.deepEqual(readName(label), { word }, label);
  assert.deepEqual(readName("Below $60,000"), { bound: "below", price: "$60,000" });
  assert.deepEqual(readName("Above $120,000"), { bound: "above", price: "$120,000" });
  assert.deepEqual(readName("above $1.5K"), { bound: "above", price: "$1.5K" });
  for (const label of ["Arsenal", "Draw No Bet", "Marine Le Pen", "$60,000 – $70,000", "Yesterday", "Upside", "", "Above", "Below the line"]) assert.equal(readName(label), null, label);
});

test("view only: every venue needs the person's own key there; one venue RXN routes to keeps the event buyable", () => {
  assert.equal(viewOnly(["kalshi"]), true);
  assert.equal(viewOnly(["kalshi", "novig", "prophetx"]), true);
  assert.equal(viewOnly(["kalshi", "polymarket"]), false);
  assert.equal(viewOnly(["polymarket"]), false);
  assert.equal(viewOnly([]), false, "no venue named: nothing to say");
  assert.equal(viewOnly(undefined), false, "Hyperliquid's own event");
});

test("view only is canBuyOn's answer: a venue not open on this deployment is as closed as a keyed one", () => {
  const cases = [
    [["polymarket"], ["limitless"]],
    [["polymarket", "kalshi"], ["polymarket"]],
    [["kalshi"], null],
    [["limitless", "kalshi"], null],
    [["Polymarket"], ["polymarket"]],
  ];
  for (const [venues, open] of cases) assert.equal(viewOnly(venues, open), !canBuyOn(venues, open), JSON.stringify([venues, open]));
  assert.equal(viewOnly(["polymarket"], ["limitless"]), true, "open here only on Limitless: nothing to buy");
});

test("venues in order: buyable first, Hyperliquid after them, keyed last — each group as AGG listed it", () => {
  assert.deepEqual(venuesInOrder(["kalshi", "polymarket", "limitless"]), ["polymarket", "limitless", "kalshi"]);
  assert.deepEqual(venuesInOrder(["hyperliquid", "kalshi", "predict"]), ["predict", "hyperliquid", "kalshi"]);
  assert.deepEqual(venuesInOrder(["kalshi"]), ["kalshi"]);
});
