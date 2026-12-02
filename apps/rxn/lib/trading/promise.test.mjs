// The ticket's promise at the press is the ticket's own full price — the same order, the same book, the same rates
// — kept in basis points of the size at the price it counts from, with the quote's liquidation.
import assert from 'node:assert/strict';
import test from 'node:test';

import { HYPERLIQUID_BASE_TAKER_RATE } from '../../engine/market.ts';
import { promisedAt, receiptOf } from '../../engine/receipt.ts';
import { HYPERLIQUID_BASE_MAKER_RATE, ryntraTenthsFor } from '../../engine/ticket.ts';
import { orderFullPrice } from './full-price.ts';
import { livePromise, passiveRequest, pricedOf, sendWithPromise } from './promise.ts';
import { passivePrice } from '../../engine/smart-order.ts';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const OWNER = '0x1111111111111111111111111111111111111111';
const ID = '0x8f2a0c11223344556677889900aabb00';
const NOW = Date.parse('2026-11-07T12:00:00Z');

const market = { asset: 0, coin: 'BTC', szDecimals: 5, maxLeverage: 40, tiers: null, isolatedOnly: false, mark: 100_000, mid: 100_000, oracle: 100_000, change24h: 0, volume24h: 1e9, openInterestUsd: 1e9, fundingHourly: 0.00001 };
const book = {
  time: NOW - 1_000,
  bids: [
    { price: 99_990, size: 0.5 },
    { price: 99_980, size: 1 },
  ],
  asks: [
    { price: 100_010, size: 0.005 },
    { price: 100_020, size: 1 },
  ],
};
const request = (over = {}) => ({ coin: 'BTC', side: 'long', type: 'market', size: { coins: 0.01 }, leverage: 10, margin: 'isolated', ...over });
const input = (over = {}) => ({ id: ID, alt: [], owner: OWNER, request: request(), market, account: null, taker: null, maker: null, builderRides: true, builderCounted: true, book, at: NOW, ...over });

/* The ticket's own rates for a market order here: Hyperliquid's base, RXN's order rate. */
const RATES = { takerRate: HYPERLIQUID_BASE_TAKER_RATE, makerRate: HYPERLIQUID_BASE_MAKER_RATE, rxnRate: ryntraTenthsFor('market', 'Ioc') / 100_000, rxnMarketRate: ryntraTenthsFor('market', 'Ioc') / 100_000 };

test('a market order: the promise is the ticket\'s full price on the same book, counted from the middle', () => {
  const p = livePromise(input());
  const full = orderFullPrice(pricedOf(request(), 0.01, 100_000, 5), book, RATES);
  assert.equal(full.ok, true);
  assert.equal(p.id, ID);
  assert.equal(p.place, 'live');
  assert.equal(p.account, OWNER);
  assert.equal(p.coins, 0.01);
  assert.equal(p.ref, full.mid);
  close(p.average, full.average);
  close(p.slippageBps, full.slippageBps);
  close(p.exchangeBps, full.exchangeBps);
  close(p.rxnBps, full.rxnBps);
  assert.equal(p.taken, 1);
  assert.equal(p.rests, false);
  assert.equal(p.state, 'sent');
  assert.ok(p.liquidation > 0 && p.liquidation < 100_000, 'a long at 10× is liquidated below');
  // Its dollars at the size sent are the ticket's «All-in».
  close(promisedAt(p, p.coins).allInUsd, full.allInUsd);
});

test('a resting limit and post-only pay the maker; a stop is counted from its trigger; RXN unpaid counts none', () => {
  const limit = livePromise(input({ request: request({ type: 'limit', tif: 'Alo', price: 99_900 }) }));
  assert.equal(limit.rests, true);
  assert.equal(limit.taken, 0);
  close(limit.exchangeBps, HYPERLIQUID_BASE_MAKER_RATE * 99_900 / 100_000 * 10_000);
  const stop = livePromise(input({ request: request({ type: 'stop', side: 'short', trigger: 98_000 }) }));
  assert.equal(stop.ref, 98_000);
  assert.ok(stop.average < 98_000, 'a sell stop fills under its trigger by the book\'s walk');
  assert.equal(livePromise(input({ builderCounted: false })).rxnBps, 0);
});

test('no book or a stale one: no full price is made up — the fees alone, at the dearer rate', () => {
  for (const b of [null, { ...book, time: NOW - 31_000 }]) {
    const p = livePromise(input({ book: b }));
    assert.equal(p.average, null);
    assert.equal(p.slippageBps, null);
    close(p.exchangeBps, HYPERLIQUID_BASE_TAKER_RATE * 10_000);
    assert.equal(p.ref, 100_000, 'the middle the market says');
  }
});

