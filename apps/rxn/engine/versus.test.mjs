import { test } from "node:test";
import assert from "node:assert/strict";

import { holdOf } from "./agent-score.ts";
import { replayAgent, resample } from "./demo-league.ts";
import { replayOf, replayTradesOf } from "./replay.ts";
import {
  agentFills,
  agentWeek,
  beatsBots,
  bestAndWorst,
  cutOf,
  heldOf,
  lotOf,
  nameOf,
  replayFillsOf,
  versusAgentOf,
  versusBook,
  versusCarry,
  versusLive,
  versusOrder,
  versusScore,
  versusTable,
  versusTrades,
  versusWaitOf,
  weekAt,
  weekBefore,
  weekDay,
  weekHold,
  weekHour,
  weekOf,
  VERSUS,
  VERSUS_CEILING_USD,
  VERSUS_LOSS_USD,
  VERSUS_MARKETS,
} from "./versus.ts";

/**
 * Versus: one week, one mandate for people and agents alike — the week's bounds, the order's gate, a person's
 * record from paper fills at live prices, the agents on the same rules, the score, the table and the week's best and
 * worst trade.
 */

const H = 3_600_000;
const DAY = 24 * H;
/** Monday 16 Nov 2026, 00:00 UTC. */
const MON = Date.UTC(2026, 10, 16);
const WEEK = weekOf(MON);
const SLIP = VERSUS.slippageBps / 10_000;

/** Hourly candles of one price path from `start`, each opening at the last close. */
function bars(prices, start = MON) {
  return prices.map((c, i) => {
    const o = i ? prices[i - 1] : c;
    return { t: start + i * H, o, h: Math.max(o, c) * 1.001, l: Math.min(o, c) * 0.999, c };
  });
}

const flat = (price, hours, start = MON) => bars(Array.from({ length: hours }, () => price), start);
const fill = (at, coin, side, size, price) => ({ at, coin, side, size, price, fee: price * size * VERSUS.takerRate });

test("a week runs from Monday 00:00 UTC to the next Monday, its last moment Sunday 23:59", () => {
  assert.deepEqual(weekOf(Date.UTC(2026, 10, 18, 15, 7)), { key: "2026-11-16", from: MON, to: MON + 7 * DAY });
  assert.equal(weekOf(MON).key, "2026-11-16", "Monday 00:00 is the week's own first moment");
  assert.equal(weekOf(MON + 7 * DAY - 1).key, "2026-11-16", "Sunday 23:59:59.999 is still in it");
  assert.equal(weekOf(MON + 7 * DAY).key, "2026-11-23", "Monday 00:00 is the next week's");
  assert.equal(weekOf(MON - 1).key, "2026-11-09");
  assert.equal(weekBefore(WEEK).key, "2026-11-09");
  assert.deepEqual(weekAt("2026-11-16"), WEEK);
  for (const bad of ["2026-11-17", "2026-02-30", "16-11-2026", "", "2026-11-16T00:00"]) assert.equal(weekAt(bad), null, bad);
  assert.equal(weekDay(WEEK, MON), 1);
  assert.equal(weekDay(WEEK, MON + 6 * DAY + 23 * H), 7);
  assert.equal(weekHour(WEEK, MON + 30 * H + 59 * 60_000), MON + 30 * H, "the last hour that closed");
  assert.equal(weekHour(WEEK, MON + 9 * DAY), MON + 7 * DAY, "never past the week's end");
});

test("an order fills at the live mid, the slippage against it, with the taker fees an agent's replay pays", () => {
  const now = MON + 5 * H + 123;
  const r = versusOrder({ ask: { coin: "BTC", side: "buy", usd: 500 }, fills: [], mids: { BTC: 100_000 }, now, week: WEEK, joinedAt: MON, ended: null });
  assert.ok(r.ok);
  assert.equal(r.fill.at, now, "at the moment it reached the server — never a moment the browser names");
  assert.equal(r.fill.size, 0.005, "the market's lot: five decimals for BTC");
  assert.equal(r.fill.price, Number((100_000 * (1 + SLIP)).toPrecision(8)));
  assert.ok(Math.abs(r.fill.fee - r.fill.price * r.fill.size * VERSUS.takerRate) < 1e-9);
  const sell = versusOrder({ ask: { coin: "ETH", side: "sell", usd: 100 }, fills: [], mids: { ETH: 3_000 }, now, week: WEEK, joinedAt: MON, ended: null });
  assert.ok(sell.ok && sell.fill.price < 3_000 && sell.fill.size === 0.0333);
  assert.equal(lotOf(1.239, 2), 1.23);
});

