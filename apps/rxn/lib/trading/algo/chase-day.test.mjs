// A chase's order that fills on Hyperliquid — in part, as it rests, or as it is
// taken off — is a fill of RXN's own, and the chase tells the account's day limit (`dayFilled`) on its market's dex: the
// next order a person or an agent sends reads the day's new fills first, and that dex's positions as last seen no longer
// stand. Told once for each part it sees, never for a look that finds nothing new.
//
// The chase's store runs here as in the page, its world stood in for: the trading store's key and tools, the market's
// middle, and the page's one socket (`chartFeed`) giving the book's top.
import assert from 'node:assert/strict';
import test from 'node:test';

import { chartFeed } from '../../chart/feed.ts';
import { useMarket } from '../../market/store.ts';
import { useTrading } from '../store.ts';
import { useAlgos } from './store.ts';

const OWNER = '0x2222222222222222222222222222222222222222';
const CLOID = '0x00000000000000000000000000000abc';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("a part of a chase's order filled on Hyperliquid: the day limit is told, on its market's dex — once for each part", async () => {
  const feed = chartFeed();
  feed.holdBook = (_coin, _grouping, listen) => {
    listen({ top: { bid: { price: 399.9 }, ask: { price: 400.1 } }, book: { bids: [], asks: [] } });
    return () => {};
  };
  feed.socketUp = () => true;
  useMarket.setState({ mids: { 'xyz:TSLA': 400 } });

  /* The order rests at the best bid: what Hyperliquid says of it, look by look. */
  let left = 10;
  const told = [];
  const tools = {
    rateLimit: async () => ({ cap: 100_000, used: 0, surplus: 0, volume: 0 }),
    orderByCloid: async () => ({ oid: 7, cloid: CLOID, coin: 'xyz:TSLA', side: 'B', limitPrice: 399.9, originalSize: 10, size: left, status: left === 0 ? 'filled' : 'open', timestamp: Date.now() }),
    cancelByCloid: async () => ({ ok: true, state: 'confirmed', id: null, problems: [], legs: [], detail: null }),
    algoOrder: async () => ({ ok: false, state: 'refused', id: null, problems: ['NOT_SENT'], legs: [], detail: null }),
    dayFilled: (dexes) => told.push(dexes),
  };
  useTrading.setState({ owner: OWNER, busy: null, tools: () => tools, isOpen: async () => true, tell: () => {}, reread: async () => {} });
  const now = Date.now();
  useAlgos.setState({
    chases: [
      {
        id: 'day-1',
        owner: OWNER,
        plan: { coin: 'xyz:TSLA', side: 'long', total: 10, szDecimals: 2, reduceOnly: false, cap: 410, takeAt: null },
        filled: 0,
        resting: 0,
        cloid: CLOID,
        price: 399.9,
        sending: null,
        placedAt: now,
        moves: 0,
        refusals: 0,
        lastMoveAt: now,
        startedAt: now,
        state: 'paused',
        words: null,
      },
    ],
  });
  await useAlgos.getState().resume('day-1');
  /* What was told after each look — asserted once the chase is over, so a failure never leaves its clock running. */
  const after = {};
  /* Nothing filled yet: the first look tells nothing. */
  await wait(600);
  after.none = [...told];
  /* 3 of 10 fill: told, on XYZ. */
  left = 7;
  await wait(1_300);
  after.part = [...told];
  /* The next look finds the same: nothing more told. */
  await wait(1_300);
  after.same = [...told];
  /* The rest fills: told again, and the chase is done. */
  left = 0;
  for (let i = 0; i < 30 && useAlgos.getState().chases[0].state === 'running'; i += 1) await wait(100);
  assert.equal(useAlgos.getState().chases[0].state, 'done');
  assert.deepEqual(after.none, [], 'nothing filled, nothing told');
  assert.deepEqual(after.part, [['xyz']], 'a part filled: told, on its dex');
  assert.deepEqual(after.same, [['xyz']], 'the same part: told once');
  assert.deepEqual(told, [['xyz'], ['xyz']], 'the rest filled: told');
});
