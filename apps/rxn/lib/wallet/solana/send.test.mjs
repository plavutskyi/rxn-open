import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { base58Encode, compileV0 } from "../../deposit/solana-tx.ts";
import { UNIT_ASSETS } from "../../deposit/unit.ts";
import { CLOSED_COUNTRIES as AI_COUNTRIES, CLOSED_REGIONS as AI_REGIONS } from "../../ai/http.ts";
import { CLOSED_COUNTRIES, CLOSED_REGIONS, closedPlace } from "../../legal/closed.ts";
import {
  BASE_FEE,
  FEE_ROOM,
  PUBLIC_NODE,
  RENT_EMPTY,
  UNIT_SOL_MIN,
  amountProblem,
  atLeast,
  build,
  check,
  failingOf,
  isSignature,
  landingOf,
  limitsOf,
  look,
  nodeOf,
  nodesOf,
  simulationOf,
  solText,
  tooLittle,
} from "./send.ts";
import { isTransfer, sendTransfer, transferInstruction, walletRefusal } from "./transfer.ts";

/**
 * SOL into the account in one signature, made safe to sign (the Solana dApp Store's rule: no prompt to sign a
 * transaction expected to fail): the limits, the node's simulation before the wallet, the landing after it, the wallet's
 * refusals in the page's words, and the places where RXN is not offered — each against a made-up node or wallet.
 */

const FROM = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const TO = "3f8kT4CfVKQ9QME1MEhbCYYkVNPiMcn9vbEuMALmAdVL";
const HASH = "725p5dvWSxBPtKFEFWgqGQFuNDosYE1PoUa92nUNs6Y5";
const SOL = 1_000_000_000n;

/** A node that answers each method from `answers` (a value, or a function of the params) and remembers every ask. */
function fakeNode(answers) {
  const asked = [];
  const fetchImpl = async (url, init) => {
    const { method, params } = JSON.parse(init.body);
    asked.push({ url, method, params });
    const a = answers[method];
    if (a === undefined) return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32601, message: "Method not found" } }), { status: 200 });
    const result = typeof a === "function" ? a(params) : a;
    if (result instanceof Response) return result;
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), { status: 200 });
  };
  return { asked, node: nodeOf(["https://node.test"], fetchImpl, { pauseMs: 0 }) };
}

const blockhashAnswer = { context: { slot: 469834201 }, value: { blockhash: HASH, lastValidBlockHeight: 447849333 } };
const balanceAnswer = (lamports) => ({ context: { slot: 469834201 }, value: Number(lamports) });

test("what may go: at least Unit's minimum, at most all but the fee and a reserve that keeps the wallet alive", () => {
  assert.equal(UNIT_SOL_MIN, BigInt(Math.round(UNIT_ASSETS.find((a) => a.asset === "sol").min * 1e9)), "Unit's own minimum for SOL");
  const l = limitsOf({ balance: SOL });
  assert.deepEqual([l.fee, l.reserve, l.min], [BASE_FEE, RENT_EMPTY + FEE_ROOM, UNIT_SOL_MIN]);
  assert.equal(l.max, SOL - BASE_FEE - RENT_EMPTY - FEE_ROOM);
  assert.equal(amountProblem(l.max, l), null, "all that may go");
  assert.equal(amountProblem(l.max + 1n, l), "balance", "one lamport more");
  assert.equal(amountProblem(UNIT_SOL_MIN - 1n, l), "minimum");
  assert.equal(amountProblem(UNIT_SOL_MIN, l), null);
  // The node's rent-exempt figure is used when it gives one.
  assert.equal(limitsOf({ balance: SOL, rent: 1_000_000n }).reserve, 1_000_000n + FEE_ROOM);
  // Too little for the minimum with the fee and the reserve: nothing may go, and the page says so first.
  const poor = limitsOf({ balance: UNIT_SOL_MIN });
  assert.equal(tooLittle(poor), true);
  assert.equal(limitsOf({ balance: 0n }).max, 0n, "an empty wallet: never a negative max");
  assert.equal(tooLittle(limitsOf({ balance: UNIT_SOL_MIN + BASE_FEE + RENT_EMPTY + FEE_ROOM })), false, "exactly enough");
});

