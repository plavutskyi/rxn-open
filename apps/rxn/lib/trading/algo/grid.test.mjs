/**
 * The grid, pure: its lines on Hyperliquid's tick, one size at $10 or more, the slots' turns on each fill, the cap,
 * the pairs' result said whole, where it stops, and its orders' ids.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isCloid } from '../../../engine/actions.ts';
import { legCloid } from '../../../engine/intent.ts';
import { MIN_ORDER_USD, wirePrice } from '../../../engine/market.ts';
import { isGuardCloid } from '../tools/guard.ts';
import { practiceFees, RXN_PRACTICE_ALGO_RATE } from '../../practice/rules.ts';
import { ALGO_PASSIVE_TENTHS } from './fee.ts';
import {
  applyFill,
  closeOutside,
  outsideTakes,
  defaultFloor,
  defaultRange,
  GRID_LEVERAGE_DEFAULT,
  GRID_LINES_MAX,
  GRID_LOSS_MIN_USD,
  gridLeverage,
  gridLossLimit,
  GRID_TAG,
  gridInventory,
  gridKey,
  gridLines,
  gridNet,
  gridOperation,
  gridHeld,
  gridPaysFees,
  gridPlan,
  gridPreview,
  gridSize,
  gridStart,
  gridStopReason,
  gridSync,
  gridUnrealised,
  gridWanted,
  isGridCloid,
  slotOf,
  slotOrder,
} from './grid.ts';

/* BTC on Hyperliquid: five size decimals, prices of five significant figures and no decimals at ~$77K. */
const BTC = 5;
const input = (over = {}) => ({ side: 'long', lower: 76_000, upper: 78_000, lines: 11, spacing: 'arithmetic', perOrderUsd: 20, cap: null, szDecimals: BTC, ...over });
const planOf = (over = {}, price = 77_050) => {
  const { plan, problem } = gridPlan(input(over), price);
  assert.equal(problem, null);
  return plan;
};
const MAKER = 0.00015 + 0.0001;

test('the lines stand evenly between the two prices, both included, on the venue’s tick — or are refused when the tick folds them', () => {
  assert.deepEqual(gridLines(76_000, 78_000, 5, 'arithmetic', BTC), [76_000, 76_500, 77_000, 77_500, 78_000]);
  const geo = gridLines(100, 121, 3, 'geometric', 2);
  assert.deepEqual(geo, [100, 110, 121], 'geometric: the same share a step');
  /* ETH at 4 size decimals: two decimals at most — lines a cent apart would fold. */
  for (const line of gridLines(3990.1, 4010.7, 9, 'arithmetic', 4)) assert.equal(String(line), wirePrice(line, 4));
  assert.equal(gridLines(77_000, 77_003, 11, 'arithmetic', BTC), null, 'BTC takes whole dollars here: eleven lines in $3 fold');
  assert.equal(gridPlan(input({ lower: 77_000, upper: 77_003 }), 77_001).problem, 'TOO_DENSE');
});

test('one size for every order, raised to the lot so each opening order is worth $10 or more at its own price', () => {
  assert.equal(gridSize(10, 76_000, BTC), 0.00014, '$10 / 76,000 = 0.0001316 — up to 0.00014');
  const plan = planOf({ perOrderUsd: 10 });
  assert.ok(plan.size * plan.lines[0] >= MIN_ORDER_USD);
  for (let at = 0; at < plan.lines.length - 1; at += 1) assert.ok(slotOrder(plan, at, { phase: 'open', done: 0 }).size * plan.lines[at] >= MIN_ORDER_USD);
  assert.equal(gridPlan(input({ perOrderUsd: 9.99 }), 77_000).problem, 'BELOW_MINIMUM', 'under Hyperliquid’s $10 — refused, never sent');
  assert.equal(gridPlan(input({ perOrderUsd: 0 }), 77_000).problem, 'NO_AMOUNT');
});

