/**
 * RXN's two trend agents on fixed candles, every action they take recorded: Trend Rider (four-hour candles, a cross of
 * the averages of 20 and 60 closes, its stop 3 ATRs away, 1 % of $100 at risk a trade) and Breakout Scout (hourly
 * candles, a breakout of 20, its stop 2 ATRs away, 0.5 % of $50) — each with the regime of 20 ADX over the mean of 50
 * daily closes, on two markets, as the Demo league builds them (`demo-league.ts`, `botOf`).
 *
 * The candles are the agent tests' own paths (`agent-pro.test.mjs`, `hourly`): a fall, a rise, a range, a turn, a slow
 * drift whose daily ADX crosses 20 back and forth, and a crash, each with an hourly zig-zag, on BTC's lot and price and on
 * ETH's. Deterministic: no clock, no network.
 *
 * `trend-rider-actions.json` holds what the agents did on them with the engine as it stood before the trend reading
 * moved into `trend.ts`: `trend.test.mjs` replays them and asks for the same actions, to the size and the price.
 *
 *   node fixtures/trend-rider.mjs           — the counts, nothing written
 *   node fixtures/trend-rider.mjs --write   — records the file again (only when the agents are meant to change)
 */

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { backtest, DEFAULT_COSTS, FRAME_MS } from "../backtest.ts";
import { regimeTrendSimBot } from "../agent-pro.ts";
import { trendNotional } from "../bots/trend.ts";
import { resample } from "../demo-league.ts";

const H = 3_600_000;
const DAY = 24 * H;
const T0 = Date.UTC(2026, 0, 1);
const TAKER = DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker;
/** The regime both agents trade with. */
export const RULE = { adx: 20, days: 50 };

/** Hourly candles along a daily path, with an hourly zig-zag so breakouts happen both ways inside a day. */
export function hourly(daily, seed = 1, t0 = T0) {
  const out = [];
  let s = seed;
  daily.forEach((close, d) => {
    const open = d ? daily[d - 1] : close;
    for (let h = 0; h < 24; h += 1) {
      s = (s * 16807) % 2147483647;
      const noise = (s / 2147483647 - 0.5) * 0.01;
      const o = (open + ((close - open) * h) / 24) * (1 + noise);
      const c = (open + ((close - open) * (h + 1)) / 24) * (1 - noise);
      out.push({ t: t0 + d * DAY + h * H, o, h: Math.max(o, c) * 1.002, l: Math.min(o, c) * 0.998, c });
    }
  });
  return out;
}

const days = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/** Daily paths, as a share of the first price: 150 days each — past the regime's 51 days and the cross's 62 candles. */
export const PATHS = {
  fall: days(150, (i) => 0.995 ** i * (1 + 0.03 * Math.sin(i / 3))),
  rise: days(150, (i) => 1.004 ** i * (1 + 0.03 * Math.sin(i / 4))),
  range: days(150, (i) => 1 + 0.04 * Math.sin(i / 2.2)),
  turn: days(150, (i) => (i < 75 ? 1.006 ** i : 1.006 ** 75 * 0.993 ** (i - 75)) * (1 + 0.04 * Math.sin(i / 3))),
  drift: days(150, (i) => 0.998 ** i * (1 + 0.035 * Math.sin(i / 2))),
  crash: days(150, (i) => (i < 60 ? 1.003 ** i : i < 70 ? 1.003 ** 60 * 0.97 ** (i - 60) : 1.003 ** 60 * 0.97 ** 10 * 1.004 ** (i - 70)) * (1 + 0.035 * Math.sin(i / 3))),
};

export const MARKETS = [
  { coin: "BTC", szDecimals: 5, price: 80_000, seed: 7 },
  { coin: "ETH", szDecimals: 4, price: 3_000, seed: 11 },
];

/** The two trend agents as the league builds them: each trade's risk the budget's share, the notional split over two markets. */
export const AGENTS = {
  "trend-rider": { frame: "4h", mode: "cross", lookback: 60, atrStop: 3, budgetUsd: 100, riskShare: 0.01 },
  "breakout-scout": { frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, budgetUsd: 50, riskShare: 0.005 },
};

export function paramsOf(agent, market) {
  const a = AGENTS[agent];
  return {
    coin: market.coin,
    szDecimals: market.szDecimals,
    frame: a.frame,
    mode: a.mode,
    lookback: a.lookback,
    atrStop: a.atrStop,
    trail: true,
    sides: "both",
    riskPerTradeUsd: a.budgetUsd * a.riskShare,
    leverage: 3,
    maxNotionalUsd: trendNotional(a.budgetUsd) / MARKETS.length,
    takerRate: TAKER,
  };
}

/** A context whose orders are written down as the bot gives them. */
function recording(ctx, log) {
  return new Proxy(ctx, {
    get(target, key) {
      if (key === "market") return (side, size, reason) => (log.push([ctx.t, "market", side, size, reason]), target.market(side, size, reason));
      if (key === "place") return (o) => (log.push([ctx.t, "place", o.id, o.side, o.kind, o.price, o.size, o.reduceOnly]), target.place(o));
      if (key === "cancel") return (id) => (log.push([ctx.t, "cancel", id]), target.cancel(id));
      if (key === "end") return (why) => (log.push([ctx.t, "end", why]), target.end(why));
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** Every order the bot gives on these candles, and every fill it gets, in order. */
export function actionsOf(bot, bars, step) {
  const log = [];
  backtest({
    bars,
    funding: [],
    step,
    bot: {
      onBar: (ctx) => bot.onBar(recording(ctx, log)),
      onFill: (fill, ctx) => {
        log.push([fill.t, "fill", fill.side, fill.price, fill.size, fill.reason]);
        bot.onFill(fill, recording(ctx, log));
      },
    },
  });
  return log;
}

/** One agent on one market and one path: its candles of its frame, and what it did on them. */
export function runOf(agent, market, path, makeBot = regimeTrendSimBot) {
  const hours = hourly(PATHS[path].map((share) => share * market.price), market.seed);
  const frame = AGENTS[agent].frame;
  const bars = frame === "1h" ? hours : resample(hours, FRAME_MS[frame]);
  const bot = makeBot(paramsOf(agent, market), RULE, FRAME_MS[frame], 10_000 / MARKETS.length);
  return { actions: actionsOf(bot, bars, FRAME_MS[frame]), regimes: bot.regimes() };
}

/** Every run: agent × market × path. */
export function allRuns(makeBot) {
  const out = {};
  for (const agent of Object.keys(AGENTS)) for (const market of MARKETS) for (const path of Object.keys(PATHS)) out[`${agent}|${market.coin}|${path}`] = runOf(agent, market, path, makeBot);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const runs = allRuns();
  for (const [key, run] of Object.entries(runs)) {
    const enters = run.actions.filter((a) => a[1] === "market" && a[4] === "ENTER").length;
    console.log(`${key}: ${run.actions.length} actions, ${enters} entries, regimes ${JSON.stringify(run.regimes)}`);
  }
  if (process.argv.includes("--write")) {
    const file = new URL("./trend-rider-actions.json", import.meta.url);
    writeFileSync(file, `${JSON.stringify({ rule: RULE, agents: AGENTS, runs }, null, 0)}\n`);
    console.log(`trend-rider-actions.json: ${Object.keys(runs).length} runs.`);
  }
}
