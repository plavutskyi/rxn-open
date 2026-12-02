/**
 * The bots' rates and the ticket's are one reading: `engine/bot-rates.ts` carries nothing of the ticket so
 * Practice reaches no signing, and these tests hold the two copies together — Hyperliquid's own rate on a market
 * (`venueRateOn` ↔ `hyperliquidRateOn`) and RXN's tenths of a bp (`botTenths` ↔ the ticket's and the algorithms').
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { botTenths, venueRateOn } from '../../../engine/bot-rates.ts';
import { ryntraTenthsFor } from '../../../engine/ticket.ts';
import { algoPassiveTenths } from '../algo/fee.ts';
import { hyperliquidRateOn } from './quote.ts';

const RATES = [-0.0002, -0.00002, 0, 0.00001, 0.00015, 0.00024, 0.00045, 0.0007];
const COINS = ['BTC', 'xyz:TSLA', 'flx:GOLD'];
const GROWTH = [true, false, undefined];
const SCALES = [undefined, null, -1, 0, 0.25, 1, 1.5, 3];

test('venueRateOn ↔ hyperliquidRateOn: the same rate on every market, growth mode or not, every deployer share, a rebate too', () => {
  let n = 0;
  for (const rate of RATES)
    for (const coin of COINS)
      for (const growth of GROWTH)
        for (const feeScale of SCALES) {
          const market = { coin, ...(growth === undefined ? {} : { growth }), ...(feeScale === undefined ? {} : { feeScale }) };
          assert.equal(venueRateOn(rate, market), hyperliquidRateOn(rate, market), JSON.stringify({ rate, ...market }));
          n += 1;
        }
  assert.equal(n, RATES.length * COINS.length * GROWTH.length * SCALES.length);
  /* Read off Hyperliquid's own fills on 01.11, as both say. */
  assert.ok(Math.abs(venueRateOn(0.00045, { coin: 'xyz:TSLA', growth: true, feeScale: 1 }) - 0.00009) < 1e-12);
  assert.ok(Math.abs(hyperliquidRateOn(0.00015, { coin: 'xyz:GOLD', feeScale: 1 }) - 0.0003) < 1e-12);
});

test("RXN's rate on a bot's order is the ticket's and the algorithms' — the live executor's builder fee and its signer read the same", () => {
  for (const growth of [false, true]) {
    assert.equal(botTenths('ioc', growth), ryntraTenthsFor('market', 'Ioc', growth), `a taker, growth ${growth}`);
    assert.equal(botTenths('alo', growth), algoPassiveTenths(growth), `post-only, growth ${growth}`);
  }
});
