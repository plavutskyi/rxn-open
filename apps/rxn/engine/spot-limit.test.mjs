import assert from "node:assert/strict";
import test from "node:test";

import { spotLimitCrosses, spotRestingPrice, spotStepOver, spotStepUnder } from "./spot-limit.ts";
import { quoteSpot, spotTickValid } from "./spot-order.ts";

test("a limit crosses when it would fill at once: a buy at or over the best ask, a sale at or under the best bid", () => {
  const top = { bid: 0.000576, ask: 0.000579 };
  assert.equal(spotLimitCrosses("buy", 0.000579, top), true, "a buy at the ask takes it");
  assert.equal(spotLimitCrosses("buy", 0.00058, top), true);
  assert.equal(spotLimitCrosses("buy", 0.000578, top), false);
  assert.equal(spotLimitCrosses("sell", 0.000576, top), true, "a sale at the bid takes it");
  assert.equal(spotLimitCrosses("sell", 0.0005, top), true, "the old grid's 0.0005 sold through the bid");
  assert.equal(spotLimitCrosses("sell", 0.000577, top), false);
  assert.equal(spotLimitCrosses("buy", 1, { bid: null, ask: null }), false, "an empty side is nothing to cross");
  assert.equal(spotLimitCrosses("sell", 0.1 + 0.2, { bid: 0.3, ask: 0.31 }), true, "a float's last bits do not decide");
});

test("one step under and over: the step of the level the price lands on", () => {
  assert.equal(spotStepUnder(0.000579, 0), 0.00057899);
  assert.equal(spotStepOver(0.000576, 0), 0.00057601);
  assert.equal(spotStepUnder(1, 0), 0.99999, "under a power of ten the finer step");
  assert.equal(spotStepOver(9.9999, 0), 10);
  assert.equal(spotStepUnder(100_000, 5), 99_999);
  assert.equal(spotStepOver(62_012, 5), 62_013);
  assert.equal(spotStepUnder(47.305, 2), 47.304);
});

test("the price a ticket opens a limit at never fills at once, on any side, at any spread", () => {
  /* WARS: a one-step spread at eight decimals. */
  const wars = { bid: 0.000576, ask: 0.000577 };
  const mid = (wars.bid + wars.ask) / 2;
  assert.equal(spotRestingPrice(mid, "buy", wars, 0), "0.0005765", "the middle is on the grid: it rests inside the spread");
  /* BTC: a spread of one step, the middle between two steps. */
  const btc = { bid: 62_012, ask: 62_013 };
  assert.equal(spotRestingPrice(62_012.5, "buy", btc, 5), "62012", "a buy cut down rests on the bid");
  assert.equal(spotRestingPrice(62_012.5, "sell", btc, 5), "62013", "a sale cut up rests on the ask — never on the bid");
  /* A level picked on the other side: moved back to rest. */
  assert.equal(spotRestingPrice(62_013, "buy", btc, 5), "62012", "a buy picked at the ask rests one step under it");
  assert.equal(spotRestingPrice(62_012, "sell", btc, 5), "62013", "a sale picked at the bid rests one step over it");
  assert.equal(spotRestingPrice(0.000576, "sell", wars, 0), "0.00057601");
  assert.equal(spotRestingPrice(0.000577, "buy", wars, 0), "0.00057699");
  /* A level on its own side stays as it is. */
  assert.equal(spotRestingPrice(62_010, "buy", btc, 5), "62010");
  assert.equal(spotRestingPrice(0.000579, "sell", { bid: 0.000576, ask: 0.000579 }, 0), "0.000579", "a click on the ask for a sale: the ask itself");
  /* No book: the grid alone. */
  assert.equal(spotRestingPrice(0.00057612, "buy", { bid: null, ask: null }, 0), "0.00057612");
  assert.equal(spotRestingPrice(0, "buy", btc, 5), null);

  for (const [top, sz] of [
    [btc, 5],
    [wars, 0],
    [{ bid: 0.99998, ask: 0.99999 }, 2],
    [{ bid: 0.9999, ask: 1 }, 0],
    [{ bid: 9.9999, ask: 10 }, 2],
    [{ bid: 3_456.7, ask: 3_456.8 }, 4],
  ]) {
    for (const side of ["buy", "sell"]) {
      for (const at of [top.bid, top.ask, (top.bid + top.ask) / 2, top.bid * 0.9, top.ask * 1.1]) {
        const text = spotRestingPrice(at, side, top, sz);
        assert.ok(text !== null, `${side} at ${at}`);
        assert.equal(spotTickValid(text, sz), true, `${text} on the grid`);
        assert.equal(spotLimitCrosses(side, Number(text), top), false, `${side} opened at ${at} → ${text} rests (${top.bid} / ${top.ask})`);
      }
    }
  }
});

