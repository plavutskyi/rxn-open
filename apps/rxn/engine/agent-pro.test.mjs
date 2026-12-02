import { test } from "node:test";
import assert from "node:assert/strict";

import { backtest, DEFAULT_COSTS } from "./backtest.ts";
import { trendNotional } from "./bots/trend.ts";
import { ceilingProblem, dcaBudgetProblem, dcaBuysWithin, gridArms, gridFits, gridOrderUsd, gridSideRisk, neutralGridRange, PRO, regimeDcaSimBot, regimeTrendSimBot, riskProblem, sidesOf } from "./agent-pro.ts";
import { regimeOf } from "./regime.ts";

/**
 * RXN's own agents the professional's way: 0.5–1 % of the budget at risk a trade, only the regime's way, never
 * more than the budget, and a DCA that never starts again after its stop line.
 */

const H = 3_600_000;
const DAY = 24 * H;
const T0 = Date.UTC(2026, 5, 1);
const TAKER = DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker;
const RULE = { adx: 20, days: 50 };

/** Hourly candles along a daily path, with an hourly zig-zag so breakouts happen both ways inside a day. */
function hourly(daily, seed = 1) {
  const out = [];
  let s = seed;
  daily.forEach((close, d) => {
    const open = d ? daily[d - 1] : close;
    for (let h = 0; h < 24; h += 1) {
      s = (s * 16807) % 2147483647;
      const noise = (s / 2147483647 - 0.5) * 0.01;
      const o = (open + ((close - open) * h) / 24) * (1 + noise);
      const c = (open + ((close - open) * (h + 1)) / 24) * (1 - noise);
      out.push({ t: T0 + d * DAY + h * H, o, h: Math.max(o, c) * 1.002, l: Math.min(o, c) * 0.998, c });
    }
  });
  return out;
}

const trendParams = (risk) => ({ coin: "BTC", szDecimals: 5, frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, trail: true, sides: "both", riskPerTradeUsd: risk, leverage: 3, maxNotionalUsd: trendNotional(100), takerRate: TAKER });

test("a trade risks 0.5–1 % of the budget; a ceiling is 5–30 % of it; the regime opens one side or none", () => {
  for (const ok of [0.005, 0.0075, 0.01]) assert.equal(riskProblem(ok), null);
  for (const no of [0.001, 0.02, 0.1]) assert.equal(riskProblem(no), "RISK", `${no}: off the professional's band`);
  assert.equal(ceilingProblem(0.15), null);
  assert.equal(ceilingProblem(0.5), "CEILING");
  assert.deepEqual([sidesOf("up"), sidesOf("down"), sidesOf("range"), sidesOf(null)], ["long", "short", null, null]);
  assert.equal(gridArms("range"), true);
  assert.equal(gridArms("up") || gridArms("down") || gridArms(null), false);
});

test("in a downtrend the trend opens only shorts; in a range it opens nothing and counts what it held back", () => {
  const fall = hourly(Array.from({ length: 100 }, (_, i) => 100 * 0.993 ** i), 3);
  const bot = regimeTrendSimBot(trendParams(1), RULE, H, 10_000);
  const sides = [];
  const run = { onBar: (ctx) => bot.onBar(ctx), onFill: (f, ctx) => (f.reason === "ENTER" && sides.push(f.side), bot.onFill(f, ctx)) };
  backtest({ bars: fall, funding: [], bot: run, step: H });
  assert.ok(sides.length > 0, "it traded the fall");
  assert.ok(sides.every((s) => s === "sell"), `only shorts: ${sides.join(",")}`);
  assert.ok(bot.regimes().down > 0);
  assert.ok(bot.regimes().heldBack > 0, "the longs against the regime were held back");

  const wave = hourly(Array.from({ length: 100 }, (_, i) => 100 + 1.5 * Math.sin(i / 1.3)), 5);
  assert.equal(regimeOf(wave, H, RULE), "range");
  const idle = regimeTrendSimBot(trendParams(1), RULE, H, 10_000);
  const report = backtest({ bars: wave, funding: [], bot: idle, step: H, from: wave[60 * 24].t });
  const after = report.fills;
  assert.equal(after, 0, "nothing opened while the market went sideways");
  assert.ok(idle.regimes().range > 0 && idle.regimes().heldBack > 0);
});

