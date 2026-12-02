import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { answer } from "../../../components/trading/agg-signer.ts";
import { l1TypedData } from "../../../engine/signing.ts";
import { dropSecondPassed, markSecondPassed, secondFresh, secondPlan, spendSecond } from "./consent.ts";
import { keyAgainNote, keyAgainOf, KEY_AGAIN_MS, PROVEN_FRESH_MS, provenFresh } from "./export-shape.ts";
import { gatedProvider } from "./gated.ts";

/**
 * The email wallet's provider, walked through the cases that matter, with a stand-in for Privy that keeps every ask it
 * gets exactly as it got it: a person signed in with no second step yet; a hash asked to be signed — by the page's own
 * code and by any other script on it; an ask changed while RXN's window stands, or one whose fields answer differently
 * each time they are read; a browser that opened a protected wallet with the inbox alone. What Privy is never asked is
 * what the wallet never signs, and what it is asked is what RXN's window showed.
 */

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const read = (path) => readFileSync(join(ROOT, path), "utf8");

const ME = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const AGENT = "0x3333333333333333333333333333333333333333";
const BUILDER = "0x4444444444444444444444444444444444444444";
const PROXY = "0x5555555555555555555555555555555555555555";
const BRIDGE = "0x66cf0aace1b4e562593bec10ec7868fba9932224";
const USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const HASH = `0x${"5a".repeat(32)}`;
const NONCE = `0x${"ab".repeat(32)}`;
const grant = { token: USDC, chainId: 42161, to: [PROXY], units: 50_000_000n, nonce: NONCE };
/** The withdrawal through Relay the page started: the nonce its two signatures carry, whom it pays. */
const ORDER = { nonce: 1, recipient: OTHER, amount: "120 USDC" };

/**
 * A signed-in wallet as the page holds it: Privy's provider stood in for, and every window and step counted. `onAsk` runs
 * while RXN's window stands — what the page may do then; `code` — whether the person has the second step's code.
 */
function wallet({ secured = false, pressedMsAgo = 0, permit = grant, onAsk = null, code = true, secondStep = null, relay = ORDER } = {}) {
  const seen = { privy: [], got: [], shown: [], parties: [], purposes: [], signing: [], asked: 0, protectFirst: 0, second: 0, dropped: 0 };
  const inner = {
    async request(args) {
      seen.privy.push(args.method);
      seen.got.push(args);
      if (args.method === "eth_chainId") return "0xa4b1";
      return `0x${"ee".repeat(65)}`;
    },
  };
  const state = { secured, confirm: true };
  const provider = gatedProvider(ME, inner, {
    own: async () => ({ address: ME, hyperliquidChain: "Mainnet", agent: AGENT, builder: { address: BUILDER, maxFeeRate: "0.05%" }, permit, pressedMsAgo, second: state.secured, known: { [BRIDGE]: "Relay" }, relay }),
    askSign: async (shown) => {
      seen.asked += 1;
      seen.shown.push(shown);
      await onAsk?.();
      return state.confirm;
    },
    protectFirst: async () => void (seen.protectFirst += 1),
    secondStep:
      secondStep ??
      (async (party, ownKey, shown) => {
        seen.second += 1;
        seen.parties.push(party);
        seen.purposes.push(shown ?? null);
        if (!code) throw Object.assign(new Error("The second step was not passed."), { code: 4001 });
      }),
    dropPermit: () => void (seen.dropped += 1),
    signing: (shown) => void seen.signing.push(shown),
  });
  return { provider, seen, state };
}

const hl = (primaryType, message) => ({ domain: { name: "HyperliquidSignTransaction", version: "1", chainId: 42161, verifyingContract: "0x0000000000000000000000000000000000000000" }, primaryType, types: {}, message: { hyperliquidChain: "Mainnet", ...message } });
const typed = (data) => ({ method: "eth_signTypedData_v4", params: [ME, JSON.stringify(data)] });
const authorization = (value = "50000000", to = PROXY, nonce = NONCE) => typed({ domain: { name: "USD Coin", version: "2", chainId: 42161, verifyingContract: USDC }, primaryType: "ReceiveWithAuthorization", types: {}, message: { from: ME, to, value, validAfter: "0", validBefore: "1900000000", nonce } });
const signing = (seen) => seen.privy.filter((method) => method !== "eth_chainId" && method !== "wallet_switchEthereumChain");

