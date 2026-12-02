/**
 * The middle a run of RXN's own counts its limits from, through the page's own socket and book feed (`ChartSocket`,
 * `BookFeed`) over a made-up connection: the socket drops while the market moves and comes back; a socket goes quiet
 * without a close; a quiet market's book does not change for minutes. What is held: no price from before the drop, none
 * until the first book heard since, none from a book not heard — nor the socket after it — for `TOP_QUIET_MS`; a book
 * that does not change on a socket that answers its pings is still the price; the run sends nothing without a price,
 * then limits its child from the market as it is.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ChartSocket } from '../chart/socket.ts';
import { BookFeed } from '../book/feed.ts';
import { slicePlan, sliceLimit } from '../../engine/slices.ts';
import { liveMid } from './prices.ts';
import { createTops, TOP_CONFIRM_MS, TOP_QUIET_MS, TOP_READ_EVERY_MS } from './top-book.ts';
import { twapStep } from './twap-run.ts';
import { ETH_PLAN, newTwap, replay, T0 } from './fixtures/replay.mjs';

const settle = () => new Promise((resolve) => setImmediate(resolve));
const level = (px) => ({ px: String(px), sz: '5', n: 1 });
const l2 = (time, mid) => ({ channel: 'l2Book', data: { coin: 'ETH', time, levels: [[level(mid - 0.1), level(mid - 0.2)], [level(mid + 0.1), level(mid + 0.2)]] } });
const bbo = (time, mid) => ({ channel: 'bbo', data: { coin: 'ETH', time, bbo: [level(mid - 0.1), level(mid + 0.1)] } });

/** The page's socket and book feed over a connection the test speaks for, the tab's clock in the test's hand. */
function page(options = {}) {
  const opened = [];
  const timers = [];
  const clock = { now: T0 };
  const open = () => {
    const ws = { readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null };
    ws.send = (text) => ws.sent.push(JSON.parse(text));
    ws.close = () => {
      ws.readyState = 3;
      ws.onclose?.({});
    };
    ws.up = () => {
      ws.readyState = 1;
      ws.onopen?.({});
    };
    ws.say = (message) => ws.onmessage?.({ data: JSON.stringify(message) });
    opened.push(ws);
    return ws;
  };
  const setTimer = (run, ms) => {
    const t = { run, ms, done: false };
    timers.push(t);
    return t;
  };
  const clearTimer = (t) => {
    if (t) t.done = true;
  };
  const socket = new ChartSocket({ open, setTimer, clearTimer, now: () => clock.now });
  const feed = new BookFeed({ socket, market: async () => ({ szDecimals: 4 }), hidden: () => false, onVisible: () => () => {}, redraw: () => {}, now: () => clock.now, setTimer, clearTimer });
  const tops = createTops({ holdBook: (coin, listener) => feed.hold(coin, 'full', listener), onSocketDown: (listener) => socket.onState((state) => void (state === 'down' && listener())), snapshot: options.snapshot ?? (async () => null), now: () => clock.now });
  /** The market data's middle: as old as the socket's last word. */
  let dataMid = 2_000;
  const mid = () => {
    const top = tops.top('ETH');
    return liveMid({ socketUp: socket.up, bid: top?.bid ?? null, ask: top?.ask ?? null, held: Boolean(top), heardAt: top?.heardAt ?? null, now: clock.now, dataMid });
  };
  const retry = () => {
    for (const t of timers.filter((x) => !x.done && x.ms === 1_000)) {
      t.done = true;
      t.run();
    }
  };
  return { opened, clock, socket, feed, tops, mid, retry, setData: (v) => (dataMid = v) };
}

test('the socket drops while the market moves 2,000 → 1,960 and comes back: no price until the first book heard since — never the old 2,000', async () => {
  const p = page();
  const release = p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  ws.up();
  assert.equal(p.mid(), null, 'held and not heard yet: no price, not the market data’s');
  ws.say(l2(T0, 2_000));
  ws.say(bbo(T0, 2_000));
  assert.equal(p.mid(), 2_000);
  /* Down: nothing held is known now. */
  ws.close();
  assert.equal(p.socket.up, false);
  assert.equal(p.mid(), null);
  /* The market moved meanwhile; the socket comes back by itself. */
  p.clock.now += 5_000;
  p.retry();
  const back = p.opened[1];
  back.up();
  assert.equal(p.socket.up, true);
  assert.equal(p.mid(), null, 'back up, nothing heard since: no price — never the 2,000 from before the drop');
  /* A top alone, before the first whole book since: the book is not confirmed yet. */
  back.say(bbo(T0 + 5_000, 1_960));
  assert.equal(p.mid(), null);
  back.say(l2(T0 + 5_000, 1_960));
  assert.equal(p.mid(), 1_960, 'the first book heard since');
  /* A child's limit counted from it: 0.3 % above the market as it is, not 2.35 %. */
  const limit = sliceLimit('long', p.mid(), 30, 4);
  assert.ok(limit <= 1_960 * 1.003 && limit > 1_960, `limit ${limit}`);
  release();
});

