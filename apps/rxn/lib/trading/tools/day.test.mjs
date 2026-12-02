/**
 * The account's day limit through the trade tools against a made-up Hyperliquid: the acceptance
 * — once the day's limit is reached, no order that opens goes from any input the tools serve (the ticket, a flip, a
 * chase's step, a scale, a TWAP, the grid, an outcome bought, more leverage — and an agent through MCP, which sends
 * through these same tools), and nothing is signed for it; a close, a cancel, a reduce-only order and «Panic» go. And how
 * the day is read: only with a limit that counts, kept a while, read again after a fill, never taken for zero.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createTradeTools } from './tools.ts';
import { DAY_FIND_MS, DAY_FUNDING_LAG_MS, DAY_KEEP_MS, DAY_MOVED_MS, DAY_RETRY_MS, DAY_SEEN_MS, DAY_SWEEP_MS, DAY_WHOLE_MS } from './day.ts';
import { gridOperation } from '../algo/grid.ts';

const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
/* 15 Jan 2027, 08:00 UTC; the device's day is UTC's (`dayOffset` 0): it began at 00:00. */
const START = 1_800_000_000_000;
const MIDNIGHT = START - 8 * 3_600_000;

/* Hyperliquid's list of dexes and XYZ's markets, as the engine's fixtures keep them. */
const PERP_DEXS = JSON.parse(readFileSync(new URL('../../../engine/fixtures/perp-dexs.json', import.meta.url), 'utf8'));
const XYZ_META = JSON.parse(readFileSync(new URL('../../../engine/fixtures/meta-xyz.json', import.meta.url), 'utf8'));
const META = [
  { universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] },
  [{ markPx: '100000', midPx: '100000', oraclePx: '100010', funding: '0.0000125', openInterest: '100', prevDayPx: '99000', dayNtlVlm: '1000000000' }],
];

const bookOf = (coin, mid, step, size = 5) => {
  const level = (px) => ({ px: String(px), sz: String(size), n: 3 });
  return { coin, time: 1, levels: [Array.from({ length: 20 }, (_, i) => level(mid - step * (i + 1))), Array.from({ length: 20 }, (_, i) => level(mid + step * (i + 1)))] };
};
const positionOf = (coin, szi, entry) => ({ position: { coin, szi: String(szi), entryPx: String(entry), positionValue: String(Math.abs(szi) * entry), unrealizedPnl: '0', liquidationPx: null, marginUsed: String((Math.abs(szi) * entry) / 5), leverage: { type: 'isolated', value: 5 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } });
/* A fill as Hyperliquid writes it: `closedPnl` its result, $0.05 of fees in USDC with RXN's $0.02 inside. */
const fillOf = (oid, time, closedPnl, { px = 100_000, sz = 0.001, coin = 'BTC', feeToken = 'USDC' } = {}) => ({ coin, px: String(px), sz: String(sz), side: 'A', time, dir: 'Close Long', fee: '0.05', builderFee: '0.02', feeToken, closedPnl: String(closedPnl), startPosition: '0.001', hash: `0x${oid}`, oid, tid: oid * 10 });
const outcomeBook = { coin: '#14731', time: 1, levels: [[{ px: '0.41503', sz: '286.0', n: 4 }], [{ px: '0.41505', sz: '147.0', n: 2 }, { px: '0.42', sz: '500.0', n: 1 }]] };

function venue(state = {}) {
  const s = { positions: [], orders: [], account: 1_000, fills: [], funding: [], asked: [], ...state };
  const sent = [];
  let oid = 1_000;
  let clock = START;
  let nonce = 0;
  const answer = (statuses) => ({ status: 'ok', response: { type: 'order', data: { statuses } } });
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      return { nonce: ++nonce, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      sent.push(body.action);
      const a = body.action;
      switch (a.type) {
        case 'order':
          return answer(a.orders.map((o) => ('trigger' in o.t ? 'waitingForTrigger' : o.t.limit.tif === 'Ioc' ? { filled: { oid: ++oid, totalSz: o.s, avgPx: '100000', cloid: o.c } } : { resting: { oid: ++oid, cloid: o.c } })));
        case 'cancel': {
          const gone = new Set(a.cancels.map((c) => c.o));
          s.orders = s.orders.filter((o) => !gone.has(o.oid));
          return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
        }
        case 'updateLeverage':
          return { status: 'ok', response: { type: 'default' } };
        case 'twapOrder':
          return { status: 'ok', response: { type: 'twapOrder', data: { status: { running: { twapId: 77 } } } } };
        default:
          return { status: 'err', response: `unknown ${a.type}` };
      }
    },
    async info(body) {
      switch (body.type) {
        case 'metaAndAssetCtxs':
          return body.dex ? (body.dex === 'xyz' ? XYZ_META : null) : META;
        case 'perpDexs':
          return PERP_DEXS;
        case 'clearinghouseState':
          (s.held ??= []).push(body.dex ?? '');
          /* A dex that does not answer: null at once, or never (a read left hanging). */
          if (s.silent?.includes(body.dex)) return null;
          if (s.hanging?.includes(body.dex)) return new Promise(() => {});
          return { marginSummary: { accountValue: String(s.account) }, crossMarginSummary: { accountValue: String(s.account) }, crossMaintenanceMarginUsed: '0', withdrawable: String(s.account), assetPositions: body.dex ? (s.dexPositions?.[body.dex] ?? []) : s.positions, time: clock };
        case 'frontendOpenOrders':
          return s.orders;
        case 'l2Book':
          return body.coin === '#14731' ? outcomeBook : bookOf(body.coin, 100_000, 1);
        case 'twapHistory':
          return [];
        case 'orderStatus':
          return { status: 'unknownOid' };
        case 'userAbstraction':
          return 'default';
        case 'spotClearinghouseState':
          return { balances: [{ coin: 'USDC', token: 0, total: '400.0', hold: '0.0', entryNtl: '0.0' }, { coin: '+14731', total: '30.0', hold: '0.0', entryNtl: '12.45' }] };
        case 'userFillsByTime':
          s.asked.push(body);
          /* Something that happens while the read is on its way (the clock passing midnight). */
          if (s.during) [s.during, s.during = null][0]();
          /* As Hyperliquid pages them: from the time asked, oldest first, 2 000 at most. */
          return s.unread ? null : s.fills.filter((f) => f.time >= body.startTime && (body.endTime === undefined || f.time <= body.endTime)).sort((a, b) => a.time - b.time).slice(0, 2_000);
        case 'userFunding':
          s.asked.push(body);
          return s.unread ? null : s.funding;
        default:
          return null;
      }
    },
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent, state: s, tick: (ms) => (clock += ms) };
}

const toolsWith = (state, limit, extra = {}) => {
  const v = venue(state);
  const t = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: 0.00045, maker: 0.00015 }), outcomes: true, dayLimit: () => limit, dayOffset: () => 0, ...extra });
  return { ...v, tools: t };
};

const LOST = { fills: [fillOf(1, MIDNIGHT - 60_000, -900), fillOf(2, MIDNIGHT + 60_000, -80), fillOf(3, MIDNIGHT + 120_000, -25)], funding: [{ time: MIDNIGHT + 3_600_000, coin: 'BTC', usdc: '-1.0', szi: '0.001', fundingRate: '0.0001', type: 'funding' }].map((d) => ({ time: d.time, hash: '0x', delta: { type: 'funding', coin: d.coin, usdc: d.usdc, szi: d.szi, fundingRate: d.fundingRate } })) };
const LIMIT = { lossUsd: 100, volumeUsd: null, leverage: 10 };
const ORDER = { coin: 'BTC', side: 'long', type: 'market', size: { margin: 100 }, leverage: 3, margin: 'isolated' };

