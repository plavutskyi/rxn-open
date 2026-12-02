import { test } from "node:test";
import assert from "node:assert/strict";
import { computeJournalStats, inferOutcomeClass } from "./outcome-journal.ts";

const NOW = Date.parse("2026-11-30T16:00:00.000Z");
const DAY = 86_400_000;

test("inferOutcomeClass preserves known classes and classifies off-list titles cleanly", () => {
  assert.equal(inferOutcomeClass("sports", "Anything"), "sports");
  assert.equal(inferOutcomeClass(null, "BTC above $95,000 at 18:00 UTC"), "crypto");
  assert.equal(inferOutcomeClass("other", "Arsenal vs Chelsea"), "sports");
  assert.equal(inferOutcomeClass(undefined, "FOMC rate cut in Dec"), "economics");
  assert.equal(inferOutcomeClass("", "Gold above $4,400"), "markets");
  assert.equal(inferOutcomeClass(null, "Unknown custom market"), "other");
});

test("computeJournalStats calculates honest KPIs, 35-day calendar, category edge, and calibration", () => {
  const openItems = [
    {
      key: "hl:c1000",
      title: "BTC above $92,000",
      cls: "crypto",
      side: "Yes",
      shares: 200,
      costUsd: 100,
      valueUsd: 118,
      unrealizedPnl: 18,
      entryChance: 0.5,
    },
    {
      key: "hl:c1001",
      title: "Arsenal vs Chelsea",
      cls: "sports",
      side: "Arsenal",
      shares: 50,
      costUsd: 30,
      valueUsd: 26,
      unrealizedPnl: -4,
      entryChance: 0.6,
    },
  ];

  const settledItems = [
    {
      key: "hl:c900",
      title: "ETH above $3,100",
      cls: "crypto",
      side: "Yes",
      won: true,
      known: true,
      costUsd: 40,
      broughtUsd: 100,
      resultUsd: 60,
      entryChance: 0.4,
      settledAt: NOW - DAY,
    },
    {
      key: "hl:c901",
      title: "SOL above $220",
      cls: "crypto",
      side: "Yes",
      won: false,
      known: true,
      costUsd: 35,
      broughtUsd: 0,
      resultUsd: -35,
      entryChance: 0.35,
      settledAt: NOW - DAY,
    },
    {
      key: "hl:c902",
      title: "Lakers vs Celtics",
      cls: "sports",
      side: "Lakers",
      won: true,
      known: true,
      costUsd: 80,
      broughtUsd: 100,
      resultUsd: 20,
      entryChance: 0.8,
      settledAt: NOW - 3 * DAY,
    },
    {
      key: "hl:c903",
      title: "Unknown history fill",
      cls: "markets",
      side: "Yes",
      won: false,
      known: false,
      costUsd: null,
      broughtUsd: null,
      resultUsd: null,
      entryChance: null,
      settledAt: NOW - 4 * DAY,
    },
  ];

  const stats = computeJournalStats(openItems, settledItems, NOW);
  assert.equal(stats.openCount, 2);
  assert.equal(stats.openValueUsd, 144);
  assert.equal(stats.exposureUsd, 130);
  assert.equal(stats.unrealizedUsd, 14);
  assert.equal(stats.maxPayoutUsd, 250);

  assert.equal(stats.settledCount, 4);
  assert.equal(stats.knownSettledCount, 3);
  assert.equal(stats.wins, 2);
  assert.equal(stats.losses, 2);
  assert.equal(stats.winRate, 0.5);
  assert.equal(stats.realizedUsd, 45);
  assert.equal(stats.netTotalUsd, 59);
  assert.ok(stats.roiPct !== null && Math.abs(stats.roiPct - (59 / 285) * 100) < 0.01);

  assert.equal(stats.dailyCalendar.length, 35);
  const yesterday = stats.dailyCalendar[33];
  assert.equal(yesterday.day, "2026-11-29");
  assert.equal(yesterday.count, 2);
  assert.equal(yesterday.wins, 1);
  assert.equal(yesterday.netUsd, 25);

  const cryptoCat = stats.categoryEdge.find((c) => c.cls === "crypto");
  assert.ok(cryptoCat);
  assert.equal(cryptoCat.count, 2);
  assert.equal(cryptoCat.wins, 1);
  assert.equal(cryptoCat.netUsd, 25);

  const midLow = stats.calibration.find((b) => b.id === "midLow");
  assert.ok(midLow);
  assert.equal(midLow.count, 2);
  assert.equal(midLow.actualWinRate, 0.5);
  assert.ok(Math.abs(midLow.avgImplied - 0.375) < 0.001);

  const high = stats.calibration.find((b) => b.id === "high");
  assert.ok(high);
  assert.equal(high.count, 1);
  assert.equal(high.actualWinRate, 1);
});

test("computeJournalStats handles empty account without NaN", () => {
  const empty = computeJournalStats([], [], NOW);
  assert.equal(empty.openCount, 0);
  assert.equal(empty.winRate, null);
  assert.equal(empty.roiPct, null);
  assert.equal(empty.dailyCalendar.length, 35);
  assert.equal(empty.categoryEdge.length, 0);
});
