/**
 * RXN's trade tools against a made-up Hyperliquid: every action the tools would sign is read here — its kind, its
 * orders, the builder on it or not — and every answer is plain data. The arithmetic is the engine's (its own tests and
 * parity hold it); these hold what the tools add: which orders go, in what order, with which fee, and what is refused
 * before anything is signed.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { quoteOrder, sizeForRisk, impactUsd, hyperliquidRateOn, coinsOfShare } from './quote.ts';
import { createTradeTools, lotUp, parseTwaps, readTwapAnswer, TWAP_MIN_USD, builderRides, withTwapIds } from './tools.ts';
import { firstToFire, isExitCloid, standingExits } from './exits.ts';
import { isGuardCloid } from './guard.ts';
import { gridOperation, isGridCloid } from '../algo/grid.ts';
import { legCloid } from '../../../engine/intent.ts';
import { orderLinesOf } from '../chart-layer.ts';
import { outcomeWords } from '../words.ts';
import { parseAccount, parseMarkets, parseOpenOrders } from '../../../engine/info.ts';
import { parseDexMarkets } from '../../../engine/dexes.ts';

const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';

const META = [
  {
    universe: [
      { name: 'BTC', szDecimals: 5, maxLeverage: 40 },
      { name: 'ETH', szDecimals: 4, maxLeverage: 25 },
      { name: 'ISO', szDecimals: 1, maxLeverage: 3, onlyIsolated: true },
    ],
  },
  [
    { markPx: '100000', midPx: '100000', oraclePx: '100010', funding: '0.0000125', openInterest: '100', prevDayPx: '99000', dayNtlVlm: '1000000000' },
    { markPx: '4000', midPx: '4000', oraclePx: '4000', funding: '0.0000125', openInterest: '1000', prevDayPx: '3900', dayNtlVlm: '500000000' },
    { markPx: '10', midPx: '10', oraclePx: '10', funding: '0.00001', openInterest: '1000', prevDayPx: '10', dayNtlVlm: '1000000' },
  ],
];

/** A deep book a step either side of the middle. */
function bookOf(coin, mid, step, size = 5) {
  const level = (px) => ({ px: String(px), sz: String(size), n: 3 });
  return { coin, time: 1, levels: [Array.from({ length: 20 }, (_, i) => level(mid - step * (i + 1))), Array.from({ length: 20 }, (_, i) => level(mid + step * (i + 1)))] };
}

function positionOf(coin, szi, entry, type = 'isolated', value = 5, liquidation = null) {
  return { position: { coin, szi: String(szi), entryPx: String(entry), positionValue: String(Math.abs(szi) * entry), unrealizedPnl: '0', liquidationPx: liquidation === null ? null : String(liquidation), marginUsed: String((Math.abs(szi) * entry) / value), leverage: { type, value }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } };
}

/** A made-up Hyperliquid: answers reads from its state, takes actions and says what each became. */
function venue(state = {}) {
  const s = { positions: [], orders: [], twaps: [], account: 1_000, books: true, silent: false, ...state };
  const sent = [];
  let oid = 1_000;
  let clock = 1_800_000_000_000;
  let nonce = 0;
  const answer = (statuses) => ({ status: 'ok', response: { type: 'order', data: { statuses } } });
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      return { nonce: ++nonce, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      sent.push(body.action);
      if (s.silent) throw new Error('silent');
      const a = body.action;
      switch (a.type) {
        case 'order':
          return answer(
            a.orders.map((o) => {
              if ('trigger' in o.t) return 'waitingForTrigger';
              if (o.t.limit.tif === 'Ioc') return { filled: { oid: ++oid, totalSz: o.s, avgPx: '100000', cloid: o.c } };
              return { resting: { oid: ++oid, cloid: o.c } };
            }),
          );
        case 'cancel': {
          const gone = new Set(a.cancels.map((c) => c.o));
          s.orders = s.orders.filter((o) => !gone.has(o.oid));
          return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
        }
        case 'modify':
          return { status: 'ok', response: { type: 'default' } };
        case 'updateLeverage':
          return { status: 'ok', response: { type: 'default' } };
        case 'twapOrder':
          return { status: 'ok', response: { type: 'twapOrder', data: { status: { running: { twapId: 77 } } } } };
        case 'twapCancel':
          return { status: 'ok', response: { type: 'twapCancel', data: { status: 'success' } } };
        case 'trailingStop':
          return { status: 'ok', response: { type: 'trailingStop', data: { oid: ++oid } } };
        default:
          return { status: 'err', response: `unknown ${a.type}` };
      }
    },
    async info(body) {
      switch (body.type) {
        case 'metaAndAssetCtxs':
          return META;
        case 'clearinghouseState':
          return { marginSummary: { accountValue: String(s.account) }, crossMarginSummary: { accountValue: String(s.account) }, crossMaintenanceMarginUsed: '0', withdrawable: String(s.account), assetPositions: s.positions, time: clock };
        case 'frontendOpenOrders':
          return s.orders;
        case 'l2Book':
          return s.books ? bookOf(body.coin, body.coin === 'BTC' ? 100_000 : body.coin === 'ETH' ? 4_000 : 10, body.coin === 'BTC' ? 1 : body.coin === 'ETH' ? 0.1 : 0.01) : null;
        case 'twapHistory':
          return s.twaps;
        case 'orderStatus':
          return { status: 'unknownOid' };
        case 'userAbstraction':
          return 'default';
        case 'userRateLimit':
          return { cumVlm: '1585.43', nRequestsUsed: 645, nRequestsCap: 11585, nRequestsSurplus: 0 };
        case 'userFillsByTime':
          (s.asked ??= []).push(body);
          return s.fills ?? [];
        case 'userFunding':
          (s.asked ??= []).push(body);
          return s.funding ?? [];
        default:
          return null;
      }
    },
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent, state: s };
}

const RATES = { taker: 0.00045, maker: 0.00015, builderRides: true };
const BTC = parseMarkets(META).find((m) => m.coin === 'BTC');
const ISO = parseMarkets(META).find((m) => m.coin === 'ISO');
const BOOK = { bids: Array.from({ length: 20 }, (_, i) => ({ price: 100_000 - (i + 1), size: 5 })), asks: Array.from({ length: 20 }, (_, i) => ({ price: 100_000 + (i + 1), size: 5 })) };
const json = (value) => JSON.parse(JSON.stringify(value));

const tools = (state, extra = {}) => {
  const v = venue(state);
  const t = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }), ...extra });
  return { ...v, tools: t };
};

/* ------------------------------------------------------------- quote -- */

test('a market order: the engine’s size and fees, RXN 2 bps when its builder rides, the round trip under a tenth of the margin', () => {
  const q = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'market', size: { margin: 100 }, leverage: 5, margin: 'isolated' }, market: BTC, account: null, rates: RATES, book: BOOK });
  assert.equal(q.problem, null);
  assert.equal(q.ryntraTenths, 20);
  assert.equal(q.ticket.ryntraRate, 0.0002);
  assert.ok(q.ticket.sizeNumber > 0.0049 && q.ticket.sizeNumber < 0.005, `size ${q.ticket.size}`);
  assert.equal(q.orders.length, 1);
  assert.deepEqual(q.orders[0].kind, { limit: { tif: 'Ioc' } });
  assert.ok(q.roundTrip.ok && q.roundTrip.share > 0.005 && q.roundTrip.share < 0.02, `share ${q.roundTrip.share}`);
  assert.equal(q.atRisk.kind, 'margin');
  assert.ok(q.liquidationDistance > 0.15 && q.liquidationDistance < 0.21, `5× isolated liquidates ~19 % away: ${q.liquidationDistance}`);
  assert.ok(q.fundingHourlyUsd > 0, 'a long pays a positive funding');
});

test('post-only carries no RXN fee; without its builder riding, no order does', () => {
  const alo = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 99_000, size: { coins: 0.001 }, leverage: 3, margin: 'isolated' }, market: BTC, account: null, rates: RATES, book: BOOK });
  assert.equal(alo.problem, null);
  assert.equal(alo.ryntraTenths, 0);
  assert.equal(alo.ticket.ryntraFee, 0);
  const off = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.001 }, leverage: 3, margin: 'isolated' }, market: BTC, account: null, rates: { ...RATES, builderRides: false }, book: BOOK });
  assert.equal(off.ryntraTenths, 0);
});

test('fixed risk: «I can lose $10» at the stop sizes the order so the loss with both fees is $10', () => {
  const q = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'limit', price: 99_500, sl: 99_000, size: { risk: 10 }, leverage: 10, margin: 'isolated' }, market: BTC, account: null, rates: RATES, book: BOOK });
  assert.equal(q.problem, null);
  assert.equal(q.atRisk.kind, 'stop');
  assert.ok(q.atRisk.usd <= 10 && q.atRisk.usd > 9.5, `loss at stop ${q.atRisk.usd}`);
  assert.equal(q.grouping, 'normalTpsl');
  assert.equal(q.orders[1].reduceOnly, true);
  const noStop = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'market', size: { risk: 10 }, leverage: 10, margin: 'isolated' }, market: BTC, account: null, rates: RATES, book: BOOK });
  assert.equal(noStop.problem, 'RISK_NEEDS_STOP');
  const sized = sizeForRisk({ market: BTC, side: 'short', entry: 100_000, stop: 101_000, risk: 20, leverage: 5, margin: 'isolated', rates: RATES });
  assert.equal(sized.problem, null);
  assert.ok(sized.lossAtStop <= 20 && sized.lossAtStop > 19, `${sized.lossAtStop}`);
  assert.equal(sizeForRisk({ market: BTC, side: 'short', entry: 100_000, stop: 99_000, risk: 20, leverage: 5, margin: 'isolated', rates: RATES }).problem, 'SL_SIDE');
});

test('the cost guard: a funding that eats the margin in a day refuses the ticket; a book that cannot price the size refuses it too', () => {
  const hot = { ...BTC, fundingHourly: 0.0005 };
  const q = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'market', size: { margin: 100 }, leverage: 20, margin: 'isolated' }, market: hot, account: null, rates: RATES, book: BOOK });
  assert.equal(q.problem, 'COST_TOO_HIGH');
  assert.ok(q.roundTrip.share > 0.1);
  assert.equal(q.orders, null);
  const blind = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'limit', price: 99_000, size: { coins: 0.001 }, leverage: 2, margin: 'isolated' }, market: BTC, account: null, rates: RATES, book: null });
  assert.equal(blind.problem, 'COST_UNKNOWN', 'a limit still closes at the market: without the book that close is not priced');
  const thin = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'market', size: { coins: 200 }, leverage: 2, margin: 'isolated' }, market: BTC, account: { accountValue: 1e9, withdrawable: 1e9, positions: [], crossValue: 1e9, crossMaintenance: 0 }, rates: RATES, book: BOOK });
  assert.equal(thin.problem, 'COST_UNKNOWN', '200 BTC is more than the book holds');
  assert.equal(impactUsd(BOOK.asks, 1, 100_000), 1, 'one coin on the first ask, one dollar over the middle');
  assert.equal(impactUsd(BOOK.asks, 0, 100_000), 0);
});

test('margin modes: cross on an isolated-only market, and the other mode over an open position, are said before signing', () => {
  const iso = quoteOrder({ request: { coin: 'ISO', side: 'long', type: 'market', size: { margin: 20 }, leverage: 2, margin: 'cross' }, market: ISO, account: null, rates: RATES, book: { bids: [{ price: 9.99, size: 1000 }], asks: [{ price: 10.01, size: 1000 }] } });
  assert.equal(iso.problem, 'ISOLATED_ONLY');
  const account = { accountValue: 1000, withdrawable: 900, positions: [{ coin: 'BTC', size: 0.001, entry: 100_000, value: 100, pnl: 0, liquidation: 80_000, margin: 20, leverage: { type: 'isolated', value: 5 }, roe: 0, fundingPaid: 0 }], crossValue: 1000, crossMaintenance: 0 };
  const cross = quoteOrder({ request: { coin: 'BTC', side: 'long', type: 'market', size: { margin: 20 }, leverage: 5, margin: 'cross' }, market: BTC, account, rates: RATES, book: BOOK });
  assert.equal(cross.problem, 'MARGIN_MODE');
  const crossAtRisk = quoteOrder({ request: { coin: 'ETH', side: 'long', type: 'market', size: { margin: 20 }, leverage: 5, margin: 'cross' }, market: { ...BTC, coin: 'ETH', asset: 1, szDecimals: 4, mid: 4000, mark: 4000 }, account, rates: RATES, book: { bids: [{ price: 3999, size: 100 }], asks: [{ price: 4001, size: 100 }] } });
  assert.deepEqual(crossAtRisk.atRisk, { usd: 1000, kind: 'account' }, 'on cross without a stop, the whole account stands behind it');
});

/* ------------------------------------------------------------- tools -- */

