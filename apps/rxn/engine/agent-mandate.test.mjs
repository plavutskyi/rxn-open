import assert from "node:assert/strict";
import test from "node:test";

import { hashTypedData } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import {
  AGENT_MANDATE,
  agentAddressOf,
  agentMandateCode,
  agentMandateFile,
  agentMandateOfCode,
  agentMandateProblem,
  agentMandateTypedData,
  agentMandateTypedDataJson,
  agentNotionalCap,
  draftAgentMandate,
} from "./agent-mandate.ts";
import { agentMandateSigner, signedAgentMandateProblem } from "./agent-mandate-sign.ts";
import { AGENT_NAME } from "./agent-key.ts";
import { MANDATE } from "./mandate.ts";

/* Made-up keys: never anyone's money. */
const PERSON = privateKeyToAccount(`0x${"11".repeat(32)}`);
const AGENT = privateKeyToAccount(`0x${"22".repeat(32)}`);
const OTHER = privateKeyToAccount(`0x${"33".repeat(32)}`);
const NOW = Date.UTC(2026, 10, 7, 12);
const DAY = 86_400_000;

const draft = (over = {}) =>
  draftAgentMandate({ account: PERSON.address, agent: AGENT.address, network: "mainnet", chainId: 42161, maxLossUsd: 50, maxLeverage: 3, markets: ["BTC", "ETH"], days: 7, now: NOW, ...over });

const sign = async (m, by = PERSON) => ({ ...m, signature: await by.signTypedData(agentMandateTypedData(m)) });

test("the agent's address from a link, a paste or a QR: 0x and 40 hex characters, lower case — anything else is nothing", () => {
  assert.equal(agentAddressOf(`  ${AGENT.address}\n`), AGENT.address.toLowerCase());
  for (const bad of [null, 42, "", "0x123", `${AGENT.address}00`, AGENT.address.slice(2), `0x${"g".repeat(40)}`]) assert.equal(agentAddressOf(bad), null, String(bad));
});

test("a draft: the days from now, cut at the end of the key's approval; addresses in lower case; a market named twice once", () => {
  const m = draft({ markets: ["BTC", "BTC", "ETH"] });
  assert.equal(m.account, PERSON.address.toLowerCase());
  assert.equal(m.agent, AGENT.address.toLowerCase());
  assert.deepEqual(m.markets, ["BTC", "ETH"]);
  assert.equal(m.issuedAt, NOW);
  assert.equal(m.validUntil, NOW + 7 * DAY);
  assert.equal(draft({ keyValidUntil: NOW + 2 * DAY }).validUntil, NOW + 2 * DAY, "never past the key");
  assert.equal(draft({ keyValidUntil: NOW + 90 * DAY }).validUntil, NOW + 7 * DAY);
  assert.equal(draft({ maxLossUsd: 12.345 }).maxLossUsd, 12.35, "cents");
  assert.equal(agentMandateProblem(m), null);
  assert.equal(agentNotionalCap(m), 1_000, "20 × the loss");
  assert.equal(AGENT_MANDATE.notionalPerLoss, MANDATE.notionalPerLoss);
});

test("the page signs only what the engine lets an automaton trade: never «*», no HIP-3 dex off the engine's list, 1 to 10 markets", () => {
  for (const markets of [["*"], [], ["flx:TSLA"], ["BTC", "abc:TSLA"], ["xyz:*"], Array.from({ length: 11 }, (_, i) => `C${i}`), ["BT C"]]) assert.equal(agentMandateProblem({ ...draft(), markets })?.code, "MARKETS", markets.join(","));
  /* The first dex on the engine's list — trade[XYZ] — is an agent's to name too; any other dex is not. */
  assert.equal(agentMandateProblem({ ...draft(), markets: ["xyz:TSLA", "BTC"] }), null);
  assert.equal(agentMandateProblem({ ...draft(), markets: ["BTC", "BTC"] })?.code, "MARKETS");
  assert.equal(agentMandateProblem(draft({ markets: ["HYPE", "SOL", "kPEPE"] })), null);
});

