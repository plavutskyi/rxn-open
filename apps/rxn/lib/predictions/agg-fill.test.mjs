import { test } from "node:test";
import assert from "node:assert/strict";
import { runFill } from "./agg-fill.ts";

// The fill loop with a made-up wallet and a made-up AGG: what it says, and what it never says.
const WALLET = "0x7e57000000000000000000000000000000000a11";
const AGENT = "0x7e57000000000000000000000000000000000a9e";
const ahead = () => new Date(Date.now() + 90_000).toISOString();
const EXCHANGE = "0x7e57000000000000000000000000000000000e01";
const typed = { domain: { name: "Polymarket CTF Exchange", chainId: 137, verifyingContract: EXCHANGE }, types: { Order: [{ name: "maker", type: "address" }, { name: "makerAmount", type: "uint256" }] }, primaryType: "Order", message: { maker: WALLET, taker: "0x0000000000000000000000000000000000000000", tokenId: "71321045679252212594626385532706912750332728571942532289631379312455583992563", makerAmount: "5000000", takerAmount: "10000000", side: 0 } };
const order = (stepId, over = {}) => ({ stepId, type: "eip712", venue: "polymarket", signerAddress: WALLET, payload: typed, expiresAt: ahead(), ...over });
const fee = (over = {}) => ({ stepId: "fee-1", type: "eip712", venue: "polymarket", signerAddress: WALLET, payload: { ...typed, primaryType: "Fee", message: { payer: WALLET } }, expiresAt: ahead(), purpose: "app_fee", ...over });
const POLY = { venue: "polymarket", chainId: 137, collateral: [{ address: "0x7e57000000000000000000000000000000000c01", decimals: 6 }], spenders: [EXCHANGE], orderDomains: [{ name: "Polymarket CTF Exchange", verifyingContract: EXCHANGE }], unlimitedApproval: false };
const LIMITS = { spendUsd: 5, venues: ["polymarket"], books: [POLY] };

/** A made-up AGG: its run's states one by one, the hand-backs it is given, how it answers each. */
function stand({ start = { ok: true, pending: [] }, states, hands = [], decline = () => false }) {
  const handed = [];
  let s = 0;
  let clock = 0;
  const io = {
    start: async () => start,
    hand: async (entries) => {
      handed.push(entries.map((e) => e.stepId));
      return hands.shift() ?? { kind: "ok" };
    },
    status: async () => states[Math.min(s++, states.length - 1)],
    sign: async (req) => {
      if (decline(req)) throw Object.assign(new Error("no"), { code: 4001 });
      return { signature: `0x${"ab".repeat(65)}` };
    },
    wait: async (ms) => void (clock += ms),
    now: () => clock,
    alive: () => true,
    step: () => {},
  };
  return { io, handed };
}
const state = (over) => ({ terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: [], orders: [], ...over });

test("a hand-back whose answer was lost counts as handed: a later refusal never reads as «nothing went» — the run is read to its end", async () => {
  const { io, handed } = stand({
    states: [state({ pendingSignatures: [order("poly-sign-1")] }), state({ pendingSignatures: [order("poly-sign-1")] }), state({ terminal: true, state: "filled", orders: [{ venue: "polymarket", event: "filled" }] })],
    hands: [{ kind: "lost" }, { kind: "refused", message: "already submitted" }],
  });
  const end = await runFill(io, { wallet: WALLET, agent: null, limits: LIMITS });
  assert.equal(end.kind, "filled", "never «A step ran out of time. Quote again»");
  assert.deepEqual(handed, [["poly-sign-1"], ["poly-sign-1"]], "the lost one handed again");
});

