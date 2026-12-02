import { test } from "node:test";
import assert from "node:assert/strict";

import { afterExit, bookPath, bookSummary, breakEven, centsThatSum, dayKeyOf, feeShare, fillRows, keptShare, LOSS_OVER_RISK, planFacts, planMark, practiceSources, practiceTradeFills, rOf, secondsSpan, SECONDS_PAD_MS, stopMovedFurther } from "./journal-book.ts";
import { PLAN } from "./plan.ts";
import { tradesOf } from "./journal-trades.ts";

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 26, 13, 30);
const at = (m) => T0 + m * MIN;
const RATE = 0.000544;
const fill = (m, side, sz, px) => ({ t: at(m) + 20_000, side, sz, px, fee: sz * px * RATE });

/* A long of 8 at 182.40, 4 more at 181.90, half closed at 185.10 and the rest at 186.20; one funding payment of 6 cents. */
const FILLS = [fill(12, "buy", 8, 182.4), fill(16, "buy", 4, 181.9), fill(38, "sell", 6, 185.1), fill(51, "sell", 6, 186.2)];
const FUNDING = [{ t: at(30), usdc: -0.06 }];

/* Minute bars: flat until the open, a dip to 181.70 right after the add, a high of 186.60 before the close, 187.40 after. */
function bars() {
  const out = [];
  for (let m = 0; m < 82; m += 1) {
    const c = m < 12 ? 182.6 : m < 16 ? 182.3 : m < 20 ? 181.9 : m < 38 ? 183.5 : m < 46 ? 185.2 : m < 51 ? 185.6 : m < 58 ? 186.4 : 187.0;
    let h = c + 0.1;
    let l = c - 0.1;
    if (m === 12) h = 182.5;
    if (m === 17) l = 181.7;
    if (m === 38) h = 185.2;
    if (m === 46) h = 186.6;
    if (m === 51) h = 186.3;
    if (m === 62) h = 187.4;
    out.push([at(m), c, h, l, c]);
  }
  return out;
}

test("bookPath: the trade's own figures are its fills', to the cent: price, fees, funding, net", () => {
  const p = bookPath({ fills: FILLS, funding: FUNDING, bars: bars(), grain: MIN });
  assert.equal(p.price, 41);
  assert.equal(Number(p.fees.toFixed(2)), 2.4);
  assert.equal(p.funding, -0.06);
  assert.equal(Number(p.net.toFixed(2)), 38.54);
  assert.equal(p.peak, 12);
  assert.equal(Number(p.entry.toFixed(4)), 182.2333);
  assert.equal(Number(p.exit.toFixed(2)), 185.65);
  assert.equal(p.lastClose, 6);
  assert.equal(p.addedAt, FILLS[1].t);
});

test("bookPath: the most in profit and in loss, after the fees paid by then, at their bar", () => {
  const p = bookPath({ fills: FILLS, funding: FUNDING, bars: bars(), grain: MIN });
  // At 186.60 six coins are held from 182.2333 with 17.20 realised, 1.79 of fees paid and the funding: +41.55.
  assert.deepEqual(p.best, { usd: 41.55, at: at(46) });
  // At 181.70 all twelve are held after both entries' fees: −7.59.
  assert.deepEqual(p.worst, { usd: -7.59, at: at(17) });
});

test("bookPath: a frame per bar — nothing before the open, the net from the close on", () => {
  const b = bars();
  const p = bookPath({ fills: FILLS, funding: FUNDING, bars: b, grain: MIN });
  assert.equal(p.frames.length, b.length);
  assert.equal(p.frames[0], 0);
  assert.equal(p.frames[11], 0);
  for (const i of [51, 60, 81]) assert.equal(Number(p.frames[i].toFixed(2)), 38.54);
});

