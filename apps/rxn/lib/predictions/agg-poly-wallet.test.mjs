import { test } from "node:test";
import assert from "node:assert/strict";
import { guardTyped, guardWalletBatch, readBooks } from "./agg-guard.ts";
import { planOf, readRequests } from "./agg-custody.ts";
import { runFill } from "./agg-fill.ts";
import { heldOf } from "./agg-held.ts";
import { readWithdrawal, runWithdrawal } from "./agg-withdraw.ts";
import { MAX, PM, approve, batchPayload, callOf, clobAuthPayload, feeUnwrapCalls, grant, nestedOrderPayload, orderMessage, plainOrderPayload, pollyRequests, pollySaleRequests, saleMessage, setupCalls, transfer, unwrap, withdrawCalls, wrap } from "./fixtures/agg-poly-wallet.mjs";

// A Polymarket buy paid from the person's own Polymarket wallet, held step by step in the shapes Polymarket's
// own clients build and AGG's reference names: the wallet's setup with the buy's wrap in it, the order pair, the fee. The
// books are the server's own register; the person and their Polymarket wallet are made up.
const WALLET = "0x7e57000000000000000000000000000000000a11";
const POCKET = "0x7e57000000000000000000000000000000000d01";
const OTHER = "0x7e57000000000000000000000000000000000bad";
const FEE_TO = "0x7e57000000000000000000000000000000000fee";
const pins = { builders: [], feeTo: [FEE_TO] };
/*
 * Polymarket's book as the server's register hands it with a quote (`agg/venue-books.ts`, which stays out of the open
 * copy: the same contracts, from the fixture's own list), with the most a share may cost at a 42¢ level and the pins.
 */
const POLY_BOOK = {
  venue: "polymarket",
  chainId: 137,
  collateral: [{ address: PM.pusd, decimals: 6 }, { address: PM.usdce, decimals: 6 }],
  spenders: [PM.standardExchange, PM.negRiskExchange, PM.negRiskAdapter, PM.exchangeV3, PM.onramp],
  orderDomains: [
    { name: "Polymarket CTF Exchange", verifyingContract: PM.standardExchange, version: "2" },
    { name: "Polymarket CTF Exchange", verifyingContract: PM.negRiskExchange, version: "2" },
    { name: "Polymarket CTF Exchange", verifyingContract: PM.exchangeV3, version: "3" },
  ],
  unlimitedApproval: false,
};
/** The outcome's own token at Polymarket, as the server reads it for the ticket (`agg/outcome-tokens.ts`). */
const TOKEN = orderMessage(POCKET).tokenId;
const LIMITLESS_BOOK = { venue: "limitless", chainId: 8453, collateral: [{ address: "0x7e57000000000000000000000000000000000c02", decimals: 6 }], spenders: [], orderDomains: [], unlimitedApproval: true };
const quoteBooks = (venues, { caps = {}, tokens = {}, pins: p }) => [POLY_BOOK, LIMITLESS_BOOK].filter((b) => venues.includes(b.venue)).map((b) => ({ ...b, ...(caps[b.venue] !== undefined ? { priceCap: caps[b.venue] } : {}), ...(tokens[b.venue] ? { tokenIds: tokens[b.venue] } : {}), ...(p.feeTo.length ? { feeTo: p.feeTo } : {}) }));
/** A $4 buy as the ticket asked it, its shares' sum as AGG's quote said it, under the deployment's $25 for one buy. */
const LIMITS = { spendUsd: 3.98, askedUsd: 4, maxUsd: 25, venues: ["polymarket"], books: quoteBooks(["polymarket"], { caps: { polymarket: 0.4384 }, tokens: { polymarket: [TOKEN] }, pins }) };

test("the book the guard is held to here is the server's own register's, where the register is at hand", async () => {
  const { VENUE_BOOKS } = await import("./agg/venue-books.ts").catch(() => ({ VENUE_BOOKS: null }));
  if (!VENUE_BOOKS) return;
  assert.deepEqual(VENUE_BOOKS.polymarket, POLY_BOOK);
});
const batch = (calls, purpose = null) => {
  const p = batchPayload(POCKET, calls);
  return guardWalletBatch(p.domain, p.message, WALLET, "polymarket", LIMITS, purpose, p.types);
};
const typed = (payload, purpose = null) => guardTyped(payload, WALLET, "polymarket", LIMITS, purpose);

test("the setup of a new Polymarket wallet with the buy's wrap in it — every grant Polymarket requires, and the older markets' too", () => {
  assert.deepEqual(batch(setupCalls(POCKET, "4000000")), { ok: true, detail: null });
  assert.deepEqual(batch(setupCalls(POCKET, "4975077", { adapters: true })), { ok: true, detail: null }, "the adapters and modules of Polymarket's own list");
  assert.deepEqual(batch(setupCalls(POCKET, "4000000", { older: false }).slice(0, 2)), { ok: true, detail: null }, "the wrap alone, on a later buy");
  assert.deepEqual(batch(setupCalls(POCKET, "4000000").slice(2, 6)), { ok: true, detail: null }, "Protocol V2's four grants alone");
});

test("the wrap: only USDC or USDC.e, only into this same wallet — never into another address", () => {
  assert.deepEqual(batch([callOf(PM.usdce, approve(PM.onramp, 4_000_000)), callOf(PM.onramp, wrap(PM.usdce, OTHER, 4_000_000))]), { ok: false, why: "recipient" });
  assert.deepEqual(batch([callOf(PM.onramp, wrap(PM.usdce, WALLET, 4_000_000))]), { ok: false, why: "recipient" }, "not even to the person's own address: the wrap is the wallet's");
  assert.deepEqual(batch([callOf(PM.onramp, wrap(OTHER, POCKET, 4_000_000))]), { ok: false, why: "recipient" }, "an asset that is not a dollar of Polymarket's");
  assert.deepEqual(batch([callOf(OTHER, wrap(PM.usdce, POCKET, 4_000_000))]), { ok: false, why: "call" }, "a wrap on a contract that is not the onramp");
});

