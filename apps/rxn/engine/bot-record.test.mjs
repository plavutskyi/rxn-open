// A bot's public record from its account's fills, from the first of them — the result after every fee, by the average
// price of its entries, what it holds at the mark, its account's other markets, the deepest drop along every step and every
// candle, the money its shares are of from the venue alone, trades and days, the fees a month on $1 000 — checked against
// its account, and the shelf.
import assert from "node:assert/strict";
import test from "node:test";

import { botRecord, curvePoints, onShelf, RECORD_FEES_ON_USD, RECORD_MONTH_DAYS, SHELF, shelfOf, shelfScore } from "./bot-record.ts";

const H = 3_600_000;
const D = 24 * H;
const SINCE = Date.UTC(2026, 10, 1);
const NOW = SINCE + 10 * D;

const fill = (at, isBuy, price, size, fee = 0, builderFee = 0, order = null) => ({ time: SINCE + at, isBuy, price, size, fee, builderFee, order });
/* A record read whole: the account holds what the fills add up to at the listing's leverage, its prices read, its grid resting orders. */
const record = (fills, more = {}) => {
  const leverage = more.leverage ?? 1;
  const base = { fills, funding: [], mark: null, candles: [], orders: 2, leverage, accountLeverage: leverage, since: SINCE, now: NOW, ...more };
  return botRecord({ account: botRecord({ ...base, account: 0 }).held, ...base });
};
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test("no fill: nothing made, nothing paid, a flat line from the start to now, no fees a month", () => {
  const r = record([]);
  assert.equal(r.fills, 0);
  assert.equal(r.trades, 0);
  assert.equal(r.net, 0);
  assert.equal(r.drop, 0);
  assert.equal(r.whole, true);
  assert.equal(r.monthFees, null);
  assert.equal(r.firstAt, null);
  assert.deepEqual(r.curve, [
    [SINCE, 0],
    [NOW, 0],
  ]);
  assert.equal(r.days, 10);
});

test("a round trip: the close made a dollar, every fee comes off it, RXN's part counted apart", () => {
  const r = record([fill(H, true, 100, 1, 0.025, 0.01, 1), fill(2 * H, false, 101, 1, 0.025, 0.01, 2)]);
  near(r.realised, 1);
  near(r.fees, 0.05);
  near(r.rxnFees, 0.02);
  near(r.net, 0.95);
  near(r.netShare, 0.95 / 100, 1e-12);
  near(r.base, 100, 1e-9);
  assert.equal(r.held, 0);
  assert.equal(r.entry, null);
  assert.equal(r.open, 0);
  assert.equal(r.whole, true);
  assert.equal(r.trades, 2);
  assert.equal(r.firstAt, SINCE + H);
  assert.equal(r.lastAt, SINCE + 2 * H);
});

test("a close is counted against the average price of the entries", () => {
  const r = record([fill(H, true, 100, 1), fill(2 * H, true, 110, 1), fill(3 * H, false, 120, 1)], { mark: 120 });
  near(r.realised, 15);
  near(r.held, 1);
  near(r.entry, 105);
  near(r.open, 15);
  near(r.net, 30);
});

test("a fill past flat closes the one side and opens the other at its own price", () => {
  const r = record([fill(H, true, 100, 1), fill(2 * H, false, 90, 3)], { mark: 80 });
  near(r.realised, -10);
  near(r.held, -2);
  near(r.entry, 90);
  near(r.open, 20);
  near(r.net, 10);
});

test("a short closed lower made money", () => {
  const r = record([fill(H, false, 50, 2), fill(2 * H, true, 45, 2)]);
  near(r.realised, 10);
  assert.equal(r.held, 0);
});

test("what is held counts at the mark; unread, it is left out and the record is not whole, its figures not shown", () => {
  const held = [fill(H, true, 100, 1, 0.02, 0.01)];
  const marked = record(held, { mark: 95 });
  near(marked.open, -5);
  near(marked.net, -5.02);
  assert.equal(marked.whole, true);
  const unread = record(held, { mark: null });
  assert.equal(unread.open, null);
  assert.deepEqual(unread.gaps, ["MARK"]);
  assert.equal(unread.shown, false);
  near(unread.net, -0.02);
  const zero = record(held, { mark: 0 });
  assert.deepEqual(zero.gaps, ["MARK"], "a mark of zero is not read");
  /* Nothing held: an unread mark changes nothing. */
  assert.equal(record([fill(H, true, 100, 1), fill(2 * H, false, 100, 1)], { mark: null }).whole, true);
});

