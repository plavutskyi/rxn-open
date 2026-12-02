import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAccount } from '../../engine/info.ts';
import { createAutoMarks } from '../prodom/auto-marks.ts';
import { holdingOf } from './holding.ts';

/** One ETH long read three times as the mark moves: its value and PnL move with it, rounded to six digits. */
const read = (mark) => {
  const size = 0.0146;
  const exact = 1707.614483;
  const value = Math.round(size * mark * 1e6) / 1e6;
  const pnl = Math.round((mark - exact) * size * 1e6) / 1e6;
  return parseAccount({
    marginSummary: { accountValue: '30' },
    withdrawable: '25',
    assetPositions: [{ position: { coin: 'ETH', szi: String(size), entryPx: '1707.61', positionValue: String(value), unrealizedPnl: String(pnl), liquidationPx: null, marginUsed: '4.9', leverage: { type: 'isolated', value: 5 }, returnOnEquity: '0' } }],
  }).positions[0];
};

test('the entry a position is keyed by stays the same as the mark moves: an automatic exit is set once', () => {
  const reads = [1707.5, 1711.37, 1698.03, 1720.91].map(read);
  assert.deepEqual(new Set(reads.map((p) => p.entry)), new Set([1707.61]), 'one entry across every read');
  assert.ok(new Set(reads.map((p) => p.exactEntry)).size > 1, 'the exact one moves in its last digits: never a key');
  const marks = createAutoMarks(null, () => 1_000);
  assert.equal(marks.claim('be', 'live', 'ETH', reads[0].entry), true, 'the first read sets the breakeven');
  for (const p of reads.slice(1)) assert.equal(marks.claim('be', 'live', 'ETH', p.entry), false, 'no later read sets it again');
});

test('the position row counts its PnL from the exact entry: Hyperliquid\'s own figure', () => {
  const p = read(1707.5);
  const h = holdingOf(p, 1707.5);
  assert.ok(Math.abs(h.pnl - p.pnl) < 2e-6, `${h.pnl} beside ${p.pnl}`);
  assert.equal(h.entry, 1707.61, 'the entry it says is the written one');
});
