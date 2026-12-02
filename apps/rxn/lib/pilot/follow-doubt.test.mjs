import assert from "node:assert/strict";
import test from "node:test";

import { draftCopyable } from "../../engine/copyable.ts";
import { draftFollow } from "../../engine/follow.ts";
import { legCloid } from "../../engine/intent.ts";
import { DOUBT_MS, followAnswered, followCardOf, followMoneyRead, followTick, leaderFillOf, moneyDue, newFollow, stopsToAsk } from "./follow.ts";

/*
 * «Follow»'s stops in doubt, after the live run on testnet: Hyperliquid takes a reduce-only stop off by itself
 * when another order closed the position it reduced (`orderStatus` = `reduceOnlyCanceled`). The executor read that as a
 * fill of its stop:
 *
 * - Case 1 — the leader's flip. The copy closes its long, Hyperliquid drops the long's stop; the next look puts it in
 *   doubt, but the doubt held no opening, so the short opened at once. `DOUBT_MS` later the account had turned from +0.01
 *   to −0.0091: «it fell by 0.01» — the stop «filled», the copy «bought back» its own short with a phantom profit, its count
 *   came to nothing, and the short's own stop was taken off: a short on the account with no stop.
 * - Case 2 — «mixed — it filled» on a false doubt. The leader exits, the copy closes, Hyperliquid drops its stop; the
 *   leader opens again, the copy opens with a new stop; the person buys by hand. The trade by hand meant «it filled»: the
 *   copy's count came to nothing and its new stop was taken off.
 *
 * Each test drives the executor as the page does (`follow-store.ts`): a look, its sends, Hyperliquid's answers, and a read
 * of the money — with Hyperliquid's word on each stop in doubt (`orderStatus`, `stopsToAsk`) — on a small venue that keeps
 * Hyperliquid's own rule: a reduce-only order that no longer reduces the position is cancelled, `reduceOnlyCanceled`.
 * After the fix the copy keeps its count and its stop. On the code before the fix both sequences of Case 1 and Case 2
 * with Hyperliquid's word end with the copy's count at nothing. «Hyperliquid did not answer» — the same sequences on
 * the account's word alone; of Case 2 that one guards the fix, and passes before it as well: there the trade by hand
 * comes after the doubt.
 */

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const KEY = "0x2222222222222222222222222222222222222222";
const LEADER = "0x3333333333333333333333333333333333333333";
const SIG = `0x${"00".repeat(65)}`;
const RUN = "0x00112233445566ff";
const COIN = "ETH";
const T = 1_794_436_000_000;
const START = T - 60_000;
const MARKETS = [
  { coin: "BTC", asset: 0, szDecimals: 5 },
  { coin: "ETH", asset: 1, szDecimals: 4 },
];

function run() {
  const { params, mandate } = draftFollow({ account: ACCOUNT, key: KEY, network: "mainnet", chainId: 42161, runId: RUN, now: START, keyValidUntil: START + 60 * 86_400_000, leader: LEADER, agent: 0, budgetUsd: 1_000, markets: ["BTC", "ETH"], rateTenths: 20, authorBps: 0 });
  const copyable = { ...draftCopyable({ leader: LEADER, agent: 0, network: "mainnet", chainId: 42161, now: START - 86_400_000 }), signature: SIG };
  return newFollow({ name: null, params, mandate: { ...mandate, signature: SIG }, copyable, markets: MARKETS, host: "desktop", now: START });
}

const round = (n) => Math.round(n * 1e8) / 1e8;

/**
 * The follower's account on Hyperliquid, as far as these sequences need it: an IOC fills whole at the price now, a
 * reduce-only one no more than the position; an opening's stop leg (`normalTpsl`) rests once it filled; a stop rests; a
 * cancel takes off. **Hyperliquid's own rule**: a reduce-only order that no longer reduces the position — it is flat, or
 * on the other side — is cancelled by Hyperliquid itself, `reduceOnlyCanceled`. `orderStatus` answers by oid or cloid.
 */
