import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { privateKeyToAccount } from "viem/accounts";

import { cancelAction, modifyAction, orderWire, twapOrderAction } from "./actions.ts";
import { intentAction } from "./intent.ts";
import { marketOrderAction } from "./market.ts";
import { packb } from "./msgpack.ts";
import { actionHash, agentActionProblem, recoverL1Signer, signAgentAction } from "./signing.ts";
import {
  SHARE_ROLES,
  SHARE_UNITS_PER_BPS,
  SHARE_WHOLE,
  SPLIT_MAX,
  sharesOf as sharesUnder,
  shareCeilingOf,
  signedSplitProblem,
  splitFee,
  splitProblem as splitProblemUnder,
  subBuilderList,
  subBuildersOf,
  unitsOfBps,
  unitsOfFraction,
  withSubBuilders as withSubBuildersUnder,
} from "./sub-builders.ts";

/* Every address here is made up. The tests of the list and the wire run under the widest ceiling the engine takes;
   the ceiling's own tests are below. */
const sharesOf = (order) => sharesUnder({ ceiling: 100_000, ...order });
const splitProblem = (action, list) => splitProblemUnder(action, list, 100_000);
const withSubBuilders = (action, list) => withSubBuildersUnder(action, list, 100_000);
const BUILDER = `0x${"ab".repeat(20)}`;
const ACCOUNT = `0x${"77".repeat(20)}`;
const [A, B, C, D, E, F] = ["a1", "b2", "c3", "d4", "e5", "f6"].map((pair) => `0x${pair.repeat(20)}`);
const big = (hex) => BigInt(hex);
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const frozen = (value) => {
  if (value && typeof value === "object") for (const item of Object.values(value)) frozen(item);
  return Object.freeze(value);
};

const ioc = { a: 0, b: true, p: "63240", s: "0.001", r: false, t: { limit: { tif: "Ioc" } } };
const order = (builder) => ({ type: "order", orders: [ioc], grouping: "na", ...(builder ? { builder } : {}) });

/* ------------------------------------------------------------ the list -- */

test("the list keeps Hyperliquid's limits: five addresses, whole shares from 1, 100 % together", () => {
  assert.equal(SPLIT_MAX, 5);
  assert.equal(SHARE_WHOLE, 100_000, "100 % in units of 0.001 %");

  assert.deepEqual(subBuilderList([]), { ok: true, list: [], builderUnits: 100_000 }, "nobody to share with: the whole fee is the builder's");
  assert.deepEqual(subBuilderList([{ b: A, s: 50_000 }]), { ok: true, list: [{ b: A, s: 50_000 }], builderUnits: 50_000 }, "the endpoint's own example: 50000 is half");

  const five = [A, B, C, D, E].map((b) => ({ b, s: 20_000 }));
  assert.deepEqual(subBuilderList(five), { ok: true, list: five, builderUnits: 0 }, "five addresses and exactly 100 % go");
  assert.equal(subBuilderList([...five.map((e) => ({ ...e, s: 1 })), { b: F, s: 1 }]).code, "COUNT", "a sixth address is refused, never dropped");
  assert.equal(subBuilderList([{ b: A, s: 60_000 }, { b: B, s: 40_001 }]).code, "SUM", "one unit past 100 %");
  assert.equal(subBuilderList([{ b: A, s: 100_000 }]).ok, true, "the whole fee to one address");
  assert.equal(subBuilderList([{ b: A, s: 100_001 }]).code, "SHARE");

  for (const s of [0, -1, 1.5, Number.NaN, Infinity, "50000", null, undefined, 50_000n]) assert.equal(subBuilderList([{ b: A, s }]).code, "SHARE", `a share of ${String(s)}`);
  for (const b of ["0x1", "", A.slice(2), `${A}00`, `0x${"zz".repeat(20)}`, null, 5]) assert.equal(subBuilderList([{ b, s: 1 }]).code, "ADDRESS", `an address of ${String(b)}`);

  assert.equal(subBuilderList([{ b: A, s: 1 }, { b: A.toUpperCase().replace("0X", "0x"), s: 1 }]).code, "DUPLICATE", "one address in two cases is one address");
  assert.equal(subBuilderList([{ b: BUILDER, s: 1 }], BUILDER.toUpperCase().replace("0X", "0x")).code, "BUILDER");
  assert.equal(subBuilderList([{ b: BUILDER, s: 1 }]).ok, true, "without the builder said, any address is an address");

  /* What goes on the wire is lower case, whatever came in; every refusal says why in words. */
  assert.deepEqual(subBuilderList([{ b: `0x${"A1".repeat(20)}`, s: 7 }]).list, [{ b: A, s: 7 }]);
  for (const bad of [subBuilderList([{ b: A, s: 0 }]), subBuilderList([{ b: "0x1", s: 1 }]), subBuilderList([{ b: A, s: 60_000 }, { b: B, s: 60_000 }])]) {
    assert.equal(bad.ok, false);
    assert.ok(bad.words.length > 10);
  }
});

