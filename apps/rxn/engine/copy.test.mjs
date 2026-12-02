import assert from "node:assert/strict";
import test from "node:test";

import {
  bandLimit,
  BOOK_START,
  closeAll,
  closeLeg,
  COPY_MONTH_DAYS,
  COPY_RATE_CAP_BPS,
  COPY_SKIPS,
  copyMandateProblem,
  copyPlan,
  copyRatio,
  copyStop,
  exitOrder,
  exitOwed,
  feeDrag,
  followBook,
  leaderLegs,
  leaderOrders,
  moveBps,
  turnsOf,
} from "./copy.ts";
import { HYPERLIQUID_BASE_TAKER_RATE, MARKET_CLOSE_SLIPPAGE, MIN_ORDER_USD, marketLimitPrice } from "./market.ts";
import { HYPERLIQUID_BASE_MAKER_RATE } from "./ticket.ts";

const M = 1_000_000;
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
/** An order as expected, its dollars to a nano-dollar: 0.275 × 3,000 is 825.0000000000001 in a double. */
const orderIs = (actual, expected) => {
  const { notionalUsd: a, ...restA } = actual;
  const { notionalUsd: b, ...restB } = expected;
  assert.deepEqual(restA, restB);
  close(a, b);
};

/** A mandate that lets everything through unless a test says otherwise. */
const mandate = (o = {}) => ({ markets: ["ETH", "BTC", "xyz:TSLA"], maxLeverage: 5, dayLossUsd: 100, maxPositionUsd: 10_000, maxMoveBps: 30, maxLossUsd: 300, ...o });
const follower = (o = {}) => ({ budgetUsd: 3_000, held: 0, heldNotionalUsd: 0, dayLostUsd: 0, lostUsd: 0, ...o });
const fill = (o = {}) => ({ coin: "ETH", isBuy: true, price: 3_000, size: 10, startPosition: 0, ...o });
/** The leader holds $100,000; the follower $3,000 — 3 % of every fill. ETH: 4 decimals of size, as on Hyperliquid. */
const plan = (o = {}) =>
  copyPlan({
    fill: fill(o.fill),
    leaderCapitalUsd: o.capital ?? 100_000,
    leaderNow: o.leaderNow ?? (o.fill?.startPosition ?? 0) + ((o.fill?.isBuy ?? true) ? 1 : -1) * (o.fill?.size ?? 10),
    market: { szDecimals: o.szDecimals ?? 4, price: o.price ?? 3_000 },
    follower: follower(o.follower),
    mandate: mandate(o.mandate),
  });

test("a leader's fill: what it closes and what it opens, from the position before it", () => {
  assert.deepEqual(leaderLegs(fill()), { closes: 0, closedShare: 0, closesLong: null, opens: 10, opensLong: true }, "from flat: all opens");
  assert.deepEqual(leaderLegs(fill({ startPosition: 4 })), { closes: 0, closedShare: 0, closesLong: null, opens: 10, opensLong: true }, "a buy on a long adds");
  assert.deepEqual(leaderLegs(fill({ isBuy: false, size: 3, startPosition: 12 })), { closes: 3, closedShare: 0.25, closesLong: true, opens: 0, opensLong: null }, "a quarter of the long");
  assert.deepEqual(leaderLegs(fill({ isBuy: false, size: 0.3, startPosition: 0.1 + 0.2 })), { closes: 0.3, closedShare: 1, closesLong: true, opens: 0, opensLong: null }, "0.1 + 0.2 closed by 0.3 is the whole position");
  assert.deepEqual(leaderLegs(fill({ isBuy: false, size: 5, startPosition: 2 })), { closes: 2, closedShare: 1, closesLong: true, opens: 3, opensLong: false }, "Long > Short: the whole long closes, a short opens");
  assert.deepEqual(leaderLegs(fill({ isBuy: true, size: 1, startPosition: -4 })), { closes: 1, closedShare: 0.25, closesLong: false, opens: 0, opensLong: null }, "a buy on a short reduces it");
  assert.equal(leaderLegs(fill({ size: 0 })), null);
  assert.equal(leaderLegs(fill({ price: Number.NaN })), null);
});

test("the size: the budget's share of the leader, in coins, cut down to the lot — never rounded up", () => {
  assert.equal(copyRatio(3_000, 100_000), 0.03);
  assert.equal(copyRatio(3_000, 0), null, "a leader with nothing cannot be sized by");
  assert.equal(copyRatio(0, 100_000), null);

  const p = plan();
  assert.equal(p.ratio, 0.03);
  assert.equal(p.close, null, "an opening closes nothing");
  orderIs(p.open.order, { coin: "ETH", isBuy: true, size: "0.3", limitPrice: "3009", reduceOnly: false, coins: 0.3, notionalUsd: 900 });

  // 3 % of 6.6666 ETH is 0.199998: cut to 0.1999 on 4 decimals, to 0.19 on 2, to 0 on 0 — the follower's risk never grows past its share.
  assert.equal(plan({ fill: { size: 6.6666 } }).open.order.size, "0.1999");
  assert.equal(plan({ fill: { size: 6.6666 }, szDecimals: 2 }).open.order.size, "0.19");
  assert.equal(plan({ fill: { size: 6.6666 }, szDecimals: 0 }).open.skip, "BELOW_LOT", "a share under one lot is no order");
  assert.equal(plan({ fill: { coin: "BTC", price: 97_000, size: 0.33333 }, price: 97_000, szDecimals: 5 }).open.order.size, "0.00999", "0.33333 × 3 % = 0.0099999 BTC, cut on BTC's 5 decimals");
});

