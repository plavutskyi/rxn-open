/**
 * A close Hyperliquid refused at the market for its oracle goes again as a reduce-only limit on the book, through
 * every way out of the tools that closes at the market: `closePosition` (the row's Close, the chart, a grid's close),
 * «Panic». A made-up Hyperliquid answers as testnet did on 14.11.2026 (`engine/fixtures/oracle-far-2026-11-14.json`):
 * every reduce-only order that takes is refused «Price too far from oracle»; one that rests is taken.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createTradeTools } from './tools.ts';
import { outcomeWords } from '../words.ts';
import { isBookCloid } from '../../../engine/book-close.ts';
import { gridOperation } from '../algo/grid.ts';

const REC = JSON.parse(readFileSync(new URL('../../../engine/fixtures/oracle-far-2026-11-14.json', import.meta.url), 'utf8'));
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

test('closePosition: refused at the market for the oracle — the same close rests on the book, reduce-only, under its own id, and says what is open', async () => {
  const { t, sent } = tools();
  const out = await t.closePosition({ coin: 'BTC' });
  assert.deepEqual(sent.map((a) => a.orders[0].t), [{ limit: { tif: 'Ioc' } }, { limit: { tif: 'Gtc' } }]);
  const again = sent[1].orders[0];
  assert.deepEqual([again.b, again.p, again.s, again.r], [false, '65574', '0.00124', true], 'a sale one step under the best ask, the whole close, reduce-only');
  assert.deepEqual(sent[1].builder, { b: BUILDER, f: 20 }, 'the close’s own rate');
  assert.equal(isBookCloid(again.c), true);
  assert.equal(out.ok, false, 'the position is still open');
  assert.equal(out.state, 'confirmed');
  assert.deepEqual(out.onBook, [{ coin: 'BTC', size: '0.00124', price: '65574', filled: 0, state: 'resting', detail: null }]);
  const line = outcomeWords(out, 'close', 'BTC');
  assert.match(line, /would not close BTC at the market/);
  assert.match(line, /65574/);
  assert.match(line, /0\.00124 BTC stays open until it fills/);
});

test('closePosition: a grid’s close names the close on the book with its own kind of id, as the last try', async () => {
  const { t, sent } = tools();
  const named = [];
  const out = await t.closePosition({ coin: 'BTC', coins: 0.001, side: 'long' }, () => {
    const op = gridOperation('a1b2c3');
    named.push(op);
    return op;
  });
  assert.equal(named.length, 2);
  assert.equal(out.id, named[1]);
  assert.equal(sent[1].orders[0].s, '0.001');
});

test('closePosition: a close Hyperliquid takes, or refuses for anything else, goes once — nothing on the book', async () => {
  const near = tools({ near: true });
  const ok = await near.t.closePosition({ coin: 'BTC' });
  assert.equal(ok.ok, true);
  assert.equal(near.sent.length, 1);
  assert.equal(ok.onBook, undefined);
  const other = tools({ refuse: 'Order could not immediately match against any resting orders. asset=0' });
  const no = await other.t.closePosition({ coin: 'BTC' });
  assert.equal(no.ok, false);
  assert.equal(other.sent.length, 1);
  assert.equal(no.onBook, undefined);
});

test('closePosition: no book read — nothing more goes, and the line says the position is still open', async () => {
  const { t, sent } = tools({ book: false });
  const out = await t.closePosition({ coin: 'BTC' });
  assert.equal(sent.length, 1);
  assert.equal(out.ok, false);
  assert.deepEqual(out.onBook.map((b) => b.state), ['unread']);
  assert.match(outcomeWords(out, 'close', 'BTC'), /BTC is still open/);
});

test('«Panic»: the closes refused for the oracle rest on the book; its second pass neither cancels them nor sends another beside', async () => {
  const { t, sent, state } = tools({ positions: [positionOf('BTC', REC.held, 66000), positionOf('ETH', -0.01, 4000)] });
  const out = await t.panic();
  const orders = sent.filter((a) => a.type === 'order');
  assert.equal(orders.length, 2, 'the closes at the market, then once on the book');
  assert.deepEqual(orders[1].orders.map((o) => [o.b, o.p, o.r, o.t.limit.tif]), [
    [false, '65574', true, 'Gtc'],
    [true, '3990.1', true, 'Gtc'],
  ]);
  assert.equal(sent.filter((a) => a.type === 'cancel').length, 0, 'nothing of the panic’s own is taken off');
  assert.equal(state.orders.length, 2);
  assert.equal(out.ok, false);
  assert.deepEqual(out.open, ['BTC', 'ETH']);
  assert.deepEqual(out.onBook.map((b) => [b.coin, b.state]), [['BTC', 'resting'], ['ETH', 'resting']]);
});

test('Guard and TP/SL are triggers: a refusal of theirs is never sent again on the book', async () => {
  const { t, sent } = tools();
  await t.setPositionTpsl({ coin: 'BTC', sl: 60000 });
  assert.ok(sent.filter((a) => a.type === 'order').every((a) => a.orders.every((o) => 'trigger' in o.t)));
});

/* ------------------------------------------------------------------ one fallback, the band, a part filled */

