import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { intentAction } from "./intent.ts";
import { packb } from "./msgpack.ts";
import {
  parseStake,
  PRIORITY_COVER,
  PRIORITY_MIN_DELEGATED,
  PRIORITY_MIN_UNDELEGATED,
  PRIORITY_SETTLE_MS,
  PRIORITY_MAX,
  PRIORITY_PER_BP,
  PRIORITY_STEPS_BPS,
  priorityBps,
  priorityCost,
  priorityFits,
  priorityFor,
  priorityOfBps,
  prioritySoonerMs,
  unreadFees,
  sizedNotional,
  validPriority,
  wireGrouping,
} from "./priority.ts";
import { actionHash, agentActionProblem, recoverL1Signer, signAgentAction } from "./signing.ts";
import { privateKeyToAccount } from "viem/accounts";

/**
 * Hyperliquid's order priority as the engine writes, prices and refuses it — and the proof that an order
 * without one is, byte for byte, the order it was before the engine knew of priority at all.
 */

/* The Python SDK's own test key (`hyperliquid-python-sdk`, `tests/signing_test.py`): a made-up key, never an account's. */
const KEY = "0x0123456789012345678901234567890123456789012345678901234567890123";
const ID = "0x00112233445566778899aabbccddee00";
const NONCE = 1794600000000;
const EXPIRES = 1794600015000;
const BUILDER = { address: "0x00000000000000000000000000000000000000B1", tenthsBps: 20 };
const ioc = { limit: { tif: "Ioc" } };
const order = (over = {}) => ({ asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "68200", size: "0.0147", reduceOnly: false, kind: ioc, ...over });
const tp = order({ isBuy: false, price: "75020", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "70000", tpsl: "tp" } } });
const sl = order({ isBuy: false, price: "58900", reduceOnly: true, kind: { trigger: { isMarket: true, triggerPx: "65000", tpsl: "sl" } } });
const hex = (bytes) => Buffer.from(bytes).toString("hex");

/** The orders the bytes were recorded for — on the tree before this module, by the same `intentAction`, key, id, nonce and expiry. */
const BEFORE = {
  "market buy, builder": { kind: "place", orders: [order()], grouping: "na", builder: BUILDER },
  "market sell that only reduces, no builder": { kind: "place", orders: [order({ isBuy: false, price: "61000", reduceOnly: true })], grouping: "na", builder: null },
  "HIP-3 market buy, builder at 0.5 bps": { kind: "place", orders: [order({ asset: 110003, coin: "xyz:NVDA", szDecimals: 3, price: "152.4", size: "1.25" })], grouping: "na", builder: { ...BUILDER, tenthsBps: 5 } },
  "post-only limit": { kind: "place", orders: [order({ price: "67000", kind: { limit: { tif: "Alo" } } })], grouping: "na", builder: { ...BUILDER, tenthsBps: 0 } },
  "market buy with TP and SL": { kind: "place", orders: [order(), tp, sl], grouping: "normalTpsl", builder: BUILDER },
  "TP and SL on a position": { kind: "place", orders: [{ ...tp, size: "0" }], grouping: "positionTpsl", builder: BUILDER },
  "two market orders in one action": { kind: "place", orders: [order(), order({ asset: 1, coin: "ETH", szDecimals: 4, price: "1950.5", size: "0.5" })], grouping: "na", builder: BUILDER },
};
const RECORDED = JSON.parse(readFileSync(new URL("./fixtures/order-bytes-before-priority.json", import.meta.url), "utf8"));

test("an order without priority is byte for byte what it was: the same msgpack, the same hash, the same signature (recorded before priority existed)", async () => {
  assert.deepEqual(Object.keys(RECORDED).sort(), Object.keys(BEFORE).sort(), "every recorded order is checked, and none is checked without a record");
  for (const [name, spec] of Object.entries(BEFORE)) {
    const was = RECORDED[name];
    const action = intentAction({ id: ID, spec });
    assert.equal(hex(packb(action)), was.bytes, `${name}: the action's bytes`);
    assert.equal(actionHash(action, NONCE, null, EXPIRES), was.hash, `${name}: the hash the key signs`);
    const signature = await signAgentAction(KEY, action, NONCE, "Mainnet", EXPIRES);
    assert.deepEqual({ r: signature.r, s: signature.s, v: signature.v }, { r: was.r, s: was.s, v: was.v }, `${name}: the signature`);
  }
});

