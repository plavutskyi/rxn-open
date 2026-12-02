import { test } from "node:test";
import assert from "node:assert/strict";
import { amountText, appModeOf, balanceSame, buyVenuesOf, confirmOf, ended, firstChain, keptKey, lookAgainIn, LOOKS_BEFORE_PAUSE, mayRepeat, moneyMoves, moneyOffers, moneyOn, needsOtherChainWord, paysFromOwnWallet, quoteWalletOf, NO_RECORD_MS, previewAgainIn, previewView, problemOf, readAccount, readKept, REPEAT_MS, sendView, SETTLE_MS, shortAddress, unlistedOf, withdrawalView } from "./agg-money.ts";

// The AGG account's money on the page: what the card reads and says — made-up wallets and figures in the
// shapes RXN's AGG routes answer (`agg/routes.ts`, the copied engine's `funding.ts`).

const WALLET = "0x7e57000000000000000000000000000000000a11";
const ACCOUNT = {
  wallet: WALLET,
  trading: true,
  balance: { cashUsd: 15.5, availableUsd: 12.5, reservedUsd: 3, tokens: [{ symbol: "USDC", usd: 12.5, chains: [{ chainId: 137, usd: 2.5 }, { chainId: 8453, usd: 10 }] }, { symbol: "USDC.e", usd: 3, chains: [{ chainId: 137, usd: 3 }] }], positionsUsd: 0 },
  deposit: { state: "ready", address: "0x7e57000000000000000000000000000000000d0e", chains: [{ chainId: 42161, name: "Arbitrum", token: {} }, { chainId: 8453, name: "Base", token: {} }] },
  withdrawTo: [{ chainId: 42161, name: "Arbitrum" }, { chainId: 8453, name: "Base" }, { chainId: 137, name: "Polygon" }],
  appMode: "live",
  signer: "key",
  signedChain: 42161,
};

test("the status says whether the money shows, and where a buy fills", () => {
  assert.equal(moneyOn({ money: true }), true);
  assert.equal(moneyOn({ money: "on" }), false, "only the status's own true");
  assert.equal(moneyOn(null), false);
  assert.deepEqual(buyVenuesOf({ buyVenues: ["polymarket", 3, "limitless"] }), ["polymarket", "limitless"]);
  assert.equal(buyVenuesOf({}), null);
});

test("the account: free, held, where it sits, where to add, where it may go — and the chain a withdrawal goes to first", () => {
  const a = readAccount(ACCOUNT);
  assert.equal(a.availableUsd, 12.5);
  assert.equal(a.reservedUsd, 3);
  assert.deepEqual(a.byChain, { 137: 5.5, 8453: 10 });
  assert.deepEqual(a.deposit, { state: "ready", address: ACCOUNT.deposit.address, chains: [{ chainId: 42161, name: "Arbitrum" }, { chainId: 8453, name: "Base" }] });
  assert.equal(firstChain(a.withdrawTo, a.byChain), 8453, "where most of the money sits: no bridge");
  assert.equal(firstChain(a.withdrawTo, {}), 42161, "else the first AGG names");
  assert.equal(firstChain([], a.byChain), null);
  assert.equal(readAccount({ ...ACCOUNT, deposit: { state: "preparing" } }).deposit.state, "preparing");
  assert.equal(readAccount({ ...ACCOUNT, deposit: null }).deposit, null, "trading closed: nowhere to add");
  assert.equal(readAccount({ ...ACCOUNT, deposit: { state: "ready", address: "nope", chains: [] } }).deposit, null);
  assert.equal(readAccount({ error: { code: "NOT_LINKED" } }), null);
  assert.equal(readAccount({ ...ACCOUNT, balance: { availableUsd: Number.NaN } }).availableUsd, null, "not said: never a made-up zero");
  assert.equal(a.mode, "live");
  assert.equal(a.signer, "key");
  assert.equal(a.signedChain, 42161);
  const old = readAccount({ ...ACCOUNT, signer: undefined, signedChain: undefined, appMode: undefined });
  assert.deepEqual([old.mode, old.signer, old.signedChain], ["unknown", "unknown", null], "not said: never «live», never «key»");
});

