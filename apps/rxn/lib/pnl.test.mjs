import { test } from "node:test";
import assert from "node:assert/strict";

import { openPnl, pnlAfterFees, pnlPercent, pnlTone } from "./pnl.ts";

// A practice position: a long of 0.0065 BTC at 76,858 with the mark at 76,885.7, the taker 0.045%.
const LONG = { size: 0.0065, entry: 76_858, mark: 76_885.7, rate: 0.00045 };

test("one P/L of a position: unrealised at the mark, before fees — the row, the chart's entry line and the account's head", () => {
  assert.equal(Number(openPnl(LONG.size, LONG.entry, LONG.mark).toFixed(5)), 0.18005);
  assert.equal(Number(openPnl(-0.0065, LONG.entry, LONG.mark).toFixed(5)), -0.18005, "a short gains as the mark falls");
  assert.equal(openPnl(0.1, 0, 1), 0, "no entry, no P/L");
});

test("after fees is another figure, said as such: the fee in and the fee out at the taker's rate", () => {
  const after = pnlAfterFees(LONG.size, LONG.entry, LONG.mark, LONG.rate);
  // 0.18005 − (76,858 + 76,885.7) × 0.0065 × 0.00045 = 0.18005 − 0.44970
  assert.equal(Number(after.toFixed(5)), -0.26965);
  assert.equal(pnlAfterFees(LONG.size, LONG.entry, LONG.mark, 4.5), openPnl(LONG.size, LONG.entry, LONG.mark), "a rate in bps by mistake is not guessed at");
});

test("the percent is of the margin with leverage, of the notional without", () => {
  const pnl = openPnl(LONG.size, LONG.entry, LONG.mark);
  assert.equal(Number(pnlPercent(LONG.size, LONG.entry, pnl, 20).toFixed(3)), 0.721);
  assert.equal(Number(pnlPercent(LONG.size, LONG.entry, pnl, null).toFixed(4)), 0.036);
  assert.equal(pnlPercent(0, 1, 1, 2), null);
});

test("a P/L under half a cent is neither green nor red: Positions' rows and the phone's strip read it alike", () => {
  assert.equal(pnlTone(0), null, "«$0.00» is not a gain");
  assert.equal(pnlTone(0.004), null);
  assert.equal(pnlTone(-0.0049), null, "nor a loss");
  assert.equal(pnlTone(0.005), "up");
  assert.equal(pnlTone(-0.005), "down");
  assert.equal(pnlTone(81.3), "up");
  assert.equal(pnlTone(-12), "down");
  assert.equal(pnlTone(null), null);
  assert.equal(pnlTone(Number.NaN), null);
});
