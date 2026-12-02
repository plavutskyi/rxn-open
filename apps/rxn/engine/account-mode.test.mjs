import assert from "node:assert/strict";
import test from "node:test";

import * as ACCOUNT_MODE from "./account-mode.ts";
import { ACCOUNT_KINDS, ACTIONS_A_DAY, MODE_FACTS, modeChanges, otherModes, parseAccountKind, PORTFOLIO_LIQUIDATION_RATIO } from "./account-mode.ts";
import { UNIFIED_ACTIONS_A_DAY } from "./dex-money.ts";
import { parseAccountMode } from "./info.ts";

test("userAbstraction: «default» and «disabled» are standard, «unifiedAccount» unified, «portfolioMargin» portfolio margin", () => {
  assert.deepEqual(parseAccountKind("default"), { kind: "standard", name: "default" });
  assert.deepEqual(parseAccountKind("disabled"), { kind: "standard", name: "disabled" });
  assert.deepEqual(parseAccountKind("unifiedAccount"), { kind: "unified", name: "unifiedAccount" });
  assert.deepEqual(parseAccountKind("portfolioMargin"), { kind: "portfolio", name: "portfolioMargin" });
});

test("another word is kept by its own name; an empty one is standard, as its margin is read; an answer that is not a string is unread, never standard", () => {
  assert.deepEqual(parseAccountKind("dexAbstraction"), { kind: "other", name: "dexAbstraction" });
  assert.deepEqual(parseAccountKind("toString"), { kind: "other", name: "toString" }, "an object's own key is not a mode");
  assert.deepEqual(parseAccountKind(""), { kind: "standard", name: "" });
  assert.deepEqual(parseAccountKind("  "), { kind: "standard", name: "  " });
  for (const body of [null, undefined, 0, {}, []]) assert.equal(parseAccountKind(body), null, String(body));
});

test("the mode said and the margin read never part: unified and portfolio margin keep their money in spot, the rest per venue", () => {
  for (const body of ["default", "disabled", "unifiedAccount", "portfolioMargin", "dexAbstraction", "somethingNew", "", "  ", " unifiedAccount", null, 7, {}]) {
    const kind = parseAccountKind(body);
    const mode = parseAccountMode(body);
    assert.equal(kind === null, mode === null, String(body));
    if (!kind) continue;
    assert.equal(mode === "unified", kind.kind === "unified" || kind.kind === "portfolio", String(body));
    assert.equal(MODE_FACTS[kind.kind === "other" ? "standard" : kind.kind].money === "venue", mode === "standard", String(body));
  }
});

test("each mode's facts: where the money sits, what counts, how it is liquidated, the actions a day", () => {
  assert.deepEqual(MODE_FACTS.standard, { money: "venue", collateral: [], liquidation: { by: "venue" }, actionsADay: null, fallsBack: false }, "a venue's cross positions are liquidated together: never «each on its own»");
  assert.deepEqual(MODE_FACTS.unified, { money: "token", collateral: [], liquidation: null, actionsADay: UNIFIED_ACTIONS_A_DAY, fallsBack: false });
  assert.deepEqual(MODE_FACTS.portfolio, { money: "portfolio", collateral: ["HYPE", "BTC"], liquidation: { by: "account", ratio: 0.95 }, actionsADay: 50_000, fallsBack: true }, "when Hyperliquid's caps are hit it falls back: no account value is said for it");
  assert.equal(PORTFOLIO_LIQUIDATION_RATIO, 0.95);
  assert.ok(!("PORTFOLIO_CAP_USD" in ACCOUNT_MODE), "no account value of a cap: Hyperliquid's caps are on tokens' supply and borrow");
  assert.equal(ACTIONS_A_DAY, UNIFIED_ACTIONS_A_DAY, "the one figure of Hyperliquid's docs, where the money moves and where the mode is said");
  assert.deepEqual([...ACCOUNT_KINDS], ["standard", "unified", "portfolio"]);
});

test("what another mode changes, said as that mode's own facts; unsaid in the other mode is no change", () => {
  assert.deepEqual(modeChanges("standard", "unified"), ["money", "actions"], "a unified account's liquidation is unsaid: not a change");
  assert.deepEqual(modeChanges("standard", "portfolio"), ["money", "collateral", "liquidation", "actions"]);
  assert.deepEqual(modeChanges("unified", "standard"), ["money", "liquidation", "actions"]);
  assert.deepEqual(modeChanges("unified", "portfolio"), ["money", "collateral", "liquidation"], "the same limit on actions");
  assert.deepEqual(modeChanges("portfolio", "unified"), ["money", "collateral"]);
  assert.deepEqual(modeChanges("portfolio", "standard"), ["money", "collateral", "liquidation", "actions"]);
  for (const kind of ACCOUNT_KINDS) assert.deepEqual(modeChanges(kind, kind), [], kind);
  assert.deepEqual(modeChanges("other", "unified"), modeChanges("standard", "unified"), "read as standard, compared as standard");
});

test("the other modes: Hyperliquid's order, the account's own left out; an account in another word sees all three", () => {
  assert.deepEqual(otherModes("unified").map((m) => m.kind), ["standard", "portfolio"]);
  assert.deepEqual(otherModes("standard").map((m) => m.kind), ["unified", "portfolio"]);
  assert.deepEqual(otherModes("portfolio").map((m) => m.kind), ["standard", "unified"]);
  assert.deepEqual(otherModes("other").map((m) => m.kind), ["standard", "unified", "portfolio"]);
  assert.deepEqual(otherModes("other")[0].changes, [], "against standard: nothing the page can say changes");
});
