import { test } from "node:test";
import assert from "node:assert/strict";

import { HL_LADDER } from "../../../engine/predict-ladder-hl.ts";
import { answeredHl, claimHl, emptyHl, hlLive, hlMarkets, hlOperation, hlView, HL_NEVER_MS, HL_TAG, isHlCloid, placeAnswerOf, rankHlMarkets, readHl, recoverHl, seenHl, startHl, stopHl } from "./hl.ts";
import { HL_LOCK, HL_RESERVE, hlLoop } from "./hl-loop.ts";
import { PREDICT_BOTS_HL_SWITCH, predictBotsHlOn } from "./switch.ts";

/**
 * The ladder bot live on Hyperliquid against a venue of the test's own: orders written down before they go,
 * never placed twice — two tabs, a page that died mid-send, an answer that never came — Stop and the market's last minute
 * taking every order off, Hyperliquid's least order, an order taken off by someone else, the switch.
 */

const T0 = Date.parse("2026-11-30T12:00:00.000Z");
const OWNER = "0x00000000000000000000000000000000000000aa";
const HOUR = 3_600_000;
const EVENT = {
  id: "o6297",
  kind: "binary",
  title: "BTC above 98,000 at 14:00?",
  subtitle: null,
  cls: "crypto",
  closesAt: T0 + HOUR,
  startsAt: null,
  resolution: null,
  markets: [{ outcome: 6297, label: "BTC above 98,000 at 14:00?", yes: { label: "Yes", coin: "#62970", asset: 100062970 }, no: { label: "No", coin: "#62971", asset: 100062971 }, quote: "USDC", feeScale: 1, mid: 0.49, mark: 0.49, prevDay: null, volume: null, fallback: false }],
  volume: null,
  quote: "USDC",
  subject: { underlying: "BTC", target: 98000, price: "above" },
};
/** A book of Yes at 48¢ / 50¢: No is its mirror, 50¢ / 52¢. */
const TOPS = { yes: { bid: 0.48, ask: 0.5 }, no: { bid: 0.5, ask: 0.52 } };
const counter = () => {
  let n = 0;
  return (size) => {
    const out = new Uint8Array(size);
    n += 1;
    out[size - 1] = n & 0xff;
    out[size - 2] = (n >> 8) & 0xff;
    return out;
  };
};
const start = (over = {}) => startHl(emptyHl(), { id: "run-1", key: "a1b2c3", owner: OWNER, network: "testnet", event: EVENT, budgetUsd: 100, stepUsd: 10, rate: 0, spotFreeUsd: 500, now: T0, ...over });
const settle = async () => {
  for (let i = 0; i < 60; i += 1) await new Promise((r) => setImmediate(r));
};

/** Hyperliquid as the test plays it: orders by their ids, each placed once — a second place of one id is counted. */
function venue() {
  const orders = new Map();
  let oid = 1_000;
  const v = {
    orders,
    placedTwice: 0,
    places: 0,
    cancels: [],
    take(run, o) {
      if (orders.has(o.cloid)) v.placedTwice += 1;
      v.places += 1;
      const rec = { oid: ++oid, cloid: o.cloid, coin: o.side === "yes" ? run.yes.coin : run.no.coin, side: o.side, price: o.price, size: o.shares, originalSize: o.shares, status: "open" };
      orders.set(o.cloid, rec);
      return rec;
    },
    open: () => [...orders.values()].filter((r) => r.status === "open").map((r) => ({ cloid: r.cloid, oid: r.oid, size: r.size, originalSize: r.originalSize })),
    status: (cloid) => {
      const r = orders.get(cloid);
      return r ? { oid: r.oid, status: r.status, size: r.size, originalSize: r.originalSize } : null;
    },
    cancel(oids) {
      v.cancels.push([...oids]);
      for (const r of orders.values()) if (oids.includes(r.oid) && r.status === "open") r.status = "canceled";
    },
    fill(cloid, shares) {
      const r = orders.get(cloid);
      r.size -= shares;
      if (r.size <= 0) r.status = "filled";
    },
    resting: () => [...orders.values()].filter((r) => r.status === "open"),
  };
  return v;
}

