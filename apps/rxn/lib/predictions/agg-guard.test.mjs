import { test } from "node:test";
import assert from "node:assert/strict";
import { guardAgent, guardMessage, guardSafe, guardTransaction, guardTyped, orderToken, readBooks, readCall } from "./agg-guard.ts";
import { planOf, readRequests } from "./agg-custody.ts";
import { batchPayload } from "./fixtures/agg-poly-wallet.mjs";

// What a fill from one's own wallet may sign: held to the route's venues and their published contracts —
// made-up addresses only, in the shape the server's register hands the page.
const WALLET = "0x7e57000000000000000000000000000000000a11";
const OTHER = "0x7e57000000000000000000000000000000000bad";
const POLY = { venue: "polymarket", chainId: 137, collateral: [{ address: "0x7e57000000000000000000000000000000000c01", decimals: 6 }], spenders: ["0x7e57000000000000000000000000000000000e01"], orderDomains: [{ name: "Polymarket CTF Exchange", verifyingContract: "0x7e57000000000000000000000000000000000e01" }], unlimitedApproval: false };
const LIMITLESS = { venue: "limitless", chainId: 8453, collateral: [{ address: "0x7e57000000000000000000000000000000000c02", decimals: 6 }], spenders: ["0x7e57000000000000000000000000000000000e02"], orderDomains: [{ name: "Limitless CTF Exchange", verifyingContract: "0x7e57000000000000000000000000000000000e02" }], unlimitedApproval: true };
const PREDICT = { venue: "predict", chainId: 56, collateral: [{ address: "0x7e57000000000000000000000000000000000c03", decimals: 18 }], spenders: ["0x7e57000000000000000000000000000000000e03"], orderDomains: [], unlimitedApproval: true };
const route = (...books) => ({ spendUsd: 5, venues: books.map((b) => b.venue), books });
const ZERO = "0x0000000000000000000000000000000000000000";
const BUILDER = "0x7e57000000000000000000000000000000000b1d";
const FEE_TO = "0x7e57000000000000000000000000000000000fee";
/** A book with the deployment's pinned addresses, as the server sends it with a quote. */
const pins = (book) => ({ ...book, builders: [BUILDER], feeTo: [FEE_TO] });
const word = (n) => BigInt(n).toString(16).padStart(64, "0");
const call = (selector, to, amount) => `0x${selector}${to.slice(2).padStart(64, "0")}${word(amount)}`;
const MAX = (1n << 256n) - 1n;
const approve = (book, spender, amount, over = {}) => ({ chainId: book.chainId, to: book.collateral[0].address, value: "0", data: call("095ea7b3", spender, amount), ...over });

test("a step's venue must be on the route, on its own chain, approving its own token to its own contracts", () => {
  /* The bypass: a route on Polymarket only, a step that says «limitless», an unlimited approval on Polygon. */
  assert.deepEqual(guardTransaction(approve(POLY, OTHER, MAX), "limitless", route(POLY)), { ok: false, why: "venue" });
  assert.deepEqual(guardTransaction(approve(LIMITLESS, LIMITLESS.spenders[0], MAX, { chainId: 137 }), "limitless", route(LIMITLESS)), { ok: false, why: "chain" });
  assert.deepEqual(guardTransaction(approve(LIMITLESS, OTHER, MAX), "limitless", route(LIMITLESS)), { ok: false, why: "recipient" }, "a spender not the venue's");
  assert.deepEqual(guardTransaction(approve(LIMITLESS, LIMITLESS.spenders[0], MAX, { to: OTHER }), "limitless", route(LIMITLESS)), { ok: false, why: "recipient" }, "a token not the venue's");
  assert.equal(guardTransaction(approve(LIMITLESS, LIMITLESS.spenders[0], MAX), "limitless", route(LIMITLESS)).ok, true, "as Limitless documents it");
  assert.deepEqual(guardTransaction(approve(POLY, POLY.spenders[0], MAX), "polymarket", route(POLY)), { ok: false, why: "amount" }, "unlimited only where the venue takes it");
});

