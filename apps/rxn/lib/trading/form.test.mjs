import { test } from 'node:test';
import assert from 'node:assert/strict';

import { consentMissing, distance, dollars, FORM_DEFAULT, honestLine, leverageOf, missingWord, needsConsent, noteOn, percent, pickedSide, requestOf, tradeLeverage, twapRequestOf, typed, typing } from './form.ts';
import { quoteOrder } from './tools/quote.ts';
import { parseMarkets } from '../../engine/info.ts';

const BTC = parseMarkets([{ universe: [{ name: 'BTC', szDecimals: 5, maxLeverage: 40 }] }, [{ markPx: '100000', midPx: '100000', oraclePx: '100000', funding: '0.0000125', openInterest: '1', prevDayPx: '1', dayNtlVlm: '1' }]])[0];
const BOOK = { bids: [{ price: 99_999, size: 10 }], asks: [{ price: 100_001, size: 10 }] };

test('numbers as typed: a comma or a point, nothing else', () => {
  assert.equal(typed('12,5'), 12.5);
  assert.equal(typed(' 1 000.5 '), 1000.5);
  assert.equal(typed('.5'), 0.5);
  assert.equal(typed('5.'), 5);
  assert.equal(typed('abc'), null);
  assert.equal(typed(''), null);
  assert.equal(typing('1a2.3.4'), '12.34');
});

test('leverage: 2× until chosen, up to the market’s own maximum; consent above 20×', () => {
  assert.equal(leverageOf({ leverage: null }, { coin: 'BTC', maxLeverage: 40 }), 2);
  assert.equal(leverageOf({ leverage: 40 }, { coin: 'BTC', maxLeverage: 40 }), 40, 'BTC at Hyperliquid’s 40×, no ceiling of RXN’s');
  assert.equal(leverageOf({ leverage: 50 }, { coin: 'BTC', maxLeverage: 40 }), 40);
  assert.equal(leverageOf({ leverage: 25 }, { coin: 'DOGE', maxLeverage: 20 }), 20);
  assert.equal(leverageOf({ leverage: 10 }, { coin: 'DOGE', maxLeverage: 3 }), 3);
  assert.equal(needsConsent(20), false);
  assert.equal(needsConsent(21), true);
  assert.equal(consentMissing({ leverage: 40, reduceOnly: false }, false), true, 'from the chart or the book too: 40× without the word does not go');
  assert.equal(consentMissing({ leverage: 40, reduceOnly: false }, true), false);
  assert.equal(consentMissing({ leverage: 40, reduceOnly: true }, false), false, 'what only reduces never waits on it');
  assert.equal(consentMissing({ leverage: 20, reduceOnly: false }, false), false);
  assert.equal(tradeLeverage({ leverage: 2 }, { coin: 'BTC', maxLeverage: 40 }, { leverage: 10 }), 10, 'a held position’s own leverage');
  assert.equal(tradeLeverage({ leverage: 2 }, { coin: 'BTC', maxLeverage: 40 }, null), 2);
});

test('the request: each kind with only the prices it needs; TP and SL ride when switched on, always with risk sizing', () => {
  const market = requestOf({ ...FORM_DEFAULT, amount: '50' }, 'BTC', 'long', 5);
  assert.deepEqual(market, { coin: 'BTC', side: 'long', type: 'market', tif: undefined, size: { margin: 50 }, price: null, trigger: null, stopMarket: true, tp: null, sl: null, reduceOnly: false, leverage: 5, margin: 'isolated' });
  const limit = requestOf({ ...FORM_DEFAULT, kind: 'limit', tif: 'Alo', price: '99000', amount: '0.01', unit: 'coins', tpsl: true, tp: '105000', sl: '98000' }, 'BTC', 'long', 3);
  assert.deepEqual([limit.type, limit.tif, limit.price, limit.size, limit.tp, limit.sl], ['limit', 'Alo', 99_000, { coins: 0.01 }, 105_000, 98_000]);
  const stop = requestOf({ ...FORM_DEFAULT, kind: 'stop', trigger: '101000', stopMarket: false, price: '101500', amount: '20' }, 'BTC', 'long', 2);
  assert.deepEqual([stop.trigger, stop.price, stop.stopMarket], [101_000, 101_500, false]);
  const risk = requestOf({ ...FORM_DEFAULT, unit: 'risk', amount: '10', sl: '99000' }, 'BTC', 'long', 10);
  assert.deepEqual([risk.size, risk.sl], [{ risk: 10 }, 99_000]);
  const reduce = requestOf({ ...FORM_DEFAULT, amount: '10', reduceOnly: true, tpsl: true, tp: '1', sl: '2' }, 'BTC', 'short', 2);
  assert.deepEqual([reduce.tp, reduce.sl], [null, null], 'an order that only reduces carries no TP or SL of its own');
  assert.equal(requestOf({ ...FORM_DEFAULT, amount: '' }, 'BTC', 'long', 2), null);
  assert.equal(requestOf({ ...FORM_DEFAULT, kind: 'twap', amount: '5' }, 'BTC', 'long', 2), null);
});

