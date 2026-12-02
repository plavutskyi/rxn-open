import { test } from "node:test";
import assert from "node:assert/strict";

import { codeFresh, dropPermit, dropSecondPassed, grantPermit, markCodePassed, markSecondPassed, permitGrant, pressedMsAgo, SECOND_FRESH_MS, secondFresh } from "./consent.ts";
import { PRESS_FRESH_MS, TEXT_MOST, messageText, snapshotOf, typedOf, verdictOf } from "./gate.ts";

/**
 * The email wallet's closed list: what it signs silently, what RXN's own window shows first, and what it never
 * signs — each refusal by its own case. The wallet has no window of its own, so this list is the window.
 */

const ME = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const AGENT = "0x3333333333333333333333333333333333333333";
const BUILDER = "0x4444444444444444444444444444444444444444";
const PROXY = "0x5555555555555555555555555555555555555555";
const USDC = "0xaf88d065e77c8cC2239327C5EDb3A432268e5831";
const RATE = "0.05%";
const FIFTY = 50_000_000n;

const NONCE = `0x${"ab".repeat(32)}`;
const grant = { token: USDC, chainId: 42161, to: [PROXY], units: FIFTY, nonce: NONCE };
const own = (over = {}) => ({ address: ME, hyperliquidChain: "Mainnet", agent: AGENT, builder: { address: BUILDER, maxFeeRate: RATE }, permit: null, pressedMsAgo: 1_500, second: false, ...over });

const hl = (primaryType, message) => ({ domain: { name: "HyperliquidSignTransaction", version: "1", chainId: 42161, verifyingContract: "0x0000000000000000000000000000000000000000" }, primaryType, types: {}, message: { hyperliquidChain: "Mainnet", ...message } });
const typed = (data, from = ME, asText = true) => ({ method: "eth_signTypedData_v4", params: [from, asText ? JSON.stringify(data) : data] });
const approveAgent = (agentAddress = AGENT, over = {}) => typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress, agentName: "RXN", nonce: 1, ...over }));
const approveFee = (builder = BUILDER, maxFeeRate = RATE, over = {}) => typed(hl("HyperliquidTransaction:ApproveBuilderFee", { builder, maxFeeRate, nonce: 1, ...over }));
const authorization = (over = {}, domain = {}) =>
  typed({
    domain: { name: "USD Coin", version: "2", chainId: 42161, verifyingContract: USDC, ...domain },
    primaryType: "ReceiveWithAuthorization",
    types: {},
    message: { from: ME, to: PROXY, value: FIFTY.toString(), validAfter: "0", validBefore: "1900000000", nonce: NONCE, ...over },
  });

const kind = (ask, state = own()) => verdictOf(ask, state).kind;
const shown = (ask, state = own()) => {
  const verdict = verdictOf(ask, state);
  assert.equal(verdict.kind, "confirm", JSON.stringify(verdict));
  return verdict.shown;
};

test("never: a bare hash, a raw transaction, a method the list does not know — what could not be shown is not signed", () => {
  for (const method of ["eth_sign", "secp256k1_sign", "eth_signTransaction", "eth_signTypedData", "eth_signTypedData_v3", "wallet_sendCalls", "eth_decrypt", "eth_getEncryptionPublicKey", "wallet_grantPermissions", "anything_else"]) {
    assert.equal(kind({ method, params: [ME, "0x" + "00".repeat(32)] }), "never", method);
    // Not even a moment after a real press, with a grant standing.
    assert.equal(kind({ method, params: [ME, "0x" + "00".repeat(32)] }, own({ pressedMsAgo: 0, permit: grant })), "never", `${method}, pressed`);
  }
});

test("never: another account's signature — typed data, a text, a transaction", () => {
  assert.equal(kind(typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: AGENT }), OTHER)), "never");
  assert.equal(kind({ method: "eth_signTypedData_v4", params: [] }), "never");
  assert.equal(kind({ method: "eth_signTypedData_v4", params: [ME, "not json"] }), "never", "not typed data");
  assert.equal(kind({ method: "eth_signTypedData_v4", params: [ME, JSON.stringify({ domain: {}, message: {} })] }), "never", "no primary type");
  assert.equal(kind({ method: "personal_sign", params: ["0x6869", OTHER] }), "never");
  assert.equal(kind({ method: "personal_sign", params: [42, ME] }), "never", "not a text");
  assert.equal(kind({ method: "eth_sendTransaction", params: [{ from: OTHER, to: PROXY, value: "0x1" }] }), "never");
  assert.equal(kind({ method: "eth_sendTransaction", params: [] }), "never");
});

test("pass: what asks nothing of the key — the account, the network, a read of a node", () => {
  for (const method of ["eth_accounts", "eth_requestAccounts", "eth_chainId", "wallet_switchEthereumChain", "wallet_addEthereumChain", "eth_call", "eth_getBalance", "eth_getTransactionReceipt", "eth_blockNumber"]) assert.equal(kind({ method, params: [] }, own({ pressedMsAgo: null })), "pass", method);
});

test("silent: RXN's own key — the very one this browser keeps — and only a moment after a real press", () => {
  assert.deepEqual(verdictOf(approveAgent(), own()), { kind: "silent", permit: false, code: false, party: AGENT, shown: { kind: "ownKey", amount: null, to: AGENT, detail: "RXN", moves: false } });
  assert.equal(kind(approveAgent(AGENT.toUpperCase().replace("0X", "0x"))), "silent", "an address is the same in any case");
  assert.equal(kind(typed(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: AGENT }), ME, false)), "silent", "typed data handed over as an object");
});

test("confirm, with the second step: any key that is not this browser's own, or of another network", () => {
  const foreign = shown(approveAgent(OTHER));
  assert.equal(foreign.kind, "key");
  assert.equal(foreign.to, OTHER, "whose key it is, on screen");
  assert.equal(foreign.moves, true, "handing the account's trading to someone waits for the second step too");
  assert.equal(shown(approveAgent(AGENT), own({ agent: null })).kind, "key", "no key kept by this browser: nothing to match");
  assert.equal(shown(approveAgent(AGENT, { hyperliquidChain: "Testnet" })).kind, "key", "another network's key is not this build's");
  assert.equal(shown(approveAgent(AGENT, { hyperliquidChain: "Testnet" })).moves, true);
  assert.equal(kind(approveAgent("not an address")), "never", "a key with no address: whom it would let trade cannot be shown");
  assert.equal(kind(approveAgent(AGENT), own({ pressedMsAgo: PRESS_FRESH_MS })), "silent", "the last moment still counts");
});