test('a grid is refused before it starts: a range upside down, too few or too many lines, the price outside, a cap under one order', () => {
  assert.equal(gridPlan(input({ lower: 78_000, upper: 76_000 }), 77_000).problem, 'RANGE');
  assert.equal(gridPlan(input({ lines: 2 }), 77_000).problem, 'LINES');
  assert.equal(gridPlan(input({ lines: GRID_LINES_MAX + 1 }), 77_000).problem, 'LINES');
  assert.equal(gridPlan(input(), 79_000).problem, 'OUTSIDE', 'the price must stand inside the range');
  assert.equal(gridPlan(input(), null).problem, 'NO_PRICE');
  assert.equal(gridPlan(input({ cap: 0.0001 }), 77_000).problem, 'CAP');
  const plan = planOf();
  assert.equal(plan.stopBelow, 75_800, 'a step past each end');
  assert.equal(plan.stopAbove, 78_200);
});

test('a long grid begins with buys below the price only: what is above waits for the price to leave it room; nothing sells before it holds', () => {
  const plan = planOf();
  const slots = gridStart(plan);
  const { orders, waits } = gridWanted(plan, slots, 77_049, 77_051);
  assert.deepEqual(orders.map((o) => [o.side, o.price, o.reduceOnly]), [76_000, 76_200, 76_400, 76_600, 76_800, 77_000].map((p) => ['buy', p, false]));
  assert.deepEqual(waits.map((w) => [w.slot, w.why]), [6, 7, 8, 9].map((slot) => [slot, 'PAST']));
  /* Every order inside the range and post-only: a buy below the best ask. */
  for (const o of orders) assert.ok(o.price >= plan.lines[0] && o.price <= plan.lines.at(-1) && o.price < 77_051);
});

test('a fill turns its slot: a buy filled wants its sell a line up, reduce-only; the sell filled realises the step and wants the buy again', () => {
  const plan = planOf();
  let slots = gridStart(plan);
  assert.equal(slotOf(plan, 'buy', 76_800), 4);
  assert.equal(slotOf(plan, 'sell', 77_000), 4);
  assert.equal(slotOf(plan, 'buy', 76_850), null, 'not a line of this grid');
  const bought = applyFill(plan, slots, 4, 'buy', 76_800, plan.size);
  assert.equal(bought.realised, 0);
  assert.equal(bought.pair, false);
  slots = bought.slots;
  assert.deepEqual(slots[4], { phase: 'close', done: 0 });
  assert.equal(gridInventory(plan, slots), plan.size);
  assert.deepEqual(slotOrder(plan, 4, slots[4]), { slot: 4, side: 'sell', price: 77_000, size: plan.size, reduceOnly: true });
  assert.equal(applyFill(plan, slots, 4, 'buy', 76_800, plan.size), null, 'the slot’s order is its sell now');
  const sold = applyFill(plan, slots, 4, 'sell', 77_000, plan.size);
  assert.ok(Math.abs(sold.realised - plan.size * 200) < 1e-9, 'a step a coin');
  assert.equal(sold.pair, true);
  assert.deepEqual(sold.slots[4], { phase: 'open', done: 0 });
  assert.equal(gridInventory(plan, sold.slots), 0);
});

test('a part fill counts against its order — never more than is left — and the slot turns only once the whole of it filled', () => {
  const plan = planOf({ perOrderUsd: 40 });
  const half = Number((plan.size / 2).toFixed(BTC));
  const first = applyFill(plan, gridStart(plan), 2, 'buy', 76_400, half);
  assert.deepEqual(first.slots[2], { phase: 'open', done: half });
  assert.equal(slotOrder(plan, 2, first.slots[2]).size, Number((plan.size - half).toFixed(BTC)), 'what is left of the buy');
  assert.equal(gridInventory(plan, first.slots), half);
  const rest = applyFill(plan, first.slots, 2, 'buy', 76_400, plan.size);
  assert.equal(rest.coins, Number((plan.size - half).toFixed(BTC)), 'a fill reported larger counts what was left');
  assert.deepEqual(rest.slots[2], { phase: 'close', done: 0 });
  const partSold = applyFill(plan, rest.slots, 2, 'sell', 76_600, half);
  assert.ok(Math.abs(partSold.realised - half * 200) < 1e-9, 'what a closing order fills realises its share');
  assert.equal(partSold.pair, false);
  assert.equal(gridInventory(plan, partSold.slots), Number((plan.size - half).toFixed(BTC)));
});

