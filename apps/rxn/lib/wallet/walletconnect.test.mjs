import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.env.NEXT_PUBLIC_RXN_NETWORK = "testnet";
process.env.NEXT_PUBLIC_RXN_TRADING = "on";

const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
const { appLink, contractAccount, isContractCode, peerName, sessionAccount, wcChains, wcError, wcNamespaces, wcProvider } = await import("./walletconnect.ts");
const { WALLET_APPS, appOfName, deviceOf } = await import("./apps.ts");
const { projectIdOf } = await import("../wc.ts");
const { signWalletAction } = await import("../trading/approvals.ts");
const { moveToSpot } = await import("../trading/transfer.ts");
const { approveAgentAction } = await import("../../engine/agent-key.ts");

// A wallet made for the test and dropped after it: it holds nothing, on no network.
const ACCOUNT = privateKeyToAccount(generatePrivateKey());
const ADDRESS = ACCOUNT.address;
const PROJECT = "0123456789abcdef0123456789abcdef";

function session(accounts = [`eip155:421614:${ADDRESS}`], extra = {}, methods = []) {
  return { topic: "t1", expiry: 2_000_000_000, namespaces: { eip155: { accounts, methods, events: [] } }, peer: { metadata: { name: "MetaMask Wallet", redirect: { native: "metamask://" } } }, ...extra };
}

/** The wallet on the other side of the session, as MetaMask is: it signs typed data only on the chain the data names. */
function phoneWallet(signer = ACCOUNT) {
  const asked = [];
  const client = {
    async request({ topic, chainId, request }) {
      asked.push({ topic, chainId, method: request.method });
      if (request.method === "eth_signTypedData_v4") {
        const [from, json] = request.params;
        assert.equal(from.toLowerCase(), ADDRESS.toLowerCase());
        const { types: { EIP712Domain: _d, ...types }, ...rest } = JSON.parse(json);
        if (`eip155:${rest.domain.chainId}` !== chainId) throw { code: 5000, message: "chainId mismatch" };
        return signer.signTypedData({ ...rest, types, message: { ...rest.message, nonce: BigInt(rest.message.nonce) } });
      }
      if (request.method === "personal_sign") return signer.signMessage({ message: { raw: request.params[0] } });
      if (request.method === "wallet_switchEthereumChain") {
        if (signer.declineSwitch) throw { code: 5000, message: "User rejected." };
        return null;
      }
      throw { code: 5000, message: "User rejected." };
    },
  };
  return { client, asked };
}

test("the project id is WalletConnect Cloud's 32 hex characters, or none — and then no WalletConnect", () => {
  assert.equal(projectIdOf(PROJECT), PROJECT);
  assert.equal(projectIdOf(` ${PROJECT.toUpperCase()} `), PROJECT);
  for (const bad of [undefined, "", "abc", `${PROJECT}0`, "g".repeat(32)]) assert.equal(projectIdOf(bad), null, String(bad));
});

test("a session is asked for Arbitrum first, the deposit's chains after; testnet for Arbitrum Sepolia", () => {
  assert.deepEqual(wcChains("mainnet"), [42161, 1, 8453, 10, 137, 56]);
  assert.deepEqual(wcChains("testnet"), [421614]);
  const ns = wcNamespaces("mainnet").eip155;
  assert.equal(ns.chains[0], "eip155:42161");
  assert.deepEqual(ns.methods, ["personal_sign", "eth_signTypedData_v4", "eth_sendTransaction", "wallet_switchEthereumChain"]);
  assert.ok(!ns.methods.some((m) => /sign(?:Transaction)?$|eth_sign$/.test(m) && m !== "personal_sign"), "never a raw eth_sign");
});