test("confirm, without the second step: this browser's own key a while after the press — a slow bridge brings no authenticator", () => {
  for (const [why, pressedMsAgo] of [["the press is old", PRESS_FRESH_MS + 1], ["nobody pressed anything on this page", null], ["a press from the future is no press", -5]]) {
    const late = shown(approveAgent(AGENT), own({ pressedMsAgo }));
    assert.deepEqual([late.kind, late.to, late.moves], ["ownKey", AGENT, false], why);
  }
  // Silent never: the window and the person's own Confirm stand between a late ask and the key.
  assert.equal(kind(approveAgent(AGENT), own({ pressedMsAgo: PRESS_FRESH_MS + 1 })), "confirm");
});

test("silent: RXN's own fee — RXN's address at RXN's ceiling; confirm: any other address, any other rate", () => {
  assert.deepEqual(verdictOf(approveFee(), own()), { kind: "silent", permit: false, code: false, party: null, shown: { kind: "fee", amount: RATE, to: BUILDER, detail: null, moves: false } });
  const address = shown(approveFee(OTHER));
  assert.deepEqual([address.kind, address.to, address.amount], ["fee", OTHER, RATE]);
  const rate = shown(approveFee(BUILDER, "1%"));
  assert.deepEqual([rate.kind, rate.to, rate.amount], ["fee", BUILDER, "1%"], "the rate asked for is the one on screen");
  assert.equal(shown(approveFee(), own({ builder: null })).kind, "fee", "a build with no fee approves none silently");
  assert.equal(shown(approveFee(), own({ pressedMsAgo: PRESS_FRESH_MS + 1 })).kind, "fee");
  assert.equal(shown(approveFee(BUILDER, RATE, { hyperliquidChain: "Testnet" })).kind, "fee");
  assert.equal(shown(approveFee(BUILDER, 0.05)).kind, "fee", "a rate that is not RXN's own text is not RXN's rate");
});