test('the TWAP request: dollars over whole minutes', () => {
  assert.deepEqual(twapRequestOf({ ...FORM_DEFAULT, kind: 'twap', twapUsd: '150', twapMinutes: 30 }, 'BTC', 'short', 3), { coin: 'BTC', side: 'short', size: { usd: 150 }, minutes: 30, randomize: false, reduceOnly: false, leverage: 3, margin: 'isolated' });
  assert.equal(twapRequestOf({ ...FORM_DEFAULT, kind: 'twap', twapUsd: 'x' }, 'BTC', 'short', 3), null);
});

test('the one line before the button: both fees, the liquidation’s distance, what is at risk', () => {
  const quote = quoteOrder({ request: requestOf({ ...FORM_DEFAULT, amount: '100' }, 'BTC', 'long', 5), market: BTC, account: null, rates: { taker: 0.00045, maker: 0.00015, builderRides: true }, book: BOOK });
  const line = honestLine(quote);
  assert.match(line.fee, /^\$0\.\d{3}$/);
  assert.match(line.liquidation, /^1\d\.\d%$/);
  assert.equal(line.riskKind, 'margin');
  assert.equal(line.risk, dollars(quote.ticket.total));
});

test('words of the line: dollars, percents, distances; a pick on the book rests on the side it was picked from', () => {
  assert.equal(dollars(0.0812), '$0.081');
  assert.equal(dollars(1204.5), '$1,204.50');
  assert.equal(dollars(-3), '−$3.00');
  assert.equal(dollars(null), '—');
  assert.equal(percent(0.1925), '19.3%');
  assert.equal(distance(102_000, 100_000), '+2.00%');
  assert.equal(distance(99_000, 100_000), '−1.00%');
  assert.equal(distance(null, 1), null);
  assert.equal(pickedSide('bid'), 'long');
  assert.equal(pickedSide('ask'), 'short');
});

test('the button says the next field the ticket waits for, in order, and nothing once they are filled', () => {
  const form = (patch) => ({ ...FORM_DEFAULT, ...patch });
  assert.equal(missingWord(form({ unit: 'margin', amount: '' })), 'Enter amount');
  assert.equal(missingWord(form({ unit: 'coins', amount: '' })), 'Enter a size');
  assert.equal(missingWord(form({ unit: 'risk', amount: '' })), 'Enter what you can lose');
  assert.equal(missingWord(form({ unit: 'margin', amount: '0' })), 'Enter amount');
  assert.equal(missingWord(form({ unit: 'margin', amount: '10' })), null);
  assert.equal(missingWord(form({ kind: 'limit', price: '', amount: '10' })), 'Enter a price');
  assert.equal(missingWord(form({ kind: 'stop', trigger: '', amount: '10' })), 'Enter a trigger');
  assert.equal(missingWord(form({ kind: 'stop', trigger: '100', stopMarket: false, price: '', amount: '10' })), 'Enter a limit');
  assert.equal(missingWord(form({ kind: 'stop', trigger: '100', stopMarket: true, amount: '10' })), null);
  assert.equal(missingWord(form({ unit: 'risk', amount: '5', sl: '' })), 'Enter a stop-loss');
  assert.equal(missingWord(form({ unit: 'risk', amount: '5', sl: '90' })), null);
  assert.equal(missingWord(form({ unit: 'risk', amount: '5', sl: '', reduceOnly: true })), null, 'a reduce-only order has no stop of its own');
  assert.equal(missingWord(form({ kind: 'twap', twapUsd: '' })), 'Enter the total');
  assert.equal(missingWord(form({ kind: 'twap', twapUsd: '100' })), null);
});

test('a note about a market stays off another market’s ticket; a note about no market stands anywhere', () => {
  const closed = { text: 'Closed 0.74 JPY at 157.410', ok: true, coin: 'xyz:JPY' };
  assert.equal(noteOn(closed, 'RUNE'), null);
  assert.equal(noteOn(closed, 'xyz:JPY'), closed);
  const general = { text: 'Trading is on.', ok: true };
  assert.equal(noteOn(general, 'RUNE'), general);
  assert.equal(noteOn(null, 'RUNE'), null);
});
