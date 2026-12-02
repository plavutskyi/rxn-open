/**
 * A playbook's numbers: the risk of a position at the mark, the part to close to come down to N×, a stop that
 * may only come nearer, and the jump across the moment an event lands.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { averageFill, biggestMove, moveAcross, moveAgainst, positionRisk, reduceFee, reduceOffer, reduceTo, shownLeverage, stopCheck } from "./playbook.ts";
import { wireSize } from "./market.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test("risk now: the value, its leverage on the margin holding it, the moves that reach the liquidation, the Guard and the stop", () => {
  const long = positionRisk({ side: "long", size: 10, mark: 180, liquidation: 163.8, backing: 180, guard: 167.04, stop: 170 });
  close(long.value, 1800);
  close(long.leverage, 10);
  close(long.liquidationMove, 0.09);
  close(long.guardMove, (180 - 167.04) / 180);
  close(long.stopMove, 10 / 180);
  const short = positionRisk({ side: "short", size: 2, mark: 50, liquidation: 60, backing: 20, guard: null, stop: null });
  close(short.leverage, 5);
  close(short.liquidationMove, 0.2);
  assert.equal(short.guardMove, null);
  assert.equal(short.stopMove, null);
  assert.equal(positionRisk({ side: "long", size: 1, mark: 100, liquidation: null, backing: null, guard: null, stop: null }).leverage, null);
  assert.equal(positionRisk({ side: "long", size: 1, mark: 0, liquidation: null, backing: 1, guard: null, stop: null }), null);
});

test("reduce to 3×: the part to close, a share that cuts back to it exactly, the value left at the cap", () => {
  const r = reduceTo({ size: 10, mark: 180, backing: 180, cap: 3, szDecimals: 3 });
  assert.equal(r.closeSize, "7");
  assert.equal(r.whole, false);
  close(r.leftSize, 3);
  close(r.leftValue, 540);
  close(r.leverageAfter, 3);
  /* The close by share (`closePosition`) cuts |size| × share to the lot: it gives the same 7. */
  assert.equal(wireSize(10 * r.share, 3), r.closeSize);
});

test("rounded to the lot, the leverage left is never above the cap", () => {
  for (const [size, mark, backing, cap, dec] of [
    [1.37, 181.23, 30.11, 3, 2],
    [0.0137, 97_123.5, 260.4, 5, 4],
    [123.4, 2.4517, 37.9, 3, 1],
    [5, 1001, 250, 5, 0],
  ]) {
    const r = reduceTo({ size, mark, backing, cap, szDecimals: dec });
    assert.ok(r, `${size}@${mark}`);
    assert.ok(r.leverageAfter <= cap + 1e-12, `${r.leverageAfter} > ${cap}`);
    assert.equal(wireSize(size * r.share, dec), r.closeSize, `share of ${size}`);
    close(Number(r.closeSize) + r.leftSize, size, 1e-9);
    /* One lot fewer closed would leave it over the cap. */
    if (!r.whole) assert.ok(((r.leftSize + 10 ** -dec) * mark) / backing > cap);
  }
});

test("already at or under the cap: nothing to close; less than a lot would stay: the whole position", () => {
  assert.equal(reduceTo({ size: 10, mark: 180, backing: 600, cap: 3, szDecimals: 3 }), null);
  assert.equal(reduceTo({ size: 10, mark: 180, backing: 360, cap: 5, szDecimals: 3 }), null);
  assert.equal(reduceTo({ size: 10, mark: 180, backing: null, cap: 3, szDecimals: 3 }), null);
  const all = reduceTo({ size: 3, mark: 200, backing: 10, cap: 3, szDecimals: 0 });
  assert.equal(all.whole, true);
  assert.equal(all.share, 1);
  assert.equal(all.closeSize, "3");
  assert.equal(all.leftSize, 0);
});

/** Isolated: $100 in, worth $300 at 100. Ten percent down it is worth $270 on the $70 left: 3.9×, not 2.7×. */
const LOSING = { size: 3, mark: 90, backing: 70, cap: 3, szDecimals: 3, entry: 100, reduced: null };

