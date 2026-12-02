import { test } from "node:test";
import assert from "node:assert/strict";

import { draftIntent, intentAction, preflight } from "../../../engine/intent.ts";
import { OUTCOME_BUY_TAGGED, OUTCOME_MAX_PRICE, outcomeHyperliquidRate, outcomeLeastBuy, outcomeRyntraTenths, outcomeTick, outcomeWirePrice, parseOutcomeHoldings, quoteOutcome, walk } from "./outcome.ts";

// A trade in an outcome market (HIP-4): the quote before anything is signed, the order the engine sends, and the
// engine's own preflight and wire on it — unchanged. The book is the venue's recorded #14730 (mainnet, 10.2026), its top.

const BOOK = {
  bids: [{ price: 0.58495, size: 286 }, { price: 0.58489, size: 40 }, { price: 0.58441, size: 46 }, { price: 0.5834, size: 44 }],
  asks: [{ price: 0.58497, size: 147 }, { price: 0.585, size: 2962 }, { price: 0.58538, size: 65 }],
};
const YES = { outcome: 1473, side: 0, coin: "#14730", asset: 100_014_730, quote: "USDC", feeScale: 1 };
const quote = (request, more = {}) => quoteOutcome({ request: { outcome: 1473, side: 0, ...request }, side: YES, book: BOOK, available: 1_000, held: 0, builderRides: true, ...more });
const BUILDER = { address: "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2", tenthsBps: 20 };

test("prices on the outcome's tick of 0.00001, within 0.00001–0.99999, in the person's favour; the wire without trailing zeros", () => {
  assert.equal(outcomeTick(0.612345, "down"), 0.61234);
  assert.equal(outcomeTick(0.612341, "up"), 0.61235);
  assert.equal(outcomeTick(1.2, "up"), OUTCOME_MAX_PRICE);
  assert.equal(outcomeTick(0, "down"), 0.00001);
  assert.equal(outcomeWirePrice(0.6), "0.6");
  assert.equal(outcomeWirePrice(0.58497), "0.58497");
});

test("a market buy: whole shares the dollars buy even at its furthest price, an IOC limit just past the book's depth, no fee of anyone's", () => {
  const q = quote({ action: "buy", type: "market", amount: { usd: 50 } });
  assert.equal(q.problem, null);
  // 147 shares rest at 0.58497 — $50 buys fewer than that; the limit is 1 % past the deepest level it needs.
  assert.equal(q.price, "0.59082");
  assert.equal(q.shares, "84");
  assert.ok(q.sharesNumber * 0.59082 <= 50, "never more than the dollars typed, at the worst price");
  assert.ok(Math.abs(q.average - 0.58497) < 1e-12);
  assert.ok(Math.abs(q.payout - 84 * (1 - 0.0014)) < 1e-9, "a share pays $1 if its side wins, less the 0.14 % a winner's Settlement fill is charged");
  assert.ok(Math.abs(q.gainIfWins - (84 * (1 - 0.0014) - 84 * 0.58497)) < 1e-9);
  assert.equal(q.hyperliquidRate, 0, "Hyperliquid takes no fee on a buy");
  assert.equal(q.ryntraTenths, 0, "nor does a builder: Hyperliquid pays builders on the selling side of outcomes only");
  assert.equal(q.ryntraFee, 0);
  assert.ok(Math.abs(q.total - 84 * 0.59082) < 1e-9, "what it may take: every share at the price named, nothing more");
  assert.deepEqual(q.orders, [{ asset: 100_014_730, coin: "#14730", szDecimals: 0, isBuy: true, price: "0.59082", size: "84", reduceOnly: false, kind: { limit: { tif: "Ioc" } } }]);
});