test('acceptance: after the day’s loss limit nothing that opens goes from any input — refused before any signature', async () => {
  const { tools: t, sent } = toolsWith({ ...LOST, positions: [positionOf('BTC', 0.002, 100_000)] }, LIMIT);
  const refusedFor = async (name, outcome) => {
    assert.equal(outcome.ok, false, name);
    assert.equal(outcome.state, 'refused', name);
    assert.deepEqual(outcome.problems, ['DAY_LOSS'], name);
  };
  await refusedFor('the ticket at the market', await t.placeOrder(ORDER));
  await refusedFor('a limit', await t.placeOrder({ ...ORDER, type: 'limit', price: 99_000, tif: 'Gtc' }));
  await refusedFor('a post-only of the smart order', await t.placeOrder({ ...ORDER, type: 'limit', price: 99_000, tif: 'Alo' }));
  await refusedFor('an entry stop', await t.placeOrder({ ...ORDER, type: 'stop', trigger: 101_000 }));
  await refusedFor('a flip', await t.flipPosition({ coin: 'BTC' }));
  await refusedFor('a chase’s step', await t.algoOrder({ coin: 'BTC', side: 'long', size: '0.001', price: '99001', tif: 'Alo', reduceOnly: false }));
  await refusedFor('a chase taking the rest', await t.algoOrder({ coin: 'BTC', side: 'long', size: '0.001', price: '100100', tif: 'Ioc', reduceOnly: false }));
  await refusedFor('a scale', await t.placeScale({ coin: 'BTC', side: 'long', size: { coins: 0.003 }, from: 99_900, to: 99_500, count: 3, leverage: 5, margin: 'isolated' }));
  await refusedFor('a TWAP', await t.placeTwap({ coin: 'BTC', side: 'long', size: { usd: 500 }, minutes: 30, leverage: 3, margin: 'isolated' }));
  await refusedFor('the grid’s orders that open', await t.placeGridOrders({ coin: 'BTC', orders: [{ side: 'buy', price: 99_000, size: 0.0002, reduceOnly: false }, { side: 'sell', price: 100_500, size: 0.0002, reduceOnly: true }] }, gridOperation('a1b2c3')));
  await refusedFor('an outcome bought', await t.placeOutcome({ outcome: 1473, side: 1, action: 'buy', type: 'market', amount: { usd: 25 } }, { quote: 'USDC', feeScale: 1 }));
  assert.equal(sent.length, 0, 'nothing signed: no order, no leverage change');
});

test('acceptance: at the limit a close, a part close, a reduce-only order, a cancel, the grid’s closing orders and «Panic» go', async () => {
  const { tools: t, sent, state } = toolsWith({ ...LOST, positions: [positionOf('BTC', 0.004, 100_000)], orders: [{ coin: 'BTC', oid: 7, side: 'B', limitPx: '99000', sz: '0.001', origSz: '0.001', orderType: 'Limit', tif: 'Gtc', reduceOnly: false, timestamp: 1 }] }, LIMIT);
  assert.equal((await t.closePosition({ coin: 'BTC', share: 0.5 })).ok, true, 'a part close');
  assert.equal((await t.placeOrder({ ...ORDER, side: 'short', size: { coins: 0.001 }, reduceOnly: true })).ok, true, 'a reduce-only order');
  assert.equal((await t.algoOrder({ coin: 'BTC', side: 'short', size: '0.001', price: '100100', tif: 'Alo', reduceOnly: true })).ok, true, 'a chase that reduces');
  assert.equal((await t.placeGridOrders({ coin: 'BTC', orders: [{ side: 'sell', price: 100_500, size: 0.0002, reduceOnly: true }] }, gridOperation('a1b2c3'))).ok, true, 'the grid’s closing orders alone');
  assert.equal((await t.cancelOrder({ coin: 'BTC', oid: 7 })).ok, true, 'a cancel');
  assert.equal((await t.placeOutcome({ outcome: 1473, side: 1, action: 'sell', type: 'limit', price: 0.41504, amount: { shares: 30 } }, { quote: 'USDC', feeScale: 1 })).ok, true, 'shares sold');
  const panic = await t.panic();
  /* The made-up venue keeps its positions: what counts here is that the panic's closes went, signed and confirmed. */
  assert.ok(panic.steps.some((step) => step.step === 'close' && step.outcome.ok), JSON.stringify(panic));
  assert.ok(sent.length >= 6);
  assert.ok(state.asked.length <= 2, 'a way out reads nothing of the day');
});

test('the leverage ceiling: an order above it is refused, at it the order goes; setting leverage above it is refused, lower always goes', async () => {
  const { tools: t, sent } = toolsWith({}, { lossUsd: null, volumeUsd: null, leverage: 5 });
  assert.deepEqual((await t.placeOrder({ ...ORDER, leverage: 8 })).problems, ['DAY_LEVERAGE']);
  assert.equal(sent.length, 0);
  assert.equal((await t.placeOrder({ ...ORDER, leverage: 5 })).ok, true);
  assert.deepEqual((await t.setLeverage({ coin: 'BTC', leverage: 10, margin: 'isolated' })).problems, ['DAY_LEVERAGE']);
  assert.equal((await t.setLeverage({ coin: 'BTC', leverage: 2, margin: 'isolated' })).ok, true);
});

test('the volume limit: an order that would pass it is refused, a smaller one goes', async () => {
  const { tools: t } = toolsWith({ fills: [fillOf(1, MIDNIGHT + 1, 0, { sz: 0.009 })] }, { lossUsd: null, volumeUsd: 1_000, leverage: null });
  assert.deepEqual((await t.placeOrder({ ...ORDER, size: { coins: 0.002 } })).problems, ['DAY_VOLUME_ORDER'], '$900 traded, $200 more is past $1 000');
  assert.equal((await t.placeOrder({ ...ORDER, size: { coins: 0.0005 } })).ok, true);
});

test('the day is read only for a limit that counts; kept a while, read again after a fill of RXN’s own and when its time is up', async () => {
  const none = toolsWith({}, null);
  assert.equal((await none.tools.placeOrder(ORDER)).ok, true);
  assert.equal(none.state.asked.length, 0, 'no limit: no read');
  const lever = toolsWith({}, { lossUsd: null, volumeUsd: null, leverage: 10 });
  assert.equal((await lever.tools.placeOrder(ORDER)).ok, true);
  assert.equal(lever.state.asked.length, 0, 'leverage alone: no read');

  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 1, -10)] }, LIMIT);
  const view = await v.tools.dayLimit();
  assert.equal(view.standing.read, true);
  assert.equal(view.tally.since, MIDNIGHT);
  assert.ok(Math.abs(view.standing.lossLeft - (100 - 10.05)) < 1e-9);
  assert.deepEqual(v.state.asked.map((b) => [b.type, b.startTime]), [['userFillsByTime', MIDNIGHT], ['userFunding', MIDNIGHT]], 'from local midnight');
  /* The view looked at the dexes' positions already: a resting order fills nothing, the positions stand — the kept day serves. */
  const resting = await v.tools.placeOrder({ ...ORDER, type: 'limit', price: 99_000, tif: 'Gtc' });
  assert.equal(resting.ok, true, JSON.stringify(resting));
  assert.equal(v.state.asked.length, 2);
  assert.equal((await v.tools.placeOrder({ ...ORDER, type: 'limit', price: 98_000, tif: 'Gtc' })).ok, true);
  assert.equal(v.state.asked.length, 2);
  /* A market order filled: the day's fills are read again at the next check — only what is new, from the newest fill read
     (that moment asked again); funding, paid on the hour, keeps its own clock. */
  assert.equal((await v.tools.placeOrder(ORDER)).ok, true);
  await v.tools.dayCheck({ opens: true });
  assert.deepEqual(v.state.asked.slice(2).map((b) => [b.type, b.startTime]), [['userFillsByTime', MIDNIGHT + 1]]);
  v.tick(DAY_KEEP_MS);
  await v.tools.dayCheck({ opens: true });
  assert.deepEqual(v.state.asked.slice(3).map((b) => [b.type, b.startTime]), [['userFillsByTime', MIDNIGHT + 1]], 'its time up: the fills read again from their newest row — funding not before the hour');
});

test('a fill of RXN’s own is read at once, whatever was read a moment before: a loss closed a second after a market order stops the next order that opens', async () => {
  for (const after of [1_000, 2_000, 3_000]) {
    const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], positions: [positionOf('BTC', 0.002, 100_000)] }, LIMIT);
    /* A market order fills; the next check reads its fill at once — a read that holds a move seen elsewhere `DAY_MOVED_MS`. */
    assert.equal((await v.tools.placeOrder(ORDER)).ok, true);
    v.state.fills = [...v.state.fills, { ...fillOf(2, v.io.now(), 0), side: 'B', dir: 'Open Long' }];
    v.state.positions = [positionOf('BTC', 0.005, 100_000)];
    const read = v.state.asked.length;
    assert.equal((await v.tools.dayCheck({ opens: true })).ok, true, '$10.10 lost of $100');
    assert.ok(v.state.asked.length > read, 'the market order’s fill read at once');
    /* A second on, the person closes the position through the ticket: −$200. */
    v.tick(1_000);
    assert.equal((await v.tools.closePosition({ coin: 'BTC' })).ok, true);
    v.state.fills = [...v.state.fills, fillOf(3, v.io.now(), -200)];
    v.state.positions = [];
    /* An order «to win it back» 1–3 s later: refused, as on `main`. */
    v.tick(after);
    const back = await v.tools.placeOrder(ORDER);
    assert.deepEqual(back.problems, ['DAY_LOSS'], `${after / 1_000} s after the close: ${JSON.stringify(back.problems)}`);
    assert.equal(v.sent.filter((a) => a.type === 'order' && a.orders.some((o) => !o.r)).length, 1, 'only the first order that opens went');
  }
});

