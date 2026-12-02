import assert from "node:assert/strict";
import test from "node:test";

import { intentAction, legCloid, preflight, validLot, validTick } from "./intent.ts";
import {
  HYPERLIQUID_SPOT_FEE_CAP_TENTHS,
  HYPERLIQUID_SPOT_RATES,
  SPOT_ROOM,
  quoteSpot,
  spotBuilder,
  spotBuilderFee,
  spotDecimals,
  spotHyperliquidRate,
  spotLotValid,
  spotMax,
  spotPrice,
  spotPriceOn,
  spotRyntraTenths,
  spotSize,
  spotStep,
  spotTickValid,
  walkSpot,
} from "./spot-order.ts";
import { parseSpotFills, parseSpotRates } from "./spot.ts";

const UBTC = { asset: 10_142, coin: "@142", base: "UBTC", quote: "USDC", szDecimals: 5 };
const HYPE = { asset: 10_107, coin: "@107", base: "HYPE", quote: "USDC", szDecimals: 2 };
const PURR = { asset: 10_000, coin: "PURR/USDC", base: "PURR", quote: "USDC", szDecimals: 0 };
const BUILDER = "0x00000000000000000000000000000000000000b1";

const book = (mid, step, size) => ({
  bids: [1, 2, 3].map((n) => ({ price: mid - step * n, size })),
  asks: [1, 2, 3].map((n) => ({ price: mid + step * n, size })),
});
const RICH = { base: 10, quote: 1_000_000 };
const quote = (overrides) => quoteSpot({ pair: UBTC, mid: 100_000, book: book(100_000, 1, 1), balances: RICH, builderRides: true, ...overrides });

/* ------------------------------------------------------------- lots -- */

test("a size is cut to the base token's lot, never rounded up", () => {
  assert.equal(spotSize(0.123456789, 5), "0.12345");
  assert.equal(spotSize(0.99999999, 2), "0.99");
  assert.equal(spotSize(12.7, 0), "12");
  assert.equal(spotSize(0.000009, 5), "0");
  assert.equal(spotSize(1.10000, 5), "1.1");
  assert.equal(spotLotValid("0.12345", 5), true);
  assert.equal(spotLotValid("0.123456", 5), false);
  assert.equal(spotLotValid("12", 0), true);
  assert.equal(spotLotValid("12.5", 0), false);
  assert.equal(spotLotValid("0", 2), false);
});

/* ----------------------------------------------------- price steps -- */

test("Hyperliquid's spot price rule: 8 − szDecimals decimals, five significant figures, whole numbers always", () => {
  assert.equal(spotTickValid("0.00001234", 0), true, "eight decimals on a lot of 0");
  assert.equal(spotTickValid("0.000012345", 0), false, "nine decimals");
  assert.equal(spotTickValid("0.123456", 2), false, "six significant figures");
  assert.equal(spotTickValid("0.12345", 2), true);
  assert.equal(spotTickValid("109190.5", 5), false, "six significant figures above five whole digits");
  assert.equal(spotTickValid("109190", 5), true, "a whole number always");
  assert.equal(spotTickValid("47.305", 2), true);
  assert.equal(spotTickValid("-1", 0), false);
});

test("a spot price is written on spot's own grid, the one the order is checked on before it is signed", () => {
  for (const [pair, prices] of [
    [UBTC, [109_190.37, 99_999.5, 100_000.4, 1234.56789, 1.23456]],
    [HYPE, [47.30512, 9.999962, 0.4567891, 123.456]],
    [PURR, [0.159812, 0.0000123456, 1.234567, 99.99999]],
  ]) {
    for (const price of prices) {
      for (const way of ["down", "up"]) {
        const text = spotPrice(price, pair.szDecimals, way);
        assert.equal(spotTickValid(text, pair.szDecimals), true, `${pair.base} ${price} ${way} → ${text} on spot`);
        assert.equal(validTick(text, pair.szDecimals, 8), true, `${pair.base} ${price} ${way} → ${text} passes the order's check`);
        const n = Number(text);
        assert.ok(way === "down" ? n <= price + 1e-9 : n >= price - 1e-9, `${price} ${way} → ${text} in the asked direction`);
      }
    }
  }
  assert.equal(spotPrice(47.30512, 2, "down"), "47.305");
  assert.equal(spotPrice(47.30512, 2, "up"), "47.306");
  assert.equal(spotPrice(109_190.37, 5, "down"), "109190");
  assert.equal(spotPrice(109_190.37, 5, "up"), "109191");
  assert.equal(spotPrice(9.999962, 2, "up"), "10", "crossing a power of ten takes the new level's step");
  assert.equal(spotPrice(0.159812, 0, "down"), "0.15981");
});

