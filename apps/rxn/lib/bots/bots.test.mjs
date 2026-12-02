// The bots page — its switch, the move of /bots it lets go, and its table and tiles from what Demo keeps.
import assert from "node:assert/strict";
import test from "node:test";

import { ALIASES } from "../aliases.ts";
import { gridPlan, gridStart } from "../trading/algo/grid.ts";
import { boardOf, coinTaken, gridOutside, marketName, typeCounts } from "./board.ts";
import { gridPresets, gridTestScore } from "../../engine/grid-presets.ts";
import { bestPreset, barsEvery, customTest, CUSTOM_DAYS, leveragesOn, NEW_GRID, newGridOf, NOMINAL_USD, presetCard, presetCards, presetRange, probeOf } from "./grid-new.ts";
import { HOME_COINS, HOME_DAYS, HOME_PRESET, homeReady, readyHref } from "./home.ts";
import { aliasesWithBotsPage, botsPageOn, botsPageSwitchOf, BOTS_PAGE_SWITCH } from "./switch.ts";

const H = 3_600_000;
const D = 24 * H;
const NOW = Date.UTC(2026, 10, 17, 12);

test("the switch: on only by its word, off unset, and a word that is neither reads as off", () => {
  assert.equal(BOTS_PAGE_SWITCH, "RXN_BOTS_PAGE");
  for (const word of ["1", "true", "YES", " on "]) assert.equal(botsPageSwitchOf(word), true, word);
  for (const word of [undefined, "", "0", "false", "No", "off"]) assert.equal(botsPageSwitchOf(word), false, String(word));
  assert.equal(botsPageSwitchOf("enabled"), null);
  assert.equal(botsPageOn({}), false);
  assert.equal(botsPageOn({ RXN_BOTS_PAGE: "enabled" }), false);
  assert.equal(botsPageOn({ RXN_BOTS_PAGE: "on" }), true);
});

test("off, /bots keeps moving to the terminal's Bots; on, the page stands there and every other move stays", () => {
  assert.deepEqual(aliasesWithBotsPage(ALIASES, {}), ALIASES);
  const on = aliasesWithBotsPage(ALIASES, { RXN_BOTS_PAGE: "on" });
  assert.ok(!on.some((a) => /(^|\/)bots$/.test(a.source)), "no move of /bots nor of /uk/bots");
  const dropped = ALIASES.filter((a) => !on.includes(a));
  assert.ok(dropped.length > 1 && dropped.every((a) => a.destination.endsWith("/trade?tab=bots")), "only the moves of /bots go");
  assert.ok(on.some((a) => a.source === "/predict") && on.some((a) => a.source === "/blog/:path+"));
});

/* A long BTC grid 61 000 … 66 000, 21 lines, $40 an order, as Demo keeps it. */
const { plan } = gridPlan({ side: "long", lower: 61_000, upper: 66_000, lines: 21, spacing: "arithmetic", perOrderUsd: 40, cap: null, szDecimals: 5 }, 63_500);
const grid = (over = {}) => ({ id: "g", coin: "BTC", plan, slots: gridStart(plan), leverage: 3, maxLoss: 150, floor: 10, startedAt: NOW - 3 * D, state: "running", end: null, endedAt: null, realised: 0, pairs: 0, fills: 0, fees: 0, funding: 0, outside: 0, final: null, ...over });
const dca = (over = {}) => ({
  kind: "dca",
  id: "d",
  coin: "HYPE",
  status: "running",
  startedAt: NOW - 6 * D,
  leverage: 1,
  mandate: { maxLossUsd: 75 },
  params: { coin: "HYPE", szDecimals: 2, amountUsd: 50, everyHours: 6, buys: 10, dipSteps: 2, dipShare: 0.03, dipMultiplier: 1, priceCap: 40, stopLine: 30 },
  rows: [{ time: NOW - 2 * D, pnl: 4, key: "a" }],
  realised: 5,
  funding: 0.4,
  fees: 1.4,
  final: null,
  ...over,
});
const input = (over = {}) => ({ grids: {}, bots: {}, ledger: [], carried: { realised: 0, fees: 0, funding: 0, liquidations: 0, trades: 0 }, marks: {}, results: {}, maxLeverage: { BTC: 40 }, makerRate: 0.00025, now: NOW, ...over });

