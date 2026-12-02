import { test } from "node:test";
import assert from "node:assert/strict";

import { bookLineOf, bookPriceOf, candlesOf, CANDLE_MS, claimStands, FUNDING_HOUR_MS, fillsOrder, firstReach, kindOfLine, LIMIT_FILL, marketDecides, noBetter, orderKeyOf, orderOfKey, priceOk, RATE_MOST, ratesOf, reaches, wholeFrom, worstOfMinute } from "./league-fills.ts";
import { MARK_MS } from "./league.ts";

// The Practice league's fills as RXN's server decides them, from one-minute candles.

const M = CANDLE_MS;
const HOUR = 3_600_000;
const T = Date.UTC(2026, 11, 1, 10);
const c = (k, l, h, o, cl) => ({ t: T + k * M, l, h, ...(o ? { o } : {}), ...(cl ? { c: cl } : {}) });
const line = (over) => ({ id: "x", coin: "BTC", t: T + 30_000, what: "market", side: "buy", price: "100", size: "1", fee: "0", realised: "0", after: "1", ...over });

test("a fill's minute: on the trader's worse side only, no slack; the minute before only in the first two seconds", () => {
  const minutes = [c(-1, 90, 95), c(0, 99, 104)];
  assert.equal(priceOk(line({ price: "99" }), minutes), true, "a buy at the low");
  assert.equal(priceOk(line({ price: "98.99" }), minutes), false, "a buy under the low by any amount");
  assert.equal(priceOk(line({ price: "110" }), minutes), true, "paying over the high is the trader's loss and stands");
  assert.equal(priceOk(line({ side: "sell", price: "104.01" }), minutes), false);
  assert.equal(priceOk(line({ t: T + 1_000, price: "91" }), minutes), true, "in the first two seconds the minute that just ended stands too");
  assert.equal(priceOk(line({ t: T + 5_000, price: "91" }), minutes), false);
  assert.equal(priceOk(line({ t: T + 2 * M }), minutes), null, "no candle yet: not known");
});

test("whole minutes only: the market decides an order from the first minute that starts after it came — never the one it came in", () => {
  assert.equal(wholeFrom(T), T, "came on the minute: that minute is whole");
  assert.equal(wholeFrom(T + 1), T + M);
  assert.equal(wholeFrom(T + 30_000), T + M);
  assert.equal(marketDecides(T + 59_999, T + 30_000), false, "said in the minute the order came in: by hand");
  assert.equal(marketDecides(T + M, T + 30_000), true);
  // The minute's low (99.5) came in its first seconds; the buy limit at 100 came at :30 with the market at 100.5.
  const minutes = [c(0, 99.5, 100.6, 100.4, 100.5), c(1, 100.2, 100.8, 100.5, 100.6), c(2, 99.8, 100.4, 100.4, 100)];
  const buy = { px: 100, side: "buy", kind: "limit" };
  assert.equal(firstReach(buy, minutes, T + 30_000, T + 10 * M)?.t, T + 2 * M, "the low before it came is no fill of it");
  assert.equal(firstReach(buy, minutes, T, T + 10 * M)?.t, T, "there from the minute's start: that minute is its");
  // A stop whose next whole minute opens past it from the close of the minute it came in: a gap it rested through.
  const gapped = [c(0, 100, 101, 100.5, 100.8), c(1, 101.5, 102, 101.6, 101.8)];
  assert.deepEqual(firstReach({ px: 101.2, side: "buy", kind: "stop" }, gapped, T + 30_000, T + 10 * M), { t: T + M, gap: 101.6 });
  assert.deepEqual([kindOfLine("take_profit"), kindOfLine("stop_limit"), kindOfLine("market")], ["exit", "stop", null]);
});

test("a stop-limit past a gap beyond its limit: never a fill at the open — it rests there as a limit, as Demo wakes it, and fills once the price trades through", () => {
  // A buy stop at 100 with its limit at 101; the market closes at 99.5 and opens the next minute at 102.
  const sl = { coin: "BTC", px: 100, side: "buy", size: 1, kind: "stop", limit: 101 };
  const gap = [c(0, 99, 99.8, 99.2, 99.5), c(1, 101.5, 102.5, 102, 102.2), c(2, 101.2, 102, 102, 101.5), c(3, 100.6, 101.6, 101.5, 101)];
  const reach = firstReach(sl, gap, T, T + 10 * M);
  assert.deepEqual(reach, { t: T + 3 * M, gap: null, limit: true }, "the first minute that traded through its limit");
  assert.equal(bookPriceOf(sl, reach), 101, "at its limit");
  assert.equal(firstReach({ ...sl, limit: undefined }, gap, T, T + 10 * M).gap, 102, "a plain stop: past the gap at the open");
  // The gap within the limit: at the open, as a stop.
  assert.deepEqual(firstReach({ ...sl, limit: 103 }, gap, T, T + 10 * M), { t: T + M, gap: 102 });
  // Woken by the open and through the limit later in the same minute: filled there, at its limit.
  const back = [c(0, 99, 99.8, 99.2, 99.5), c(1, 100.5, 102.5, 102, 100.8)];
  assert.deepEqual(firstReach(sl, back, T, T + 10 * M), { t: T + M, gap: null, limit: true });
  // A fill said for it: no better than its trigger, never past its limit.
  const said = (price) => line({ what: "stop_limit", price: String(price), size: "1", t: T + 3 * M + 5_000 });
  assert.equal(fillsOrder(said(100.9), sl), true);
  assert.equal(fillsOrder(said(101.2), sl), false, "past its limit");
  assert.equal(fillsOrder(said(99.9), sl), false, "better than its trigger");
  assert.equal(claimStands(said(101), sl, reach), true);
  assert.equal(claimStands(said(100.9), sl, reach), false, "better than RXN's own fill there");
  assert.deepEqual(orderOfKey(orderKeyOf(sl)), sl);
  assert.equal(orderOfKey("BTC|limit|buy|100|1|101"), null, "a limit carries no limit of its own");
});