test("the mandate's gate: the week, the markets, $10 the least, 3× the most held, the ceilings, the pace", () => {
  const now = MON + 10 * H;
  const base = { fills: [], mids: { BTC: 100_000, ETH: 3_000, SOL: 150 }, now, week: WEEK, joinedAt: MON, ended: null };
  const why = (over) => {
    const r = versusOrder({ ...base, ...over });
    return r.ok ? "ok" : r.why;
  };
  assert.equal(why({ ask: { coin: "BTC", side: "buy", usd: 100 }, joinedAt: now + 1 }), "week", "before it joined");
  assert.equal(why({ ask: { coin: "BTC", side: "buy", usd: 100 }, now: WEEK.to }), "week", "the week is over");
  assert.equal(why({ ask: { coin: "DOGE", side: "buy", usd: 100 } }), "market");
  assert.equal(why({ ask: { coin: "BTC", side: "buy", usd: 100 }, mids: {} }), "price");
  assert.equal(why({ ask: { coin: "BTC", side: "buy", usd: 9 } }), "small");
  assert.equal(why({ ask: { coin: "SOL", side: "buy", usd: 100 }, ended: "CEILING" }), "stopped");
  assert.equal(why({ ask: { coin: "BTC", close: true } }), "flat");
  assert.equal(why({ ask: { coin: "BTC", side: "buy", usd: 3_000 } }), "ok", "3× the budget at once");
  assert.equal(why({ ask: { coin: "BTC", side: "buy", usd: 3_100 } }), "lever");
  const held = [fill(MON + H, "BTC", "buy", 0.02, 100_000), fill(MON + H, "ETH", "sell", 0.3, 3_000)];
  assert.equal(why({ ask: { coin: "SOL", side: "buy", usd: 200 }, fills: held }), "lever", "$2,000 + $900 held: $200 more is over 3×");
  assert.equal(why({ ask: { coin: "BTC", side: "sell", usd: 1_500 }, fills: held }), "ok", "lowering what is held is never refused for its size");
  const close = versusOrder({ ...base, ask: { coin: "ETH", close: true }, fills: held });
  assert.ok(close.ok && close.fill.side === "buy" && close.fill.size === 0.3, "a close takes the whole position");
  const busy = Array.from({ length: VERSUS.perHour }, (_, i) => fill(now - 30 * 60_000 + i, "SOL", i % 2 ? "sell" : "buy", 1, 150));
  assert.equal(why({ ask: { coin: "SOL", side: "buy", usd: 100 }, fills: busy }), "busy");
  const losing = [fill(MON + H, "BTC", "buy", 0.02, 100_000)];
  assert.equal(why({ ask: { coin: "BTC", side: "buy", usd: 100 }, fills: losing, mids: { BTC: 94_900 } }), "loss", "at its loss limit at these prices it may not add");
  assert.equal(why({ ask: { coin: "BTC", close: true }, fills: losing, mids: { BTC: 94_900 } }), "ok", "but it may close");
});

test("a week a ceiling stopped and the loss limit at live prices are two refusals: the first takes no order, the second only lowers", () => {
  const now = MON + 10 * H;
  const base = { fills: [fill(MON + H, "BTC", "buy", 0.02, 100_000)], now, week: WEEK, joinedAt: MON };
  const why = (over) => {
    const r = versusOrder({ ...base, ...over });
    return r.ok ? "ok" : r.why;
  };
  // The table counted it closed at a ceiling: nothing more this week, not even a close — there is nothing left to close.
  for (const ended of ["CEILING", "LOSS_LIMIT"]) {
    assert.equal(why({ ask: { coin: "BTC", close: true }, mids: { BTC: 100_000 }, ended }), "stopped", ended);
    assert.equal(why({ ask: { coin: "BTC", side: "sell", usd: 100 }, mids: { BTC: 100_000 }, ended }), "stopped", ended);
  }
  // At the loss limit at live prices, before any close has said so: what adds is refused, what lowers goes through.
  const at = { mids: { BTC: 94_900, ETH: 3_000 }, ended: null };
  assert.equal(why({ ...at, ask: { coin: "ETH", side: "buy", usd: 100 } }), "loss");
  assert.equal(why({ ...at, ask: { coin: "BTC", side: "sell", usd: 500 } }), "ok", "it lowers what is held");
  assert.equal(why({ ...at, ask: { coin: "BTC", close: true } }), "ok");
});