class Venue {
  constructor() {
    this.pos = 0;
    this.resting = [];
    this.orders = new Map();
    this.fills = [];
    this.oid = 500;
    this.tid = 1;
  }
  get positions() {
    return new Map(Math.abs(this.pos) > 1e-12 ? [[COIN, this.pos]] : []);
  }
  fill(t, isBuy, size, price, cloid, oid) {
    this.pos = round(this.pos + (isBuy ? size : -size));
    this.fills.push({ time: t, coin: COIN, side: isBuy ? "B" : "A", price, size, fee: round(size * price * 0.00045), builderFee: 0, cloid, oid, key: `0xfeed:${this.tid++}` });
    /* Hyperliquid's own: what no longer reduces the position is taken off. */
    for (const o of [...this.resting]) {
      if (o.side === "sell" ? this.pos > 1e-12 : this.pos < -1e-12) continue;
      this.resting = this.resting.filter((x) => x !== o);
      this.orders.set(o.oid, { ...this.orders.get(o.oid), status: "reduceOnlyCanceled" });
    }
  }
  rest(order, cloid) {
    const o = { coin: COIN, oid: this.oid++, cloid, side: order.isBuy ? "buy" : "sell", size: Number(order.size), reduceOnly: true, trigger: true, triggerPx: Number(order.kind.trigger.triggerPx), tpsl: "sl" };
    this.resting.push(o);
    this.orders.set(o.oid, { oid: o.oid, cloid, status: "open", size: o.size, origSize: o.size });
    return o.oid;
  }
  /** The person's own order, by hand: no cloid. */
  hand(t, isBuy, size, price) {
    this.fill(t, isBuy, size, price, null, this.oid++);
  }
  /** A send of the copy, answered as Hyperliquid answers it. */
  send(t, s, price) {
    if (s.kind === "cancel") {
      const gone = this.resting.filter((o) => s.cloids.includes(o.cloid) || (s.oids ?? []).includes(o.oid));
      this.resting = this.resting.filter((o) => !gone.includes(o));
      for (const o of gone) this.orders.set(o.oid, { ...this.orders.get(o.oid), status: "canceled" });
      return [...s.cloids, ...(s.oids ?? [])].map(() => ({ kind: "success" }));
    }
    const [first, leg] = s.place.orders;
    if ("trigger" in first.kind) return [{ kind: "resting", oid: this.rest(first, legCloid(s.op, 0).toLowerCase()) }];
    const asked = Number(first.size);
    const size = first.reduceOnly ? Math.min(asked, (first.isBuy ? this.pos < 0 : this.pos > 0) ? Math.abs(this.pos) : 0) : asked;
    if (!(size > 0)) return [{ kind: "error", detail: "Reduce only order would increase position." }];
    const oid = this.oid++;
    this.fill(t, first.isBuy, size, price, legCloid(s.op, 0).toLowerCase(), oid);
    if (leg) this.rest(leg, legCloid(s.op, 1).toLowerCase());
    return [{ kind: "filled", size, averagePrice: price }, ...(leg ? [{ kind: "waiting" }] : [])];
  }
  /** `orderStatus` of each id asked: the order Hyperliquid knows by it. */
  told(asked) {
    return asked.flatMap((id) => {
      const o = typeof id === "number" ? this.orders.get(id) : [...this.orders.values()].find((x) => x.cloid === id);
      return o ? [{ oid: o.oid, cloid: o.cloid, status: o.status, size: o.status === "filled" ? 0 : o.size, origSize: o.origSize }] : [];
    });
  }
}

/** The leader on Hyperliquid: their fills as `userFillsByTime` writes them, and their position. */
class Leader {
  constructor() {
    this.pos = 0;
    this.fills = [];
    this.tid = 1;
  }
  trade(t, isBuy, size, price) {
    this.fills.push(leaderFillOf({ coin: COIN, px: String(price), sz: String(size), time: t, startPosition: String(this.pos), side: isBuy ? "B" : "A", hash: `0x${this.tid.toString(16).padStart(64, "0")}`, tid: this.tid, oid: 9_000 + this.tid }));
    this.tid += 1;
    this.pos = round(this.pos + (isBuy ? size : -size));
  }
}

/**
 * The page's copy of «Follow» on that venue, a look every 5 s: the account and its list read, `followTick`, each send
 * signed and answered (`followAnswered`, the account's position before it), then its money — at once while a count moved
 * or a stop is in doubt (`moneyDue`), else every 30 s: the account's fills, and Hyperliquid's word on each stop in doubt
 * unless `answers` is false — on the positions read at the look, as `follow-store.ts` reads them.
 */
