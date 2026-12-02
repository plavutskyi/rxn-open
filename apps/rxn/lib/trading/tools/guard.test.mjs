/**
 * The Guard: where it stands, when it moves, and what the tools sign for it — against a made-up Hyperliquid
 * that answers as the testnet did on 1.11 (the id kept through a move, the order sized as it was placed).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { GUARD, GUARD_TAG, guardId, guardOwed, guardPlace, guardPlan, guardViews, isGuardCloid } from './guard.ts';
import { createTradeTools } from './tools.ts';
import { guardLevelsOf, orderLinesOf } from '../chart-layer.ts';
import { parseAccount, parseOpenOrders } from '../../../engine/info.ts';

const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
const GID = `0x${GUARD_TAG}0102030405060700`;
const ETH = { mark: 2252, mid: 2252, szDecimals: 4 };

/* ------------------------------------------------------------- place -- */

test('a long Guard stands 80 % of the way from the entry to the liquidation — the testnet position of 1.11', () => {
  const p = guardPlace({ side: 'long', entry: 2252.6, liquidation: 2069.7484, mark: 2252.6, mid: 2252.6, szDecimals: 4 });
  assert.equal(p.problem, null);
  assert.equal(p.trigger, 2106.3);
  assert.ok(Math.abs(p.room - 0.2 * (2252.6 - 2069.7484)) < 1e-9);
});

test('a short Guard stands above the entry, below the liquidation', () => {
  const p = guardPlace({ side: 'short', entry: 100, liquidation: 110, mark: 100, szDecimals: 2 });
  assert.equal(p.trigger, 108);
  assert.equal(p.problem, null);
});

test('never nearer to the liquidation than half a percent of its price — room for a market order at high leverage', () => {
  const p = guardPlace({ side: 'long', entry: 100, liquidation: 98, mark: 100, szDecimals: 2 });
  assert.equal(p.trigger, 98.49);
  assert.ok(Math.abs(p.room - GUARD.minRoom * 98) < 1e-9);
});

test('no liquidation price — nothing to guard; no price — nothing to place; the price inside its room — refused, never fired at once', () => {
  assert.equal(guardPlace({ side: 'long', entry: 100, liquidation: null, mark: 100, szDecimals: 2 }).problem, 'NO_LIQUIDATION');
  assert.equal(guardPlace({ side: 'long', entry: null, liquidation: 90, mark: 100, szDecimals: 2 }).problem, 'NO_PRICE');
  assert.equal(guardPlace({ side: 'long', entry: 100, liquidation: 90, mark: null, mid: null, szDecimals: 2 }).problem, 'NO_PRICE');
  /* The trigger would be 92; the mark at 91.5 is already past it. */
  assert.equal(guardPlace({ side: 'long', entry: 100, liquidation: 90, mark: 91.5, szDecimals: 2 }).problem, 'INSIDE');
  /* The book's middle past it counts too. */
  assert.equal(guardPlace({ side: 'short', entry: 100, liquidation: 110, mark: 100, mid: 108.5, szDecimals: 2 }).problem, 'INSIDE');
});

test('a Guard id carries the tag, seven random bytes and the leg 00; nothing else is a Guard', () => {
  const id = guardId(() => new Uint8Array([1, 2, 3, 4, 5, 6, 7]));
  assert.equal(id, GID);
  assert.ok(isGuardCloid(id) && isGuardCloid(id.toUpperCase().replace('0X', '0x')));
  assert.ok(!isGuardCloid('0xa818a3a018d450f959595b8720cffb00'));
  assert.ok(!isGuardCloid(null) && !isGuardCloid(`0x${GUARD_TAG}`));
  assert.notEqual(guardId(), guardId());
});

/* -------------------------------------------------------------- plan -- */

const account = (positions) =>
  parseAccount({
    marginSummary: { accountValue: '100' },
    withdrawable: '50',
    assetPositions: positions.map(([coin, szi, entry, liq, margin = 2, type = 'isolated']) => ({
      position: { coin, szi: String(szi), entryPx: String(entry), positionValue: String(Math.abs(szi) * entry), unrealizedPnl: '0', liquidationPx: liq === null ? null : String(liq), marginUsed: String(margin), leverage: { type, value: 10 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } },
    })),
  });

