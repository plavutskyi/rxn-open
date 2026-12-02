import { test } from "node:test";
import assert from "node:assert/strict";

import { afterLost, asksOf, closedBefore, coveredOf, LEAGUE_HISTORY, lostOf, mergeRows, readOf, rowsIn, widened } from "./league-history.ts";

/**
 * The Demo league's own history: what to ask Hyperliquid for, what an answer lets a span claim, what is lost
 * for good once Hyperliquid's last 5 000 candles no longer reach back, and how kept rows and an answer make one series.
 */

const H = 3_600_000;
const START = Date.UTC(2026, 8, 21);
const rows = (from, n, step = H) => Array.from({ length: n }, (_, i) => ({ t: from + i * step, c: i }));

test("only a candle that closed, and settled a moment, may be kept", () => {
  const at = Date.UTC(2026, 10, 13, 14, 7);
  assert.equal(closedBefore(at, H), Date.UTC(2026, 10, 13, 14), "the 13:00 candle closed at 14:00 and is in; the 14:00 one is open");
  assert.equal(closedBefore(Date.UTC(2026, 10, 13, 14, 1), H), Date.UTC(2026, 10, 13, 13), "a minute after the close: not yet settled");
  assert.equal(closedBefore(Date.UTC(2026, 10, 13, 14, 7), 4 * H), Date.UTC(2026, 10, 13, 12), "four-hour candles: the 08:00 one");
  assert.equal(LEAGUE_HISTORY.settleMs, 120_000);
});

test("what to ask for: the whole window with nothing kept; then only the head before the span and the tail after it", () => {
  const window = { from: START, to: START + 100 * H };
  assert.deepEqual(asksOf(window, null), [window]);
  assert.deepEqual(asksOf(window, { from: START, to: START + 100 * H, lost: null }), [], "all kept: nothing to ask");
  assert.deepEqual(asksOf(window, { from: START, to: START + 90 * H, lost: null }), [{ from: START + 90 * H, to: START + 100 * H }], "the tail");
  assert.deepEqual(asksOf(window, { from: START + 10 * H, to: START + 100 * H, lost: null }), [{ from: START, to: START + 10 * H }], "a head the window gained");
  // A span that ends before the window starts is asked from its own end: the span stays one stretch.
  assert.deepEqual(asksOf({ from: START + 50 * H, to: START + 60 * H }, { from: START, to: START + 40 * H, lost: null }), [{ from: START + 40 * H, to: START + 60 * H }]);
  assert.deepEqual(asksOf({ from: START, to: START }, null), [], "an empty window");
});

test("an answer's rows: inside the ask, once each, oldest first", () => {
  const got = [{ t: START + 2 * H }, { t: START - H }, { t: START }, { t: START + 2 * H, other: true }, { t: START + 5 * H }];
  assert.deepEqual(rowsIn(got, { from: START, to: START + 5 * H }), [{ t: START }, { t: START + 2 * H }]);
});

test("a span claims to the ask's end only when the answer reaches its last candle — an answer that stops short is asked again from there", () => {
  const ask = { from: START, to: START + 10 * H };
  assert.deepEqual(coveredOf(ask, rows(START, 10), H, null), ask);
  // Hyperliquid's own hole inside: still the whole ask.
  assert.deepEqual(coveredOf(ask, [...rows(START, 3), ...rows(START + 4 * H, 6)], H, null), ask);
  // An answer that ends at 06:00 of ten hours: just past its last row, so the next run asks from 06:00 on.
  const short = coveredOf(ask, rows(START, 7), H, null);
  assert.deepEqual(short, { from: START, to: START + 6 * H + 1 });
  assert.deepEqual(asksOf({ from: START, to: START + 10 * H }, { ...short, lost: null }), [{ from: START + 6 * H + 1, to: START + 10 * H }]);
  assert.equal(coveredOf(ask, [], H, null), null, "nothing came back: nothing claimed");
  assert.deepEqual(coveredOf(ask, [], H, ask.to), ask, "unless all of it is lost");
  // Funding settles a few milliseconds past the hour: the last hour's row is in.
  assert.deepEqual(coveredOf(ask, rows(START + 76, 10), H, null), ask);
});

test("lost for good: an ask from before Hyperliquid's last 5 000 candles whose answer starts later", () => {
  const now = START + 6_000 * H;
  const oldest = now - 5_000 * H;
  // Still within: a candle missing at the start is Hyperliquid's own hole, not lost.
  assert.equal(lostOf({ from: oldest, to: now }, rows(oldest + H, 10), now, H), null);
  assert.equal(lostOf({ from: oldest - 1_000 * H, to: now }, rows(oldest, 5_000), now, H), oldest, "the thousand hours before it are lost");
  assert.equal(lostOf({ from: oldest - 10 * H, to: oldest - 5 * H }, [], now, H), oldest - 5 * H, "all of it");
  assert.equal(lostOf({ from: oldest - 10 * H, to: now }, rows(oldest - 10 * H, 10), now, H), null, "an answer that starts where it was asked loses nothing");
  assert.equal(lostOf({ from: START, to: now }, [], now, H, null), null, "funding has no horizon");
});

test("a span only widens: start earlier, end later, a lost stretch later — and a head that does not touch it changes nothing", () => {
  const span = { from: START + 10 * H, to: START + 20 * H, lost: null };
  assert.deepEqual(widened(null, { from: START, to: START + 5 * H }, null), { from: START, to: START + 5 * H, lost: null });
  assert.deepEqual(widened(span, { from: START + 20 * H, to: START + 30 * H }, null), { from: START + 10 * H, to: START + 30 * H, lost: null });
  assert.deepEqual(widened(span, { from: START, to: START + 10 * H }, START + 3 * H), { from: START, to: START + 20 * H, lost: START + 3 * H });
  assert.deepEqual(widened(span, { from: START, to: START + 6 * H + 1 }, null), span, "a head that stopped short: asked again");
  assert.deepEqual(widened({ ...span, lost: START + 15 * H }, { from: START + 20 * H, to: START + 30 * H }, START + 12 * H), { from: START + 10 * H, to: START + 30 * H, lost: START + 15 * H }, "the later lost stretch stays");
});