test("a person's record: hourly closes, funding on what is held, fees in it", () => {
  const btc = bars([100, 101, 102, 103, 102, 104, 105, 105]);
  const funding = { BTC: btc.map((b) => ({ t: b.t, rate: 0.0001 })) };
  const fills = [fill(MON + 30 * 60_000, "BTC", "buy", 2, 100), fill(MON + 5 * H + 10 * 60_000, "BTC", "sell", 2, 104)];
  const { run, trades } = versusBook({ fills, bars: { BTC: btc }, funding, from: MON + 10 * 60_000, hour: MON + 7 * H });
  assert.equal(run.curve[0][0], MON + 10 * 60_000, "it starts when the person joined");
  assert.deepEqual(run.curve.slice(1).map(([t]) => t), [1, 2, 3, 4, 5, 6, 7].map((h) => MON + h * H), "every hour's close after it");
  const fees = fills.reduce((s, f) => s + f.fee, 0);
  // Held from 00:30 to 05:10: the funding of 01:00 … 05:00, five hours, on 2 coins at the close of the hour ending then.
  const paid = -[100, 101, 102, 103, 102].reduce((s, c) => s + 2 * c * 0.0001, 0);
  assert.ok(Math.abs(run.netUsd - (8 - fees + paid)) < 1e-9, `${run.netUsd}`);
  assert.ok(Math.abs(run.curve[2][1] - (2 * (101 - 100) - fills[0].fee - 2 * (100 + 101) * 0.0001)) < 1e-9, "02:00: marked at the close of 01:00–02:00, less the fee and two hours' funding");
  assert.equal(run.trades, 1);
  assert.equal(run.wins, 1);
  assert.ok(Math.abs(trades[0].netUsd - run.netUsd) < 1e-9, "one trade: its net is the record's");
  assert.ok(Math.abs(trades[0].fundingUsd - paid) < 1e-9);
  assert.equal(run.ended, null);
  assert.equal(run.held, 0);
});

test("the loss limit and the drawdown ceiling end the week at that close, and nothing after counts", () => {
  // Long $2,500 of BTC: 4 % down is $100 — the loss limit.
  const down = bars([100, 99, 97.5, 95.9, 95, 120, 130]);
  const fills = [fill(MON + 1, "BTC", "buy", 25, 100), fill(MON + 5 * H + 1, "BTC", "sell", 25, 120)];
  const { run, trades } = versusBook({ fills, bars: { BTC: down }, funding: {}, from: MON, hour: MON + 7 * H });
  assert.equal(run.ended, "LOSS_LIMIT");
  assert.equal(run.endedAt, MON + 4 * H, "the first close at −$100 or under");
  assert.ok(run.netUsd <= -VERSUS_LOSS_USD);
  assert.equal(run.curve.at(-1)[0], run.endedAt, "its record stops there");
  assert.equal(run.orders, 1, "the sale after the stop is not counted");
  // What it held is counted closed at that close: a trade of the week, closed at the stop's close with no fee of its own.
  assert.equal(trades.length, 1, "the position the limit cut is a trade");
  assert.equal(run.trades, 1);
  assert.equal(run.losses, 1);
  assert.equal(trades[0].closedAt, run.endedAt);
  assert.equal(trades[0].exit, 95.9, "at the close of the hour that ended when the limit was met: 03:00–04:00");
  assert.ok(Math.abs(trades[0].netUsd - run.netUsd) < 1e-9, "its one trade's net is the record's");
  // Up $120 first, then a fall of $150 from that high: the ceiling, though the net is still above the loss limit.
  const swing = bars([100, 104, 104.8, 103, 100, 98.8, 98]);
  const up = versusBook({ fills: [fill(MON + 1, "BTC", "buy", 25, 100)], bars: { BTC: swing }, funding: {}, from: MON, hour: MON + 7 * H });
  assert.equal(up.run.ended, "CEILING");
  assert.ok(up.run.netUsd > -VERSUS_LOSS_USD);
  assert.equal(up.trades.length, 1, "the ceiling's cut is a trade too");
  assert.equal(up.trades[0].closedAt, up.run.endedAt);
  assert.deepEqual(cutOf([[0, 0], [1, 120], [2, -30]]), { at: 2, ended: "CEILING" });
  assert.equal(cutOf([[0, 0], [1, 120], [2, -29]]), null);
  assert.ok(VERSUS_CEILING_USD > VERSUS_LOSS_USD, "both bind: the loss from zero, the fall from a high");
});

