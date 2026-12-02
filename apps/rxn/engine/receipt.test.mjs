import assert from "node:assert/strict";
import test from "node:test";

import { PROMISES_KEPT, RECEIPT_SAME_USD, SENT_SETTLES_MS, TAKE_SETTLES_MS, factOf, fillKey, keepPromise, practicePromise, promiseFromFull, promiseMoved, promiseOf, promisedAt, receiptFillsOf, receiptOf, receiptsOf, settlePromise, splitPracticeFee, twapKey } from "./receipt.ts";

const OWNER = "0x1111111111111111111111111111111111111111";
const CLOID = "0x8f2a0c11223344556677889900aabb00";
const NOW = Date.parse("2026-11-07T12:00:00Z");

/** A promise as the ticket keeps it: a market long of 0.01 BTC at a middle of 100 000, 4 bps of slippage, 4.5 + 2 of fees. */
const promise = (over = {}) => ({
  v: 1,
  id: CLOID,
  alt: [],
  place: "live",
  account: OWNER,
  coin: "BTC",
  side: "long",
  kind: "market",
  rests: false,
  at: NOW - 30_000,
  coins: 0.01,
  ref: 100_000,
  average: 100_040,
  taken: 1,
  slippageBps: 4,
  exchangeBps: 4.5,
  rxnBps: 2,
  liquidation: 91_000,
  state: "placed",
  ...over,
});

/** A raw fill of `userFills`, in Hyperliquid's own words. */
const raw = (over = {}) => ({
  coin: "BTC",
  px: "100040",
  sz: "0.01",
  side: "B",
  time: NOW - 29_000,
  startPosition: "0",
  dir: "Open Long",
  closedPnl: "0",
  hash: "0x" + "ab".repeat(32),
  oid: 77,
  crossed: true,
  fee: "0.65026",
  tid: 9001,
  cloid: CLOID.toUpperCase().replace("0X", "0x"),
  feeToken: "USDC",
  builderFee: "0.20008",
  ...over,
});

const fill = (over = {}) => receiptFillsOf([raw(over)], OWNER)[0];

test("the fills read with what the engine's reading drops: the cloid as the order's key, the taker flag, the liquidation", () => {
  const [f] = receiptFillsOf([raw()], OWNER);
  assert.equal(f.key, CLOID, "the cloid, lower case");
  assert.equal(f.crossed, true);
  assert.equal(f.fee, 0.65026 - 0.20008, "Hyperliquid's fee less the builder's");
  assert.equal(f.builderFee, 0.20008);
  assert.equal(f.by, null);
  // No cloid: the order id on its market.
  assert.equal(receiptFillsOf([raw({ cloid: undefined })], OWNER)[0].key, "oid:BTC:77");
  assert.equal(fillKey("0xnot-a-cloid", "ETH", 5), "oid:ETH:5");
  // This account liquidated: said, whatever the cloid says.
  assert.equal(receiptFillsOf([raw({ liquidation: { liquidatedUser: OWNER.toUpperCase().replace("0X", "0x"), markPx: "1", method: "market" } })], OWNER)[0].by, "liquidation");
  // RXN's own tags, by the page's word: a close by an exits' id is a TP or SL.
  const byOf = (cloid, closes) => (cloid === CLOID && closes ? "exit" : null);
  assert.equal(receiptFillsOf([raw({ dir: "Close Long", side: "A" })], OWNER, byOf)[0].by, "exit");
  assert.equal(receiptFillsOf([raw()], OWNER, byOf)[0].by, null, "the same id opening is not an exit");
  // Spot and a fee in another token are not perps' dollars.
  assert.deepEqual(receiptFillsOf([raw({ coin: "@107" }), raw({ feeToken: "HYPE" })], OWNER), []);
  assert.equal(receiptFillsOf({}, OWNER), null);
});

