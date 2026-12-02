import { test } from "node:test";
import assert from "node:assert/strict";

import { backtest, DEFAULT_COSTS } from "./backtest.ts";
import { trendNotional, trendSimBot } from "./bots/trend.ts";
import { demoFeed, demoTable, leagueHour, leagueStart, replayAgent, resample, thin, warmupBars, withdrewItself, DEMO_LEAGUE } from "./demo-league.ts";

/**
 * The Demo league: a replay of RXN's agents by the plan's own bots on Hyperliquid's candles — the same code the
 * test on history runs, losses said as plainly as gains, the loss limit kept as a mandate keeps it.
 */

const H = 3_600_000;
const DAY = 24 * H;
const NOW = Date.UTC(2026, 10, 11, 12);
/** A start 30 days back, as the old league had: the league's own start (13 Nov 2026) is after `NOW`. */
const START = NOW - 30 * DAY;

/** Hourly candles from a price path: each candle opens at the last close. */
function barsOf(prices, end = NOW) {
  const start = Math.floor(end / H) * H - prices.length * H;
  return prices.map((c, i) => {
    const o = i ? prices[i - 1] : c;
    return { t: start + i * H, o, h: Math.max(o, c) * 1.001, l: Math.min(o, c) * 0.999, c };
  });
}

/** A rise, a fall, a rise: trends both ways, then chop. */
function path(n, seed = 1) {
  const out = [];
  let p = 100;
  let s = seed;
  for (let i = 0; i < n; i += 1) {
    s = (s * 16807) % 2147483647;
    const noise = (s / 2147483647 - 0.5) * 0.004;
    const drift = i < n / 3 ? 0.002 : i < (2 * n) / 3 ? -0.0025 : 0.0003 * Math.sin(i / 3);
    p *= 1 + drift + noise;
    out.push(Number(p.toFixed(4)));
  }
  return out;
}

const STACK = { id: "stack", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 100, bot: { kind: "dca", frame: "1h", amountUsd: 10, everyHours: 24, buys: 30, capShare: 0.1, stopShare: 0.15 } };
const SCOUT = { id: "scout", markets: [{ coin: "BTC", szDecimals: 4 }], budgetUsd: 50, bot: { kind: "trend", frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, riskShare: 0.1, leverage: 3 } };

test("resample: hourly candles into four-hour ones on the UTC boundary — open of the first, close of the last, the range of all", () => {
  const bars = barsOf([10, 11, 9, 12, 13, 12, 14, 15], Date.UTC(2026, 10, 11, 8));
  const four = resample(bars, 4 * H);
  assert.equal(four.length, 2);
  assert.equal(four[0].t, Date.UTC(2026, 10, 11, 0));
  assert.equal(four[0].o, bars[0].o);
  assert.equal(four[0].c, 12);
  assert.equal(four[0].h, Math.max(...bars.slice(0, 4).map((b) => b.h)));
  assert.equal(four[0].l, Math.min(...bars.slice(0, 4).map((b) => b.l)));
  assert.deepEqual(thin([1, 2, 3, 4, 5, 6, 7], 3), [1, 4, 7]);
});

test("the replay is the test on history of the plan's own Trend: the same net, the same fees, from the same start", () => {
  const bars = barsOf(path(30 * 24 + 60));
  const replay = replayAgent(SCOUT, { BTC: { bars, funding: [] } }, NOW, START);
  const from = replay.from;
  const p = { coin: "BTC", szDecimals: 4, frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, trail: true, sides: "both", riskPerTradeUsd: 5, leverage: 3, maxNotionalUsd: trendNotional(50), takerRate: DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker };
  const inner = trendSimBot(p, DEMO_LEAGUE.accountUsd);
  const idle = { onBar: (ctx) => (ctx.t < from ? undefined : inner.onBar(ctx)), onFill: (f, ctx) => inner.onFill(f, ctx) };
  const report = backtest({ bars: bars.filter((b) => b.t >= from - 48 * H), funding: [], bot: idle, step: H, from });
  assert.ok(replay.orders > 4, `it traded: ${replay.orders} orders`);
  assert.ok(Math.abs(replay.netUsd - report.net) < 1e-9, `${replay.netUsd} vs ${report.net}`);
  assert.ok(Math.abs(replay.feesUsd - report.fees.total) < 1e-9);
  assert.equal(replay.curve.at(-1)[1], replay.netUsd, "the curve ends at the result");
  assert.equal(replay.curve[0][0], from);
  assert.equal(replay.returnBps, Math.round((replay.netUsd / 50) * 10_000), "result on the budget, never a rate a year");
  assert.ok(replay.drawdownUsd >= 0);
});

