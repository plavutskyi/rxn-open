/**
 * Spot through the trade tools when things go wrong, against a made-up Hyperliquid that does not always answer: the
 * order's answer lost on the way back, a 429, the page's book gone with its socket, a book the page has not seen
 * confirmed for seconds, a read of the book that fails, an order under the venue's minimum, a cheap token on spot's own
 * price grid. Every action the tools would sign is read here.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createTradeTools } from './tools.ts';
import { spotTradeWords } from '../spot-words.ts';
import { BOOK_QUIET_MS, bookOrRead } from '../../spot/fresh.ts';

const USER = '0x00000000000000000000000000000000000000a1';
const BUILDER = '0x00000000000000000000000000000000000000b1';
const UBTC = { asset: 10_142, coin: '@142', base: 'UBTC', quote: 'USDC', szDecimals: 5 };
const WARS = { asset: 10_230, coin: '@230', base: 'WARS', quote: 'USDC', szDecimals: 0 };
const NAMES = { base: 'BTC', quote: 'USDC', pair: 'BTC/USDC' };

/**
 * A made-up Hyperliquid. `answer` decides what an order's post does: `ok` — fills or rests; `lost` — takes the order and
 * the answer never comes back; `never` — the post fails before the venue takes anything; `429` — refuses for the
 * address's rate, nothing taken; `bookFails` — the book's read throws. `orderStatus` says what became of a cloid it took
 * (filled), and `unknownOid` of one it never took. `posts` — every order post tried, taken or not; `reads` — the book's reads.
 */
function venue(balances, opts = {}) {
  const sent = [];
  const posts = [];
  const reads = [];
  const taken = new Map();
  let oid = 100;
  let nonce = 0;
  let clock = 1_800_000_000_000;
  const book = opts.book ?? { bids: [99_999, 99_998, 99_997], asks: [100_001, 100_002, 100_003] };
  const io = {
    user: USER,
    async sign() {
      return { nonce: ++nonce, signature: { r: '0x1', s: '0x2', v: 27 } };
    },
    async post(body) {
      const a = body.action;
      if (a.type === 'order') posts.push(a);
      if (a.type === 'order' && opts.answer === 'never') throw new Error('socket hang up');
      if (a.type === 'order' && opts.answer === '429') {
        const error = new Error('Hyperliquid answered 429');
        error.status = 429;
        throw error;
      }
      sent.push(a);
      if (a.type === 'order') {
        const statuses = a.orders.map((o) => {
          const id = ++oid;
          taken.set(o.c, { oid: id, sz: o.s, px: o.p });
          return o.t.limit.tif === 'Ioc' ? { filled: { oid: id, totalSz: o.s, avgPx: o.p, cloid: o.c } } : { resting: { oid: id, cloid: o.c } };
        });
        if (opts.answer === 'lost') throw new Error('socket hang up');
        return { status: 'ok', response: { type: 'order', data: { statuses } } };
      }
      if (a.type === 'cancel') return { status: 'ok', response: { type: 'cancel', data: { statuses: a.cancels.map(() => 'success') } } };
      return { status: 'err', response: `unknown ${a.type}` };
    },
    async info(body) {
      if (body.type === 'spotClearinghouseState') return { balances: Object.entries(balances).map(([coin, total], token) => ({ coin, token, total: String(total), hold: '0.0', entryNtl: '0.0' })) };
      if (body.type === 'l2Book') {
        reads.push(body.coin);
        if (opts.bookFails) throw new Error('timeout');
        return { coin: body.coin, time: 1, levels: [book.bids.map((px) => ({ px: String(px), sz: '1000000', n: 1 })), book.asks.map((px) => ({ px: String(px), sz: '1000000', n: 1 }))] };
      }
      if (body.type === 'orderStatus') {
        const found = [...taken.entries()].find(([c]) => c === body.oid);
        if (!found) return { status: 'unknownOid' };
        const [c, o] = found;
        return { status: 'order', order: { status: 'filled', statusTimestamp: clock, order: { coin: '@142', side: 'B', limitPx: o.px, sz: '0.0', origSz: o.sz, oid: o.oid, cloid: c, timestamp: clock, orderType: 'Limit', tif: 'Ioc' } } };
      }
      return null;
    },
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent, posts, reads };
}

