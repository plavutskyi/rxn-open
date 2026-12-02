import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DAY_LIMIT_STORE, dayLimitFor, dayLimitKept, saveDayLimit } from './day-limit-kept.ts';
import { DAY_LIMIT_NONE } from '../../engine/day-limit.ts';

const STAND = '0x4B118f6e1D1b19437D8f07074684a3cb2b2b0EA7';
const NOON = Date.UTC(2026, 10, 8, 12, 0);
const MIDNIGHT_NEXT = Date.UTC(2026, 10, 9);

const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), map };
};

test('the day limit on this device: none until set; a first limit and a stricter one hold at once', () => {
  const store = memory();
  assert.deepEqual(dayLimitFor(STAND, NOON, store), DAY_LIMIT_NONE);
  saveDayLimit(STAND, { lossUsd: 100, volumeUsd: null, leverage: null }, NOON, 0, store);
  assert.deepEqual(dayLimitFor(STAND, NOON, store), { lossUsd: 100, volumeUsd: null, leverage: null });
  saveDayLimit(STAND, { lossUsd: 50, volumeUsd: 10_000, leverage: 3 }, NOON, 0, store);
  assert.deepEqual(dayLimitFor(STAND.toLowerCase(), NOON, store), { lossUsd: 50, volumeUsd: 10_000, leverage: 3 }, 'by account, whatever its case');
  assert.equal(dayLimitKept(STAND, NOON, store).next, null);
});

test('a looser limit, or none, waits for the next local midnight: today the stricter part by part holds', () => {
  const store = memory();
  saveDayLimit(STAND, { lossUsd: 100, volumeUsd: null, leverage: 5 }, NOON, 0, store);
  const kept = saveDayLimit(STAND, { lossUsd: 300, volumeUsd: 20_000, leverage: 10 }, NOON, 0, store);
  assert.deepEqual(kept.limit, { lossUsd: 100, volumeUsd: 20_000, leverage: 5 });
  assert.equal(kept.from, MIDNIGHT_NEXT);
  assert.deepEqual(dayLimitFor(STAND, MIDNIGHT_NEXT - 1, store), { lossUsd: 100, volumeUsd: 20_000, leverage: 5 });
  assert.deepEqual(dayLimitFor(STAND, MIDNIGHT_NEXT, store), { lossUsd: 300, volumeUsd: 20_000, leverage: 10 });
  saveDayLimit(STAND, DAY_LIMIT_NONE, NOON, 0, store);
  assert.deepEqual(dayLimitFor(STAND, NOON, store), { lossUsd: 100, volumeUsd: 20_000, leverage: 5 }, 'turned off: it still holds today');
  assert.deepEqual(dayLimitFor(STAND, MIDNIGHT_NEXT, store), DAY_LIMIT_NONE);
});

test('what the browser kept is read with care: nonsense is no limit; no storage holds for the visit', () => {
  const store = memory();
  store.setItem(DAY_LIMIT_STORE, '{"0x4b118f6e1d1b19437d8f07074684a3cb2b2b0ea7":{"limit":{"lossUsd":"x","volumeUsd":-1,"leverage":7}}}');
  assert.deepEqual(dayLimitFor(STAND, NOON, store), { lossUsd: null, volumeUsd: null, leverage: 7 });
  store.setItem(DAY_LIMIT_STORE, 'not json');
  assert.deepEqual(dayLimitFor(STAND, NOON, store), DAY_LIMIT_NONE);
  saveDayLimit(STAND, { lossUsd: 40, volumeUsd: null, leverage: null }, NOON, 0, null);
  assert.deepEqual(dayLimitFor(STAND, NOON, null), { lossUsd: 40, volumeUsd: null, leverage: null });
});
