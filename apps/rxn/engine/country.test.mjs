import assert from "node:assert/strict";
import test from "node:test";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { AGENT_DAYS, AGENT_DAY_CHOICES, approveAgentAction } from "./agent-key.ts";
import { COUNTRY_STATEMENT, countryRecordKey, readCountryClaim } from "./country.ts";
import { signUserActionWithKey } from "./signing.ts";

const NOW = 1_791_000_000_000;
const DAY = 86_400_000;
const AGENT = "0x3333333333333333333333333333333333333333";

async function claim({ key = generatePrivateKey(), nonce = NOW - 1_000, validUntil = nonce + DAY, chain = 5042, signer } = {}) {
  const address = privateKeyToAccount(key).address.toLowerCase();
  const action = approveAgentAction({ agent: AGENT, signatureChainId: chain, nonce, validUntil });
  const signature = await signUserActionWithKey(signer ?? key, "approveAgent", action);
  return { address, action, signature };
}

test("a confirmation is kept with its date, its address and the approval its wallet signed", async () => {
  const body = await claim();
  const read = await readCountryClaim({ op: "country", ...body }, NOW);
  assert.equal(read.ok, true);
  assert.deepEqual(Object.keys(read.record), ["address", "statement", "at", "signedAt", "agent", "agentName", "signatureChainId", "signature"]);
  assert.equal(read.record.address, body.address);
  assert.equal(read.record.statement, COUNTRY_STATEMENT);
  assert.equal(read.record.at, new Date(NOW).toISOString());
  assert.equal(read.record.signedAt, NOW - 1_000);
  assert.equal(read.record.agent, AGENT);
  assert.equal(read.record.agentName, `RXN valid_until ${NOW - 1_000 + DAY}`);
  assert.equal(read.record.signatureChainId, "0x13b2");
  assert.deepEqual(read.record.signature, body.signature);
  /* A seven-day key is the longest the page makes, and its default; a day or three the person may still choose. */
  for (const days of AGENT_DAY_CHOICES) assert.equal((await readCountryClaim(await claim({ validUntil: NOW - 1_000 + days * DAY }), NOW)).ok, true, `${days} days`);
  assert.equal(AGENT_DAYS, 7);
});

test("no one confirms for an address they cannot sign for", async () => {
  const body = await claim({ signer: generatePrivateKey() });
  assert.deepEqual(await readCountryClaim(body, NOW), { ok: false, reason: "SIGNER" });
  /* The same signature, another address. */
  const own = await claim();
  assert.deepEqual(await readCountryClaim({ ...own, address: "0x4444444444444444444444444444444444444444" }, NOW), { ok: false, reason: "SIGNER" });
  /* A field changed after signing. */
  assert.deepEqual(await readCountryClaim({ ...own, action: { ...own.action, agentAddress: "0x5555555555555555555555555555555555555555" } }, NOW), { ok: false, reason: "SIGNER" });
});

test("only a fresh approval of a Ryntra key on Hyperliquid's mainnet, for at most seven days", async () => {
  assert.equal((await readCountryClaim(await claim({ nonce: NOW - 3 * DAY }), NOW)).reason, "STALE");
  assert.equal((await readCountryClaim(await claim({ nonce: NOW + 2 * DAY }), NOW)).reason, "STALE");
  /* A wallet whose clock runs an hour fast is still taken, as Hyperliquid takes it. */
  assert.equal((await readCountryClaim(await claim({ nonce: NOW + 3_600_000 }), NOW)).ok, true);
  /* «Turn off» approves a two-minute key with no tick: its signature confirms nothing. */
  assert.equal((await readCountryClaim(await claim({ validUntil: NOW - 1_000 + 120_000 }), NOW)).reason, "LIFETIME");
  assert.equal((await readCountryClaim(await claim({ validUntil: NOW + 30 * DAY }), NOW)).reason, "LIFETIME");
  assert.equal((await readCountryClaim(await claim({ validUntil: NOW - 2_000 }), NOW)).reason, "LIFETIME");
  const body = await claim();
  for (const action of [
    { ...body.action, type: "approveBuilderFee" },
    { ...body.action, hyperliquidChain: "Testnet" },
    { ...body.action, agentName: "Other valid_until 1791086400000" },
    { ...body.action, agentName: "Ryntra" },
    { ...body.action, nonce: "1" },
    { ...body.action, signatureChainId: "chain" },
  ]) {
    assert.equal((await readCountryClaim({ ...body, action }, NOW)).reason, "SHAPE", JSON.stringify(action));
  }
  for (const wrong of [null, "x", { ...body, address: "nope" }, { ...body, signature: { r: "0x1", s: "0x2", v: 1 } }, { address: body.address }]) {
    assert.equal((await readCountryClaim(wrong, NOW)).reason, "SHAPE");
  }
});

test("one record per address, keyed the same for any case: the first confirmation stays", async () => {
  /* The logic only: the store is the server's. A write-once map stands in for it here. */
  const kept = new Map();
  const insertIfAbsent = (key, value) => (kept.has(key) ? false : (kept.set(key, value), true));
  const key = generatePrivateKey();
  const first = await readCountryClaim(await claim({ key }), NOW);
  const later = await readCountryClaim(await claim({ key, nonce: NOW + 5_000 }), NOW + 10_000);
  assert.equal(countryRecordKey(first.record.address.toUpperCase().replace("0X", "0x")), `hyperliquid:mainnet:${first.record.address}`);
  assert.equal(insertIfAbsent(countryRecordKey(first.record.address), first.record), true);
  assert.equal(insertIfAbsent(countryRecordKey(later.record.address), later.record), false);
  assert.equal(kept.get(countryRecordKey(first.record.address)).at, new Date(NOW).toISOString());
});
