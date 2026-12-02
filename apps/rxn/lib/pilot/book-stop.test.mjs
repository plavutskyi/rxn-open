/**
 * One close on the book a position, however many moves reach for it at once:
 * - **within one page** two Closes at once, or a Close beside the autopilot's «Stop all and close», take turns on the
 *   market (`book-lock.ts`) — the second reads what the first left and replaces it, never stands beside it;
 * - **across tabs** the orders are read again right before the new limit goes: one another tab left there meanwhile, and
 *   none goes beside it («waiting») — the window between that read and the send is narrowed, not closed;
 * - a smaller Close after a larger one keeps the larger on the book and says both sizes;
 * - the autopilot says why no limit rests (`book-stop.ts`): the band, the book not read, the old one not taken off — and a
 *   position closed meanwhile is closed, not «still open». Long and short.
 * A made-up Hyperliquid answers as testnet did on 14.11.2026 (`engine/fixtures/oracle-far-2026-11-14.json`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createTradeTools } from '../trading/tools/tools.ts';
import { outcomeWords } from '../trading/words.ts';
import { bookCloseId, isBookCloid } from '../../engine/book-close.ts';
import { bookStop } from './book-stop.ts';
import { BOOK_LOCK_MS, bookLocked, withBookLock } from '../trading/book-lock.ts';

const REC = JSON.parse(readFileSync(new URL('../../engine/fixtures/oracle-far-2026-11-14.json', import.meta.url), 'utf8'));
const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const BUILDER = '0x4480dcf81d177a4295b4ff32393ebeda35bb02e2';
const metaOf = (mark = REC.ctx.markPx) => [{ universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }, { name: 'ETH', szDecimals: 4, maxLeverage: 25 }] }, [{ markPx: String(mark), midPx: REC.ctx.midPx, oraclePx: REC.ctx.oraclePx, funding: '0', openInterest: '1', prevDayPx: '65000', dayNtlVlm: '1' }, { markPx: '4000', midPx: '4000', oraclePx: '4000', funding: '0', openInterest: '1', prevDayPx: '4000', dayNtlVlm: '1' }]];

const positionOf = (coin, szi, entry) => ({ position: { coin, szi: String(szi), entryPx: String(entry), positionValue: String(Math.abs(szi) * entry), unrealizedPnl: '0', liquidationPx: null, marginUsed: '1', leverage: { type: 'cross', value: 5 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } });

/** Hyperliquid as testnet stood: what takes is refused for the oracle (unless `near`); what rests is listed. */
function venue(state = {}) {
  const s = { positions: [positionOf('BTC', REC.held, 66000)], orders: [], book: true, near: false, refuse: REC.iocRefused.response.data.statuses[0].error, mark: REC.ctx.markPx, partial: 0, cancelSilent: false, cancelAnswer: null, ...state };
  const sent = [];
  let oid = 5_000;
  let clock = 1_763_100_000_000;
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      return { nonce: sent.length + 1, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      const a = body.action;
      sent.push(a);
      if (a.type === 'cancel') {
        const gone = new Set(a.cancels.map((c) => c.o));
        s.orders = s.orders.filter((o) => !gone.has(o.oid));
        return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
      }
      if (a.type === 'cancelByCloid') {
        if (s.cancelSilent) throw new Error('no answer');
        /* The whole action refused (a rate limit): nothing came off — the limit still rests. */
        if (s.cancelAnswer === 'whole') return { status: 'err', response: 'Too many cumulative requests sent' };
        /* Each cancel refused by name: the order is gone already (filled or cancelled elsewhere). */
        if (s.cancelAnswer === 'each') {
          const gone = new Set(a.cancels.map((c) => c.cloid.toLowerCase()));
          s.orders = s.orders.filter((o) => !gone.has(String(o.cloid).toLowerCase()));
          return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => ({ error: 'Order was never placed, already canceled, or filled.' })) } } };
        }
        const gone = new Set(a.cancels.map((c) => c.cloid.toLowerCase()));
        s.orders = s.orders.filter((o) => !gone.has(String(o.cloid).toLowerCase()));
        return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
      }
      if (a.type !== 'order') return { status: 'ok', response: { type: 'default' } };
      const statuses = a.orders.map((o) => {
        if (o.t.limit?.tif === 'Ioc') {
          if (!s.near) return { error: s.refuse };
          s.positions = s.positions.filter((p) => p.position.coin !== (o.a === 0 ? 'BTC' : 'ETH'));
          return { filled: { oid: ++oid, totalSz: o.s, avgPx: '65500' } };
        }
        const id = ++oid;
        /* A part meets the book at once (`partial` coins), the rest rests: Hyperliquid answers with what filled. */
        const now = Math.min(s.partial, Number(o.s));
        const rest = Number((Number(o.s) - now).toFixed(8));
        if (now > 0) {
          const coin = o.a === 0 ? 'BTC' : 'ETH';
          s.positions = s.positions.map((p) => (p.position.coin === coin ? positionOf(coin, Number((Number(p.position.szi) + (o.b ? now : -now)).toFixed(8)), 66000) : p));
        }
        if (rest > 0) s.orders.push({ coin: o.a === 0 ? 'BTC' : 'ETH', side: o.b ? 'B' : 'A', limitPx: o.p, sz: String(rest), origSz: o.s, oid: id, timestamp: 1, reduceOnly: o.r, orderType: 'Limit', tif: 'Gtc', isTrigger: false, triggerPx: '0.0', triggerCondition: 'N/A', isPositionTpsl: false, cloid: o.c ?? null, children: [] });
        return now > 0 ? { filled: { oid: id, totalSz: String(now), avgPx: o.p } } : { resting: { oid: id } };
      });
      return { status: 'ok', response: { type: 'order', data: { statuses } } };
    },
    async info(body) {
      switch (body.type) {
        case 'metaAndAssetCtxs':
          return metaOf(s.mark);
        case 'clearinghouseState':
          return { marginSummary: { accountValue: '1000' }, crossMarginSummary: { accountValue: '1000' }, crossMaintenanceMarginUsed: '0', withdrawable: '1000', assetPositions: s.positions, time: 1_763_100_000_000 };
        case 'frontendOpenOrders':
          return s.orders;
        case 'l2Book':
          return s.book ? (body.coin === 'BTC' ? REC.l2Book : { coin: 'ETH', time: 1, levels: [[{ px: '3990', sz: '1', n: 1 }], [{ px: '4010', sz: '1', n: 1 }]] }) : null;
        case 'twapHistory':
          return [];
        case 'userAbstraction':
          return 'default';
        case 'orderStatus':
          return { status: 'unknownOid' };
        default:
          return null;
      }
    },
    /* No answer: the engine asks after the order until its own clock gives up — the clock moves on while it waits. */
    now: () => (clock += s.cancelSilent ? 60_000 : 0),
    async sleep() {},
  };
  return { io, sent, state: s };
}

