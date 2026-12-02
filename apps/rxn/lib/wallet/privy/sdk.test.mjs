import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { MELD_QUOTES, MELD_SESSION, meldQuoteAsk, meldSessionAsk, moonpayAsk } from "./card.ts";
import { codeFresh, dropSecondPassed, markCodePassed, markSecondPassed, secondFresh, secondPlan } from "./consent.ts";
import { verdictOf } from "./gate.ts";
import { gatedProvider } from "./gated.ts";
import { hearCodes, verifyWithCodes } from "./mfa.ts";
import { cardPage, cardProvidersOf, meldPage, meldRouteOf } from "./shape.ts";
import { canonical, privyStandIn, userSignature } from "./fixtures/privy-stand-in.mjs";

/**
 * The email wallet against Privy's own client — `@privy-io/js-sdk-core` as the page loads it, not a copy of its rules —
 * with only Privy's servers and its frame stood in for (`fixtures/privy-stand-in.mjs`). What RXN's window shows is
 * checked against what Privy's server is asked to sign, byte for byte; the second step's code is answered as Privy's
 * client asks for it, both ways it does; the card provider's address is asked for as the card way asks for it.
 */

// Privy's client keeps long timers (its own minutes of waiting): they do not hold this process once the tests are done.
const plainTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...rest) => {
  const timer = plainTimeout(fn, ms, ...rest);
  if (ms >= 10_000) timer.unref?.();
  return timer;
};
const { default: PrivyClient, getUserEmbeddedEthereumWallet } = await import("@privy-io/js-sdk-core");

/** A made-up app as Privy describes one: TEE wallets, the authenticator's code for every wallet operation, MoonPay for cards. */
const CONFIG = JSON.parse(readFileSync(new URL("./fixtures/privy-app.json", import.meta.url), "utf8"));
const EMAIL = "newcomer@example.com";
const ME = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const AGENT = "0x3333333333333333333333333333333333333333";
const BUILDER = "0x4444444444444444444444444444444444444444";
const PROXY = "0x5555555555555555555555555555555555555555";
const USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const digest = (value) => `0x${createHash("sha256").update(canonical(value)).digest("hex").repeat(3).slice(0, 130)}`;
const signer = { typedData: async (data) => digest(data), message: async (message, encoding) => digest({ message, encoding }), transaction: async (tx) => digest(tx) };

class Storage {
  map = new Map();
  get(key) {
    return this.map.get(key);
  }
  put(key, value) {
    this.map.set(key, value);
  }
  del(key) {
    this.map.delete(key);
  }
  getKeys() {
    return [...this.map.keys()];
  }
}

let current = null;
globalThis.fetch = async (input, init) => {
  // Privy's client hands its headers in `init`, beside a request of its own: both are read, as a browser reads them.
  const request = new Request(input, init);
  const url = new URL(request.url);
  const body = request.method === "GET" ? null : await request.text();
  const out = (json, status = 200) => new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  if (url.hostname.endsWith(".rpc.privy.systems")) {
    const asked = JSON.parse(body);
    return out(Array.isArray(asked) ? asked.map((one) => current.privy.node(one)) : current.privy.node(asked));
  }
  if (url.origin !== "https://auth.privy.io") return out({ error: "no network here" }, 404);
  const answer = await current.privy.http({ method: request.method, url: request.url, headers: Object.fromEntries(request.headers), body });
  return out(answer.body, answer.status);
};

/** RXN's window, as the person meets it: each code typed in turn; `seen` counts it. */
function window_(typed = ["123456"]) {
  const seen = { codes: 0, shown: [] };
  const askCode = async (wrong, signal) => {
    seen.codes += 1;
    if (seen.codes > typed.length) return new Promise((resolve) => signal.addEventListener("abort", () => resolve(null), { once: true }));
    return typed[seen.codes - 1];
  };
  return { seen, askCode };
}
const submit = (code) => ({ mfaMethod: "totp", mfaCode: code, relyingParty: "localhost:3640" });
const declined = () => Object.assign(new Error("Declined."), { code: 4001 });

/**
 * A person signed in with an email on a fresh page: Privy's real client, its wallet made in Privy's TEE mode, the gate in
 * front of its provider with the hooks the page gives it — RXN's window confirms, and the second step is Privy's own
 * check, answered from `window_`, as `second.ts` does it.
 */