test('an algorithm\'s order keeps no promise; with TP and SL the exits\' id rides beside the order\'s', () => {
  assert.equal(livePromise(input({ request: request({ algo: true }) })), null);
  const exits = '0x72786E6578697473111111111111110' + '0';
  const p = livePromise(input({ alt: [exits], request: request({ tp: 110_000, sl: 95_000 }) }));
  assert.deepEqual(p.alt, [exits.toLowerCase()]);
});

test('set against fills at the promised average and fees: as promised', () => {
  const p = { ...livePromise(input()), state: 'placed' };
  const cost = promisedAt(p, p.coins);
  const fill = { key: ID, coin: 'BTC', time: NOW + 500, price: p.average, size: 0.01, side: 'buy', fee: cost.exchangeUsd, builderFee: cost.rxnUsd, closedPnl: 0, crossed: true, by: null };
  const r = receiptOf({ key: ID, place: 'live', promise: p, fills: [fill], now: NOW + 1_000 });
  assert.deepEqual(r.causes, [{ kind: 'same' }]);
});

test('the promise is never in the order\'s way: one that throws, or a device that keeps nothing, and the order still goes', async () => {
  const sent = [];
  const outcome = { ok: true, state: 'confirmed', id: ID, quote: { ticket: { sizeNumber: 0.0099 } } };
  const send = async (promise) => {
    sent.push(promise);
    return outcome;
  };
  // Counting the promise throws: the order goes without one, with no id of the promise's.
  assert.equal(await sendWithPromise({ make: () => { throw new Error('boom'); }, keep: () => assert.fail('nothing to keep'), settle: () => assert.fail('nothing to settle'), send }), outcome);
  assert.equal(sent.pop(), null);
  // Keeping it throws (no storage): the order goes, unpromised.
  assert.equal(await sendWithPromise({ make: () => livePromise(input()), keep: () => { throw new Error('quota'); }, settle: () => {}, send }), outcome);
  assert.equal(sent.pop(), null);
  // Settling throws: the order's answer stands.
  assert.equal(await sendWithPromise({ make: () => livePromise(input()), keep: () => {}, settle: () => { throw new Error('quota'); }, send }), outcome);
  assert.equal(sent.pop()?.id, ID, 'the order went under the promise\'s id');
});

test('the answer settles the promise: taken at the size the tools sent; turned away — gone; a silence — still «sent»', async () => {
  const settled = [];
  const run = (state) => sendWithPromise({ make: () => livePromise(input()), keep: () => {}, settle: (id, answer) => settled.push([id, answer]), send: async () => ({ ok: state === 'confirmed', state, id: ID, quote: { ticket: { sizeNumber: 0.0099 } } }) });
  await run('confirmed');
  assert.deepEqual(settled.pop(), [ID, { ok: true, id: ID, answered: true, coins: 0.0099 }]);
  for (const state of ['refused', 'rejected', 'expired']) {
    await run(state);
    assert.equal(settled.pop()[1].ok, false, state);
  }
  for (const state of ['sent', 'unknown']) {
    await run(state);
    assert.deepEqual(settled.pop()[1], { ok: true, id: ID, answered: false, coins: 0.0099 }, state);
  }
  // What throws never reached Hyperliquid: the promise goes, the error goes on.
  await assert.rejects(sendWithPromise({ make: () => livePromise(input()), keep: () => {}, settle: (id, answer) => settled.push([id, answer]), send: async () => { throw new Error('wallet'); } }), /wallet/);
  assert.equal(settled.pop()[1].ok, false);
});

test('the smart order\'s Passive is promised at the price the tools send it at — the same top, the same middle — never a tick off', () => {
  const rest = { bid: 99_990, ask: 100_010 };
  const passive = request({ type: 'limit', tif: 'Alo', price: 99_000 });
  const sent = passiveRequest(passive, rest, market);
  assert.equal(sent.price, passivePrice('long', rest.bid, rest.ask, market.mid, market.szDecimals), 'tools.placeOrder\'s own repricing');
  const p = livePromise(input({ request: sent }));
  assert.equal(p.average, sent.price, 'it rests at that price: no «book moved» by a tick');
  assert.equal(p.taken, 0);
  // What the tools refuse with `rest`, no promise is made for.
  assert.equal(passiveRequest(request({ type: 'limit', tif: 'Gtc', price: 99_000 }), rest, market), null);
  assert.equal(passiveRequest(passive, { bid: 0, ask: 100_010 }, market), null);
});
