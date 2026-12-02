import assert from 'node:assert/strict';
import test from 'node:test';
import { dayPlanSnapshot, perpInstrumentOf } from './presets.ts';

test('perpInstrumentOf parses standard and HIP-3 dex:coin symbols cleanly', () => {
  assert.deepEqual(perpInstrumentOf('BTC'), { coin: 'BTC', kind: 'perp' });
  assert.deepEqual(perpInstrumentOf('xyz:TSLA'), { coin: 'TSLA', dex: 'xyz', kind: 'perp' });
  assert.deepEqual(perpInstrumentOf(''), { coin: 'BTC', kind: 'perp' });
});

test('dayPlanSnapshot builds linked DOM/Chart layouts for 1 to 5 pinned coins', () => {
  const one = dayPlanSnapshot(['SOL'], '★ Plan');
  assert.equal(one.windows.length, 2);
  assert.equal(one.windows[0]?.instrument.coin, 'SOL');
  assert.equal(one.windows[1]?.type, 'dom');

  const two = dayPlanSnapshot(['BTC', 'ETH', 'btc'], '★ Plan');
  assert.equal(two.windows.filter((w) => w.type === 'dom').length, 2);
  assert.equal(two.windows.find((w) => w.type === 'dom' && w.instrument.coin === 'ETH')?.link, 'blue');

  const three = dayPlanSnapshot(['BTC', 'SOL', 'xyz:NVDA'], '★ Plan');
  assert.equal(three.windows.filter((w) => w.type === 'dom').length, 3);
  assert.equal(three.windows.filter((w) => w.type === 'chart').length, 3);
  const nvda = three.windows.find((w) => w.instrument.coin === 'NVDA');
  assert.equal(nvda?.instrument.dex, 'xyz');
  assert.equal(nvda?.link, 'sand');

  const five = dayPlanSnapshot(['BTC', 'ETH', 'SOL', 'HYPE', 'SUI', 'DOGE'], '★ Plan');
  assert.equal(five.windows.filter((w) => w.type === 'dom').length, 5);
});
