import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ChartSocket } from '../chart/socket.ts';
import { BookFeed } from '../book/feed.ts';
import { bigOrderBook, HELD_BACK_MS } from './hold.ts';
import { IN_FLIGHT_MS, LINGER_MS } from '../book/feed.ts';
import { bookSocketOnly, countedHold, socketBook } from '../chart/feed.ts';

/**
 * The book a chart's big orders are read from, against the page's own book feed and socket on a virtual clock: whatever
 * the levels hold, the ticket's fine book keeps coming.
 */

const settle = () => new Promise((resolve) => setImmediate(resolve));

function fakeWs() {
  const opened = [];
  const open = (url) => {
    const ws = { url, readyState: 0, sent: [], onopen: null, onmessage: null, onclose: null, onerror: null };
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
  return { opened, open };
}

function virtualTime(start = 1_700_000_000_000) {
  const clock = { now: start };
  let timers = [];
  let seq = 0;
  return {
    clock,
    setTimer: (run, ms) => {
      const t = { run, at: clock.now + Math.max(0, ms), seq: seq++, done: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      if (t) t.done = true;
    },
    async advance(ms) {
      const end = clock.now + ms;
      await settle();
      for (;;) {
        timers = timers.filter((t) => !t.done);
        const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
        if (!next) break;
        clock.now = Math.max(clock.now, next.at);
        next.done = true;
        next.run();
        await settle();
      }
      clock.now = end;
      await settle();
    },
  };
}

/** The page's book feed over a fake socket, as the chart's feed builds it, with the levels' socket-only marks. */
function page({ sz, linger = false }) {
  const time = virtualTime();
  const ws = fakeWs();
  const socket = new ChartSocket({ open: ws.open, now: () => time.clock.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  const socketOnly = new Map();
  const reads = [];
  const feed = new BookFeed({
    socket,
    market: async () => ({ szDecimals: sz }),
    snapshot: async (coin, grouping) => {
      reads.push(grouping);
      return null;
    },
    shown: () => false,
    hidden: () => false,
    onVisible: () => () => {},
    now: () => time.clock.now,
    setTimer: time.setTimer,
    clearTimer: time.clearTimer,
  });
  const deps = {
    peekBook: (coin, grouping) => feed.peek(coin, grouping),
    holdBook: (coin, grouping, listener) => feed.hold(coin, grouping, listener),
    socketBook: (coin, grouping) => {
      const key = `${coin}|${grouping}`;
      socketOnly.set(key, (socketOnly.get(key) ?? 0) + 1);
      return () => socketOnly.set(key, socketOnly.get(key) - 1);
    },
    // Without it a wide grouping let go lingers as any book does.
    ...(linger ? {} : { dropBook: (coin, grouping) => feed.dropIdle(coin, grouping) }),
    now: () => time.clock.now,
  };
  return { time, ws, feed, deps, socketOnly, reads };
}

const wire = (levels) => levels.map((price) => ({ px: String(price), sz: '5000', n: 1 }));
const ladder = (from, step, n = 20) => Array.from({ length: n }, (_, i) => Number((from + step * i).toFixed(8)));
const l2 = (coin, time, bids, asks) => ({ channel: 'l2Book', data: { coin, time, levels: [wire(bids), wire(asks)] } });

/** Whether the page is subscribed now to a market's book at so many significant figures (null — the venue's own step). */
function subscribed(ws, coin, nSigFigs) {
  let on = false;
  for (const m of ws.sent) {
    const sub = m.subscription;
    if (sub?.type !== 'l2Book' || sub.coin !== coin || (sub.nSigFigs ?? null) !== nSigFigs) continue;
    on = m.method === 'subscribe';
  }
  return on;
}

test('a rare coin’s ticket keeps its book: a socket late by more than five seconds holds no wide grouping in its way', async () => {
  // A coin at 0.512 whose venue step is 0.00001, its orders resting on round prices a tenth of a cent apart: every
  // message of its fine book falls on the step of the three-figure grouping (0.001) too.
  const coin = 'RARE';
  const p = page({ sz: 0 });
  const ticket = [];
  p.feed.hold(coin, 'full', (view) => ticket.push(view));
  const levels = bigOrderBook(p.deps, coin);
  await settle();
  // The socket is slow to open (a reconnect, a slow list): nothing of the book comes for six seconds.
  for (let s = 0; s < 6; s += 2) {
    levels.look();
    await p.time.advance(2_000);
  }
  levels.look();
  await settle();
  p.ws.opened[0].up();
  await settle();
  // The venue speaks of the book: the fine book on the round prices, every two seconds.
  for (let i = 0; i < 6; i += 1) {
    p.ws.opened[0].say(l2(coin, p.time.clock.now, ladder(0.511, -0.001), ladder(0.513, 0.001)));
    levels.look();
    await p.time.advance(2_000);
  }
  assert.ok(ticket.length > 0, 'the ticket has its book');
  assert.notEqual(levels.held(), '3', 'the levels hold no grouping that swallows the fine book');
});

/** Bitcoin's books as the venue sends them: the fine one a dollar a step, the wide one a hundred. */
const fineBtc = (time) => l2('BTC', time, ladder(94_999, -1), ladder(95_001, 1));
const wideBtc = (time) => l2('BTC', time, ladder(94_900, -100), ladder(95_100, 100));

test('beside a dense fine book the wide grouping is held through the socket alone, and let go with the fine book', async () => {
  const p = page({ sz: 5 });
  const ticket = [];
  const release = p.feed.hold('BTC', 'full', (view) => ticket.push(view));
  const levels = bigOrderBook(p.deps, 'BTC');
  await settle();
  p.ws.opened[0].up();
  await settle();
  // Each book the venue sends only while it is asked for.
  const say = () => {
    const ws = p.ws.opened[0];
    if (subscribed(ws, 'BTC', null)) ws.say(fineBtc(p.time.clock.now));
    if (subscribed(ws, 'BTC', 3)) ws.say(wideBtc(p.time.clock.now));
  };
  assert.equal(levels.look(), null, 'no book yet: nothing to judge by, nothing held');
  assert.equal(levels.held(), null);
  say();
  assert.equal(levels.look(), null, 'the wide book has not come yet: nothing read from another book meanwhile');
  assert.equal(levels.held(), '3');
  assert.equal(p.socketOnly.get('BTC|3'), 1, 'socket only');
  for (let i = 0; i < 5; i += 1) {
    await p.time.advance(2_000);
    say();
    assert.equal(levels.look()?.grouping, '3');
  }
  assert.ok(ticket.length >= 6, 'every fine book reached the ticket');
  assert.ok(ticket.every((view) => view.grouping === 'full' && view.book.bids[0].price === 94_999), 'the ticket’s book is the fine one');
  release();
  for (let i = 0; i < 6; i += 1) {
    await p.time.advance(2_000);
    say();
    levels.look();
  }
  assert.equal(levels.look(), null, 'the fine book gone from the page: nothing to judge by');
  assert.equal(levels.held(), null);
  assert.equal(p.socketOnly.get('BTC|3'), 0, 'the wide grouping let go');
});

/** How the chart looks at its big orders: every two seconds (`TICK_MS`, `components/chart/Levels.tsx`). */
const TICK_MS = 2_000;

/**
 * Bitcoin's fine book turns to round prices only, a hundred apart, while its top keeps the book heard: each message of the
 * fine book falls on the wide step and passes for the wide one's. Both books come every `every` ms — the wide one `lag` ms
 * after the fine (0: in step). Returns how long the ticket's book stood still from the first book on round prices the
 * venue sent till the ticket had one, and whether the ticket's book was heard all along (what it judges whether it may
 * count from it by).
 */
async function swallowed({ every, lag = 0, linger = false }) {
  const p = page({ sz: 5, linger });
  const ticket = [];
  p.feed.hold('BTC', 'full', (view) => ticket.push(view));
  const levels = bigOrderBook(p.deps, 'BTC');
  await settle();
  p.ws.opened[0].up();
  await settle();
  // Dense, the fine book rests a step under the top that turns to round prices; laid over it, the old levels stay dense.
  let round = false;
  const fine = (time) => (round ? l2('BTC', time, ladder(94_900, -100), ladder(95_100, 100)) : l2('BTC', time, ladder(94_899, -1), ladder(95_101, 1)));
  const top = (time) => ({ channel: 'bbo', data: { coin: 'BTC', time, bbo: [{ px: round ? '94900' : '94899', sz: '1', n: 1 }, { px: round ? '95100' : '95101', sz: '1', n: 1 }] } });
  let nextBook = p.time.clock.now;
  let nextWide = p.time.clock.now + lag;
  let nextLook = p.time.clock.now;
  let sentAt = null;
  let tookAt = null;
  let heard = true;
  for (let ms = 0; ms < 180_000 && tookAt === null; ms += 250) {
    const now = p.time.clock.now;
    const ws = p.ws.opened[0];
    if (ms === 30_000) round = true;
    if (now >= nextBook) {
      if (subscribed(ws, 'BTC', null)) ws.say(fine(now));
      if (round && sentAt === null) sentAt = now;
      nextBook += every;
    }
    if (now >= nextWide) {
      if (subscribed(ws, 'BTC', 3)) ws.say(wideBtc(now));
      nextWide += every;
    }
    ws.say(top(now));
    if (now >= nextLook) {
      levels.look();
      nextLook += TICK_MS;
    }
    if (round && ms === 30_000) assert.equal(levels.held(), '3', 'the wide grouping held beside the dense fine book');
    if (sentAt !== null && ticket.at(-1)?.book.bids[1]?.price === 94_800) tookAt = now;
    else if (sentAt !== null && now - (ticket.at(-1)?.heardAt ?? -Infinity) > 1_000) heard = false;
    await p.time.advance(250);
  }
  assert.ok(tookAt !== null, 'the ticket has the round book in the end');
  return { still: tookAt - sentAt, heard, held: levels.held() };
}

test('a fine book the wide grouping swallows, its top keeping it heard, stands still for the ticket a few seconds at the most', async () => {
  for (const every of [1_000, 2_000, 5_000, 12_000]) {
    const { still, heard, held } = await swallowed({ every });
    // Held back once the wide book has come again past the fine one by `HELD_BACK_MS`, let go at the next look, its last
    // messages kept from the fine book `IN_FLIGHT_MS`, then the fine book's next message.
    const most = HELD_BACK_MS + TICK_MS + IN_FLIGHT_MS + every;
    assert.ok(heard, `every ${every} ms: the ticket's book was heard all along — it would have counted from the old one`);
    assert.ok(still <= most, `every ${every} ms: stood still ${still} ms, at the most ${most}`);
    assert.equal(held, null, 'not held again while the fine book is sparse');
  }
});

test('books out of step — the wide one 7 to 11 seconds after the fine, both every twelve — keep the ticket’s book still no longer than books in step', async () => {
  const every = 12_000;
  for (const lag of [7_000, 8_000, 9_000, 10_000, 11_000]) {
    const { still, heard, held } = await swallowed({ every, lag });
    // However late the wide book's own messages come, the fine book's first message on round prices is taken as the wide
    // one's (it fits the wide step), with the fine book's time: the wide book has come twice since the fine one's last
    // time at once, and it is let go at the next look — as in step, never a whole message of the fine book later.
    const most = HELD_BACK_MS + TICK_MS + IN_FLIGHT_MS + every;
    assert.ok(heard, `${lag} ms late: the ticket's book was heard all along`);
    assert.ok(still <= most, `${lag} ms late: stood still ${still} ms, at the most ${most}`);
    assert.equal(held, null, 'not held again while the fine book is sparse');
  }
});

test('lingering, the wide grouping let go would keep the fine book from the ticket the feed’s linger more: it goes at once', async () => {
  const at = await swallowed({ every: 2_000 });
  const lingered = await swallowed({ every: 2_000, linger: true });
  assert.ok(lingered.still - at.still >= LINGER_MS - TICK_MS, `lingering ${lingered.still} ms, at once ${at.still} ms`);
});

test('two books sent out of step — the wide one nine seconds after the fine, both every twelve — never let the wide grouping go', async () => {
  const p = page({ sz: 5 });
  const ticket = [];
  p.feed.hold('BTC', 'full', (view) => ticket.push(view));
  const levels = bigOrderBook(p.deps, 'BTC');
  await settle();
  p.ws.opened[0].up();
  await settle();
  const ws = p.ws.opened[0];
  const t0 = p.time.clock.now;
  ws.say(fineBtc(t0));
  levels.look();
  assert.equal(levels.held(), '3');
  for (let s = 1; s <= 240; s += 1) {
    await p.time.advance(1_000);
    const now = p.time.clock.now;
    if (s % 12 === 0) ws.say(fineBtc(now));
    if (s % 12 === 9) ws.say(wideBtc(now));
    if (s % 2 === 0) levels.look();
    assert.equal(levels.held(), '3', `held at ${s} s`);
  }
  assert.equal(ws.sent.filter((m) => m.method === 'subscribe' && m.subscription?.nSigFigs === 3).length, 1, 'asked once, never let go and asked again');
  assert.equal(ticket.filter((view) => view.depthAt > t0).length >= 20, true, 'every fine book reached the ticket');
});

test('on the desk of ladders the levels’ wide book is read over the info API not once, at the desk’s pace or any other', async () => {
  // The desk draws Bitcoin's fine book and reads it at its pace; the chart beside it holds the wide grouping for its big
  // orders. The page's feed as the chart's feed builds it: holds counted, the levels' grouping following the socket alone.
  const time = virtualTime();
  const ws = fakeWs();
  const socket = new ChartSocket({ open: ws.open, now: () => time.clock.now, setTimer: time.setTimer, clearTimer: time.clearTimer });
  const reads = [];
  const feed = new BookFeed({
    socket,
    market: async () => ({ szDecimals: 5 }),
    snapshot: async (coin, grouping) => {
      reads.push(grouping);
      return null;
    },
    socketOnly: bookSocketOnly,
    pace: (coin) => (coin === 'BTC' ? 2_000 : null),
    shown: (coin, grouping) => grouping === 'full',
    hidden: () => false,
    onVisible: () => () => {},
    now: () => time.clock.now,
    setTimer: time.setTimer,
    clearTimer: time.clearTimer,
  });
  const holdBook = countedHold((coin, grouping, listener) => feed.hold(coin, grouping, listener));
  const releaseDesk = holdBook('BTC', 'full', () => {});
  const levels = bigOrderBook({ peekBook: (coin, grouping) => feed.peek(coin, grouping), holdBook, socketBook }, 'BTC');
  await settle();
  ws.opened[0].up();
  await settle();
  const say = () => {
    const w = ws.opened[0];
    if (subscribed(w, 'BTC', null)) w.say(fineBtc(time.clock.now));
    if (subscribed(w, 'BTC', 3)) w.say(wideBtc(time.clock.now));
    w.say({ channel: 'bbo', data: { coin: 'BTC', time: time.clock.now, bbo: [{ px: '94999', sz: '1', n: 1 }, { px: '95001', sz: '1', n: 1 }] } });
  };
  say();
  levels.look();
  assert.equal(levels.held(), '3');
  for (let i = 0; i < 30; i += 1) {
    await time.advance(2_000);
    say();
    assert.equal(levels.look()?.grouping, '3');
  }
  assert.equal(reads.filter((g) => g === '3').length, 0, 'the wide book: socket only');
  assert.ok(reads.filter((g) => g === 'full').length >= 20, 'the desk’s own book read at its pace as before');
  levels.release();
  releaseDesk();
  assert.equal(bookSocketOnly('BTC', '3'), false, 'nothing left marked');
});