test('the cap: no opening order rests past it — what the grid holds and what its buys could add — the slots nearest the price first', () => {
  const plan = planOf({ cap: 0.0009 });
  /* $20 at 76,000 is 0.00027 a buy: three buys fit 0.0009, a fourth would not. */
  assert.equal(plan.size, 0.00027);
  let slots = gridStart(plan);
  let wanted = gridWanted(plan, slots, 77_049, 77_051);
  assert.deepEqual(wanted.orders.map((o) => o.price), [76_600, 76_800, 77_000]);
  assert.deepEqual(wanted.waits.filter((w) => w.why === 'CAP').map((w) => w.slot), [0, 1, 2]);
  /* Two buys filled: what is held counts, and the sells — reduce-only — do not. */
  slots = applyFill(plan, slots, 5, 'buy', 77_000, plan.size).slots;
  slots = applyFill(plan, slots, 4, 'buy', 76_800, plan.size).slots;
  wanted = gridWanted(plan, slots, 76_700, 76_702);
  assert.deepEqual(wanted.orders.map((o) => [o.side, o.price]), [['buy', 76_600], ['sell', 77_000], ['sell', 77_200]]);
  assert.ok(gridInventory(plan, slots) + wanted.orders.filter((o) => !o.reduceOnly).reduce((s, o) => s + o.size, 0) <= plan.cap + 1e-12);
});

test('the orders a cap holds are the ones `gridSync` rests — a cap within half a lot under three orders holds three, and the preview counts three', () => {
  /* $20 at 76,000 is 0.00027 a buy; three of them 0.00081. A cap of 0.000807 is three orders less 0.3 of a lot. */
  const plan = planOf({ cap: 0.000807 });
  assert.equal(plan.size, 0.00027);
  const opens = (p) => gridWanted(p, gridStart(p), 77_049, 77_051).orders.filter((o) => !o.reduceOnly).length;
  assert.equal(opens(plan), 3, '`gridSync` rests three opening orders');
  assert.equal(gridHeld(plan), 3, 'not the two of the cap over the size, floored');
  const p = gridPreview(plan, { makerRate: MAKER, leverage: 2, maxLeverage: 40, price: 77_050 });
  assert.equal(p.maxCoins, 0.00081, 'the largest position: three orders');
  /* A cap a whole lot under three orders holds two — as `gridSync` rests two. */
  const two = planOf({ cap: 0.0008 });
  assert.equal(opens(two), 2);
  assert.equal(gridHeld(two), 2);
  /* No cap: every slot. */
  assert.equal(gridHeld(planOf()), 10);
});

test('a short grid is the mirror: sells above the price, each bought back a line down, reduce-only; it never holds a long', () => {
  const plan = planOf({ side: 'short' });
  const slots = gridStart(plan);
  const { orders } = gridWanted(plan, slots, 77_049, 77_051);
  assert.deepEqual(orders.map((o) => [o.side, o.price]), [77_200, 77_400, 77_600, 77_800, 78_000].map((p) => ['sell', p]));
  const sold = applyFill(plan, slots, 6, 'sell', 77_400, plan.size);
  assert.equal(gridInventory(plan, sold.slots), -plan.size);
  assert.deepEqual(slotOrder(plan, 6, sold.slots[6]), { slot: 6, side: 'buy', price: 77_200, size: plan.size, reduceOnly: true });
  const back = applyFill(plan, sold.slots, 6, 'buy', 77_200, plan.size);
  assert.ok(Math.abs(back.realised - plan.size * 200) < 1e-9);
  assert.ok(Math.abs(gridUnrealised(plan, sold.slots, 77_300) - plan.size * 100) < 1e-9, 'sold at 77,400, the mark at 77,300');
});