test("a share in basis points is exact; a fraction is rounded down, never up", () => {
  assert.equal(SHARE_UNITS_PER_BPS, 10);
  assert.deepEqual([0, 1, 250, 2_500, 10_000].map(unitsOfBps), [0, 10, 2_500, 25_000, 100_000]);
  for (const bad of [0.5, -1, 10_001, Number.NaN, "10"]) assert.throws(() => unitsOfBps(bad), /whole basis points/);

  assert.equal(unitsOfFraction(0.5), 50_000);
  assert.equal(unitsOfFraction(1 / 3), 33_333, "a third: the last unit stays with the builder");
  assert.equal(unitsOfFraction(2 / 3), 66_666);
  assert.equal(unitsOfFraction(0.29), 29_000, "0.29 × 100000 is 28999.999999999996 in a float: still 29000");
  assert.equal(unitsOfFraction(0.07), 7_000);
  assert.equal(unitsOfFraction(0.999999), 99_999, "what does not fill a unit is not paid");
  assert.equal(unitsOfFraction(0.000009), 0, "under one unit is nothing");
  assert.equal(unitsOfFraction(0), 0);
  assert.equal(unitsOfFraction(1), 100_000);
  for (const bad of [-0.01, 1.01, Number.NaN, Infinity, "0.5"]) assert.throws(() => unitsOfFraction(bad), /fraction/);
  /* Rounded down means the parts of any thirds never pass the whole. */
  assert.ok(3 * unitsOfFraction(1 / 3) <= SHARE_WHOLE);
});

/* --------------------------------------------------- who takes a share -- */

const claim = (role, address, units, user = true) => ({ role, address, units, user });

test("who takes a share of this order: the roles' fixed order, whatever order the claims came in", () => {
  assert.deepEqual([...SHARE_ROLES], ["author", "agent", "partner"]);
  const claims = [claim("partner", C, 2_500), claim("author", A, 30_000), claim("agent", B, 1)];
  const answer = sharesOf({ account: ACCOUNT, builder: BUILDER, claims });
  assert.deepEqual(answer.list, [{ b: A, s: 30_000 }, { b: B, s: 1 }, { b: C, s: 2_500 }]);
  assert.deepEqual(answer.paid, [{ role: "author", address: A, units: 30_000 }, { role: "agent", address: B, units: 1 }, { role: "partner", address: C, units: 2_500 }]);
  assert.deepEqual(answer.skipped, []);
  assert.equal(answer.refused, null);
  assert.equal(answer.builderUnits, 100_000 - 32_501);
  assert.deepEqual(sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [...claims].reverse() }).list, answer.list, "the same claims, the same list");

  assert.deepEqual(sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [] }), { list: [], paid: [], skipped: [], refused: null, builderUnits: 100_000, held: null }, "no claims: the order goes as it always has");
});

test("a share has no default: a role with none set takes nothing, and the others still go", () => {
  const answer = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, null), claim("agent", B, null), claim("partner", C, 2_500)] });
  assert.deepEqual(answer.list, [{ b: C, s: 2_500 }]);
  assert.deepEqual(answer.skipped.map((s) => [s.role, s.code]), [["author", "NO_SHARE"], ["agent", "NO_SHARE"]]);
  /* Nothing set anywhere — the state of a deployment that names no share — is an order with no `s`. */
  const unset = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, null), claim("agent", B, null), claim("partner", C, null)] });
  assert.deepEqual(unset.list, []);
  assert.equal(unset.refused, null);
  assert.equal(unset.builderUnits, 100_000);
});

