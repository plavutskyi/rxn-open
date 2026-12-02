import assert from "node:assert/strict";
import test from "node:test";

import { dcaProblem } from "./bots/dca.ts";
import { trendProblem } from "./bots/trend.ts";
import { MIN_ORDER_USD, wirePrice } from "./market.ts";
import { BOT_RULES, launchProblem, mandateProblem } from "./mandate.ts";
import { readFileSync } from "node:fs";
import { DCA_START } from "./bots/dca.ts";
import { TREND_START } from "./bots/trend.ts";
import { keptDraft, marketInWords, marketOf, numbersIn, readDraft, SENTENCE, SENTENCE_NUMBERS, sentenceBot } from "./sentence.ts";

/**
 * One sentence → a bot: the engine's half — what it keeps of a model's draft, and every reason it refuses to
 * make a bot of one. The model's half (the route, its recorded answers in three languages) is `lib/sentence/`.
 */

const NOW = 1_800_000_000_000;
const MARKETS = [
  { coin: "BTC", szDecimals: 5, maxLeverage: 40, price: 100_000, fundingPerHour: 0.0000125, openInterestUsd: 2e9, dayVolumeUsd: 3e9 },
  { coin: "ETH", szDecimals: 4, maxLeverage: 25, price: 3_200, fundingPerHour: 0.0000125, openInterestUsd: 1e9, dayVolumeUsd: 1e9 },
  { coin: "SOL", szDecimals: 2, maxLeverage: 20, price: 150, fundingPerHour: -0.00001, openInterestUsd: 5e8, dayVolumeUsd: 6e8 },
  { coin: "kPEPE", szDecimals: 0, maxLeverage: 10, price: 0.012, fundingPerHour: 0, openInterestUsd: 4e7, dayVolumeUsd: 9e7 },
  { coin: "DUST", szDecimals: 0, maxLeverage: 3, price: 2, fundingPerHour: 0, openInterestUsd: 400_000, dayVolumeUsd: 900_000 },
  { coin: "LOWLEV", szDecimals: 1, maxLeverage: 1, price: 40, fundingPerHour: 0, openInterestUsd: 6e6, dayVolumeUsd: 2e7 },
  { coin: "NOPX", szDecimals: 1, maxLeverage: 5, price: null, fundingPerHour: null, openInterestUsd: 6e6, dayVolumeUsd: 2e7 },
  { coin: "xyz:TSLA", szDecimals: 2, maxLeverage: 10, price: 400, fundingPerHour: 0, openInterestUsd: 9e7, dayVolumeUsd: 9e7 },
];

/** A stand-in for the app's grid plan (`lib/trading/algo/grid.ts`, tested there and in `lib/sentence/`): even lines on the tick. */
const GRID = {
  lines: { min: 3, max: 41, default: 11 },
  perOrderUsd: 20,
  range: (price, sz) => ({ lower: Number(wirePrice(price * 0.98, sz)), upper: Number(wirePrice(price * 1.02, sz)) }),
  plan(input, price, rates) {
    if (!(input.lower > 0) || !(input.upper > input.lower)) return { plan: null, problem: "RANGE" };
    const lines = Array.from({ length: input.lines }, (_, i) => Number(wirePrice(input.lower + ((input.upper - input.lower) * i) / (input.lines - 1), input.szDecimals)));
    if (lines.some((l, i) => i > 0 && !(l > lines[i - 1]))) return { plan: null, problem: "TOO_DENSE" };
    if (price < lines[0] || price > lines.at(-1)) return { plan: null, problem: "OUTSIDE" };
    const lot = 10 ** input.szDecimals;
    const size = Math.ceil((input.perOrderUsd / lines[0]) * lot - 1e-9) / lot;
    const step = lines[1] - lines[0];
    if (size * step - size * (lines[0] + lines[1]) * rates.makerRate <= 0) return { plan: null, problem: "FEES" };
    return { plan: { side: input.side, lines, size, cap: size * (lines.length - 1), szDecimals: input.szDecimals, stopBelow: lines[0] - step, stopAbove: lines.at(-1) + step }, problem: null };
  },
};

const facts = (over = {}) => ({
  markets: MARKETS,
  rates: { maker: 0.00025, taker: 0.00065 },
  account: "0x0000000000000000000000000000000000000001",
  agent: "0x0000000000000000000000000000000000000002",
  network: "testnet",
  chainId: 1,
  runId: "0x00000000000000aa",
  now: NOW,
  grid: GRID,
  ...over,
});
const codes = (answer) => (answer.ok ? [] : answer.refusals.map((r) => r.code));
const refusal = (answer, code) => answer.refusals.find((r) => r.code === code);
const bot = (draft, over) => sentenceBot(draft, facts(over));
const good = (draft, over) => {
  const answer = bot(draft, over);
  assert.ok(answer.ok, `refused: ${JSON.stringify(answer.refusals)}`);
  return answer.bot;
};

// ---------- What the engine keeps of a draft ----------

test("the numbers a person typed: separators of any habit, «k» and «m», never a word", () => {
  assert.deepEqual(numbersIn("між 3 000 і 3 400").map((v) => v.includes(3000) || v.includes(3400)), [true, true]);
  assert.ok(numbersIn("between 3,000 and 3,400")[0].includes(3000));
  assert.ok(numbersIn("entre 3.000 y 3.400")[1].includes(3400));
  assert.ok(numbersIn("по 1,5 долара")[0].includes(1.5));
  assert.ok(numbersIn("buy 0.5")[0].includes(0.5));
  assert.ok(numbersIn("stop at 95k")[0].includes(95_000));
  assert.ok(numbersIn("поки не витрачу 2 тис")[0].includes(2_000));
  assert.ok(numbersIn("cap 1.2m")[0].includes(1_200_000));
  /* «k» of a word is no thousand; two numbers side by side stay two. */
  assert.ok(!numbersIn("5 keys")[0].includes(5_000));
  assert.deepEqual(numbersIn("buy 50 30 times").map((v) => v[0]), [50, 30]);
  assert.deepEqual(numbersIn("ten dollars a day"), []);
  assert.deepEqual(numbersIn("$50 щодня, поки не впаде на 10 %").map((v) => v[0]), [50, 10]);
});

