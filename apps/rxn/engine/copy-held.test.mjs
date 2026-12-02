import assert from "node:assert/strict";
import test from "node:test";

import { copyHeld, copyLeft, copyPart } from "./copy-held.ts";

const OIDS = new Set([1, 2, 3]);
const fill = (orderId, side, size, time) => ({ orderId, side, size, time });

test("a copy's own coins come from its fills: its buys, less its own closes", () => {
  const fills = [fill(1, "buy", 0.0139, 10), fill(2, "buy", 0.0139, 20), fill(3, "sell", 0.0139, 30)];
  assert.equal(copyHeld(fills, { side: "long", oids: OIDS, since: 0, held: 0.0139 }), 0.0139);
});

test("the person closed half by hand, and Hyperliquid shrank the copy's resting close with no fill: its coins are what is left, never counted twice", () => {
  const fills = [fill(1, "buy", 0.0139, 10), fill(99, "sell", 0.0069, 20)];
  assert.equal(copyHeld(fills, { side: "long", oids: OIDS, since: 0, held: 0.007 }), 0.007);
});

test("the person's own buy beside the copy is not the copy's: it holds its 0.01, not the market's 0.06", () => {
  const fills = [fill(1, "buy", 0.01, 10), fill(98, "buy", 0.05, 20)];
  assert.equal(copyHeld(fills, { side: "long", oids: OIDS, since: 0, held: 0.06 }), 0.01);
});

test("never more than the market holds on its side, nothing before the copy began, a short copy signed", () => {
  assert.equal(copyHeld([fill(1, "buy", 0.02, 10)], { side: "long", oids: OIDS, since: 0, held: 0.015 }), 0.015, "the market holds less");
  assert.equal(copyHeld([fill(1, "buy", 0.02, 10)], { side: "long", oids: OIDS, since: 0, held: -0.05 }), 0, "the market holds the other way");
  assert.equal(copyHeld([fill(97, "buy", 0.5, 5), fill(1, "buy", 0.02, 10)], { side: "long", oids: OIDS, since: 8, held: 0.52 }), 0.02, "before it began");
  assert.equal(copyHeld([fill(1, "sell", 0.3, 10), fill(96, "buy", 0.1, 20)], { side: "short", oids: OIDS, since: 0, held: -0.2 }), -0.2, "a short copy, a buy by hand closing part of it");
  assert.equal(copyHeld([fill(96, "sell", 0.1, 5), fill(1, "buy", 0.02, 10)], { side: "long", oids: OIDS, since: 0, held: 0.02 }), 0.02, "a close by hand before it held anything takes nothing");
});

test("its orders found by the id they were sent with: the grid's key in every id — with no list of the venue's ids kept (a reload, another tab)", () => {
  const prefix = "0x72786e67726964a07892";
  const own = (side, size, time) => ({ orderId: 1000 + time, side, size, time, cloid: `${prefix}6d9080941401` });
  const fills = [own("buy", 0.0071, 10), { orderId: 5, side: "buy", size: 0.0072, time: 20, cloid: "0x3fabb2a550c8f7a13000bc8b520cc500" }];
  assert.equal(copyHeld(fills, { side: "long", prefix, since: 0, held: 0.0143 }), 0.0071);
  assert.equal(copyHeld(fills, { side: "long", prefix: prefix.toUpperCase().replace("0X", "0x"), since: 0, held: 0.0143 }), 0.0071, "the id's case is not the venue's word");
  assert.equal(copyHeld(fills, { side: "long", prefix: "not hex", since: 0, held: 0.0143 }), 0, "no prefix that is one: nothing is taken for the copy's");
  assert.equal(copyHeld(fills, { side: "long", since: 0, held: 0.0143 }), 0, "neither ids nor prefix: none of it is the copy's");
});

test("the copy's part of the market and what is left of it after its close — each signed, never the other way", () => {
  assert.deepEqual(copyPart(0.06, 0.01), { mine: 0.01, other: 0.05 });
  assert.deepEqual(copyPart(-0.3, -0.1), { mine: -0.1, other: -0.2 });
  assert.deepEqual(copyPart(0.3, -0.1), { mine: 0, other: 0.3 }, "the market holds the other way: none of it is the copy's");
  assert.deepEqual(copyPart(0.005, 0.01), { mine: 0.005, other: 0 }, "never more than the market holds");
  assert.equal(copyPart(0.3, null), null);
  const part = copyPart(0.06, 0.01);
  assert.deepEqual(copyLeft(0.05, part), { left: 0, other: 0.05 }, "closed: only the rest stands");
  assert.deepEqual(copyLeft(0.054, part), { left: 0.004, other: 0.05 }, "closed in part");
  assert.deepEqual(copyLeft(0.03, part), { left: 0, other: 0.03 }, "the rest shrank too: nothing of the copy's left");
  assert.deepEqual(copyLeft(-0.01, part), { left: 0, other: -0.01 }, "the other way now: not the copy's");
  assert.deepEqual(copyLeft(null, part), { left: null, other: null });
});