test("the fact is the fills' sums to the cent, the average by size, the taker share where every fill says it", () => {
  const fact = factOf([fill({ px: "100000", sz: "0.004", fee: "0.26", builderFee: "0.08" }), fill({ px: "100100", sz: "0.006", fee: "0.39", builderFee: "0.12", crossed: false, tid: 9002, time: NOW - 20_000 })]);
  assert.equal(fact.coins, 0.01);
  assert.equal(fact.notional, 400 + 600.6);
  assert.equal(fact.average, (400 + 600.6) / 0.01);
  assert.ok(Math.abs(fact.exchangeUsd - (0.18 + 0.27)) < 1e-12);
  assert.ok(Math.abs(fact.rxnUsd - 0.2) < 1e-12);
  assert.ok(Math.abs(fact.taken - 0.4) < 1e-12);
  assert.equal(fact.fills, 2);
  assert.equal(fact.first, NOW - 29_000);
  assert.equal(fact.last, NOW - 20_000);
  assert.equal(factOf([fill({ crossed: undefined })]).taken, null, "a fill that does not say leaves the share unknown");
  assert.equal(factOf([]), null);
});

test("the promise at a size: its basis points on that size at the price it counts from — the ticket's own dollars", () => {
  const at = promisedAt(promise(), 0.01);
  assert.equal(at.slippageUsd, 0.4);
  assert.equal(at.exchangeUsd, 0.45);
  assert.equal(at.rxnUsd, 0.2);
  assert.ok(Math.abs(at.allInUsd - 1.05) < 1e-12);
  assert.ok(Math.abs(at.allInBps - 10.5) < 1e-9);
  const half = promisedAt(promise(), 0.005);
  assert.ok(Math.abs(half.allInUsd - 0.525) < 1e-12, "half the size, half the dollars");
  assert.ok(Math.abs(half.allInBps - 10.5) < 1e-9, "the same basis points");
  const bare = promisedAt(promise({ average: null, slippageBps: null, taken: null }), 0.01);
  assert.equal(bare.allInUsd, null, "no full price shown: none made up");
  assert.equal(bare.exchangeUsd, 0.45, "the fees still counted");
});

test("as promised: the fills at the expected average, the fees the ticket counted — no difference, «same»", () => {
  const r = receiptOf({ key: CLOID, place: "live", promise: promise(), fills: [fill({ fee: String(0.45 + 0.2), builderFee: "0.2" })], now: NOW });
  assert.equal(r.state, "filled");
  assert.ok(Math.abs(r.diff.usd) < RECEIPT_SAME_USD);
  assert.deepEqual(r.causes, [{ kind: "same" }]);
  assert.ok(Math.abs(r.came.allInUsd - r.promised.allInUsd) < 1e-9);
  assert.equal(r.came.exchangeUsd, r.fact.exchangeUsd, "what came is the fills' own fees");
});

test("the book moved: a dearer average is the price's difference, in dollars and basis points of the size", () => {
  // Filled at 100 060 instead of 100 040: 0.01 × 20 = $0.20 dearer, 2 bps of $1 000.
  const r = receiptOf({ key: CLOID, place: "live", promise: promise(), fills: [fill({ px: "100060", fee: "0.65", builderFee: "0.2" })], now: NOW });
  const book = r.causes.find((c) => c.kind === "book");
  assert.ok(Math.abs(book.usd - 0.2) < 1e-9);
  assert.ok(Math.abs(book.bps - 2) < 1e-6);
  assert.ok(r.diff.usd > 0.19 && r.diff.usd < 0.21);
  assert.ok(Math.abs(r.came.slippageUsd - 0.6) < 1e-9, "the promised slippage and the move");
  assert.ok(!r.causes.some((c) => c.kind === "same"));
  // A short that sold dearer than expected got the better price: below zero, cheaper.
  const short = receiptOf({ key: CLOID, place: "live", promise: promise({ side: "short", average: 99_960 }), fills: [fill({ side: "A", px: "99980", fee: "0.65", builderFee: "0.2" })], now: NOW });
  assert.ok(short.causes.find((c) => c.kind === "book").usd < 0);
  assert.ok(short.diff.usd < 0);
});