test('placeOrder: the leverage first, then the order with its bracket and RXN’s builder at 2 bps; with no position held, every order sets it again', async () => {
  const { tools: t, sent } = tools();
  const first = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'market', size: { margin: 50 }, leverage: 5, margin: 'isolated', tp: 103_000, sl: 98_000 });
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.deepEqual(sent.map((a) => a.type), ['updateLeverage', 'order']);
  assert.deepEqual(sent[0], { type: 'updateLeverage', asset: 0, isCross: false, leverage: 5 });
  assert.equal(sent[1].grouping, 'normalTpsl');
  assert.deepEqual(sent[1].builder, { b: BUILDER, f: 20 });
  assert.equal(sent[1].orders.length, 3);
  assert.deepEqual([first.legs[0].kind, first.legs[1].kind], ['filled', 'waiting']);
  assert.match(first.id, /^0x[0-9a-f]{30}00$/);
  await t.placeOrder({ coin: 'BTC', side: 'long', type: 'market', size: { margin: 50 }, leverage: 5, margin: 'isolated' });
  assert.deepEqual(sent.map((a) => a.type), ['updateLeverage', 'order', 'updateLeverage', 'order'], 'changed elsewhere since, the leverage is set again: the order opens at the leverage quoted');
  assert.deepEqual(json(first), first, 'an answer is plain data');
});

test('placeOrder with `rest` (Passive): priced here from the top it was pressed on and the very middle the check reads — never refused for a middle a moment apart', async () => {
  /* BTC's middle is 100,000. A top that has run a dollar past it: a post-only at its bid would be refused by RXN's check. */
  const stale = tools();
  const crossed = await stale.tools.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 100_001, size: { coins: 0.0002 }, leverage: 3, margin: 'isolated' });
  assert.deepEqual([crossed.ok, crossed.problems], [false, ['POST_ONLY_CROSSES']], 'without `rest`: the price named, as ever');
  const { tools: t, sent } = tools();
  const passive = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 100_001, size: { coins: 0.0002 }, leverage: 3, margin: 'isolated' }, { rest: { bid: 100_001, ask: 100_003 } });
  assert.equal(passive.ok, true, JSON.stringify(passive.problems));
  const order = sent.find((a) => a.type === 'order');
  assert.equal(order.orders[0].p, '99999', 'one step inside the middle the check reads, never at it');
  assert.deepEqual(order.orders[0].t, { limit: { tif: 'Alo' } });
  /* A top under the middle: its bid, as the row said. */
  const under = tools();
  await under.tools.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 1, size: { coins: 0.0002 }, leverage: 3, margin: 'isolated' }, { rest: { bid: 99_998, ask: 100_000 } });
  assert.equal(under.sent.find((a) => a.type === 'order').orders[0].p, '99998');
  /* `rest` is for post-only alone: anything else is refused, nothing signed. */
  const wrong = tools();
  const market = await wrong.tools.placeOrder({ coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.0002 }, leverage: 3, margin: 'isolated' }, { rest: { bid: 99_999, ask: 100_001 } });
  assert.deepEqual([market.ok, market.problems, wrong.sent.length], [false, ['NO_PRICE'], 0]);
});

test('placeOrder: a post-only limit carries RXN’s builder at 0 — no fee, the volume still the builder’s; a refused quote signs nothing', async () => {
  const { tools: t, sent } = tools();
  const alo = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 99_000, size: { coins: 0.0002 }, leverage: 3, margin: 'isolated' });
  assert.equal(alo.ok, true);
  assert.equal(alo.quote.ryntraTenths, 0);
  const order = sent.find((a) => a.type === 'order');
  assert.deepEqual(order.builder, { b: BUILDER, f: 0 }, 'post-only carries the builder at 0');
  assert.deepEqual(order.orders[0].t, { limit: { tif: 'Alo' } });
  /* Without RXN's builder riding, post-only goes with no builder field at all, as before. */
  const off = tools({}, { builder: () => ({ address: BUILDER, approvedTenths: 0 }) });
  await off.tools.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 99_000, size: { coins: 0.0002 }, leverage: 3, margin: 'isolated' });
  assert.equal(off.sent.find((a) => a.type === 'order').builder, undefined);
  const before = sent.length;
  const small = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.00001 }, leverage: 3, margin: 'isolated' });
  assert.deepEqual([small.ok, small.state, small.problems], [false, 'refused', ['BELOW_MINIMUM']]);
  assert.equal(sent.length, before);
});

test('placeOrder: without RXN’s approved ceiling the order still goes — without the builder, never refused for it', async () => {
  const { tools: t, sent } = tools({}, { builder: () => ({ address: BUILDER, approvedTenths: 0 }) });
  assert.equal(builderRides({ address: BUILDER, approvedTenths: 0 }), false);
  const outcome = await t.placeOrder({ coin: 'BTC', side: 'short', type: 'market', size: { margin: 30 }, leverage: 2, margin: 'isolated' });
  assert.equal(outcome.ok, true);
  assert.equal(sent.at(-1).builder, undefined);
});

test('cancelOrder and modifyOrder: by Hyperliquid’s id; a moved limit stays maker-only and keeps RXN’s id; one moved through the book is refused', async () => {
  const cloid = '0x1234567890abcdef1234567890abcd00';
  const orders = [{ coin: 'BTC', side: 'B', limitPx: '99000', sz: '0.001', origSz: '0.001', oid: 55, timestamp: 1, orderType: 'Limit', tif: 'Gtc', reduceOnly: false, isTrigger: false, cloid }];
  const { tools: t, sent } = tools({ orders });
  const moved = await t.modifyOrder({ coin: 'BTC', oid: 55, price: 98_500 });
  assert.notEqual(moved.state, 'refused', JSON.stringify(moved));
  const modify = sent.at(-1);
  assert.equal(modify.type, 'modify');
  assert.equal(modify.oid, cloid);
  assert.deepEqual(modify.order.t, { limit: { tif: 'Alo' } });
  assert.equal(modify.order.p, '98500');
  assert.equal(modify.order.c, cloid);
  const through = await t.modifyOrder({ coin: 'BTC', oid: 55, price: 101_000 });
  assert.deepEqual([through.state, through.problems], ['refused', ['CROSSES']]);
  assert.deepEqual((await t.modifyOrder({ coin: 'BTC', oid: 9, price: 98_000 })).problems, ['NO_ORDER']);
  const cancel = await t.cancelOrder({ coin: 'BTC', oid: 55 });
  assert.equal(cancel.ok, true);
  assert.deepEqual(sent.at(-1), { type: 'cancel', cancels: [{ a: 0, o: 55 }] });
});

test('a held position: an order adds at its leverage and margin mode — nothing changed on the account; a refused order changes nothing either', async () => {
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.001, 100_000, 'isolated', 10)] });
  const added = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'market', size: { margin: 20 }, leverage: 2, margin: 'cross' });
  assert.equal(added.ok, true, JSON.stringify(added));
  assert.deepEqual(sent.map((a) => a.type), ['order'], 'no updateLeverage over a held position');
  assert.equal(added.quote.leverage, 10, 'quoted at the position’s 10×, not the ticket’s 2×');
  const { tools: flat, sent: none } = tools({}, { maxCostShare: 0.1 });
  flat.engine.halted = true;
  const halted = await flat.placeOrder({ coin: 'BTC', side: 'long', type: 'market', size: { margin: 20 }, leverage: 5, margin: 'isolated' });
  assert.deepEqual([halted.state, halted.problems, none.length], ['refused', ['HALTED'], 0], 'refused before the leverage is touched');
});

test('moving a TP or SL on the whole position (listed with no size): replaced — the new one placed first, then the old one off', async () => {
  const orders = [{ coin: 'BTC', side: 'A', limitPx: '85500', sz: '0', origSz: '0', oid: 70, timestamp: 1, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '95000', isPositionTpsl: true }];
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.002, 100_000, 'isolated', 5, 81_000)], orders });
  const moved = await t.modifyOrder({ coin: 'BTC', oid: 70, price: 96_000 });
  assert.equal(moved.ok, true, JSON.stringify(moved));
  assert.deepEqual(sent.map((a) => a.type), ['order', 'cancel']);
  assert.equal(sent[0].grouping, 'positionTpsl');
  assert.deepEqual(sent[0].orders.map((o) => [o.s, o.r, o.t.trigger.tpsl, o.t.trigger.triggerPx]), [['0.002', true, 'sl', '96000']]);
  assert.deepEqual(sent[1].cancels, [{ a: 0, o: 70 }]);
});

test('replacing the position’s SL leaves a ladder’s sized TPs and a bracket leg alone; a sized leg moves in place; an old exit that stays is said', async () => {
  const orders = [
    { coin: 'BTC', side: 'A', limitPx: '85500', sz: '0', origSz: '0', oid: 70, timestamp: 1, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '95000', isPositionTpsl: true },
    { coin: 'BTC', side: 'A', limitPx: '84000', sz: '0.001', origSz: '0.001', oid: 71, timestamp: 2, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '94000', isPositionTpsl: true },
    { coin: 'BTC', side: 'A', limitPx: '99000', sz: '0.001', origSz: '0.001', oid: 72, timestamp: 3, orderType: 'Take Profit Market', reduceOnly: true, isTrigger: true, triggerPx: '110000', isPositionTpsl: false },
  ];
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.002, 100_000, 'isolated', 5, 81_000)], orders });
  const replaced = await t.setPositionTpsl({ coin: 'BTC', sl: 96_000 });
  assert.equal(replaced.ok, true);
  assert.deepEqual(sent.at(-1).cancels, [{ a: 0, o: 70 }], 'only the position’s own SL comes off: the bracket leg (71) and the TP ladder (72) stay');
  const leg = await t.modifyOrder({ coin: 'BTC', oid: 71, price: 93_000 });
  assert.notEqual(leg.state, 'refused', JSON.stringify(leg));
  assert.equal(sent.at(-1).type, 'modify', 'a sized leg moves in place, as before');
  /* The old SL will not come off and is still listed: the new one stands, and the page says the old one is still there. */
  const stuck = tools({ positions: [positionOf('BTC', 0.002, 100_000, 'isolated', 5, 81_000)], orders: [orders[0]] });
  const real = stuck.io.post;
  stuck.io.post = async (body) => (body.action.type === 'cancel' ? (stuck.sent.push(body.action), { status: 'ok', response: { type: 'cancel', data: { statuses: [{ error: 'Cannot cancel this order right now.' }] } } }) : real(body));
  const left = await stuck.tools.setPositionTpsl({ coin: 'BTC', sl: 96_000 });
  assert.deepEqual([left.ok, left.problems], [false, ['OLD_EXIT_LEFT']]);
  /* «Already canceled» and no longer listed: gone — the replace went as asked. */
  const gone = tools({ positions: [positionOf('BTC', 0.002, 100_000, 'isolated', 5, 81_000)], orders: [orders[0]] });
  const realGone = gone.io.post;
  gone.io.post = async (body) => {
    if (body.action.type !== 'cancel') return realGone(body);
    gone.sent.push(body.action);
    gone.state.orders = [];
    return { status: 'ok', response: { type: 'cancel', data: { statuses: [{ error: 'Order was never placed, already canceled, or filled.' }] } } };
  };
  const done = await gone.tools.setPositionTpsl({ coin: 'BTC', sl: 96_000 });
  assert.deepEqual([done.ok, done.problems], [true, []]);
});

/*
 * The forms below are Hyperliquid testnet's own, 01.11:
 * position 0.0053 long. The sized form says `isPositionTpsl: false`; only the size-0 form says true.
 */