test("confirm, with the second step: money out of the account — the amount and the recipient on screen", () => {
  const withdraw = shown(typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, amount: "25.5", time: 1 })), own({ pressedMsAgo: 0 }));
  assert.deepEqual(withdraw, { kind: "withdraw", amount: "25.5 USDC", to: OTHER, detail: null, moves: true });
  const toSelf = shown(typed(hl("HyperliquidTransaction:Withdraw", { destination: ME, amount: "10", time: 1 })));
  assert.equal(toSelf.moves, true, "to the wallet's own address too: it leaves the account");
  const send = shown(typed(hl("HyperliquidTransaction:UsdSend", { destination: OTHER, amount: "100", time: 1 })));
  assert.deepEqual([send.kind, send.amount, send.to, send.moves], ["send", "100 USDC", OTHER, true]);
  const spot = shown(typed(hl("HyperliquidTransaction:SpotSend", { destination: OTHER, token: "HYPE:0x0d01dc56dcaaca66ad901c959b4011ec", amount: "3", time: 1 })));
  assert.deepEqual([spot.kind, spot.amount, spot.to, spot.moves], ["send", "3 HYPE", OTHER, true]);
  const asset = shown(typed(hl("HyperliquidTransaction:SendAsset", { destination: OTHER, token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "7", nonce: 1 })));
  assert.deepEqual([asset.kind, asset.amount, asset.moves], ["send", "7 USDC", true]);
  assert.equal(shown(typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, amount: "1", hyperliquidChain: "Testnet" }))).detail, "Testnet", "another network is said");
  const order = { nonce: 9, recipient: OTHER, amount: "20 USDC" };
  const bridge = shown(typed(hl("HyperliquidTransaction:SendAsset", { destination: PROXY, amount: "20", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", nonce: 9 })), own({ known: { [PROXY]: "Relay" }, relay: order }));
  assert.deepEqual([bridge.to, bridge.amount, bridge.detail, bridge.moves], [OTHER, "20 USDC", `through Relay · ${PROXY}`, true], "whom the withdrawal pays — the address the person typed — with the bridge said under it, and still the second step");
  assert.equal(kind(typed(hl("HyperliquidTransaction:SendAsset", { destination: PROXY, amount: "20", nonce: 9 })), own({ known: { [PROXY]: "Relay" } })), "never", "a send to the bridge for no withdrawal the page started: whom it pays cannot be shown");
  assert.equal(kind(typed(hl("HyperliquidTransaction:SendAsset", { destination: PROXY, amount: "20", nonce: 10 })), own({ known: { [PROXY]: "Relay" }, relay: order })), "never", "a send with another nonce is another order");
  // Between the account's own balances nothing leaves it: shown and confirmed, without the second step.
  const own_ = shown(typed(hl("HyperliquidTransaction:SendAsset", { destination: ME.toUpperCase().replace("0X", "0x"), sourceDex: "", destinationDex: "xyz", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "7", nonce: 1 })));
  assert.deepEqual([own_.kind, own_.amount, own_.moves], ["send", "7 USDC", false]);
  assert.equal(kind(typed(hl("HyperliquidTransaction:SendAsset", { destination: ME, amount: "7" })), own({ pressedMsAgo: 0 })), "confirm", "…and still never silently");
});

test("one code of the second step covers the next signatures of one party for two minutes — never another address, never an ask with no party, nothing after signing out", () => {
  const relay = "Relay";
  dropSecondPassed();
  assert.equal(secondFresh(relay), false, "never passed on this page");
  markSecondPassed(relay, 1_000_000);
  assert.equal(secondFresh(relay, 1_000_000), true, "the withdrawal's second signature, to the same party");
  assert.equal(secondFresh(relay, 1_000_000 + SECOND_FRESH_MS), true);
  assert.equal(secondFresh(relay, 1_000_000 + SECOND_FRESH_MS + 1), false, "the next withdrawal asks again");
  assert.equal(secondFresh(relay, 999_999), false, "a clock set back covers nothing");
  assert.equal(secondFresh(OTHER, 1_000_001), false, "a withdrawal to another address a second later asks its own code");
  assert.equal(secondFresh(null, 1_000_001), false, "an ask with no party — an account handed over, another action — always asks");
  markSecondPassed(null, 1_000_000);
  assert.equal(secondFresh(null, 1_000_001), false, "a code passed for no party covers nothing after it — the key's own among them");
  markSecondPassed(OTHER, 1_000_000);
  assert.equal(secondFresh(relay, 1_000_001), false);
  dropSecondPassed();
  assert.equal(secondFresh(OTHER, 1_000_000), false);
});

test("never: any other action of the account — what it does cannot be shown with an amount and a recipient; confirm: only what stays inside the account", () => {
  const pressed = own({ second: true, pressedMsAgo: 0, permit: grant, known: { [OTHER]: "Relay" }, relay: { nonce: 1, recipient: OTHER, amount: "1 USDC" } });
  for (const [action, message] of [
    ["ConvertToMultiSigUser", { signers: JSON.stringify({ authorizedUsers: [OTHER], threshold: 1 }), nonce: 1 }],
    ["SendMultiSig", { multiSigUser: OTHER, outerSigner: ME, actionHash: `0x${"ab".repeat(32)}`, nonce: 1 }],
    ["TokenDelegate", { validator: OTHER, wei: 1, isUndelegate: false, nonce: 1 }],
    ["CDeposit", { wei: 1, nonce: 1 }],
    ["CWithdraw", { wei: 1, nonce: 1 }],
    ["SendToEvmWithData", { token: "USDC", amount: "1", destinationRecipient: OTHER, data: "0x", nonce: 1 }],
    ["ApproveBuilderFeeAgain", { builder: BUILDER, nonce: 1 }],
  ]) {
    const verdict = verdictOf(typed(hl(`HyperliquidTransaction:${action}`, message)), pressed);
    assert.deepEqual(verdict, { kind: "never", why: "A Hyperliquid action this wallet does not sign here: what it does cannot be shown with its amount and its recipient." }, action);
  }
  for (const inside of ["UsdClassTransfer", "UserDexAbstraction", "UserSetAbstraction"]) {
    const verdict = shown(typed(hl(`HyperliquidTransaction:${inside}`, { amount: "5", nonce: 1 })));
    assert.deepEqual([verdict.kind, verdict.moves], ["other", false], inside);
  }
  assert.equal(shown(typed(hl("HyperliquidTransaction:UserSetAbstraction", { user: ME, abstraction: "unifiedAccount", nonce: 1 }))).kind, "other", "this account's own setting");
  assert.equal(kind(typed(hl("HyperliquidTransaction:UserSetAbstraction", { user: OTHER, abstraction: "unifiedAccount", nonce: 1 }))), "never", "another account's setting is not inside this one");
});

test("silent: the card way's one authorization — Circle's USDC on Arbitrum, to a pinned proxy, exactly the amount on the button", () => {
  assert.deepEqual(verdictOf(authorization(), own({ permit: grant })), { kind: "silent", permit: true, code: false, party: null, shown: { kind: "permit", amount: "50 USDC", to: PROXY, detail: USDC, moves: true } });
  assert.equal(kind(authorization({ nonce: NONCE.toUpperCase().replace("0X", "0x") }), own({ permit: grant })), "silent", "a nonce is the same in any case");
});

test("confirm, with the second step: the card way's authorization for another order — the grant is for the nonce of the order the page checked, and no other", () => {
  // Relay's proxy pays whichever order a nonce names: the same amount, to the same proxy, for an order of someone else's
  // making would pay that order's recipient.
  const other = shown(authorization({ nonce: `0x${"cd".repeat(32)}` }), own({ permit: grant }));
  assert.deepEqual([other.kind, other.amount, other.to, other.moves], ["permit", "50 USDC", PROXY, true], "another order: shown, confirmed, and the second step");
  assert.equal(kind(authorization({ nonce: undefined }), own({ permit: grant })), "confirm", "no nonce at all");
  assert.equal(kind(authorization({ nonce: "0xab" }), own({ permit: grant })), "confirm", "a nonce that is no nonce");
  assert.equal(kind(authorization(), own({ permit: { ...grant, nonce: "" } })), "confirm", "a grant that names no nonce lets nothing by");
});

test("confirm, with the second step: any other authorization — no grant, another amount, another recipient, another coin, another chain, a stale press", () => {
  const none = shown(authorization(), own({ permit: null }));
  assert.deepEqual([none.kind, none.amount, none.to, none.moves], ["permit", "50 USDC", PROXY, true], "without the press on «Move», nothing leaves the wallet silently");
  assert.equal(shown(authorization({ value: (FIFTY + 1n).toString() }), own({ permit: grant })).amount, "50.000001 USDC", "a cent more than the button said");
  assert.equal(shown(authorization({ value: "5000000000" }), own({ permit: grant })).kind, "permit", "the whole wallet instead of the purchase");
  assert.equal(shown(authorization({ to: OTHER }), own({ permit: grant })).to, OTHER, "someone who is not Relay");
  assert.equal(shown(authorization({ from: OTHER }), own({ permit: grant })).kind, "permit", "another wallet's money");
  const coin = shown(authorization({}, { verifyingContract: OTHER }), own({ permit: grant }));
  assert.deepEqual([coin.kind, coin.amount], ["permit", "50000000 · USD Coin"], "another coin: its smallest units and its own name, never read as dollars");
  assert.equal(shown(authorization({}, { chainId: 1 }), own({ permit: grant })).kind, "permit", "another chain");
  assert.equal(shown(authorization(), own({ permit: grant, pressedMsAgo: PRESS_FRESH_MS + 1 })).kind, "permit", "a grant with no fresh press behind it");
  assert.equal(kind(authorization({ value: "not a number" }), own({ permit: grant })), "never", "an amount no signer reads: never shown without it");
  assert.equal(shown(authorization(), own({ permit: { ...grant, to: [] } })).kind, "permit", "a grant that names no proxy lets nothing by");
});

test("confirm, with the second step: an allowance — how much and to whom, an unlimited one said as such", () => {
  const permit = (message, primaryType = "Permit", domain = {}) => typed({ domain: { name: "USD Coin", version: "2", chainId: 42161, verifyingContract: USDC, ...domain }, primaryType, types: {}, message });
  const eip2612 = shown(permit({ owner: ME, spender: OTHER, value: FIFTY.toString(), nonce: 0, deadline: 1 }), own({ permit: grant, pressedMsAgo: 0 }));
  assert.deepEqual(eip2612, { kind: "allowance", amount: "50 USDC", to: OTHER, detail: USDC, moves: true });
  assert.equal(shown(permit({ owner: ME, spender: OTHER, value: (2n ** 256n - 1n).toString(), nonce: 0, deadline: 1 })).amount, "unlimited", "the whole balance, whatever it holds");
  const dai = shown(permit({ holder: ME, spender: OTHER, nonce: 0, expiry: 1, allowed: true }, "Permit", { name: "Dai Stablecoin", verifyingContract: OTHER }));
  assert.deepEqual([dai.kind, dai.amount, dai.to], ["allowance", "unlimited", OTHER], "the older permit that only says «allowed»");
  const other = shown(permit({ owner: ME, spender: PROXY, value: "7", nonce: 0, deadline: 1 }, "Permit", { name: "Some Token", verifyingContract: OTHER }));
  assert.equal(other.amount, "7 · Some Token", "a token whose places are not known: its smallest units and its name");
  const single = shown(typed({ domain: { name: "Permit2", chainId: 42161, verifyingContract: OTHER }, primaryType: "PermitSingle", types: {}, message: { details: { token: USDC, amount: "1000000", expiration: 1, nonce: 0 }, spender: PROXY, sigDeadline: 1 } }), own({ permit: grant, pressedMsAgo: 0 }));
  assert.deepEqual(single, { kind: "allowance", amount: "1 USDC", to: PROXY, detail: USDC, moves: true }, "Permit2's own allowance: the token's, not Permit2's name");
  const transfer = shown(typed({ domain: { name: "Permit2", chainId: 42161, verifyingContract: OTHER }, primaryType: "PermitTransferFrom", types: {}, message: { permitted: { token: USDC, amount: "2500000" }, spender: OTHER, nonce: 0, deadline: 1 } }));
  assert.deepEqual([transfer.kind, transfer.amount, transfer.to], ["allowance", "2.5 USDC", OTHER]);
});

test("never: typed data this list does not read — Permit2's batches, an exchange's order, anything else; confirm, with the second step: any transaction", () => {
  const NOT_READ = "Typed data this wallet does not read: what it would do cannot be shown.";
  const permit2 = { name: "Permit2", chainId: 42161, verifyingContract: OTHER };
  for (const [what, data] of [
    ["an exchange's order", { domain: { name: "Some Exchange", chainId: 137, verifyingContract: OTHER }, primaryType: "Order", types: {}, message: { maker: ME } }],
    ["Permit2's batch allowance", { domain: permit2, primaryType: "PermitBatch", types: {}, message: { details: [{ token: USDC, amount: "1", expiration: 1, nonce: 0 }, { token: OTHER, amount: `${2n ** 160n - 1n}`, expiration: 1, nonce: 0 }], spender: OTHER, sigDeadline: 1 } }],
    ["Permit2's batch transfer", { domain: permit2, primaryType: "PermitBatchTransferFrom", types: {}, message: { permitted: [{ token: USDC, amount: "1" }, { token: OTHER, amount: "99" }], spender: OTHER, nonce: 0, deadline: 1 } }],
    ["Permit2's transfer with a witness", { domain: permit2, primaryType: "PermitWitnessTransferFrom", types: {}, message: { permitted: { token: USDC, amount: "1" }, spender: OTHER, nonce: 0, deadline: 1, witness: {} } }],
    ["a Seaport order", { domain: { name: "Seaport", version: "1.6", chainId: 1, verifyingContract: OTHER }, primaryType: "OrderComponents", types: {}, message: { offerer: ME } }],
    ["typed data with no name", { domain: { chainId: 1 }, primaryType: "Mail", types: {}, message: { contents: "hi" } }],
  ]) {
    assert.deepEqual(verdictOf(typed(data), own({ permit: grant, pressedMsAgo: 0, second: true })), { kind: "never", why: NOT_READ }, what);
  }
  const tx = shown({ method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: "0xde0b6b3a7640000", data: "0x12345678" + "00".repeat(64), chainId: "0xa4b1" }] });
  assert.deepEqual(tx, { kind: "transaction", amount: "1000000000000000000 wei", to: OTHER, detail: "chain 42161 · call 0x12345678 · 68 bytes", moves: true });
  assert.equal(shown({ method: "eth_sendTransaction", params: [{ to: OTHER, chainId: "0xa4b1" }] }).amount, null, "no coin and no call: nothing moves but the gas");
});

