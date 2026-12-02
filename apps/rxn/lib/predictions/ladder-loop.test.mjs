import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from "./hip4.ts";
import { LADDER_KEEP_MS, LADDER_LOCK, ladderLoop } from "./ladder-loop.ts";
import { clearLadder, emptyLadder, ladderView, startLadder, stopLadder } from "./ladder.ts";

// The loop that moves a Demo run while the page is open, on a stand of the test's own: a clock, timers, books and a
// lock it counts. Nothing is read from a network and nothing is signed.

const FIX = JSON.parse(readFileSync(new URL("./fixtures/outcomes.json", import.meta.url), "utf8"));
const events = eventsOf(parseOutcomeMeta(FIX.outcomeMeta), parseOutcomeCtxs([{ universe: [] }, FIX.ctxs]), {}, templatesOf(FIX.outcomeTemplates));
const BTC = events.find((e) => e.id === "o6297");
const CLOSE = Date.UTC(2026, 10, 2, 6, 0);
const T0 = CLOSE - 2 * 3_600_000;
const YES = { bids: [{ price: 0.43, size: 500 }, { price: 0.42, size: 500 }], asks: [{ price: 0.44, size: 500 }] };

/** A page: its record, its clock, its timers, the books it holds, what it wrote to the browser, and — where asked — a lock. */
function stand({ locks = false, price = 111_400 } = {}) {
  const page = { record: startLadder(emptyLadder(T0), BTC, 200, T0).record, now: T0, timers: new Set(), held: new Map(), holds: 0, writes: 0, puts: 0, asked: 0, locked: 0 };
  const deps = {
    get: () => page.record,
    put: (record, keep) => {
      page.record = record;
      page.puts += 1;
      if (keep) page.writes += 1;
    },
    holdBook: (coin, listener) => {
      const hold = { coin, listener };
      page.held.set(hold, hold);
      page.holds += 1;
      if (coin === BTC.markets[0].yes.coin) listener(YES);
      return () => page.held.delete(hold);
    },
    closePrice: async () => {
      page.asked += 1;
      return price;
    },
    now: () => page.now,
    every: (ms, fn) => {
      const timer = { ms, fn };
      page.timers.add(timer);
      return () => page.timers.delete(timer);
    },
    locks: () =>
      locks
        ? {
            request: async (name, hold) => {
              assert.equal(name, LADDER_LOCK);
              page.locked += 1;
              try {
                await hold();
              } finally {
                page.locked -= 1;
              }
            },
          }
        : undefined,
  };
  /** Time passes: every timer alive fires each five seconds, and what it started settles. */
  page.pass = async (ms) => {
    for (let t = 0; t < ms; t += 5_000) {
      page.now += 5_000;
      /* The socket brings a whole book every few seconds, as Hyperliquid's does. */
      for (const hold of page.held.values()) if (hold.coin === BTC.markets[0].yes.coin) hold.listener(YES);
      for (const timer of [...page.timers]) timer.fn();
      await new Promise((r) => setImmediate(r));
    }
  };
  page.loop = ladderLoop(deps);
  return page;
}
const settle = () => new Promise((r) => setImmediate(r));

test("a run that is on moves as soon as the page has its record — no board has to be opened for it", async () => {
  const page = stand();
  assert.deepEqual([page.timers.size, page.held.size, page.record.run.resting.length], [0, 0, 0]);
  page.loop.ensure();
  await settle();
  /* Both sides' books are held, and the first look has placed the ladder. */
  assert.deepEqual([page.timers.size, page.held.size], [1, 2]);
  assert.equal(page.record.run.resting.length, 19);
  assert.equal(page.record.run.lastAt, T0);
  /* Asked again, it starts nothing twice. */
  page.loop.ensure();
  await settle();
  assert.deepEqual([page.timers.size, page.held.size, page.holds], [1, 2, 2]);
});

test("a run nothing happens to is not written every five seconds: once in half a minute, to keep the time of the last look", async () => {
  const page = stand();
  page.loop.ensure();
  await settle();
  assert.equal(page.writes, 1, "the ladder placed");
  await page.pass(60_000);
  assert.equal(page.puts, 13, "the page saw every look");
  assert.equal(page.writes, 1 + 60_000 / LADDER_KEEP_MS, `${page.writes} writes in a minute`);
  assert.equal(page.record.run.lastAt, T0 + 60_000);
});