test('a socket that goes quiet without a close ages: no price once the held book is not heard for 20 s', async () => {
  const p = page();
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  ws.up();
  ws.say(l2(T0, 2_000));
  p.clock.now += TOP_QUIET_MS;
  assert.equal(p.mid(), 2_000);
  p.clock.now += 1;
  assert.equal(p.socket.up, true, 'the page still thinks the socket is up');
  assert.equal(p.mid(), null, 'not heard for 20 s: no price');
  ws.say(bbo(T0 + TOP_QUIET_MS + 1, 1_990));
  assert.equal(p.mid(), 1_990, 'heard again: live again');
});

test('a hold begun on a book the feed already has: the book it hands at once is not taken — the next one heard is', async () => {
  const p = page();
  /* The page's book block holds the market first; then the socket goes quiet. */
  p.feed.hold('ETH', 'full', () => {});
  await settle();
  const ws = p.opened[0];
  ws.up();
  ws.say(l2(T0, 2_000));
  p.clock.now += 60_000;
  p.tops.hold('ETH');
  assert.equal(p.mid(), null, 'the book handed at the hold is not one heard now');
  ws.say(bbo(T0 + 60_000, 1_950));
  assert.equal(p.mid(), 1_950);
});

test('the run between the drop and the first fresh book: it sends nothing, then limits its child from the market as it is', async () => {
  const p = page();
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  ws.up();
  ws.say(l2(T0, 2_000));
  const v = replay();
  v.s.mid = 1_960;
  const port = { ...v.port, mid: p.mid };
  ws.close();
  p.retry();
  p.opened[1].up();
  let run = await twapStep(newTwap(slicePlan(ETH_PLAN)), port, T0);
  assert.equal(v.s.posts.length, 0, 'no child on the old book');
  p.opened[1].say(l2(T0 + 1_000, 1_960));
  v.setClock(T0 + 1_000);
  run = await twapStep(run, port, T0 + 1_000);
  const sent = v.s.posts.filter((x) => x.action.type === 'order');
  assert.equal(sent.length, 1);
  const px = Number(sent[0].action.orders[0].p);
  assert.ok(px <= 1_960 * 1.003 && px > 1_960, `its limit ${px}: 0.3 % from 1,960`);
  assert.equal(run.children[0].state, 'filled');
});

/** A connection that answers each ping with Hyperliquid's «pong», as the live one does — until `dead`. */
function answering(ws) {
  const state = { dead: false, pings: 0 };
  const send = ws.send;
  ws.send = (text) => {
    send(text);
    if (JSON.parse(text).method === 'ping') {
      state.pings += 1;
      if (!state.dead) ws.say({ channel: 'pong' });
    }
  };
  return state;
}

test('a TWAP on a quiet market, its book unchanged for its whole run and vouched for by the venue’s own: it goes to its end — never «no price»', async () => {
  const market = { mid: 2_000, down: false };
  let read = null;
  const p = page({ snapshot: (coin) => read.snapshot(coin) });
  read = venueBook(p, market);
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  answering(ws);
  ws.up();
  ws.say(l2(T0, 2_000));
  const v = replay();
  const port = { ...v.port, mid: () => (p.clock.now = v.clock(), p.mid()) };
  let run = newTwap(slicePlan(ETH_PLAN));
  for (let at = T0; run.state === 'running' && at <= T0 + 400_000; at += 500) {
    v.setClock(at);
    run = await twapStep(run, port, at);
    await settle();
  }
  assert.equal(run.end, 'FILLED');
  assert.equal(v.s.posts.filter((x) => x.action.type === 'order').length, 10);
});

/**
 * The venue's book read over the info API, as the test says the market stands: its time is the venue's clock now — or,
 * with `lagMs`, an info node behind: the book as it stood then (`oldMid`), its time that far back.
 */
function venueBook(p, market) {
  const reads = [];
  const snapshot = async (coin) => {
    reads.push(p.clock.now);
    if (market.down) return null;
    const mid = market.lagMs ? market.oldMid : market.mid;
    return { bid: mid - 0.1, ask: mid + 0.1, levels: { bids: [[mid - 0.1, 5]], asks: [[mid + 0.1, 5]] }, time: p.clock.now - (market.lagMs ?? 0) };
  };
  return { snapshot, reads };
}

test('the book’s stream goes silent on a live socket while the market moves 2,000 → 1,960: the read of the venue’s book replaces the old price within TOP_CONFIRM_MS — never 2,000 for minutes', async () => {
  const market = { mid: 2_000, down: false };
  let read = null;
  const p = page({ snapshot: (coin) => read.snapshot(coin) });
  read = venueBook(p, market);
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  answering(ws);
  ws.up();
  ws.say(l2(T0, 2_000));
  /* The venue stops sending this book; the socket still answers every ping. The market moves. */
  market.mid = 1_960;
  let moved = null;
  for (let s = 1; s <= 180 && moved === null; s += 1) {
    p.clock.now = T0 + s * 1_000;
    const mid = p.mid();
    await settle();
    if (mid === 1_960) moved = s;
    else assert.ok(mid === 2_000 || mid === null, `${s} s: ${mid}`);
  }
  assert.ok(moved !== null && moved <= TOP_CONFIRM_MS / 1_000 + 2, `the venue’s book taken ${moved} s after the stream went silent`);
});