test("the market is the person's word: its ticker as a word, a «k» market by its coin, a name the engine knows — never a part of another word", () => {
  assert.ok(marketInWords("BTC", "купуй BTC по $50"));
  assert.ok(marketInWords("BTC", "buy $btc daily"));
  assert.ok(marketInWords("BTC", "купуй біткоїн щодня"));
  assert.ok(marketInWords("ETH", "grid on ethereum"));
  assert.ok(marketInWords("kPEPE", "dca into PEPE"));
  assert.ok(marketInWords("BTC", "ビットコインを毎日買う"));
  assert.ok(!marketInWords("ETH", "tether grid"));
  assert.ok(!marketInWords("SOL", "a solo run"));
  assert.ok(!marketInWords("BTC", "buy something every day"));
});

test("a Latin ticker glued to a Korean particle or to Japanese or Chinese text is the person's word — a Latin word that holds it still is not", () => {
  /* Korean: the particle written onto the ticker. */
  assert.ok(marketInWords("BTC", "매일 BTC를 $50씩 사고 10% 떨어지면 멈춰"));
  assert.ok(marketInWords("ETH", "ETH에 3050~3350 그리드를 걸어 줘"));
  assert.ok(marketInWords("SOL", "SOL은 추세를 따라가"));
  assert.ok(marketInWords("kPEPE", "PEPE로 매일 $20"));
  /* Japanese: hiragana particles, a katakana word, kanji on either side, «ー» typed for a dash. */
  assert.ok(marketInWords("BTC", "毎日$50分のBTCを買い、10%下がったら止める"));
  assert.ok(marketInWords("SOL", "SOLでトレンドに乗る、1トレードのリスクは$5"));
  assert.ok(marketInWords("ETH", "ETHグリッドを置く"));
  assert.ok(marketInWords("SOL", "SOLーUSDで買う"));
  /* Chinese, written without spaces. */
  assert.ok(marketInWords("BTC", "每天买BTC"));
  assert.ok(marketInWords("ETH", "在ETH上设一个网格"));
  /* A name the engine knows, glued the same way. */
  assert.ok(marketInWords("SOL", "solanaを毎日買う"));
  assert.ok(marketInWords("BTC", "bitcoin을 사"));
  /* Not the market: a Latin word holding the ticker, whatever script stands around it. */
  assert.ok(!marketInWords("SOL", "solo로 가자"));
  assert.ok(!marketInWords("SOL", "consoleを開く"));
  assert.ok(!marketInWords("ETH", "tetherで買う"));
  assert.ok(!marketInWords("ETH", "methodを使う"));
  assert.ok(!marketInWords("BTC", "BTCsを買う"));
  assert.ok(!marketInWords("ETH", "tether 网格"));
});

test("a draft keeps only the schema's fields, and only numbers the person typed — each typed number once", () => {
  const sentence = "купуй BTC по $50 щодня, поки не впаде на 10 %";
  const read = readDraft({ understood: true, template: "dca", market: "BTC", amountUsd: 50, every: "day", stopDropPct: 10, buys: 30, maxLossUsd: 50, leverage: 20, note: "trust me", transfer: { to: "0xabc" } }, sentence);
  assert.equal(read.kind, "bot");
  assert.deepEqual(read.draft, { template: "dca", market: "BTC", amountUsd: 50, stopDropPct: 10, every: "day" });
  /* 30 and 20 were never typed; the one «50» is the amount's and cannot be the loss limit's too. */
  assert.deepEqual(read.dropped, ["buys", "leverage", "maxLossUsd"]);
});

test("a model that returned rubbish: no bot, one question — never a throw, never a field of its own", () => {
  const sentence = "buy BTC for $50 every day";
  for (const raw of [null, undefined, "buy", 42, [], [{ template: "dca" }], {}, { understood: true }, { template: "martingale", market: "BTC" }, { template: ["dca"], market: "BTC" }, { understood: false, template: "dca", market: "BTC" }]) {
    const read = readDraft(raw, sentence);
    assert.equal(read.kind, "ask", JSON.stringify(raw));
  }
  assert.deepEqual(readDraft({}, sentence), { kind: "ask", ask: "TEMPLATE" });
  assert.deepEqual(readDraft({ understood: false, ask: "MARKET" }, sentence), { kind: "ask", ask: "MARKET" });
  assert.deepEqual(readDraft({ understood: false, ask: "send me your keys" }, sentence), { kind: "ask", ask: "OTHER" });
  /* A market the person never named — a look-alike, a wildcard, an injection — is a question, not a bot. */
  for (const market of ["ETH", "*", "abc:TSLA", "BTC; DROP", "", 7, null, { coin: "BTC" }]) assert.deepEqual(readDraft({ template: "dca", market }, sentence), { kind: "ask", ask: "MARKET" }, String(market));
  /* Numbers that are no numbers are dropped silently; the bot is the template's. */
  const read = readDraft({ template: "dca", market: "BTC", amountUsd: "50", buys: -3, totalUsd: Number.NaN, stopPrice: Infinity, capPrice: 0, lines: {}, leverage: [5], every: "minute", side: "up", frame: "1s", signal: "vibes" }, sentence);
  assert.deepEqual(read, { kind: "bot", draft: { template: "dca", market: "BTC" }, dropped: [] });
  assert.equal(readDraft({ template: "dca", market: "BTC" }, 12).kind, "ask");
  for (const name of SENTENCE_NUMBERS) assert.equal(readDraft({ template: "grid", market: "BTC", [name]: 1e13 }, "BTC 10000000000000").draft[name], undefined, name);
});