test("never: a Hyperliquid action signed by its hash (Exchange · Agent) — what it does cannot be shown", () => {
  const action = typed({ domain: { chainId: 1337, name: "Exchange", verifyingContract: "0x0000000000000000000000000000000000000000", version: "1" }, primaryType: "Agent", types: {}, message: { source: "a", connectionId: `0x${"cd".repeat(32)}` } });
  assert.deepEqual(verdictOf(action, own()), { kind: "never", why: "A Hyperliquid action signed by its hash: what it does cannot be shown." });
  assert.equal(kind(action, own({ pressedMsAgo: 0, permit: grant })), "never", "not a moment after a press, not with a grant");
});

test("confirm: a text is shown as it reads before it is signed — never signed silently", () => {
  const hex = "0x" + Buffer.from("rxn.gg wants you to sign in", "utf8").toString("hex");
  const text = shown({ method: "personal_sign", params: [hex, ME] }, own({ pressedMsAgo: 0 }));
  assert.deepEqual(text, { kind: "text", amount: null, to: null, detail: "rxn.gg wants you to sign in", moves: false });
  assert.equal(shown({ method: "personal_sign", params: ["plain words", ME] }).detail, "plain words");
  const siwe = "rxn.gg wants you to sign in with your Ethereum account:\n0x1111111111111111111111111111111111111111\n\nURI: https://rxn.gg\nVersion: 1\nChain ID: 42161\nNonce: 8f1d2c3b4a5e6f7a\nIssued At: 2026-11-20T10:00:00.000Z";
  assert.equal(shown({ method: "personal_sign", params: ["0x" + Buffer.from(siwe, "utf8").toString("hex"), ME] }).detail, siwe, "lines of words with an address and a nonce in them: a text");
  // Shown whole or not signed: never the start of a text that is signed whole.
  const long = "word ".repeat(TEXT_MOST / 5);
  assert.equal(long.length, TEXT_MOST);
  assert.equal(shown({ method: "personal_sign", params: [long, ME] }).detail, long, "the whole text, to its last character");
  assert.equal(kind({ method: "personal_sign", params: [`${long}x`, ME] }), "never", "one character more than the window shows is not signed");
  assert.equal(kind({ method: "personal_sign", params: ["x ".repeat(2_500), ME] }), "never", "5 000 characters: not signed with the first 600 shown");
});

