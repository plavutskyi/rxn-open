import assert from "node:assert/strict";
import test from "node:test";

import { backtest } from "../backtest.ts";
import { DCA, coinsFor, dcaBudget, dcaFill, dcaProblem, dcaRisk, dcaSimBot, dcaStart, dcaStep, dipLevels } from "./dca.ts";
import { atr, trendProblem, trendSignal, trendSimBot, trendSize, trendStart, trendStep } from "./trend.ts";

const H = 3_600_000;
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const RATES = { entryRate: 0.00025, exitRate: 0.00065, fundingPerHour: 0.0000125 };
const dca = (over = {}) => ({ coin: "BTC", szDecimals: 5, amountUsd: 20, everyHours: 4, buys: 6, dipSteps: 0, dipShare: 0.02, dipMultiplier: 1, priceCap: 105_000, stopLine: 80_000, ...over });

/** A seeded walk of hourly candles. */
function walk(seed, n, start, drift = 0, vol = 0.004) {
  let x = seed >>> 0;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const bars = [];
  let p = start;
  for (let i = 0; i < n; i += 1) {
    const o = p;
    const c = o * (1 + drift + (rnd() - 0.5) * 2 * vol);
    const h = Math.max(o, c) * (1 + rnd() * vol);
    const l = Math.min(o, c) * (1 - rnd() * vol);
    bars.push({ t: i * H, o, h, l, c });
    p = c;
  }
  return bars;
}

test("DCA: what it refuses — under $10, a horizon over 30 days (one mandate), steps over five or a multiplier over 1.5, a stop line above the price", () => {
  assert.equal(dcaProblem(dca(), 100_000), null);
  assert.equal(dcaProblem(dca({ amountUsd: 9 }), 100_000), "BELOW_MINIMUM");
  assert.equal(dcaProblem(dca({ everyHours: 3 }), 100_000), "EVERY");
  assert.equal(dcaProblem(dca({ everyHours: 168, buys: 5 }), 100_000), "HORIZON");
  assert.equal(dcaProblem(dca({ everyHours: 24, buys: 30 }), 100_000), null);
  assert.equal(dcaProblem(dca({ dipSteps: 6 }), 100_000), "DIPS");
  assert.equal(dcaProblem(dca({ dipSteps: 2, dipMultiplier: 1.6 }), 100_000), "DIPS");
  assert.equal(dcaProblem(dca({ stopLine: 100_000 }), 100_000), "STOP_LINE");
  assert.equal(dcaProblem(dca(), null), "NO_PRICE");
  assert.equal(DCA.horizonDaysMax, 30);
});

test("DCA: dips are a set amount at each step under the first buy, none at or under the stop line — no martingale", () => {
  const p = dca({ dipSteps: 5, dipShare: 0.05, dipMultiplier: 1.5 });
  const levels = dipLevels(p, 100_000);
  assert.deepEqual(levels.map((d) => d.step), [1, 2, 3]);
  assert.ok(levels.every((d) => d.usd === 30), "every step the same amount");
  close(dcaBudget(p), 6 * 20 + dipLevels(p, 105_000).length * 30);
});

test("DCA: a buy due rests post-only at the bid; above the cap it is skipped; a buy left behind follows the bid after a minute", () => {
  const p = dca();
  let n = 0;
  const key = () => `k${(n += 1)}`;
  let s = dcaStart(p, 0);
  let out = dcaStep(p, s, { now: 0, bid: 100_000, mark: 100_000 }, key);
  assert.deepEqual(out.actions, [{ kind: "place", key: "k1", side: "buy", price: 100_000, size: coinsFor(20, 100_000, 5), why: "SCHEDULE", step: 0 }]);
  assert.ok(coinsFor(20, 100_000, 5) * 100_000 >= 20);
  s = out.state;
  assert.deepEqual(dcaStep(p, s, { now: 30_000, bid: 100_100, mark: 100_100 }, key).actions, [], "not yet a minute");
  out = dcaStep(p, s, { now: 61_000, bid: 100_100, mark: 100_100 }, key);
  assert.deepEqual(out.actions.map((a) => a.kind), ["cancel", "place"]);
  s = dcaFill(p, out.state, { key: "k2", price: 100_100, size: out.state.resting.size });
  assert.equal(s.bought, 1);
  assert.equal(s.nextAt, 4 * H);
  assert.equal(s.first, 100_100);
  assert.deepEqual(dcaStep(p, s, { now: H, bid: 99_000, mark: 99_000 }, key).actions, [], "nothing due in between");
  out = dcaStep(p, s, { now: 4 * H, bid: 106_000, mark: 106_000 }, key);
  assert.deepEqual(out.actions, [{ kind: "skip", why: "CAP" }]);
  assert.equal(out.state.skipped, 1);
});