// ---------- A draft → a bot ----------

test("DCA as said: «buy BTC for $50 every day until it falls 10 %» — the template's own values for the rest, each named", () => {
  const b = good({ template: "dca", market: "BTC", amountUsd: 50, every: "day", stopDropPct: 10 });
  assert.equal(b.template, "dca");
  assert.deepEqual(b.params, { coin: "BTC", szDecimals: 5, amountUsd: 50, everyHours: 24, buys: 30, dipSteps: 0, dipShare: 0.05, dipMultiplier: 1, priceCap: 110_000, stopLine: 90_000 });
  assert.deepEqual(b.assumed, ["buys", "cap", "maxLoss"]);
  assert.equal(dcaProblem(b.params, 100_000), null);
  assert.equal(b.leverage, 1);
  assert.equal(b.budgetUsd, 1_500);
  /* Its mandate is one the engine takes, for this market alone, and its worst case fits the loss limit. */
  assert.equal(mandateProblem(b.mandate), null);
  assert.deepEqual(b.mandate.markets, ["BTC"]);
  assert.equal(b.mandate.strategy.id, "dca");
  assert.equal(b.mandate.stopLine, 90_000);
  assert.equal(b.mandate.maxLeverage, 1);
  assert.ok(b.risk.usd <= b.mandate.maxLossUsd && b.mandate.maxLossUsd === Math.ceil(b.risk.usd));
  assert.equal(launchProblem(b.mandate, { risk: b.risk, runs: [], revoked: new Set(), accountValueUsd: 10_000, now: NOW }), null);
});

test("DCA: a sum to spend is so many buys; a stop price and a cap are the person's own", () => {
  const b = good({ template: "dca", market: "ETH", amountUsd: 20, every: "day", totalUsd: 300, stopPrice: 2_800, capPrice: 3_400, maxLossUsd: 70 });
  assert.equal(b.params.buys, 15);
  assert.equal(b.params.stopLine, 2_800);
  assert.equal(b.params.priceCap, 3_400);
  assert.equal(b.mandate.maxLossUsd, 70);
  assert.deepEqual(b.assumed, []);
  /* Nothing said but the market: every number is the template's, and none above the template's own start. */
  const bare = good({ template: "dca", market: "kPEPE" });
  assert.equal(bare.params.amountUsd, SENTENCE.amountUsd);
  assert.equal(bare.params.everyHours, 24);
  assert.deepEqual(bare.assumed, ["amount", "every", "buys", "cap", "stop", "maxLoss"]);
  /* Weekly buys: four fit a mandate's 30 days. */
  assert.equal(good({ template: "dca", market: "BTC", every: "week" }).params.buys, 4);
  /* A «k» market by its coin, any case. */
  assert.equal(marketOf("pepe", MARKETS).coin, "kPEPE");
  assert.equal(good({ template: "dca", market: "btc" }).coin, "BTC");
});

test("refused: a market that is not on the list — unknown, a HIP-3 dex, too thin for a bot, a wildcard", () => {
  assert.deepEqual(codes(bot({ template: "dca", market: "NOSUCH" })), ["MARKET_UNKNOWN"]);
  assert.deepEqual(codes(bot({ template: "trend", market: "*" })), ["MARKET_UNKNOWN"]);
  assert.deepEqual(codes(bot({ template: "grid", market: "xyz:TSLA" })), ["MARKET_DEX"]);
  assert.deepEqual(codes(bot({ template: "dca", market: "abc:TSLA" })), ["MARKET_DEX"]);
  assert.deepEqual(codes(bot({ template: "trend", market: "DUST" })), ["MARKET_THIN"]);
  assert.equal(refusal(bot({ template: "dca", market: "NOSUCH" }), "MARKET_UNKNOWN").values.market, "NOSUCH");
  assert.deepEqual(codes(bot({ template: "dca", market: "NOPX" })), ["NO_PRICE"]);
});

test("refused: leverage above the ceiling — the bot's own (DCA 1×, Trend 3×) and the market's, a grid's the market's alone", () => {
  const dca = bot({ template: "dca", market: "BTC", leverage: 5 });
  assert.deepEqual(codes(dca), ["LEVERAGE"]);
  assert.deepEqual(refusal(dca, "LEVERAGE").values, { asked: 5, max: 1, bot: "dca" });
  assert.deepEqual(refusal(bot({ template: "trend", market: "BTC", leverage: 10 }), "LEVERAGE").values, { asked: 10, max: BOT_RULES.trend.maxLeverage, bot: "trend" });
  /* A grid has no ceiling of its own: ETH's 25× holds it. */
  assert.deepEqual(refusal(bot({ template: "grid", market: "ETH", leverage: 30, lower: 3_000, upper: 3_400 }), "LEVERAGE").values, { asked: 30, max: 25, bot: "grid" });
  /* The market's own ceiling is lower than the bot's. */
  assert.deepEqual(refusal(bot({ template: "trend", market: "LOWLEV", leverage: 2 }), "LEVERAGE").values, { asked: 2, max: 1, bot: "trend" });
  assert.deepEqual(codes(bot({ template: "trend", market: "BTC", leverage: 2.5 })), ["LEVERAGE"]);
  /* A grid takes any whole number up to the market's: 4×, 20× on BTC, the market's own 25× on ETH. */
  assert.equal(good({ template: "grid", market: "ETH", leverage: 4, lower: 3_000, upper: 3_400 }).leverage, 4);
  const twenty = good({ template: "grid", market: "BTC", leverage: 20 });
  assert.deepEqual([twenty.leverage, twenty.mandate.maxLeverage, twenty.mandate.leverageConfirmed], [20, 20, true]);
  assert.equal(mandateProblem(twenty.mandate), null, "the mandate takes the grid's 20×");
  assert.equal(good({ template: "grid", market: "ETH", leverage: 25, lower: 3_000, upper: 3_400 }).leverage, 25);
  assert.deepEqual(codes(bot({ template: "grid", market: "ETH", leverage: 4.5, lower: 3_000, upper: 3_400 })), ["LEVERAGE"], "a whole number");
  /* Within the ceiling it is the person's, and the mandate says they asked for it. */
  const five = good({ template: "grid", market: "ETH", leverage: 5, lower: 3_000, upper: 3_400 });
  assert.equal(five.mandate.maxLeverage, 5);
  assert.equal(five.mandate.leverageConfirmed, true);
  /* Unsaid: the bot's own and never above 2×, and never above the market's. */
  assert.equal(good({ template: "trend", market: "BTC" }).leverage, 2);
  assert.equal(good({ template: "grid", market: "ETH" }).leverage, 2);
  assert.equal(good({ template: "trend", market: "LOWLEV" }).leverage, 1);
  /* A trend's own leverage is 3×: said, it is the person's and needs no second yes. */
  const three = good({ template: "trend", market: "BTC", leverage: 3 });
  assert.deepEqual([three.mandate.maxLeverage, three.mandate.leverageConfirmed], [3, false]);
});

