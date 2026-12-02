import assert from "node:assert/strict";
import test from "node:test";

import { FORGET_MS, LINGER_MS, TradeStream } from "./stream.ts";

const T0 = 1_793_661_000_000;
let tid = 1;
const fill = (t, px, sz, side = "buy", coin = "BTC", hash = null) => ({ id: tid++, coin, t, px: String(px), sz: String(sz), price: px, size: sz, side, hash });

/** A page's feed and clock as a test holds them: what is held, the listeners, the timers. */
function rig({ recent = [] } = {}) {
  const r = { now: T0, held: new Map(), holds: 0, releases: 0, states: new Set(), timers: new Map(), next: 1, recentAsks: 0 };
  r.source = {
    hold: (coin, listener) => {
      r.holds += 1;
      r.held.set(coin, listener);
      return () => {
        r.releases += 1;
        r.held.delete(coin);
      };
    },
    recent: async () => {
      r.recentAsks += 1;
      return recent;
    },
    onState: (listener) => {
      r.states.add(listener);
      return () => r.states.delete(listener);
    },
    now: () => r.now,
    setTimer: (run, ms) => {
      const id = r.next++;
      r.timers.set(id, { run, at: r.now + ms });
      return id;
    },
    clearTimer: (id) => r.timers.delete(id),
  };
  r.send = (coin, trades) => r.held.get(coin)?.(trades);
  r.state = (s) => [...r.states].forEach((l) => l(s));
  /* Time moves on: each timer runs at its own moment, in order, and may set the next. */
  r.advance = (ms) => {
    const end = r.now + ms;
    for (;;) {
      const due = [...r.timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      r.timers.delete(due[0]);
      r.now = due[1].at;
      due[1].run();
    }
    r.now = end;
  };
  return r;
}

test("one subscription for every window of the coin; the last to leave lets it go a minute later", async () => {
  const r = rig();
  const stream = new TradeStream("BTC", r.source);
  let heardA = 0;
  let heardB = 0;
  const stopA = stream.listen(() => (heardA += 1));
  const stopB = stream.listen(() => (heardB += 1));
  assert.equal(r.holds, 1, "the venue's trades of the coin asked once");
  r.send("BTC", [fill(T0, 76_810, 0.5), fill(T0 + 5, 76_811, 0.1, "sell")]);
  assert.equal(stream.ring.size, 2);
  assert.equal(stream.state, "live");
  assert.equal(heardA, 1);
  assert.equal(heardB, 1);
  stopA();
  stopB();
  stopB();
  r.advance(LINGER_MS - 1);
  assert.ok(stream.holding, "a window moved or reopened keeps its stream");
  r.advance(1);
  assert.equal(r.releases, 1);
  assert.ok(!stream.holding);
  assert.equal(stream.ring.size, 2, "the trades stay a while");
});

test("the venue's last trades open the stream; a trade heard twice counts once; another coin's never", async () => {
  const r = rig({ recent: [fill(T0 - 2_000, 76_800, 1), fill(T0 - 1_000, 76_801, 1)] });
  const stream = new TradeStream("BTC", r.source);
  stream.listen(() => {});
  const repeat = fill(T0, 76_805, 1);
  r.send("BTC", [repeat, fill(T0 + 1, 1.2, 10, "buy", "ETH")]);
  await new Promise((done) => setImmediate(done));
  r.send("BTC", [repeat]);
  assert.equal(stream.ring.size, 3);
  assert.equal(r.recentAsks, 1);
  assert.equal(stream.wholeFrom, T0 - 2_000, "whole from the oldest of the venue's last trades");
});

test("a dropped socket is a gap, from the drop to the return; so is a stretch no window listened", () => {
  const r = rig();
  const stream = new TradeStream("BTC", r.source);
  const stop = stream.listen(() => {});
  r.send("BTC", [fill(T0, 1, 1)]);
  r.advance(1_000);
  r.state("down");
  assert.equal(stream.state, "down");
  r.advance(4_000);
  r.state("down");
  r.state("open");
  assert.equal(stream.state, "live");
  assert.deepEqual(stream.gaps, [{ from: T0 + 1_000, to: T0 + 5_000 }]);
  stop();
  r.advance(LINGER_MS);
  r.advance(30_000);
  stream.listen(() => {});
  assert.equal(r.holds, 2);
  assert.deepEqual(stream.gaps.at(-1), { from: T0 + 5_000 + LINGER_MS, to: T0 + 5_000 + LINGER_MS + 30_000 });
  assert.equal(r.recentAsks, 1, "the venue's last trades are read once per stream");
});

test("a stream no window opens again is forgotten", () => {
  const r = rig();
  const stream = new TradeStream("BTC", r.source);
  let forgotten = 0;
  stream.onForget = () => (forgotten += 1);
  const stop = stream.listen(() => {});
  stop();
  r.advance(LINGER_MS + FORGET_MS - 1);
  assert.equal(forgotten, 0);
  /* Opened again in time: kept. */
  const again = stream.listen(() => {});
  r.advance(FORGET_MS * 2);
  assert.equal(forgotten, 0);
  again();
  r.advance(LINGER_MS + FORGET_MS);
  assert.equal(forgotten, 1);
});

test("the buffer of a stream keeps its memory bound", () => {
  const r = rig();
  const stream = new TradeStream("BTC", r.source, 100);
  stream.listen(() => {});
  r.send("BTC", Array.from({ length: 250 }, (_, i) => fill(T0 + i, 100 + (i % 7), 1, i % 2 ? "buy" : "sell")));
  assert.equal(stream.ring.size, 100);
  assert.equal(stream.ring.firstSeq, 150);
  assert.ok(stream.ring.bytes <= 100 * 41);
});
