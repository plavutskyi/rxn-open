import { test } from "node:test";
import assert from "node:assert/strict";

import { AGG_AGENT_MIN_LEFT_MS, AGG_AGENT_VALIDITY_MS, aggAgentApproval, aggAgentStoreKey, answerTimeoutMs, isAggAgentName, isOrderStep, isPostFillFee, filledOf, needsAggAgent, ordersFilled, planOf, provenSelfVenues, rawPlanOf, readCustody, readOrders, readRequests, readSignatures, roundOf, selfCustodyOn, selfCustodyVenues, stepKind, stopOf } from "./agg-custody.ts";

// AGG with no balance of its own: what is read off AGG's answers, and what the page is asked to sign — on
// AGG's request shapes as its docs give them (docs.agg.market/recipes/self-custody-signing). No key, no wallet here.

const NOW = Date.parse("2026-11-18T10:00:00Z");
const WALLET = "0x1111111111111111111111111111111111111111";
const AGENT = "0x2222222222222222222222222222222222222222";
const later = (s) => new Date(NOW + s * 1000).toISOString();
const ctx = { wallet: WALLET, agent: AGENT, now: NOW, limits: { spendUsd: 5, venues: ["polymarket", "hyperliquid"], books: [] } };
const typed = (chainId) => ({ domain: { name: "X", version: "1", chainId }, types: { Order: [{ name: "a", type: "uint256" }] }, primaryType: "Order", message: { a: "1" } });
const req = (over) => ({ stepId: "s1", type: "eip712", venue: "polymarket", signerAddress: WALLET, payload: typed(137), expiresAt: later(90), ...over });

test("RXN_AGG_SELF_CUSTODY: on by 1, true, yes or on; off by anything else", () => {
  for (const w of ["1", "true", "yes", "on", " ON "]) assert.equal(selfCustodyOn({ RXN_AGG_SELF_CUSTODY: w }), true, w);
  for (const w of [undefined, "", "0", "off", "self"]) assert.equal(selfCustodyOn({ RXN_AGG_SELF_CUSTODY: w }), false, String(w));
});

test("the venues a fill from the person's own wallet can trade: Kalshi, Novig and ProphetX need a key of the person's own and stay managed", () => {
  assert.deepEqual(selfCustodyVenues(["kalshi", "polymarket", "limitless", "opinion", "predict", "novig", "prophetx", "myriad", "tiprun"]), ["polymarket", "limitless", "predict", "myriad", "tiprun"]);
  assert.deepEqual(selfCustodyVenues(["kalshi"]), []);
});

test("a buy from one's own wallet is quoted only where its whole path has been walked: Polymarket — never AGG's pick of Predict or Limitless", () => {
  assert.deepEqual(provenSelfVenues(["kalshi", "polymarket", "limitless", "predict", "myriad", "hyperliquid"]), ["polymarket"]);
  assert.deepEqual(provenSelfVenues(["limitless", "predict"]), [], "no proven venue open here: nothing quoted from the wallet");
});

test("the quote's warnings: RXN's fee not collected blocks nothing; anything else is said before a signature", () => {
  assert.deepEqual(readCustody(undefined), { blocking: [], feeWaived: false });
  const fee = readCustody([{ reason: "self_custody_app_fee", message: "One funding source per fee" }]);
  assert.deepEqual(fee, { blocking: [], feeWaived: true });
  const blocked = readCustody([{ reason: "self_custody_limitless_foreign_profile", message: "This wallet has its own Limitless account." }, { reason: "self_custody_app_fee", message: "x" }, { nonsense: true }]);
  assert.equal(blocked.blocking.length, 1);
  assert.equal(blocked.blocking[0].reason, "self_custody_limitless_foreign_profile");
  assert.equal(blocked.feeWaived, true);
});