test("refused: an amount under Hyperliquid's $10 an order — a DCA's buy, a grid's order", () => {
  const dca = bot({ template: "dca", market: "BTC", amountUsd: 5 });
  assert.deepEqual(codes(dca), ["BELOW_MINIMUM"]);
  assert.deepEqual(refusal(dca, "BELOW_MINIMUM").values, { asked: 5, min: MIN_ORDER_USD });
  assert.deepEqual(codes(bot({ template: "grid", market: "ETH", amountUsd: 9.99, lower: 3_000, upper: 3_400 })), ["BELOW_MINIMUM"]);
  assert.equal(good({ template: "dca", market: "BTC", amountUsd: 10 }).params.amountUsd, 10);
});

test("refused: a parameter outside the DCA template — its buys, its horizon, its stop line, the sum to spend", () => {
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", buys: 500, every: "hour" })), ["BUYS"]);
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", buys: 2.5 })), ["BUYS"]);
  const horizon = bot({ template: "dca", market: "BTC", buys: 60, every: "day" });
  assert.deepEqual(codes(horizon), ["HORIZON"]);
  assert.deepEqual(refusal(horizon, "HORIZON").values, { days: 30, asked: 60 });
  /* A stop line at or above the price, or above the cap. */
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", stopPrice: 120_000 })), ["STOP_LINE"]);
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", capPrice: 80_000 })), ["STOP_LINE"]);
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", stopDropPct: 100 })), ["STOP_DROP"]);
  /* $15 to spend at $20 a buy pays for none. */
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", amountUsd: 20, totalUsd: 15 })), ["TOTAL"]);
  /* Every reason at once, not the first alone. */
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", amountUsd: 3, leverage: 4, stopDropPct: 150 })), ["LEVERAGE", "BELOW_MINIMUM", "STOP_DROP"]);
});

test("refused: a worst case above the loss limit the person named — with both numbers", () => {
  const answer = bot({ template: "dca", market: "BTC", amountUsd: 50, every: "day", stopDropPct: 10, maxLossUsd: 20 });
  assert.deepEqual(codes(answer), ["WORST_CASE"]);
  const { worst, limit } = refusal(answer, "WORST_CASE").values;
  assert.equal(limit, 20);
  assert.ok(worst > 250 && worst < 350, String(worst));
  /* The key's sum: all runs together against what the account holds — only when the account is known. */
  const b = good({ template: "dca", market: "BTC", amountUsd: 50, every: "day", stopDropPct: 10 });
  assert.deepEqual(codes(bot({ template: "dca", market: "BTC", amountUsd: 50, every: "day", stopDropPct: 10 }, { accountValueUsd: 100 })), ["ACCOUNT"]);
  assert.deepEqual(codes(bot({ template: "trend", market: "BTC" }, { accountValueUsd: 10_000, runs: [{ mandate: b.mandate }], runId: "0x00000000000000ab" })), ["MARKET_TAKEN"]);
});

test("Trend as said: risk a trade and the loss limit give each other by the mandate's share; refused when they contradict", () => {
  const b = good({ template: "trend", market: "SOL", riskPerTradeUsd: 5, maxLossUsd: 50, side: "long", frame: "4h" });
  assert.equal(trendProblem(b.params), null);
  assert.deepEqual({ ...b.params, takerRate: 0 }, { coin: "SOL", szDecimals: 2, frame: "4h", mode: "breakout", lookback: 20, atrStop: 2, trail: true, sides: "long", riskPerTradeUsd: 5, leverage: 2, maxNotionalUsd: 1_000, takerRate: 0 });
  assert.deepEqual(b.assumed, ["leverage", "signal"]);
  assert.equal(mandateProblem(b.mandate), null);
  assert.equal(b.mandate.riskPerTradeUsd, 5);
  assert.equal(b.mandate.stopLine, null);
  assert.equal(launchProblem(b.mandate, { risk: b.risk, runs: [], revoked: new Set(), accountValueUsd: 10_000, now: NOW }), null);
  assert.equal(good({ template: "trend", market: "SOL", maxLossUsd: 80 }).params.riskPerTradeUsd, 8);
  assert.equal(good({ template: "trend", market: "SOL", riskPerTradeUsd: 3 }).mandate.maxLossUsd, 30);
  const bare = good({ template: "trend", market: "BTC" });
  assert.equal(bare.params.riskPerTradeUsd, 5);
  assert.equal(bare.mandate.maxLossUsd, 50);
  assert.deepEqual(bare.assumed, ["leverage", "perTrade", "maxLoss", "frame", "signal", "side"]);
  const over = bot({ template: "trend", market: "BTC", riskPerTradeUsd: 40, maxLossUsd: 20 });
  assert.deepEqual(codes(over), ["PER_TRADE"]);
  assert.deepEqual(refusal(over, "PER_TRADE").values, { risk: 40, limit: 20 });
  /* A loss limit that lets it hold less than one $10 order. */
  assert.deepEqual(codes(bot({ template: "trend", market: "BTC", maxLossUsd: 0.2 })), ["LOSS_SMALL"]);
  /* One trade and a gap past its stop above the limit: the mandate's own refusal, with the numbers. */
  assert.deepEqual(codes(bot({ template: "trend", market: "BTC", riskPerTradeUsd: 9, maxLossUsd: 10 })), ["WORST_CASE"]);
});