const stop = (coin, oid, cloid, trigger, sz, side = 'A', time = oid) => ({ coin, oid, cloid, side, limitPx: String(trigger * 0.9), sz: String(sz), origSz: String(sz), orderType: 'Stop Market', isTrigger: true, triggerPx: String(trigger), triggerCondition: `Price below ${trigger}`, reduceOnly: true, isPositionTpsl: false, timestamp: time, tif: null });
const orders = (raw) => parseOpenOrders(raw);
const market = () => ETH;

test('the plan: placed where wanted and missing, nothing when it stands right', () => {
  const acc = account([['ETH', 0.0049, 2252.6, 2069.7484]]);
  const none = guardViews(acc, [], market);
  assert.deepEqual(guardPlan(none, [], () => true), [{ kind: 'place', coin: 'ETH', trigger: 2106.3 }]);
  assert.deepEqual(guardPlan(none, [], () => false), []);
  const placed = orders([stop('ETH', 7, GID, 2106.3, 0.0049)]);
  const views = guardViews(acc, placed, market);
  assert.equal(views[0].on, true);
  assert.equal(views[0].stale, false);
  assert.ok(Math.abs(views[0].beforeLiquidation - (2106.3 - 2069.7484) / 2069.7484) < 1e-12);
  assert.deepEqual(guardPlan(views, placed, () => true), []);
});

test('a Guard owed — wanted on a position and no stop standing — and only then: the read that would place it is a way out’s', () => {
  const acc = account([['ETH', 0.0049, 2252.6, 2069.7484]]);
  assert.equal(guardOwed(guardViews(acc, [], market), [], () => true), true, 'a position without its stop');
  assert.equal(guardOwed(guardViews(acc, [], market), [], () => false), false, 'the Guard turned off for it');
  const placed = orders([stop('ETH', 7, GID, 2106.3, 0.0049)]);
  assert.equal(guardOwed(guardViews(acc, placed, market), placed, () => true), false, 'the stop stands');
  /* A stop standing but stale is moved by the page's own pace, not owed: the tick keeps out of the reserve for it. */
  const moved = guardViews(account([['ETH', 0.0049, 2252.6, 1965.6252]]), placed, market);
  assert.equal(guardOwed(moved, placed, () => true), false);
  /* No position left, only its Guard: a cancel, not owed either. */
  assert.equal(guardOwed(guardViews(account([]), placed, market), placed, () => true), false);
});

test('margin in moves the liquidation — and the Guard with it; a small drift does not', () => {
  const placed = orders([stop('ETH', 7, GID, 2106.3, 0.0049)]);
  /* After +0.5 USDC of margin on testnet the liquidation went 2069.75 → 1965.63. */
  const moved = guardViews(account([['ETH', 0.0049, 2252.6, 1965.6252]]), placed, market);
  assert.equal(moved[0].stale, true);
  assert.deepEqual(guardPlan(moved, placed, () => true), [{ kind: 'move', coin: 'ETH', oid: 7, cloid: GID, trigger: 2023 }]);
  /* A liquidation price 1 off moves the place by under a tenth of its room: it stays. */
  const drift = guardViews(account([['ETH', 0.0049, 2252.6, 2070.7484]]), placed, market);
  assert.equal(drift[0].stale, false);
});

test('margin taken out elsewhere with the price inside the room: the Guard left past the liquidation says so — never «before liq»', () => {
  const placed = orders([stop('ETH', 7, GID, 2106.3, 0.0049)]);
  const past = guardViews(account([['ETH', 0.0049, 2252.6, 2120]]), placed, () => ({ ...ETH, mark: 2125, mid: 2125 }));
  assert.equal(past[0].problem, 'INSIDE');
  assert.ok(past[0].beforeLiquidation < 0);
  assert.deepEqual(guardPlan(past, placed, () => true), []);
});

