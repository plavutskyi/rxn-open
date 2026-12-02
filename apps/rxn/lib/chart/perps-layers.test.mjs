import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decimal, hasPerpPanels, layerPrices, perpsLayersFor, positionLinesOf, spotLevelOf } from './perps-layers.ts';

test('the seam turns the core’s perps layers on as the person chose: off at first, quiet, on a desk and never on a phone', () => {
  assert.deepEqual(perpsLayersFor('BTC'), { perps: { funding: false, interest: false, quiet: true } }, 'the candles take the block until the person asks for the panels');
  assert.deepEqual(perpsLayersFor('BTC', 'trade', { funding: true, interest: false }), { perps: { funding: true, interest: false, quiet: true } });
  assert.deepEqual(perpsLayersFor('BTC', 'research', { funding: false, interest: true }), { perps: { funding: false, interest: true, quiet: true } });
  assert.deepEqual(perpsLayersFor('BTC', 'scalp', { funding: true, interest: true }), { perps: { funding: false, interest: false } }, 'Scalp’s chart keeps its height for the buying and selling under the bars; the header says funding and OI');
  assert.deepEqual(perpsLayersFor('BTC', 'phone', { funding: true, interest: true }), {}, 'the phone’s header says funding and OI; its chart keeps the candles');
  assert.deepEqual(['trade', 'research', 'scalp', 'phone'].map(hasPerpPanels), [true, true, false, false], 'the menu offers the panels only where they can stand');
});

test('decimals as the contract writes them: no exponent, no trailing zeros', () => {
  assert.equal(decimal(0.0000005), '0.0000005');
  assert.equal(decimal(100000), '100000');
  assert.equal(decimal(-0.00002), '-0.00002');
  assert.equal(decimal(1.5e-13), '0');
  assert.equal(decimal(Number.NaN), '0');
});

test('the prices a ghost is checked against: those known, none made up', () => {
  assert.deepEqual(layerPrices({ mid: 100.5, mark: 100.4, oracle: null }), { mid: '100.5', mark: '100.4' });
  assert.deepEqual(layerPrices({ mid: null, mark: 0, oracle: null }), {});
});

test('a position on the chart: the entry with its PnL at the mark before fees — the row’s and the account’s — the liquidation and the breakeven', () => {
  const lines = positionLinesOf({ size: -0.002, entry: 100_000, liquidation: 118_000, breakEven: 99_910, leverage: 5, pnl: 1.2, roe: 0.03, step: 1, mark: 99_400 });
  assert.deepEqual(lines, {
    size: '-0.002',
    entry: '100000',
    liquidation: '118000',
    break_even: '99910',
    leverage: 5,
    pnl: { quote: '1.2', percent: '3', percent_of: 'margin', pips: '600', after_fees: false, estimate: true },
    liquidation_kind: 'mark',
  });
  // Hyperliquid's figure was read a few seconds ago; the mark is newer: the entry line counts at the mark, as the row does.
  const moved = positionLinesOf({ size: -0.002, entry: 100_000, liquidation: 118_000, breakEven: 99_910, leverage: 5, pnl: 1.0, roe: 0.025, step: 1, mark: 99_400 });
  assert.deepEqual([moved.pnl.quote, moved.pnl.percent, moved.pnl_kind], ['1.2', '3', undefined]);
  const unknown = positionLinesOf({ size: -0.002, entry: 100_000, liquidation: null, breakEven: null, leverage: 5, pnl: 1.0, roe: 0.025, step: 1, mark: null });
  assert.deepEqual([unknown.pnl.quote, unknown.pnl.percent], ['1', '2.5'], "no mark yet: Hyperliquid's own");
  assert.equal(positionLinesOf({ size: 0, entry: 1, liquidation: null, breakEven: null, leverage: null, pnl: null, roe: null, step: null, mark: null }), null);
});

test("the spot beside the perp: its price now as a level in the chart's basis, labelled; nothing without a price", () => {
  const basis = { kind: "last", measure: "price", in: "USD", adjustment: "raw", outcome: null };
  assert.deepEqual(spotLevelOf(77431.5, basis), { id: "spot", kind: "level", price: "77431.5", basis, label: "Spot" });
  assert.equal(spotLevelOf(0.00000123, basis, "Spot +4.3 bps").price, "0.00000123", "no exponent, as the contract writes a decimal");
  assert.equal(spotLevelOf(0.00000123, basis, "Spot +4.3 bps").label, "Spot +4.3 bps");
  for (const bad of [null, 0, -1, Number.NaN, Infinity]) assert.equal(spotLevelOf(bad, basis), null, String(bad));
});