test("the minimum: under Hyperliquid's $10 at the lower of the price now and the limit — a skip, never a bigger order", () => {
  assert.equal(MIN_ORDER_USD, 10);
  // 3 % of 0.1111 ETH = 0.003333 → 0.0033 ETH; at $3,000 that is $9.90: under $10.
  assert.equal(plan({ fill: { size: 0.1111 } }).open.skip, "BELOW_MINIMUM");
  // 3 % of 0.1112 = 0.003336 → 0.0033 too: the cut to the lot decides, not the raw share.
  assert.equal(plan({ fill: { size: 0.1112 } }).open.skip, "BELOW_MINIMUM");
  // $10.00 exactly goes: 3 % of a third of a $1,000 coin, on 2 decimals, is 0.01 — $10 at the price, $10.03 at the limit.
  const at10 = plan({ fill: { price: 1_000, size: 1 / 3 + 1e-12 }, price: 1_000, szDecimals: 2 });
  assert.equal(at10.open.order.size, "0.01");
  close(at10.open.order.notionalUsd, 10);
  // A sell's limit is under the price: 0.0034 ETH at $3,000 is $10.20, at its limit of $2,991 only $10.17 — still fine…
  assert.equal(plan({ fill: { isBuy: false, size: 0.1134 } }).open.order.size, "0.0034");
  // …but a sell worth $10.02 at the price is $9.99 at its limit 30 bps lower: Hyperliquid would refuse it — so do we.
  const sell = plan({ fill: { isBuy: false, price: 1_002, size: 1 / 3 }, price: 1_002, szDecimals: 2 });
  assert.equal(sell.open.skip, "BELOW_MINIMUM");
});

test("the price ran: more than N bps from the leader's fill, either way, skips; exactly N goes; the limit holds the band", () => {
  close(moveBps(3_000, true, 3_009), 30);
  close(moveBps(3_000, false, 3_009), -30, 1e-9);
  assert.equal(plan({ price: 3_009 }).open.skip, null, "30 bps against the buyer, on a 30 bps mandate: goes");
  assert.equal(plan({ price: 3_009.5 }).open.skip, "PRICE_MOVED", "31.7 bps against: skipped");
  assert.equal(plan({ price: 2_990 }).open.skip, "PRICE_MOVED", "33 bps in the buyer's favour is still a moved market: skipped");
  assert.equal(plan({ price: 2_991 }).open.skip, null, "30 bps the other way: goes");
  assert.equal(plan({ price: 3_009.5, mandate: { maxMoveBps: 50 } }).open.skip, null, "the width is the mandate's");
  assert.equal(plan({ fill: { isBuy: false }, price: 2_990 }).open.skip, "PRICE_MOVED");
  assert.equal(plan({ fill: { isBuy: false }, price: 2_990 }).moveBps > 0, true, "a falling price is against a seller");

  // The limit is the band's edge rounded inward to a price Hyperliquid takes: never further than N bps from the leader.
  assert.equal(bandLimit(3_000, true, 30, 4), "3009");
  assert.equal(bandLimit(3_000, false, 30, 4), "2991");
  assert.equal(bandLimit(97_123, false, 7, 5), "97056", "97,055.01 is not a price: up to 97,056, inside the band");
  assert.equal(bandLimit(0.012345, true, 30, 0), "0.012382", "five significant figures");
  assert.equal(bandLimit(23.456, true, 0, 2), "23.456", "a zero band is the leader's own price");
  for (const sz of [0, 1, 2, 3, 4, 5]) {
    for (let i = 1; i < 400; i += 1) {
      const price = Number((10 ** ((i % 9) - 3) * (1 + i / 137)).toPrecision(5));
      if (10 ** -(6 - sz) > price / 100) continue; // no market has a tick of more than 1 % of its price
      for (const bps of [0, 5, 30, 100]) {
        for (const isBuy of [true, false]) {
          const edge = Number(bandLimit(price, isBuy, bps, sz));
          const far = isBuy ? ((edge - price) / price) * 10_000 : ((price - edge) / price) * 10_000;
          assert.ok(far <= bps + 1e-9, `${price} ${isBuy ? "buy" : "sell"} ${bps} bps sz ${sz}: ${edge} is ${far} bps away`);
        }
      }
    }
  }
});

test("the leader closed before the follower opened: nothing opens, and the close that follows finds nothing to close", () => {
  // The leader buys 10 and sells all 10 before the follower's order goes: the leader holds nothing now.
  assert.equal(plan({ leaderNow: 0 }).open.skip, "LEADER_CLOSED");
  assert.equal(plan({ leaderNow: -4 }).open.skip, "LEADER_CLOSED", "flipped short: the leader holds no long any more");
  assert.equal(plan({ leaderNow: 2 }).open.skip, null, "still long: the copy follows the fill as it was");
  const exit = plan({ fill: { isBuy: false, size: 10, startPosition: 10 }, leaderNow: 0 });
  assert.equal(exit.open, null);
  assert.equal(exit.close.skip, "NO_POSITION", "the leader's exit never becomes the follower's entry");
  // A flip the follower missed the long of: only the short opens.
  const flip = plan({ fill: { isBuy: false, size: 15, startPosition: 10 }, leaderNow: -5 });
  assert.equal(flip.close.skip, "NO_POSITION");
  assert.equal(flip.open.order.isBuy, false);
  assert.equal(flip.open.order.size, "0.15");
});