test('the size changed: resized; with the price inside its room, resized where it stands — only while that is clear of every price', () => {
  const placed = orders([stop('ETH', 7, GID, 2106.3, 0.0049)]);
  const bigger = guardViews(account([['ETH', 0.0098, 2252.6, 2069.7484]]), placed, market);
  assert.equal(bigger[0].urgent, true, 'covering half the position: now');
  assert.deepEqual(guardPlan(bigger, placed, () => true), [{ kind: 'move', coin: 'ETH', oid: 7, cloid: GID, trigger: 2106.3 }]);
  /* The price came within its room (2108 is within 0.2 % of the place 2106.3); the one standing at 2080 is clear: resized there. */
  const old = orders([stop('ETH', 7, GID, 2080, 0.0049)]);
  const inside = guardViews(account([['ETH', 0.0098, 2252.6, 2069.7484]]), old, () => ({ ...ETH, mark: 2108, mid: 2108 }));
  assert.equal(inside[0].problem, 'INSIDE');
  assert.equal(inside[0].standsClear, true);
  assert.deepEqual(guardPlan(inside, old, () => true), [{ kind: 'move', coin: 'ETH', oid: 7, cloid: GID, trigger: 2080 }]);
  /* A stale price that says the one standing is still ahead while another is past it: nothing is sent — a stop placed past the price fires at once. */
  const past = guardViews(account([['ETH', 0.0098, 2252.6, 2069.7484]]), placed, () => ({ ...ETH, mark: 2120, mid: 2100 }));
  assert.equal(past[0].standsClear, false);
  assert.deepEqual(guardPlan(past, placed, () => true), []);
});