test("after Stop the run holds no book and writes nothing — until the close, where it reads the result and ends", async () => {
  const page = stand();
  page.loop.ensure();
  await settle();
  page.record = { ...page.record, run: stopLadder(page.record.run, page.now) };
  const before = { writes: page.writes, puts: page.puts, holds: page.holds };
  await page.pass(10 * 60_000);
  assert.equal(page.held.size, 0, "no book is held for a run with nothing resting");
  assert.deepEqual({ writes: page.writes, puts: page.puts, holds: page.holds }, before, "ten minutes: nothing written, nothing held anew");
  assert.equal(page.asked, 0);
  /* The close: the price is asked for, the run ends, and nothing is left running. */
  page.now = CLOSE;
  await page.pass(5_000);
  assert.deepEqual([page.asked, page.record.run.ended.result, page.timers.size, page.held.size], [1, "yes", 0, 0]);
  assert.equal(page.writes, before.writes + 1);
});

test("a run that ends leaves nothing behind: no timer, no book, no lock — by itself, or put away by the person", async () => {
  for (const locks of [false, true]) {
    /* Ended by itself, at the close. */
    const page = stand({ locks });
    page.loop.ensure();
    await settle();
    assert.deepEqual([page.timers.size, page.held.size, page.locked], [1, 2, locks ? 1 : 0], `locks ${locks}: one timer while it runs`);
    await page.pass(CLOSE - T0 + 5_000);
    assert.notEqual(page.record.run.ended, null);
    await settle();
    assert.deepEqual([page.timers.size, page.held.size, page.locked], [0, 0, 0], `locks ${locks}: ended by itself`);
    /* Put away by the person mid-run («Discard»). */
    const other = stand({ locks });
    other.loop.ensure();
    await settle();
    other.loop.stop();
    other.record = clearLadder(other.record, other.now);
    await settle();
    assert.deepEqual([other.timers.size, other.held.size, other.locked], [0, 0, 0], `locks ${locks}: put away`);
    /* And a new run after it starts its own loop. */
    other.record = startLadder(other.record, BTC, 200, other.now).record;
    other.loop.ensure();
    await settle();
    assert.deepEqual([other.timers.size, other.held.size, other.locked], [1, 2, locks ? 1 : 0], `locks ${locks}: the next run`);
    other.loop.stop();
    await settle();
    assert.deepEqual([other.timers.size, other.held.size, other.locked], [0, 0, 0]);
  }
});

/** A stand whose books the test pushes, each with the venue's time: what a socket holds is what the page last got. */
function socket(page) {
  const listeners = new Map();
  const last = new Map();
  page.held.clear();
  const deps = {
    get: () => page.record,
    put: (record) => (page.record = record),
    holdBook: (coin, listener) => {
      const hold = { coin, listener };
      listeners.set(hold, coin);
      page.holds += 1;
      /* Held again while another holder keeps it: the kept book comes at once — whatever its age. */
      if (last.has(coin)) listener(last.get(coin));
      return () => listeners.delete(hold);
    },
    closePrice: async () => 108_000,
    now: () => page.now,
    every: (ms, fn) => {
      const timer = { ms, fn };
      page.timers.add(timer);
      return () => page.timers.delete(timer);
    },
    locks: () => undefined,
  };
  const push = (coin, bid, ask, time) => {
    const book = { bids: [{ price: bid, size: 500 }], asks: [{ price: ask, size: 500 }], time };
    last.set(coin, book);
    for (const [hold, c] of listeners) if (c === coin) hold.listener(book);
  };
  const tick = async () => {
    for (const timer of [...page.timers]) timer.fn();
    await new Promise((r) => setImmediate(r));
  };
  return { deps, push, tick };
}