test("losses stand as plainly as gains: every closed trade has its result after both fees, the losing ones below zero", () => {
  const replay = replayAgent(SCOUT, { BTC: { bars: barsOf(path(30 * 24 + 60, 7)), funding: [] } }, NOW, START);
  const closes = replay.recent.filter((o) => o.pnlUsd !== null);
  assert.ok(closes.length > 0);
  assert.ok(closes.some((o) => o.pnlUsd < 0), "a losing trade is in the feed");
  assert.equal(replay.wins + replay.losses, replay.orders - replay.recent.filter((o) => o.pnlUsd === null).length - (replay.orders - replay.recent.length));
  for (let i = 1; i < replay.recent.length; i += 1) assert.ok(replay.recent[i - 1].at >= replay.recent[i].at, "newest first");
  assert.equal(replay.lastOrderAt, replay.recent[0].at);
});

test("the loss limit: the first close at or under minus the budget ends the replay there, nothing after it", () => {
  // A tiny budget a straight fall goes through.
  const fall = Array.from({ length: 30 * 24 + 60 }, (_, i) => (i < 60 ? 100 + i * 0.3 : 118 - (i - 60) * 0.05 + 3 * Math.sin(i / 2)));
  const replay = replayAgent({ ...SCOUT, budgetUsd: 10 }, { BTC: { bars: barsOf(fall), funding: [] } }, NOW, START);
  if (replay.ended === "LOSS_LIMIT") {
    assert.ok(replay.netUsd <= -10);
    assert.ok(replay.curve.slice(0, -1).every(([, v]) => v > -10), "it stops at the first close past the limit");
    assert.ok(replay.recent.every((o) => o.at < replay.through));
    assert.deepEqual(replay.open, []);
  } else assert.ok(replay.curve.every(([, v]) => v > -10), "never past the limit without stopping");
});

test("the DCA agent: one buy a day at 1×, nothing before its start, its curve from zero", () => {
  const stack = { id: "stack", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 100, bot: { kind: "dca", frame: "1h", amountUsd: 10, everyHours: 24, buys: 30, capShare: 0.1, stopShare: 0.15 } };
  const flat = Array.from({ length: 30 * 24 + 10 }, (_, i) => 100 + 2 * Math.sin(i / 5));
  const replay = replayAgent(stack, { BTC: { bars: barsOf(flat), funding: [] } }, NOW, START);
  assert.ok(replay.orders >= 25 && replay.orders <= 31, `${replay.orders}`);
  // A market that runs away above the cap: the buys above it are skipped, never chased.
  const away = replayAgent(stack, { BTC: { bars: barsOf(path(30 * 24 + 10, 3)), funding: [] } }, NOW, START);
  assert.ok(away.orders < replay.orders);
  assert.ok(replay.recent.every((o) => o.at >= replay.from));
  assert.ok(replay.recent.filter((o) => o.action === "open").length <= 1);
  assert.equal(replay.curve[0][1], 0);
});

test("the table ranks by the result for the risk taken, losses with the rest; the feed mixes every agent's orders, newest first", () => {
  const a = replayAgent(SCOUT, { BTC: { bars: barsOf(path(30 * 24 + 60, 1)), funding: [] } }, NOW, START);
  const b = replayAgent({ ...SCOUT, id: "other" }, { BTC: { bars: barsOf(path(30 * 24 + 60, 9)), funding: [] } }, NOW, START);
  const table = demoTable([a, null, b]);
  assert.equal(table.length, 2);
  assert.ok((table[0].score ?? -Infinity) >= (table[1].score ?? -Infinity), "by the result for the risk taken");
  const feed = demoFeed(table, 8);
  assert.ok(feed.length <= 8);
  for (let i = 1; i < feed.length; i += 1) assert.ok(feed[i - 1].at >= feed[i].at);
  assert.equal(replayAgent(SCOUT, {}, NOW, START), null, "no candles, no replay");
});

test("what it holds is counted from the average price of all it bought, never from its first order", () => {
  // A DCA on a market that wanders without reaching its cap or its stop line: thirty buys at thirty prices, all held.
  const flat = Array.from({ length: 30 * 24 + 10 }, (_, i) => 100 + 2 * Math.sin(i / 5) - i * 0.004);
  const replay = replayAgent(STACK, { BTC: { bars: barsOf(flat), funding: [] } }, NOW, START);
  assert.equal(replay.open.length, 1, "it still holds");
  const buys = replay.recent.filter((o) => o.action === "open" || o.action === "add");
  assert.equal(buys.length, replay.orders, "every order of it is a buy");
  const coins = buys.reduce((s, o) => s + o.notionalUsd / o.price, 0);
  const average = buys.reduce((s, o) => s + o.notionalUsd, 0) / coins;
  const [held] = replay.open;
  assert.ok(Math.abs(held.size - coins) < 1e-9, `${held.size} coins held, ${coins} bought`);
  assert.ok(Math.abs(held.entry - average) < 1e-9, `entry ${held.entry} — the average ${average}, not the first buy's ${buys.at(-1).price}`);
  assert.ok(Math.abs(held.pnlUsd - (held.price - average) * coins) < 1e-9, "its result now: the price's move on all it holds");
});