function page({ answers = true } = {}) {
  const venue = new Venue();
  const leader = new Leader();
  let r = run();
  let price = 2_000;
  let last = START;
  let moneyAt = START;
  const sent = [];
  const look = (now) => {
    assert.ok(now > last, "looks go forward");
    last = now;
    const positions = venue.positions;
    const step = followTick(r, {
      now,
      leaderFills: leader.fills.filter((f) => f.time >= r.cursor && f.time <= now),
      leaderCapitalUsd: 1_000,
      leaderPositions: new Map(leader.pos ? [[COIN, leader.pos]] : []),
      copyableListed: true,
      positions,
      orders: venue.resting.map((o) => ({ ...o })),
      mid: (coin) => (coin === COIN ? price : 78_000),
      mark: (coin) => (coin === COIN ? price : 78_000),
      exitRate: 0.00065,
      open: true,
    });
    r = step.run;
    for (const s of step.sends) {
      const before = venue.pos;
      const legs = venue.send(now + 100, s, price);
      sent.push({ t: now, kind: s.kind, why: s.why ?? null, isBuy: s.kind === "place" ? s.place.orders[0].isBuy : null, size: s.kind === "place" ? s.place.orders[0].size : null });
      r = followAnswered(r, s, legs, null, now + 200, () => price, before);
    }
    if (moneyDue(r) || now - moneyAt > 30_000) {
      moneyAt = now;
      r = followMoneyRead(r, { fills: venue.fills, funding: [], ...(answers ? { stops: venue.told(stopsToAsk(r)) } : {}) }, positions, () => price, now + 300);
    }
  };
  return {
    venue,
    leader,
    get run() {
      return r;
    },
    sent,
    look,
    at: (p) => {
      price = p;
    },
    /** Looks every 5 s after the last, up to `to`. */
    looks(to) {
      for (let t = last + 5_000; t <= to; t += 5_000) look(t);
    },
    /** The copy's openings sent after `t`: their side and coins. */
    openings: (t) => sent.filter((s) => s.why === "copy" && s.t > t).map((s) => [s.isBuy, s.size]),
  };
}

/** The copy's stops on the venue: their side and coins. */
const stopsOn = (p) => p.venue.resting.map((o) => ({ side: o.side, size: o.size }));

/** The copy long 0.01 after the leader, its stop resting and seen by a look. */
function long(p) {
  p.leader.trade(T, true, 0.01, 2_000);
  p.look(T + 1_000);
  p.look(T + 6_000);
  assert.equal(p.run.pos.ETH.coins, 0.01);
  assert.deepEqual(stopsOn(p), [{ side: "sell", size: 0.01 }]);
  assert.equal(p.run.stopLines.find((l) => l.state === "rests")?.long, true, "its stop, known with its side");
}

/* ------------------------------------------------------------ Case 1. the leader's flip, as on testnet -- */

