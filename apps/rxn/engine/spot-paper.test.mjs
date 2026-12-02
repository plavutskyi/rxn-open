import assert from "node:assert/strict";
import test from "node:test";

import { HYPERLIQUID_SPOT_RATES, quoteSpot } from "./spot-order.ts";
import {
  PAPER_FILLS_KEPT,
  PAPER_START_USD,
  paperBalance,
  paperCancel,
  paperCross,
  paperFree,
  paperOf,
  paperPlace,
  paperStart,
} from "./spot-paper.ts";

const UBTC = { asset: 10_142, coin: "@142", base: "UBTC", quote: "USDC", szDecimals: 5 };
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

/** A book around 100 000: asks from 100 010 up, bids from 99 990 down, a coin a level. */
const BOOK = {
  asks: [100_010, 100_020, 100_030].map((price) => ({ price, size: 1 })),
  bids: [99_990, 99_980, 99_970].map((price) => ({ price, size: 1 })),
};
const TOP = { bid: 99_990, ask: 100_010 };

const quoteOn = (state, request) =>
  quoteSpot({ request, pair: UBTC, mid: 100_000, book: BOOK, balances: { base: paperFree(state, "UBTC"), quote: paperFree(state, "USDC") }, rates: null, builderRides: true });

test("paper: a market buy fills at the quote's average, Hyperliquid's fee in coins, no RXN fee; the cost is what was paid", () => {
  const start = paperStart(1);
  assert.equal(paperFree(start, "USDC"), PAPER_START_USD);
  const quote = quoteOn(start, { side: "buy", type: "market", amount: { usd: 1_500 } });
  assert.equal(quote.problem, null);
  const done = paperPlace(start, { quote, pair: UBTC, top: TOP, at: 2 });
  assert.equal(done.ok, true);
  const { state, fill } = done;
  close(fill.price, quote.average);
  assert.equal(fill.ryntraFee, 0, "builder codes do not apply to a spot buy");
  close(fill.hyperliquidFee, fill.value * HYPERLIQUID_SPOT_RATES.taker);
  close(paperBalance(state, "USDC").total, PAPER_START_USD - fill.value);
  close(paperBalance(state, "UBTC").total, quote.sizeNumber * (1 - HYPERLIQUID_SPOT_RATES.taker), 1e-12);
  close(paperBalance(state, "UBTC").cost, fill.value);
  assert.equal(fill.pnl, null);
});

test("paper: a sale takes its share of the cost at the average, both fees from the dollars, and says the result", () => {
  let state = paperStart(1);
  state = paperPlace(state, { quote: quoteOn(state, { side: "buy", type: "market", amount: { coins: 0.02 } }), pair: UBTC, top: TOP, at: 2 }).state;
  const held = paperBalance(state, "UBTC");
  const average = held.cost / held.total;
  const quote = quoteOn(state, { side: "sell", type: "market", amount: { coins: 0.01 } });
  assert.equal(quote.problem, null);
  const done = paperPlace(state, { quote, pair: UBTC, top: TOP, at: 3 });
  assert.equal(done.ok, true);
  const fill = done.fill;
  close(fill.ryntraFee, fill.value * quote.ryntraRate);
  assert.ok(fill.ryntraFee > 0, "RXN's fee on a sale");
  const proceeds = fill.value - fill.hyperliquidFee - fill.ryntraFee;
  close(paperBalance(done.state, "USDC").total, paperBalance(state, "USDC").total + proceeds);
  close(fill.pnl, proceeds - average * 0.01);
  assert.ok(fill.pnl < 0, "bought at the ask, sold at the bid with fees: a loss, said as one");
  const left = paperBalance(done.state, "UBTC");
  close(left.cost / left.total, average, 1e-6);
});

test("paper: selling all of a token leaves nothing, not a hair of float, and no cost", () => {
  let state = paperStart(1);
  state = paperPlace(state, { quote: quoteOn(state, { side: "buy", type: "market", amount: { coins: 0.01 } }), pair: UBTC, top: TOP, at: 2 }).state;
  const all = paperFree(state, "UBTC");
  const quote = quoteOn(state, { side: "sell", type: "market", amount: { coins: all } });
  const done = paperPlace(state, { quote, pair: UBTC, top: TOP, at: 3 });
  assert.equal(done.ok, true);
  const left = paperBalance(done.state, "UBTC");
  assert.ok(left.total < 1e-5, "what is under a lot stays");
  if (left.total === 0) assert.equal(left.cost, 0);
});

