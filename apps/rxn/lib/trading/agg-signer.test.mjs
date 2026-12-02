import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyMessage, verifyTypedData } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { answer, declined, ensureAgent, heldAgent, turnOffAgent } from "../../components/trading/agg-signer.ts";
import { aggAgentStoreKey, rawPlanOf as planOf, readRequests } from "../predictions/agg-custody.ts";

/**
 * The wallet's side of an AGG fill from the person's own wallet, against a wallet made here: every signature
 * is checked by recovering who signed it. Nothing leaves this machine; no real key, no account, no money.
 */

const hexOf = (text) => `0x${Buffer.from(text, "utf8").toString("hex")}`;
const NOW = Date.parse("2026-11-18T10:00:00Z");
const later = (s) => new Date(Date.now() + s * 1000).toISOString();

/** A browser wallet as EIP-1193 speaks: its chain, a switch, typed data, messages and transactions — signed by a local key. */
function fakeWallet(chainId = 42161) {
  const account = privateKeyToAccount(generatePrivateKey());
  const calls = [];
  let chain = chainId;
  const provider = {
    async request({ method, params }) {
      calls.push({ method, params });
      if (method === "eth_chainId") return `0x${chain.toString(16)}`;
      if (method === "wallet_switchEthereumChain") {
        chain = Number(params[0].chainId);
        return null;
      }
      if (method === "eth_signTypedData_v4") {
        const typed = JSON.parse(params[1]);
        assert.equal(params[0].toLowerCase(), account.address.toLowerCase());
        if (typed.domain.chainId !== undefined && Number(typed.domain.chainId) !== 1337) assert.equal(Number(typed.domain.chainId), chain, "a wallet signs on its own chain only");
        const { EIP712Domain, ...types } = typed.types;
        assert.ok(EIP712Domain, "the domain's type spelled out, as JSON-RPC wants it");
        return account.signTypedData({ domain: typed.domain, types, primaryType: typed.primaryType, message: typed.message });
      }
      if (method === "personal_sign") return account.signMessage({ message: { raw: params[0] } });
      if (method === "eth_sendTransaction") return `0x${"ef".repeat(32)}`;
      throw Object.assign(new Error(`no ${method}`), { code: 4200 });
    },
  };
  return { account, provider, calls, chain: () => chain };
}

const req = (wallet, over) => readRequests([{ stepId: "s1", type: "eip712", venue: "polymarket", signerAddress: wallet, payload: null, expiresAt: later(90), ...over }])[0];
const ORDER = {
  domain: { name: "Venue Exchange", version: "1", chainId: 137, verifyingContract: "0x0000000000000000000000000000000000000005" },
  types: { Order: [{ name: "salt", type: "uint256" }, { name: "maker", type: "address" }, { name: "side", type: "uint8" }] },
  primaryType: "Order",
  message: { salt: "123456789", maker: "0x0000000000000000000000000000000000000001", side: 0 },
};

test("typed data signed by the wallet on the chain its domain names — the wallet switched there first", async () => {
  const w = fakeWallet(42161);
  const wallet = w.account.address.toLowerCase();
  const plan = planOf(req(wallet, { payload: ORDER }), { wallet, agent: null, now: Date.now() });
  const out = await answer(w.provider, wallet, null, plan, hexOf);
  assert.equal(w.chain(), 137);
  assert.ok(w.calls.some((c) => c.method === "wallet_switchEthereumChain" && c.params[0].chainId === "0x89"));
  const { salt, ...rest } = ORDER.message;
  assert.equal(await verifyTypedData({ address: w.account.address, ...ORDER, message: { ...rest, salt: BigInt(salt) }, signature: out.signature }), true);
});

test("a Hyperliquid order parked for the agent: signed by the agent here, the wallet never asked", async () => {
  const w = fakeWallet();
  const agentKey = generatePrivateKey();
  const agent = { address: privateKeyToAccount(agentKey).address, privateKey: agentKey };
  const l1 = { domain: { name: "Exchange", version: "1", chainId: 1337, verifyingContract: "0x0000000000000000000000000000000000000000" }, types: { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }] }, primaryType: "Agent", message: { source: "a", connectionId: `0x${"12".repeat(32)}` } };
  const wallet = w.account.address.toLowerCase();
  const plan = planOf(req(agent.address, { type: "hl_l1_action", venue: "hyperliquid", payload: l1 }), { wallet, agent: agent.address.toLowerCase(), now: Date.now() });
  const out = await answer(w.provider, wallet, agent, plan, hexOf);
  assert.equal(w.calls.length, 0, "no wallet prompt");
  assert.equal(await verifyTypedData({ address: agent.address, ...l1, signature: out.signature }), true);
  await assert.rejects(answer(w.provider, wallet, null, plan, hexOf), (e) => e.code === "NO_AGENT");
});