test("grants only as Polymarket names them: USDC.e to the onramp alone, pUSD to the exchanges, nothing ever to the AutoRedeemer", () => {
  assert.deepEqual(batch([callOf(PM.usdce, approve(PM.exchangeV3, MAX))]), { ok: false, why: "recipient" }, "USDC.e is wrapped, never spent");
  assert.deepEqual(batch([callOf(PM.pusd, approve(OTHER, MAX))]), { ok: false, why: "recipient" });
  assert.deepEqual(batch([callOf(PM.pusd, approve(PM.onramp, MAX))]), { ok: false, why: "recipient" }, "pUSD to the onramp: no reason");
  assert.deepEqual(batch([callOf(PM.positionManager, grant(PM.autoRedeemer))]), { ok: false, why: "recipient" });
  assert.deepEqual(batch([callOf(PM.ctf, grant(PM.autoRedeemer))]), { ok: false, why: "recipient" });
  assert.deepEqual(batch([callOf(PM.ctf, grant(PM.exchangeV3))]), { ok: false, why: "recipient" }, "the older positions to the new exchange: not in Polymarket's list");
  assert.deepEqual(batch([callOf(PM.positionManager, grant(PM.exchangeV3, false))]), { ok: false, why: "call" }, "only to grant");
  assert.deepEqual(batch([{ target: PM.pusd, value: "1", data: approve(PM.exchangeV3, MAX) }]), { ok: false, why: "value" });
  assert.deepEqual(batch([...setupCalls(POCKET, "4000000"), callOf(PM.pusd, transfer(OTHER, 1))]), { ok: false, why: "recipient" }, "one call that does not fit refuses the whole batch");
});

test("a fee from the Polymarket wallet: to the pinned address, of a fee's size, only on a fee's step; a transfer back to the person's own address", () => {
  assert.deepEqual(batch([callOf(PM.pusd, transfer(FEE_TO, 19_800))], "app_fee"), { ok: true, detail: "→ 0x7e57…0fee · $0.02" });
  assert.deepEqual(batch([callOf(PM.pusd, transfer(FEE_TO, 19_800))]), { ok: false, why: "recipient" }, "not on a step that is no fee");
  assert.deepEqual(batch([callOf(PM.pusd, transfer(FEE_TO, 500_000))], "app_fee"), { ok: false, why: "amount" }, "half a dollar is no fee on $4");
  assert.deepEqual(batch([callOf(PM.pusd, transfer(OTHER, 19_800))], "app_fee"), { ok: false, why: "recipient" }, "a fee to an address no one pinned is not signed: the buy fills without it");
  assert.deepEqual(batch([callOf(PM.usdce, transfer(WALLET, 4_000_000))]), { ok: true, detail: null }, "the person's own money to their own address");
  assert.deepEqual(batch([callOf(PM.usdce, transfer(WALLET, 9_000_000))]), { ok: false, why: "amount" }, "never more than they asked to spend");
  assert.deepEqual(batch([callOf(OTHER, transfer(WALLET, 1))]), { ok: false, why: "recipient" }, "a token that is not a dollar of Polymarket's");
});

test("the batch is the person's own Polymarket wallet's: its domain, its chain, its own address inside", () => {
  const p = batchPayload(POCKET, setupCalls(POCKET, "4000000"));
  assert.deepEqual(guardWalletBatch({ ...p.domain, chainId: 1 }, p.message, WALLET, "polymarket", LIMITS, null, p.types), { ok: false, why: "chain" });
  assert.deepEqual(guardWalletBatch(p.domain, { ...p.message, wallet: OTHER }, WALLET, "polymarket", LIMITS, null, p.types), { ok: false, why: "recipient" });
  assert.deepEqual(guardWalletBatch({ ...p.domain, name: "Other" }, p.message, WALLET, "polymarket", LIMITS, null, p.types), { ok: false, why: "kind" });
  assert.deepEqual(guardWalletBatch(p.domain, p.message, WALLET, "limitless", LIMITS, null, p.types), { ok: false, why: "venue" });
  assert.deepEqual(guardWalletBatch(p.domain, { ...p.message, calls: Array.from({ length: 33 }, () => callOf(PM.pusd, approve(PM.exchangeV3, MAX))) }, WALLET, "polymarket", LIMITS, null, p.types), { ok: false, why: "shape" });
});

test("the order of the Polymarket wallet, nested: a buy of no more than was asked, at no more a share than the quote said, of that wallet itself", () => {
  const order = (over = {}) => nestedOrderPayload(POCKET, orderMessage(POCKET, over));
  assert.deepEqual(typed(order()), { ok: true, detail: "$3.96" });
  assert.equal(typed(order({ makerAmount: "4080000", takerAmount: "9420000" })).ok, true, "up to what was asked with the room — never the ticket's smaller sum of the shares");
  assert.deepEqual(typed(order({ makerAmount: "4100000", takerAmount: "9900000" })), { ok: false, why: "amount" });
  assert.deepEqual(typed(order({ makerAmount: "3960000", takerAmount: "8000000" })), { ok: false, why: "price" }, "49.5¢ a share where the quote said 42¢");
  assert.deepEqual(typed(order({ side: 1 })), { ok: false, why: "side" });
  const p = order();
  assert.deepEqual(typed({ ...p, message: { ...p.message, verifyingContract: OTHER } }), { ok: false, why: "recipient" }, "signed for a wallet that is not the order's maker");
  assert.deepEqual(typed({ ...p, message: { ...p.message, contents: { ...p.message.contents, maker: OTHER } } }), { ok: false, why: "recipient" });
  assert.deepEqual(typed({ ...p, message: { ...p.message, contents: { ...p.message.contents, signatureType: 0 } } }), { ok: false, why: "kind" });
  assert.deepEqual(typed({ ...p, message: { ...p.message, name: "Other" } }), { ok: false, why: "kind" });
  assert.deepEqual(typed({ ...p, message: { ...p.message, salt: `0x${"11".repeat(32)}` } }), { ok: false, why: "shape" });
  assert.deepEqual(typed({ ...p, domain: { ...p.domain, verifyingContract: OTHER } }), { ok: false, why: "recipient" }, "on an exchange that is not Polymarket's");
  assert.deepEqual(guardTyped(p, WALLET, "limitless", { ...LIMITS, venues: ["limitless"], books: quoteBooks(["limitless"], { pins }) }, null).ok, false, "nested only on Polymarket");
  assert.equal(typed(nestedOrderPayload(POCKET, orderMessage(POCKET), { exchange: PM.standardExchange, version: "2" })).ok, true, "an older market's exchange");
});