test("AGG's mode: live, paper, or unknown — and money in or out only on live", () => {
  assert.equal(appModeOf({ appMode: "live" }), "live");
  assert.equal(appModeOf({ appMode: "paper" }), "paper");
  for (const raw of [{ appMode: "LIVE" }, { appMode: "unknown" }, {}, null, { appMode: 1 }]) assert.equal(appModeOf(raw), "unknown", JSON.stringify(raw));
  assert.deepEqual(["live", "paper", "unknown"].map(moneyMoves), [true, false, false]);
  const live = readAccount(ACCOUNT);
  assert.deepEqual(moneyOffers(live, true), { add: true, withdraw: true }, "live: Add and Withdraw");
  assert.deepEqual(moneyOffers(live, false), { add: false, withdraw: true }, "trading closed: nothing goes in, money still comes out");
  assert.deepEqual(moneyOffers(readAccount({ ...ACCOUNT, appMode: "paper" }), true), { add: false, withdraw: false }, "paper: neither");
  assert.deepEqual(moneyOffers(readAccount({ ...ACCOUNT, appMode: undefined }), true), { add: false, withdraw: false }, "unknown: neither");
  assert.deepEqual(moneyOffers(readAccount({ ...ACCOUNT, balance: { ...ACCOUNT.balance, availableUsd: 0 } }), true), { add: true, withdraw: false }, "nothing free: nothing to withdraw");
  assert.deepEqual(moneyOffers(null, true), { add: false, withdraw: false });
});

test("a smart wallet's word: needed on another chain than the one it signed in on, and on every chain when not known", () => {
  assert.equal(needsOtherChainWord({ signer: "key", signedChain: 42161 }, 137), false, "a key holds the address everywhere");
  assert.equal(needsOtherChainWord({ signer: "contract", signedChain: 8453 }, 8453), false);
  assert.equal(needsOtherChainWord({ signer: "contract", signedChain: 8453 }, 137), true);
  assert.equal(needsOtherChainWord({ signer: "unknown", signedChain: null }, 8453), true, "a session from before");
});

test("a preview: what arrives, the fee and about how long — or why not and what to do", () => {
  const ctx = { availableUsd: 12.5, onChainUsd: 10, amountUsd: 5 };
  assert.deepEqual(previewView({ preview: { status: "quoted", amountRaw: "5000000", receiveRaw: "4770000", feeRaw: "230000", maxDeliverableRaw: null, reason: null, expiresAt: "2026-11-20T12:00:30.000Z" } }, ctx), { kind: "ready", figures: { sendUsd: 5, receiveUsd: 4.77, feeUsd: 0.23 }, etaMinutes: 1, receiveRaw: "4770000", floorUsd: 4.72, expiresAt: Date.parse("2026-11-20T12:00:30.000Z") });
  assert.equal(previewView({ preview: { status: "quoted", amountRaw: "5000000", receiveRaw: "4770000", feeRaw: "230000" } }, ctx).expiresAt, null, "no time named: asked again every 20 s");
  assert.equal(previewView({ preview: { status: "quoted", amountRaw: "5000000", receiveRaw: "4770000", feeRaw: "230000" } }, { ...ctx, onChainUsd: 2 }).etaMinutes, 2, "bridged first: about two minutes");
  assert.deepEqual(previewView({ preview: { status: "unviable", amountRaw: "50000000", maxDeliverableRaw: "15270000", reason: "above_max" } }, ctx), { kind: "no", problem: "more", mostUsd: 12.5, words: null }, "the most is what is free when AGG's is larger");
  assert.deepEqual(previewView({ preview: { status: "unviable", amountRaw: "50000000", maxDeliverableRaw: "10270000", reason: "above_max" } }, ctx), { kind: "no", problem: "more", mostUsd: 10.27, words: null });
  assert.equal(previewView({ preview: { status: "unviable", reason: "insufficient" } }, ctx).problem, "more");
  assert.equal(previewView({ preview: { status: "unviable", reason: "fee_exceeds" } }, ctx).problem, "least");
  assert.equal(previewView({ preview: { status: "unviable", reason: "route_unavailable" } }, ctx).problem, "route");
  assert.deepEqual(previewView({ preview: { status: "unviable", reason: "other", providerReason: "Paused for maintenance" } }, ctx), { kind: "no", problem: "other", mostUsd: null, words: "Paused for maintenance" });
  assert.equal(previewView({ preview: { status: "quoted", amountRaw: "5000000", receiveRaw: "5100000", feeRaw: "0" } }, ctx).kind, "no", "figures that do not add up are never shown");
  assert.equal(previewView(null, ctx).kind, "no");
});