test("after the machine slept the old book is not a look: the run waits for a book from after the sleep, then says what filled while away", async () => {
  const page = stand();
  const { deps, push, tick } = socket(page);
  const YES_COIN = BTC.markets[0].yes.coin;
  push(YES_COIN, 0.43, 0.44, T0);
  const loop = ladderLoop(deps);
  loop.ensure();
  await settle();
  assert.equal(page.record.run.resting.length, 19);
  const lastLook = page.record.run.lastAt;
  /* An hour asleep. The socket still holds the book from before it: Yes at 43¢. */
  page.now = T0 + 3_600_000;
  await tick();
  assert.deepEqual([page.record.run.fills.length, page.record.run.away, page.record.run.lastAt], [0, null, lastLook], "the old book is no look: the time away is not spent on it");
  /* The market went to 20¢ meanwhile; the first book from after the sleep comes in. */
  push(YES_COIN, 0.2, 0.21, page.now + 1_000);
  page.now += 5_000;
  await tick();
  const run = page.record.run;
  assert.ok(run.fills.length >= 10, `${run.fills.length} rungs bought`);
  assert.deepEqual(run.away, { from: lastLook, to: page.now, throughClose: false });
  const view = ladderView(run, page.now);
  assert.equal(view.away.count, run.fills.length, "every fill is said as bought while away");
  assert.ok(view.away.spentUsd > 100);
  loop.stop();
});

test("woken in the last minute: the old book does not take the orders off unseen — the fresh one says what they bought first", async () => {
  const page = stand();
  const { deps, push, tick } = socket(page);
  const YES_COIN = BTC.markets[0].yes.coin;
  push(YES_COIN, 0.43, 0.44, T0);
  const loop = ladderLoop(deps);
  loop.ensure();
  await settle();
  /* Asleep until thirty seconds before the close. */
  page.now = CLOSE - 30_000;
  await tick();
  assert.equal(page.record.run.resting.length, 19, "no book from after the sleep yet: nothing is taken off unseen");
  push(YES_COIN, 0.2, 0.21, page.now + 500);
  page.now += 5_000;
  await tick();
  const run = page.record.run;
  assert.ok(run.fills.length >= 10 && run.resting.length === 0, `${run.fills.length} bought, ${run.resting.length} resting`);
  assert.ok(ladderView(run, page.now).summary.ifNo.netUsd < -100, "if No wins, the run is down what it bought — not $0");
  loop.stop();
});

test("a book with no time of its own counts once it came after the page woke", async () => {
  const page = stand();
  const { deps, push, tick } = socket(page);
  const YES_COIN = BTC.markets[0].yes.coin;
  push(YES_COIN, 0.43, 0.44, undefined);
  const loop = ladderLoop(deps);
  loop.ensure();
  await settle();
  assert.equal(page.record.run.resting.length, 19);
  page.now = T0 + 3_600_000;
  await tick();
  assert.equal(page.record.run.away, null, "held again on waking, the kept book came before the wake: not a look");
  /* A second after the wake the socket brings a book. */
  page.now += 1_000;
  push(YES_COIN, 0.2, 0.21, undefined);
  page.now += 4_000;
  await tick();
  assert.ok(page.record.run.fills.length >= 10 && page.record.run.away?.to === page.now);
  loop.stop();
});

test("a socket that went quiet while the timers ran: the frozen book is no look — the orders stand to the close and the side that lost is bought", async () => {
  const page = stand();
  const { deps, push, tick } = socket(page);
  const YES_COIN = BTC.markets[0].yes.coin;
  push(YES_COIN, 0.43, 0.44, T0);
  const loop = ladderLoop(deps);
  loop.ensure();
  await settle();
  assert.equal(page.record.run.resting.length, 19);
  /* No book comes again; the timers run once a minute to the close. The market went to 20¢ meanwhile — BTC ends under the level. */
  for (page.now = T0 + 60_000; page.now < CLOSE; page.now += 60_000) await tick();
  assert.ok(page.record.run.lastAt <= T0 + 30_000, "no look on a book older than thirty seconds");
  assert.equal(page.record.run.resting.length, 19, "the last minute did not take them off blind");
  for (page.now = CLOSE; page.now <= CLOSE + 60_000; page.now += 30_000) await tick();
  const run = page.record.run;
  assert.notEqual(run.ended, null);
  assert.equal(run.ended.result, "no");
  assert.ok(run.fills.filter((f) => f.side === "yes").length >= 10, "nothing took the orders off: the Yes orders were bought on the way down");
  assert.ok(ladderView(run, page.now).summary.settled.netUsd < -100, "if No wins the run is down what it bought — not $0");
  loop.stop();
});