test("AGG's pending requests read defensively: a shape not whole is left out", () => {
  const read = readRequests([req(), { stepId: "", type: "eip712" }, { stepId: "s2", type: "mystery", signerAddress: WALLET, expiresAt: later(1) }, req({ stepId: "s3", optional: true, purpose: "hl_referral", chainId: 42161 })]);
  assert.deepEqual(read.map((r) => r.stepId), ["s1", "s3"]);
  assert.equal(read[1].optional, true);
  assert.equal(read[1].chainId, 42161);
  assert.deepEqual(readRequests("x"), []);
});

test("each request answered as its type says, by the wallet it names", () => {
  const order = rawPlanOf(readRequests([req()])[0], ctx);
  assert.equal(order.kind, "typed");
  assert.equal(order.by, "wallet");
  assert.equal(order.chainId, 137, "the wallet goes to the domain's chain first");
  // A Hyperliquid order parked for the agent: signed by the agent, never the wallet (chainId 1337 is no wallet's).
  const hl = rawPlanOf(readRequests([req({ type: "hl_l1_action", signerAddress: AGENT, payload: typed(1337) })])[0], ctx);
  assert.deepEqual([hl.kind, hl.by, hl.chainId], ["typed", "agent", null]);
  // A user-signed Hyperliquid action (a transfer out of HyperCore) is the wallet's, on its own chain.
  const transfer = rawPlanOf(readRequests([req({ venue: "hyperliquid", payload: typed(42161) })])[0], ctx);
  assert.deepEqual([transfer.by, transfer.chainId], ["wallet", 42161]);
  assert.deepEqual(rawPlanOf(readRequests([req({ type: "personal_sign", payload: "Sign in to Predict" })])[0], ctx), { kind: "message", message: "Sign in to Predict" });
  assert.deepEqual(rawPlanOf(readRequests([req({ type: "personal_sign", payload: { raw: "0xabcd" } })])[0], ctx), { kind: "message", message: { raw: "0xabcd" } });
  const send = rawPlanOf(readRequests([req({ type: "transaction", payload: { chainId: "8453", to: "0x3333333333333333333333333333333333333333", value: "0", data: "0x095ea7b3" } })])[0], ctx);
  assert.deepEqual(send, { kind: "send", chainId: 8453, to: "0x3333333333333333333333333333333333333333", value: "0", data: "0x095ea7b3" });
  assert.equal(rawPlanOf(readRequests([req({ type: "safe_tx" })])[0], ctx).kind, "safe");
  // What a browser wallet cannot do is refused, never guessed at.
  assert.deepEqual(rawPlanOf(readRequests([req({ type: "eip7702_authorization", payload: {} })])[0], ctx), { kind: "refuse", why: "eip7702" });
  assert.deepEqual(rawPlanOf(readRequests([req({ type: "solana_transaction", payload: {} })])[0], ctx), { kind: "refuse", why: "solana" });
  assert.deepEqual(rawPlanOf(readRequests([req({ type: "transaction", payload: { chainId: "8453", to: "nope" } })])[0], ctx), { kind: "refuse", why: "shape" });
  // Another wallet's (an app's own payer), or past its time: left alone.
  assert.deepEqual(rawPlanOf(readRequests([req({ signerAddress: "0x4444444444444444444444444444444444444444" })])[0], ctx), { kind: "skip", why: "not-ours" });
  assert.deepEqual(rawPlanOf(readRequests([req({ expiresAt: later(-1) })])[0], ctx), { kind: "skip", why: "expired" });
});