const made = (v) => createTradeTools({ io: v.io, builder: () => ({ address: BUILDER, approvedTenths: 50 }), rates: () => ({ taker: null, maker: null }), spot: true });
const BOOK = { bids: [{ price: 99_999, size: 1 }], asks: [{ price: 100_001, size: 1 }] };

test('the answer lost on the way back after the venue took the order: posted once, asked by its cloid, and the venue’s own word — filled — is what the page says', async () => {
  const v = venue({ USDC: 1_000, UBTC: 0 }, { answer: 'lost' });
  const out = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, book: BOOK, priceAgeMs: 0 });
  assert.equal(v.posts.length, 1, 'one order signed and posted, never a second');
  const cloid = v.posts[0].orders[0].c;
  /* One right end: the venue said «filled» of the cloid, so the order is confirmed filled under that cloid. */
  assert.deepEqual([out.ok, out.state, out.problems], [true, 'confirmed', []]);
  assert.equal(out.legs.length, 1);
  assert.deepEqual([out.legs[0].kind, out.legs[0].oid, out.legs[0].cloid], ['filled', 101, cloid]);
  assert.equal(spotTradeWords(out, 'buy', NAMES), 'Bought 0.00099 BTC', 'the size the venue took; no price it did not say, never «at NaN»');
});

test('the post lost before the venue took it: posted once, the cloid unknown to the venue — «no answer yet, check before trying again», never «bought», never sent again', async () => {
  const v = venue({ USDC: 1_000, UBTC: 0 }, { answer: 'never' });
  const out = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, book: BOOK, priceAgeMs: 0 });
  assert.equal(v.posts.length, 1, 'tried once, never a second time');
  assert.equal(v.sent.filter((a) => a.type === 'order').length, 0, 'the venue took nothing');
  assert.deepEqual([out.ok, out.state, out.legs], [false, 'unknown', []]);
  assert.equal(spotTradeWords(out, 'buy', NAMES), 'No answer from Hyperliquid yet. Check your spot balance before trying again');
});

test('a 429: nothing filled, nothing sent again, and the page says no answer came — never «bought»', async () => {
  const v = venue({ USDC: 1_000, UBTC: 0 }, { answer: '429' });
  const out = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, book: BOOK, priceAgeMs: 0 });
  assert.equal(out.ok, false);
  assert.equal(v.sent.filter((a) => a.type === 'order').length, 0, 'the venue took nothing');
  assert.doesNotMatch(spotTradeWords(out, 'buy', NAMES), /Bought/);
});

test('the socket went down and the page holds no book: refused before anything is signed, not priced from the middle', async () => {
  const v = venue({ USDC: 1_000, UBTC: 1 });
  for (const request of [
    { side: 'buy', type: 'market', amount: { usd: 100 } },
    { side: 'sell', type: 'market', amount: { coins: 0.01 } },
    { side: 'buy', type: 'limit', price: 99_000, amount: { usd: 100 } },
  ]) {
    const out = await made(v).placeSpot(request, { pair: UBTC, mid: 100_000, book: null, priceAgeMs: null });
    assert.deepEqual([out.state, out.problems], ['refused', ['NO_BOOK']], JSON.stringify(request));
  }
  const empty = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, book: { bids: [], asks: [] } });
  assert.deepEqual(empty.problems, ['NO_BOOK'], 'an empty book is no book');
  assert.equal(v.sent.length, 0);
  assert.match(spotTradeWords(empty, 'buy', NAMES), /book/i, 'said in the spot words');
});

test('the book read that does not answer: refused as NO_BOOK, nothing signed', async () => {
  const v = venue({ USDC: 1_000, UBTC: 0 }, { bookFails: true });
  const out = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000 });
  assert.deepEqual(out.problems, ['NO_BOOK']);
  assert.equal(v.sent.length, 0);
});