const kinds = (sent) => sent.map((a) => (a.type === 'order' ? a.orders[0].t.limit?.tif ?? 'trigger' : a.type));
const reduceOnlyLimits = (state, coin = 'BTC') => state.orders.filter((o) => o.coin === coin && o.reduceOnly && !o.isTrigger);

test('two «Close» in a row: the second takes the first fallback off before it rests — one limit on the position, never two', async () => {
  const { t, sent, state } = tools();
  const first = await t.closePosition({ coin: 'BTC' });
  assert.equal(first.onBook[0].state, 'resting');
  const firstCloid = sent[1].orders[0].c;
  const second = await t.closePosition({ coin: 'BTC' });
  assert.deepEqual(kinds(sent), ['Ioc', 'Gtc', 'Ioc', 'cancelByCloid', 'Gtc'], 'the fallback before comes off first, then the new one goes');
  assert.deepEqual(sent[3].cancels.map((c) => c.cloid), [firstCloid]);
  assert.equal(reduceOnlyLimits(state).length, 1, 'one fallback on the position');
  assert.notEqual(reduceOnlyLimits(state)[0].cloid, firstCloid);
  assert.ok(reduceOnlyLimits(state).reduce((sum, o) => sum + Number(o.sz), 0) <= REC.held, 'the reduce-only limits never ask more than the position');
  assert.equal(second.onBook[0].replaced, 1);
  assert.match(outcomeWords(second, 'close', 'BTC'), /left on the book before came off first/);
  /* A third the same: still one. */
  await t.closePosition({ coin: 'BTC' });
  assert.equal(reduceOnlyLimits(state).length, 1);
});

test('a «Close» again after the fallback filled in part: the new one is cut to what is still held', async () => {
  const { t, state } = tools();
  await t.closePosition({ coin: 'BTC' });
  /* The market met the limit for 0.0005: the position and the limit both shrank. */
  state.positions = [positionOf('BTC', 0.00074, 66000)];
  state.orders[0].sz = '0.00074';
  const again = await t.closePosition({ coin: 'BTC' });
  assert.equal(reduceOnlyLimits(state).length, 1);
  assert.equal(reduceOnlyLimits(state)[0].sz, '0.00074');
  assert.equal(again.onBook[0].size, '0.00074');
});

test('the person’s own reduce-only limit is never taken off: only the fallback this page left', async () => {
  const own = { coin: 'BTC', side: 'A', limitPx: '70000', sz: '0.0006', origSz: '0.0006', oid: 42, timestamp: 1, reduceOnly: true, orderType: 'Limit', tif: 'Gtc', isTrigger: false, triggerPx: '0.0', triggerCondition: 'N/A', isPositionTpsl: false, cloid: '0x0123456789abcdef0123456789abcdef', children: [] };
  const { t, sent, state } = tools({ orders: [own] });
  await t.closePosition({ coin: 'BTC' });
  await t.closePosition({ coin: 'BTC' });
  assert.ok(state.orders.some((o) => o.oid === 42), 'the take-profit of the person’s stays');
  assert.ok(sent.filter((a) => a.type.startsWith('cancel')).every((a) => a.cancels.every((c) => c.cloid !== own.cloid && c.o !== 42)));
});

test('a grid’s close named with its own kind of id: a second one replaces the first all the same', async () => {
  const { t, sent, state } = tools();
  const id = () => gridOperation('a1b2c3');
  await t.closePosition({ coin: 'BTC', coins: 0.001, side: 'long' }, id);
  await t.closePosition({ coin: 'BTC', coins: 0.001, side: 'long' }, id);
  assert.deepEqual(kinds(sent), ['Ioc', 'Gtc', 'Ioc', 'cancelByCloid', 'Gtc']);
  assert.equal(reduceOnlyLimits(state).length, 1);
});

test('the fallback before not taken off (no answer): nothing new goes beside it, and the line says the position is open', async () => {
  const { t, sent, state } = tools();
  await t.closePosition({ coin: 'BTC' });
  state.cancelSilent = true;
  const out = await t.closePosition({ coin: 'BTC' });
  assert.deepEqual(kinds(sent), ['Ioc', 'Gtc', 'Ioc', 'cancelByCloid']);
  assert.equal(reduceOnlyLimits(state).length, 1);
  assert.equal(out.ok, false);
  assert.equal(out.onBook[0].state, 'refused');
  assert.match(outcomeWords(out, 'close', 'BTC'), /BTC is still open/);
});