test("the league's start never moves: the first whole day after its rules were restarted, whatever the hour", () => {
  assert.equal(DEMO_LEAGUE.start, Date.UTC(2026, 10, 13), "13 Nov 2026, 00:00 UTC");
  assert.ok(DEMO_LEAGUE.before < DEMO_LEAGUE.start, "after the old league's start, which the rules were chosen before");
  for (let now = DEMO_LEAGUE.start - 2 * DAY; now < DEMO_LEAGUE.start + 400 * DAY; now += 7 * H) assert.equal(leagueStart(now), DEMO_LEAGUE.start);
  assert.equal(DEMO_LEAGUE.start % (4 * H), 0, "on a four-hour candle's open");
  assert.equal(leagueHour(NOW + 59 * 60_000), NOW);
});

test("within the hour every visitor sees the same board; an hour later the past it showed stands — only new candles add", () => {
  // History as a read gives it later in the day: candles past «now» too, and the one still open.
  const bars = barsOf(path(30 * 24 + 60 + 6, 5), NOW + 6 * H);
  const early = replayAgent(SCOUT, { BTC: { bars, funding: [] } }, NOW + 5 * 60_000, START);
  const late = replayAgent(SCOUT, { BTC: { bars, funding: [] } }, NOW + 55 * 60_000, START);
  assert.deepEqual(late, early, "the same hour, the same board");
  assert.equal(early.through, NOW, "to the last hour that closed — never a candle still open");
  const later = replayAgent(SCOUT, { BTC: { bars, funding: [] } }, NOW + 5 * H + 5 * 60_000, START);
  assert.equal(later.from, early.from, "the start stays put");
  assert.ok(early.orders > 4, `it traded: ${early.orders}`);
  const past = later.recent.filter((o) => o.at < early.through);
  assert.deepEqual(past, early.recent.slice(0, past.length), "every order it showed is still there, at the same time and price");
  // A DCA that bought its last: «Last traded» is that buy, read now or hours later — never «a day ago» forever.
  const flat = barsOf(Array.from({ length: 30 * 24 + 20 }, (_, i) => 100 + 2 * Math.sin(i / 5)), NOW + 6 * H);
  const a = replayAgent(STACK, { BTC: { bars: flat, funding: [] } }, NOW, START);
  const b = replayAgent(STACK, { BTC: { bars: flat, funding: [] } }, NOW + 5 * H, START);
  assert.equal(b.lastOrderAt, a.lastOrderAt);
  assert.equal(a.lastOrderAt, START + 29 * DAY, "its 30th buy, a day apart from its start");
});

/* ------------------------------------------------------------- */

const RULE = { adx: 20, days: 50 };
/** A fall the regime calls a downtrend, after 60 days of warm-up: hourly candles with an hourly zig-zag. */
function fallOf(days, seed = 3, end = NOW) {
  const prices = [];
  let s = seed;
  for (let d = 0; d < days; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      s = (s * 16807) % 2147483647;
      prices.push(100 * 0.994 ** (d + h / 24) * (1 + (s / 2147483647 - 0.5) * 0.012));
    }
  }
  return barsOf(prices, end);
}

test("a professional's agent beside just holding: its result, the market's over the same span, its fall and its score", () => {
  const pro = { id: "pro", markets: [{ coin: "BTC", szDecimals: 4 }], budgetUsd: 100, ceilingShare: 0.15, bot: { kind: "proTrend", frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, riskShare: 0.01, leverage: 3, regime: RULE } };
  const bars = fallOf(90);
  const replay = replayAgent(pro, { BTC: { bars, funding: [] } }, NOW, START);
  const first = bars.find((b) => b.t >= replay.from);
  const last = bars.filter((b) => b.t + H <= NOW).at(-1);
  const market = last.c / first.o - 1;
  assert.ok(Math.abs(replay.hold.returnBps - Math.round(((1 + market) * (1 - (DEFAULT_COSTS.hyperliquidTaker + DEFAULT_COSTS.rxnTaker)) - 1) * 10_000)) <= 1, `holding ${replay.hold.returnBps} bps for a market of ${(market * 100).toFixed(1)} %`);
  assert.equal(replay.holdCurve.length, replay.curve.length, "holding marked at each of the agent's points");
  assert.ok(replay.trades > 0, "it traded the fall");
  assert.ok(replay.returnBps > replay.hold.returnBps, `the regime's way only: ${replay.returnBps} bps against holding's ${replay.hold.returnBps}`);
  assert.equal(replay.days, 30);
  assert.ok(replay.score !== null, "a month of record has a score");
  assert.equal(replay.trades, replay.wins + replay.losses, "every close is a won or a lost trade");
});

