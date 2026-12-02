import { test } from "node:test";
import assert from "node:assert/strict";

import { GRID_STORE, gridKeptOn } from "./grid-kept.ts";

/** A device's storage as the grid's store leaves it: `{ [account]: { [coin]: grid } }`. */
const storage = (value) => ({ getItem: (key) => (key === GRID_STORE ? value : null) });

test("a phone's ticket asks the device whether it keeps a grid on the market before it brings the grid's code", () => {
  assert.equal(GRID_STORE, "rxn.grids.v1", "the key the grid's store writes (`grid-store.ts`)");
  const kept = storage(JSON.stringify({ "0xabc": { BTC: { coin: "BTC" } }, "0xdef": { ETH: { coin: "ETH" } } }));
  assert.equal(gridKeptOn("BTC", kept), true);
  assert.equal(gridKeptOn("ETH", kept), true, "any account's on this device");
  assert.equal(gridKeptOn("SOL", kept), false);
});

test("nothing kept, a broken record, no storage: no grid, and nothing thrown", () => {
  assert.equal(gridKeptOn("BTC", storage(null)), false);
  assert.equal(gridKeptOn("BTC", storage("{}")), false);
  assert.equal(gridKeptOn("BTC", storage("not json")), false);
  assert.equal(gridKeptOn("BTC", storage("null")), false);
  assert.equal(gridKeptOn("BTC", storage(JSON.stringify({ "0xabc": null }))), false);
  assert.equal(gridKeptOn("BTC", null), false);
  assert.equal(gridKeptOn("BTC", { getItem: () => { throw new Error("blocked"); } }), false);
});
