// A chase moves its order by taking it off and placing it again — and what the order filled is read once it is
// final. Hyperliquid's read of an order runs a moment behind its exchange: right after a cancel it took, `orderStatus` may
// still say «open». A chase on rxn.gg stopped on that at its first move («Could not learn what the chase's order did»),
// its order cancelled 3.7 s after it was placed and nothing wrong with it. The read is asked again until the cancel
// shows; an order that stays open after every try is still not learned.
//
// The chase's store runs here as in the page, its world stood in for: the trading store's key and tools, the market's
// middle, and the page's one socket (`chartFeed`) giving the book's top.
import assert from 'node:assert/strict';
import test from 'node:test';

import { legCloid } from '../../../engine/intent.ts';
import { CHASE_TAG } from '../../algo-tags.ts';
import { chartFeed } from '../../chart/feed.ts';
import { useMarket } from '../../market/store.ts';
import { useTrading } from '../store.ts';
import { useAlgos } from './store.ts';

const OWNER = '0x2222222222222222222222222222222222222222';
const RESTED = `0x${CHASE_TAG}0102030405060700`;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A chase resting a buy at 74,476 while the best bid has moved to 74,490: its next step is a move. */
async function scene(id, opensAfterCancel) {
  const feed = chartFeed();
  feed.holdBook = (_coin, _grouping, listen) => {
    listen({ top: { bid: { price: 74_490 }, ask: { price: 74_491 } }, book: { bids: [], asks: [] } });
    return () => {};
  };
  feed.socketUp = () => true;
  useMarket.setState({ mids: { BTC: 74_490.5 } });

  const seen = { cancels: 0, readsAfterCancel: 0, placed: [] };
  const order = (cloid, status) => ({ oid: 7, cloid, coin: 'BTC', side: 'buy', limitPrice: 74_476, originalSize: 0.01417, size: 0.01417, reduceOnly: false, status, statusAt: Date.now() });
  const tools = {
    rateLimit: async () => ({ cap: 100_000, used: 0, surplus: 0, volume: 0 }),
    orderByCloid: async (cloid) => {
      if (cloid !== RESTED) return order(cloid, 'open');
      if (seen.cancels === 0) return order(cloid, 'open');
      seen.readsAfterCancel += 1;
      /* Hyperliquid took the cancel; its read says «open» a few times more, then what it is. */
      return order(cloid, seen.readsAfterCancel <= opensAfterCancel ? 'open' : 'canceled');
    },
    cancelByCloid: async () => {
      seen.cancels += 1;
      return { ok: true, state: 'confirmed', id: null, problems: [], legs: [], detail: null };
    },
    algoOrder: async (request, operation) => {
      seen.placed.push(request);
      return { ok: true, state: 'confirmed', id: operation ? legCloid(operation, 0) : null, problems: [], legs: [{ kind: 'resting' }], detail: null };
    },
    dayFilled: () => {},
  };
  useTrading.setState({ owner: OWNER, busy: null, tools: () => tools, isOpen: async () => true, tell: () => {}, reread: async () => {} });
  const now = Date.now();
  useAlgos.setState({
    chases: [
      {
        id,
        owner: OWNER,
        plan: { coin: 'BTC', side: 'long', total: 0.01417, szDecimals: 5, reduceOnly: false, cap: 75_234, takeAt: null },
        filled: 0,
        resting: 0,
        cloid: RESTED,
        price: 74_476,
        sending: null,
        placedAt: now - 4_000,
        moves: 0,
        refusals: 0,
        lastMoveAt: now - 4_000,
        startedAt: now - 4_000,
        state: 'paused',
        words: null,
      },
    ],
  });
  await useAlgos.getState().resume(id);
  return seen;
}

const chase = () => useAlgos.getState().chases[0];
const stopAll = async (id) => {
  if (chase()?.state === 'running') await useAlgos.getState().stop(id).catch(() => {});
};

test("a move whose cancel Hyperliquid took, its read of the order still «open» twice after: the chase waits for the cancel to show and places the order again — it does not stop", async () => {
  const seen = await scene('lag-1', 2);
  for (let i = 0; i < 60 && seen.placed.length === 0 && chase().state === 'running'; i += 1) await wait(100);
  const after = { state: chase().state, words: chase().words, moves: chase().moves, placed: seen.placed.length, reads: seen.readsAfterCancel, price: seen.placed[0]?.price };
  await stopAll('lag-1');
  assert.equal(after.placed, 1, `the order is placed again at the new best bid (${JSON.stringify(after)})`);
  assert.equal(Number(after.price), 74_490);
  assert.equal(after.state, 'running');
  assert.ok(after.reads >= 3, 'read again until the cancel showed');
  assert.doesNotMatch(String(after.words ?? ''), /Could not learn/);
});

test('an order that stays «open» on every read after a cancel Hyperliquid took: not learned — the chase stops and places nothing on a guess', async () => {
  const seen = await scene('lag-2', 1_000);
  for (let i = 0; i < 120 && chase().state === 'running'; i += 1) await wait(100);
  const after = { state: chase().state, words: chase().words, placed: seen.placed.length, reads: seen.readsAfterCancel };
  await stopAll('lag-2');
  assert.equal(after.state, 'stopped');
  assert.equal(after.placed, 0, 'nothing placed while the old order may rest');
  assert.equal(after.reads, 6, 'asked six times, no more');
  assert.match(String(after.words), /Could not learn what the chase’s order did/);
});