test('made true against what rests: the missing placed, the stray and the second at one line cancelled, the passed kept', () => {
  const plan = planOf();
  const resting = [
    { key: 'a', side: 'buy', price: 76_000, size: plan.size },
    { key: 'b', side: 'buy', price: 76_200, size: plan.size },
    { key: 'c', side: 'buy', price: 76_200, size: plan.size },
    { key: 'd', side: 'sell', price: 77_400, size: plan.size },
  ];
  const sync = gridSync(plan, gridStart(plan), 77_049, 77_051, resting);
  assert.deepEqual(sync.place.map((o) => o.price), [76_400, 76_600, 76_800, 77_000]);
  assert.deepEqual(sync.cancel, ['c', 'd']);
  assert.equal(sync.resting, 2);
  const all = gridWanted(plan, gridStart(plan), 77_049, 77_051).orders.map((o, i) => ({ key: String(i), side: o.side, price: o.price, size: o.size }));
  const quiet = gridSync(plan, gridStart(plan), 77_049, 77_051, all);
  assert.deepEqual([quiet.place, quiet.cancel], [[], []]);
  /* The price ran through a buy that rests: it is about to fill — kept, never pulled; only a new order must rest. */
  assert.ok(!gridWanted(plan, gridStart(plan), 76_899, 76_901).orders.some((o) => o.price === 77_000), 'not placed anew');
  assert.deepEqual(gridSync(plan, gridStart(plan), 76_899, 76_901, [{ key: 'x', side: 'buy', price: 77_000, size: plan.size }]).cancel, [], 'but kept where it rests');
});

test('a buy kept where it rests counts against the cap: no second opening order takes its place', () => {
  const plan = planOf({ cap: 0.00054 });
  const sync = gridSync(plan, gridStart(plan), 76_899, 76_901, [{ key: 'x', side: 'buy', price: 77_000, size: plan.size }]);
  assert.deepEqual(sync.place.map((o) => o.price), [76_800]);
  assert.deepEqual(sync.waits.filter((w) => w.why === 'CAP').map((w) => w.slot), [0, 1, 2, 3]);
});

test('the result said whole — pairs, the inventory at the mark, funding, every fee — and inventory gone outside the grid counted at its price', () => {
  const plan = planOf();
  let slots = gridStart(plan);
  slots = applyFill(plan, slots, 5, 'buy', 77_000, plan.size).slots;
  slots = applyFill(plan, slots, 4, 'buy', 76_800, plan.size).slots;
  const unrealised = gridUnrealised(plan, slots, 76_900);
  assert.ok(Math.abs(unrealised - plan.size * (-100 + 100)) < 1e-9);
  const net = gridNet({ realised: 0.5, unrealised: -0.2, funding: -0.03, fees: 0.11 });
  assert.ok(Math.abs(net - 0.16) < 1e-12, 'the pairs less what the inventory is down, funding paid and the fees');
  /* The Guard closes both at 76,100. */
  const out = closeOutside(plan, slots, plan.size * 2, 76_100);
  assert.ok(Math.abs(out.realised - plan.size * (76_100 - 77_000 + 76_100 - 76_800)) < 1e-9);
  assert.equal(gridInventory(plan, out.slots), 0);
  const halfOut = closeOutside(plan, slots, plan.size, 76_100);
  assert.equal(gridInventory(plan, halfOut.slots), plan.size, 'a part close leaves the rest held');
});

test('where it stops: a step past either end, its result down to the loss set, free margin under the floor — a price not known stops nothing', () => {
  const plan = planOf();
  const base = { plan, mark: 77_000, net: 0, maxLoss: 50, free: 900, floor: 100 };
  assert.equal(gridStopReason(base), null);
  assert.equal(gridStopReason({ ...base, mark: 75_999 }), null, 'the lowest line filled: still inside a step');
  assert.equal(gridStopReason({ ...base, mark: 75_799 }), 'BELOW');
  assert.equal(gridStopReason({ ...base, mark: 78_201 }), 'ABOVE');
  assert.equal(gridStopReason({ ...base, net: -50 }), 'LOSS');
  assert.equal(gridStopReason({ ...base, free: 99 }), 'MARGIN');
  assert.equal(gridStopReason({ ...base, mark: null, free: null }), null);
  assert.equal(defaultFloor(9_000), 900);
  assert.equal(defaultFloor(40), MIN_ORDER_USD);
  assert.deepEqual(defaultRange(77_050, BTC), { lower: 75_509, upper: 78_591 });
});

