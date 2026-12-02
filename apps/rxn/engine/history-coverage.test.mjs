import assert from "node:assert/strict";
import test from "node:test";

import { HOUR_MS } from "./funding.ts";
import { coverageOf, coveredShare, hourlyGaps, mergeGaps, readWireCoverage, settlementGaps, unpackGaps, wireCoverage } from "./history-coverage.ts";

const H = HOUR_MS;
const AT = 500_000 * H;

test("hours with nothing read are a gap; a chain without holes has none", () => {
  assert.deepEqual(hourlyGaps([AT, AT + H, AT + 2 * H]), []);
  /* 10:00 and 13:00 read, 11:00 and 12:00 not: the hours they paid for, 10:00 … 12:00, are the gap. */
  assert.deepEqual(hourlyGaps([AT + 10 * H, AT + 13 * H]), [[AT + 10 * H, AT + 12 * H]]);
});

test("8-hour settlements: a missing one is a gap, a switch to 4 hours is not", () => {
  const rows = (pairs) => pairs.map(([hours, intervalHours]) => ({ time: AT + hours * H, intervalHours }));
  assert.deepEqual(settlementGaps(rows([[0, 8], [8, 8], [12, 4], [16, 4]])), []);
  assert.deepEqual(settlementGaps(rows([[0, 8], [8, 8], [24, 8]])), [[AT + 8 * H, AT + 16 * H]]);
});

test("coverage starts with the interval the first settlement paid for and ends at the last", () => {
  const coverage = coverageOf([{ time: AT + 8 * H, intervalHours: 8 }, { time: AT + 16 * H, intervalHours: 8 }, { time: AT + 40 * H, intervalHours: 8 }]);
  assert.deepEqual(coverage, { from: AT, to: AT + 40 * H, gaps: [[AT + 16 * H, AT + 32 * H]] });
  assert.deepEqual(coverageOf([]), { from: null, to: null, gaps: [] });
  /* A window of 48 h ending at the last settlement: 40 h before it is not recorded, 16 h are a gap. */
  assert.equal(coveredShare(coverage, 48 * H, AT + 40 * H), 24 / 48);
  assert.equal(coveredShare({ from: null, to: null, gaps: [] }, 24 * H, AT), 0);
});

test("gaps merged where they touch, empty ones dropped", () => {
  assert.deepEqual(mergeGaps([[5, 9], [1, 3], [3, 4], [8, 12], [20, 20]]), [[1, 4], [5, 12]]);
});

test("a coverage travels in hours and comes back the same; anything else is no coverage", () => {
  const coverage = { from: AT, to: AT + 40 * H, gaps: [[AT + 16 * H, AT + 32 * H]] };
  const wire = wireCoverage("recorder", coverage);
  assert.deepEqual(wire, { source: "recorder", from: 500_000, to: 500_040, gaps: [[500_016, 500_032]] });
  assert.deepEqual(readWireCoverage(JSON.parse(JSON.stringify(wire))), { source: "recorder", ...coverage });
  assert.equal(readWireCoverage({ source: "guess", from: 1 }), null);
  assert.equal(readWireCoverage(null), null);
  assert.deepEqual(unpackGaps([[3, 2], ["x", 4], [0, 5], [7, 9]]), [[7 * H, 9 * H]]);
});