test("a claim that cannot ride is left out with its reason — the order is never risked on it", () => {
  const codes = (claims, over = {}) => {
    const answer = sharesOf({ account: ACCOUNT, builder: BUILDER, claims, ...over });
    return { list: answer.list, skipped: answer.skipped.map((s) => `${s.role}:${s.code}`), refused: answer.refused?.code ?? null };
  };
  /* Hyperliquid pays only an existing user: an address it does not know, or was not asked about, never rides. */
  assert.deepEqual(codes([claim("author", A, 10_000, false), claim("partner", C, 2_500)]), { list: [{ b: C, s: 2_500 }], skipped: ["author:NOT_A_USER"], refused: null });
  assert.deepEqual(codes([claim("author", A, 10_000, null), claim("partner", C, 2_500)]), { list: [{ b: C, s: 2_500 }], skipped: ["author:UNREAD"], refused: null });
  for (const user of [undefined, "true", 1]) assert.deepEqual(codes([{ role: "author", address: A, units: 10_000, user }]), { list: [], skipped: ["author:UNREAD"], refused: null }, "anything but a read «yes» is not a yes");
  /* A share of one's own fee is a discount on it: the order's own account never takes one. */
  assert.deepEqual(codes([claim("author", ACCOUNT.toUpperCase().replace("0X", "0x"), 10_000), claim("agent", B, 5)]), { list: [{ b: B, s: 5 }], skipped: ["author:OWN_ORDER"], refused: null });
  assert.deepEqual(codes([claim("partner", BUILDER, 10_000)]), { list: [], skipped: ["partner:BUILDER"], refused: null });
  assert.deepEqual(codes([claim("partner", "0x1", 10_000), claim("agent", B, 5)]), { list: [{ b: B, s: 5 }], skipped: ["partner:ADDRESS"], refused: null });
  for (const units of [0, -5, 1.5, 100_001, Number.NaN, "2500"]) assert.deepEqual(codes([claim("partner", C, units)]), { list: [], skipped: ["partner:SHARE"], refused: null }, `a share of ${String(units)}`);
  /* Every skip says why in words. */
  for (const skip of sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, null), claim("agent", B, 1, false), claim("partner", ACCOUNT, 1)] }).skipped) assert.ok(skip.words.length > 10);
});

test("one address under two roles is one entry; claims past 100 % split nothing", () => {
  const both = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("partner", A, 2_500), claim("author", `0x${"A1".repeat(20)}`, 30_000), claim("agent", B, 7)] });
  assert.deepEqual(both.list, [{ b: A, s: 32_500 }, { b: B, s: 7 }], "the author's place, both shares");
  assert.deepEqual(both.paid.map((p) => [p.role, p.units]), [["author", 30_000], ["agent", 7], ["partner", 2_500]], "the books still say which role took what");
  assert.equal(both.builderUnits, 100_000 - 32_507);

  const over = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, 60_000), claim("agent", B, 30_000), claim("partner", C, 10_001)] });
  assert.deepEqual([over.list, over.paid, over.refused?.code, over.builderUnits], [[], [], "SUM", 100_000], "nobody is cut to make the others fit");
  const exact = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, 60_000), claim("agent", B, 30_000), claim("partner", C, 10_000)] });
  assert.deepEqual([exact.list.length, exact.refused, exact.builderUnits], [3, null, 0], "exactly 100 % goes");
  const overOne = sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, 60_000), claim("partner", A, 60_000)] });
  assert.equal(overOne.refused?.code, "SUM", "two roles of one address past 100 % are the sum's refusal");
  /* A claim left out is not counted: what is left may fit. */
  assert.deepEqual(sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, 60_000, false), claim("agent", B, 30_000), claim("partner", C, 60_000)] }).list, [{ b: B, s: 30_000 }, { b: C, s: 60_000 }]);

  assert.equal(sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("partner", A, 1), claim("partner", B, 1)] }).refused?.code, "ROLE");
  assert.equal(sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("referrer", A, 1)] }).refused?.code, "ROLE");
});