test('a loss a second after the page read its fills — a chase’s post-only, a TWAP’s slice, a GTC resting in part, a stop or the Guard; on the order’s dex or another; a page’s tick and an algorithm’s step between — stops the market order «to win it back» 1, 2 and 3 s on, as on `main`', async () => {
  const held = (list) => list.map((p) => `${p.position.coin}:${Number(p.position.szi)}`).sort().join('|');
  let runs = 0;
  for (const path of ['chase', 'twap', 'gtc', 'stop']) {
    for (const where of ['here', 'xyz']) {
      for (const between of ['none', 'tick', 'tick+step']) {
        /* The chase, the grid and the TWAP tell the day of their own fills (`dayFilled`); a GTC resting and a stop do not. */
        for (const told of path === 'chase' || path === 'twap' ? [true, false] : [false]) {
          /* On another dex, nothing told and no tick: nothing here can know before the page's next tick — on `main` neither. */
          if (where === 'xyz' && !told && between === 'none') continue;
          for (const after of [1_000, 2_000, 3_000]) {
            const page = { seen: null, read: null };
            const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], positions: [positionOf('BTC', 0.003, 100_000)], dexPositions: { xyz: [positionOf('xyz:TSLA', 5, 400)] } }, LIMIT, { daySeen: () => page.seen, dayFills: () => page.read, dexes: () => ['xyz'] });
            const tick = () => (page.seen = { at: v.io.now(), held: [{ dex: '', key: held(v.state.positions) }, { dex: 'xyz', key: held(v.state.dexPositions.xyz) }] });
            tick();
            /* A market order fills, and the page reads its fills after its trade (`takeFills`): new — the day is told as of the read. */
            assert.equal((await v.tools.placeOrder(ORDER)).ok, true);
            v.state.fills = [...v.state.fills, { ...fillOf(2, v.io.now(), 0), side: 'B', dir: 'Open Long' }];
            v.state.positions = [positionOf('BTC', 0.005, 100_000)];
            v.tick(200);
            page.read = { at: v.io.now(), from: MIDNIGHT + 60_000, rows: v.state.fills.filter((f) => f.time >= MIDNIGHT + 60_000) };
            v.tools.dayForget(page.read.at);
            assert.equal((await v.tools.dayLimit()).standing.reached, null, '$10.10 lost of $100');
            /* A second on: −$200 at a limit of $100. */
            v.tick(800);
            if (where === 'here' && path === 'chase') assert.equal((await v.tools.algoOrder({ coin: 'BTC', side: 'short', size: '0.003', price: '100100', tif: 'Alo', reduceOnly: true })).legs[0].kind, 'resting');
            if (where === 'here' && path === 'twap') assert.equal((await v.tools.placeTwap({ coin: 'BTC', side: 'short', size: { coins: 0.003 }, minutes: 5, reduceOnly: true })).twapId, 77);
            if (where === 'here' && path === 'gtc') assert.equal((await v.tools.placeOrder({ ...ORDER, side: 'short', type: 'limit', price: 100_100, tif: 'Gtc', size: { coins: 0.003 }, reduceOnly: true })).ok, true);
            v.tick(300);
            const lossAt = v.io.now();
            const coin = where === 'here' ? 'BTC' : 'xyz:TSLA';
            v.state.fills = [...v.state.fills, fillOf(3, v.io.now(), -200, { coin, px: where === 'here' ? 100_000 : 400, sz: where === 'here' ? 0.002 : 2 })];
            if (where === 'here') v.state.positions = [positionOf('BTC', 0.003, 100_000)];
            else v.state.dexPositions = { xyz: [positionOf('xyz:TSLA', 3, 400)] };
            /* The chase's look at its order, the page's read of its TWAPs: a part filled — told. */
            if (told) v.tools.dayFilled();
            if (between !== 'none') {
              v.tick(100);
              tick();
            }
            /* An algorithm's step on the other market, between: its look at the page's dexes, at its pace. */
            if (between === 'tick+step') await v.tools.dayCheck({ opens: true, valueUsd: 10 }, where === 'here' ? 'xyz' : '', true);
            v.tick(lossAt + after - v.io.now());
            const back = await v.tools.placeOrder(ORDER);
            assert.deepEqual(back.problems, ['DAY_LOSS'], `${path} ${where}, ${between}${told ? ', told' : ''}: the order ${after / 1_000} s on — ${JSON.stringify(back.problems)}`);
            runs += 1;
          }
        }
      }
    }
  }
  /* A chase and a TWAP: 6 ways here, 5 on the other dex; a GTC and a stop: 3 here, 2 on the other dex — each at 1, 2 and 3 s. */
  assert.equal(runs, 3 * (11 + 11 + 5 + 5), 'every way the loss came');
});

test('a fill of RXN’s own that other tools sent (`dayFilled`) and a move seen elsewhere (`dayForget`) are read before the next order a person or an agent sends — whatever was read a moment before; an algorithm’s step reads them at its pace', async () => {
  const limit = { lossUsd: 30, volumeUsd: null, leverage: null };
  for (const tell of ['dayFilled', 'dayForget']) {
    const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, limit);
    await v.tools.dayCheck({ opens: true });
    v.tick(1_000);
    v.tools[tell]();
    assert.equal((await v.tools.dayCheck({ opens: true })).ok, true, `${tell}: read at once, $10 lost of $30`);
    /* A second on, the same again — a loss of $50 this time: an algorithm's step holds it while the fills are fresh… */
    v.tick(1_000);
    v.state.fills = [...v.state.fills, fillOf(2, v.io.now() - 100, -50)];
    v.tools[tell]();
    assert.equal((await v.tools.dayCheck({ opens: true }, undefined, true)).ok, true, `${tell}: an algorithm's step, the fills read a second ago`);
    /* …the order a person or an agent sends reads it first. */
    assert.equal((await v.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS', tell);
  }
  /* An algorithm's step reads what moved once the fills are `DAY_MOVED_MS` old. */
  const paced = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, limit);
  await paced.tools.dayCheck({ opens: true });
  paced.tick(1_000);
  paced.state.fills = [...paced.state.fills, fillOf(2, paced.io.now() - 100, -50)];
  paced.tools.dayFilled();
  for (let s = 1; s < DAY_MOVED_MS / 1_000; s++) {
    assert.equal((await paced.tools.dayCheck({ opens: true }, undefined, true)).ok, true, `${s} s`);
    paced.tick(1_000);
  }
  assert.equal((await paced.tools.dayCheck({ opens: true }, undefined, true)).problem, 'DAY_LOSS', `${DAY_MOVED_MS / 1_000} s on`);
});

test('a grid’s first batch is the person’s «Start grid»: a loss told a second after the day was read stops every order of it that opens, its closing orders go, and it costs one read of the day; a batch of a grid already running reads the loss at its pace, as before', async () => {
  const limit = { lossUsd: 100, volumeUsd: null, leverage: null };
  const opening = [{ side: 'buy', price: 99_000, size: 0.0002, reduceOnly: false }, { side: 'buy', price: 98_000, size: 0.0002, reduceOnly: false }];
  const closing = [{ side: 'sell', price: 100_500, size: 0.0002, reduceOnly: true }];
  const fillsRead = (v) => v.state.asked.filter((body) => body.type === 'userFillsByTime').length;
  /* The day read — $10 lost of $100 — and a second on a loss of `lost` more, told and not read yet. */
  const scene = async (tell, lost) => {
    const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], positions: [positionOf('BTC', 0.004, 100_000)] }, limit);
    assert.equal((await v.tools.dayCheck({ opens: true })).ok, true);
    v.tick(1_000);
    v.state.fills = [...v.state.fills, fillOf(2, v.io.now() - 100, -lost)];
    v.tools[tell]();
    return v;
  };
  for (const tell of ['dayFilled', 'dayForget']) {
    /* The first batch: read first, as the order a person sends that same moment. */
    const first = await scene(tell, 200);
    const refused = await first.tools.placeGridOrders({ coin: 'BTC', orders: [...opening, ...closing], first: true }, gridOperation('a1b2c3'));
    assert.deepEqual([refused.ok, refused.state, refused.problems], [false, 'refused', ['DAY_LOSS']], `${tell}: the first batch`);
    assert.equal(first.sent.length, 0, `${tell}: nothing signed`);
    assert.equal((await first.tools.placeGridOrders({ coin: 'BTC', orders: closing, first: true }, gridOperation('a1b2c3'))).ok, true, `${tell}: its closing orders alone go`);
    assert.equal((await first.tools.placeOrder(ORDER)).problems[0], 'DAY_LOSS', `${tell}: as the person’s order`);

    /* A batch of a grid already running, the same moment: the day read a second ago stands for it — as before… */
    const running = await scene(tell, 200);
    assert.equal((await running.tools.placeGridOrders({ coin: 'BTC', orders: opening }, gridOperation('a1b2c3'))).ok, true, `${tell}: a running grid's batch, the fills read a second ago`);
    /* …and once that read is `DAY_MOVED_MS` old, the loss is read and the batch refused. */
    running.tick(DAY_MOVED_MS - 1_000);
    assert.deepEqual((await running.tools.placeGridOrders({ coin: 'BTC', orders: opening }, gridOperation('a1b2c4'))).problems, ['DAY_LOSS'], `${tell}: ${DAY_MOVED_MS / 1_000} s on`);

    /* The weight: the step's ask and the tools' own, as `grid-store.ts` sends a first batch — one read of the fills. */
    const light = await scene(tell, 5);
    const before = fillsRead(light);
    assert.equal((await light.tools.dayCheck({ opens: true, valueUsd: 40 }, undefined, false)).ok, true, `${tell}: $15 lost of $100`);
    assert.equal((await light.tools.placeGridOrders({ coin: 'BTC', orders: opening, first: true }, gridOperation('a1b2c3'))).ok, true);
    assert.equal(fillsRead(light) - before, 1, `${tell}: one read for the first batch`);
    /* Every batch after it, the day moving each second (a chase filling in parts beside the grid): nothing read inside the pace. */
    for (let s = 1; s < DAY_MOVED_MS / 1_000 - 1; s++) {
      light.tick(1_000);
      light.tools[tell]();
      assert.equal((await light.tools.dayCheck({ opens: true, valueUsd: 20 }, undefined, true)).ok, true);
    }
    assert.equal(fillsRead(light) - before, 1, `${tell}: the batches after it read at the step’s pace`);
  }
});

