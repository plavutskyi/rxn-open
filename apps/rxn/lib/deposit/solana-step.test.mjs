import { test } from "node:test";
import assert from "node:assert/strict";

import { BASE_FEE, BEHIND_SLOT, FEE_ROOM, NodeError, readRoom, RENT_EMPTY, roomOf } from "./solana-node.ts";
import { readySolanaStep, StepRefused } from "./solana-step.ts";
import { base58Decode } from "./solana-tx.ts";

/**
 * Relay's Solana step before the wallet sees it: what a wallet may send, and a step kept back — with
 * only the reason — when the wallet cannot pay or the node says it would fail. The Solana dApp Store refused RXN 1.1.0
 * with «Transaction simulation needs attention»: a wallet must never be asked to sign what is expected to fail.
 */

const PAYER = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const RELAY = "F7p3dFrjRTbtRp8FRF6qHLomXbKRBzpvBLjtQcfcgmNe";
const HASH = "9sHcv6xwn9YkB8nxTUGKDwPwNnmqVp5oAXxU8Fdkm4kL";
const TABLE = "AhhdRu5YZdjVkKR3wbJVmDsARB9a8hvuqjDeV9V3vB6V";

/** A System Program transfer of `lamports` from the payer to Relay, as Relay's step names an instruction (data in hex). */
function transfer(lamports) {
  const amount = Buffer.alloc(8);
  amount.writeBigUInt64LE(lamports);
  return { programId: "11111111111111111111111111111111", keys: [{ pubkey: PAYER, isSigner: true, isWritable: true }, { pubkey: RELAY, isSigner: false, isWritable: true }], data: `02000000${amount.toString("hex")}` };
}

/** A lookup table's account as the node gives it: a 56-byte header, then 32 bytes an address. */
const tableData = (addresses) => Buffer.concat([Buffer.alloc(56), ...addresses.map((a) => Buffer.from(base58Decode(a)))]).toString("base64");

/** A made-up node: each method's answers in turn (a function answers from the params; an Error is thrown); every ask kept. */
function node(script) {
  const asked = [];
  const call = async (method, params) => {
    asked.push({ method, params });
    const queue = script[method];
    if (!queue) throw new Error(`unexpected ${method}`);
    const next = Array.isArray(queue) ? (queue.length > 1 ? queue.shift() : queue[0]) : queue;
    const value = typeof next === "function" ? next(params) : next;
    if (value instanceof Error) throw value;
    return value;
  };
  return { call, asked };
}

const blockhash = (slot = 400_000_000) => ({ context: { slot }, value: { blockhash: HASH, lastValidBlockHeight: 380_000_000 } });
const ok = { value: { err: null, logs: [] } };

test("what a wallet may send: all but the fee for one signature, the rent-exempt minimum and room for a priority fee", async () => {
  assert.equal(roomOf(30_000_000n), 30_000_000n - BASE_FEE - RENT_EMPTY - FEE_ROOM, "0.03 SOL: 0.02810412 may go");
  assert.equal(roomOf(30_000_000n), 28_104_120n);
  assert.equal(roomOf(1_000_000n), 0n, "less than the fee and the reserve: nothing");
  assert.equal(roomOf(0n), 0n);
  assert.equal(roomOf(10_000_000n, 1_000_000n), 10_000_000n - BASE_FEE - 1_000_000n - FEE_ROOM, "the node's own rent figure");
  const { call } = node({ getBalance: { context: { slot: 1 }, value: 250_000_000 }, getMinimumBalanceForRentExemption: 890_880 });
  assert.deepEqual(await readRoom(call, PAYER), { balance: 250_000_000n, max: 250_000_000n - BASE_FEE - RENT_EMPTY - FEE_ROOM });
  const silent = node({ getBalance: { value: "lots" }, getMinimumBalanceForRentExemption: 890_880 });
  await assert.rejects(readRoom(silent.call, PAYER), NodeError, "not the answer the node documents");
});

