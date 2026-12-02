import assert from "node:assert/strict";
import test from "node:test";

import { averageFunding, backtest, candlesOf, DEFAULT_COSTS, fundingOf } from "./backtest.ts";

const H = 3_600_000;
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const bar = (i, o, h, l, c) => ({ t: i * H, o, h, l, c });

/** A bot that does what a script says at given candles, and records its fills. */
function scripted(steps) {
  const fills = [];
  return {
    fills,
    onBar(ctx) {
      steps[ctx.history.length]?.(ctx);
    },
    onFill(fill) {
      fills.push(fill);
    },
  };
}

test("a resting buy fills only when the price trades through it, at its price, as a maker: Hyperliquid's and RXN's rates apart", () => {
  const bot = scripted({ 0: (ctx) => ctx.place({ id: "b", side: "buy", kind: "limit", price: 99, size: 1, reduceOnly: false }) });
  const touched = backtest({ bars: [bar(0, 100, 101, 99, 100)], funding: [], bot, step: H });
  assert.equal(touched.fills, 0, "a touch is not a fill");
  const bot2 = scripted({ 0: (ctx) => ctx.place({ id: "b", side: "buy", kind: "limit", price: 99, size: 1, reduceOnly: false }) });
  const r = backtest({ bars: [bar(0, 100, 101, 98, 100)], funding: [], bot: bot2, step: H });
  assert.equal(r.fills, 1);
  assert.equal(r.makerFills, 1);
  close(bot2.fills[0].price, 99);
  close(r.fees.hyperliquid, 99 * DEFAULT_COSTS.hyperliquidMaker);
  close(r.fees.rxn, 99 * DEFAULT_COSTS.rxnMaker);
  close(r.gross, 1);
  close(r.net, 1 - r.fees.total);
});

test("an order at the market fills at the open with slippage, as a taker; a stop the candle opened past fills at the open", () => {
  const bot = scripted({ 0: (ctx) => ctx.market("buy", 1, "in"), 1: (ctx) => ctx.place({ id: "s", side: "sell", kind: "stop", price: 95, size: 1, reduceOnly: true }) });
  const r = backtest({ bars: [bar(0, 100, 100, 100, 100), bar(1, 100, 100, 99, 99), bar(2, 90, 91, 89, 90)], funding: [], bot, step: H });
  const slip = 100 * 0.0003;
  close(bot.fills[0].price, 100 + slip);
  assert.equal(bot.fills[1].reason, "gap");
  close(bot.fills[1].price, 90 - 90 * 0.0003);
  assert.equal(r.endCoins, 0);
  assert.equal(r.roundTrips, 1);
  close(r.fees.hyperliquid, (100 + slip + bot.fills[1].price) * DEFAULT_COSTS.hyperliquidTaker);
  close(r.slippage, slip + 90 * 0.0003);
});

test("a stop inside a candle fills at its trigger less slippage; reduce-only never opens", () => {
  const bot = scripted({ 0: (ctx) => ctx.place({ id: "s", side: "sell", kind: "stop", price: 95, size: 1, reduceOnly: true }) });
  const r = backtest({ bars: [bar(0, 100, 100, 90, 92)], funding: [], bot, step: H });
  assert.equal(r.fills, 0, "nothing held: a reduce-only stop does nothing");
  const bot2 = scripted({ 0: (ctx) => (ctx.market("buy", 2, "in"), ctx.place({ id: "s", side: "sell", kind: "stop", price: 95, size: 5, reduceOnly: true })) });
  const r2 = backtest({ bars: [bar(0, 100, 100, 90, 92)], funding: [], bot: bot2, step: H });
  close(bot2.fills[1].price, 95 - 95 * 0.0003);
  close(bot2.fills[1].size, 2, 1e-12);
  assert.equal(r2.endCoins, 0);
});

test("funding each hour on the position: a long pays a rate above zero, a short receives it", () => {
  const bars = [bar(0, 100, 100, 100, 100), bar(1, 100, 100, 100, 100), bar(2, 100, 100, 100, 100)];
  const funding = [{ t: 1 * H + 5, rate: 0.0001 }, { t: 2 * H + 5, rate: 0.0001 }];
  const long = backtest({ bars, funding, bot: scripted({ 0: (ctx) => ctx.market("buy", 1, "in") }), step: H });
  close(long.funding, -2 * 100 * 0.0001);
  const short = backtest({ bars, funding, bot: scripted({ 0: (ctx) => ctx.market("sell", 1, "in") }), step: H });
  close(short.funding, 2 * 100 * 0.0001);
  close(averageFunding(funding), 0.0001);
});

test("the walk goes to the nearer extreme first: a buy under and a sell over both fill in one candle, in that order", () => {
  const bot = scripted({ 0: (ctx) => (ctx.place({ id: "b", side: "buy", kind: "limit", price: 99, size: 1, reduceOnly: false }), ctx.place({ id: "s", side: "sell", kind: "limit", price: 103, size: 1, reduceOnly: false })) });
  const r = backtest({ bars: [bar(0, 100, 104, 98, 101)], funding: [], bot, step: H });
  assert.deepEqual(bot.fills.map((f) => f.id), ["b", "s"]);
  close(r.gross, 4);
  assert.equal(r.roundTrips, 1);
});

test("the drawdown is the deepest fall of equity from its high; a bot that ends leaves its stop working", () => {
  const bot = scripted({ 0: (ctx) => (ctx.market("buy", 1, "in"), ctx.place({ id: "s", side: "sell", kind: "stop", price: 90, size: 1, reduceOnly: true }), ctx.end("DONE")) });
  const r = backtest({ bars: [bar(0, 100, 110, 100, 110), bar(1, 110, 110, 95, 96), bar(2, 96, 97, 85, 88)], funding: [], bot, step: H });
  assert.equal(r.ended, "DONE");
  assert.equal(r.endCoins, 0, "the stop still closed it after the end");
  assert.ok(r.maxDrawdown > 19);
  close(r.marketMove, 88 / 100 - 1);
});

test("Hyperliquid's rows read: candles checked, funding by its hour", () => {
  assert.deepEqual(candlesOf([{ t: 1, o: "1", h: "2", l: "0.5", c: "1.5" }, { t: 2, o: "1", h: "0.9", l: "0.5", c: "1" }]), [{ t: 1, o: 1, h: 2, l: 0.5, c: 1.5 }]);
  assert.deepEqual(fundingOf([{ coin: "BTC", fundingRate: "0.0000125", premium: "0", time: 5 }]), [{ t: 5, rate: 0.0000125 }]);
  assert.equal(candlesOf({}), null);
});
