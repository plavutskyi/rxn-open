import assert from 'node:assert/strict';
import test from 'node:test';
import { useSignalLevels } from './levels.ts';

test('signal levels toggle adds on new price and removes when clicking within row tolerance', () => {
  useSignalLevels.getState().clearCoin('BTC');
  assert.equal(useSignalLevels.getState().toggle('BTC', 68_500, 5), 'added');
  assert.equal(useSignalLevels.getState().byCoin.BTC?.length, 1);
  assert.equal(useSignalLevels.getState().byCoin.BTC?.[0]?.price, 68_500);
  assert.equal(useSignalLevels.getState().toggle('BTC', 68_503, 5), 'removed');
  assert.equal(useSignalLevels.getState().byCoin.BTC, undefined);
});