for (const answers of [true, false]) {
  test(`Case 1 — testnet 12.11: the leader flips → the copy closes its long → Hyperliquid drops the long's stop (reduceOnlyCanceled) → the short → the verdict: the copy keeps its short and the short's stop${answers ? "" : " (Hyperliquid did not answer: the account's word)"}`, () => {
    const p = page({ answers });
    long(p);
    /* The leader sells 0.02 from their long 0.01: one order closes it and opens a short of 0.01 — «Long > Short». */
    const flip = T + 60_000;
    p.at(1_990);
    p.leader.trade(flip, false, 0.02, 1_990);
    p.look(flip + 1_000);
    assert.deepEqual(p.sent.slice(-1).map((s) => [s.why, s.isBuy, s.size]), [["close", false, "0.01"]], "its close goes first, alone");
    assert.equal(p.run.pos.ETH?.coins ?? 0, 0);
    assert.deepEqual(stopsOn(p), [], "Hyperliquid took the long's stop off by itself: the position it reduced is gone");
    assert.equal(p.venue.orders.get(500 + 1).status, "reduceOnlyCanceled");

    /* The next look: the stop gone with no word of the copy's — a doubt. The short waits for the verdict on it (4). */
    p.look(flip + 6_000);
    assert.equal(p.run.journal.filter((l) => l.what === "stop_doubt").at(-1)?.detail.venue, 0, "the account it was seen at, moved by the copy's own close (3)");
    assert.deepEqual(p.openings(flip), [], "no opening into a doubt: the short waits for the word on the long's stop (4) — before the fix it opened here");
    if (answers) {
      /* Hyperliquid's word, asked in the same look: «reduceOnlyCanceled» — it sold nothing (1). */
      assert.ok(p.run.journal.some((l) => l.what === "stop_gone" && l.detail.said === "reduceOnlyCanceled"));
    } else {
      p.looks(flip + 6_000 + DOUBT_MS);
      assert.ok(p.run.journal.some((l) => l.what === "stop_gone"), "the account did not move by the stop: the copy's close and nothing else");
    }
    assert.ok(!p.run.journal.some((l) => l.what === "stop_fired_unread"));
    assert.equal(p.run.stopLines.find((l) => l.oid === 501).state, "off");
    /* The short opens with its own stop, on the look after the verdict. */
    p.looks(flip + 6_000 + DOUBT_MS + 15_000);
    assert.deepEqual(p.openings(flip), [[false, "0.01"]], "the short, once");
    assert.equal(p.run.pos.ETH.coins, -0.01, "the copy's count: its short — before the fix it came to nothing");
    assert.deepEqual(stopsOn(p), [{ side: "buy", size: 0.01 }], "the short's stop rests — before the fix the copy took it off");
    assert.ok(p.run.books.realizedMicro < 0, "the long closed at 1 990 from 2 000: no phantom profit of a short «bought back»");
    assert.ok(!p.run.journal.some((l) => l.what === "stop_fired_unread"));

    /* More looks: nothing changes — the short and its stop stand. */
    const quiet = p.sent.length;
    p.looks(flip + 6_000 + DOUBT_MS + 60_000);
    assert.deepEqual(p.sent.slice(quiet), []);
    assert.deepEqual(followCardOf(p.run).holding, [{ coin: "ETH", coins: -0.01 }]);
    assert.deepEqual(followCardOf(p.run).mixed, []);

    /* Scenario 4: the leader closes everything → the copy closes its short; Hyperliquid drops its stop — it sold nothing. */
    const out = flip + 120_000;
    p.leader.trade(out, true, 0.01, 1_985);
    p.at(1_985);
    p.look(out + 1_000);
    assert.deepEqual(p.sent.slice(-1).map((s) => [s.why, s.isBuy, s.size]), [["close", true, "0.01"]], "the copy closes its own short — on testnet it did not, and the short stood with no stop");
    assert.equal(p.venue.pos, 0);
    p.looks(out + 6_000 + DOUBT_MS + 10_000);
    assert.equal(p.run.pos.ETH?.coins ?? 0, 0);
    assert.deepEqual(stopsOn(p), []);
    assert.ok(!p.run.journal.some((l) => l.what === "stop_fired_unread"), "no false line «its stop filled» with nothing taken");
    assert.deepEqual(followCardOf(p.run).exits, []);
  });
}

/* ------------------------------------------------------------ Case 2. opened again during the doubt, then a trade by hand -- */