test('a book the venue has not spoken of for longer than its socket ever stays quiet: the engine stops the order as STALE; twelve seconds — its slowest whole book — still goes', async () => {
  const v = venue({ USDC: 1_000, UBTC: 0 });
  const stale = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, book: BOOK, priceAgeMs: BOOK_QUIET_MS + 1 });
  assert.equal(stale.ok, false);
  assert.ok(stale.problems.includes('STALE'), JSON.stringify(stale.problems));
  assert.equal(v.sent.length, 0);
  const between = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, book: BOOK, priceAgeMs: 12_000 });
  assert.equal(between.ok, true, JSON.stringify(between.problems));
  const fresh = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, book: BOOK, priceAgeMs: 0 });
  assert.equal(fresh.ok, true, JSON.stringify(fresh));
});

test('the terminal’s spot tickets with the page’s book gone stale: never the old levels — the trade tools read the venue’s book of now and price from it; a read that fails refuses', async () => {
  const now = 1_800_000_000_000;
  /* The page last heard the book long ago at 90 000 / 90 001; the venue is at 99 999 / 100 001 now. */
  const old = { book: { bids: [{ price: 90_000, size: 1 }], asks: [{ price: 90_001, size: 1 }] }, down: true, heardAt: now - 4_000 };
  const v = venue({ USDC: 1_000, UBTC: 0 });
  const out = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, ...bookOrRead(old, now) });
  assert.equal(out.ok, true, JSON.stringify(out.problems));
  assert.deepEqual(v.reads, ['@142'], 'the book read at the press');
  assert.ok(Number(v.sent.at(-1).orders[0].p) > 100_001, `the worst price from the venue’s book of now, not from 90 001: ${v.sent.at(-1).orders[0].p}`);
  const failing = venue({ USDC: 1_000, UBTC: 0 }, { bookFails: true });
  const refused = await made(failing).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, ...bookOrRead(old, now) });
  assert.deepEqual([refused.state, refused.problems, failing.sent.length], ['refused', ['NO_BOOK'], 0]);
  /* A live book of the page goes as it is, with how long ago it was heard. */
  const live = venue({ USDC: 1_000, UBTC: 0 });
  const kept = await made(live).placeSpot({ side: 'buy', type: 'market', amount: { usd: 100 } }, { pair: UBTC, mid: 100_000, ...bookOrRead({ book: BOOK, down: false, heardAt: now - 4_000 }, now) });
  assert.equal(kept.ok, true);
  assert.deepEqual(live.reads, [], 'no read: the page’s live book');
});

test('an order under the $10 minimum: refused in the spot words, nothing signed', async () => {
  const v = venue({ USDC: 1_000, UBTC: 1 });
  const out = await made(v).placeSpot({ side: 'buy', type: 'market', amount: { usd: 5 } }, { pair: UBTC, mid: 100_000, book: BOOK, priceAgeMs: 0 });
  assert.deepEqual(out.problems, ['BELOW_MINIMUM']);
  assert.equal(v.sent.length, 0);
  assert.match(spotTradeWords(out, 'buy', NAMES), /\$10/);
});

test('a cheap token is signed on spot’s own grid: the ask clicked is the price sent, eight decimals', async () => {
  const v = venue({ USDC: 1_000, WARS: 0 }, { book: { bids: [0.000576], asks: [0.000579] } });
  const out = await made(v).placeSpot({ side: 'buy', type: 'limit', price: 0.000575, amount: { usd: 100 } }, { pair: WARS, mid: 0.0005775, book: { bids: [{ price: 0.000576, size: 1e6 }], asks: [{ price: 0.000579, size: 1e6 }] }, priceAgeMs: 0 });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.equal(v.sent.at(-1).orders[0].p, '0.000575', 'not the perps grid’s 0.0005');
  const fine = await made(v).placeSpot({ side: 'buy', type: 'limit', price: 0.00057512, amount: { usd: 100 } }, { pair: WARS, mid: 0.0005775, book: { bids: [{ price: 0.000576, size: 1e6 }], asks: [{ price: 0.000579, size: 1e6 }] }, priceAgeMs: 0 });
  assert.equal(fine.ok, true, JSON.stringify(fine.problems));
  assert.equal(v.sent.at(-1).orders[0].p, '0.00057512', 'eight decimals pass the check before signing');
});