test("a step the node says succeeds: one unsigned transaction, simulated as the wallet would see it, with the slot for the wallet's node", async () => {
  const { call, asked } = node({ getLatestBlockhash: blockhash(400_000_123), getBalance: { value: 250_000_000 }, getMinimumBalanceForRentExemption: 890_880, simulateTransaction: ok });
  const ready = await readySolanaStep(call, { payer: PAYER, instructions: [transfer(30_000_000n)], lookupTables: [], lamports: 30_000_000n });
  assert.equal(ready.minContextSlot, 400_000_123);
  const sim = asked.find((a) => a.method === "simulateTransaction");
  assert.equal(sim.params[0], ready.transaction, "the very bytes handed to the page");
  assert.deepEqual(sim.params[1], { encoding: "base64", sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed", minContextSlot: 400_000_123 });
  const bytes = Buffer.from(ready.transaction, "base64");
  assert.equal(bytes[0], 1, "one signature slot");
  assert.ok(bytes.subarray(1, 65).every((b) => b === 0), "unsigned");
  assert.ok(bytes.includes(Buffer.from(base58Decode(HASH))), "the blockhash read");
});

test("SOL beyond the wallet's room is kept from the wallet without a simulation; a token is not measured in SOL", async () => {
  const short = node({ getLatestBlockhash: blockhash(), getBalance: { value: 30_000_000 }, getMinimumBalanceForRentExemption: 890_880, simulateTransaction: ok });
  await assert.rejects(readySolanaStep(short.call, { payer: PAYER, instructions: [transfer(29_000_000n)], lookupTables: [], lamports: 29_000_000n }), (e) => e instanceof StepRefused && e.problem === "balance");
  assert.equal(short.asked.some((a) => a.method === "simulateTransaction"), false);
  // USDC from the wallet: no SOL measure, the node's simulation is the check.
  const token = node({ getLatestBlockhash: blockhash(), simulateTransaction: ok });
  await readySolanaStep(token.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [], lamports: null });
  assert.equal(token.asked.some((a) => a.method === "getBalance"), false);
});

test("the node's verdict: not enough lamports is «balance», anything else «other» — the page says why and the wallet is not asked", async () => {
  const lamports = node({ getLatestBlockhash: blockhash(), simulateTransaction: { value: { err: { InstructionError: [0, { Custom: 1 }] } } } });
  await assert.rejects(readySolanaStep(lamports.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [], lamports: null }), (e) => e instanceof StepRefused && e.problem === "balance");
  const other = node({ getLatestBlockhash: blockhash(), simulateTransaction: { value: { err: { InstructionError: [0, { Custom: 6001 }] } } } });
  await assert.rejects(readySolanaStep(other.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [], lamports: null }), (e) => e instanceof StepRefused && e.problem === "other");
  const nonsense = node({ getLatestBlockhash: blockhash(), simulateTransaction: { value: "?" } });
  await assert.rejects(readySolanaStep(nonsense.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [], lamports: null }), NodeError, "an answer not in the documented shape is not «it would succeed»");
});

test("a blockhash the node does not know yet, or a node a slot behind: the whole step once more with a fresh blockhash — then «stale»", async () => {
  const stale = node({ getLatestBlockhash: [blockhash(1), blockhash(2)], simulateTransaction: [{ value: { err: "BlockhashNotFound" } }, ok] });
  const ready = await readySolanaStep(stale.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [], lamports: null });
  assert.equal(ready.minContextSlot, 2, "the second blockhash's slot");
  assert.equal(stale.asked.filter((a) => a.method === "getLatestBlockhash").length, 2);
  const behind = node({ getLatestBlockhash: [blockhash(5), blockhash(6)], simulateTransaction: [new NodeError("refused", "Minimum context slot has not been reached", BEHIND_SLOT), ok] });
  assert.equal((await readySolanaStep(behind.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [], lamports: null })).minContextSlot, 6);
  const still = node({ getLatestBlockhash: blockhash(), simulateTransaction: { value: { err: "BlockhashNotFound" } } });
  await assert.rejects(readySolanaStep(still.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [], lamports: null }), (e) => e instanceof StepRefused && e.problem === "stale");
});

test("Relay's lookup tables are read from the chain and used: a table that is not one stops the step", async () => {
  const { call, asked } = node({ getAccountInfo: { value: { data: [tableData([RELAY]), "base64"] } }, getLatestBlockhash: blockhash(), simulateTransaction: ok });
  const ready = await readySolanaStep(call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [TABLE], lamports: null });
  assert.deepEqual(asked[0], { method: "getAccountInfo", params: [TABLE, { encoding: "base64" }] });
  const bytes = Buffer.from(ready.transaction, "base64");
  assert.ok(bytes.includes(Buffer.from(base58Decode(TABLE))), "the table named in the message");
  assert.equal(bytes.includes(Buffer.from(base58Decode(RELAY))), false, "Relay's address taken from the table, not written out");
  const notTable = node({ getAccountInfo: { value: null }, getLatestBlockhash: blockhash(), simulateTransaction: ok });
  await assert.rejects(readySolanaStep(notTable.call, { payer: PAYER, instructions: [transfer(1n)], lookupTables: [TABLE], lamports: null }), NodeError);
});

test("the page reads the wallet's room and a refused press the way the server writes them", async () => {
  const { fetchQuote, fetchRoom } = await import("./route.ts");
  const answer = (status, body) => async () => new Response(JSON.stringify(body), { status });
  assert.deepEqual(await fetchRoom(PAYER, undefined, answer(200, { limits: { balance: "1056640", max: "0" } })), { balance: 1_056_640n, max: 0n });
  assert.deepEqual(await fetchRoom(PAYER, undefined, answer(200, { limits: { balance: "250000000", max: "248104120" } })), { balance: 250_000_000n, max: 248_104_120n });
  assert.equal(await fetchRoom(PAYER, undefined, answer(200, { limits: { balance: 1, max: "0" } })), null, "not lamports as the route writes them");
  assert.equal(await fetchRoom(PAYER, undefined, answer(502, { error: "Solana did not answer. Try again." })), null);
  const ask = { source: "solana-sol", amount: "0.03", owner: "0x1111111111111111111111111111111111111111", sender: PAYER, unified: false, compile: true };
  assert.deepEqual(await fetchQuote(ask, undefined, answer(422, { error: "Your wallet does not hold enough for this, so it was not asked.", problem: "balance" })), { error: "Your wallet does not hold enough for this, so it was not asked.", problem: "balance" });
  assert.deepEqual(await fetchQuote(ask, undefined, answer(422, { error: "Relay’s quote takes something else." })), { error: "Relay’s quote takes something else." }, "no problem word: the server's own sentence");
  assert.deepEqual(await fetchQuote(ask, undefined, answer(422, { error: "x", problem: "nonsense" })), { error: "x" });
});