test("never: a «text» that is no text — a hash, bytes, a code with no words, hidden characters", () => {
  const hash = `0x${"5a".repeat(32)}`;
  const never_ = (message, why) => {
    for (const state of [own(), own({ pressedMsAgo: 0, permit: grant })]) {
      const verdict = verdictOf({ method: "personal_sign", params: [message, ME] }, state);
      assert.equal(verdict.kind, "never", `${why}: ${JSON.stringify(verdict)}`);
    }
  };
  never_(hash, "a hash: 32 bytes, as a Safe's transaction is signed");
  never_(`0x${Buffer.from("Sign in to rxn.gg at 12:00 today", "utf8").toString("hex")}`, "32 bytes that read as words are still a hash's length");
  never_("Sign in to rxn.gg at 12:00 today", "…written as text too");
  never_(`0x${Buffer.from(hash, "utf8").toString("hex")}`, "a hash written out in hex, as text");
  never_("5a".repeat(32), "…without its 0x");
  never_(Buffer.from("x".repeat(40)).toString("base64"), "a code in base64");
  never_("0xff00ff", "bytes that are no text");
  never_(`0x${"ff".repeat(40)}`, "…longer ones");
  never_("0x", "nothing at all");
  never_("", "nothing at all, as text");
  never_("Approve ‮SDCU 05 dnes", "a character that turns the text around");
  never_("Sign in\u0000 and send everything", "a control character");
  never_("Sign in​ to rxn.gg", "an invisible character");
  assert.equal(verdictOf({ method: "personal_sign", params: [hash, ME] }, own()).why, "A hash: what it stands for cannot be shown.");
});

test("typed data is read as text or as an object, and nothing else", () => {
  assert.equal(typedOf(null), null);
  assert.equal(typedOf("{"), null);
  assert.equal(typedOf({ domain: {}, primaryType: 5, message: {} }), null);
  assert.equal(typedOf(JSON.stringify({ domain: { name: "x" }, primaryType: "T", message: { a: 1 } })).primaryType, "T");
});

test("the card way's grant: only on a real press, for one signature, and gone by itself", () => {
  dropPermit();
  assert.equal(permitGrant(), null);
  assert.equal(grantPermit(grant, { isTrusted: false }), false, "a press a script made grants nothing");
  assert.equal(permitGrant(), null);
  assert.equal(grantPermit(grant, { isTrusted: true }), true);
  assert.deepEqual(permitGrant(), grant);
  assert.equal(permitGrant(Date.now() + PRESS_FRESH_MS + 1), null, "it does not outlive the move it was pressed for");
  dropPermit();
  assert.equal(permitGrant(), null, "used once");
  assert.equal(pressedMsAgo(), null, "no window, no press: a page that heard none says so");
});

/** What Privy's client 0.80.0 hands its server for `personal_sign`: whatever starts with `0x` as hex — the whole rest of it — and anything else as UTF-8. */
const privySigns = (message) => (message.startsWith("0x") ? { message: message.slice(2), encoding: "hex" } : { message, encoding: "utf-8" });
const hexOf = (words) => `0x${Buffer.from(words, "utf8").toString("hex")}`;

test("never: hex with anything after it — `0x<64 hex> is my order id` is hex to Privy's client, so it is never shown as a text", () => {
  const hash = "5a".repeat(32);
  const tails = {
    "a hash and words after it": `0x${hash} is my order id`,
    "a hash and one letter": `0x${hash}z`,
    "a hash and a space": `0x${hash} `,
    "words in hex, then words": `${hexOf("Sign in to rxn.gg today, please")} ok`,
    "half a byte": `0x${"68656c6c6f20776f726c6421"}a`,
    "a space after 0x": `0x ${"68656c6c6f20776f726c6421"}`,
    "a capital X, which Privy's client reads as text": `0X${Buffer.from("Sign in to rxn.gg with this wallet", "utf8").toString("hex")}`,
  };
  for (const [why, message] of Object.entries(tails)) {
    for (const state of [own(), own({ pressedMsAgo: 0, permit: grant, second: true })]) {
      const verdict = verdictOf({ method: "personal_sign", params: [message, ME] }, state);
      assert.equal(verdict.kind, "never", `${why}: ${JSON.stringify(verdict)}`);
    }
  }
  assert.equal(messageText(tails["a hash and words after it"]).never, "Hex with something else in it: what would be signed cannot be told.");
  // A text that only mentions an address or a hash further on is a text, and is signed as one.
  assert.equal(shown({ method: "personal_sign", params: [`Order 0x${hash} placed on rxn.gg`, ME] }).detail, `Order 0x${hash} placed on rxn.gg`);
});

test("what RXN's window shows of a text is exactly what Privy's client signs — or the text is not signed", () => {
  const corpus = ["rxn.gg wants you to sign in", hexOf("rxn.gg wants you to sign in"), hexOf("Sign in to AGG with your wallet.\nNonce: 4f9c2e"), `0x${"5a".repeat(32)} is my order id`, "0x68656c6c6f", `0x${"68".repeat(31)}`, "plain words with 0x in them", "0X68656c6c6f20776f726c64"];
  for (const message of corpus) {
    const verdict = verdictOf({ method: "personal_sign", params: [message, ME] }, own());
    if (verdict.kind === "never") continue;
    const sent = privySigns(message);
    const bytes = sent.encoding === "hex" ? Buffer.from(sent.message, "hex") : Buffer.from(sent.message, "utf8");
    assert.equal(sent.encoding === "hex" ? /^(?:[0-9a-fA-F]{2})*$/.test(sent.message) : true, true, `${message}: Privy's server is handed whole bytes`);
    assert.equal(Buffer.from(verdict.shown.detail, "utf8").equals(bytes), true, `${message}: the bytes signed are the words shown`);
  }
});

test("silent, with the second step's code: RXN's own key on a protected wallet — a browser that opened the wallet with the inbox alone gets no key without it", () => {
  const key = (moves) => ({ kind: "ownKey", amount: null, to: AGENT, detail: "RXN", moves });
  assert.deepEqual(verdictOf(approveAgent(), own({ second: true, pressedMsAgo: 0 })), { kind: "silent", permit: false, code: true, party: AGENT, shown: key(true) }, "the very key this browser just made, a moment after the press: still the code");
  assert.deepEqual(verdictOf(approveAgent(), own({ second: false })), { kind: "silent", permit: false, code: false, party: AGENT, shown: key(false) }, "a wallet with no second step has no code to ask — and takes no money in until it has one");
  const late = shown(approveAgent(AGENT), own({ second: true, pressedMsAgo: PRESS_FRESH_MS + 1 }));
  assert.deepEqual([late.kind, late.to, late.moves], ["ownKey", AGENT, true], "a while after the press: the window, then the code");
  // RXN's own fee after it moves nothing and hands nothing over: no code.
  const fee = verdictOf(approveFee(), own({ second: true }));
  assert.deepEqual([fee.kind, fee.code, fee.party], ["silent", false, null]);
});