test("paper: the quote's problem refuses the order; a sale of a token not held is refused", () => {
  const start = paperStart(1);
  const tiny = quoteOn(start, { side: "buy", type: "market", amount: { usd: 5 } });
  assert.equal(paperPlace(start, { quote: tiny, pair: UBTC, top: TOP, at: 2 }).problem, "BELOW_MINIMUM");
  const sale = quoteOn(start, { side: "sell", type: "market", amount: { coins: 0.01 } });
  assert.equal(paperPlace(start, { quote: sale, pair: UBTC, top: TOP, at: 2 }).problem, "NO_TOKEN");
  const big = quoteOn(start, { side: "buy", type: "market", amount: { usd: 20_000 } });
  assert.equal(paperPlace(start, { quote: big, pair: UBTC, top: TOP, at: 2 }).ok, false);
});

test("paper: a limit under the ask rests with its dollars held, fills as a maker once the ask reaches it, and cancels back", () => {
  const start = paperStart(1);
  const quote = quoteOn(start, { side: "buy", type: "limit", amount: { coins: 0.01 }, price: 99_000 });
  assert.equal(quote.problem, null);
  const placed = paperPlace(start, { quote, pair: UBTC, top: TOP, at: 2 });
  assert.equal(placed.ok, true);
  assert.equal(placed.fill, null);
  assert.equal(placed.state.orders.length, 1);
  close(paperBalance(placed.state, "USDC").hold, 990);
  close(paperFree(placed.state, "USDC"), PAPER_START_USD - 990);

  const still = paperCross(placed.state, { coin: "@142", top: { bid: 99_500, ask: 99_100 }, at: 3 });
  assert.equal(still.fills.length, 0, "the ask above its price: it rests");
  const crossed = paperCross(placed.state, { coin: "@142", top: { bid: 98_900, ask: 99_000 }, at: 4 });
  assert.equal(crossed.fills.length, 1);
  const fill = crossed.fills[0];
  assert.equal(fill.price, 99_000, "at its own price");
  assert.equal(fill.maker, true);
  close(fill.hyperliquidFee, 990 * HYPERLIQUID_SPOT_RATES.maker);
  assert.equal(crossed.state.orders.length, 0);
  close(paperBalance(crossed.state, "USDC").hold, 0);
  close(paperBalance(crossed.state, "USDC").total, PAPER_START_USD - 990);
  close(paperBalance(crossed.state, "UBTC").total, 0.01 * (1 - HYPERLIQUID_SPOT_RATES.maker), 1e-12);

  const cancelled = paperCancel(placed.state, placed.order.id);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.state.orders.length, 0);
  assert.equal(paperFree(cancelled.state, "USDC"), PAPER_START_USD);
  assert.equal(paperCancel(cancelled.state, placed.order.id).problem, "NO_ORDER");
});

test("paper: a limit that reaches the book takes the best price at once, never worse than its own", () => {
  const start = paperStart(1);
  const quote = quoteOn(start, { side: "buy", type: "limit", amount: { coins: 0.01 }, price: 101_000 });
  const done = paperPlace(start, { quote, pair: UBTC, top: TOP, at: 2 });
  assert.equal(done.ok, true);
  assert.equal(done.order, null);
  assert.equal(done.fill.price, 100_010);
  assert.equal(done.fill.maker, false);
});

test("paper: a resting sale holds its coins; the coins held cannot be sold twice", () => {
  let state = paperStart(1);
  state = paperPlace(state, { quote: quoteOn(state, { side: "buy", type: "market", amount: { coins: 0.02 } }), pair: UBTC, top: TOP, at: 2 }).state;
  const rest = paperPlace(state, { quote: quoteOn(state, { side: "sell", type: "limit", amount: { coins: 0.015 }, price: 105_000 }), pair: UBTC, top: TOP, at: 3 });
  assert.equal(rest.ok, true);
  close(paperBalance(rest.state, "UBTC").hold, 0.015);
  const again = quoteOn(rest.state, { side: "sell", type: "market", amount: { coins: 0.015 } });
  assert.equal(paperPlace(rest.state, { quote: again, pair: UBTC, top: TOP, at: 4 }).ok, false);
  const filled = paperCross(rest.state, { coin: "@142", top: { bid: 105_000, ask: 105_010 }, at: 5 });
  assert.equal(filled.fills.length, 1);
  assert.ok(filled.fills[0].pnl > 0, "sold over its cost: a gain");
  assert.ok(filled.fills[0].ryntraFee > 0);
});