test("the least worth sending raises the route's minimum, never lowers it — and a wallet under it may send nothing yet", () => {
  const l = limitsOf({ balance: SOL });
  const least = 170_000_000n;
  assert.equal(atLeast(l, least).min, least, "the advice stands over Unit's own minimum");
  assert.equal(amountProblem(130_000_000n, atLeast(l, least)), "minimum", "the 0.13 SOL that arrived too small is refused before the wallet");
  assert.equal(atLeast(l, 100_000_000n).min, UNIT_SOL_MIN, "under Unit's minimum the advice is not taken");
  assert.equal(atLeast(l, null), l, "no advice: the route's own limits");
  assert.equal(atLeast(null, least), null);
  assert.equal(tooLittle(atLeast(limitsOf({ balance: 150_000_000n }), least)), true, "enough for Unit, not for the advice");
});

test("SOL as a person reads it: nine decimals at most, no trailing zeros, never rounded up", () => {
  assert.equal(solText(1_500_000_000n), "1.5");
  assert.equal(solText(120_000_000n), "0.12");
  assert.equal(solText(5_000n), "0.000005");
  assert.equal(solText(0n), "0");
  assert.equal(solText(999_999_999n), "0.999999999");
  assert.equal(solText(10_000n * SOL), "10000");
});

test("the nodes: the deployment's own https node first, then Solana's public one — nothing else", () => {
  assert.deepEqual(nodesOf("mainnet", undefined), [PUBLIC_NODE.mainnet]);
  assert.deepEqual(nodesOf("mainnet", " https://rpc.example.com/?api-key=k "), ["https://rpc.example.com/?api-key=k", PUBLIC_NODE.mainnet]);
  assert.deepEqual(nodesOf("testnet", "https://devnet.example.com"), ["https://devnet.example.com", PUBLIC_NODE.testnet]);
  for (const bad of ["http://rpc.example.com", "rpc.example.com", "javascript:alert(1)", "https://", PUBLIC_NODE.mainnet]) assert.deepEqual(nodesOf("mainnet", bad), [PUBLIC_NODE.mainnet], bad);
});

test("a node that is busy is asked once more, one that does not answer is passed for the next; a refusal is an answer", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url === "https://down.test") throw new TypeError("network");
    if (url === "https://busy.test") return new Response("{}", { status: 429 });
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: 42 }), { status: 200 });
  };
  assert.equal(await nodeOf(["https://down.test", "https://busy.test", "https://ok.test"], fetchImpl, { pauseMs: 0 })("getBlockHeight", []), 42);
  assert.deepEqual(calls, ["https://down.test", "https://busy.test", "https://busy.test", "https://ok.test"]);
  const refusing = async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32602, message: "Invalid param" } }), { status: 200 });
  await assert.rejects(nodeOf(["https://a.test", "https://b.test"], refusing, { pauseMs: 0 })("getBalance", []), (e) => e.kind === "refused" && /Invalid param/.test(e.message));
  await assert.rejects(nodeOf(["https://down.test"], fetchImpl, { pauseMs: 0 })("getBalance", []), (e) => e.kind === "silent");
});

test("look: the wallet's balance and its limits, the node's rent-exempt minimum read once", async () => {
  const { node, asked } = fakeNode({ getBalance: balanceAnswer(2n * SOL), getMinimumBalanceForRentExemption: 890_880 });
  const l = await look(node, FROM);
  assert.equal(l.balance, 2n * SOL);
  assert.equal(l.max, 2n * SOL - BASE_FEE - 890_880n - FEE_ROOM);
  assert.deepEqual(asked.find((a) => a.method === "getBalance").params, [FROM, { commitment: "confirmed" }]);
  const { node: bad } = fakeNode({ getBalance: { value: "lots" }, getMinimumBalanceForRentExemption: 890_880 });
  await assert.rejects(look(bad, FROM), (e) => e.kind === "silent");
  // A whale's balance above 2^53 lamports arrives as a rounded JSON number (seen on mainnet: 9 300 003 251 652 038).
  const { node: whale } = fakeNode({ getBalance: { context: { slot: 1 }, value: 9300003251652038 }, getMinimumBalanceForRentExemption: 650_240 });
  const big = await look(whale, FROM);
  assert.ok(big.balance > 9_000_000n * SOL);
  assert.equal(big.max, 10_000n * SOL, "what may go stops at the ceiling");
  for (const odd of [-1, Number.NaN, Number.POSITIVE_INFINITY, null]) {
    const { node: n } = fakeNode({ getBalance: { value: odd }, getMinimumBalanceForRentExemption: 650_240 });
    await assert.rejects(look(n, FROM), (e) => e.kind === "silent", String(odd));
  }
});