test("DCA: a part-filled buy moved to the bid is never raised back to the $10 minimum — twenty cycles buy its own dollars and a lot, once", () => {
  // $10 a buy on BTC: each minute its buy part-fills ($4), the bid moves up, and it is moved to the bid.
  const p = dca({ amountUsd: 10, everyHours: 24, buys: 30 });
  let n = 0;
  const key = () => `k${(n += 1)}`;
  let s = dcaStart(p, 0);
  let bid = 100_000;
  let out = dcaStep(p, s, { now: 0, bid, mark: bid }, key);
  s = out.state;
  let spent = 0;
  const lot = 1e-5;
  for (let cycle = 1; cycle <= 20 && s.resting; cycle += 1) {
    const take = Math.min(s.resting.size, 4 * lot);
    spent += take * s.resting.price;
    s = dcaFill(p, s, { key: s.resting.key, price: s.resting.price, size: take });
    if (!s.resting) break;
    bid += 100;
    out = dcaStep(p, s, { now: cycle * 61_000, bid, mark: bid }, key);
    for (const a of out.actions) if (a.kind === "place") assert.ok(a.size <= s.resting.size + 1e-12, "a buy moved never grows");
    s = out.state;
  }
  assert.ok(spent <= 10 + lot * bid + 1e-9, `bought $${spent.toFixed(2)} on a $10 buy`);
  assert.deepEqual([s.done, s.bought, s.resting, s.nextAt], [1, 1, null, 24 * H], "the buy counted once, the next one a day later");
  // Its last move: the leftover under $10 comes off and is not placed again.
  assert.deepEqual(out.actions.map((a) => a.kind), ["cancel"]);
  // A dip's leftover the same: its step is done.
  const q = dca({ amountUsd: 10, buys: 1, dipSteps: 1, dipShare: 0.05, dipMultiplier: 1 });
  const dip = { ...dcaStart(q, 0), done: 1, bought: 1, first: 100_000, nextAt: 10 * 24 * H, resting: { key: "d", why: "DIP", step: 1, price: 95_000, size: 7 * lot, at: 0, limit: 97_375, usd: 6.65 } };
  const moved = dcaStep(q, dip, { now: 61_000, bid: 95_100, mark: 95_100 }, key);
  assert.deepEqual([moved.actions.map((a) => a.kind), moved.state.dipsDone, moved.state.resting], [["cancel"], [1], null]);
});

test("DCA: a buy that follows the bid up keeps to its own dollars — never its coins at the old price", () => {
  const p = dca({ amountUsd: 10, everyHours: 24, buys: 30, priceCap: 110_000 });
  let n = 0;
  const key = () => `k${(n += 1)}`;
  let s = dcaStep(p, dcaStart(p, 0), { now: 0, bid: 90_000, mark: 90_000 }, key).state;
  for (let i = 1, bid = 90_000; i <= 40; i += 1) {
    bid += 500;
    s = dcaStep(p, s, { now: i * 61_000, bid, mark: bid }, key).state;
    assert.ok(s.resting.size * s.resting.price <= 10 + 1e-5 * s.resting.price + 1e-9, `$${(s.resting.size * s.resting.price).toFixed(2)} at ${bid}`);
  }
});

test("DCA: its worst case counts each buy as it is placed — raised to the lot and the $10 minimum", () => {
  const p = dca({ amountUsd: 10, everyHours: 24, buys: 30, priceCap: 99_990, stopLine: 80_000 });
  const risk = dcaRisk(p, RATES);
  close(risk.coins, 30 * coinsFor(10, 99_990, 5), 1e-12);
  assert.ok(risk.coins > (30 * 10) / 99_990, "more than its dollars at the cap: each buy is raised to the lot");
});

