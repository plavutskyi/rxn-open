import { test } from "node:test";
import assert from "node:assert/strict";

import { parseSpotOrders, spotOrderStatus, withRestingFills } from "./account.ts";

/** `historicalOrders` in the venue's shape; every id, price and time an illustration. */
const row = (coin, side, limitPx, origSz, sz, status, timestamp, statusTimestamp, orderType = "Limit") => ({ order: { coin, side, limitPx, origSz, sz, oid: timestamp, timestamp, orderType, tif: "Gtc" }, status, statusTimestamp });

test("the spot history: spot pairs' orders only, how much filled, newest first", () => {
  const rows = parseSpotOrders([
    row("@142", "B", "99000", "0.01", "0.0", "filled", 1_000, 1_500),
    row("BTC", "B", "99000", "0.01", "0.0", "filled", 2_000, 2_500),
    row("@107", "A", "41.2", "3", "1", "canceled", 3_000, 3_600, "Market"),
    row("PURR/USDC", "B", "0.16", "100", "100", "open", 4_000, 4_000),
    { order: { coin: "@142", side: "X", limitPx: "1", origSz: "1" }, status: "filled" },
  ]);
  assert.deepEqual(rows.map((r) => r.coin), ["PURR/USDC", "@107", "@142"], "the perp's order and a broken row stay out");
  assert.deepEqual(rows[1], { oid: 3_000, coin: "@107", side: "sell", type: "Market", price: 41.2, size: 3, filled: 2, status: "canceled", placedAt: 3_000, endAt: 3_600 });
  assert.equal(rows[0].endAt, null, "an open order has not ended");
  assert.equal(rows[2].filled, 0.01);
  assert.equal(parseSpotOrders({}), null);
});

test("the spot history holds each order once, by its last word — never a finished order twice, once as «Open»", () => {
  const rows = parseSpotOrders([
    /* As the venue answers: newest first, a record per state of an order. */
    row("@142", "B", "62100", "0.01", "0.0", "filled", 5_000, 5_000, "Market"),
    row("@142", "B", "62100", "0.01", "0.01", "open", 5_000, 5_000, "Market"),
    row("@107", "A", "41.2", "3", "3", "canceled", 4_000, 4_900),
    row("@107", "A", "41.2", "3", "3", "open", 4_000, 4_000),
    row("@151", "B", "3500", "0.1", "0.1", "iocCancelRejected", 3_000, 3_000, "Market"),
    row("@151", "B", "3500", "0.1", "0.1", "open", 3_000, 3_000, "Market"),
    row("@156", "A", "190", "1", "0.4", "selfTradeCanceled", 2_000, 2_300),
    row("@156", "A", "190", "1", "1", "open", 2_000, 2_000),
    row("PURR/USDC", "B", "0.16", "100", "100", "open", 1_000, 1_000),
    row("@190", "B", "2.5", "10", "10", "someNewWord", 900, 900),
  ]);
  assert.deepEqual(
    rows.map((r) => `${r.coin} ${r.status}`),
    ["@142 filled", "@107 canceled", "@151 rejected", "@156 canceled", "PURR/USDC open"],
    "one row an order; a word the page cannot say is left out",
  );
  assert.equal(rows[0].filled, 0.01);
  assert.equal(rows[3].filled, 0.6, "a part filled before the cancel");
  assert.equal(rows[4].endAt, null);
  /* The same records in the other order: the last word still wins. */
  const reversed = parseSpotOrders([row("@142", "B", "62100", "0.01", "0.01", "open", 5_000, 5_000), row("@142", "B", "62100", "0.01", "0.0", "filled", 5_000, 5_000)]);
  assert.deepEqual(reversed.map((r) => r.status), ["filled"]);
  for (const [word, status] of [["open", "open"], ["filled", "filled"], ["canceled", "canceled"], ["scheduledCancel", "canceled"], ["marginCanceled", "canceled"], ["rejected", "rejected"], ["minTradeNtlRejected", "rejected"], ["insufficientSpotBalanceRejected", "rejected"], ["triggered", null], ["", null]]) {
    assert.equal(spotOrderStatus(word), status, word);
  }
});

test("an order partly filled that still rests shows what it filled — the live order's own, or its fills summed — not the «open» record's 0 %", () => {
  /* The venue's history: the resting buy's «open» record as placed (0.01, all of it left); a sale that ended, part-filled. */
  const rows = parseSpotOrders([row("@142", "B", "99000", "0.01", "0.01", "open", 1_000, 1_000), row("@107", "A", "41.2", "3", "1", "canceled", 3_000, 3_600)]);
  const resting = rows.find((r) => r.coin === "@142");
  assert.equal(resting.filled, 0, "the record alone says nothing filled");
  /* The open orders read now: 0.004 of it left — 60 % filled. */
  const live = withRestingFills(rows, [{ oid: 1_000, originalSize: 0.01, size: 0.004 }], null);
  assert.ok(Math.abs(live.find((r) => r.oid === 1_000).filled - 0.006) < 1e-12);
  /* Not among the open orders read yet: its fills summed tell it. */
  const fills = withRestingFills(rows, [], [{ orderId: 1_000, size: 0.003 }, { orderId: 1_000, size: 0.002 }, { orderId: 3_000, size: 9 }]);
  assert.ok(Math.abs(fills.find((r) => r.oid === 1_000).filled - 0.005) < 1e-12);
  /* An order that ended keeps its own record's word — the cancel's 2 of 3 — whatever the fills read. */
  assert.equal(fills.find((r) => r.oid === 3_000).filled, 2);
  /* Never past its size; with nothing more known, the row is the same row. */
  assert.equal(withRestingFills(rows, [{ oid: 1_000, originalSize: 0.02, size: 0 }], null).find((r) => r.oid === 1_000).filled, 0.01);
  assert.equal(withRestingFills(rows, null, null)[0], rows[0]);
});
