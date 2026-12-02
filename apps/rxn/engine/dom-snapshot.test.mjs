import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSampleBookSnapshot, parseL2BookSnapshot, sanitizeBookSnapshot } from './dom-snapshot.ts';

test('parseL2BookSnapshot computes mid, spreadBps, bidSharePct, and largest liquidity walls', () => {
  const raw = {
    coin: 'BTC',
    levels: [
      [
        { px: '60000', sz: '2.5', n: 3 },
        { px: '59990', sz: '18.0', n: 9 },
        { px: '59980', sz: '4.0', n: 4 },
      ],
      [
        { px: '60006', sz: '1.5', n: 2 },
        { px: '60020', sz: '9.5', n: 6 },
      ],
    ],
  };
  const snap = parseL2BookSnapshot(raw, 1_700_000_000_000);
  assert.ok(snap);
  assert.equal(snap.mid, 60003);
  assert.equal(snap.spreadBps, 1);
  assert.equal(snap.topBidWallPx, 59990);
  assert.equal(snap.topAskWallPx, 60020);
  assert.ok(snap.bidSharePct > 60);

  const rt = sanitizeBookSnapshot(JSON.parse(JSON.stringify(snap)));
  assert.deepEqual(rt, snap);
  assert.equal(parseL2BookSnapshot({ levels: [[], []] }, 1000), null);
});

test('buildSampleBookSnapshot produces deterministic 8-level entry/exit ladders', () => {
  const entry = buildSampleBookSnapshot('SOL', 184.5, 'long', 'entry', 1000);
  const exit = buildSampleBookSnapshot('SOL', 189.2, 'long', 'exit', 2000);
  assert.equal(entry.bids.length, 8);
  assert.equal(entry.asks.length, 8);
  assert.ok(entry.bidSharePct >= 50);
  assert.ok(exit.mid > entry.mid);
  assert.deepEqual(entry, buildSampleBookSnapshot('SOL', 184.5, 'long', 'entry', 1000));
});