const liveTrigger = (over) => ({ coin: 'ETH', side: 'A', limitPx: '1990.8', sz: '0.0053', origSz: '0.0053', children: [], isTrigger: true, reduceOnly: true, isPositionTpsl: false, orderType: 'Stop Market', tif: null, ...over, triggerCondition: `Price below ${over.triggerPx}` });
const LIVE = {
  sl: liveTrigger({ oid: 90000000000, timestamp: 1793567100000, triggerPx: '3900.0', cloid: '0x7a772ea1de959b5225b930a1375a8800' }),
  tp: liveTrigger({ oid: 90000008529, timestamp: 1793567101000, triggerPx: '4100.0', orderType: 'Take Profit Market', cloid: '0x68603d103dc568845c41b2a58228ef00' }),
  guard: liveTrigger({ oid: 90000011998, timestamp: 1793567102000, triggerPx: '3700.0', cloid: '0x72786e6775617264874a2f602b676b00' }),
  handWhole: liveTrigger({ oid: 90000015995, timestamp: 1793567103000, triggerPx: '3880.0', cloid: '0xd6786cfa9652ae0f5ba5ece44c92ca00' }),
  handHalf: liveTrigger({ oid: 90000016719, timestamp: 1793567104000, triggerPx: '3870.0', sz: '0.0026', origSz: '0.0026', cloid: '0x2f84959ca6281d4be37e30309fe3eb00' }),
  ladderOne: liveTrigger({ oid: 90000016964, timestamp: 1793567105000, triggerPx: '4150.0', sz: '0.0026', origSz: '0.0026', orderType: 'Take Profit Market', cloid: '0x6257e10e8ea8f6a6f9db37e9a677eb00' }),
  ladderTwo: liveTrigger({ oid: 90000017381, timestamp: 1793567106000, triggerPx: '4200.0', sz: '0.0026', origSz: '0.0026', orderType: 'Take Profit Market', cloid: '0xdbc02a60a4e7d04c4041765d3b910e00' }),
  sizeZero: liveTrigger({ oid: 90000021259, timestamp: 1793567107000, triggerPx: '3860.0', sz: '0.0', origSz: '0.0', isPositionTpsl: true, cloid: null }),
  reduceLimit: { coin: 'ETH', side: 'A', limitPx: '4300.0', sz: '0.0053', origSz: '0.0053', oid: 90000021700, timestamp: 1793567108000, children: [], isTrigger: false, triggerPx: '0.0', triggerCondition: 'N/A', reduceOnly: true, isPositionTpsl: false, orderType: 'Limit', tif: 'Gtc', cloid: null },
  trailing: liveTrigger({ oid: 90000021701, timestamp: 1793567109000, triggerPx: '3850.0', orderType: 'Trailing Stop Market', cloid: null }),
};
/* A bracket waiting for its order, listed as plain triggers beside it — sized to the whole position here, the hardest case. */
const waitingBracket = (id, timestamp = 1793567126094) => {
  const legs = [liveTrigger({ oid: 90000025417, timestamp, triggerPx: '4400.0', orderType: 'Take Profit Market', cloid: id === null ? null : `${id}01` }), liveTrigger({ oid: 90000025418, timestamp, triggerPx: '3600.0', cloid: id === null ? null : `${id}02` })];
  return [{ coin: 'ETH', side: 'B', limitPx: '3800.0', sz: '0.0053', origSz: '0.0053', oid: 90000025416, timestamp, children: legs, isTrigger: false, triggerPx: '0.0', triggerCondition: 'N/A', reduceOnly: false, isPositionTpsl: false, orderType: 'Limit', tif: 'Gtc', cloid: id === null ? null : `${id}00` }, ...legs];
};
const LONG = () => [positionOf('ETH', 0.0053, 4_000, 'isolated', 10, 3_500)];
const cancelled = (sent) => sent.filter((a) => a.type === 'cancel').flatMap((a) => a.cancels.map((c) => c.o));
/** The venue as it behaves: a new trigger is listed, a cancel takes it off, and neither touches another. */
function liveVenue(orders, position = LONG()) {
  const made = tools({ positions: position, orders: [...orders] });
  const post = made.io.post;
  let oid = 70_000_000_000;
  made.io.post = async (body) => {
    if (body.action.type === 'order') for (const o of body.action.orders) if ('trigger' in o.t) made.state.orders = [liveTrigger({ oid: ++oid, timestamp: 1793570000000 + oid - 70_000_000_000, triggerPx: o.t.trigger.triggerPx, sz: o.s, origSz: o.s, orderType: o.t.trigger.tpsl === 'tp' ? 'Take Profit Market' : 'Stop Market', cloid: o.c, side: o.b ? 'B' : 'A' }), ...made.state.orders];
    return post(body);
  };
  return made;
}

test('the live form: moving the stop further takes the old nearer one off — new first, then old; the exchange holds one', async () => {
  const v = liveVenue([LIVE.sl]);
  const moved = await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_850 });
  assert.equal(moved.ok, true, JSON.stringify(moved));
  assert.deepEqual(v.sent.map((a) => a.type), ['order', 'cancel']);
  assert.equal(v.sent[0].grouping, 'positionTpsl');
  assert.deepEqual(cancelled(v.sent), [LIVE.sl.oid]);
  assert.deepEqual(v.state.orders.map((o) => o.triggerPx), ['3850']);
});

test('the live form: moving the stop nearer takes the old further one off; the size-0 form and isPositionTpsl true go as well', async () => {
  const v = liveVenue([LIVE.sl, LIVE.sizeZero]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(v.sent).sort(), [LIVE.sl.oid, LIVE.sizeZero.oid].sort());
  assert.deepEqual(v.state.orders.map((o) => o.triggerPx), ['3950']);
});

test('replacing only the TP: the stop stands', async () => {
  const v = liveVenue([LIVE.sl, LIVE.tp]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', tp: 4_050 })).ok, true);
  assert.deepEqual(cancelled(v.sent), [LIVE.tp.oid]);
  assert.deepEqual(new Set(v.state.orders.map((o) => o.triggerPx)), new Set(['4050', '3900.0']));
});

test('what is not the position’s own stays: the Guard, a part stop, a ladder, a reduce-only limit, a trailing stop', async () => {
  const stay = [LIVE.guard, LIVE.handHalf, LIVE.ladderOne, LIVE.ladderTwo, LIVE.reduceLimit, LIVE.trailing];
  const v = liveVenue([LIVE.sl, LIVE.tp, ...stay]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950, tp: 4_050 })).ok, true);
  assert.deepEqual(cancelled(v.sent).sort(), [LIVE.sl.oid, LIVE.tp.oid].sort());
  for (const order of stay) assert.ok(v.state.orders.some((o) => o.oid === order.oid), `${order.oid} stays`);
});

test('a bracket’s legs waiting for their order stay, even sized to the whole position — under an RXN id, or placed elsewhere with none', async () => {
  for (const id of ['0x0259a691aaeb1f476092815daa312c', null]) {
    const v = liveVenue([LIVE.sl, ...waitingBracket(id)]);
    assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950, tp: 4_050 })).ok, true);
    assert.deepEqual(cancelled(v.sent), [LIVE.sl.oid], `id ${id}`);
  }
  /* The order filled: its legs are the position’s now, and go. */
  const [, ...legs] = waitingBracket('0x4db0a83e61f75fbe3b7c77a89babdc');
  const filled = liveVenue(legs);
  assert.equal((await filled.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(filled.sent), [legs[1].oid]);
});

test('a stop by hand of the whole position is listed as the position’s own: it goes, after the new one stands', async () => {
  const v = liveVenue([LIVE.handWhole]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(v.sent.map((a) => a.type), ['order', 'cancel']);
  assert.deepEqual(cancelled(v.sent), [LIVE.handWhole.oid]);
});

test('the position grew: a stop set here goes by its id, whatever it covers now; one with no mark and part of it stays; the position shrank: it goes', async () => {
  const first = liveVenue([]);
  await first.tools.setPositionTpsl({ coin: 'ETH', sl: 3_900 });
  const tagged = first.state.orders[0];
  assert.ok(isExitCloid(tagged.cloid), tagged.cloid);
  assert.equal(isGuardCloid(tagged.cloid), false);
  const grown = liveVenue([tagged, { ...LIVE.handWhole }], [positionOf('ETH', 0.0106, 4_000, 'isolated', 10, 3_500)]);
  assert.equal((await grown.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(grown.sent), [tagged.oid], 'the unmarked 0.0053 of a 0.0106 position is a part now, and stays');
  const shrunk = liveVenue([LIVE.sl], [positionOf('ETH', 0.0026, 4_000, 'isolated', 10, 3_500)]);
  assert.equal((await shrunk.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(shrunk.sent), [LIVE.sl.oid]);
});

test('a short position: its own exits are buys, and a sell left on the other side is not one', async () => {
  const buy = liveTrigger({ oid: 80, timestamp: 1, triggerPx: '4100.0', side: 'B', cloid: null });
  const sell = liveTrigger({ oid: 81, timestamp: 2, triggerPx: '3900.0', side: 'A', cloid: null });
  const v = liveVenue([buy, sell], [positionOf('ETH', -0.0053, 4_000, 'isolated', 10, 4_500)]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 4_200 })).ok, true);
  assert.deepEqual(cancelled(v.sent), [80]);
});

test('another market’s stop is not touched', async () => {
  const other = liveTrigger({ oid: 90, timestamp: 3, coin: 'BTC', triggerPx: '90000.0', sz: '0.0053', origSz: '0.0053', cloid: null });
  const v = liveVenue([other, LIVE.sl]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(v.sent), [LIVE.sl.oid]);
});

test('a HIP-3 position: read on its dex, its own stop cancelled under its HIP-3 id, the stop of the same symbol on Hyperliquid’s own perps not read', async () => {
  const dex = { name: 'xyz', index: 1 };
  const universe = { universe: [{ name: 'xyz:TSLA', szDecimals: 3, maxLeverage: 10 }], collateralToken: 0 };
  const ctx = [{ markPx: '400', midPx: '400', oraclePx: '400', funding: '0', openInterest: '1', prevDayPx: '400', dayNtlVlm: '1' }];
  const v = tools({ positions: [positionOf('xyz:TSLA', 0.03, 400, 'isolated', 5, 300)] }, { dexes: () => ['xyz'] });
  const stop = liveTrigger({ oid: 91, timestamp: 4, coin: 'xyz:TSLA', triggerPx: '390', sz: '0.03', origSz: '0.03', cloid: null });
  const own = liveTrigger({ oid: 92, timestamp: 5, coin: 'ETH', triggerPx: '3900', cloid: null });
  const info = v.io.info;
  const read = [];
  v.io.info = async (body) => {
    if (body.type === 'perpDexs') return [null, { name: dex.name }];
    if (body.type === 'metaAndAssetCtxs' && body.dex === 'xyz') return [universe, ctx];
    if (body.type === 'frontendOpenOrders') {
      read.push(body.dex ?? '');
      return body.dex === 'xyz' ? v.state.orders.filter((o) => o.coin === 'xyz:TSLA') : v.state.orders.filter((o) => o.coin !== 'xyz:TSLA');
    }
    return info(body);
  };
  v.state.orders = [stop, own];
  const outcome = await v.tools.setPositionTpsl({ coin: 'xyz:TSLA', sl: 395 });
  assert.equal(outcome.ok, true, JSON.stringify(outcome));
  assert.ok(read.length > 0 && read.every((d) => d === 'xyz'), `only its dex: ${read}`);
  const off = v.sent.find((a) => a.type === 'cancel').cancels;
  assert.deepEqual(off, [{ a: 110_000, o: 91 }]);
});

test('a rung of a ladder at or above what is left of a position closes all of it: it is the position’s own, and said so here on purpose', async () => {
  const rungs = [liveTrigger({ oid: 95, timestamp: 6, triggerPx: '4100', orderType: 'Take Profit Market', sz: '0.6', origSz: '0.6', cloid: null }), liveTrigger({ oid: 96, timestamp: 7, triggerPx: '4200', orderType: 'Take Profit Market', sz: '0.4', origSz: '0.4', cloid: null }), liveTrigger({ oid: 97, timestamp: 8, triggerPx: '4300', orderType: 'Take Profit Market', sz: '0.3', origSz: '0.3', cloid: null })];
  const v = liveVenue(rungs, [positionOf('ETH', 0.4, 4_000, 'isolated', 10, 3_500)]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', tp: 4_050 })).ok, true);
  assert.deepEqual(cancelled(v.sent).sort(), [95, 96], 'the 0.3 rung is still part of it');
});

test('a bracket placed elsewhere and moved: a new id and a new time (testnet, 01.11) — the venue still names its legs, and they stay; a stop with no id beside a plain limit of the same size and instant is not one', async () => {
  const [parent, tp, sl] = waitingBracket(null);
  const movedLeg = { ...sl, oid: 90001108110, timestamp: 1793568327877 };
  const moved = [{ ...parent, oid: 90001110735, timestamp: 1793568330591, children: [tp, movedLeg] }, tp, movedLeg];
  const v = liveVenue([LIVE.sl, ...moved]);
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950, tp: 4_050 })).ok, true);
  assert.deepEqual(cancelled(v.sent), [LIVE.sl.oid]);
  const hand = { ...LIVE.handWhole, cloid: null };
  const limit = { ...parent, children: [], timestamp: hand.timestamp };
  const beside = liveVenue([hand, limit]);
  assert.equal((await beside.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(beside.sent), [hand.oid]);
  /* The list not read after the place: the venue’s word is not to hand — the same two read as a leg and its order, and stay. */
  const blind = liveVenue([hand, limit]);
  const info = blind.io.info;
  let reads = 0;
  blind.io.info = async (body) => {
    if (body.type === 'frontendOpenOrders' && ++reads === 2) throw new Error('no answer');
    return info(body);
  };
  assert.equal((await blind.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(blind.sent), []);
  /* A size-0 stop with no id beside a plain limit: no size to match, and it is the position’s. */
  const zero = liveVenue([LIVE.sizeZero, limit]);
  assert.equal((await zero.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(zero.sent), [LIVE.sizeZero.oid]);
});

test('an exit set a moment ago, not yet in the list read before the place, goes with the next: the list is read after it', async () => {
  const v = liveVenue([LIVE.sl]);
  const info = v.io.info;
  let stale = null;
  v.io.info = async (body) => {
    if (body.type !== 'frontendOpenOrders') return info(body);
    if (stale === null) {
      stale = true;
      return [];
    }
    return v.state.orders;
  };
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(v.sent), [LIVE.sl.oid]);
});

