/**
 * What an order of an algorithm asks of the engine (`RunInput`): its run's word that it may no longer send, asked at the
 * preflight and again after the signature, right before the action leaves (`stopped`); an expiry on every action
 * (`needsExpiry`); and a lost answer never settled as «never placed» by a «never heard of» (`keepUnheard`). And what the
 * engine reads after a lost answer for every other order of the page: its status by id first, Hyperliquid's clock only
 * once the order reads as missing past its deadline.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { canMove, IntentEngine } from "./intent.ts";

const OP = "0x0123456789abcdef0123456789abcd00";
const btc = (over = {}) => ({ asset: 0, coin: "BTC", szDecimals: 5, isBuy: true, price: "62000", size: "0.001", reduceOnly: false, kind: { limit: { tif: "Ioc" } }, ...over });
const place = (orders = [btc()]) => ({ kind: "place", orders, grouping: "na", builder: null });
const FILLED = { status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.001", avgPx: "62000", oid: 9 } }] } } };
const statusOf = (cloid, status = "filled") => ({ status: "order", order: { order: { coin: "BTC", side: "B", limitPx: "62000", sz: "0.0", oid: 9, timestamp: 1, origSz: "0.001", cloid }, status, statusTimestamp: 2 } });

/**
 * An engine over a made-up venue that keeps every read in order: `answer` — what a post answers (an Error: lost);
 * `status` — what `orderStatus` says; `venueAhead` — how far Hyperliquid's clock (`clearinghouseState.time`) reads ahead
 * of this machine's; `onSign` — told while the key signs.
 */
function rig({ answer = FILLED, status = () => ({ status: "unknownOid" }), venueAhead = 0, clock = true, onSign = () => {}, options = {} } = {}) {
  let now = 1_000_000;
  const reads = [];
  const posts = [];
  const signs = [];
  const io = {
    user: "0x00000000000000000000000000000000000000aa",
    async sign(action, expiresAfter) {
      signs.push({ action, expiresAfter });
      await onSign();
      return { nonce: now, signature: { r: "0x1", s: "0x2", v: 27 } };
    },
    async post(body) {
      posts.push(body);
      if (answer instanceof Error) throw answer;
      return answer;
    },
    async info(body) {
      reads.push(body.type);
      if (body.type === "clearinghouseState") return { time: now + venueAhead };
      return status(body, now);
    },
    now: () => now,
    async sleep(ms) {
      now += ms;
    },
  };
  const engine = new IntentEngine(io, options);
  if (clock) engine.observeVenueTime(now, now);
  return { engine, reads, posts, signs, at: () => now };
}

/* ---------------------------------------------------------------- stopped -- */

test("stopped before the preflight: refused HALTED — nothing signed, nothing sent", async () => {
  const { engine, posts, signs } = rig();
  const seen = [];
  const intent = await engine.run(place(), { midOf: () => 62_000, stopped: () => true }, (i) => seen.push(i.state), OP);
  assert.deepEqual(seen, ["draft", "preflight", "rejected"]);
  assert.deepEqual(intent.problems, ["HALTED"]);
  assert.equal(signs.length, 0);
  assert.equal(posts.length, 0);
});

test("stopped while the key signs («Panic» in another tab in that moment): asked again right before the send — nothing leaves", async () => {
  let stopped = false;
  const { engine, posts, signs } = rig({ onSign: () => void (stopped = true) });
  const seen = [];
  const intent = await engine.run(place(), { midOf: () => 62_000, stopped: () => stopped }, (i) => seen.push(i.state), OP);
  assert.equal(signs.length, 1, "it was signed");
  assert.equal(posts.length, 0, "and never sent");
  assert.deepEqual(seen, ["draft", "preflight", "rejected"], "never said «signed»: a signed action is never dropped silently");
  assert.equal(intent.state, "rejected");
  assert.deepEqual(intent.problems, ["HALTED"]);
  assert.equal(canMove("signed", "rejected"), false);
  /* The same id again is refused: the signature it had is never sent later under it. */
  const again = await engine.run(place(), { midOf: () => 62_000 }, undefined, OP);
  assert.deepEqual(again.problems, ["DUPLICATE"]);
  assert.equal(posts.length, 0);
});

test("a way out is never stopped by a run's word: a reduce-only order goes whatever it says", async () => {
  const { engine, posts } = rig({ onSign: () => {} });
  const intent = await engine.run(place([btc({ isBuy: false, reduceOnly: true })]), { stopped: () => true }, undefined, OP);
  assert.equal(intent.state, "confirmed");
  assert.equal(posts.length, 1);
});