for (const answers of [true, false]) {
  test(`Case 2 — the leader exits, Hyperliquid drops the copy's stop; the leader opens again during the doubt; the person buys by hand: the copy keeps its count and its new stop${answers ? "" : " (Hyperliquid did not answer: the account's word)"}`, () => {
    const p = page({ answers });
    long(p);
    /* The leader closes their whole long: the copy closes its 0.01, Hyperliquid drops its stop. */
    const exit = T + 60_000;
    p.leader.trade(exit, false, 0.01, 2_010);
    p.at(2_010);
    p.look(exit + 1_000);
    assert.deepEqual(p.sent.slice(-1).map((s) => [s.why, s.size]), [["close", "0.01"]]);
    assert.deepEqual(stopsOn(p), []);
    /* The leader opens again — before the next look, so during the doubt that look starts. */
    p.leader.trade(exit + 4_000, true, 0.01, 2_010);
    p.look(exit + 6_000);
    assert.deepEqual(p.openings(exit), [], "the opening waits for the word on the copy's stop (4) — before the fix it went here, into the doubt");
    /* The verdict — Hyperliquid's in that very look, or the account's after `DOUBT_MS` — then the opening, with its stop. */
    const opens = answers ? exit + 11_000 : exit + 6_000 + DOUBT_MS + 5_000;
    p.looks(opens);
    assert.deepEqual(p.openings(exit), [[true, "0.01"]]);
    assert.equal(p.run.pos.ETH.coins, 0.01);
    assert.deepEqual(stopsOn(p), [{ side: "sell", size: 0.01 }]);
    /*
     * The person buys 0.005 by hand. With Hyperliquid's word, while the code before the fix still held the old stop in
     * doubt (it judged it `DOUBT_MS` after the doubt, and a trade by hand then meant «it filled»).
     */
    const byHand = opens + 2_000;
    p.venue.hand(byHand, true, 0.005, 2_012);
    p.looks(byHand + 3_000 + DOUBT_MS + 30_000);
    assert.equal(p.run.pos.ETH.coins, 0.01, "the copy's 0.01 — before the fix its count came to nothing");
    assert.deepEqual(stopsOn(p), [{ side: "sell", size: 0.01 }], "its stop on its own 0.01 — before the fix it was taken off");
    assert.deepEqual(p.run.mixed, ["ETH"]);
    assert.ok(!p.run.journal.some((l) => l.what === "stop_fired_unread"));
    /* The leader leaves: the copy closes its own 0.01, never the person's 0.005. */
    const out = p.sent.at(-1).t + 120_000;
    p.leader.trade(out, false, 0.01, 2_005);
    p.at(2_005);
    p.looks(out + 1_000);
    assert.deepEqual(p.sent.slice(-1).map((s) => [s.why, s.isBuy, s.size]), [["close", false, "0.01"]]);
    assert.equal(p.venue.pos, 0.005, "the person's own 0.005 stay");
  });
}

test("Case 2, the person buys during the doubt and Hyperliquid did not answer — the account's word: it may have filled; the copy holds nothing, and nothing opens on the mixed market: no position of the copy's with no stop", () => {
  const p = page({ answers: false });
  long(p);
  const exit = T + 60_000;
  p.leader.trade(exit, false, 0.01, 2_010);
  p.at(2_010);
  p.look(exit + 1_000);
  p.leader.trade(exit + 4_000, true, 0.01, 2_010);
  p.look(exit + 6_000);
  p.venue.hand(exit + 8_000, true, 0.005, 2_012);
  p.looks(exit + 6_000 + DOUBT_MS + 30_000);
  assert.equal(p.run.pos.ETH?.coins ?? 0, 0);
  assert.deepEqual(p.openings(exit), [], "nothing opened on a market mixed by hand");
  assert.ok(p.run.skips.some((s) => s.code === "MIXED"));
  assert.deepEqual(stopsOn(p), []);
  const fired = p.run.journal.find((l) => l.what === "stop_fired_unread");
  assert.equal(fired?.detail.took, 0, "a trade by hand during the doubt: «it may have filled» — and nothing of the copy's was there to take");
});

/* ------------------------------------------------------------ Hyperliquid's word on a stop -- */

test("a stop that sold beside the person's coins, Hyperliquid says filled — the copy lets go what filled of it at once; its fill read later brings only its fee and its price", () => {
  const p = page();
  long(p);
  /* The person holds 0.01 of their own beside the copy's. */
  p.venue.hand(T + 8_000, true, 0.01, 2_000);
  p.looks(T + 16_000);
  assert.deepEqual(p.run.mixed, ["ETH"]);
  /* The price falls through the stop: it fills on Hyperliquid — its fill not in the account's fills yet. */
  const stop = p.venue.resting[0];
  p.venue.resting = [];
  p.venue.pos = 0.01;
  p.venue.orders.set(stop.oid, { ...p.venue.orders.get(stop.oid), status: "filled" });
  p.at(stop.triggerPx - 5);
  p.look(T + 21_000);
  assert.equal(p.run.pos.ETH?.coins ?? 0, 0, "Hyperliquid's word: filled — the copy's 0.01 go, at once; the person's 0.01 stay");
  const line = p.run.stopLines.find((l) => l.oid === stop.oid);
  assert.deepEqual({ state: line.state, took: line.took }, { state: "fired", took: 0.01 });
  assert.ok(p.run.journal.some((l) => l.what === "stop_fired_unread" && l.detail.said === "filled" && l.detail.took === 0.01));
  const booked = p.run.books.realizedMicro;
  /* Its fill comes: 0.01 at 2 below the trigger, with its fee — the count does not move twice. */
  p.venue.fills.push({ time: T + 19_000, coin: COIN, side: "A", price: stop.triggerPx - 2, size: 0.01, fee: 0.008, builderFee: 0, cloid: null, oid: stop.oid, key: "0xfeed:stop" });
  /* Read with the money, every 30 s. */
  p.looks(T + 56_000);
  assert.equal(p.run.pos.ETH?.coins ?? 0, 0);
  assert.equal(p.run.stopLines.find((l) => l.oid === stop.oid).took, 0);
  const row = p.run.fills.find((f) => f.key === "fill:0xfeed:stop");
  assert.deepEqual({ size: row.size, fee: row.fee }, { size: 0.01, fee: 0.008 }, "its fill and fee are the copy's");
  assert.equal((p.run.books.realizedMicro - booked) / 1e6, -0.028, "the 2 below its trigger on 0.01, and its fee: −$0.028 more");
});