test("«no» in the middle of a batch, before anything went: none of the batch goes, and it says nothing was sent", async () => {
  const auth = { stepId: "poly-auth-1", type: "eip712", venue: "polymarket", signerAddress: WALLET, payload: { domain: { name: "ClobAuthDomain", version: "1", chainId: 137 }, types: { ClobAuth: [{ name: "address", type: "address" }] }, primaryType: "ClobAuth", message: { address: WALLET } }, expiresAt: ahead() };
  const { io, handed } = stand({ start: { ok: true, pending: [order("poly-sign-1"), auth] }, states: [state({})], decline: (r) => r.stepId === "poly-auth-1" });
  const end = await runFill(io, { wallet: WALLET, agent: null, limits: LIMITS });
  assert.equal(end.kind, "declined");
  assert.deepEqual(handed, [], "the first, signed, never handed back alone");
});

test("«no» after the order went: nothing more is asked, the run is read to its end and said as it ended", async () => {
  const { io } = stand({
    start: { ok: true, pending: [order("poly-sign-1")] },
    states: [state({ pendingSignatures: [order("step-2")] }), state({ terminal: true, state: "filled", orders: [{ venue: "polymarket", event: "filled" }] })],
    decline: (r) => r.stepId === "step-2",
  });
  assert.equal((await runFill(io, { wallet: WALLET, agent: null, limits: LIMITS })).kind, "filled");
});

test("a fee asked after the fill, declined: the trade is done — said at once, never half an hour of waiting", async () => {
  const filled = [{ venue: "polymarket", event: "filled" }];
  const { io } = stand({
    start: { ok: true, pending: [order("poly-sign-1")] },
    states: [state({ state: "confirming", orders: filled, pendingSignatures: [fee()] }), state({ state: "confirming", orders: filled, pendingSignatures: [fee()] })],
    decline: (r) => r.purpose === "app_fee",
  });
  const end = await runFill(io, { wallet: WALLET, agent: null, limits: LIMITS });
  assert.equal(end.kind, "filled");
  assert.ok(io.now() < 60_000, "ended in seconds of the run, not at the window's end");
});

test("the `agg` key signs one Hyperliquid order a leg; a step that asks for more than the trade is refused before the wallet", async () => {
  const hl = (stepId) => ({ stepId, type: "hl_l1_action", venue: "hyperliquid", signerAddress: AGENT, payload: { ...typed, domain: { chainId: 1337 } }, expiresAt: ahead() });
  const two = stand({ start: { ok: true, pending: [hl("hl-sign-1"), hl("hl-sign-2")] }, states: [state({})] });
  const end = await runFill(two.io, { wallet: WALLET, agent: AGENT, limits: { spendUsd: 5, venues: ["hyperliquid"], books: [] } });
  assert.deepEqual(end, { kind: "cannot", refusal: "agent", onChain: false });
  assert.deepEqual(two.handed, []);
  const MAX = "f".repeat(64);
  const approve = { stepId: "a1", type: "transaction", venue: "polymarket", signerAddress: WALLET, payload: { chainId: "137", to: "0x7e57000000000000000000000000000000000b0b", value: "0", data: `0x095ea7b3${"0".repeat(24)}7e57000000000000000000000000000000000bad${MAX}` }, expiresAt: ahead() };
  const asked = [];
  const greedy = stand({ start: { ok: true, pending: [approve] }, states: [state({})] });
  greedy.io.sign = async (req) => (asked.push(req.stepId), { txHash: `0x${"cd".repeat(32)}` });
  const refused = await runFill(greedy.io, { wallet: WALLET, agent: null, limits: LIMITS });
  assert.equal(refused.kind, "cannot");
  assert.equal(refused.refusal, "recipient", "a token and a spender not the venue's");
  assert.deepEqual(asked, [], "the wallet is never asked");
});

test("a run that did not start says AGG's word; one out of time with something handed is never «not sent»", async () => {
  assert.deepEqual(await runFill(stand({ start: { ok: false, message: "Quote expired" }, states: [] }).io, { wallet: WALLET, agent: null, limits: LIMITS }), { kind: "notStarted", message: "Quote expired" });
  const slow = stand({ start: { ok: true, pending: [order("poly-sign-1")] }, states: [state({})] });
  assert.equal((await runFill(slow.io, { wallet: WALLET, agent: null, limits: LIMITS })).kind, "unknown");
});