/* ------------------------------------------------------------- the wire -- */

/* Written by `hyperliquid-python-sdk` 0.24.0 itself (msgpack 1.2.4): each action from the SDK's own
   `order_wires_to_order_action` with the builder in the exchange endpoint's shape, its bytes, its hash and the SDK's
   `sign_l1_action` with the SDK's test key on both networks. Read 2026-11-13. */
const SDK = JSON.parse(readFileSync(new URL("./sub-builders-vectors.json", import.meta.url), "utf8"));

test("an order with sub-builders matches the SDK byte for byte: bytes, hash and signature", async () => {
  const signer = privateKeyToAccount(SDK.key).address.toLowerCase();
  assert.deepEqual(Object.keys(SDK.vectors), ["plain", "half", "five", "whole", "bracket"]);
  for (const [name, vector] of Object.entries(SDK.vectors)) {
    /* The order as the engine has it today — no `s` — and the list beside it: the engine writes the `s`, not the test. */
    const { s, ...builder } = vector.action.builder;
    const bare = frozen({ ...vector.action, builder });
    const list = s ?? [];
    assert.equal(splitProblem(bare, list), null, `${name}: may carry the list`);
    const action = withSubBuilders(bare, list);

    assert.deepEqual(action, vector.action, `${name}: the action`);
    assert.equal(JSON.stringify(action), JSON.stringify(vector.action), `${name}: the fields' order`);
    assert.equal(hex(packb(action)), vector.packed, `${name}: msgpack`);
    assert.equal(actionHash(action, SDK.nonce), vector.hash, `${name}: hash`);
    const wide = { subBuilderCeiling: 100_000 };
    assert.equal(agentActionProblem(action, wide), null, `${name}: a trading action of the key's own shape`);
    for (const [chain, expected] of [["Mainnet", vector.mainnet], ["Testnet", vector.testnet]]) {
      const signed = await signAgentAction(SDK.key, action, SDK.nonce, chain, null, wide);
      assert.equal(big(signed.r), big(expected.r), `${name}: r on ${chain}`);
      assert.equal(big(signed.s), big(expected.s), `${name}: s on ${chain}`);
      assert.equal(signed.v, expected.v, `${name}: v on ${chain}`);
      assert.equal(await recoverL1Signer(action, SDK.nonce, signed, chain), signer);
    }
    if (vector.mainnetExpires) {
      assert.equal(actionHash(action, SDK.nonce, null, SDK.expiresAfter), vector.hashExpires, `${name}: hash with expiresAfter`);
      const expiring = await signAgentAction(SDK.key, action, SDK.nonce, "Mainnet", SDK.expiresAfter, wide);
      assert.equal(big(expiring.r), big(vector.mainnetExpires.r), `${name}: r with expiresAfter`);
      assert.equal(big(expiring.s), big(vector.mainnetExpires.s), `${name}: s with expiresAfter`);
      assert.equal(expiring.v, vector.mainnetExpires.v);
    }
  }
  /* The vectors cover the endpoint's example (half), five entries, 100 % in one, and each integer form of a share. */
  assert.deepEqual(SDK.vectors.half.action.builder.s, [{ b: A, s: 50_000 }]);
  assert.equal(SDK.vectors.five.action.builder.s.length, SPLIT_MAX);
  assert.equal(SDK.vectors.five.action.builder.s.reduce((sum, entry) => sum + entry.s, 0), SHARE_WHOLE);
  assert.deepEqual(SDK.vectors.whole.action.builder.s, [{ b: A, s: SHARE_WHOLE }]);
});

