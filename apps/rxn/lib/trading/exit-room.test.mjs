import { test } from "node:test";
import assert from "node:assert/strict";

import { signL1Action } from "../../engine/signing.ts";
import { rulesInfo, STAR } from "../../engine/fixtures/venue-rules-kit.mjs";
import * as riskModule from "../prodom/risk.ts";
import { useProHand } from "../prodom/hand.ts";
import { createTradeTools } from "./tools/tools.ts";

/**
 * A closing step while the day is stopped: reduce-only, and within the room toward nothing as the venue holds
 * the account now. The room was the page's: its holdings, read on the page's clock every 5 s — never in a hidden tab,
 * where a TWAP steps from its worker — so a long of 10 with a sale of 6 resting (not reduce-only) let five steps of 2
 * each see «10, 6 resting, room 4» and all go: the long sold out, then the sale of 6 filled — a short after the day's
 * loss. And every order of the side took room, reduce-only or not — a take-profit on the whole position, or the chase's
 * own order just taken off still in the page's view — so a chase out stopped at its first step.
 */

const { setDaySource, startDeskGate, useDeskRisk } = riskModule;
const watchDayLoss = (...args) => riskModule.watchDayLoss(...args);
const USER = "0x00000000000000000000000000000000000000aa";
const KEY = "0x0123456789012345678901234567890123456789012345678901234567890123";
const COIN = "ignp:SOL";