test("a message signed as words; a transaction sent by the wallet on its chain, its hash handed back; what cannot be done is refused", async () => {
  const w = fakeWallet(8453);
  const wallet = w.account.address.toLowerCase();
  const message = await answer(w.provider, wallet, null, planOf(req(wallet, { type: "personal_sign", payload: "Sign in to Predict" }), { wallet, agent: null, now: Date.now() }), hexOf);
  assert.equal(await verifyMessage({ address: w.account.address, message: "Sign in to Predict", signature: message.signature }), true);
  const sent = await answer(w.provider, wallet, null, planOf(req(wallet, { type: "transaction", payload: { chainId: "56", to: "0x3333333333333333333333333333333333333333", value: "1000", data: "0x095ea7b3" } }), { wallet, agent: null, now: Date.now() }), hexOf);
  assert.equal(sent.txHash, `0x${"ef".repeat(32)}`);
  const tx = w.calls.find((c) => c.method === "eth_sendTransaction").params[0];
  assert.deepEqual(tx, { from: wallet, to: "0x3333333333333333333333333333333333333333", value: "0x3e8", data: "0x095ea7b3" });
  assert.equal(w.chain(), 56, "switched to the request's chain first");
  await assert.rejects(answer(w.provider, wallet, null, { kind: "refuse", why: "eip7702" }, hexOf), (e) => e.code === "CANNOT");
  assert.equal(declined({ code: 4001 }), true);
  assert.equal(declined({ code: "ACTION_REJECTED" }), true);
  assert.equal(declined(new Error("x")), false);
});

/** A vault as the browser's IndexedDB keeps it: values as they are, a WebCrypto key among them. */
const memoryVault = () => {
  const m = new Map();
  return { m, get: async (k) => m.get(k), put: async (k, v) => void m.set(k, v), putIfAbsent: async (k, v) => (m.has(k) ? m.get(k) : (m.set(k, v), v)), delete: async (k) => void m.delete(k) };
};
const memoryLocal = () => {
  const m = new Map();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) };
};

test("the agent `agg`: approved once by the wallet on its own chain, sealed here before the approval goes, never in the open, found again after", async () => {
  const w = fakeWallet(42161);
  const wallet = w.account.address.toLowerCase();
  const vault = memoryVault();
  const local = memoryLocal();
  const home = { vault, legacy: local };
  const posted = [];
  let agents = [];
  const fakeFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    posted.push({ url, body });
    if (url.endsWith("/info")) return new Response(JSON.stringify(agents));
    return new Response(JSON.stringify({ status: "ok", response: { type: "default" } }));
  };
  const io = { fetch: fakeFetch, home, now: () => NOW };
  const agent = await ensureAgent(w.provider, wallet, { api: "https://api.hyperliquid.xyz", network: "mainnet" }, io);
  assert.equal((await heldAgent(wallet, "mainnet", home, NOW)).address.toLowerCase(), agent.address.toLowerCase(), "found again, sealed");
  assert.equal(local.m.size, 0, "nothing in the open");
  const record = [...vault.m.values()].find((v) => v && typeof v === "object" && "data" in v);
  assert.ok(record && !JSON.stringify(record).includes(agent.privateKey.slice(2)), "the record holds no key in the open");
  const sent = posted.find((p) => p.url.endsWith("/exchange")).body;
  assert.equal(sent.action.type, "approveAgent");
  assert.equal(sent.action.agentAddress, agent.address);
  assert.match(sent.action.agentName, /^agg valid_until \d+$/);
  assert.equal(sent.action.signatureChainId, "0xa4b1", "on the wallet's own chain: no switch");
  assert.ok(!w.calls.some((c) => c.method === "wallet_switchEthereumChain"));
  // Hyperliquid's own check: the approval's typed data recovers to the wallet.
  const { r, s, v } = sent.signature;
  const signature = `${r}${s.slice(2)}${v.toString(16)}`;
  const typedData = { domain: { name: "HyperliquidSignTransaction", version: "1", chainId: 42161, verifyingContract: "0x0000000000000000000000000000000000000000" }, types: { "HyperliquidTransaction:ApproveAgent": [{ name: "hyperliquidChain", type: "string" }, { name: "agentAddress", type: "address" }, { name: "agentName", type: "string" }, { name: "nonce", type: "uint64" }] }, primaryType: "HyperliquidTransaction:ApproveAgent", message: { hyperliquidChain: "Mainnet", agentAddress: agent.address, agentName: sent.action.agentName, nonce: BigInt(sent.nonce) } };
  assert.equal(await verifyTypedData({ address: w.account.address, ...typedData, signature }), true);
  // On the account's list, a month to go: no second prompt.
  agents = [{ address: agent.address, name: sent.action.agentName, validUntil: NOW + 30 * 86_400_000 }];
  const prompts = w.calls.filter((c) => c.method === "eth_signTypedData_v4").length;
  const again = await ensureAgent(w.provider, wallet, { api: "https://api.hyperliquid.xyz", network: "mainnet" }, io);
  assert.equal(again.address.toLowerCase(), agent.address.toLowerCase());
  assert.equal(w.calls.filter((c) => c.method === "eth_signTypedData_v4").length, prompts, "the wallet is not asked again");
  // Hyperliquid refuses: said, never taken as approved.
  const refused = { ...io, home: { vault: memoryVault(), legacy: null }, fetch: async (url) => new Response(JSON.stringify(url.endsWith("/info") ? [] : { status: "err", response: "Extra agent already used." })) };
  await assert.rejects(ensureAgent(w.provider, wallet, { api: "https://api.hyperliquid.xyz", network: "mainnet" }, refused), (e) => e.code === "AGENT_REFUSED");
});