test("a priority of none — left out, zero, null, not a whole number, past 8 bps — changes no byte either", () => {
  const spec = BEFORE["market buy, builder"];
  const plain = hex(packb(intentAction({ id: ID, spec })));
  for (const priority of [undefined, 0, null, -1, 0.5, 10_000.5, PRIORITY_MAX + 1, 1e9, Number.NaN, Number.POSITIVE_INFINITY, "20000"]) {
    assert.equal(hex(packb(intentAction({ id: ID, spec: { ...spec, priority } }))), plain, `priority ${String(priority)}`);
  }
});

test("a priority never rides where Hyperliquid takes none: an order with TP and SL, exits on a position, a post-only, an outcome market, an empty action", () => {
  for (const name of ["market buy with TP and SL", "TP and SL on a position", "post-only limit"]) {
    const spec = BEFORE[name];
    assert.equal(hex(packb(intentAction({ id: ID, spec: { ...spec, priority: 20_000 } }))), RECORDED[name].bytes, name);
  }
  assert.equal(priorityFits([order({ coin: "#4821" })], "na"), false, "an outcome market takes no priority");
  assert.equal(priorityFits([order(), order({ coin: "#4821" })], "na"), false, "nor an action with one among its orders");
  assert.equal(priorityFits([order(), order({ kind: { limit: { tif: "Gtc" } } })], "na"), false, "every order must be immediate");
  assert.equal(priorityFits([], "na"), false);
  assert.equal(priorityFits([order()], "normalTpsl"), false);
  assert.equal(priorityFits([order(), order({ asset: 110003, coin: "xyz:NVDA" })], "na"), true, "several immediate orders, a HIP-3 market among them, fit");
  assert.equal(wireGrouping({ orders: [order()], grouping: "na" }), "na");
  assert.deepEqual(wireGrouping({ orders: [order()], grouping: "na", priority: 20_000 }), { p: 20_000 });
});

test("with a priority the action is the one Hyperliquid's own SDK hashes: `grouping` is {\"p\": N}, every other byte as before", async () => {
  /* Each hash is `action_hash(action, None, nonce, expires_after)` of hyperliquid-python-sdk 0.24.0 (msgpack 1.2.4) for the
     same action, whose `Grouping` type is `"na" | "normalTpsl" | "positionTpsl" | {"p": int}`. */
  const SDK = {
    10_000: "0x516ec33544b5675db2c43ee718b586a3d90f11a49294a69860f1c33edf848863",
    20_000: "0xd47bbee1a8a2e80b4efbe1fcf5618b8f3381cf36c9ab8855f233ae36222539dc",
    40_000: "0x1f9c4f20ccca467c6e3ab8689d85781a7959b4a89eca75092b4eb22e467e9c74",
    80_000: "0x8930cc20b90a07e8e9531df656cb733667a565cdb18047fd85d5b48a7c78c863",
  };
  const spec = BEFORE["market buy, builder"];
  const plain = RECORDED["market buy, builder"].bytes;
  /* «grouping» then the text «na» — and the same key then a map of one, «p». */
  const na = `${hex(packb("grouping"))}${hex(packb("na"))}`;
  assert.equal(plain.split(na).length, 2, "the plain action names its grouping once");
  for (const [p, hash] of Object.entries(SDK)) {
    const action = intentAction({ id: ID, spec: { ...spec, priority: Number(p) } });
    assert.deepEqual(action.grouping, { p: Number(p) });
    assert.deepEqual(Object.keys(action), ["type", "orders", "grouping", "builder"], "the fields Hyperliquid hashes, in its order");
    assert.equal(hex(packb(action)), plain.replace(na, `${hex(packb("grouping"))}${hex(packb({ p: Number(p) }))}`), `p ${p}: only the grouping differs`);
    assert.equal(actionHash(action, NONCE, null, EXPIRES), hash, `p ${p}: the SDK's hash`);
    assert.equal(agentActionProblem(action), null, "an order still, and nothing the trading key does not sign");
    const signature = await signAgentAction(KEY, action, NONCE, "Mainnet", EXPIRES);
    assert.equal(await recoverL1Signer(action, NONCE, signature, "Mainnet", EXPIRES), privateKeyToAccount(KEY).address.toLowerCase());
  }
  /* 10 000 is a `uint 16`, 80 000 a `uint 32`: the smallest form each time, as Python writes them. */
  assert.equal(hex(packb({ p: 10_000 })), "81a170cd2710");
  assert.equal(hex(packb({ p: 80_000 })), "81a170ce00013880");
});

