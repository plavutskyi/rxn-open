// The bots page's board — seven days of each bot, the four tiles over them, how long each has run — and the
// new grid's sums: «Auto», the dollars an order an investment comes to, a test said against the investment.
import assert from "node:assert/strict";
import test from "node:test";

import { BOARD, boardTiles, botSeries, GRID_AUTO, gridAuto, gridOrderUsd, resultParts, runFor, shareOf, shareOfFree, testShares } from "./bot-board.ts";

const H = 3_600_000;
const D = 24 * H;
const NOW = Date.UTC(2026, 10, 17, 12);

const bot = (over = {}) => ({ id: "b", state: "running", startedAt: NOW - 2 * D, inUsd: 500, maxLossUsd: 50, net: 0, rows: [], complete: true, ...over });

test("a bot younger than the window counts from nothing: what it made is its result now, whole", () => {
  const b = bot({ startedAt: NOW - 2 * D, net: 12.5, rows: [{ t: NOW - D, pnl: 4 }, { t: NOW - H, pnl: 6 }] });
  const s = botSeries(b, NOW);
  assert.equal(s.from, b.startedAt);
  assert.equal(s.sinceStart, false);
  assert.equal(s.profit, 12.5);
  assert.equal(s.points.length, BOARD.points);
  assert.deepEqual(s.points[0], [b.startedAt, 0], "the curve starts at nothing on its start");
  assert.deepEqual(s.points.at(-1), [NOW, 12.5], "and ends on its result now, at the mark");
});

test("an older bot counts from seven days ago: its result now less what it had realised then", () => {
  const b = bot({ startedAt: NOW - 20 * D, net: 30, rows: [{ t: NOW - 15 * D, pnl: 10 }, { t: NOW - 8 * D, pnl: 5 }, { t: NOW - 3 * D, pnl: 8 }] });
  const s = botSeries(b, NOW);
  assert.equal(s.from, NOW - BOARD.windowMs);
  assert.equal(s.profit, 30 - 15);
  assert.equal(s.points[0][1], 0);
  assert.equal(s.points.at(-1)[1], 15);
  /* Along the way: what was realised by each moment, from the window's own start. */
  const mid = s.points.find(([t]) => t > NOW - 3 * D);
  assert.equal(mid[1], 8);
});

test("rows that no longer reach back: the bot counts from its own start and says so — never a guessed start", () => {
  const b = bot({ startedAt: NOW - 20 * D, net: -7, rows: [{ t: NOW - D, pnl: -3 }], complete: false });
  const s = botSeries(b, NOW);
  assert.equal(s.sinceStart, true);
  assert.equal(s.from, b.startedAt);
  assert.equal(s.profit, -7, "a loss said as large as it is");
  /* Younger than the window, rows cut or not, it counts from its start anyway: nothing to say. */
  assert.equal(botSeries(bot({ complete: false, net: 3 }), NOW).sinceStart, false);
});

test("a loss is said as large as a gain, and a bad figure counts as nothing", () => {
  assert.equal(botSeries(bot({ net: -4.2 }), NOW).profit, -4.2);
  assert.equal(botSeries(bot({ net: Number.NaN }), NOW).profit, 0);
  const s = botSeries(bot({ net: 1, rows: [{ t: NOW - H, pnl: Number.POSITIVE_INFINITY }] }), NOW, BOARD.windowMs, 3);
  assert.ok(s.points.every(([, v]) => Number.isFinite(v)));
  assert.equal(botSeries(bot(), NOW, BOARD.windowMs, 0).points.length, 2, "two points at least");
});