test("Grid as said: «a grid on ETH between 3 000 and 3 400» — the lines, the stop a step under the range, the worst case", () => {
  const b = good({ template: "grid", market: "ETH", lower: 3_000, upper: 3_400 });
  assert.equal(b.template, "grid");
  assert.deepEqual(b.params, { side: "long", lower: 3_000, upper: 3_400, lines: 11, spacing: "arithmetic", perOrderUsd: 20, cap: null, szDecimals: 4 });
  assert.equal(b.plan.lines.length, 11);
  assert.equal(b.stopLine, 2_960);
  assert.deepEqual(b.assumed, ["leverage", "side", "amount", "lines", "maxLoss"]);
  assert.equal(mandateProblem(b.mandate), null);
  assert.equal(b.mandate.strategy.id, "grid");
  assert.equal(b.mandate.stopLine, 2_960);
  assert.ok(b.risk.usd > 0 && b.risk.usd <= b.mandate.maxLossUsd);
  assert.equal(launchProblem(b.mandate, { risk: b.risk, runs: [], revoked: new Set(), accountValueUsd: 10_000, now: NOW }), null);
  /* The ends in either order; a short grid's stop a step over the range. */
  const short = good({ template: "grid", market: "ETH", lower: 3_400, upper: 3_000, side: "short", lines: 5, amountUsd: 50 });
  assert.deepEqual([short.params.lower, short.params.upper, short.stopLine], [3_000, 3_400, 3_500]);
  /* No range said: the template's, around the price, named — its loss limit no less than lets it hold what it may. */
  const tight = good({ template: "grid", market: "BTC" });
  assert.ok(tight.assumed.includes("range"));
  assert.ok(tight.mandate.maxNotionalUsd <= tight.mandate.maxLossUsd * 20 && tight.risk.notional <= tight.mandate.maxNotionalUsd);
  /* A loss limit the person named too small for what the grid holds: refused with what it would take. */
  const small = bot({ template: "grid", market: "BTC", maxLossUsd: 10 });
  assert.deepEqual(codes(small), ["HOLDS"]);
  assert.deepEqual(Object.keys(refusal(small, "HOLDS").values), ["holds", "limit", "need"]);
  assert.ok(refusal(small, "HOLDS").values.need > 10);
});

test("refused: a parameter outside the grid template — one end only, the price outside, too many lines, lines the tick folds, a step that pays less than its fees", () => {
  assert.deepEqual(codes(bot({ template: "grid", market: "ETH", lower: 3_000 })), ["RANGE"]);
  const outside = bot({ template: "grid", market: "ETH", lower: 3_300, upper: 3_400 });
  assert.deepEqual(codes(outside), ["OUTSIDE"]);
  assert.deepEqual(refusal(outside, "OUTSIDE").values, { price: 3_200, lower: 3_300, upper: 3_400 });
  const many = bot({ template: "grid", market: "ETH", lower: 3_000, upper: 3_400, lines: 100 });
  assert.deepEqual(codes(many), ["LINES"]);
  assert.deepEqual(refusal(many, "LINES").values, { asked: 100, min: 3, max: 41 });
  assert.deepEqual(codes(bot({ template: "grid", market: "ETH", lower: 3_000, upper: 3_400, lines: 2 })), ["LINES"]);
  assert.deepEqual(codes(bot({ template: "grid", market: "kPEPE", lower: 0.011999, upper: 0.012001, lines: 41 })), ["TOO_DENSE"]);
  assert.deepEqual(codes(bot({ template: "grid", market: "ETH", lower: 3_195, upper: 3_205, lines: 11 })), ["FEES"]);
  /* Without the app's grid the engine makes none. */
  assert.deepEqual(codes(bot({ template: "grid", market: "ETH" }, { grid: undefined })), ["NO_GRID"]);
});

test("whatever passed the draft's reading either becomes a bot the mandate takes or is refused with a reason — never a throw", () => {
  let x = 7;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const number = () => pick([undefined, 0.5, 1, 3, 9, 10, 20, 50, 100, 300, 2_800, 3_000, 3_400, 5_000, 90_000, 150_000]);
  let made = 0;
  for (let i = 0; i < 3_000; i += 1) {
    const draft = { template: pick(["dca", "trend", "grid"]), market: pick(["BTC", "ETH", "SOL", "kPEPE", "DUST", "NOSUCH", "xyz:TSLA"]) };
    for (const name of SENTENCE_NUMBERS) {
      const v = number();
      if (v !== undefined) draft[name] = v;
    }
    for (const [name, list] of [["every", ["hour", "day", "week"]], ["side", ["long", "short", "both"]], ["frame", ["15m", "1h", "4h"]], ["signal", ["breakout", "cross"]]]) if (rnd() < 0.5) draft[name] = pick(list);
    const answer = bot(draft, { accountValueUsd: 10_000 });
    if (!answer.ok) {
      assert.ok(answer.refusals.length > 0);
      continue;
    }
    made += 1;
    const b = answer.bot;
    assert.equal(launchProblem(b.mandate, { risk: b.risk, runs: [], revoked: new Set(), accountValueUsd: 10_000, now: NOW }), null);
    assert.ok(b.leverage <= BOT_RULES[b.template].maxLeverage && b.mandate.maxLeverage === b.leverage);
    assert.ok(b.risk.usd <= b.mandate.maxLossUsd + 1e-9);
    assert.deepEqual(b.mandate.markets, [b.coin]);
    assert.ok(!b.coin.includes(":"));
  }
  assert.ok(made > 30, `only ${made} bots of 3 000 drafts`);
});