test("the deepest drop is the largest fall from the best, every step marking what is held at its own price, the end at the mark", () => {
  /* +10 closed, then a long marked down by 15 at the next fill, then back up. */
  const r = record([fill(H, true, 100, 1), fill(2 * H, false, 110, 1), fill(3 * H, true, 100, 1), fill(4 * H, true, 85, 0.000001), fill(5 * H, false, 98, 1.000001)], { mark: 98 });
  near(r.drop, 15, 1e-4);
  near(r.dropShare, 15 / 100, 1e-6);
  /* A fall that comes only with the mark at the end counts too. */
  const late = record([fill(H, true, 100, 1)], { mark: 70 });
  near(late.drop, 30);
  near(late.net, -30);
  /* A gain never counts as a drop. */
  assert.equal(record([fill(H, true, 100, 1)], { mark: 130 }).drop, 0);
});

test("funding adds what was received and takes what was paid; at a fill's moment it comes after the fill", () => {
  const r = record([fill(H, true, 100, 1)], {
    funding: [
      { time: SINCE + H, usdc: -0.5 },
      { time: SINCE + 2 * H, usdc: 0.2 },
    ],
    mark: 100,
  });
  near(r.funding, -0.3);
  near(r.net, -0.3);
  assert.deepEqual(
    r.curve.slice(1, 3).map(([t]) => t),
    [SINCE + H, SINCE + H],
  );
  near(r.curve[2][1], -0.5);
});

test("every fill from the account's first to now counts — one before the day it was listed too — and only fills that are fills", () => {
  const r = record([
    { ...fill(0, true, 100, 1), time: SINCE - 1 },
    { ...fill(0, true, 100, 1), time: NOW + 1 },
    fill(H, true, 0, 1),
    fill(H, true, 100, 0),
    fill(H, true, 100, -1),
    fill(H, true, Number.NaN, 1),
    fill(H, true, 100, 1, 0.01, -0.01),
    fill(H, true, 100, 1, Number.POSITIVE_INFINITY, 0),
    fill(2 * H, true, 100, 1),
  ]);
  assert.equal(r.fills, 2);
  near(r.held, 2);
  assert.equal(r.from, SINCE - 1, "the record begins at its first fill");
  assert.equal(record([fill(H, true, 100, 1)]).from, SINCE, "or on the day it was listed, if that is earlier");
});

test("the parts of one order are one trade; a fill with no order is a trade of its own", () => {
  const r = record([fill(H, true, 100, 0.5, 0, 0, 7), fill(H + 1, true, 100, 0.5, 0, 0, 7), fill(2 * H, false, 101, 1, 0, 0, null), fill(3 * H, true, 100, 1, 0, 0, null)]);
  assert.equal(r.fills, 4);
  assert.equal(r.trades, 3);
});

test("the fees a month on $1 000: the bot's fees over its money, brought to 30 days at its pace", () => {
  const fills = [fill(H, true, 100, 1, 1.5, 0.5), fill(2 * H, false, 100, 1, 0.5, 0.5)];
  /* $2 of fees, $1 of them RXN's, on the $100 its position tied up over 10 days: $20 and $10 on $1 000 in 10 days, × 3 for a month. */
  const r = record(fills, { now: SINCE + 10 * D });
  near(r.base, 100);
  near(r.monthFees.total, (2 / 100) * RECORD_FEES_ON_USD * (RECORD_MONTH_DAYS / 10));
  near(r.monthFees.rxn, 30);
  near(r.monthFees.total, 60);
  /* Two hours of record count as one day, never as a twelfth of one. */
  const young = record(fills, { now: SINCE + 2 * H });
  near(young.monthFees.total, (2 / 100) * RECORD_FEES_ON_USD * RECORD_MONTH_DAYS);
  assert.equal(young.days, 0);
  /* No fill and no money to say it on: none. */
  assert.equal(record([]).monthFees, null);
  assert.equal(record([]).netShare, 0);
});