test("the tiles: running and paused, the money in them, seven days of all, the sum of their loss limits", () => {
  const bots = [
    bot({ id: "g1", inUsd: 1500, maxLossUsd: 150, net: 42.1 }),
    bot({ id: "g2", inUsd: 1200, maxLossUsd: 120, net: 31.6 }),
    bot({ id: "d", inUsd: 750, maxLossUsd: 75, net: 12.5, startedAt: NOW - 30 * D, rows: [{ t: NOW - 10 * D, pnl: 2.5 }] }),
    bot({ id: "c", state: "paused", inUsd: 700, maxLossUsd: 70, net: -4.2 }),
  ];
  const tiles = boardTiles(bots, NOW);
  assert.equal(tiles.running, 3);
  assert.equal(tiles.paused, 1);
  assert.equal(tiles.inUsd, 4150);
  assert.equal(tiles.worstUsd, 415);
  assert.equal(Math.round(tiles.profit * 100) / 100, Math.round((42.1 + 31.6 + (12.5 - 2.5) - 4.2) * 100) / 100);
  assert.equal(tiles.sinceStart, false);
  assert.equal(boardTiles([bot({ startedAt: NOW - 20 * D, complete: false })], NOW).sinceStart, true);
  assert.deepEqual(boardTiles([], NOW), { running: 0, paused: 0, stopping: 0, inUsd: 0, profit: 0, net: 0, realised: 0, unrealised: 0, worstUsd: 0, sinceStart: false });
});

test("three numbers, never one: what the bots closed and what they hold at the mark, said apart beside their sum", () => {
  /* A grid whose closed pairs made $14 while what it holds is $9 under: +$5 whole — the pairs never hide the fall. */
  assert.deepEqual(resultParts(5, -9), { realised: 14, unrealised: -9, total: 5 });
  assert.deepEqual(resultParts(-3.5), { realised: -3.5, unrealised: 0, total: -3.5 }, "nothing held: all of it closed");
  assert.deepEqual(resultParts(Number.NaN, Number.POSITIVE_INFINITY), { realised: 0, unrealised: 0, total: 0 }, "a bad figure counts as nothing");
  const tiles = boardTiles([bot({ id: "g", net: 5, unrealised: -9 }), bot({ id: "d", net: 12, unrealised: 20 }), bot({ id: "c", net: -2 })], NOW);
  assert.equal(tiles.net, 15);
  assert.equal(tiles.unrealised, 11);
  assert.equal(tiles.realised, 4);
  assert.equal(tiles.realised + tiles.unrealised, tiles.net, "the two parts add up to the whole");
});

test("a bot whose stop is on its way is not counted as running: it is counted apart", () => {
  const tiles = boardTiles([bot({ id: "a" }), bot({ id: "b", state: "stopping" }), bot({ id: "c", state: "paused" })], NOW);
  assert.equal(tiles.running, 1);
  assert.equal(tiles.paused, 1);
  assert.equal(tiles.stopping, 1);
});

test("funding paid before the window is not the window's: a row with its time counts where it came", () => {
  /* A grid 30 days old: $20 of funding received 20 days ago, $1 of it inside the window; its result now holds both. */
  const b = bot({ startedAt: NOW - 30 * D, net: 21 + 5, rows: [{ t: NOW - 20 * D, pnl: 20 }, { t: NOW - 2 * D, pnl: 1 }] });
  const s = botSeries(b, NOW);
  assert.equal(s.sinceStart, false);
  assert.equal(s.profit, 6);
});

test("how long a bot has run, in whole days, hours and minutes", () => {
  assert.deepEqual(runFor(NOW - (3 * D + 4 * H + 7 * 60_000), NOW), { days: 3, hours: 4, minutes: 7 });
  assert.deepEqual(runFor(NOW + H, NOW), { days: 0, hours: 0, minutes: 0 }, "a clock ahead is no negative time");
  assert.equal(shareOf(42.1, 1500).toFixed(4), "0.0281");
  assert.equal(shareOf(5, 0), 0);
});

