/**
 * Spot through the trade tools against a made-up Hyperliquid: every action the tools would sign is read here —
 * the pair's id, the side, the builder on it or not — and what is refused before anything is signed. The arithmetic is
 * the engine's (`engine/spot-order.test.mjs`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createTradeTools } from './tools.ts';

const USER = '0x00000000000000000000000000000000000000a1';
const BUILDER = '0x00000000000000000000000000000000000000b1';
const UBTC = { asset: 10_142, coin: '@142', base: 'UBTC', quote: 'USDC', szDecimals: 5 };

/** A made-up Hyperliquid: the account's spot balances, the pair's book, and every action taken, filled or resting. */
function venue(balances) {
  const sent = [];
  let oid = 100;
  let nonce = 0;
  let clock = 1_800_000_000_000;
  const level = (px) => ({ px: String(px), sz: '1', n: 1 });
  const io = {
    user: USER,
    async sign() {
      return { nonce: ++nonce, signature: { r: '0x1', s: '0x2', v: 27 } };
    },
    async post(body) {
      sent.push(body.action);
      const a = body.action;
      if (a.type === 'order') return { status: 'ok', response: { type: 'order', data: { statuses: a.orders.map((o) => (o.t.limit.tif === 'Ioc' ? { filled: { oid: ++oid, totalSz: o.s, avgPx: '100001', cloid: o.c } } : { resting: { oid: ++oid, cloid: o.c } })) } } };
      if (a.type === 'cancel') return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
      return { status: 'err', response: `unknown ${a.type}` };
    },
    async info(body) {
      if (body.type === 'spotClearinghouseState') return { balances: Object.entries(balances).map(([coin, total], token) => ({ coin, token, total: String(total), hold: '0.0', entryNtl: '0.0' })) };
      if (body.type === 'l2Book') return { coin: body.coin, time: 1, levels: [[1, 2, 3].map((n) => level(100_000 - n)), [1, 2, 3].map((n) => level(100_000 + n))] };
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

const live = { pair: UBTC, mid: 100_000 };
const made = (v, extra = {}) => createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: null, maker: null }), spot: true, ...extra });

test('spot trades only where the build names it: a tools layer made without it refuses, nothing signed', async () => {
  const v = venue({ USDC: 1_000, UBTC: 1 });
  const closed = createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: null, maker: null }) });
  assert.deepEqual((await closed.placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, live)).problems, ['NOT_ENABLED']);
  assert.equal(v.sent.length, 0);
});

test('a buy: one immediate-or-cancel order on the pair id, RXN builder at 0 — builder codes do not apply to a spot buy', async () => {
  const v = venue({ USDC: 1_000, UBTC: 0 });
  const bought = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, live);
  assert.equal(bought.ok, true, JSON.stringify(bought));
  const action = v.sent.at(-1);
  assert.equal(action.type, 'order');
  assert.equal(action.grouping, 'na');
  assert.deepEqual(action.builder, { b: BUILDER, f: 0 });
  assert.deepEqual([action.orders[0].a, action.orders[0].b, action.orders[0].r, action.orders[0].t], [10_142, true, false, { limit: { tif: 'Ioc' } }]);
  assert.ok(Number(action.orders[0].s) * Number(action.orders[0].p) <= 100 + 1e-9, 'a buy in dollars costs no more than typed');
  assert.equal(bought.quote.ryntraFee, 0);
});

