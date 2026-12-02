/**
 * Spot's trades in the portfolio's record: beside the perps' only in a build with spot in the ticket; each fill
 * named by its pair, both fees in dollars, no closed result.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readTrades } from './read.ts';
import { spotTradeRows, withSpotTrades } from './view.ts';

const SPOT_LIST = [
  { tokens: [{ index: 0, name: 'USDC', szDecimals: 8, weiDecimals: 8 }, { index: 197, name: 'UBTC', szDecimals: 5, weiDecimals: 10 }], universe: [{ name: '@142', tokens: [197, 0], index: 142 }] },
  [{ coin: '@142', markPx: '100000', midPx: '100000', prevDayPx: '99000', dayNtlVlm: '1000000' }],
];
const FILLS = [
  { coin: 'BTC', px: '100000', sz: '0.001', side: 'B', time: 3, dir: 'Open Long', fee: '0.045', builderFee: '0.02', feeToken: 'USDC', closedPnl: '0', oid: 1, tid: 1, hash: '0x1' },
  { coin: '@142', px: '100100', sz: '0.001', side: 'A', time: 2, dir: 'Sell', fee: '0.09009', builderFee: '0.02002', feeToken: 'USDC', closedPnl: '0', oid: 2, tid: 2, hash: '0x2' },
  { coin: '@142', px: '100000', sz: '0.001', side: 'B', time: 1, dir: 'Buy', fee: '0.0000007', builderFee: '0', feeToken: 'UBTC', closedPnl: '0', oid: 3, tid: 3, hash: '0x3' },
];

/** A made-up Hyperliquid info endpoint: the fills and the spot list. */
const venue = async (_url, init) => {
  const body = JSON.parse(init.body);
  const answer = body.type === 'userFills' ? FILLS : body.type === 'spotMetaAndAssetCtxs' ? SPOT_LIST : null;
  return new Response(JSON.stringify(answer), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

test('without spot in the ticket the record is the perps’ alone, as it was', async () => {
  const rows = await readTrades('0x00000000000000000000000000000000000000a1', venue, false);
  assert.deepEqual(rows.map((r) => r.coin), ['BTC']);
});

test('with it, spot’s trades stand beside the perps’: the pair’s name, both fees in dollars, newest first', async () => {
  const rows = await readTrades('0x00000000000000000000000000000000000000a1', venue, true);
  assert.deepEqual(rows.map((r) => [r.coin, r.direction, r.side]), [['BTC', 'Open Long', 'buy'], ['UBTC/USDC', 'Sell', 'sell'], ['UBTC/USDC', 'Buy', 'buy']]);
  const [, sale, buy] = rows;
  assert.ok(Math.abs(sale.fee - 0.09009) < 1e-9, 'Hyperliquid’s and RXN’s together, as the perps’ rows');
  assert.ok(Math.abs(buy.fee - 0.07) < 1e-9, 'a buy’s fee in coins, at the fill’s price');
  assert.equal(sale.pnl, 0);
});

test('a fill read twice is one row', () => {
  const row = spotTradeRows([{ coin: '@142', pair: 'UBTC/USDC', base: 'UBTC', quote: 'USDC', time: 5, side: 'buy', price: 1, size: 10, value: 10, feeToken: 'UBTC', fee: 0.007, builderFee: 0, feeUsd: 0.007, builderFeeUsd: 0, orderId: 9, tradeId: 9, hash: '0x9', cloid: null }]);
  assert.equal(withSpotTrades(row, row).length, 1);
});