test("asleep two minutes, woken in the last minute: the old book is no look, and the fresh one says what the orders bought before they come off", async () => {
  const page = stand();
  const { deps, push, tick } = socket(page);
  const YES_COIN = BTC.markets[0].yes.coin;
  push(YES_COIN, 0.43, 0.44, CLOSE - 150_000);
  page.now = CLOSE - 150_000;
  page.record = { ...page.record, run: { ...page.record.run, lastAt: page.now } };
  const loop = ladderLoop(deps);
  loop.ensure();
  await settle();
  assert.equal(page.record.run.resting.length, 19);
  /* Two minutes asleep — under the three that are «away» — waking thirty seconds before the close. */
  page.now = CLOSE - 30_000;
  await tick();
  assert.equal(page.record.run.resting.length, 19, "the book from before the sleep is no look: nothing taken off blind");
  push(YES_COIN, 0.2, 0.21, page.now + 500);
  page.now += 5_000;
  await tick();
  const run = page.record.run;
  assert.ok(run.fills.length >= 10 && run.resting.length === 0, `${run.fills.length} bought, ${run.resting.length} resting`);
  loop.stop();
});

test("a book with no time of its own, given back on holding again after a wake, is no look — even when the clock moved a millisecond meanwhile", async () => {
  const page = stand();
  const { deps, push, tick } = socket(page);
  /* A clock that moves a millisecond each time it is read. */
  let drift = 0;
  const drifting = { ...deps, now: () => page.now + (drift += 1) };
  const YES_COIN = BTC.markets[0].yes.coin;
  push(YES_COIN, 0.43, 0.44, undefined);
  const loop = ladderLoop(drifting);
  loop.ensure();
  await settle();
  assert.equal(page.record.run.resting.length, 19);
  page.now = T0 + 3_600_000;
  await tick();
  assert.equal(page.record.run.away, null, "the kept book came while holding again: from before the wake");
  page.now += 1_000;
  push(YES_COIN, 0.2, 0.21, undefined);
  page.now += 4_000;
  await tick();
  assert.ok(page.record.run.fills.length >= 10 && page.record.run.away !== null);
  loop.stop();
});

test("the clock set a minute forward: fresh books are taken for fresh within seconds, not after a minute of no looks", async () => {
  const page = stand();
  const { deps, push, tick } = socket(page);
  let offset = 0;
  const shifted = { ...deps, now: () => page.now + offset };
  const YES_COIN = BTC.markets[0].yes.coin;
  push(YES_COIN, 0.43, 0.44, T0);
  const loop = ladderLoop(shifted);
  loop.ensure();
  await settle();
  /* A minute of books every five seconds, each stamped with the venue's own time. */
  for (let i = 0; i < 12; i += 1) {
    page.now += 5_000;
    push(YES_COIN, 0.43, 0.44, page.now);
    await tick();
  }
  assert.equal(page.record.run.lastAt, page.now);
  /* The machine's clock is set a minute forward. The venue's books keep coming as before. */
  offset = 60_000;
  for (let i = 0; i < 8; i += 1) {
    page.now += 5_000;
    push(YES_COIN, 0.43, 0.44, page.now);
    await tick();
  }
  assert.ok(page.record.run.lastAt >= page.now + offset - 25_000, `the last look ${(page.now + offset - page.record.run.lastAt) / 1000} s ago`);
  /* And a book that truly stopped is still old after the jump. */
  const lastBook = page.now;
  for (let i = 0; i < 16; i += 1) {
    page.now += 5_000;
    await tick();
  }
  assert.ok(page.record.run.lastAt <= lastBook + offset + 30_000, "no look on a book older than thirty seconds, after the jump as before it");
  loop.stop();
});

test("a lock another tab holds: this page moves nothing until it is free", async () => {
  const page = stand();
  let free = () => undefined;
  const busy = new Promise((r) => (free = r));
  const waiting = { request: async (_name, hold) => (await busy, hold()) };
  const loop = ladderLoop({ get: () => page.record, put: (record) => (page.record = record), holdBook: () => () => undefined, closePrice: async () => null, now: () => page.now, every: (ms, fn) => (page.timers.add(fn), () => page.timers.delete(fn)), locks: () => waiting });
  loop.ensure();
  await settle();
  assert.equal(page.timers.size, 0);
  /* Put away before the lock came: once it comes, nothing starts. */
  loop.stop();
  free();
  await settle();
  assert.equal(page.timers.size, 0);
});