test("a record carried to a later hour is the record counted then: one that ended stands, one that holds nothing only goes on", () => {
  // Many weeks of a few fills each, counted at one hour and carried to a later one, against counting them again there.
  const btc = bars(Array.from({ length: 7 * 24 }, (_, i) => 100 + 6 * Math.sin(i / 5) + i * 0.02));
  const eth = bars(Array.from({ length: 7 * 24 }, (_, i) => 50 - 3 * Math.cos(i / 7)));
  const market = { BTC: btc, ETH: eth };
  const funding = { BTC: btc.map((b) => ({ t: b.t, rate: 0.00002 })), ETH: eth.map((b) => ({ t: b.t, rate: -0.00001 })) };
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let carried = 0;
  let stood = 0;
  let counted = 0;
  for (let i = 0; i < 400; i += 1) {
    const from = MON + Math.floor(rnd() * 30) * H + (i % 3 ? 0 : 17 * 60_000);
    const fills = [];
    for (let k = Math.floor(rnd() * 5); k > 0; k -= 1) {
      const coin = rnd() < 0.5 ? "BTC" : "ETH";
      const at = from + Math.floor(rnd() * 90 * H);
      const close = market[coin].find((b) => b.t <= at && b.t + H > at)?.o ?? 100;
      const size = (100 + rnd() * 3_000) / close;
      fills.push(fill(at, coin, "buy", size, close), fill(at + Math.floor(rnd() * 20 * H), coin, "sell", rnd() < 0.8 ? size : size / 2, close));
    }
    const h1 = Math.floor((from + (20 + rnd() * 100) * H) / H) * H;
    const h2 = h1 + Math.ceil(rnd() * 40) * H;
    const book = versusBook({ fills, bars: market, funding, from, hour: h1 });
    const again = versusBook({ fills, bars: market, funding, from, hour: h2 });
    const carry = versusCarry(book, fills, h2);
    if (!carry) {
      counted += 1;
      continue;
    }
    if (book.run.ended) stood += 1;
    else carried += 1;
    assert.deepEqual(carry, again, `week ${i}`);
  }
  assert.ok(carried > 40 && stood > 5 && counted > 40, `${carried} carried, ${stood} stood, ${counted} counted again`);
  // What a carry may not do: a record that holds something, a fill at or after its last close, an earlier hour.
  const held = versusBook({ fills: [fill(MON + 1, "BTC", "buy", 1, 100)], bars: market, funding, from: MON, hour: MON + 10 * H });
  assert.equal(versusCarry(held, [fill(MON + 1, "BTC", "buy", 1, 100)], MON + 11 * H), null, "it holds BTC: its marks move");
  const flat = [fill(MON + 1, "BTC", "buy", 1, 100), fill(MON + 2 * H, "BTC", "sell", 1, 101)];
  const done = versusBook({ fills: flat, bars: market, funding, from: MON, hour: MON + 10 * H });
  assert.ok(versusCarry(done, flat, MON + 11 * H));
  assert.equal(versusCarry(done, [...flat, fill(MON + 10 * H + 5, "ETH", "buy", 1, 50)], MON + 11 * H), null, "a fill after its last close counts from the next");
  assert.equal(versusCarry(done, flat, MON + 9 * H), null);
  assert.equal(versusCarry(versusBook({ fills: [], bars: market, funding, from: MON + 30 * 60_000, hour: MON + 30 * 60_000 }), [], MON + 5 * H), null, "a record with no close of its own yet");
});

test("the score reads every curve on the same four-hour steps, losses below zero ranked by how they were lost", () => {
  const from = MON;
  const hourly = [[from, 0]];
  const every4 = [[from, 0]];
  for (let h = 1; h <= 48; h += 1) {
    const v = Math.sin(h / 5) * 10 + h * 0.5;
    hourly.push([from + h * H, v + (h % 4 ? 3 : 0)]);
    if (h % 4 === 0) every4.push([from + h * H, v]);
  }
  assert.equal(versusScore(hourly, from), versusScore(every4, from), "an agent marked every four hours and a person marked hourly meet on the same steps");
  assert.equal(versusScore(hourly.slice(0, 20), from), null, "under a day: no score");
  const line = (moves) => [[from, 0], ...moves.map((v, i) => [from + (i + 1) * 4 * H, moves.slice(0, i + 1).reduce((s, x) => s + x, 0)])];
  const smallLoss = versusScore(line([-1, 0.5, -1, 0.5, -1, 0.5]), from);
  const bigLoss = versusScore(line([-30, 25, -30, 25, -30, 25]), from);
  assert.ok(smallLoss > bigLoss, "of two losing records, the one that lost less with smaller losing steps stands higher");
  assert.ok(versusScore(line([2, 1, 2, -1, 2, 1]), from) > 0);
});