test("build: the very bytes the wallet would see are simulated first — a transfer that would fail never reaches it", async () => {
  const lamports = 150_000_000n;
  const { node, asked } = fakeNode({
    getLatestBlockhash: blockhashAnswer,
    getBalance: balanceAnswer(SOL),
    getMinimumBalanceForRentExemption: 890_880,
    simulateTransaction: { context: { slot: 469834202 }, value: { err: null, logs: [], unitsConsumed: 150 } },
  });
  const built = await build(node, { from: FROM, to: TO, lamports });
  assert.equal(built.ok, true);
  assert.equal(built.minContextSlot, 469834201, "the slot the blockhash was read at, for the wallet");
  assert.equal(built.lastValidBlockHeight, 447849333);
  assert.equal(isTransfer(built.transaction, { from: FROM, to: TO, lamports }), true, "exactly the transfer the page checks");
  const simulated = asked.find((a) => a.method === "simulateTransaction");
  assert.equal(simulated.params[0], Buffer.from(built.transaction).toString("base64"), "the same bytes");
  assert.deepEqual(simulated.params[1], { encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed", minContextSlot: 469834201 }, "its own blockhash, not one the node swaps in, on a node that has seen its slot");
  assert.equal(asked.find((a) => a.method === "getLatestBlockhash").params[0].commitment, "confirmed");
});

test("build: an amount outside the limits is refused before anything compiles; the node's «would fail» is said in the page's words", async () => {
  const base = { getLatestBlockhash: blockhashAnswer, getBalance: balanceAnswer(SOL), getMinimumBalanceForRentExemption: 890_880 };
  const { node, asked } = fakeNode({ ...base, simulateTransaction: { value: { err: null } } });
  assert.deepEqual((await build(node, { from: FROM, to: TO, lamports: 100_000_000n })).problem, "minimum");
  assert.deepEqual((await build(node, { from: FROM, to: TO, lamports: SOL })).problem, "balance", "the whole balance: no fee left");
  assert.equal(asked.some((a) => a.method === "simulateTransaction"), false, "nothing simulated for an amount refused outright");
  for (const [err, word] of [
    ["InsufficientFundsForFee", "balance"],
    [{ InsufficientFundsForRent: { account_index: 0 } }, "balance"],
    [{ InstructionError: [0, { Custom: 1 }] }, "balance"],
    ["AccountNotFound", "balance"],
    ["BlockhashNotFound", "stale"],
    [{ InstructionError: [0, "InvalidAccountData"] }, "other"],
  ]) {
    const { node: n } = fakeNode({ ...base, simulateTransaction: { value: { err, logs: [] } } });
    const out = await build(n, { from: FROM, to: TO, lamports: 200_000_000n });
    assert.deepEqual([out.ok, out.problem], [false, word], JSON.stringify(err));
    assert.equal(out.transaction, undefined, "no transaction for the page");
  }
  const { node: odd } = fakeNode({ ...base, simulateTransaction: { value: "?" } });
  await assert.rejects(build(odd, { from: FROM, to: TO, lamports: 200_000_000n }), (e) => e.kind === "silent");
  assert.equal(failingOf(undefined), "other");
  assert.equal(simulationOf({ value: { err: null } }), null);
  assert.equal(simulationOf(null), undefined);
});

test("check: the error before the confirmation, and past the blockhash's last valid height nothing will take it", async () => {
  assert.equal(landingOf({ value: [{ err: null, confirmationStatus: "confirmed" }] }, 10, 20), "confirmed");
  assert.equal(landingOf({ value: [{ err: null, confirmationStatus: "finalized" }] }, 10, 20), "confirmed");
  assert.equal(landingOf({ value: [{ err: { InstructionError: [0, { Custom: 1 }] }, confirmationStatus: "confirmed" }] }, 10, 20), "failed", "landed and failed");
  assert.equal(landingOf({ value: [{ err: null, confirmationStatus: "processed" }] }, 10, 20), "pending");
  assert.equal(landingOf({ value: [null] }, 10, 20), "pending");
  assert.equal(landingOf({ value: [null] }, 21, 20), "expired");
  assert.equal(landingOf({ value: "x" }, 21, 20), null);
  const signature = base58Encode(new Uint8Array(64).fill(7));
  assert.equal(isSignature(signature), true);
  assert.equal(isSignature("0xabc"), false);
  const { node, asked } = fakeNode({ getSignatureStatuses: { context: { slot: 1 }, value: [{ err: null, confirmationStatus: "confirmed" }] }, getBlockHeight: 447849000 });
  assert.equal(await check(node, signature, 447849333), "confirmed");
  assert.deepEqual(asked.find((a) => a.method === "getSignatureStatuses").params, [[signature], { searchTransactionHistory: false }]);
  // Past the last valid height and gone from the recent statuses: the ledger's history is asked before «nothing was taken».
  const landedLongAgo = fakeNode({
    getSignatureStatuses: ([, opts]) => ({ context: { slot: 2 }, value: [opts.searchTransactionHistory ? { err: null, confirmationStatus: "finalized" } : null] }),
    getBlockHeight: 447849400,
  });
  assert.equal(await check(landedLongAgo.node, signature, 447849333), "confirmed", "it landed: never «expired»");
  assert.deepEqual(landedLongAgo.asked.filter((a) => a.method === "getSignatureStatuses").map((a) => a.params[1].searchTransactionHistory), [false, true]);
  const never = fakeNode({ getSignatureStatuses: { context: { slot: 2 }, value: [null] }, getBlockHeight: 447849400 });
  assert.equal(await check(never.node, signature, 447849333), "expired", "nowhere, and past its height: nothing will take it");
  const pending = fakeNode({ getSignatureStatuses: { context: { slot: 2 }, value: [null] }, getBlockHeight: 447849000 });
  assert.equal(await check(pending.node, signature, 447849333), "pending");
  assert.equal(pending.asked.filter((a) => a.method === "getSignatureStatuses").length, 1, "the history is asked only past the last valid height");
});

test("the wallet is told the blockhash's slot, and its refusals are said in the page's words", async () => {
  const sent = [];
  const wallet = {
    name: "Mobile Wallet Adapter",
    accounts: [{ address: FROM }],
    features: { "solana:signAndSendTransaction": { signAndSendTransaction: async (...inputs) => (sent.push(...inputs), [{ signature: new Uint8Array(64).fill(1) }]) } },
  };
  const tx = compileV0({ payer: FROM, instructions: [transferInstruction(FROM, TO, 150_000_000n)], lookupTables: [], recentBlockhash: HASH });
  await sendTransfer({ id: "mwa", name: wallet.name, icon: null, wallet }, FROM, "mainnet", tx, 469834201);
  assert.deepEqual(sent[0].options, { minContextSlot: 469834201 });
  assert.equal(sent[0].chain, "solana:mainnet");
  await sendTransfer({ id: "mwa", name: wallet.name, icon: null, wallet }, FROM, "mainnet", tx);
  assert.equal("options" in sent[1], false, "no slot, no options");
  // Mobile Wallet Adapter's protocol errors arrive as the cause of the package's own (wallet-standard-mobile 0.7.1).
  const wrapped = (code) => new Error("x", { cause: Object.assign(new Error("protocol"), { code }) });
  // Only what proves nothing went is said as «nothing was sent».
  assert.equal(walletRefusal(wrapped(-3)), "declined");
  assert.equal(walletRefusal(wrapped("ERROR_ASSOCIATION_CANCELLED")), "declined");
  assert.equal(walletRefusal({ code: 4001 }), "declined");
  assert.equal(walletRefusal(wrapped(-2)), "stale");
  assert.equal(walletRefusal(Object.assign(new Error("x"), { code: "SOLANA_NO_SEND" })), "noSend");
  assert.equal(walletRefusal(Object.assign(new Error("x"), { code: "SOLANA_GONE" })), "gone");
  // «Not submitted» can follow a node's timeout after the transaction went; a session closed before the answer can
  // close after the wallet sent: the page cannot tell, and says so.
  assert.equal(walletRefusal(wrapped(-4)), "unsure");
  assert.equal(walletRefusal(wrapped("ERROR_SESSION_CLOSED")), "unsure");
  assert.equal(walletRefusal(new Error("anything")), "unsure");
  assert.equal(walletRefusal(null), "unsure");
});

test("build: a node a slot behind is not «stale» — the step is made once more with a fresh blockhash first", async () => {
  const base = { getLatestBlockhash: blockhashAnswer, getBalance: balanceAnswer(SOL), getMinimumBalanceForRentExemption: 890_880 };
  let simulations = 0;
  const once = fakeNode({ ...base, simulateTransaction: () => ((simulations += 1) === 1 ? { value: { err: "BlockhashNotFound" } } : { value: { err: null } }) });
  const built = await build(once.node, { from: FROM, to: TO, lamports: 200_000_000n });
  assert.equal(built.ok, true, "the second simulation passed");
  assert.equal(once.asked.filter((a) => a.method === "getLatestBlockhash").length, 2, "a fresh blockhash for the second");
  assert.equal(once.asked.find((a) => a.method === "simulateTransaction").params[1].minContextSlot, 469834201, "the node must have seen the blockhash's slot");
  const always = fakeNode({ ...base, simulateTransaction: { value: { err: "BlockhashNotFound" } } });
  assert.equal((await build(always.node, { from: FROM, to: TO, lamports: 200_000_000n })).problem, "stale", "twice: then «stale»");
  let behind = 0;
  const lagging = fakeNode({
    ...base,
    simulateTransaction: () => {
      behind += 1;
      if (behind === 1) return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32016, message: "Minimum context slot has not been reached" } }), { status: 200 });
      return { value: { err: null } };
    },
  });
  assert.equal((await build(lagging.node, { from: FROM, to: TO, lamports: 200_000_000n })).ok, true, "behind the slot once: asked again");
});