test('a silence: TP and SL sent, no answer — asked after, the TP is found and the SL is not: the old SL stays, the old TP goes, and it is said, never «TP/SL set»', async () => {
  const v = liveVenue([LIVE.sl, LIVE.tp]);
  const post = v.io.post;
  v.io.post = async (body) => {
    if (body.action.type !== 'order') return post(body);
    const [tp] = body.action.orders;
    v.sent.push(body.action);
    v.state.orders = [liveTrigger({ oid: 71, timestamp: 71, triggerPx: tp.t.trigger.triggerPx, orderType: 'Take Profit Market', cloid: tp.c }), ...v.state.orders];
    throw new Error('silent');
  };
  const info = v.io.info;
  v.io.info = async (body) => {
    if (body.type !== 'orderStatus') return info(body);
    const found = v.state.orders.find((o) => o.cloid === body.oid);
    return found ? { status: 'order', order: { order: found, status: 'open', statusTimestamp: 71 } } : { status: 'unknownOid' };
  };
  const outcome = await v.tools.setPositionTpsl({ coin: 'ETH', tp: 4_050, sl: 3_950 });
  assert.deepEqual([outcome.ok, outcome.state, outcome.problems], [false, 'confirmed', ['NEW_EXIT_UNSEEN']]);
  assert.deepEqual(cancelled(v.sent), [LIVE.tp.oid], 'the old SL stays: nothing has taken its place');
  assert.ok(v.state.orders.some((o) => o.oid === LIVE.sl.oid));
  assert.match(outcomeWords(outcome, 'tpsl', 'ETH'), /not on your orders/);
});

test('words: a part refused and an old one left are both said; alone, each is said as it is', () => {
  const base = { ok: false, state: 'confirmed', id: null, detail: null, legs: [{ kind: 'waiting' }, { kind: 'error', detail: 'Invalid TP/SL price.' }] };
  const both = outcomeWords({ ...base, problems: ['OLD_EXIT_LEFT'] }, 'tpsl', 'ETH');
  assert.match(both, /refused part/);
  assert.match(both, /still there/);
  assert.match(outcomeWords({ ...base, legs: [{ kind: 'waiting' }], problems: ['OLD_EXIT_LEFT'] }, 'tpsl', 'ETH'), /^TP\/SL set — but the old one/);
  assert.match(outcomeWords({ ...base, legs: [{ kind: 'waiting' }], problems: ['NEW_EXIT_UNSEEN', 'OLD_EXIT_LEFT'] }, 'tpsl', 'ETH'), /Another old one/);
});

test('two at once, two tabs or a tab and an agent: the newer stands, the older goes — never each the other’s', async () => {
  const v = liveVenue([LIVE.sl]);
  const other = createTradeTools({ io: v.io });
  const post = v.io.post;
  let inner = null;
  v.io.post = async (body) => {
    const answer = await post(body);
    /* The second one goes whole while the first waits for its answer: it sees the first as older, and takes it off. */
    if (body.action.type === 'order' && inner === null) {
      inner = 'running';
      inner = await other.setPositionTpsl({ coin: 'ETH', sl: 3_960 });
    }
    return answer;
  };
  const first = await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 });
  assert.deepEqual([first.ok, inner.ok], [true, true]);
  assert.deepEqual(v.state.orders.map((o) => o.triggerPx), ['3960'], 'one stop, the newest');
});

test('a bracket’s order fills during the place: its stop stays, and an old stop that covered the position is a part of what it is now', async () => {
  const [parent, tp, sl] = waitingBracket('0x0259a691aaeb1f476092815daa312c');
  const v = liveVenue([LIVE.sl, parent, tp, sl]);
  const post = v.io.post;
  v.io.post = async (body) => {
    const answer = await post(body);
    if (body.action.type === 'order') {
      v.state.orders = v.state.orders.filter((o) => o.oid !== parent.oid);
      v.state.positions = [positionOf('ETH', 0.0106, 4_000, 'isolated', 10, 3_500)];
    }
    return answer;
  };
  assert.equal((await v.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(v.sent), [], 'the position doubled: nothing that covers half of it comes off');
  /* Its leg was waiting before the place: it stays even if it reads as whole now. */
  const same = liveVenue([parent, tp, sl]);
  const realSame = same.io.post;
  same.io.post = async (body) => {
    const answer = await realSame(body);
    if (body.action.type === 'order') same.state.orders = same.state.orders.filter((o) => o.oid !== parent.oid);
    return answer;
  };
  assert.equal((await same.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(same.sent), []);
  /* The position was closed meanwhile: nothing to cancel, the venue took them off. */
  const gone = liveVenue([LIVE.sl]);
  const realGone = gone.io.post;
  gone.io.post = async (body) => {
    const answer = await realGone(body);
    if (body.action.type === 'order') {
      gone.state.positions = [];
      gone.state.orders = [];
    }
    return answer;
  };
  assert.equal((await gone.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(gone.sent), []);
});

test('a bracket goes under the exits’ id: waiting, its legs stay; filled and the position grown, they go with a new TP or SL', async () => {
  const flat = tools({});
  const placed = await flat.tools.placeOrder({ coin: 'ETH', side: 'long', type: 'market', size: { coins: 0.05 }, leverage: 5, margin: 'isolated', sl: 3_900 });
  assert.equal(placed.ok, true, JSON.stringify(placed));
  const order = flat.sent.find((a) => a.type === 'order');
  assert.equal(order.grouping, 'normalTpsl');
  assert.ok(order.orders.every((o) => isExitCloid(o.c)), JSON.stringify(order.orders));
  /* A plain order keeps a plain id. */
  const plain = tools({});
  await plain.tools.placeOrder({ coin: 'ETH', side: 'long', type: 'market', size: { coins: 0.05 }, leverage: 5, margin: 'isolated' });
  assert.equal(isExitCloid(plain.sent.find((a) => a.type === 'order').orders[0].c), false);
  const tag = '0x72786e6578697473aabbccddeeff01';
  const waiting = liveVenue([...waitingBracket(tag)]);
  assert.equal((await waiting.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(waiting.sent), [], 'its order still waits');
  const [, tp, sl] = waitingBracket(tag);
  const grown = liveVenue([tp, sl], [positionOf('ETH', 0.0106, 4_000, 'isolated', 10, 3_500)]);
  assert.equal((await grown.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, true);
  assert.deepEqual(cancelled(grown.sent), [sl.oid]);
});

test('words: part of a TP/SL refused alone says part is set, never «set» and never «order placed»', () => {
  const one = { ok: false, state: 'confirmed', id: null, problems: [], detail: null, legs: [{ kind: 'waiting' }, { kind: 'error', detail: 'Invalid TP/SL price.' }] };
  assert.match(outcomeWords(one, 'tpsl', 'ETH'), /^Part of this TP\/SL is set; Hyperliquid refused the rest/);
  assert.match(outcomeWords({ ...one, legs: [{ kind: 'resting', oid: 1, cloid: null }, { kind: 'error', detail: 'x' }] }, 'tpsl', 'ETH'), /^Part of this TP\/SL/);
  assert.match(outcomeWords({ ...one, legs: [{ kind: 'resting', oid: 1, cloid: null }, { kind: 'error', detail: 'x' }] }, 'order', 'ETH'), /^Order placed — but/);
});

test('the new one refused: nothing comes off; the old one stands', async () => {
  const refused = liveVenue([LIVE.sl]);
  const post = refused.io.post;
  refused.io.post = async (body) => (body.action.type === 'order' ? (refused.sent.push(body.action), { status: 'err', response: 'Insufficient margin.' }) : post(body));
  assert.equal((await refused.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).ok, false);
  assert.deepEqual(cancelled(refused.sent), []);
  /* TP and SL together: Hyperliquid refuses the SL alone — the new TP stands and the old TP goes; the old SL stays. */
  const half = liveVenue([LIVE.sl, LIVE.tp]);
  const realHalf = half.io.post;
  half.io.post = async (body) => {
    if (body.action.type !== 'order') return realHalf(body);
    await realHalf(body);
    return { status: 'ok', response: { type: 'order', data: { statuses: ['waitingForTrigger', { error: 'Invalid TP/SL price.' }] } } };
  };
  const outcome = await half.tools.setPositionTpsl({ coin: 'ETH', tp: 4_050, sl: 3_950 });
  assert.equal(outcome.ok, false);
  assert.deepEqual(cancelled(half.sent), [LIVE.tp.oid]);
});

test('the old one will not come off: OLD_EXIT_LEFT, the new one stands — whether the cancel is refused, or cannot even be signed', async () => {
  const stuck = liveVenue([LIVE.sl]);
  const post = stuck.io.post;
  stuck.io.post = async (body) => (body.action.type === 'cancel' ? (stuck.sent.push(body.action), { status: 'ok', response: { type: 'cancel', data: { statuses: [{ error: 'Cannot cancel this order right now.' }] } } }) : post(body));
  const left = await stuck.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 });
  assert.deepEqual([left.ok, left.state, left.problems], [false, 'confirmed', ['OLD_EXIT_LEFT']]);
  assert.equal(stuck.state.orders.length, 2);
  const unsigned = liveVenue([LIVE.sl]);
  const sign = unsigned.io.sign;
  unsigned.io.sign = async (action, expiresAfter) => {
    if (action.type === 'cancel') throw new Error('the key is gone');
    return sign(action, expiresAfter);
  };
  const silent = await unsigned.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 });
  assert.deepEqual([silent.ok, silent.problems], [false, ['OLD_EXIT_LEFT']]);
  /* And the list could not be read: never taken as gone. */
  const blind = liveVenue([LIVE.sl]);
  const readBlind = blind.io.info;
  const realPost = blind.io.post;
  let failing = false;
  blind.io.post = async (body) => {
    if (body.action.type !== 'cancel') return realPost(body);
    failing = true;
    return { status: 'ok', response: { type: 'cancel', data: { statuses: [{ error: 'Cannot cancel this order right now.' }] } } };
  };
  blind.io.info = async (body) => {
    if (failing && body.type === 'frontendOpenOrders') throw new Error('no answer');
    return readBlind(body);
  };
  assert.deepEqual((await blind.tools.setPositionTpsl({ coin: 'ETH', sl: 3_950 })).problems, ['OLD_EXIT_LEFT']);
});

test('moving one line: a size-0 stop is replaced alone — the stop beside it stays; a sized one moves in place under its id', async () => {
  const v = liveVenue([LIVE.sizeZero, LIVE.sl]);
  assert.equal((await v.tools.modifyOrder({ coin: 'ETH', oid: LIVE.sizeZero.oid, price: 3_870 })).ok, true);
  assert.deepEqual(cancelled(v.sent), [LIVE.sizeZero.oid]);
  const sized = liveVenue([LIVE.sl]);
  await sized.tools.modifyOrder({ coin: 'ETH', oid: LIVE.sl.oid, price: 3_870 });
  assert.deepEqual(sized.sent.map((a) => a.type), ['modify']);
  assert.equal(sized.sent[0].order.c, LIVE.sl.cloid);
});

test('the line on the position says what fires first and how many stand: long and short, TP and SL; the waiting legs and the Guard are not counted', () => {
  const orders = parseOpenOrders([LIVE.sl, LIVE.handWhole, LIVE.tp, LIVE.ladderOne, LIVE.guard, ...waitingBracket('0x0259a691aaeb1f476092815daa312c')]);
  const sl = standingExits(orders, 'ETH', 0.0053, 'sl');
  const tp = standingExits(orders, 'ETH', 0.0053, 'tp');
  assert.deepEqual(sl.map((o) => o.oid).sort(), [LIVE.sl.oid, LIVE.handWhole.oid].sort());
  assert.deepEqual(tp.map((o) => o.oid).sort(), [LIVE.tp.oid, LIVE.ladderOne.oid].sort());
  assert.equal(firstToFire(sl, 0.0053, 'sl').oid, LIVE.sl.oid, 'a long’s highest stop');
  assert.equal(firstToFire(tp, 0.0053, 'tp').oid, LIVE.tp.oid, 'a long’s lowest target');
  const shorts = parseOpenOrders([liveTrigger({ oid: 1, timestamp: 1, triggerPx: '4100', side: 'B', cloid: null }), liveTrigger({ oid: 2, timestamp: 2, triggerPx: '4200', side: 'B', cloid: null }), liveTrigger({ oid: 3, timestamp: 3, triggerPx: '3900', side: 'B', orderType: 'Take Profit Market', cloid: null }), liveTrigger({ oid: 4, timestamp: 4, triggerPx: '3800', side: 'B', orderType: 'Take Profit Market', cloid: null })]);
  assert.equal(firstToFire(standingExits(shorts, 'ETH', -1, 'sl'), -1, 'sl').oid, 1, 'a short’s lowest stop');
  assert.equal(firstToFire(standingExits(shorts, 'ETH', -1, 'tp'), -1, 'tp').oid, 3, 'a short’s highest target');
  assert.equal(firstToFire([], 1, 'sl'), null);
});

test('panic on the live forms: every kind goes — the plain first, the exits and the Guard only once the position is closed', async () => {
  const orders = [LIVE.sl, LIVE.tp, LIVE.guard, LIVE.handHalf, LIVE.ladderOne, LIVE.sizeZero, LIVE.reduceLimit, ...waitingBracket('0x0259a691aaeb1f476092815daa312c')];
  const v = venue({ orders, positions: LONG() });
  const t = createTradeTools({
    io: v.io,
    reads: {
      account: async () => {
        const body = await v.io.info({ type: 'clearinghouseState', user: USER });
        if (v.sent.some((a) => a.type === 'order')) body.assetPositions = [];
        return parseAccount(body);
      },
    },
  });
  const outcome = await t.panic();
  assert.deepEqual(v.sent.map((a) => a.type), ['cancel', 'order', 'cancel']);
  assert.deepEqual(v.sent[0].cancels.map((c) => c.o), [90000025416], 'only the opening order before the close: a position keeps every exit till then');
  assert.equal(v.state.orders.length, 0);
  assert.deepEqual([outcome.ok, outcome.closed, outcome.open], [true, ['ETH'], []]);
});

test('the chart draws every live form: a stop by its role, whatever isPositionTpsl says; the size-0 one at the position’s size; the Guard as its own level', () => {
  const orders = parseOpenOrders([LIVE.sl, LIVE.sizeZero, LIVE.tp, LIVE.guard]);
  const lines = orderLinesOf(orders, 'ETH', 0.0053);
  assert.deepEqual(lines.map((l) => [l.id, l.role, l.size]).sort(), [
    [`oid:${LIVE.sl.oid}`, 'stop_loss', '0.0053'],
    [`oid:${LIVE.sizeZero.oid}`, 'stop_loss', '0.0053'],
    [`oid:${LIVE.tp.oid}`, 'take_profit', '0.0053'],
  ].sort());
});

test('a way out never waits on RXN’s fee: a close refused for the builder goes once more without it', async () => {
  const v = venue({ positions: [positionOf('BTC', 0.002, 100_000)] });
  const post = v.io.post;
  v.io.post = async (body) => (body.action.type === 'order' && body.action.builder ? (v.sent.push(body.action), { status: 'err', response: 'Builder fee has not been approved.' }) : post(body));
  const t = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }) });
  const closed = await t.closePosition({ coin: 'BTC' });
  assert.equal(closed.ok, true, JSON.stringify(closed));
  assert.deepEqual(v.sent.map((a) => [a.type, a.builder?.f ?? null]), [
    ['order', 20],
    ['order', null],
  ]);
});

