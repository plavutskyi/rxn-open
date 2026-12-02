/**
 * On paper: a grid's close at the market (`botClose`) takes only what is its own — no more than it asks, and only
 * of a position on the grid's side. A position the other way on its market is someone else's: the close is refused and
 * nothing of it is bought back. The page's own practice (`engine.ts`, the core's paper book) runs here in node, its world
 * stood in for: the market's list and prices, the page's one socket (`chartFeed`), the browser's storage.
 */

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import { chartFeed } from '../chart/feed.ts';
import { instrumentOf } from '../chart/hyperliquid.ts';
import { useMarket } from '../market/store.ts';
import { marketLimit } from './drafts.ts';

/* The paper book is the chart core's (`@ryntra/core`), installed with the app where the tree has it; a tree without it skips. */
const NO_CORE = existsSync(new URL('../../node_modules/@ryntra/core/package.json', import.meta.url)) ? false : 'reads the chart core (@ryntra/core), which is not in this tree';
const practice = NO_CORE ? null : await import('./engine.ts');

const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)), removeItem: (k) => void kept.delete(k) };
globalThis.BroadcastChannel = class {
  constructor() {
    throw new Error('one tab');
  }
};

const instruments = { ETH: instrumentOf({ coin: 'ETH', szDecimals: 4, symbol: 'ETH-USD' }, 4_000) };
const feed = chartFeed();
feed.source = { instrument: async (coin) => instruments[coin], history: async () => ({ bars: [] }), subscribe: () => () => {} };
const view = () => ({ top: { bid: { price: 3_999.9 }, ask: { price: 4_000.1 } }, book: { bids: [{ price: 3_999.9, size: 5 }], asks: [{ price: 4_000.1, size: 5 }] } });
feed.holdBook = (_coin, _grouping, listen) => {
  listen(view());
  return () => {};
};
feed.peekBook = () => view();
useMarket.setState({ coin: 'ETH', known: { ETH: { coin: 'ETH', szDecimals: 4, maxLeverage: 25, onlyIsolated: false } }, ctx: {}, mids: { ETH: 4_000 } });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(ok, what, ms = 5_000) {
  for (const end = Date.now() + ms; !ok(); ) {
    if (Date.now() > end) assert.fail(`waited for: ${what}`);
    await sleep(25);
  }
}
function push(price) {
  const book = practice.liveBook('ETH');
  book.push({ at: Math.max((book.last?.at ?? 0) + 500, Date.now()), bar: { o: String(price), h: String(price), l: String(price), c: String(price) } });
}
const held = () => Number(practice.liveBook('ETH').state().position?.size ?? 0);

after(() => practice?.stopPractice());

test('a grid’s close on paper: a short there is not a long grid’s — refused, nothing bought back; on its own side, no more than it asks', { skip: NO_CORE }, async () => {
  const { botClose, ensureBook, placeOrder, startPractice } = practice;
  await startPractice();
  await ensureBook('ETH');
  push(4_000);
  assert.ok(placeOrder('ETH', { kind: 'market', side: 'sell', size: '0.05', limit: marketLimit(4_000, 'sell', 4) }, { leverage: 2, margin: 'cross' }).ok);
  push(4_000);
  await until(() => held() < 0, 'the short on the book');
  const short = held();
  const refused = botClose('ETH', 0.01, 'long');
  assert.equal(refused.ok, false, 'a long grid never closes a short');
  push(4_000);
  await sleep(100);
  assert.equal(held(), short, `nothing of the short bought back: ${held()}`);
  assert.equal(botClose('ETH', 0.01, 'short').ok, true, 'on its own side it closes');
  push(4_000);
  await until(() => Math.abs(held() - (short + 0.01)) < 1e-9, `0.01 of it, no more: ${held()}`);
});