test('funding, paid on the hour, is read whole from midnight once after each hour — not every fifteen seconds', async () => {
  /* START is 08:00:00: the first read takes funding with the fills; the hour's own payment is read at 08:01. */
  const paid = (time, usdc) => ({ time, hash: '0x', delta: { type: 'funding', coin: 'BTC', usdc: String(usdc), szi: '0.001', fundingRate: '0.0001' } });
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], funding: [paid(MIDNIGHT + 3_600_000, -1)] }, LIMIT);
  const funding = () => v.state.asked.filter((b) => b.type === 'userFunding');
  await v.tools.dayCheck({ opens: true });
  assert.equal(funding().length, 1);
  for (let t = DAY_KEEP_MS; t < DAY_FUNDING_LAG_MS; t += DAY_KEEP_MS) {
    v.tick(DAY_KEEP_MS);
    await v.tools.dayCheck({ opens: true });
  }
  assert.equal(funding().length, 1, 'a minute of checks: the fills read again, funding not');
  v.tick(START + DAY_FUNDING_LAG_MS - v.io.now());
  await v.tools.dayCheck({ opens: true });
  assert.equal(funding().length, 2, 'past the hour by its lag: read once');
  /* Through the hour: every fifteen seconds the fills, never funding — until 09:01; the 09:00 payment counts from then. */
  v.state.funding = [...v.state.funding, paid(START + 3_600_000, -95)];
  while (v.io.now() < START + 3_600_000 + DAY_FUNDING_LAG_MS - DAY_KEEP_MS) {
    v.tick(DAY_KEEP_MS);
    assert.equal((await v.tools.dayCheck({ opens: true })).ok, true);
  }
  assert.equal(funding().length, 2, 'an hour of checks: funding read once');
  v.tick(START + 3_600_000 + DAY_FUNDING_LAG_MS - v.io.now());
  assert.equal((await v.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS', 'the 09:00 payment read at 09:01');
  assert.equal(funding().length, 3);
  assert.ok(funding().every((b) => b.startTime === MIDNIGHT), 'whole from midnight each time');
});

test('once in five minutes the fills are read whole from midnight again: a row Hyperliquid wrote older than one already read is counted all the same', async () => {
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, LIMIT);
  await v.tools.dayCheck({ opens: true });
  /* A row written late, older than the newest read: a read from the newest row does not see it. */
  v.tick(1_000);
  v.state.fills = [...v.state.fills, fillOf(2, MIDNIGHT + 30_000, -95)];
  v.tools.dayForget();
  assert.equal((await v.tools.dayCheck({ opens: true })).ok, true, 'from the newest row: not seen yet');
  v.tick(DAY_WHOLE_MS - 1_000);
  assert.equal((await v.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS', 'read whole: counted, once');
  const fills = v.state.asked.filter((b) => b.type === 'userFillsByTime');
  assert.equal(fills.at(-1).startTime, MIDNIGHT);
  assert.equal(fills.filter((b) => b.startTime === MIDNIGHT).length, 2, 'whole at the first read and five minutes on');
  assert.ok(Math.abs((await v.tools.dayLimit()).tally.result - (-105 - 0.1)) < 1e-9, 'each fill once');
});

test('the whole read keeps out of the minute of the page’s list of markets (`quiet`), and goes past twice its time whatever; the page’s reads taken on from its newest never stand for it', async () => {
  /* The page reads its markets — every dex at once — at 0, 5 and 10 minutes: within a minute of it, never quiet. */
  const quiet = (at) => Math.abs(((at - START) % (5 * 60_000)) - 0) >= 60_000 && 5 * 60_000 - ((at - START) % (5 * 60_000)) >= 60_000;
  const page = { read: null };
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, LIMIT, { dayQuiet: quiet, dayFills: () => page.read });
  await v.tools.dayCheck({ opens: true });
  const wholes = () => v.state.asked.filter((b) => b.type === 'userFillsByTime' && b.startTime === MIDNIGHT).map((b) => (v.io.now() - START) / 1_000);
  /* A row written late, older than the newest read. The page reads on from its newest every 10 s and the day takes it. */
  v.tick(1_000);
  v.state.fills = [...v.state.fills, fillOf(2, MIDNIGHT + 30_000, -95)];
  const seen = [];
  for (let s = 2; s <= 11 * 60; s += 10) {
    v.tick(START + s * 1_000 - v.io.now());
    const newest = MIDNIGHT + 60_000;
    page.read = { at: v.io.now(), from: newest, rows: v.state.fills.filter((f) => f.time >= newest) };
    const before = wholes().length;
    const problem = (await v.tools.dayCheck({ opens: true })).problem;
    if (wholes().length > before) seen.push({ s, problem });
  }
  /* Five minutes on, the page's list of markets at 300 s: the whole read waits a minute past it, and counts the late row. */
  assert.deepEqual(seen.map((w) => w.s), [362], 'whole at 6:02 — not at 5:00, the markets’ minute');
  assert.equal(seen[0].problem, 'DAY_LOSS');
  /* Never quiet: the whole read goes all the same at twice its time. */
  const loud = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, LIMIT, { dayQuiet: () => false });
  await loud.tools.dayCheck({ opens: true });
  loud.tick(2 * DAY_WHOLE_MS - 1_000);
  await loud.tools.dayCheck({ opens: true });
  loud.tick(1_000);
  await loud.tools.dayCheck({ opens: true });
  assert.equal(loud.state.asked.filter((b) => b.type === 'userFillsByTime' && b.startTime === MIDNIGHT).length, 2, 'at the first read and ten minutes on');
});

test('not read is not zero: a day Hyperliquid does not answer refuses what opens, and a check a moment later asks again — never every check', async () => {
  const v = toolsWith({ unread: true }, LIMIT);
  assert.deepEqual((await v.tools.placeOrder(ORDER)).problems, ['DAY_UNREAD']);
  assert.equal(v.sent.length, 0);
  const asked = v.state.asked.length;
  assert.equal((await v.tools.dayLimit()).standing.read, false);
  v.state.unread = false;
  assert.deepEqual((await v.tools.placeOrder(ORDER)).problems, ['DAY_UNREAD'], 'within its wait: not read, not asked');
  assert.equal(v.state.asked.length, asked, 'a failed read is not asked again at once');
  v.tick(DAY_RETRY_MS);
  assert.equal((await v.tools.placeOrder(ORDER)).ok, true, 'a failed read is not kept: past its wait the day is read');
});

test('a long day is read page by page; past the pages read it is not read whole — not read', async () => {
  /* 2 000 fills in one millisecond: every page is full and starts where it started — the read never gets past them. */
  const many = Array.from({ length: 2_000 }, (_, i) => fillOf(10 + i, MIDNIGHT + 1_000, 0, { sz: 0.0001 }));
  const v = toolsWith({ fills: many }, { lossUsd: null, volumeUsd: 100_000, leverage: null });
  assert.deepEqual((await v.tools.placeOrder(ORDER)).problems, ['DAY_UNREAD'], 'every page full: the day never ends');
  assert.equal(v.state.asked.filter((b) => b.type === 'userFillsByTime').length, 10);
});