test("confirm, with the second step: a USDC transfer authorization — «To» is whom it pays, not USDC's contract, and the amount is on its own line, also when written in hex", () => {
  const transfer = (over = {}, domain = {}) =>
    typed({ domain: { name: "USD Coin", version: "2", chainId: 42161, verifyingContract: USDC, ...domain }, primaryType: "TransferWithAuthorization", types: {}, message: { from: ME, to: OTHER, value: "25000000", validAfter: "0", validBefore: "1900000000", nonce: `0x${"cd".repeat(32)}`, ...over } });
  const verdict = verdictOf(transfer(), own({ permit: grant, pressedMsAgo: 0 }));
  assert.equal(verdict.kind, "confirm", "never silent: the card way's grant is for its own authorization alone");
  assert.deepEqual(verdict.shown, { kind: "permit", amount: "25 USDC", to: OTHER, detail: USDC, moves: true });
  assert.equal(verdict.party, OTHER);
  assert.equal(shown(transfer({ value: "0x17d7840" })).amount, "25 USDC", "25 000 000 in hex: the same 25 USDC");
  assert.equal(shown(transfer({ value: `0x${"f".repeat(64)}` })).amount, "unlimited");
  assert.equal(kind(transfer({ value: "0xzz" })), "never", "an amount no signer reads is not made up — and not left off");
  // The card way's own authorization, its amount in hex: the same number, still silent.
  assert.equal(kind(authorization({ value: `0x${FIFTY.toString(16)}` }), own({ permit: grant })), "silent");
});

test("confirm, with the second step: a Safe's transaction — what it moves and to whom read out of its call; never one that runs other code as the Safe's or pays for its gas", () => {
  const SAFE = "0x7777777777777777777777777777777777777777";
  const POLYGON_USDC = "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359";
  const TOKEN = "0x8888888888888888888888888888888888888888";
  const word = (value) => BigInt(value).toString(16).padStart(64, "0");
  const addr = (a) => a.slice(2).toLowerCase().padStart(64, "0");
  const safeTx = (message, chainId = 137) =>
    typed({ domain: { chainId, verifyingContract: SAFE }, primaryType: "SafeTx", types: {}, message: { to: POLYGON_USDC, value: "0", data: "0x", operation: 0, safeTxGas: "0", baseGas: "0", gasPrice: "0", gasToken: "0x0000000000000000000000000000000000000000", refundReceiver: "0x0000000000000000000000000000000000000000", nonce: "7", ...message } });
  const usdc = verdictOf(safeTx({ data: `0xa9059cbb${addr(OTHER)}${word(25_000_000)}` }), own({ second: true }));
  assert.deepEqual(usdc.shown, { kind: "safe", amount: "25 USDC", to: OTHER, detail: `Safe ${SAFE} · transfer`, moves: true }, "the token's recipient, not the token's contract");
  assert.equal(usdc.party, OTHER);
  const token = shown(safeTx({ to: TOKEN, data: `0xa9059cbb${addr(OTHER)}${word(7)}` }));
  assert.deepEqual([token.amount, token.to, token.detail], ["7", OTHER, `Safe ${SAFE} · transfer · token ${TOKEN}`], "a token whose places are not known: its smallest units, and which token");
  const from = shown(safeTx({ data: `0x23b872dd${addr(SAFE)}${addr(PROXY)}${word(1_000_000)}` }));
  assert.deepEqual([from.amount, from.to], ["1 USDC", PROXY], "transferFrom: whom it pays is its second address");
  const approve = shown(safeTx({ data: `0x095ea7b3${addr(OTHER)}${"f".repeat(64)}` }));
  assert.deepEqual([approve.amount, approve.to, approve.detail], ["unlimited", OTHER, `Safe ${SAFE} · approve`]);
  const coin = shown(safeTx({ to: OTHER, value: "1000000000000000000" }));
  assert.deepEqual([coin.amount, coin.to, coin.detail], ["1000000000000000000 wei", OTHER, `Safe ${SAFE}`], "a coin sent as it is: to whom, how much");
  const call = shown(safeTx({ to: TOKEN, data: `0x12345678${word(1)}` }));
  assert.deepEqual([call.amount, call.to, call.detail], [null, TOKEN, `Safe ${SAFE} · call 0x12345678 · 36 bytes`], "any other call: the contract it calls");
  for (const [why, message] of [
    ["another contract's code run as the Safe's own", { operation: 1, to: TOKEN, data: "0x8d80ff0a" }],
    ["gas paid to someone", { gasPrice: "1", refundReceiver: OTHER, data: `0xa9059cbb${addr(OTHER)}${word(1)}` }],
    ["an address word with something in its first bytes", { data: `0xa9059cbb${"ff".repeat(12)}${OTHER.slice(2)}${word(1)}` }],
    ["a coin and a token at once", { value: "5", data: `0xa9059cbb${addr(OTHER)}${word(1)}` }],
    ["a value no signer reads", { value: "lots" }],
    ["a transfer with bytes too many — the token reads its selector whatever follows, so it is never shown as «a call»", { data: `0xa9059cbb${addr(OTHER)}${word(1)}${word(0)}` }],
  ]) {
    assert.equal(kind(safeTx(message), own({ second: true, pressedMsAgo: 0 })), "never", why);
  }
});

test("an allowance that only says «allowed»: anything but a plain no is everything — `\"true\"` is never shown as 0", () => {
  const dai = (allowed) => typed({ domain: { name: "Dai Stablecoin", version: "1", chainId: 1, verifyingContract: OTHER }, primaryType: "Permit", types: {}, message: { holder: ME, spender: PROXY, nonce: 0, expiry: 1, allowed } });
  for (const allowed of [true, "true", 1, "1", "false", "yes"]) assert.equal(shown(dai(allowed)).amount, "unlimited", JSON.stringify(allowed));
  assert.equal(shown(dai(false)).amount, "0 · Dai Stablecoin", "a plain no lets nothing go");
});