test("the drawdown ceiling: the first close that far under the high ends the replay there, and the agent withdraws itself", () => {
  // The old league's Breakout Scout — a tenth at risk — on the zig-zag, with a ceiling it cannot keep.
  const scout = { ...SCOUT, budgetUsd: 50, ceilingShare: 0.1 };
  const replay = replayAgent(scout, { BTC: { bars: barsOf(path(30 * 24 + 60, 7)), funding: [] } }, NOW, START);
  assert.equal(replay.ended, "CEILING");
  assert.ok(withdrewItself(replay));
  const before = replay.curve.slice(0, -1);
  let peak = 0;
  for (const [, v] of before) {
    peak = Math.max(peak, v);
    assert.ok(peak - v < 5, "no close before it fell its ceiling");
  }
  assert.equal(replay.endedAt, replay.through);
  assert.ok(replay.recent.every((o) => o.at < replay.through), "nothing after it");
  assert.deepEqual(replay.open, []);
  const free = replayAgent({ ...SCOUT, id: "free", budgetUsd: 50 }, { BTC: { bars: barsOf(path(30 * 24 + 60, 7)), funding: [] } }, NOW, START);
  const table = demoTable([replay, free]);
  assert.equal(table.at(-1).agent, scout.id, "an agent that withdrew itself stands below those still trading");
});

test("before its start a replay is an empty record, never a result: no trade, no hold, the start said", () => {
  const replay = replayAgent(SCOUT, { BTC: { bars: barsOf(path(60)), funding: [] } }, NOW, NOW + DAY);
  assert.equal(replay.netUsd, 0);
  assert.equal(replay.through, replay.from);
  assert.equal(replay.days, 0);
  assert.equal(replay.hold, null);
  assert.equal(replay.score, null);
  assert.equal(replay.orders, 0);
});

test("a history that no longer reaches back to the warm-up is no replay — never the past counted again from a later start", () => {
  // Hyperliquid gives a market's last 5 000 candles only: once the warm-up's first candle is older, the replay is unavailable.
  const bars = barsOf(path(30 * 24 + 60));
  const full = replayAgent(SCOUT, { BTC: { bars, funding: [] } }, NOW, START);
  const need = full.from - warmupBars(SCOUT.bot) * H;
  assert.ok(bars[0].t <= need, "the whole warm-up: a replay");
  const short = bars.filter((b) => b.t > need);
  assert.equal(replayAgent(SCOUT, { BTC: { bars: short, funding: [] } }, NOW, START), null, "one candle short of the warm-up: unavailable");
  // One market of several short: none for the agent, never a replay on the others alone.
  const two = { ...SCOUT, markets: [{ coin: "BTC", szDecimals: 4 }, { coin: "ETH", szDecimals: 4 }] };
  assert.ok(replayAgent(two, { BTC: { bars, funding: [] }, ETH: { bars, funding: [] } }, NOW, START));
  assert.equal(replayAgent(two, { BTC: { bars, funding: [] }, ETH: { bars: short, funding: [] } }, NOW, START), null);
  // A market with no candles at all is unavailable too — never left out, the agent replayed on the others alone.
  assert.equal(replayAgent(two, { BTC: { bars, funding: [] }, ETH: { bars: [], funding: [] } }, NOW, START), null, "one market read empty");
  assert.equal(replayAgent(two, { BTC: { bars, funding: [] } }, NOW, START), null, "one market not read");
  // A professional's agent reads the regime's whole days before its start too: ~53 days of hourly candles.
  const pro = { id: "pro", markets: [{ coin: "BTC", szDecimals: 4 }], budgetUsd: 100, ceilingShare: 0.15, bot: { kind: "proTrend", frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, riskShare: 0.01, leverage: 3, regime: RULE } };
  const ninety = fallOf(90);
  assert.ok(replayAgent(pro, { BTC: { bars: ninety, funding: [] } }, NOW, START));
  assert.equal(replayAgent(pro, { BTC: { bars: ninety.filter((b) => b.t >= START - 40 * DAY), funding: [] } }, NOW, START), null, "40 days before its start are not its warm-up");
});