test("a fee to an address no one pinned is held back and written down; the buy itself still fills", async () => {
  const r = pollyRequests({ wallet: WALLET, pocket: POCKET, feeTo: OTHER });
  const held = [];
  let s = 0;
  const states = [
    { terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: r.pair, orders: [] },
    { terminal: false, state: "confirming", error: null, pollAfterMs: 1000, pendingSignatures: [r.fee], orders: [{ venue: "polymarket", event: "filled" }] },
    { terminal: false, state: "confirming", error: null, pollAfterMs: 1000, pendingSignatures: [r.fee], orders: [{ venue: "polymarket", event: "filled" }] },
  ];
  const io = {
    start: async () => ({ ok: true, pending: [] }),
    hand: async () => ({ kind: "ok" }),
    status: async () => states[Math.min(s++, states.length - 1)],
    sign: async () => ({ signature: `0x${"ab".repeat(65)}` }),
    wait: async () => {},
    now: () => 0,
    alive: () => true,
    step: () => {},
    held: (record) => held.push(record),
  };
  const end = await runFill(io, { wallet: WALLET.toLowerCase(), agent: null, limits: LIMITS });
  assert.equal(end.kind, "filled");
  assert.equal(held.length, 1);
  assert.equal(held[0].why, "recipient");
  assert.equal(held[0].contract, "wallet", "the person's Polymarket wallet is never written down by its address");
  assert.match(held[0].call1, /^0xc011a7e12a19f7b1f670d46f03b03f3342e82dfb transfer 0x7e57000000000000000000000000000000000bad amount 19800 /);
});

test("a step held back says what it was, the person's Polymarket wallet as «wallet»: every call of the batch, and a nested order's figures", () => {
  const r = pollyRequests({ wallet: WALLET, pocket: POCKET, feeTo: FEE_TO, adapters: true });
  const setup = heldOf(readRequests([r.setup])[0], "call");
  assert.equal(setup.contract, "wallet");
  assert.equal(setup.calls, 18);
  assert.equal(setup.call2, `${PM.onramp.toLowerCase()} wrap ${PM.usdce.toLowerCase()} into wallet amount 4000000 bytes 100 keys target value data`);
  assert.ok(setup.call18, "every call written down");
  assert.ok(!JSON.stringify(setup).includes(POCKET.toLowerCase().slice(2)), "nor its address anywhere");
  const order = heldOf(readRequests([r.pair[1]])[0], "amount");
  assert.equal(order.primaryType, "TypedDataSign");
  assert.equal(order.innerDomain, "DepositWallet");
  assert.equal(order.maker, "wallet");
  assert.equal(order.makerAmount, "3960000");
  assert.equal(order.signatureType, "3");
  assert.equal(order.side, "0");
});

test("planOf, from AGG's own list: the setup, the pair and the fee are each signed by the wallet, with what they move said", () => {
  const r = pollyRequests({ wallet: WALLET, pocket: POCKET, feeTo: FEE_TO });
  const ctx = { wallet: WALLET.toLowerCase(), agent: null, now: Date.now(), limits: LIMITS };
  const plans = readRequests([r.setup, ...r.pair, r.fee]).map((q) => planOf(q, ctx));
  assert.deepEqual(plans.map((p) => [p.kind, p.chainId, p.detail ?? null]), [
    ["typed", 137, null],
    ["typed", 137, null],
    ["typed", 137, "$3.96"],
    ["typed", 137, "→ 0x7e57…0fee · $0.02"],
  ]);
});

test("a call of the batch is `target`, `value` and `data` and nothing else — what the wallet signs is what is read", () => {
  const p = batchPayload(POCKET, setupCalls(POCKET, "4000000").slice(2, 4));
  const g = (message, types = p.types, domain = p.domain) => guardWalletBatch(domain, message, WALLET, "polymarket", LIMITS, null, types);
  const good = p.message.calls[0];
  assert.equal(g(p.message).ok, true);
  assert.deepEqual(g({ ...p.message, calls: [{ to: good.target, value: "0", callData: good.data }] }), { ok: false, why: "shape" }, "other field names: the wallet signs target and data, empty");
  assert.deepEqual(g({ ...p.message, calls: [{ ...good, to: OTHER }] }), { ok: false, why: "shape" }, "a key the wallet would not sign beside the right ones");
  assert.deepEqual(g({ ...p.message, calls: [{ target: [good.target], value: "0", data: good.data }] }), { ok: false, why: "shape" }, "a target that is no string");
  assert.deepEqual(g({ ...p.message, calls: [{ target: good.target, value: "0", data: { hex: good.data } }] }), { ok: false, why: "shape" }, "data that is no string");
  assert.deepEqual(g({ ...p.message, calls: [{ target: good.target, data: good.data }] }), { ok: false, why: "shape" }, "no value at all");
  assert.equal(g({ ...p.message, calls: [{ ...good, value: 0 }] }).ok, true, "a value of nothing, as a number");
  assert.deepEqual(g({ ...p.message, extra: "1" }), { ok: false, why: "shape" }, "a message field the types do not name");
  assert.deepEqual(g({ ...p.message, nonce: "soon" }), { ok: false, why: "shape" });
  const twisted = { ...p.types, Call: [{ name: "to", type: "address" }, { name: "value", type: "uint256" }, { name: "data", type: "bytes" }] };
  assert.deepEqual(g(p.message, twisted), { ok: false, why: "shape" }, "types of another shape: the wallet would hash another message");
  assert.deepEqual(g(p.message, { ...p.types, Batch: [...p.types.Batch].reverse() }), { ok: false, why: "shape" }, "the fields in another order");
  assert.deepEqual(g(p.message, { ...p.types, Extra: [{ name: "x", type: "uint256" }] }), { ok: false, why: "shape" }, "a struct more");
  assert.deepEqual(g(p.message, null), { ok: false, why: "shape" }, "no types at all");
  const { EIP712Domain, ...noDomainType } = p.types;
  void EIP712Domain;
  assert.equal(g(p.message, noDomainType).ok, true, "the domain's type left to the wallet");
  assert.deepEqual(g(p.message, { ...p.types, EIP712Domain: p.types.EIP712Domain.slice(0, 2) }), { ok: false, why: "shape" }, "a domain type that leaves out the chain");
  assert.deepEqual(g(p.message, p.types, { ...p.domain, version: "2" }), { ok: false, why: "kind" }, "the wallet's own version only");
  assert.deepEqual(g(p.message, p.types, { ...p.domain, salt: `0x${"0".repeat(64)}` }), { ok: false, why: "shape" }, "a domain field the wallet's domain has not");
});