test("a stop the person took off by hand while they traded there — Hyperliquid's word «canceled»: it sold nothing; the copy keeps its coins and puts its stop back", () => {
  const p = page();
  long(p);
  const stop = p.venue.resting[0];
  p.venue.send(T + 8_000, { kind: "cancel", coin: COIN, cloids: [stop.cloid] }, 2_000);
  p.venue.hand(T + 9_000, true, 0.01, 2_001);
  p.looks(T + 11_000 + DOUBT_MS);
  assert.equal(p.run.pos.ETH.coins, 0.01, "on the account's word alone this is «mixed — it filled» (S1), and the copy gave its coins to the person");
  assert.ok(p.run.journal.some((l) => l.what === "stop_gone" && l.detail.said === "canceled"));
  assert.deepEqual(stopsOn(p), [{ side: "sell", size: 0.01 }], "its stop back, on its own 0.01");
});

test("a stop the list never showed is asked by its cloid: Hyperliquid's word names it — by its oid from then on", () => {
  const p = page();
  p.leader.trade(T, true, 0.01, 2_000);
  p.look(T + 1_000);
  /* The list does not show the stop leg: Hyperliquid answered no oid of it. Its doubt is asked by its cloid. */
  const leg = p.venue.resting[0];
  p.venue.resting = [];
  /* `STOP_SEEN_MS` after it was placed with no list showing it: in doubt — asked by its cloid in that very look. */
  p.looks(T + 21_000);
  const line = p.run.stopLines.find((l) => l.cloid === leg.cloid);
  assert.equal(line.oid, leg.oid, "named by Hyperliquid's word on its cloid: known by its oid from then on");
  assert.ok(p.run.journal.some((l) => l.what === "stop_named" && l.detail.by === "cloid"));
  /* Hyperliquid says it rests — and the doubt is `DOUBT_MS` old (a read right after a cancel may still say «open»): it rests. */
  assert.equal(line.state, "rests");
  assert.ok(p.run.journal.some((l) => l.what === "stop_rests" && l.detail.said === "open"));
  assert.equal(p.run.pos.ETH.coins, 0.01);
});

/* ------------------------------------------------------------ 6a. what was traded since the stop was last seen -- */

test("6a. a trade by hand between the last look that saw the stop and the look that found it gone counts — however late that look", () => {
  const p = page({ answers: false });
  long(p);
  /* The looks stall for a minute (the computer slept): the stop fired at 1 990, the person bought 0.01 by hand at once. */
  const stop = p.venue.resting[0];
  p.venue.resting = [];
  p.venue.orders.set(stop.oid, { ...p.venue.orders.get(stop.oid), status: "filled" });
  p.venue.pos = 0;
  p.venue.hand(T + 7_000, true, 0.01, 1_990);
  /* Its fill is not read; the account is back at 0.01 — as if nothing happened there. */
  p.look(T + 66_000);
  p.looks(T + 66_000 + DOUBT_MS + 5_000);
  assert.equal(p.run.pos.ETH?.coins ?? 0, 0, "the person's 0.01 are not the copy's: the trade since the stop was last seen counts");
  assert.ok(p.run.journal.some((l) => l.what === "stop_fired_unread" && l.detail.traded === 1));
});