test("a grid's line: its rule, side and money from its own arithmetic, its seven days from the journal on its market", () => {
  const ledger = [
    { id: "1", coin: "BTC", t: NOW - 2 * D, what: "limit", side: "buy", price: "62000", size: "0.0007", fee: "0.01", realised: "0", worst: false, after: "0.0007", leverage: 3 },
    { id: "2", coin: "BTC", t: NOW - D, what: "limit", side: "sell", price: "62250", size: "0.0007", fee: "0.01", realised: "0.175", worst: false, after: "0", leverage: 3 },
    { id: "3", coin: "ETH", t: NOW - D, what: "market", side: "buy", price: "1800", size: "1", fee: "1", realised: "-50", worst: false, after: "1", leverage: 3 },
  ];
  const { lines, tiles } = boardOf(input({ grids: { BTC: grid({ realised: 0.175, fees: 0.02, pairs: 1, fills: 2 }) }, ledger, marks: { BTC: 63_500 }, results: { "grid:BTC": { net: 0.155, unrealised: 0 } } }));
  assert.equal(lines.length, 1);
  const [line] = lines;
  assert.equal(line.type, "grid");
  assert.equal(line.side, "long");
  assert.deepEqual(line.rule, { kind: "grid", lower: 61_000, upper: 66_000, lines: 21, follows: false });
  assert.ok(line.inUsd > 0, "the margin its orders put up");
  assert.equal(line.maxLossUsd, 150);
  assert.ok(Math.abs(line.net - 0.155) < 1e-9, "realised less fees, nothing held");
  assert.ok(Math.abs(line.realised - 0.155) < 1e-9 && line.unrealised === 0, "nothing held: all of it closed");
  assert.equal(line.leverage, 3);
  assert.equal(line.where, "demo");
  assert.equal(line.outside, false, "63 500 is inside 61 000 … 66 000");
  assert.ok(Math.abs(line.profit - line.net) < 1e-9, "younger than seven days: its result whole");
  assert.equal(line.points.at(-1)[1], line.profit);
  assert.deepEqual(line.runs, { days: 3, hours: 0, minutes: 0 });
  assert.equal(tiles.running, 1);
  assert.equal(tiles.worstUsd, 150);
});

test("a journal cut after the grid began: it counts from its start, and says so", () => {
  const old = grid({ startedAt: NOW - 20 * D, realised: 3, fees: 1 });
  const ledger = [{ id: "9", coin: "BTC", t: NOW - D, what: "limit", side: "sell", price: "62250", size: "0.0007", fee: "0.01", realised: "0.17", worst: false, after: "0", leverage: 3 }];
  const cut = { realised: 2.8, fees: 1, funding: 0, liquidations: 0, trades: 1_000 };
  const [line] = boardOf(input({ grids: { BTC: old }, ledger, carried: cut, marks: { BTC: 63_500 } })).lines;
  assert.equal(line.sinceStart, true);
  assert.equal(line.profit, line.net);
  const [whole] = boardOf(input({ grids: { BTC: old }, ledger, marks: { BTC: 63_500 } })).lines;
  assert.equal(whole.sinceStart, false, "nothing cut: the journal holds it whole");
});

test("a DCA's line: its result as the page counted it, its budget as the money in it, its rows for seven days", () => {
  /* The page hands each bot's result by its own totals (`botTotals`): here realised 5, 20 coins from 35 at 36, funding, fees. */
  const { lines, tiles } = boardOf(input({ bots: { HYPE: dca() }, marks: { HYPE: 36 }, results: { "bot:HYPE": { net: 5 + 20 + 0.4 - 1.4, unrealised: 20 } } }));
  const [line] = lines;
  assert.equal(line.type, "dca");
  assert.equal(line.side, "long");
  assert.deepEqual(line.rule, { kind: "dca", amountUsd: 50, everyHours: 6, dipShare: 0.03 });
  assert.equal(line.inUsd, 10 * 50 + 2 * 50, "every scheduled buy and every dip, at 1×");
  assert.ok(Math.abs(line.net - (5 + 20 + 0.4 - 1.4)) < 1e-9, "realised, the position at the mark, funding, fees");
  /* Three numbers: what it closed (5 + 0.4 − 1.4), what it holds at the mark (+20), the two together. */
  assert.ok(Math.abs(line.realised - 4) < 1e-9);
  assert.equal(line.unrealised, 20);
  assert.ok(Math.abs(tiles.net - line.net) < 1e-9 && tiles.unrealised === 20 && Math.abs(tiles.realised - 4) < 1e-9);
  assert.equal(line.leverage, 1);
  assert.equal(boardOf(input({ bots: { HYPE: dca() } })).lines[0].net, 5 + 0.4 - 1.4, "without the page's count: realised, funding, fees");
  assert.equal(tiles.inUsd, line.inUsd);
  /* A paused bot is counted apart; a stopped one is history. */
  const two = boardOf(input({ bots: { HYPE: dca({ status: "paused" }), SOL: dca({ coin: "SOL", status: "stopped" }) }, marks: { HYPE: 36 } }));
  assert.equal(two.lines.length, 1);
  assert.equal(two.tiles.paused, 1);
  assert.equal(two.tiles.running, 0);
});

