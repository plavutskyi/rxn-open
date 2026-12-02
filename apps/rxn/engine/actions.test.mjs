import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  batchModifyAction,
  cancelAction,
  cancelByCloidAction,
  isolatedMarginAction,
  modifyAction,
  orderWire,
  trailingStopAction,
  twapCancelAction,
  twapOrderAction,
} from "./actions.ts";
import { packb } from "./msgpack.ts";
import { agentActionProblem } from "./signing.ts";

/* The SDK's own actions (`sdk-vectors.json`, see `signing.test.mjs`): each builder must write the same bytes. */
const SDK = JSON.parse(readFileSync(new URL("./sdk-vectors.json", import.meta.url), "utf8")).vectors;
const bytes = (action) => Buffer.from(packb(action)).toString("hex");

const CLOID = "0x00000000000000000000000000000001";
const limit = orderWire({ asset: 0, isBuy: true, price: "62000.5", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Alo" } }, cloid: CLOID });
const tp = orderWire({ asset: 0, isBuy: false, price: "70000", size: "0.001", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "70000", tpsl: "tp" } } });

test("each builder writes the SDK's action byte for byte", () => {
  const built = {
    cancel: cancelAction([{ asset: 0, oid: 77738308 }], true),
    cancelByCloid: cancelByCloidAction([{ asset: 0, cloid: CLOID }]),
    modify: modifyAction(77738308, limit),
    batchModify: batchModifyAction([
      { oid: CLOID, order: limit },
      { oid: 77738309, order: tp },
    ]),
    updateIsolatedMargin: isolatedMarginAction(0, 12.5),
    trailingStop: trailingStopAction({ asset: 0, isBuy: false, size: "0.001", reduceOnly: true, retracement: { pct: "1.5" }, activationPx: "64000" }),
    trailingStopPx: trailingStopAction({ asset: 5, isBuy: true, size: "12", reduceOnly: true, retracement: { px: "0.35" }, activationPx: null }),
    twapOrder: twapOrderAction({ asset: 0, isBuy: true, size: "0.01", reduceOnly: false, minutes: 30, randomize: true }),
    twapCancel: twapCancelAction(0, 77738308),
    modifyAlways: modifyAction(CLOID, tp, true),
    batchModifyAlways: batchModifyAction([{ oid: 77738308, order: limit }], true),
    cancelByCloidFast: cancelByCloidAction([{ asset: 3, cloid: CLOID }], true),
  };
  for (const [name, action] of Object.entries(built)) {
    assert.deepEqual(action, SDK[name].action, name);
    assert.equal(bytes(action), SDK[name].packed, name);
    assert.equal(agentActionProblem(action), null, name);
  }
  assert.equal(bytes(limit), bytes(SDK.bracket.action.orders[0]));
  assert.equal(bytes(tp), bytes(SDK.bracket.action.orders[1]));
});

test("flags Hyperliquid refuses as false are left out, and carried only as true", () => {
  assert.deepEqual(Object.keys(cancelAction([{ asset: 1, oid: 2 }])), ["type", "cancels"]);
  assert.deepEqual(Object.keys(cancelByCloidAction([{ asset: 1, cloid: CLOID }], true)), ["type", "cancels", "f"]);
  assert.deepEqual(Object.keys(modifyAction(CLOID, limit, true)), ["type", "oid", "order", "a"]);
  assert.equal(modifyAction(CLOID, limit, true).a, true);
  assert.deepEqual(Object.keys(batchModifyAction([{ oid: 1, order: limit }])), ["type", "modifies"]);
});

test("what the wire never takes is refused before anything is signed", () => {
  assert.throws(() => cancelByCloidAction([{ asset: 0, cloid: "0x01" }]), /32 hex/);
  assert.throws(() => modifyAction("order-1", limit), /32 hex/);
  assert.throws(() => orderWire({ asset: 0, isBuy: true, price: "1e5", size: "1", reduceOnly: false, kind: { limit: { tif: "Gtc" } } }), /plain positive decimal/);
  assert.throws(() => orderWire({ asset: 0, isBuy: true, price: "100.10", size: "1", reduceOnly: false, kind: { limit: { tif: "Gtc" } } }), /trailing zeros/);
  assert.throws(() => orderWire({ asset: -1, isBuy: true, price: "100", size: "1", reduceOnly: false, kind: { limit: { tif: "Gtc" } } }), /index/);
  assert.throws(() => isolatedMarginAction(0, 0), /micro-dollars/);
  assert.throws(() => isolatedMarginAction(0, 0.0000004), /micro-dollars/);
  assert.equal(isolatedMarginAction(0, -2.25).ntli, -2_250_000);
  assert.throws(() => twapOrderAction({ asset: 0, isBuy: true, size: "1", reduceOnly: false, minutes: 0.5, randomize: false }), /whole minutes/);
  assert.throws(() => twapCancelAction(0, -1), /its id/);
  assert.throws(() => trailingStopAction({ asset: 0, isBuy: true, size: "1", reduceOnly: true, retracement: { pct: "-1%" }, activationPx: null }), /retracement/i);
  assert.equal(trailingStopAction({ asset: 0, isBuy: true, size: "1", reduceOnly: true, retracement: { pct: "2.5%" }, activationPx: null }).retracement.pct, "2.5%");
  /* An upper-case id is the same id, written as the venue keeps it. */
  assert.equal(cancelByCloidAction([{ asset: 0, cloid: "0x0000000000000000000000000000000A" }]).cancels[0].cloid, "0x0000000000000000000000000000000a");
});