test("paper: kept on a device and read back as it was; anything else is no account", () => {
  let state = paperStart(1);
  state = paperPlace(state, { quote: quoteOn(state, { side: "buy", type: "market", amount: { usd: 2_000 } }), pair: UBTC, top: TOP, at: 2 }).state;
  state = paperPlace(state, { quote: quoteOn(state, { side: "buy", type: "limit", amount: { coins: 0.01 }, price: 90_000 }), pair: UBTC, top: TOP, at: 3 }).state;
  assert.deepEqual(paperOf(JSON.parse(JSON.stringify(state))), state);
  assert.equal(paperOf(null), null);
  assert.equal(paperOf({ balances: {}, orders: [], fills: [], next: 0, since: 1 }), null);
  assert.equal(paperOf({ balances: { USDC: { total: -5, hold: 0, cost: 0 } }, orders: [], fills: [], next: 1, since: 1 }), null);
  assert.ok(PAPER_FILLS_KEPT >= 50);
});

test("paper: a limit through the book takes only the levels within its price, each at its own, and the rest rests", () => {
  const start = paperStart(1);
  const thin = { asks: BOOK.asks.map((l) => ({ ...l, size: 0.01 })), bids: BOOK.bids.map((l) => ({ ...l, size: 0.01 })) };
  const on = (state, request) => quoteSpot({ request, pair: UBTC, mid: 100_000, book: thin, balances: { base: paperFree(state, "UBTC"), quote: paperFree(state, "USDC") }, rates: null, builderRides: true });
  /* 0.025 coins at up to 100 020: 0.01 at 100 010, 0.01 at 100 020, 0.005 rests at 100 020. */
  const quote = on(start, { side: "buy", type: "limit", price: 100_020, amount: { coins: 0.025 } });
  assert.equal(quote.problem, null);
  const done = paperPlace(start, { quote, pair: UBTC, top: TOP, book: thin, at: 2 });
  assert.equal(done.ok, true, JSON.stringify(done));
  close(done.fill.size, 0.02);
  close(done.fill.price, 100_015, 1e-6);
  assert.ok(done.fill.price <= 100_020, "never past the limit");
  close(done.order.size, 0.005);
  assert.equal(done.order.price, 100_020);
  close(paperBalance(done.state, "USDC").hold, 0.005 * 100_020);
  /* Without the book's levels the best price stands for all its depth: the old way, kept for a caller with none. */
  const flat = paperPlace(start, { quote, pair: UBTC, top: TOP, at: 2 });
  close(flat.fill.size, 0.025);
  assert.equal(flat.order, null);
  /* A sale through the bids the same way. */
  const holding = paperPlace(start, { quote: on(start, { side: "buy", type: "limit", price: 100_030, amount: { coins: 0.03 } }), pair: UBTC, top: TOP, book: thin, at: 2 }).state;
  const sale = on(holding, { side: "sell", type: "limit", price: 99_985, amount: { coins: 0.015 } });
  const sold = paperPlace(holding, { quote: sale, pair: UBTC, top: TOP, book: thin, at: 3 });
  assert.equal(sold.ok, true, JSON.stringify(sold));
  close(sold.fill.size, 0.01);
  close(sold.fill.price, 99_990);
  close(sold.order.size, 0.005);
});

test("paper: a resting limit on a stable pair (USDT0/USDC) fills as a maker at a fifth of the maker rate — 0.008 %, not 0.04 %", () => {
  const USDT0 = { asset: 10_166, coin: "@166", base: "USDT0", quote: "USDC", szDecimals: 2, stable: true };
  const book = { asks: [{ price: 1.0002, size: 1e6 }], bids: [{ price: 0.9998, size: 1e6 }] };
  const start = paperStart(1);
  const quote = quoteSpot({ request: { side: "buy", type: "limit", amount: { coins: 1_000 }, price: 0.9999 }, pair: USDT0, mid: 1, book, balances: { base: 0, quote: paperFree(start, "USDC") }, rates: null, builderRides: true });
  assert.equal(quote.problem, null);
  const placed = paperPlace(start, { quote, pair: USDT0, top: { bid: 0.9998, ask: 1.0002 }, book, at: 2 });
  assert.equal(placed.ok, true);
  close(placed.order.makerRate, HYPERLIQUID_SPOT_RATES.maker / 5, 1e-12);
  close(placed.order.makerRate, 0.00008, 1e-12);
  const crossed = paperCross(placed.state, { coin: "@166", top: { bid: 0.9997, ask: 0.9999 }, at: 3 });
  const fill = crossed.fills[0];
  assert.equal(fill.maker, true);
  close(fill.hyperliquidFee, 1_000 * 0.9999 * 0.00008, 1e-9);
  /* Any other pair pays the whole maker rate. */
  const btc = paperPlace(start, { quote: quoteOn(start, { side: "buy", type: "limit", amount: { coins: 0.01 }, price: 99_000 }), pair: UBTC, top: TOP, at: 2 });
  close(btc.order.makerRate, HYPERLIQUID_SPOT_RATES.maker, 1e-12);
});