test("bookPath: a fill that flips the position gives this trade only the part to zero, with its share of the fee", () => {
  const fills = [{ t: at(1), side: "buy", sz: 2, px: 100, fee: 0 }, { t: at(3), side: "sell", sz: 5, px: 110, fee: 5 }];
  const p = bookPath({ fills, bars: [[at(0), 100, 100, 100, 100], [at(3), 110, 110, 110, 110]], grain: MIN });
  assert.equal(p.price, 20);
  assert.equal(p.fees, 2);
  assert.equal(p.net, 18);
});

test("bookPath: fills after the trade went flat are not its own", () => {
  const fills = [{ t: at(1), side: "buy", sz: 1, px: 100, fee: 0 }, { t: at(2), side: "sell", sz: 1, px: 101, fee: 0 }, { t: at(4), side: "buy", sz: 3, px: 90, fee: 0 }];
  assert.equal(bookPath({ fills, bars: [], grain: MIN }).net, 1);
});

test("rOf and keptShare: R only with a risk; the share kept only of a profit", () => {
  assert.equal(rOf(38.54, 15), 2.57);
  assert.equal(rOf(38.54, null), null);
  assert.equal(rOf(38.54, 0), null);
  assert.equal(keptShare(38.54, { usd: 41.55, at: 0 }), 0.9276);
  assert.equal(keptShare(-3, { usd: 41.55, at: 0 }), null);
  assert.equal(keptShare(3, null), null);
});

test("afterExit: a take-profit that stood to the close is reached later — when, and what the last part would have made", () => {
  const levels = [{ kind: "take-profit", px: 186.8, from: at(13), to: FILLS[3].t }, { kind: "stop", px: 182.2, from: at(38), to: FILLS[3].t }];
  const a = afterExit({ side: "long", closedAt: FILLS[3].t, exit: 186.2, lastClose: 6, bars: bars(), grain: MIN, levels });
  assert.deepEqual(a.target, { px: 186.8, at: at(58), usd: 3.6 });
  assert.equal(a.stopFirst, false);
  assert.deepEqual(a.furthest, { px: 187.4, at: at(62) });
  assert.equal(a.furtherUsd, 7.2);
});

test("afterExit: the stop that stood is hit first — the close kept money, and no target is promised", () => {
  const b = [[at(0), 100, 100, 100, 100], [at(1), 100, 100, 94, 95], [at(2), 95, 112, 95, 110]];
  const levels = [{ kind: "take-profit", px: 110, from: 0, to: at(0) + 30_000 }, { kind: "stop", px: 95, from: 0, to: at(0) + 30_000 }];
  const a = afterExit({ side: "long", closedAt: at(0) + 30_000, exit: 100, lastClose: 1, bars: b, grain: MIN, levels });
  assert.equal(a.stopFirst, true);
  assert.equal(a.target, null);
});

test("afterExit: a short reads the lows; no bar after the close says nothing", () => {
  const b = [[at(0), 100, 100, 100, 100], [at(1), 99, 99, 97, 98]];
  const a = afterExit({ side: "short", closedAt: at(0) + 1, exit: 100, lastClose: 2, bars: b, grain: MIN });
  assert.deepEqual(a.furthest, { px: 97, at: at(1) });
  assert.equal(a.furtherUsd, 6);
  assert.equal(afterExit({ side: "short", closedAt: at(5), exit: 100, lastClose: 2, bars: b, grain: MIN }).furthest, null);
});

test("breakEven: the move that covers the fees and the funding paid", () => {
  const b = breakEven({ fees: 2.4, funding: -0.06, peak: 12, entry: 182.2333 });
  assert.equal(Number(b.move.toFixed(3)), 0.205);
  assert.equal(b.pct, 0.1125);
  assert.equal(breakEven({ fees: 1, funding: 0, peak: 0, entry: 1 }), null);
});