const tools = (state) => {
  const v = venue(state);
  return { ...v, t: createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }) }) };
};


const books = (state) => state.orders.filter((o) => isBookCloid(o.cloid));
const gtc = (sent) => sent.filter((a) => a.type === 'order' && a.orders[0].t.limit?.tif === 'Gtc');
const short = () => ({ positions: [positionOf('BTC', -REC.held, 66000)] });

/** The autopilot's «Stop all and close» fallback on the same made-up Hyperliquid: its reads and its sends. */
function pilotIo(v) {
  const s = v.state;
  return {
    top: async () => (s.book ? { bid: Number(REC.l2Book.levels[0][0].px), ask: Number(REC.l2Book.levels[1][0].px) } : null),
    orders: async (coin) => s.orders.filter((o) => o.coin === coin).map((o) => ({ oid: o.oid, cloid: o.cloid, side: o.side === 'B' ? 'buy' : 'sell', size: Number(o.sz), reduceOnly: o.reduceOnly, trigger: o.isTrigger })),
    send: async (spec, id) => {
      if (spec.kind === 'cancel') {
        const a = { type: 'cancelByCloid', cancels: spec.cancels.map((c) => ({ asset: c.asset, cloid: c.cloid })) };
        const body = await v.io.post({ action: a });
        if (body.status !== 'ok') return { state: 'rejected', legs: [] };
        return { state: body.response.data.statuses.every((x) => x === 'success') ? 'confirmed' : 'rejected', legs: body.response.data.statuses.map((x) => (x === 'success' ? { kind: 'success' } : { kind: 'error' })) };
      }
      const o = spec.orders[0];
      const body = await v.io.post({ action: { type: 'order', orders: [{ a: o.asset, b: o.isBuy, p: o.price, s: o.size, r: o.reduceOnly, t: o.kind, c: `${id.slice(0, 34)}` }], grouping: 'na' } });
      const st = body.response.data.statuses[0];
      return { state: 'confirmed', legs: [st.resting ? { kind: 'resting' } : st.filled ? { kind: 'filled', size: Number(st.filled.totalSz) } : { kind: 'error' }] };
    },
  };
}
const pilotRefused = (isBuy, size = String(REC.held)) => ({ asset: 0, coin: 'BTC', szDecimals: 5, isBuy, price: isBuy ? '67000' : '64000', size, reduceOnly: true, kind: { limit: { tif: 'Ioc' } } });

