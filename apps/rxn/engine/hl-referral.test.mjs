import assert from "node:assert/strict";
import test from "node:test";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { BOT_ACTIONS, COPY_ACTIONS, NEVER, agentReferrerProblem } from "./allow.ts";
import { HL_REFERRAL_TERMS, SET_REFERRER_SIGNING, asksFor, referralCodeOf, referredByOf, setReferrerAction, tradedOf } from "./hl-referral.ts";
import { setReferrerBody, setReferrerSigner, setReferrerTypedData, signReferrerWithKey } from "./hl-referral-sign.ts";
import { AGENT_ACTIONS, actionHash, agentActionProblem, l1TypedData, signAgentAction, signL1Action } from "./signing.ts";

test("a code is letters and digits, at most twenty, sent exactly as written", () => {
  assert.equal(referralCodeOf("RXN"), "RXN");
  assert.equal(referralCodeOf("  Rxn2026 "), "Rxn2026");
  assert.equal(referralCodeOf("A".repeat(20)), "A".repeat(20));
  for (const bad of ["", "A".repeat(21), "RX N", "RXN-1", "RXN_1", "Рксн", null, undefined, 42, {}]) assert.equal(referralCodeOf(bad), null, String(bad));
  assert.throws(() => setReferrerAction("no such"), /letters and digits/);
});

test("the action is the SDK's: its type, then the code — and only that", () => {
  const action = setReferrerAction("RXN");
  assert.deepEqual(action, { type: "setReferrer", code: "RXN" });
  assert.deepEqual(Object.keys(action), ["type", "code"]);
  assert.deepEqual(setReferrerBody("RXN", 7, { r: "0x1", s: "0x2", v: 27 }), { action, nonce: 7, signature: { r: "0x1", s: "0x2", v: 27 }, vaultAddress: null });
});

test("it is signed as an L1 action under Exchange on chain id 1337 — a chain no wallet is on", () => {
  assert.deepEqual(SET_REFERRER_SIGNING, { kind: "l1", domain: "Exchange", chainId: 1337 });
  const data = setReferrerTypedData("RXN", 1_790_000_000_000, "Mainnet");
  assert.deepEqual(data, l1TypedData(actionHash({ type: "setReferrer", code: "RXN" }, 1_790_000_000_000), "Mainnet"));
  assert.equal(data.domain.chainId, 1337);
  assert.equal(data.domain.name, "Exchange");
  assert.equal(data.message.source, "a");
  assert.equal(setReferrerTypedData("RXN", 1, "Testnet").message.source, "b");
  // Another code, another nonce: another hash.
  assert.notEqual(setReferrerTypedData("RXN", 1, "Mainnet").message.connectionId, setReferrerTypedData("RXN", 2, "Mainnet").message.connectionId);
  assert.notEqual(setReferrerTypedData("RXN", 1, "Mainnet").message.connectionId, setReferrerTypedData("RXM", 1, "Mainnet").message.connectionId);
});

test("the trading key signs the deployment's own code, and the signature is the key's", async () => {
  const key = generatePrivateKey();
  const nonce = 1_790_000_000_123;
  const signature = await signReferrerWithKey(key, "RXN", "RXN", nonce, "Testnet");
  assert.deepEqual(signature, await signL1Action(key, setReferrerAction("RXN"), nonce, "Testnet"), "the SDK's sign_l1_action, nothing of its own");
  assert.equal(await setReferrerSigner("RXN", nonce, signature, "Testnet"), privateKeyToAccount(key).address.toLowerCase());
  // The same signature over another code, nonce or network names somebody else.
  assert.notEqual(await setReferrerSigner("RXM", nonce, signature, "Testnet"), privateKeyToAccount(key).address.toLowerCase());
  assert.notEqual(await setReferrerSigner("RXN", nonce + 1, signature, "Testnet"), privateKeyToAccount(key).address.toLowerCase());
  assert.notEqual(await setReferrerSigner("RXN", nonce, signature, "Mainnet"), privateKeyToAccount(key).address.toLowerCase());
});