test("«Auto» holds where the price has been, keeps the price inside, and fits lines that pay their fees", () => {
  const closes = Array.from({ length: GRID_AUTO.hours }, (_, i) => 63_000 + 1_500 * Math.sin(i / 9));
  const auto = gridAuto({ closes, price: 63_662, makerRate: 0.00025 });
  assert.ok(auto);
  assert.ok(auto.lower < 63_662 * (1 - GRID_AUTO.edge) + 1e-6 && auto.upper > 63_662 * (1 + GRID_AUTO.edge) - 1e-6);
  assert.ok(auto.lower > 61_500 && auto.upper < 64_500, "the spikes at the ends are left out");
  const step = (auto.upper - auto.lower) / (auto.lines - 1) / auto.lower;
  assert.ok(step >= GRID_AUTO.minStep - 1e-9, "every step at least the least step");
  assert.ok(auto.lines >= GRID_AUTO.linesMin && auto.lines <= GRID_AUTO.linesMax);
  /* A still market: never narrower than the least width. */
  const flat = gridAuto({ closes: Array(50).fill(100), price: 100, makerRate: 0.0002 });
  assert.ok(Math.abs((flat.upper - flat.lower) / 100 - GRID_AUTO.minWidth) < 1e-9);
  /* A wild one: never wider than the most. */
  const wild = gridAuto({ closes: [10, 400, 50, 300, 90, 120], price: 100, makerRate: 0.0002 });
  assert.ok(Math.abs((wild.upper - wild.lower) / 100 - GRID_AUTO.maxWidth) < 1e-9);
  assert.ok(wild.lower < 100 && wild.upper > 100);
  /* Dear fees: the step widens, so fewer lines. */
  assert.ok(gridAuto({ closes, price: 63_662, makerRate: 0.002 }).lines < auto.lines);
  assert.equal(gridAuto({ closes: [], price: 1, makerRate: 0 }), null);
  assert.equal(gridAuto({ closes: [1, 2], price: 0, makerRate: 0 }), null);
});

test("an investment comes to the dollars an order whose every opening order, filled at once, holds no more margin", () => {
  const lines = [61_000, 61_250, 61_500, 61_750, 62_000, 62_250];
  for (const side of ["long", "short"]) {
    for (const leverage of [1, 3, 10]) {
      const perOrder = gridOrderUsd({ side, lines, investmentUsd: 1_500, leverage, szDecimals: 5 });
      /* As the grid lays its size out: from the lowest line, raised to the lot. */
      const lot = 1e5;
      const size = Math.ceil((perOrder / lines[0]) * lot - 1e-9) / lot;
      const opening = side === "long" ? lines.slice(0, -1) : lines.slice(1);
      const margin = (size * opening.reduce((a, b) => a + b, 0)) / leverage;
      assert.ok(margin <= 1_500 + 1e-6, `${side} ${leverage}×: ${margin}`);
      assert.ok(margin > 1_500 - (opening.reduce((a, b) => a + b, 0) / lot / leverage) - 1, `${side} ${leverage}×: within a lot of it`);
    }
  }
  assert.equal(gridOrderUsd({ side: "long", lines, investmentUsd: 0, leverage: 3, szDecimals: 5 }), 0);
  assert.equal(gridOrderUsd({ side: "long", lines, investmentUsd: 100, leverage: 1, szDecimals: 0 }), 0, "not one whole coin fits");
  assert.equal(gridOrderUsd({ side: "long", lines: [1], investmentUsd: 100, leverage: 1, szDecimals: 2 }), 0);
});

test("a share of what is free, and a test said against the investment", () => {
  assert.equal(shareOfFree(5_390, 0.25), 1_347);
  assert.equal(shareOfFree(5_390, 1), 5_390);
  assert.equal(shareOfFree(5_390, 2), 5_390, "never more than is free");
  assert.equal(shareOfFree(-1, 0.5), 0);
  const said = testShares({ net: 63, maxDrawdown: 46.5 }, 1_500);
  assert.equal(said.result, 0.042);
  assert.equal(said.drop, -0.031);
  assert.deepEqual(testShares({ net: -30, maxDrawdown: 0 }, 0), { result: 0, drop: -0 });
});

test("a closed pair after both fees, as a share of its buy: the least of the grid's steps, known from its lines alone", async () => {
  const { gridStepNet } = await import("./bot-board.ts");
  const net = gridStepNet([100, 101, 102.5], 0.00025);
  assert.ok(Math.abs(net - (1 - 0.00025 * 201) / 100) < 1e-12, "the narrower step is the least");
  assert.ok(gridStepNet([100, 100.03], 0.00025) < 0, "a step that pays more in fees than it makes is below zero");
  assert.equal(gridStepNet([100], 0.00025), null);
  assert.equal(gridStepNet([0, 1], 0.00025), null);
});