test("the engine sends it as Hyperliquid's ordinary order on the outcome's id, RXN's builder on it at 0, and its preflight passes it unchanged", () => {
  const q = quote({ action: "buy", type: "market", amount: { usd: 50 } });
  assert.equal(OUTCOME_BUY_TAGGED, true);
  const spec = { kind: "place", orders: q.orders, grouping: "na", builder: { address: BUILDER.address, tenthsBps: q.ryntraTenths } };
  const intent = draftIntent(spec, 0, "0x0123456789abcdef0123456789abcd00");
  assert.deepEqual(intentAction(intent), { type: "order", orders: [{ a: 100_014_730, b: true, p: "0.59082", s: "84", r: false, t: { limit: { tif: "Ioc" } }, c: "0x0123456789abcdef0123456789abcd00" }], grouping: "na", builder: { b: BUILDER.address, f: 0 } }, "the buy is the builder's volume, with no fee asked");
  assert.deepEqual(preflight(spec, { now: 0, midOf: () => 0.58496, builderApproved: 50 }), []);
  // The engine's own minimum is Hyperliquid's on outcomes too: 10 of the quote token.
  assert.deepEqual(preflight({ ...spec, orders: [{ ...q.orders[0], size: "16" }] }, { now: 0, midOf: () => 0.58496, builderApproved: 50 }), ["MINIMUM"]);
});

test("a limit: on the tick in the person's favour, sized from the dollars; post-only that would take is refused; post-only rides at 0", () => {
  const q = quote({ action: "buy", type: "limit", price: 0.555559, amount: { usd: 20 } });
  assert.equal(q.price, "0.55555");
  assert.equal(q.shares, String(Math.floor(20 / 0.55555)));
  assert.equal(q.orders[0].kind.limit.tif, "Gtc");
  assert.equal(quote({ action: "buy", type: "limit", tif: "Alo", price: 0.6, amount: { usd: 20 } }).problem, "POST_ONLY_CROSSES");
  // Post-only against the other side's best: a buy may join the bid or rest inside the spread, never reach the ask.
  assert.equal(quote({ action: "buy", type: "limit", tif: "Alo", price: 0.58495, amount: { usd: 20 } }).problem, null, "a buy joining the best bid");
  assert.equal(quote({ action: "buy", type: "limit", tif: "Alo", price: 0.58496, amount: { usd: 20 } }).problem, null, "a buy inside the spread");
  assert.equal(quote({ action: "buy", type: "limit", tif: "Alo", price: 0.58497, amount: { usd: 20 } }).problem, "POST_ONLY_CROSSES", "a buy at the best ask would take");
  assert.equal(quote({ action: "sell", type: "limit", tif: "Alo", price: 0.58497, amount: { shares: 40 } }, { held: 40 }).problem, null, "a sale joining the best ask");
  assert.equal(quote({ action: "sell", type: "limit", tif: "Alo", price: 0.58495, amount: { shares: 40 } }, { held: 40 }).problem, "POST_ONLY_CROSSES", "a sale at the best bid would take");
  const making = quote({ action: "buy", type: "limit", tif: "Alo", price: 0.55, amount: { usd: 20 } });
  assert.equal(making.problem, null);
  assert.equal(making.ryntraTenths, 0, "post-only: RXN's builder rides at 0");
  assert.equal(quote({ action: "sell", type: "limit", tif: "Alo", price: 0.6, amount: { shares: 40 } }, { held: 40 }).ryntraTenths, 0, "a post-only sale rides at 0 too");
  assert.equal(quote({ action: "buy", type: "limit", price: 1, amount: { usd: 20 } }).problem, "PRICE_RANGE");
  assert.equal(quote({ action: "buy", type: "limit", price: null, amount: { usd: 20 } }).problem, "NO_PRICE");
});

test("what stops a buy: under 10 of the quote token, more than the balance, no one selling", () => {
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 5 } }).problem, "BELOW_MINIMUM");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 50 } }, { available: 30 }).problem, "NOT_ENOUGH");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 50 } }, { book: { bids: BOOK.bids, asks: [] } }).problem, "NO_PRICE");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 0 } }).problem, "NO_AMOUNT");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 10 } }).problem, "BELOW_MINIMUM", "$10 buys 16 whole shares, under 10 at the price the order names");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 0.3 } }).problem, "BELOW_MINIMUM", "an amount that buys no share is too small, not missing");
  // Dollars the book on screen cannot take: said, never bought quietly smaller.
  const shallow = { bids: BOOK.bids, asks: [{ price: 0.5, size: 30 }] };
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 100 } }, { book: shallow }).problem, "DEPTH");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 14 } }, { book: shallow }).problem, null, "what the book holds goes");
  assert.equal(quote({ action: "sell", type: "market", amount: { shares: 300 } }, { held: 400, builderRides: false }).ryntraTenths, 0, "no fee when RXN's builder does not ride");
});

