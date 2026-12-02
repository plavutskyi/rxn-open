import assert from "node:assert/strict";
import test from "node:test";

import { PANEL_BUTTONS, panelPressKey, panelStep } from "./panel.ts";
import { DOM_REPEAT_MS, isRepeat } from "../../engine/dom.ts";

const LIVE = { state: "live", ageMs: 100 };
const BOOK = { bid: 100, ask: 100.1, fresh: LIVE };
const PERP = { kind: "perp", szDecimals: 2 };
const QUICK = { value: 50, unit: "usd" };
const FLAT = { orders: [], stops: [], position: null, exitRate: 0.00045, pending: [] };
const LONG = {
  ...FLAT,
  position: { size: 0.3, entry: 99, liquidation: null },
  orders: [
    { oid: 1, side: "buy", price: 99, size: 0.2 },
    { oid: 2, side: "sell", price: 102, size: 0.2 },
  ],
  stops: [
    { oid: 7, kind: "sl", side: "sell", trigger: 95, size: 0.3, reduceOnly: true },
    { oid: 8, kind: "stop", side: "buy", trigger: 104, size: 0.5, reduceOnly: false },
  ],
};
const step = (button, holding = LONG, book = BOOK) => panelStep(button, { book, quick: QUICK, market: PERP, holding });
const shape = (s) => (s.do === "cancel" ? { do: s.do, oids: s.oids } : s.do === "refuse" ? s : { do: s.do, kind: s.plan.kind, side: s.plan.side, size: s.plan.size, reduceOnly: s.plan.reduceOnly ?? false, price: String(s.plan.price) });

test("each button: the right side, size, type and reduce-only", () => {
  assert.deepEqual(shape(step("buyMarket")), { do: "place", kind: "market", side: "buy", size: "0.49", reduceOnly: false, price: "100.1" });
  assert.deepEqual(shape(step("sellMarket")), { do: "place", kind: "market", side: "sell", size: "0.5", reduceOnly: false, price: "100" });
  assert.deepEqual(shape(step("buyLimit")), { do: "place", kind: "limit", side: "buy", size: "0.5", reduceOnly: false, price: "100" });
  assert.deepEqual(shape(step("sellLimit")), { do: "place", kind: "limit", side: "sell", size: "0.49", reduceOnly: false, price: "100.1" });
  assert.deepEqual(shape(step("close")), { do: "close", kind: "market", side: "sell", size: "0.3", reduceOnly: true, price: "100" });
  assert.deepEqual(shape(step("reverse")), { do: "reverse", kind: "market", side: "sell", size: "0.6", reduceOnly: false, price: "100" });
});

test("Close and Reverse are one order each: one plan, the whole position or twice it", () => {
  const short = { ...FLAT, position: { size: -0.3, entry: 101, liquidation: null } };
  const close = step("close", short);
  const reverse = step("reverse", short);
  assert.equal(close.plan.side, "buy");
  assert.equal(close.plan.size, "0.3");
  assert.equal(reverse.plan.side, "buy");
  assert.equal(reverse.plan.size, "0.6");
  assert.equal(step("close", FLAT).reason, "NO_POSITION");
  assert.equal(step("reverse", FLAT).reason, "NO_POSITION");
});

test("cancel buttons: bids, asks, all — the stop-loss stays", () => {
  assert.deepEqual(shape(step("cancelBuy")), { do: "cancel", oids: [1, 8] });
  assert.deepEqual(shape(step("cancelSell")), { do: "cancel", oids: [2] });
  assert.deepEqual(shape(step("cancelAll")), { do: "cancel", oids: [1, 2, 8] });
  assert.deepEqual(step("cancelAll", FLAT), { do: "refuse", reason: "NOTHING" });
});

test("an old book places nothing from any order button; a close still goes", () => {
  const old = { ...BOOK, fresh: { state: "stale", ageMs: 30_000 } };
  for (const b of ["buyMarket", "sellMarket", "buyLimit", "sellLimit", "reverse"]) assert.equal(step(b, LONG, old).reason, "STALE", b);
  assert.equal(step("close", LONG, old).do, "close", "a way out is never held by an old book");
  assert.equal(PANEL_BUTTONS.length, 9);
});

test("a double press on BUY or SELL while the best price moved is one press: the key is the button, not the price", () => {
  for (const [button, moved] of [["buyLimit", { ...BOOK, bid: 100.05 }], ["sellLimit", { ...BOOK, ask: 100.15 }], ["buyMarket", { ...BOOK, ask: 100.2 }], ["sellMarket", { ...BOOK, bid: 99.9 }]]) {
    const first = step(button, FLAT, BOOK);
    const second = step(button, FLAT, moved);
    assert.notEqual(String(first.plan.price), String(second.plan.price), `${button}: the price moved between the presses`);
    const press = { key: panelPressKey(button), at: 1_000 };
    assert.equal(isRepeat(press, panelPressKey(button), 1_000 + 120), true, `${button}: the second press is the first one again`);
    assert.equal(isRepeat(null, panelPressKey(button), 1_000, new Set([panelPressKey(button)])), true, `${button}: held while the first is on its way`);
    assert.equal(isRepeat(press, panelPressKey(button), 1_000 + DOM_REPEAT_MS + 1), false, `${button}: a press after the pause is a new one`);
  }
  assert.notEqual(panelPressKey("buyLimit"), panelPressKey("sellLimit"), "the other side is another press");
  assert.notEqual(panelPressKey("buyLimit"), panelPressKey("buyMarket"), "a limit and a market order are two gestures");
});