test("a session's account is its one EVM address; its chains in the page's order, then the rest", () => {
  const s = session([`eip155:1:${ADDRESS}`, `eip155:42161:${ADDRESS}`, `eip155:324:${ADDRESS}`, "solana:5eyk:abc"]);
  assert.deepEqual(sessionAccount(s, "mainnet"), { address: ADDRESS, chains: [42161, 1, 324] });
  assert.equal(sessionAccount(session(["solana:5eyk:abc"]), "mainnet"), null, "a Solana-only wallet gives no account here");
  assert.equal(sessionAccount({ ...s, namespaces: {} }, "mainnet"), null);
  assert.equal(peerName(session()), "MetaMask Wallet");
  assert.equal(peerName(session(undefined, { peer: { metadata: { name: "<i>x</i>" } } })), "ix/i");
  assert.equal(peerName(session(undefined, { peer: { metadata: {} } })), "WalletConnect");
});

test("only an app's own scheme brings it forward: never a web address, never script", () => {
  assert.equal(appLink("metamask://"), "metamask://");
  assert.equal(appLink("okex://main"), "okex://main");
  for (const bad of ["https://metamask.app.link", "http://x", "javascript://%0aalert(1)", "data://x", "intent://x", "metamask:", "", null, 7, `a://${"x".repeat(300)}`]) assert.equal(appLink(bad), null, String(bad));
});

test("a refusal is 4001 whichever way the wallet says it", () => {
  for (const said of [{ code: 4001 }, { code: 5000, message: "User rejected." }, { message: "User denied request" }, "Request cancelled"]) assert.equal(wcError(said).code, 4001, JSON.stringify(said));
  assert.equal(wcError({ code: -32000, message: "insufficient funds" }).code, -32000);
  assert.equal(wcError(undefined).code, -32603);
});

test("the provider answers the account and its chain itself, and switches only among the session's chains", async () => {
  const { client, asked } = phoneWallet();
  const changed = [];
  const p = wcProvider({ client, session: session([`eip155:42161:${ADDRESS}`, `eip155:8453:${ADDRESS}`]), network: "mainnet", projectId: PROJECT });
  p.on("chainChanged", (id) => changed.push(id));
  assert.deepEqual(await p.request({ method: "eth_requestAccounts" }), [ADDRESS]);
  assert.deepEqual(await p.request({ method: "eth_accounts" }), [ADDRESS]);
  assert.equal(await p.request({ method: "eth_chainId" }), "0xa4b1");
  assert.equal(await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] }), null);
  assert.equal(await p.request({ method: "eth_chainId" }), "0x2105");
  assert.deepEqual(changed, ["0x2105"]);
  await assert.rejects(p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x38" }] }), (e) => e.code === 4902, "a chain the wallet did not give is the deposit's to add, as an extension's");
  await assert.rejects(p.request({ method: "eth_sign", params: [] }), (e) => e.code === 4200, "nothing the page does not ask for");
  await assert.rejects(p.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x38" }] }), (e) => e.code === 4200 && /Reconnect/.test(e.message), "a chain added in the wallet is still not in the session");
  assert.deepEqual(asked, [], "a wallet that did not grant switching is not asked to switch");
});

test("a wallet that may switch is moved onto the page's chain before its first signature, and when the page moves", async () => {
  const { client, asked } = phoneWallet();
  const p = wcProvider({ client, session: session([`eip155:42161:${ADDRESS}`, `eip155:8453:${ADDRESS}`], {}, ["eth_signTypedData_v4", "personal_sign", "wallet_switchEthereumChain"]), network: "mainnet", projectId: PROJECT });
  await p.request({ method: "personal_sign", params: ["0x68690a", ADDRESS] });
  await p.request({ method: "personal_sign", params: ["0x68690a", ADDRESS] });
  assert.deepEqual(asked.map((a) => `${a.method}@${a.chainId}`), ["wallet_switchEthereumChain@eip155:42161", "personal_sign@eip155:42161", "personal_sign@eip155:42161"], "once a session");
  await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] });
  assert.equal(asked.at(-1).method, "wallet_switchEthereumChain");
  assert.equal(asked.at(-1).chainId, "eip155:42161", "asked from the chain the wallet is on");
  assert.equal(await p.request({ method: "eth_chainId" }), "0x2105");
  // The wallet's own network, said by the wallet: the page signs there without asking it to switch.
  const before = asked.length;
  p.event("chainChanged", "0xa4b1");
  await p.request({ method: "personal_sign", params: ["0x68690a", ADDRESS] });
  assert.deepEqual(asked.slice(before).map((a) => `${a.method}@${a.chainId}`), ["personal_sign@eip155:42161"]);
  // A network outside the session: the next signature moves the wallet back first.
  p.event("chainChanged", "0x89");
  await p.request({ method: "personal_sign", params: ["0x68690a", ADDRESS] });
  assert.deepEqual(asked.slice(before + 1).map((a) => a.method), ["wallet_switchEthereumChain", "personal_sign"]);
});

