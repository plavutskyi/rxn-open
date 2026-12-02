// Practice's paper Chase and TWAP as the practice engine reads them — the market held by one, and a TWAP's fee
// (no RXN) on its slice alone, only while that slice is on its way.
import assert from 'node:assert/strict';
import test from 'node:test';

import { dropPaperAlgo, paperAlgoOn, paperSlicing, putPaperAlgo, usePaperAlgos } from './algo-store.ts';

const algo = (over = {}) => ({ kind: 'twap', runId: 'twap-p-1', coin: 'BTC', side: 'long', total: 0.01, szDecimals: 5, startedAt: 1, cap: null, takeAt: null, resting: null, moves: 0, lastMoveAt: 1, minutes: 5, slices: 10, made: 1, keys: [], filled: 0, state: 'running', end: null, ...over });

test("a TWAP's fee is its slice's alone, only while that slice is on its way", () => {
  usePaperAlgos.setState({ algos: {} });
  putPaperAlgo(algo());
  assert.equal(paperAlgoOn('BTC'), 'twap', 'the market is the TWAP\'s: the person\'s own entries wait');
  assert.equal(paperSlicing('BTC'), false, 'between two slices a close or the Guard pays the taker\'s whole');
  putPaperAlgo(algo({ slicing: true }));
  assert.equal(paperSlicing('BTC'), true);
  putPaperAlgo(algo({ slicing: true, state: 'stopped', end: 'HAND' }));
  assert.equal(paperSlicing('BTC'), false, 'ended: no slice of it on its way');
  assert.equal(paperAlgoOn('BTC'), null);
  putPaperAlgo(algo({ kind: 'chase', slicing: true }));
  assert.equal(paperSlicing('BTC'), false, 'a chase has no slices');
  putPaperAlgo(algo({ state: 'done', end: 'FINISHED' }));
  dropPaperAlgo('BTC');
  assert.equal(usePaperAlgos.getState().algos.BTC, undefined);
  assert.equal(paperSlicing('ETH'), false);
});