const pilotText = () => readFileSync(new URL('../../pilot/store.ts', import.meta.url), 'utf8');

test('every input that sends an order of its own asks the same check: the trade tools, the grid before its batch, the autopilot before an entry', async () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const tools = read('./tools.ts');
  for (const name of ['placeOrder', 'placeOutcome', 'placeScale', 'algoOrder', 'placeGridOrders', 'placeTwap', 'setLeverage']) {
    const body = tools.slice(tools.indexOf(`async ${name}(`), tools.indexOf('\n    },\n', tools.indexOf(`async ${name}(`)));
    assert.match(body, /day\.(problems|gated|leverage)\(/, `${name} asks the day limit`);
  }
  const grid = read('../algo/grid-store.ts');
  assert.match(grid, /t\.dayCheck\(\{ opens: true/, 'the grid asks before a batch that opens');
  assert.ok(grid.indexOf('problems.some(isDayLimitProblem)') > 0 && grid.indexOf('problems.some(isDayLimitProblem)') < grid.indexOf("return finish(coin, 'REFUSED'"), 'a refusal of the day limit never ends the grid: its closing orders stay');
  assert.match(pilotText(), /dayOf\(owner\)\.observe\('', heldKey\(/, 'the autopilot reads the day again when the positions moved');
  assert.match(pilotText(), /if \(DAY_LIMIT && owner && intent\.legs\.some\(\(leg\) => leg\.kind === 'filled'\)\) dayOf\(owner\)\.filled\(spec\.kind === 'place' \? \[\.\.\.new Set\(spec\.orders\.map\(\(o\) => dexOfCoin\(o\.coin\)\)\)\] : \[\]\);/, 'an order of the autopilot’s own that filled is read before the next that opens, its dexes’ positions no longer standing');
  assert.equal((pilotText().match(/filledOwn\(.*?, spec, intent\);/g) ?? []).length, 3, 'entries and exits, «Stop all» too, and a copy’s sends');
  /* The algorithms tell the day of their own fills, on their market's dex; and pace their asks. */
  assert.match(read('../algo/store.ts'), /if \(order && filledOf\(order\) > before\) t\.dayFilled\(\[dexOfCoin\(c\.plan\.coin\)\]\);/, 'a chase’s part filled is told');
  assert.equal((read('../algo/store.ts').match(/told\(t, c, /g) ?? []).length, 3, 'its status, its first order’s answer, its cancel');
  assert.match(grid, /if \(find\(coin\)\?\.orders\[cloid\]\) t\.dayFilled\(\[dexOfCoin\(coin\)\]\);/, 'a grid’s fill is told');
  assert.match(grid, /t\.dayCheck\(\{ opens: true, valueUsd: [^}]+\}, undefined, !first\)/, 'the grid’s ask is an algorithm’s step — but its first batch, the person’s «Start grid»');
  assert.match(grid, /first = open === true && !dayAsked\.has\(g\.id\) && g\.oids\.length === 0 && Object\.keys\(g\.orders\)\.length === 0;\s*if \(open === true\) dayAsked\.add\(g\.id\);/, 'the first batch: nothing of the grid placed yet, and asked so once');
  assert.match(grid, /t\s*\.placeGridOrders\(\{ coin, orders: place, first \}, operation[,)]/, 'and said to the tools as the first');
  assert.match(tools.slice(tools.indexOf('async placeGridOrders(')), /^.*\n(?:.*\n){0,8}?.*day\.gated\(\{ opens: opening\.length > 0, [^\n]+\}, dexOfCoin\(market\.coin\), request\.first !== true\)/, 'which pace every batch but the first');
  assert.match(read('../store.ts'), /const filled = twaps !== before \? twapsFilled\(before, twaps\) : \[\];\s*if \(filled\.length > 0\) toolsForDay\(\)\?\.dayFilled\(filled\);/, 'a TWAP’s slices filled are told');
  assert.equal(pilotText().match(/filledOwn\(/g)?.length, 3, 'its entries and exits, «Stop all», and a copy’s sends');
  const pilot = pilotText();
  assert.match(pilot, /if \(opens && DAY_LIMIT && owner && what\.kind === 'place'\) \{[\s\S]*?dayOf\(owner\)\.problems\(\{ opens: true/, 'the autopilot asks before an entry');
  assert.ok(pilot.indexOf('dayOf(owner).problems(') < pilot.indexOf('const gate = runGate('), 'before its signer is asked');
});

test('a stop that fills on Hyperliquid itself moves the day at once: the next order that opens reads it again and stops', async () => {
  const limit = { lossUsd: 30, volumeUsd: null, leverage: null };
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], positions: [positionOf('BTC', 0.002, 100_000)] }, limit);
  assert.equal((await v.tools.placeOrder({ ...ORDER, type: 'limit', price: 99_000, tif: 'Gtc' })).ok, true, '$10 lost of $30: it goes');
  const reads = v.state.asked.length;
  /* Three seconds later the position's stop fills on Hyperliquid: −$50, the position gone — nothing of it went through the tools. */
  v.tick(3_000);
  v.state.fills = [...v.state.fills, fillOf(2, START + 2_000, -50)];
  v.state.positions = [];
  const after = await v.tools.placeOrder(ORDER);
  assert.deepEqual(after.problems, ['DAY_LOSS'], 'the positions moved since they were last seen: the day is read again');
  assert.ok(v.state.asked.length > reads);
  assert.equal(v.sent.filter((a) => a.type === 'order').length, 1, 'only the first order went');
});

test('new fills the page saw (dayForget): the next check reads the day again, inside the time a read is kept', async () => {
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, LIMIT);
  assert.equal((await v.tools.dayCheck({ opens: true })).ok, true);
  v.state.fills = [...v.state.fills, fillOf(2, START - 1_000, -95)];
  assert.equal((await v.tools.dayCheck({ opens: true })).ok, true, 'kept: the day is not read again by itself yet');
  v.tools.dayForget();
  assert.equal((await v.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS');
});

test('a HIP-3 dex margined in USDH counts its loss at $1 a token; a fill in a token that is no stablecoin leaves the day unread', async () => {
  const usdh = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -500, { coin: 'flx:SNDK', px: 10, sz: 50, feeToken: 'USDH' })] }, LIMIT);
  assert.deepEqual((await usdh.tools.placeOrder(ORDER)).problems, ['DAY_LOSS'], '$500 lost on Felix, limit $100');
  const other = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -5, { coin: 'abc:XAU', feeToken: 'HYPE' })] }, LIMIT);
  assert.deepEqual((await other.tools.placeOrder(ORDER)).problems, ['DAY_UNREAD'], 'not said in dollars: never counted as nothing');
});

test('a full page of spot fills does not end the read: the next page is asked by the rows Hyperliquid sent', async () => {
  const spot = Array.from({ length: 2_000 }, (_, i) => ({ ...fillOf(100 + i, MIDNIGHT + 1_000 + i, 0), coin: '@107' }));
  const v = toolsWith({ fills: [...spot, fillOf(1, MIDNIGHT + 10_000, -120)] }, LIMIT);
  assert.deepEqual((await v.tools.placeOrder(ORDER)).problems, ['DAY_LOSS'], 'the loss on the second page is counted');
  assert.equal(v.state.asked.filter((b) => b.type === 'userFillsByTime').length, 2);
});

test('lowering a position’s leverage is never stopped; raising it past the ceiling is; a TWAP adding at a position’s leverage asks the ceiling', async () => {
  const at20 = { position: { ...positionOf('BTC', 0.002, 100_000).position, leverage: { type: 'isolated', value: 20 } } };
  const v = toolsWith({ positions: [at20] }, { lossUsd: null, volumeUsd: null, leverage: 5 });
  assert.equal((await v.tools.setLeverage({ coin: 'BTC', leverage: 10, margin: 'isolated' })).ok, true, '20× → 10×: less risk, over the ceiling still');
  assert.deepEqual((await v.tools.setLeverage({ coin: 'BTC', leverage: 25, margin: 'isolated' })).problems, ['DAY_LEVERAGE']);
  assert.deepEqual((await v.tools.placeTwap({ coin: 'BTC', side: 'long', size: { usd: 500 }, minutes: 30 })).problems, ['DAY_LEVERAGE'], 'adds at 20×, the ceiling 5×');
  assert.equal((await v.tools.placeTwap({ coin: 'BTC', side: 'short', size: { usd: 150 }, minutes: 30, reduceOnly: true })).ok, true, 'a TWAP that reduces goes');
});