test("the same trade scores the same, joined Monday or Sunday: the steps before joining count as nothing", () => {
  const SUN = MON + 6 * DAY;
  const btc = bars(Array.from({ length: 7 * 24 }, (_, i) => (i < 6 * 24 + 2 ? 100 : 101)));
  const trade = [fill(SUN + 30 * 60_000, "BTC", "buy", 25, 100), fill(SUN + 20 * H + 1, "BTC", "sell", 25, 101)];
  const score = (from) => versusBook({ fills: trade, bars: { BTC: btc }, funding: {}, from, hour: MON + 7 * DAY }).run.score;
  const monday = score(MON);
  const sunday = score(SUN);
  assert.ok(monday !== null && sunday !== null, "a day of record each");
  assert.ok(Math.abs(sunday - monday) < 1e-12, `joined Sunday ${sunday}, joined Monday ${monday}`);
});

test("RXN's agents on the week's mandate: the same budget, ceilings and cap, their own rules", () => {
  const stack = { id: "steady-stack", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 100, ceilingShare: 0.2, bot: { kind: "proDca", frame: "1h", amountUsd: 10, everyHours: 24, buys: 10, stopShare: 0.1, regime: { adx: 20, days: 50 } } };
  const v = versusAgentOf(stack);
  assert.equal(v.budgetUsd, VERSUS.budgetUsd);
  assert.equal(v.bot.amountUsd, 100, "a buy scaled as the budget is: ten buys are still its whole budget");
  assert.equal(v.ceilingShare, VERSUS.ceilingShare);
  assert.equal(v.lossUsd, VERSUS_LOSS_USD);
  assert.equal(v.maxNotionalUsd, VERSUS.maxLeverage * VERSUS.budgetUsd);
  const trend = { id: "t", markets: [{ coin: "BTC", szDecimals: 5 }, { coin: "HYPE", szDecimals: 2 }], budgetUsd: 50, bot: { kind: "trend", frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, riskShare: 0.1, leverage: 3 } };
  const vt = versusAgentOf(trend);
  assert.deepEqual(vt.markets.map((m) => m.coin), ["BTC"], "only the week's markets");
  assert.equal(vt.bot, trend.bot, "its own rules, unchanged");
  assert.ok(VERSUS_MARKETS.every((m) => m.szDecimals >= 2));
});

test("an agent's week starts Monday 00:00, keeps every order, never goes past Sunday, and its loss limit is the week's", () => {
  // A long warm-up before the week, then a steady fall in it: a DCA that only buys stops at its loss limit or never buys.
  const warm = 60 * DAY;
  const prices = [];
  for (let i = 0; i < (warm + 9 * DAY) / H; i += 1) prices.push(Number((100 * (1 + i * 0.0004)).toFixed(4)));
  const btc = bars(prices, MON - warm);
  const trend = { id: "scout", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 50, bot: { kind: "trend", frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, riskShare: 0.1, leverage: 3 } };
  const history = { BTC: { bars: btc, funding: [] } };
  const week = agentWeek(trend, history, { BTC: btc }, WEEK, MON + 9 * DAY);
  assert.ok(week);
  assert.equal(week.run.from, MON);
  assert.ok(week.run.through <= WEEK.to, "never past the week's end");
  assert.equal(week.replay.budgetUsd, VERSUS.budgetUsd);
  assert.equal(week.replay.recent.length, week.replay.orders, "every order kept: the week's best and worst trade are among them");
  assert.equal(week.run.trades, week.trades.length);
  // The week's loss limit (10 %), not the agent's own budget: a replay that may lose all of it vs one that may lose $100.
  const crash = bars(prices.map((p, i) => (i * H >= warm ? Number((p * (1 - (i * H - warm) / (40 * DAY))).toFixed(4)) : p)), MON - warm);
  const hard = { id: "hard", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 1_000, bot: { kind: "dca", frame: "1h", amountUsd: 500, everyHours: 1, buys: 2, capShare: 10, stopShare: 0.9 } };
  const r = replayAgent({ ...hard, lossUsd: 100 }, { BTC: { bars: crash, funding: [] } }, MON + 7 * DAY, MON);
  assert.equal(r.ended, "LOSS_LIMIT");
  assert.ok(r.netUsd <= -100 && r.netUsd > -200, `${r.netUsd}`);
  const loose = replayAgent(hard, { BTC: { bars: crash, funding: [] } }, MON + 7 * DAY, MON);
  assert.notEqual(loose.ended, "LOSS_LIMIT", "without it, its budget is its loss limit, as in the league");
});

