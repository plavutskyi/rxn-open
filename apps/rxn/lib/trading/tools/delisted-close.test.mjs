/**
 * A market its venue delisted takes no order, but a position the venue still holds there stays the person's to close:
 * `closePosition` names it on the market's own entry in the venue's answer, reduce-only — and nothing else ever does.
 * The dex's answer as recorded (`engine/fixtures/meta-xyz.json`: `xyz:OLDCO` delisted).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseDexMarkets, perpAssetId } from '../../../engine/dexes.ts';
import { parseMarkets } from '../../../engine/info.ts';
import { createTradeTools } from './tools.ts';

const META_XYZ = JSON.parse(readFileSync(new URL('../../../engine/fixtures/meta-xyz.json', import.meta.url), 'utf8'));
const META_MAIN = JSON.parse(readFileSync(new URL('../../../engine/fixtures/meta-main.json', import.meta.url), 'utf8'));
const USER = '0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7';
const XYZ = { name: 'xyz', fullName: 'XYZ', deployer: `0x${'8'.repeat(40)}`, oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [] };
const positionOf = (coin, szi, entry) => ({ position: { coin, szi: String(szi), entryPx: String(entry), positionValue: String(Math.abs(szi) * entry), unrealizedPnl: '0', liquidationPx: null, marginUsed: '1', leverage: { type: 'isolated', value: 3 }, returnOnEquity: '0', cumFunding: { sinceOpen: '0' } } });
const account = (positions) => ({ marginSummary: { accountValue: '500' }, crossMarginSummary: { accountValue: '500' }, crossMaintenanceMarginUsed: '0', withdrawable: '500', assetPositions: positions, time: 1_800_000_000_000 });

/** Hyperliquid as the recorded answers stand: one HIP-3 dex, its delisted market among its list; orders that take fill. */
function venue({ positions = [], mainPositions = [] } = {}) {
  const sent = [];
  let nonce = 0;
  let clock = 1_800_000_000_000;
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      return { nonce: ++nonce, signature: { r: '0x1', s: '0x2', v: 27 }, expiresAfter };
    },
    async post(body) {
      sent.push(body.action);
      if (body.action.type !== 'order') return { status: 'ok', response: { type: 'default' } };
      return { status: 'ok', response: { type: 'order', data: { statuses: body.action.orders.map((o, i) => ({ filled: { oid: 9_000 + i, totalSz: o.s, avgPx: o.p, cloid: o.c } })) } } };
    },
    async info(body) {
      if (body.type === 'perpDexs') return [null, XYZ];
      if (body.type === 'metaAndAssetCtxs') return body.dex === 'xyz' ? META_XYZ : META_MAIN;
      if (body.type === 'clearinghouseState') return account(body.dex === 'xyz' ? positions : mainPositions);
      if (body.type === 'frontendOpenOrders' || body.type === 'twapHistory') return [];
      if (body.type === 'userAbstraction') return 'default';
      if (body.type === 'orderStatus') return { status: 'unknownOid' };
      return null;
    },
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent };
}

test('a delisted market is read only where asked, and marked: no list of markets holds it', () => {
  assert.equal(parseDexMarkets(META_XYZ, { index: 1, name: 'xyz' }).some((m) => m.coin === 'xyz:OLDCO'), false, 'the lists orders are named on leave it out, as before');
  const all = parseDexMarkets(META_XYZ, { index: 1, name: 'xyz' }, { delisted: true });
  const old = all.find((m) => m.coin === 'xyz:OLDCO');
  assert.equal(old.delisted, true);
  assert.equal(old.asset, perpAssetId(1, META_XYZ[0].universe.findIndex((u) => u.name === 'xyz:OLDCO')), 'its id by its own place in the venue’s list');
  assert.equal(all.filter((m) => m.delisted).length, 1, 'only it is marked');
  assert.equal(parseMarkets(META_MAIN, { delisted: true }).find((m) => m.coin === 'MATIC').delisted, true);
  assert.equal(parseMarkets(META_MAIN).some((m) => m.coin === 'MATIC'), false);
});

test('a position the venue still holds on a delisted market closes on its own entry: reduce-only, the whole of it', async () => {
  const v = venue({ positions: [positionOf('xyz:OLDCO', 4, 22)] });
  const t = createTradeTools({ io: v.io, dexes: () => ['xyz'] });
  const out = await t.closePosition({ coin: 'xyz:OLDCO' });
  assert.equal(out.ok, true, JSON.stringify(out));
  const order = v.sent.find((a) => a.type === 'order');
  const at = META_XYZ[0].universe.findIndex((u) => u.name === 'xyz:OLDCO');
  assert.equal(order.orders[0].a, perpAssetId(1, at), 'named on the delisted market’s own id');
  assert.deepEqual([order.orders[0].r, order.orders[0].b, order.orders[0].s], [true, false, '4'], 'a sale of what it holds, reduce-only');
});

test('nothing but a close of a held position names a delisted market: no position — no market', async () => {
  const v = venue();
  const t = createTradeTools({ io: v.io, dexes: () => ['xyz'] });
  assert.deepEqual((await t.closePosition({ coin: 'xyz:OLDCO' })).problems, ['NO_MARKET']);
  assert.equal(v.sent.length, 0, 'nothing signed');
  assert.equal((await t.reads.markets('xyz')).some((m) => m.coin === 'xyz:OLDCO'), false, 'the tools’ own list still leaves it out');
});

test('a close on a delisted market carries no fee of RXN’s: the way out of a market that no longer trades — a live market’s close keeps its builder', async () => {
  const BUILDER = `0x${'b'.repeat(40)}`;
  const v = venue({ positions: [positionOf('xyz:OLDCO', 4, 22), positionOf('xyz:TSLA', 2, 100)] });
  const t = createTradeTools({ io: v.io, dexes: () => ['xyz'], builder: () => ({ address: BUILDER, approvedTenths: 50 }) });
  const out = await t.closePosition({ coin: 'xyz:OLDCO' });
  assert.equal(out.ok, true, JSON.stringify(out));
  const orders = v.sent.filter((a) => a.type === 'order');
  assert.equal(orders.length, 1, 'one try: nothing for the venue to refuse for a builder');
  assert.equal(orders[0].builder, undefined, 'no builder on the delisted market’s close');
  assert.deepEqual([orders[0].orders[0].r, orders[0].orders[0].s], [true, '4'], 'reduce-only, the whole of it, as before');
  assert.equal(v.sent.some((a) => a.type === 'approveBuilderFee'), false, 'and no approval asked for it');
  // The same account's close of a market that trades: RXN's builder rides, at the close's own rate.
  const live = await t.closePosition({ coin: 'xyz:TSLA' });
  assert.equal(live.ok, true, JSON.stringify(live));
  const tsla = v.sent.filter((a) => a.type === 'order').at(-1);
  assert.equal(tsla.builder?.b, BUILDER, 'a live market’s close keeps the builder');
});