/** A made-up Hyperliquid holding `held` coins of SOL long with `resting` orders listed; each reduce-only fill brings the position down. */
function venue({ held, resting, spot = [], failing = [], failPlace = 0 }) {
  let failsLeft = failPlace;
  const failNext = [];
  const tifs = [];
  const state = { held, resting: resting.map((o, i) => ({ ...o, oid: 100 + i })), spot: [...spot] };
  let nextOid = 200;
  const sent = [];
  const cancels = [];
  const modifies = [];
  const asked = [];
  let clock = 1_800_000_000_000;
  const rules = rulesInfo({
    star: STAR.approved,
    other: (body) => {
      switch (body.type) {
        case "frontendOpenOrders":
          return body.dex === "ignp" ? state.resting.map((o) => ({ coin: COIN, side: o.side === "buy" ? "B" : "A", limitPx: String(o.price), sz: String(o.size), oid: o.oid, timestamp: clock, origSz: String(o.size), reduceOnly: o.reduceOnly === true, orderType: o.trigger ? (o.sl ? "Stop Market" : "Take Profit Market") : "Limit", tif: o.trigger ? null : (o.tif ?? "Gtc"), isTrigger: o.trigger === true, triggerPx: o.trigger ? String(o.price) : "0", cloid: null })) : [];
        case "twapHistory":
          return [];
        case "userAbstraction":
          return "default";
        case "l2Book": {
          const level = (px) => ({ px: String(px), sz: "500", n: 3 });
          return { coin: body.coin, time: clock, levels: [[level(149.9), level(149.8)], [level(150.1), level(150.2)]] };
        }
        default:
          return null;
      }
    },
  });
  let nonce = clock;
  const io = {
    user: USER,
    async sign(action, expiresAfter) {
      nonce += 1;
      return { nonce, signature: await signL1Action(KEY, action, nonce, "Testnet", expiresAfter) };
    },
    async post(body) {
      const a = body.action;
      if (a.type === "cancel") {
        for (const c of a.cancels) {
          cancels.push(c.o);
          state.resting = state.resting.filter((o) => o.oid !== c.o);
          state.spot = state.spot.filter((o) => o.oid !== c.o);
        }
        return { status: "ok", response: { type: "cancel", data: { statuses: a.cancels.map(() => "success") } } };
      }
      if (a.type === "modify") {
        /* Hyperliquid will not change an order's reduce-only mark in place: «an invalid new order». */
        modifies.push({ oid: a.oid, s: a.order.s, r: a.order.r });
        const was = state.resting.find((o) => o.oid === Number(a.oid));
        if (!was || (a.order.r === true) !== (was.reduceOnly === true)) return { status: "err", response: "Attempted to modify to invalid new order" };
        Object.assign(was, { size: Number(a.order.s) });
        return { status: "ok", response: { type: "default" } };
      }
      if (a.type === "twapCancel") {
        cancels.push(`twap:${a.t}`);
        return { status: "ok", response: { type: "twapCancel", data: { status: "success" } } };
      }
      if (a.type !== "order") return { status: "ok", response: { type: "default" } };
      /* The venue's limit of requests, as many times as asked: nothing placed. */
      if (failsLeft > 0) {
        failsLeft -= 1;
        return { status: "err", response: "Too many cumulative requests sent" };
      }
      const statuses = a.orders.map((o) => {
        sent.push({ s: o.s, r: o.r, b: o.b });
        if (o.t?.limit) tifs.push(o.t.limit.tif);
        /* A trigger rests until it fires. */
        if (o.t?.trigger) {
          const oid = nextOid++;
          state.resting.push({ side: o.b ? "buy" : "sell", size: Number(o.s), price: Number(o.t.trigger.triggerPx), reduceOnly: o.r === true, trigger: true, sl: o.t.trigger.tpsl === "sl", oid });
          return { resting: { oid, cloid: o.c } };
        }
        /* A limit that is not immediate-or-cancel rests on the book. */
        if (o.t?.limit && o.t.limit.tif !== "Ioc") {
          const oid = nextOid++;
          state.resting.push({ side: o.b ? "buy" : "sell", size: Number(o.s), price: Number(o.p), reduceOnly: o.r === true, oid });
          return { resting: { oid, cloid: o.c } };
        }
        /* Taken at once; a reduce-only sale never past the position — the venue's own rule. */
        const coins = o.r ? Math.min(Number(o.s), Math.max(0, state.held)) : Number(o.s);
        state.held += o.b ? coins : -coins;
        return { filled: { oid: 7, totalSz: String(coins), avgPx: "149.9", cloid: o.c } };
      });
      return { status: "ok", response: { type: "order", data: { statuses } } };
    },
    info: async (body) => {
      asked.push(body.type);
      if (failing.includes(body.type)) throw new Error(`${body.type} failed`);
      /* A read that fails once, when asked so. */
      const once = Math.max(failNext.indexOf(body.type), failNext.indexOf(`${body.type}:${body.dex ?? ""}`));
      if (once >= 0) {
        failNext.splice(once, 1);
        throw new Error(`${body.type} failed once`);
      }
      if (body.type === "frontendOpenOrders" && (body.dex ?? "") === "") return state.spot.map((o) => ({ coin: o.coin, side: o.side === "buy" ? "B" : "A", limitPx: "1", sz: "5", oid: o.oid, timestamp: clock, origSz: "5", reduceOnly: false, orderType: "Limit", tif: "Gtc", isTrigger: false, triggerPx: "0", cloid: null }));
      const read = await rules.info(body);
      if (body.type === "clearinghouseState" && read && (body.dex ?? "") === "ignp") return { ...read, assetPositions: state.held === 0 ? [] : [{ position: { coin: COIN, szi: String(state.held), entryPx: "150", positionValue: String(Math.abs(state.held) * 150), unrealizedPnl: "0", liquidationPx: null, marginUsed: "100", leverage: { type: "isolated", value: 3 }, returnOnEquity: "0", cumFunding: { sinceOpen: "0" } } }], time: clock };
      return body.type === "clearinghouseState" && read ? { ...read, time: clock } : read;
    },
    now: () => clock,
    async sleep(ms) {
      clock += ms;
    },
  };
  return { io, sent, state, cancels, modifies, asked, tifs, failNext };
}

const toolsOn = (v) => createTradeTools({ io: v.io, dexes: () => ["ignp"], builder: () => null, rates: () => ({ taker: 0.00045, maker: 0.00015 }) });
/**
 * The desk's own gate with the day's loss reached, and the page's view of the market as a hidden tab keeps it: the long
 * and the orders of a moment ago (`orders` — every order of the side, as the page lists them, reduce-only or not).
 */