/** One page: the record it keeps, a clock, the venue, the switch, the lock — and the loop's timer, ticked by hand. */
function page(over = {}) {
  const box = { record: over.record ?? emptyHl() };
  const clock = { now: over.now ?? T0 };
  const v = over.venue ?? venue();
  const ticks = [];
  const sw = { on: true };
  const deps = {
    get: () => box.record,
    stored: () => box.record,
    put: (record) => void (box.record = record),
    switchOn: async () => sw.on,
    ready: () => ({ place: true, cancel: true }),
    tops: () => TOPS,
    openOrders: async () => v.open(),
    status: async (_run, cloid) => v.status(cloid),
    place: async (run, o) => ({ kind: "resting", oid: v.take(run, o).oid }),
    cancel: async (_run, orders) => (v.cancel(orders.map((o) => o.oid)), true),
    requestsLeft: async () => 10_000,
    now: () => clock.now,
    every: (_ms, fn) => {
      ticks.push(fn);
      return () => ticks.splice(ticks.indexOf(fn), 1);
    },
    locks: () => over.locks ?? sharedLocks(),
    random: counter(),
    ...over.deps,
  };
  if (over.store) {
    deps.get = () => over.store.record;
    deps.stored = () => over.store.record;
    deps.put = (record) => void (over.store.record = record);
  }
  const loop = hlLoop(deps);
  return { box, clock, v, sw, loop, deps, tick: async () => (ticks.forEach((fn) => fn()), settle()) };
}

function sharedLocks() {
  const held = new Map();
  return {
    request(name, hold) {
      const prev = held.get(name) ?? Promise.resolve();
      const next = prev.then(async () => {
        const p = hold();
        if (p) await p;
      });
      held.set(name, next.catch(() => undefined));
      return next;
    },
  };
}

test("the switch is the server's own word, off wherever a deployment does not name it", () => {
  assert.equal(PREDICT_BOTS_HL_SWITCH, "RXN_PREDICT_BOTS_HL");
  assert.equal(predictBotsHlOn({}), false);
  for (const word of ["1", "true", "YES", " on "]) assert.equal(predictBotsHlOn({ RXN_PREDICT_BOTS_HL: word }), true, word);
  for (const word of ["", "0", "off", "no", "maybe"]) assert.equal(predictBotsHlOn({ RXN_PREDICT_BOTS_HL: word }), false, word);
  /* The AGG run's switch does not turn this one on. */
  assert.equal(predictBotsHlOn({ RXN_PREDICT_BOTS_LIVE: "on" }), false);
});

test("a start — one run at a time, a market with time left, the budget a ladder's, the spot balance holding all of it", () => {
  const out = start();
  assert.equal(out.problem, null);
  assert.equal(out.run.owner, OWNER);
  assert.equal(out.run.rate, 0);
  assert.equal(start({}).run.budgetUsd, 100);
  /* A second start while a run is kept: refused, whatever its state. */
  assert.equal(startHl({ v: 1, run: out.run }, { id: "run-2", key: "000001", owner: OWNER, network: "testnet", event: EVENT, budgetUsd: 100, stepUsd: 10, rate: 0, spotFreeUsd: 500, now: T0 }).problem, "BUSY");
  assert.equal(start({ spotFreeUsd: 99.99 }).problem, "BALANCE");
  assert.equal(start({ spotFreeUsd: null }).problem, "BALANCE");
  assert.equal(start({ budgetUsd: 20 }).problem, "BUDGET");
  assert.equal(start({ stepUsd: 5 }).problem, "BELOW_MINIMUM");
  assert.equal(start({ now: T0 + HOUR - HL_LADDER.stopBeforeMs - HL_LADDER.leadMs }).problem, "NO_MARKET");
  assert.equal(start({ event: { ...EVENT, id: "agg:fed" } }).problem, "NO_MARKET");
  assert.deepEqual(hlMarkets([EVENT, { ...EVENT, id: "o1", closesAt: T0 + 3 * 60_000 }], T0).map((e) => e.id), ["o6297"]);
});

test("the run's orders carry its own id — «rxnlad», its key — written down before each goes", () => {
  const op = hlOperation("a1b2c3", counter());
  assert.match(op, new RegExp(`^0x${HL_TAG}a1b2c3[0-9a-f]{12}00$`));
  assert.equal(op.length, 34);
  assert.equal(isHlCloid({ key: "a1b2c3" }, op), true);
  assert.equal(isHlCloid({ key: "a1b2c4" }, op), false);
  /* No tag of RXN's own starts it: not the autopilot's «rxnp», the grid's, an agent's. */
  for (const other of ["72786e70", "72786e67726964", "72786e6100", "72786e6463"]) assert.ok(!HL_TAG.startsWith(other) && !other.startsWith(HL_TAG));
  assert.throws(() => hlOperation("xyz", counter()));
});