test("a round, as AGG orders it: the fee pre-sign waits for the order's signature; a referral goes with the order", () => {
  const pending = readRequests([
    req({ stepId: "fee", optional: true, purpose: "app_fee" }),
    req({ stepId: "hl-sign-1" }),
    req({ stepId: "ref", optional: true, purpose: "hl_referral" }),
    req({ stepId: "payer", signerAddress: "0x4444444444444444444444444444444444444444" }),
  ]);
  const at = (answered, orderSubmitted) => roundOf(pending, { ...ctx, answered: new Set(answered), orderSubmitted }).map((r) => r.stepId);
  assert.deepEqual(at([], false), ["hl-sign-1", "ref"], "the referral in the order's batch, never a round later");
  assert.deepEqual(at(["hl-sign-1", "ref"], false), [], "the fee pre-sign is held until the order's signature went");
  assert.deepEqual(at(["hl-sign-1", "ref"], true), ["fee"]);
  assert.deepEqual(at(["hl-sign-1", "ref", "fee"], true), []);
  assert.equal(answerTimeoutMs(pending[0]), 55_000);
  assert.equal(answerTimeoutMs(pending[1]), undefined, "a required step waits for the person");
  assert.deepEqual(pending.map(stepKind), ["fee", "order", "referral", "setup"]);
});

test("after a step is declined or runs out: «nothing went» only while nothing was handed over and no order reached a venue", () => {
  const none = readOrders([]);
  const placed = readOrders([{ venue: "hyperliquid", event: null, venueOrderId: "91" }, { nope: 1 }]);
  const filled = readOrders([{ venue: "polymarket", event: "filled" }]);
  assert.deepEqual(placed, [{ venue: "hyperliquid", event: null, placed: true }]);
  assert.equal(stopOf({ submitted: false, orders: none }), "nothing-went");
  assert.equal(stopOf({ submitted: true, orders: none }), "read-on", "a signature went: the trade may stand");
  assert.equal(stopOf({ submitted: false, orders: placed }), "read-on");
  assert.equal(ordersFilled(filled), true);
  assert.equal(ordersFilled(placed), false);
  assert.equal(isPostFillFee(req({ purpose: "app_fee" }), true), true, "the fee asked after the fill: declined, the trade is done");
  assert.equal(isOrderStep("poly-sign-a"), true);
});

test("signatures handed back read whole or not at all", () => {
  const sig = `0x${"ab".repeat(65)}`;
  const hash = `0x${"cd".repeat(32)}`;
  assert.deepEqual(readSignatures([{ stepId: "a", signature: sig }, { stepId: "b", txHash: hash }]), [{ stepId: "a", signature: sig }, { stepId: "b", txHash: hash }]);
  assert.equal(readSignatures([{ stepId: "a", signature: sig, txHash: hash }]), null, "one of the two, not both");
  assert.equal(readSignatures([{ stepId: "a", signature: sig }, { stepId: "a", signature: sig }]), null, "a step once");
  assert.equal(readSignatures([{ stepId: "a", txHash: "0x12" }]), null);
  assert.equal(readSignatures([]), null);
  assert.equal(readSignatures(Array.from({ length: 33 }, (_, i) => ({ stepId: `s${i}`, signature: sig }))), null, "at most 32");
});

test("the agent `agg`: approved again when missing, replaced, or ending within a day; its approval on the wallet's own chain", () => {
  assert.equal(isAggAgentName("agg"), true);
  assert.equal(isAggAgentName("agg valid_until 1800000000000"), true);
  assert.equal(isAggAgentName("RXN valid_until 1800000000000"), false);
  const agents = [{ address: AGENT, name: `agg valid_until ${NOW + 30 * 86_400_000}`, validUntil: NOW + 30 * 86_400_000 }];
  assert.equal(needsAggAgent(AGENT, agents, NOW), false);
  assert.equal(needsAggAgent(null, agents, NOW), true, "none held in this browser");
  assert.equal(needsAggAgent("0x5555555555555555555555555555555555555555", agents, NOW), true, "replaced from another device");
  assert.equal(needsAggAgent(AGENT, [{ ...agents[0], validUntil: NOW + AGG_AGENT_MIN_LEFT_MS - 1 }], NOW), true, "ending within a day");
  assert.equal(needsAggAgent(AGENT, [{ ...agents[0], name: "RXN" }], NOW), true, "RXN's own key is not AGG's agent");
  const { action, typedData, validUntil } = aggAgentApproval({ agentAddress: AGENT, chainId: 42161, nonce: NOW, network: "mainnet" });
  assert.equal(validUntil, NOW + AGG_AGENT_VALIDITY_MS);
  assert.deepEqual(action, { type: "approveAgent", signatureChainId: "0xa4b1", hyperliquidChain: "Mainnet", agentAddress: AGENT, agentName: `agg valid_until ${validUntil}`, nonce: NOW });
  assert.equal(typedData.domain.chainId, 42161, "the wallet's own chain: no switch");
  assert.equal(typedData.primaryType, "HyperliquidTransaction:ApproveAgent");
  assert.deepEqual(typedData.types["HyperliquidTransaction:ApproveAgent"].map((f) => f.name), ["hyperliquidChain", "agentAddress", "agentName", "nonce"]);
  assert.equal(aggAgentStoreKey("0xABCDEF0000000000000000000000000000000001", "mainnet"), "agg:hl-agent:mainnet:0xabcdef0000000000000000000000000000000001");
  assert.throws(() => aggAgentApproval({ agentAddress: "nope", chainId: 1, nonce: 1, network: "mainnet" }));
});