test("a way out: the same share of the follower's own position, reduce-only, never asked by the mandate", () => {
  // The leader sells a quarter of their 40 ETH; the follower, who holds 1.1 ETH, sells a quarter of it: 0.275.
  const quarter = plan({ fill: { isBuy: false, size: 10, startPosition: 40 }, follower: { held: 1.1, heldNotionalUsd: 3_300 } });
  orderIs(quarter.close.order, { coin: "ETH", isBuy: false, size: "0.275", limitPrice: "2760", reduceOnly: true, coins: 0.275, notionalUsd: 825 });
  // The whole position closes whole, whatever the lot of the share would have cut.
  const all = plan({ fill: { isBuy: false, size: 40, startPosition: 40 }, follower: { held: 1.2347, heldNotionalUsd: 3_704.1 } });
  assert.equal(all.close.order.size, "1.2347");
  // A third of 0.0002 ETH is under one lot: nothing to send.
  assert.equal(plan({ fill: { isBuy: false, size: 10, startPosition: 30 }, follower: { held: 0.0002 } }).close.skip, "BELOW_LOT");
  // A small close has no $10 minimum: Hyperliquid's minimum is for what opens (as the ticket counts, `ticket.ts`).
  assert.equal(plan({ fill: { isBuy: false, size: 10, startPosition: 20 }, follower: { held: 0.002 } }).close.order.size, "0.001");
  // Nothing stops it: a stopped copy, a lost day, a market off the list, a price far away, a cap passed.
  const stuck = plan({
    fill: { coin: "SOL", isBuy: true, size: 50, startPosition: -100, price: 150 },
    price: 120,
    szDecimals: 2,
    follower: { held: -3, heldNotionalUsd: 50_000, lostUsd: 999, dayLostUsd: 999 },
    leaderNow: -50,
  });
  orderIs(stuck.close.order, { coin: "SOL", isBuy: true, size: "1.5", limitPrice: "129.6", reduceOnly: true, coins: 1.5, notionalUsd: 180 });
  assert.equal(stuck.open, null);
  // A leader's close on a side the follower does not hold is no order: it would open.
  assert.equal(plan({ fill: { isBuy: false, size: 5, startPosition: 10 }, follower: { held: -0.2 } }).close.skip, "NO_POSITION");
});

test("a flip: the follower's long closes whole, then the short opens through the gates", () => {
  const p = plan({ fill: { isBuy: false, size: 30, startPosition: 10 }, leaderNow: -20, follower: { held: 0.3, heldNotionalUsd: 900 } });
  assert.equal(p.close.order.size, "0.3");
  assert.equal(p.close.order.reduceOnly, true);
  assert.equal(p.open.order.size, "0.6");
  assert.equal(p.open.order.isBuy, false);
  assert.equal(p.open.order.limitPrice, "2991");
  // The short alone is what the caps see: 0.6 ETH, $1,800 — not the long it closed.
  assert.equal(plan({ fill: { isBuy: false, size: 30, startPosition: 10 }, leaderNow: -20, follower: { held: 0.3, heldNotionalUsd: 900 }, mandate: { maxPositionUsd: 1_800 } }).open.skip, null);
  assert.equal(plan({ fill: { isBuy: false, size: 30, startPosition: 10 }, leaderNow: -20, follower: { held: 0.3, heldNotionalUsd: 900 }, mandate: { maxPositionUsd: 1_799 } }).open.skip, "POSITION");
});

test("the mandate's gates on an opening, each with its code, in a fixed order", () => {
  assert.equal(plan({ fill: { coin: "DOGE" } }).open.skip, "MARKET");
  assert.equal(plan({ follower: { dayLostUsd: 100 } }).open.skip, "DAY_LOSS", "the day's loss reached");
  assert.equal(plan({ follower: { dayLostUsd: 99.99 } }).open.skip, null);
  assert.equal(plan({ capital: 0 }).open.skip, "NO_CAPITAL");
  assert.equal(plan({ follower: { lostUsd: 300 } }).open.skip, "STOPPED");
  // The largest position: 0.3 ETH more on 3 held is 3.3 ETH = $9,900 ≤ $10,000; on 3.1 held, $10,200 > it.
  assert.equal(plan({ follower: { held: 3, heldNotionalUsd: 9_000 } }).open.skip, null);
  assert.equal(plan({ follower: { held: 3.1, heldNotionalUsd: 9_300 } }).open.skip, "POSITION");
  // Leverage — everything the copy holds over the budget: $14,200 + $900 = $15,100 > 5 × $3,000.
  assert.equal(plan({ follower: { heldNotionalUsd: 14_100 } }).open.skip, null, "$15,000 is 5× exactly");
  assert.equal(plan({ follower: { heldNotionalUsd: 14_200 } }).open.skip, "LEVERAGE");
  // When several fail, the first in the list speaks.
  assert.equal(plan({ fill: { coin: "DOGE" }, follower: { lostUsd: 300, dayLostUsd: 100 }, capital: 0, leaderNow: 0, price: 9_000 }).open.skip, "STOPPED");
  assert.equal(plan({ fill: { coin: "DOGE" }, follower: { dayLostUsd: 100 } }).open.skip, "MARKET");
  assert.equal(plan({ leaderNow: 0, price: 9_000 }).open.skip, "LEADER_CLOSED");
  assert.equal(plan({ price: 9_000, fill: { size: 0.0001 } }).open.skip, "PRICE_MOVED");
  assert.deepEqual([...COPY_SKIPS], ["STOPPED", "MARKET", "DAY_LOSS", "NO_CAPITAL", "LEADER_CLOSED", "PRICE_MOVED", "BELOW_LOT", "BELOW_MINIMUM", "POSITION", "LEVERAGE", "NO_POSITION"]);

  assert.equal(copyMandateProblem(mandate()), null);
  assert.equal(copyMandateProblem(mandate({ markets: [] })), "MARKETS");
  assert.equal(copyMandateProblem(mandate({ markets: ["*"] })), "MARKETS", "never every market");
  assert.equal(copyMandateProblem(mandate({ maxLeverage: 0 })), "LEVERAGE");
  assert.equal(copyMandateProblem(mandate({ maxMoveBps: 10_000 })), "MOVE");
  assert.equal(copyMandateProblem(mandate({ maxLossUsd: -1 })), "LOSS");
  assert.equal(plan({ mandate: { markets: [] } }), null, "no copy under a mandate that cannot be");
});