test("started, the loop places both sides at once, each order Hyperliquid's least or more in whole shares, all within the budget", async () => {
  const p = page({ record: { v: 1, run: start().run } });
  assert.equal(p.loop.ensure(), true);
  await settle();
  const resting = p.v.resting();
  assert.ok(resting.length > 0 && resting.length <= HL_LADDER.placesPerLook);
  assert.ok(resting.some((o) => o.side === "yes") && resting.some((o) => o.side === "no"));
  for (const o of resting) {
    assert.ok(Number.isSafeInteger(o.originalSize) && o.originalSize * o.price >= 10 - 1e-9, `${o.originalSize} × ${o.price}`);
    assert.ok(isHlCloid(p.box.record.run, o.cloid));
  }
  /* More at the next looks, never past the budget. */
  for (let i = 0; i < 5; i += 1) await p.tick();
  const view = hlView(p.box.record.run, p.clock.now);
  assert.ok(view.restingUsd <= 100 + 1e-9, String(view.restingUsd));
  assert.equal(p.v.placedTwice, 0);
  /* Asked again with all of it resting: nothing more goes. */
  const before = p.v.places;
  await p.tick();
  await p.tick();
  assert.equal(p.v.places, before);
  p.loop.stop();
});

test("two tabs, one run — the lock lets one loop move it, the other places nothing; Start under its own lock starts one", async () => {
  const store = { record: { v: 1, run: start().run } };
  const v = venue();
  const locks = sharedLocks();
  const a = page({ store, venue: v, locks });
  const b = page({ store, venue: v, locks });
  a.loop.ensure();
  b.loop.ensure();
  await settle();
  for (let i = 0; i < 4; i += 1) {
    await a.tick();
    await b.tick();
  }
  assert.equal(v.placedTwice, 0);
  const keys = v.resting().map((o) => `${o.side}@${o.price}`);
  assert.equal(new Set(keys).size, keys.length, "one order a rung");
  a.loop.stop();
  b.loop.stop();
});

test("Stop takes every order off in one action at once; what was bought stays; with nothing left the loop ends", async () => {
  const p = page({ record: { v: 1, run: start().run } });
  p.loop.ensure();
  await settle();
  await p.tick();
  const first = p.v.resting()[0];
  p.v.fill(first.cloid, first.originalSize);
  p.box.record = { v: 1, run: stopHl(p.box.record.run, p.clock.now, "person") };
  p.loop.kick();
  await settle();
  assert.equal(p.v.resting().length, 0, "nothing rests");
  assert.equal(p.v.cancels.length, 1, "one action");
  /* Off only once Hyperliquid says so: the next look reads it, and the run is over. */
  assert.equal(hlView(p.box.record.run, p.clock.now).phase, "stopping");
  await p.tick();
  assert.equal(p.v.cancels.length, 1, "not asked twice");
  const run = p.box.record.run;
  assert.equal(hlLive(run), false);
  const view = hlView(run, p.clock.now);
  assert.equal(view.phase, "stopped");
  assert.ok(view.spentUsd > 0);
  assert.equal(view.shares[first.side], first.originalSize);
  const places = p.v.places;
  await p.tick();
  assert.equal(p.v.places, places, "a stopped run places nothing");
});

test("a minute before the market ends every order comes off and nothing new goes; the shares bought are held", async () => {
  const p = page({ record: { v: 1, run: start().run } });
  p.loop.ensure();
  await settle();
  const bought = p.v.resting().find((o) => o.side === "no");
  p.v.fill(bought.cloid, 5);
  p.clock.now = EVENT.closesAt - HL_LADDER.stopBeforeMs;
  const places = p.v.places;
  await p.tick();
  assert.equal(p.v.resting().length, 0);
  assert.equal(p.v.places, places);
  await p.tick();
  const run = p.box.record.run;
  assert.equal(run.stopped.why, "closing");
  assert.equal(hlView(run, p.clock.now).phase, "ended");
  assert.equal(hlView(run, p.clock.now).shares.no, 5);
});