function dayStopped(held, orders) {
  useDeskRisk.setState({ loaded: true, limits: { dayLossUsd: 500, tradesPerDay: null, maxPositionUsd: null }, sent: { live: [], paper: [] } });
  setDaySource("live", { fills: [{ time: Date.now() - 1_000, order: 1, result: -600, trade: true }], open: () => 0 });
  useProHand.setState({ liveHoldings: { [`perp:${COIN}`]: { orders, stops: [], position: { size: held, entry: 150, liquidation: null }, exitRate: 0, pending: [] } }, paperHoldings: {} });
  return startDeskGate((why) => why);
}
const sell = (size) => ({ coin: COIN, side: "short", size: String(size), price: "140", tif: "Ioc", reduceOnly: false, step: true });

test("five steps out of a long of 10 with a sale of 6 resting: each reads the room fresh — 4 in all, never a short once the sale fills", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 6, price: 160 }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, [{ side: "sell", size: 6, oid: 100 }]);
  try {
    const answers = [];
    for (let i = 0; i < 5; i += 1) answers.push(await tools.algoOrder(sell(2)));
    assert.deepEqual(v.sent.map((o) => [o.s, o.r]), [["2", true], ["2", true]], "the old rule: all five went (each saw «10, 6 resting» on the page) — the long sold out, then a short of 6");
    assert.equal(v.state.held, 6, "the long left is the resting sale: no short once it fills");
    assert.deepEqual(answers.slice(2).map((a) => [a.problems, a.detail]), [[["page:UNREAD"], "WAIT"], [["page:UNREAD"], "WAIT"], [["page:UNREAD"], "WAIT"]], "no room while the sale stands: a wait, never the run's end");
  } finally {
    release();
  }
});

test("a reduce-only take-profit on the whole position takes none of the room: a chase out sells it all", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180, reduceOnly: true, trigger: true }] });
  const tools = toolsOn(v);
  /* The page lists the chase's own order just taken off, and loses a limit's reduce-only mark: a sale of 10 on the side. */
  const release = dayStopped(10, [{ side: "sell", size: 10, oid: 9 }]);
  try {
    const out = await tools.algoOrder(sell(10));
    assert.equal(out.ok, true, "the old rule: 10 − 10 = 0 — the chase stopped at its first step, the position left open");
    assert.deepEqual(v.sent, [{ s: "10", r: true, b: false }]);
  } finally {
    release();
  }
});

test("a step on the side that adds has no room while the day is stopped: refused, nothing sent", async () => {
  const v = venue({ held: 10, resting: [] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    const out = await tools.algoOrder({ ...sell(2), side: "long" });
    assert.deepEqual(out.problems, ["page:DAY_LOSS"]);
    assert.deepEqual(v.sent, []);
  } finally {
    release();
  }
});

/* ------------------------------------------------------------------ one rule: at the day's loss, nothing that could open stays -- */

test("(a) steps sent reduce-only go through the room too: five of 2 out of a long of 10 with a sale of 6 resting — 4 in all", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 6, price: 160 }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, [{ side: "sell", size: 6, oid: 100 }]);
  try {
    for (let i = 0; i < 5; i += 1) await tools.algoOrder({ ...sell(2), reduceOnly: true });
    assert.deepEqual(v.sent.map((o) => [o.s, o.r]), [["2", true], ["2", true]], "the old rule: a reduce-only step asked nothing — all five went, the long sold out, then the sale of 6: a short of 6");
    assert.equal(v.state.held, 6);
  } finally {
    release();
  }
});

test("(b) a reduce-only limit of the side takes room too: a sale of 6 and a chase's reduce-only sale of 4 on a long of 10 leave none", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 6, price: 160 }, { side: "sell", size: 4, price: 150.1, reduceOnly: true }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, [{ side: "sell", size: 10, oid: 100 }]);
  try {
    const out = await tools.algoOrder(sell(2));
    assert.deepEqual([out.problems, out.detail], [["page:UNREAD"], "WAIT"], "the old rule: 2 + 2 went, then the reduce-only 4 took 2, then the sale of 6 — a short of 4");
    assert.deepEqual(v.sent, []);
  } finally {
    release();
  }
});