async function signIn({ protect = true, frameAsksCode = false, typed = ["123456"], confirm = true, onAsk = null, permit = null, config = CONFIG } = {}) {
  dropSecondPassed();
  const privy = privyStandIn({ config, address: ME, email: EMAIL, signer, frameAsksCode });
  current = { privy };
  const sdk = new PrivyClient({ appId: config.id, storage: new Storage() });
  sdk.setMessagePoster({
    postMessage: (message) => {
      const asked = typeof message === "string" ? JSON.parse(message) : message;
      queueMicrotask(() => sdk.embeddedWallet.onMessage(privy.frame(asked)));
    },
    reload() {},
  });
  await sdk.initialize();
  await sdk.auth.email.sendCode(EMAIL);
  await sdk.auth.email.loginWithCode(EMAIL, "123456");
  const { user } = await sdk.embeddedWallet.create({});
  const account = getUserEmbeddedEthereumWallet(user);
  const win = window_(typed);
  const verify = async () => {
    await verifyWithCodes(sdk.mfaPromises, () => sdk.mfa.verifyMfa(), win.askCode, submit, declined);
    markCodePassed();
  };
  const raw = await sdk.embeddedWallet.getProvider(account, undefined, undefined, undefined, undefined, async () => Promise.reject(declined()), verify);
  if (protect) {
    const start = await sdk.mfa.initEnrollMfa({ method: "totp" });
    assert.match(start.authUrl, /^otpauth:\/\//, "the authenticator's key, as Privy's frame gives it");
    await sdk.mfa.submitEnrollMfa({ method: "totp", code: "123456" });
  }
  const provider = gatedProvider(account.address, raw, {
    own: async () => ({ address: account.address, hyperliquidChain: "Mainnet", agent: AGENT, builder: { address: BUILDER, maxFeeRate: "0.05%" }, permit, pressedMsAgo: 0, second: protect, known: {} }),
    askSign: async (shown) => {
      win.seen.shown.push(shown);
      await onAsk?.();
      return confirm;
    },
    protectFirst: async () => undefined,
    secondStep: async (party, ownKey) => {
      const plan = secondPlan({ signedIn: true, second: protect, fresh: secondFresh(party) || (ownKey === true && codeFresh()), always: false });
      if (plan === "pass") return;
      if (plan !== "ask") throw declined();
      await verify();
      markSecondPassed(party);
    },
    dropPermit: () => undefined,
  });
  return { sdk, privy, raw, provider, win, account };
}

after(() => {
  globalThis.setTimeout = plainTimeout;
});

const hl = (primaryType, types, message) => ({
  domain: { name: "HyperliquidSignTransaction", version: "1", chainId: 42161, verifyingContract: "0x0000000000000000000000000000000000000000" },
  types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }], [primaryType]: types },
  primaryType,
  message: { hyperliquidChain: "Mainnet", signatureChainId: "0xa4b1", ...message },
});
const USDC_DOMAIN = { name: "USD Coin", version: "2", chainId: 42161, verifyingContract: USDC };
const DOMAIN_TYPES = [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }];
const AUTH_TYPES = [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" }, { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" }];
const word = (value) => BigInt(value).toString(16).padStart(64, "0");
const addr = (a) => a.slice(2).toLowerCase().padStart(64, "0");