test("the step of a price: one unit of its last decimal at that level", () => {
  assert.equal(spotStep(109_190, 5), 1);
  assert.equal(spotStep(3_456.7, 4), 0.1);
  assert.equal(spotStep(47.3, 2), 0.001);
  assert.equal(spotStep(0.1598, 0), 0.00001);
  /* A fine lot on a cheap token: 8 − szDecimals decimals, as Hyperliquid's spot takes them. */
  assert.equal(spotDecimals(0.4567, 4), 4);
  assert.equal(spotPriceOn(0.4567, 4, "down"), 0.4567);
  assert.equal(spotDecimals(0.4567, 7), 1);
  assert.equal(spotPriceOn(0.4567, 7, "down"), 0.4);
});

/* ------------------------------------------------------------ fees -- */

test("RXN's fee on spot: a sale pays RXN's rate, a buy pays none, post-only pays none", () => {
  assert.equal(spotRyntraTenths("sell", "market", "Ioc"), 20);
  assert.equal(spotRyntraTenths("sell", "limit", "Gtc"), 20);
  assert.equal(spotRyntraTenths("sell", "limit", "Alo"), 0);
  assert.equal(spotRyntraTenths("buy", "market", "Ioc"), 0);
  assert.equal(spotRyntraTenths("buy", "limit", "Gtc"), 0);

  const buy = quote({ request: { side: "buy", type: "market", amount: { coins: 0.01 } } });
  assert.equal(buy.problem, null);
  assert.equal(buy.ryntraTenths, 0);
  assert.equal(buy.ryntraFee, 0);
  assert.equal(buy.hyperliquidRate, HYPERLIQUID_SPOT_RATES.taker);
  assert.equal(buy.hyperliquidFeeToken, "UBTC", "a buy's fee is taken from the coins it receives");
  assert.ok(Math.abs(buy.receive - 0.01 * (1 - 0.0007)) < 1e-12);

  const sale = quote({ request: { side: "sell", type: "market", amount: { coins: 0.01 } } });
  assert.equal(sale.problem, null);
  assert.equal(sale.ryntraTenths, 20);
  assert.ok(Math.abs(sale.ryntraFee - sale.notional * 0.0002) < 1e-9);
  assert.equal(sale.hyperliquidFeeToken, "USDC");
  assert.ok(Math.abs(sale.receive - (sale.notional - sale.notional * 0.0007 - sale.notional * 0.0002)) < 1e-9);
  assert.ok(Math.abs(sale.cost - (sale.hyperliquidFee + sale.ryntraFee + sale.slippage)) < 1e-12, "the whole cost: both fees and the slippage");

  const resting = quote({ request: { side: "sell", type: "limit", tif: "Alo", price: 100_010, amount: { coins: 0.01 } } });
  assert.equal(resting.ryntraTenths, 0);
  assert.equal(resting.hyperliquidRate, HYPERLIQUID_SPOT_RATES.maker);
  assert.equal(quote({ request: { side: "sell", type: "limit", price: 100_010, amount: { coins: 0.01 } } }).feeUpTo, true, "a resting limit may take: its fee is «up to»");

  const notApproved = quote({ builderRides: false, request: { side: "sell", type: "market", amount: { coins: 0.01 } } });
  assert.equal(notApproved.ryntraTenths, 0);
  assert.equal(notApproved.ryntraFee, 0);
});

test("the account's own spot rates, read from userFees, are used where known", () => {
  assert.deepEqual(parseSpotRates({ userCrossRate: "0.00045", userSpotCrossRate: "0.0006", userSpotAddRate: "0.0003" }), { taker: 0.0006, maker: 0.0003 });
  assert.deepEqual(parseSpotRates({ userSpotCrossRate: "abc" }), { taker: null, maker: null });
  assert.deepEqual(parseSpotRates(null), { taker: null, maker: null });
  assert.equal(spotHyperliquidRate(false, { taker: 0.0006, maker: 0.0003 }), 0.0006);
  assert.equal(spotHyperliquidRate(true, { taker: 0.0006, maker: 0.0003 }), 0.0003);
  assert.equal(spotHyperliquidRate(false, { taker: 0.5, maker: null }), HYPERLIQUID_SPOT_RATES.taker, "an absurd rate is not taken");
  const own = quote({ rates: { taker: 0.0006, maker: 0.0003 }, request: { side: "buy", type: "market", amount: { coins: 0.01 } } });
  assert.equal(own.hyperliquidRate, 0.0006);
});