test("the fees moved: more taken from the book than expected is «taker», less «maker», the same share «rates»", () => {
  const resting = promise({ kind: "limit", rests: true, average: 100_000, taken: 0, slippageBps: 0, exchangeBps: 1.5, rxnBps: 2 });
  // The limit crossed the book: taker fee 4.5 bps instead of maker 1.5.
  const taker = receiptOf({ key: CLOID, place: "live", promise: resting, fills: [fill({ px: "100000", fee: "0.65", builderFee: "0.2", crossed: true })], now: NOW });
  const t = taker.causes.find((c) => c.kind === "taker");
  assert.ok(Math.abs(t.usd - 0.3) < 1e-9, "$0.45 paid where $0.15 was counted");
  // A market order that rested (never: but a fill the book made maker) — cheaper, «maker».
  const maker = receiptOf({ key: CLOID, place: "live", promise: promise(), fills: [fill({ fee: "0.35", builderFee: "0.2", crossed: false })], now: NOW });
  assert.ok(maker.causes.some((c) => c.kind === "maker" && c.usd < 0));
  // The same share, another rate (RXN's fee not riding): «rates».
  const rates = receiptOf({ key: CLOID, place: "live", promise: promise(), fills: [fill({ fee: "0.45", builderFee: "0" })], now: NOW });
  assert.ok(rates.causes.some((c) => c.kind === "rates" && Math.abs(c.usd + 0.2) < 1e-9));
});

test("a part filled: weighed at its own size, and said; nothing filled from an order that only takes, after its moment", () => {
  const r = receiptOf({ key: CLOID, place: "live", promise: promise(), fills: [fill({ sz: "0.004", fee: String((0.45 + 0.2) * 0.4), builderFee: String(0.2 * 0.4) })], now: NOW });
  assert.equal(r.state, "partial");
  assert.deepEqual(r.causes[0], { kind: "partial", filled: 0.004, of: 0.01 });
  assert.ok(Math.abs(r.promised.allInUsd - 1.05 * 0.4) < 1e-9, "the promise at the size filled");
  assert.ok(r.causes.some((c) => c.kind === "same"), "what filled filled as promised");
  const waiting = receiptOf({ key: CLOID, place: "live", promise: promise({ at: NOW - 1_000 }), fills: [], now: NOW });
  assert.equal(waiting.state, "waiting");
  const nothing = receiptOf({ key: CLOID, place: "live", promise: promise({ at: NOW - TAKE_SETTLES_MS - 1 }), fills: [], now: NOW });
  assert.equal(nothing.state, "nothing");
  assert.equal(nothing.promised.coins, 0.01, "the promise at the size sent");
  const resting = receiptOf({ key: CLOID, place: "live", promise: promise({ rests: true, at: NOW - 86_400_000 }), fills: [], now: NOW });
  assert.equal(resting.state, "waiting", "a limit may still rest");
});

test("no full price on the ticket: only the fees are weighed, and it says so", () => {
  const r = receiptOf({ key: CLOID, place: "live", promise: promise({ average: null, slippageBps: null, taken: null }), fills: [fill({ px: "100500", fee: "0.65", builderFee: "0.2" })], now: NOW });
  assert.equal(r.causes[0].kind, "unpriced");
  assert.equal(r.diff.priced, false);
  assert.equal(r.came.allInUsd, null);
  assert.ok(!r.causes.some((c) => c.kind === "book"), "no price to have moved from");
});