test("a leader's run copied fill by fill: the follower stays the budget's share of the leader, within a lot", () => {
  // The leader: buys 10, adds 6, sells 4, flips to short 8 (sells 20), covers 8. The follower copies every fill as it comes.
  const run = [
    { isBuy: true, size: 10, price: 3_000 },
    { isBuy: true, size: 6, price: 3_010 },
    { isBuy: false, size: 4, price: 3_020 },
    { isBuy: false, size: 20, price: 3_015 },
    { isBuy: true, size: 8, price: 3_005 },
  ];
  let leader = 0;
  let held = 0;
  for (const f of run) {
    const start = leader;
    leader += f.isBuy ? f.size : -f.size;
    const p = copyPlan({
      fill: { coin: "ETH", ...f, startPosition: start },
      leaderCapitalUsd: 100_000,
      leaderNow: leader,
      market: { szDecimals: 4, price: f.price },
      follower: follower({ held, heldNotionalUsd: Math.abs(held) * f.price }),
      mandate: mandate(),
    });
    for (const leg of [p.close, p.open]) if (leg?.order) held += leg.order.isBuy ? leg.order.coins : -leg.order.coins;
    assert.ok(Math.abs(held - 0.03 * leader) < 1e-4 + 1e-12, `after ${f.isBuy ? "buy" : "sell"} ${f.size}: ${held} vs ${0.03 * leader}`);
  }
  assert.equal(leader, 0);
  close(held, 0, 1e-12);
});

test("the fees before the signature: 15 turns a month, all taker, 5 bps — 0.75 % of the budget to RXN, ≈ 1.43 % with Hyperliquid", () => {
  /*
   * A turn is the budget's worth of notional traded once: a fill of $3,000 on a $3,000 budget is one turn, so an open and
   * its close at 1× are two, and at 3× six. Every fee on Hyperliquid is a rate of the notional of a fill, so a month costs
   *
   *   fees ÷ budget = T × (taker share × taker rate + (1 − taker share) × maker rate + RXN's rate).
   *
   * 15 turns, all taker, RXN 5 bps: 15 × 0.05 % = 0.75 % of the budget a month from RXN alone. Hyperliquid's base taker
   * rate is 4.5 bps: 15 × 0.045 % = 0.675 %; together 15 × 0.095 % = 1.425 % — «≈ 1.43 %». On $3,000: $22.50
   * to RXN, $20.25 to Hyperliquid, $42.75 a month.
   */
  assert.equal(HYPERLIQUID_BASE_TAKER_RATE, 0.00045);
  const d = feeDrag({ budgetUsd: 3_000, turnsPerMonth: 15, takerShare: 1, takerRate: HYPERLIQUID_BASE_TAKER_RATE, makerRate: HYPERLIQUID_BASE_MAKER_RATE, rxnBps: 5 });
  close(d.volumeUsd, 45_000);
  close(d.rxnPct, 0.75);
  close(d.exchangePct, 0.675);
  close(d.totalPct, 1.425);
  assert.equal(d.totalPct.toFixed(2), "1.43");
  close(d.rxnUsd, 22.5);
  close(d.exchangeUsd, 20.25);
  close(d.totalUsd, 42.75);
  // The share of the budget does not depend on the budget.
  close(feeDrag({ budgetUsd: 250, turnsPerMonth: 15, takerShare: 1, takerRate: 0.00045, makerRate: 0.00015, rxnBps: 5 }).totalPct, 1.425);
  // Half of it resting in the book: Hyperliquid's part is 15 × (0.5 × 4.5 + 0.5 × 1.5) bps = 0.45 %; RXN's stays 0.75 %.
  const half = feeDrag({ budgetUsd: 3_000, turnsPerMonth: 15, takerShare: 0.5, takerRate: 0.00045, makerRate: 0.00015, rxnBps: 5 });
  close(half.exchangePct, 0.45);
  close(half.rxnPct, 0.75);
  // A maker rebate lowers Hyperliquid's part below zero for the maker share.
  close(feeDrag({ budgetUsd: 1_000, turnsPerMonth: 10, takerShare: 0, takerRate: 0.0002, makerRate: -0.00002, rxnBps: 0 }).exchangePct, -0.02);
  // The rate is a parameter: linear in it, 0 at 0.
  close(feeDrag({ budgetUsd: 3_000, turnsPerMonth: 15, takerShare: 1, takerRate: 0.00045, makerRate: 0.00015, rxnBps: 2 }).rxnPct, 0.3);
  close(feeDrag({ budgetUsd: 3_000, turnsPerMonth: 15, takerShare: 1, takerRate: 0.00045, makerRate: 0.00015, rxnBps: 0 }).rxnPct, 0);
  assert.equal(COPY_RATE_CAP_BPS, 10, "Hyperliquid's builder ceiling on perps");
  assert.equal(feeDrag({ budgetUsd: 3_000, turnsPerMonth: 15, takerShare: 1, takerRate: 0.00045, makerRate: 0.00015, rxnBps: 10.5 }), null);
  assert.equal(feeDrag({ budgetUsd: 0, turnsPerMonth: 15, takerShare: 1, takerRate: 0.00045, makerRate: 0.00015, rxnBps: 5 }), null);
  assert.equal(feeDrag({ budgetUsd: 3_000, turnsPerMonth: 15, takerShare: 1.2, takerRate: 0.00045, makerRate: 0.00015, rxnBps: 5 }), null);
  assert.equal(feeDrag({ budgetUsd: 3_000, turnsPerMonth: 15, takerShare: 1, takerRate: 0.0001, makerRate: 0.0002, rxnBps: 5 }), null, "a maker rate above the taker rate is not Hyperliquid's");
});