test("the day's loss reached with a sale of 16 resting on a long of 10: the desk takes off every order that could open — the sale, a spot buy — and keeps the ways out", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 16, price: 160 }, { side: "sell", size: 10, price: 180, reduceOnly: true, trigger: true }], spot: [{ coin: "@107", side: "buy", oid: 501 }, { coin: "@107", side: "sell", oid: 502 }] });
  const tools = toolsOn(v);
  const out = await tools.cancelOpening();
  assert.equal(out.ok, true);
  assert.deepEqual(v.cancels.sort(), [100, 501], "the spot buy taken off; the sale too — to be placed again");
  assert.deepEqual(v.sent.map((o) => [o.s, o.r]), [["10", true]], "the old rule: the sale of 16 stayed — on its own, past the long, a short of 6 after the day's loss; now placed again reduce-only, cut to the long");
  assert.deepEqual([out.cancelled, out.converted], [1, 1]);
  assert.deepEqual(v.state.resting.map((o) => [o.side, o.size, o.reduceOnly === true]).sort(), [["sell", 10, true], ["sell", 10, true]], "the sale cut to the long and reduce-only; the take-profit, reduce-only, stays");
});

test("the desk sweeps at the day's loss — at once, then every half-minute while it holds — and not before", async () => {
  const takes = [];
  useDeskRisk.setState({ loaded: true, limits: { dayLossUsd: 500, tradesPerDay: null, maxPositionUsd: null }, sent: { live: [], paper: [] } });
  setDaySource("live", { fills: [{ time: Date.now() - 1_000, order: 1, result: -100, trade: true }], open: () => 0 });
  const stop = watchDayLoss("live", async () => (takes.push(Date.now()), 0));
  try {
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(takes.length, 0, "under the limit: nothing taken off");
    setDaySource("live", { fills: [{ time: Date.now() - 1_000, order: 1, result: -600, trade: true }], open: () => 0 });
    await new Promise((r) => setTimeout(r, 1_100));
    assert.equal(takes.length, 1, "the loss reached: swept once, the next in a half-minute");
  } finally {
    stop();
  }
});

test("a step the day stops reads the position only, and only once in a few seconds: a run waiting out the day never spends the venue's limit", async () => {
  const v = venue({ held: 0, resting: [{ side: "sell", size: 6, price: 160 }] });
  const tools = toolsOn(v);
  const release = dayStopped(0, []);
  try {
    const before = v.asked.length;
    for (let i = 0; i < 5; i += 1) await tools.algoOrder({ ...sell(2), side: "long" });
    const reads = v.asked.slice(before);
    assert.equal(reads.filter((t) => t === "frontendOpenOrders").length, 0, "the old rule: every try read the orders (weight 20) to find no room");
    assert.equal(reads.filter((t) => t === "clearinghouseState").length, 1, "the position once, then a room of none kept a moment");
  } finally {
    release();
  }
});

test("the account not read on a step out: a moment's wait — never the run's end", async () => {
  const v = venue({ held: 10, resting: [], failing: ["clearinghouseState"] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    const out = await tools.algoOrder(sell(2));
    assert.deepEqual(out.problems, ["page:UNREAD"], "the old rule: page:DAY_LOSS — the TWAP out ended REFUSED, the chase out stopped");
  } finally {
    release();
  }
});

/* ------------------------------------------------------------------ reduce-only orders alone never take room -- */

test("a reduce-only take-profit limit for the whole long, nothing else: a TWAP out sells — reduce-only alone can never turn it over", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 150.5, reduceOnly: true }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, [{ side: "sell", size: 10, oid: 100 }]);
  try {
    const out = await tools.algoOrder(sell(2));
    assert.equal(out.ok, true, "the old rule: 10 − 10 = 0 — page:DAY_LOSS, the TWAP out ended REFUSED");
    assert.deepEqual(v.sent, [{ s: "2", r: true, b: false }]);
  } finally {
    release();
  }
});