test("the nested order: its own types and fields and no other, under the version its exchange signs, of the ticket's outcome", () => {
  const p = nestedOrderPayload(POCKET, orderMessage(POCKET));
  assert.equal(typed(p).ok, true);
  assert.deepEqual(typed({ ...p, domain: { ...p.domain, version: "2" } }), { ok: false, why: "recipient" }, "ExchangeV3 signs under 3");
  assert.equal(typed(nestedOrderPayload(POCKET, orderMessage(POCKET), { exchange: PM.negRiskExchange, version: "2" })).ok, true, "the neg-risk exchange signs under 2");
  assert.deepEqual(typed({ ...p, types: { ...p.types, Order: p.types.Order.slice(1) } }), { ok: false, why: "shape" }, "an order type without its salt");
  assert.deepEqual(typed({ ...p, types: { ...p.types, Order: [...p.types.Order, { name: "taker", type: "address" }] } }), { ok: false, why: "shape" });
  assert.deepEqual(typed({ ...p, types: undefined }), { ok: false, why: "shape" });
  assert.deepEqual(typed({ ...p, message: { ...p.message, contents: { ...p.message.contents, makerAmountUsd: "3.96" } } }), { ok: false, why: "shape" }, "a field the type does not name");
  assert.deepEqual(typed({ ...p, message: { ...p.message, extra: 1 } }), { ok: false, why: "shape" });
  const { salt, ...noSalt } = p.message;
  void salt;
  assert.deepEqual(typed({ ...p, message: noSalt }), { ok: false, why: "shape" }, "the salt is part of what is signed");
  assert.deepEqual(typed({ ...p, message: { ...p.message, contents: { ...p.message.contents, metadata: "0x1" } } }), { ok: false, why: "shape" });
  assert.deepEqual(typed(nestedOrderPayload(POCKET, orderMessage(POCKET, { tokenId: "123456789012345" }))), { ok: false, why: "outcome" }, "another market's token than the ticket's");
  assert.deepEqual(guardTyped(p, WALLET, "polymarket", { ...LIMITS, askedUsd: 50, spendUsd: 50, maxUsd: 3 }, null), { ok: false, why: "amount" }, "never more than the deployment's most for one buy");
});

test("both live pairs of Polymarket's collateral adapters may be granted", () => {
  const v2 = ["0xADa100874d00e3331D00F2007a9c336a65009718", "0xAdA200001000ef00D07553cEE7006808F895c6F1"];
  assert.equal(batch(v2.map((a) => callOf(PM.pusd, approve(a, MAX)))).ok, true);
  assert.equal(batch(v2.map((a) => callOf(PM.ctf, grant(a)))).ok, true);
  assert.deepEqual(batch([callOf(PM.positionManager, grant(v2[0]))]), { ok: false, why: "recipient" }, "Protocol V2's positions only to its exchange and router");
});

// The fee step as AGG asked for it on rxn.gg's first buy (the guard's record of 20.11.2026): pUSD let to the offramp for
// 19206 units, then two unwraps to USDC.e — our share and the platform's. The platform's address here is made up.
const PLATFORM = "0x7e57000000000000000000000000000000000a99";
const FIRST_BUY = [{ to: FEE_TO, raw: "15365" }, { to: PLATFORM, raw: "3841" }];

