import { test } from "node:test";
import assert from "node:assert/strict";

import { PLAYBACK_DELAY_MS, valueAt } from "./ease.ts";
import { KEEP_MS, TickFeed, holdFeed } from "./feed.ts";

const t = (id, ms, price, size = 1, side = "buy", hash = null) => ({ id, coin: "BTC", t: ms, px: String(price), price, size, side, hash });

function feedWith(over = {}) {
  let listener = null;
  let released = 0;
  const deps = {
    holdTrades: (coin, l) => {
      listener = l;
      return () => {
        released += 1;
      };
    },
    up: () => over.up?.() ?? true,
    facts: () => ({ tickUsd: 1, dayVolumeUsd: 2e9, bigTradeUsd: 250_000 }),
    now: over.now ?? (() => 100_000),
  };
  return { deps, hear: (trades) => listener?.(trades), released: () => released };
}

test("trades become the line's steps on the playback clock and taker orders its dots; a repeat counts once", () => {
  const { deps, hear } = feedWith();
  const feed = new TickFeed("BTC", deps);
  feed.start();
  assert.equal(feed.snapshot.state, "cold");
  // The venue's clock runs 300 ms behind the browser's here.
  hear([t(1, 99_700, 100), t(2, 99_700, 101, 2, "buy", "0x" + "a".repeat(64)), t(3, 99_700, 102, 1, "buy", "0x" + "a".repeat(64))]);
  const snap = feed.snapshot;
  assert.equal(snap.state, "live");
  assert.equal(snap.mark, 102);
  assert.equal(snap.steps.at(-1).p, 102);
  assert.equal(snap.steps[0].t, 100_000, "placed on the browser's clock");
  assert.deepEqual(snap.fills.map((f) => [f.id, f.usd]), [["1", 100], ["2", 306]], "one taker's sweep is one dot");
  assert.equal(snap.fills[0].at, 99_700, "the venue's own time is kept for the tape");
  hear([t(3, 99_700, 102)]);
  assert.equal(feed.snapshot.version, snap.version, "nothing new, nothing redrawn");
  assert.equal(valueAt(snap.steps, 100_000 + PLAYBACK_DELAY_MS + 1_000), 102);
});

test("an old trade repeated when the socket opens never sets the clock", () => {
  const { deps, hear } = feedWith();
  const feed = new TickFeed("BTC", deps);
  feed.start();
  hear([t(1, 40_000, 100)]);
  assert.equal(feed.snapshot.steps[0].t, 40_000, "placed at its own time: the clock is not moved by it");
  hear([t(2, 99_800, 101)]);
  assert.equal(feed.snapshot.steps.at(-1).t, 100_000, "the first fresh trade sets it");
});

test("the socket's drop makes the last trades stale; the facts follow the market's day; five minutes kept", () => {
  let up = true;
  let now = 100_000;
  const { deps, hear } = feedWith({ up: () => up, now: () => now });
  const feed = new TickFeed("BTC", deps);
  feed.start();
  feed.refresh();
  assert.equal(feed.snapshot.state, "cold");
  hear([t(1, 100_000, 100)]);
  up = false;
  feed.refresh();
  assert.equal(feed.snapshot.state, "stale");
  up = true;
  feed.refresh();
  assert.equal(feed.snapshot.state, "live");
  assert.equal(feed.snapshot.market.bigTradeUsd, 250_000);
  now += KEEP_MS + PLAYBACK_DELAY_MS + 10_000;
  hear([t(2, now, 101)]);
  assert.deepEqual(feed.snapshot.fills.map((f) => f.id), ["2"]);
});

test("one feed per market for every chart and tape; the last release lets the trades go", () => {
  const { deps, released } = feedWith();
  const a = holdFeed("SOL", deps);
  const b = holdFeed("SOL", deps);
  assert.equal(a.feed, b.feed);
  a.release();
  a.release();
  assert.equal(released(), 0);
  b.release();
  assert.equal(released(), 1);
  const c = holdFeed("SOL", deps);
  assert.notEqual(c.feed, a.feed, "a new feed after the last went");
  c.release();
});

test("the venue's last trades open the line: before the socket, as trades; after it, only the older ones, laid before — the head keeps the newest price", async () => {
  const { deps, hear } = feedWith();
  let answer;
  deps.recent = () => new Promise((resolve) => (answer = resolve));
  const feed = new TickFeed("BTC", deps);
  feed.start();
  hear([t(10, 99_700, 105)]);
  answer([t(7, 98_000, 101), t(8, 98_500, 102), t(9, 99_000, 103), t(10, 99_700, 105), t(11, 99_900, 99)]);
  await new Promise((resolve) => setImmediate(resolve));
  const snap = feed.snapshot;
  assert.deepEqual(snap.steps.map((s) => s.p), [101, 102, 103, 105], "older ones first, the socket's newest last; a read newer than it is not laid");
  assert.equal(snap.steps.at(-1).p, 105);
  assert.ok(snap.steps.every((s, i) => i === 0 || s.t >= snap.steps[i - 1].t), "in time order");
  const cold = feedWith();
  cold.deps.recent = async () => [t(1, 98_000, 100), t(2, 99_000, 101)];
  const fresh = new TickFeed("BTC", cold.deps);
  fresh.start();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(fresh.snapshot.mark, 101, "a line with nothing yet opens on the venue's trades");
});
