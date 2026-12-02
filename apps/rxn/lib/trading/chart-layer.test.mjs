import { test } from 'node:test';
import assert from 'node:assert/strict';

import { actionOf, coinsOf, draftField, draftLinesOf, layerStateOf, newOrdersOf, orderLinesOf } from './chart-layer.ts';
import { FORM_DEFAULT } from './form.ts';

const CLOID = '0x1234567890abcdef1234567890abcd01';
const order = (over) => ({ oid: 1, cloid: null, coin: 'BTC', side: 'buy', type: 'limit', limitPrice: 99_000, triggerPrice: null, triggerCondition: null, size: 0.002, originalSize: 0.002, reduceOnly: false, tif: 'Gtc', positionTpsl: false, time: 1, ...over });
const POSITION = { coin: 'BTC', size: 0.003, entry: 100_000, value: 300, pnl: 1.5, liquidation: 81_000, margin: 60, leverage: { type: 'isolated', value: 5 }, roe: 0.025, fundingPaid: 0.01 };
const INSTRUMENT = { id: 'BTC', kind: 'perp', trading_basis: { kind: 'last', measure: 'price', in: 'USD' } };

test('orders as the chart’s lines: a limit, an entry stop, a stop-loss and a take-profit; the trailing stop stays off', () => {
  const lines = orderLinesOf(
    [
      order({ oid: 1, cloid: CLOID }),
      order({ oid: 2, type: 'stopMarket', side: 'buy', triggerPrice: 101_000, limitPrice: 111_100, tif: null }),
      order({ oid: 3, type: 'stopMarket', side: 'sell', reduceOnly: true, triggerPrice: 95_000, limitPrice: 85_500, size: 0, originalSize: 0, positionTpsl: true, tif: null }),
      order({ oid: 4, type: 'takeProfitMarket', side: 'sell', reduceOnly: true, triggerPrice: 110_000, limitPrice: 99_000, tif: null, size: 0.001 }),
      order({ oid: 5, type: 'trailing', side: 'sell', reduceOnly: true, triggerPrice: null }),
      order({ oid: 6, coin: 'ETH' }),
    ],
    'BTC',
    0.003,
    { 1: 'cancelling' },
  );
  assert.deepEqual(lines.map((l) => [l.id, l.role, l.state, l.trigger, l.trigger_kind, l.size, l.leg]), [
    ['oid:1', 'limit', 'cancelling', null, null, '0.002', 1],
    ['oid:2', 'stop', 'resting', '101000', 'mark', '0.002', 0],
    ['oid:3', 'stop_loss', 'resting', '95000', 'mark', '0.003', 0],
    ['oid:4', 'take_profit', 'partial', '110000', 'mark', '0.002', 0],
  ]);
  assert.equal(lines[0].intent_id, CLOID);
  assert.equal(lines[0].tif, 'gtc');
});

test('the ticket’s draft: its limit or trigger and its TP and SL, dashed; nothing for a market order but its exits', () => {
  const limit = draftLinesOf({ ...FORM_DEFAULT, kind: 'limit', price: '99000', tpsl: true, tp: '105000', sl: '97000' }, 'long', '0.001');
  assert.deepEqual(limit.map((l) => [l.id, l.role, l.side, l.price, l.state]), [
    ['draft:entry', 'limit', 'buy', '99000', 'draft'],
    ['draft:tp', 'take_profit', 'sell', '105000', 'draft'],
    ['draft:sl', 'stop_loss', 'sell', '97000', 'draft'],
  ]);
  assert.deepEqual(draftLinesOf({ ...FORM_DEFAULT, kind: 'market' }, 'long', '0.001'), []);
  assert.equal(draftLinesOf({ ...FORM_DEFAULT, kind: 'stop', trigger: '101000' }, 'long', '0.001')[0].trigger, '101000');
  assert.equal(draftField('draft:entry', { kind: 'stop', stopMarket: true }), 'trigger');
  assert.equal(draftField('draft:entry', { kind: 'limit', stopMarket: true }), 'price');
  assert.equal(draftField('draft:sl', { kind: 'limit', stopMarket: true }), 'sl');
  assert.equal(draftField('oid:1', { kind: 'limit', stopMarket: true }), null);
});

test('the layer: the position on the mark with its breakeven, new orders of the ticket’s size, armed only while tradable', () => {
  const state = layerStateOf({ instrument: INSTRUMENT, coin: 'BTC', szDecimals: 5, orders: [order({})], position: POSITION, prices: { mid: 100_500, mark: 100_400, oracle: 100_390 }, pending: {}, form: FORM_DEFAULT, side: 'long', ticketSize: '0.001', tradable: true, reason: null, armed: true, feeRate: 0.00065 });
  assert.equal(state.position.liquidation_kind, 'mark');
  assert.equal(state.position.pnl.quote, '1.2', 'the PnL at the mark before fees, as the row counts it: (100,400 − 100,000) × 0.003');
  assert.equal(state.position.pnl.after_fees, false);
  assert.ok(Number(state.position.break_even) > 100_000, 'the breakeven sits above a long’s entry: fees both ways and the funding paid');
  assert.match(state.position.break_even, /^\d{6}$/, 'on the market’s own step: five figures, no tail');
  assert.deepEqual(state.prices, { mid: '100500', mark: '100400', oracle: '100390' });
  assert.equal(state.fee_rate, '0.00065');
  assert.deepEqual(state.new_orders, { size: '0.001', trigger_kind: 'mark', kinds: ['limit', 'stop', 'stop_limit', 'bracket', 'market', 'take_profit', 'stop_loss', 'oco', 'close'] });
  assert.equal(state.armed, true);
  const off = layerStateOf({ instrument: INSTRUMENT, coin: 'BTC', szDecimals: 5, orders: [], position: null, prices: { mid: 1, mark: 1, oracle: null }, pending: {}, form: FORM_DEFAULT, side: 'long', ticketSize: '0', tradable: false, reason: 'Turn trading on to place orders.', armed: true, feeRate: 0 });
  assert.deepEqual([off.armed, off.new_orders, off.not_tradable_reason], [false, null, 'Turn trading on to place orders.']);
  assert.deepEqual(newOrdersOf('0', POSITION).kinds, ['take_profit', 'stop_loss', 'oco', 'close'], 'no ticket size: the position’s exits only');
  assert.equal(newOrdersOf('0', null), null);
});