test("with the switch off, RXN's fee falls on a sale only: 2 bps on one that may take, 0 on post-only, 0 on every buy", () => {
  assert.equal(outcomeRyntraTenths("sell", "market", "Ioc"), 20);
  assert.equal(outcomeRyntraTenths("sell", "limit", "Gtc"), 20);
  assert.equal(outcomeRyntraTenths("sell", "limit", "Alo"), 0);
  for (const [type, tif] of [["market", "Ioc"], ["limit", "Gtc"], ["limit", "Ioc"], ["limit", "Alo"]]) assert.equal(outcomeRyntraTenths("buy", type, tif), 0, `${type} ${tif}`);
  // The first mainnet buy through RXN, 17.11.2026: 14 shares at 0.84742, Market, limit 0.8559 — the fill showed no fee of any kind.
  const lakers = quoteOutcome({ request: { outcome: 35893, side: 0, action: "buy", type: "market", amount: { usd: 12 } }, side: { ...YES, outcome: 35893, coin: "#358930", asset: 100_358_930 }, book: { bids: [], asks: [{ price: 0.84742, size: 14 }, { price: 0.8475, size: 100 }] }, available: 18, held: 0, builderRides: true });
  assert.equal(lakers.shares, "14");
  assert.equal(lakers.price, "0.8559", "the price the live order named");
  assert.equal(lakers.ryntraFee, 0, "the ticket said «Fee $0.003» — a fee the venue never takes on a buy");
  assert.equal(lakers.hyperliquidFee, 0);
});

test("the least a buy may name and still go: whole shares worth 10 at the price the order names, to the cent, up", () => {
  const least = outcomeLeastBuy({ request: { outcome: 1473, side: 0, action: "buy", type: "market", amount: { usd: 0 } }, side: YES, book: BOOK, available: 3, held: 0, builderRides: true });
  // 17 shares at the market order's limit, 0.59082 a share past the best ask: $10.05 — 16 would be worth $9.45.
  assert.equal(least, 10.05);
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: least } }).problem, null, "it goes");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: least - 0.01 } }).problem, "BELOW_MINIMUM", "a cent less does not");
  // A limit: whole shares at the limit itself.
  const limited = outcomeLeastBuy({ request: { outcome: 1473, side: 0, action: "buy", type: "limit", price: 0.3, amount: { usd: 0 } }, side: YES, book: BOOK, available: null, held: null, builderRides: true });
  assert.equal(limited, 10.2, "34 shares at 30¢");
  assert.equal(quote({ action: "buy", type: "limit", price: 0.3, amount: { usd: limited } }).problem, null);
  // The first mainnet buy's book: the least is a little over $10, not the $25 the quick sums began at.
  const lakers = outcomeLeastBuy({ request: { outcome: 35893, side: 0, action: "buy", type: "market", amount: { usd: 0 } }, side: YES, book: { bids: [], asks: [{ price: 0.84742, size: 14 }, { price: 0.8475, size: 100 }] }, available: null, held: null, builderRides: true });
  assert.ok(lakers !== null && lakers > 10 && lakers < 11, String(lakers));
  // A book that cannot fill it, or no book: none.
  assert.equal(outcomeLeastBuy({ request: { outcome: 1473, side: 0, action: "buy", type: "market", amount: { usd: 0 } }, side: YES, book: { bids: [], asks: [{ price: 0.5, size: 3 }] }, available: null, held: null, builderRides: true }), null);
  assert.equal(outcomeLeastBuy({ request: { outcome: 1473, side: 0, action: "buy", type: "market", amount: { usd: 0 } }, side: YES, book: null, available: null, held: null, builderRides: true }), null);
});

