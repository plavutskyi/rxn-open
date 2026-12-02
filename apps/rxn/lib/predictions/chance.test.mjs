import { test } from "node:test";
import assert from "node:assert/strict";

import { ago, askCents, cents, centsExact, chanceNote, chanceOf, chancePercent, chanceRank, chanceValue, dayChance, tenthsOf } from "./chance.ts";

// The chance RXN shows: the kit's one rule — the middle of a tight book, «thin» past 10 points or with one side,
// the last trade said as a trade, nothing made up — and the «i» that says which applied.

test("a tight book reads its middle; 10 points apart is still tight, a hair more is thin", () => {
  const mid = chanceOf({ bid: 0.61, ask: 0.63 });
  assert.equal(mid.kind, "mid");
  assert.ok(Math.abs(mid.p - 0.62) < 1e-12 && Math.abs(mid.spread - 0.02) < 1e-12);
  assert.equal(chanceOf({ bid: 0.45, ask: 0.55 }).kind, "mid", "0.55 − 0.45 is the threshold, not past it");
  const thin = chanceOf({ bid: 0.4, ask: 0.6, last: 0.52 });
  assert.equal(thin.kind, "thin");
  assert.equal(thin.last, 0.52, "the last trade is kept beside a thin book — as a trade, not a chance");
  assert.equal(chanceValue(thin), null, "a thin market has no number to draw");
});

test("one side only is thin; no book reads the last trade with its time; nothing is nothing — never 50 / 50", () => {
  assert.deepEqual(chanceOf({ bid: 0.3, ask: null }), { kind: "thin", bid: 0.3, ask: null, spread: 1, last: null });
  assert.deepEqual(chanceOf({ bid: null, ask: null, last: 0.07, lastAt: 1_000 }), { kind: "last", p: 0.07, at: 1_000 });
  assert.deepEqual(chanceOf({ bid: null, ask: null }), { kind: "none" });
  assert.deepEqual(chanceOf({ bid: 1.2, ask: -0.1, last: Number.NaN }), { kind: "none" }, "prices outside 0–1 are not a book");
  assert.equal(chanceOf({ bid: 0.7, ask: 0.6 }).kind, "thin", "a crossed book is not a middle");
});

test("a book in tenths of a cent: levels inside a tenth are one row, never better than the book", () => {
  const asks = [{ price: 0.568, size: 5 }, { price: 0.56803, size: 10 }, { price: 0.56889, size: 2 }, { price: 0.5691, size: 3 }];
  assert.deepEqual(tenthsOf(asks, "ask"), [{ price: 0.568, size: 5 }, { price: 0.569, size: 12 }, { price: 0.57, size: 3 }], "an ask rounds up to its tenth");
  const bids = [{ price: 0.55838, size: 7 }, { price: 0.5572, size: 1 }, { price: 0.557, size: 4 }, { price: 0.5, size: 0 }];
  assert.deepEqual(tenthsOf(bids, "bid"), [{ price: 0.558, size: 7 }, { price: 0.557, size: 5 }], "a bid rounds down; an empty level drops");
  assert.deepEqual(tenthsOf([{ price: 0.99999, size: 3 }], "ask"), [{ price: 0.999, size: 3 }], "never a row at 100¢");
  assert.deepEqual(tenthsOf([{ price: 0.00001, size: 3 }], "bid"), [{ price: 0.001, size: 3 }], "nor at 0¢");
  assert.equal(askCents(0.56803), "56.9¢", "a button says the first ask row's figure, never a hair better");
  assert.equal(centsExact(0.81313), "81.313¢", "a limit and a resting order to the venue's tick");
  assert.equal(dayChance(0.62).kind, "day");
  assert.equal(dayChance(null).kind, "none");
  assert.match(chanceNote(dayChance(0.62), "Yes", 0)[0], /^62% is the middle of the Yes book as Hyperliquid listed it up to a minute ago/, "said as the venue's, never as a live bid and ask");
});

test("a thin market ranks by what is quoted, and still shows no percent", () => {
  const bidOnly = chanceOf({ bid: 0.997, ask: null });
  assert.equal(chanceValue(bidOnly), null);
  assert.ok(chanceRank(bidOnly) > chanceRank(chanceOf({ bid: 0.01, ask: 0.02 })), "bid at 99.7¢, no sellers: over a market at 1.5%");
  assert.equal(chanceRank(chanceOf({ bid: null, ask: 0.01 })), 0.01);
  assert.ok(chanceRank(chanceOf({ bid: 0.01, ask: null })) < chanceRank(chanceOf({ bid: 0.4, ask: 0.42 })), "bid at 1¢ alone: under a market at 41%");
  assert.equal(chanceRank(chanceOf({ bid: 0.2, ask: 0.6 })), 0.4, "both sides wide apart: their middle");
  assert.equal(chanceRank(chanceOf({ bid: null, ask: null })), null);
});

test("percent and cents as a person reads them: never 0 % or 100 % while the outcome is open", () => {
  assert.equal(chancePercent(0.62), "62%");
  assert.equal(chancePercent(0.001), "1%");
  assert.equal(chancePercent(0.999), "99%");
  assert.equal(chancePercent(1), "100%");
  assert.equal(cents(0.62), "62.0¢", "one place after the point, every price alike");
  assert.equal(cents(0.625), "62.5¢");
  assert.equal(cents(0.56889), "56.9¢");
  assert.equal(cents(0.004), "0.4¢");
  assert.equal(cents(0.99996), "99.9¢", "a share that can still lose is never 100¢");
  assert.equal(cents(0.00002), "0.1¢", "nor one that can still win 0¢");
  assert.equal(ago(0, 30_000), "just now");
  assert.equal(ago(0, 5 * 60_000), "5 min ago");
});

test("the «i» says which rule applied, with only the figures it read, and that it is not a forecast or advice", () => {
  const now = 10 * 60_000;
  const mid = chanceNote(chanceOf({ bid: 0.61, ask: 0.63 }), "Yes", now);
  assert.match(mid[0], /^62% is the middle of the Yes book: bid 61\.0¢, ask 63\.0¢\.$/);
  for (const note of [mid, chanceNote(chanceOf({ bid: 0.2, ask: 0.5 }), "Yes", now), chanceNote(chanceOf({ bid: null, ask: null, last: 0.3, lastAt: 0 }), "No", now), chanceNote({ kind: "none" }, "Yes", now)]) {
    assert.match(note.at(-1), /not RXN’s forecast and not advice/);
  }
  assert.match(chanceNote(chanceOf({ bid: 0.2, ask: 0.5 }), "Yes", now)[0], /30 points apart: any single number would be a guess/);
  assert.match(chanceNote(chanceOf({ bid: null, ask: null, last: 0.3, lastAt: 0 }), "No", now)[0], /No one is quoting No now\. The last trade was at 30.0¢, 10 min ago\./);
});