test("the curve starts at nothing, ends now, and is drawn with at most its points — its ends and its lowest kept", () => {
  const many = Array.from({ length: 500 }, (_, i) => fill(H + i * 60_000, i % 2 === 0, 100 + (i % 7), 0.1));
  const r = record(many, { mark: 100, points: 40 });
  assert.ok(r.curve.length <= 40 && r.curve.length >= 30, `${r.curve.length}`);
  assert.deepEqual(r.curve[0], [SINCE, 0]);
  assert.equal(r.curve.at(-1)[0], NOW);
  near(r.curve.at(-1)[1], r.net);
  assert.equal(curvePoints([[1, 1]], 10).length, 1);
  const line = Array.from({ length: 11 }, (_, i) => [i, i]);
  assert.deepEqual(curvePoints(line, 3), [
    [0, 0],
    [1, 1],
    [10, 10],
  ]);
  assert.equal(curvePoints(line, 1).length, 2, "never fewer than its two ends");
  /* A dip between evenly chosen points is still drawn. */
  const dip = Array.from({ length: 200 }, (_, i) => [i, i === 137 ? -50 : 0]);
  const drawn = curvePoints(dip, 10);
  assert.ok(drawn.length <= 10);
  assert.ok(drawn.some(([t, v]) => t === 137 && v === -50));
});

const entry = (id, fills, netShare, dropShare, whole = true, running = true) => ({ id, record: { fills, netShare, dropShare, whole, running } });

test("the shelf: ten fills at least, a whole record, a running grid; best by result less drop, then more fills, then id", () => {
  assert.equal(SHELF.minFills, 10);
  const shelf = shelfOf([
    entry("nine", 9, 0.5, 0),
    entry("ten", 10, 0.05, 0.01),
    entry("not-whole", 40, 0.9, 0, false),
    entry("stopped", 40, 0.9, 0, true, false),
    entry("unread-orders", 40, 0.9, 0, true, null),
    entry("steady", 30, 0.03, 0.005),
    entry("wild", 30, 0.2, 0.19),
    entry("loser", 25, -0.02, 0.04),
    entry("b-tie", 12, 0.04, 0.01),
    entry("a-tie", 12, 0.04, 0.01),
    entry("c-tie-more", 20, 0.04, 0.01),
  ]);
  assert.deepEqual(
    shelf.map((e) => e.id),
    ["ten", "c-tie-more", "a-tie", "b-tie", "steady", "wild"],
  );
  assert.equal(shelfOf([entry("x", 10, 0, 0)], 0).length, 0);
  assert.deepEqual(shelfOf([entry("only", 9, 1, 0)]), [], "under the floor the shelf is empty, never a row of zeros");
  near(shelfScore({ netShare: 0.1, dropShare: 0.04 }), 0.06);
  assert.equal(onShelf({ fills: 10, whole: true, running: true }), true);
  assert.equal(onShelf({ fills: 10, whole: false, running: true }), false);
  assert.equal(onShelf({ fills: 10, whole: true, running: false }), false);
  assert.equal(onShelf({ fills: 9, whole: true, running: true }), false);
});

test("a losing bot is ranked on the shelf with its loss, below the winners", () => {
  const shelf = shelfOf([entry("down", 50, -0.1, 0.12), entry("up", 50, 0.01, 0.002)]);
  assert.deepEqual(
    shelf.map((e) => e.id),
    ["up", "down"],
  );
});

/* ---- Checked against the account: every fill of its market counts, a difference keeps its figures off the page ---- */