test("the rate: one basis point is 10 000 of Hyperliquid's units, eight are the most, and nothing else is a rate", () => {
  assert.equal(PRIORITY_PER_BP, 10_000);
  assert.equal(PRIORITY_MAX, 80_000);
  assert.deepEqual(PRIORITY_STEPS_BPS.map(priorityOfBps), [10_000, 20_000, 40_000, 80_000]);
  assert.equal(priorityOfBps(0.5), 5_000);
  for (const bps of [0, -1, 8.01, 100, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(priorityOfBps(bps), 0, `bps ${bps}`);
  assert.equal(priorityBps(20_000), 2);
  assert.equal(validPriority(80_000), true);
  assert.equal(validPriority(80_001), false);
  assert.equal(validPriority(0), false);
  assert.equal(validPriority(1.5), false);
  assert.equal(validPriority("20000"), false);
});

test("the fee: the rate on what fills, in dollars and in HYPE at its spot mark — $1,000 at 2 bps is $0.20", () => {
  assert.deepEqual(priorityCost(1_000, 20_000, 40), { usd: 0.2, hype: 0.005 });
  assert.deepEqual(priorityCost(25_000, 80_000, 32.5), { usd: 20, hype: 20 / 32.5 });
  assert.deepEqual(priorityCost(1_000, 20_000, null), { usd: 0.2, hype: null }, "no price of HYPE: the dollars alone");
  assert.deepEqual(priorityCost(1_000, 20_000, 0), { usd: 0.2, hype: null });
  assert.deepEqual(priorityCost(1_000, 0, 40), { usd: 0, hype: 0 }, "no rate, no fee");
  assert.deepEqual(priorityCost(-5, 20_000, 40), { usd: 0, hype: 0 });
  assert.deepEqual(priorityCost(Number.NaN, 20_000, 40), { usd: 0, hype: 0 });
});

test("what an order may fill, from how its size is said: coins at a price, or its margin at its leverage; by risk — not known here", () => {
  assert.equal(sizedNotional({ coins: 0.5 }, 10, 68_000), 34_000);
  assert.equal(sizedNotional({ margin: 100 }, 20, null), 2_000, "the margin at its leverage needs no price");
  assert.equal(sizedNotional({ coins: 0.5 }, 10, null), null);
  assert.equal(sizedNotional({ risk: 20 }, 10, 68_000), null, "a size by risk goes with its stop, and never with a priority");
  assert.equal(sizedNotional({ coins: 0 }, 10, 68_000), null);
  assert.equal(sizedNotional({ margin: Number.NaN }, 10, 68_000), null);
});

test("what it buys: about 45 ms a basis point up to 8 — an estimate, and nothing past it", () => {
  assert.deepEqual([10_000, 20_000, 40_000, 80_000].map(prioritySoonerMs), [45, 90, 180, 360]);
  assert.equal(prioritySoonerMs(0), 0);
  assert.equal(prioritySoonerMs(90_000), 0, "past 8 bps is not a rate RXN sends");
});

test("a priority rides only when the balance read covers its fee with room to spare above the 10 HYPE kept; otherwise the order goes as it always did", () => {
  const input = { p: 20_000, notionalUsd: 1_000, hypePx: 40, undelegated: 11, delegated: 10, mode: "standard", hold: null };
  assert.deepEqual(priorityFor(input), { ok: true, p: 20_000, usd: 0.2, hype: 0.005 });
  assert.deepEqual(priorityFor({ ...input, p: 0 }), { ok: false, why: "OFF", usd: 0, hype: null });
  assert.deepEqual(priorityFor({ ...input, undelegated: null }), { ok: false, why: "UNREAD", usd: 0.2, hype: 0.005 }, "a balance not read is not a balance");
  assert.deepEqual(priorityFor({ ...input, hypePx: null }), { ok: false, why: "UNREAD", usd: 0.2, hype: null }, "nor is HYPE without a price");
  assert.deepEqual(priorityFor({ ...input, undelegated: 0 }), { ok: false, why: "STAKE", usd: 0.2, hype: 0.005 });
  assert.deepEqual(priorityFor({ ...input, notionalUsd: null }), { ok: false, why: "NO_SIZE", usd: 0, hype: 0 });
  /* The fee comes out of the HYPE not delegated: what it leaves must still be the 10 RXN asks for. */
  assert.equal(priorityFor({ ...input, undelegated: 10 }).why, "SHORT", "exactly 10 leaves nothing for the fee");
  assert.equal(priorityFor({ ...input, undelegated: 10 + 0.005 }).why, "SHORT", "the fee to the last unit is not room to spare");
  assert.equal(priorityFor({ ...input, undelegated: 10 + 0.005 * PRIORITY_COVER - 1e-9 }).why, "SHORT");
  assert.equal(priorityFor({ ...input, undelegated: 10 + 0.005 * PRIORITY_COVER + 1e-9 }).ok, true);
});

test("two orders a moment apart never count their cover from the same balance — a fee not yet read back is taken off it first", () => {
  const input = { p: 80_000, notionalUsd: 5_000, hypePx: 40, undelegated: 10.2, delegated: 10, mode: "standard", hold: null };
  /* One order of $5 000 at 8 bps: $4, 0.1 HYPE — 0.11 with its cover; 10.2 above the 10 kept leaves room for one, not two. */
  const first = priorityFor(input);
  assert.deepEqual(first, { ok: true, p: 80_000, usd: 4, hype: 0.1 });
  const spends = [{ hype: first.hype, at: 1_000 }];
  const readAt = 900;
  assert.ok(Math.abs(unreadFees(spends, readAt) - 0.11) < 1e-12, "the first fee with its cover, until a read holds it");
  assert.equal(priorityFor({ ...input, pendingHype: unreadFees(spends, readAt) }).why, "SHORT", "the second order: the same balance no longer covers it");
  /* A read that started after the fee was surely charged holds it: nothing more is taken off. */
  assert.equal(unreadFees(spends, 1_000 + PRIORITY_SETTLE_MS), 0);
  assert.ok(unreadFees(spends, 1_000 + PRIORITY_SETTLE_MS - 1) > 0, "a read a moment too soon may not hold it yet");
  assert.ok(unreadFees(spends, null) > 0, "with no read at all, every fee counts");
  assert.equal(priorityFor({ ...input, undelegated: 10.1, pendingHype: 0 }).why, "SHORT", "read again after the fee was charged, the balance says the same");
  assert.equal(priorityFor({ ...input, notionalUsd: 1_000, pendingHype: unreadFees(spends, readAt) }).ok, true, "a smaller order still fits beside the fee in flight");
  /* A fee in flight that is not a figure is never taken for none. */
  assert.equal(priorityFor({ ...input, undelegated: 1e9, pendingHype: Number.NaN }).why, "STAKE");
  assert.equal(unreadFees([{ hype: Number.NaN, at: 1 }, { hype: -1, at: 1 }], 0), 0, "a fee that is not a fee adds nothing");
});

test("the balance priority is paid from: the staking balance, delegated and not, as `delegatorSummary` answers", () => {
  /* The answer's shape as Hyperliquid's docs give it (info endpoint, «Query a user's staking summary»). */
  assert.deepEqual(parseStake({ delegated: "12060.16529862", undelegated: "0.0", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 }), { delegated: 12060.16529862, undelegated: 0 });
  assert.deepEqual(parseStake({ delegated: "0.0", undelegated: "3.25", totalPendingWithdrawal: "0.0", nPendingWithdrawals: 0 }), { delegated: 0, undelegated: 3.25 });
  for (const not of [null, [], "3.25", {}, { undelegated: null }, { undelegated: "-1" }, { undelegated: "x" }, { delegated: "5" }, { undelegated: "5" }, { delegated: "-1", undelegated: "5" }]) assert.equal(parseStake(not), null, JSON.stringify(not));
});

test("«a minimum delegatable balance of 10 HYPE» — until the exchange shows what it counts, 10 HYPE delegated and 10 not are both asked for", () => {
  assert.equal(PRIORITY_MIN_DELEGATED, 10);
  assert.equal(PRIORITY_MIN_UNDELEGATED, 10);
  const input = { p: 80_000, notionalUsd: 1_000, hypePx: 40, undelegated: 500, mode: "standard", hold: null };
  for (const delegated of [0, 0.5, 9.99999999]) assert.deepEqual(priorityFor({ ...input, delegated }), { ok: false, why: "STAKE", usd: 0.8, hype: 0.02 }, `delegated ${delegated}`);
  assert.equal(priorityFor({ ...input, delegated: 10 }).ok, true, "10 HYPE delegated, and plenty not");
  assert.equal(priorityFor({ ...input, delegated: null }).why, "UNREAD", "a stake not read is not a stake");
  assert.equal(priorityFor({ ...input, delegated: Number.NaN }).why, "UNREAD");
  /* Every balance testnet refused under, in any reading: none rides. */
  for (const [delegated, undelegated] of [[0, 0], [0, 0.000001], [0, 0.020001], [0.01, 0.010001]]) assert.equal(priorityFor({ ...input, delegated, undelegated }).why, "STAKE", `${delegated} delegated, ${undelegated} not`);
  /* A large stake with nothing beside it: if «delegatable» is what is not delegated, Hyperliquid refuses it — so none rides. */
  assert.equal(priorityFor({ ...input, delegated: 12060, undelegated: 0 }).why, "STAKE");
  assert.equal(priorityFor({ ...input, delegated: 12060, undelegated: 9.99 }).why, "STAKE");
  /* And 10 not delegated with nothing delegated: if it is what is delegated, Hyperliquid refuses that — so none rides either. */
  assert.equal(priorityFor({ ...input, delegated: 0, undelegated: 500 }).why, "STAKE");
});

test("the mempool's priority holds only for an account in Standard mode — unified, portfolio margin, any other mode and an unread one pay for nothing, so none rides", () => {
  const input = { p: 20_000, notionalUsd: 1_000, hypePx: 40, undelegated: 11, delegated: 10, hold: null };
  assert.equal(priorityFor({ ...input, mode: "standard" }).ok, true);
  for (const mode of ["unified", "portfolio", "other"]) assert.deepEqual(priorityFor({ ...input, mode }), { ok: false, why: "MODE", usd: 0.2, hype: 0.005 }, mode);
  assert.equal(priorityFor({ ...input, mode: null }).why, "UNREAD", "an unread mode is never taken for standard");
  /* The mode is said before the stake: a person on a unified account learns first what no stake would fix. */
  assert.equal(priorityFor({ ...input, mode: "unified", delegated: 0 }).why, "MODE");
});

test("the fee written for an order taken is the rate on what filled — RXN's count, Hyperliquid names no sum", async () => {
  const { filledUsd, priorityFilledCost } = await import("./priority.ts");
  const went = { p: 80_000, usd: 54.4, hype: 1.36 };
  assert.equal(filledUsd([{ kind: "filled", size: 0.1, averagePrice: 68_000 }]), 6_800);
  assert.equal(filledUsd([{ kind: "resting" }, { kind: "filled", size: 0.1, averagePrice: 68_000 }, { kind: "error" }]), 6_800, "only what filled");
  assert.equal(filledUsd([{ kind: "filled", size: 0, averagePrice: 68_000 }]), null, "a fill with no size: not known");
  assert.equal(filledUsd([{ kind: "error" }]), null);
  const part = priorityFilledCost(went, [{ kind: "filled", size: 0.1, averagePrice: 68_000 }]);
  assert.ok(Math.abs(part.usd - 5.44) < 1e-9 && Math.abs(part.hype - 0.136) < 1e-9, JSON.stringify(part));
  assert.deepEqual(priorityFilledCost(went, [{ kind: "filled", size: 0, averagePrice: 0 }]), { usd: 54.4, hype: 1.36 }, "not known: the most it could be");
});

test("the lower of the verdict shown before confirming and the one as the order leaves — never more than the person was shown", async () => {
  const { lowerVerdict } = await import("./priority.ts");
  const yes = (p, usd, hype) => ({ ok: true, p, usd, hype });
  const no = { ok: false, why: "SHORT", usd: 1, hype: 0.1 };
  assert.deepEqual(lowerVerdict(no, yes(80_000, 8, 0.2)), no, "the review said no: no");
  assert.deepEqual(lowerVerdict(yes(80_000, 8, 0.2), no), no, "no as it leaves: no");
  assert.deepEqual(lowerVerdict(yes(80_000, 8, 0.2), yes(40_000, 4, 0.1)), yes(40_000, 4, 0.1), "lowered since: the lower");
  assert.deepEqual(lowerVerdict(yes(20_000, 2, 0.05), yes(80_000, 8, 0.2)), yes(20_000, 2, 0.05), "raised since: the one shown, its fee on the order as it leaves");
});

test("a fill known only from `orderStatus` after Hyperliquid went silent — 1 BTC IOC, 0.1 filled: $5.44 written, not $54.40", async () => {
  const { filledUsd, priorityFilledCost, priorityTaken } = await import("./priority.ts");
  const { IntentEngine } = await import("./intent.ts");
  /* The engine as it runs: the order goes with 8 bps, Hyperliquid does not answer, the order is asked for by its id. */
  const OP = "0x0123456789abcdef0123456789abcd00";
  let now = 1_000_000;
  const engine = new IntentEngine({
    user: "0x00000000000000000000000000000000000000aa",
    sign: async () => ({ nonce: (now += 1), signature: { r: "0x1", s: "0x2", v: 27 } }),
    post: async () => {
      throw new Error("no answer");
    },
    info: async (body) =>
      body.type === "clearinghouseState"
        ? { time: now }
        : { status: "order", order: { order: { coin: "BTC", side: "B", limitPx: "68680", sz: "0.9", oid: 1001, timestamp: 1, origSz: "1.0", reduceOnly: false, cloid: body.oid }, status: "canceled", statusTimestamp: 2 } },
    now: () => now,
    sleep: async (ms) => void (now += ms),
  });
  engine.observeVenueTime(now, now);
  const order = { asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "68680", size: "1", reduceOnly: false, kind: { limit: { tif: "Ioc" } } };
  const intent = await engine.run({ kind: "place", orders: [order], grouping: "na", builder: null, priority: 80_000 }, {}, undefined, OP);
  assert.equal(intent.settledBy, "status");
  assert.equal(intent.legs[0].kind, "filled");
  assert.ok(Math.abs(intent.legs[0].size - 0.1) < 1e-12, "what filled, by its size");
  assert.ok(Number.isNaN(intent.legs[0].averagePrice), "`orderStatus` names no average price");
  assert.equal(priorityTaken({ state: intent.state, legs: intent.legs, priority: intent.priority }), true);
  /* The fee as it left: 8 bps of 1 BTC at $68,000 — $54.40, 1.36 HYPE at $40. */
  const went = { p: 80_000, usd: 54.4, hype: 1.36, px: 68_000 };
  assert.equal(filledUsd(intent.legs), null, "with no price, what filled is not known");
  assert.ok(Math.abs(filledUsd(intent.legs, 68_000) - 6_800) < 1e-9, "priced at the order's price as it left");
  const written = priorityFilledCost(went, intent.legs);
  assert.ok(Math.abs(written.usd - 5.44) < 1e-9 && Math.abs(written.hype - 0.136) < 1e-9, JSON.stringify(written));
  /* A price Hyperliquid named wins over the one it left at; neither known — the most it could be. */
  assert.ok(Math.abs(priorityFilledCost(went, [{ kind: "filled", size: 0.1, averagePrice: 68_500 }]).usd - 5.48) < 1e-9);
  assert.deepEqual(priorityFilledCost({ ...went, px: null }, intent.legs), { usd: 54.4, hype: 1.36 });
  assert.deepEqual(priorityFilledCost(went, [{ kind: "filled", averagePrice: Number.NaN }]), { usd: 54.4, hype: 1.36 }, "no size either: not known");
});