test("a chase out resting reduce-only beside a TWAP out: both go, each reduce-only — the venue never lets them sell past the long", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 4, price: 150.1, reduceOnly: true }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    assert.equal((await tools.algoOrder(sell(6))).ok, true, "the old rule: the chase's order took the room");
    assert.deepEqual(v.sent, [{ s: "6", r: true, b: false }]);
  } finally {
    release();
  }
});

test("a sale taken off by the person: the next try finds the room — the wait was a wait, and a room of none for orders is never kept", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 160 }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    assert.equal((await tools.algoOrder(sell(2))).detail, "WAIT");
    v.state.resting = [];
    await v.io.sleep(6_000);
    assert.equal((await tools.algoOrder(sell(2))).ok, true, "the old rule: a room of none kept 3 s, the step's end for good");
  } finally {
    release();
  }
});

test("the day's loss stops Hyperliquid's own TWAPs that are not reduce-only; one not read is said, and the sweep is not done", async () => {
  const v = venue({ held: 10, resting: [] });
  const twaps = [
    { twapId: 77, coin: COIN, side: "long", size: 5, executed: 1, executedUsd: 150, minutes: 240, reduceOnly: false, startedAt: 0, running: true, live: true },
    { twapId: 78, coin: COIN, side: "short", size: 5, executed: 0, executedUsd: 0, minutes: 60, reduceOnly: true, startedAt: 0, running: true, live: true },
  ];
  const tools = createTradeTools({ io: v.io, dexes: () => ["ignp"], builder: () => null, rates: () => ({ taker: 0.00045, maker: 0.00015 }), reads: { twaps: async () => twaps } });
  const out = await tools.cancelOpening();
  assert.deepEqual(v.cancels, ["twap:77"], "the old rule: a TWAP buying for four hours went on past the day's loss");
  assert.equal(out.cancelled, 1);
  assert.equal(out.ok, true);
  const unread = createTradeTools({ io: v.io, dexes: () => ["ignp"], builder: () => null, rates: () => ({ taker: 0.00045, maker: 0.00015 }), reads: { twaps: async () => { throw new Error("no"); } } });
  const said = await unread.cancelOpening();
  assert.equal(said.ok, false, "the old rule: ok, nothing taken off — never «done» with a TWAP that may still run");
  assert.deepEqual(said.missing, ["TWAP"]);
});

test("the exits the person set on a long are kept, turned reduce-only, together no more than the long — the farther cut", async () => {
  const within = venue({ held: 10, resting: [{ side: "sell", size: 6, price: 160 }, { side: "sell", size: 4, price: 170 }] });
  await toolsOn(within).cancelOpening();
  assert.deepEqual(within.sent.map((o) => [o.s, o.r]), [["6", true], ["4", true]], "10 together on a long of 10: kept — placed again reduce-only, none of them can turn the long over");
  const past = venue({ held: 10, resting: [{ side: "sell", size: 6, price: 160 }, { side: "sell", size: 6, price: 170 }] });
  await toolsOn(past).cancelOpening();
  assert.deepEqual(past.sent.map((o) => [o.s, o.r]), [["6", true], ["4", true]], "12 on a long of 10: the nearer whole, the farther cut to what is left — all reduce-only");
});