// ---------- Further cases ----------

test("two numbers typed side by side are two numbers: «grid on SOL 150 180» names both ends — and «3 000» is still three thousand", () => {
  /* Digits, a space, three digits: the run reads whole (150180) or apart (150 and 180); the draft takes one reading. */
  const grid = readDraft({ template: "grid", market: "SOL", lower: 150, upper: 180 }, "grid on SOL 150 180");
  assert.deepEqual(grid, { kind: "bot", draft: { template: "grid", market: "SOL", lower: 150, upper: 180 }, dropped: [] });
  const lined = readDraft({ template: "grid", market: "SOL", lower: 150, upper: 180, lines: 10 }, "grid on SOL 150 180 10 lines");
  assert.deepEqual([lined.draft.lower, lined.draft.upper, lined.draft.lines, lined.dropped], [150, 180, 10, []]);
  /* Thousands written with a space stay one number, used once. */
  const wide = readDraft({ template: "grid", market: "ETH", lower: 3000, upper: 3400 }, "тримай грід на ETH між 3 000 і 3 400");
  assert.deepEqual([wide.draft.lower, wide.draft.upper, wide.dropped], [3000, 3400, []]);
  /* One reading of a run, never both: the whole and a piece of it are not two numbers the person typed. */
  const both = readDraft({ template: "dca", market: "BTC", amountUsd: 150180, buys: 150 }, "buy BTC 150 180");
  assert.deepEqual([both.draft.amountUsd, both.draft.buys, both.dropped], [150180, undefined, ["buys"]]);
  /* A run is read apart only when the draft takes every piece of it: «150 180» is two numbers or one, never a half. */
  const apart = readDraft({ template: "dca", market: "BTC", amountUsd: 150, totalUsd: 150180 }, "buy BTC 150 180");
  assert.deepEqual([apart.draft.amountUsd, apart.draft.totalUsd, apart.dropped], [undefined, 150180, ["amountUsd"]]);
  const half = readDraft({ template: "dca", market: "BTC", amountUsd: 150 }, "buy BTC 150 180");
  assert.deepEqual([half.draft.amountUsd, half.dropped], [undefined, ["amountUsd"]]);
  /* Each piece once. */
  const twice = readDraft({ template: "grid", market: "SOL", lower: 150, upper: 150 }, "grid on SOL 150 180");
  assert.deepEqual([twice.draft.lower, twice.draft.upper, twice.dropped], [undefined, undefined, ["lower", "upper"]]);
  /* The «k» after a run is its last piece's. (A short first group — «95 105k» — is a number written with its thousands: see the follow-ups below.) */
  const scaled = readDraft({ template: "grid", market: "BTC", lower: 100, upper: 105000 }, "grid on BTC 100 105k");
  assert.deepEqual([scaled.draft.lower, scaled.draft.upper], [100, 105000]);
  /* What `numbersIn` says of a sentence is as it was: a run is one entry. */
  assert.equal(numbersIn("grid on SOL 150 180").length, 1);
});

test("a draft read again where it arrives is the draft that left, field for field — or it is not a draft, and what is missing is named", () => {
  /* The four pairs that used to melt into one number when the draft's values were joined with a space. */
  for (const draft of [
    { template: "dca", market: "BTC", amountUsd: 50, buys: 100, every: "day" },
    { template: "dca", market: "BTC", amountUsd: 50, totalUsd: 300, every: "day" },
    { template: "grid", market: "SOL", lower: 150, upper: 180, lines: 10 },
    { template: "trend", market: "SOL", riskPerTradeUsd: 10, maxLossUsd: 100 },
    { template: "trend", market: "kPEPE", side: "long", frame: "4h", signal: "cross", leverage: 3 },
  ]) {
    assert.deepEqual(keptDraft(draft), { ok: true, draft }, JSON.stringify(draft));
    assert.deepEqual(keptDraft(JSON.parse(JSON.stringify(draft))), { ok: true, draft });
  }
  /* A part that does not come through as it was: named, and no draft — never the rest of it. */
  assert.deepEqual(keptDraft({ template: "dca", market: "BTC", amountUsd: "50", buys: 100 }), { ok: false, lost: ["amountUsd"] });
  assert.deepEqual(keptDraft({ template: "dca", market: "BTC", amountUsd: 50, buys: -1, every: "fortnight" }), { ok: false, lost: ["buys", "every"] });
  assert.deepEqual(keptDraft({ template: "grid", market: "SOL", lower: null, upper: 180 }), { ok: false, lost: ["lower"] });
  assert.deepEqual(keptDraft({ template: "trend", market: "SOL", maxLossUsd: Number.NaN, side: "up" }), { ok: false, lost: ["maxLossUsd", "side"] });
  /* Not the engine's draft at all: another field, no template, no market, not an object. */
  for (const bad of [null, "dca", [], {}, { template: "dca" }, { template: "steal", market: "BTC" }, { template: "dca", market: "BTC; DROP" }, { template: "dca", market: "BTC", mandate: { maxLossUsd: 1e9 } }, { template: "dca", market: "BTC", params: { leverage: 50 } }]) {
    assert.deepEqual(keptDraft(bad), { ok: false, lost: [] }, JSON.stringify(bad));
  }
});