test("an event is bought here only where a venue it trades on needs no key of the person's — else «View only»", async () => {
  const { canBuyOn, viewOnlyVenues } = await import("./agg-custody.ts");
  assert.equal(canBuyOn(["kalshi"]), false, "Kalshi alone: view only");
  assert.equal(canBuyOn(["kalshi", "novig", "prophetx"]), false);
  assert.equal(canBuyOn(["Kalshi"]), false, "in any case");
  assert.equal(canBuyOn(["polymarket", "kalshi"]), true, "Polymarket beside it: the quote decides");
  assert.equal(canBuyOn([]), true, "venues not known: left to the quote");
  assert.equal(canBuyOn(["limitless"], ["polymarket"]), false, "a venue not open here");
  assert.equal(canBuyOn(["limitless"], []), true, "no list named: every venue but the keyed ones");
  assert.equal(canBuyOn(["polymarket"], ["polymarket", "limitless"]), true);
  assert.deepEqual(viewOnlyVenues(["polymarket", "kalshi", "novig"]), ["kalshi", "novig"]);
  assert.deepEqual(viewOnlyVenues(["kalshi"], ["polymarket"]), ["kalshi"]);
});

test("what a run filled, by AGG's own six-decimal amounts on its orders — never the quote's figures in their place", () => {
  const orders = readOrders([
    { venue: "polymarket", event: "filled", actualSharesRaw: "8490154", filledAmountRaw: "3990000" },
    { venue: "polymarket", event: "partial_fill", actualSharesRaw: "1000000" },
  ]);
  assert.deepEqual(orders[0], { venue: "polymarket", event: "filled", placed: true, shares: 8.490154, usd: 3.99 });
  assert.deepEqual(filledOf(orders), { shares: 9.490154, usd: 3.99 });
  assert.deepEqual(filledOf(readOrders([{ venue: "polymarket", event: "filled" }])), { shares: null, usd: null }, "AGG names none: none said");
  assert.deepEqual(readOrders([{ venue: "polymarket", event: "filled", actualSharesRaw: "-5", filledAmountRaw: "x" }])[0], { venue: "polymarket", event: "filled", placed: true });
});

test("a sale's fee: the quote's rate only where AGG charges one, never above the deployment's own", async () => {
  const { saleFeeBips } = await import("./agg-custody.ts");
  assert.equal(saleFeeBips({ bips: 500, charged: true }, 50), 50, "AGG says 5 %: held to RXN's 0.5 %");
  assert.equal(saleFeeBips({ bips: 30, charged: true }, 50), 30);
  assert.equal(saleFeeBips({ bips: 50, charged: true }, null), 0, "the deployment's rate not read: no fee");
  assert.equal(saleFeeBips({ bips: 50, charged: false }, 50), 0, "not charged: no fee");
  assert.equal(saleFeeBips({ bips: Number.NaN, charged: true }, 50), 0);
  assert.equal(saleFeeBips(null, 50), 0);
});