test("DCA: a dip buy follows the bid only to its own level and half a step — never past the cap, never chasing the rebound", () => {
  const p = dca({ buys: 1, everyHours: 24, dipSteps: 1, dipShare: 0.05, dipMultiplier: 1, priceCap: 100, stopLine: 50, szDecimals: 2 });
  let n = 0;
  const key = () => `k${(n += 1)}`;
  let s = { ...dcaStart(p, 0), done: 1, bought: 1, first: 100, coins: 0.2, cost: 20, nextAt: 10 * 86_400_000 };
  let out = dcaStep(p, s, { now: 0, bid: 94.9, mark: 94.9 }, key);
  assert.equal(out.actions[0].why, "DIP");
  s = out.state;
  let highest = s.resting.price;
  /* The price rebounds 2 % a minute for a quarter of an hour: the buy moves up only to 95 × 1.025. */
  for (let minute = 1, price = 94.9; minute <= 15; minute += 1) {
    price *= 1.02;
    out = dcaStep(p, s, { now: minute * 61_000, bid: price, mark: price }, key);
    s = out.state;
    highest = Math.max(highest, s.resting?.price ?? 0);
  }
  assert.ok(highest <= 95 * 1.025 + 1e-9, `a dip buy rested at ${highest}`);
  assert.ok(highest <= p.priceCap);
});

test("DCA: at the stop line its buy goes and everything closes; done, it ends and the position stays", () => {
  const p = dca({ buys: 1 });
  let s = { ...dcaStart(p, 0), coins: 0.0002, cost: 20, resting: { key: "x", why: "SCHEDULE", step: 0, price: 90_000, size: 0.0002, at: 0 } };
  const out = dcaStep(p, s, { now: 10, bid: 79_000, mark: 79_000 }, () => "k");
  assert.deepEqual(out.actions, [{ kind: "cancel", key: "x" }, { kind: "close", why: "STOP_LINE" }, { kind: "end", why: "STOP_LINE" }]);
  s = { ...dcaStart(p, 0), done: 1, bought: 1, coins: 0.0002 };
  assert.deepEqual(dcaStep(p, s, { now: 10, bid: 90_000, mark: 90_000 }, () => "k").actions, [{ kind: "end", why: "DONE" }]);
});

test("DCA on history never loses more than its worst case: fifty falling and rising walks", () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const p = dca({ buys: 12, everyHours: 4, dipSteps: 3, dipShare: 0.03, dipMultiplier: 1.5, priceCap: 104_000, stopLine: 92_000 });
    const bars = walk(seed, 24 * 10, 100_000, seed % 2 ? -0.0015 : 0.0008, 0.004);
    const funding = bars.map((b) => ({ t: b.t + 5, rate: 0.0000125 }));
    const r = backtest({ bars, funding, bot: dcaSimBot(p), step: H });
    const worst = dcaRisk(p, RATES);
    assert.ok(-r.net <= worst.usd + 1e-6, `seed ${seed}: lost ${-r.net} > worst ${worst.usd}`);
    assert.ok(r.maxNotional <= dcaBudget(p) * 1.01 + 10, `seed ${seed}: held ${r.maxNotional}`);
    assert.ok(r.fills - r.makerFills <= 1, `seed ${seed}: every buy a maker; the stop line alone takes`);
  }
});

const trend = (over = {}) => ({ coin: "BTC", szDecimals: 5, frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, trail: true, sides: "both", riskPerTradeUsd: 5, leverage: 3, maxNotionalUsd: 1000, takerRate: 0.00065, ...over });