for (const [side, over] of [['long', {}], ['short', short()]]) {
  test(`(${side}) two Closes at once in one page: they take turns on the market — one close on the book, never two`, async () => {
    const { t, state, sent } = tools(over);
    const [a, b] = await Promise.all([t.closePosition({ coin: 'BTC' }), t.closePosition({ coin: 'BTC' })]);
    assert.equal(books(state).length, 1, 'one close on the book');
    assert.equal(gtc(sent).length, 2, 'the second replaced the first');
    assert.equal(sent.filter((x) => x.type === 'cancelByCloid').length, 1, 'the first came off before the second went');
    assert.deepEqual([a.onBook[0].state, b.onBook[0].state], ['resting', 'resting']);
    assert.equal(b.onBook[0].replaced, 1);
    assert.equal(bookLocked('BTC'), false, 'the market is free again');
  });

  test(`(${side}) Close beside the autopilot's «Stop all and close» at once: one close on the book`, async () => {
    const v = tools(over);
    const held = Number(v.state.positions[0].position.szi);
    const [, why] = await Promise.all([v.t.closePosition({ coin: 'BTC' }), bookStop({ refused: pilotRefused(held < 0), held, mark: Number(REC.ctx.markPx), lot: 1e-5, builder: null }, { ...pilotIo(v), id: () => bookCloseId() })]);
    assert.equal(why, 'ON_BOOK');
    assert.equal(books(v.state).length, 1);
    assert.equal(v.state.orders[0].side, held > 0 ? 'A' : 'B');
  });

  test(`(${side}) another tab left its close on the book between the first read and the send: none goes beside it, and the line says so`, async () => {
    const v = tools(over);
    const held = Number(v.state.positions[0].position.szi);
    /* The other tab's close lands right after this page's first read of the orders. */
    let reads = 0;
    const info = v.io.info;
    v.io.info = async (body) => {
      const answer = await info(body);
      if (body.type === 'frontendOpenOrders' && ++reads === 1) v.state.orders = [...v.state.orders, { coin: 'BTC', side: held > 0 ? 'A' : 'B', limitPx: '65574', sz: String(REC.held), origSz: String(REC.held), oid: 777, timestamp: 1, reduceOnly: true, orderType: 'Limit', tif: 'Gtc', isTrigger: false, triggerPx: '0.0', triggerCondition: 'N/A', isPositionTpsl: false, cloid: bookCloseId(), children: [] }];
      return answer;
    };
    const out = await createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }) }).closePosition({ coin: 'BTC' });
    assert.equal(gtc(v.sent).length, 0, 'no second close on the book');
    assert.equal(out.onBook[0].state, 'waiting');
    assert.equal(books(v.state).length, 1);
    assert.match(outcomeWords(out, 'close', 'BTC'), /already waits on the book, so no second one went/);
  });

  test(`(${side}) Close 25 % after Close 100 %: the close on the book stays at the whole, and the line says both sizes`, async () => {
    const { t, state } = tools(over);
    await t.closePosition({ coin: 'BTC' });
    const out = await t.closePosition({ coin: 'BTC', share: 0.25 });
    assert.equal(books(state).length, 1);
    assert.equal(books(state)[0].sz, String(REC.held), 'the whole, never cut to a quarter in silence');
    assert.equal(out.onBook[0].size, String(REC.held));
    assert.equal(out.onBook[0].asked, '0.00031');
    assert.match(outcomeWords(out, 'close', 'BTC'), /stays at 0\.00124 BTC, not the 0\.00031 BTC asked now/);
  });

  test(`(${side}) the autopilot says why no limit rests: the band, the book not read, the old one not taken off — and a position gone is closed`, async () => {
    const held = side === 'long' ? REC.held : -REC.held;
    const ask = (state, input = {}) => {
      const v = tools({ ...over, ...state });
      return bookStop({ refused: pilotRefused(held < 0), held, mark: Number(REC.ctx.markPx), lot: 1e-5, builder: null, ...input }, pilotIo(v)).then((why) => ({ why, v }));
    };
    assert.equal((await ask({}, { mark: Number(REC.ctx.markPx) * 1.05 })).why, 'BAND');
    assert.equal((await ask({ book: false })).why, 'BOOK_UNREAD');
    assert.equal((await ask({}, { mark: null })).why, 'BOOK_UNREAD');
    assert.equal((await ask({}, { held: 0 })).why, null, 'nothing left to close on that side: closed, not «still open»');
    const first = await ask({});
    assert.equal(first.why, 'ON_BOOK');
    /* The old one not taken off (a rate limit): nothing new beside it, and said so. */
    first.v.state.cancelAnswer = 'whole';
    const stuck = await bookStop({ refused: pilotRefused(held < 0), held, mark: Number(REC.ctx.markPx), lot: 1e-5, builder: null }, pilotIo(first.v));
    assert.equal(stuck, 'BOOK_STUCK');
    assert.equal(books(first.v.state).length, 1);
  });
}