test("turns a month: the leader's notional over the leader's capital, to 30 days — and the follower turns the same", () => {
  assert.equal(COPY_MONTH_DAYS, 30);
  // $700,000 traded in 14 days on $100,000: 7 turns in 14 days, 15 in 30.
  close(turnsOf(700_000, 100_000, 14), 15);
  assert.equal(turnsOf(1, 0, 30), null);
  assert.equal(turnsOf(1, 100, 0), null);
  // Every size is 3 % of the leader's, so the follower's notional over its budget is the leader's over the leader's capital.
  const leaderFills = [10, 6, 4, 20, 8].map((size, i) => ({ size, price: 3_000 + i * 5 }));
  const leaderVolume = leaderFills.reduce((s, f) => s + f.size * f.price, 0);
  const followerVolume = leaderFills.reduce((s, f) => s + Number((f.size * 0.03).toFixed(4)) * f.price, 0);
  close(turnsOf(followerVolume, 3_000, 14), turnsOf(leaderVolume, 100_000, 14), 1e-9);
});

test("the author's share: only of RXN's fee, only on a fill that leaves the follower above its high-water mark after fees and funding", () => {
  const AUTHOR = 3_000; // 30 % in bps — a parameter here.
  const steps = [
    // Opens: the fees put it under its start — no share.
    { time: 1, exchangeFeeMicro: 405_000, rxnFeeMicro: 450_000, openMicro: 0 },
    // The price rose: closes +$40 on fills, fees paid — $38.29 above the start, a new high: 30 % of the $0.45 fee.
    { time: 2, closedMicro: 40 * M, exchangeFeeMicro: 405_000, rxnFeeMicro: 450_000, openMicro: 0 },
    // Funding paid: $2 lower.
    { time: 3, fundingMicro: -2 * M, openMicro: 0 },
    // A fill closing +$1.80 gross: after its fees and the funding before it, still under $38.29 — no share.
    { time: 4, closedMicro: 1_800_000, exchangeFeeMicro: 45_000, rxnFeeMicro: 50_000, openMicro: 0 },
    // A fill while an open position stands $5 down at the mark: closed alone it would be a new high, with the open it is not — no share.
    { time: 5, closedMicro: 3 * M, exchangeFeeMicro: 45_000, rxnFeeMicro: 50_000, openMicro: -5 * M },
    // The open recovers and the fill closes it: a new high — 30 % of $0.05, rounded down a fill.
    { time: 6, closedMicro: 6 * M, exchangeFeeMicro: 45_000, rxnFeeMicro: 50_001, openMicro: 0 },
  ];
  const b = followBook(steps, { authorBps: AUTHOR });
  assert.deepEqual(b.rows.map((r) => r.above), [false, true, false, false, false, true]);
  assert.deepEqual(b.rows.map((r) => r.authorMicro), [0, 135_000, 0, 0, 0, 15_000]);
  assert.equal(b.rows[0].netMicro, -855_000);
  assert.equal(b.rows[1].netMicro, 38_290_000);
  assert.equal(b.rows[3].netMicro, 38_290_000 - 2 * M + 1_800_000 - 95_000);
  assert.ok(b.rows[3].netMicro < b.rows[3].highBeforeMicro);
  assert.equal(b.authorMicro, 150_000);
  assert.equal(b.rxnFeeMicro, 1_050_001);
  assert.ok(b.authorMicro <= b.rxnFeeMicro, "only ever a part of RXN's fee");
  // Exactly at the high-water mark is not above it.
  const flat = followBook(
    [
      { time: 1, closedMicro: 10 * M + 100_000, exchangeFeeMicro: 100_000, rxnFeeMicro: 0, openMicro: 0 },
      { time: 2, closedMicro: 1 * M, rxnFeeMicro: 1 * M, openMicro: 0 },
    ],
    { authorBps: AUTHOR },
  );
  assert.equal(flat.rows[1].above, false);
  assert.equal(flat.authorMicro, 0);
  // A follower who never got above its start never pays an author: however much it traded.
  const down = followBook(
    Array.from({ length: 50 }, (_, i) => ({ time: i, closedMicro: i % 2 ? 2 * M : -3 * M, exchangeFeeMicro: 100_000, rxnFeeMicro: 100_000, openMicro: 0 })),
    { authorBps: AUTHOR },
  );
  assert.equal(down.authorMicro, 0);
  assert.equal(down.rxnFeeMicro, 5 * M, "RXN's fee is paid win or lose; the author's share is not");
  // 0 bps pays nothing; the share must be whole bps of 0 to 10,000.
  assert.equal(followBook(steps, { authorBps: 0 }).authorMicro, 0);
  assert.throws(() => followBook(steps, { authorBps: 0.3 }));
  assert.throws(() => followBook(steps, { authorBps: 10_001 }));
  assert.throws(() => followBook([{ time: 1, rxnFeeMicro: 1.5, openMicro: 0 }], { authorBps: AUTHOR }), /whole micro-USDC/);
  // A huge fee does not lose a micro-USDC to floats.
  assert.equal(followBook([{ time: 1, closedMicro: 2 ** 52, rxnFeeMicro: 2 ** 50 + 1, openMicro: 0 }], { authorBps: 3_333 }).authorMicro, Number(((2n ** 50n + 1n) * 3_333n) / 10_000n));
});

