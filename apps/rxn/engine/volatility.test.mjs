import { test } from 'node:test';
import assert from 'node:assert/strict';
import { volatility1hOf } from './volatility.ts';

test('volatility1hOf returns null on insufficient or invalid bars', () => {
  assert.equal(volatility1hOf([]), null);
  assert.equal(volatility1hOf([{ h: 100, l: 99, c: 99.5 }, { h: 101, l: 99, c: 100 }]), null);
  assert.equal(volatility1hOf([{ h: 0, l: 0, c: 0 }, { h: -1, l: -2, c: -1 }, { h: 10, l: 20, c: 15 }]), null);
});

test('volatility1hOf returns 0 for completely flat bars and positive realistic % for moving bars', () => {
  const flat = Array.from({ length: 12 }, () => ({ h: 100, l: 100, c: 100 }));
  const flatRes = volatility1hOf(flat);
  assert.ok(flatRes);
  assert.equal(flatRes.pct, 0);
  assert.equal(flatRes.rangePct, 0);
  assert.equal(flatRes.samples, 12);

  const closes = [100, 100.2, 99.9, 100.3, 100.1, 100.5, 100.2, 100.6, 100.4, 100.8, 100.5, 100.9];
  const bars = closes.map((c) => ({ h: c + 0.15, l: c - 0.15, c }));
  const res = volatility1hOf(bars);
  assert.ok(res);
  assert.ok(res.pct > 0.3 && res.pct < 3.0, `realistic 1h vol: ${res.pct}%`);
  assert.ok(res.rangePct > 1.0 && res.rangePct < 2.0, `realistic 1h range: ${res.rangePct}%`);
});

test('volatility1hOf uses only the latest 12 candles when given longer history', () => {
  const calm = Array.from({ length: 12 }, () => ({ h: 50, l: 50, c: 50 }));
  const spikeOld = [{ h: 90, l: 10, c: 80 }, { h: 80, l: 20, c: 25 }];
  const res = volatility1hOf([...spikeOld, ...calm]);
  assert.ok(res);
  assert.equal(res.pct, 0);
  assert.equal(res.samples, 12);
});