test("each losing trade loses about its risk: the size is what loses 1 % of $100 at its stop, fees and slippage in", () => {
  const fall = hourly(Array.from({ length: 100 }, (_, i) => 100 * 0.993 ** i + 2 * Math.sin(i)), 11);
  const bot = regimeTrendSimBot(trendParams(1), RULE, H, 10_000);
  const closes = [];
  let open = null;
  const run = {
    onBar: (ctx) => bot.onBar(ctx),
    onFill: (f, ctx) => {
      if (f.reason === "ENTER") open = f;
      else if (open && ctx.position === 0) {
        const move = (f.price - open.price) * open.size * (open.side === "buy" ? 1 : -1);
        closes.push(move - open.fee - f.fee);
        open = null;
      }
      bot.onFill(f, ctx);
    },
  };
  backtest({ bars: fall, funding: [], bot: run, step: H });
  assert.ok(closes.length > 0);
  for (const net of closes) assert.ok(net > -1.5, `a loss of ${net.toFixed(2)}: within the risk and a gap`);
});

test("a DCA within its budget: only in an uptrend, never past the budget after the lot, the stop line up with its average", () => {
  assert.equal(dcaBuysWithin(100, 10, 30), 10);
  assert.equal(dcaBudgetProblem({ amountUsd: 10, buys: 10, dipSteps: 0 }, 100), null);
  assert.equal(dcaBudgetProblem({ amountUsd: 10, buys: 30, dipSteps: 0 }, 100), "OVER_BUDGET", "the old Steady Stack: $300 on a $100 budget");
  const rise = hourly(Array.from({ length: 80 }, (_, i) => 80_000 * 1.006 ** i), 7);
  const p = { coin: "BTC", szDecimals: 5, amountUsd: 10, everyHours: 24, buys: 10, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1, priceCap: 80_000 * 100, stopLine: 80_000 * 0.9 };
  const bot = regimeDcaSimBot(p, RULE, H, 0.1, 100);
  const buys = [];
  const run = { onBar: (ctx) => bot.onBar(ctx), onFill: (f, ctx) => (f.side === "buy" && buys.push(f), bot.onFill(f, ctx)) };
  const from = rise[55 * 24].t;
  backtest({ bars: rise, funding: [], bot: { onBar: (ctx) => (ctx.t < from ? undefined : run.onBar(ctx)), onFill: run.onFill }, step: H, from });
  const paid = buys.reduce((s, f) => s + f.price * f.size, 0);
  assert.ok(buys.length > 0 && buys.length <= 10, `${buys.length} buys`);
  assert.ok(paid <= 100 + 1e-9, `paid ${paid.toFixed(2)} on a $100 budget`);
  const average = paid / buys.reduce((s, f) => s + f.size, 0);
  assert.ok(bot.stopLine() >= average * 0.9 - 1, `its stop line ${bot.stopLine()} follows its average ${average.toFixed(0)} up`);
  assert.ok(bot.stopLine() > p.stopLine, "never down, and above where it started");

  // A fall from the start: no buy at all — the market never trended up.
  const fall = hourly(Array.from({ length: 80 }, (_, i) => 80_000 * 0.994 ** i), 7);
  const none = regimeDcaSimBot(p, RULE, H, 0.1, 100);
  const got = backtest({ bars: fall, funding: [], bot: { onBar: (ctx) => (ctx.t < fall[55 * 24].t ? undefined : none.onBar(ctx)), onFill: (f, ctx) => none.onFill(f, ctx) }, step: H, from: fall[55 * 24].t });
  assert.equal(got.fills, 0, "it waited the fall out");
  assert.ok(none.regimes().heldBack > 0);
});