test("a liquidation is counted: a 5× long on $1 000 liquidated at 81 000 shows −95 %, never the +20 % its grid's fills alone said", () => {
  /* The grid bought 0.05 BTC at 100 000 (5× on $1 000) and sold a slice at 104 000; the venue closed the rest at 81 000. */
  const grid = [fill(H, true, 100_000, 0.05, 0, 0, 1), fill(2 * H, false, 104_000, 0.01, 0, 0, 2)];
  const liquidation = { ...fill(5 * H, false, 81_000, 0.04, 0, 0, 77), liquidation: true };
  /* What the grid alone believes: it still holds 0.04 at a mark of 105 000 — about +20 %. */
  const blind = record(grid, { mark: 105_000, leverage: 5 });
  assert.ok(blind.netShare > 0.19, `${blind.netShare}`);
  /* Read with the account: the outside fill closes the position, and the account holds nothing. */
  const seen = botRecord({ fills: grid, outside: [liquidation], funding: [], mark: 105_000, candles: [], account: 0, orders: 0, leverage: 5, accountLeverage: 5, since: SINCE, now: NOW });
  near(seen.net, 0.01 * 4_000 - 0.04 * 19_000);
  near(seen.netShare, -0.72);
  assert.equal(seen.held, 0);
  assert.equal(seen.outsideFills, 1);
  assert.equal(seen.liquidations, 1);
  assert.deepEqual(seen.gaps, ["OUTSIDE"]);
  assert.equal(seen.whole, false);
  assert.equal(seen.shown, true, "counted: its loss is on the page as large as it was");
  assert.equal(seen.running, false);
  assert.equal(onShelf(seen), false);
  /* The whole position liquidated: −95 % of $1 000. */
  const all = botRecord({ fills: [fill(H, true, 100_000, 0.05, 0, 0, 1)], outside: [{ ...fill(5 * H, false, 81_000, 0.05, 0, 0, 9), liquidation: true }], funding: [], mark: 105_000, candles: [], account: 0, orders: 0, leverage: 5, accountLeverage: 5, since: SINCE, now: NOW });
  near(all.netShare, -0.95);
  assert.ok(all.drop >= 950 - 1e-6);
});

test("the account holds what its fills do not: the record is not whole and its figures are not shown", () => {
  const grid = [fill(H, true, 100, 1, 0, 0, 1)];
  const base = { fills: grid, funding: [], mark: 120, candles: [], orders: 2, leverage: 1, accountLeverage: 1, since: SINCE, now: NOW };
  /* Closed by hand off this read (a fill past what the venue keeps), or opened before the record began: the sums differ. */
  for (const account of [0, 2, -1]) {
    const r = botRecord({ ...base, account });
    assert.deepEqual(r.gaps, ["ACCOUNT"], String(account));
    assert.equal(r.shown, false);
    assert.equal(r.accountHeld, account);
    assert.equal(onShelf(r), false);
  }
  assert.deepEqual(botRecord({ ...base, account: null }).gaps, ["ACCOUNT"], "an account not read is no check");
  assert.deepEqual(botRecord({ ...base, account: 1.0000000001 }).gaps, [], "decimals that drift are the same position");
});

test("what a read reports cut short — fills, funding, prices, a history still being read, a fee in another token — keeps it off the shelf and its figures off the page", () => {
  const grid = Array.from({ length: 12 }, (_, i) => fill(H + i * 60_000, i % 2 === 0, 100, 1, 0, 0, i));
  assert.equal(onShelf(record(grid)), true);
  for (const gap of ["FILLS", "FUNDING", "PRICES", "READING", "FEE"]) {
    const r = record(grid, { readGaps: [gap] });
    assert.deepEqual(r.gaps, [gap]);
    assert.equal(r.shown, false, gap);
    assert.equal(onShelf(r), false, gap);
  }
  assert.deepEqual(record(grid, { candles: null }).gaps, ["PRICES"], "candles not read");
});

