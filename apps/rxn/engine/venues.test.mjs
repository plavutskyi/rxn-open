import assert from "node:assert/strict";
import test from "node:test";

import { IntentEngine, VENUES, draftIntent } from "./intent.ts";
import { hyperliquidAdapter } from "./venues.ts";

const OP = "0x0123456789abcdef0123456789abcd00";
const order = { asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "62000", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Alo" } } };
const place = { kind: "place", orders: [order], grouping: "na", builder: null };

function engineWith(answer) {
  let now = 1_000_000;
  const posted = [];
  const engine = new IntentEngine({
    user: "0x00000000000000000000000000000000000000aa",
    sign: async () => ({ nonce: now, signature: { r: "0x1", s: "0x2", v: 27 } }),
    post: async (body) => {
      posted.push(body);
      return answer;
    },
    info: async () => [],
    now: () => now,
    sleep: async (ms) => {
      now += ms;
    },
  });
  return { engine, posted };
}

test("every intent names its venue, and RXN's is Hyperliquid", () => {
  /* intent.ts is the original's byte for byte: its list still names the second venue, which RXN has no adapter for. */
  assert.deepEqual(VENUES, ["hyperliquid", "uniswap-v4"]);
  assert.equal(draftIntent(place, 1, OP).venue, "hyperliquid");
});

test("the Hyperliquid adapter is the engine itself: place, modify, cancel and its stream", async () => {
  const { engine, posted } = engineWith({ status: "ok", response: { type: "order", data: { statuses: [{ resting: { oid: 5, cloid: OP } }] } } });
  const venue = hyperliquidAdapter(engine);
  assert.equal(venue.venue, "hyperliquid");
  assert.ok(venue.live);
  const placed = await venue.place(place, { midOf: () => 62_000 }, undefined, OP);
  assert.equal(placed.state, "confirmed");
  assert.equal(placed.venue, "hyperliquid");
  assert.equal(posted[0].action.type, "order");
  assert.deepEqual(venue.stream.open().map((o) => o.oid), [5]);
  venue.stream.orders([{ order: { coin: "BTC", side: "B", limitPx: "62000", sz: "0.0", oid: 5, timestamp: 1, origSz: "0.001", cloid: OP }, status: "canceled", statusTimestamp: 9 }]);
  assert.deepEqual(venue.stream.open(), []);
  await venue.modify({ kind: "modify", target: OP, order, keepCloid: OP }, {});
  await venue.cancel({ kind: "cancel", by: "cloid", cancels: [{ asset: 0, coin: "BTC", cloid: OP }] }, {});
  assert.deepEqual(posted.map((b) => b.action.type), ["order", "modify", "cancelByCloid"]);
});

test("venues.ts offers Hyperliquid alone: no stub of another network's venue", async () => {
  const exported = Object.keys(await import("./venues.ts"));
  assert.deepEqual(exported, ["hyperliquidAdapter"]);
});