test("the leverage is the value now over the margin now: a loss on an isolated position is over the advice, and the card asks", () => {
  const offer = reduceOffer(LOSING);
  assert.equal(offer.leverage, 3.9);
  assert.equal(offer.reduced, false);
  assert.ok(offer.reduce.leftValue <= 3 * 70, "the cap on the margin left, not the $100 put in");
  assert.deepEqual(offer.memo, { entry: 100, size: offer.reduce.leftSize, leverage: 270 / 70 });
  assert.equal(reduceOffer({ ...LOSING, backing: 100 }).reduce, null, "with the margin intact: 2.7×, within");
  assert.equal(reduceOffer({ ...LOSING, backing: 100 }).leverage, 2.7);
  assert.equal(reduceOffer({ ...LOSING, backing: null }).leverage, null);
  assert.ok(reduceOffer({ ...LOSING, szDecimals: null }).leverage > 3 && reduceOffer({ ...LOSING, szDecimals: null }).reduce === null, "the market not read: said, not sized");
});

test("the figure is rounded up: it never reads under the cap while the position is over it", () => {
  assert.equal(shownLeverage(3.04), 3.1);
  assert.equal(shownLeverage(3), 3);
  assert.equal(shownLeverage(4.91), 5);
  assert.ok(reduceOffer({ ...LOSING, mark: 100, backing: 98.7 }).reduce, "3.04× is over 3×");
  assert.equal(reduceOffer({ ...LOSING, mark: 100, backing: 100 }).reduce, null, "3× is within 3×");
});

test("once reduced for this event the card does not ask for the same cut again, where the margin came down with the value", () => {
  /* Cross at 10×: its margin is its value over ten, so the figure stays ten whatever is closed. */
  const cross = { size: 10, mark: 180, backing: 180, cap: 3, szDecimals: 3, entry: 175, reduced: null };
  const asked = reduceOffer(cross);
  assert.equal(asked.reduce.closeSize, "7");
  const after = reduceOffer({ ...cross, size: 3, backing: 54, reduced: asked.memo });
  assert.equal(after.leverage, 10, "the card says what is true now");
  assert.equal(after.reduce, null);
  assert.equal(after.reduced, true);
  /* Strict isolated gives the margin back as the part closes: 3.9× stays 3.9×, whatever the price does a little. */
  const isolated = reduceOffer(LOSING);
  const left = isolated.reduce.leftSize;
  const again = { ...LOSING, size: left, backing: (70 * left) / 3, reduced: isolated.memo };
  assert.equal(reduceOffer(again).reduced, true);
  assert.equal(reduceOffer({ ...again, mark: 89.9, backing: again.backing - 0.1 * left }).reduced, true, "a tick of the price is no new risk");
});

test("the memory never hides a real risk: a close that did not go through, a new position, a loss since", () => {
  const memo = reduceOffer(LOSING).memo;
  assert.ok(reduceOffer({ ...LOSING, reduced: memo }).reduce, "nothing closed yet: it still asks");
  assert.ok(reduceOffer({ ...LOSING, size: memo.size + 0.5, reduced: memo }).reduce, "closed in part: it asks for the rest");
  /* A new position on the same market, smaller than the last and as leveraged, opened at another price. */
  const fresh = reduceOffer({ ...LOSING, size: memo.size - 0.1, backing: 10, entry: 92, reduced: memo });
  assert.equal(fresh.reduced, false);
  assert.ok(fresh.reduce);
  /* The same position, the loss eating the margin left. */
  const worse = reduceOffer({ ...LOSING, size: memo.size, backing: 30, mark: 80, reduced: memo });
  assert.ok(worse.leverage > memo.leverage * 1.1);
  assert.equal(worse.reduced, false);
  assert.ok(worse.reduce);
  /* Margin put back: within, whatever was remembered. */
  assert.equal(reduceOffer({ ...LOSING, size: memo.size, backing: 200, reduced: memo }).reduced, false);
});

test("the fee of the part and the average of its fills are the engine's", () => {
  close(reduceFee({ closeSize: "7" }, 180, 0.00045), 7 * 180 * 0.00045);
  assert.equal(reduceFee({ closeSize: "7" }, 180, -1), 0);
  assert.deepEqual(averageFill([{ price: 174, size: 0.4 }, { price: 174.5, size: 0.6 }]), { price: (174 * 0.4 + 174.5 * 0.6) / 1, size: 1 });
  assert.equal(averageFill([]), null);
  assert.equal(averageFill([{ price: 174, size: 0 }]), null);
});