test("no price of its moment: a fill counts at the worst of its minute — a buy at the high, a sell at the low", () => {
  const minutes = [c(0, 99, 104)];
  assert.equal(worstOfMinute(line({ price: "99" }), minutes), 104);
  assert.equal(worstOfMinute(line({ side: "sell", price: "104" }), minutes), 99);
  assert.equal(worstOfMinute(line({ side: null }), minutes), null);
  assert.equal(worstOfMinute(line({ t: T + 3 * M }), minutes), null);
});

test("a resting stop or exit: the first minute the market reached it — a range that holds it, or a gap past it — and RXN's fill there", () => {
  const minutes = [c(0, 100, 102, 101, 101), c(1, 99.5, 101, 101, 100), c(2, 96, 97, 97, 96.5), c(3, 95, 99, 96, 98)];
  const sl = (px) => ({ px, side: "sell", kind: "exit" });
  assert.deepEqual(firstReach(sl(99.5), minutes, T, T + 10 * M), { t: T + M, gap: null });
  assert.deepEqual(firstReach(sl(98), minutes, T, T + 10 * M), { t: T + 2 * M, gap: 97 }, "opened past it from the close before");
  assert.equal(firstReach(sl(90), minutes, T, T + 10 * M), null);
  assert.deepEqual(firstReach(sl(99.5), minutes, T + 2 * M, T + 10 * M), { t: T + 2 * M, gap: 97 }, "from where it starts — a gap from the close before it counts");
  assert.equal(firstReach(sl(99.8), minutes, T + 3 * M, T + 10 * M), null, "only from where it starts");
  assert.deepEqual(firstReach({ px: 99.5, side: "buy", kind: "stop" }, minutes, T, T + 10 * M), { t: T + M, gap: null }, "a stop at a touch too");
  const buy = { coin: "BTC", px: 98, side: "buy", size: 0.5, kind: "limit" };
  const key = orderKeyOf(buy);
  assert.deepEqual(orderOfKey(key), buy);
  assert.equal(orderOfKey("BTC|entry|buy|98|0.5"), null, "a key of no kind the browser sends: none");
  assert.equal(bookPriceOf(buy, { t: T + 2 * M, gap: 97 }), 98, "a buy limit gapped through: its own price, the worse for it");
  const stop = { ...buy, px: 96.5, kind: "stop" };
  assert.equal(bookPriceOf(stop, { t: 0, gap: 97 }), 97, "a buy stop gapped past: the open");
  const booked = bookLineOf(key, { t: T + 2 * M, gap: null }, T + HOUR);
  assert.deepEqual([booked.t, booked.price, booked.size, booked.book, booked.side], [T + 3 * M - 1, "98", "0.5", "entry", "buy"]);
  assert.equal(booked.id, `book:${key}:${T + 2 * M}`, "one id a reach: booked twice is booked once");
  assert.equal(bookLineOf(orderKeyOf({ ...buy, kind: "stop" }), { t: T, gap: null }, T).book, "entry", "a stop is an entry too");
  assert.equal(bookLineOf(orderKeyOf({ ...buy, side: "sell", size: null, kind: "exit" }), { t: T, gap: null }, T).book, "exit");
});