test("the package passes the slot on as the protocol's min_context_slot (the reading this page relies on)", () => {
  const pkg = new URL("../../../node_modules/@solana-mobile/wallet-standard-mobile/lib/esm/index.browser.js", import.meta.url);
  let text;
  try {
    text = readFileSync(pkg, "utf8");
  } catch {
    return; // Packages not installed here: the typecheck and the build still read the import.
  }
  assert.match(text, /min_context_slot: minContextSlot/);
  assert.match(text, /ERROR_ASSOCIATION_CANCELLED/);
});

test("where RXN is not offered: the Assistant's list, the same; a place not known is not called closed", () => {
  assert.deepEqual([...CLOSED_COUNTRIES].sort(), [...AI_COUNTRIES].sort());
  assert.deepEqual(Object.keys(CLOSED_REGIONS), Object.keys(AI_REGIONS));
  for (const c of Object.keys(CLOSED_REGIONS)) assert.deepEqual([...CLOSED_REGIONS[c]].sort(), [...AI_REGIONS[c]].sort(), c);
  assert.equal(closedPlace("US", null), true);
  assert.equal(closedPlace("us", "CA"), true, "the edge's code in any case");
  assert.equal(closedPlace("GB", ""), true);
  assert.equal(closedPlace("UA", "43"), true, "Crimea");
  assert.equal(closedPlace("UA", "30"), false, "Kyiv");
  assert.equal(closedPlace("DE", null), false);
  assert.equal(closedPlace("", null), null);
  assert.equal(closedPlace(null, null), null);
  assert.equal(closedPlace("XYZ", null), null);
});