test('before the button: a pair after both fees, the largest position, its margin, what it is down at the stop line, its liquidation', () => {
  const plan = planOf();
  const p = gridPreview(plan, { makerRate: MAKER, leverage: 2, maxLeverage: 40 });
  assert.equal(p.orders, 10);
  const fees = plan.size * (77_800 + 78_000) * MAKER;
  assert.ok(Math.abs(p.pairFees - fees) < 1e-9);
  assert.ok(Math.abs(p.perPair.min - (plan.size * 200 - fees)) < 1e-9, 'the dearest slot’s pair');
  assert.equal(p.maxCoins, Number((plan.size * 10).toFixed(BTC)));
  const value = [76_000, 76_200, 76_400, 76_600, 76_800, 77_000, 77_200, 77_400, 77_600, 77_800].reduce((s, x) => s + x * plan.size, 0);
  assert.ok(Math.abs(p.maxValue - value) < 1e-6);
  assert.ok(Math.abs(p.margin - value / 2) < 1e-6);
  assert.ok(p.lossAtStop > plan.size * (76_000 - 75_800) * 10, 'every buy down to the stop line, and the fees it paid');
  assert.ok(p.liquidation !== null && p.liquidation < plan.stopBelow, 'at 2× the liquidation stands far below the range');
  assert.equal(gridPaysFees(p), true);
  /* Lines 0.02 % apart pay more in two fees (0.05 %) than they make. */
  const thin = gridPlan(input({ lower: 77_000, upper: 77_150, lines: 11 }), 77_050).plan;
  assert.equal(gridPaysFees(gridPreview(thin, { makerRate: MAKER, leverage: 2, maxLeverage: 40 })), false);
});

test('any whole leverage up to the market’s own — at 40× on BTC the grid is liquidated on its way through the range, before its stop, and the worst is the margin of the orders filled by then', () => {
  assert.deepEqual([gridLeverage(2, 40), gridLeverage(40, 40), gridLeverage(41, 40), gridLeverage(7.6, 40), gridLeverage(0, 40), gridLeverage(5, 3)], [2, 40, 40, 7, 1, 3]);
  assert.equal(GRID_LEVERAGE_DEFAULT, 2);
  const plan = planOf();
  const low = gridPreview(plan, { makerRate: MAKER, leverage: 2, maxLeverage: 40 });
  assert.equal(low.liquidatedFirst, false);
  assert.equal(low.worst, low.lossAtStop, 'at 2× the worst is the loss at the stop, as before');
  const high = gridPreview(plan, { makerRate: MAKER, leverage: 40, maxLeverage: 40 });
  assert.equal(high.liquidatedFirst, true);
  /* The buys fill from the top line down (77 800, 77 600, …): liquidated inside the range, before every order filled. */
  assert.ok(high.liquidation > plan.lines[0] && high.liquidation < plan.lines.at(-1), `liquidated at ${high.liquidation}, inside the range`);
  assert.ok(high.liquidationOrders > 0 && high.liquidationOrders < high.orders, `after ${high.liquidationOrders} of ${high.orders} orders`);
  const filled = plan.lines.slice(0, -1).reverse().slice(0, high.liquidationOrders);
  assert.ok(high.liquidation > plan.lines[plan.lines.length - 2 - high.liquidationOrders], 'before the next buy fills');
  const value = filled.reduce((sum, p) => sum + p * plan.size, 0);
  assert.ok(Math.abs(high.liquidationMargin - value / 40) < 1e-9, 'the margin of the orders filled by then');
  assert.ok(Math.abs(high.margin - high.maxValue / 40) < 1e-9, 'what the orders need free stays the whole grid’s');
  assert.ok(Math.abs(high.worst - (value / 40 + value * MAKER)) < 1e-9, 'their margin and their fees to open in');
  assert.notEqual(high.worst, high.lossAtStop, 'not the loss at a stop it never reaches');
  /* A short grid at 40×: its sells fill from the bottom line up — liquidated on the way, under its stop above the range. */
  const short = gridPlan(input({ side: 'short' }), 77_050).plan;
  const s40 = gridPreview(short, { makerRate: MAKER, leverage: 40, maxLeverage: 40 });
  assert.equal(s40.liquidatedFirst, true);
  assert.ok(s40.liquidation < short.stopAbove && s40.liquidationOrders < s40.orders);
  /* The same plan whatever the leverage: only what it risks changes. */
  assert.deepEqual([high.orders, high.maxCoins, high.maxValue], [low.orders, low.maxCoins, low.maxValue]);
});