test("an agent's position its loss limit cut is a trade, closed at that close, as a person's is", () => {
  const warm = 60 * DAY;
  const prices = [];
  for (let i = 0; i < (warm + 9 * DAY) / H; i += 1) prices.push(Number((100 * (1 + i * 0.0004)).toFixed(4)));
  const crash = bars(prices.map((p, i) => (i * H >= warm ? Number((p * (1 - (i * H - warm) / (40 * DAY))).toFixed(4)) : p)), MON - warm);
  const hard = { id: "hard", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 1_000, bot: { kind: "dca", frame: "1h", amountUsd: 500, everyHours: 1, buys: 2, capShare: 10, stopShare: 0.9 } };
  const week = agentWeek(hard, { BTC: { bars: crash, funding: [] } }, { BTC: crash }, WEEK, MON + 7 * DAY);
  assert.ok(week);
  assert.equal(week.run.ended, "LOSS_LIMIT");
  assert.ok(week.replay.recent.every((o) => o.action === "open" || o.action === "add"), "a DCA that only bought: no fill of its own closed it");
  assert.equal(week.trades.length, 1, "what it held at the limit is a trade");
  assert.equal(week.run.trades, 1);
  assert.equal(week.run.losses, 1);
  const cut = week.trades[0];
  assert.equal(cut.closedAt, week.run.endedAt);
  assert.equal(cut.exit, crash.find((b) => b.t + H === week.run.endedAt).c, "at the close of the hour it was met");
  assert.equal(cut.pieces.at(-1).fee, 0, "a close the table counts pays no fee of its own");
  assert.ok(cut.netUsd < 0);
});

test("an agent's orders read as fills: an open buys for a long, a close of a long sells, each with its own fee", () => {
  const orders = [
    { at: MON + 2 * H, coin: "ETH", action: "close", long: true, notionalUsd: 330, price: 3_300, pnlUsd: 28, feeUsd: 0.2 },
    { at: MON + H, coin: "ETH", action: "open", long: true, notionalUsd: 300, price: 3_000, pnlUsd: null, feeUsd: 0.18 },
  ];
  const fills = agentFills(orders);
  assert.deepEqual(fills.map((f) => [f.side, f.size, f.fee]), [["buy", 0.1, 0.18], ["sell", 0.1, 0.2]]);
  const [trade] = versusTrades(fills, {}, {});
  assert.equal(trade.side, "long");
  assert.ok(Math.abs(trade.netUsd - (30 - 0.38)) < 1e-9);
});

test("trades: a turn through zero closes one and opens the next, its fee shared by size", () => {
  const fills = [fill(MON + H, "SOL", "buy", 2, 100), fill(MON + 2 * H, "SOL", "sell", 3, 110), fill(MON + 3 * H, "SOL", "buy", 1, 105)];
  const trades = versusTrades(fills, {}, {});
  assert.deepEqual(trades.map((t) => [t.side, t.openedAt, t.closedAt]), [["long", MON + H, MON + 2 * H], ["short", MON + 2 * H, MON + 3 * H]]);
  assert.ok(Math.abs(trades[0].feesUsd - (fills[0].fee + (fills[1].fee * 2) / 3)) < 1e-12);
  assert.ok(Math.abs(trades[1].netUsd - (5 - fills[1].fee / 3 - fills[2].fee)) < 1e-9);
  assert.equal(heldOf(fills).positions.length, 0);
  const live = versusLive([fills[0]], { SOL: 120 });
  assert.ok(Math.abs(live.positions[0].pnlUsd - 40) < 1e-9);
  assert.equal(live.heldUsd, 240);
});

test("a trade of the week replays as RXN's replay reads it: the same trade, its funding, no account", () => {
  const sol = bars([100, 101, 103, 104, 106, 105, 107, 108, 107, 109, 110, 111, 112, 111, 113, 114]);
  const funding = { SOL: sol.map((b) => ({ t: b.t, rate: 0.00002 })) };
  const fills = [fill(MON + 2 * H + 5, "SOL", "buy", 5, 103), fill(MON + 6 * H + 7, "SOL", "sell", 5, 107)];
  const [trade] = versusTrades(fills, funding, { SOL: sol });
  const { fills: rf, funding: rfund } = replayFillsOf(trade);
  const [rt] = replayTradesOf(rf, "SOL");
  assert.equal(rt.openedAt, trade.openedAt);
  assert.equal(rt.closedAt, trade.closedAt);
  assert.ok(Math.abs(rt.pnl - trade.pnlUsd) < 1e-9 && Math.abs(rt.fees - trade.feesUsd) < 1e-9);
  const candles = sol.map((b) => [b.t, b.o, b.h, b.l, b.c]);
  const view = replayOf({ network: "mainnet", trade: rt, funding: rfund, levels: [], candles, span: { interval: "1h", grain: H } }, { address: null, usd: true });
  assert.ok(view);
  assert.ok(Math.abs(view.usd.net - trade.netUsd) < 1e-3, `${view.usd.net} ${trade.netUsd}`);
  assert.equal(view.address, null);
  assert.equal(view.proof, null);
});