test("several bots on several coins at once: listed grids first, each its own line; the filter counts them by type", () => {
  const eth = gridPlan({ side: "short", lower: 1_700, upper: 1_900, lines: 17, spacing: "arithmetic", perOrderUsd: 30, cap: null, szDecimals: 4 }, 1_800).plan;
  const { lines, tiles } = boardOf(
    input({
      grids: { BTC: grid(), ETH: grid({ id: "g2", coin: "ETH", plan: eth, slots: gridStart(eth), maxLoss: 120, startedAt: NOW - D }) },
      bots: { HYPE: dca() },
      marks: { BTC: 63_500, ETH: 1_800, HYPE: 36 },
    }),
  );
  assert.deepEqual(lines.map((l) => [l.type, l.market, l.side]), [["grid", "BTC", "long"], ["grid", "ETH", "short"], ["dca", "HYPE", "long"]]);
  assert.equal(tiles.running, 3);
  assert.equal(tiles.worstUsd, 150 + 120 + 75);
  assert.deepEqual(typeCounts(lines), [{ type: "grid", count: 2 }, { type: "dca", count: 1 }]);
});

test("a grid out of its range: its mark under its lowest line or over its highest — a mark not known is not", () => {
  assert.equal(gridOutside(61_000, 66_000, 60_999), true);
  assert.equal(gridOutside(61_000, 66_000, 66_001), true);
  assert.equal(gridOutside(61_000, 66_000, 61_000), false, "on its line it is inside");
  for (const mark of [null, undefined, 0, Number.NaN]) assert.equal(gridOutside(61_000, 66_000, mark), false, String(mark));
  /* A grid that waits outside its range says so; a paused one is paused, not out of range. */
  const [out] = boardOf(input({ grids: { BTC: grid() }, marks: { BTC: 70_000 } })).lines;
  assert.equal(out.outside, true);
  const [paused] = boardOf(input({ grids: { BTC: grid({ state: "paused" }) }, marks: { BTC: 70_000 } })).lines;
  assert.equal(paused.outside, false);
});

test("one coin, one bot: a coin is taken by its grid, its bot, or two legs holding it", () => {
  assert.equal(coinTaken("BTC", { BTC: grid() }, {}), true);
  assert.equal(coinTaken("BTC", { BTC: grid({ state: "stopped" }) }, {}), false);
  assert.equal(coinTaken("HYPE", {}, { HYPE: dca() }), true);
  assert.equal(coinTaken("ETH", {}, { BTC: { kind: "legs", coin: "BTC", other: "ETH", status: "running" } }), true);
  assert.equal(coinTaken("SOL", { BTC: grid() }, { HYPE: dca() }), false);
  assert.equal(marketName("xyz:NVDA"), "NVDA");
});

/* ----------------------------------------------------------------------------------------------- the new grid -- */


/** 90 days of hourly candles ending now: a slow swing around 64 000 with a faster wobble on it. */
const HOURS = 90 * 24;
const HISTORY_BARS = Array.from({ length: HOURS }, (_, i) => {
  const c = 64_000 * (1 + 0.1 * Math.sin((i / HOURS) * Math.PI * 3) + 0.012 * Math.sin(i / 5));
  return { t: NOW - (HOURS - i) * H, o: c, h: c * 1.003, l: c * 0.997, c };
});
const HISTORY = { bars: HISTORY_BARS, funding: HISTORY_BARS.map((b) => ({ t: b.t, rate: 0.00001 })) };
const PRICE = HISTORY_BARS.at(-1).c;
const TERMS = { price: PRICE, szDecimals: 5, maxLeverage: 40, makerRate: 0.00025, presets: gridPresets({ bars: HISTORY_BARS, step: H, price: PRICE, makerRate: 0.00025 }) };
const RUN = { follows: false, makerRate: 0.00025, takerRate: 0.0007, maxLeverage: 40 };

test("the new grid: a ready grid lays the range around the price and its lines; the investment is the most margin it holds", () => {
  const g = newGridOf({ ...NEW_GRID, investment: "1,500", leverage: 3 }, TERMS);
  assert.equal(g.problem, null);
  assert.equal(NEW_GRID.preset, "month", "a month's ready grid until the person picks another");
  assert.ok(g.lower < PRICE && g.upper > PRICE);
  assert.equal(g.prices.length, g.lines);
  assert.equal(g.plan.side, "long");
  assert.ok(g.preview.margin <= 1_500 + 1e-6, `margin ${g.preview.margin}`);
  assert.ok(g.preview.margin > 1_400, "and not far under it");
  assert.ok(g.stepRange.min > 0 && g.stepRange.max >= g.stepRange.min, "a closed pair pays its fees");
  assert.equal(g.thin, false);
  assert.equal(g.maxLoss, g.preview.maxLoss, "the grid's own loss limit while no stop of the person's");
  assert.deepEqual(presetRange(TERMS, "month"), { lower: g.lower, upper: g.upper, lines: g.lines });
  /* While the history is read there is no range yet; with none for the period, 2 % around the price. */
  assert.equal(newGridOf({ ...NEW_GRID, investment: "1500" }, { ...TERMS, presets: null }).problem, "HISTORY");
  const bare = presetRange({ ...TERMS, presets: { week: null, month: null, quarter: null } }, "month");
  assert.ok(bare.lower < PRICE && bare.upper > PRICE && Math.abs(bare.upper / PRICE - 1.02) < 0.001);
});