test('the INSIDE check takes the mark Hyperliquid valued the position at too: a stale live price alone never lets a Guard through', () => {
  /* The page's price says 2252 — the account, read now, values 0.0049 ETH at 10.33 USDC, 2108 a coin: inside the room. */
  const acc = parseAccount({ marginSummary: { accountValue: '100' }, withdrawable: '50', assetPositions: [{ position: { coin: 'ETH', szi: '0.0049', entryPx: '2252.6', positionValue: String(0.0049 * 2108), unrealizedPnl: '0', liquidationPx: '2069.7484', marginUsed: '1', leverage: { type: 'isolated', value: 10 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } }] });
  const views = guardViews(acc, [], market);
  assert.equal(views[0].problem, 'INSIDE');
  assert.deepEqual(guardPlan(views, [], () => true), []);
});

test('a Guard on the wrong side of the position — left from a position turned round — is cancelled, never moved', () => {
  /* A short now; the sell stop of the long it was stays. */
  const left = orders([stop('ETH', 7, GID, 2106.3, 0.0049, 'A')]);
  const views = guardViews(account([['ETH', -0.0049, 2252.6, 2435.45]]), left, market);
  assert.equal(views[0].on, false);
  assert.deepEqual(views[0].extra, [7]);
  const plan = guardPlan(views, left, () => true);
  assert.deepEqual(plan[0], { kind: 'cancel', coin: 'ETH', oids: [7] });
  assert.equal(plan[1].kind, 'place');
  assert.ok(plan[1].trigger > 2252.6 && plan[1].trigger < 2435.45, 'the short’s Guard stands above the price, below the liquidation');
});

test('urgent or not: margin in (the Guard now further from the liquidation than it need be) waits; the liquidation coming nearer does not', () => {
  const placed = orders([stop('ETH', 7, GID, 2106.3, 0.0049)]);
  const away = guardViews(account([['ETH', 0.0049, 2252.6, 1965.6252]]), placed, market);
  assert.equal(away[0].stale, true);
  assert.equal(away[0].urgent, false);
  const nearer = guardViews(account([['ETH', 0.0049, 2252.6, 2120]]), placed, () => ({ ...ETH, mark: 2252, mid: 2252 }));
  assert.equal(nearer[0].stale, true);
  assert.equal(nearer[0].urgent, true);
});

test('cancelled: turned off, a second Guard, a position with no liquidation price, a market with no position — the person’s own stop never', () => {
  const own = stop('ETH', 5, '0x90a628b8a6cd09ff17c04a13df230f00', 2142.9, 0.0049);
  const placed = orders([own, stop('ETH', 7, GID, 2106.3, 0.0049, 'A', 7), stop('ETH', 8, `0x${GUARD_TAG}aaaaaaaaaaaaaa00`, 2106.3, 0.0049, 'A', 8), stop('BTC', 9, `0x${GUARD_TAG}bbbbbbbbbbbbbb00`, 90_000, 0.001)]);
  const acc = account([['ETH', 0.0049, 2252.6, 2069.7484]]);
  const views = guardViews(acc, placed, market);
  assert.deepEqual(views[0].extra, [7], 'the newest stays');
  assert.deepEqual(guardPlan(views, placed, () => true), [
    { kind: 'cancel', coin: 'ETH', oids: [7] },
    { kind: 'cancel', coin: 'BTC', oids: [9] },
  ]);
  assert.deepEqual(guardPlan(views, placed, () => false), [
    { kind: 'cancel', coin: 'ETH', oids: [8, 7] },
    { kind: 'cancel', coin: 'BTC', oids: [9] },
  ]);
  const cross = guardViews(account([['ETH', 0.0049, 2252.6, null, 2, 'cross']]), placed, market);
  assert.equal(cross[0].problem, 'NO_LIQUIDATION');
  assert.deepEqual(guardPlan(cross, placed, () => true)[0], { kind: 'cancel', coin: 'ETH', oids: [8, 7] });
});

test('on the chart the Guard is a level «Guard» — never a stop-loss line to drag; the person’s own stop stays a line', () => {
  const own = stop('ETH', 5, '0x90a628b8a6cd09ff17c04a13df230f00', 2142.9, 0.0049);
  const list = orders([own, stop('ETH', 7, GID, 2106.3, 0.0049)]);
  assert.deepEqual(orderLinesOf(list, 'ETH', 0.0049).map((l) => l.id), ['oid:5']);
  const basis = { kind: 'last', measure: 'price', in: 'USD', adjustment: 'raw', outcome: null };
  assert.deepEqual(guardLevelsOf(list, 'ETH', basis), [{ id: 'guard:7', kind: 'level', price: '2106.3', basis, label: 'Guard' }]);
  assert.deepEqual(guardLevelsOf(list, 'BTC', basis), []);
});

/* ------------------------------------------------------------- tools -- */

const META = [{ universe: [{ name: 'ETH', szDecimals: 4, maxLeverage: 25 }] }, [{ markPx: '2252', midPx: '2252', oraclePx: '2252', funding: '0', openInterest: '1', prevDayPx: '2250', dayNtlVlm: '1' }]];

/** Hyperliquid as the testnet answered on 1.11: a stop rests waiting, a move keeps the id, margin moves the liquidation. */
function venue({ liquidation = 2069.7484, size = 0.0049, guards = [], builder = true, entry = 2252.6 } = {}) {
  const s = { liquidation, size, orders: [...guards], margin: 1.1 };
  const sent = [];
  let oid = 100;
  const io = {
    user: USER,
    sign: async () => ({ nonce: Date.now(), signature: { r: '0x1', s: '0x2', v: 27 } }),
    async post(body) {
      const a = body.action;
      sent.push(a);
      if (a.type === 'order') {
        for (const o of a.orders) s.orders.push(stop('ETH', ++oid, o.c, Number(o.t.trigger.triggerPx), Number(o.s), o.b ? 'B' : 'A', oid));
        return { status: 'ok', response: { type: 'order', data: { statuses: a.orders.map(() => 'waitingForTrigger') } } };
      }
      if (a.type === 'modify') {
        const at = s.orders.findIndex((o) => o.cloid === a.oid || o.oid === a.oid);
        if (at >= 0) s.orders[at] = stop('ETH', ++oid, a.order.c, Number(a.order.t.trigger.triggerPx), Number(a.order.s), a.order.b ? 'B' : 'A', oid);
        return { status: 'ok', response: { type: 'default' } };
      }
      if (a.type === 'cancel') {
        const gone = new Set(a.cancels.map((c) => c.o));
        s.orders = s.orders.filter((o) => !gone.has(o.oid));
        return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
      }
      if (a.type === 'updateIsolatedMargin') {
        s.margin += a.ntli / 1e6;
        return { status: 'ok', response: { type: 'default' } };
      }
      return { status: 'err', response: `unknown ${a.type}` };
    },
    async info(body) {
      if (body.type === 'metaAndAssetCtxs') return META;
      if (body.type === 'userAbstraction') return 'default';
      if (body.type === 'frontendOpenOrders') return s.orders;
      if (body.type === 'clearinghouseState')
        return {
          marginSummary: { accountValue: '3.5' },
          crossMarginSummary: { accountValue: '3.5' },
          crossMaintenanceMarginUsed: '0',
          withdrawable: '2.4',
          assetPositions: s.size ? [{ position: { coin: 'ETH', szi: String(s.size), entryPx: String(entry), positionValue: String(Math.abs(s.size) * 2252), unrealizedPnl: '0', liquidationPx: String(s.liquidation), marginUsed: String(s.margin), leverage: { type: 'isolated', value: 10 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } }] : [],
          time: Date.now(),
        };
      return null;
    },
    now: () => Date.now(),
    sleep: async () => {},
  };
  const tools = createTradeTools({ io, builder: () => (builder ? { address: BUILDER, approvedTenths: 50 } : null), rates: () => ({ taker: 0.00045, maker: 0.00015 }) });
  return { tools, sent, state: s, io };
}

/** The made-up venue's ins and outs, for tools made over it with another signer. */
const venueIo = (v) => v.io;

test('Guard on: one reduce-only stop-market on the whole position, under a Guard id, RXN’s 2 bps on its fill', async () => {
  const { tools, sent } = venue();
  const outcome = await tools.setGuard({ coin: 'ETH', on: true });
  assert.equal(outcome.ok, true);
  assert.equal(sent.length, 1);
  const a = sent[0];
  assert.equal(a.type, 'order');
  assert.equal(a.grouping, 'positionTpsl');
  assert.deepEqual(a.builder, { b: BUILDER, f: 20 });
  assert.equal(a.orders.length, 1);
  const o = a.orders[0];
  assert.equal(o.r, true);
  assert.equal(o.b, false, 'a long is guarded by a sell');
  assert.equal(o.s, '0.0049');
  assert.deepEqual(o.t, { trigger: { isMarket: true, triggerPx: '2106.3', tpsl: 'sl' } });
  assert.ok(isGuardCloid(o.c), `a Guard id: ${o.c}`);
  /* On again with it standing right: nothing is sent. */
  assert.equal((await tools.setGuard({ coin: 'ETH', on: true })).ok, true);
  assert.equal(sent.length, 1);
});

test('margin in, then size: the keeper moves the Guard under the same id, resized; off cancels it', async () => {
  const v = venue();
  await v.tools.setGuard({ coin: 'ETH', on: true });
  const id = v.sent[0].orders[0].c;
  const margin = await v.tools.adjustMargin({ coin: 'ETH', usd: 0.5 });
  assert.equal(margin.ok, true);
  assert.deepEqual(v.sent[1], { type: 'updateIsolatedMargin', asset: 0, isBuy: true, ntli: 500_000 });
  v.state.liquidation = 1965.6252;
  const kept = await v.tools.keepGuards({ coins: ['ETH'] });
  assert.equal(kept.steps.length, 1);
  assert.equal(kept.steps[0].outcome.ok, true);
  const move = v.sent[2];
  assert.equal(move.type, 'modify');
  assert.equal(move.oid, id, 'moved by its own id');
  assert.equal(move.order.c, id, 'and keeps it');
  assert.equal(move.order.t.trigger.triggerPx, '2023');
  assert.equal(move.order.r, true);
  v.state.size = 0.0098;
  v.state.liquidation = 2017.6868;
  await v.tools.keepGuards({ coins: ['ETH'] });
  assert.equal(v.sent[3].type, 'modify');
  assert.equal(v.sent[3].order.s, '0.0098');
  assert.equal(v.sent[3].order.t.trigger.triggerPx, '2064.7');
  /* Nothing changed: nothing sent. */
  await v.tools.keepGuards({ coins: ['ETH'] });
  assert.equal(v.sent.length, 4);
  const off = await v.tools.setGuard({ coin: 'ETH', on: false });
  assert.equal(off.ok, true);
  assert.equal(v.sent[4].type, 'cancel');
  assert.deepEqual((await v.tools.readGuards())[0].on, false);
});

test('the Guard is no stop-loss of the person’s: «Move» refuses it, «Replace TP/SL» leaves it standing — even listed as the position’s own', async () => {
  /* Hyperliquid lists a TP/SL on a whole position with no size of its own: the Guard so listed is still not replaced. */
  const v = venue({ guards: [{ ...stop('ETH', 7, GID, 2106.3, 0.0049), sz: '0.0', isPositionTpsl: true }] });
  const moved = await v.tools.modifyOrder({ coin: 'ETH', oid: 7, price: 2150 });
  assert.equal(moved.state, 'refused');
  assert.deepEqual(moved.problems, ['GUARD_ORDER']);
  assert.equal(v.sent.length, 0);
  const sl = await v.tools.setPositionTpsl({ coin: 'ETH', sl: 2150 });
  assert.equal(sl.ok, true);
  assert.equal(v.sent.filter((a) => a.type === 'cancel').length, 0);
  assert.equal(v.state.orders.filter((o) => isGuardCloid(o.cloid)).length, 1);
});

test('refused before anything is signed: no position, no liquidation price; margin only on an isolated position and within what is free', async () => {
  const flat = venue({ size: 0 });
  assert.deepEqual((await flat.tools.setGuard({ coin: 'ETH', on: true })).problems, ['NO_POSITION']);
  const v = venue();
  assert.deepEqual((await v.tools.adjustMargin({ coin: 'ETH', usd: 5 })).problems, ['NOT_ENOUGH']);
  assert.deepEqual((await v.tools.adjustMargin({ coin: 'ETH', usd: -2 })).problems, ['MARGIN_LEFT']);
  assert.deepEqual((await v.tools.adjustMargin({ coin: 'ETH', usd: 0.001 })).problems, ['NO_AMOUNT']);
  assert.equal(v.sent.length, 0);
});

test('a short’s Guard: a buy stop above the price, below the liquidation — moved as a buy when the liquidation moves', async () => {
  const v = venue({ size: -0.0049, liquidation: 2435.45 });
  assert.equal((await v.tools.setGuard({ coin: 'ETH', on: true })).ok, true);
  const o = v.sent[0].orders[0];
  assert.equal(o.b, true, 'a short is guarded by a buy');
  assert.equal(o.r, true);
  assert.ok(Number(o.t.trigger.triggerPx) > 2252.6 && Number(o.t.trigger.triggerPx) < 2435.45, o.t.trigger.triggerPx);
  v.state.liquidation = 2550;
  await v.tools.keepGuards({ coins: ['ETH'] });
  const move = v.sent[1];
  assert.equal(move.type, 'modify');
  assert.equal(move.order.b, true);
  assert.ok(Number(move.order.t.trigger.triggerPx) > Number(o.t.trigger.triggerPx), 'further up with the liquidation');
});

test('an agent’s cancel of the Guard is refused — it is turned off with setGuard, or the page would place it again', async () => {
  const v = venue({ guards: [stop('ETH', 7, GID, 2106.3, 0.0049)] });
  const out = await v.tools.cancelOrder({ coin: 'ETH', oid: 7 });
  assert.deepEqual(out.problems, ['GUARD_ORDER']);
  assert.equal(v.sent.length, 0);
});

test('a step that throws sends nothing and is said alone; the other steps keep their ends', async () => {
  const v = venue({ guards: [stop('ETH', 7, GID, 2106.3, 0.0049), stop('ETH', 8, `0x${GUARD_TAG}aaaaaaaaaaaaaa00`, 2106.3, 0.0049)] });
  let signed = 0;
  const kept = await createTradeTools({
    io: { ...venueIo(v), sign: async (action, expiresAfter) => (++signed === 1 ? Promise.reject(new Error('locked')) : { nonce: Date.now(), signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter }) },
    builder: () => ({ address: BUILDER, approvedTenths: 50 }),
  }).keepGuards({ coins: [] });
  assert.equal(kept.steps.length, 1);
  assert.equal(kept.steps[0].outcome.ok, false);
  assert.deepEqual(kept.steps[0].outcome.problems, ['NOT_SENT']);
});

test('without RXN’s builder the Guard still stands — with no fee on it', async () => {
  const { tools, sent } = venue({ builder: false });
  assert.equal((await tools.setGuard({ coin: 'ETH', on: true })).ok, true);
  assert.equal(sent[0].builder, undefined);
});