test("kept rows and an answer: a time kept stands; with nothing kept that reaches back, Hyperliquid alone", () => {
  assert.deepEqual(mergeRows([{ t: 2, v: "kept" }, { t: 1, v: "kept" }], [{ t: 2, v: "new" }, { t: 3, v: "new" }]), [{ t: 1, v: "kept" }, { t: 2, v: "kept" }, { t: 3, v: "new" }]);
  const window = { from: START, to: START + 100 * H };
  assert.deepEqual(readOf(window, null), { kept: null, ask: window });
  assert.deepEqual(readOf(window, { from: START + H, to: START + 50 * H, lost: null }), { kept: null, ask: window }, "a span that starts late");
  assert.deepEqual(readOf(window, { from: START, to: START + 50 * H, lost: null }), { kept: { from: START, to: START + 50 * H }, ask: { from: START + 50 * H, to: START + 100 * H } });
  assert.deepEqual(readOf(window, { from: START - H, to: START + 100 * H, lost: null }), { kept: { from: START, to: START + 100 * H }, ask: null }, "all of it kept: Hyperliquid not asked");
  assert.deepEqual(afterLost(rows(START, 5), START + 3 * H).map((r) => r.t), [START + 3 * H, START + 4 * H]);
  assert.equal(afterLost(rows(START, 5), null).length, 5);
});

/**
 * The league's year, hour by hour: Hyperliquid gives its last 5 000 candles, a job keeps what closed — and sometimes does
 * not run for days. A run asks only what is not kept; kept rows never move; the series read back is Hyperliquid's own.
 */
test("a year of runs, some missed: every candle kept once, the series read back is Hyperliquid's own, and a gap is filled while Hyperliquid has it", () => {
  const truth = rows(START, 9_000).filter((r) => r.t !== START + 777 * H);
  const venue = (now) => (ask) => truth.filter((r) => r.t >= ask.from && r.t < ask.to && r.t >= Math.floor(now / H) * H - 5_000 * H && r.t + H <= now);
  const kept = new Map();
  let span = null;
  let asked = 0;
  const run = (now) => {
    for (const ask of asksOf({ from: START, to: closedBefore(now, H) }, span)) {
      asked += 1;
      const got = rowsIn(venue(now)(ask), ask);
      const lost = lostOf(ask, got, now, H);
      for (const r of got) if (!kept.has(r.t)) kept.set(r.t, r);
      const covered = coveredOf(ask, got, H, lost);
      if (covered) span = widened(span, covered, lost);
    }
  };
  const runs = [];
  // Hourly at :07, except a week off in the spring and three days in the summer.
  for (let now = START + 1_300 * H + 7 * 60_000; now < START + 8_900 * H; now += H) if (!(now > START + 3_000 * H && now < START + 3_168 * H) && !(now > START + 6_000 * H && now < START + 6_072 * H)) runs.push(now);
  for (const now of runs) run(now);
  run(runs.at(-1)); // again: nothing new
  const last = runs.at(-1);
  assert.equal(span.from, START);
  assert.equal(span.to, closedBefore(last, H));
  assert.equal(span.lost, null, "nothing lost: every gap was asked while Hyperliquid had it");
  const series = [...kept.values()].sort((a, b) => a.t - b.t);
  assert.deepEqual(series, truth.filter((r) => r.t < span.to), "every candle, Hyperliquid's own hole and all — once");
  assert.ok(asked <= runs.length + 1, `one ask a run at most (${asked})`);
  // Read at the next hour: what was kept, then Hyperliquid for the one candle after.
  const hour = Math.floor(last / H) * H + H;
  const plan = readOf({ from: START, to: hour - H + 1 }, span);
  assert.deepEqual(plan.ask, { from: span.to, to: hour - H + 1 });
  const read = mergeRows(series.filter((r) => r.t >= plan.kept.from && r.t < plan.kept.to), venue(hour + 60_000)(plan.ask));
  assert.deepEqual(read, truth.filter((r) => r.t + H <= hour), "the same series Hyperliquid would give, were it to give it all");
});

test("a job that stops for longer than Hyperliquid keeps: the stretch it could not get is lost, and nothing before it makes a record", () => {
  const truth = rows(START, 12_000);
  const now0 = START + 1_400 * H;
  const venue = (now) => (ask) => truth.filter((r) => r.t >= ask.from && r.t < ask.to && r.t >= Math.floor(now / H) * H - 5_000 * H && r.t + H <= now);
  let span = null;
  const kept = [];
  const run = (now) => {
    for (const ask of asksOf({ from: START, to: closedBefore(now, H) }, span)) {
      const got = rowsIn(venue(now)(ask), ask);
      const lost = lostOf(ask, got, now, H);
      kept.push(...got);
      const covered = coveredOf(ask, got, H, lost);
      if (covered) span = widened(span, covered, lost);
    }
  };
  run(now0);
  const later = now0 + 6_000 * H;
  run(later);
  const oldest = Math.floor(later / H) * H - 5_000 * H;
  assert.equal(span.lost, oldest, "lost up to the oldest candle Hyperliquid still gives");
  assert.equal(afterLost(mergeRows(kept, []), span.lost)[0].t, oldest, "the series read back starts after it: no replay from the start");
});