test("a resting limit fills only once the price trades through it, as Demo fills it: a wick exactly to its price is no fill; a tick past it is", () => {
  assert.equal(LIMIT_FILL, "through", "Demo's paper account takes this rule from here");
  const buy = { px: 100, side: "buy", kind: "limit" };
  const sell = { px: 100, side: "sell", kind: "limit" };
  // A wick down to 100.0 exactly, then back up; an hour on, a wick to 99.9 — one tick through.
  const minutes = [c(0, 100.5, 101, 101, 100.6), c(1, 100, 100.8, 100.6, 100.7), c(2, 100.2, 100.9, 100.7, 100.5), c(3, 99.9, 100.6, 100.5, 100.4)];
  assert.equal(reaches(buy, minutes[1], minutes[0]), null, "exactly to the limit: no fill");
  assert.deepEqual(firstReach(buy, minutes, T, T + 10 * M), { t: T + 3 * M, gap: null }, "the first minute it went through");
  assert.equal(firstReach(buy, minutes.slice(0, 3), T, T + 10 * M), null);
  // The touch rule of a stop at the same price fills at the wick exactly.
  assert.deepEqual(firstReach({ ...buy, kind: "stop" }, minutes, T, T + 10 * M), { t: T + M, gap: null });
  // A sell limit: over its price only.
  const up = [c(0, 99, 99.5, 99.2, 99.4), c(1, 99.3, 100, 99.4, 99.6), c(2, 99.5, 100.1, 99.6, 100)];
  assert.deepEqual(firstReach(sell, up, T, T + 10 * M), { t: T + 2 * M, gap: null });
  // A gap through it: at its own price, the worse for the holder.
  const gap = [c(0, 101, 102, 101.5, 101.2), c(1, 98, 99, 99, 98.5)];
  const reach = firstReach(buy, gap, T, T + 10 * M);
  assert.deepEqual(reach, { t: T + M, gap: null });
  assert.equal(bookPriceOf({ coin: "BTC", size: 1, ...buy }, reach), 100);
  // A price a float's last digits under the limit is the limit.
  assert.equal(reaches(buy, { t: T, l: 100 * (1 - 1e-12), h: 101 }, null), null);
});

test("a fill said for an order: never at a better price than the order's — worse by a stop's slip at most — and only where the market first reached it", () => {
  const stop = { coin: "BTC", px: 90_000, side: "sell", size: null, kind: "exit" };
  const said = (price, over = {}) => line({ what: "stop_loss", side: "sell", price: String(price), size: "1", after: "0", ...over });
  assert.equal(fillsOrder(said(90_000), stop), true, "at its price");
  assert.equal(fillsOrder(said(89_950), stop), true, "worse by under 0.1 %: a stop's slip");
  assert.equal(fillsOrder(said(90_001), stop), false, "better by any amount: not its fill");
  assert.equal(fillsOrder(said(89_900), stop), false, "worse by more than 0.1 %");
  assert.equal(fillsOrder(said(90_000, { after: "0.5" }), stop), false, "a whole-position exit leaves it flat");
  const limit = { coin: "BTC", px: 90_000, side: "buy", size: 1, kind: "limit" };
  assert.equal(fillsOrder(line({ what: "limit", price: "90000" }), limit), true, "a limit's fill");
  assert.equal(fillsOrder(line({ what: "stop", price: "90000" }), limit), false, "a stop's fill is no limit's");
  assert.equal(fillsOrder(line({ what: "stop_limit", price: "90000" }), { ...limit, kind: "stop" }), true, "a stop-limit taken at its trigger: a stop's");
  assert.equal(noBetter("buy", 100, 100), true);
  assert.equal(noBetter("buy", 99.99, 100), false);
  const reach = { t: Math.floor(T / M) * M, gap: null };
  assert.equal(claimStands(said(90_000), stop, reach), true);
  assert.equal(claimStands(said(90_000, { t: reach.t + M + 5_000 }), stop, reach), true, "the next minute: a fill played back at its minute's end");
  assert.equal(claimStands(said(90_000, { t: reach.t + 2 * M + 5_000 }), stop, reach), false, "any other minute is not the fill");
  assert.equal(claimStands(said(90_000), stop, null), false, "the market never reached it");
  assert.equal(claimStands(said(90_000), stop, { t: reach.t, gap: 89_500 }), false, "past a gap: never better than the open");
  assert.equal(claimStands(said(89_400), stop, { t: reach.t, gap: 89_500 }), true);
});

test("funding: Hyperliquid's rate of each hour, to the hour; one past what the venue ever pays is left out", () => {
  assert.equal(FUNDING_HOUR_MS, MARK_MS, "the hour funding is paid on is the count's own hour");
  const rates = ratesOf([{ time: T + 37, fundingRate: "0.0000125" }, { time: T + HOUR + 12, fundingRate: String(RATE_MOST * 2) }, { time: "x", fundingRate: "1" }]);
  assert.deepEqual([...rates], [[T, 0.0000125]]);
  assert.deepEqual([...ratesOf(null)], []);
});

test("candles: the venue's shape, oldest first; anything else left out", () => {
  assert.deepEqual(candlesOf([{ t: T + M, h: "2", l: "1", o: "1.5", c: "1.2" }, { t: T, h: "1", l: "2" }, { t: T, h: "3", l: "1" }]), [{ t: T, h: 3, l: 1 }, { t: T + M, h: 2, l: 1, o: 1.5, c: 1.2 }]);
});