test('the cancel of the fallback before refused whole (a rate limit): the old one still rests — nothing new goes beside it', async () => {
  const { t, sent, state } = tools();
  await t.closePosition({ coin: 'BTC' });
  state.cancelAnswer = 'whole';
  const out = await t.closePosition({ coin: 'BTC' });
  assert.deepEqual(kinds(sent), ['Ioc', 'Gtc', 'Ioc', 'cancelByCloid'], 'no second limit after a cancel Hyperliquid refused as a whole');
  assert.equal(reduceOnlyLimits(state).length, 1);
  assert.equal(out.ok, false);
  assert.equal(out.onBook[0].state, 'refused');
  assert.match(outcomeWords(out, 'close', 'BTC'), /BTC is still open/);
});

test('each cancel refused by name (already cancelled or filled): nothing of the old one rests — the new one goes, one on the position', async () => {
  const { t, sent, state } = tools();
  await t.closePosition({ coin: 'BTC' });
  state.cancelAnswer = 'each';
  await t.closePosition({ coin: 'BTC' });
  assert.deepEqual(kinds(sent), ['Ioc', 'Gtc', 'Ioc', 'cancelByCloid', 'Gtc']);
  assert.equal(reduceOnlyLimits(state).length, 1);
});

test('the markets not read when the close falls back: the band is kept by the mark the position itself is valued at', async () => {
  /* The markets answer while the close is drawn up, then not: the position's value over its size is the mark. */
  const held = Number(REC.held);
  const near = tools({ positions: [{ position: { ...positionOf('BTC', held, 66000).position, positionValue: String(held * Number(REC.ctx.markPx)) } }] });
  let reads = 0;
  const info = near.io.info;
  near.io.info = async (body) => {
    if (body.type === 'metaAndAssetCtxs' && near.sent.length > 0) throw new Error('markets not read');
    if (body.type === 'metaAndAssetCtxs') reads += 1;
    return info(body);
  };
  const out = await near.t.closePosition({ coin: 'BTC' });
  assert.ok(reads > 0);
  assert.deepEqual(kinds(near.sent), ['Ioc', 'Gtc'], 'the fallback went: its band read from the position');
  assert.equal(out.onBook[0].state, 'resting');
  /* The same, the position valued 2 % above the book: further than the band — nothing goes, and the line says why. */
  const far = tools({ positions: [{ position: { ...positionOf('BTC', held, 66000).position, positionValue: String(held * 66950) } }] });
  const farInfo = far.io.info;
  far.io.info = async (body) => {
    if (body.type === 'metaAndAssetCtxs' && far.sent.length > 0) throw new Error('markets not read');
    return farInfo(body);
  };
  const none = await far.t.closePosition({ coin: 'BTC' });
  assert.deepEqual(kinds(far.sent), ['Ioc']);
  assert.equal(none.onBook[0].state, 'band');
});

test('a book further than 1 % from the mark: no order goes, and the person is told why', async () => {
  /* The mark 2 % above the book's own price: the sale would rest 2 % under it — a giveaway, not the close asked. */
  const { t, sent, state } = tools({ mark: '66950' });
  const out = await t.closePosition({ coin: 'BTC' });
  assert.deepEqual(kinds(sent), ['Ioc'], 'only the close at the market went');
  assert.equal(state.orders.length, 0);
  assert.equal(out.ok, false);
  assert.deepEqual(out.onBook.map((b) => [b.state, b.price, b.mark]), [['band', '65574', 66950]]);
  const line = outcomeWords(out, 'close', 'BTC');
  assert.match(line, /no limit on the book/);
  assert.match(line, /65574, is more than 1 % from the mark, 66950/);
  assert.match(line, /BTC is still open/);
});

test('a part fills at once: the line says what closed now and what waits on the book', async () => {
  const { t, state } = tools({ partial: 0.0005 });
  const out = await t.closePosition({ coin: 'BTC' });
  assert.deepEqual(out.onBook.map((b) => [b.state, b.filled]), [['resting', 0.0005]]);
  assert.equal(reduceOnlyLimits(state)[0].sz, '0.00074');
  const line = outcomeWords(out, 'close', 'BTC');
  assert.match(line, /it closed 0\.0005 BTC now/);
  assert.match(line, /the rest, 0\.00074 BTC, waits on the book/);
});

test('every language says the new lines, with the same placeholders', async () => {
  const { DICTIONARIES } = await import('../../../i18n/messages/index.ts');
  const en = (await import('../../../i18n/messages/en/trade.ts')).default.outcome;
  const holes = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const key of ['onBookPartial', 'onBookBand', 'onBookReplaced']) {
    for (const [lang, all] of Object.entries(DICTIONARIES)) {
      const said = all?.trade?.outcome?.[key];
      assert.equal(typeof said, 'string', `${lang}: ${key}`);
      assert.equal(holes(said), holes(en[key]), `${lang}: ${key}`);
    }
  }
});