test("a nearer stop: between the price and the stop it replaces; never looser, past the liquidation or on the price", () => {
  const base = { side: "long", size: 10, entry: 175, prices: [180, 180.1], liquidation: 163.8, current: 165, exitRate: 0.0004 };
  const ok = stopCheck({ ...base, stop: 170 });
  assert.equal(ok.problem, null);
  close(ok.move, 10 / 180);
  close(ok.result, 10 * (170 - 175) - 10 * 170 * 0.0004);
  assert.equal(stopCheck({ ...base, stop: 164 }).problem, "LOOSER");
  assert.equal(stopCheck({ ...base, stop: 163 }).problem, "PAST_LIQUIDATION");
  assert.equal(stopCheck({ ...base, stop: 179.8 }).problem, "SIDE", "a tick would fire it");
  assert.equal(stopCheck({ ...base, stop: 181 }).problem, "SIDE");
  assert.equal(stopCheck({ ...base, current: null, stop: 164 }).problem, null, "without a stop, anything before the liquidation");
  assert.equal(stopCheck({ ...base, stop: null }).problem, "NO_PRICE");
  /* In profit: a stop over the entry keeps a gain. */
  assert.ok(stopCheck({ ...base, entry: 150, stop: 170 }).result > 0);
  const short = { side: "short", size: 2, entry: 50, prices: [48], liquidation: 60, current: 55, exitRate: 0.0004 };
  assert.equal(stopCheck({ ...short, stop: 52 }).problem, null);
  close(stopCheck({ ...short, stop: 52 }).result, 2 * (50 - 52) - 2 * 52 * 0.0004);
  assert.equal(stopCheck({ ...short, stop: 56 }).problem, "LOOSER");
  assert.equal(stopCheck({ ...short, stop: 61 }).problem, "PAST_LIQUIDATION");
  assert.equal(stopCheck({ ...short, stop: 48 }).problem, "SIDE");
});

const MIN = 60_000;
/** A minute's candles from `from`, each closing at the price given. */
const minutes = (from, closes) => closes.map((c, i) => ({ t: from + i * MIN, o: i === 0 ? c : closes[i - 1], c }));

test("the move across a span: the last close before it starts, the last close before it ends", () => {
  const at = 10 * MIN;
  const candles = minutes(0, [100, 100, 100, 100, 100, 100, 100, 100, 100, 100.2, 94, 93.5, 93.8, 94.1, 94.6, 95, 96]);
  const jump = moveAcross(candles, { from: at, to: at + 5 * MIN });
  assert.equal(jump.before, 100.2);
  assert.equal(jump.after, 94.6);
  close(jump.move, 94.6 / 100.2 - 1);
  assert.equal(moveAgainst("long", jump), true);
  assert.equal(moveAgainst("short", jump), false);
  assert.equal(moveAcross(candles, { from: 100 * MIN, to: 105 * MIN }), null, "no candles after it");
  assert.equal(moveAcross(candles.slice(10), { from: at, to: at + 5 * MIN }), null, "no candle before it");
  /* Across a whole report: from the close before it to five minutes after the open — the move after hours counts too. */
  const report = moveAcross(candles, { from: 2 * MIN, to: 16 * MIN });
  assert.equal(report.before, 100);
  assert.equal(report.after, 95);
});

test("the biggest move of several spans: a weekend has the stock’s own price coming back, then the open", () => {
  const sunday = 10 * MIN;
  const monday = 40 * MIN;
  const candles = [...minutes(0, Array(10).fill(100).concat([101, 101, 101, 101, 101])), ...minutes(30 * MIN, Array(10).fill(101).concat([95, 95, 95, 95, 95]))];
  const best = biggestMove(candles, [{ from: sunday, to: sunday + 5 * MIN }, { from: monday, to: monday + 5 * MIN }]);
  assert.equal(best.from, monday);
  close(best.move, 95 / 101 - 1);
  assert.equal(biggestMove([], [{ from: sunday, to: sunday + 5 * MIN }]), null);
});