test("the fee through the unwrap: RXN's share to its pinned address, at most one share more wherever it goes, the whole never over RXN's rate of what was asked", () => {
  const ours = { ...LIMITS, feeBips: 50 };
  const both = { ...ours, books: LIMITS.books.map((b) => ({ ...b, feeTo: [FEE_TO, PLATFORM] })) };
  const fee = (calls, limits = ours, purpose = "app_fee") => {
    const p = batchPayload(POCKET, calls);
    return guardWalletBatch(p.domain, p.message, WALLET, "polymarket", limits, purpose, p.types);
  };
  /* The first buy's own fee: 19206 units, RXN's share pinned, AGG's not — signed, AGG's share said back for the record. */
  assert.deepEqual(fee(feeUnwrapCalls(FIRST_BUY)), { ok: true, detail: "→ 0x7e57…0fee · $0.02", share: { to: PLATFORM, raw: "3841" } });
  assert.deepEqual(fee(feeUnwrapCalls(FIRST_BUY), both), { ok: true, detail: "→ 0x7e57…0fee · $0.02" }, "once AGG's address is pinned too: both shares pinned, nothing to say");
  assert.deepEqual(fee(feeUnwrapCalls([{ to: FEE_TO, raw: "19206" }])), { ok: true, detail: "→ 0x7e57…0fee · $0.02" }, "RXN's share alone");
  assert.deepEqual(fee(feeUnwrapCalls([...FIRST_BUY, { to: OTHER, raw: "100" }])), { ok: false, why: "recipient" }, "three unwraps");
  assert.deepEqual(fee(feeUnwrapCalls([{ to: FEE_TO, raw: "15000" }, { to: PLATFORM, raw: "3000" }, { to: FEE_TO, raw: "1000" }]), both), { ok: false, why: "recipient" }, "three unwraps, even to pinned addresses");
  assert.deepEqual(fee(feeUnwrapCalls([{ to: PLATFORM, raw: "15365" }, { to: OTHER, raw: "3841" }])), { ok: false, why: "recipient" }, "no share of RXN's: a fee to others only");
  assert.deepEqual(fee(feeUnwrapCalls([{ to: OTHER, raw: "19206" }])), { ok: false, why: "recipient" }, "one unwrap, not RXN's");
  assert.deepEqual(fee(feeUnwrapCalls([{ to: FEE_TO, raw: "0" }, { to: PLATFORM, raw: "19206" }])), { ok: false, why: "recipient" }, "RXN's share of nothing, all of it elsewhere");
  assert.deepEqual(fee(feeUnwrapCalls([{ to: FEE_TO, raw: "16000" }, { to: PLATFORM, raw: "4002" }])), { ok: false, why: "amount" }, "over RXN's 0.5 % of $4 and a unit, whoever takes it");
  assert.equal(fee(feeUnwrapCalls([{ to: FEE_TO, raw: "16000" }, { to: PLATFORM, raw: "4001" }])).ok, true, "RXN's 0.5 % of $4 and a unit of rounding");
  assert.deepEqual(fee(feeUnwrapCalls(FIRST_BUY).slice(1), ours, null), { ok: false, why: "call" }, "an unwrap only on a fee's step");
  assert.deepEqual(fee(feeUnwrapCalls(FIRST_BUY), ours, null), { ok: false, why: "recipient" }, "nor pUSD let to the offramp");
  assert.deepEqual(fee([callOf(PM.pusd, approve(PM.offramp, 19206)), callOf(PM.offramp, unwrap(PM.usdce, FEE_TO, 15365))]), { ok: false, why: "amount" }, "the approval more than the unwraps take");
  assert.deepEqual(fee(feeUnwrapCalls(FIRST_BUY).slice(1)), { ok: false, why: "amount" }, "unwraps with nothing let");
  assert.deepEqual(fee([callOf(PM.pusd, approve(PM.offramp, 100)), callOf(PM.offramp, unwrap(OTHER, FEE_TO, 100))]), { ok: false, why: "recipient" }, "an asset that is not a dollar of Polymarket's");
  assert.deepEqual(fee([callOf(PM.pusd, approve(PM.offramp, MAX))], both, null), { ok: false, why: "recipient" }, "pUSD to the offramp outside a fee's step");
});
test("a fee's unwrap held back says whom each share goes to and how much — the platform's address is read in the log, then pinned", () => {
  const r = pollyRequests({ wallet: WALLET, pocket: POCKET, feeTo: FEE_TO, feeShares: FIRST_BUY });
  const held = heldOf(readRequests([r.fee])[0], "recipient");
  assert.equal(held.call1, `${PM.pusd.toLowerCase()} approve ${PM.offramp.toLowerCase()} amount 19206 bytes 68 keys target value data`);
  assert.equal(held.call2, `${PM.offramp.toLowerCase()} unwrap ${PM.usdce.toLowerCase()} into ${FEE_TO} amount 15365 bytes 100 keys target value data`);
  assert.equal(held.call3, `${PM.offramp.toLowerCase()} unwrap ${PM.usdce.toLowerCase()} into ${PLATFORM} amount 3841 bytes 100 keys target value data`);
});

test("the fee's other share, signed to an address not pinned, is said once for the record — after the wallet signed it", async () => {
  const r = pollyRequests({ wallet: WALLET, pocket: POCKET, feeTo: FEE_TO, feeShares: FIRST_BUY });
  const shared = [];
  let s = 0;
  const states = [
    { terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: r.pair, orders: [] },
    { terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: [r.fee], orders: [{ venue: "polymarket", event: null, venueOrderId: "0xabc" }] },
    { terminal: true, state: "filled", error: null, pollAfterMs: null, pendingSignatures: [], orders: [{ venue: "polymarket", event: "filled" }] },
  ];
  const io = {
    start: async () => ({ ok: true, pending: [] }),
    hand: async () => ({ kind: "ok" }),
    status: async () => states[Math.min(s++, states.length - 1)],
    sign: async () => ({ signature: `0x${"ab".repeat(65)}` }),
    wait: async () => {},
    now: () => 0,
    alive: () => true,
    step: () => {},
    shared: (x) => shared.push(x),
  };
  const end = await runFill(io, { wallet: WALLET.toLowerCase(), agent: null, limits: { ...LIMITS, feeBips: 50 } });
  assert.equal(end.kind, "filled");
  assert.deepEqual(shared, [{ to: PLATFORM, raw: "3841", purpose: "app_fee" }]);
});

// A sale of the person's own position from their Polymarket wallet («Cash out»): a quarter of the first buy's 8.49
// shares, its floor 43.1¢ (a 45¢ bid less 2 % and a cent), the position's own token read by the server.
const SALE = { spendUsd: 0.92, askedUsd: 0.95, feeBips: 0, sellShares: 2.12, venues: ["polymarket"], books: quoteBooks(["polymarket"], { tokens: { polymarket: [TOKEN] }, pins }).map((b) => ({ ...b, priceFloor: 0.431 })) };
const sale = (payload, limits = SALE) => guardTyped(payload, WALLET, "polymarket", limits, null);
const nestedSale = (over = {}) => nestedOrderPayload(POCKET, saleMessage(POCKET, over));