/** The asks a page may make of the wallet that RXN's window shows, in the forms a page sends them. */
const SHOWN = {
  "a text": { method: "personal_sign", params: ["rxn.gg: join this week's table", ME] },
  "a text written in hex": { method: "personal_sign", params: [`0x${Buffer.from("Sign in to AGG with your wallet.\nNonce: 4f9c2e", "utf8").toString("hex")}`, ME] },
  "a withdrawal, typed data as text": {
    method: "eth_signTypedData_v4",
    params: [ME, JSON.stringify(hl("HyperliquidTransaction:Withdraw", [{ name: "hyperliquidChain", type: "string" }, { name: "destination", type: "string" }, { name: "amount", type: "string" }, { name: "time", type: "uint64" }], { destination: OTHER, amount: "25.5", time: 1 }))],
  },
  "a USDC transfer authorization, typed data as an object": {
    method: "eth_signTypedData_v4",
    params: [ME, { domain: USDC_DOMAIN, types: { EIP712Domain: DOMAIN_TYPES, TransferWithAuthorization: AUTH_TYPES }, primaryType: "TransferWithAuthorization", message: { from: ME, to: OTHER, value: "25000000", validAfter: "0", validBefore: "1900000000", nonce: `0x${"cd".repeat(32)}` } }],
  },
  "an allowance": {
    method: "eth_signTypedData_v4",
    params: [ME, JSON.stringify({ domain: USDC_DOMAIN, types: { EIP712Domain: DOMAIN_TYPES, Permit: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }, { name: "value", type: "uint256" }, { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" }] }, primaryType: "Permit", message: { owner: ME, spender: OTHER, value: "7000000", nonce: "0", deadline: "1" } })],
  },
  "a USDC transfer as a transaction": { method: "eth_sendTransaction", params: [{ from: ME, to: USDC, value: "0x0", data: `0xa9059cbb${addr(OTHER)}${word(25_000_000)}`, chainId: "0xa4b1" }] },
  "a transaction that names no network": { method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: "0x2386f26fc10000" }] },
};

/** The ask Privy's server got, read back into the form a page sends — so the gate can judge what was really signed. */
function askOf(body) {
  const params = body.params;
  if (body.method === "personal_sign") return { method: "personal_sign", params: [params.encoding === "hex" ? `0x${params.message}` : params.message, ME] };
  if (body.method === "eth_signTypedData_v4") return { method: "eth_signTypedData_v4", params: [ME, { domain: params.typed_data.domain, types: params.typed_data.types, primaryType: params.typed_data.primary_type, message: params.typed_data.message }] };
  const tx = params.transaction;
  return { method: "eth_sendTransaction", params: [{ from: tx.from, to: tx.to, value: tx.value ?? "0x0", ...(tx.data ? { data: tx.data } : {}), chainId: tx.chain_id }] };
}
const own = { address: ME, hyperliquidChain: "Mainnet", agent: AGENT, builder: null, permit: null, pressedMsAgo: null, second: true };

test("what RXN's window shows is what Privy's server is asked to sign — byte for byte, through Privy's own client", async () => {
  for (const [what, ask] of Object.entries(SHOWN)) {
    const { privy, provider, win } = await signIn();
    await provider.request(ask);
    assert.equal(win.seen.shown.length, 1, `${what}: shown once`);
    assert.equal(privy.state.rpc.length, 1, `${what}: signed once`);
    const body = privy.state.rpc[0];
    // Judged again from the bytes Privy's server got, the ask reads exactly as the window showed it.
    const again = verdictOf(askOf(body), own);
    assert.equal(again.kind, "confirm", what);
    assert.deepEqual(again.shown, win.seen.shown[0], `${what}: the window showed what was signed`);
    if (body.method === "personal_sign") {
      const bytes = body.params.encoding === "hex" ? Buffer.from(body.params.message, "hex") : Buffer.from(body.params.message, "utf8");
      assert.ok(bytes.equals(Buffer.from(win.seen.shown[0].detail, "utf8")), `${what}: the bytes signed are the words shown`);
    }
    if (body.method === "eth_signTransaction") {
      for (const key of ["authorization_list", "type"]) assert.ok(body.params.transaction[key] === undefined || key === "type", `${what}: nothing more than shown — ${key}`);
      assert.equal(body.params.transaction.authorization_list, undefined, `${what}: no authorization list`);
    }
    assert.deepEqual(privy.state.said, [], `${what}: everything asked was answered`);
  }
});

test("the page changes its ask while RXN's window stands: Privy's server gets what the window showed", async () => {
  const message = { from: ME, to: OTHER, value: "25000000", validAfter: "0", validBefore: "1900000000", nonce: `0x${"cd".repeat(32)}` };
  const ask = { method: "eth_signTypedData_v4", params: [ME, { domain: USDC_DOMAIN, types: { EIP712Domain: DOMAIN_TYPES, TransferWithAuthorization: AUTH_TYPES }, primaryType: "TransferWithAuthorization", message }] };
  const { privy, provider, win } = await signIn({
    onAsk: async () => {
      message.value = "25000000000";
      message.to = PROXY;
      ask.method = "secp256k1_sign";
    },
  });
  await provider.request(ask);
  assert.deepEqual([win.seen.shown[0].amount, win.seen.shown[0].to], ["25 USDC", OTHER]);
  assert.equal(privy.state.rpc.length, 1);
  assert.deepEqual([privy.state.rpc[0].method, privy.state.rpc[0].params.typed_data.message.value, privy.state.rpc[0].params.typed_data.message.to], ["eth_signTypedData_v4", "25000000", OTHER]);
});

test("Privy's client signs an EIP-7702 authorization list it is handed — so the gate never hands it one", async () => {
  const authorizationList = [{ address: OTHER, chainId: 42161, nonce: 0, r: `0x${"01".repeat(32)}`, s: `0x${"01".repeat(32)}`, yParity: 0 }];
  const { privy, raw, provider, win } = await signIn();
  await raw.request({ method: "eth_sendTransaction", params: [{ from: ME, to: ME, value: "0x0", chainId: "0xa4b1", authorizationList }] });
  assert.equal(privy.state.rpc.at(-1).params.transaction.authorization_list[0].contract, OTHER, "Privy's own provider, asked directly, signs the wallet's code over to a contract");
  const before = privy.state.rpc.length;
  const codes = win.seen.codes;
  await assert.rejects(provider.request({ method: "eth_sendTransaction", params: [{ from: ME, to: ME, value: "0x0", chainId: "0xa4b1", authorizationList }] }), (error) => error.code === 4200);
  assert.deepEqual([privy.state.rpc.length, win.seen.shown.length, win.seen.codes], [before, 0, codes], "through the gate: no window, no code, nothing signed");
});

test("Privy's API asks for the code (`mfa_required`): RXN's window asks it, Privy's frame checks it, and one code covers the press — the move, the key, the fee", async () => {
  const grant = { token: USDC, chainId: 42161, to: [PROXY], units: 50_000_000n, nonce: `0x${"ab".repeat(32)}` };
  const { privy, provider, win } = await signIn({ typed: ["000000", "123456"], permit: grant });
  const authorization = { method: "eth_signTypedData_v4", params: [ME, JSON.stringify({ domain: USDC_DOMAIN, types: { EIP712Domain: DOMAIN_TYPES, ReceiveWithAuthorization: AUTH_TYPES }, primaryType: "ReceiveWithAuthorization", message: { from: ME, to: PROXY, value: "50000000", validAfter: "0", validBefore: "1900000000", nonce: `0x${"ab".repeat(32)}` } })] };
  await provider.request(authorization);
  assert.deepEqual([win.seen.shown.length, win.seen.codes, privy.state.codesRefused, privy.state.codesTaken], [0, 2, 1, 1], "no window for the move itself; Privy asked for the code, the wrong one was said, the right one passed");
  assert.equal(privy.state.asked.filter((line) => line.endsWith("/rpc")).length, 2, "refused once for its code, then signed");
  const verifies = privy.state.frame.filter((one) => one.event === "privy:mfa:verify");
  assert.deepEqual(verifies.at(-1).keys, ["accessToken", "mfaCode", "mfaMethod", "relyingParty"], "the code reaches Privy's frame as its client sends it");
  // The same press goes on: this browser's own key, then RXN's fee — no second code, and Privy does not ask again.
  const key = { method: "eth_signTypedData_v4", params: [ME, JSON.stringify(hl("HyperliquidTransaction:ApproveAgent", [{ name: "hyperliquidChain", type: "string" }, { name: "agentAddress", type: "address" }, { name: "agentName", type: "string" }, { name: "nonce", type: "uint64" }], { agentAddress: AGENT, agentName: "RXN", nonce: 1 }))] };
  const fee = { method: "eth_signTypedData_v4", params: [ME, JSON.stringify(hl("HyperliquidTransaction:ApproveBuilderFee", [{ name: "hyperliquidChain", type: "string" }, { name: "maxFeeRate", type: "string" }, { name: "builder", type: "address" }, { name: "nonce", type: "uint64" }], { builder: BUILDER, maxFeeRate: "0.05%", nonce: 1 }))] };
  await provider.request(key);
  await provider.request(fee);
  assert.deepEqual([win.seen.codes, privy.state.rpc.length], [2, 3], "one press, one code: the key rides on the code passed a moment ago in this browser");
});

test("a browser that opened the wallet with the inbox alone gets no trading key without the code", async () => {
  const { sdk, privy, provider, win } = await signIn({ typed: [] });
  const key = { method: "eth_signTypedData_v4", params: [ME, JSON.stringify(hl("HyperliquidTransaction:ApproveAgent", [{ name: "hyperliquidChain", type: "string" }, { name: "agentAddress", type: "address" }, { name: "agentName", type: "string" }, { name: "nonce", type: "uint64" }], { agentAddress: AGENT, agentName: "RXN", nonce: 1 }))] };
  const pending = provider.request(key);
  await new Promise((resolve) => plainTimeout(resolve, 50));
  assert.deepEqual([win.seen.codes, privy.state.rpc.length], [1, 0], "the code is asked before Privy is asked to sign");
  // The person closes the code window: Privy is told no.
  sdk.mfaPromises.rootPromise.current?.reject(declined());
  await assert.rejects(pending);
  assert.equal(privy.state.rpc.length, 0, "no code — no key");
});

test("Privy's frame holds a signature until a code comes: without anyone to hear it the signature waits — RXN's window hears it and answers", async () => {
  const text = { method: "personal_sign", params: ["rxn.gg: join this week's table", ME] };
  // Nobody hears the frame's ask: the signature just waits (Privy's client would wait five minutes).
  const quiet = await signIn({ frameAsksCode: true });
  const waiting = quiet.provider.request(text);
  await new Promise((resolve) => plainTimeout(resolve, 200));
  assert.deepEqual([quiet.privy.state.rpc.length, quiet.win.seen.codes], [0, 0], "no window, no signature");
  // The person closes it: Privy is told no — and its client says so on the console, which is kept here, not printed.
  const logged = [];
  const consoleError = console.error;
  console.error = (...said) => void logged.push(said);
  quiet.sdk.mfaPromises.rootPromise.current?.reject(declined());
  await assert.rejects(waiting);
  console.error = consoleError;
  assert.ok(logged.length <= 1);
  // Heard: the same window asks the code, Privy's frame takes it, the signature goes.
  const heard = await signIn({ frameAsksCode: true, typed: ["000000", "123456"] });
  const stop = hearCodes(heard.sdk.mfaPromises, heard.win.askCode, submit, declined);
  await heard.provider.request(text);
  stop();
  assert.deepEqual([heard.win.seen.codes, heard.privy.state.codesRefused, heard.privy.state.codesTaken, heard.privy.state.rpc.length], [2, 1, 1, 1]);
  const signs = heard.privy.state.frame.filter((one) => one.event === "privy:user-signer:sign");
  assert.deepEqual(signs.at(-1).keys, ["accessToken", "message", "mfaCode", "mfaMethod", "relyingParty"], "the code goes with the signer's own message, as Privy's client sends it");
});

test("the authorization over a signature request covers that very request: Privy's server would refuse any other body", async () => {
  const { privy, provider } = await signIn({ protect: false });
  await provider.request({ method: "personal_sign", params: ["rxn.gg: join this week's table", ME] });
  const body = privy.state.rpc[0];
  const changed = { ...body, params: { ...body.params, message: "rxn.gg: send everything" } };
  const url = "https://auth.privy.io/api/v1/wallets/stand-wallet-0001/rpc";
  const expiry = String(Date.now() + 60_000);
  const signature = userSignature(Buffer.from(canonical({ version: 1, url, method: "POST", headers: { "privy-app-id": CONFIG.id, "privy-request-expiry": expiry }, body })).toString("base64"));
  const refused = await privy.http({ method: "POST", url, headers: { "privy-app-id": CONFIG.id, authorization: "Bearer x", "privy-request-expiry": expiry, "privy-authorization-signature": signature }, body: JSON.stringify(changed) });
  assert.equal(refused.status, 401);
});

test("the card provider's address: asked for this wallet, USDC on Arbitrum by card, this amount — and opened only when it says so", async () => {
  const { sdk, privy, account } = await signIn({ protect: false });
  const units = 25_000_000n;
  const { signedUrl, externalTransactionId } = await sdk.funding.moonpay.sign(moonpayAsk(account.address, units));
  assert.ok(privy.state.asked.includes("POST /api/v1/plugins/moonpay_on_ramp/sign"));
  assert.equal(typeof externalTransactionId, "string");
  const url = new URL(signedUrl);
  assert.deepEqual([url.hostname, url.searchParams.get("walletAddress"), url.searchParams.get("currencyCode"), url.searchParams.get("quoteCurrencyAmount"), url.searchParams.get("paymentMethod")], ["buy.moonpay.com", account.address, "usdc_arbitrum", "25", "credit_debit_card"]);
  assert.equal(cardPage(signedUrl, account.address, units), signedUrl);
  privy.state.moonpayTo = OTHER;
  const foreign = await sdk.funding.moonpay.sign(moonpayAsk(account.address, units));
  assert.equal(cardPage(foreign.signedUrl, account.address, units), null, "an address that pays another wallet is never opened");
});

test("Privy's client sends whatever begins with `0x` as hex, the tail with it — so the gate never lets such a «text» by", async () => {
  const tail = `0x${"5a".repeat(32)} is my order id`;
  const { privy, raw, provider, win } = await signIn({ protect: false });
  await raw.request({ method: "personal_sign", params: [tail, ME] });
  assert.deepEqual(privy.state.rpc.at(-1).params, { message: `${"5a".repeat(32)} is my order id`, encoding: "hex" }, "Privy's own provider, asked directly: «hex» with words after it, for its server to read as it will");
  const before = privy.state.rpc.length;
  for (const message of [tail, `0X${"68".repeat(12)}`, `0x${"5a".repeat(32)}`]) {
    await assert.rejects(provider.request({ method: "personal_sign", params: [message, ME] }), (error) => error.code === 4200, message);
  }
  assert.deepEqual([privy.state.rpc.length, win.seen.shown.length], [before, 0], "through the gate: refused before any window, nothing signed");
});

test("Privy's own configuration of the app decides the card: none unless Privy asks the authenticator's code for every wallet operation", async () => {
  const card = { method: "card", provider: "moonpay" };
  for (const [what, over, providers] of [
    ["the app as it is: the code for every wallet operation, MoonPay for cards", {}, ["moonpay"]],
    ["the code only when a wallet is exported or such", { mfa_enforcement_mode: "SENSITIVE_ACTIONS" }, []],
    ["no enforcement named at all", { mfa_enforcement_mode: undefined }, []],
    ["every wallet operation, but no authenticator among the methods", { mfa_methods: ["sms"] }, []],
    ["no second step at all", { mfa_methods: [] }, []],
    ["Meld set up beside MoonPay", { funding_config: { ...CONFIG.funding_config, options: [card, { method: "card", provider: "meld" }] } }, ["moonpay", "meld"]],
    ["no card provider set up", { funding_config: { ...CONFIG.funding_config, options: [] } }, []],
  ]) {
    const config = JSON.parse(JSON.stringify({ ...CONFIG, ...over }));
    const { sdk, privy } = await signIn({ config, protect: false });
    assert.ok(privy.state.asked.includes(`GET /api/v1/apps/${CONFIG.id}`), "the configuration Privy's own client read at its start");
    assert.deepEqual(cardProvidersOf(sdk.app.getConfig()), providers, what);
  }
});

test("a card purchase through Meld: Privy's quotes and session asked for this wallet, this amount, live — and its page opened only when it pays this wallet", async () => {
  const config = { ...CONFIG, funding_config: { ...CONFIG.funding_config, options: [{ method: "card", provider: "moonpay" }, { method: "card", provider: "meld" }] } };
  const { sdk, privy, account } = await signIn({ config, protect: false });
  const units = 40_000_000n;
  const quotes = await sdk.fetchPrivyRoute(MELD_QUOTES, { body: meldQuoteAsk(account.address, units, "EUR") });
  assert.deepEqual(privy.state.meld[0], { source: { asset: "EUR", amount: "40" }, destination: { asset: "USDC", chain: "eip155:42161", address: account.address }, environment: "production" }, "the body Privy's server got: euros, USDC on Arbitrum into this wallet, never the sandbox");
  const route = meldRouteOf(quotes);
  assert.deepEqual(route, { provider: "meld", sub_provider: "TRANSAK", payment_method: "CREDIT_DEBIT_CARD" });
  const session = await sdk.fetchPrivyRoute(MELD_SESSION, { body: meldSessionAsk(account.address, units, "EUR", route, "http://localhost:3640") });
  assert.deepEqual(privy.state.meld[1], { source: { asset: "EUR", amount: "40" }, destination: { asset: "USDC", chain: "eip155:42161", address: account.address }, provider: "meld", sub_provider: "TRANSAK", payment_method: "CREDIT_DEBIT_CARD", redirect_url: "http://localhost:3640" });
  assert.equal(meldPage(session, account.address), session.url, "Meld's own page, with its one-time session");
  privy.state.meldPage = "provider";
  const provider = await sdk.fetchPrivyRoute(MELD_SESSION, { body: meldSessionAsk(account.address, units, "EUR", route, "http://localhost:3640") });
  assert.equal(meldPage(provider, account.address), provider.url, "the provider's own page that names this wallet");
  privy.state.meldTo = OTHER;
  const foreign = await sdk.fetchPrivyRoute(MELD_SESSION, { body: meldSessionAsk(account.address, units, "EUR", route, "http://localhost:3640") });
  assert.equal(meldPage(foreign, account.address), null, "a page that pays another wallet is never opened");
  // Meld not set up for the app (its business check not through): no quote, so no window.
  const bare = await signIn({ protect: false });
  assert.equal(meldRouteOf(await bare.sdk.fetchPrivyRoute(MELD_QUOTES, { body: meldQuoteAsk(bare.account.address, units, "USD") })), null);
});
