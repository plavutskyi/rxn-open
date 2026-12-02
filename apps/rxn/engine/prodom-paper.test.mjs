import assert from "node:assert/strict";
import test from "node:test";

import { PAPER_SPOT_START, cancel, freeCoins, freeUsd, heldAsPosition, move, onPrint, paperSpot, placeLimit, placeMarket } from "./prodom-paper.ts";

const RATES = { taker: 0.001, maker: 0.0005 };
const ASKS = [{ price: 30.01, size: 2 }, { price: 30.02, size: 5 }];
const BIDS = [{ price: 30, size: 3 }, { price: 29.99, size: 4 }];

test("a paper spot account starts with dollars and nothing else", () => {
  const s = paperSpot();
  assert.equal(s.usd, PAPER_SPOT_START);
  assert.deepEqual(s.held, {});
  assert.equal(freeUsd(s), PAPER_SPOT_START);
});

test("a buy at the market walks the asks, pays the taker's rate and keeps its average price as the entry", () => {
  const out = placeMarket(paperSpot(1_000), { coin: "@107", side: "buy", size: 3, levels: ASKS }, RATES);
  assert.equal(out.ok, true);
  const cost = 2 * 30.01 + 1 * 30.02;
  assert.ok(Math.abs(out.state.usd - (1_000 - cost * 1.001)) < 1e-9);
  const pos = heldAsPosition(out.state, "@107");
  assert.equal(pos.size, 3);
  assert.ok(Math.abs(pos.entry - cost / 3) < 1e-9, "the entry is the average price; the fee came off the dollars");
  assert.equal(placeMarket(paperSpot(1_000), { coin: "@107", side: "buy", size: 8, levels: ASKS }, RATES).reason, "THIN");
  assert.equal(placeMarket(paperSpot(50), { coin: "@107", side: "buy", size: 3, levels: ASKS }, RATES).reason, "NOT_ENOUGH");
  assert.equal(placeMarket(paperSpot(), { coin: "@107", side: "sell", size: 1, levels: BIDS }, RATES).reason, "NO_COINS", "spot cannot go short");
});

test("a limit reserves what it would spend and fills when a print reaches it, at the maker's rate", () => {
  let s = paperSpot(1_000);
  const buy = placeLimit(s, { coin: "@107", side: "buy", price: 29.5, size: 10 });
  assert.equal(buy.ok, true);
  s = buy.state;
  assert.equal(freeUsd(s), 1_000 - 295);
  assert.equal(placeLimit(s, { coin: "@107", side: "buy", price: 30, size: 30 }).reason, "NOT_ENOUGH", "the reserve counts");
  /* A buy at the market's price from a buyer does not fill it; a sale into it does; a print under it does. */
  assert.equal(onPrint(s, "@107", { price: 29.5, side: "buy" }, RATES).filled.length, 0);
  assert.equal(onPrint(s, "@108", { price: 29, side: "sell" }, RATES).filled.length, 0, "another pair's print");
  const hit = onPrint(s, "@107", { price: 29.5, side: "sell" }, RATES);
  assert.equal(hit.filled.length, 1);
  assert.ok(Math.abs(hit.state.usd - (1_000 - 295 * 1.0005)) < 1e-9);
  assert.equal(heldAsPosition(hit.state, "@107").size, 10);
  assert.equal(hit.state.orders.length, 0);
  /* A sale of what is held, reserved, filled by a print over it. */
  const sell = placeLimit(hit.state, { coin: "@107", side: "sell", price: 31, size: 4 });
  assert.equal(freeCoins(sell.state, "@107"), 6);
  assert.equal(placeLimit(sell.state, { coin: "@107", side: "sell", price: 31, size: 7 }).reason, "NO_COINS");
  const sold = onPrint(sell.state, "@107", { price: 31.01, side: "sell" }, RATES);
  assert.equal(sold.filled.length, 1);
  assert.equal(heldAsPosition(sold.state, "@107").size, 6);
  assert.ok(Math.abs(heldAsPosition(sold.state, "@107").entry - heldAsPosition(hit.state, "@107").entry) < 1e-9, "a sale keeps the entry of what is left");
});

test("cancel and move: the reserve freed, the same size at the new price under a new id", () => {
  const placed = placeLimit(paperSpot(1_000), { coin: "@107", side: "buy", price: 29, size: 5 });
  const moved = move(placed.state, placed.oid, 28.5);
  assert.equal(moved.ok, true);
  assert.equal(moved.state.orders.length, 1);
  assert.equal(moved.state.orders[0].price, 28.5);
  assert.notEqual(moved.oid, placed.oid);
  const gone = cancel(moved.state, moved.oid);
  assert.equal(gone.state.orders.length, 0);
  assert.equal(freeUsd(gone.state), 1_000);
  assert.equal(cancel(gone.state, 99).reason, "NO_ORDER");
  assert.equal(move(gone.state, 99, 1).reason, "NO_ORDER");
  assert.equal(placeLimit(paperSpot(), { coin: "@107", side: "buy", price: 0, size: 1 }).reason, "NO_PRICE");
  assert.equal(placeLimit(paperSpot(), { coin: "@107", side: "buy", price: 1, size: 0 }).reason, "NO_SIZE");
});

test("selling everything held clears the pair", () => {
  const bought = placeMarket(paperSpot(1_000), { coin: "@107", side: "buy", size: 2, levels: ASKS }, RATES);
  const sold = placeMarket(bought.state, { coin: "@107", side: "sell", size: 2, levels: BIDS }, RATES);
  assert.equal(sold.ok, true);
  assert.equal(heldAsPosition(sold.state, "@107"), null);
  assert.ok(sold.state.usd < 1_000, "a round trip pays both fees and the spread");
});

test("fills booked with their time are kept for the desk's day: what a sale realised against the average cost", () => {
  const start = paperSpot(1_000);
  /* Without a time nothing is written: an old caller's account stays as it was. */
  assert.equal(placeMarket(start, { coin: "@107", side: "buy", size: 1, levels: ASKS }, RATES).state.fills, undefined);
  const bought = placeMarket(start, { coin: "@107", side: "buy", size: 2, levels: ASKS }, RATES, 1_000);
  assert.equal(bought.state.fills.length, 1);
  assert.equal(bought.state.fills[0].realised, 0);
  assert.equal(bought.state.fills[0].oid, null);
  const rest = placeLimit(bought.state, { coin: "@107", side: "sell", price: 30.5, size: 1 });
  const filled = onPrint(rest.state, "@107", { price: 30.6, side: "buy", time: 2_000 }, RATES);
  const fill = filled.state.fills.at(-1);
  assert.equal(fill.time, 2_000);
  assert.equal(fill.oid, rest.oid);
  assert.equal(fill.side, "sell");
  /* Bought 2 at 30.01: sold 1 at 30.5 — 0.49 realised, the maker's fee apart. */
  assert.ok(Math.abs(fill.realised - 0.49) < 1e-9);
  assert.ok(Math.abs(fill.fee - 30.5 * 0.0005) < 1e-12);
});