/**
 * The made-up Hyperliquid, its list of orders not answered from the moment the old close on the book comes off until the
 * next order goes: the read right before the new limit fails.
 */
function rereadFails(v) {
  let failing = false;
  const post = v.io.post;
  v.io.post = async (body) => {
    if (body.action.type === 'order') failing = false;
    const answer = await post(body);
    if (body.action.type === 'cancelByCloid') failing = true;
    return answer;
  };
  const info = v.io.info;
  v.io.info = async (body) => {
    if (body.type === 'frontendOpenOrders' && failing) throw new Error('no answer');
    return info(body);
  };
  return v;
}

for (const [side, over] of [['long', {}], ['short', short()]]) {
  test(`(${side}) Close again: the old close on the book came off, the orders' read right before the new one fails — the new one goes all the same, and the line says the list was not read again`, async () => {
    const v = tools(over);
    await v.t.closePosition({ coin: 'BTC' });
    assert.equal(books(v.state).length, 1);
    rereadFails(v);
    const out = await createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }) }).closePosition({ coin: 'BTC' });
    assert.equal(v.sent.filter((x) => x.type === 'cancelByCloid').length, 1, 'the old one came off');
    assert.equal(gtc(v.sent).length, 2, 'and a new one went: the position never keeps less of a way out than it had');
    assert.equal(books(v.state).length, 1);
    assert.equal(out.onBook[0].state, 'resting');
    assert.equal(out.onBook[0].unchecked, true);
    assert.match(outcomeWords(out, 'close', 'BTC'), /were not read again right before it went/);
  });

  test(`(${side}) the autopilot's «Stop all and close»: the old close on the book came off, the read right before the new one fails — the new one goes all the same`, async () => {
    const v = tools(over);
    const held = Number(v.state.positions[0].position.szi);
    const ask = () => bookStop({ refused: pilotRefused(held < 0), held, mark: Number(REC.ctx.markPx), lot: 1e-5, builder: null }, pilotIo(v));
    assert.equal(await ask(), 'ON_BOOK');
    let failing = false;
    const io = pilotIo(v);
    const why = await bookStop(
      { refused: pilotRefused(held < 0), held, mark: Number(REC.ctx.markPx), lot: 1e-5, builder: null },
      {
        ...io,
        orders: (coin) => (failing ? Promise.reject(new Error('no answer')) : io.orders(coin)),
        send: async (spec, id) => {
          const said = await io.send(spec, id);
          if (spec.kind === 'cancel') failing = true;
          return said;
        },
      },
    );
    assert.equal(v.sent.filter((x) => x.type === 'cancelByCloid').length, 1, 'the old one came off');
    assert.equal(gtc(v.sent).length, 2, 'and a new one went');
    assert.equal(books(v.state).length, 1);
    assert.equal(why, 'ON_BOOK');
  });
}