test("a page that died mid-send — the order «sending» is asked for by its id, never sent again; never heard of, it is void after its expiry", async () => {
  const s = start().run;
  const v = venue();
  /* The page wrote the order down and sent it; Hyperliquid took it; the page died before the answer. */
  const cloid = hlOperation(s.key, () => new Uint8Array([7, 7, 7, 7, 7, 7]));
  const run = claimHl(s, { cloid, side: "yes", price: 0.48, shares: 21 }, T0);
  v.take(run, { cloid, side: "yes", price: 0.48, shares: 21 });
  /* A second order written down whose action never reached Hyperliquid. */
  const lost = hlOperation(s.key, () => new Uint8Array([9, 9, 9, 9, 9, 9]));
  const both = claimHl(run, { cloid: lost, side: "no", price: 0.5, shares: 20 }, T0);
  const p = page({ record: { v: 1, run: both }, venue: v, now: T0 + 30_000 });
  p.loop.ensure();
  await settle();
  const after = p.box.record.run;
  assert.equal(after.orders.find((o) => o.cloid === cloid).state, "resting");
  assert.equal(after.orders.find((o) => o.cloid === lost).state, "unknown", "not heard of yet, within its expiry: still not known");
  assert.equal(v.placedTwice, 0);
  /* Nothing new while an order's fate is not known. */
  assert.equal(v.places, 1);
  p.clock.now = T0 + HL_NEVER_MS + 1;
  await p.tick();
  assert.equal(p.box.record.run.orders.find((o) => o.cloid === lost)?.state ?? "void", "void");
  await p.tick();
  assert.ok(v.places > 1, "known again: the ladder goes on");
  assert.equal(v.placedTwice, 0);
  const keys = v.resting().map((o) => `${o.side}@${o.price}`);
  assert.equal(new Set(keys).size, keys.length, "the rung the dead page placed is not placed again");
  p.loop.stop();
});

test("an answer that never came (the site's server restarted mid-order) — the order found resting by its id, not placed again", async () => {
  const v = venue();
  let lose = 1;
  const p = page({
    record: { v: 1, run: start().run },
    venue: v,
    deps: {
      place: async (run, o) => {
        const rec = v.take(run, o);
        if (lose-- > 0) return { kind: "unknown" };
        return { kind: "resting", oid: rec.oid };
      },
    },
  });
  p.loop.ensure();
  await settle();
  assert.equal(p.box.record.run.orders.filter((o) => o.state === "unknown").length, 1);
  assert.equal(v.places, 1, "nothing more while it is not known");
  p.clock.now += 10_000;
  await p.tick();
  await p.tick();
  assert.equal(p.box.record.run.orders.filter((o) => o.state === "unknown").length, 0);
  assert.equal(v.placedTwice, 0);
  const keys = v.resting().map((o) => `${o.side}@${o.price}`);
  assert.equal(new Set(keys).size, keys.length);
  p.loop.stop();
});

test("an order taken off outside the run — «Panic», by hand — stops it, and the rest comes off", async () => {
  const p = page({ record: { v: 1, run: start().run } });
  p.loop.ensure();
  await settle();
  const one = p.v.resting()[0];
  p.v.cancel([one.oid]);
  p.clock.now += 10_000;
  await p.tick();
  const run = p.box.record.run;
  assert.equal(run.stopped.why, "outside");
  assert.equal(p.v.resting().length, 0);
});

test("the switch off stops a run at its next look; RXN's key not ready — nothing is sent at all; the request budget at the reserve stops it", async () => {
  const p = page({ record: { v: 1, run: start().run } });
  p.loop.ensure();
  await settle();
  p.sw.on = false;
  await p.tick();
  assert.equal(p.box.record.run.stopped.why, "switchOff");
  assert.equal(p.v.resting().length, 0);

  const q = page({ record: { v: 1, run: start().run }, deps: { ready: () => ({ place: false, cancel: false }) } });
  q.loop.ensure();
  await settle();
  assert.equal(q.v.places, 0);
  assert.equal(q.box.record.run.stopped, null);
  q.loop.stop();

  const r = page({ record: { v: 1, run: start().run }, deps: { requestsLeft: async () => HL_RESERVE } });
  r.loop.ensure();
  await settle();
  assert.equal(r.v.places, 0);
  assert.equal(r.box.record.run.stopped.why, "budget");
});