test("the books: the deepest fall from the high-water mark, since the start and since the day began; carried across reads", () => {
  const steps = [
    { time: 10, closedMicro: 50 * M, openMicro: 0 },
    { time: 20, closedMicro: -30 * M, openMicro: 0 },
    { time: 30, closedMicro: 0, openMicro: 15 * M },
    { time: 40, closedMicro: 10 * M, openMicro: -20 * M },
    { time: 50, closedMicro: 0, openMicro: 0 },
  ];
  const b = followBook(steps, { authorBps: 0, dayFrom: 25 });
  assert.deepEqual(b.rows.map((r) => r.netMicro), [50 * M, 20 * M, 35 * M, 10 * M, 30 * M]);
  assert.equal(b.highMicro, 50 * M);
  assert.equal(b.deepestMicro, 40 * M, "from $50 to $10, the open counted at the mark");
  assert.equal(b.dayDeepestMicro, 25 * M, "the day starts at $20, peaks at $35, falls to $10");
  // Out of order is put in time order.
  assert.equal(followBook([...steps].reverse(), { authorBps: 0 }).deepestMicro, 40 * M);
  // Read in two parts, carried on with `end`: the same books.
  const first = followBook(steps.slice(0, 2), { authorBps: 0 });
  const second = followBook(steps.slice(2), { authorBps: 0, start: first.end });
  assert.equal(second.netMicro, b.netMicro);
  assert.equal(second.highMicro, b.highMicro);
  assert.equal(second.deepestMicro, b.deepestMicro);
  assert.deepEqual(followBook([], { authorBps: 0 }).end, BOOK_START);
});

test("the stop: once the deepest fall reaches the mandate's most loss, nothing opens and everything closes, reduce-only", () => {
  const positions = [
    { coin: "ETH", size: 0.6, szDecimals: 4, price: 3_000 },
    { coin: "BTC", size: -0.012, szDecimals: 5, price: 97_000 },
    { coin: "SOL", size: 0, szDecimals: 2, price: 150 },
  ];
  const before = copyStop(299.99, 300, positions);
  assert.equal(before.stopped, false);
  close(before.leftUsd, 0.01, 1e-9);
  assert.deepEqual(before.closes, []);
  const at = copyStop(300, 300, positions);
  assert.equal(at.stopped, true);
  assert.equal(at.leftUsd, 0);
  assert.equal(at.closes.length, 2, "nothing to close on a flat market");
  orderIs(at.closes[0], { coin: "ETH", isBuy: false, size: "0.6", limitPrice: "2760", reduceOnly: true, coins: 0.6, notionalUsd: 1_800 });
  orderIs(at.closes[1], { coin: "BTC", isBuy: true, size: "0.012", limitPrice: "104760", reduceOnly: true, coins: 0.012, notionalUsd: 1_164 });
  // The books say how far it fell; the same number stops the plan's openings.
  const book = followBook(
    [
      { time: 1, closedMicro: 120 * M, openMicro: 0 },
      { time: 2, closedMicro: -200 * M, openMicro: -220 * M },
    ],
    { authorBps: 0 },
  );
  const lost = book.deepestMicro / M;
  assert.equal(lost, 420, "from +$120 down to −$300: $420 fell — past $300, though only $300 under the start");
  assert.equal(copyStop(lost, 300, positions).stopped, true);
  assert.equal(plan({ follower: { lostUsd: lost } }).open.skip, "STOPPED");
  assert.throws(() => copyStop(1, 0, positions));
});