test("Cash out: a sale of the person's own position — its token, its shares, at no less than the floor — is signed", () => {
  assert.deepEqual(sale(nestedSale()), { ok: true, detail: "2.12 sh · ≥ $0.92" });
  assert.equal(sale(nestedSale({ makerAmount: "1000000", takerAmount: "440000" })).ok, true, "fewer shares than sold, at the floor or over");
  assert.equal(sale(plainOrderPayload({ ...saleMessage(WALLET), signatureType: 0 })).ok, true, "signed plainly by the wallet itself, its own maker and signer");
});

test("Cash out: every other sale is refused — another outcome, more shares, a lower price, another maker, no floor, a buy", () => {
  assert.deepEqual(sale(nestedSale({ tokenId: "12345678901234567890" })), { ok: false, why: "outcome" }, "another market's token");
  assert.deepEqual(sale(nestedSale(), { ...SALE, books: SALE.books.map(({ tokenIds, ...b }) => b) }), { ok: false, why: "outcome" }, "no token read for the position: no sale");
  assert.deepEqual(sale(nestedSale({ makerAmount: "2130000", takerAmount: "940000" })), { ok: false, why: "amount" }, "more shares than the review sold");
  assert.deepEqual(sale(nestedSale({ makerAmount: "0", takerAmount: "0" })), { ok: false, why: "amount" }, "no shares");
  assert.deepEqual(sale(nestedSale({ takerAmount: "900000" })), { ok: false, why: "price" }, "42.5¢ a share where the floor is 43.1¢");
  assert.deepEqual(sale(nestedSale({ takerAmount: "1" })), { ok: false, why: "price" }, "shares given away");
  assert.deepEqual(sale(nestedSale(), { ...SALE, books: SALE.books.map(({ priceFloor, ...b }) => b) }), { ok: false, why: "price" }, "no floor: no sale");
  const p = nestedSale();
  assert.deepEqual(sale({ ...p, message: { ...p.message, contents: { ...p.message.contents, maker: OTHER } } }), { ok: false, why: "recipient" }, "what it brings would go to another");
  assert.deepEqual(sale({ ...p, message: { ...p.message, contents: { ...p.message.contents, taker: OTHER } } }).ok, false, "only one counterparty could take it");
  assert.deepEqual(sale(plainOrderPayload({ ...saleMessage(OTHER), signatureType: 0 })), { ok: false, why: "recipient" }, "signed plainly for another maker");
  assert.deepEqual(sale(plainOrderPayload({ ...saleMessage(WALLET), signer: OTHER, signatureType: 0 })), { ok: false, why: "recipient" });
  assert.deepEqual(sale(nestedOrderPayload(POCKET, orderMessage(POCKET))), { ok: false, why: "side" }, "a buy in a fill that sells");
  assert.deepEqual(typed(nestedSale()), { ok: false, why: "side" }, "a sale in a fill that buys");
});

test("Cash out: the orders of one sale together give no more shares than the review sold", async () => {
  const r = pollySaleRequests({ wallet: WALLET, pocket: POCKET });
  const second = { ...r.pair[1], stepId: "poly-sign-2", payload: nestedSale({ makerAmount: "1000000", takerAmount: "440000", salt: "2" }) };
  const held = [];
  const signed = [];
  let s = 0;
  const states = [
    { terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: r.pair, orders: [] },
    { terminal: false, state: "placing", error: null, pollAfterMs: 1000, pendingSignatures: [second], orders: [{ venue: "polymarket", event: "partial_fill" }] },
    { terminal: true, state: "partially_filled", error: null, pollAfterMs: null, pendingSignatures: [], orders: [{ venue: "polymarket", event: "partial_fill" }] },
  ];
  const io = {
    start: async () => ({ ok: true, pending: [] }),
    hand: async () => ({ kind: "ok" }),
    status: async () => states[Math.min(s++, states.length - 1)],
    sign: async (req) => (signed.push(req.stepId), { signature: `0x${"ab".repeat(65)}` }),
    wait: async () => {},
    now: () => 0,
    alive: () => true,
    step: () => {},
    held: (record) => held.push(record),
  };
  const end = await runFill(io, { wallet: WALLET.toLowerCase(), agent: null, limits: SALE });
  assert.deepEqual(signed, ["poly-auth-1", "poly-sign-1"], "2.12 shares signed; one more would give 3.12");
  assert.equal(held.length, 1);
  assert.equal(held[0].why, "amount");
  assert.equal(end.kind, "partly");
});

test("the floor of a sale travels with the quote's book, and only a share's price is one", () => {
  const books = readBooks([{ ...POLY_BOOK, tokenIds: [TOKEN], priceFloor: 0.431 }, { ...POLY_BOOK, priceFloor: 2 }]);
  assert.equal(books[0].priceFloor, 0.431);
  assert.equal(books[1].priceFloor, undefined, "a floor over a dollar is no share's price: left out, and no sale is signed");
});

// A withdrawal from the person's Polymarket wallet to their own address on Polygon: $4.97 of pUSD, unwrapped to USDC.
const OUT = { spendUsd: 4.97, askedUsd: 4.97, withdrawRaw: "4970000", venues: ["polymarket"], books: quoteBooks(["polymarket"], { pins }) };
const outBatch = (calls, limits = OUT) => {
  const p = batchPayload(POCKET, calls);
  return guardTyped(p, WALLET, "polymarket", limits, null);
};

test("withdrawal: the Polymarket wallet pays out to the person's own address only, no more than they asked", () => {
  assert.deepEqual(outBatch(withdrawCalls(WALLET, 4_970_000n)), { ok: true, detail: "→ 0x7e57…0a11 · $4.97", moved: { raw: "4970000", tokens: ["USDC"] } });
  assert.deepEqual(outBatch([callOf(PM.pusd, transfer(WALLET, 1_000_000n))]).moved, { raw: "1000000", tokens: ["pUSD"] }, "pUSD arrives as pUSD — said as it is");
  assert.equal(outBatch(withdrawCalls(WALLET, 1_000_000n)).ok, true, "less than asked");
  assert.equal(outBatch([callOf(PM.pusd, transfer(WALLET, 4_970_000n))]).ok, true, "pUSD sent straight to the person");
  assert.equal(outBatch([callOf(PM.offramp, unwrap(PM.usdce, WALLET, 2_000_000n)), callOf(PM.pusd, approve(PM.offramp, 2_000_000n))]).ok, true, "to USDC.e, the approval after the unwrap");
});