test("just holding: the budget in the week's markets from Monday's first open, after one taker fee", () => {
  const btc = bars([100, 110, 120], MON);
  const eth = bars([10, 9, 8], MON);
  const hold = weekHold({ BTC: btc, ETH: eth }, WEEK, MON + 3 * H);
  const same = holdOf({ bars: { BTC: btc, ETH: eth }, frameMs: H, from: MON, budgetUsd: VERSUS.budgetUsd, takerRate: VERSUS.takerRate, marks: [MON, MON + H, MON + 2 * H, MON + 3 * H] });
  assert.equal(hold.netUsd, same.netUsd);
  assert.equal(hold.score, null, "under a day");
  assert.equal(weekHold({}, WEEK, MON + 3 * H), null);
});

test("the table: still trading first, then by the result for the risk, then the result; joined but no fill — waiting", () => {
  const run = (over) => ({ from: MON, through: MON + 2 * DAY, netUsd: 0, returnBps: 0, drawdownUsd: 0, drawdownBps: 0, feesUsd: 0, fundingUsd: 0, orders: 3, trades: 1, wins: 1, losses: 0, ended: null, endedAt: null, score: null, curve: [], held: 0, ...over });
  const { rows, waiting } = versusTable([
    { id: "stopped", kind: "person", run: run({ ended: "CEILING", score: 9, returnBps: 400 }) },
    { id: "a", kind: "agent", run: run({ score: 0.1, returnBps: -50, orders: 0 }) },
    { id: "b", kind: "person", run: run({ score: 0.3, returnBps: 20 }) },
    { id: "c", kind: "person", run: run({ score: null, returnBps: 900 }) },
    { id: "idle", kind: "person", run: run({ orders: 0 }) },
  ]);
  assert.deepEqual(rows.map((r) => r.id), ["b", "a", "c", "stopped"]);
  assert.equal(waiting, 1);
});

test("the week's best and worst trade: the highest net and the lowest, never the same one twice", () => {
  const t = (netUsd, closedAt) => ({ coin: "BTC", side: "long", openedAt: closedAt - H, closedAt, pieces: [], entry: 1, exit: 1, pnlUsd: netUsd, feesUsd: 0, fundingUsd: 0, netUsd, payments: [] });
  const { best, worst } = bestAndWorst([
    { id: "p", kind: "person", trade: t(12, MON + 5 * H) },
    { id: "a", kind: "agent", trade: t(-7, MON + 3 * H) },
    { id: "q", kind: "person", trade: t(12, MON + 4 * H) },
    { id: "b", kind: "agent", trade: t(-7, MON + 2 * H) },
  ]);
  assert.equal(best.id, "q", "a tie goes to the earlier close");
  assert.equal(worst.id, "b");
  assert.deepEqual(bestAndWorst([{ id: "p", kind: "person", trade: t(3, MON) }]), { best: { id: "p", kind: "person", trade: t(3, MON) }, worst: null });
  assert.deepEqual(bestAndWorst([]), { best: null, worst: null });
});

test("an anonymous name: the same for the same id, a name that names nobody", () => {
  assert.equal(nameOf("abc"), nameOf("abc"));
  assert.match(nameOf("x1"), /^[A-Z][a-z]+ [A-Z][a-z]+ \d{2}$/);
  const many = new Set(Array.from({ length: 200 }, (_, i) => nameOf(`id-${i}`)));
  assert.ok(many.size > 190, `${many.size}`);
});

test("beat the bots: a result for the risk above the best agent's and a net above just holding's — both", () => {
  const agents = [{ score: 0.2 }, { score: null }, { score: 0.5 }];
  assert.equal(beatsBots({ score: 0.6, netUsd: 10 }, agents, 5), true);
  assert.equal(beatsBots({ score: 0.5, netUsd: 10 }, agents, 5), false, "level with the best agent is not above it");
  assert.equal(beatsBots({ score: 0.6, netUsd: 5 }, agents, 5), false, "not above just holding");
  assert.equal(beatsBots({ score: 0.9, netUsd: 4 }, agents, 5), false, "a better score alone is not enough");
  assert.equal(beatsBots({ score: 0.1, netUsd: 90 }, agents, 5), false, "nor a bigger net alone");
  assert.equal(beatsBots({ score: null, netUsd: 50 }, agents, 5), false, "under a day of record: no score yet");
  assert.equal(beatsBots({ score: 0.6, netUsd: 10 }, [{ score: null }], 5), false, "no agent with a score: nothing to beat");
  assert.equal(beatsBots({ score: 0.6, netUsd: 10 }, [], 5), false, "no agent at all");
  assert.equal(beatsBots({ score: 0.6, netUsd: 10 }, agents, null), false, "no just holding to compare with");
  assert.equal(beatsBots({ score: -0.1, netUsd: -10 }, [{ score: -0.3 }], -20), true, "in a falling week a smaller loss beats them");
});