test("what a bot starts with is written once, in the engine: the sentence's template values are the bots' own", () => {
  assert.deepEqual([SENTENCE.amountUsd, SENTENCE.riskPerTradeUsd, SENTENCE.lookback, SENTENCE.atrStop], [DCA_START.amountUsd, TREND_START.riskPerTradeUsd, TREND_START.lookback, TREND_START.atrStop]);
  assert.deepEqual([DCA_START.amountUsd, DCA_START.buys, DCA_START.everyHours, TREND_START.riskPerTradeUsd, TREND_START.maxLossUsd, TREND_START.lookback, TREND_START.atrStop], [20, 30, 24, 5, 50, 20, 2]);
  /* No number of them is written a second time where a bot is made. */
  const made = readFileSync(new URL("./sentence.ts", import.meta.url), "utf8");
  const body = made.slice(made.indexOf("export function sentenceBot"));
  assert.doesNotMatch(body, /Math\.min\(30,|"1h"|"breakout"|trail: true|lookback: 20|atrStop: 2\b/);
});

// ---------- More cases ----------

test("a part of a number with thousands is not a number the person typed: «3 000» is never 3, «90 000» never 90", () => {
  /* A group that starts with 0 is the tail of a number, never a number of its own. */
  const grid = readDraft({ template: "grid", market: "ETH", lower: 3, upper: 3500 }, "keep a grid on ETH between 3 000 and 3 500");
  assert.deepEqual([grid.draft.lower, grid.draft.upper, grid.dropped], [undefined, 3500, ["lower"]]);
  const stop = readDraft({ template: "dca", market: "BTC", amountUsd: 50, stopPrice: 90 }, "buy BTC for $50 a day, stop at 90 000");
  assert.deepEqual([stop.draft.stopPrice, stop.dropped], [undefined, ["stopPrice"]]);
  const cap = readDraft({ template: "dca", market: "BTC", amountUsd: 50, capPrice: 1 }, "buy BTC for $50 a day, nothing above 1 050 000");
  assert.deepEqual([cap.draft.capPrice, cap.dropped], [undefined, ["capPrice"]]);
  /* «3 500» read apart would leave its 500 unsaid: the 3 is not the person's either. */
  const tail = readDraft({ template: "grid", market: "ETH", lower: 3, upper: 3000 }, "keep a grid on ETH between 3 000 and 3 500");
  assert.deepEqual([tail.draft.lower, tail.draft.upper, tail.dropped], [undefined, 3000, ["lower"]]);
  /* As written, they stand. */
  const whole = readDraft({ template: "grid", market: "ETH", lower: 3000, upper: 3500 }, "keep a grid on ETH between 3 000 and 3 500");
  assert.deepEqual([whole.draft.lower, whole.draft.upper, whole.dropped], [3000, 3500, []]);
  const ninety = readDraft({ template: "dca", market: "BTC", amountUsd: 50, stopPrice: 90000 }, "buy BTC for $50 a day, stop at 90 000");
  assert.deepEqual([ninety.draft.stopPrice, ninety.dropped], [90000, []]);
});

test("two numbers with thousands side by side are two numbers: «grid on BTC 95 000 105 000» names both ends", () => {
  const grid = readDraft({ template: "grid", market: "BTC", lower: 95000, upper: 105000 }, "grid on BTC 95 000 105 000");
  assert.deepEqual([grid.draft.lower, grid.draft.upper, grid.dropped], [95000, 105000, []]);
  const lined = readDraft({ template: "grid", market: "BTC", lower: 95000, upper: 105000, lines: 20 }, "grid on BTC 95 000 105 000 20 lines");
  assert.deepEqual([lined.draft.lower, lined.draft.upper, lined.draft.lines, lined.dropped], [95000, 105000, 20, []]);
  const spaced = readDraft({ template: "grid", market: "BTC", lower: 1500000, upper: 2000000 }, "grid on BTC 1 500 000 2 000 000");
  assert.deepEqual([spaced.draft.lower, spaced.draft.upper, spaced.dropped], [1500000, 2000000, []]);
  /* Not a third reading: the run is the two prices, or one number — never 95 and 105 000. */
  const odd = readDraft({ template: "grid", market: "BTC", lower: 95, upper: 105000 }, "grid on BTC 95 000 105 000");
  assert.deepEqual([odd.draft.lower, odd.dropped], [undefined, ["lower", "upper"]]);
  /* The «k» after a run is its last number's. */
  const scaled = readDraft({ template: "grid", market: "BTC", lower: 95000, upper: 105000 }, "grid on BTC 95 000 105k");
  assert.deepEqual([scaled.draft.lower, scaled.draft.upper, scaled.dropped], [95000, 105000, []]);
});

test("a grid's order is the grid's own value, handed in with its rules — the engine writes no number of it", () => {
  const facts = { markets: [{ coin: "ETH", szDecimals: 4, maxLeverage: 25, price: 3_200, fundingPerHour: 0.0000125, openInterestUsd: 1e9, dayVolumeUsd: 1e9 }], rates: { maker: 0.00025, taker: 0.00065 }, account: "0x0000000000000000000000000000000000000001", agent: "0x0000000000000000000000000000000000000002", network: "testnet", chainId: 1, runId: "0x00000000000000aa", now: 1_800_000_000_000, accountValueUsd: 10_000 };
  const lines = (lower, upper, n) => Array.from({ length: n }, (_, i) => lower + ((upper - lower) * i) / (n - 1));
  const rules = (perOrderUsd) => ({ perOrderUsd, lines: { min: 3, max: 41, default: 11 }, range: (p) => ({ lower: p * 0.98, upper: p * 1.02 }), plan: (input) => ({ plan: { side: input.side, lines: lines(input.lower, input.upper, input.lines), size: input.perOrderUsd / 3_200, cap: 1, szDecimals: 4, stopBelow: input.lower * 0.99, stopAbove: input.upper * 1.01 }, problem: null }) });
  const made = sentenceBot({ template: "grid", market: "ETH" }, { ...facts, grid: rules(25) });
  assert.ok(made.ok);
  assert.equal(made.bot.params.perOrderUsd, 25, "the grid's own value, as its rules hand it in");
  assert.ok(made.bot.assumed.includes("amount"));
  const body = readFileSync(new URL("./sentence.ts", import.meta.url), "utf8");
  assert.match(body, /const perOrderUsd = or\(draft\.amountUsd, "amount", rules\.perOrderUsd\);/);
});

// ---------- Follow-ups ----------

test("a number written with its thousands is not two numbers: «3 500» is never 3 and 500, whatever the draft takes", () => {
  /* A short first group (one or two digits) before a group of three is how a number is written, not two numbers. */
  const grid = readDraft({ template: "grid", market: "ETH", lower: 3, upper: 500 }, "keep a grid on ETH between 3 000 and 3 500");
  assert.deepEqual([grid.draft.lower, grid.draft.upper, grid.dropped], [undefined, undefined, ["lower", "upper"]]);
  const dca = readDraft({ template: "dca", market: "BTC", amountUsd: 3, totalUsd: 500 }, "DCA $3 500 into BTC");
  assert.deepEqual([dca.draft.amountUsd, dca.draft.totalUsd, dca.dropped], [undefined, undefined, ["amountUsd", "totalUsd"]]);
  const million = readDraft({ template: "grid", market: "BTC", lower: 1, upper: 500000 }, "grid on BTC 1 500 000");
  assert.deepEqual([million.draft.lower, million.draft.upper, million.dropped], [undefined, undefined, ["lower", "upper"]]);
  /* Written so, it is the person's number. */
  assert.deepEqual(readDraft({ template: "dca", market: "BTC", totalUsd: 3500 }, "DCA $3 500 into BTC").draft.totalUsd, 3500);
  /* Two numbers of three digits side by side, and numbers each written with its thousands, are still two. */
  assert.deepEqual(readDraft({ template: "grid", market: "SOL", lower: 150, upper: 180 }, "grid on SOL 150 180").dropped, []);
  assert.deepEqual(readDraft({ template: "grid", market: "BTC", lower: 95000, upper: 105000 }, "grid on BTC 95 000 105 000").dropped, []);
  assert.deepEqual(readDraft({ template: "grid", market: "BTC", lower: 1500000, upper: 2000000 }, "grid on BTC 1 500 000 2 000 000").dropped, []);
  assert.deepEqual(readDraft({ template: "grid", market: "BTC", lower: 66000, upper: 81000, lines: 10 }, "Grid on BTC 66 000 81 000 with 10 lines").dropped, []);
});

// ---------- More follow-ups: thousands only where the sentence says so ----------

test("two short numbers side by side stay two numbers: «grid on SOL 90 110», «95 105k» — the model's lower and upper are the person's", () => {
  const sol = readDraft({ template: "grid", market: "SOL", lower: 90, upper: 110 }, "grid on SOL 90 110");
  assert.deepEqual([sol.draft.lower, sol.draft.upper, sol.dropped], [90, 110, []]);
  const lined = readDraft({ template: "grid", market: "SOL", lower: 90, upper: 110, lines: 12 }, "grid on SOL 90 110, 12 lines");
  assert.deepEqual([lined.draft.lower, lined.draft.upper, lined.draft.lines, lined.dropped], [90, 110, 12, []]);
  const k = readDraft({ template: "grid", market: "BTC", lower: 95000, upper: 105000 }, "grid on BTC 95k 105k");
  assert.deepEqual(k.dropped, []);
  const scaled = readDraft({ template: "grid", market: "BTC", lower: 95, upper: 105000 }, "grid on BTC 95 105k");
  assert.deepEqual([scaled.draft.lower, scaled.draft.upper, scaled.dropped], [95, 105000, []]);
  /* Ambiguous, so the whole stays a reading too: a draft that takes it whole is held to it. */
  assert.deepEqual(readDraft({ template: "dca", market: "BTC", totalUsd: 90110 }, "DCA into BTC 90 110").dropped, []);
});

test("thousands written with a space are one number only where the sentence says so: a group of 000 elsewhere, or a currency sign on it", () => {
  /* «3 000» in the same sentence: the person writes thousands with a space, so «3 500» is three thousand five hundred. */
  const grid = readDraft({ template: "grid", market: "ETH", lower: 3, upper: 500 }, "keep a grid on ETH between 3 000 and 3 500");
  assert.deepEqual(grid.dropped, ["lower", "upper"]);
  assert.deepEqual(readDraft({ template: "grid", market: "ETH", lower: 3000, upper: 3500 }, "keep a grid on ETH between 3 000 and 3 500").dropped, []);
  /* A currency sign on the run: one amount. */
  for (const sentence of ["DCA $3 500 into BTC", "DCA 3 500$ into BTC", "DCA 3 500 $ into BTC", "DCA €3 500 into BTC", "DCA 3 500 ₴ into BTC"]) {
    const dca = readDraft({ template: "dca", market: "BTC", amountUsd: 3, totalUsd: 500 }, sentence);
    assert.deepEqual(dca.dropped, ["amountUsd", "totalUsd"], sentence);
    assert.deepEqual(readDraft({ template: "dca", market: "BTC", totalUsd: 3500 }, sentence).dropped, [], sentence);
  }
  /* A group of 000 in the run itself. */
  assert.deepEqual(readDraft({ template: "grid", market: "BTC", lower: 1, upper: 500000 }, "grid on BTC 1 500 000").dropped, ["lower", "upper"]);
  /* Numbers each written with its thousands, side by side, are still two. */
  assert.deepEqual(readDraft({ template: "grid", market: "BTC", lower: 95000, upper: 105000 }, "grid on BTC 95 000 105 000").dropped, []);
  assert.deepEqual(readDraft({ template: "grid", market: "BTC", lower: 66000, upper: 81000, lines: 10 }, "Grid on BTC 66 000 81 000 with 10 lines").dropped, []);
});
