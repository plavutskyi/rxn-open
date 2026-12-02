/*
 * A chase sized by margin and the person's rules: the rules and the ticket's line count the order at the price
 * it was quoted at — the ticket's chase price, a key's middle — while its first order rests at the bid or the ask, where
 * the same margin buys more coins. The first order carries the coins the rules saw at most (`firstSizeWithin`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parseMarkets } from '../../../engine/info.ts';
import { firstSizeWithin } from './chase.ts';
import { atHeldTerms, quoteOrder } from '../tools/quote.ts';

const META = [
  { universe: [{ name: 'ETH', szDecimals: 4, maxLeverage: 25 }] },
  [{ markPx: '4000', midPx: '4000', oraclePx: '4000', funding: '0.0000125', openInterest: '1000', prevDayPx: '3900', dayNtlVlm: '500000000' }],
];
const ETH = parseMarkets(META)[0];
const RATES = { taker: 0.00045, maker: 0.00015, builderRides: true };
/* A wide book, so the half-spread is plain: the middle at 4000, the bid at 3990. */
const MID = 4000;
const BID = 3990;

const position = (size) => ({ coin: 'ETH', size, entry: 4100, value: Math.abs(size) * MID, pnl: 0, liquidation: null, margin: (Math.abs(size) * MID) / 5, leverage: { type: 'isolated', value: 5 }, roe: 0, fundingPaid: 0 });
const accountHolding = (size) => ({ accountValue: 10_000, withdrawable: 5_000, positions: [position(size)], crossValue: null, crossMaintenance: null });
const coinsOf = (request, account) => quoteOrder({ request: atHeldTerms(request, account), market: ETH, account, rates: RATES, book: null }).ticket;

/* A long chase by margin, as a key starts it: quoted at the middle; its first order at the bid. */
const chase = { coin: 'ETH', side: 'long', type: 'limit', tif: 'Alo', price: MID, size: { margin: 200 }, leverage: 5, margin: 'isolated', reduceOnly: false, algo: true };

test('a chase by margin buys more at the bid than at the middle it was asked at: the first order keeps the coins asked', () => {
  const asked = coinsOf(chase, null).sizeNumber;
  const atBid = coinsOf({ ...chase, price: BID }, null).sizeNumber;
  assert.ok(asked > 0);
  assert.ok(atBid > asked, `${atBid} at the bid, ${asked} at the middle`);
  assert.deepEqual(firstSizeWithin(chase.size, asked, atBid), { coins: asked });
  /* At a higher first price the margin buys fewer coins: the size stays as typed, within what was asked. */
  assert.deepEqual(firstSizeWithin(chase.size, asked, asked - 0.0001), chase.size);
  /* A size in coins is the size as typed, whatever the price. */
  assert.deepEqual(firstSizeWithin({ coins: 0.3 }, asked, atBid), { coins: 0.3 });
  /* Nothing counted (no market, no price): the size as typed. */
  assert.deepEqual(firstSizeWithin(chase.size, 0, atBid), chase.size);
});

test('a chase that closes a short at the middle never flips it by a crumb at the bid', () => {
  const asked = coinsOf(chase, null).sizeNumber;
  const short = accountHolding(-asked);
  const atMid = coinsOf(chase, short);
  /* The rules saw a close: nothing of it opens, so «Plan only» lets it go as a way out. */
  assert.equal(atMid.opening, 0);
  /* Sent as typed at the bid, the same margin would open a long past the short: the flip the rules never saw. */
  const uncapped = coinsOf({ ...chase, price: BID }, short);
  assert.ok(uncapped.opening > 0, 'as typed, the first order at the bid flips the position');
  /* The first order as the chase now sends it: the coins asked, a close and nothing more. */
  const size = firstSizeWithin(chase.size, atMid.sizeNumber, uncapped.sizeNumber);
  const sent = coinsOf({ ...chase, price: BID, size }, short);
  assert.equal(sent.sizeNumber, asked);
  assert.equal(sent.opening, 0);
  assert.equal(sent.flips, false);
});

test('a chase sized to its plan stays within the plan’s size at the bid', () => {
  /* «Plan only» lets an order of at most the plan's size, half a lot of room: the first order is held to what was asked. */
  const plan = { size: coinsOf(chase, null).sizeNumber, lot: 0.0001 };
  const atBid = coinsOf({ ...chase, price: BID }, null).sizeNumber;
  assert.ok(atBid > plan.size + plan.lot / 2, 'as typed, the first order is larger than the plan');
  const size = firstSizeWithin(chase.size, plan.size, atBid);
  assert.ok(coinsOf({ ...chase, price: BID, size }, null).sizeNumber <= plan.size + plan.lot / 2);
});