test("«Filled» only when every leg filled whole; an approval the wallet already sent, then «no», is said as such", async () => {
  const partly = stand({ start: { ok: true, pending: [order("poly-sign-1")] }, states: [state({ terminal: true, state: "filled", orders: [{ venue: "polymarket", event: "filled" }, { venue: "limitless", event: "partial_fill" }] })] });
  assert.equal((await runFill(partly.io, { wallet: WALLET, agent: null, limits: LIMITS })).kind, "partly");
  const word = (n) => BigInt(n).toString(16).padStart(64, "0");
  const approval = { stepId: "a1", type: "transaction", venue: "polymarket", signerAddress: WALLET, payload: { chainId: "137", to: POLY.collateral[0].address, value: "0", data: `0x095ea7b3${EXCHANGE.slice(2).padStart(64, "0")}${word(5_000_000)}` }, expiresAt: ahead() };
  const sent = stand({ start: { ok: true, pending: [approval, order("poly-sign-1")] }, states: [state({})], decline: (r) => r.stepId === "poly-sign-1" });
  sent.io.sign = async (req) => {
    if (req.stepId === "poly-sign-1") throw Object.assign(new Error("no"), { code: 4001 });
    return { txHash: `0x${"cd".repeat(32)}` };
  };
  const end = await runFill(sent.io, { wallet: WALLET, agent: null, limits: LIMITS });
  assert.deepEqual([end.kind, end.onChain], ["declined", true], "never «nothing was sent» over an approval on its network");
  assert.deepEqual(sent.handed, []);
});

test("an approval already on its network, then a step held back here or one the wallet cannot sign — never «nothing was sent»", async () => {
  const word = (n) => BigInt(n).toString(16).padStart(64, "0");
  const approval = { stepId: "a1", type: "transaction", venue: "polymarket", signerAddress: WALLET, payload: { chainId: "137", to: POLY.collateral[0].address, value: "0", data: `0x095ea7b3${EXCHANGE.slice(2).padStart(64, "0")}${word(5_000_000)}` }, expiresAt: ahead() };
  /* The order that follows asks a dollar a share where the quote said 40¢: held back here, the wallet never asked. */
  const dear = order("poly-sign-1", { payload: { ...typed, message: { ...typed.message, takerAmount: "4000000" } } });
  const asked = [];
  const held = stand({ start: { ok: true, pending: [approval, dear] }, states: [state({})] });
  held.io.sign = async (req) => (asked.push(req.stepId), { txHash: `0x${"cd".repeat(32)}` });
  const end = await runFill(held.io, { wallet: WALLET, agent: null, limits: { ...LIMITS, books: [{ ...POLY, priceCap: 0.42 }] } });
  assert.deepEqual(end, { kind: "cannot", refusal: "price", onChain: true }, "held back here: the guard's, never «declined» — and the approval that stands");
  assert.deepEqual(asked, ["a1"], "the wallet sent the approval and was never asked for the dear order");
  assert.deepEqual(held.handed, []);
  /* The wallet fails on the order (not a «no»): it could not sign — and the approval stands. */
  const broken = stand({ start: { ok: true, pending: [approval, order("poly-sign-1")] }, states: [state({})] });
  broken.io.sign = async (req) => {
    if (req.stepId === "poly-sign-1") throw Object.assign(new Error("unsupported"), { code: -32603 });
    return { txHash: `0x${"cd".repeat(32)}` };
  };
  assert.deepEqual(await runFill(broken.io, { wallet: WALLET, agent: null, limits: LIMITS }), { kind: "cannot", onChain: true });
  /* A network to add is still asked for: the approval stands, and the person can go on. */
  const chainless = stand({ start: { ok: true, pending: [approval, order("poly-sign-1")] }, states: [state({})] });
  chainless.io.sign = async (req) => {
    if (req.stepId === "poly-sign-1") throw Object.assign(new Error("chain"), { code: 4902 });
    return { txHash: `0x${"cd".repeat(32)}` };
  };
  assert.deepEqual(await runFill(chainless.io, { wallet: WALLET, agent: null, limits: LIMITS }), { kind: "addChain", onChain: true });
  /* Nothing sent before: «cannot», as it was. */
  const first = stand({ start: { ok: true, pending: [dear] }, states: [state({})] });
  assert.deepEqual(await runFill(first.io, { wallet: WALLET, agent: null, limits: { ...LIMITS, books: [{ ...POLY, priceCap: 0.42 }] } }), { kind: "cannot", refusal: "price", onChain: false });
});