test("`s` goes after `b` and `f`, each entry `b` then `s`, lower case — and nothing else moves", () => {
  const bare = frozen({ type: "order", orders: [ioc], grouping: "na", builder: { b: BUILDER, f: 20 } });
  const action = withSubBuilders(bare, [{ s: 50_000, b: `0x${"A1".repeat(20)}` }, { b: B, s: 1 }]);
  assert.deepEqual(Object.keys(action), ["type", "orders", "grouping", "builder"]);
  assert.deepEqual(Object.keys(action.builder), ["b", "f", "s"]);
  for (const entry of action.builder.s) assert.deepEqual(Object.keys(entry), ["b", "s"]);
  assert.deepEqual(action.builder.s, [{ b: A, s: 50_000 }, { b: B, s: 1 }]);
  assert.equal(action.orders, bare.orders, "the orders are the very ones");
  assert.deepEqual(bare.builder, { b: BUILDER, f: 20 }, "the action given is not touched");
  assert.deepEqual(subBuildersOf(action), [{ b: A, s: 50_000 }, { b: B, s: 1 }]);
  assert.deepEqual(subBuildersOf(bare), []);
  assert.deepEqual(subBuildersOf(cancelAction([{ asset: 0, oid: 1 }])), []);
  /* The bytes are the bare order's up to the builder's map, which grows from two fields (0x82) to three (0x83). */
  const [before, after] = [hex(packb(bare)), hex(packb(action))];
  const at = before.indexOf("a76275696c64657282");
  assert.ok(at > 0);
  assert.equal(after.slice(0, at), before.slice(0, at));
  assert.equal(after.slice(at, at + 18), "a76275696c64657283");
  assert.ok(after.startsWith(`${before.slice(0, at)}a76275696c64657283${before.slice(at + 18)}a1739`), "b and f as they were, then «s» and its list");
});