test("an agent an earlier version kept in the open is sealed and wiped on first read; «Turn off» ends every `agg` agent and forgets it here", async () => {
  const w = fakeWallet(8453);
  const wallet = w.account.address.toLowerCase();
  const vault = memoryVault();
  const local = memoryLocal();
  const home = { vault, legacy: local };
  const old = privateKeyToAccount(generatePrivateKey());
  const key = `0x${"5a".repeat(32)}`;
  const oldAgent = { address: privateKeyToAccount(key).address, privateKey: key };
  local.setItem(aggAgentStoreKey(wallet, "mainnet"), JSON.stringify(oldAgent));
  assert.equal((await heldAgent(wallet, "mainnet", home, NOW)).privateKey, key);
  assert.equal(local.m.size, 0, "wiped once sealed");
  assert.equal((await heldAgent(wallet, "mainnet", home, NOW)).privateKey, key, "and opened from the vault after");
  void old;

  const posted = [];
  const agents = [
    { address: oldAgent.address, name: `agg valid_until ${NOW + 80 * 86_400_000}`, validUntil: NOW + 80 * 86_400_000 },
    { address: "0x7e57000000000000000000000000000000000009", name: "RXN", validUntil: NOW + 86_400_000 },
  ];
  const fakeFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    posted.push({ url, body });
    if (url.endsWith("/info")) return new Response(JSON.stringify(agents));
    return new Response(JSON.stringify({ status: "ok", response: { type: "default" } }));
  };
  const ended = await turnOffAgent(w.provider, wallet, { api: "https://api.hyperliquid.xyz", network: "mainnet" }, { fetch: fakeFetch, home, now: () => NOW });
  assert.equal(ended, 1, "only AGG's agent, never the RXN key");
  const sent = posted.find((p) => p.url.endsWith("/exchange")).body.action;
  assert.equal(sent.agentName, agents[0].name, "the same name: Hyperliquid replaces it");
  assert.notEqual(sent.agentAddress.toLowerCase(), oldAgent.address.toLowerCase(), "with a key nobody keeps");
  assert.equal(await heldAgent(wallet, "mainnet", home, NOW), null, "forgotten here");

  // Declined: nothing is forgotten.
  const kept = { vault: memoryVault(), legacy: memoryLocal() };
  kept.legacy.setItem(aggAgentStoreKey(wallet, "mainnet"), JSON.stringify(oldAgent));
  await heldAgent(wallet, "mainnet", kept, NOW);
  const no = { request: async ({ method }) => (method === "eth_chainId" ? "0x2105" : Promise.reject(Object.assign(new Error("no"), { code: 4001 }))) };
  await assert.rejects(turnOffAgent(no, wallet, { api: "https://api.hyperliquid.xyz", network: "mainnet" }, { fetch: fakeFetch, home: kept, now: () => NOW }), (e) => declined(e));
  assert.equal((await heldAgent(wallet, "mainnet", kept, NOW)).privateKey, key, "still held: the page never says off while it trades");
});