test('the dollars an order have no cap of RXN’s — a large amount plans as a small one, only the venue’s $10 refuses', () => {
  for (const perOrderUsd of [25, 500, 25_000]) {
    const { plan, problem } = gridPlan(input({ perOrderUsd }), 77_050);
    assert.equal(problem, null, String(perOrderUsd));
    assert.ok(plan.size * plan.lines[0] >= perOrderUsd - 1e-6);
  }
  assert.equal(gridPlan(input({ perOrderUsd: 9 }), 77_050).problem, 'BELOW_MINIMUM');
});

test('a grid’s ids: the tag, its key, the engine’s operation id — never the Guard’s; an earlier grid on the market is told apart', () => {
  const key = gridKey(() => new Uint8Array([0xab, 0xcd, 0xef]));
  assert.equal(key, 'abcdef');
  const op = gridOperation(key, () => new Uint8Array([1, 2, 3, 4, 5]));
  assert.equal(op, `0x${GRID_TAG}abcdef010203040500`);
  assert.ok(isCloid(op));
  const leg = legCloid(op, 7);
  assert.ok(isGridCloid(leg));
  assert.ok(isGridCloid(leg, 'ABCDEF'));
  assert.equal(isGridCloid(leg, '000000'), false);
  assert.equal(isGuardCloid(leg), false);
  assert.equal(isGridCloid('0x72786e6775617264000000000000000000'), false, 'a Guard’s id is not a grid’s');
  assert.equal(isGridCloid(null), false);
  assert.throws(() => gridOperation('xyz'));
});

test('practice’s grid pays what the live one does: Hyperliquid’s maker rate and RXN’s algorithm rate — the two held together', () => {
  assert.equal(RXN_PRACTICE_ALGO_RATE * 100_000, ALGO_PASSIVE_TENTHS, '1 bp, in tenths of a basis point');
  assert.equal(practiceFees().grid, 0.00015 + ALGO_PASSIVE_TENTHS / 100_000);
});

/* -------------------------------------------------- a run, end to end -- */

/**
 * A paper venue in a few lines — post-only orders that rest and fill whole when the price trades through them — and a
 * path of prices up and down the range: the grid's promises hold on every step.
 */
test('a run on a path of prices: every order inside the range and post-only, never past the cap, each pair a step', () => {
  for (const side of ['long', 'short']) {
    const plan = planOf({ side, cap: 0.0012 });
    let slots = gridStart(plan);
    let resting = [];
    let realised = 0;
    let pairs = 0;
    let n = 0;
    const path = [];
    for (let t = 0; t < 600; t += 1) path.push(77_050 + 900 * Math.sin(t / 23) + 300 * Math.sin(t / 5));
    for (const price of path) {
      const bid = Math.floor(price) - 1;
      const ask = Math.floor(price) + 1;
      /* What the price traded through filled, whole, at its own line. */
      for (const o of [...resting]) {
        const hit = o.side === 'buy' ? price < o.price : price > o.price;
        if (!hit) continue;
        resting = resting.filter((r) => r !== o);
        const slot = slotOf(plan, o.side, o.price);
        const fill = applyFill(plan, slots, slot, o.side, o.price, o.size);
        assert.ok(fill, 'every fill is its slot’s order');
        slots = fill.slots;
        realised += fill.realised;
        if (fill.pair) pairs += 1;
      }
      const { place, cancel } = gridSync(plan, slots, bid, ask, resting);
      resting = resting.filter((r) => !cancel.includes(r.key));
      for (const o of place) {
        assert.ok(o.price >= plan.lines[0] && o.price <= plan.lines.at(-1), 'inside the range');
        assert.ok(o.side === 'buy' ? o.price < ask : o.price > bid, 'post-only: it rests');
        assert.equal(o.reduceOnly, slots[o.slot].phase === 'close');
        resting.push({ key: String((n += 1)), side: o.side, price: o.price, size: o.size });
      }
      const held = gridInventory(plan, slots);
      assert.ok(side === 'long' ? held >= 0 : held <= 0, 'a long grid never shorts, a short one never goes long');
      const adds = resting.filter((r) => (side === 'long' ? r.side === 'buy' : r.side === 'sell')).reduce((s, r) => s + r.size, 0);
      assert.ok(Math.abs(held) + adds <= plan.cap + 1e-9, 'with every opening order filled it holds no more than the cap');
    }
    assert.ok(pairs > 5, `${side}: pairs closed (${pairs})`);
    assert.ok(Math.abs(realised - pairs * plan.size * 200) < 1e-6, 'each pair a step a coin');
  }
});