test("a cheap token's limit and market order from the full grid: the field holds the book's own price", () => {
  const pair = { asset: 10_230, coin: "@230", base: "WARS", quote: "USDC", szDecimals: 0 };
  const book = { bids: [{ price: 0.000576, size: 2_000_000 }, { price: 0.000575, size: 2_000_000 }], asks: [{ price: 0.000579, size: 2_000_000 }, { price: 0.00058, size: 2_000_000 }] };
  const limit = quoteSpot({ request: { side: "buy", type: "limit", price: 0.000579, amount: { usd: 100 } }, pair, mid: 0.0005775, book, balances: { base: 0, quote: 500 }, builderRides: true });
  assert.equal(limit.price, "0.000579", "not 0.0005");
  assert.equal(limit.problem, null);
  const market = quoteSpot({ request: { side: "buy", type: "market", amount: { usd: 100 } }, pair, mid: 0.0005775, book, balances: { base: 0, quote: 500 }, builderRides: true });
  /* The room past the deepest level is 0.5 %: 0.000579 × 1.005 = 0.00058190, not the old grid's +21 %. */
  assert.equal(market.price, "0.0005819");
  assert.ok(Number(market.price) / 0.000579 - 1 < 0.006);
  const sale = quoteSpot({ request: { side: "sell", type: "market", amount: { coins: 200_000 } }, pair, mid: 0.0005775, book, balances: { base: 1_000_000, quote: 0 }, builderRides: true });
  assert.equal(sale.price, "0.00057312", "0.5 % under the bid, not the old grid's −30 %");
});

test("a limit through the book is walked as the venue fills it: every level within its price, each at its own, the true average, the rest resting", async () => {
  const { spotLimitThrough } = await import("./spot-limit.ts");
  const book = {
    asks: [{ price: 100.1, size: 2 }, { price: 100.0, size: 1 }, { price: 100.3, size: 5 }, { price: 100.2, size: 1 }],
    bids: [{ price: 99.9, size: 1 }, { price: 99.8, size: 2 }, { price: 99.5, size: 10 }],
  };
  /* A buy at 100.2 for 5 coins: 100.0 × 1, 100.1 × 2, 100.2 × 1 — three levels, 4 coins at 400.4, one coin rests. */
  const buy = spotLimitThrough("buy", 100.2, 5, book);
  assert.deepEqual([buy.levels, buy.deepest, buy.rests], [3, 100.2, 1]);
  assert.ok(Math.abs(buy.coins - 4) < 1e-12 && Math.abs(buy.cost - 400.4) < 1e-9);
  assert.ok(Math.abs(buy.average - 100.1) < 1e-9, `the true average, not the best ask: ${buy.average}`);
  /* A small buy fills within the first level: one level, nothing rests, the average is that level's price. */
  assert.deepEqual(spotLimitThrough("buy", 100.3, 0.5, book), { coins: 0.5, cost: 50, average: 100, levels: 1, deepest: 100, rests: 0 });
  /* A sale at 99.8 for 2.5: 99.9 × 1, 99.8 × 1.5 — never under the limit, never 99.5. */
  const sell = spotLimitThrough("sell", 99.8, 2.5, book);
  assert.deepEqual([sell.levels, sell.deepest, sell.rests], [2, 99.8, 0]);
  assert.ok(Math.abs(sell.average - (99.9 + 99.8 * 1.5) / 2.5) < 1e-9);
  /* A limit that crosses nothing fills nothing at once. */
  assert.equal(spotLimitThrough("buy", 99.99, 1, book), null);
  assert.equal(spotLimitThrough("sell", 99.95, 1, book), null);
  assert.equal(spotLimitThrough("buy", 101, 1, null), null);
  /* At the ask itself it crosses (a float's last bits do not decide), and a cheap token's eight decimals walk the same. */
  assert.equal(spotLimitThrough("buy", 100.0 + 1e-15, 1, book).levels, 1);
  const wars = spotLimitThrough("buy", 0.00058, 300_000, { asks: [{ price: 0.00057923, size: 100_000 }, { price: 0.00057989, size: 150_000 }, { price: 0.00058012, size: 1e6 }], bids: [] });
  assert.deepEqual([wars.levels, wars.deepest, wars.rests], [2, 0.00057989, 50_000]);
});
