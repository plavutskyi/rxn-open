import { test } from "node:test";
import assert from "node:assert/strict";

import { bookSummary } from "./journal-book.ts";
import { breakMap, insightCuts, moneyLeaks, NO_RULES } from "./journal-insight.ts";
import { assetClassCuts, assetClassOf, calendarMonth, DEFAULT_WHATIF, disciplineScore, dualCurves, heatmapMatrix, mfeMaeSummary, playbookStats, practiceReadiness, tagPairs, topEdge, whatIfSimulate } from "./journal-pro.ts";
import { buildSampleJournal } from "./journal-sample.ts";

const ANCHOR = Date.UTC(2026, 10, 29, 12, 0);
const UTC = () => 0;

function toPro(s) {
  return s.trades.map((t) => ({
    id: t.id,
    coin: t.coin,
    side: t.side,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    net: t.net,
    price: t.price,
    fees: t.fees,
    funding: t.funding$,
    peak: t.peak,
    entry: t.entry,
    exit: t.exit,
    plan: t.plan ? { size: t.plan.size, lot: t.plan.lot, riskUsd: t.plan.riskUsd } : null,
    levels: t.levels,
    fills: t.fills,
    tags: [...t.note.enter, ...t.note.exit],
    playbookId: t.note.playbookId,
    processRating: t.note.rating,
  }));
}

function toInsight(s) {
  return s.trades.map((t) => ({
    id: t.id,
    coin: t.coin,
    side: t.side,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    net: t.net,
    price: t.price,
    fees: t.fees,
    feeApp: t.feeRxn,
    funding: t.funding$,
    funded: true,
    peak: t.peak,
    entry: t.entry,
    exit: t.exit,
    end: t.end,
    plan: t.plan ? { size: t.plan.size, lot: t.plan.lot, riskUsd: t.plan.riskUsd } : null,
    levels: t.levels,
    fills: t.fills,
    tags: [...t.note.enter, ...t.note.exit],
    trend: t.market.trend,
  }));
}

test("buildSampleJournal: 48 deterministic multi-asset trades with bars, MFE/MAE, leaks and positive disciplined edge", () => {
  const a = buildSampleJournal(ANCHOR);
  const b = buildSampleJournal(ANCHOR);
  assert.equal(a.trades.length, 48);
  assert.deepEqual(a.trades.map((t) => [t.id, t.net]), b.trades.map((t) => [t.id, t.net]), "deterministic");
  assert.ok(a.trades.some((t) => t.coin === "xyz:NVDA"), "includes HIP-3 stocks");
  assert.ok(a.trades.some((t) => t.coin === "xyz:GOLD"), "includes HIP-3 commodities");
  assert.ok(a.trades.every((t) => t.bars.length >= 60), "every sample trade carries ready 1m bars for instant replay");
  assert.ok(a.trades.every((t) => t.way.best !== null || t.way.worst !== null), "every sample trade has MFE/MAE");

  const ins = toInsight(a);
  const leaks = moneyLeaks(ins, UTC);
  assert.equal(leaks.need, 0, "48 trades clears leaksFrom=30");
  assert.ok(leaks.leaks.length >= 2, "surfaces real money leaks");
  const cuts = insightCuts(ins, UTC);
  assert.equal(cuts.count, 48);
});

test("disciplineScore, practiceReadiness and dualCurves: disciplined equity beats actual when rules were broken", () => {
  const sample = buildSampleJournal(ANCHOR);
  const trades = toPro(sample);
  const broke = breakMap(toInsight(sample), NO_RULES, UTC);
  assert.ok(broke.size > 0, "sample includes rule breaks (moved stops & adds past plan)");

  const disc = disciplineScore(trades, broke);
  assert.ok(disc.score !== null && disc.score >= 0 && disc.score <= 100);
  assert.ok(disc.brokenCount === broke.size);
  assert.ok(disc.stopMovedCount > 0);

  const curves = dualCurves(trades, broke);
  assert.equal(curves.points.length, 48);
  assert.ok(curves.disciplined > curves.net, "skipping broken trades raises cumulative result");
  assert.ok(curves.gross > curves.net, "gross before fees exceeds net after fees");
  assert.ok(curves.maxDrawdown <= 0);
  assert.ok(curves.rCount > 20);

  const ready = practiceReadiness(trades, broke);
  assert.equal(ready.total, 4);
  assert.equal(ready.gates[0].done, true, "48 >= 20 trades");
  assert.equal(ready.gates[2].done, false, "stop was moved on sample trades");
});

test("topEdge, whatIfSimulate, heatmapMatrix, mfeMaeSummary, tagPairs, assetClassCuts, calendarMonth, playbookStats", () => {
  const sample = buildSampleJournal(ANCHOR);
  const trades = toPro(sample);
  const broke = breakMap(toInsight(sample), NO_RULES, UTC);

  const edge = topEdge(trades, UTC);
  assert.ok(edge !== null && edge.net > 0 && edge.count >= 3, "identifies positive strongest edge");

  const sim = whatIfSimulate(trades, broke, UTC, { ...DEFAULT_WHATIF, skipAfterLoss: true, skipAddedLoser: true, skipWorstHour: true });
  assert.ok(sim.simNet > sim.actualNet, "what-if removing leaks improves PnL");
  assert.ok(sim.droppedCount > 0 && sim.keptCount + sim.droppedCount === trades.length);
  assert.equal(sim.curve.length, trades.length);

  const capped = whatIfSimulate(trades, broke, UTC, { skipBroken: false, skipAfterLoss: false, skipAddedLoser: false, skipWorstHour: false, capLossUsd: 20 });
  assert.ok(capped.cappedCount > 0 && capped.simNet > capped.actualNet);

  const hm = heatmapMatrix(trades, UTC);
  assert.equal(hm.cells.length, 7 * 24);
  assert.equal(hm.sessions.length, 4);
  assert.equal(hm.sessions.reduce((a, s) => a + s.count, 0), trades.length);

  const ways = Object.fromEntries(sample.trades.map((t) => [t.id, t.way]));
  const mm = mfeMaeSummary(trades, ways);
  assert.equal(mm.points.length, 48);
  assert.ok(mm.avgMfe !== null && mm.avgMae !== null && mm.avgEfficiency !== null);

  const pairs = tagPairs(trades);
  assert.ok(pairs.length > 0 && pairs[0].count >= 2);

  assert.equal(assetClassOf("BTC"), "crypto");
  assert.equal(assetClassOf("xyz:NVDA"), "hip3");
  const classes = assetClassCuts(trades);
  assert.equal(classes.length, 2);

  const sum = bookSummary(sample.trades.map((t) => ({ coin: t.coin, closedAt: t.closedAt, net: t.net, fees: t.fees, funding: t.funding$ })), UTC);
  const cal = calendarMonth({ year: 2026, month: 10, days: sum.days, trades, broke, offset: UTC });
  assert.ok(cal.weeks.length >= 4 && cal.weeks.every((w) => w.cells.length === 7));
  assert.ok(cal.tradeCount > 0 && cal.maxAbsDay > 0);

  const pbs = playbookStats(
    [
      { id: "pb-breakout", name: "Breakout", tag: "breakout", rules: ["Volume spike"] },
      { id: "pb-trend", name: "Trend", tag: "trend", rules: ["HTF aligned"] },
    ],
    trades,
  );
  assert.equal(pbs.length, 2);
  assert.ok(pbs[0].count > 0 && pbs[0].profitFactor !== null);
});