test('the lock lets go of a move that hangs: a read inside a Close that never answers holds the market no longer than its bound, and the next Close there works', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const v = tools({});
  /* The first fallback's read of the orders never answers — the move holding the market never ends. */
  let hung = 0;
  const info = v.io.info;
  v.io.info = async (body) => {
    if (body.type === 'frontendOpenOrders' && v.sent.some((a) => a.type === 'order') && hung++ === 0) return new Promise(() => {});
    return info(body);
  };
  const t1 = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }) });
  void t1.closePosition({ coin: 'BTC' });
  const flush = async () => {
    for (let i = 0; i < 50; i += 1) await new Promise((resolve) => setImmediate(resolve));
  };
  await flush();
  assert.equal(hung, 1, 'the first Close hangs on its read');
  assert.equal(bookLocked('BTC'), true);
  let second = null;
  void t1.closePosition({ coin: 'BTC' }).then((out) => (second = out));
  await flush();
  assert.equal(second, null, 'the second waits its turn');
  t.mock.timers.tick(BOOK_LOCK_MS);
  await flush();
  assert.notEqual(second, null, 'the lock let go: the second Close went');
  assert.equal(second.onBook[0].state, 'resting');
  assert.equal(books(v.state).length, 1, 'the position has its close on the book');
  assert.equal(bookLocked('BTC'), false, 'the market is free again');
});

test('the lock: a move that hangs on its own lets go after its bound — the next on the market runs', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  void withBookLock(['SOL'], () => new Promise(() => {}));
  let ran = false;
  const next = withBookLock(['SOL'], async () => {
    ran = true;
    return 'closed';
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ran, false, 'it waits its turn');
  t.mock.timers.tick(BOOK_LOCK_MS - 1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ran, false, 'not before the bound');
  t.mock.timers.tick(1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ran, true);
  assert.equal(await next, 'closed');
});

test('the lock: moves on one market take turns, on another they do not wait — and one holding two markets waits for both', async () => {
  const order = [];
  const step = (name, ms) => () => new Promise((resolve) => setTimeout(() => (order.push(name), resolve(name)), ms));
  await Promise.all([withBookLock(['BTC'], step('btc-1', 20)), withBookLock(['BTC'], step('btc-2', 1)), withBookLock(['ETH'], step('eth', 5)), withBookLock(['BTC', 'ETH'], step('both', 1))]);
  assert.deepEqual(order, ['eth', 'btc-1', 'btc-2', 'both']);
  /* A move that throws frees the market all the same. */
  await assert.rejects(withBookLock(['BTC'], async () => { throw new Error('no'); }));
  assert.equal(bookLocked('BTC'), false);
});