test("a buy the book cannot fill says so, not «below the minimum» for the dollars typed", () => {
  const thin = { bids: [], asks: [{ price: 0.265, size: 6 }] };
  const q = quote({ action: "buy", type: "market", amount: { usd: 25 } }, { book: thin });
  assert.equal(q.problem, "DEPTH");
  assert.equal(q.orders, null);
});

test("a sale of shares held: the bids walked, Hyperliquid's sale fee at its scale, never more than held, a thin book said", () => {
  const q = quote({ action: "sell", type: "market", amount: { shares: 300 } }, { held: 400 });
  assert.equal(q.problem, null);
  assert.equal(q.orders[0].isBuy, false);
  assert.equal(q.orders[0].reduceOnly, false, "outcomes take no reduce-only");
  const filled = walk(BOOK.bids, { shares: 300 });
  assert.equal(filled.shares, 300);
  assert.ok(Math.abs(q.notional - filled.cost) < 1e-9);
  assert.ok(Math.abs(q.hyperliquidRate - 0.0014) < 1e-12, "0.07 % × (1 + max(1, 1)) — about 0.14 % taking");
  assert.ok(Math.abs(q.total - (q.notional * (1 - 0.0014 - 0.0002))) < 1e-9);
  assert.equal(quote({ action: "sell", type: "market", amount: { shares: 300 } }, { held: 100 }).problem, "NO_SHARES");
  assert.equal(quote({ action: "sell", type: "market", amount: { shares: 1000 } }, { held: 1000 }).problem, "DEPTH");
  assert.equal(quote({ action: "sell", type: "market", amount: { usd: 50 } }, { held: 1000 }).problem, "NO_AMOUNT", "a sale names shares");
  assert.equal(outcomeHyperliquidRate("sell", true, 3), 0.0004 * 6, "a deployer's scale of 3: 3 + max(3, 1)");
  assert.equal(outcomeHyperliquidRate("buy", false, 3), 0);
  assert.equal(outcomeHyperliquidRate("sell", false, null), 0.0007, "no scale on the list: the spot rate alone, as RXN's own sale paid on testnet");
  assert.equal(outcomeHyperliquidRate("sell", true, null), 0.0004);
});

test("the account for an outcome trade: the quote token free (a unified account's after its perps' maintenance) and the shares by `#` coin", () => {
  const read = parseOutcomeHoldings({ balances: [{ coin: "USDC", token: 0, total: "25.5", hold: "1.5", entryNtl: "0.0" }, { coin: "+14730", total: "84.0", hold: "20.0", entryNtl: "49.14" }, { coin: "o458", total: "3.0", hold: "0.0", entryNtl: "0.0" }], tokenToAvailableAfterMaintenance: [[0, "12.0"]] });
  assert.equal(read.tokens.get("USDC"), 12);
  assert.deepEqual(read.shares.get("#14730"), { total: 84, free: 64, cost: 49.14 });
  assert.equal(read.shares.size, 1, "a settled side is paid out, nothing to sell");
  assert.equal(parseOutcomeHoldings({ balances: [{ coin: "USDC", token: 0, total: "2.31350887", hold: "0.0" }] }).tokens.get("USDC"), 2.31350887);
  assert.equal(parseOutcomeHoldings({ balances: "x" }), null);
});

/**
 * Hyperliquid pays a builder on outcome buys too. With the deployment's switch on, a buy and a sale carry RXN's
 * 0.05 % — the ceiling every person approved — and the ticket says it before anything is signed: inside the sum named,
 * in the total, and taken off what a win brings.
 */