test('what the chart drafts becomes one tool action — or a refusal in words', () => {
  const px = (v) => String(v);
  const ctx = { coin: 'BTC', orders: [order({ oid: 7, cloid: CLOID }), order({ oid: 8, type: 'stopMarket', reduceOnly: true, side: 'sell', triggerPrice: 95_000, tif: null })], position: POSITION, leverage: 5, form: FORM_DEFAULT, px };
  const size = (units, decimals = 5) => ({ units: String(units), asset: 'BTC', decimals });
  assert.deepEqual(actionOf({ action: 'perp_cancel', source: 'ui', instrument: 'BTC', params: { target: CLOID }, size: null, legs: [], ghost: null }, ctx), { kind: 'cancel', coin: 'BTC', oid: 7 });
  assert.deepEqual(actionOf({ action: 'perp_cancel', source: 'ui', instrument: 'BTC', params: { target: 'oid:8' }, size: null, legs: [], ghost: null }, ctx), { kind: 'cancel', coin: 'BTC', oid: 8 });
  const move = actionOf({ action: 'perp_modify', source: 'ui', instrument: 'BTC', params: { target: 'oid:8', trigger: '96000' }, size: null, legs: [], ghost: null }, ctx);
  assert.deepEqual([move.kind, move.oid, move.price, move.what], ['modify', 8, 96_000, 'Move the stop-loss to 96000']);
  const bracket = actionOf({ action: 'perp_order', source: 'ui', instrument: 'BTC', purpose: 'entry', kind: 'bracket', params: { side: 'buy', type: 'limit', price: '99000' }, size: size(100), legs: [{ leg: 1, role: 'take_profit', params: { trigger: '105000' } }, { leg: 2, role: 'stop_loss', params: { trigger: '97000' } }], ghost: null }, ctx);
  assert.deepEqual(bracket.request, { coin: 'BTC', side: 'long', size: { coins: 0.001 }, leverage: 5, margin: 'isolated', tp: 105_000, sl: 97_000, reduceOnly: false, type: 'limit', tif: 'Gtc', price: 99_000 });
  const post = actionOf({ action: 'perp_order', source: 'ui', instrument: 'BTC', purpose: 'entry', kind: 'limit', params: { side: 'buy', type: 'limit', price: '99000' }, size: size(100), legs: [], ghost: null }, { ...ctx, form: { ...FORM_DEFAULT, tif: 'Alo' } });
  assert.deepEqual([post.request.tif, post.what], ['Alo', 'Buy 0.001 BTC · post-only limit at 99000'], 'the ticket’s post-only holds for a limit from the chart');
  const stop = actionOf({ action: 'perp_order', source: 'ui', instrument: 'BTC', purpose: 'entry', kind: 'stop', params: { side: 'sell', type: 'market', trigger: '98000' }, size: size(100), legs: [], ghost: null }, ctx);
  assert.deepEqual([stop.request.type, stop.request.side, stop.request.trigger, stop.request.stopMarket], ['stop', 'short', 98_000, true]);
  const market = actionOf({ action: 'perp_order', source: 'hotkey', instrument: 'BTC', purpose: 'entry', kind: 'market', params: { side: 'sell', type: 'market' }, size: size(100), legs: [], ghost: null }, ctx);
  assert.deepEqual(market.request, { coin: 'BTC', side: 'short', size: { coins: 0.001 }, leverage: 5, margin: 'isolated', tp: null, sl: null, reduceOnly: false, type: 'market' }, 'a key at the market: the ticket’s market order, no price of its own');
  assert.equal(market.what, 'Sell 0.001 BTC at the market');
  const close = actionOf({ action: 'perp_order', source: 'ui', instrument: 'BTC', purpose: 'close', kind: 'close', params: { side: 'sell', type: 'market', reduce_only: true }, size: size(150), legs: [], ghost: null }, ctx);
  assert.deepEqual([close.kind, close.share], ['close', 0.5]);
  const exits = actionOf({ action: 'perp_order', source: 'ui', instrument: 'BTC', purpose: 'position_tpsl', kind: 'oco', params: { side: 'sell', reduce_only: true }, size: null, legs: [{ leg: 1, role: 'take_profit', params: { trigger: '108000' } }, { leg: 2, role: 'stop_loss', params: { trigger: '94000' } }], ghost: null }, ctx);
  assert.deepEqual([exits.kind, exits.tp, exits.sl], ['tpsl', 108_000, 94_000]);
  assert.equal(actionOf({ action: 'perp_order', source: 'ui', instrument: 'BTC', practice: true, params: {}, size: null, legs: [], ghost: null }, ctx).kind, 'refuse');
  assert.equal(actionOf({ action: 'perp_cancel', source: 'ui', instrument: 'BTC', params: { target: 'oid:99' }, size: null, legs: [], ghost: null }, ctx).reason, 'That order is gone.');
  assert.equal(actionOf({ action: 'perp_order', source: 'ui', instrument: 'ETH', params: {}, size: null, legs: [], ghost: null }, ctx).kind, 'refuse');
  assert.equal(coinsOf({ units: '123', decimals: 3 }), 0.123);
  assert.equal(coinsOf(null), null);
});