test("the builder's ceiling on spot is 1 %: above it the engine refuses to write the fee", () => {
  assert.equal(HYPERLIQUID_SPOT_FEE_CAP_TENTHS, 1_000);
  assert.equal(spotBuilderFee(1_000), 1_000);
  assert.equal(spotBuilderFee(20), 20);
  assert.equal(spotBuilderFee(0), 0);
  assert.throws(() => spotBuilderFee(1_001), /at most 1 %/);
  assert.throws(() => spotBuilderFee(2.5), /at most 1 %/);
  assert.throws(() => spotBuilderFee(-1), /at most 1 %/);
  assert.throws(() => spotBuilder("sell", 1_001, BUILDER), /at most 1 %/);
});

test("a sale carries RXN's builder at its rate, a buy at 0 — on the wire", () => {
  assert.deepEqual(spotBuilder("sell", 20, BUILDER), { address: BUILDER, tenthsBps: 20 });
  assert.deepEqual(spotBuilder("buy", 20, BUILDER), { address: BUILDER, tenthsBps: 0 });
  assert.equal(spotBuilder("sell", 20, null), null);

  const sale = quote({ request: { side: "sell", type: "market", amount: { coins: 0.01 } } });
  const id = "0x72786e00000000000000000000000a00";
  const action = intentAction({ id, spec: { kind: "place", orders: sale.orders, grouping: "na", builder: spotBuilder("sell", sale.ryntraTenths, BUILDER) } });
  assert.deepEqual(action.builder, { b: BUILDER, f: 20 });
  assert.equal(action.orders[0].a, 10_142, "the pair's id: 10000 + its index");
  assert.equal(action.orders[0].b, false);
  assert.equal(action.orders[0].r, false, "nothing on spot is reduce-only");
  assert.deepEqual(action.orders[0].t, { limit: { tif: "Ioc" } });
  assert.equal(action.orders[0].c, legCloid(id, 0));

  const buy = quote({ request: { side: "buy", type: "market", amount: { coins: 0.01 } } });
  const bought = intentAction({ id, spec: { kind: "place", orders: buy.orders, grouping: "na", builder: spotBuilder("buy", buy.ryntraTenths, BUILDER) } });
  assert.deepEqual(bought.builder, { b: BUILDER, f: 0 });
  assert.equal(bought.orders[0].b, true);
});

/* -------------------------------------------------------- balances -- */

test("a sale with none of the token is refused, whatever was typed", () => {
  for (const base of [0, 0.000001]) {
    const q = quote({ balances: { base, quote: 1_000 }, request: { side: "sell", type: "market", amount: { coins: 0.01 } } });
    assert.equal(q.problem, "NO_TOKEN");
    assert.equal(q.orders, null);
  }
  assert.equal(quote({ balances: { base: 0, quote: 1_000 }, request: { side: "sell", type: "market", amount: { coins: 0 } } }).problem, "NO_TOKEN");
});

test("a sale of more than is free, or a buy of more than the quote free, is refused", () => {
  const sale = quote({ balances: { base: 0.005, quote: 0 }, request: { side: "sell", type: "market", amount: { coins: 0.01 } } });
  assert.equal(sale.problem, "NOT_ENOUGH_TOKEN");
  assert.equal(sale.orders, null);
  assert.equal(quote({ balances: { base: 0.01, quote: 0 }, request: { side: "sell", type: "market", amount: { coins: 0.01 } } }).problem, null);

  const buy = quote({ balances: { base: 0, quote: 500 }, request: { side: "buy", type: "market", amount: { coins: 0.01 } } });
  assert.equal(buy.problem, "NOT_ENOUGH");
  assert.ok(buy.held > 1_000, "a buy holds its coins at the price it names");
  /* A balance not read yet is not checked here: the trade tools read it before anything is signed. */
  assert.equal(quote({ balances: { base: null, quote: null }, request: { side: "sell", type: "market", amount: { coins: 0.01 } } }).problem, null);
});

test("the most an order may be: all the quote free on a buy, all the token free on a sale", () => {
  assert.deepEqual(spotMax("buy", { base: 0, quote: 123.456 }, 5), { usd: 123.45 });
  assert.deepEqual(spotMax("sell", { base: 0.1234567, quote: 0 }, 5), { coins: 0.12345 });
  assert.equal(spotMax("sell", { base: 0, quote: 10 }, 5), null);
  assert.equal(spotMax("buy", { base: 1, quote: null }, 5), null);
  /* Max on a buy fits what Hyperliquid holds for it: a buy in dollars costs no more than typed, even at its furthest price. */
  const q = quote({ balances: { base: 0, quote: 1_000 }, request: { side: "buy", type: "market", amount: { usd: 1_000 } } });
  assert.equal(q.problem, null);
  assert.ok(q.held <= 1_000 + 1e-9);
});