test("the new grid: typed range and spacing, short side, a stop of one's own; nothing starts without money, the minimum starts", () => {
  const typedOne = newGridOf({ ...NEW_GRID, preset: null, side: "short", lower: "61000", upper: "66000", lines: 21, investment: "1200", leverage: 5, stopLoss: true, maxLoss: "90" }, { ...TERMS, price: 63_662 });
  assert.equal(typedOne.problem, null);
  assert.equal(typedOne.plan.side, "short");
  assert.deepEqual([typedOne.plan.lines[0], typedOne.plan.lines.at(-1)], [61_000, 66_000]);
  assert.equal(typedOne.maxLoss, 90);
  const geometric = newGridOf({ ...NEW_GRID, preset: null, lower: "61000", upper: "66000", lines: 21, spacing: "geometric", investment: "1200" }, { ...TERMS, price: 63_662 });
  assert.ok(geometric.stepRange.max - geometric.stepRange.min < typedOne.stepRange.max - typedOne.stepRange.min, "equal-% steps alike");
  assert.equal(newGridOf({ ...NEW_GRID, stopLoss: true, maxLoss: "", investment: "1500" }, TERMS).problem, "LOSS");
  /* The grid's one loss rule — to the cent, a dollar at least; under it the grid is refused, never raised. */
  for (const under of ["0", "0.42", "0.994"]) {
    const g = newGridOf({ ...NEW_GRID, stopLoss: true, maxLoss: under, investment: "1500" }, TERMS);
    assert.deepEqual([g.problem, g.maxLoss], ["LOSS", null], `a stop at ${under}`);
  }
  assert.equal(newGridOf({ ...NEW_GRID, stopLoss: true, maxLoss: "1", investment: "1500" }, TERMS).maxLoss, 1);
  assert.equal(newGridOf({ ...NEW_GRID, stopLoss: true, maxLoss: "12.346", investment: "1500" }, TERMS).maxLoss, 12.35, "to the cent, not to the dollar");
  assert.equal(newGridOf({ ...NEW_GRID, investment: "" }, TERMS).problem, "NO_AMOUNT");
  assert.equal(newGridOf({ ...NEW_GRID, investment: "20", leverage: 1 }, TERMS).problem, "BELOW_MINIMUM");
  assert.equal(newGridOf({ ...NEW_GRID, preset: null, lower: "66000", upper: "61000", investment: "1500" }, TERMS).problem, "RANGE");
  assert.equal(newGridOf({ ...NEW_GRID, preset: null, lower: "64000", upper: "66000", investment: "1500" }, { ...TERMS, price: 63_000 }).problem, "OUTSIDE");
  assert.equal(newGridOf({ ...NEW_GRID, leverage: 50, investment: "1500" }, TERMS).leverage, 40, "never past the market's maximum");
  /* The minimum the screen says starts; a cent under it does not. */
  for (const side of ["long", "short"])
    for (const leverage of [1, 3, 10]) {
      const { minimum } = newGridOf({ ...NEW_GRID, side, leverage, investment: "" }, TERMS);
      assert.equal(newGridOf({ ...NEW_GRID, side, leverage, investment: String(minimum) }, TERMS).problem, null, `${side} ${leverage}× at ${minimum}`);
      assert.equal(newGridOf({ ...NEW_GRID, side, leverage, investment: String(Math.round((minimum - 0.01) * 100) / 100) }, TERMS).problem, "BELOW_MINIMUM");
    }
});

test("before the money: the figures and the test are counted on a nominal amount, the liquidation the same at any", () => {
  const none = newGridOf({ ...NEW_GRID, leverage: 10, investment: "" }, TERMS);
  const probe = probeOf({ ...NEW_GRID, leverage: 10, investment: "" }, TERMS, none);
  assert.equal(probe.problem, null);
  assert.equal(probe.investment, NOMINAL_USD);
  const typedOne = newGridOf({ ...NEW_GRID, leverage: 10, investment: "5000" }, TERMS);
  assert.equal(probeOf({ ...NEW_GRID, leverage: 10, investment: "5000" }, TERMS, typedOne), typedOne, "a typed amount is its own probe");
  assert.ok(probe.preview.liquidation > 0 && Math.abs(probe.preview.liquidation / typedOne.preview.liquidation - 1) < 0.01, "where it is liquidated does not hang on the amount");
});