test("withdrawal: anything else is refused — another recipient, more than asked, an approval of another sum, another call, another kind", () => {
  assert.deepEqual(outBatch(withdrawCalls(OTHER, 4_970_000n)), { ok: false, why: "recipient" }, "unwrapped to someone else");
  assert.deepEqual(outBatch([callOf(PM.pusd, transfer(OTHER, 100n))]), { ok: false, why: "recipient" });
  assert.deepEqual(outBatch([...withdrawCalls(WALLET, 4_000_000n), callOf(PM.pusd, transfer(OTHER, 970_000n))]), { ok: false, why: "recipient" }, "a share to anyone else, however small");
  assert.deepEqual(outBatch(withdrawCalls(WALLET, 4_970_001n)), { ok: false, why: "amount" }, "more than asked");
  assert.deepEqual(outBatch([callOf(PM.pusd, approve(PM.offramp, MAX)), callOf(PM.offramp, unwrap(PM.usdc, WALLET, 1_000_000n))]), { ok: false, why: "amount" }, "the offramp let take more than it pays the person");
  assert.deepEqual(outBatch([callOf(PM.pusd, approve(OTHER, 1_000_000n))]), { ok: false, why: "recipient" }, "pUSD let to anyone but the offramp");
  assert.deepEqual(outBatch([callOf(PM.ctf, grant(OTHER))]), { ok: false, why: "call" }, "the shares let to anyone");
  assert.deepEqual(outBatch([callOf(PM.onramp, wrap(PM.usdce, POCKET, 1_000_000n))]), { ok: false, why: "call" }, "no wrap in a withdrawal");
  assert.deepEqual(outBatch([{ target: PM.pusd, value: "1", data: transfer(WALLET, 1n) }]), { ok: false, why: "value" });
  assert.deepEqual(outBatch(withdrawCalls(WALLET, 0n)), { ok: false, why: "amount" }, "nothing out is no withdrawal");
  assert.deepEqual(outBatch(withdrawCalls(WALLET, 1_000_000n), { ...OUT, withdrawRaw: "x" }), { ok: false, why: "amount" });
  assert.deepEqual(guardTyped(nestedSale(), WALLET, "polymarket", OUT, null), { ok: false, why: "kind" }, "an order in a withdrawal");
  assert.deepEqual(guardTyped(clobAuthPayload(WALLET), WALLET, "polymarket", OUT, null), { ok: false, why: "kind" });
  const plan = planOf({ stepId: "w-1", type: "personal_sign", venue: "polymarket", signerAddress: WALLET, payload: "hello", expiresAt: new Date(Date.now() + 60_000).toISOString() }, { wallet: WALLET.toLowerCase(), agent: null, now: Date.now(), limits: OUT });
  assert.deepEqual(plan, { kind: "refuse", why: "kind" }, "words signed in a withdrawal");
});

test("withdrawal: the loop signs the batch whatever AGG names its venue, hands it back, and reads AGG to the end", async () => {
  const ahead = new Date(Date.now() + 90_000).toISOString();
  const req = { stepId: "wd-1", type: "eip712", venue: "relay", signerAddress: WALLET, chainId: 137, payload: batchPayload(POCKET, withdrawCalls(WALLET, 4_970_000n)), expiresAt: ahead };
  const handed = [];
  const steps = [];
  let s = 0;
  const states = [{ withdrawalId: "w1", status: "transferring", pendingSignatures: [] }, { withdrawalId: "w1", status: "completed", completedAmountRaw: "4970000", pendingSignatures: [] }];
  const io = {
    start: async () => ({ ok: true, withdrawal: readWithdrawal({ withdrawalId: "w1", status: "pending", pendingSignatures: [req] }) }),
    hand: async (id, entries) => (handed.push([id, entries.map((e) => e.stepId)]), { kind: "ok", withdrawal: null }),
    status: async () => readWithdrawal(states[Math.min(s++, states.length - 1)]),
    sign: async () => ({ signature: `0x${"ab".repeat(65)}` }),
    wait: async () => {},
    now: () => Date.now(),
    alive: () => true,
    step: (detail) => steps.push(detail),
  };
  const end = await runWithdrawal(io, { wallet: WALLET.toLowerCase(), limits: OUT });
  assert.deepEqual(end, { kind: "completed", completedRaw: "4970000", error: null, tokens: ["USDC"] }, "the batch paid USDC: said so");
  assert.deepEqual(handed, [["w1", ["wd-1"]]]);
  assert.deepEqual(steps, ["→ 0x7e57…0a11 · $4.97"]);
});

test("withdrawal: a step to anyone else stops it before anything is signed — said, and written down", async () => {
  const ahead = new Date(Date.now() + 90_000).toISOString();
  const req = { stepId: "wd-1", type: "eip712", venue: "polymarket", signerAddress: WALLET, chainId: 137, payload: batchPayload(POCKET, withdrawCalls(OTHER, 4_970_000n)), expiresAt: ahead };
  const held = [];
  let signed = 0;
  const io = {
    start: async () => ({ ok: true, withdrawal: readWithdrawal({ withdrawalId: "w1", status: "pending", pendingSignatures: [req] }) }),
    hand: async () => ({ kind: "ok", withdrawal: null }),
    status: async () => null,
    sign: async () => (signed++, { signature: "0x" }),
    wait: async () => {},
    now: () => Date.now(),
    alive: () => true,
    held: (record) => held.push(record),
  };
  assert.deepEqual(await runWithdrawal(io, { wallet: WALLET.toLowerCase(), limits: OUT }), { kind: "cannot", refusal: "recipient" });
  assert.equal(signed, 0);
  assert.equal(held[0].why, "recipient");
  assert.deepEqual(readWithdrawal({ withdrawalId: "w 1", status: "pending" }), null, "an id that is no id");
  assert.equal(readWithdrawal({ withdrawalId: "w1", status: "failed", errorMessage: "No safe route" }).terminal, true);
});