test('one loss limit rule for every grid — to the cent, a dollar at least; under it refused, never raised, never rounded to dollars', async () => {
  assert.equal(GRID_LOSS_MIN_USD, 1);
  assert.equal(gridLossLimit(1), 1);
  assert.equal(gridLossLimit(1.42), 1.42, 'a limit keeps its cents');
  assert.equal(gridLossLimit(12.346), 12.35);
  assert.equal(gridLossLimit(0.995), 1, 'a dollar to the cent is a dollar');
  for (const under of [0.994, 0.42, 0.01, 0, -5]) assert.equal(gridLossLimit(under), null, `${under}: refused, not raised to a dollar`);
  for (const none of [null, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(gridLossLimit(none), null);
  /* The grid's own limit, when the person names none, is whole dollars and a dollar at least: the rule takes it as it is. */
  const preview = gridPreview(planOf({ perOrderUsd: 10 }), { makerRate: MAKER, leverage: 1, price: 77_050 });
  assert.ok(preview.maxLoss >= GRID_LOSS_MIN_USD);
  assert.equal(gridLossLimit(preview.maxLoss), preview.maxLoss);
  /* Every way a grid starts reads the one rule: the ticket's panel, the new grid and its hand-over — no floor of its own. */
  const { readFileSync } = await import('node:fs');
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const panel = read('../../../components/grid/GridPanel.tsx');
  const fresh = read('../../../components/grid/NewGrid.tsx');
  const form = read('../../bots/grid-new.ts');
  assert.match(panel, /const lossLimit = gridLossLimit\(typedLoss \?\? preview\?\.maxLoss \?\? null\);/);
  assert.match(panel, /\(plan && preview && lossLimit === null \? 'LOSS_MIN' : null\)/, 'the panel refuses one under a dollar before the button');
  assert.match(panel, /props\.onStart\(\{ plan, leverage, maxLoss: lossLimit,/, 'and starts with exactly the limit the rule gave');
  assert.match(form, /const own = fields\.stopLoss \? gridLossLimit\(typed\(fields\.maxLoss\)\) : null;/);
  assert.match(fresh, /const maxLoss = gridLossLimit\(grid\.maxLoss\);/, 'the hand-over to the panel');
  for (const [name, text] of [['GridPanel', panel], ['NewGrid', fresh], ['grid-new', form]]) assert.doesNotMatch(text, /Math\.max\(0\.01|Math\.max\(1, Math\.round\(maxLoss/, `${name}: no floor of its own`);
  /* A grid stops at its loss only above nought: the reason a limit of nought is refused, not taken as «none». */
  const plan = planOf();
  assert.equal(gridStopReason({ plan, mark: 77_050, net: -1_000, maxLoss: 0, free: 1_000, floor: 0 }), null);
  assert.equal(gridStopReason({ plan, mark: 77_050, net: -1, maxLoss: GRID_LOSS_MIN_USD, free: 1_000, floor: 0 }), 'LOSS');
});

test("a fill outside the grid takes its coins only against its side: the person's own buy beside a long grid is theirs", () => {
  assert.equal(outsideTakes("long", "sell"), true, "a close by hand, the Guard, a liquidation");
  assert.equal(outsideTakes("long", "buy"), false, "the person's own buy beside it");
  assert.equal(outsideTakes("short", "buy"), true);
  assert.equal(outsideTakes("short", "sell"), false);
});