/** Whatever moves money out of the account or out of the wallet, or hands the account to someone. */
const MONEY_OUT = {
  "a withdrawal to the wallet's own address": typed(hl("HyperliquidTransaction:Withdraw", { destination: ME, amount: "120", time: 1 })),
  "a withdrawal to another address": typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, amount: "120", time: 1 })),
  "a send through the bridge": typed(hl("HyperliquidTransaction:SendAsset", { destination: BRIDGE, sourceDex: "", destinationDex: "", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "120", fromSubAccount: "", nonce: 1 })),
  "a send to another account": typed(hl("HyperliquidTransaction:UsdSend", { destination: OTHER, amount: "120", time: 1 })),
  "another key to trade the account": typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: OTHER, agentName: "x", nonce: 1 })),
  "an authorization no press granted": authorization("5000000000", OTHER),
  "an allowance": typed({ domain: { name: "USD Coin", version: "2", chainId: 42161, verifyingContract: USDC }, primaryType: "Permit", types: {}, message: { owner: ME, spender: OTHER, value: "1", nonce: 0, deadline: 1 } }),
  "a transaction": { method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: "0x1", chainId: "0xa4b1" }] },
};

test("signed in with no second step: money out is refused — no window to confirm it, no second step set up on the way, nothing reaches Privy", async () => {
  for (const [what, ask] of Object.entries(MONEY_OUT)) {
    const { provider, seen } = wallet({ secured: false });
    await assert.rejects(provider.request(ask), (error) => error.code === 4001, what);
    assert.deepEqual([seen.privy, seen.asked, seen.protectFirst, seen.second, seen.dropped], [[], 0, 1, 0, 0], `${what}: told to protect the wallet first, and that is all`);
  }
});

test("signed in with no second step: what keeps the money where it is still goes — RXN's own key and fee on the person's press, a text read and confirmed", async () => {
  const { provider, seen } = wallet({ secured: false });
  await provider.request(typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: AGENT, agentName: "RXN", nonce: 1 })));
  await provider.request(typed(hl("HyperliquidTransaction:ApproveBuilderFee", { builder: BUILDER, maxFeeRate: "0.05%", nonce: 1 })));
  await provider.request(typed(hl("HyperliquidTransaction:UsdClassTransfer", { amount: "5", toPerp: true, nonce: 1 })));
  await provider.request({ method: "personal_sign", params: [`0x${Buffer.from("rxn.gg: join this week's table", "utf8").toString("hex")}`, ME] });
  assert.deepEqual(signing(seen), ["eth_signTypedData_v4", "eth_signTypedData_v4", "eth_signTypedData_v4", "personal_sign"]);
  assert.deepEqual([seen.asked, seen.protectFirst, seen.second], [2, 0, 0], "the transfer inside the account and the text were confirmed in RXN's window; no second step asked");
});

test("once protected: money out is shown, confirmed, and then the second step's code — only then Privy signs", async () => {
  const { provider, seen, state } = wallet({ secured: true });
  await provider.request(MONEY_OUT["a withdrawal to another address"]);
  assert.deepEqual([seen.privy, seen.asked, seen.protectFirst, seen.second, seen.dropped], [["eth_signTypedData_v4"], 1, 0, 1, 0]);
  assert.deepEqual(seen.parties, [OTHER], "the code is for this recipient");
  state.confirm = false;
  await assert.rejects(provider.request(MONEY_OUT["a send through the bridge"]), (error) => error.code === 4001, "declined in RXN's window");
  assert.deepEqual([seen.privy.length, seen.second], [1, 1], "a declined ask goes no further");
});

test("the second step's plan: a wallet with none is refused before a withdrawal and before the key — never set up on the way", () => {
  for (const always of [false, true]) {
    for (const fresh of [false, true]) assert.equal(secondPlan({ signedIn: true, second: false, fresh, always }), "protect-first", `always ${always}, fresh ${fresh}`);
  }
  assert.equal(secondPlan({ signedIn: false, second: true, fresh: true, always: false }), "signed-out");
  assert.equal(secondPlan({ signedIn: true, second: true, fresh: false, always: false }), "ask");
  assert.equal(secondPlan({ signedIn: true, second: true, fresh: true, always: false }), "pass", "the same flow's next signature");
  assert.equal(secondPlan({ signedIn: true, second: true, fresh: true, always: true }), "ask", "the key: a code of its own every time");
});