test("without a run's word the order goes as it always has: one sign, one post, every state", async () => {
  const { engine, posts } = rig();
  const seen = [];
  await engine.run(place(), { midOf: () => 62_000 }, (i) => seen.push(i.state), OP);
  assert.deepEqual(seen, ["draft", "preflight", "signed", "sent", "confirmed"]);
  assert.equal(posts.length, 1);
});

/* ------------------------------------------------------------ needsExpiry -- */

test("needsExpiry with Hyperliquid's clock not known: refused NO_CLOCK before anything is signed; known, the action carries one", async () => {
  const blind = rig({ clock: false });
  const refused = await blind.engine.run(place(), { midOf: () => 62_000, needsExpiry: true }, undefined, OP);
  assert.deepEqual([refused.state, refused.problems], ["rejected", ["NO_CLOCK"]]);
  assert.equal(blind.signs.length, 0);
  /* The same order without it goes without an expiry, as before. */
  const plain = await blind.engine.run(place(), { midOf: () => 62_000 });
  assert.equal(plain.state, "confirmed");
  assert.equal("expiresAfter" in blind.posts[0], false);
  const seeing = rig();
  const sent = await seeing.engine.run(place(), { midOf: () => 62_000, needsExpiry: true }, undefined, OP);
  assert.equal(sent.state, "confirmed");
  assert.equal(seeing.posts[0].expiresAfter, 1_000_000 + 15_000);
});

/* ----------------------------------------------------- settling a lost answer -- */

test("every other order of the page, its answer lost and found by id: no read of Hyperliquid's clock at all", async () => {
  let asked = 0;
  const { engine, reads } = rig({ answer: new Error("502"), status: (body) => (++asked < 3 ? { status: "unknownOid" } : statusOf(body.oid)) });
  const intent = await engine.run(place(), { midOf: () => 62_000 }, undefined, OP);
  assert.equal(intent.state, "confirmed");
  assert.deepEqual(reads, ["orderStatus", "orderStatus", "orderStatus"]);
});

test("every other order of the page, never placed: its status by id each second, the clock read only once it reads missing past its deadline", async () => {
  const { engine, reads, at } = rig({ answer: new Error("502"), venueAhead: 0 });
  const intent = await engine.run(place(), { midOf: () => 62_000 }, undefined, OP);
  assert.equal(intent.state, "expired");
  const clockReads = reads.filter((r) => r === "clearinghouseState").length;
  assert.equal(clockReads, 1, "one read of the clock, not one a second");
  /* The clock is read right after a status read that came past the deadline, never before one. */
  const first = reads.indexOf("clearinghouseState");
  assert.equal(reads[first - 1], "orderStatus");
  assert.ok(at() > intent.expiresAfter + 2_000);
});

test("keepUnheard: «never heard of» past the deadline with the clock far past its expiry — left «not known», never «expired», no clock read", async () => {
  const { engine, reads, posts, at } = rig({ answer: new Error("The operation timed out"), venueAhead: 600_000 });
  const intent = await engine.run(place(), { midOf: () => 62_000, needsExpiry: true, keepUnheard: true }, undefined, OP);
  assert.equal(intent.state, "sent");
  assert.equal(intent.detail, "unknown");
  assert.equal(intent.expiresAfter, 1_000_000 + 15_000, "its expiry said, for the caller");
  assert.equal(reads.includes("clearinghouseState"), false, "no clock read for it");
  assert.ok(reads.every((r) => r === "orderStatus"));
  /* Handed back at its deadline — the expiry and the grace on this machine's clock — not 30 s after. */
  assert.ok(at() - 1_000_000 <= 15_000 + 5_000 + 1_000, `handed back after ${at() - 1_000_000} ms`);
  assert.equal(posts.length, 1, "never sent twice");
});

test("keepUnheard with no grace at all: still never «expired» — the caller's patience, not the engine's margin, decides", async () => {
  const { engine } = rig({ answer: new Error("502"), venueAhead: 600_000, options: { settleGraceMs: 0 } });
  const intent = await engine.run(place(), { midOf: () => 62_000, needsExpiry: true, keepUnheard: true }, undefined, OP);
  assert.deepEqual([intent.state, intent.detail], ["sent", "unknown"]);
});

test("keepUnheard, the order found: confirmed by status as any other", async () => {
  let asked = 0;
  const { engine } = rig({ answer: new Error("502"), status: (body) => (++asked < 4 ? { status: "unknownOid" } : statusOf(body.oid)) });
  const intent = await engine.run(place(), { midOf: () => 62_000, needsExpiry: true, keepUnheard: true }, undefined, OP);
  assert.equal(intent.state, "confirmed");
  assert.equal(intent.settledBy, "status");
  assert.equal(intent.legs[0].kind, "filled");
});