test("a failure says what to do: sign in again, wait, another network, or AGG's own words", () => {
  assert.deepEqual(problemOf(401, { error: { code: "SESSION_EXPIRED", message: "x" } }), { problem: "signIn", words: null });
  assert.deepEqual(problemOf(409, { error: { code: "NOT_LINKED" } }), { problem: "signIn", words: null });
  assert.deepEqual(problemOf(429, {}), { problem: "busy", words: null });
  assert.deepEqual(problemOf(400, { error: { code: "VALIDATION_ERROR", message: "Withdraw on a chain your account takes USDC on." } }), { problem: "chain", words: null });
  assert.deepEqual(problemOf(503, { error: { code: "UNAVAILABLE", message: "Something failed on our side; try again." } }), { problem: "other", words: "Something failed on our side; try again." });
  assert.deepEqual(problemOf(403, { error: { code: "FUNDING_OFF", message: "AGG runs on paper money now: there is nothing real to withdraw." } }), { problem: "unread", words: null }, "the mode not known: never called paper");
  assert.deepEqual(problemOf(403, { error: { code: "FUNDING_OFF" } }, "paper"), { problem: "paper", words: null }, "paper only where the page knows it");
  assert.deepEqual(problemOf(403, { error: { code: "FUNDING_OFF" } }, "live"), { problem: "unread", words: null });
  assert.deepEqual(problemOf(400, { error: { code: "VALIDATION_ERROR", message: "This wallet signed in as a smart wallet: withdraw on the chain it signed in on." } }), { problem: "smart", words: null });
});

test("a send: taken and how it stands, refused with nothing made, repriced with nothing sent, or not known", () => {
  const taken = sendView(200, { send: { outcome: "accepted", withdrawal: { withdrawalId: "wd_7f3a", phase: "in_flight", completedRaw: null, errorMessage: null } } });
  assert.deepEqual(taken, { kind: "taken", view: { id: "wd_7f3a", phase: "moving", receivedUsd: null, error: null } });
  assert.deepEqual(sendView(200, { send: { outcome: "refused", failure: { code: "VALIDATION_ERROR", message: "destinationChainId is not supported for USDC" } } }), { kind: "refused", problem: "chain", words: null });
  assert.deepEqual(sendView(200, { send: { outcome: "unknown", reason: "timeout" } }), { kind: "unknown" });
  assert.deepEqual(sendView(502, { error: { code: "UNAVAILABLE" } }), { kind: "unknown" }, "no answer that says either way: never «not sent»");
  assert.deepEqual(sendView(0, null), { kind: "unknown" }, "the page's own request lost: never «not sent»");
  assert.deepEqual(sendView(401, { error: { code: "SESSION_EXPIRED" } }), { kind: "refused", problem: "signIn", words: null }, "the first send, refused before AGG made anything");
  assert.deepEqual(sendView(200, { send: { outcome: "repriced", preview: { status: "quoted", receiveRaw: "4700000" } } }), { kind: "repriced", preview: { status: "quoted", receiveRaw: "4700000" } });
  assert.deepEqual(withdrawalView({ withdrawalId: "wd_7f3a", phase: "completed", completedRaw: "4771200", errorMessage: null }), { id: "wd_7f3a", phase: "done", receivedUsd: 4.7712, error: null });
  assert.equal(withdrawalView({ withdrawalId: "wd_7f3a", phase: "partial", completedRaw: "2490000", errorMessage: "One source could not be bridged" }).phase, "partly");
  assert.equal(withdrawalView({ withdrawalId: "wd_7f3a", phase: "failed", errorMessage: "Bridge liquidity unavailable" }).error, "Bridge liquidity unavailable");
  assert.equal(withdrawalView({ withdrawalId: "wd_7f3a", phase: "under_review" }).phase, "unknown", "a state not known is never shown as done");
  assert.equal(withdrawalView({}), null);
  assert.deepEqual(["moving", "unknown", "done", "partly", "failed"].map(ended), [false, false, true, true, true]);
});