test("only a new order whose builder takes a fee carries sub-builders", () => {
  const list = [{ b: A, s: 50_000 }];
  const wire = orderWire({ asset: 0, isBuy: true, price: "62000", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Alo" } } });
  const refusals = [
    [cancelAction([{ asset: 0, oid: 1 }]), "NOT_ORDER"],
    [modifyAction(1, wire), "NOT_ORDER"],
    [twapOrderAction({ asset: 0, isBuy: true, size: "0.01", reduceOnly: false, minutes: 30, randomize: true }), "NOT_ORDER"],
    [{ type: "updateLeverage", asset: 0, isCross: false, leverage: 3 }, "NOT_ORDER"],
    [order(null), "NO_CODE"],
    [order({ b: BUILDER, f: 0 }), "NO_FEE"],
    [order({ b: BUILDER, f: 20, s: [{ b: B, s: 1 }] }), "ALREADY"],
    [order({ b: BUILDER, f: 20, s: [] }), "ALREADY"],
  ];
  for (const [action, code] of refusals) {
    assert.equal(splitProblem(action, list)?.code, code, JSON.stringify(action));
    assert.throws(() => withSubBuilders(action, list), new RegExp(splitProblem(action, list).words.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  /* The list is held to its limits here too, and the builder is never its own sub-builder. */
  const fine = order({ b: BUILDER, f: 20 });
  assert.equal(splitProblem(fine, list), null);
  assert.equal(splitProblem(fine, [{ b: BUILDER, s: 1 }])?.code, "BUILDER");
  assert.equal(splitProblem(fine, [A, B, C, D, E, F].map((b) => ({ b, s: 1 })))?.code, "COUNT");
  assert.equal(splitProblem(fine, [{ b: A, s: 60_000 }, { b: B, s: 60_000 }])?.code, "SUM");
  assert.equal(splitProblem(fine, [{ b: A, s: 0 }])?.code, "SHARE");
  assert.equal(splitProblem(fine, [{ b: A, s: 1 }, { b: A, s: 1 }])?.code, "DUPLICATE");
  assert.throws(() => withSubBuilders(fine, [{ b: A, s: 60_000 }, { b: B, s: 60_000 }]), /at most 100000 units/);
});

/* ------------------------------------------ an order of today is the same -- */

const GOLDEN = JSON.parse(readFileSync(new URL("./parity/golden.json", import.meta.url), "utf8")).outputs;
const PARITY_NONCE = 1_791_000_000_000;
const CLOID = "0x0123456789abcdef0123456789abcd00";
const spot = (over = {}) => ({ asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "62000", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Gtc" } }, ...over });
const tp = spot({ isBuy: false, price: "63000", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "70000", tpsl: "tp" } } });
const sl = spot({ isBuy: false, price: "50400", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "56000", tpsl: "sl" } } });
const rxn = (tenthsBps) => ({ address: BUILDER, tenthsBps });
/** The parity suite's own orders, by its names: their bytes in `parity/golden.json` are the original engine's. */
const SPECS = [
  ["place market + builder 2 bps", { kind: "place", orders: [spot({ kind: { limit: { tif: "Ioc" } }, price: "63240" })], grouping: "na", builder: rxn(20) }, true],
  ["place bracket normalTpsl", { kind: "place", orders: [spot(), tp, sl], grouping: "normalTpsl", builder: rxn(20) }, true],
  ["place positionTpsl", { kind: "place", orders: [tp, sl], grouping: "positionTpsl", builder: null }, true],
  ["place HIP-3 xyz", { kind: "place", orders: [spot({ asset: 110_007, coin: "xyz:TSLA", szDecimals: 3, price: "251.37", size: "0.2" })], grouping: "na", builder: rxn(20) }, true],
  /* RXN's own two: the growth rate and post-only at 0 — not the original's bytes, held before and after instead. */
  ["place HIP-3 growth + builder 0.5 bps", { kind: "place", orders: [spot({ asset: 110_007, coin: "xyz:TSLA", szDecimals: 3, price: "256.39", size: "0.2", kind: { limit: { tif: "Ioc" } } })], grouping: "na", builder: rxn(5) }, false],
  ["place Alo + builder 0", { kind: "place", orders: [spot({ kind: { limit: { tif: "Alo" } } })], grouping: "na", builder: rxn(0) }, false],
];

test("with nobody to share with, an order is the order it always was — the same object, bytes, hash and signature", async () => {
  /* What a deployment that sets no share answers for any order: nothing. */
  const nobody = [
    [],
    sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [] }).list,
    sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, null), claim("agent", B, null), claim("partner", C, null)] }).list,
    sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("author", A, 60_000), claim("partner", C, 60_000)] }).list,
    sharesOf({ account: ACCOUNT, builder: BUILDER, claims: [claim("partner", C, 2_500, null)] }).list,
  ];
  for (const list of nobody) assert.deepEqual(list, []);

  const actions = [
    ...SPECS.map(([name, spec, original]) => [name, intentAction({ id: CLOID, spec }), original]),
    ["market order with builder", marketOrderAction({ asset: 110_000, isBuy: true, limitPrice: "63240", size: "0.001", reduceOnly: false, builder: rxn(20) }), false],
    ["market order without builder", marketOrderAction({ asset: 10_107, isBuy: true, limitPrice: "1.02", size: "10", reduceOnly: false, builder: null }), false],
    ["cancel", cancelAction([{ asset: 0, oid: 77_738_308 }]), false],
    ["the SDK's own order without s", SDK.vectors.plain.action, false],
  ];
  for (const [name, action, original] of actions) {
    const before = { json: JSON.stringify(action), packed: hex(packb(action)), hash: actionHash(action, PARITY_NONCE, null, PARITY_NONCE + 15_000) };
    const signedBefore = await signAgentAction(SDK.key, action, PARITY_NONCE);
    for (const list of nobody) {
      const out = withSubBuilders(action, list);
      assert.equal(out, action, `${name}: the very object`);
      assert.equal(JSON.stringify(out), before.json, `${name}: no field added`);
      assert.equal(hex(packb(out)), before.packed, `${name}: bytes`);
      assert.equal(actionHash(out, PARITY_NONCE, null, PARITY_NONCE + 15_000), before.hash, `${name}: hash`);
      assert.deepEqual(await signAgentAction(SDK.key, out, PARITY_NONCE), signedBefore, `${name}: signature`);
      assert.equal(JSON.stringify(out).includes('"s":['), false, `${name}: no «s»`);
    }
    /* …and those bytes are the original engine's, as the parity suite keeps them. */
    if (original) {
      assert.equal(`0x${before.packed}`, GOLDEN[`intent · ${name} · packed`], `${name}: the original's bytes`);
      assert.equal(before.hash, GOLDEN[`intent · ${name} · hash expires`], `${name}: the original's hash`);
    }
  }
  /* The SDK's own bytes for the order without `s` are what the engine packs for it. */
  assert.equal(hex(packb(withSubBuilders(SDK.vectors.plain.action, []))), SDK.vectors.plain.packed);
  assert.equal(actionHash(withSubBuilders(SDK.vectors.plain.action, []), SDK.nonce), SDK.vectors.plain.hash);
});