test("planFacts: an add past the plan, the stop to break-even, an exit by hand while the take-profit stood", () => {
  const levels = [
    { kind: "stop", px: 180.6, from: at(12), to: at(38) },
    { kind: "stop", px: 182.2, from: at(38), to: FILLS[3].t },
    { kind: "take-profit", px: 186.8, from: at(13), to: FILLS[3].t },
  ];
  const facts = planFacts({ side: "long", entry: 182.2333, plan: { stop: 180.6, target: 186.8, size: 8, lot: 0.01, riskUsd: 15 }, peak: 12, net: 38.54, end: "close", closedAt: FILLS[3].t, addedAt: FILLS[1].t, levels });
  assert.deepEqual(facts.map((f) => f.code), ["ADDED", "STOP_BREAKEVEN", "EXIT_EARLY"]);
  assert.deepEqual(facts[1], { code: "STOP_BREAKEVEN", at: at(38), px: 182.2, from: 180.6 });
});

test("planFacts: a stop moved further, a loss past the risk; no plan says so first", () => {
  const levels = [{ kind: "stop", px: 99, from: 1, to: 5 }, { kind: "stop", px: 97, from: 5, to: 9 }];
  const codes = (plan, net, end) => planFacts({ side: "long", entry: 100, plan, peak: 1, net, end, closedAt: 9, addedAt: null, levels }).map((f) => f.code);
  assert.deepEqual(codes({ stop: 99, target: null, size: 1, lot: 0.01, riskUsd: 1 }, -3, "stop"), ["STOP_FURTHER", "EXIT_STOP", "LOSS_OVER_RISK"]);
  assert.deepEqual(codes(null, -3, "stop"), ["NO_PLAN", "STOP_FURTHER", "EXIT_STOP"]);
  assert.deepEqual(codes(null, 1, "take-profit"), ["NO_PLAN", "STOP_FURTHER", "EXIT_TARGET"]);
  assert.deepEqual(codes(null, -50, "liquidation"), ["NO_PLAN", "STOP_FURTHER", "EXIT_LIQUIDATION"]);
});

test("planFacts: a short's stop moved down is nearer", () => {
  const levels = [{ kind: "stop", px: 105, from: 1, to: 5 }, { kind: "stop", px: 102, from: 5, to: 9 }];
  const facts = planFacts({ side: "short", entry: 100, plan: null, peak: 1, net: 1, end: "close", closedAt: 9, addedAt: null, levels });
  assert.deepEqual(facts.map((f) => f.code), ["NO_PLAN", "STOP_NEARER", "EXIT_HAND"]);
});

test("bookSummary: the share in profit, the averages, the profit per dollar of loss, the deepest fall, the days", () => {
  const day = (d, h) => Date.UTC(2026, 10, d, h);
  const rows = [
    { coin: "SOL", closedAt: day(3, 10), net: 30, fees: 1, funding: 0 },
    { coin: "BTC", closedAt: day(3, 12), net: -10, fees: 1, funding: -0.5 },
    { coin: "BTC", closedAt: day(4, 9), net: -30, fees: 2, funding: 0 },
    { coin: "ETH", closedAt: day(4, 23), net: 20, fees: 1, funding: 0.2 },
  ];
  const s = bookSummary(rows, 0);
  assert.equal(s.count, 4);
  assert.equal(s.winShare, 0.5);
  assert.equal(s.avgWin, 25);
  assert.equal(s.avgLoss, -20);
  assert.equal(s.perLoss, 1.25);
  assert.equal(s.net, 10);
  assert.equal(s.fees, 5);
  assert.equal(s.funding, -0.3);
  assert.equal(s.drawdown, -40);
  assert.deepEqual(s.curve.map((p) => p.usd), [30, 20, -10, 10]);
  assert.deepEqual(s.days.map((d) => [d.day, d.count, d.net, d.costs]), [["2026-11-04", 2, -10, 2.8], ["2026-11-03", 2, 20, 2.5]]);
  assert.deepEqual(s.bestCoin, { coin: "SOL", net: 30 });
  assert.deepEqual(s.worstCoin, { coin: "BTC", net: -40 });
});

test("bookSummary: a local day is the device's — 23:00 UTC is the next day three hours east", () => {
  const s = bookSummary([{ coin: "ETH", closedAt: Date.UTC(2026, 10, 4, 23), net: 1, fees: 0, funding: 0 }], -180);
  assert.equal(s.days[0].day, "2026-11-05");
  assert.equal(dayKeyOf(Date.UTC(2026, 10, 4, 23), 0), "2026-11-04");
});