test('a stop that fills on another dex moves the day for an order here: the dexes where the account holds positions are looked at, traded here or not', async () => {
  const limit = { lossUsd: 30, volumeUsd: null, leverage: null };
  const cases = [
    { name: 'XYZ, traded here', dex: 'xyz', coin: 'xyz:TSLA', px: 400, sz: 1, feeToken: 'USDC', dexes: () => ['xyz'] },
    /* An agent's mandate for BTC alone (MCP `scope().dexes` = []): the position on XYZ was opened by hand. */
    { name: 'XYZ, held by hand, no dex traded here', dex: 'xyz', coin: 'xyz:TSLA', px: 400, sz: 1, feeToken: 'USDC', dexes: () => [] },
    /* A dex margined in USDH (Felix), which a mandate for «*» leaves out: its loss counts at $1 a token. */
    { name: 'Felix in USDH, no dex traded here', dex: 'flx', coin: 'flx:SNDK', px: 40, sz: 10, feeToken: 'USDH', dexes: () => [] },
  ];
  for (const c of cases) {
    const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], dexPositions: { [c.dex]: [positionOf(c.coin, c.sz, c.px)] } }, limit, { dexes: c.dexes });
    assert.equal((await v.tools.placeOrder({ ...ORDER, type: 'limit', price: 99_000, tif: 'Gtc' })).ok, true, `${c.name}: $10 lost of $30, it goes`);
    assert.ok(v.state.held.includes(c.dex), `${c.name}: the dex holding the position is looked at`);
    /* Three seconds later the position's stop fills there: −$50, the position gone. The next order is on BTC. */
    v.tick(3_000);
    v.state.fills = [...v.state.fills, fillOf(2, START + 2_000, -50, { coin: c.coin, px: c.px, sz: c.sz, feeToken: c.feeToken })];
    v.state.dexPositions = { [c.dex]: [] };
    const after = await v.tools.placeOrder(ORDER);
    assert.deepEqual(after.problems, ['DAY_LOSS'], `${c.name}: the order on BTC stops on the loss made there`);
    assert.equal(v.sent.filter((a) => a.type === 'order').length, 1, `${c.name}: only the first order went`);
  }
});

test('the look reads the dexes holding positions — each once a second at most — and every dex listed once in half a minute; a limit that does not count looks at nothing', async () => {
  const v = toolsWith({ fills: [], dexPositions: { xyz: [positionOf('xyz:TSLA', 1, 400)] } }, LIMIT, { dexes: () => ['xyz'] });
  await v.tools.dayCheck({ opens: true });
  const listed = PERP_DEXS.filter((d) => d !== null).map((d) => d.name);
  assert.deepEqual([...v.state.held].sort(), ['', ...listed].sort(), 'the first look: every dex listed, Hyperliquid’s own among them');
  v.state.held = [];
  await v.tools.dayCheck({ opens: true });
  assert.deepEqual(v.state.held, [], 'a moment later: nothing read again');
  v.tick(DAY_SWEEP_MS);
  await v.tools.dayCheck({ opens: true });
  assert.deepEqual(v.state.held, ['xyz'], 'a second on: only the dex holding a position');
  v.state.held = [];
  v.tick(DAY_FIND_MS);
  await v.tools.dayCheck({ opens: true });
  assert.equal(v.state.held.length, listed.length + 1, 'half a minute on: every dex listed again');
  const none = toolsWith({ fills: [] }, { lossUsd: null, volumeUsd: null, leverage: 5 }, { dexes: () => ['xyz'] });
  await none.tools.dayCheck({ opens: true, leverage: 2 });
  assert.equal(none.state.held?.length ?? 0, 0, 'a limit that does not count the day looks at nothing');
});

test('a page that reads its dexes on its own clock: the look reads only what the page does not, and a page’s read gone stale is looked at again', async () => {
  const page = { at: START, held: [{ dex: '', key: '' }, ...PERP_DEXS.filter((d) => d !== null).map((d) => ({ dex: d.name, key: d.name === 'xyz' ? 'xyz:TSLA:1' : '' }))] };
  const v = toolsWith({ fills: [], dexPositions: { xyz: [positionOf('xyz:TSLA', 1, 400)] } }, LIMIT, { dexes: () => ['xyz'], daySeen: () => page });
  for (let s = 0; s < 8; s++) {
    page.at = v.io.now();
    await v.tools.dayCheck({ opens: true });
    v.tick(1_000);
  }
  assert.equal(v.state.held?.length ?? 0, 0, 'every dex is one the page reads: nothing read for the look');
  /* The page's tick saw the stop on XYZ: the day is read again at the next check. */
  const asked = v.state.asked.length;
  page.at = v.io.now();
  page.held = page.held.map((h) => (h.dex === 'xyz' ? { dex: 'xyz', key: '' } : h));
  await v.tools.dayCheck({ opens: true });
  assert.ok(v.state.asked.length > asked, 'the positions the page saw moved: the day read again');
  /* The page stops reading (a tab in the back): past `DAY_SEEN_MS` the look reads what holds positions itself. */
  page.held = page.held.map((h) => (h.dex === 'xyz' ? { dex: 'xyz', key: 'xyz:TSLA:1' } : h));
  page.at = v.io.now();
  await v.tools.dayCheck({ opens: true });
  v.tick(DAY_SEEN_MS);
  await v.tools.dayCheck({ opens: true });
  assert.deepEqual(v.state.held, ['xyz'], 'the page’s read gone stale: the dex holding a position is looked at');
});

test('a day read whole once, then only what is new: after a move the fills are read from the newest one read — that moment again, each fill counted once', async () => {
  /* 1 500 fills since midnight — a page and its rest: read whole once. */
  const many = Array.from({ length: 1_500 }, (_, i) => fillOf(10 + i, MIDNIGHT + 1_000 + i, 0, { sz: 0.0001 }));
  const newest = MIDNIGHT + 1_000 + 1_499;
  const v = toolsWith({ fills: [...many, fillOf(1, newest, -20)] }, LIMIT);
  const first = await v.tools.dayLimit();
  assert.ok(Math.abs(first.tally.result - (-20 - 0.05 * 1_501)) < 1e-6, String(first.tally.result));
  assert.deepEqual(v.state.asked.map((b) => [b.type, b.startTime]), [['userFillsByTime', MIDNIGHT], ['userFunding', MIDNIGHT]], 'the first read: from midnight');
  /* A stop fills on Hyperliquid, and another fill of the same moment as the newest read lands with it. */
  v.tick(3_000);
  v.state.fills = [...v.state.fills, fillOf(2, newest, -30), fillOf(3, START + 2_000, -40)];
  v.tools.dayForget();
  await v.tools.dayCheck({ opens: true });
  const after = await v.tools.dayLimit();
  assert.deepEqual(v.state.asked.slice(2).map((b) => [b.type, b.startTime]), [['userFillsByTime', newest]], 'only what is new: from the newest fill read, that moment asked again');
  assert.ok(Math.abs(after.tally.result - (-90 - 0.05 * 1_503)) < 1e-6, `each fill once: ${after.tally.result}`);
  assert.equal(after.tally.orders, 1_503);
  assert.equal(after.standing.reached, 'DAY_LOSS');
  /* A new day reads from its own midnight. */
  v.tick(16 * 3_600_000);
  await v.tools.dayLimit();
  const midnight = MIDNIGHT + 86_400_000;
  assert.deepEqual(v.state.asked.slice(-2).map((b) => [b.type, b.startTime]), [['userFillsByTime', midnight], ['userFunding', midnight]]);
});

test('while positions move every second an algorithm’s step reads the fills again once in ten seconds, not at every step; the order a person sends reads them first', async () => {
  const limit = { lossUsd: 30, volumeUsd: null, leverage: null };
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, limit);
  await v.tools.dayCheck({ opens: true });
  const reads = () => v.state.asked.filter((b) => b.type === 'userFillsByTime').length;
  /* A chase filling in parts: the page sees the positions move, and the chase its own fills, at every step. */
  const start = reads();
  for (let s = 0; s < 40; s++) {
    v.tick(1_000);
    v.tools.dayForget();
    v.tools.dayFilled();
    assert.equal((await v.tools.dayCheck({ opens: true }, undefined, true)).ok, true);
  }
  assert.equal(reads() - start, 40_000 / DAY_MOVED_MS, 'once in ten seconds');
  /* A stop fills between two of those reads: the chase's step reads it on the next one — `DAY_MOVED_MS` at the latest… */
  v.tick(1_000);
  v.state.fills = [...v.state.fills, fillOf(2, v.io.now() - 500, -50)];
  let seenAfter = null;
  for (let s = 0; s <= DAY_MOVED_MS / 1_000 && seenAfter === null; s++) {
    v.tools.dayForget();
    if ((await v.tools.dayCheck({ opens: true }, undefined, true)).problem === 'DAY_LOSS') seenAfter = s * 1_000;
    else v.tick(1_000);
  }
  assert.ok(seenAfter !== null && seenAfter <= DAY_MOVED_MS, `the stop read after ${seenAfter} ms`);
  /* …and an order the person sends at any of those moments reads it first. */
  const hand = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, limit);
  await hand.tools.dayCheck({ opens: true });
  for (let s = 0; s < 10; s++) {
    hand.tick(1_000);
    hand.tools.dayForget();
    await hand.tools.dayCheck({ opens: true }, undefined, true);
  }
  hand.tick(1_000);
  hand.state.fills = [...hand.state.fills, fillOf(2, hand.io.now() - 500, -50)];
  hand.tools.dayForget();
  assert.equal((await hand.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS', 'the person’s order: read first');
});