/* ------------------------------------------------------------- estimate -- */

test("a fee divides with every share rounded down and the rest the builder's", () => {
  assert.deepEqual(splitFee(155_901, [{ b: A, s: 30_000 }, { b: B, s: 2_500 }, { b: C, s: 1 }]), { parts: [{ b: A, micro: 46_770 }, { b: B, micro: 3_897 }, { b: C, micro: 1 }], builderMicro: 105_233 });
  assert.deepEqual(splitFee(1, [{ b: A, s: 50_000 }]), { parts: [{ b: A, micro: 0 }], builderMicro: 1 }, "half of a millionth is nothing: the builder keeps it");
  assert.deepEqual(splitFee(3, [{ b: A, s: 33_333 }, { b: B, s: 33_333 }, { b: C, s: 33_334 }]), { parts: [{ b: A, micro: 0 }, { b: B, micro: 0 }, { b: C, micro: 1 }], builderMicro: 2 });
  assert.deepEqual(splitFee(1_000_000, [{ b: A, s: 100_000 }]), { parts: [{ b: A, micro: 1_000_000 }], builderMicro: 0 });
  assert.deepEqual(splitFee(1_000_000, []), { parts: [], builderMicro: 1_000_000 });
  assert.deepEqual(splitFee(0, [{ b: A, s: 50_000 }]), { parts: [{ b: A, micro: 0 }], builderMicro: 0 });
  /* Exact on amounts a float product would lose: the parts and the rest are the fee, to the micro-dollar. */
  const large = Number.MAX_SAFE_INTEGER;
  const split = splitFee(large, [{ b: A, s: 33_333 }, { b: B, s: 66_666 }]);
  assert.equal(split.parts[0].micro + split.parts[1].micro + split.builderMicro, large);
  assert.equal(BigInt(split.parts[0].micro), (BigInt(large) * 33_333n) / 100_000n);
  for (const fee of [1, 7, 99, 12_345, 987_654_321]) {
    const s = splitFee(fee, [{ b: A, s: 12_345 }, { b: B, s: 1 }, { b: C, s: 50_000 }]);
    assert.equal(s.parts.reduce((sum, part) => sum + part.micro, 0) + s.builderMicro, fee);
    assert.ok(s.builderMicro >= 0);
  }
  assert.throws(() => splitFee(-1, []), /micro-dollars/);
  assert.throws(() => splitFee(1.5, []), /micro-dollars/);
  assert.throws(() => splitFee(1, [{ b: A, s: 60_000 }, { b: B, s: 60_000 }]), /at most 100000 units/);
});

/* ------------------------------------------------------------ ceiling -- */

test("the ceiling is the deployment's, with no default: none set, and no order names a sub-builder", () => {
  /* Whole basis points of the builder fee, always below the whole of it: RXN keeps a part of every fee. */
  assert.equal(shareCeilingOf("2500"), 25_000);
  assert.equal(shareCeilingOf(" 1 "), 10);
  assert.equal(shareCeilingOf("9999"), 99_990);
  for (const value of [undefined, null, "", "0", "10000", "12000", "25.5", "-1", "25%", "on", "1e3", 2500.5]) assert.equal(shareCeilingOf(value), null, `a ceiling of ${String(value)}`);

  const claims = [claim("author", A, 2_000), claim("partner", C, 1_000)];
  /* No ceiling — the state of every deployment that sets none — splits nothing, whatever the claims. */
  for (const ceiling of [undefined, null, Number.NaN, -1, 100_001]) {
    const answer = sharesUnder({ account: ACCOUNT, builder: BUILDER, claims, ceiling });
    assert.deepEqual([answer.list, answer.refused?.code, answer.builderUnits], [[], "CEILING", 100_000], `a ceiling of ${String(ceiling)}`);
  }
  /* Under the ceiling the claims go; past it nobody is cut to fit — nothing is split. */
  assert.deepEqual(sharesUnder({ account: ACCOUNT, builder: BUILDER, claims, ceiling: 3_000 }).list, [{ b: A, s: 2_000 }, { b: C, s: 1_000 }]);
  const over = sharesUnder({ account: ACCOUNT, builder: BUILDER, claims, ceiling: 2_999 });
  assert.deepEqual([over.list, over.paid, over.refused?.code, over.builderUnits], [[], [], "CEILING", 100_000]);
  /* Nobody to share with needs no ceiling: the order goes as it always has, with nothing refused. */
  assert.equal(sharesUnder({ account: ACCOUNT, builder: BUILDER, claims: [] }).refused, null);

  /* The wire: no list is written past the ceiling, or without one. */
  const bare = order({ b: BUILDER, f: 10 });
  assert.equal(splitProblemUnder(bare, [{ b: A, s: 1 }])?.code, "CEILING");
  assert.equal(splitProblemUnder(bare, [{ b: A, s: 3_001 }], 3_000)?.code, "CEILING");
  assert.equal(splitProblemUnder(bare, [{ b: A, s: 3_000 }], 3_000), null);
  assert.throws(() => withSubBuildersUnder(bare, [{ b: A, s: 1 }]), /no ceiling/);
  assert.equal(withSubBuildersUnder(bare, [], null), bare, "an empty list is still the very action");
});