test("bookSummary: none — nothing to divide; no loss — no profit per loss", () => {
  const none = bookSummary([], 0);
  assert.equal(none.count, 0);
  assert.equal(none.winShare, null);
  assert.equal(none.perLoss, null);
  assert.equal(none.bestCoin, null);
  const one = bookSummary([{ coin: "SOL", closedAt: 1, net: 5, fees: 0, funding: 0 }], 0);
  assert.equal(one.perLoss, null);
  assert.equal(one.worstCoin, null);
});

test("secondsSpan: a trade under fifteen minutes keeps two minutes of seconds on each side; a longer one, none", () => {
  const open = Date.UTC(2026, 10, 25, 16, 40, 12, 345);
  assert.deepEqual(secondsSpan(open, open + 48_000), { from: Math.floor((open - SECONDS_PAD_MS) / 1000) * 1000, to: Math.ceil((open + 48_000 + SECONDS_PAD_MS) / 1000) * 1000 });
  assert.equal(secondsSpan(open, open + 15 * MIN), null);
  assert.equal(secondsSpan(open, null), null);
});

test("practiceSources: a Demo trade is a trade of the journal, counted the same way", () => {
  const lines = [
    { id: "a", coin: "BTC", t: at(1), what: "market", side: "buy", price: "100", size: "2", fee: "0.09", realised: "0", after: "2" },
    { id: "r", coin: "BTC", t: at(2), what: "rejected", side: "buy", price: null, size: null, fee: "0", realised: "0", after: "2" },
    { id: "f", coin: "BTC", t: at(30), what: "funding", side: null, price: null, size: null, fee: "0", realised: "-0.02", after: "2" },
    { id: "b", coin: "BTC", t: at(40), what: "take_profit", side: "sell", price: "103", size: "2", fee: "0.09", realised: "6", after: "0" },
  ];
  const sources = practiceSources(lines);
  assert.equal(sources.length, 3);
  assert.equal(sources[0].perps.direction, "Open Long");
  assert.equal(sources[2].perps.direction, "Close Long");
  const [trade] = tradesOf(sources);
  assert.equal(trade.side, "long");
  assert.equal(trade.closedAt, at(40));
  assert.equal(Number(trade.net.toFixed(2)), 5.8);
  assert.equal(trade.funding, -0.02);
});

test("bookPath: with no bars at all the trade still has its entry, its most held, its exit, its first add and its last close", () => {
  const p = bookPath({ fills: FILLS, funding: FUNDING, bars: [], grain: MIN });
  assert.equal(p.peak, 12);
  assert.equal(Number(p.entry.toFixed(4)), 182.2333);
  assert.equal(Number(p.exit.toFixed(2)), 185.65);
  assert.equal(p.lastClose, 6);
  assert.equal(p.addedAt, FILLS[1].t);
  assert.equal(Number(p.net.toFixed(2)), 38.54);
  assert.equal(p.best, null);
  assert.deepEqual(p.frames, []);
});

test("fillRows: each fill with what it did and what it realised from the average entry then", () => {
  const rows = fillRows(FILLS);
  assert.deepEqual(rows.map((r) => [r.kind, r.sz]), [["open", 8], ["add", 4], ["reduce", 6], ["close", 6]]);
  assert.deepEqual(rows.map((r) => Number(r.realised.toFixed(2))), [0, 0, 17.2, 23.8]);
});

test("bookPath and fillRows: where every fill carries the venue's own result, the trade's is the venue's", () => {
  const venue = [0, 0, 17.23, 23.81];
  const withVenue = FILLS.map((f, i) => ({ ...f, pnl: venue[i] }));
  const p = bookPath({ fills: withVenue, funding: FUNDING, bars: [], grain: MIN });
  assert.equal(p.price, 41.04);
  assert.equal(p.net, Number((41.04 - p.fees - 0.06).toFixed(4)));
  assert.deepEqual(fillRows(withVenue).map((r) => r.realised), venue);
  const oneMissing = withVenue.map((f, i) => (i === 3 ? FILLS[3] : f));
  assert.equal(bookPath({ fills: oneMissing, bars: [], grain: MIN }).price, 41, "a fill without it — the prices' own for the whole trade");
});