test("why an agent has no order yet: what its rule waits for, and the regime of each of its markets", () => {
  // Seventy days before the week and two in it: BTC falls every hour, ETH rises — each a trend the ADX reads plainly.
  const warm = 70 * DAY;
  const n = (warm + 2 * DAY) / H;
  const path = (k) => Array.from({ length: n }, (_, i) => Number((100 * (1 + k * i)).toFixed(4)));
  const btc = bars(path(-0.0003), MON - warm);
  const eth = bars(path(0.0003), MON - warm);
  const regime = { adx: 20, days: 50 };
  const at = MON + DAY;
  const hourly = { BTC: { bars: btc, funding: [] }, ETH: { bars: eth, funding: [] } };
  const fourly = { BTC: { bars: resample(btc, 4 * H), funding: [] }, ETH: { bars: resample(eth, 4 * H), funding: [] } };

  const stack = { id: "stack", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 100, ceilingShare: 0.2, bot: { kind: "proDca", frame: "1h", amountUsd: 10, everyHours: 24, buys: 10, stopShare: 0.1, regime } };
  assert.deepEqual(versusWaitOf(stack, hourly, at), { kind: "dca", side: null, markets: [{ coin: "BTC", regime: "down" }] }, "a DCA waits for an uptrend");

  const keeper = { id: "keeper", markets: [{ coin: "BTC", szDecimals: 5 }, { coin: "ETH", szDecimals: 4 }], budgetUsd: 200, ceilingShare: 0.1, bot: { kind: "grid", frame: "1h", riskShare: 0.01, grid: { widthRanges: 2, slots: 4 }, regime } };
  assert.deepEqual(versusWaitOf(keeper, hourly, at), { kind: "grid", side: null, markets: [{ coin: "BTC", regime: "down" }, { coin: "ETH", regime: "up" }] }, "a grid waits for a range");

  const rider = { id: "rider", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 100, ceilingShare: 0.15, bot: { kind: "proTrend", frame: "4h", mode: "cross", lookback: 60, atrStop: 3, riskShare: 0.01, leverage: 3, regime } };
  assert.deepEqual(versusWaitOf(rider, fourly, at), { kind: "trend", side: "short", markets: [{ coin: "BTC", regime: "down" }] }, "a trend in a downtrend may only sell short");
  const both = { ...rider, markets: [{ coin: "BTC", szDecimals: 5 }, { coin: "ETH", szDecimals: 4 }] };
  assert.equal(versusWaitOf(both, fourly, at).side, "mixed", "a short on one market, a long on the other");
  assert.equal(versusWaitOf({ ...rider, markets: [{ coin: "ETH", szDecimals: 4 }] }, fourly, at).side, "long");

  // Too little history for a reading: no regime, and a trend may open nothing.
  const short = { BTC: { bars: btc.slice(-3 * 24), funding: [] } };
  assert.deepEqual(versusWaitOf(stack, short, at), { kind: "dca", side: null, markets: [{ coin: "BTC", regime: null }] });
  const hourRider = { ...rider, bot: { ...rider.bot, frame: "1h" } };
  assert.equal(versusWaitOf(hourRider, short, at).side, "unread", "no reading on any market is not a sideways market");
  const half = { ...hourRider, markets: [{ coin: "BTC", szDecimals: 5 }, { coin: "ETH", szDecimals: 4 }] };
  assert.equal(versusWaitOf(half, { ...short, ETH: hourly.ETH }, at).side, "mixed", "one market read and one not: each its own way");

  // Only candles closed by the hour count: the regime of the hour asked, never a later one.
  const later = versusWaitOf(stack, hourly, MON - 40 * DAY);
  assert.equal(later.markets[0].regime, null, "forty days before the week there are not yet fifty days of closes");

  // Rules that read no regime: nothing to say beyond the zero.
  const plain = { id: "plain", markets: [{ coin: "BTC", szDecimals: 5 }], budgetUsd: 50, bot: { kind: "trend", frame: "1h", mode: "breakout", lookback: 20, atrStop: 2, riskShare: 0.1, leverage: 3 } };
  assert.equal(versusWaitOf(plain, hourly, at), null);
  // Only the week's markets: an agent on none of them has nothing to wait for here.
  assert.equal(versusWaitOf({ ...stack, markets: [{ coin: "HYPE", szDecimals: 2 }] }, hourly, at), null);
});