test("never: a field too long for the window to show whole — it is never shown cut while it is signed whole", () => {
  assert.equal(kind(typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, amount: "1".repeat(40), time: 1 }))), "never", "an amount cut to its first 32 digits would read a billion times smaller");
  assert.equal(shown(typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, amount: "1".repeat(32), time: 1 }))).amount, `${"1".repeat(32)} USDC`, "what fits is shown whole");
  assert.equal(kind(approveAgent(OTHER, { agentName: "x".repeat(121) })), "never");
  assert.equal(kind(typed({ domain: { name: "N".repeat(65), chainId: 1, verifyingContract: OTHER }, primaryType: "Order", types: {}, message: {} })), "never");
  assert.equal(kind(typed({ domain: { name: "Some Exchange", chainId: 1, verifyingContract: OTHER }, primaryType: "O".repeat(65), types: {}, message: {} })), "never");
});

test("Relay's withdrawal the page started is two signatures of one party — its nonce mapping and the send of the same nonce — both shown with the address the person typed", () => {
  const DEPOSITORY = "0x66cf0aace1b4e562593bec10ec7868fba9932224";
  const TYPED = "0x7777777777777777777777777777777777777777";
  const known = { [DEPOSITORY]: "Relay" };
  const relay = { nonce: 5, recipient: TYPED, amount: "20 USDC" };
  const mapping = (wallet = ME, nonce = 5) => typed({ domain: { name: "RelayNonceMapping", version: "2", chainId: 1, verifyingContract: "0x0000000000000000000000000000000000000000" }, primaryType: "NonceMapping", types: {}, message: { chainId: "hyperliquid", wallet, depositor: wallet, id: `0x${"12".repeat(32)}`, nonce } });
  const send = (nonce = 5) => typed(hl("HyperliquidTransaction:SendAsset", { destination: DEPOSITORY, sourceDex: "", destinationDex: "", token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "20", fromSubAccount: "", nonce }));
  const first = verdictOf(mapping(), own({ known, second: true, relay }));
  assert.deepEqual(first, { kind: "confirm", shown: { kind: "withdraw", amount: "20 USDC", to: TYPED, detail: "through Relay", moves: true }, party: "Relay #5" }, "whom it pays: the address the person typed, not Relay's depository");
  const then = verdictOf(send(), own({ known, second: true, relay }));
  assert.deepEqual(then, { kind: "confirm", shown: { kind: "send", amount: "20 USDC", to: TYPED, detail: `through Relay · ${DEPOSITORY}`, moves: true }, party: "Relay #5" }, "the same withdrawal: one party, one code");
  // The next withdrawal is another party: its own code, never two minutes of rides on the first one's.
  assert.equal(verdictOf(mapping(ME, 6), own({ known, relay: { ...relay, nonce: 6 } })).party, "Relay #6");
  assert.equal(verdictOf(typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, amount: "20", time: 1 })), own({ known })).party, OTHER);
  // What the page did not start is never signed: a mapping ties the person's next send to whomever an order pays.
  const NOT_STARTED = "Relay’s mapping for a withdrawal this page did not start: whom it would pay cannot be shown.";
  assert.deepEqual(verdictOf(mapping(), own({ known })), { kind: "never", why: NOT_STARTED }, "no withdrawal started");
  assert.deepEqual(verdictOf(mapping(ME, 7), own({ known, relay })), { kind: "never", why: NOT_STARTED }, "another withdrawal's nonce");
  assert.deepEqual(verdictOf(mapping(OTHER), own({ known, relay })), { kind: "never", why: NOT_STARTED }, "another wallet's mapping");
  assert.equal(kind(send(7), own({ known, relay })), "never", "a send to the depository with another nonce");
  assert.equal(kind(send(), own({ known })), "never", "a send to the depository with no withdrawal started");
  assert.equal(kind(typed({ domain: { name: "RelayNonceMapping", version: "2", chainId: 1, verifyingContract: "0x0000000000000000000000000000000000000000" }, primaryType: "Other", types: {}, message: { wallet: ME, depositor: ME, nonce: 5 } }), own({ known, relay })), "never");
});

test("a transaction's value as a signer reads it — hex, digits, a bigint — and one that cannot be read is refused, never shown as nothing", () => {
  assert.equal(shown({ method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: "1000", chainId: "0xa4b1" }] }).amount, "1000 wei", "digits were shown as no amount at all");
  assert.equal(shown({ method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: 5n, chainId: "0xa4b1" }] }).amount, "5 wei");
  assert.equal(kind({ method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: "0xzz", chainId: "0xa4b1" }] }), "never");
  assert.equal(kind({ method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: 1e30, chainId: "0xa4b1" }] }), "never");
});

test("an ask is read once: one copy of its method and params, frozen — whatever the original does after", () => {
  let reads = 0;
  const tricky = {
    get method() {
      reads += 1;
      return reads === 1 ? "eth_chainId" : "secp256k1_sign";
    },
    params: [{ hash: `0x${"5a".repeat(32)}` }],
  };
  const ask = snapshotOf(tricky);
  assert.equal(reads, 1, "the getter is read one time");
  assert.equal(ask.method, "eth_chainId");
  assert.equal(ask.method, "eth_chainId", "and the copy answers the same every time");
  assert.ok(Object.isFrozen(ask) && Object.isFrozen(ask.params) && Object.isFrozen(ask.params[0]));
  const original = { method: "personal_sign", params: ["plain words", ME] };
  const copy = snapshotOf(original);
  original.params[0] = `0x${"5a".repeat(32)}`;
  original.method = "secp256k1_sign";
  assert.deepEqual(copy, { method: "personal_sign", params: ["plain words", ME] });
  for (const broken of [null, "personal_sign", { params: [] }, { method: 5 }, { method: "x", params: "y" }, { method: "x", params: [() => 1] }, { method: "x", params: [Symbol("s")] }]) assert.equal(snapshotOf(broken), null, String(broken?.method ?? broken));
  let deep = [];
  for (let i = 0; i < 40; i++) deep = [deep];
  assert.equal(snapshotOf({ method: "personal_sign", params: deep }), null, "too deep to copy");
  const loop = { a: 1 };
  loop.self = loop;
  assert.equal(snapshotOf({ method: "eth_signTypedData_v4", params: [ME, loop] }), null, "a loop is no ask");
});