test('closePosition: reduce-only at the market with the wider closing room, half or whole, RXN’s 2 bps on it', async () => {
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.003, 100_000)] });
  const half = await t.closePosition({ coin: 'BTC', share: 0.5 });
  assert.equal(half.ok, true);
  const order = sent.at(-1);
  assert.equal(order.orders[0].r, true);
  assert.equal(order.orders[0].b, false);
  assert.equal(order.orders[0].s, '0.0015');
  assert.deepEqual(order.orders[0].t, { limit: { tif: 'Ioc' } });
  assert.equal(order.orders[0].p, '92000', '8 % under the middle: a close fills on a fast market');
  assert.deepEqual(order.builder, { b: BUILDER, f: 20 });
  assert.deepEqual((await t.closePosition({ coin: 'ETH' })).problems, ['NO_POSITION']);
});

test('closePosition: never more than `coins` — a grid closes its own and no more; more than the position closes it whole', async () => {
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.003, 100_000)] });
  assert.equal((await t.closePosition({ coin: 'BTC', coins: 0.00105 })).ok, true);
  assert.equal(sent.at(-1).orders[0].s, '0.00105');
  assert.equal(sent.at(-1).orders[0].r, true, 'reduce-only');
  assert.equal((await t.closePosition({ coin: 'BTC', coins: 0.01 })).ok, true);
  assert.equal(sent.at(-1).orders[0].s, '0.003', 'what it holds, whole');
  assert.deepEqual((await t.closePosition({ coin: 'BTC', coins: 0 })).problems, ['SIZE']);
  assert.deepEqual((await t.closePosition({ coin: 'BTC', coins: Number.NaN })).problems, ['SIZE']);
});

test('closePosition with `side`: a position the other way, read now, is refused before anything is signed (SIDE); its own side closes, under the id named for it, and the answer says what filled', async () => {
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', -0.002, 100_000)] });
  assert.deepEqual((await t.closePosition({ coin: 'BTC', coins: 0.00105, side: 'long' })).problems, ['SIDE']);
  assert.equal(sent.length, 0, 'nothing sent for a short a long grid never held');
  assert.deepEqual((await t.closePosition({ coin: 'BTC', side: 'up' })).problems, ['SIDE']);
  const named = [];
  const id = () => {
    const op = `0x${'ab'.repeat(15)}00`;
    named.push(op);
    return op;
  };
  const out = await t.closePosition({ coin: 'BTC', coins: 0.00105, side: 'short' }, id);
  assert.equal(out.ok, true);
  assert.deepEqual(named, [`0x${'ab'.repeat(15)}00`], 'named once before it went');
  assert.equal(sent.at(-1).orders[0].c, `0x${'ab'.repeat(15)}00`, 'the order carries that id');
  assert.deepEqual([sent.at(-1).orders[0].b, sent.at(-1).orders[0].s, sent.at(-1).orders[0].r], [true, '0.00105', true], 'a buy back of no more than 0.00105, reduce-only');
  const leg = out.legs[0];
  assert.deepEqual([leg.kind, leg.size, leg.averagePrice, typeof leg.oid], ['filled', 0.00105, 100_000, 'number'], 'the coins and the price it filled at, from the answer');
});

test('cancelByCloids: the page’s own orders of one market off by their ids in one action — never one request an order', async () => {
  const { tools: t, sent } = tools();
  const a = `0x${'12'.repeat(15)}00`;
  const b = `0x${'12'.repeat(15)}01`;
  const out = await t.cancelByCloids({ coin: 'BTC', cloids: [a, b, a.toUpperCase().replace('0X', '0x'), 'not-an-id'] });
  assert.equal(out.state === 'refused', false, JSON.stringify(out));
  assert.equal(sent.length, 1, 'one action');
  assert.equal(sent[0].type, 'cancelByCloid');
  assert.deepEqual(sent[0].cancels.map((c) => c.cloid), [a, b], 'each id once, the made-up one left out');
  assert.deepEqual((await t.cancelByCloids({ coin: 'BTC', cloids: [] })).problems, ['NO_ORDER']);
  assert.deepEqual((await t.cancelByCloids({ coin: 'NOPE', cloids: [a] })).problems, ['NO_MARKET']);
});

test('setPositionTpsl: TP and SL on the whole position, reduce-only, never on the wrong side or past the liquidation', async () => {
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', -0.002, 100_000, 'isolated', 5, 119_000)] });
  const ok = await t.setPositionTpsl({ coin: 'BTC', tp: 95_000, sl: 104_000 });
  assert.equal(ok.state === 'refused', false, JSON.stringify(ok));
  const order = sent.at(-1);
  assert.equal(order.grouping, 'positionTpsl');
  assert.deepEqual(order.orders.map((o) => [o.b, o.r, o.t.trigger.tpsl, o.t.trigger.triggerPx]), [
    [true, true, 'tp', '95000'],
    [true, true, 'sl', '104000'],
  ]);
  assert.deepEqual((await t.setPositionTpsl({ coin: 'BTC', sl: 120_000 })).problems, ['SL_PAST_LIQUIDATION']);
  assert.deepEqual((await t.setPositionTpsl({ coin: 'BTC', tp: 101_000 })).problems, ['TP_SIDE']);
});

test('placeTwap: Hyperliquid’s own TWAP, no builder field, at least $100 and five minutes; a silence is «unknown» and nothing is sent again', async () => {
  const { tools: t, sent, state } = tools();
  assert.deepEqual((await t.placeTwap({ coin: 'BTC', side: 'long', size: { usd: 50 }, minutes: 10 })).problems, ['TWAP_MINIMUM']);
  assert.deepEqual((await t.placeTwap({ coin: 'BTC', side: 'long', size: { usd: TWAP_MIN_USD + 20 }, minutes: 4 })).problems, ['MINUTES']);
  assert.equal(sent.length, 0);
  const twap = await t.placeTwap({ coin: 'BTC', side: 'long', size: { usd: 150 }, minutes: 5, leverage: 5, margin: 'isolated' });
  assert.deepEqual([twap.ok, twap.twapId, twap.size], [true, 77, '0.0015']);
  assert.deepEqual(sent.map((a) => a.type), ['updateLeverage', 'twapOrder']);
  assert.deepEqual(sent[1], { type: 'twapOrder', twap: { a: 0, b: true, s: '0.0015', r: false, m: 5, t: false } });
  assert.equal(sent[1].builder, undefined);
  state.silent = true;
  const silent = await t.placeTwap({ coin: 'BTC', side: 'long', size: { usd: 150 }, minutes: 5 });
  assert.equal(silent.state, 'unknown');
  assert.equal(sent.filter((a) => a.type === 'twapOrder').length, 2, 'one more send, never a retry');
  state.silent = false;
  assert.equal((await t.cancelTwap({ coin: 'BTC', twapId: 77 })).ok, true);
  assert.deepEqual(sent.at(-1), { type: 'twapCancel', a: 0, t: 77 });
  assert.deepEqual(readTwapAnswer({ status: 'ok', response: { type: 'twapOrder', data: { status: { error: 'Invalid TWAP duration: 1 min(s)' } } } }), { ok: false, twapId: null, detail: 'Invalid TWAP duration: 1 min(s)' });
  assert.equal(lotUp(100 / 76_600, 5), '0.00131', '$100 of BTC at 76,600: up to the lot, never under the $100 Hyperliquid wants');
  assert.ok(Number(lotUp(100 / 76_600, 5)) * 76_600 >= 100);
  assert.equal(lotUp(0.0015, 5), '0.0015', 'a size on the lot stays');
  assert.equal(lotUp(0, 5), '0');
});

test('twapHistory: the newest word on each TWAP, running only while «activated»', () => {
  const twaps = parseTwaps([
    { time: 10, state: { coin: 'BTC', side: 'B', sz: '0.002', executedSz: '0', executedNtl: '0', minutes: 5, reduceOnly: false, randomize: false, timestamp: 10 }, status: { status: 'activated' }, twapId: 7 },
    { time: 40, state: { coin: 'BTC', side: 'B', sz: '0.002', executedSz: '0.001', executedNtl: '100', minutes: 5, reduceOnly: false, randomize: false, timestamp: 10 }, status: { status: 'terminated' }, twapId: 7 },
    { time: 50, state: { coin: 'ETH', side: 'A', sz: '0.1', executedSz: '0', executedNtl: '0', minutes: 30, reduceOnly: true, randomize: true, timestamp: 50 }, status: { status: 'activated' }, twapId: 8 },
  ]);
  assert.deepEqual(twaps.map((t) => [t.twapId, t.status, t.running, t.side]), [
    [8, 'activated', true, 'short'],
    [7, 'terminated', false, 'long'],
  ]);
  assert.equal(parseTwaps({}), null);
});

test('a history without ids: the TWAP this page started takes its id from Hyperliquid’s answer, else from a slice’s fill; none — null, never guessed', () => {
  const history = parseTwaps([
    { state: { coin: 'BTC', side: 'B', sz: '0.0013', executedSz: '0.00013', executedNtl: '10', minutes: 5, reduceOnly: false, randomize: false, timestamp: 1_000_000 }, status: { status: 'activated', description: '' }, time: 1_000_100 },
    { state: { coin: 'ETH', side: 'A', sz: '0.05', executedSz: '0', executedNtl: '0', minutes: 15, reduceOnly: false, randomize: false, timestamp: 2_000_000 }, status: { status: 'activated', description: '' }, time: 2_000_000 },
    { state: { coin: 'SOL', side: 'B', sz: '1', executedSz: '0', executedNtl: '0', minutes: 30, reduceOnly: false, randomize: false, timestamp: 3_000_000 }, status: { status: 'activated', description: '' }, time: 3_000_000 },
  ]);
  assert.deepEqual(history.map((t) => t.twapId), [null, null, null]);
  const ids = withTwapIds(history, [{ twapId: 77, coin: 'BTC', side: 'long', size: 0.0013, minutes: 5, at: 1_000_400 }], [{ twapId: 88, coin: 'ETH', time: 2_030_000 }]);
  assert.deepEqual(ids.map((t) => [t.coin, t.twapId]), [
    ['SOL', null],
    ['ETH', 88],
    ['BTC', 77],
  ]);
});

test('panic: open orders cancelled, positions closed reduce-only, running TWAPs stopped, and the guards of a closed position last', async () => {
  const orders = [
    { coin: 'ETH', side: 'B', limitPx: '3900', sz: '0.1', origSz: '0.1', oid: 1, timestamp: 1, orderType: 'Limit', tif: 'Gtc', reduceOnly: false, isTrigger: false },
    { coin: 'BTC', side: 'A', limitPx: '90000', sz: '0.002', origSz: '0.002', oid: 2, timestamp: 2, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '95000', isPositionTpsl: true },
  ];
  const twaps = [{ time: 5, state: { coin: 'ETH', side: 'B', sz: '0.1', executedSz: '0', executedNtl: '0', minutes: 30, reduceOnly: false, timestamp: 5 }, status: { status: 'activated' }, twapId: 9 }];
  const v = venue({ orders, positions: [positionOf('BTC', 0.002, 100_000)], twaps });
  const t = createTradeTools({
    io: v.io,
    builder: () => ({ address: BUILDER, approvedTenths: 50 }),
    reads: {
      /* Once the close was sent, the account no longer holds BTC. */
      account: async () => {
        const body = await v.io.info({ type: 'clearinghouseState', user: USER });
        if (v.sent.some((a) => a.type === 'order')) body.assetPositions = [];
        return parseAccount(body);
      },
    },
  });
  const outcome = await t.panic();
  assert.deepEqual(v.sent.map((a) => a.type), ['cancel', 'twapCancel', 'order', 'cancel']);
  assert.deepEqual(v.sent[0].cancels, [{ a: 1, o: 1 }], 'the plain order first; the SL of the held position waits');
  assert.equal(v.sent[2].orders[0].r, true);
  assert.deepEqual(v.sent[3].cancels, [{ a: 0, o: 2 }], 'the SL goes once its position is closed');
  assert.deepEqual([outcome.ok, outcome.cancelled, outcome.closed, outcome.open, outcome.twapsStopped], [true, 2, ['BTC'], [], 1]);
  assert.equal(t.engine.halted, false, 'the halt ends with the panic');
});

