import assert from "node:assert/strict";
import test from "node:test";

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { AGENT_DAYS, AGENT_DAY_CHOICES, AGENT_END_MARGIN_MS, AGENT_MAX_DAYS, AGENT_MIN_DAYS, AGENT_NAME, AGENT_RENEW_MS, AGENT_WARN_MS, agentDays, agentNameUntil, approveAgentAction } from "./agent-key.ts";
import { recoverUserSigner, signAgentAction, signUserActionWithKey } from "./signing.ts";

const DAY = 86_400_000;
const NONCE = 1_791_000_000_000;
/** The longest life Hyperliquid takes in an approval's name (`valid_until`): 180 days. */
const HYPERLIQUID_MAX_DAYS = 180;

test("the key lives seven days unless the person chose a day or three", () => {
  assert.equal(AGENT_DAYS, 7);
  assert.equal(AGENT_MAX_DAYS, 7, "the ceiling stays seven: the default is the longest the page offers");
  assert.deepEqual([...AGENT_DAY_CHOICES], [1, 3, 7]);
  assert.ok(AGENT_DAY_CHOICES.includes(AGENT_DAYS));
  assert.equal(AGENT_MIN_DAYS, 1);
  for (const days of AGENT_DAY_CHOICES) assert.equal(agentDays(days), days);
  assert.equal(agentDays("3"), 3);
  /* Nothing chosen, or a life the person may not choose: the default seven. */
  for (const value of [undefined, null, 0, 8, 2.5, -1, "x", "", NaN]) assert.equal(agentDays(value), AGENT_DAYS, String(value));
});

test("the renew line: the key's last day, after the hour of slack and never in its last two minutes", () => {
  assert.equal(AGENT_RENEW_MS, DAY);
  assert.ok(AGENT_RENEW_MS > AGENT_WARN_MS && AGENT_WARN_MS > AGENT_END_MARGIN_MS);
  assert.ok(AGENT_RENEW_MS <= AGENT_MIN_DAYS * DAY, "no key the page makes is in its last day for longer than its life");
});

test("the approval says the key's end in its name, as Hyperliquid reads it, well within Hyperliquid's 180 days", () => {
  const agent = privateKeyToAccount(generatePrivateKey()).address;
  const validUntil = NONCE + AGENT_DAYS * DAY;
  const action = approveAgentAction({ agent, signatureChainId: 42161, nonce: NONCE, validUntil });
  assert.equal(action.agentName, `${AGENT_NAME} valid_until ${validUntil}`);
  assert.equal(agentNameUntil(action.agentName), validUntil);
  assert.ok(agentNameUntil(action.agentName) - NONCE <= HYPERLIQUID_MAX_DAYS * DAY);
  /* No scope, no permission of any kind: the approval is the six fields Hyperliquid signs, and nothing rides along. */
  assert.deepEqual(Object.keys(action), ["type", "hyperliquidChain", "signatureChainId", "agentAddress", "agentName", "nonce"]);
  assert.equal(action.type, "approveAgent");
  assert.equal(action.agentAddress, agent.toLowerCase());
});

test("a key approved for a day before the default changed is read the same: it lives out its day", () => {
  const dayKey = `RXN valid_until ${NONCE + DAY}`;
  assert.equal(agentNameUntil(dayKey), NONCE + DAY);
  assert.equal(agentNameUntil(`RXN valid_until ${NONCE + 3 * DAY}`), NONCE + 3 * DAY);
  /* Another app's key, under its own name, is never RXN's. */
  assert.equal(agentNameUntil(`Other valid_until ${NONCE + DAY}`), null);
});

test("the seven-day key trades and never withdraws: it signs no transfer, no withdrawal and no approval", async () => {
  const wallet = generatePrivateKey();
  const key = generatePrivateKey();
  const agent = privateKeyToAccount(key).address.toLowerCase();
  const approval = approveAgentAction({ agent, signatureChainId: 42161, nonce: NONCE, validUntil: NONCE + AGENT_DAYS * DAY });
  /* The wallet approves it, as itself. */
  assert.equal(await recoverUserSigner("approveAgent", approval, await signUserActionWithKey(wallet, "approveAgent", approval)), privateKeyToAccount(wallet).address.toLowerCase());
  /* The key itself refuses every way money could leave, or its own reach grow. */
  for (const type of ["withdraw3", "usdSend", "spotSend", "sendAsset", "agentSendAsset", "usdClassTransfer", "vaultTransfer", "subAccountTransfer", "sendToEvmWithData", "approveAgent", "approveBuilderFee", "tokenDelegate"]) {
    await assert.rejects(signAgentAction(key, { type, amount: "1" }, NONCE), /never signs/, type);
  }
  /* And a withdrawal it signed by hand anyway is the key's, never the account's: Hyperliquid credits it to an address that holds nothing. */
  const withdrawal = { type: "withdraw3", signatureChainId: "0xa4b1", hyperliquidChain: "Mainnet", destination: agent, amount: "1", time: NONCE };
  assert.equal(await recoverUserSigner("withdraw", withdrawal, await signUserActionWithKey(key, "withdraw", withdrawal)), agent);
  /* Trading it signs. */
  await signAgentAction(key, { type: "updateLeverage", asset: 0, isCross: true, leverage: 2 }, NONCE);
});