test("a way out alone: the follower's own position and a price to send at — nothing of the mandate or the leader now", () => {
  const market = { szDecimals: 4, price: 3_000 };
  // The same close the whole plan draws up — with no mandate, no capital, no leader's position asked.
  const quarter = closeLeg(fill({ isBuy: false, size: 10, startPosition: 40 }), 1.1, market);
  orderIs(quarter.order, plan({ fill: { isBuy: false, size: 10, startPosition: 40 }, follower: { held: 1.1, heldNotionalUsd: 3_300 } }).close.order);
  // The book not read: the leader's own fill price stands in — the order is at the market from there, still reduce-only.
  const blind = closeLeg(fill({ isBuy: false, size: 40, startPosition: 40, price: 2_950 }), 1.2347, { szDecimals: 4, price: 2_950 });
  orderIs(blind.order, { coin: "ETH", isBuy: false, size: "1.2347", limitPrice: "2714", reduceOnly: true, coins: 1.2347, notionalUsd: 1.2347 * 2_950 });
  // Nothing of the follower's on that side: no order — the leader's exit never becomes the follower's entry.
  assert.equal(closeLeg(fill({ isBuy: false, size: 5, startPosition: 10 }), 0, market).skip, "NO_POSITION");
  assert.equal(closeLeg(fill({ isBuy: false, size: 5, startPosition: 10 }), -0.2, market).skip, "NO_POSITION");
  // A fill that only opens asks no close; a fill or a price that cannot be read gives none.
  assert.equal(closeLeg(fill(), 1, market), null);
  assert.equal(closeLeg(fill({ isBuy: false, size: 5, startPosition: 10 }), 1, { szDecimals: 4, price: 0 }), null);
  assert.equal(closeLeg(fill({ size: 0 }), 1, market), null);
});

test("the author's share counts from the copy's best after fees: a look at the price before a fill never takes it away", () => {
  const AUTHOR = 3_000;
  const steps = [
    // Opens: $0.10 of fees.
    { time: 1, exchangeFeeMicro: 60_000, rxnFeeMicro: 40_000, openMicro: 0 },
    // Looks at the price alone: $60 up at the mark — the high-water mark of the risk rises, the author's best does not.
    { time: 2, openMicro: 60 * M },
    { time: 3, openMicro: 61 * M },
    // The close: its result as its answer said, its fees not read yet — no fee in it, so it moves nothing of the author's.
    { time: 4, closedMicro: 60 * M, openMicro: 0 },
    // Its fees, read from Hyperliquid's fill: $59.80 after every fee, above the best after fees ($0) — 30 % of RXN's $0.04.
    { time: 5, exchangeFeeMicro: 60_000, rxnFeeMicro: 40_000, openMicro: 0 },
    // Another round trip that ends at the same place: at its best after fees, not above it — nothing.
    { time: 6, closedMicro: 100_000, exchangeFeeMicro: 60_000, rxnFeeMicro: 40_000, openMicro: 0 },
  ];
  const b = followBook(steps, { authorBps: AUTHOR });
  assert.deepEqual(b.rows.map((r) => r.authorMicro), [0, 0, 0, 0, 12_000, 0]);
  assert.equal(b.highMicro, 60_900_000, "the risk's own high-water mark still moves with the mark");
  assert.equal(b.end.authorHighMicro, 59_800_000);
  // Carried on from the end, step by step, the same: the books of a run are kept between looks.
  let start = BOOK_START;
  let author = 0;
  for (const step of steps) {
    const one = followBook([step], { authorBps: AUTHOR, start });
    author += one.authorMicro;
    start = one.end;
  }
  assert.equal(author, 12_000);
  // Books kept before this mark was: their high-water mark stands in for it.
  assert.equal(followBook([{ time: 1, closedMicro: 2 * M, rxnFeeMicro: 1 * M, openMicro: 0 }], { authorBps: AUTHOR, start: { realizedMicro: 0, netMicro: 0, highMicro: 5 * M, deepestMicro: 0 } }).authorMicro, 0);
});

test("a close owed after the leader: the same share of what the copy holds and does not owe yet — all of it when the leader closed whole", () => {
  // The leader sells a quarter of their 40 ETH: the copy owes a quarter of its 1.2.
  const quarter = exitOwed(fill({ isBuy: false, size: 10, startPosition: 40 }), 1.2, null);
  close(quarter.coins, 0.3);
  assert.equal(quarter.long, true);
  // A third of what is left, while that quarter is still owed: a third of the 0.9 not owed yet, on top.
  close(exitOwed(fill({ isBuy: false, size: 10, startPosition: 30 }), 1.2, quarter).coins, 0.6);
  // The rest of it: everything the copy holds.
  assert.deepEqual(exitOwed(fill({ isBuy: false, size: 20, startPosition: 20 }), 1.2, quarter), { long: true, coins: 1.2 });
  // Nothing on the side it closed: nothing more owed — what was owed stands; the leader's exit never becomes an entry.
  assert.equal(exitOwed(fill({ isBuy: false, size: 5, startPosition: 10 }), 0, null), null);
  assert.equal(exitOwed(fill({ isBuy: true, size: 5, startPosition: -10 }), 1.2, quarter), quarter);
  // A fill that only opens leaves it as it was.
  assert.equal(exitOwed(fill(), 1.2, quarter), quarter);
  // The copy holds the other side now: a close owed on the first is no longer one.
  assert.deepEqual(exitOwed(fill({ isBuy: true, size: 10, startPosition: -10 }), -0.5, quarter), { long: false, coins: 0.5 });
});