test("Cash out: a sale moves no money in — Hyperliquid's transfers, the bridge's note, a permit, a transaction, words, the agg key: all refused", () => {
  /* A $95 sale: what a buy's sum would allow, a sale never does — $96 to Relay's depository is refused. */
  const BIG = { ...SALE, spendUsd: 95, askedUsd: 95, sellShares: 200 };
  const DEPOSITORY = "0x66CF0aACE1b4E562593bEC10ec7868fba9932224";
  const HL = { name: "HyperliquidSignTransaction", chainId: 1, verifyingContract: "0x0000000000000000000000000000000000000000" };
  const hl = (primaryType, message) => guardTyped({ domain: HL, primaryType, message }, WALLET, "hyperliquid", BIG, null);
  assert.deepEqual(hl("HyperliquidTransaction:SendAsset", { nonce: 1, token: "USDC:0x6d1e7cde53ba9467b783cb7c530ce054", amount: "96", sourceDex: "", destination: DEPOSITORY, destinationDex: "", fromSubAccount: "", hyperliquidChain: "Mainnet" }), { ok: false, why: "kind" });
  assert.deepEqual(hl("HyperliquidTransaction:UsdSend", { destination: DEPOSITORY, amount: "1" }), { ok: false, why: "kind" }, "however small");
  assert.deepEqual(hl("HyperliquidTransaction:UsdClassTransfer", { amount: "1", toPerp: false }), { ok: false, why: "kind" });
  assert.deepEqual(guardTyped({ domain: { name: "RelayNonceMapping", version: "2", chainId: 1, verifyingContract: "0x0000000000000000000000000000000000000000" }, primaryType: "NonceMapping", message: { chainId: "hyperliquid", wallet: WALLET, depositor: WALLET, id: `0x${"3b".repeat(32)}`, nonce: 1 } }, WALLET, "hyperliquid", BIG, null), { ok: false, why: "kind" }, "the bridge's note");
  assert.deepEqual(guardTyped({ domain: { name: "Polymarket USD", version: "1", chainId: 137, verifyingContract: PM.pusd }, primaryType: "Permit", message: { owner: WALLET, spender: PM.exchangeV3, value: "1", nonce: 0, deadline: "9999999999" } }, WALLET, "polymarket", BIG, null), { ok: false, why: "kind" }, "a permit");
  const at = { wallet: WALLET.toLowerCase(), agent: "0x7e57000000000000000000000000000000000a6e", now: Date.now(), limits: BIG };
  const ahead = new Date(Date.now() + 60_000).toISOString();
  assert.deepEqual(planOf({ stepId: "t-1", type: "transaction", venue: "polymarket", signerAddress: WALLET, chainId: 137, payload: { to: PM.pusd, data: approve(PM.exchangeV3, 1n), value: "0" }, expiresAt: ahead }, at), { kind: "refuse", why: "kind" }, "a transaction");
  assert.deepEqual(planOf({ stepId: "m-1", type: "personal_sign", venue: "polymarket", signerAddress: WALLET, payload: "Sign in", expiresAt: ahead }, at), { kind: "refuse", why: "kind" }, "words");
  assert.deepEqual(planOf({ stepId: "hl-sign-1", type: "hl_l1_action", venue: "hyperliquid", signerAddress: at.agent, payload: { domain: { name: "Exchange", chainId: 1337 }, types: { Agent: [] }, primaryType: "Agent", message: {} }, expiresAt: ahead }, at).kind, "refuse", "the agg key");
  /* What a sale does sign still passes: the order pair and the wallet's own batch. */
  assert.equal(sale(clobAuthPayload(WALLET)).ok, true, "the order book's sign-in");
  assert.equal(sale(nestedSale()).ok, true);
  const p = batchPayload(POCKET, [callOf(PM.positionManager, grant(PM.exchangeV3))]);
  assert.equal(guardWalletBatch(p.domain, p.message, WALLET, "polymarket", SALE, null, p.types).ok, true, "a grant of the shares to Polymarket's exchange");
});

test("withdrawal: the batches of one withdrawal together pay out no more than the person asked", async () => {
  const ahead = new Date(Date.now() + 90_000).toISOString();
  const step = (id, raw) => ({ stepId: id, type: "eip712", venue: "polymarket", signerAddress: WALLET, chainId: 137, payload: batchPayload(POCKET, withdrawCalls(WALLET, raw), { nonce: id }), expiresAt: ahead });
  const held = [];
  const signed = [];
  let s = 0;
  const states = [{ withdrawalId: "w1", status: "transferring", pendingSignatures: [step("2", 2_000_000n)] }, { withdrawalId: "w1", status: "partial", completedAmountRaw: "4000000", errorMessage: "1/2 sources", pendingSignatures: [] }];
  const io = {
    start: async () => ({ ok: true, withdrawal: readWithdrawal({ withdrawalId: "w1", status: "pending", pendingSignatures: [step("1", 4_000_000n)] }) }),
    hand: async () => ({ kind: "ok", withdrawal: null }),
    status: async () => readWithdrawal(states[Math.min(s++, states.length - 1)]),
    sign: async (req) => (signed.push(req.stepId), { signature: `0x${"ab".repeat(65)}` }),
    wait: async () => {},
    now: () => Date.now(),
    alive: () => true,
    held: (record) => held.push(record),
  };
  const end = await runWithdrawal(io, { wallet: WALLET.toLowerCase(), limits: OUT });
  assert.deepEqual(signed, ["1"], "$4.00 signed; $2.00 more would make $6.00 of the $4.97 asked");
  assert.equal(held[0]?.why, "amount");
  assert.deepEqual(end, { kind: "partial", completedRaw: "4000000", error: "1/2 sources", tokens: ["USDC"] });
});