test("the ready grids as cards: each tested over its own period, as it would run, a short grid on its own side", () => {
  const cards = presetCards({ ...NEW_GRID, investment: "" }, TERMS, HISTORY, RUN);
  for (const id of ["week", "month", "quarter"]) {
    const card = cards[id];
    assert.ok(card && card.test, id);
    assert.equal(card.grid.problem, null, `${id}: counted on the nominal amount`);
    assert.equal(card.test.days, { week: 7, month: 30, quarter: 90 }[id]);
    assert.ok(Number.isFinite(card.test.result) && card.test.drop <= 0 && card.test.pairs >= 0, id);
  }
  assert.ok(cards.quarter.grid.upper - cards.quarter.grid.lower > cards.week.grid.upper - cards.week.grid.lower, "three months wider than a week");
  const short = presetCards({ ...NEW_GRID, side: "short", investment: "" }, TERMS, HISTORY, RUN);
  assert.equal(short.month.grid.plan.side, "short");
  assert.notDeepEqual(short.month.test, cards.month.test);
  /* The range moving with the price is tested as it runs: its own bot, its own figures. */
  const follows = presetCards({ ...NEW_GRID, investment: "" }, TERMS, HISTORY, { ...RUN, follows: true });
  assert.ok(follows.month.test);
  /* No history yet: cards with their grids, no tests; a period the history does not cover: no card. */
  assert.equal(presetCards(NEW_GRID, TERMS, null, RUN).week.test, null);
  assert.equal(presetCards(NEW_GRID, { ...TERMS, presets: { ...TERMS.presets, quarter: null } }, HISTORY, RUN).quarter, null);
  /* A range of one's own: the last 30 days. */
  const own = newGridOf({ ...NEW_GRID, preset: null, lower: String(Math.round(PRICE * 0.95)), upper: String(Math.round(PRICE * 1.05)), lines: 21, investment: "1500" }, TERMS);
  assert.equal(customTest(own, { ...RUN, spacing: "arithmetic" }, HISTORY).days, CUSTOM_DAYS);
});

test("until the person picks a side, each ready grid plays both and takes the one that did better against its worst drop", () => {
  /* Three months of a fall from 83 000 to 64 000 with a swing on it: the ranges stand around today's price. */
  const fall = Array.from({ length: HOURS }, (_, i) => {
    const c = (83_000 - (19_000 * i) / (HOURS - 1)) * (1 + 0.01 * Math.sin(i / 4));
    return { t: NOW - (HOURS - i) * H, o: c, h: c * 1.003, l: c * 0.997, c };
  });
  const price = fall.at(-1).c;
  const terms = { ...TERMS, price, presets: gridPresets({ bars: fall, step: H, price, makerRate: 0.00025 }) };
  const history = { bars: fall, funding: [] };
  const auto = presetCards({ ...NEW_GRID, investment: "" }, terms, history, RUN, "auto");
  const long = presetCards({ ...NEW_GRID, investment: "" }, terms, history, RUN, "long");
  const short = presetCards({ ...NEW_GRID, investment: "" }, terms, history, RUN, "short");
  let best = null;
  for (const id of ["week", "month", "quarter"]) {
    const card = auto[id];
    assert.ok(card.test && long[id].test && short[id].test, id);
    const wins = gridTestScore(long[id].test) >= gridTestScore(short[id].test) ? "long" : "short";
    assert.equal(card.side, wins, id);
    assert.deepEqual(card.test, (wins === "long" ? long : short)[id].test, "its figures are its side's own");
    assert.equal(card.grid.plan.side, wins);
    if (!best || gridTestScore(card.test) > gridTestScore(auto[best].test)) best = id;
  }
  assert.equal(bestPreset(auto), best, "the screen opens on the best of them");
  /* The person's side: every card on it, whatever it did. */
  assert.ok(Object.values(long).every((card) => card.side === "long"));
  /* Nothing to test yet: the cards stand on the screen's side, untested. */
  const waiting = presetCards({ ...NEW_GRID, side: "short" }, terms, null, RUN, "auto");
  assert.equal(waiting.month.side, "short");
  assert.equal(waiting.month.test, null);
  assert.equal(bestPreset(waiting), null);
});

test("the bots page's ready grids: a month around the price on the popular coins, the new grid's own card, its address", () => {
  assert.deepEqual(HOME_COINS, ["BTC", "ETH", "SOL"]);
  assert.equal(HOME_PRESET, "month");
  assert.equal(HOME_DAYS, 30);
  /* Thirty days of the history, as the page reads them. */
  const month = { bars: HISTORY.bars.slice(-30 * 24), funding: HISTORY.funding.slice(-30 * 24) };
  const run = { follows: false, makerRate: 0.00025, takerRate: 0.0007 };
  const card = homeReady(month, { price: PRICE, szDecimals: 5, maxLeverage: 40 }, run);
  assert.ok(card && card.test, "tested over its own month");
  assert.equal(card.preset.id, "month");
  assert.equal(card.test.days, 30);
  assert.ok(card.grid.lower < PRICE && PRICE < card.grid.upper, "the price inside its range");
  assert.equal(card.grid.leverage, NEW_GRID.leverage);
  /* The same card the new grid shows: one ready grid, on the side that did better against its worst drop. */
  const terms = { ...TERMS, presets: gridPresets({ bars: month.bars, step: H, price: PRICE, makerRate: 0.00025 }) };
  const same = presetCard("month", { ...NEW_GRID, investment: "" }, terms, month, { ...run, maxLeverage: 40 }, "auto");
  assert.equal(card.side, same.side);
  assert.deepEqual(card.test, same.test);
  /* A market whose maximum is under the new grid's leverage: its maximum. */
  assert.equal(homeReady(month, { price: PRICE, szDecimals: 5, maxLeverage: 2 }, run).grid.leverage, 2);
  /* No price, or history short of the month: no card. */
  assert.equal(homeReady(month, { price: null, szDecimals: 5, maxLeverage: 40 }, run), null);
  assert.equal(homeReady({ bars: month.bars.slice(-10 * 24), funding: [] }, { price: PRICE, szDecimals: 5, maxLeverage: 40 }, run), null);
  assert.equal(readyHref("BTC", card), `/bots/new/grid?coin=BTC&preset=month&side=${card.side}&leverage=3`);
  assert.equal(readyHref("xyz:NVDA", card).split("&")[0], "/bots/new/grid?coin=xyz%3ANVDA");
});