test("after its stop line the DCA never starts again — whatever the market does next", () => {
  const path = [...Array.from({ length: 70 }, (_, i) => 80_000 * 1.006 ** i)];
  const top = path.at(-1);
  for (let i = 0; i < 6; i += 1) path.push(top * (1 - 0.04 * (i + 1)));
  for (let i = 0; i < 40; i += 1) path.push(path.at(-1) * 1.008);
  const bars = hourly(path, 9);
  const p = { coin: "BTC", szDecimals: 5, amountUsd: 10, everyHours: 24, buys: 10, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1, priceCap: 80_000 * 100, stopLine: 80_000 * 0.9 };
  const bot = regimeDcaSimBot(p, RULE, H, 0.1, 100);
  const fills = [];
  const from = bars[60 * 24].t;
  const report = backtest({ bars, funding: [], bot: { onBar: (ctx) => (ctx.t < from ? undefined : bot.onBar(ctx)), onFill: (f, ctx) => (fills.push(f), bot.onFill(f, ctx)) }, step: H, from });
  const stop = fills.findIndex((f) => f.side === "sell");
  assert.ok(stop > 0, "its stop line filled in the fall");
  assert.equal(fills.length, stop + 1, "nothing after it, through the rise that followed");
  assert.equal(report.endCoins, 0);
  assert.equal(bot.state().ended, "STOP_LINE");
  // The backtest keeps the bot's first word: here «DONE» after its last buy, when it said so — never the hour read.
  assert.ok(report.endedAt !== null && report.endedAt <= fills[stop].t, "the run's end has its own candle's time");
});

test("a fall before its first buy ends nothing: no stop line until it holds coins, and it buys once the market trends up", () => {
  // The league starts in a fall (day 55): more than 10 % down from the start before any uptrend, then a long rise.
  const path = Array.from({ length: 76 }, (_, i) => 80_000 * 0.994 ** i);
  for (let i = 0; i < 80; i += 1) path.push(path.at(-1) * 1.012);
  const bars = hourly(path, 11);
  const from = bars[55 * 24].t;
  const start = bars[55 * 24].o;
  assert.ok(Math.min(...bars.slice(55 * 24).map((b) => b.l)) < start * 0.9, "it fell more than 10 % under the start before it rose");
  // The league's own params: a line 10 % under the start's price — read only once it holds coins.
  const p = { coin: "BTC", szDecimals: 5, amountUsd: 10, everyHours: 24, buys: 10, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1, priceCap: start * 100, stopLine: start * 0.9 };
  const bot = regimeDcaSimBot(p, RULE, H, 0.1, 100);
  const fills = [];
  const report = backtest({ bars, funding: [], bot: { onBar: (ctx) => (ctx.t < from ? undefined : bot.onBar(ctx)), onFill: (f, ctx) => (fills.push(f), bot.onFill(f, ctx)) }, step: H, from });
  const buys = fills.filter((f) => f.side === "buy");
  assert.ok(buys.length > 0, "it bought once the market trended up");
  assert.ok(buys[0].t > bars[76 * 24].t, "only in the rise");
  assert.notEqual(bot.state().ended, "STOP_LINE", "the fall before it bought did not end it");
  assert.notEqual(report.ended, "STOP_LINE");
  const paid = buys.reduce((sum, f) => sum + f.price * f.size, 0);
  const average = paid / buys.reduce((sum, f) => sum + f.size, 0);
  assert.ok(Math.abs(bot.stopLine() - average * 0.9) <= average * 0.002 || bot.stopLine() > average * 0.9, `its line ${bot.stopLine()} is 10 % under what it paid on average (${average.toFixed(0)}), not under the start`);
});

test("a neutral grid: as wide each way, each side's worst case within three trades' risk, never under $10 an order", () => {
  const at = neutralGridRange(80_000, 0.025, { widthRanges: 2, slots: 4 }, 5);
  assert.deepEqual(at, { lower: 76_000, center: 80_000, upper: 84_000 });
  assert.equal(neutralGridRange(80_000, 0, { widthRanges: 2, slots: 4 }, 5), null);
  const lines = [76_000, 77_000, 78_000, 79_000, 80_000];
  const rates = { entryRate: DEFAULT_COSTS.hyperliquidMaker + DEFAULT_COSTS.rxnMaker, exitRate: TAKER };
  const usd = gridOrderUsd({ side: "long", lines, riskUsd: 6, ...rates });
  const worst = gridSideRisk({ side: "long", lines, sizeUsd: usd, ...rates });
  assert.ok(Math.abs(worst - 6) < 1e-6, `sized to its risk: ${worst}`);
  assert.equal(gridFits(worst, 200, 0.01), true, `${PRO.gridRiskTrades} × 1 % of $200`);
  assert.equal(gridFits(worst + 0.01, 200, 0.01), false);
  assert.equal(gridOrderUsd({ side: "long", lines, riskUsd: 0.5, ...rates }), null, "under $10 an order: it does not arm");
  const short = gridSideRisk({ side: "short", lines: [80_000, 81_000, 82_000, 83_000, 84_000], sizeUsd: 40, ...rates });
  assert.ok(short > 0);
});