test("a switch the wallet never answers holds the signature up no longer than its wait", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const asked = [];
  const client = { request: ({ request }) => (asked.push(request.method), request.method === "wallet_switchEthereumChain" ? new Promise(() => {}) : Promise.resolve("0xsig")) };
  const p = wcProvider({ client, session: session([`eip155:42161:${ADDRESS}`], {}, ["personal_sign", "wallet_switchEthereumChain"]), network: "mainnet", projectId: PROJECT });
  const signed = p.request({ method: "personal_sign", params: ["0x00", ADDRESS] });
  const twice = p.request({ method: "personal_sign", params: ["0x01", ADDRESS] });
  await Promise.resolve();
  t.mock.timers.tick(15_000);
  assert.equal(await signed, "0xsig");
  assert.equal(await twice, "0xsig");
  assert.deepEqual(asked, ["wallet_switchEthereumChain", "personal_sign", "personal_sign"], "one switch for two signatures asked at once");
});

test("a switch the person declines stands: nothing is signed on another network", async () => {
  const declining = Object.assign(privateKeyToAccount(generatePrivateKey()), { declineSwitch: true });
  const { client, asked } = phoneWallet(declining);
  const p = wcProvider({ client, session: session([`eip155:42161:${ADDRESS}`], {}, ["personal_sign", "wallet_switchEthereumChain"]), network: "mainnet", projectId: PROJECT });
  await assert.rejects(p.request({ method: "personal_sign", params: ["0x00", ADDRESS] }), (e) => e.code === 4001);
  assert.deepEqual(asked.map((a) => a.method), ["wallet_switchEthereumChain"]);
});

test("an account with a contract's code is a contract; an EOA, and one that delegates under EIP-7702, are not", async () => {
  assert.equal(isContractCode("0x"), false);
  assert.equal(isContractCode(`0xef0100${"ab".repeat(20)}`), false, "EIP-7702");
  assert.equal(isContractCode("0x6080604052"), true);
  assert.equal(isContractCode(null), false);
  const codes = { 42161: "0x", 8453: "0x6080604052" };
  const fetch = async (url, init) => new Response(JSON.stringify({ result: codes[url.match(/eip155:(\d+)/)[1]], id: JSON.parse(init.body).id }), { status: 200 });
  assert.equal(await contractAccount({ projectId: PROJECT, address: ADDRESS, chains: [42161, 8453], fetch }), true, "a Safe on any chain of the session");
  assert.equal(await contractAccount({ projectId: PROJECT, address: ADDRESS, chains: [42161], fetch }), false);
  assert.equal(await contractAccount({ projectId: PROJECT, address: ADDRESS, chains: [42161], fetch: async () => new Response("no", { status: 502 }) }), false, "an RPC that does not answer is passed over");
});