test('the book’s stream silent and the venue’s book unread (its reads fail): the socket’s words carry the old book no longer than TOP_QUIET_MS', async () => {
  const market = { mid: 2_000, down: true };
  let read = null;
  const p = page({ snapshot: (coin) => read.snapshot(coin) });
  read = venueBook(p, market);
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  answering(ws);
  ws.up();
  ws.say(l2(T0, 2_000));
  let gone = null;
  for (let s = 1; s <= 60 && gone === null; s += 1) {
    p.clock.now = T0 + s * 1_000;
    if (p.mid() === null) gone = s;
    await settle();
  }
  assert.ok(gone !== null && gone <= TOP_QUIET_MS / 1_000 + 1, `no price ${gone} s after the last word of the book`);
  assert.ok(read.reads.length >= 2, 'the venue’s book was asked for');
});

test('a quiet market whose book does not change for three minutes, vouched for by the venue’s own book: the price stands all along, one read per TOP_CONFIRM_MS at most', async () => {
  const market = { mid: 2_000, down: false };
  let read = null;
  const p = page({ snapshot: (coin) => read.snapshot(coin) });
  read = venueBook(p, market);
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  answering(ws);
  ws.up();
  ws.say(l2(T0, 2_000));
  for (let s = 1; s <= 180; s += 1) {
    p.clock.now = T0 + s * 1_000;
    assert.equal(p.mid(), 2_000, `${s} s without a change of the book: still its price`);
    await settle();
  }
  assert.ok(read.reads.length <= 180_000 / TOP_CONFIRM_MS + 1, `${read.reads.length} reads over three minutes`);
  assert.ok(TOP_READ_EVERY_MS < TOP_CONFIRM_MS);
  assert.ok(read.reads.length >= 180_000 / TOP_CONFIRM_MS / 2);
});

test('a read of the venue’s book older than the book held (a node behind) changes nothing; one that comes after the socket dropped is not taken', async () => {
  const p0 = { clock: null };
  const market = { mid: 1_900, down: false };
  let resolve = null;
  const p = page({ snapshot: () => new Promise((r) => (resolve = r)) });
  p0.clock = p.clock;
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  answering(ws);
  ws.up();
  ws.say(l2(T0 + 50_000, 2_000));
  p.clock.now = T0 + TOP_CONFIRM_MS;
  assert.equal(p.mid(), 2_000);
  resolve({ bid: market.mid - 0.1, ask: market.mid + 0.1, levels: { bids: [], asks: [] }, time: T0 });
  await settle();
  assert.equal(p.mid(), 2_000, 'an older read says nothing');
  p.clock.now += TOP_READ_EVERY_MS;
  p.mid();
  ws.close();
  resolve({ bid: market.mid - 0.1, ask: market.mid + 0.1, levels: { bids: [], asks: [] }, time: T0 + 99_000 });
  await settle();
  assert.equal(p.tops.top('ETH').bid, null, 'dropped meanwhile: the read is not taken');
});

test('the book’s stream dead, the market gone 2,000 → 1,960, and the info node a minute behind serving the old book: its read vouches for nothing — no price within TOP_QUIET_MS, never 2,000 as fresh', async () => {
  const market = { mid: 1_960, oldMid: 2_000, lagMs: 60_000, down: false };
  let read = null;
  const p = page({ snapshot: (coin) => read.snapshot(coin) });
  read = venueBook(p, market);
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  answering(ws);
  ws.up();
  ws.say(l2(T0, 2_000));
  let gone = null;
  for (let s = 1; s <= 120; s += 1) {
    p.clock.now = T0 + s * 1_000;
    const mid = p.mid();
    await settle();
    if (mid === null && gone === null) gone = s;
    if (gone !== null) assert.equal(mid, null, `${s} s: the lagging node’s 2,000 taken for fresh`);
  }
  assert.ok(gone !== null && gone <= TOP_QUIET_MS / 1_000 + 1, `no price ${gone} s after the last word of the book`);
  assert.ok(read.reads.length >= 3, 'the venue’s book was asked for');
});

test('a read a moment behind the venue (within TOP_READ_LAG_MS) still vouches — for the moment it was the book, not for now', async () => {
  const market = { mid: 2_000, oldMid: 2_000, lagMs: 2_000, down: false };
  let read = null;
  const p = page({ snapshot: (coin) => read.snapshot(coin) });
  read = venueBook(p, market);
  p.tops.hold('ETH');
  await settle();
  const ws = p.opened[0];
  ws.up();
  ws.say(l2(T0, 2_000));
  p.clock.now = T0 + TOP_CONFIRM_MS;
  p.mid();
  await settle();
  assert.equal(p.tops.top('ETH').heardAt, T0 + TOP_CONFIRM_MS - 2_000, 'vouched as of the moment the node read it');
});