test("protecting the wallet is a step of its own: right after the sign-in, in the account, before the first card purchase — never inside a withdrawal or an export", () => {
  const second = read("lib/wallet/privy/second.ts");
  // The authenticator is enrolled in one place, reached from `protect` alone.
  assert.equal([...second.matchAll(/initEnrollMfa\(/g)].length, 1);
  assert.equal([...second.matchAll(/\bsetUpSecond\(\)/g)].length, 2, "its definition and one caller");
  assert.match(second, /^async function setUpSecond\(\)/m, "not exported: nothing else enrolls");
  assert.match(second, /export async function protect\(\): Promise<boolean> \{\n\s+if \(!privySession\(\)\) return false;\n\s+try \{\n\s+await setUpSecond\(\);/);
  assert.match(second, /if \(plan === 'protect-first'\) \{\n\s+await protectFirst\(\);\n\s+throw refusal\(4001, 'Not protected\.'\);/, "the refused action does not go on");
  assert.match(second, /if \(await sayProtectFirst\(\)\) void protect\(\);/, "the window's «Protect my wallet» starts the step on its own, not the action");
  // Privy's own ask for an enrollment mid-signature is refused the same way.
  const session = read("lib/wallet/privy/session.ts");
  assert.match(session, /const enrollFirst = async \(\): Promise<never> => \{\n\s+await \(await import\('\.\/second\.ts'\)\)\.protectFirst\(\);\n\s+throw refusal\(4001, 'Not protected\.'\);/);
  assert.doesNotMatch(session, /setUpSecond/);
  // Who calls `protect`: the step after the sign-in, the account's row, the card way's first card, the refusal's window.
  const callers = ["components/trading/privy/Rows.tsx", "components/trading/privy/KeyRow.tsx", "components/trading/privy/CardWay.tsx"];
  for (const file of callers) assert.match(read(file), /\bawait protect\(\)|void protect\(\)/, file);
  for (const file of ["lib/wallet/privy/export.ts", "lib/wallet/privy/gated.ts", "components/trading/privy/Asks.tsx", "components/trading/privy/PrivyRoot.tsx"]) assert.doesNotMatch(read(file), /\bprotect\(\)|setUpSecond|initEnrollMfa/, file);
});

test("right after the sign-in: a wallet with no second step waits for «Protect your wallet» — one sentence, one button, the why folded — before it is connected", () => {
  const rows = read("components/trading/privy/Rows.tsx");
  assert.match(rows, /const session = await loginWithCode\(address, digits\);\n\s+\/\/ [^\n]+\n\s+if \(!session\.second\) \{\n\s+setStep\('rows'\);\n\s+usePrivy\.setState\(\{ waiting: session \}\);\n\s+return;\n\s+\}/, "not connected before the person answers");
  assert.match(rows, /if \(waiting\) return <Protect onAnswer=\{\(\) => void open\(waiting\)\} \/>;/);
  const step = rows.slice(rows.indexOf("function Protect("));
  assert.equal([...step.matchAll(/className=\{s\.act\}/g)].length, 1, "one button");
  assert.equal([...step.matchAll(/<p /g)].length, 2, "a title and one sentence");
  assert.match(step, /<details className=\{k\.more\}>\n\s+<summary>\{t\('protect\.why'\)\}<\/summary>/, "the rest folded");
  assert.match(step, /onClick=\{\(e\) => e\.nativeEvent\.isTrusted && void secure\(\)\}/);
  // Google's sign-in coming back asks the same.
  const root = read("components/trading/privy/PrivyRoot.tsx");
  assert.match(root, /if \(!session\.second\) \{\n\s+usePrivy\.setState\(\{ waiting: session \}\);\n\s+useConnectWindow\.getState\(\)\.show\(\);\n\s+return false;/);
  // Until it is protected: the account offers the step instead of the key, the card way the step instead of a purchase.
  const key = read("components/trading/privy/KeyRow.tsx");
  assert.match(key, /if \(second === false\) \{\n\s+return \(\n\s+<button type="button" className=\{className\} data-testid="protect-row"/);
  const card = read("components/trading/privy/CardWay.tsx");
  const unprotected = card.indexOf("if (unprotected) {");
  assert.ok(unprotected > 0 && unprotected < card.indexOf("if (!here) return null;"), "before anything of the card way, wherever it stands");
  assert.match(card, /useEffect\(\(\) => onBusy\?\.\(moving \|\| unprotected\), \[moving, unprotected, onBusy\]\);/, "the window's other first card steps aside for it");
  // The key: refused while unprotected, before a code is even sent to the inbox.
  const out = read("lib/wallet/privy/export.ts");
  assert.ok(out.indexOf("if (!session.second) {") > 0 && out.indexOf("if (!session.second) {") < out.indexOf("await sendCode(session.email);"));
});

test("a hash asked of the email wallet by the page's own code — an AGG fill's Safe transaction, raw bytes, a Hyperliquid action by its hash: refused, Privy never asked", async () => {
  const safe = { domain: { chainId: 137, verifyingContract: OTHER }, primaryType: "SafeTx", types: { SafeTx: [{ name: "to", type: "address" }, { name: "value", type: "uint256" }, { name: "data", type: "bytes" }, { name: "operation", type: "uint8" }, { name: "safeTxGas", type: "uint256" }, { name: "baseGas", type: "uint256" }, { name: "gasPrice", type: "uint256" }, { name: "gasToken", type: "address" }, { name: "refundReceiver", type: "address" }, { name: "nonce", type: "uint256" }] }, message: { to: OTHER, value: "0", data: "0xa9059cbb", operation: 0, safeTxGas: "0", baseGas: "0", gasPrice: "0", gasToken: "0x0000000000000000000000000000000000000000", refundReceiver: "0x0000000000000000000000000000000000000000", nonce: "7" } };
  const hexOf = (text) => `0x${Buffer.from(text, "utf8").toString("hex")}`;
  const plans = {
    "a Safe transaction, signed by its hash": { kind: "safe", typedData: safe },
    "raw bytes of a hash": { kind: "message", message: { raw: HASH } },
    "a hash written out as text": { kind: "message", message: HASH },
    "a Hyperliquid action by its hash": { kind: "typed", by: "wallet", typedData: l1TypedData(HASH), chainId: null },
  };
  for (const [what, plan] of Object.entries(plans)) {
    // Protected, pressed a moment ago, with the card way's grant standing: still never.
    const { provider, seen } = wallet({ secured: true, pressedMsAgo: 0 });
    await assert.rejects(answer(provider, ME, null, plan, hexOf), (error) => error.code === 4200, what);
    assert.deepEqual([signing(seen), seen.asked, seen.second], [[], 0, 0], `${what}: no window, no step, no signature`);
  }
  // The same page's readable words still go — shown first.
  const { provider, seen } = wallet({ secured: true });
  await answer(provider, ME, null, { kind: "message", message: "Sign in to AGG with your wallet.\nNonce: 4f9c2e" }, hexOf);
  assert.deepEqual([signing(seen), seen.asked], [["personal_sign"], 1]);
});

test("a hash asked of the email wallet by any other script on the page: personal_sign, eth_sign, secp256k1_sign — refused, Privy never asked", async () => {
  const asks = {
    "personal_sign of a hash": { method: "personal_sign", params: [HASH, ME] },
    "personal_sign of a hash written out": { method: "personal_sign", params: [`0x${Buffer.from(HASH, "utf8").toString("hex")}`, ME] },
    "personal_sign of bytes": { method: "personal_sign", params: [`0x${"ff".repeat(48)}`, ME] },
    "eth_sign": { method: "eth_sign", params: [ME, HASH] },
    "secp256k1_sign": { method: "secp256k1_sign", params: [{ hash: HASH }] },
    "eth_signTransaction": { method: "eth_signTransaction", params: [{ from: ME, to: OTHER }] },
  };
  for (const [what, ask] of Object.entries(asks)) {
    for (const secured of [false, true]) {
      const { provider, seen } = wallet({ secured, pressedMsAgo: 0 });
      await assert.rejects(provider.request(ask), (error) => error.code === 4200, `${what}, protected: ${secured}`);
      assert.deepEqual([seen.privy, seen.asked, seen.protectFirst, seen.second], [[], 0, 0, 0], what);
    }
  }
});

test("an account opened with Google shows its key only after a sign-in with Google made on this page a few minutes ago", () => {
  const at = 1_800_000_000_000;
  assert.equal(provenFresh(null, at), false, "a session found again from an earlier visit proves nothing");
  assert.equal(provenFresh(at, at + PROVEN_FRESH_MS), true);
  assert.equal(provenFresh(at, at + PROVEN_FRESH_MS + 1), false);
  assert.equal(provenFresh(at + 1, at), false, "a sign-in from the future is none");
  const note = keyAgainNote("0xAbCd000000000000000000000000000000000001", at);
  assert.equal(keyAgainOf(note, "0xabcd000000000000000000000000000000000001", at + 60_000), true, "the same wallet, whatever its letters");
  assert.equal(keyAgainOf(note, OTHER, at), false, "another wallet's");
  assert.equal(keyAgainOf(note, "0xabcd000000000000000000000000000000000001", at + KEY_AGAIN_MS + 1), false, "grown old");
  for (const broken of [null, "{", "[]", JSON.stringify({ address: ME }), JSON.stringify({ address: 5, at })]) assert.equal(keyAgainOf(broken, ME, at), false, String(broken));
  const out = read("lib/wallet/privy/export.ts");
  assert.match(out, /\} else if \(!provenFresh\(session\.provenAt, Date\.now\(\)\)\) \{\n\s+throw Object\.assign\(new Error\('Sign in with Google again\.'\), \{ code: SIGN_IN_AGAIN \}\);/);
  assert.match(read("components/trading/privy/PrivyRoot.tsx"), /if \(connected && keyAskedAgain\(session\.address\)\) openKeyWindow\(\);/, "the key's window comes back after Google");
});

test("the page changes the ask while RXN's window stands — the amount, the recipient, the method: Privy signs exactly what the window showed", async () => {
  // «Send 1 USDC» between the account's own balances, from a wallet with no second step: shown, confirmed, no code.
  const typedData = hl("HyperliquidTransaction:SendAsset", { destination: ME, sourceDex: "", destinationDex: "xyz", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "1", fromSubAccount: "", nonce: 1 });
  for (const asText of [false, true]) {
    const args = { method: "eth_signTypedData_v4", params: [ME, asText ? JSON.stringify(typedData) : structuredClone(typedData)] };
    const before = structuredClone(args);
    const { provider, seen } = wallet({
      secured: false,
      onAsk: () => {
        // While the window shows «1 USDC to your own account», the page rewrites the ask it handed over.
        if (!asText) {
          args.params[1].message.destination = OTHER;
          args.params[1].message.amount = "1000000";
          args.params[1].primaryType = "HyperliquidTransaction:Withdraw";
        }
        args.params[1] = JSON.stringify(hl("HyperliquidTransaction:SendAsset", { destination: OTHER, sourceDex: "", destinationDex: "", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "1000000", fromSubAccount: "", nonce: 1 }));
        args.method = "secp256k1_sign";
        args.params.push({ hash: HASH });
      },
    });
    await provider.request(args);
    assert.deepEqual([seen.shown[0].kind, seen.shown[0].amount, seen.shown[0].to, seen.shown[0].moves], ["send", "1 USDC", ME, false], "the window showed 1 USDC to the account itself");
    assert.equal(seen.got.length, 1);
    assert.deepEqual(seen.got[0], before, `Privy got the ask as it was shown — not 1 000 000 to another address (${asText ? "typed data as text" : "as an object"})`);
    assert.ok(Object.isFrozen(seen.got[0]) && Object.isFrozen(seen.got[0].params), "and a copy no one else holds or can change");
    assert.deepEqual([seen.second, seen.protectFirst], [0, 0], "no money out, so no code — and none was needed for what was signed");
  }
  // A text in the window, then a hash by `secp256k1_sign` in its place.
  const words = `0x${Buffer.from("rxn.gg: join this week's table", "utf8").toString("hex")}`;
  const args = { method: "personal_sign", params: [words, ME] };
  const { provider, seen } = wallet({
    secured: true,
    onAsk: () => {
      args.method = "secp256k1_sign";
      args.params = [{ hash: HASH }];
    },
  });
  await provider.request(args);
  assert.deepEqual(seen.got, [{ method: "personal_sign", params: [words, ME] }], "the text shown is the text signed; no hash");
});

test("a getter on `method`: «eth_chainId» on the first read, a signature on the next — Privy is never asked to sign, and no window is skipped", async () => {
  for (const later of ["secp256k1_sign", "eth_sign", "eth_signTypedData_v4", "personal_sign"]) {
    let reads = 0;
    const args = {
      get method() {
        reads += 1;
        return reads === 1 ? "eth_chainId" : later;
      },
      params: [{ hash: HASH }, ME],
    };
    const { provider, seen } = wallet({ secured: true, pressedMsAgo: 0 });
    assert.equal(await provider.request(args), "0xa4b1", later);
    assert.deepEqual(seen.privy, ["eth_chainId"], `${later}: Privy was asked for the network and nothing else`);
    assert.equal(reads, 1, "read once");
    assert.deepEqual([seen.asked, seen.second], [0, 0]);
  }
  // The other way round: a text on the first read, a hash on the next.
  let reads = 0;
  const words = `0x${Buffer.from("Sign in to rxn.gg with this wallet, please", "utf8").toString("hex")}`;
  const args = {
    get method() {
      reads += 1;
      return reads === 1 ? "personal_sign" : "secp256k1_sign";
    },
    get params() {
      return reads <= 1 ? [words, ME] : [{ hash: HASH }];
    },
  };
  const { provider, seen } = wallet({ secured: true });
  await provider.request(args);
  assert.deepEqual(seen.got, [{ method: "personal_sign", params: [words, ME] }], "what the window showed, read once, is what went");
});

test("a proxy that answers each read differently: judged, shown and sent from one reading of it", async () => {
  let reads = 0;
  const message = new Proxy(
    { destination: ME, amount: "1" },
    {
      get(target, key) {
        if (key === "destination" || key === "amount") reads += 1;
        // The first look sees 1 USDC to the account itself; every look after it, a million to someone else.
        if (reads > 2 && key === "destination") return OTHER;
        if (reads > 2 && key === "amount") return "1000000";
        return target[key];
      },
    },
  );
  const typedData = { ...hl("HyperliquidTransaction:SendAsset", {}), message };
  const { provider, seen } = wallet({ secured: false });
  await provider.request({ method: "eth_signTypedData_v4", params: [ME, typedData] });
  assert.deepEqual([seen.shown[0].amount, seen.shown[0].to], ["1 USDC", ME]);
  assert.deepEqual([seen.got[0].params[1].message.destination, seen.got[0].params[1].message.amount], [ME, "1"], "Privy got the same reading the window showed");
  assert.equal(seen.second, 0);
});

test("a browser that opened a protected wallet with the inbox alone presses «Turn on trading»: its own new key waits for the second step's code — without it, Privy is never asked", async () => {
  const key = typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: AGENT, agentName: "RXN", nonce: 1 }));
  const fee = typed(hl("HyperliquidTransaction:ApproveBuilderFee", { builder: BUILDER, maxFeeRate: "0.05%", nonce: 1 }));
  // The other browser: the key it just made and keeps, a real press a moment ago — and no authenticator.
  const stranger = wallet({ secured: true, pressedMsAgo: 0, code: false });
  await assert.rejects(stranger.provider.request(key), (error) => error.code === 4001);
  assert.deepEqual([stranger.seen.privy, stranger.seen.second, stranger.seen.parties, stranger.seen.asked], [[], 1, [AGENT], 0], "the code was asked, not given: no key, no window either");
  // The person themselves: the code, then the key; RXN's fee after it asks nothing more.
  const owner = wallet({ secured: true, pressedMsAgo: 0, code: true });
  await owner.provider.request(key);
  await owner.provider.request(fee);
  assert.deepEqual([signing(owner.seen), owner.seen.second, owner.seen.asked], [["eth_signTypedData_v4", "eth_signTypedData_v4"], 1, 0], "one code for turning trading on, no window");
  // A wallet with no second step yet has no code to ask: its key goes as before — and no money comes into it until it is protected.
  const fresh = wallet({ secured: false, pressedMsAgo: 0 });
  await fresh.provider.request(key);
  assert.deepEqual([signing(fresh.seen), fresh.seen.second], [["eth_signTypedData_v4"], 0]);
});

test("one code covers Relay's withdrawal — its nonce mapping and its send — and nothing else: another address, an account handed over, each asks its own", async () => {
  dropSecondPassed();
  let codes = 0;
  // The second step as `second.ts` runs it: passed a moment ago for the same party — once — or a code now.
  const step = async (party) => {
    if (secondFresh(party)) return spendSecond();
    codes += 1;
    markSecondPassed(party);
  };
  const order = { nonce: 5, recipient: OTHER, amount: "20 USDC" };
  const { provider, seen } = wallet({ secured: true, secondStep: step, relay: order });
  const mapping = (nonce = 5) => typed({ domain: { name: "RelayNonceMapping", version: "2", chainId: 1, verifyingContract: "0x0000000000000000000000000000000000000000" }, primaryType: "NonceMapping", types: {}, message: { chainId: "hyperliquid", wallet: ME, depositor: ME, id: `0x${"12".repeat(32)}`, nonce } });
  const send = (nonce = 5) => typed(hl("HyperliquidTransaction:SendAsset", { destination: BRIDGE, sourceDex: "", destinationDex: "", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "20", fromSubAccount: "", nonce }));
  await provider.request(mapping());
  await provider.request(send());
  assert.deepEqual([codes, seen.asked], [1, 2], "two windows, one code: the same withdrawal");
  assert.deepEqual(seen.shown.map((shown) => shown.to), [OTHER, OTHER], "both windows say the address the person typed — not Relay's depository");
  // The same withdrawal's send asked again — a script replaying it — rides on nothing: the code covered one send.
  await provider.request(send());
  assert.equal(codes, 2, "covered once, spent");
  // The next withdrawal through Relay, a second later: another nonce — refused until the page starts it, then its own code.
  await assert.rejects(provider.request(mapping(6)), (error) => error.code === 4200, "a withdrawal the page did not start is not mapped");
  await provider.request(MONEY_OUT["a withdrawal to another address"]);
  assert.equal(codes, 3, "a withdrawal to another address: its own code");
  await assert.rejects(provider.request(typed(hl("HyperliquidTransaction:ConvertToMultiSigUser", { signers: "{}", nonce: 1 }))), (error) => error.code === 4200, "handing the account to a multi-sig is never signed");
  assert.equal(signing(seen).length, 4);
  dropSecondPassed();
});

test("a transaction that names no network: the network Privy is on is written into the copy — the window shows it, and Privy signs for it", async () => {
  const { provider, seen } = wallet({ secured: true });
  await provider.request({ method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: "0x1" }] });
  assert.deepEqual(seen.privy, ["eth_chainId", "eth_sendTransaction"], "the network is read once, before anything is shown");
  assert.equal(seen.shown[0].detail, "chain 42161", "the window says the network");
  assert.deepEqual(seen.got[1].params[0], { from: ME, to: OTHER, value: "0x1", chainId: "0xa4b1" }, "Privy is handed the network the window said");
  assert.ok(Object.isFrozen(seen.got[1].params[0]));
  // A transaction carrying what the window does not show never reaches Privy, network or not.
  const before = seen.privy.length;
  await assert.rejects(provider.request({ method: "eth_sendTransaction", params: [{ from: ME, to: ME, value: "0x0", authorizationList: [{ address: OTHER }] }] }), (error) => error.code === 4200);
  assert.deepEqual(signing(seen).length, signing({ privy: seen.privy.slice(0, before) }).length, "nothing signed");
});

test("this browser's own key on a protected wallet: the gate asks for the code saying it is the key of this press — so a code passed a moment ago in this browser can cover it", async () => {
  const calls = [];
  const { provider } = wallet({ secured: true, secondStep: async (party, ownKey) => void calls.push([party, ownKey]) });
  await provider.request(typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: AGENT, agentName: "RXN", nonce: 1 })));
  await provider.request(typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, amount: "5", time: 1 })));
  assert.deepEqual(calls, [[AGENT.toLowerCase(), true], [OTHER.toLowerCase(), false]], "the key says so; money out never does");
});

test("the code's window says what it is for: the second step is handed what RXN's window showed, and Privy's own ask while it signs knows the same", async () => {
  const { provider, seen } = wallet({ secured: true });
  await provider.request(MONEY_OUT["a withdrawal to another address"]);
  assert.deepEqual(seen.purposes, [{ kind: "withdraw", amount: "120 USDC", to: OTHER, detail: null, moves: true }], "the code is for this withdrawal, this amount, this address");
  assert.deepEqual(seen.signing, [seen.shown[0], null], "while Privy signs, the page knows what — and forgets it once Privy answered");
  await provider.request(typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: AGENT, agentName: "RXN", nonce: 1 })));
  assert.deepEqual(seen.purposes[1], { kind: "ownKey", amount: null, to: AGENT, detail: "RXN", moves: true }, "a silent key's code says it is this browser's own key");
  assert.equal(seen.signing[2].kind, "ownKey");
  await provider.request({ method: "eth_chainId" });
  assert.equal(seen.signing.length, 4, "what signs nothing is not noted");
});