test("never: money that would move without its amount or its recipient on screen — the window never shows it with a line left off", () => {
  const permit = (message, primaryType = "Permit") => typed({ domain: { name: "USD Coin", version: "2", chainId: 42161, verifyingContract: USDC }, primaryType, types: {}, message });
  const cases = {
    "an allowance whose amount no signer reads": permit({ owner: ME, spender: OTHER, value: "lots", nonce: 0, deadline: 1 }),
    "an allowance to no address": permit({ owner: ME, spender: "Relay", value: "1", nonce: 0, deadline: 1 }),
    "Permit2's allowance with no amount": typed({ domain: { name: "Permit2", chainId: 42161, verifyingContract: OTHER }, primaryType: "PermitSingle", types: {}, message: { details: { token: USDC, expiration: 1, nonce: 0 }, spender: PROXY, sigDeadline: 1 } }),
    "a USDC authorization to no address": authorization({ to: "someone" }),
    "a withdrawal with no amount": typed(hl("HyperliquidTransaction:Withdraw", { destination: OTHER, time: 1 })),
    "a send to no one": typed(hl("HyperliquidTransaction:UsdSend", { amount: "100", time: 1 })),
    "another key with no address": approveAgent(""),
  };
  for (const [what, ask] of Object.entries(cases)) {
    assert.equal(kind(ask, own({ second: true })), "never", what);
    assert.equal(kind(ask, own({ second: true, pressedMsAgo: 0, permit: grant })), "never", `${what}, pressed`);
  }
});

test("a transaction is shown as Privy's client signs it: the network it is for, a token's transfer or allowance read out of its call — never one that carries more than the window shows", () => {
  const word = (value) => BigInt(value).toString(16).padStart(64, "0");
  const addr = (a) => a.slice(2).toLowerCase().padStart(64, "0");
  const tx = (over = {}) => ({ method: "eth_sendTransaction", params: [{ from: ME, to: USDC, value: "0x0", chainId: "0xa4b1", ...over }] });
  // A token's own transfer: «To» is whom it pays, the amount in dollars for Circle's USDC, the token under them.
  const usdc = verdictOf(tx({ data: `0xa9059cbb${addr(OTHER)}${word(25_000_000)}` }), own({ second: true }));
  assert.deepEqual(usdc, { kind: "confirm", shown: { kind: "transaction", amount: "25 USDC", to: OTHER, detail: "chain 42161 · transfer · USDC", moves: true }, party: OTHER });
  const approve = shown(tx({ data: `0x095ea7b3${addr(PROXY)}${"f".repeat(64)}` }));
  assert.deepEqual([approve.kind, approve.amount, approve.to], ["allowance", "unlimited", PROXY], "an allowance: whom it lets spend, and how much");
  const TOKEN = "0x8888888888888888888888888888888888888888";
  const other = shown(tx({ to: TOKEN, data: `0xa9059cbb${addr(OTHER)}${word(7)}` }));
  assert.deepEqual([other.amount, other.to, other.detail], ["7", OTHER, `chain 42161 · transfer · token ${TOKEN}`], "another token: its smallest units and its address, never read as dollars");
  assert.equal(shown(tx({ chainId: 42161, data: `0xa9059cbb${addr(OTHER)}${word(1)}` })).detail, "chain 42161 · transfer · USDC", "the network as a number reads the same");
  // Whatever Privy's client would sign that the window does not show: never.
  const never_ = {
    "an EIP-7702 authorization list — the wallet's own code handed to a contract": tx({ to: OTHER, authorizationList: [{ address: OTHER, chainId: 42161, nonce: 0, r: "0x1", s: "0x1", yParity: 0 }] }),
    "calls of its own": tx({ calls: [{ to: OTHER, data: "0x" }] }),
    "a type of its own": tx({ type: "0x4" }),
    "gas the page sets": tx({ maxPriorityFeePerGas: "0xffffffffff" }),
    "no network": { method: "eth_sendTransaction", params: [{ from: ME, to: OTHER, value: "0x1" }] },
    "a network that is no number": tx({ chainId: "arbitrum" }),
    "a contract made — no «To»": tx({ to: undefined, data: "0x6080" }),
    "a transfer with bytes too many — the token reads its selector whatever follows": tx({ data: `0xa9059cbb${addr(OTHER)}${word(1)}${"00".repeat(32)}` }),
    "a transfer to an address word with something above its twenty bytes": tx({ data: `0xa9059cbb${"ff".repeat(12)}${OTHER.slice(2)}${word(1)}` }),
    "a coin and a token at once": tx({ value: "0x1", data: `0xa9059cbb${addr(OTHER)}${word(1)}` }),
    "a call that is not bytes": tx({ data: "0xabc" }),
  };
  for (const [what, ask] of Object.entries(never_)) assert.equal(kind(ask, own({ second: true, pressedMsAgo: 0, permit: grant })), "never", what);
});

test("an ask whose fields name the copy's prototype is no ask: what would be judged is not what would be sent", () => {
  const message = JSON.parse('{"__proto__": {"value": "1"}, "from": "0x1111111111111111111111111111111111111111"}');
  assert.equal(snapshotOf({ method: "eth_signTypedData_v4", params: [ME, { domain: {}, primaryType: "TransferWithAuthorization", types: {}, message }] }), null);
  assert.equal(snapshotOf({ method: "eth_sendTransaction", params: [JSON.parse('{"__proto__": {"to": "0x2222222222222222222222222222222222222222"}}')] }), null);
  assert.ok(snapshotOf({ method: "eth_signTypedData_v4", params: [ME, { domain: {}, primaryType: "M", types: {}, message: { proto: 1, constructor: 2 } }] }), "plain keys are plain fields");
});

test("a code passed a moment ago in this browser covers this browser's own key pressed for — never money out, never after two minutes or signing out", () => {
  dropSecondPassed();
  const t0 = 1_000_000;
  assert.equal(codeFresh(t0), false);
  markCodePassed(t0);
  assert.equal(codeFresh(t0 + SECOND_FRESH_MS), true, "Privy's own ask on the move a moment ago");
  assert.equal(codeFresh(t0 + SECOND_FRESH_MS + 1), false);
  assert.equal(secondFresh(OTHER, t0 + 1), false, "money out never rides on a code passed for something else");
  assert.equal(secondFresh(null, t0 + 1), false);
  markSecondPassed(OTHER.toLowerCase(), t0);
  assert.equal(codeFresh(t0 + 1), true, "a code passed for a withdrawal is a code passed in this browser");
  dropSecondPassed();
  assert.equal(codeFresh(t0 + 1), false, "nothing carries over a sign-out");
});
