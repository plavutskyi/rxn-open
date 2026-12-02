import assert from 'node:assert/strict';
import test from 'node:test';
import { midsReader } from './mids.ts';

// A market order fills at the first read of the market after it came — one read for the whole league at a
// time, never one an order: thirty orders at once cost one read of the venue's weight.

/** A cache as the project's Redis keeps it: values with their end, and a lock taken once until it ends. */
function redisLike() {
  const kept = new Map();
  const live = (k) => {
    const v = kept.get(k);
    return v && v.until > Date.now() ? v.value : null;
  };
  return {
    get: async (dex) => live(`m:${dex}`),
    put: async (dex, value, ms) => void kept.set(`m:${dex}`, { value, until: Date.now() + ms }),
    lock: async (dex, ms) => {
      if (live(`l:${dex}`)) return false;
      kept.set(`l:${dex}`, { value: '1', until: Date.now() + ms });
      return true;
    },
  };
}

test('thirty market orders at once: one read of the venue for all of them, each at a price read after it came', async () => {
  let reads = 0;
  const info = async () => {
    reads += 1;
    await new Promise((done) => setTimeout(done, 50));
    return { BTC: '90000' };
  };
  const cache = redisLike();
  // Thirty instances of the door, one cache between them.
  const doors = Array.from({ length: 30 }, () => midsReader(info, cache));
  const came = Date.now();
  const prices = await Promise.all(doors.map((read) => read(['BTC'], came)));
  assert.equal(reads, 1, 'one read for all');
  assert.deepEqual(new Set(prices.map((p) => p.get('BTC'))), new Set([90000]));
  // An order that came after that read waits for the next one — the lock’s end — never reads on its own at once.
  const later = Date.now() + 1;
  await new Promise((done) => setTimeout(done, 2));
  const next = await doors[0](['BTC'], later);
  assert.deepEqual([reads, next.get('BTC')], [2, 90000], 'one more read, after the first’s lock ended');
});
