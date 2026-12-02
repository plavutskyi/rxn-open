import { test } from "node:test";
import assert from "node:assert/strict";

import { coarseMarks, PATH_INTERVALS, PATH_KEPT, PATH_MOST, pathOf, pathSpan } from "./path.ts";

const MIN = 60_000;
const ms = Object.fromEntries(PATH_INTERVALS);

const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

test("never finer than an hour: a line of minutes would say when the trade was made, and whose it was", () => {
  const open = Date.parse("2026-11-01T08:37:54Z");
  const close = Date.parse("2026-11-01T08:40:15Z");
  const s = pathSpan(open, close, close + HOUR, false);
  assert.equal(s.interval, "1h");
  assert.equal(s.grain, HOUR);
  assert.equal(s.start, open - 12 * HOUR);
  assert.equal(s.end, close + HOUR, "never past now");
  for (const [, ms] of PATH_INTERVALS) assert.ok(ms >= HOUR);
});

test("a long trade reads a coarser interval; a read stays small", () => {
  const open = Date.parse("2026-11-01T08:37:54Z");
  const days = pathSpan(open, open + 5 * DAY, open + 30 * DAY, false);
  assert.equal(days.interval, "1h");
  const weeks = pathSpan(open, open + 14 * DAY, open + 30 * DAY, false);
  assert.equal(weeks.interval, "4h");
  for (const span of [days, weeks]) assert.ok((span.end - span.start) / ms[span.interval] <= PATH_MOST);
});

test("a trade older than the venue keeps its candles reads the finest it still keeps — never an empty answer", () => {
  const now = Date.parse("2026-11-01T16:00:00Z");
  const openedAgo = (days) => pathSpan(now - days * DAY, now - days * DAY + 5 * MIN, now, false);
  // 5 000 candles: an hour's reaches 208 days back, four hours' 833.
  assert.equal(openedAgo(2).interval, "1h");
  assert.equal(openedAgo(100).interval, "1h");
  assert.equal(openedAgo(400).interval, "4h");
  assert.equal(openedAgo(1_000).interval, "1d");
  for (const days of [2, 100, 400]) {
    const s = openedAgo(days);
    assert.ok(s.start >= now - PATH_KEPT * ms[s.interval], `${days} days: ${s.interval} is kept that far back`);
  }
});

test("until the person shows the prices the path is the market by the day: a line of hours is a ruler for the trade", () => {
  const open = Date.parse("2026-11-01T08:37:54Z");
  const s = pathSpan(open, open + 5 * MIN, open + 30 * DAY, false, false);
  assert.equal(s.interval, "1d");
  assert.equal(s.grain, DAY);
  assert.equal(s.start, open - 12 * DAY);
  const marks = coarseMarks({ openedAt: open, entry: 1, at: open + 5 * MIN, exit: 2, state: "closed" }, DAY, false);
  assert.equal(marks.at, Date.parse("2026-11-01T00:00:00Z"));
  assert.equal(marks.exact, false);
});

test("the trade's marks stand on a candle: no finer than the path they are drawn on", () => {
  const view = { openedAt: Date.parse("2026-11-01T08:37:54.376Z"), entry: 78133, at: Date.parse("2026-11-01T08:40:15.164Z"), exit: 78098, state: "closed" };
  const marks = coarseMarks(view, HOUR, true);
  assert.equal(marks.openedAt, Date.parse("2026-11-01T08:00:00Z"));
  assert.equal(marks.at, Date.parse("2026-11-01T08:00:00Z"));
  assert.equal(marks.entry, 78133);
  assert.equal(marks.exit, 78098);
  assert.equal(marks.open, false);
  assert.equal(coarseMarks({ ...view, openedAt: null, state: "open" }, HOUR, true).openedAt, null);
  assert.equal(coarseMarks({ ...view, openedAt: null, state: "open" }, HOUR, true).open, true);
});

test("never past now — an open trade ends at the mark's time", () => {
  const open = 1_000_000_000;
  const now = open + 30 * MIN;
  const s = pathSpan(open, now, now, true);
  assert.equal(s.end, now);
  const recent = pathSpan(open, open + MIN, open + 2 * MIN, false);
  assert.equal(recent.end, open + 2 * MIN);
});

test("the path is the candles' closes, oldest first, each instant once; anything else is left out", () => {
  const body = [
    { t: 3, o: "1", h: "1", l: "1", c: "103" },
    { t: 1, c: "101" },
    { t: 2, c: "nope" },
    { t: 1, c: "101.5" },
    null,
    { t: -1, c: "1" },
  ];
  assert.deepEqual(pathOf(body), [
    { t: 1, p: 101.5 },
    { t: 3, p: 103 },
  ]);
  assert.deepEqual(pathOf({ error: "x" }), []);
});