test("the page's limits: a loss from $10 to $100 000 in cents, leverage 1× to 50×, 30 days at most, never ended, never the account as its own key", () => {
  assert.equal(agentMandateProblem(draft({ maxLossUsd: 9.99 }))?.code, "LOSS");
  assert.equal(agentMandateProblem(draft({ maxLossUsd: 100_000.01 }))?.code, "LOSS");
  assert.equal(agentMandateProblem({ ...draft(), maxLossUsd: 10.001 })?.code, "LOSS");
  assert.equal(agentMandateProblem({ ...draft(), maxLossUsd: Number.NaN })?.code, "LOSS");
  assert.equal(agentMandateProblem(draft({ maxLossUsd: 10 })), null);
  assert.equal(agentMandateProblem(draft({ maxLossUsd: 100_000 })), null);
  for (const lev of [0, 51, 2.5]) assert.equal(agentMandateProblem(draft({ maxLeverage: lev }))?.code, "LEVERAGE", String(lev));
  assert.equal(agentMandateProblem(draft({ maxLeverage: 50 })), null);
  assert.equal(agentMandateProblem(draft({ days: 31 }))?.code, "TIME");
  assert.equal(agentMandateProblem(draft({ days: 30 })), null);
  assert.equal(agentMandateProblem(draft({ keyValidUntil: NOW - 1 }))?.code, "KEY_ENDED", "a key whose approval ended takes no mandate");
  assert.equal(agentMandateProblem(draft({ agent: PERSON.address }))?.code, "SAME");
  assert.equal(agentMandateProblem(draft({ agent: "0x123" }))?.code, "ADDRESS");
  assert.equal(agentMandateProblem({ ...draft(), network: "devnet" })?.code, "NETWORK");
  assert.equal(agentMandateProblem({ ...draft(), chainId: 0 })?.code, "CHAIN");
});

test("the typed data: «RXN Mandate» version 1, the loss as a decimal string, the markets in one line; the JSON a wallet takes hashes the same", () => {
  const m = draft({ maxLossUsd: 12.5 });
  const t = agentMandateTypedData(m);
  assert.deepEqual(t.domain, { name: "RXN Mandate", version: "1", chainId: 42161 });
  assert.equal(t.message.maxLossUsd, "12.50");
  assert.equal(agentMandateTypedData(draft()).message.maxLossUsd, "50");
  assert.equal(t.message.markets, "BTC,ETH");
  assert.equal(t.message.network, "Mainnet");
  assert.equal(agentMandateTypedData(draft({ network: "testnet" })).message.network, "Testnet");
  const json = JSON.parse(agentMandateTypedDataJson(m));
  assert.deepEqual(json.types.EIP712Domain.map((f) => f.name), ["name", "version", "chainId"]);
  assert.equal(hashTypedData({ ...json, types: { Mandate: json.types.Mandate }, message: { ...json.message, validUntil: BigInt(json.message.validUntil), issuedAt: BigInt(json.message.issuedAt) } }), hashTypedData(t));
});

test("a signature recovers to the account; another wallet's, or a changed limit, is refused", async () => {
  const signed = await sign(draft());
  assert.equal(await agentMandateSigner(signed), PERSON.address.toLowerCase());
  assert.equal(await signedAgentMandateProblem(signed), null);
  assert.equal((await signedAgentMandateProblem(await sign(draft(), OTHER)))?.code, "SIGNER");
  assert.equal((await signedAgentMandateProblem({ ...signed, maxLossUsd: 5_000 }))?.code, "SIGNER", "a limit changed after the signature");
  assert.equal((await signedAgentMandateProblem({ ...signed, signature: "0x12" }))?.code, "SIGNATURE");
});

test("the code: one URL-safe line that carries the file the server reads, and back; anything else is no code", async () => {
  const signed = await sign(draft({ maxLossUsd: 75.5, markets: ["BTC", "kPEPE"] }));
  const code = agentMandateCode(signed);
  assert.match(code, /^rxnm1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(agentMandateOfCode(`  ${code}\n`), agentMandateFile(signed));
  assert.deepEqual(agentMandateFile(signed), { account: PERSON.address.toLowerCase(), agent: AGENT.address.toLowerCase(), network: "mainnet", maxLossUsd: "75.50", maxLeverage: 3, markets: ["BTC", "kPEPE"], validUntil: NOW + 7 * DAY, issuedAt: NOW, chainId: 42161, signature: signed.signature });
  for (const bad of [null, "", "rxnm1.", "rxnm1.@@", "rxnm2.e30", code.slice(6), `rxnm1.${"A".repeat(5000)}`]) assert.equal(agentMandateOfCode(bad), null, String(bad).slice(0, 12));
  assert.throws(() => agentMandateCode({ ...signed, signature: "0x" }));
});

test("nothing here names a key or holds one: the mandate carries the agent's public address, never a private key, and no key name of RXN's", async () => {
  const code = agentMandateCode(await sign(draft()));
  const file = JSON.stringify(agentMandateOfCode(code));
  assert.doesNotMatch(file, /22{20}/, "the agent's private key is not in it");
  assert.doesNotMatch(file, new RegExp(`"${AGENT_NAME}"`), "the mandate approves no key: the approval is Hyperliquid's, signed apart");
});