test("reads go to WalletConnect's RPC for the chain the page is on, never to the wallet", async () => {
  const { client, asked } = phoneWallet();
  const urls = [];
  const fetch = async (url, init) => {
    urls.push([url, JSON.parse(init.body).method]);
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x10" }), { status: 200 });
  };
  const p = wcProvider({ client, session: session([`eip155:42161:${ADDRESS}`]), network: "mainnet", projectId: PROJECT, fetch });
  assert.equal(await p.request({ method: "eth_call", params: [{ to: ADDRESS, data: "0x" }, "latest"] }), "0x10");
  assert.deepEqual(urls, [[`https://rpc.walletconnect.org/v1/?chainId=eip155:42161&projectId=${PROJECT}`, "eth_call"]]);
  assert.deepEqual(asked, []);
  const failing = wcProvider({ client, session: session([`eip155:42161:${ADDRESS}`]), network: "mainnet", projectId: PROJECT, fetch: async () => new Response(JSON.stringify({ error: { code: -32000, message: "execution reverted" } }), { status: 200 }) });
  await assert.rejects(failing.request({ method: "eth_getTransactionReceipt", params: ["0x1"] }), (e) => e.code === -32000 && /reverted/.test(e.message));
});

test("the RXN key's approval goes through the session on the wallet's chain, and recovers to the wallet's own address", async () => {
  const { client, asked } = phoneWallet();
  const asks = [];
  const p = wcProvider({ client, session: session(), network: "testnet", projectId: PROJECT, onAsk: (a) => asks.push(a) });
  const chain = Number.parseInt(await p.request({ method: "eth_chainId" }), 16);
  const action = approveAgentAction({ agent: privateKeyToAccount(generatePrivateKey()).address, signatureChainId: chain, nonce: 1_800_000_000_000, validUntil: 1_800_600_000_000, chain: "Testnet" });
  const signature = await signWalletAction(p, ADDRESS, "approveAgent", action);
  assert.equal(typeof signature.r, "string");
  assert.deepEqual(asked, [{ topic: "t1", chainId: "eip155:421614", method: "eth_signTypedData_v4" }]);
  assert.deepEqual(asks, [{ method: "eth_signTypedData_v4", done: false }, { method: "eth_signTypedData_v4", done: true }], "the page hears it asked, and answered");
});

test("a declined approval reads as declined; another wallet's signature is never taken", async () => {
  const declined = wcProvider({ client: { request: async () => Promise.reject({ code: 5000, message: "User rejected." }) }, session: session(), network: "testnet", projectId: PROJECT });
  const action = approveAgentAction({ agent: ADDRESS, signatureChainId: 421614, nonce: 1, validUntil: 2, chain: "Testnet" });
  await assert.rejects(signWalletAction(declined, ADDRESS, "approveAgent", action), (e) => e.code === 4001);
  const other = phoneWallet(privateKeyToAccount(generatePrivateKey()));
  const wrong = wcProvider({ client: other.client, session: session(), network: "testnet", projectId: PROJECT });
  await assert.rejects(signWalletAction(wrong, ADDRESS, "approveAgent", action), (e) => e.code === "CONTRACT_SIGNER");
});

test("«Move to spot» through the session: signed by the wallet on its chain, sent once to Hyperliquid", async () => {
  const sent = [];
  const before = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ status: "ok", response: { type: "default" } }), { status: 200 });
  };
  try {
    const { client } = phoneWallet();
    const p = wcProvider({ client, session: session(), network: "testnet", projectId: PROJECT });
    assert.deepEqual(await moveToSpot({ provider: p, owner: ADDRESS, usd: 2.5 }), { ok: true, value: undefined });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].action.type, "usdClassTransfer");
    assert.equal(sent[0].action.signatureChainId, "0x66eee", "Arbitrum Sepolia, the session's chain");
  } finally {
    globalThis.fetch = before;
  }
});