test("practiceTradeFills: a Demo line that crosses zero is two — the part that closes the long, the part that opens the short — each with its share of the fee", () => {
  const line = (id, m, side, size, price, fee, after, realised = "0") => ({ id, coin: "SOL", t: at(m), what: "market", side, price: String(price), size: String(size), fee: String(fee), realised, after: String(after) });
  const lines = [line("a", 1, "buy", 2, 100, 0.2, 2), line("b", 5, "sell", 5, 110, 0.5, -3, "20"), line("c", 9, "buy", 3, 105, 0.3, 0, "15")];
  const trades = tradesOf(practiceSources(lines)).filter((t) => t.closedAt !== null);
  const byLine = new Map(lines.map((l) => [l.id, l]));
  const [long, short] = [...trades].sort((x, y) => x.openedAt - y.openedAt).map((t) => practiceTradeFills(t, byLine).fills);
  assert.deepEqual(long.map((f) => [f.side, f.sz, Number(f.fee.toFixed(4))]), [["buy", 2, 0.2], ["sell", 2, 0.2]]);
  assert.deepEqual(short.map((f) => [f.side, f.sz, Number(f.fee.toFixed(4))]), [["sell", 3, 0.3], ["buy", 3, 0.3]]);
  assert.equal(Number((long.concat(short).reduce((a, f) => a + f.fee, 0)).toFixed(4)), 1, "the flip's fee once, split by size");
  assert.equal(bookPath({ fills: long, bars: [], grain: MIN }).price, 20);
  assert.equal(bookPath({ fills: short, bars: [], grain: MIN }).price, 15);
});

test("LOSS_OVER_RISK is the plan's own measure of a broken plan", () => {
  assert.equal(LOSS_OVER_RISK, PLAN.brokenLoss);
});

test("feeShare, planMark, stopMovedFurther: the list's marks are the engine's", () => {
  assert.equal(feeShare(30, 10), 25);
  assert.equal(feeShare(-5, 10), null, "a period that made nothing has no share");
  const plan = { size: 8, lot: 0.01 };
  assert.equal(planMark({ plan: null, peak: 8 }), "noPlan", "no app fee is no proof of another app: RXN's own post-only and TWAP pay none");
  assert.equal(planMark({ plan, peak: 12 }), "added");
  assert.equal(planMark({ plan, peak: 8 }), null);
  const stop = (px, m) => ({ kind: "stop", px, from: at(m), to: at(m + 1) });
  assert.equal(stopMovedFurther("long", [stop(180, 0), stop(179, 2)]), true);
  assert.equal(stopMovedFurther("long", [stop(180, 0), stop(182, 2)]), false);
  assert.equal(stopMovedFurther("short", [stop(190, 0), stop(191, 2)]), true);
});

test("centsThatSum: the parts shown add up to the sum shown, the cent going to the part rounding moved most", () => {
  assert.deepEqual(centsThatSum([-5.984, -2.026, -0.894], -8.904), [-5.98, -2.03, -0.89]);
  /* Parts already in cents that do not add up: one of them moves by one cent, never more. */
  const fixed = centsThatSum([-5.98, -2.03, -0.9], -8.9);
  assert.equal(Number(fixed.reduce((a, b) => a + b, 0).toFixed(2)), -8.9);
  assert.equal(fixed.filter((v, i) => Math.abs(v - [-5.98, -2.03, -0.9][i]) > 0.0001).length, 1);
  const shown = centsThatSum([41, -1.5242, -0.8811, -0.0612], 38.5335);
  assert.equal(Number(shown.reduce((a, b) => a + b, 0).toFixed(2)), 38.53);
  assert.deepEqual(centsThatSum([1.004, 2.004], 3.01), [1.01, 2]);
});
