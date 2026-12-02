// A live chase's «take the rest» is its own order — its id carries the chase's tag and is written down as the
// order on its way before it goes, as a move's is — so its fills are the chase's on Hyperliquid's record and in its run.
// The order itself is the one it always was: the same coin, side, size, price bound, IOC and reduce-only.
//
// The chase's store runs here as in the page, its world stood in for: the trading store's key and tools, the market's
// middle, and the page's one socket (`chartFeed`) giving the book's top.
import assert from 'node:assert/strict';
import test from 'node:test';

import { legCloid } from '../../../engine/intent.ts';
import { runFact } from '../../../engine/algo-journal.ts';
import { CHASE_TAG } from '../../algo-tags.ts';
import { chartFeed } from '../../chart/feed.ts';
import { useMarket } from '../../market/store.ts';
import { chaseRun } from '../../portfolio/algo-notes.ts';
import { useTrading } from '../store.ts';
import { useAlgos } from './store.ts';

const OWNER = '0x2222222222222222222222222222222222222222';
const RESTED = `0x${CHASE_TAG}0102030405060700`;

test("a chase's take carries its tag, written down before it goes; the order is the same", async () => {
  /* The page's socket: the book's top a buy rests under, a live socket. */
  const feed = chartFeed();
  feed.holdBook = (_coin, _grouping, listen) => {
    listen({ top: { bid: { price: 99_990 }, ask: { price: 100_010 } }, book: { bids: [], asks: [] } });
    return () => {};
  };
  feed.socketUp = () => true;
  useMarket.setState({ mids: { BTC: 100_000 } });

  const sent = [];
  let onItsWay = null;
  const tools = {
    rateLimit: async () => ({ cap: 100_000, used: 0, surplus: 0, volume: 0 }),
    orderByCloid: async () => null,
    cancelByCloid: async () => ({ ok: true, state: 'confirmed', id: null, problems: [], legs: [], detail: null }),
    algoOrder: async (request, operation) => {
      sent.push({ request, operation });
      /* What the chase wrote down while the order went. */
      const c = useAlgos.getState().chases.find((x) => x.id === 'take-1');
      onItsWay = { sending: c.sending, taking: c.taking };
      return { ok: true, state: 'confirmed', id: operation ? legCloid(operation, 0) : null, problems: [], legs: [{ kind: 'filled', size: 0.04 }], detail: null };
    },
  };
  useTrading.setState({ owner: OWNER, busy: null, tools: () => tools, isOpen: async () => true, tell: () => {}, reread: async () => {} });

  /* 0.06 of 0.1 rested and filled; nothing rests now; the rest is taken at the market a moment on. */
  const now = Date.now();
  useAlgos.setState({
    chases: [
      {
        id: 'take-1',
        owner: OWNER,
        plan: { coin: 'BTC', side: 'long', total: 0.1, szDecimals: 5, reduceOnly: false, cap: 101_000, takeAt: now + 300 },
        filled: 0.06,
        resting: 0,
        cloid: null,
        price: null,
        sending: null,
        placedAt: now - 60_000,
        moves: 1,
        refusals: 0,
        lastMoveAt: now - 60_000,
        startedAt: now - 120_000,
        state: 'paused',
        words: null,
      },
    ],
  });
  await useAlgos.getState().resume('take-1');
  for (let i = 0; i < 40 && useAlgos.getState().chases[0].state === 'running'; i += 1) await new Promise((resolve) => setTimeout(resolve, 100));

  assert.equal(sent.length, 1, 'one order: the take');
  const [{ request, operation }] = sent;
  assert.deepEqual({ ...request, price: undefined }, { coin: 'BTC', side: 'long', size: '0.04', price: undefined, tif: 'Ioc', reduceOnly: false, step: true }, 'the same order as before: what is left, at the market, IOC — the chase’s order placed again, not a new one for the page’s limits');
  assert.ok(Number(request.price) <= 101_000, 'never past the worst price');
  const id = legCloid(operation, 0);
  assert.ok(id.startsWith(`0x${CHASE_TAG}`), "its id carries the chase's tag");
  assert.deepEqual(onItsWay, { sending: id, taking: true }, 'written down before it went, as a move is');

  const chase = useAlgos.getState().chases[0];
  assert.equal(chase.state, 'done');
  assert.ok(Math.abs(chase.filled - 0.1) < 1e-12);
  assert.equal(chase.sending, null, 'answered: nothing of it on its way');

  /* The journal reads the chase as it stood while the take went: the take is its child — and its fills the run's. */
  let run = chaseRun({ run: null, chase: { ...chase, state: 'running', sending: RESTED, cloid: null }, first: false, now, plan: () => ({ mid: 100_000, estimate: null }) });
  run = chaseRun({ run, chase: { ...chase, state: 'running', sending: id, taking: true }, first: false, now, plan: () => ({ mid: 100_000, estimate: null }) });
  run = chaseRun({ run, chase, first: false, now, plan: () => ({ mid: 100_000, estimate: null }) });
  assert.deepEqual(run.children.map((c) => [c.id, c.how]), [[RESTED, 'rest'], [id, 'take']]);
  const fill = (key, size, crossed) => ({ key, coin: 'BTC', time: now, price: 100_000, size, side: 'buy', fee: 0, builderFee: 0, closedPnl: 0, crossed, by: 'algo' });
  const fact = runFact(run, [fill(RESTED, 0.06, false), fill(id, 0.04, true)], now + 1_000);
  assert.ok(Math.abs(fact.fact.coins - 0.1) < 1e-12, '0.1 of 0.1');
  assert.ok(Math.abs(fact.maker - 0.6) < 1e-12, '60 % maker');
  assert.equal(fact.check.match, true, 'the check: equal');
});