test("a send again under the same id: a refusal says nothing of the first send — the withdrawal stays «checking», never «not sent»", () => {
  /* The first send reached AGG and its answer was lost; the second is turned away. Nothing of that says the money stayed. */
  for (const [status, body] of [
    [401, { error: { code: "SESSION_EXPIRED" } }],
    [429, { error: { code: "RATE_LIMITED" } }],
    [0, null],
    [403, { error: { code: "FUNDING_OFF" } }],
    [200, { send: { outcome: "refused", failure: { code: "RATE_LIMITED", message: "slow down" } } }],
    [200, { send: { outcome: "repriced", preview: {} } }],
    [200, { send: { outcome: "unknown", reason: "timeout" } }],
  ]) {
    assert.deepEqual(sendView(status, body, true), { kind: "unknown" }, `${status} ${JSON.stringify(body)}`);
  }
  assert.equal(sendView(200, { send: { outcome: "accepted", withdrawal: { withdrawalId: "wd_7f3a", phase: "in_flight" } } }, true).kind, "taken", "AGG's own «taken» is read on any send");
});

test("a lost answer: sent again only by the page that sent it, for a short while; then looked for, read with the balance", () => {
  const at = Date.parse("2026-11-20T12:00:00Z");
  assert.equal(mayRepeat({ at }, true, at + 10_000), true, "this page sent it, a moment ago");
  assert.equal(mayRepeat({ at }, true, at + REPEAT_MS), false, "past the window: read only");
  assert.equal(mayRepeat({ at }, false, at + 10_000), false, "a reload, or another tab: never sent again");
  const kept = { at, before: 12.5 };
  assert.equal(unlistedOf(kept, 12.5, at + 60_000), "checking", "a send may still be on its way");
  assert.equal(unlistedOf(kept, 12.5, at + SETTLE_MS), "notSent", "none can be any more, and the balance shows nothing gone");
  assert.equal(unlistedOf(kept, 7.5, at + SETTLE_MS), "unclear", "AGG lists none, the balance is lower: the person checks again");
  assert.equal(unlistedOf(kept, 7.5, at + NO_RECORD_MS), "noRecord", "long past and AGG lists none: never made");
  assert.equal(unlistedOf({ at, before: null }, 12.5, at + SETTLE_MS), "unclear", "the balance before not known: nothing said of it");
  assert.equal(unlistedOf(kept, null, at + SETTLE_MS), "unclear");
  assert.deepEqual([0, 1, 2, 3, 4, 10].map(lookAgainIn), [4_000, 4_000, 8_000, 15_000, 30_000, 30_000], "soon, then less often");
  assert.ok(LOOKS_BEFORE_PAUSE >= 6 && LOOKS_BEFORE_PAUSE <= 20, "then it pauses for «Check again»");
  assert.equal(balanceSame({ before: 12.5 }, 12.5), true);
  assert.equal(balanceSame({ before: 12.5 }, 7.5), false, "«as it was» only when read so");
  assert.equal(balanceSame({ before: null }, 12.5), false);
});

test("a click on «Withdraw»: the figures asked once more — at least what was shown, it goes with it; less, shown again", () => {
  const ctx = { availableUsd: 12.5, onChainUsd: 10, amountUsd: 5 };
  const at = (receiveRaw) => previewView({ preview: { status: "quoted", amountRaw: "5000000", receiveRaw, feeRaw: null } }, ctx);
  const shown = at("4770000");
  assert.deepEqual(confirmOf(shown, at("4770000")), { kind: "go", receiveRaw: "4770000" });
  assert.deepEqual(confirmOf(shown, at("4790000")), { kind: "go", receiveRaw: "4770000" }, "more now: it goes as the person saw it");
  assert.equal(confirmOf(shown, at("4760000")).kind, "again", "a cent less: shown, asked again");
  assert.equal(confirmOf(shown, previewView({ preview: { status: "unviable", reason: "route_unavailable" } }, ctx)).kind, "again");
  const now = Date.parse("2026-11-20T12:00:00Z");
  assert.equal(previewAgainIn(now + 30_000, now), 20_000, "at least every 20 s");
  assert.equal(previewAgainIn(now + 10_000, now), 8_000, "a moment before AGG's figure stops holding");
  assert.equal(previewAgainIn(now - 5_000, now), 1_000, "already past: at once, never a tight loop");
  assert.equal(previewAgainIn(null, now), 20_000);
});

