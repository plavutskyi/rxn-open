import { test } from "node:test";
import assert from "node:assert/strict";

import { keepFills, tapeRows, TAPE_FILLS } from "./tape.ts";

const HASH = (n) => `0x${String(n).padStart(64, "0").replace(/^0/, "a")}`;
const fill = (id, t, price, size, side = "buy", hash = null) => ({ id, coin: "BTC", t, px: String(price), price, size, side, hash });

test("the tape: the newest taker orders first, the fills of one order joined, a big one by the market's own threshold", () => {
  const fills = [fill(1, 1_000, 77_500, 0.1, "sell"), fill(2, 2_000, 77_501, 2, "buy", HASH(7)), fill(3, 2_000, 77_502, 2, "buy", HASH(7)), fill(4, 3_000, 77_499, 0.01, "sell")];
  const rows = tapeRows(fills, 250_000, 10);
  assert.deepEqual(rows.map((r) => r.id), [4, 2, 1], "newest first; 3 joined into 2");
  assert.equal(rows[1].size, 4);
  assert.equal(rows[1].big, true, "4 BTC is over $250K");
  assert.equal(rows[0].big, false);
  assert.equal(rows[0].usd, 77_499 * 0.01);
  assert.equal(tapeRows(fills, null, 10).some((r) => r.big), false, "no threshold before the day is read");
  assert.deepEqual(tapeRows(fills, 250_000, 1).map((r) => r.id), [4]);
});

test("fills are kept once each, in time, the newest ones", () => {
  const kept = keepFills([fill(1, 1_000, 1, 1), fill(2, 2_000, 1, 1)], [fill(2, 2_000, 1, 1), fill(3, 1_500, 1, 1)]);
  assert.deepEqual(kept.map((f) => f.id), [1, 3, 2]);
  const many = keepFills([], Array.from({ length: TAPE_FILLS + 50 }, (_, i) => fill(i, i, 1, 1)));
  assert.equal(many.length, TAPE_FILLS);
  assert.equal(many[0].id, 50);
});
