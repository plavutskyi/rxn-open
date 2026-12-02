import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseScreenerSync, SCREENER_SYNC_CHANNEL } from './screener-sync.ts';

test('Screener ↔ Desk sync uses the shared rxn.screener.sync channel and prevents echo loops', () => {
  assert.equal(SCREENER_SYNC_CHANNEL, 'rxn.screener.sync');
  assert.equal(parseScreenerSync({ type: 'select', coin: 'SOL' }), 'SOL');
  assert.equal(parseScreenerSync({ type: 'select', coin: '  BTC  ' }), 'BTC');
  assert.equal(parseScreenerSync({ type: 'select', coin: 'xyz:TSLA' }), 'xyz:TSLA');
  // Echo from Desk itself is ignored so windows never ping-pong.
  assert.equal(parseScreenerSync({ type: 'select', coin: 'SOL', source: 'desk' }), null);
  // Malformed payloads are rejected safely.
  assert.equal(parseScreenerSync(null), null);
  assert.equal(parseScreenerSync({ type: 'other', coin: 'SOL' }), null);
  assert.equal(parseScreenerSync({ type: 'select', coin: '' }), null);
  assert.equal(parseScreenerSync({ type: 'select', coin: 'A'.repeat(41) }), null);
});