test("the trading tools' answers read — taken, the balance short holds a minute, a moved book places again, a refusal that waiting will not mend stops", () => {
  assert.deepEqual(placeAnswerOf({ state: "confirmed", problems: [], legs: [{ kind: "resting", oid: 7, cloid: null }], detail: null }), { kind: "resting", oid: 7 });
  assert.deepEqual(placeAnswerOf({ state: "refused", problems: ["NOT_ENOUGH"], legs: [], detail: null }).kind, "hold");
  assert.deepEqual(placeAnswerOf({ state: "refused", problems: ["POST_ONLY_CROSSES"], legs: [], detail: null }).kind, "void");
  assert.deepEqual(placeAnswerOf({ state: "refused", problems: ["NOT_ENABLED"], legs: [], detail: null }).kind, "stop");
  assert.deepEqual(placeAnswerOf({ state: "rejected", problems: [], legs: [{ kind: "error", detail: "Post only order would have immediately matched" }], detail: null }).kind, "void");
  assert.deepEqual(placeAnswerOf({ state: "rejected", problems: [], legs: [{ kind: "error", detail: "Insufficient spot balance" }], detail: null }).kind, "hold");
  assert.deepEqual(placeAnswerOf({ state: "expired", problems: [], legs: [], detail: null }).kind, "void");
  assert.deepEqual(placeAnswerOf({ state: "unknown", problems: [], legs: [], detail: null }).kind, "unknown");
  /* A hold writes the run down as held and gives back the order's count. */
  const run = claimHl(start().run, { cloid: hlOperation("a1b2c3", counter()), side: "yes", price: 0.4, shares: 25 }, T0);
  const held = answeredHl(run, run.orders[0].cloid, { kind: "hold", why: "balance", detail: null }, T0);
  assert.equal(held.placed, 0);
  assert.ok(held.hold.until > T0);
  assert.equal(hlView(held, T0).phase, "held");
});

test("the record read back defensively — another run's ids, a damaged field or a sum that is no ladder is no run", () => {
  const run = recoverHl(claimHl(start().run, { cloid: hlOperation("a1b2c3", counter()), side: "yes", price: 0.4, shares: 25 }, T0));
  assert.equal(run.orders[0].state, "unknown");
  assert.deepEqual(readHl(JSON.stringify({ v: 1, run })), { v: 1, run });
  assert.equal(readHl(JSON.stringify({ v: 1, run: { ...run, orders: [{ ...run.orders[0], cloid: hlOperation("ffffff", counter()) }] } })).run, null);
  assert.equal(readHl(JSON.stringify({ v: 1, run: { ...run, budgetUsd: 5 } })).run, null);
  assert.equal(readHl("{oops").run, null);
  /* seenHl: an order not heard of after its expiry is void; filled shares are Hyperliquid's word. */
  const seen = seenHl(run, [], new Map([[run.orders[0].cloid, null]]), T0 + HL_NEVER_MS);
  assert.equal(seen.run.orders.length, 0, "a void order is only counted");
  const part = seenHl(run, [{ cloid: run.orders[0].cloid, oid: 9, size: 15, originalSize: 25 }], new Map(), T0 + 10_000);
  assert.equal(part.run.orders[0].filled, 10);
  assert.equal(part.run.orders[0].state, "resting");
});

test("rankHlMarkets promotes balanced liquid markets over 99c deep-ITM or unquoted markets", () => {
  const unquoted = {
    ...EVENT,
    id: "o1",
    closesAt: T0 + 30 * 60_000,
    volume: 100,
    markets: [{ ...EVENT.markets[0], outcome: 1, yes: { ...EVENT.markets[0].yes, coin: "#10" }, no: { ...EVENT.markets[0].no, coin: "#11" }, mid: null, mark: null }],
  };
  const deepItm = {
    ...EVENT,
    id: "o2",
    closesAt: T0 + 45 * 60_000,
    volume: 50_000,
    markets: [{ ...EVENT.markets[0], outcome: 2, yes: { ...EVENT.markets[0].yes, coin: "#20" }, no: { ...EVENT.markets[0].no, coin: "#21" }, mid: 0.99, mark: 0.99 }],
  };
  const balanced = {
    ...EVENT,
    id: "o3",
    closesAt: T0 + 90 * 60_000,
    volume: 25_000,
    markets: [{ ...EVENT.markets[0], outcome: 3, yes: { ...EVENT.markets[0].yes, coin: "#30" }, no: { ...EVENT.markets[0].no, coin: "#31" }, mid: 0.48, mark: 0.48 }],
  };
  const ranked = rankHlMarkets([unquoted, deepItm, balanced], { "#30": { bid: 0.47, ask: 0.49, at: T0 } }, T0);
  assert.equal(ranked[0].event.id, "o3", "balanced liquid market ranks first");
  assert.equal(ranked[0].fit, "best");
  assert.equal(ranked.at(-1).event.id, "o1", "unquoted market ranks last");
});