test("receipts: each order once, with its promise by cloid; no promise said by who placed it; promises without fills wait", () => {
  const other = "0x2222222222222222222222222222222222222222";
  const promises = [
    promise(),
    promise({ id: "0x" + "cd".repeat(15) + "00", at: NOW - 5_000, rests: true, kind: "limit" }),
    promise({ id: "0x" + "ef".repeat(15) + "00", account: other }),
    promise({ id: "practice|tab|BTC|0|paper-1", place: "practice", account: null }),
  ];
  const fills = [
    fill(),
    fill({ tid: 9002, sz: "0", px: "0" }),
    fill({ cloid: undefined, oid: 78, time: NOW - 10_000 }),
    { ...fill({ cloid: "0x72786e6775617264aabbccddeeff0000", oid: 79, side: "A", dir: "Close Long", time: NOW - 2_000 }), by: "guard" },
  ];
  const list = receiptsOf({ promises, fills, place: "live", account: OWNER.toUpperCase().replace("0X", "0x"), now: NOW });
  assert.deepEqual(
    list.map((r) => [r.key, r.state, r.promise ? "promise" : (r.by ?? "none")]),
    [
      ["0x72786e6775617264aabbccddeeff0000", "filled", "guard"],
      ["0x" + "cd".repeat(15) + "00", "waiting", "promise"],
      ["oid:BTC:78", "filled", "none"],
      [CLOID, "filled", "promise"],
    ],
  );
  // Another account's and practice's promises stay out; practice reads its own.
  const practice = receiptsOf({ promises, fills: [], place: "practice", now: NOW });
  assert.deepEqual(practice.map((r) => r.key), ["practice|tab|BTC|0|paper-1"]);
  // Fills read from a moment on: an older promise with no fill there is not known to have none.
  assert.equal(receiptsOf({ promises: [promise({ at: NOW - 100_000 })], fills: [], place: "live", account: OWNER, now: NOW, from: NOW - 50_000 }).length, 0);
  // The exits' id before the answer: an order with TP and SL is found by it too.
  const exits = "0x72786e6578697473" + "11".repeat(7) + "00";
  const bracket = receiptsOf({ promises: [promise({ id: "0x" + "99".repeat(15) + "00", alt: [exits], state: "sent" })], fills: [fill({ cloid: exits })], place: "live", account: OWNER, now: NOW });
  assert.equal(bracket[0].promise?.alt[0], exits);
});

test("promises kept: read back defensively, one per order, the newest kept; settled by Hyperliquid's answer", () => {
  assert.deepEqual(promiseOf(promise()), promise());
  for (const bad of [null, [], { ...promise(), v: 2 }, { ...promise(), coins: -1 }, { ...promise(), account: null }, { ...promise(), average: null }, { ...promise(), id: "<script>" }, { ...promise(), taken: 2 }]) assert.equal(promiseOf(bad), null, JSON.stringify(bad));
  assert.ok(promiseOf(promise({ place: "practice", account: null })));
  const one = keepPromise([], promise(), NOW);
  const two = keepPromise(one, promise({ coins: 0.02 }), NOW);
  assert.equal(two.length, 1, "the same id replaced");
  assert.equal(two[0].coins, 0.02);
  const old = keepPromise([promise({ id: "0x" + "00".repeat(16), at: NOW - 91 * 86_400_000 })], promise(), NOW);
  assert.equal(old.length, 1, "past 90 days a promise goes");
  let many = [];
  for (let i = 0; i < PROMISES_KEPT + 5; i += 1) many = keepPromise(many, promise({ id: `0x${i.toString(16).padStart(30, "0")}00`, at: NOW - i }), NOW);
  assert.equal(many.length, PROMISES_KEPT);
  assert.equal(many[0].at, NOW, "the newest first");
  // Hyperliquid's answer: taken under the exits' id — the promise stands there; refused — it goes.
  const exits = "0x72786e6578697473" + "11".repeat(7) + "00";
  const sent = [promise({ id: CLOID, alt: [exits], state: "sent" })];
  const taken = settlePromise(sent, CLOID, { ok: true, id: exits.toUpperCase().replace("0X", "0x") });
  assert.deepEqual([taken[0].id, taken[0].alt, taken[0].state], [exits, [], "placed"]);
  assert.deepEqual(settlePromise(sent, CLOID, { ok: false, id: null }), []);
  assert.equal(settlePromise(sent, CLOID, { ok: true, id: null })[0].id, CLOID, "no id said: the one it was kept under");
});