/* ---------------------------------------------------- market orders -- */

test("a market order walks the book: its expected price, its slippage, its furthest price a little past the deepest level", () => {
  const thin = { bids: [{ price: 99_999, size: 0.01 }, { price: 99_990, size: 0.01 }], asks: [{ price: 100_001, size: 0.01 }, { price: 100_011, size: 0.01 }] };
  const q = quote({ book: thin, request: { side: "buy", type: "market", amount: { coins: 0.02 } } });
  assert.equal(q.problem, null);
  assert.equal(q.size, "0.02");
  assert.ok(Math.abs(q.average - 100_006) < 1e-6, "half at each level");
  assert.ok(Math.abs(q.slippage - 0.02 * 6) < 1e-6, "against the middle");
  assert.equal(q.price, spotPrice(100_011 * (1 + SPOT_ROOM), 5, "up"));
  assert.ok(Number(q.price) > 100_011);

  const deep = quote({ book: thin, request: { side: "buy", type: "market", amount: { coins: 0.03 } } });
  assert.equal(deep.problem, "DEPTH", "the book on screen holds less than asked");

  const sold = quote({ book: thin, request: { side: "sell", type: "market", amount: { coins: 0.015 } } });
  assert.ok(Number(sold.price) < 99_990);
  assert.ok(Math.abs(sold.average - (0.01 * 99_999 + 0.005 * 99_990) / 0.015) < 1e-6);
});

test("dollars typed: a buy never costs more than typed, a sale sells what the dollars name", () => {
  const buy = quote({ request: { side: "buy", type: "market", amount: { usd: 500 } } });
  assert.equal(buy.problem, null);
  assert.ok(buy.sizeNumber * Number(buy.price) <= 500 + 1e-9);
  assert.ok(buy.notional > 495 && buy.notional <= 500);
  const sale = quote({ request: { side: "sell", type: "market", amount: { usd: 500 } } });
  assert.ok(Math.abs(sale.notional - 500) < 1, `${sale.notional}`);
  const limit = quote({ request: { side: "buy", type: "limit", price: 99_000, amount: { usd: 500 } } });
  assert.equal(limit.size, spotSize(500 / 99_000, 5));
  assert.equal(limit.price, "99000");
});

test("without a book on screen a market order names the middle moved by the market slippage", () => {
  const q = quote({ book: null, request: { side: "buy", type: "market", amount: { coins: 0.01 } } });
  assert.equal(q.problem, null);
  assert.equal(q.price, "102000");
  assert.equal(q.average, 100_000);
  assert.equal(quote({ book: null, mid: null, request: { side: "buy", type: "market", amount: { coins: 0.01 } } }).problem, "NO_PRICE");
});

/* ----------------------------------------------------- limit orders -- */

test("a limit is put on the grid in the person's favour, and post-only never crosses", () => {
  const buy = quote({ pair: HYPE, mid: 47.3, book: book(47.3, 0.001, 100), request: { side: "buy", type: "limit", price: 47.29871, amount: { coins: 1 } } });
  assert.equal(buy.price, "47.298");
  const sale = quote({ pair: HYPE, mid: 47.3, book: book(47.3, 0.001, 100), request: { side: "sell", type: "limit", price: 47.30121, amount: { coins: 1 } } });
  assert.equal(sale.price, "47.302");
  const crosses = quote({ pair: HYPE, mid: 47.3, book: book(47.3, 0.001, 100), request: { side: "buy", type: "limit", tif: "Alo", price: 47.301, amount: { coins: 1 } } });
  assert.equal(crosses.problem, "POST_ONLY_CROSSES");
  const rests = quote({ pair: HYPE, mid: 47.3, book: book(47.3, 0.001, 100), request: { side: "buy", type: "limit", tif: "Alo", price: 47.299, amount: { coins: 1 } } });
  assert.equal(rests.problem, null);
  assert.deepEqual(rests.orders[0].kind, { limit: { tif: "Alo" } });
  assert.equal(quote({ request: { side: "buy", type: "limit", price: null, amount: { coins: 0.01 } } }).problem, "NO_PRICE");
});

