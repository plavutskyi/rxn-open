import assert from "node:assert/strict";
import test from "node:test";

import { BALANCED_TAKE_AFTER_S, DEFAULT_FILL_WAY, FILL_WAYS, fillWayOf, PASSIVE_DRIFT_BPS, PASSIVE_DRIFT_STEPS, passiveMoved, passivePrice, smartMid, smartPrices, stepsApart, urgentBound, wayPrice } from "./smart-order.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

/* A book a step wide: the best bid 99.9, the best ask 100.1 — the middle 100. */
const BOOK = {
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
/* Hyperliquid's base rates; RXN's: 0 on post-only by hand, 1 bp on an algorithm's post-only, 2 bps on an order that takes. */
const RATES = { takerRate: 0.00045, makerRate: 0.00015, rxnPostOnly: 0, rxnAlgoRest: 0.0001, rxnTake: 0.0002 };
const input = (over = {}) => ({ side: "long", coins: 1, book: BOOK, orderMid: null, szDecimals: 2, cap: 101.1, rates: RATES, ...over });

test("the three ways, cheapest and least sure first; the market order until the person picks another", () => {
  assert.deepEqual([...FILL_WAYS], ["passive", "balanced", "urgent"]);
  assert.equal(DEFAULT_FILL_WAY, "urgent");
  assert.equal(BALANCED_TAKE_AFTER_S, 30);
  for (const way of FILL_WAYS) assert.equal(fillWayOf(way), way);
  /* Anything else remembered — an old value, a typo, nothing — is the market order, never a guess. */
  for (const other of [null, undefined, "", "Passive", "fast", 1, {}]) assert.equal(fillWayOf(other), "urgent");
});

test("the middle: half-way between the best bid and ask; none without both or with the two crossed", () => {
  close(smartMid(BOOK), 100);
  assert.equal(smartMid(null), null);
  assert.equal(smartMid({ bids: [], asks: BOOK.asks }), null);
  assert.equal(smartMid({ bids: [{ price: 100.2, size: 1 }], asks: [{ price: 100.1, size: 1 }] }), null);
});

test("Urgent: the market order walking the book now — the average, the slippage from the middle, the taker fee and RXN's on what fills", () => {
  const p = wayPrice("urgent", input({ coins: 4 }));
  assert.equal(p.ok, true);
  /* 2 at 100.1 and 2 at 100.2: 400.6 for 4 coins. */
  close(p.low.price, 100.15);
  close(p.low.slippageUsd, 4 * 0.15);
  close(p.low.hyperliquidUsd, 400.6 * 0.00045);
  close(p.low.rxnUsd, 400.6 * 0.0002);
  close(p.low.allInUsd, 0.6 + 400.6 * 0.00065);
  /* Basis points of the size at the middle: $400. */
  close(p.low.allInBps, ((0.6 + 400.6 * 0.00065) / 400) * 10_000);
  assert.equal(p.low.maker, false);
  assert.equal(p.high, p.low);
  assert.equal(p.risk, "now");
  /* Its bound is the market order's own: 2 % from the middle, as Hyperliquid takes the price. */
  close(p.bound, 102);
});

test("Urgent: a size the book does not hold within 2 % of the middle is too thin — no figure beyond what is seen", () => {
  assert.deepEqual(wayPrice("urgent", input({ coins: 15.0001 })), { way: "urgent", ok: false, why: "THIN" });
  assert.equal(wayPrice("urgent", input({ coins: 15 })).ok, true);
  /* A level past the bound is not taken, however much it holds. */
  const far = { bids: BOOK.bids, asks: [{ price: 100.1, size: 1 }, { price: 103, size: 100 }] };
  assert.deepEqual(wayPrice("urgent", input({ book: far, coins: 2 })), { way: "urgent", ok: false, why: "THIN" });
});

test("Urgent: the bound is taken from the middle the order is sent with when it is given", () => {
  /* Sent at a middle of 99: its limit is 100.98, so 100.5 is in reach and nothing past it. */
  const p = wayPrice("urgent", input({ coins: 15, orderMid: 99 }));
  close(p.bound, 100.98);
  assert.equal(p.ok, true);
  close(urgentBound("short", 100, 2), 98);
  close(urgentBound("long", 100, 2), 102);
});

test("Passive: one post-only at the best price of its side — the maker fee, RXN's rate on post-only by hand, and it may never fill", () => {
  const p = wayPrice("passive", input({ coins: 3 }));
  assert.equal(p.ok, true);
  close(p.low.price, 99.9);
  /* Better than the middle counts as none: the half spread is no gain said. */
  assert.equal(p.low.slippageUsd, 0);
  close(p.low.hyperliquidUsd, 3 * 99.9 * 0.00015);
  assert.equal(p.low.rxnUsd, 0);
  close(p.low.allInBps, ((3 * 99.9 * 0.00015) / 300) * 10_000);
  assert.equal(p.low.maker, true);
  assert.equal(p.high, p.low);
  assert.equal(p.risk, "mayNot");
  close(p.bound, 99.9);
  /* A sell waits at the best ask. */
  close(wayPrice("passive", input({ side: "short" })).low.price, 100.1);
  /* It takes nothing from the book: a size far past the book is still priced, where it would wait. */
  assert.equal(wayPrice("passive", input({ coins: 1_000 })).ok, true);
});

test("Passive: RXN's rate on the order is the one given — counted, never left out", () => {
  const p = wayPrice("passive", input({ rates: { ...RATES, rxnPostOnly: 0.0001 } }));
  close(p.low.rxnUsd, 99.9 * 0.0001);
});

test("where Passive rests: the best price of its side, never at or through the market's middle the ticket checks", () => {
  /* The middle where the book has it: the best bid to buy, the best ask to sell. */
  assert.equal(passivePrice("long", 99.9, 100.1, 100, 2), 99.9);
  assert.equal(passivePrice("short", 99.9, 100.1, 100, 2), 100.1);
  assert.equal(passivePrice("long", 99.9, 100.1, null, 2), 99.9);
  /* A middle a moment behind, at or under the best bid: one step of Hyperliquid's price inside it (five figures: 0.001
     under 100, 0.01 over), never at it — and never past the best bid. */
  assert.equal(passivePrice("long", 99.9, 100.1, 99.9, 2), 99.899);
  assert.equal(passivePrice("long", 99.9, 100.1, 99.85, 2), 99.849);
  assert.equal(passivePrice("short", 99.9, 100.1, 100.1, 2), 100.11);
  assert.equal(passivePrice("short", 99.9, 100.1, 100.155, 2), 100.16);
  /* BTC's step is a dollar: the middle at 108,482.0 and the best bid there — it waits at 108,481. */
  assert.equal(passivePrice("long", 108_482, 108_484, 108_482, 5), 108_481);
  assert.equal(passivePrice("long", 108_482, 108_484, 108_482.5, 5), 108_482);
  /* No book: no price. */
  assert.equal(passivePrice("long", null, 100.1, 100, 2), null);
  assert.equal(passivePrice("long", 100.2, 100.1, 100, 2), null);
});

test("how far two prices stand apart, in steps of Hyperliquid's price; the drift Passive allows between the row and the press", () => {
  assert.equal(PASSIVE_DRIFT_STEPS, 5);
  assert.equal(stepsApart(108_482, 108_482, 5), 0);
  assert.equal(stepsApart(108_482, 108_487, 5), 5);
  assert.equal(stepsApart(108_487, 108_482, 5), 5);
  assert.equal(stepsApart(99.9, 99.85, 2), 50, "under 100 a step is a thousandth");
  assert.equal(stepsApart(null, 108_482, 5), Number.POSITIVE_INFINITY);
  /* Moved: past both five steps and two basis points. BTC a dollar a step: $21 is past both, $20 is not (1.8 bps). */
  assert.equal(PASSIVE_DRIFT_BPS, 2);
  assert.equal(passiveMoved(108_482, 108_482, 5), false);
  assert.equal(passiveMoved(108_502, 108_482, 5), false);
  assert.equal(passiveMoved(108_505, 108_482, 5), true);
  assert.equal(passiveMoved(108_459, 108_482, 5), true, "either way");
  /* A coin whose step is a basis point: past five steps, past two points too. */
  assert.equal(passiveMoved(10.005, 10, 1), false);
  assert.equal(passiveMoved(10.006, 10, 1), true);
  assert.equal(passiveMoved(null, 10, 1), true, "no price, or nothing shown: moved");
});

test("Passive's price on its row is where it rests: inside a lagging middle, the cost of that price", () => {
  const p = wayPrice("passive", input({ marketMid: 99.9 }));
  close(p.low.price, 99.899);
  close(p.bound, 99.899);
  close(p.low.hyperliquidUsd, 99.899 * 0.00015);
});

test("Balanced: from all of it resting at the best price now to all of it taken at the end on this book — never past its worst price", () => {
  const p = wayPrice("balanced", input({ coins: 4 }));
  assert.equal(p.ok, true);
  assert.equal(p.risk, "after");
  close(p.bound, 101.1);
  /* Resting: the best bid, the maker fee, RXN's algorithm rate. */
  close(p.low.price, 99.9);
  assert.equal(p.low.slippageUsd, 0);
  close(p.low.hyperliquidUsd, 4 * 99.9 * 0.00015);
  close(p.low.rxnUsd, 4 * 99.9 * 0.0001);
  assert.equal(p.low.maker, true);
  /* Taken: what the market order would pay now — the same walk, the taker fee, RXN's rate on an order that takes. */
  const urgent = wayPrice("urgent", input({ coins: 4 }));
  assert.deepEqual(p.high, urgent.low);
  assert.ok(p.low.allInBps < p.high.allInBps);
});

test("Balanced: its worst price bounds what it takes — a book that holds the size only past it is too thin", () => {
  /* Worst price 100.15: only the 2 coins at 100.1 are in reach. */
  assert.deepEqual(wayPrice("balanced", input({ coins: 3, cap: 100.15 })), { way: "balanced", ok: false, why: "THIN" });
  const two = wayPrice("balanced", input({ coins: 2, cap: 100.15 }));
  close(two.high.price, 100.1);
  /* With the market order's limit nearer than its worst price, that limit holds: 15 coins reach 100.5, 16 do not. */
  assert.equal(wayPrice("balanced", input({ coins: 15, cap: 110 })).ok, true);
  assert.deepEqual(wayPrice("balanced", input({ coins: 16, cap: 110 })), { way: "balanced", ok: false, why: "THIN" });
  /* No worst price — no book to take it from — no figure. */
  assert.deepEqual(wayPrice("balanced", input({ cap: null })), { way: "balanced", ok: false, why: "NO_BOOK" });
});

test("Balanced: a spread wider than its worst price — the other side already past it — is said as such, never a figure from resting alone", () => {
  /* A buy whose worst price is under the best ask could only ever rest: its take at the end has no level to reach. */
  assert.deepEqual(wayPrice("balanced", input({ coins: 1, cap: 100.05 })), { way: "balanced", ok: false, why: "PAST_CAP" });
  assert.deepEqual(wayPrice("balanced", input({ side: "short", coins: 1, cap: 99.95 })), { way: "balanced", ok: false, why: "PAST_CAP" });
  /* A real spread of 1.5 % against the chase's 1 %: the market moved beyond its reach. */
  const wide = { bids: [{ price: 99, size: 5 }], asks: [{ price: 100.5, size: 5 }] };
  assert.deepEqual(wayPrice("balanced", input({ book: wide, coins: 1, cap: 99.99 })), { way: "balanced", ok: false, why: "PAST_CAP" });
  assert.equal(wayPrice("urgent", input({ book: wide, coins: 1 })).ok, true, "Urgent still takes it, within 2 %");
  /* At the best ask exactly: what lies there is in reach. */
  const p = wayPrice("balanced", input({ coins: 2, cap: 100.1 }));
  close(p.high.price, 100.1);
  close(p.low.price, 99.9);
});

test("a short: the same ways from the other side of the book", () => {
  const [passive, balanced, urgent] = smartPrices(input({ side: "short", coins: 4, cap: 98.9 }));
  close(passive.low.price, 100.1);
  close(balanced.low.price, 100.1);
  /* 2 at 99.9 and 2 at 99.8. */
  close(urgent.low.price, 99.85);
  close(urgent.low.slippageUsd, 4 * 0.15);
  assert.deepEqual(balanced.high, urgent.low);
  close(urgent.bound, 98);
});

test("the order of cost: Passive never dearer than Balanced resting, Balanced never dearer than Urgent on the same book", () => {
  for (const coins of [0.1, 1, 4, 10, 15]) {
    for (const side of ["long", "short"]) {
      const [passive, balanced, urgent] = smartPrices(input({ side, coins, cap: side === "long" ? 105 : 95 }));
      assert.ok(passive.low.allInUsd <= balanced.low.allInUsd + 1e-12, `${side} ${coins}`);
      assert.ok(balanced.low.allInUsd <= balanced.high.allInUsd + 1e-12);
      close(balanced.high.allInUsd, urgent.low.allInUsd);
    }
  }
});

test("nothing to count: no size, no book, a book crossed, a rate not known — no figure for any way", () => {
  for (const way of FILL_WAYS) {
    assert.deepEqual(wayPrice(way, input({ coins: 0 })), { way, ok: false, why: "NO_SIZE" });
    assert.deepEqual(wayPrice(way, input({ coins: Number.NaN })), { way, ok: false, why: "NO_SIZE" });
    assert.deepEqual(wayPrice(way, input({ book: null })), { way, ok: false, why: "NO_BOOK" });
    assert.deepEqual(wayPrice(way, input({ book: { bids: [{ price: 101, size: 1 }], asks: [{ price: 100, size: 1 }] } })), { way, ok: false, why: "NO_BOOK" });
    assert.deepEqual(wayPrice(way, input({ rates: { ...RATES, takerRate: Number.NaN } })), { way, ok: false, why: "NO_RATE" });
    assert.deepEqual(wayPrice(way, input({ rates: { ...RATES, rxnTake: Number.POSITIVE_INFINITY } })), { way, ok: false, why: "NO_RATE" });
  }
});

test("levels with no price or no size are not counted as liquidity", () => {
  const holes = { bids: BOOK.bids, asks: [{ price: 100.1, size: 0 }, { price: 100.1, size: 1 }, { price: -1, size: 5 }, { price: 100.2, size: 1 }] };
  const p = wayPrice("urgent", input({ book: holes, coins: 2 }));
  close(p.low.price, 100.15);
});

test("all three at once, in the ticket's order, each with its own name", () => {
  const all = smartPrices(input());
  assert.deepEqual(all.map((p) => p.way), ["passive", "balanced", "urgent"]);
  assert.ok(all.every((p) => p.ok));
});