test('a sale: RXN builder at its rate, 0.02 % — 0 on post-only, the builder still on it', async () => {
  const v = venue({ USDC: 0, UBTC: 0.5 });
  const t = made(v);
  const sold = await t.placeSpot({ side: 'sell', type: 'market', amount: { coins: 0.01 } }, live);
  assert.equal(sold.ok, true, JSON.stringify(sold));
  assert.deepEqual(v.sent.at(-1).builder, { b: BUILDER, f: 20 });
  assert.deepEqual([v.sent.at(-1).orders[0].b, v.sent.at(-1).orders[0].s, v.sent.at(-1).orders[0].r], [false, '0.01', false]);
  const resting = await t.placeSpot({ side: 'sell', type: 'limit', tif: 'Alo', price: 100_010, amount: { coins: 0.01 } }, live);
  assert.equal(resting.ok, true, JSON.stringify(resting));
  assert.deepEqual(v.sent.at(-1).builder, { b: BUILDER, f: 0 });
  assert.deepEqual(v.sent.at(-1).orders[0].t, { limit: { tif: 'Alo' } });
  assert.equal(v.sent.at(-1).orders[0].p, '100010');
});

test('a sale of a token not held, or of more than held, and a buy past the USDC free: refused before anything is signed', async () => {
  const v = venue({ USDC: 50, UBTC: 0 });
  const t = made(v);
  const none = await t.placeSpot({ side: 'sell', type: 'market', amount: { coins: 0.01 } }, live);
  assert.deepEqual([none.ok, none.state, none.problems], [false, 'refused', ['NO_TOKEN']]);
  const w = venue({ USDC: 50, UBTC: 0.005 });
  assert.deepEqual((await made(w).placeSpot({ side: 'sell', type: 'market', amount: { coins: 0.01 } }, live)).problems, ['NOT_ENOUGH_TOKEN']);
  assert.deepEqual((await t.placeSpot({ side: 'buy', type: 'limit', price: 100_000, amount: { coins: 0.001 } }, live)).problems, ['NOT_ENOUGH']);
  assert.equal(v.sent.length + w.sent.length, 0);
});

test("without RXN's builder paid the same order goes without it — never refused for it", async () => {
  const v = venue({ USDC: 0, UBTC: 0.5 });
  const t = made(v, { builder: () => null });
  assert.equal((await t.placeSpot({ side: 'sell', type: 'market', amount: { coins: 0.01 } }, live)).ok, true);
  assert.equal(v.sent.at(-1).builder, undefined);
  /* An approval under RXN's rate: no builder either, on a buy or a sale. */
  const low = made(venue({ USDC: 0, UBTC: 0.5 }), { builder: () => ({ address: BUILDER, approvedTenths: 10 }) });
  const sold = await low.placeSpot({ side: 'sell', type: 'market', amount: { coins: 0.01 } }, live);
  assert.equal(sold.ok, true);
  assert.equal(sold.quote.ryntraFee, 0);
});

test("the account's own spot rates price the quote; a resting spot order is cancelled by the pair's id", async () => {
  const v = venue({ USDC: 1_000, UBTC: 0 });
  const t = made(v, { spotRates: () => ({ taker: 0.0006, maker: 0.0003 }) });
  const bought = await t.placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, live);
  assert.equal(bought.quote.hyperliquidRate, 0.0006);
  const out = await t.cancelSpot({ coin: '@142', asset: 10_142, oid: 7 });
  assert.equal(out.ok, true);
  assert.deepEqual(v.sent.at(-1), { type: 'cancel', cancels: [{ a: 10_142, o: 7 }] });
});

test('a spot buy asks the account’s day limit first; a sale adds no risk', () => {
  const text = readFileSync(new URL('./spot.ts', import.meta.url), 'utf8');
  assert.match(text, /deps\.dayGate\(\{ opens: buying, valueUsd: quote\.notional, leverage: null, order: \{ kind: 'spot', coin: pair\.coin, side: request\.side, size: quote\.sizeNumber, price: quote\.average \?\? Number\(quote\.price\) \}, moved: live\.moved === true \}\)/);
  assert.match(text, /if \(outcome\.state === 'refused'\) gate\.release\(\);/, "stopped before signing: the page's hold let go");
  assert.match(readFileSync(new URL('./tools.ts', import.meta.url), 'utf8'), /\.\.\.spotTools\(\{ on: options\.spot === true, .*dayGate: \(action\) => day\.gated\(action\)/);
});