test("Hyperliquid's minimum: an order worth 10 of the quote at the price it names", () => {
  assert.equal(quote({ request: { side: "buy", type: "limit", price: 100_000, amount: { coins: 0.00009 } } }).problem, "BELOW_MINIMUM");
  assert.equal(quote({ request: { side: "buy", type: "limit", price: 100_000, amount: { coins: 0.0001 } } }).problem, null);
  assert.equal(quote({ request: { side: "buy", type: "limit", price: 100_000, amount: { coins: 0.000001 } } }).problem, "BELOW_MINIMUM", "less than one lot");
  assert.equal(quote({ request: { side: "buy", type: "market", amount: { coins: 0 } } }).problem, "NO_AMOUNT");
});

test("every order the quote makes passes the engine's own check before it is signed", () => {
  const cases = [
    [UBTC, 109_190.37, book(109_190, 1, 1)],
    [HYPE, 47.305, book(47.305, 0.001, 500)],
    [PURR, 0.15981, book(0.15981, 0.00001, 100_000)],
  ];
  for (const [pair, mid, depth] of cases) {
    for (const side of ["buy", "sell"]) {
      for (const request of [
        { side, type: "market", amount: { usd: 50 } },
        { side, type: "limit", price: mid * (side === "buy" ? 0.99 : 1.01), amount: { usd: 50 } },
      ]) {
        const q = quoteSpot({ request, pair, mid, book: depth, balances: { base: 1e9, quote: 1e9 }, builderRides: true });
        assert.equal(q.problem, null, `${pair.base} ${side} ${request.type}`);
        const order = q.orders[0];
        assert.equal(validTick(order.price, order.szDecimals, 8) && validLot(order.size, order.szDecimals), true);
        assert.equal(spotTickValid(order.price, pair.szDecimals) && spotLotValid(order.size, pair.szDecimals), true);
        const problems = preflight({ kind: "place", orders: q.orders, grouping: "na", builder: spotBuilder(side, q.ryntraTenths, BUILDER) }, { now: 0, midOf: () => mid, required: side === "buy" ? q.held : null, available: side === "buy" ? 1e9 : null, builderApproved: 50 });
        assert.deepEqual(problems, [], `${pair.base} ${side} ${request.type}`);
      }
    }
  }
});

test("walking the book takes whole levels, then what is left of the next", () => {
  const levels = [{ price: 10, size: 1 }, { price: 11, size: 1 }];
  assert.deepEqual(walkSpot(levels, { coins: 1.5 }), { coins: 1.5, cost: 15.5, deepest: 11, exhausted: false });
  assert.deepEqual(walkSpot(levels, { usd: 15.5 }), { coins: 1.5, cost: 15.5, deepest: 11, exhausted: false });
  assert.equal(walkSpot(levels, { coins: 3 }).exhausted, true);
  assert.equal(walkSpot([], { coins: 1 }).deepest, null);
});

/* ---------------------------------------------------- the record -- */

test("spot fills for the trade record: fees split once, a buy's fee in coins counted in dollars, perps left out", () => {
  const pairs = new Map([["@142", { pair: "UBTC/USDC", base: "UBTC", quote: "USDC" }]]);
  const fills = parseSpotFills(
    [
      { coin: "@142", px: "100000", sz: "0.001", side: "B", time: 1, fee: "0.0000007", builderFee: "0", feeToken: "UBTC", oid: 1, tid: 11, hash: "0xa", cloid: "0xAB" },
      { coin: "@142", px: "100100", sz: "0.001", side: "A", time: 2, fee: "0.09009", builderFee: "0.02002", feeToken: "USDC", oid: 2, tid: 12, hash: "0xb" },
      { coin: "BTC", px: "100000", sz: "0.001", side: "B", time: 3, fee: "0.045", builderFee: "0.02", feeToken: "USDC", oid: 3, tid: 13, hash: "0xc" },
      { coin: "@999", px: "1", sz: "1", side: "B", time: 4, fee: "0", feeToken: "X", oid: 4, tid: 14, hash: "0xd" },
      { junk: true },
    ],
    pairs,
  );
  assert.equal(fills.length, 2);
  const [sale, buy] = fills;
  assert.equal(sale.side, "sell");
  assert.equal(sale.pair, "UBTC/USDC");
  assert.ok(Math.abs(sale.fee - 0.07007) < 1e-12, "Hyperliquid's own: the total less the builder's");
  assert.equal(sale.builderFee, 0.02002);
  assert.equal(sale.builderFeeUsd, 0.02002);
  assert.ok(Math.abs(sale.value - 100.1) < 1e-9);
  assert.equal(buy.feeToken, "UBTC");
  assert.ok(Math.abs(buy.feeUsd - 0.07) < 1e-9, "a buy's fee in coins, at the fill's price");
  assert.equal(buy.builderFee, 0);
  assert.equal(buy.cloid, "0xab");
  assert.equal(parseSpotFills({}, pairs), null);
});
