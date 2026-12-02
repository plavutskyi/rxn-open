import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CACHE_TTL_MS, parseCandleCache, pruneCandleCache, serializeCandleCache } from './cache.ts';

const bar = (t, c = 100) => [t, c, c + 1, c - 1, c, 50, 12];

test('movers warm cache: round-trips fresh coins, trims old bars, and drops expired entries', () => {
  const now = 10_000_000;
  const fresh = [bar(now - 600_000, 100), bar(now - 300_000, 102)];
  const raw = serializeCandleCache(
    [
      ['BTC', { at: now - 30_000, bars: fresh }],
      ['ETH', { at: now - CACHE_TTL_MS - 1, bars: fresh }],
      ['EMPTY', { at: now - 1_000, bars: [] }],
    ],
    now,
  );
  const parsed = parseCandleCache(raw, now);
  assert.deepEqual([...parsed.keys()], ['BTC']);
  assert.deepEqual(parsed.get('BTC')?.bars, fresh);
});

test('movers warm cache: keeps only the freshest maxCoins and caps bars per coin', () => {
  const now = 50_000_000;
  const manyBars = Array.from({ length: 10 }, (_, i) => bar(now - (10 - i) * 300_000, 10 + i));
  const pruned = pruneCandleCache(
    [
      ['A', { at: now - 5_000, bars: manyBars }],
      ['B', { at: now - 1_000, bars: manyBars }],
      ['C', { at: now - 3_000, bars: manyBars }],
    ],
    now,
    CACHE_TTL_MS,
    2,
    4,
  );
  assert.deepEqual([...pruned.keys()], ['B', 'C']);
  assert.equal(pruned.get('B')?.bars.length, 4);
  assert.equal(pruned.get('B')?.bars[0]?.[4], 16);
});

test('movers warm cache: malformed or wrong-version JSON safely returns empty', () => {
  const now = 1_000_000;
  for (const bad of [null, undefined, '', '{bad', '[]', '{"v":2,"coins":{}}', '{"v":1,"coins":{"BTC":{"at":"x","bars":[]}}}']) {
    assert.equal(parseCandleCache(bad, now).size, 0, String(bad));
  }
});