test("a price that went down 10 % between fills and came back is in the deepest drop: −52 % at 5×, not the −9 % the fills alone see", () => {
  /* 5× long: 0.05 BTC at 100 000 on $1 000, sold at 98 200 a day later — nothing filled in between. */
  const grid = [fill(H, true, 100_000, 0.05, 0, 0, 1), fill(D, false, 98_200, 0.05, 0, 0, 2)];
  const fillsOnly = record(grid, { candles: [], leverage: 5 });
  near(fillsOnly.dropShare, 0.09);
  /* In between, the price stood at 100 500 in the hours after the buy, then an hour's candle went down to 90 200 — a
     fall of 10 300 × 0.05 = $515 from the best it had been — and back. */
  const candles = Array.from({ length: 22 }, (_, i) => {
    const time = SINCE + H + i * H;
    const low = i === 10 ? 90_200 : 99_000;
    return { time, end: time + H, low, high: 100_500, close: 99_500 };
  });
  const r = record(grid, { candles, leverage: 5 });
  near(r.drop, 515);
  near(r.dropShare, 0.515);
  near(r.net, -90, 1e-6);
  /* The dip is drawn on the curve too, at its worst. */
  assert.ok(r.curve.some(([, v]) => Math.abs(v + 490) < 1e-6));
  /* Nothing held: a candle's swing is no drop. */
  assert.equal(record([], { candles }).drop, 0);
});

test("a short is marked at the candle's high — after its low, the order inside a candle not known: never a smaller drop", () => {
  const grid = [fill(H, false, 100, 10, 0, 0, 1), fill(10 * H, true, 100, 10, 0, 0, 2)];
  const r = record(grid, { candles: [{ time: SINCE + 3 * H, end: SINCE + 4 * H, low: 99, high: 112, close: 100 }] });
  near(r.drop, 130);
  near(r.net, 0);
});

test("a peak inside a candle is a best the drop falls from: $800, not the $600 the candle's low alone says", () => {
  /* 100 coins bought at 100; within one candle the price went to 102 and to 94, and closed at 95. */
  const grid = [fill(H, true, 100, 100, 0, 0, 1)];
  const r = record(grid, { candles: [{ time: SINCE + 2 * H, end: SINCE + 3 * H, low: 94, high: 102, close: 95 }], mark: 95 });
  near(r.drop, 800);
  near(r.net, -500);
});

test("the money its shares are of comes from the venue, never from the listing: its largest margin at the account's leverage, or its grid now", () => {
  /* $1 000 of margin at 2×: 0.02 BTC at 100 000 is $2 000 of position; sold at 105 000 — +$100. */
  const grid = [fill(H, true, 100_000, 0.02, 0, 0, 1), fill(2 * H, false, 105_000, 0.02, 0, 0, 2)];
  const honest = record(grid, { leverage: 2 });
  near(honest.base, 1_000);
  near(honest.netShare, 0.1);
  assert.equal(honest.baseFrom, "position");
  assert.deepEqual(honest.gaps, []);
  /* Listed at 20× with $100 named, run at 2× on the account: still +10 %, never +100 % — and off the shelf. */
  const listed20 = record(grid, { leverage: 20, accountLeverage: 2, capitalUsd: 100 });
  near(listed20.base, 1_000);
  near(listed20.netShare, 0.1);
  assert.equal(listed20.leverageUsed, 2);
  assert.deepEqual(listed20.gaps, ["LEVERAGE"]);
  assert.equal(listed20.shown, true, "counted on the money it could not have had less of");
  assert.equal(onShelf({ ...listed20, fills: 20, running: true }), false);
  /* Listed at 2×, the account at 20×: the listing's 2× — the smaller — still +10 %. */
  near(record(grid, { leverage: 2, accountLeverage: 20 }).netShare, 0.1);
  /* The account's leverage not read: 1×, the most its position could have needed — +5 %, said so. */
  const unread = record(grid, { leverage: 2, accountLeverage: null });
  near(unread.base, 2_000);
  near(unread.netShare, 0.05);
  assert.deepEqual(unread.gaps, ["LEVERAGE"]);
  /* $10 000 named in a listing at $1 000 of margin: a fall of $600 is −60 %, never −6 % — the listing's money is not read. */
  const drop = record([fill(H, true, 100_000, 0.02, 0, 0, 1)], { leverage: 2, mark: 70_000, capitalUsd: 10_000 });
  near(drop.base, 1_000);
  near(drop.dropShare, 0.6);
  near(drop.netShare, -0.6);
  /* Its grid now ties up more than its position ever did: its resting orders that open, at its leverage. */
  const resting = [
    { isBuy: true, price: 95_000, size: 0.04 },
    { isBuy: true, price: 90_000, size: 0.04 },
    { isBuy: false, price: 110_000, size: 0.02 },
  ];
  const wide = record(grid, { leverage: 2, resting, side: "long" });
  near(wide.base, (0.04 * 95_000 + 0.04 * 90_000) / 2);
  assert.equal(wide.baseFrom, "grid");
  near(record(grid, { leverage: 2, resting, side: "short" }).base, (0.02 * 110_000) / 2, 1e-6);
});

