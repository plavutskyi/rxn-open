import assert from "node:assert/strict";
import test from "node:test";

import { BEST_VENUE_APART, BEST_VENUE_MAX, BEST_VENUE_MIN_BPS, bestVenue, bpsDown, bpsSigned, bpsUp, dearer, depthWithin, fundingFor, usdDown } from "./best-venue.ts";
import { personRates } from "./person-rates.ts";
import { HYPERLIQUID_BASE_TAKER_RATE } from "./market.ts";
import { HYPERLIQUID_BASE_MAKER_RATE } from "./ticket.ts";
import { wayPrice } from "./smart-order.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

/* A book of `levels` a side, `step` apart, `size` coins a level, around `mid`. */
const bookAt = (mid, step, size = 5, levels = 10) => ({
  bids: Array.from({ length: levels }, (_, i) => ({ price: mid - step / 2 - step * i, size })),
  asks: Array.from({ length: levels }, (_, i) => ({ price: mid + step / 2 + step * i, size })),
});
/* A book a step wide around 100: the best bid 99.9, the best ask 100.1. */
const WIDE = {
  bids: [
    { price: 99.9, size: 2 },
    { price: 99.8, size: 3 },
    { price: 99.5, size: 10 },
  ],
  asks: [
    { price: 100.1, size: 2 },
    { price: 100.2, size: 3 },
    { price: 100.5, size: 10 },
  ],
};
/* The same market elsewhere, tighter and deeper: 99.98 / 100.02. */
const TIGHT = { bids: [{ price: 99.98, size: 50 }, { price: 99.95, size: 100 }], asks: [{ price: 100.02, size: 50 }, { price: 100.05, size: 100 }] };
/* Hyperliquid's base rates doubled on a HIP-3 market (its deployer's share 1); RXN's: 0 · 1 · 2 bps. */
const HIP3 = { takerRate: 0.0009, makerRate: 0.0003, rxnPostOnly: 0, rxnAlgoRest: 0.0001, rxnTake: 0.0002 };
/* The same in growth mode: Hyperliquid's to a tenth, RXN's 0.5 bps on what takes. */
const GROWTH = { takerRate: 0.00009, makerRate: 0.00003, rxnPostOnly: 0, rxnAlgoRest: 0.00005, rxnTake: 0.00005 };

const venue = (coin, book, over = {}) => ({ coin, book, szDecimals: 2, rates: HIP3, growth: false, orderMid: null, marketMid: null, cap: null, funding: null, oracle: null, collateral: 0, ...over });
const order = (over = {}) => ({ side: "long", coins: 1, way: "urgent", ...over });
const row = (verdict, coin) => verdict.rows.find((r) => r.coin === coin);