test("decimals from the token, never from the route: a million dollars is never a $5 step, and the step never says «≤ $5» over more", () => {
  assert.deepEqual(guardTransaction(approve(POLY, POLY.spenders[0], 1_000_000_000_000n), "polymarket", route(POLY, PREDICT)), { ok: false, why: "amount" });
  assert.deepEqual(guardTransaction(approve(POLY, POLY.spenders[0], 10n ** 12n), "polymarket", route(POLY, PREDICT)), { ok: false, why: "amount" }, "Predict on the route does not make USDC eighteen-decimal");
  const ok = guardTransaction(approve(POLY, POLY.spenders[0], 5_040_000n), "polymarket", route(POLY));
  assert.equal(ok.detail, "→ 0x7e57…0e01 · $5.04", "the step says what it approves, as it is");
  const order = (makerAmount) => ({ domain: { name: "Polymarket CTF Exchange", chainId: 137, verifyingContract: POLY.orderDomains[0].verifyingContract }, primaryType: "Order", message: { maker: WALLET, taker: ZERO, makerAmount: String(makerAmount), takerAmount: String(BigInt(makerAmount) * 2n), side: 0 } });
  assert.equal(guardTyped(order(5_000_000), WALLET, "polymarket", route(POLY), null).ok, true);
  assert.deepEqual(guardTyped(order(10n ** 18n), WALLET, "polymarket", route(POLY, PREDICT), null), { ok: false, why: "amount" }, "the order's makerAmount is held to the trade");
  assert.equal(guardTransaction(approve(PREDICT, PREDICT.spenders[0], 5n * 10n ** 18n), "predict", route(PREDICT)).ok, true, "eighteen decimals where the token has them");
});

