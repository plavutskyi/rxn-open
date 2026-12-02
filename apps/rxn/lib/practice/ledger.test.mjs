import { test } from "node:test";
import assert from "node:assert/strict";

import { appendLedger, emptyStored, leagueScore, LEAGUE_RULES, LEDGER_KEPT, NOTHING_CARRIED, parseStored, totalsOf } from "./ledger.ts";
import { PRACTICE_START } from "./rules.ts";

const entry = (over = {}) => ({ id: "BTC:0:trade-1", coin: "BTC", t: 1_000, what: "market", side: "buy", price: "77600", size: "0.1", fee: "5.044", realised: "0", worst: false, after: "0.1", leverage: 5, ...over });

test("the account's cash is the start with what was realised, less fees and funding paid", () => {
  const ledger = [
    entry(),
    entry({ id: "BTC:0:trade-2", what: "close", side: "sell", price: "78000", realised: "40", fee: "5.07", after: "0", leverage: null }),
    entry({ id: "BTC:0:trade-3", what: "funding", side: null, price: null, size: null, fee: "0", realised: "-1.5", after: "0.1", leverage: null }),
  ];
  const t = totalsOf(PRACTICE_START, ledger);
  assert.equal(t.realised, 40);
  assert.equal(t.fees, 10.114);
  assert.equal(t.funding, 1.5);
  assert.equal(t.cash, 10_000 + 40 - 10.114 - 1.5);
  assert.equal(t.trades, 2);
});

test("the journal keeps the newest lines and carries what it cut in the sums", () => {
  const many = Array.from({ length: LEDGER_KEPT + 5 }, (_, i) => entry({ id: `BTC:0:trade-${i}`, realised: "1", fee: "0.1" }));
  const { ledger, carried } = appendLedger([], NOTHING_CARRIED, many);
  assert.equal(ledger.length, LEDGER_KEPT);
  assert.equal(carried.trades, 5);
  const t = totalsOf(PRACTICE_START, ledger, carried);
  assert.equal(t.trades, LEDGER_KEPT + 5);
  assert.ok(Math.abs(t.cash - (10_000 + (LEDGER_KEPT + 5) * 0.9)) < 1e-6);
  // The same lines twice are counted once.
  assert.equal(appendLedger(ledger, carried, ledger.slice(-3)).ledger.length, LEDGER_KEPT);
});

test("what the browser kept is read back defensively: a damaged record is dropped, a foreign one never trusted", () => {
  assert.deepEqual(parseStored(null, 5), emptyStored(5));
  assert.deepEqual(parseStored("{nope", 5), emptyStored(5));
  assert.deepEqual(parseStored(JSON.stringify({ v: 2, start: 10 }), 5), emptyStored(5));
  const good = {
    v: 1,
    start: 10_000,
    on: true,
    since: 1,
    ledger: [entry(), { ...entry({ id: "x" }), price: "1e5" }, { ...entry({ id: "y" }), what: "steal" }, { ...entry({ id: "z" }), coin: "<script>" }],
    carried: NOTHING_CARRIED,
    books: {
      BTC: { v: 1, coin: "BTC", at: 1, last: "77600", margin: "cross", position: { size: "0.1", entry: "77600", margin: "1552" }, orders: [{ type: "exits", side: "sell", tp: "80000", sl: null, triggerKind: "mark" }] },
      ETH: { v: 1, coin: "BTC", at: 1, last: "1", margin: "isolated", position: null, orders: [] },
      HYPE: { v: 1, coin: "HYPE", at: 1, last: "40", margin: "isolated", position: { size: "1", entry: "0", margin: "10" }, orders: [] },
      DOGE: { v: 1, coin: "DOGE", at: 1, last: "0.1", position: { size: "1", entry: "0.1", margin: "0.05" }, orders: [] },
      SOL: { v: 1, coin: "SOL", at: 1, last: "180", margin: "isolated", position: null, orders: [{ type: "entry", kind: "limit", side: "buy", size: "1", price: null, trigger: null, triggerKind: "mark", tp: null, sl: null, leverage: "2" }] },
    },
  };
  const read = parseStored(JSON.stringify(good), 5);
  assert.equal(read.on, true);
  assert.deepEqual(read.ledger.map((e) => e.id), ["BTC:0:trade-1"]);
  assert.deepEqual(Object.keys(read.books), ["BTC"], "a book under another coin's name, an entry at zero, no margin mode and a limit without a price are dropped");
  assert.equal(read.books.BTC.position.size, "0.1");
  assert.equal(read.books.BTC.margin, "cross");
});

test("the league's figures come from the person's own journal: return, drawdown, Sortino, trades, leverage", () => {
  const ledger = [];
  let i = 0;
  for (const r of [50, -20, 30, -10, 40, -5, 25, 10, -15, 20]) {
    ledger.push(entry({ id: `o${i}`, realised: "0", fee: "1", leverage: 5 }));
    ledger.push(entry({ id: `c${i}`, what: "close", realised: String(r), fee: "1", leverage: null }));
    i += 1;
  }
  const t = totalsOf(PRACTICE_START, ledger);
  const score = leagueScore(PRACTICE_START, ledger, t.cash);
  assert.equal(score.trades, 20);
  assert.ok(score.returnPct > 0);
  assert.ok(score.drawdownPct > 0 && score.drawdownPct < 1);
  assert.ok(score.sortino !== null && score.sortino > 0);
  assert.equal(score.counts, true);
  const reckless = leagueScore(PRACTICE_START, [...ledger, entry({ id: "big", leverage: LEAGUE_RULES.maxLeverage + 10 })], t.cash);
  assert.equal(reckless.counts, false, "above the league's leverage, not counted");
  assert.equal(leagueScore(PRACTICE_START, ledger.slice(0, 4), t.cash).counts, false, "too few trades");
});