test("one fill buys one outcome on a venue: an order naming another token is held back, and one naming none", async () => {
  const other = order("poly-sign-2", { payload: { ...typed, message: { ...typed.message, tokenId: "12345" } } });
  const asked = [];
  const two = stand({ start: { ok: true, pending: [order("poly-sign-1"), other] }, states: [state({})] });
  two.io.sign = async (req) => (asked.push(req.stepId), { signature: `0x${"ab".repeat(65)}` });
  assert.deepEqual(await runFill(two.io, { wallet: WALLET, agent: null, limits: LIMITS }), { kind: "cannot", refusal: "outcome", onChain: false });
  assert.deepEqual(asked, ["poly-sign-1"], "the second outcome's order is never shown to the wallet");
  assert.deepEqual(two.handed, [], "a batch with a refusal goes nowhere");
  const bare = stand({ start: { ok: true, pending: [order("poly-sign-1", { payload: { ...typed, message: { ...typed.message, tokenId: undefined } } })] }, states: [state({})] });
  assert.deepEqual(await runFill(bare.io, { wallet: WALLET, agent: null, limits: LIMITS }), { kind: "cannot", refusal: "outcome", onChain: false });
});


test("the orders of one fill together pay no more than the person asked to spend, nor than the deployment's most for one buy", async () => {
  const sized = (stepId, makerAmount) => order(stepId, { payload: { ...typed, message: { ...typed.message, makerAmount: String(makerAmount), takerAmount: String(makerAmount * 2) } } });
  const asked = { spendUsd: 3.98, askedUsd: 4, venues: ["polymarket"], books: [POLY] };
  /* Two orders of the same outcome, $3 each, on $4 asked: the second is held back, and with it the batch. */
  const two = stand({ start: { ok: true, pending: [sized("poly-sign-1", 3_000_000), sized("poly-sign-2", 3_000_000)] }, states: [state({})] });
  assert.deepEqual(await runFill(two.io, { wallet: WALLET, agent: null, limits: asked }), { kind: "cannot", refusal: "amount", onChain: false });
  assert.deepEqual(two.handed, [], "nothing of the batch goes");
  /* One order within what was asked, but over the deployment's most for one buy. */
  const big = stand({ start: { ok: true, pending: [sized("poly-sign-1", 9_000_000)] }, states: [state({})] });
  assert.deepEqual(await runFill(big.io, { wallet: WALLET, agent: null, limits: { ...asked, askedUsd: 10, maxUsd: 5 } }), { kind: "cannot", refusal: "amount", onChain: false });
  /* Two orders that together fit: both signed and handed back together. */
  const fits = stand({ start: { ok: true, pending: [sized("poly-sign-1", 2_000_000), sized("poly-sign-2", 2_000_000)] }, states: [state({ terminal: true, state: "filled", orders: [{ venue: "polymarket", event: "filled" }] })] });
  assert.equal((await runFill(fits.io, { wallet: WALLET, agent: null, limits: asked })).kind, "filled");
  assert.deepEqual(fits.handed, [["poly-sign-1", "poly-sign-2"]]);
});