test("the leverages offered stop at the market's maximum; candles put together for the chart", () => {
  assert.deepEqual(leveragesOn(40), [1, 2, 3, 5, 10]);
  assert.deepEqual(leveragesOn(3), [1, 2, 3]);
  assert.deepEqual(leveragesOn(0), [1]);
  const bars = Array.from({ length: 7 }, (_, i) => ({ t: i, o: 10 + i, h: 12 + i, l: 9 + i, c: 11 + i }));
  assert.deepEqual(barsEvery(bars, 3), [
    { t: 0, o: 10, h: 14, l: 9, c: 13 },
    { t: 3, o: 13, h: 17, l: 12, c: 16 },
    { t: 6, o: 16, h: 18, l: 15, c: 17 },
  ]);
});

/* ------------------------------------------------------------------------------------------- the handoff -- */

test("a start handed to the terminal: read once a page, gone from the tab, nothing taken that is not whole or is stale", async () => {
  const { forgetHandoff, HANDOFF_KEY, HANDOFF_MS, leaveHandoff, parseHandoff, takeHandoff } = await import("./handoff.ts");
  const kept = new Map();
  const store = { getItem: (k) => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
  const grid = { coin: "BTC", side: "short", lower: "61000", upper: "66000", lines: 21, spacing: "geometric", perOrder: "71.42", leverage: 3, maxLoss: "1.42", stops: true, follow: false };
  forgetHandoff();
  leaveHandoff(store, { algo: "grid", where: "live", grid }, NOW);
  const note = takeHandoff(store, NOW + 1_000);
  assert.deepEqual(note, { at: NOW, algo: "grid", where: "live", grid });
  assert.equal(kept.has(HANDOFF_KEY), false, "gone from the tab");
  assert.deepEqual(takeHandoff(store, NOW + 2_000), note, "the page's other reader gets the same");
  forgetHandoff();
  assert.equal(parseHandoff({ at: NOW, algo: "grid", where: "live" }, NOW + HANDOFF_MS + 1), null, "stale");
  assert.equal(parseHandoff({ at: NOW, algo: "twap", where: "live" }, NOW), null, "TWAP is no bot");
  assert.equal(parseHandoff({ at: NOW, algo: "dca", where: "elsewhere" }, NOW), null);
  assert.deepEqual(parseHandoff({ at: NOW, algo: "dca", where: "practice", grid: { coin: 1 } }, NOW), { at: NOW, algo: "dca", where: "practice", grid: null });
  assert.equal(takeHandoff(null, NOW), null, "no storage, no note");
  /* A grid that does not name its side or whether its range moves is no grid: the panel never guesses either. */
  const { side: _side, ...noSide } = grid;
  assert.equal(parseHandoff({ at: NOW, algo: "grid", where: "live", grid: noSide }, NOW).grid, null);
  assert.equal(parseHandoff({ at: NOW, algo: "grid", where: "live", grid: { ...grid, side: "neutral" } }, NOW).grid, null);
  const { follow: _follow, ...noFollow } = grid;
  assert.equal(parseHandoff({ at: NOW, algo: "grid", where: "live", grid: noFollow }, NOW).grid, null);
  assert.deepEqual(parseHandoff({ at: NOW, algo: "grid", where: "live", grid }, NOW).grid, grid, "short, a stop to the cent, its range fixed: as shown");
  /* Its spacing: a note from before it was said lays equal-$ lines, as the panel does by default; a word that is neither is no grid. */
  const { spacing: _spacing, ...noSpacing } = grid;
  assert.equal(parseHandoff({ at: NOW, algo: "grid", where: "live", grid: noSpacing }, NOW).grid.spacing, "arithmetic");
  assert.equal(parseHandoff({ at: NOW, algo: "grid", where: "live", grid: { ...grid, spacing: "log" } }, NOW).grid, null);
});

/* ------------------------------------------------------------------------------------- the live board -- */

test("with real money: grids, the autopilot's runs and the copies, each with what it holds at the mark; TWAP is none of them", async () => {
  const { liveBoardOf, liveCoinTaken, leaderName } = await import("./live-board.ts");
  const liveGrid = { coin: "BTC", plan, slots: gridStart(plan), leverage: 3, maxLoss: 150, startedAt: NOW - 3 * D, state: "running", realised: 4, outside: 0, funding: 0.2, fees: 1.2, follow: null };
  const dcaRun = {
    runId: "r1",
    bot: "dca",
    coin: "HYPE",
    params: { coin: "HYPE", szDecimals: 2, amountUsd: 50, everyHours: 6, buys: 10, dipSteps: 0, dipShare: 0.03, dipMultiplier: 1, priceCap: 40, stopLine: 30 },
    leverage: 1,
    status: "running",
    startedAt: NOW - 2 * D,
    maxLossUsd: 75,
    /* After every fee, with its funding: what its fills and funding came to. */
    realised: -0.5,
    /* 10 HYPE at 35 by its own count. */
    held: { coins: 10, entry: 35 },
    rows: [{ t: NOW - D, pnl: -0.5 }],
  };
  const trendRun = { ...dcaRun, runId: "r2", bot: "trend", coin: "ETH", params: { sides: "both", mode: "breakout", lookback: 20, frame: "1h", leverage: 3, maxNotionalUsd: 3_000 }, held: { coins: -1, entry: 3_000 }, realised: 0, rows: [], status: "stopping" };
  const copy = { runId: "c1", leader: "0x1234567890abcdef1234567890abcdef12345678", name: null, status: "running", closing: false, startedAt: NOW - D, coins: ["SOL"], budgetUsd: 250, maxLossUsd: 25, netUsd: -3.5, realisedUsd: 1.5, rows: [] };
  const over = { ...dcaRun, runId: "r9", coin: "AVAX", status: "stopped" };
  const board = liveBoardOf({ grids: [liveGrid, { ...liveGrid, coin: "SOL", state: "stopped" }], runs: [dcaRun, trendRun, over], copies: [copy], marks: { BTC: 63_500, HYPE: 38, ETH: 2_900 }, maxLeverage: { BTC: 40 }, makerRate: 0.00025, now: NOW });
  assert.deepEqual(board.lines.map((l) => l.id), ["grid:BTC", "dca:r1", "trend:r2", "copy:c1"], "an ended grid and an ended run are not here");
  const [g, d, tr, c] = board.lines;
  assert.equal(g.side, "long");
  assert.ok(g.inUsd > 0);
  assert.equal(Math.round(g.profit * 100) / 100, 3, "the grid's realised, funding and fees: nothing held yet");
  /* 10 HYPE at 35 marked at 38: +30 on top of what it realised. */
  assert.equal(d.profit, 29.5);
  assert.deepEqual([d.realised, d.unrealised, d.net, d.leverage, d.where], [-0.5, 30, 29.5, 1, "browser"], "closed, held at the mark, the two together");
  assert.equal(tr.leverage, 3);
  assert.equal(d.inUsd, 500);
  /* Short 1 ETH from 3 000, marked at 2 900: +100 — a Trend that is stopping is counted apart. */
  assert.equal(tr.profit, 100);
  assert.equal(tr.side, "both");
  assert.equal(tr.inUsd, 1_000);
  assert.equal(c.type, "copy");
  assert.equal(c.profit, -3.5);
  assert.deepEqual([c.realised, c.unrealised, c.leverage], [1.5, -5, null], "a copy's books: closed +1.5, open −5 at the mark");
  assert.equal(g.unrealised, 0, "a grid that holds nothing yet");
  assert.equal(Math.round((board.tiles.realised + board.tiles.unrealised) * 1e9), Math.round(board.tiles.net * 1e9));
  assert.equal(c.inUsd, 250);
  assert.deepEqual(c.rule, { kind: "copy", leader: "0x1234…5678" });
  assert.equal(board.tiles.running, 3);
  assert.equal(board.tiles.stopping, 1);
  assert.equal(board.tiles.worstUsd, 150 + 75 + 75 + 25);
  /* One position a coin: a live grid, a run or a copy takes it. */
  const all = { grids: [liveGrid], runs: [dcaRun], copies: [copy] };
  assert.equal(liveCoinTaken("BTC", all), true);
  assert.equal(liveCoinTaken("HYPE", all), true);
  assert.equal(liveCoinTaken("SOL", all), true);
  assert.equal(liveCoinTaken("ETH", all), false);
  assert.equal(liveCoinTaken("AVAX", { grids: [], runs: [over], copies: [] }), false, "a run that ended holds the coin no more");
  assert.equal(leaderName("  Atlas ", "0xabc"), "Atlas");
});

test("«Stop all» with real money says «stopped» only for what its store shows over — and names what is not, after its wait", async () => {
  const { handles, stopEverything } = await import("./live-state.ts");
  const line = (id, type, ref) => ({ id, type, ref, coin: ref, market: ref, state: "running" });
  const asked = [];
  /* The grid on BTC stops; the one on ETH never says it is over. */
  const grids = { BTC: "running", ETH: "running" };
  handles.grid = { stop: async (coin) => (asked.push(`grid:${coin}`), coin === "BTC" && (grids[coin] = "stopped")), over: (coin) => grids[coin] === "stopped", reread: async () => {} };
  /* The autopilot's sweep stops every run. */
  const runs = { r1: "running" };
  handles.pilot = { stop: async () => {}, stopAll: async () => (asked.push("sweep"), (runs.r1 = "stopped"), { ok: true, kept: 0, detail: null }), over: (id) => runs[id] === "stopped" };
  const copies = { c1: "running" };
  handles.copy = { stop: (id) => (asked.push(`copy:${id}`), (copies[id] = "stopped")), over: (id) => copies[id] === "stopped" };
  const lines = [line("grid:BTC", "grid", "BTC"), line("grid:ETH", "grid", "ETH"), line("dca:r1", "dca", "r1"), line("copy:c1", "copy", "c1")];
  const out = await stopEverything(lines, 10, async () => {});
  assert.deepEqual(asked, ["grid:BTC", "grid:ETH", "copy:c1", "sweep"], "the grids by their own stop, the copies, then the sweep of Hyperliquid's list");
  assert.deepEqual(out, { stopped: 3, left: ["grid:ETH"], detail: null });
  /* A sweep that could not read the list to its end: said, not taken for «stopped». */
  grids.ETH = "stopped";
  runs.r1 = "running";
  handles.pilot = { ...handles.pilot, stopAll: async () => ({ ok: false, kept: 0, detail: "unread" }) };
  const again = await stopEverything([line("dca:r1", "dca", "r1")], 10, async () => {});
  assert.deepEqual(again, { stopped: 0, left: ["dca:r1"], detail: "unread" });
  handles.grid = handles.pilot = handles.copy = null;
});

test("«Stop all» with real money stops RXN's own TWAPs and trailing stops of the account too — first, before the bots", async () => {
  const { handles, stopEverything } = await import("./live-state.ts");
  const asked = [];
  handles.own = { stopAll: () => void asked.push("own") };
  const copies = { c1: "running" };
  handles.copy = { stop: (id) => (asked.push(`copy:${id}`), (copies[id] = "stopped")), over: (id) => copies[id] === "stopped" };
  const out = await stopEverything([{ id: "copy:c1", type: "copy", ref: "c1", coin: "ETH", market: "ETH", state: "running" }], 10, async () => {});
  assert.deepEqual(asked, ["own", "copy:c1"]);
  assert.deepEqual(out, { stopped: 1, left: [], detail: null });
  handles.own = handles.copy = null;
});

test("«Stop» asks about the position: kept, or a grid's closed at the market only once the grid is over", async () => {
  const { canCloseLine, handles, stopLine } = await import("./live-state.ts");
  const line = (id, type, ref) => ({ id, type, ref, coin: ref, market: ref, state: "running" });
  const asked = [];
  const grids = { BTC: "running" };
  let reads = 0;
  /* Its orders leave Hyperliquid's list only on the second read after its stop. */
  handles.grid = {
    stop: async (coin) => void asked.push(`stop:${coin}`),
    over: (coin) => reads >= 2 && grids[coin] !== "running-forever",
    reread: async () => void (reads += 1),
    close: async (coin) => (asked.push(`close:${coin}:${reads}`), true),
  };
  handles.pilot = { stop: async (id) => void asked.push(`run:${id}`), stopAll: async () => ({ ok: true, kept: 0, detail: null }), over: () => true };
  const grid = line("grid:BTC", "grid", "BTC");
  const run = line("dca:r1", "dca", "r1");
  assert.equal(canCloseLine(grid), true);
  assert.equal(canCloseLine(run), false, "a run's coins may sit beside the person's own: closed in the terminal");
  assert.deepEqual(await stopLine(grid, true, 1_000, async () => {}), { stopped: true, closed: true });
  assert.deepEqual(asked, ["stop:BTC", "close:BTC:2"], "the close goes after the grid is over, never before");
  /* Kept: its orders off, nothing closed. */
  asked.length = 0;
  assert.deepEqual(await stopLine(grid, false), { stopped: true, closed: null });
  assert.deepEqual(asked, ["stop:BTC"]);
  /* A run is stopped; its position is not this page's to close. */
  asked.length = 0;
  assert.deepEqual(await stopLine(run, true), { stopped: true, closed: null });
  assert.deepEqual(asked, ["run:r1"]);
  /* A grid never confirmed over: nothing is closed. */
  asked.length = 0;
  reads = 0;
  grids.BTC = "running-forever";
  assert.deepEqual(await stopLine(grid, true, 5, async () => {}), { stopped: false, closed: false });
  assert.ok(!asked.some((a) => a.startsWith("close")), "no close while an order of it may rest");
  /* A build that cannot close here: «Close at market» is not offered. */
  handles.grid = { stop: async () => {}, over: () => true, reread: async () => {} };
  assert.equal(canCloseLine(grid), false);
  handles.grid = handles.pilot = handles.copy = null;
});