test("history from the account's first fill: a loss before the bot was listed — by another grid or by hand — is in its result", () => {
  /* Listed on day 5; on day 1 the account lost $600 on its market by orders not of the listed grid. */
  const listedAt = SINCE + 5 * D;
  const before = [fill(D, true, 100_000, 0.02, 0, 0, 50), fill(D + H, false, 70_000, 0.02, 0, 0, 51)];
  const after = [fill(6 * D, true, 100_000, 0.02, 0, 0, 1), fill(6 * D + H, false, 101_000, 0.02, 0, 0, 2)];
  const r = record(after, { leverage: 2, outside: before, since: listedAt });
  assert.equal(r.from, SINCE + D);
  near(r.net, -600 + 20);
  near(r.netShare, -0.58);
  assert.ok(r.drop >= 600 - 1e-9);
  assert.deepEqual(r.gaps, ["OUTSIDE"]);
  assert.equal(r.days, 9);
});

test("the account's other markets are counted in its result: a $5 000 loss there is on the page, and the bot is off the shelf", () => {
  const grid = Array.from({ length: 12 }, (_, i) => fill(H + i * 60_000, i % 2 === 0, 100_000, 0.01, 0, 0, i));
  const eth = [
    { ...fill(2 * H, true, 4_000, 5, 1, 0, 90), coin: "ETH" },
    { ...fill(3 * H, false, 3_000, 5, 1, 0, 91), coin: "ETH" },
  ];
  const r = record(grid, { leverage: 2, elsewhere: eth, elsewhereFunding: [{ time: SINCE + 2 * H + 1, usdc: -3, coin: "ETH" }] });
  near(r.elsewhere.net, -5_000 - 2 - 3);
  near(r.net, -5_005);
  assert.deepEqual(r.elsewhere.markets, ["ETH"]);
  assert.equal(r.elsewhere.fills, 2);
  assert.deepEqual(r.gaps, ["MARKETS"]);
  assert.equal(r.shown, true);
  assert.equal(onShelf(r), false);
  assert.ok(r.drop >= 5_000);
  /* Still held there: at that market's mark — not read, the record's figures are not shown. */
  const held = [{ ...fill(2 * H, true, 4_000, 5, 0, 0, 90), coin: "ETH" }];
  near(record(grid, { leverage: 2, elsewhere: held, elsewhereMarks: { ETH: 3_500 }, accountElsewhere: { ETH: 5 } }).net, -2_500);
  const unpriced = record(grid, { leverage: 2, elsewhere: held, accountElsewhere: { ETH: 5 } });
  assert.deepEqual(unpriced.gaps, ["MARKETS", "MARK"]);
  assert.equal(unpriced.shown, false);
  /* The account holds another position there than its fills add up to: not whole, not shown. */
  assert.ok(record(grid, { leverage: 2, elsewhere: held, elsewhereMarks: { ETH: 3_500 }, accountElsewhere: { ETH: 1 } }).gaps.includes("ACCOUNT"));
  assert.ok(record(grid, { leverage: 2, accountElsewhere: { SOL: 3 } }).gaps.includes("ACCOUNT"), "a position no fill read");
});

test("its last fill and whether its grid rests orders now: a bot that stopped a month ago does not look alive", () => {
  const grid = Array.from({ length: 12 }, (_, i) => fill(H + i * 60_000, i % 2 === 0, 100, 1, 0, 0, i));
  const r = record(grid, { orders: 0, now: SINCE + 40 * D });
  assert.equal(r.lastAt, SINCE + H + 11 * 60_000);
  assert.equal(r.running, false);
  assert.equal(onShelf(r), false);
  assert.equal(record(grid, { orders: null }).running, null);
  assert.equal(onShelf(record(grid, { orders: null })), false, "not read: not on the shelf");
});