test("the ticket's own venue: its market order read exactly as the ticket's row, and the reference its own price", () => {
  const verdict = bestVenue(order({ coins: 4 }), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", TIGHT)]);
  const urgent = wayPrice("urgent", { side: "long", coins: 4, book: WIDE, orderMid: null, marketMid: null, szDecimals: 2, cap: null, rates: HIP3 });
  assert.deepEqual(verdict.rows[0].market, urgent);
  assert.equal(verdict.rows[0].way, null, "the market order picked: no reference way");
  close(verdict.usd, 400);
  /* No oracle given: its own middle is the reference — the total is the ticket's own figure. */
  close(verdict.ref, 100);
  close(verdict.rows[0].gapBps, 0);
  close(verdict.rows[0].entryBps, urgent.high.allInBps);
  close(verdict.rows[0].entryUsd, urgent.high.allInUsd);
  close(verdict.rows[0].feesBps, urgent.high.hyperliquidBps + urgent.high.rxnBps);
  close(verdict.rows[0].feesUsd, urgent.high.hyperliquidUsd + urgent.high.rxnUsd);
});

test("one price for all: the ticket venue's oracle — a venue dearer by its price is dearer to enter, however tight its book", () => {
  /* A case: NVDA on XYZ at 180.42 a basis point wide, on EntropyIO at 180.00 three wide — both in growth mode. */
  const xyz = (over = {}) => venue("xyz:NVDA", bookAt(180.42, 0.018), { rates: GROWTH, growth: true, oracle: 180.0, ...over });
  const io = (over = {}) => venue("io:NVDA", bookAt(180.0, 0.054), { rates: GROWTH, growth: true, oracle: 180.0, ...over });
  /* From EntropyIO: XYZ is ≈ 23 bps dearer — here stays the cheapest entry. */
  const fromIo = bestVenue(order({ coins: 2 }), [io(), xyz()]);
  assert.equal(fromIo.best, "io:NVDA");
  assert.equal(fromIo.saving, null);
  close(row(fromIo, "xyz:NVDA").gapBps, (0.42 / 180.42) * 10_000, 1e-6);
  assert.ok(row(fromIo, "xyz:NVDA").entryBps > row(fromIo, "io:NVDA").entryBps + 20);
  /* From XYZ: its own oracle at 180 puts its own price 23 bps above it — EntropyIO is the cheaper entry, by its price. */
  const fromXyz = bestVenue(order({ coins: 2 }), [xyz(), io()]);
  assert.equal(fromXyz.best, "io:NVDA");
  assert.equal(fromXyz.saving.why, "price");
  assert.ok(fromXyz.saving.bps > 20, String(fromXyz.saving.bps));
  /* A seller: the dearer price is the better one — XYZ is where selling costs less. */
  const sell = bestVenue(order({ side: "short", coins: 2 }), [io(), xyz()]);
  assert.equal(sell.best, "xyz:NVDA");
  assert.equal(sell.saving.why, "price");
  /* The entry is ranked and said uncut, with its sign; the fees stay apart, paid whatever the price. */
  const better = row(sell, "xyz:NVDA");
  const cost = dearer(better.market);
  close(better.entryBps, cost.hyperliquidBps + cost.slippageBps + cost.rxnBps + better.gapBps);
  assert.ok(better.entryBps < 0);
  assert.ok(better.entryUsd < 0);
  close(better.feesBps, cost.hyperliquidBps + cost.rxnBps);
  assert.ok(better.feesBps > 0);
});

test("ranked uncut: two venues both below the reference keep their difference — the dearer one is never named cheaper", () => {
  /* A case: XYZ 30 bps under its oracle with 11 bps of fees; EntropyIO 10 bps under with 1.4. XYZ is ≈ 10 bps cheaper. */
  const oracle = 100;
  const xyz = venue("xyz:NVDA", bookAt(oracle * (1 - 0.003), 0.01, 50), { oracle });
  const io = venue("io:NVDA", bookAt(oracle * (1 - 0.001), 0.01, 50), { rates: GROWTH, growth: true });
  const verdict = bestVenue(order(), [xyz, io]);
  assert.equal(verdict.best, "xyz:NVDA");
  assert.equal(verdict.saving, null);
  const [here, there] = verdict.rows;
  assert.ok(there.entryBps - here.entryBps > 9, `${here.entryBps} vs ${there.entryBps}`);
  /* Both entries are below zero and said so — the same figures the verdict stands on, their difference the saving said. */
  assert.ok(here.entryBps < 0 && there.entryBps < 0);
  assert.equal(bpsSigned(here.entryBps).startsWith("−"), true);
  /* The fees are never said as nothing: 11 bps on XYZ, rounded up. */
  assert.ok(Number(bpsUp(here.feesBps)) >= 11);
  /* From EntropyIO the same two: XYZ is the cheaper entry, by its price. */
  const fromIo = bestVenue(order(), [{ ...io, oracle }, { ...xyz, oracle: null }]);
  assert.equal(fromIo.best, "xyz:NVDA");
  assert.equal(fromIo.saving.why, "price");
  assert.ok(fromIo.saving.bps > 9, String(fromIo.saving.bps));
});

test("another contract is middle against middle: a ticket's venue 3 % from its own oracle leaves the others the same contract", () => {
  const verdict = bestVenue(order(), [venue("xyz:NVDA", bookAt(103, 0.02), { oracle: 100 }), venue("io:NVDA", bookAt(103.2, 0.02))]);
  assert.equal(row(verdict, "io:NVDA").state, "ok");
  assert.equal(verdict.compared, 1);
});

test("a margin token not read is not the same one: none and none take no part", () => {
  const verdict = bestVenue(order(), [venue("xyz:NVDA", WIDE, { collateral: null }), venue("io:NVDA", TIGHT, { collateral: null })]);
  assert.equal(row(verdict, "io:NVDA").state, "margin");
  assert.equal(verdict.compared, 0);
  assert.equal(row(bestVenue(order(), [venue("xyz:NVDA", WIDE), venue("io:NVDA", TIGHT, { collateral: null })]), "io:NVDA").state, "margin");
});

test("another contract: a middle more than 2 % from the reference is said apart, never «cheaper»", () => {
  assert.equal(BEST_VENUE_APART, 0.02);
  /* xyz:ANT at 410, io:ANTH at 11.5: one company, two contracts. */
  const verdict = bestVenue(order(), [venue("io:ANTH", bookAt(11.5, 0.01, 500), { oracle: 11.5 }), venue("xyz:ANT", bookAt(410, 0.2, 5), { rates: GROWTH, growth: true })]);
  assert.equal(row(verdict, "xyz:ANT").state, "apart");
  assert.equal(verdict.compared, 0);
  assert.equal(verdict.best, "io:ANTH", "the ticket's own, with nothing to compare");
  assert.equal(verdict.saving, null);
  /* 1.9 % away is the same contract at another price; 2.1 % is not. */
  const near = bestVenue(order(), [venue("a:X", bookAt(100, 0.02), { oracle: 100 }), venue("b:X", bookAt(101.9, 0.02))]);
  assert.equal(row(near, "b:X").state, "ok");
  const far = bestVenue(order(), [venue("a:X", bookAt(100, 0.02), { oracle: 100 }), venue("b:X", bookAt(102.1, 0.02))]);
  assert.equal(row(far, "b:X").state, "apart");
});

test("another margin: a venue whose margin is held in another token takes no part, whatever its price", () => {
  /* Felix holds margin in USDH (token 360): cheaper by its fees, but the person's USDC would lie idle. */
  const verdict = bestVenue(order({ coins: 4 }), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", TIGHT, { rates: GROWTH, growth: true, collateral: 360 })]);
  assert.equal(row(verdict, "flx:NVDA").state, "margin");
  assert.equal(row(verdict, "flx:NVDA").collateral, 360);
  assert.equal(verdict.best, "xyz:NVDA");
  assert.equal(verdict.saving, null);
  assert.equal(verdict.compared, 0);
  /* Said even before its book comes. */
  assert.equal(row(bestVenue(order(), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", null, { collateral: 360 })]), "flx:NVDA").state, "margin");
});

test("the verdict is the market order's: Passive counts only fees, and a venue in growth mode 150 bps wide never wins on it", () => {
  const wide = bookAt(100, 1.5, 50);
  const verdict = bestVenue(order({ way: "passive" }), [venue("xyz:GOLD", TIGHT), venue("km:GOLD", wide, { rates: GROWTH, growth: true })]);
  assert.equal(verdict.best, "xyz:GOLD");
  assert.equal(verdict.saving, null);
  /* The way picked is beside it, for reference: Passive on the wide book costs only its maker fee. */
  assert.equal(row(verdict, "km:GOLD").way.way, "passive");
  assert.ok(dearer(row(verdict, "km:GOLD").way).allInBps < dearer(row(verdict, "xyz:GOLD").way).allInBps);
  assert.deepEqual(verdict.rows[0].way, wayPrice("passive", { side: "long", coins: 1, book: TIGHT, orderMid: null, marketMid: null, szDecimals: 2, cap: null, rates: HIP3 }));
  /* The same with the market order: the same verdict. */
  assert.equal(bestVenue(order(), [venue("xyz:GOLD", TIGHT), venue("km:GOLD", wide, { rates: GROWTH, growth: true })]).best, "xyz:GOLD");
});

test("a tighter, deeper book elsewhere at the same price: cheaper by the book, and by how much", () => {
  const verdict = bestVenue(order({ coins: 4 }), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", TIGHT)]);
  assert.equal(verdict.best, "flx:NVDA");
  const here = verdict.rows[0];
  const there = verdict.rows[1];
  close(verdict.saving.bps, here.entryBps - there.entryBps);
  close(verdict.saving.usd, here.entryUsd - there.entryUsd);
  assert.equal(verdict.saving.why, "book");
  /* 4 coins on WIDE: 2 at 100.1 and 2 at 100.2 — 15 bps from the middle; on TIGHT 2 bps. */
  close(dearer(here.market).slippageBps, 15);
  close(dearer(there.market).slippageBps, 2, 1e-6);
});

test("the same book in growth mode: cheaper by its fees, growth mode named; a smaller share is only «fees»", () => {
  const verdict = bestVenue(order(), [venue("xyz:GOLD", WIDE), venue("km:GOLD", WIDE, { rates: GROWTH, growth: true })]);
  assert.equal(verdict.best, "km:GOLD");
  assert.equal(verdict.saving.why, "growth");
  close(verdict.saving.bps, (0.0009 + 0.0002 - 0.00009 - 0.00005) * 100.1 * 100, 1e-6);
  const share = bestVenue(order(), [venue("xyz:GOLD", WIDE), venue("km:GOLD", WIDE, { rates: { ...HIP3, takerRate: 0.0006 } })]);
  assert.equal(share.saving.why, "fees");
});

test("a tie, or a difference under a tenth of a basis point, keeps the ticket where it is", () => {
  assert.equal(BEST_VENUE_MIN_BPS, 0.1);
  const same = bestVenue(order(), [venue("xyz:TSLA", WIDE), venue("flx:TSLA", WIDE)]);
  assert.equal(same.best, "xyz:TSLA");
  assert.equal(same.saving, null);
  const hair = bestVenue(order(), [venue("xyz:TSLA", WIDE), venue("flx:TSLA", WIDE, { rates: { ...HIP3, takerRate: HIP3.takerRate - 0.000005 } })]);
  assert.equal(hair.best, "xyz:TSLA");
});

test("too thin: no figure, never extrapolated — an empty or one-sided book too; a venue that holds the size is named without a saving", () => {
  const verdict = bestVenue(order({ coins: 20 }), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", TIGHT)]);
  assert.deepEqual(verdict.rows[0].market, { way: "urgent", ok: false, why: "THIN" });
  assert.equal(verdict.best, "flx:NVDA");
  assert.equal(verdict.saving, null, "no «less» against a price that has no figure");
  const none = bestVenue(order({ coins: 1_000 }), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", TIGHT)]);
  assert.equal(none.best, null);
  /* A book with asks only, or nothing at all: read, and too thin — never «reading» for ever. */
  const oneSided = bestVenue(order(), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", { bids: [], asks: TIGHT.asks }), venue("km:NVDA", { bids: [], asks: [] })]);
  for (const coin of ["flx:NVDA", "km:NVDA"]) {
    assert.equal(row(oneSided, coin).state, "ok", coin);
    assert.deepEqual(row(oneSided, coin).market, { way: "urgent", ok: false, why: "THIN" }, coin);
  }
  assert.equal(oneSided.unread, 0);
  assert.equal(oneSided.best, "xyz:NVDA");
});

test("a book not read yet waits; a book gone old is said not live; a rate not known is no figure", () => {
  const verdict = bestVenue(order(), [venue("xyz:NVDA", WIDE), venue("flx:NVDA", null), venue("km:NVDA", null, { stale: true }), venue("hyna:NVDA", WIDE, { rates: { ...HIP3, takerRate: Number.NaN } })]);
  assert.equal(row(verdict, "flx:NVDA").state, "reading");
  assert.equal(row(verdict, "km:NVDA").state, "stale");
  assert.equal(verdict.unread, 1, "only the one not read yet");
  assert.deepEqual(row(verdict, "flx:NVDA").market, { way: "urgent", ok: false, why: "NO_BOOK" });
  assert.deepEqual(row(verdict, "hyna:NVDA").market, { way: "urgent", ok: false, why: "NO_RATE" });
  assert.equal(verdict.best, "xyz:NVDA");
  /* The ticket's own: its rate not known — no figure, nothing named over it. */
  const blindRate = bestVenue(order(), [venue("xyz:NVDA", WIDE, { rates: { ...HIP3, takerRate: Number.NaN } }), venue("flx:NVDA", TIGHT)]);
  assert.deepEqual(blindRate.rows[0].market, { way: "urgent", ok: false, why: "NO_RATE" });
  assert.equal(blindRate.saving, null);
  const blind = bestVenue(order(), [venue("xyz:NVDA", null), venue("flx:NVDA", TIGHT)]);
  assert.equal(blind.usd, null);
  assert.equal(bestVenue(order({ coins: 0 }), [venue("xyz:NVDA", WIDE)]).best, null);
  assert.deepEqual(bestVenue(order(), []), { rows: [], usd: null, ref: null, best: null, saving: null, unread: 0, compared: 0, stale: 0 });
  /* A book gone old is no figure and does not wait — but the verdict says how many it compared. */
  assert.equal(verdict.stale, 1);
  assert.equal(verdict.compared, 1, "hyna — a rate not known is compared, with no figure");
});

test("the same dollars on every venue: the coins they buy at each one's own middle", () => {
  const verdict = bestVenue(order({ coins: 4 }), [venue("xyz:NVDA", WIDE, { oracle: 100 }), venue("io:NVDA", bookAt(100.5, 0.04, 50))]);
  close(row(verdict, "io:NVDA").coins, 400 / 100.5);
  close(row(verdict, "io:NVDA").mid, 100.5);
});

test("funding this hour for the side: a long pays a positive rate, a short is paid it — on the oracle's price", () => {
  assert.deepEqual(fundingFor("long", 2, 0.0000125, 100), { bps: 0.125, usd: 0.0025 });
  close(fundingFor("short", 2, 0.0000125, 100).bps, -0.125);
  assert.equal(fundingFor("long", 2, null, 100), null);
  assert.equal(fundingFor("long", 2, Number.NaN, 100), null);
  assert.equal(fundingFor("long", 0, 0.0001, 100), null);
  const verdict = bestVenue(order({ coins: 4 }), [venue("xyz:NVDA", WIDE, { funding: 0.00002, oracle: 99.99 }), venue("flx:NVDA", TIGHT, { funding: -0.00001 })]);
  close(verdict.rows[0].fundingBps, 0.2);
  close(verdict.rows[0].fundingUsd, 4 * 99.99 * 0.00002);
  close(verdict.rows[1].fundingUsd, verdict.rows[1].coins * 100 * -0.00001, 1e-9);
});

test("depth: dollars on the side the order takes, within the market order's 2 % bound", () => {
  close(depthWithin(WIDE.asks, true, 100.2), 100.1 * 2 + 100.2 * 3);
  close(depthWithin(WIDE.bids, false, 99.8), 99.9 * 2 + 99.8 * 3);
  close(bestVenue(order(), [venue("xyz:NVDA", WIDE)]).rows[0].depthUsd, 100.1 * 2 + 100.2 * 3 + 100.5 * 10);
  const far = { bids: WIDE.bids, asks: [...WIDE.asks, { price: 103, size: 100 }] };
  close(bestVenue(order(), [venue("xyz:NVDA", far)]).rows[0].depthUsd, 100.1 * 2 + 100.2 * 3 + 100.5 * 10);
  close(bestVenue(order({ side: "short" }), [venue("xyz:NVDA", WIDE)]).rows[0].depthUsd, 99.9 * 2 + 99.8 * 3 + 99.5 * 10);
});

test("the entry as said: with its sign, rounded to the dearer side — and a fee, however small, never said as nothing", () => {
  assert.equal(bpsSigned(13.04), "13.1");
  assert.equal(bpsSigned(-18.63), "−18.6");
  assert.equal(bpsSigned(-0.04), "0.0");
  assert.equal(bpsSigned(0), "0.0");
  assert.equal(bpsUp(0.004), "0.1");
  assert.equal(bpsUp(1.4), "1.4");
});

test("the figures as said: what is paid rounded up, a saving and what is received rounded down", () => {
  assert.equal(bpsDown(8.56), "8.5");
  assert.equal(bpsDown(8.5), "8.5");
  assert.equal(bpsUp(8.51), "8.6");
  assert.equal(bpsUp(0.123, 2), "0.13");
  assert.equal(bpsDown(-0.129, 2), "0.12");
  assert.equal(usdDown(0.4289), "$0.428");
  assert.equal(usdDown(12.349), "$12.34");
  assert.equal(usdDown(1234.567), "$1,234.56");
});

test("the person's rates: their own once read, Hyperliquid's base until then — one rule for every count", () => {
  assert.deepEqual(personRates({ taker: null, maker: null }), { taker: HYPERLIQUID_BASE_TAKER_RATE, maker: HYPERLIQUID_BASE_MAKER_RATE });
  assert.deepEqual(personRates({ taker: 0.0004, maker: -0.00001 }), { taker: 0.0004, maker: -0.00001 }, "a rebate stays as read");
  assert.deepEqual(personRates({ taker: 0, maker: Number.NaN }), { taker: HYPERLIQUID_BASE_TAKER_RATE, maker: HYPERLIQUID_BASE_MAKER_RATE });
});

test("at most five venues at once: the ticket's and four more", () => {
  assert.equal(BEST_VENUE_MAX, 5);
});