test("a person's limit that closes, at the day's loss, goes reduce-only within the room — never one that could turn the long over later", async () => {
  const v = venue({ held: 10, resting: [] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    const out = await tools.placeOrder({ coin: COIN, side: "short", type: "limit", tif: "Gtc", price: 151, size: { coins: 4 }, leverage: 3, margin: "isolated" });
    assert.equal(out.ok, true, out.problems?.join(","));
    assert.deepEqual(v.sent.map((o) => [o.s, o.r]), [["4", true]], "the old rule: sent not reduce-only");
  } finally {
    release();
  }
});

/* ------------------------------------------------------------------ the exits kept, turned reduce-only -- */

test("G1: a take-profit of 10 not reduce-only on a long of 10, at the day's loss: placed again reduce-only — then every way out goes", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180 }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    const sweep = await tools.cancelOpening();
    assert.deepEqual([sweep.cancelled, sweep.converted, v.cancels], [0, 1, [100]], "taken off and placed again as itself, reduce-only — kept");
    assert.deepEqual(v.state.resting.map((o) => [o.size, o.reduceOnly === true]), [[10, true]], "the old rule: kept as it was, not reduce-only — every step out waited on it for ever");
    const out = await tools.algoOrder({ ...sell(2), reduceOnly: true });
    assert.equal(out.ok, true, "a step out goes: reduce-only orders alone take no room");
    const manual = await tools.placeOrder({ coin: COIN, side: "short", type: "market", size: { coins: 2 }, leverage: 3, margin: "isolated" });
    assert.equal(manual.ok, true, "the old rule: a market sale of 2 from the ticket — page:DAY_LOSS");
    assert.deepEqual(v.sent.map((o) => [o.s, o.r]), [["10", true], ["2", true], ["2", true]], "the exit placed again, then the step and the sale — all reduce-only");
  } finally {
    release();
  }
});

test("G2: a reduce-only sale of 10 and a sale of 10 not reduce-only on a long of 10: the second does not fit — taken off", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 175, reduceOnly: true }, { side: "sell", size: 10, price: 180 }] });
  const out = await toolsOn(v).cancelOpening();
  assert.deepEqual(v.cancels, [101], "the old rule: both stood — at 181 the reduce-only one closed the long and the other opened a short of 10");
  assert.equal(out.cancelled, 1);
});

test("G5: a ladder that only closes, at the day's loss, goes reduce-only within the room — as a person's order does", async () => {
  const v = venue({ held: 10, resting: [] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    const out = await tools.placeScale({ coin: COIN, side: "short", size: { coins: 10 }, from: 151, to: 160, count: 5, leverage: 3, margin: "isolated" });
    assert.equal(out.ok, true, out.problems?.join(","));
    assert.ok(v.sent.length === 5 && v.sent.every((o) => o.r === true), `the old rule: five rungs not reduce-only — ${JSON.stringify(v.sent)}`);
  } finally {
    release();
  }
});

test("Close, then the take-profit: turned reduce-only at the sweep, it can no longer open a short once the long is closed", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180 }] });
  const tools = toolsOn(v);
  await tools.cancelOpening();
  v.state.held = 0;
  assert.deepEqual(v.state.resting.map((o) => o.reduceOnly === true), [true], "the old rule: a sale of 10 not reduce-only on nothing held — a short of 10 at 180, until the next sweep");
});

test("G3: a chase out moving every second reads the position each step, the orders at most once in five seconds", async () => {
  const v = venue({ held: 10, resting: [] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    const before = v.asked.length;
    for (let i = 0; i < 5; i += 1) {
      await tools.algoOrder({ ...sell(0.1), tif: "Alo", reduceOnly: true });
      await v.io.sleep(1_000);
    }
    const reads = v.asked.slice(before);
    assert.ok(reads.filter((t) => t === "frontendOpenOrders").length <= 1, `the old rule: the orders read at every step (20 a read) — ${reads.filter((t) => t === "frontendOpenOrders").length}`);
  } finally {
    release();
  }
});

/* ------------------------------------------------------------------ stops kept, and an exit never lost -- */

const triggers = (v) => v.state.resting.filter((o) => o.trigger).map((o) => [o.sl ? "sl" : "tp", o.size, o.reduceOnly === true]);

test("H2: a reduce-only take-profit limit of 10 and a stop-loss of 10 not reduce-only on a long of 10: the stop stays — placed again reduce-only", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 175, reduceOnly: true }, { side: "sell", size: 10, price: 140, trigger: true, sl: true }] });
  const out = await toolsOn(v).cancelOpening();
  assert.deepEqual(triggers(v), [["sl", 10, true]], "the old rule: the stop-loss taken off — no stop on the very day's loss");
  assert.deepEqual([out.ok, out.cancelled, out.converted], [true, 0, 1]);
});