test("the order of a close owed: never more than the copy holds; a part under $10 takes everything; under $10 whole — only as the account's whole", () => {
  const market = { szDecimals: 4, price: 3_000 };
  const send = (owed, held, venue = held) => exitOrder({ coin: "ETH", owed, held, venue, market });
  // A part worth $900: as it is, reduce-only, at the market.
  orderIs(send({ long: true, coins: 0.3 }, 1.2).order, { coin: "ETH", isBuy: false, size: "0.3", limitPrice: marketLimitPrice(3_000, false, 4, MARKET_CLOSE_SLIPPAGE), reduceOnly: true, coins: 0.3, notionalUsd: 900 });
  // More owed than held — a stop took some: what is held.
  assert.equal(send({ long: true, coins: 2 }, 1.2).order.size, "1.2");
  // A part of $6 — under Hyperliquid's $10 — and a part under the lot: everything the copy holds there.
  assert.equal(send({ long: true, coins: 0.002 }, 1.2).order.size, "1.2");
  assert.equal(send({ long: true, coins: 0.00004 }, 1.2).order.size, "1.2");
  // $6 even whole: it goes as the account's whole position — beside coins of the person's own, never; the venue not read — tried.
  assert.equal(send({ long: true, coins: 0.002 }, 0.002).order.size, "0.002");
  assert.deepEqual(send({ long: true, coins: 0.002 }, 0.002, 0.5), { order: null, skip: "DUST" });
  assert.equal(send({ long: true, coins: 0.002 }, 0.002, null).order.size, "0.002");
  // A short's close buys.
  assert.equal(send({ long: false, coins: 0.3 }, -1.2).order.isBuy, true);
  // Nothing on that side, or under a lot: nothing left to close.
  assert.equal(send({ long: true, coins: 0.3 }, 0), null);
  assert.equal(send({ long: true, coins: 0.3 }, -1.2), null);
  assert.equal(send({ long: true, coins: 0.3 }, 0.00004), null);
  assert.throws(() => exitOrder({ coin: "ETH", owed: { long: true, coins: 1 }, held: 1, venue: 1, market: { szDecimals: 4, price: 0 } }));
});

test("one order of the leader is one fill to copy: its parts added, its price their average, from the position before the first", () => {
  const part = (o) => ({ coin: "ETH", isBuy: true, price: 3_000, size: 1, startPosition: 0, time: 1_000, key: "a", order: 77, ...o });
  // One buy of 4 ETH against three resting orders, the same block.
  const one = leaderOrders([part({ key: "a", size: 1, price: 3_000 }), part({ key: "b", size: 1, price: 3_002, startPosition: 1 }), part({ key: "c", size: 2, price: 3_004, startPosition: 2 })]);
  assert.equal(one.length, 1);
  assert.deepEqual({ size: one[0].size, startPosition: one[0].startPosition, key: one[0].key, keys: one[0].keys, order: one[0].order }, { size: 4, startPosition: 0, key: "a", keys: ["a", "b", "c"], order: 77 });
  close(one[0].price, (3_000 + 3_002 + 2 * 3_004) / 4);
  assert.deepEqual(leaderLegs(one[0]), { closes: 0, closedShare: 0, closesLong: null, opens: 4, opensLong: true });
  // An order that closes and turns, in parts: the legs are the whole order's — 2 closed, 1 opened short.
  const turn = leaderOrders([part({ isBuy: false, startPosition: 2, key: "a" }), part({ isBuy: false, startPosition: 1, key: "b" }), part({ isBuy: false, startPosition: 0, key: "c" })]);
  assert.equal(turn.length, 1);
  assert.deepEqual(leaderLegs(turn[0]), { closes: 2, closedShare: 1, closesLong: true, opens: 1, opensLong: false });
  // Another order, another market, another side, no order named, or a fill between them: each its own.
  assert.equal(leaderOrders([part({ key: "a" }), part({ key: "b", startPosition: 1, order: 78 })]).length, 2);
  assert.equal(leaderOrders([part({ key: "a" }), part({ key: "b", startPosition: 1, order: null })]).length, 2);
  assert.equal(leaderOrders([part({ key: "a", order: null }), part({ key: "b", startPosition: 1, order: null })]).length, 2);
  assert.equal(leaderOrders([part({ key: "a" }), part({ key: "b", startPosition: 1, coin: "BTC" })]).length, 2);
  assert.equal(leaderOrders([part({ key: "a" }), part({ key: "b", startPosition: 1.5 })]).length, 2, "the position did not go on from the part before");
  // In time order whatever order they are read in; parts of two markets may come mixed.
  const mixed = leaderOrders([part({ key: "b", startPosition: 1, time: 1_001 }), part({ key: "x", coin: "BTC", order: 5 }), part({ key: "a" })]);
  assert.deepEqual(mixed.map((o) => [o.coin, o.keys]), [["BTC", ["x"]], ["ETH", ["a", "b"]]]);
  assert.equal(mixed.find((o) => o.coin === "ETH").time, 1_001, "the time of the last part");
});

test("closeAll: the copy's own coins, reduce-only, at the market — the same orders its most loss sends", () => {
  const positions = [
    { coin: "ETH", size: 0.6, szDecimals: 4, price: 3_000 },
    { coin: "BTC", size: -0.012, szDecimals: 5, price: 97_000 },
    { coin: "SOL", size: 0, szDecimals: 2, price: 150 },
    { coin: "DOGE", size: 100, szDecimals: 0, price: 0 },
  ];
  const closes = closeAll(positions);
  assert.deepEqual(closes, copyStop(300, 300, positions).closes);
  assert.deepEqual(closes.map((o) => [o.coin, o.isBuy, o.size, o.reduceOnly]), [["ETH", false, "0.6", true], ["BTC", true, "0.012", true]]);
  assert.deepEqual(closeAll([]), []);
});