test('a dex that does not answer holds no other: it waits on its own, asked again in the background, and a stop on another dex is seen within a second', async () => {
  const limit = { lossUsd: 30, volumeUsd: null, leverage: null };
  for (const how of ['silent', 'hanging']) {
    for (const stopAt of [2_500, 9_500, 16_500, 24_500]) {
      const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], dexPositions: { xyz: [positionOf('xyz:TSLA', 1, 400)] }, silent: ['flx'] }, limit, { dexes: () => ['xyz', 'flx'] });
      /* Hanging: Felix answered nothing once, and every ask after never comes back — no check may wait on it. */
      let s = 0;
      for (; s * 1_000 < stopAt; s++) {
        assert.equal((await v.tools.dayCheck({ opens: true })).ok, true, `${how}, ${s} s: $10 lost of $30`);
        if (how === 'hanging' && s === 0) v.state.silent = [], v.state.hanging = ['flx'];
        v.tick(1_000);
      }
      /* The stop fills on XYZ half a second before the next check: −$50, the position gone. */
      v.state.fills = [...v.state.fills, fillOf(2, v.io.now() - 500, -50, { coin: 'xyz:TSLA', px: 400, sz: 1 })];
      v.state.dexPositions = { xyz: [] };
      assert.equal((await v.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS', `${how}, the stop at ${stopAt / 1_000} s: refused at ${s} s`);
      const asked = v.state.held.filter((d) => d === 'flx').length;
      assert.ok(asked >= 2 && asked <= 6, `${how}: Felix asked ${asked} times by ${s} s — again after its own wait, not every second`);
    }
  }
});

test('a dex that fell silent holding positions takes no place in the look’s step: a stop on another dex is seen within a second', async () => {
  const limit = { lossUsd: 30, volumeUsd: null, leverage: null };
  for (const stopAt of [8_500, 9_500, 10_500, 11_500]) {
    const held = { xyz: [positionOf('xyz:TSLA', 1, 400)], flx: [positionOf('flx:SNDK', 10, 40)], km: [positionOf('km:US500', 1, 50)] };
    const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], dexPositions: held }, limit, { dexes: () => ['xyz', 'flx', 'km'] });
    let s = 0;
    for (; s * 1_000 < stopAt; s++) {
      assert.equal((await v.tools.dayCheck({ opens: true })).ok, true, `${s} s`);
      /* Felix and KM, both holding positions, fall silent: each waits on its own, the look's step stays a second. */
      if (s === 1) v.state.silent = ['flx', 'km'];
      v.tick(1_000);
    }
    v.state.fills = [...v.state.fills, fillOf(2, v.io.now() - 500, -50, { coin: 'xyz:TSLA', px: 400, sz: 1 })];
    v.state.dexPositions = { ...held, xyz: [] };
    assert.equal((await v.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS', `the stop at ${stopAt / 1_000} s: refused at ${s} s`);
  }
});

test('a page’s own read of the fills stands for the day’s while it reaches back to where the day stands: one read for both', async () => {
  const page = { read: null };
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)] }, LIMIT, { dayFills: () => page.read });
  const fillsAsked = () => v.state.asked.filter((b) => b.type === 'userFillsByTime').length;
  /* The page opens: `userFills`, fewer than 2 000 — every fill the account has — stands for the day's whole read. */
  page.read = { at: v.io.now(), from: null, rows: [...v.state.fills].reverse() };
  const first = await v.tools.dayLimit();
  assert.ok(Math.abs(first.tally.result - -10.05) < 1e-9);
  assert.equal(fillsAsked(), 0, 'no read of the fills of its own');
  /* A stop fills; the page sees the positions move, then reads its fills from its newest: the day takes it. */
  v.tick(6_000);
  v.state.fills = [...v.state.fills, fillOf(2, v.io.now() - 500, -50)];
  v.tools.dayForget();
  const newest = MIDNIGHT + 60_000;
  page.read = { at: v.io.now(), from: newest, rows: v.state.fills.filter((f) => f.time >= newest) };
  const second = await v.tools.dayLimit();
  assert.ok(Math.abs(second.tally.result - -60.1) < 1e-9, String(second.tally.result));
  assert.equal(fillsAsked(), 0, 'the page’s read held the move');
  /* A page read that began before the move does not hold it: the day reads its own. */
  v.tick(6_000);
  page.read = { ...page.read, at: v.io.now() - 1 };
  v.state.fills = [...v.state.fills, fillOf(3, v.io.now() - 200, -45)];
  v.tools.dayForget();
  assert.equal((await v.tools.dayCheck({ opens: true })).problem, 'DAY_LOSS', 'read by the day itself');
  assert.equal(fillsAsked(), 1);
  /* A page read that does not reach back to where the day stands — a gap — is let be. */
  v.tick(6_000);
  v.state.fills = [...v.state.fills, fillOf(4, v.io.now() - 200, 30)];
  v.tools.dayForget();
  page.read = { at: v.io.now(), from: v.io.now() - 100, rows: [] };
  await v.tools.dayCheck({ opens: true });
  assert.equal(fillsAsked(), 2, 'a gap: the day reads its own');
  /* A fill of RXN's own: a page read that began after it holds it; one that began before does not. */
  v.tick(1_000);
  v.tools.dayFilled();
  v.tick(10);
  page.read = { at: v.io.now(), from: v.state.fills.at(-1).time, rows: v.state.fills.slice(-1) };
  await v.tools.dayCheck({ opens: true });
  assert.equal(fillsAsked(), 2, 'the page read after RXN’s own fill: held');
  v.tick(1_000);
  page.read = { at: v.io.now(), from: v.state.fills.at(-1).time, rows: v.state.fills.slice(-1) };
  v.tick(10);
  v.tools.dayFilled();
  await v.tools.dayCheck({ opens: true });
  assert.equal(fillsAsked(), 3, 'the page read before it: the day reads at once');
});

test('a page’s newest 2 000 that do not reach midnight: the day reads only the part before them (`endTime`) and what came after them — every fill of the day once, 65 of Hyperliquid’s weight where two lists from midnight weighed 165', async () => {
  /* 2 600 fills since midnight: the page opens with `userFills`, the newest 2 000 — from the oldest of them on. */
  const day = Array.from({ length: 2_600 }, (_, i) => fillOf(10 + i, MIDNIGHT + 1_000 + i * 10, -0.01));
  const newest2000 = [...day].sort((a, b) => b.time - a.time).slice(0, 2_000);
  const oldest = Math.min(...newest2000.map((f) => f.time));
  const opened = { at: START, from: oldest + 1, rows: newest2000 };
  const whole = -0.01 * 2_600 - 0.05 * 2_600;
  const WIDE = { lossUsd: 1_000, volumeUsd: null, leverage: null };
  const fillsAsked = (v) => v.state.asked.filter((b) => b.type === 'userFillsByTime').map((b) => [b.startTime, b.endTime]);
  const weight = (v) => v.state.asked.filter((b) => b.type === 'userFillsByTime').reduce((w, b) => w + 20 + Math.floor(v.state.fills.filter((f) => f.time >= b.startTime && (b.endTime === undefined || f.time <= b.endTime)).length / 20), 0);
  /* The page read every dex as it read its fills: nothing seen after them — the part before the page's rows alone. */
  {
    const every = ['', ...PERP_DEXS.filter(Boolean).map((d) => d.name)];
    const v = toolsWith({ fills: day }, WIDE, { dayFills: () => opened, daySeen: () => ({ at: START, held: every.map((dex) => ({ dex, key: '' })) }) });
    v.tick(500);
    const { tally } = await v.tools.dayLimit();
    assert.ok(Math.abs(tally.result - whole) < 1e-6, String(tally.result));
    assert.equal(tally.orders, 2_600, 'every fill of the day, each once');
    assert.deepEqual(fillsAsked(v), [[MIDNIGHT, oldest + 1]], 'only the part before the page’s: from midnight to its `from`');
    assert.equal(weight(v), 50);
    /* The read after it goes on from the newest fill the page had. */
    v.state.fills = [...v.state.fills, fillOf(1, START + 200, -5)];
    v.tools.dayForget();
    assert.equal((await v.tools.dayCheck({ opens: true })).ok, true);
    assert.deepEqual(fillsAsked(v).slice(1), [[day.at(-1).time, undefined]]);
  }
  /* A word after the page's read began — a fill of RXN's own, the first look at a dex, the page's read past its time:
     the part before the page's rows, and what came after them, side by side. */
  for (const word of ['filled', 'look', 'late']) {
    const v = toolsWith({ fills: day }, WIDE, { dayFills: () => opened });
    v.tick(word === 'late' ? DAY_KEEP_MS : 500);
    v.state.fills = [...v.state.fills, fillOf(1, v.io.now() - 100, -5)];
    if (word === 'filled') v.tools.dayFilled();
    const { tally } = await v.tools.dayLimit();
    assert.ok(Math.abs(tally.result - (whole - 5.05)) < 1e-6, `${word}: ${tally.result}`);
    assert.equal(tally.orders, 2_601, word);
    assert.deepEqual(fillsAsked(v), [[MIDNIGHT, oldest + 1], [day.at(-1).time, undefined]], word);
    assert.equal(weight(v), 50 + 20, word);
  }
  /* A page's read of a few rows stands for nothing whole: the day reads its own, from midnight. */
  {
    const few = { at: START, from: day.at(-10).time, rows: day.slice(-10) };
    const v = toolsWith({ fills: day }, WIDE, { dayFills: () => few });
    v.tick(500);
    await v.tools.dayLimit();
    assert.deepEqual(fillsAsked(v), [[MIDNIGHT, undefined], [day[1_999].time, undefined]], 'the whole day, page by page');
  }
});

