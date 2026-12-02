import { test } from "node:test";
import assert from "node:assert/strict";

import { sanitizeFavourites } from "./favourites.ts";

test("what a browser kept of the favourites is checked: plain coins only, each once, at most 200", () => {
  assert.deepEqual(sanitizeFavourites(["BTC", "xyz:TSLA", "BTC", "<img>", 7, null]), ["BTC", "xyz:TSLA"]);
  assert.deepEqual(sanitizeFavourites("BTC"), []);
  assert.deepEqual(sanitizeFavourites(null), []);
  assert.equal(sanitizeFavourites(Array.from({ length: 300 }, (_, i) => `C${i}`)).length, 200);
});