test("an order moved after the press: its price is the person's, not the book's — only its fees are weighed", () => {
  // A buy promised at 100 040, moved by the person to 95 000 and filled there: no «book moved in its favour».
  const moved = promiseMoved([promise()], CLOID.toUpperCase().replace("0X", "0x"))[0];
  assert.equal(moved.moved, true);
  const r = receiptOf({ key: CLOID, place: "live", promise: moved, fills: [fill({ px: "95000", fee: String(950 * 0.00065), builderFee: String(950 * 0.0002) })], now: NOW });
  assert.equal(r.causes[0].kind, "moved");
  assert.ok(!r.causes.some((c) => c.kind === "book"), "no price compared");
  assert.ok(!r.causes.some((c) => c.kind === "same"), "never «as promised»: its price was not the ticket's");
  assert.equal(r.diff.priced, false);
  assert.equal(r.came.allInUsd, null);
  // Kept and read back as moved; a promise of another order untouched.
  assert.deepEqual(promiseOf(moved), moved);
  assert.equal(promiseMoved([promise()], "0x" + "11".repeat(16))[0].moved, undefined);
  // No fill yet: the waiting receipt says it was moved.
  assert.deepEqual(receiptOf({ key: CLOID, place: "live", promise: { ...moved, rests: true }, fills: [], now: NOW }).causes, [{ kind: "moved" }]);
});

test("a maker rebate: Hyperliquid's rate below zero keeps the promise; RXN's never is", () => {
  const rebate = promise({ kind: "limit", rests: true, taken: 0, slippageBps: 0, average: 100_000, exchangeBps: -0.2, rxnBps: 0 });
  assert.deepEqual(promiseOf(rebate), rebate);
  assert.ok(promisedAt(rebate, 0.01).exchangeUsd < 0);
  assert.equal(promiseOf({ ...rebate, rxnBps: -1 }), null);
});

test("no fill, said for what it is: still in the book, gone from it, no answer, nothing filled", () => {
  const resting = promise({ kind: "limit", rests: true, at: NOW - 10 * 60_000 });
  assert.equal(receiptOf({ key: CLOID, place: "live", promise: resting, fills: [], now: NOW, open: new Set([CLOID]) }).state, "waiting");
  assert.equal(receiptOf({ key: CLOID, place: "live", promise: resting, fills: [], now: NOW, open: new Set() }).state, "gone");
  assert.equal(receiptOf({ key: CLOID, place: "live", promise: resting, fills: [], now: NOW, open: null }).state, "waiting", "open orders not read: not called gone");
  assert.equal(receiptOf({ key: CLOID, place: "live", promise: { ...resting, at: NOW - 1_000 }, fills: [], now: NOW, open: new Set() }).state, "waiting", "the open orders read before it stood");
  // Sent and never answered (a silence): not «nothing filled within its price limit».
  const silent = promise({ state: "sent", at: NOW - SENT_SETTLES_MS - 1 });
  assert.equal(receiptOf({ key: CLOID, place: "live", promise: silent, fills: [], now: NOW }).state, "unanswered");
  assert.equal(receiptOf({ key: CLOID, place: "live", promise: { ...silent, at: NOW - 1_000 }, fills: [], now: NOW }).state, "waiting");
  assert.equal(receiptsOf({ promises: [resting], fills: [], place: "live", account: OWNER, now: NOW, open: new Set() })[0].state, "gone");
});

test("a TWAP's slices are one order, said as an algorithm's; the answer settles the size that went", () => {
  const slices = receiptFillsOf([raw({ cloid: undefined, twapId: 4242, oid: 1, tid: 1 }), raw({ cloid: undefined, twapId: 4242, oid: 2, tid: 2, time: NOW - 20_000 }), raw({ cloid: undefined, twapId: null, oid: 3, tid: 3 })], OWNER);
  assert.deepEqual(slices.map((f) => [f.key, f.by, f.twapId]), [[twapKey("BTC", 4242), "algo", 4242], [twapKey("BTC", 4242), "algo", 4242], ["oid:BTC:3", null, null]]);
  const list = receiptsOf({ promises: [], fills: slices, place: "live", account: OWNER, now: NOW });
  assert.equal(list.length, 2, "two orders, not three rows");
  assert.equal(list.find((r) => r.key === twapKey("BTC", 4242)).fact.fills, 2);
  // Settled: the size the tools' quote sent; no answer keeps it «sent».
  const [went] = settlePromise([promise({ state: "sent" })], CLOID, { ok: true, id: CLOID, coins: 0.0099 });
  assert.deepEqual([went.coins, went.state], [0.0099, "placed"]);
  assert.equal(settlePromise([promise({ state: "sent" })], CLOID, { ok: true, id: CLOID, answered: false })[0].state, "sent");
});

