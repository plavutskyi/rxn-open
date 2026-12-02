import { test } from "node:test";
import assert from "node:assert/strict";

import { backtest } from "../../engine/backtest.ts";
import { replayAgent } from "../../engine/demo-league.ts";
import { DEMO_AGENTS } from "./demo-agents.ts";
import { demoMakers, neutralGridSimBot } from "./demo-grid.ts";

/**
 * Range Keeper: RXN's grid as it is, twice around the price — long under it, short over it — armed only while
 * the market goes sideways, each side's worst case within its risk, nothing new in a trend.
 */

const H = 3_600_000;
const DAY = 24 * H;
const T0 = Date.UTC(2026, 5, 1);
const KEEPER = DEMO_AGENTS.find((a) => a.id === "range-keeper");
const BTC = KEEPER.markets[0];

/** Hourly candles along a daily path, swinging inside each day. */
function hourly(daily, swing = 0.01) {
  const out = [];
  daily.forEach((close, d) => {
    const open = d ? daily[d - 1] : close;
    for (let h = 0; h < 24; h += 1) {
      const mid = open + ((close - open) * h) / 24;
      const o = mid * (1 + swing * Math.sin((d * 24 + h) / 2));
      const c = mid * (1 + swing * Math.sin((d * 24 + h + 1) / 2));
      out.push({ t: T0 + d * DAY + h * H, o, h: Math.max(o, c) * 1.001, l: Math.min(o, c) * 0.999, c });
    }
  });
  return out;
}

function run(bars, from) {
  const bot = neutralGridSimBot(KEEPER, BTC);
  const fills = [];
  const report = backtest({ bars, funding: [], bot: { onBar: (ctx) => (ctx.t < from ? undefined : bot.onBar(ctx)), onFill: (f, ctx) => (fills.push(f), bot.onFill(f, ctx)) }, step: H, from });
  return { bot, fills, report };
}

test("sideways, it arms around the price and turns its pairs — post-only both ways, a little long under it and a little short over it", () => {
  const bars = hourly(Array.from({ length: 90 }, (_, i) => 80_000 * (1 + 0.012 * Math.sin(i / 1.3))), 0.012);
  const { bot, fills, report } = run(bars, bars[60 * 24].t);
  assert.ok(bot.log().armed >= 1, "it armed");
  const makers = fills.filter((f) => f.maker);
  assert.ok(makers.some((f) => f.side === "buy") && makers.some((f) => f.side === "sell"), "it bought and sold on its lines");
  assert.ok(report.roundTrips > 0, "pairs closed");
  assert.ok(report.maxNotional < KEEPER.budgetUsd * 3, `it held at most ${report.maxNotional.toFixed(0)} — never far past its budget`);
});

test("in a trend it arms nothing: what the regime calls a trend is not its market", () => {
  const bars = hourly(Array.from({ length: 90 }, (_, i) => 80_000 * 1.01 ** i), 0.004);
  const { bot, fills } = run(bars, bars[60 * 24].t);
  assert.equal(bot.log().armed, 0);
  assert.equal(fills.length, 0);
  assert.ok(bot.log().paused > 0);
});

test("the league runs it through its maker; a side that ends leaves nothing behind", () => {
  const bars = hourly([...Array.from({ length: 70 }, (_, i) => 80_000 * (1 + 0.012 * Math.sin(i / 1.3))), ...Array.from({ length: 20 }, (_, i) => 80_000 * 0.985 ** (i + 1))], 0.012);
  const now = bars.at(-1).t + H;
  const from = bars[60 * 24].t;
  const history = { BTC: { bars, funding: [] }, ETH: { bars: bars.map((b) => ({ ...b, o: b.o / 30, h: b.h / 30, l: b.l / 30, c: b.c / 30 })), funding: [] } };
  const replay = replayAgent(KEEPER, history, now, from, demoMakers);
  assert.ok(replay, "a replay");
  const bare = replayAgent(KEEPER, history, now, from);
  assert.equal(bare.orders, 0, "no maker, no orders");
  assert.ok(replay.orders > 0, "with it, the grid's orders");
  assert.equal(replay.trades, replay.wins + replay.losses);
  const { report } = run(bars, from);
  assert.ok(Math.abs(report.endCoins) * bars.at(-1).c < KEEPER.budgetUsd * 3, "what it still holds is small");
});