test("the signer's question: an `s` is signed only as this module wrote it, under the ceiling", () => {
  const bare = order({ b: BUILDER, f: 10 });
  const written = withSubBuildersUnder(bare, [{ b: A, s: 2_000 }], 2_000);
  assert.equal(signedSplitProblem(written.builder, 2_000), null);
  assert.equal(signedSplitProblem(bare.builder, null), null, "a builder with no `s` is not this question");
  assert.match(signedSplitProblem(written.builder, null), /no order name sub-builders/);
  assert.match(signedSplitProblem(written.builder, 1_999), /ceiling/);
  assert.match(signedSplitProblem({ b: BUILDER, f: 10, s: [{ b: A, s: 2_000 }] }, 2_000), /only as the engine writes them/);
  assert.match(signedSplitProblem({ b: BUILDER, f: 10, s: [] }, 2_000), /only as the engine writes them/, "not even an empty one");
  assert.ok(Object.isFrozen(written.builder) && Object.isFrozen(written.builder.s) && Object.isFrozen(written.builder.s[0]));
});

test("a process outside the page reads the ceiling as the site's build does: the switch on and whole basis points, or none", async () => {
  const { deploymentCeilingOf } = await import("./sub-builders.ts");
  assert.equal(deploymentCeilingOf("on", "250"), unitsOfBps(250));
  assert.equal(deploymentCeilingOf("On ", " 9999 "), unitsOfBps(9_999));
  for (const [on, ceiling] of [[undefined, "250"], ["", "250"], ["1", "250"], ["true", "250"], ["on", undefined], ["on", "0"], ["on", "10000"], ["on", "2.5"], ["on", "-5"]]) {
    assert.equal(deploymentCeilingOf(on, ceiling), null, `${on} / ${ceiling}`);
  }
});

test("a bot's signer takes the key's options: the engine's list under its ceiling passes, none — any `s` is refused", async () => {
  const { botActionProblem } = await import("./bot-sign.ts");
  const order = { type: "order", orders: [orderWire({ asset: 0, isBuy: true, price: "100", size: "1", reduceOnly: false, kind: { limit: { tif: "Ioc" } } })], grouping: "na", builder: { b: BUILDER, f: 20 } };
  const split = withSubBuildersUnder(order, [{ b: A, s: 1_000 }], 5_000);
  assert.equal(botActionProblem(order), null, "no list: as before");
  assert.match(botActionProblem(split), /no order name sub-builders/);
  assert.equal(botActionProblem(split, { subBuilderCeiling: 5_000 }), null);
  assert.match(botActionProblem(split, { subBuilderCeiling: 500 }), /at most 500 units/);
  assert.match(botActionProblem({ ...order, builder: { b: BUILDER, f: 20, s: [{ b: A, s: 1_000 }] } }, { subBuilderCeiling: 5_000 }), /only as the engine writes them/);
});