test('panic: Hyperliquid takes a position’s TP and SL off with it — what is no longer listed is not cancelled again, and the panic says «flat»', async () => {
  const orders = [{ coin: 'BTC', side: 'A', limitPx: '90000', sz: '0', origSz: '0', oid: 2, timestamp: 2, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '95000', isPositionTpsl: true }];
  const v = venue({ orders, positions: [positionOf('BTC', 0.002, 100_000)] });
  const post = v.io.post;
  v.io.post = async (body) => {
    const answer = await post(body);
    /* The close fills: the venue drops the position and, with it, its position TP/SL. */
    if (body.action.type === 'order') {
      v.state.positions = [];
      v.state.orders = [];
    }
    return answer;
  };
  const outcome = await createTradeTools({ io: v.io }).panic();
  assert.deepEqual(v.sent.map((a) => a.type), ['order'], 'no cancel for a guard the venue already took off');
  assert.deepEqual([outcome.ok, outcome.closed, outcome.open, outcome.cancelled], [true, ['BTC'], [], 1]);
});

test('panic: a running TWAP whose id is not known is said, never skipped silently', async () => {
  const twaps = [{ state: { coin: 'ETH', side: 'B', sz: '0.1', executedSz: '0', executedNtl: '0', minutes: 30, reduceOnly: false, timestamp: 5 }, status: { status: 'activated' }, time: 5 }];
  const v = venue({ twaps });
  const outcome = await createTradeTools({ io: v.io }).panic();
  assert.deepEqual(v.sent, []);
  assert.deepEqual([outcome.ok, outcome.missing], [false, ['TWAP ETH']]);
});

test('panic: a position that did not close keeps its stop-loss', async () => {
  const orders = [{ coin: 'BTC', side: 'A', limitPx: '90000', sz: '0.002', origSz: '0.002', oid: 2, timestamp: 2, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '95000' }];
  const v = venue({ orders, positions: [positionOf('BTC', 0.002, 100_000)] });
  const t = createTradeTools({ io: v.io });
  const outcome = await t.panic();
  assert.deepEqual(v.sent.map((a) => a.type), ['order', 'order'], 'tried twice; the venue still lists the position: its SL is never cancelled');
  assert.deepEqual([outcome.ok, outcome.open, outcome.closed], [false, ['BTC'], []]);
});

test('reads: positions and orders as plain views', async () => {
  const { tools: t } = tools({ positions: [positionOf('BTC', -0.002, 100_000, 'cross', 10, 109_000)], orders: [{ coin: 'BTC', side: 'B', limitPx: '95000', sz: '0.002', origSz: '0.002', oid: 4, timestamp: 1, orderType: 'Take Profit Market', reduceOnly: true, isTrigger: true, triggerPx: '95000', isPositionTpsl: true }] });
  const [position] = await t.readPositions();
  assert.deepEqual([position.side, position.size, position.marginMode, position.leverage], ['short', 0.002, 'cross', 10]);
  assert.ok(Math.abs(position.liquidationDistance - 0.09) < 1e-9);
  const [order] = await t.readOrders();
  assert.deepEqual([order.type, order.trigger, order.positionTpsl], ['takeProfitMarket', 95_000, true]);
  assert.deepEqual(json([position, order]), [position, order]);
});

/* ------------------------------------------------------------- HIP-3 -- */

/** trade[XYZ] on its own dex (index 1 of `perpDexs`): TSLA in growth mode, GOLD not — as Hyperliquid lists them on 01.11. */
const META_XYZ = [
  {
    universe: [
      { name: 'xyz:TSLA', szDecimals: 3, maxLeverage: 10, growthMode: 'enabled', onlyIsolated: true },
      { name: 'xyz:GOLD', szDecimals: 4, maxLeverage: 20 },
    ],
    collateralToken: 0,
  },
  [
    { markPx: '400', midPx: '400', oraclePx: '400', funding: '0.00001', openInterest: '100', prevDayPx: '390', dayNtlVlm: '1000000' },
    { markPx: '4000', midPx: '4000', oraclePx: '4000', funding: '0.00001', openInterest: '10', prevDayPx: '3990', dayNtlVlm: '1000000' },
  ],
];

/** The made-up venue with a HIP-3 dex: its markets, its own margin and positions and orders, read with `dex`. */
function hip3Venue(state = {}, xyz = {}) {
  const v = venue(state);
  const dex = { account: 50, positions: [], orders: [], ...xyz };
  const reads = [];
  const post = v.io.post;
  v.io.post = async (body) => {
    /* A cancel on the dex takes its order off the dex's own list. */
    if (body.action.type === 'cancel') {
      const gone = new Set(body.action.cancels.map((c) => c.o));
      dex.orders = dex.orders.filter((o) => !gone.has(o.oid));
    }
    return post(body);
  };
  const info = v.io.info;
  v.io.info = async (body) => {
    reads.push(body);
    if (body.type === 'perpDexs') return [null, { name: 'xyz', fullName: 'XYZ', deployer: `0x${'8'.repeat(40)}`, oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [] }];
    if (body.dex === 'xyz') {
      if (body.type === 'metaAndAssetCtxs') return META_XYZ;
      if (body.type === 'clearinghouseState') return { marginSummary: { accountValue: String(dex.account) }, crossMarginSummary: { accountValue: String(dex.account) }, crossMaintenanceMarginUsed: '0', withdrawable: String(dex.account), assetPositions: dex.positions, time: 1_800_000_000_000 };
      if (body.type === 'frontendOpenOrders') return dex.orders;
    }
    if (body.type === 'l2Book' && body.coin.startsWith('xyz:')) return bookOf(body.coin, body.coin === 'xyz:TSLA' ? 400 : 4_000, body.coin === 'xyz:TSLA' ? 0.01 : 0.1);
    return info(body);
  };
  return { ...v, dex, reads };
}

const hip3Tools = (state, xyz, extra = {}) => {
  const v = hip3Venue(state, xyz);
  const t = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }), dexes: () => ['xyz'], ...extra });
  return { ...v, tools: t };
};

test('HIP-3: a market in growth mode trades under its HIP-3 id at 0.5 bps, one outside it at 2 bps — each on its dex’s own margin', async () => {
  const { tools: t, sent, reads } = hip3Tools();
  const markets = await t.reads.markets();
  const tsla = markets.find((m) => m.coin === 'xyz:TSLA');
  const gold = markets.find((m) => m.coin === 'xyz:GOLD');
  assert.deepEqual([tsla.asset, tsla.growth, gold.asset, gold.growth], [110_000, true, 110_001, false]);
  assert.equal(markets.find((m) => m.coin === 'BTC').growth, undefined, 'Hyperliquid’s own perps know no growth mode');

  const placed = await t.placeOrder({ coin: 'xyz:TSLA', side: 'long', type: 'market', size: { coins: 0.05 }, leverage: 3, margin: 'isolated' });
  assert.equal(placed.ok, true, JSON.stringify(placed.problems));
  assert.equal(placed.quote.ryntraTenths, 5);
  assert.ok(Math.abs(placed.quote.ticket.ryntraRate - 0.00005) < 1e-12);
  const [lever, order] = sent;
  assert.deepEqual([lever.type, lever.asset, lever.isCross, lever.leverage], ['updateLeverage', 110_000, false, 3]);
  assert.deepEqual([order.orders[0].a, order.builder], [110_000, { b: BUILDER, f: 5 }]);
  /* The dex's own margin is what the order is weighed against: the account and its orders are read with `dex`. */
  assert.ok(reads.some((r) => r.type === 'clearinghouseState' && r.dex === 'xyz'));

  const goldOrder = await t.placeOrder({ coin: 'xyz:GOLD', side: 'short', type: 'market', size: { coins: 0.003 }, leverage: 2, margin: 'isolated' });
  assert.equal(goldOrder.ok, true, JSON.stringify(goldOrder.problems));
  assert.deepEqual([sent.at(-1).orders[0].a, sent.at(-1).builder], [110_001, { b: BUILDER, f: 20 }]);

  /* Post-only on a market in growth mode: 0, the builder still on it. */
  const alo = await t.placeOrder({ coin: 'xyz:TSLA', side: 'long', type: 'limit', tif: 'Alo', price: 399, size: { coins: 0.05 }, leverage: 3, margin: 'isolated' });
  assert.equal(alo.ok, true, JSON.stringify(alo.problems));
  assert.deepEqual(sent.at(-1).builder, { b: BUILDER, f: 0 });
});

test('HIP-3: the dex’s free margin, not the main account’s, decides — an empty trade[XYZ] balance is «not enough» before anything is signed', async () => {
  const { tools: t, sent } = hip3Tools({ account: 1_000 }, { account: 0 });
  const placed = await t.placeOrder({ coin: 'xyz:TSLA', side: 'long', type: 'market', size: { coins: 0.05 }, leverage: 3, margin: 'isolated' });
  assert.deepEqual([placed.ok, placed.state, placed.problems], [false, 'refused', ['NOT_ENOUGH']]);
  assert.deepEqual(sent, []);
});

test('HIP-3: a close on a market in growth mode carries 0.5 bps; positions and orders of every dex are read; «Panic» closes each dex, one action per rate', async () => {
  const positions = [positionOf('xyz:TSLA', 0.05, 400), positionOf('xyz:GOLD', -0.003, 4_000)];
  const orders = [{ coin: 'xyz:TSLA', side: 'B', limitPx: '380', sz: '0.05', origSz: '0.05', oid: 31, timestamp: 1, orderType: 'Limit', tif: 'Gtc', reduceOnly: false, isTrigger: false }];
  const { tools: t, sent, dex, io, state } = hip3Tools({ positions: [positionOf('BTC', 0.002, 100_000)] }, { positions, orders });

  const views = await t.readPositions();
  assert.deepEqual(views.map((p) => p.coin), ['BTC', 'xyz:TSLA', 'xyz:GOLD']);
  assert.deepEqual((await t.readOrders()).map((o) => [o.coin, o.oid]), [['xyz:TSLA', 31]]);

  const closed = await t.closePosition({ coin: 'xyz:TSLA', share: 0.5 });
  assert.equal(closed.ok, true);
  assert.deepEqual([sent.at(-1).orders[0].a, sent.at(-1).orders[0].r, sent.at(-1).builder], [110_000, true, { b: BUILDER, f: 5 }]);

  /* «Panic»: a close that went leaves the venue without what it closed. */
  sent.length = 0;
  const post = io.post;
  io.post = async (body) => {
    const answer = await post(body);
    if (body.action.type === 'order') {
      const closing = new Set(body.action.orders.map((o) => o.a));
      if (closing.has(0)) state.positions = [];
      dex.positions = dex.positions.filter((p) => !closing.has(p.position.coin === 'xyz:TSLA' ? 110_000 : 110_001));
    }
    return answer;
  };
  const outcome = await t.panic();
  const kinds = sent.map((a) => [a.type, a.builder?.f ?? null, a.type === 'order' ? a.orders.map((o) => o.a) : a.type === 'cancel' ? a.cancels.map((c) => c.a) : null]);
  assert.deepEqual(kinds[0], ['order', 20, [0]], 'Hyperliquid’s own perps first');
  assert.ok(kinds.some(([type, , assets]) => type === 'cancel' && assets.includes(110_000)), 'the HIP-3 order is cancelled');
  assert.ok(kinds.some(([type, f, assets]) => type === 'order' && f === 5 && assets.join() === '110000'), 'TSLA (growth mode) closes at 0.5 bps');
  assert.ok(kinds.some(([type, f, assets]) => type === 'order' && f === 20 && assets.join() === '110001'), 'GOLD closes at 2 bps, in its own action');
  assert.deepEqual([outcome.ok, [...outcome.closed].sort(), outcome.open], [true, ['BTC', 'xyz:GOLD', 'xyz:TSLA'], []]);
});