test('the day read on from its newest against the day read whole from midnight (a differential probe): in any order of fills, page reads, the day’s own reads taken by the page, steps and orders, no fill told is missed, none counted twice, nothing of yesterday counted', async () => {
  /* A small seeded random. Fills told (a fill of RXN's own, a move seen) are losses; fills nobody told cost nothing — so
     whatever of them a read holds, the day's result says exactly which told fills it holds. */
  let seed = 11;
  const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648);
  const histories = [0, 300, 2_200, 2_600];
  let checks = 0;
  for (let round = 0; round < 24; round++) {
    const history = histories[round % histories.length];
    const page = { read: null, after: null };
    const silent = (oid, time) => ({ ...fillOf(oid, time, 0), fee: '0', builderFee: '0' });
    /* Yesterday's losses — never today's — and today's history: on Hyperliquid before the first read, which holds each. */
    const yesterday = Array.from({ length: 5 }, (_, i) => fillOf(90_000 + i, MIDNIGHT - 1_000 * (i + 1), -500));
    const today = Array.from({ length: history }, (_, i) => fillOf(100_000 + i, MIDNIGHT + 1_000 + i * 10, -1));
    const v = toolsWith({ fills: [...yesterday, ...today] }, { lossUsd: 1e9, volumeUsd: null, leverage: null }, { dayFills: () => page.read, dayQuiet: (at) => Math.floor(at / 47_000) % 3 !== 0 });
    /** Told fills: the result each costs, and when it was told — today's history, since before the first read. */
    const told = today.map((f) => ({ result: Number(f.closedPnl) - 0.05, at: -Infinity }));
    let oid = 1;
    let last = START - 1;
    const loss = (f) => Number(f.closedPnl) - 0.05;
    const sum = (list) => list.reduce((a, t) => a + t.result, 0);
    const pageReads = (whole) => {
      const sorted = [...v.state.fills].sort((a, b) => a.time - b.time);
      if (whole) {
        const rows = sorted.slice(-2_000).reverse();
        page.read = { at: v.io.now(), from: rows.length < 2_000 ? null : Math.min(...rows.map((f) => f.time)) + 1, rows };
      } else {
        const rows = sorted.filter((f) => f.time >= page.after);
        page.read = { at: v.io.now(), from: page.after, rows };
      }
      page.after = Math.max(page.after ?? -Infinity, ...page.read.rows.map((f) => f.time));
    };
    pageReads(true);
    /* A fill lands: never older than one Hyperliquid already gave (the day's read on from its newest trusts it). */
    const land = (now) => {
      last = Math.max(last, now - Math.floor(random() * 900));
      const how = random();
      if (how < 0.35) return void (v.state.fills = [...v.state.fills, silent(++oid, last)]);
      const f = fillOf(++oid, last, -Math.floor(1 + random() * 20));
      v.state.fills = [...v.state.fills, f];
      /* Told as it is seen — a page's tick, a read of its fills, the tools' own answer: never before it landed. */
      if (how < 0.7) v.tools.dayForget(now);
      else v.tools.dayFilled();
      told.push({ result: loss(f), at: now });
    };
    for (let step = 0; step < 400; step++) {
      v.tick(200 + Math.floor(random() * 1_300));
      const now = v.io.now();
      if (random() < 0.4) land(now);
      /* The page: its own read — the newest 2 000 whole, or on from its newest — or the day's own read taken as its own. */
      const p = random();
      if (p < 0.15) pageReads(random() < 0.3);
      else if (p < 0.3) {
        const day = v.tools.dayFillsRead();
        if (day && day.at > page.read.at && (day.from ?? -Infinity) <= page.after) {
          page.read = day;
          page.after = Math.max(page.after, ...day.rows.map((f) => f.time));
        }
      }
      /* A fill that lands after the page's read: the page's read does not hold it. */
      if (random() < 0.25) {
        v.tick(1 + Math.floor(random() * 50));
        land(v.io.now());
      }
      /* A check: an order a person sends, an algorithm's step, or the page's view — and a minute in three a chase alone. */
      const chase = Math.floor(step / 60) % 3 === 1;
      const kind = !chase && random() < 0.4 ? 'order' : random() < 0.7 ? 'step' : 'view';
      if (kind !== 'view') assert.equal((await v.tools.dayCheck({ opens: true }, undefined, kind === 'step')).ok, true);
      const { tally } = await v.tools.dayLimit();
      assert.ok(tally, `round ${round}, step ${step}: read`);
      checks += 1;
      const all = sum(told);
      /* Never a fill counted twice, nor one of yesterday's: the result is never below every told loss together. */
      assert.ok(tally.result >= all - 1e-6, `round ${round}, step ${step}: ${tally.result} below ${all}`);
      /* An order a person sends: every fill told before it, counted. An algorithm's step: every one told `DAY_MOVED_MS` before. */
      const held = kind === 'order' ? all : sum(told.filter((t) => t.at <= v.io.now() - DAY_MOVED_MS));
      if (kind !== 'view') assert.ok(tally.result <= held + 1e-6, `round ${round}, step ${step} (${kind}): ${tally.result} misses a told fill — ${held}`);
    }
    /* Quiet past the time a read is kept: the day as read on from its newest is the day read whole from midnight. */
    v.tick(DAY_KEEP_MS);
    await v.tools.dayCheck({ opens: true });
    const settled = (await v.tools.dayLimit()).tally;
    const whole = v.state.fills.filter((f) => f.time >= MIDNIGHT);
    assert.ok(Math.abs(settled.result - whole.reduce((a, f) => a + Number(f.closedPnl) - Number(f.fee), 0)) < 1e-6, `round ${round}: ${settled.result}`);
    assert.equal(settled.orders, whole.length, `round ${round}: every fill since midnight, each once`);
  }
  assert.ok(checks >= 9_000);
});

test('a read that ends past midnight counts for its own day: the check reads today from its midnight at once — never today counted from yesterday’s rows', async () => {
  const v = toolsWith({ fills: [fillOf(1, MIDNIGHT + 60_000, -10)], funding: [] }, LIMIT);
  assert.equal((await v.tools.dayCheck({ opens: true })).ok, true);
  const tomorrow = MIDNIGHT + 86_400_000;
  /* 100 ms before midnight the day moved: the fills are read from yesterday's newest — and the clock passes midnight meanwhile. */
  v.tick(tomorrow - 100 - v.io.now());
  v.state.fills = [...v.state.fills, fillOf(2, tomorrow - 200, -5)];
  v.tools.dayForget();
  v.state.during = () => v.tick(300);
  const view = await v.tools.dayLimit();
  assert.equal(view.standing.read, true, 'today is read');
  assert.equal(view.tally.since, tomorrow);
  assert.equal(view.tally.result, 0, 'nothing of yesterday counts today');
  assert.deepEqual(v.state.asked.slice(-2).map((b) => [b.type, b.startTime]), [['userFillsByTime', tomorrow], ['userFunding', tomorrow]], 'both lists from today’s midnight');
});