test("any other code is refused before anything is signed: someone else's, another case, none for the deployment", async () => {
  const key = generatePrivateKey();
  for (const [code, deployment] of [
    ["THEIRS", "RXN"],
    ["rxn", "RXN"],
    ["RXN1", "RXN"],
    ["RXN", null],
    ["RXN", ""],
    ["RXN", "RX N"],
  ]) {
    await assert.rejects(signReferrerWithKey(key, code, deployment, 1, "Mainnet"), /only the deployment's own referral code|names no referral code/, `${code} / ${deployment}`);
  }
  await assert.rejects(signReferrerWithKey(key, "no such", "RXN", 1, "Mainnet"), /letters and digits/);
});

test("the key's one action beyond trading: exactly {type, code}, the deployment's code — nothing more", () => {
  assert.equal(agentReferrerProblem({ type: "setReferrer", code: "RXN" }, "RXN"), null);
  assert.match(agentReferrerProblem({ type: "setReferrer", code: "THEIRS" }, "RXN") ?? "", /only the deployment's own/);
  assert.match(agentReferrerProblem({ code: "RXN", type: "setReferrer" }, "RXN") ?? "", /its type and its code/);
  assert.match(agentReferrerProblem({ type: "setReferrer", code: "RXN", vaultAddress: "0x1111111111111111111111111111111111111111" }, "RXN") ?? "", /its type and its code/);
  assert.match(agentReferrerProblem({ type: "setReferrer" }, "RXN") ?? "", /its type and its code/);
  for (const other of [{ type: "usdSend", destination: "0x1", amount: "1" }, { type: "approveAgent" }, { type: "order" }, null, "setReferrer", []]) {
    assert.match(agentReferrerProblem(other, "RXN") ?? "", /no other action/, JSON.stringify(other));
  }
});

test("the trading lane never signs it — only signReferrerWithKey with the code does; no bot or copy ever may", async () => {
  assert.ok(NEVER.includes("setReferrer"));
  assert.ok(!BOT_ACTIONS.includes("setReferrer"));
  assert.ok(!COPY_ACTIONS.includes("setReferrer"));
  assert.ok(!AGENT_ACTIONS.includes("setReferrer"));
  assert.match(agentActionProblem(setReferrerAction("RXN")) ?? "", /never signs/);
  await assert.rejects(signAgentAction(generatePrivateKey(), setReferrerAction("RXN"), 1, "Testnet"), /never signs/);
});

test("the account's referral answer: a code set, none, or not read", () => {
  assert.deepEqual(referredByOf({ referredBy: { referrer: "0x1111111111111111111111111111111111111111", code: "OTHER" }, cumVlm: "10.0" }), { referrer: "0x1111111111111111111111111111111111111111", code: "OTHER" });
  assert.equal(referredByOf({ referredBy: null, cumVlm: "0.0" }), null);
  assert.equal(referredByOf({ cumVlm: "0.0" }), undefined);
  assert.equal(referredByOf({ referredBy: { referrer: "0x1" } }), undefined);
  assert.equal(referredByOf(null), undefined);
  assert.equal(referredByOf("refused"), undefined);
  assert.equal(tradedOf({ cumVlm: "0.0" }), 0);
  assert.equal(tradedOf({ cumVlm: "1992072.75" }), 1992072.75);
  assert.equal(tradedOf({ cumVlm: "-1" }), null);
  assert.equal(tradedOf({}), null);
});

test("the step asks only the first entry: a code, an answer read, no code set, no volume", () => {
  const fresh = { referredBy: null, cumVlm: "0.0" };
  assert.equal(asksFor("RXN", fresh), true);
  assert.equal(asksFor(null, fresh), false, "no code, no step");
  assert.equal(asksFor("", fresh), false);
  assert.equal(asksFor("RX N", fresh), false);
  assert.equal(asksFor("RXN", { referredBy: { referrer: null, code: "OTHER" }, cumVlm: "0.0" }), false, "a code already set");
  assert.equal(asksFor("RXN", { referredBy: null, cumVlm: "12.5" }), false, "an account that traded");
  assert.equal(asksFor("RXN", null), false, "an answer not read");
  assert.equal(asksFor("RXN", { referredBy: null }), false, "no volume read");
});

test("Hyperliquid's terms as its documentation states them", () => {
  assert.deepEqual(HL_REFERRAL_TERMS, { discountBps: 400, discountUpToUsd: 25_000_000, referrerBps: 1_000, referrerUpToUsd: 1_000_000_000, codeAfterUsd: 10_000 });
});