test("a withdrawal kept in this browser until it ends: read whole or not at all, let go after a day", () => {
  const now = Date.parse("2026-11-20T12:00:00Z");
  const kept = { requestId: "7e57a11c-0000-4000-8000-000000000001", amount: "5", chainId: 8453, withdrawalId: "wd_7f3a", receiveUsd: 4.77, receiveRaw: "4770000", etaMinutes: 1, at: now - 60_000, before: 12.5, otherChain: false };
  assert.deepEqual(readKept(JSON.stringify(kept), now), kept);
  assert.deepEqual(readKept(JSON.stringify({ ...kept, receiveRaw: "4.77", before: -1, otherChain: "yes" }), now), { ...kept, receiveRaw: null, before: null, otherChain: false }, "what does not read is not made up");
  assert.equal(readKept(JSON.stringify({ ...kept, at: now - 90_000_000 }), now), null, "older than a day");
  assert.equal(readKept(JSON.stringify({ ...kept, requestId: "x" }), now), null);
  assert.equal(readKept(JSON.stringify({ ...kept, amount: "5e3" }), now), null);
  assert.equal(readKept("{", now), null);
  assert.equal(readKept(null, now), null);
  assert.deepEqual(readKept(JSON.stringify({ ...kept, withdrawalId: 7 }), now).withdrawalId, null, "not taken yet: asked again by its request id");
  assert.equal(readKept(JSON.stringify({ ...kept, etaMinutes: 900 }), now).etaMinutes, null, "a time no withdrawal takes is not said");
  assert.equal(keptKey("0xABC"), "rxn.withdraw.agg.0xabc", "under a name the Cookie Policy holds");
});

test("words: a typed sum keeps digits and one point; a wallet named short", () => {
  assert.equal(amountText("$1,5"), "1.5");
  assert.equal(amountText("12.3.4"), "12.34");
  assert.equal(amountText("0.1234567"), "0.123456");
  assert.equal(amountText("abc"), "");
  assert.equal(shortAddress(WALLET), "0x7e57…0a11");
});

test("a buy paid from the wallet itself: the figures come from the preview, the wallet's own quote is read at Review", () => {
  const own = { selfCustody: true, trading: true };
  const managedOnly = { selfCustody: false, trading: true };
  assert.equal(paysFromOwnWallet(own, 0, 5), true, "nothing at AGG: the wallet pays");
  assert.equal(paysFromOwnWallet(own, null, 5), true, "a balance not read yet covers nothing");
  assert.equal(paysFromOwnWallet(own, 4.99, 5), true, "a balance short of the buy does not cover it");
  assert.equal(paysFromOwnWallet(own, 5, 5), false, "money already at AGG is spent first");
  assert.equal(paysFromOwnWallet(managedOnly, 0, 5), false, "the switch off: the balance at AGG alone");
  assert.equal(paysFromOwnWallet(null, 0, 5), false, "no status read: nothing assumed");
  const ask = (status, managedUsd, more = {}) => quoteWalletOf({ signed: WALLET, trading: true, unread: false, status, managedUsd, spendUsd: 5, ...more });
  assert.equal(ask(own, 0), null, "signed in, the wallet pays, nothing at AGG: a quote against that empty balance would say «does not fill» and stop the ticket before the wallet is asked");
  assert.equal(ask(own, null), null, "the same while the balance is being read");
  assert.equal(ask(own, 12.5), WALLET, "the balance at AGG covers the buy: its own quote, as before");
  assert.equal(ask(managedOnly, 0), WALLET, "the switch off: the signed-in quote, as before");
  assert.equal(ask(managedOnly, 0, { signed: null }), null, "not signed in: the preview");
  assert.equal(ask(managedOnly, 12.5, { trading: false }), null, "trading closed: the preview");
  assert.equal(ask(managedOnly, 12.5, { unread: true }), null, "AGG's mode not read: nothing is priced to fill");
});