test("typed data by kind: a known order, ClobAuth, Hyperliquid's own, a permit; every other kind refused", () => {
  const typed = (primaryType, message, domain = { chainId: 137 }) => guardTyped({ domain, primaryType, message }, WALLET, "polymarket", route(POLY), null);
  assert.deepEqual(typed("SafeTx", { to: POLY.collateral[0].address, value: "0", data: call("095ea7b3", POLY.spenders[0], 1), operation: 1 }), { ok: false, why: "operation" }, "a SafeTx as eip712: held as a Safe transaction");
  assert.deepEqual(typed("HyperliquidTransaction:ApproveAgent", { agentAddress: OTHER, agentName: "x" }), { ok: false, why: "kind" });
  assert.deepEqual(typed("HyperliquidTransaction:ConvertToMultiSigUser", { signers: "{}" }), { ok: false, why: "kind" });
  assert.deepEqual(typed("PermitSingle", { details: { amount: String(MAX) }, spender: OTHER }), { ok: false, why: "kind" }, "Permit2");
  assert.deepEqual(guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:SendAsset", message: { destination: OTHER, token: "UBTC:0x0", amount: "0.05" } }, WALLET, "polymarket", route(POLY), "app_fee"), { ok: false, why: "kind" }, "a fee in UBTC is not a USDC fee");
  assert.deepEqual(guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:UsdSend", message: { destination: OTHER, amount: "0.05" } }, WALLET, "polymarket", route(POLY), "app_fee"), { ok: false, why: "recipient" }, "a fee to an address no one pinned");
  assert.equal(guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:UsdSend", message: { destination: FEE_TO, amount: "0.05" } }, WALLET, "polymarket", route(pins(POLY)), "app_fee").ok, true, "a fee of a fee's size to the pinned address");
  assert.deepEqual(guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:SendAsset", message: { destination: OTHER, token: "USDC", amount: "5" } }, WALLET, "polymarket", route(POLY), "funding"), { ok: false, why: "recipient" });
  assert.equal(typed("ClobAuth", { address: WALLET }, { name: "ClobAuthDomain", chainId: 137 }).ok, true);
  assert.equal(typed("Permit", { spender: POLY.spenders[0], value: "5000000" }, { chainId: 137, verifyingContract: POLY.collateral[0].address }).ok, true);
  assert.deepEqual(typed("Permit", { spender: OTHER, value: "5000000" }, { chainId: 137, verifyingContract: POLY.collateral[0].address }), { ok: false, why: "recipient" });
  assert.deepEqual(typed("Order", { makerAmount: "1" }, { name: "Some Exchange", chainId: 137, verifyingContract: OTHER }), { ok: false, why: "recipient" }, "an order on a domain not the venue's");
  assert.deepEqual(guardMessage({ raw: `0x${"ab".repeat(32)}` }, "polymarket", route(POLY)), { ok: false, why: "kind" }, "a raw hash the wallet cannot show");
  assert.equal(guardMessage("Sign in to Predict", "polymarket", route(POLY)).ok, true);
});

test("a Safe transaction and the key: a plain call on the venue's chain; the key only for a Hyperliquid order", () => {
  assert.equal(guardSafe({ to: POLY.collateral[0].address, value: "0", data: call("095ea7b3", POLY.spenders[0], 5_000_000), operation: 0 }, 137, "polymarket", route(POLY)).ok, true);
  assert.deepEqual(guardSafe({ to: POLY.collateral[0].address, value: "0", data: call("a9059cbb", OTHER, 1), operation: 0 }, 137, "polymarket", route(POLY)), { ok: false, why: "call" }, "a transfer out of the Safe");
  assert.deepEqual(guardTransaction({ chainId: 137, to: POLY.collateral[0].address, value: "1", data: call("095ea7b3", POLY.spenders[0], 1) }, "polymarket", route(POLY)), { ok: false, why: "value" });
  assert.deepEqual(guardTransaction({ chainId: 8453, to: LIMITLESS.collateral[0].address, value: "0", data: call("a22cb465", LIMITLESS.spenders[0], 1) }, "limitless", route(LIMITLESS)), { ok: false, why: "call" });
  assert.equal(guardAgent({ stepId: "hl-sign-1", venue: "hyperliquid" }, { spendUsd: 5, venues: ["hyperliquid"], books: [] }).ok, true);
  assert.deepEqual(guardAgent({ stepId: "fee-1", venue: "hyperliquid" }, { spendUsd: 5, venues: ["hyperliquid"], books: [] }), { ok: false, why: "agent" });
  assert.deepEqual(readCall(call("095ea7b3", OTHER, 5)), { call: "approve", to: OTHER, amount: 5n });
});

test("planOf always holds a step to the trade; books that do not read whole guard nothing", () => {
  const req = readRequests([{ stepId: "s1", type: "transaction", venue: "polymarket", signerAddress: WALLET, payload: { chainId: "137", to: POLY.collateral[0].address, value: "0", data: call("095ea7b3", OTHER, MAX) }, expiresAt: new Date(Date.now() + 60_000).toISOString() }])[0];
  assert.deepEqual(planOf(req, { wallet: WALLET, agent: null, now: Date.now(), limits: route(POLY) }), { kind: "refuse", why: "recipient" });
  assert.deepEqual(readBooks([POLY, { venue: "x", chainId: 1, collateral: [] }, null]), [POLY]);
});

test("an order is a buy, open to any taker, at no more a share than the quote said", () => {
  const book = { ...POLY, priceCap: 0.418 };
  const order = (over = {}) => ({ domain: { name: "Polymarket CTF Exchange", chainId: 137, verifyingContract: POLY.orderDomains[0].verifyingContract }, primaryType: "Order", message: { maker: WALLET, taker: ZERO, makerAmount: "5000000", takerAmount: "12500000", side: 0, ...over } });
  assert.deepEqual(guardTyped(order(), WALLET, "polymarket", route(book), null), { ok: true, detail: "$5.00" }, "$5 for 12.5 shares: 40¢ each, as quoted");
  assert.equal(guardTyped(order({ side: "0" }), WALLET, "polymarket", route(book), null).ok, true, "the side as a string");
  assert.equal(guardTyped(order({ side: "BUY" }), WALLET, "polymarket", route(book), null).ok, true, "the side as the word");
  /* A SELL of 5e6 shares for one unit, inside the trade's sum. */
  assert.deepEqual(guardTyped(order({ side: 1, makerAmount: "5000000", takerAmount: "1" }), WALLET, "polymarket", route(book), null), { ok: false, why: "side" });
  assert.deepEqual(guardTyped(order({ side: "SELL" }), WALLET, "polymarket", route(book), null), { ok: false, why: "side" });
  assert.deepEqual(guardTyped(order({ side: undefined }), WALLET, "polymarket", route(book), null), { ok: false, why: "side" }, "no side, no signature");
  assert.deepEqual(guardTyped(order({ taker: OTHER }), WALLET, "polymarket", route(book), null), { ok: false, why: "taker" }, "an order only one counterparty can fill");
  assert.deepEqual(guardTyped(order({ taker: 7 }), WALLET, "polymarket", route(book), null), { ok: false, why: "taker" });
  assert.deepEqual(guardTyped(order({ takerAmount: "5000000" }), WALLET, "polymarket", route(book), null), { ok: false, why: "price" }, "the quote said 40¢, the order pays $1 a share");
  assert.deepEqual(guardTyped(order({ takerAmount: undefined }), WALLET, "polymarket", route(book), null), { ok: false, why: "shape" });
  assert.deepEqual(guardTyped(order({ takerAmount: "0" }), WALLET, "polymarket", route(book), null), { ok: false, why: "price" }, "no shares for the money");
  /* Without a cap from the quote the order is still held to $1 a share. */
  assert.equal(guardTyped(order({ takerAmount: "5000000" }), WALLET, "polymarket", route(POLY), null).ok, true);
  assert.deepEqual(guardTyped(order({ takerAmount: "4999999" }), WALLET, "polymarket", route(POLY), null), { ok: false, why: "price" }, "over $1 a share, never");
  assert.equal(guardTyped({ ...order(), message: { maker: WALLET, makerAmount: "5000000", takerAmount: "12500000", side: 0 } }, WALLET, "polymarket", route(book), null).ok, true, "an order format with no taker field is open to any");
});

test("an order names the outcome the server read for the event, where it read one", () => {
  const TOKEN = "71321045679252212594626385532706912750332728571942532289631379312455583992563";
  const order = (tokenId) => ({ domain: { name: "Polymarket CTF Exchange", chainId: 137, verifyingContract: POLY.orderDomains[0].verifyingContract }, primaryType: "Order", message: { maker: WALLET, taker: ZERO, tokenId, makerAmount: "5000000", takerAmount: "12500000", side: 0 } });
  const book = { ...POLY, tokenIds: [TOKEN] };
  assert.equal(guardTyped(order(TOKEN), WALLET, "polymarket", route(book), null).ok, true);
  assert.equal(guardTyped(order(`0x${BigInt(TOKEN).toString(16)}`), WALLET, "polymarket", route(book), null).ok, true, "the same token written in hex");
  assert.deepEqual(guardTyped(order("12345"), WALLET, "polymarket", route(book), null), { ok: false, why: "outcome" }, "another market's token");
  assert.deepEqual(guardTyped(order(undefined), WALLET, "polymarket", route(book), null), { ok: false, why: "outcome" });
  assert.equal(guardTyped(order("12345"), WALLET, "polymarket", route(POLY), null).ok, true, "no token read: the fill holds the venue's orders to one (agg-fill)");
  assert.deepEqual(readBooks([{ ...POLY, tokenIds: [TOKEN, "nope", 7] }])[0].tokenIds, [TOKEN, "7"]);
  assert.equal(orderToken({ tokenId: "0x10" }), "16");
  assert.equal(orderToken({ tokenId: "-1" }), null);
});

test("the builder and the fee's address are the deployment's pinned ones", () => {
  const approve = (builder, maxFeeRate = "0.1%") => guardTyped({ domain: { chainId: 42161 }, primaryType: "HyperliquidTransaction:ApproveBuilderFee", message: { builder, maxFeeRate } }, WALLET, "hyperliquid", { spendUsd: 5, venues: ["hyperliquid"], books: readBooks([{ venue: "hyperliquid", chainId: 1337, collateral: [], builders: [BUILDER], feeTo: [FEE_TO] }]) }, null);
  assert.deepEqual(approve(BUILDER), { ok: true, detail: "≤ 0.1%" });
  assert.deepEqual(approve(BUILDER.toUpperCase().replace("0X", "0x")), { ok: true, detail: "≤ 0.1%" }, "the address in any case");
  assert.deepEqual(approve(OTHER), { ok: false, why: "recipient" }, "a builder no one pinned takes no fee from every trade");
  assert.deepEqual(approve(BUILDER, "0.2%"), { ok: false, why: "amount" });
  assert.deepEqual(guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:ApproveBuilderFee", message: { builder: BUILDER, maxFeeRate: "0.1%" } }, WALLET, "hyperliquid", { spendUsd: 5, venues: ["hyperliquid"], books: [] }, null), { ok: false, why: "recipient" }, "nothing pinned: nothing approved");
  const send = (destination, amount, purpose = "app_fee") => guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:UsdSend", message: { destination, amount } }, WALLET, "polymarket", route(pins(POLY)), purpose);
  assert.equal(send(FEE_TO, "0.05").ok, true);
  assert.deepEqual(send(OTHER, "0.05"), { ok: false, why: "recipient" });
  assert.deepEqual(send(FEE_TO, "0.5"), { ok: false, why: "recipient" }, "more than a fee's size is no fee");
  assert.deepEqual(send(FEE_TO, "0.05", "funding"), { ok: false, why: "recipient" }, "the fee's address takes fees only");
  assert.equal(send(WALLET, "5", "funding").ok, true, "one's own account, as before");
});

test("the books carry the quote's cap and the pinned addresses; a cap that is no share's price is left out", () => {
  const [poly, hl] = readBooks([{ ...pins(POLY), priceCap: 0.418 }, { venue: "hyperliquid", chainId: 1337, collateral: [], spenders: [], orderDomains: [], builders: [BUILDER, "nope"], feeTo: [FEE_TO] }]);
  assert.equal(poly.priceCap, 0.418);
  assert.deepEqual(poly.builders, [BUILDER]);
  assert.deepEqual(hl.builders, [BUILDER], "an address that is not one is left out");
  assert.deepEqual(hl.collateral, [], "Hyperliquid's book holds pins only");
  assert.equal(readBooks([{ ...POLY, priceCap: 1.5 }])[0].priceCap, undefined);
  assert.equal(readBooks([{ ...POLY, priceCap: "0.4" }])[0].priceCap, undefined);
  /* A pins-only book guards no token step: an approval on it is refused. */
  assert.equal(guardTransaction({ chainId: 1337, to: OTHER, value: "0", data: call("095ea7b3", OTHER, 1) }, "hyperliquid", { spendUsd: 5, venues: ["hyperliquid"], books: [hl] }).ok, false);
});

test("a buy on another venue paid from the person's Hyperliquid account: USDC to the bridge's published depository, never more than the trade, and nothing else of Hyperliquid's", async () => {
  const { HL_BRIDGE_DEPOSITORIES } = await import("./agg-guard.ts");
  assert.deepEqual(HL_BRIDGE_DEPOSITORIES, ["0x66cf0aace1b4e562593bec10ec7868fba9932224"], "Relay's depository on Hyperliquid, as Relay's own list of chains names it");
  const DEPOSITORY = "0x66CF0aACE1b4E562593bEC10ec7868fba9932224";
  /* As AGG sends it: the step is Hyperliquid's by name, the route trades Polymarket alone. */
  const hl = (primaryType, message, purpose = null, limits = route(POLY)) => guardTyped({ domain: { name: "HyperliquidSignTransaction", chainId: 1, verifyingContract: "0x0000000000000000000000000000000000000000" }, primaryType, message }, WALLET, "hyperliquid", limits, purpose);
  const send = (over = {}) => ({ nonce: 1, token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "5", sourceDex: "", destination: DEPOSITORY, destinationDex: "", fromSubAccount: "", hyperliquidChain: "Mainnet", ...over });
  const taken = hl("HyperliquidTransaction:SendAsset", send());
  assert.equal(taken.ok, true, JSON.stringify(taken));
  assert.match(taken.detail, /→ 0x66CF…2224 · \$5\.00/, "the ticket says where the money goes and how much");
  assert.equal(hl("HyperliquidTransaction:UsdSend", { destination: DEPOSITORY, amount: "5" }).ok, true);
  assert.deepEqual(hl("HyperliquidTransaction:SendAsset", send({ amount: "5.5" })), { ok: false, why: "amount" }, "more than the trade");
  assert.deepEqual(hl("HyperliquidTransaction:SendAsset", send({ amount: "500" })), { ok: false, why: "amount" });
  assert.deepEqual(hl("HyperliquidTransaction:SendAsset", send({ destination: OTHER })), { ok: false, why: "recipient" }, "an address the bridge never published");
  assert.deepEqual(hl("HyperliquidTransaction:SendAsset", send({ destination: FEE_TO }), "funding", route(pins(POLY))), { ok: false, why: "recipient" }, "the fee address takes a fee, never the trade's money");
  assert.deepEqual(hl("HyperliquidTransaction:SendAsset", send({ token: "UBTC:0x0" })), { ok: false, why: "kind" }, "USDC alone");
  assert.deepEqual(hl("HyperliquidTransaction:SendAsset", send({ amount: undefined })), { ok: false, why: "shape" });
  assert.equal(hl("HyperliquidTransaction:SendAsset", send({ destination: WALLET })).ok, true, "to the person's own account, as before");
  assert.equal(hl("HyperliquidTransaction:UsdClassTransfer", { amount: "5", toPerp: false }).ok, true, "a move between the person's own accounts");
  assert.deepEqual(hl("HyperliquidTransaction:UsdClassTransfer", { amount: "50", toPerp: false }), { ok: false, why: "amount" });
  /* Nothing else of Hyperliquid's passes for a route that does not trade there. */
  assert.deepEqual(hl("HyperliquidTransaction:ApproveBuilderFee", { builder: BUILDER, maxFeeRate: "0.05%" }, null, route(pins(POLY))), { ok: false, why: "venue" });
  assert.deepEqual(hl("HyperliquidTransaction:ApproveAgent", { agentAddress: OTHER, agentName: "x" }), { ok: false, why: "venue" });
  assert.deepEqual(hl("HyperliquidTransaction:Withdraw", { destination: DEPOSITORY, amount: "5" }), { ok: false, why: "venue" });
  assert.deepEqual(hl("Order", { makerAmount: "5000000", takerAmount: "10000000", side: 0 }), { ok: false, why: "venue" });
  /* And a step of a venue the route does not have is refused as before, whatever it is. */
  assert.deepEqual(guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:SendAsset", message: send() }, WALLET, "limitless", route(POLY), null), { ok: false, why: "venue" });
});

test("the bridge’s note for a transfer from Hyperliquid: Relay's nonce-mapping, whole and about the person's own wallet — it names no money", () => {
  const DOMAIN = { name: "RelayNonceMapping", version: "2", chainId: 1, verifyingContract: "0x0000000000000000000000000000000000000000" };
  const note = (over = {}, domain = DOMAIN, venue = "hyperliquid", limits = route(POLY)) =>
    guardTyped({ domain, primaryType: "NonceMapping", message: { chainId: "hyperliquid", wallet: WALLET, depositor: WALLET, id: `0x${"3b".repeat(32)}`, nonce: 1770329064777, ...over } }, WALLET, venue, limits, null);
  assert.deepEqual(note(), { ok: true, detail: null }, "as Relay documents it for a Hyperliquid deposit");
  assert.equal(note({ wallet: WALLET.toUpperCase().replace("0X", "0x"), nonce: "1770329064777" }).ok, true, "an address in other letters, a nonce as digits");
  assert.deepEqual(note({ depositor: OTHER }), { ok: false, why: "recipient" }, "another depositor: not the person's own transfer");
  assert.deepEqual(note({ wallet: OTHER }), { ok: false, why: "recipient" });
  assert.deepEqual(note({ chainId: "base" }), { ok: false, why: "chain" }, "only Hyperliquid's transfers have no memo of their own");
  assert.deepEqual(note({ id: "0x1234" }), { ok: false, why: "shape" });
  assert.deepEqual(note({ id: undefined }), { ok: false, why: "shape" });
  assert.deepEqual(note({ nonce: 0 }), { ok: false, why: "shape" });
  assert.deepEqual(note({ nonce: "abc" }), { ok: false, why: "shape" });
  assert.deepEqual(note({}, { ...DOMAIN, name: "SomeOtherMapping" }), { ok: false, why: "kind" }, "another domain is another message");
  assert.deepEqual(note({}, { ...DOMAIN, verifyingContract: OTHER }), { ok: false, why: "kind" }, "a contract behind it: not Relay's note");
  assert.deepEqual(note({}, { name: "RelayNonceMapping" }), { ok: false, why: "kind" });
  assert.deepEqual(note({}, DOMAIN, "limitless"), { ok: false, why: "venue" }, "a venue the route does not have");
  assert.equal(note({}, DOMAIN, "polymarket").ok, true, "named a step of the route's own venue: the same message, held the same");
});

test("the trade's money on its way, and its order, are held to what the person asked to spend — its fees ride with it; a fee stays held to the ticket", () => {
  const DEPOSITORY = "0x66cf0aace1b4e562593bec10ec7868fba9932224";
  /* As the first real fill: $5 typed, the ticket's sum $4.8768, and the bridge asked for $4.975077. */
  const limits = (askedUsd) => ({ spendUsd: 4.876801, ...(askedUsd === undefined ? {} : { askedUsd }), venues: ["polymarket"], books: [pins(POLY)] });
  const send = (amount, destination = DEPOSITORY, purpose = null, l = limits(5)) => guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:SendAsset", message: { destination, token: "USDC:0x6d1e", amount } }, WALLET, "hyperliquid", l, purpose);
  assert.equal(send("4.975077").ok, true, "the venue's and the bridge's fees travel with the shares' money");
  assert.equal(send("5.10").ok, true, "the room every sum has");
  assert.deepEqual(send("5.11"), { ok: false, why: "amount" }, "more than the person asked to spend");
  assert.deepEqual(send("4.975077", DEPOSITORY, null, limits(undefined)), { ok: false, why: "amount" }, "no asked sum given: the ticket's alone, as before");
  assert.deepEqual(send("4.975077", DEPOSITORY, null, limits(Number.NaN)), { ok: false, why: "amount" });
  assert.equal(send("4.975077", DEPOSITORY, null, limits(1)).ok === false, true, "an asked sum below the ticket's never lowers the ticket's own");
  assert.equal(send("4.90", DEPOSITORY, null, limits(1)).ok, true);
  assert.equal(send("5", WALLET).ok, true, "to the person's own account: the same ceiling");
  assert.equal(guardTyped({ domain: {}, primaryType: "HyperliquidTransaction:UsdClassTransfer", message: { amount: "5", toPerp: false } }, WALLET, "hyperliquid", limits(5), null).ok, true);
  /* A fee is a share of the ticket's sum, whatever was typed. */
  assert.equal(send("0.09", FEE_TO, "app_fee").ok, true);
  assert.deepEqual(send("0.11", FEE_TO, "app_fee"), { ok: false, why: "recipient" }, "larger than a fee: not a fee, and the fee address takes nothing else");
  /*
   * An order pays no more than the person asked to spend: AGG spends on it all it moved for the trade — the asked sum
   * less RXN's fee ($4.975077 of $5) — which the ticket's sum of the shares ($4.8768) does not reach.
   */
  const order = (makerAmount, l = limits(5)) => guardTyped({ domain: { chainId: 137, name: POLY.orderDomains[0].name, verifyingContract: POLY.orderDomains[0].verifyingContract }, primaryType: "Order", message: { makerAmount, takerAmount: "10000000", side: 0 } }, WALLET, "polymarket", l, null);
  assert.equal(order("4975077").ok, true, "all the money moved for it");
  assert.equal(order("5100000").ok, true, "the room every sum has");
  assert.deepEqual(order("5110000"), { ok: false, why: "amount" }, "more than the person asked to spend");
  assert.deepEqual(order("5000000", limits(undefined)), { ok: false, why: "amount" }, "no asked sum given: the ticket's alone, as before");
});

test("Polymarket's own wallet for the person: its setup batch is standing approvals to the venue's contracts and nothing else", async () => {
  const { POLYMARKET_ROUTER, POLYMARKET_POSITIONS, POLYMARKET_AUTO_REDEEMER } = await import("./agg-guard.ts");
  const { VENUE_BOOKS } = await import("./agg/venue-books.ts").catch(() => ({ VENUE_BOOKS: null }));
  const REAL = VENUE_BOOKS?.polymarket ?? { venue: "polymarket", chainId: 137, collateral: [{ address: "0xC011a7E12a19f7B1f670d46F03B03f3342E82DFB", decimals: 6 }], spenders: ["0xe3333700cA9d93003F00f0F71f8515005F6c00Aa"], orderDomains: [], unlimitedApproval: false };
  const DEPOSIT = "0x7e57000000000000000000000000000000000d05";
  const PUSD = REAL.collateral[0].address;
  const EXCHANGE = "0xe3333700cA9d93003F00f0F71f8515005F6c00Aa";
  const word = (hex) => hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");
  const approve = (spender, amount = "f".repeat(64)) => `0x095ea7b3${word(spender)}${amount}`;
  const forAll = (operator, yes = true) => `0xa22cb465${word(operator)}${word(yes ? "0x1" : "0x0")}`;
  const good = [
    { target: PUSD, value: "0", data: approve(EXCHANGE) },
    { target: POLYMARKET_POSITIONS[0], value: "0", data: forAll(EXCHANGE) },
    { target: PUSD, value: "0", data: approve(POLYMARKET_ROUTER) },
    { target: POLYMARKET_POSITIONS[0], value: "0", data: forAll(POLYMARKET_ROUTER) },
  ];
  const batch = (calls = good, over = {}, domain = {}, venue = "polymarket") =>
    guardTyped({ domain: { name: "DepositWallet", version: "1", chainId: 137, verifyingContract: DEPOSIT, ...domain }, types: batchPayload(DEPOSIT, []).types, primaryType: "Batch", message: { calls, nonce: 0, wallet: DEPOSIT, deadline: 1800000000, ...over } }, WALLET, venue, { spendUsd: 4.69, askedUsd: 5, venues: ["polymarket"], books: [REAL] }, null);
  assert.deepEqual(batch(), { ok: true, detail: null }, "the four grants AGG documents");
  assert.equal(batch(good, { wallet: WALLET }).ok, true, "named by the person instead of their wallet");
  assert.deepEqual(batch([{ to: PUSD, callData: approve(EXCHANGE) }]), { ok: false, why: "shape" }, "a call in other field names: the wallet would sign target and data, not these");
  assert.deepEqual(batch([...good, { target: PUSD, value: "0", data: `0xa9059cbb${word(OTHER)}${word("0x4c4b40")}` }]), { ok: false, why: "recipient" }, "a transfer to anyone: the whole batch refused");
  assert.deepEqual(batch([{ target: PUSD, value: "0", data: approve(OTHER) }]), { ok: false, why: "recipient" }, "an approval to a contract the venue never published");
  assert.deepEqual(batch([{ target: POLYMARKET_POSITIONS[0], value: "0", data: forAll(POLYMARKET_AUTO_REDEEMER) }]), { ok: false, why: "recipient" }, "the one AGG leaves unapproved on purpose");
  assert.deepEqual(batch([{ target: OTHER, value: "0", data: approve(EXCHANGE) }]), { ok: false, why: "recipient" }, "another token");
  assert.deepEqual(batch([{ target: OTHER, value: "0", data: forAll(EXCHANGE) }]), { ok: false, why: "recipient" }, "positions of another contract");
  assert.deepEqual(batch([{ target: POLYMARKET_POSITIONS[0], value: "0", data: forAll(EXCHANGE, false) }]), { ok: false, why: "call" }, "only a grant");
  assert.deepEqual(batch([{ target: PUSD, value: "1", data: approve(EXCHANGE) }]), { ok: false, why: "value" });
  assert.deepEqual(batch([{ target: PUSD, value: "0", data: "0x12345678" + word(EXCHANGE) + word("0x1") }]), { ok: false, why: "call" }, "a call of another kind");
  assert.deepEqual(batch([]), { ok: false, why: "shape" });
  assert.deepEqual(batch(good, { wallet: OTHER }), { ok: false, why: "recipient" }, "someone else's wallet");
  assert.deepEqual(batch(good, {}, { name: "SomeWallet" }), { ok: false, why: "kind" });
  assert.deepEqual(batch(good, {}, { chainId: 1 }), { ok: false, why: "chain" });
  assert.deepEqual(batch(good, {}, {}, "limitless"), { ok: false, why: "venue" });
});