test("promises made: the ticket's full price as it counted it, or its fees alone; practice's line; practice's one fee split", () => {
  const full = { mid: 100_000, average: 100_040, taken: 1, slippageBps: 4, exchangeBps: 4.5, rxnBps: 2 };
  const base = { id: CLOID.toUpperCase().replace("0X", "0x"), alt: [], owner: OWNER, coin: "BTC", side: "long", kind: "market", tif: "Ioc", coins: 0.01, orderMid: 100_010, fires: null, full, takerRate: 0.00045, makerRate: 0.00015, rxnRate: 0.0002, liquidation: 91_000, at: NOW };
  const p = promiseFromFull(base);
  assert.deepEqual([p.id, p.ref, p.average, p.taken, p.state, p.rests], [CLOID, 100_000, 100_040, 1, "sent", false]);
  // No full price: the fees alone, the share by its kind — a post-only rests, anything else may take.
  const bare = promiseFromFull({ ...base, full: null });
  assert.deepEqual([bare.ref, bare.average, bare.taken, bare.slippageBps], [100_010, null, 1, null]);
  assert.ok(Math.abs(bare.exchangeBps - 4.5) < 1e-9, "the taker's rate, the dearer");
  const alo = promiseFromFull({ ...base, kind: "limit", tif: "Alo", full: null });
  assert.deepEqual([alo.taken, alo.rests], [0, true]);
  assert.ok(Math.abs(alo.exchangeBps - 1.5) < 1e-9, "the maker's rate");
  // A stop counts from where it fires.
  const stop = promiseFromFull({ ...base, kind: "stop", side: "short", fires: 98_000, full: { ...full, average: 99_960 } });
  assert.equal(stop.ref, 98_000);
  assert.equal(stop.average, 98_000 * (99_960 / 100_000));
  assert.equal(promiseFromFull({ ...base, coins: 0 }), null);
  const practice = practicePromise({ key: "p|t|BTC|0|paper-1", coin: "BTC", side: "short", kind: "market", coins: 0.01, ref: 100_000, limit: null, slippageBps: 3, hyperliquidRate: 0.00045, rxnRate: 0.0001, liquidation: null, at: NOW });
  assert.equal(practice.average, 100_000 * (1 - 3 / 10_000));
  assert.deepEqual(splitPracticeFee(0.55, 1_000, 0.0001), { hyperliquid: 0.55 - 0.1, rxn: 0.1 });
  assert.deepEqual(splitPracticeFee(0.05, 1_000, 0.0001), { hyperliquid: 0, rxn: 0.05 }, "never more than the fee");
});

test("a page that read once: a promise made after the read is judged by nothing there — it waits, never «nothing filled»", () => {
  const readAt = NOW - 5 * 60_000;
  // A market order kept by another tab a minute after the read, its moment long past: the read cannot know its fills.
  const later = promise({ at: readAt + 60_000 });
  assert.equal(receiptsOf({ promises: [later], fills: [], place: "live", account: OWNER, now: NOW, readAt })[0].state, "waiting");
  // A resting one after the read: not «gone» for missing from open orders read before it stood.
  assert.equal(receiptsOf({ promises: [{ ...later, rests: true }], fills: [], place: "live", account: OWNER, now: NOW, readAt, open: new Set() })[0].state, "waiting");
  // One made long enough before the read: the read speaks of it.
  const before = promise({ at: readAt - TAKE_SETTLES_MS - 1 });
  assert.equal(receiptsOf({ promises: [before], fills: [], place: "live", account: OWNER, now: NOW, readAt })[0].state, "nothing");
  // One made just before the read, its moment not past at the read: still waiting, whatever the clock says now.
  assert.equal(receiptsOf({ promises: [promise({ at: readAt - 1_000 })], fills: [], place: "live", account: OWNER, now: NOW, readAt })[0].state, "waiting");
});