test("the wallet's own words reach the page: another chain, another account, the end of the session", async () => {
  const { client } = phoneWallet();
  const p = wcProvider({ client, session: session([`eip155:42161:${ADDRESS}`, `eip155:1:${ADDRESS}`]), network: "mainnet", projectId: PROJECT });
  const heard = [];
  p.on("chainChanged", (id) => heard.push(["chain", id]));
  p.on("accountsChanged", (a) => heard.push(["accounts", a]));
  p.event("chainChanged", 1);
  p.event("chainChanged", 56);
  const next = privateKeyToAccount(generatePrivateKey()).address;
  p.update(session([`eip155:1:${next}`]));
  p.ended();
  assert.deepEqual(heard, [["chain", "0x1"], ["accounts", [next]], ["accounts", []]]);
  await assert.rejects(p.request({ method: "personal_sign", params: ["0x00", next] }), (e) => e.code === 4100, "after the end nothing is asked");
});

test("the apps: each opened with the pairing in its own link; its mark is on this site", () => {
  const ROOT = fileURLToPath(new URL("../../", import.meta.url));
  const uri = "wc:abc@2?relay-protocol=irn&symKey=1f";
  assert.equal(WALLET_APPS.find((a) => a.id === "metamask").link(uri), `https://metamask.app.link/wc?uri=${encodeURIComponent(uri)}`);
  assert.equal(WALLET_APPS.find((a) => a.id === "trust").link(uri), `trust://wc?uri=${encodeURIComponent(uri)}`);
  assert.equal(WALLET_APPS.find((a) => a.id === "okx").link(uri), `okex://main/wc?uri=${encodeURIComponent(uri)}`);
  // The wallets a trader of Hyperliquid and a Seeker's owner have: each by WalletConnect's registry's own link.
  assert.equal(WALLET_APPS.find((a) => a.id === "rabby").link(uri), `rabby://wc?uri=${encodeURIComponent(uri)}`);
  assert.equal(WALLET_APPS.find((a) => a.id === "backpack").link(uri), `backpack://wc?uri=${encodeURIComponent(uri)}`);
  assert.equal(WALLET_APPS.find((a) => a.id === "ledger").link(uri), `ledgerlive://wc?uri=${encodeURIComponent(uri)}`);
  assert.equal(WALLET_APPS.find((a) => a.id === "binance").link(uri), `bnc://app.binance.com/cedefi/wc?uri=${encodeURIComponent(uri)}`);
  // Whole rows of four on a phone, each wallet once.
  assert.equal(WALLET_APPS.length % 4, 0);
  assert.equal(new Set(WALLET_APPS.map((a) => a.id)).size, WALLET_APPS.length);
  assert.equal(new Set(WALLET_APPS.map((a) => a.name)).size, WALLET_APPS.length);
  for (const app of WALLET_APPS) {
    assert.match(app.icon, /^\/wallets\/[a-z]+\.svg$/);
    const svg = readFileSync(`${ROOT}public${app.icon}`, "utf8");
    assert.doesNotMatch(svg, /<script|\son\w+=|href="(?!#)/i, `${app.id}: a mark runs nothing and loads nothing`);
    assert.ok(appLink(app.open), app.id);
  }
  assert.ok(existsSync(`${ROOT}public/wallets/walletconnect.svg`));
  assert.equal(appOfName("MetaMask Wallet").id, "metamask");
  assert.equal(appOfName("Coinbase Wallet").id, "coinbase");
  assert.equal(appOfName("Rabby Wallet").id, "rabby");
  assert.equal(appOfName("Ledger Wallet").id, "ledger");
  assert.equal(appOfName("Some Wallet"), null);
});

test("a phone or a desk, from what the browser says", () => {
  assert.equal(deviceOf({ userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S921B) Chrome/131 Mobile" }), "android");
  assert.equal(deviceOf({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }), "phone");
  assert.equal(deviceOf({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 5 }), "phone", "an iPad says it is a Mac");
  assert.equal(deviceOf({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", maxTouchPoints: 0 }), "desk");
  assert.equal(deviceOf({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131 WebView2" }), "desk", "RXN desktop shows the code");
});