test('Hyperliquid’s own fee on a HIP-3 market: the deployer’s share on top, a tenth of the whole in growth mode — as its fills on 01.11 say', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} vs ${b}`);
  const tsla = { coin: 'xyz:TSLA', growth: true, feeScale: 1 };
  const gold = { coin: 'xyz:GOLD', growth: false, feeScale: 1 };
  near(hyperliquidRateOn(0.00045, tsla), 0.00009);
  near(hyperliquidRateOn(0.00045 * 0.96, tsla), 0.0000864);
  near(hyperliquidRateOn(0.00015, gold), 0.0003);
  near(hyperliquidRateOn(-0.00001, gold), -0.00001);
  near(hyperliquidRateOn(-0.00001, tsla), -0.000001);
  near(hyperliquidRateOn(0.00045, { coin: 'xyz:X', growth: false, feeScale: 2 }), 0.0018);
  near(hyperliquidRateOn(0.00045, { coin: 'xyz:X', growth: true }), 0.00009);
  assert.equal(hyperliquidRateOn(0.00045, { coin: 'BTC' }), 0.00045);

  /* The ticket on xyz:TSLA (growth mode): Hyperliquid 0.9 bps and RXN 0.5 bps — 1.4 bps a trade, both in its figures. */
  const [market] = parseDexMarkets(META_XYZ, { index: 1, name: 'xyz', fullName: 'XYZ', deployer: null, oracleUpdater: null, feeRecipient: null, oiCaps: {} });
  const quote = quoteOrder({ request: { coin: 'xyz:TSLA', side: 'long', type: 'market', size: { coins: 0.05 }, leverage: 3, margin: 'isolated' }, market, account: null, rates: RATES, book: null });
  near(quote.ticket.hyperliquidRate, 0.00009);
  near(quote.ticket.ryntraRate, 0.00005);
  assert.equal(quote.ryntraTenths, 5);
});

test('panic: a HIP-3 dex holding money that the page never traded is found and closed; a dex that fails to answer is said, the others still go', async () => {
  const { tools: t, sent, dex, io } = hip3Tools({}, { positions: [positionOf('xyz:TSLA', 0.05, 400)] }, { dexes: () => [] });
  const post = io.post;
  io.post = async (body) => {
    const answer = await post(body);
    if (body.action.type === 'order') dex.positions = [];
    return answer;
  };
  const outcome = await t.panic();
  assert.deepEqual(outcome.dexes, ['', 'xyz']);
  const close = sent.find((a) => a.type === 'order');
  assert.deepEqual([close.orders[0].a, close.orders[0].r, close.builder], [110_000, true, { b: BUILDER, f: 5 }]);
  assert.deepEqual([outcome.ok, outcome.closed], [true, ['xyz:TSLA']]);

  /* A dex that does not answer: said in «missing», the panic not ok — and Hyperliquid's own dex still gone through first. */
  const broken = hip3Tools({ positions: [positionOf('BTC', 0.002, 100_000)] }, {}, { dexes: () => ['xyz'] });
  const info = broken.io.info;
  broken.io.info = async (body) => (body.dex === 'xyz' && body.type === 'clearinghouseState' ? Promise.reject(new Error('429')) : info(body));
  const said = await broken.tools.panic();
  assert.equal(said.ok, false);
  assert.ok(said.missing.includes('no answer from xyz'), JSON.stringify(said.missing));
  assert.ok(broken.sent.some((a) => a.type === 'order' && a.orders[0].a === 0), 'BTC closed all the same');
});

test('HIP-3: the Guard of a position on a dex stands under its HIP-3 id — 0.5 bps on a market in growth mode, 2 bps on one outside it', async () => {
  const { tools: t, sent } = hip3Tools({}, { positions: [positionOf('xyz:TSLA', 0.05, 400, 'isolated', 5, 330), positionOf('xyz:GOLD', 0.003, 4000, 'isolated', 5, 3300)] });
  const kept = await t.keepGuards({ coins: ['xyz:TSLA', 'xyz:GOLD'] });
  assert.equal(kept.steps.length, 2);
  assert.ok(kept.steps.every((s) => s.outcome.ok));
  const guards = sent.filter((a) => a.type === 'order' && a.grouping === 'positionTpsl');
  const tsla = guards.find((a) => a.orders[0].a === 110_000);
  const gold = guards.find((a) => a.orders[0].a === 110_001);
  assert.deepEqual(tsla.builder, { b: BUILDER, f: 5 });
  assert.deepEqual(gold.builder, { b: BUILDER, f: 20 });
  for (const a of [tsla, gold]) {
    assert.equal(a.orders[0].r, true);
    assert.equal(a.orders[0].b, false);
    assert.match(a.orders[0].c, /^0x72786e6775617264/);
  }
  assert.equal(tsla.orders[0].t.trigger.triggerPx, '344');
  assert.equal(gold.orders[0].t.trigger.triggerPx, '3440');
});

test('HIP-3: a dex that does not answer holds no other market back — its own are left as they stand, and named', async () => {
  const v = hip3Venue({ positions: [positionOf('ETH', 0.01, 4000, 'isolated', 5, 3300)] }, {});
  const info = v.io.info;
  v.io.info = async (body) => {
    if (body.dex === 'xyz' && (body.type === 'clearinghouseState' || body.type === 'frontendOpenOrders')) throw new Error('timeout');
    return info(body);
  };
  const t = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }), dexes: () => ['xyz'] });
  const kept = await t.keepGuards({ coins: ['ETH', 'xyz:TSLA'] });
  assert.deepEqual(kept.unanswered, ['xyz']);
  assert.equal(kept.steps.length, 1);
  assert.equal(kept.steps[0].step.coin, 'ETH');
  assert.equal(kept.steps[0].outcome.ok, true);
  assert.ok(v.sent.every((a) => a.type !== 'cancel'), 'nothing on the silent dex is cancelled on half a reading');
});

test('an outcome trade (HIP-4): one ordinary order on the side id through the same engine, RXN builder on it; the spot balance and shares decide', async () => {
  const outcomeBook = { coin: '#14731', time: 1, levels: [[{ px: '0.41503', sz: '286.0', n: 4 }], [{ px: '0.41505', sz: '147.0', n: 2 }, { px: '0.42', sz: '500.0', n: 1 }]] };
  const v = venue();
  const info = v.io.info;
  v.io.info = async (body) => {
    if (body.type === 'spotClearinghouseState') return { balances: [{ coin: 'USDC', token: 0, total: '40.0', hold: '0.0', entryNtl: '0.0' }, { coin: '+14731', total: '30.0', hold: '0.0', entryNtl: '12.45' }] };
    if (body.type === 'l2Book' && body.coin === '#14731') return outcomeBook;
    return info(body);
  };
  const t = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: null, maker: null }), outcomes: true });
  const live = { quote: 'USDC', feeScale: 1 };

  // Outcome trades open only where the build says so (RXN_PREDICTIONS=trade): a tools layer made without it refuses them.
  const closed = createTradeTools({ io: v.io, builder: () => null, rates: () => ({ taker: null, maker: null }) });
  assert.deepEqual((await closed.placeOutcome({ outcome: 1473, side: 1, action: 'buy', type: 'market', amount: { usd: 25 } }, live)).problems, ['NOT_ENABLED']);
  assert.equal(v.sent.length, 0);

  // Buy No with $25: whole shares, an IOC on #14731's id, RXN's builder on it at 0 — Hyperliquid pays builders on outcome sales only.
  const bought = await t.placeOutcome({ outcome: 1473, side: 1, action: 'buy', type: 'market', amount: { usd: 25 } }, live);
  assert.equal(bought.ok, true, JSON.stringify(bought));
  const order = v.sent.at(-1);
  assert.equal(order.type, 'order');
  assert.equal(order.grouping, 'na');
  assert.deepEqual(order.builder, { b: BUILDER, f: 0 });
  assert.equal(order.orders.length, 1);
  assert.deepEqual([order.orders[0].a, order.orders[0].b, order.orders[0].r, order.orders[0].t], [100_014_731, true, false, { limit: { tif: 'Ioc' } }]);
  assert.match(order.orders[0].s, /^\d+$/, 'whole shares');
  assert.match(order.orders[0].c, /^0x[0-9a-f]{30}00$/, "the engine's operation id as the order's cloid");

  // More than the spot balance: refused before anything is signed.
  const before = v.sent.length;
  const tooMuch = await t.placeOutcome({ outcome: 1473, side: 1, action: 'buy', type: 'market', amount: { usd: 60 } }, live);
  assert.deepEqual([tooMuch.ok, tooMuch.state, tooMuch.problems], [false, 'refused', ['NOT_ENOUGH']]);
  // Selling more shares than held: refused too; selling what is held goes as a plain sell — outcomes take no reduce-only.
  assert.deepEqual((await t.placeOutcome({ outcome: 1473, side: 1, action: 'sell', type: 'market', amount: { shares: 31 } }, live)).problems, ['NO_SHARES']);
  assert.equal(v.sent.length, before);
  const sold = await t.placeOutcome({ outcome: 1473, side: 1, action: 'sell', type: 'limit', price: 0.41504, amount: { shares: 30 } }, live);
  assert.equal(sold.ok, true, JSON.stringify(sold));
  assert.deepEqual([v.sent.at(-1).orders[0].b, v.sent.at(-1).orders[0].r, v.sent.at(-1).orders[0].p, v.sent.at(-1).orders[0].s], [false, false, '0.41504', '30']);
  assert.deepEqual(v.sent.at(-1).builder, { b: BUILDER, f: 20 }, 'a sale carries RXN’s 2 bps');

  // Without RXN's builder paid, the same order goes without it — never refused for it.
  const free = createTradeTools({ io: v.io, builder: () => null, rates: () => ({ taker: null, maker: null }), outcomes: true });
  assert.equal((await free.placeOutcome({ outcome: 1473, side: 1, action: 'buy', type: 'market', amount: { usd: 25 } }, live)).ok, true);
  assert.equal(v.sent.at(-1).builder, undefined);
});

test("an outcome's resting orders (HIP-4): out of the perps' orders, cancelled by their side's id", async () => {
  const v = venue({ orders: [{ coin: "#14731", oid: 7, side: "B", limitPx: "0.41", sz: "30.0", origSz: "30.0", orderType: "Limit", tif: "Gtc", reduceOnly: false, timestamp: 1 }, { coin: "BTC", oid: 8, side: "B", limitPx: "99000", sz: "0.01", origSz: "0.01", orderType: "Limit", tif: "Gtc", reduceOnly: false, timestamp: 1 }] });
  const t = createTradeTools({ io: v.io, builder: () => null, rates: () => ({ taker: null, maker: null }) });
  assert.deepEqual((await t.readOrders()).map((o) => o.coin), ["BTC"], "the perps' orders: no # coin");
  const out = await t.cancelOutcome({ outcome: 1473, side: 1, oid: 7 });
  assert.equal(out.ok, true);
  assert.deepEqual(v.sent.at(-1), { type: "cancel", cancels: [{ a: 100_014_731, o: 7 }] });
});

test("«Panic» takes an outcome's resting orders in one cancel: each by its side's id", async () => {
  const v = venue();
  const t = createTradeTools({ io: v.io, builder: () => null, rates: () => ({ taker: null, maker: null }) });
  assert.equal((await t.cancelOutcomes([])).ok, true, "none to cancel: nothing sent");
  assert.equal(v.sent.length, 0);
  assert.equal((await t.cancelOutcomes([{ outcome: 1473, side: 0, oid: 5 }, { outcome: 6297, side: 1, oid: 6 }])).ok, true);
  assert.deepEqual(v.sent.at(-1), { type: "cancel", cancels: [{ a: 100_014_730, o: 5 }, { a: 100_062_971, o: 6 }] });
});

/* ------------------------------------------------------- algorithms -- */

test('an algorithm’s rate on the wire: an algorithm’s post-only order carries f = 10, the same by hand f = 0, what it takes f = 20', async () => {
  const { tools: t, sent } = tools({});
  const byHand = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 99_000, size: { coins: 0.001 }, leverage: 5, margin: 'isolated' });
  assert.equal(byHand.ok, true, JSON.stringify(byHand));
  assert.deepEqual(sent.at(-1).builder, { b: BUILDER, f: 0 });
  const chase = await t.placeOrder({ coin: 'BTC', side: 'long', type: 'limit', tif: 'Alo', price: 99_000, size: { coins: 0.001 }, leverage: 5, margin: 'isolated', algo: true });
  assert.equal(chase.ok, true, JSON.stringify(chase));
  assert.deepEqual(sent.at(-1).builder, { b: BUILDER, f: 10 });
  assert.equal(chase.quote.ryntraTenths, 10, 'the Fee line counted what is signed');
  await t.algoOrder({ coin: 'BTC', side: 'long', size: '0.001', price: '99001', tif: 'Alo', reduceOnly: false });
  assert.deepEqual([sent.at(-1).builder, sent.at(-1).orders[0].t], [{ b: BUILDER, f: 10 }, { limit: { tif: 'Alo' } }]);
  await t.algoOrder({ coin: 'BTC', side: 'long', size: '0.001', price: '102000', tif: 'Ioc', reduceOnly: false });
  assert.deepEqual(sent.at(-1).builder, { b: BUILDER, f: 20 }, 'a chase’s take pays an order’s rate');
  /* An approved ceiling under RXN's rate: nothing rides, and nothing is refused for the fee. */
  const low = tools({}, { builder: () => ({ address: BUILDER, approvedTenths: 5 }) });
  await low.tools.algoOrder({ coin: 'BTC', side: 'long', size: '0.001', price: '99001', tif: 'Alo', reduceOnly: false });
  assert.equal('builder' in low.sent.at(-1), false);
});

test('a grid’s orders go as one action under its own id — post-only at f = 10, the closing ones reduce-only, every leg the grid’s', async () => {
  const { tools: t, sent } = tools({});
  const op = gridOperation('a1b2c3', () => new Uint8Array([9, 9, 9, 9, 9]));
  const out = await t.placeGridOrders(
    {
      coin: 'BTC',
      orders: [
        { side: 'buy', price: 99_000, size: 0.0002, reduceOnly: false },
        { side: 'buy', price: 98_500, size: 0.0002, reduceOnly: false },
        { side: 'sell', price: 100_500, size: 0.0002, reduceOnly: true },
      ],
    },
    op,
  );
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(sent.length, 1, 'one action: no leverage change, no read signed');
  const action = sent[0];
  assert.equal(action.type, 'order');
  assert.equal(action.grouping, 'na');
  assert.deepEqual(action.builder, { b: BUILDER, f: 10 }, '1 bp on what an algorithm rests');
  assert.deepEqual(action.orders.map((o) => [o.b, o.p, o.s, o.r, o.t.limit.tif]), [[true, '99000', '0.0002', false, 'Alo'], [true, '98500', '0.0002', false, 'Alo'], [false, '100500', '0.0002', true, 'Alo']]);
  assert.deepEqual(action.orders.map((o) => o.c), [0, 1, 2].map((leg) => legCloid(op, leg)));
  assert.ok(action.orders.every((o) => isGridCloid(o.c, 'a1b2c3') && !isGuardCloid(o.c)));
  assert.deepEqual(out.legs.map((l) => l.kind), ['resting', 'resting', 'resting']);
  const none = await t.placeGridOrders({ coin: 'BTC', orders: [] }, gridOperation('a1b2c3'));
  assert.equal(none.state, 'refused');
  assert.equal(sent.length, 1, 'nothing signed for nothing');
});

test('the fills and the funding a grid reads are the account’s since it began, as Hyperliquid writes them', async () => {
  const fills = [
    { coin: 'BTC', px: '99000.0', sz: '0.0002', side: 'B', time: 1_800_000_100_000, startPosition: '0.0', dir: 'Open Long', closedPnl: '0.0', hash: '0xab', oid: 1001, crossed: false, fee: '0.00297', builderFee: '0.00198', tid: 1, feeToken: 'USDC' },
    { coin: 'BTC', px: '99500.0', sz: '0.0002', side: 'A', time: 1_800_000_200_000, startPosition: '0.0002', dir: 'Close Long', closedPnl: '0.1', hash: '0xac', oid: 1002, crossed: false, fee: '0.0029850', builderFee: '0.00199', tid: 2, feeToken: 'USDC' },
  ];
  const funding = [{ time: 1_800_003_600_000, hash: '0x00', delta: { type: 'funding', coin: 'BTC', usdc: '-0.0012', szi: '0.0002', fundingRate: '0.0000125' } }];
  const { tools: t, state } = tools({ fills, funding });
  const read = await t.fillsSince(1_800_000_000_000);
  assert.deepEqual(read.map((f) => [f.orderId, f.price, f.fee + f.builderFee]), [[1001, 99_000, 0.00297], [1002, 99_500, 0.002985]]);
  const rows = await t.fundingSince(1_800_000_000_000);
  assert.deepEqual(rows.map((r) => [r.coin, r.usdc]), [['BTC', -0.0012]]);
  assert.deepEqual(state.asked.map((b) => [b.type, b.startTime]), [['userFillsByTime', 1_800_000_000_000], ['userFunding', 1_800_000_000_000]]);
});

test('a scale goes as one action of post-only rungs at f = 10, the leverage set first; one that would take is refused unsigned', async () => {
  const { tools: t, sent } = tools({});
  const scaled = await t.placeScale({ coin: 'BTC', side: 'long', size: { coins: 0.003 }, from: 99_900, to: 99_500, count: 3, leverage: 5, margin: 'isolated' });
  assert.equal(scaled.ok, true, JSON.stringify(scaled));
  assert.deepEqual(sent.map((a) => a.type), ['updateLeverage', 'order']);
  assert.deepEqual(sent[1].builder, { b: BUILDER, f: 10 });
  assert.deepEqual(sent[1].orders.map((o) => [o.p, o.s, o.t.limit.tif]), [['99900', '0.001', 'Alo'], ['99700', '0.001', 'Alo'], ['99500', '0.001', 'Alo']]);
  const crossing = tools({});
  const refused = await crossing.tools.placeScale({ coin: 'BTC', side: 'long', size: { coins: 0.003 }, from: 100_100, to: 99_500, count: 3, leverage: 5, margin: 'isolated' });
  assert.deepEqual([refused.state, refused.problems, crossing.sent.length], ['refused', ['CROSSES'], 0]);
});

test('the trailing stop: the whole position, the other side, reduce-only, no builder; none without a position', async () => {
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.002, 100_000)] });
  const trail = await t.placeTrailing({ coin: 'BTC', percent: 1.5 });
  assert.equal(trail.ok, true, JSON.stringify(trail));
  assert.deepEqual(sent.at(-1), { type: 'trailingStop', asset: 0, isBuy: false, sz: '0.002', reduceOnly: true, retracement: { pct: '1.5%' }, activationPx: null });
  assert.deepEqual((await t.placeTrailing({ coin: 'BTC', percent: 1, activation: 99_000 })).problems, ['ACTIVATION_SIDE'], 'a long’s trail starts above the price');
  assert.deepEqual((await tools({}).tools.placeTrailing({ coin: 'BTC', percent: 1 })).problems, ['NO_POSITION']);
});

test('a TP ladder: parts under the exits’ id at 2 bps, in one action; then the position’s own TP comes off — the rule', async () => {
  const orders = [{ coin: 'BTC', side: 'A', limitPx: '99000', sz: '0', origSz: '0', oid: 80, timestamp: 1, orderType: 'Take Profit Market', reduceOnly: true, isTrigger: true, triggerPx: '105000', isPositionTpsl: true }];
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.003, 100_000, 'isolated', 5, 81_000)], orders });
  const ladder = await t.setExitLadder({ coin: 'BTC', kind: 'tp', rungs: [{ price: 102_000, share: 1 / 3 }, { price: 104_000, share: 2 / 3 }] });
  assert.equal(ladder.ok, true, JSON.stringify(ladder));
  assert.deepEqual(sent.map((a) => a.type), ['order', 'cancel']);
  assert.equal(sent[0].grouping, 'na');
  assert.deepEqual(sent[0].builder, { b: BUILDER, f: 20 });
  assert.deepEqual(sent[0].orders.map((o) => [o.s, o.r, o.t.trigger.tpsl, o.t.trigger.triggerPx]), [['0.001', true, 'tp', '102000'], ['0.002', true, 'tp', '104000']]);
  assert.ok(sent[0].orders.every((o) => isExitCloid(o.c)), 'the rungs are the position’s own exits: a later TP/SL replaces them');
  assert.deepEqual(sent[1].cancels, [{ a: 0, o: 80 }]);
  assert.deepEqual((await t.setExitLadder({ coin: 'BTC', kind: 'sl', rungs: [{ price: 80_000, share: 1 }] })).problems, ['SL_PAST_LIQUIDATION']);
});

test('breakeven: the stop past both fees on the profitable side; refused while the price is not past it', async () => {
  const win = tools({ positions: [positionOf('BTC', 0.002, 99_000, 'isolated', 5, 81_000)] });
  const moved = await win.tools.breakeven({ coin: 'BTC' });
  assert.equal(moved.ok, true, JSON.stringify(moved));
  const sl = Number(win.sent.at(-1).orders[0].t.trigger.triggerPx);
  assert.ok(sl > 99_000 * (1 + 2 * 0.00065) - 1 && sl < 100_000, String(sl));
  const lose = tools({ positions: [positionOf('BTC', 0.002, 100_050, 'isolated', 5, 81_000)] });
  assert.deepEqual([(await lose.tools.breakeven({ coin: 'BTC' })).problems, lose.sent.length], [['NOT_IN_PROFIT'], 0]);
});

test('cancel a market’s orders: with keepExits the position’s TP and SL stay; the Guard always stays; the request budget is read', async () => {
  const orders = [
    { coin: 'BTC', side: 'B', limitPx: '99000', sz: '0.001', origSz: '0.001', oid: 90, timestamp: 1, orderType: 'Limit', reduceOnly: false, isTrigger: false, tif: 'Alo' },
    { coin: 'BTC', side: 'A', limitPx: '90000', sz: '0.002', origSz: '0.002', oid: 91, timestamp: 2, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '95000', isPositionTpsl: false },
    { coin: 'BTC', side: 'A', limitPx: '80000', sz: '0.002', origSz: '0.002', oid: 92, timestamp: 3, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '85000', isPositionTpsl: false, cloid: '0x72786e6775617264874a2f602b676b00' },
  ];
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.002, 100_000)], orders });
  await t.cancelMarketOrders({ coin: 'BTC', keepExits: true });
  assert.deepEqual(sent.at(-1).cancels, [{ a: 0, o: 90 }]);
  await t.cancelMarketOrders({ coin: 'BTC', keepExits: false });
  assert.deepEqual(sent.at(-1).cancels, [{ a: 0, o: 91 }], 'the Guard (92) is turned off by its own switch, never here');
  assert.deepEqual(await t.rateLimit(), { cap: 11585, used: 645, surplus: 0, volume: 1585.43 });
});

test('cancel a market’s orders, only those named: one placed since the question stays, the Guard stays, nothing named — nothing sent', async () => {
  const orders = [
    { coin: 'BTC', side: 'B', limitPx: '99000', sz: '0.001', origSz: '0.001', oid: 90, timestamp: 1, orderType: 'Limit', reduceOnly: false, isTrigger: false, tif: 'Alo' },
    { coin: 'BTC', side: 'B', limitPx: '98000', sz: '0.001', origSz: '0.001', oid: 93, timestamp: 4, orderType: 'Limit', reduceOnly: false, isTrigger: false, tif: 'Gtc' },
    { coin: 'BTC', side: 'A', limitPx: '80000', sz: '0.002', origSz: '0.002', oid: 92, timestamp: 3, orderType: 'Stop Market', reduceOnly: true, isTrigger: true, triggerPx: '85000', isPositionTpsl: false, cloid: '0x72786e6775617264874a2f602b676b00' },
  ];
  const { tools: t, sent } = tools({ orders });
  /* The question listed 90 (and a Guard someone named): 93 came after it. */
  const outcome = await t.cancelMarketOrders({ coin: 'BTC', keepExits: false, only: [90, 92] });
  assert.equal(outcome.ok, true, JSON.stringify(outcome));
  assert.deepEqual(sent.at(-1).cancels, [{ a: 0, o: 90 }], 'one action, the listed order alone — never the one placed since, never the Guard');
  const before = sent.length;
  assert.equal((await t.cancelMarketOrders({ coin: 'BTC', keepExits: false, only: [77] })).ok, true);
  assert.equal(sent.length, before, 'nothing named rests: nothing is sent');
});

test('flip: twice the position as Hyperliquid has it now, at its own terms; nothing without one', async () => {
  const { tools: t, sent } = tools({ positions: [positionOf('BTC', 0.002, 100_000, 'isolated', 5)] });
  const flipped = await t.flipPosition({ coin: 'BTC' });
  assert.equal(flipped.ok, true, JSON.stringify(flipped));
  assert.deepEqual(sent.map((a) => a.type), ['order'], 'the position keeps its leverage: none set');
  assert.deepEqual([sent[0].orders[0].b, sent[0].orders[0].s, sent[0].orders[0].r], [false, '0.004', false]);
  assert.equal(flipped.quote.leverage, 5);
  const gone = tools({});
  assert.deepEqual([(await gone.tools.flipPosition({ coin: 'BTC' })).problems, gone.sent.length], [['NO_POSITION'], 0], 'a position already closed on Hyperliquid opens nothing');
});

test("a share of the balance in coins is the engine's share, room kept for the market's own fee", () => {
  const rates = { taker: 0.00045, maker: 0.00015, builderRides: true };
  /* Half of $1,000 at 5× on ETH at 2,000: $500 of money, a $2,500 position — 1.25 ETH. */
  assert.equal(coinsOfShare(0.5, 1_000, rates, { coin: "ETH", szDecimals: 4, maxLeverage: 25 }, 5, 2_000), 1.25);
  /* All of it on a HIP-3 market out of growth mode: the money and its 14 bps of room fit what is free. */
  const all = coinsOfShare(1, 1_000, rates, { coin: "xyz:TSLA", szDecimals: 3, maxLeverage: 10, growth: false, feeScale: 1 }, 5, 400);
  assert.ok(all * 400 / 5 + all * 400 * 0.0014 <= 1_000 + 1e-9, String(all));
  assert.equal(coinsOfShare(1, 0, rates, { coin: "ETH", szDecimals: 4, maxLeverage: 25 }, 5, 2_000), null);
});