test("the switch on — a buy carries 0.05 % inside the dollars named, a sale 0.05 %, post-only 0", () => {
  for (const [type, tif] of [["market", "Ioc"], ["limit", "Gtc"], ["limit", "Ioc"]]) {
    assert.equal(outcomeRyntraTenths("buy", type, tif, true), 50, `buy ${type} ${tif}`);
    assert.equal(outcomeRyntraTenths("sell", type, tif, true), 50, `sell ${type} ${tif}`);
  }
  assert.equal(outcomeRyntraTenths("buy", "limit", "Alo", true), 0);
  assert.equal(outcomeRyntraTenths("sell", "limit", "Alo", true), 0);
  const off = quote({ action: "buy", type: "market", amount: { usd: 50 } });
  const on = quote({ action: "buy", type: "market", amount: { usd: 50 } }, { buyFee: true });
  assert.equal(on.problem, null);
  assert.equal(on.ryntraTenths, 50);
  assert.ok(Math.abs(on.ryntraFee - on.notional * 0.0005) < 1e-12, "RXN's fee in dollars, on what the shares cost");
  assert.ok(on.total <= 50 + 1e-9, "the most it takes, the fee in, never more than the dollars typed");
  assert.ok(Math.abs(on.total - on.sharesNumber * Number(on.price) * 1.0005) < 1e-9);
  assert.ok(Math.abs(on.gainIfWins - (on.payout - on.notional - on.ryntraFee)) < 1e-12, "what a win brings is after RXN's fee");
  assert.ok(on.sharesNumber <= off.sharesNumber);
  const spec = { kind: "place", orders: on.orders, grouping: "na", builder: { address: BUILDER.address, tenthsBps: on.ryntraTenths } };
  assert.deepEqual(intentAction(draftIntent(spec, 0, "0x0123456789abcdef0123456789abcd00")).builder, { b: BUILDER.address, f: 50 }, "the buy asks the builder 5 bps");
  assert.deepEqual(preflight(spec, { now: 0, midOf: () => 0.58496, builderApproved: 50 }), [], "within the ceiling approved");
  const sale = quote({ action: "sell", type: "market", amount: { shares: 100 } }, { held: 400, buyFee: true });
  assert.equal(sale.ryntraTenths, 50);
  assert.ok(Math.abs(sale.total - (sale.notional - sale.notional * 0.0005 - sale.hyperliquidFee)) < 1e-9);
  assert.equal(quote({ action: "buy", type: "limit", tif: "Alo", price: 0.5, amount: { usd: 50 } }, { buyFee: true }).ryntraTenths, 0, "post-only pays nothing");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 50 } }, { buyFee: true, builderRides: false }).ryntraTenths, 0, "no builder, no fee");
});

test("a ceiling approved under 0.05 % is charged as with the switch off — never refused, never past what was approved", () => {
  const buy = quote({ action: "buy", type: "market", amount: { usd: 50 } }, { buyFee: true, approvedTenths: 20 });
  assert.equal(buy.ryntraTenths, 0);
  const sale = quote({ action: "sell", type: "market", amount: { shares: 100 } }, { held: 400, buyFee: true, approvedTenths: 20 });
  assert.equal(sale.ryntraTenths, 20);
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: 50 } }, { buyFee: true, approvedTenths: 50 }).ryntraTenths, 50);
});

test("the least a buy may name covers RXN's fee on it too — it goes, and a cent less does not", () => {
  const input = { request: { outcome: 1473, side: 0, action: "buy", type: "market", amount: { usd: 0 } }, side: YES, book: BOOK, available: null, held: null, builderRides: true, buyFee: true };
  const least = outcomeLeastBuy(input);
  assert.ok(least !== null);
  assert.ok(least >= 10.05 && least <= 10.06, String(least));
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: least } }, { buyFee: true }).problem, null, "it goes");
  assert.equal(quote({ action: "buy", type: "market", amount: { usd: least - 0.01 } }, { buyFee: true }).problem, "BELOW_MINIMUM", "a cent less does not");
  const lakersBook = { bids: [], asks: [{ price: 0.84742, size: 14 }, { price: 0.8475, size: 100 }] };
  const lakers = outcomeLeastBuy({ ...input, side: { ...YES, outcome: 35893, coin: "#358930", asset: 100_358_930 }, book: lakersBook });
  assert.ok(lakers !== null && lakers > 10 && lakers < 11, String(lakers));
});
