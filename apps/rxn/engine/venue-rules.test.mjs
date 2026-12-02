import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { parseUserStarState, permissionedDexes } from "./dex-permit.ts";
import { hyperpMarkets } from "./hyperp.ts";
import { marketMargins } from "./margin-rule.ts";
import { orderWire } from "./actions.ts";
import { orderOpens, orderReach, venueVerdict, venueWire } from "./venue-rules.ts";

/* Hyperliquid's own answers of 13.11.2026 (`fixtures/hl-rules-2026-11-13/`). No test reaches the network. */
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/hl-rules-2026-11-13/${name}`, import.meta.url), "utf8"));
const MAIN = hyperpMarkets(fixture("meta-main.json"));
const HIP3 = fixture("meta-hip3.json");
const STAR = fixture("user-star-state.json").recorded;
const NONE = parseUserStarState(STAR[0]);
const open = (margin, over = {}) => ({ margin, reduceOnly: false, opening: true, ...over });

test("a market these rules do not name: no mark, no refusal — an order goes as it went before", () => {
  const btc = MAIN.find((m) => m.coin === "BTC");
  for (const order of [open("cross"), open("isolated"), open("cross", { reduceOnly: true, opening: false }), null, undefined]) {
    const v = venueVerdict({ coin: "BTC", rule: btc.rule, hyperp: btc.hyperp, states: NONE, order });
    assert.deepEqual([v.marks, v.refusal, v.cross, v.permit.state], [[], null, true, "own"], JSON.stringify(order));
  }
  /* The account's standing unread changes nothing for Hyperliquid's own perps, and refuses nothing on a dex. */
  assert.equal(venueVerdict({ coin: "BTC", rule: "normal", hyperp: false, states: null, order: open("cross") }).refusal, null);
  const tsla = marketMargins(HIP3.xyz).find((m) => m.coin === "xyz:TSLA");
  const unread = venueVerdict({ coin: "xyz:TSLA", rule: tsla.rule, hyperp: false, states: null, order: open("cross") });
  assert.deepEqual([unread.marks, unread.refusal, unread.permit.state], [[], null, "unread"]);
});

test("recorded, XTEN: the hyperp mark, cross refused with its sentence, isolated and a reduce go", () => {
  const xten = MAIN.find((m) => m.coin === "XTEN");
  const verdict = (order) => venueVerdict({ coin: "XTEN", rule: xten.rule, hyperp: xten.hyperp, states: NONE, order });
  const cross = verdict(open("cross"));
  assert.deepEqual(cross.marks, ["hyperp"]);
  assert.equal(cross.cross, false);
  assert.deepEqual(cross.refusal, { code: "CROSS_NOT_ALLOWED", words: "Cross margin is not available on this market: Hyperliquid takes isolated margin only here." });
  assert.equal(verdict(open("isolated")).refusal, null);
  assert.equal(verdict(open("cross", { opening: false })).refusal, null);
  assert.equal(verdict(open("cross", { reduceOnly: true })).refusal, null, "an order that carries reduce-only is never stopped here");
  assert.deepEqual(verdict(null).marks, ["hyperp"]);
});

test("recorded, HIP-3: isolated only is a mark of its own; the account's standing on the dex comes first", () => {
  const permissioned = permissionedDexes(fixture("perp-dexs-testnet.json"));
  const anth = marketMargins(HIP3.para).find((m) => m.coin === "para:ANTH");
  const isolated = venueVerdict({ coin: "para:ANTH", rule: anth.rule, hyperp: false, states: NONE, order: open("cross") });
  assert.deepEqual([isolated.marks, isolated.refusal.code, isolated.permit.state], [["isolated"], "CROSS_NOT_ALLOWED", "open"]);
  /* On a dex that keeps a list (testnet): reduce-only, removed, never approved — each its mark and its refusal. */
  const on = (coin, answer, order, rule = "normal") => venueVerdict({ coin, rule, hyperp: false, states: parseUserStarState(answer), permissioned, order });
  const reduceOnly = on("ignp:BTC", STAR[2], open("isolated"));
  assert.deepEqual([reduceOnly.marks, reduceOnly.refusal.code], [["reduceOnly"], "REDUCE_ONLY"]);
  assert.equal(on("ignp:BTC", STAR[2], open("isolated", { reduceOnly: true, opening: false })).refusal, null);
  const removed = on("nimb:BTC", STAR[4], open("isolated"));
  assert.deepEqual([removed.marks, removed.refusal.code], [["notPermitted"], "NOT_PERMITTED"]);
  const never = on("ignp:SOL", STAR[0], open("cross"), "noCross");
  assert.deepEqual(never.marks, ["isolated", "notPermitted"]);
  assert.equal(never.refusal.code, "NOT_PERMITTED", "off the list, the order is refused whatever its margin");
  const approved = on("ignp:SOL", STAR[1], open("cross"), "noCross");
  assert.deepEqual([approved.marks, approved.refusal.code], [["isolated"], "CROSS_NOT_ALLOWED"]);
  assert.equal(on("ignp:BTC", STAR[1], open("cross")).refusal, null);
});

test("recorded, HIP-3*: a close or a reduce is never refused — on a dex closed to this account it goes carrying reduce-only", () => {
  const permissioned = permissionedDexes(fixture("perp-dexs-testnet.json"));
  const on = (coin, answer, order, rule = "normal") => venueVerdict({ coin, rule, hyperp: false, states: parseUserStarState(answer), permissioned, order });
  /* The three standings that take nothing that opens: set to reduce-only, approval removed, never on the list. */
  const closed = [
    ["ignp:BTC", STAR[2], "reduceOnly", "REDUCE_ONLY"],
    ["nimb:BTC", STAR[4], "removed", "NOT_PERMITTED"],
    ["ignp:BTC", STAR[0], "notApproved", "NOT_PERMITTED"],
  ];
  for (const [coin, answer, state, code] of closed) {
    for (const margin of ["cross", "isolated"]) {
      for (const rule of ["normal", "noCross", "strictIsolated"]) {
        /* A close sent without the flag — the ticket's close, a market sell of what is held. */
        const close = on(coin, answer, { margin, reduceOnly: false, opening: false }, rule);
        assert.deepEqual([close.permit.state, close.refusal, close.send], [state, null, "reduceOnly"], `${coin} ${state} ${margin} ${rule}`);
        /* One that carries the flag goes as it is. */
        const flagged = on(coin, answer, { margin, reduceOnly: true, opening: false }, rule);
        assert.deepEqual([flagged.refusal, flagged.send], [null, "asIs"]);
        /* A caller that calls a reduce-only order «opening» is wrong: the flag keeps it from opening, so it goes. */
        assert.deepEqual([on(coin, answer, { margin, reduceOnly: true, opening: true }, rule).send], ["asIs"]);
      }
      /* Only an order that opens or adds is refused, with its sentence. */
      const opens = on(coin, answer, { margin, reduceOnly: false, opening: true });
      assert.deepEqual([opens.refusal?.code, opens.send], [code, "refuse"], `${coin} ${state} opens`);
    }
  }
  /* Approved, open, Hyperliquid's own, or unread: a close goes as it is — nothing new is added to it. */
  for (const [coin, answer] of [["ignp:BTC", STAR[1]], ["unit:BTC", STAR[0]], ["BTC", STAR[4]]]) {
    assert.equal(on(coin, answer, { margin: "cross", reduceOnly: false, opening: false }).send, "asIs", coin);
  }
  assert.equal(venueVerdict({ coin: "ignp:BTC", rule: "normal", hyperp: false, states: null, permissioned, order: { margin: "cross", reduceOnly: false, opening: false } }).send, "asIs");
  assert.equal(on("ignp:BTC", STAR[2], null).send, null, "no order asked, no way to send it");
});

test("venueWire: the order's own wire, carrying reduce-only where the verdict says so — null only for one that opens where it may not", () => {
  const wire = orderWire({ asset: 110_000, isBuy: false, price: "64000", size: "0.01", reduceOnly: false, kind: { limit: { tif: "Ioc" } }, cloid: "0x72786e77000000000000000000000001" });
  const sent = venueWire(wire, { send: "reduceOnly" });
  assert.deepEqual(sent, { ...wire, r: true });
  assert.deepEqual(Object.keys(sent), Object.keys(wire), "the wire's fields in their order: the signature is over them");
  assert.equal(venueWire(wire, { send: "asIs" }), wire);
  assert.equal(venueWire({ ...wire, r: true }, { send: "reduceOnly" }).r, true);
  assert.equal(venueWire(wire, { send: "refuse" }), null);
  assert.equal(venueWire(wire, { send: null }), wire, "no verdict on an order: it goes as before");
});

test("orderOpens: on the position held — adds and turns over open, a close no larger than it does not", () => {
  const cases = [
    [{ held: 0, isBuy: true, size: 1, reduceOnly: false }, true],
    [{ held: 0, isBuy: false, size: 1, reduceOnly: false }, true],
    [{ held: 2, isBuy: true, size: 1, reduceOnly: false }, true],
    [{ held: 2, isBuy: false, size: 2, reduceOnly: false }, false],
    [{ held: 2, isBuy: false, size: 0.5, reduceOnly: false }, false],
    [{ held: 2, isBuy: false, size: 2.5, reduceOnly: false }, true],
    [{ held: -3, isBuy: true, size: 3, reduceOnly: false }, false],
    [{ held: -3, isBuy: false, size: 1, reduceOnly: false }, true],
    [{ held: 0, isBuy: true, size: 1, reduceOnly: true }, false],
    [{ held: 2, isBuy: false, size: 5, reduceOnly: true }, false],
  ];
  for (const [order, opens] of cases) assert.equal(orderOpens(order), opens, JSON.stringify(order));
});

test("a turnover on a dex closed to this account: never refused — it goes reduce-only, and the rest is said not to open", () => {
  const permissioned = permissionedDexes(fixture("perp-dexs-testnet.json"));
  const on = (answer, order, rule = "normal") => venueVerdict({ coin: "ignp:BTC", rule, hyperp: false, states: parseUserStarState(answer), permissioned, order });
  for (const [answer, state, code] of [[STAR[2], "reduceOnly", "REDUCE_ONLY"], [STAR[4], "removed", "NOT_PERMITTED"], [STAR[0], "notApproved", "NOT_PERMITTED"]]) {
    const coin = state === "removed" ? "nimb:BTC" : "ignp:BTC";
    const v = venueVerdict({ coin, rule: "normal", hyperp: false, states: parseUserStarState(answer), permissioned, order: { margin: "isolated", reduceOnly: false, opening: true, reach: orderReach({ held: 2, isBuy: false, size: 5, reduceOnly: false }) } });
    assert.deepEqual([v.reach, v.refusal, v.send, v.rest?.code], ["flips", null, "reduceOnly", code], state);
    /* The position unread: the order goes reduce-only — a close is never refused for a read that failed. */
    const unread = venueVerdict({ coin, rule: "normal", hyperp: false, states: parseUserStarState(answer), permissioned, order: { margin: "isolated", reduceOnly: false, opening: true, reach: orderReach({ held: null, isBuy: false, size: 5, reduceOnly: false }) } });
    assert.deepEqual([unread.reach, unread.refusal, unread.send, unread.rest?.code], ["unread", null, "reduceOnly", code], state);
    /* Only what can only open is refused: the position's own side, or nothing held. */
    for (const held of [2, 0]) {
      const adds = venueVerdict({ coin, rule: "normal", hyperp: false, states: parseUserStarState(answer), permissioned, order: { margin: "isolated", reduceOnly: false, opening: true, reach: orderReach({ held, isBuy: true, size: 1, reduceOnly: false }) } });
      assert.deepEqual([adds.reach, adds.refusal?.code, adds.send], ["adds", code, "refuse"], `${state} held ${held}`);
    }
  }
  /* Approved: a turnover goes as it is. */
  assert.deepEqual([on(STAR[1], { margin: "isolated", reduceOnly: false, opening: true, reach: "flips" }).send, on(STAR[1], { margin: "isolated", reduceOnly: false, opening: true, reach: "flips" }).rest], ["asIs", null]);
});

test("the margin rule on a turnover: the part past the position is opening — on cross where only isolated is taken, the order goes reduce-only", () => {
  const xten = MAIN.find((m) => m.coin === "XTEN");
  const v = (reach, margin = "cross") => venueVerdict({ coin: "XTEN", rule: xten.rule, hyperp: xten.hyperp, states: NONE, order: { margin, reduceOnly: false, opening: reach === "adds" || reach === "flips", reach } });
  assert.deepEqual([v("flips").send, v("flips").refusal, v("flips").rest?.code], ["reduceOnly", null, "CROSS_NOT_ALLOWED"]);
  assert.deepEqual([v("reduces").send, v("reduces").rest], ["asIs", null], "a plain close on cross goes as it is: it opens nothing");
  assert.deepEqual([v("adds").send, v("adds").refusal?.code], ["refuse", "CROSS_NOT_ALLOWED"]);
  assert.deepEqual([v("flips", "isolated").send, v("flips", "isolated").rest], ["asIs", null]);
  assert.deepEqual([v("unread").send, v("unread").rest?.code], ["reduceOnly", "CROSS_NOT_ALLOWED"]);
});

test("orderReach: where an order stands on the position held — and orderOpens agrees with it", () => {
  const cases = [
    [{ held: null, isBuy: true, size: 1, reduceOnly: false }, "unread"],
    [{ held: null, isBuy: true, size: 1, reduceOnly: true }, "reduceOnly"],
    [{ held: 0, isBuy: false, size: 1, reduceOnly: false }, "adds"],
    [{ held: 2, isBuy: true, size: 1, reduceOnly: false }, "adds"],
    [{ held: 2, isBuy: false, size: 2, reduceOnly: false }, "reduces"],
    [{ held: 2, isBuy: false, size: 2.5, reduceOnly: false }, "flips"],
    [{ held: -3, isBuy: true, size: 3, reduceOnly: false }, "reduces"],
    [{ held: -3, isBuy: true, size: 4, reduceOnly: false }, "flips"],
  ];
  for (const [order, reach] of cases) {
    assert.equal(orderReach(order), reach, JSON.stringify(order));
    if (order.held !== null) assert.equal(orderOpens(order), reach === "adds" || reach === "flips");
  }
});