test("H3: a take-profit and a stop-loss trigger of 10 each, not reduce-only: both stay, reduce-only — triggers never share the room", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180, trigger: true }, { side: "sell", size: 10, price: 140, trigger: true, sl: true }] });
  await toolsOn(v).cancelOpening();
  assert.deepEqual(triggers(v).sort(), [["sl", 10, true], ["tp", 10, true]], "the old rule: the take-profit taken off");
});

test("H4: a take-profit limit of 10 and a stop-loss trigger of 10, not reduce-only: both stay, reduce-only", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180 }, { side: "sell", size: 10, price: 140, trigger: true, sl: true }] });
  await toolsOn(v).cancelOpening();
  assert.deepEqual(v.state.resting.map((o) => [o.trigger ? "sl" : "limit", o.size, o.reduceOnly === true]).sort(), [["limit", 10, true], ["sl", 10, true]], "the old rule: the limit taken off");
});

test("H6: an exit taken off and not placed again (the venue's limit of requests): kept, the sweep not done, placed at the next", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180 }], failPlace: 1 });
  const tools = toolsOn(v);
  const first = await tools.cancelOpening();
  assert.equal(first.ok, false, "the old rule: ok — the take-profit gone for good, the next sweep blind to it");
  assert.deepEqual(first.missing, [`exit ${COIN}`]);
  assert.deepEqual(v.state.resting, []);
  const second = await tools.cancelOpening();
  assert.equal(second.ok, true);
  assert.deepEqual(v.state.resting.map((o) => [o.size, o.reduceOnly === true]), [[10, true]], "placed again at the next sweep, reduce-only");
});

test("H6b: the position closed while an exit waited to be placed again: no exit is wanted — dropped, never refused for ever", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180 }], failPlace: 1 });
  const tools = toolsOn(v);
  await tools.cancelOpening();
  v.state.held = 0;
  const second = await tools.cancelOpening();
  assert.equal(second.ok, true);
  assert.deepEqual(v.state.resting, []);
});

test("H7: a post-only exit placed again as good-till-cancelled — one the price went through meanwhile fills, reduce-only, never refused", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180, tif: "Alo" }] });
  await toolsOn(v).cancelOpening();
  assert.deepEqual(v.tifs, ["Gtc"], "the old rule: placed again post-only — refused if the price went through, the exit lost");
});

test("H13: a market sale from the ticket while a take-profit not reduce-only still stands: said as the order that must turn reduce-only, not the day's loss", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180 }] });
  const tools = toolsOn(v);
  const release = dayStopped(10, []);
  try {
    const out = await tools.placeOrder({ coin: COIN, side: "short", type: "market", size: { coins: 2 }, leverage: 3, margin: "isolated" });
    assert.deepEqual(out.problems, ["page:WAIT"], "the old rule: page:DAY_LOSS — a reason that was not the reason");
    await tools.cancelOpening();
    assert.equal((await tools.placeOrder({ coin: COIN, side: "short", type: "market", size: { coins: 2 }, leverage: 3, margin: "isolated" })).ok, true, "after the sweep the room is read anew: it goes at once");
  } finally {
    release();
  }
});

test("H6c: an exit waiting to be placed again, and a sweep whose read of its dex fails: kept — never taken for a position gone", async () => {
  const v = venue({ held: 10, resting: [{ side: "sell", size: 10, price: 180 }], failPlace: 1 });
  const tools = toolsOn(v);
  const first = await tools.cancelOpening();
  assert.equal(first.ok, false, "placing it again refused");
  v.failNext.push("clearinghouseState:ignp");
  const second = await tools.cancelOpening();
  assert.equal(second.ok, false, "the dex not read: the sweep is not done");
  const third = await tools.cancelOpening();
  assert.equal(third.ok, true);
  assert.deepEqual(v.state.resting.map((o) => [o.size, o.reduceOnly === true]), [[10, true]], "the old rule: the read that failed left no position seen — the exit dropped, the long of 10 with none");
});