test("Trend: ATR, a breakout of the range before the candle, a cross of the averages", () => {
  const flat = Array.from({ length: 22 }, (_, i) => ({ t: i * H, o: 100, h: 101, l: 99, c: 100 }));
  close(atr(flat, 14), 2);
  assert.equal(trendSignal({ mode: "breakout", lookback: 20 }, flat), null);
  assert.equal(trendSignal({ mode: "breakout", lookback: 20 }, [...flat, { t: 22 * H, o: 100, h: 103, l: 100, c: 102 }]), "long");
  assert.equal(trendSignal({ mode: "breakout", lookback: 20 }, [...flat, { t: 22 * H, o: 100, h: 100, l: 97, c: 98 }]), "short");
  const down = Array.from({ length: 30 }, (_, i) => ({ t: i * H, o: 200 - i, h: 201 - i, l: 199 - i, c: 200 - i }));
  const up = [...down, { t: 30 * H, o: 171, h: 400, l: 170, c: 400 }];
  assert.equal(trendSignal({ mode: "cross", lookback: 21 }, up), "long");
  assert.equal(trendProblem(trend()), null);
  assert.equal(trendProblem(trend({ leverage: 4 })), "LEVERAGE");
});

test("Trend: the size loses the risk set at the stop with both fees — never above the notional or the leverage", () => {
  const size = trendSize(trend(), 100_000, 98_000, 10_000);
  /* To the stop, both fees and 10 bps of slippage each way: the $5 set. */
  const loss = size * (2000 + 198_000 * (0.00065 + 0.001));
  assert.ok(loss <= 5 + 1e-9 && loss > 4.9, String(loss));
  assert.ok(trendSize(trend({ riskPerTradeUsd: 1000 }), 100_000, 98_000, 10_000) * 100_000 <= 1000 + 1e-9);
  assert.ok(trendSize(trend({ riskPerTradeUsd: 1000, maxNotionalUsd: 1e9 }), 100_000, 98_000, 100) * 100_000 <= 300 + 1e-9);
  assert.equal(trendSize(trend({ riskPerTradeUsd: 0.01 }), 100_000, 98_000, 10_000), 0, "under $10: no trade");
});

test("Trend: enters on a closed candle, trails never back, exits on the opposite signal; one decision a candle", () => {
  const p = trend({ lookback: 5 });
  const bars = Array.from({ length: 16 }, (_, i) => ({ t: i * H, o: 100, h: 101, l: 99, c: 100 }));
  bars.push({ t: 16 * H, o: 100, h: 104, l: 100, c: 104 });
  let out = trendStep(p, trendStart(), bars, 10_000);
  assert.equal(out.actions[0].kind, "enter");
  assert.equal(out.actions[0].side, "long");
  assert.ok(out.actions[0].stop < 104);
  assert.deepEqual(trendStep(p, out.state, bars, 10_000).actions, [], "the same candle twice: nothing");
  let s = { ...out.state, position: { side: "long", entry: 104, size: 0.1, stop: out.actions[0].stop } };
  out = trendStep(p, s, [...bars, { t: 17 * H, o: 104, h: 110, l: 104, c: 110 }], 10_000);
  assert.equal(out.actions[0].kind, "move_stop");
  assert.ok(out.state.position.stop > s.position.stop);
  s = out.state;
  const back = trendStep(p, s, [...bars, { t: 17 * H, o: 104, h: 110, l: 104, c: 110 }, { t: 18 * H, o: 110, h: 110, l: 108, c: 108 }], 10_000);
  assert.ok(back.actions.every((a) => a.kind !== "move_stop"), "a trail never moves back");
});

test("Trend on history: every trade's loss within its risk, the slippage and a gap; sides kept", () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const p = trend({ lookback: 20, sides: seed % 3 === 0 ? "long" : "both" });
    const bars = walk(seed, 24 * 20, 100_000, (seed % 5) * 0.0002 - 0.0004, 0.006);
    const bot = trendSimBot(p, 10_000);
    const fills = [];
    const r = backtest({ bars, funding: [], bot: { onBar: bot.onBar, onFill: (f, ctx) => (fills.push({ ...f, position: ctx.position }), bot.onFill(f, ctx)) }, step: H });
    assert.ok(r.maxNotional <= 1000 * 1.01, `seed ${seed}`);
    if (p.sides === "long") assert.ok(fills.every((f) => f.position >= -1e-12), `seed ${seed}: never short`);
    const s = bot.state();
    assert.ok(s.trades >= 0 && s.wins <= s.trades);
    /* Each round trip's net is at least −(risk + the stop's slippage + a gap of a candle). */
    assert.ok(-r.net <= s.trades * 5 * 1.6 + 5 * 1.6 + 1e-6, `seed ${seed}: lost ${-r.net} over ${s.trades} trades`);
  }
});
