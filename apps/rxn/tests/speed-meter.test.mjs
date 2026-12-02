import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { actionOf, hereOf, LATENCY_SAMPLES, LatencyMeter, median, totalOf, venueOf } from "../lib/speed/meter.ts";

/**
 * The order-time meter of the Scalp desk (gap 2 of the desk's table, `RXN_SPEED`): a window per new order a press
 * sent — opened where the order starts under the ids that order goes under, settled when its run returns — and every
 * action seen where it leaves (`postExchange`). Only the window's own order, alone, is a sample; anything else there, and
 * the meter keeps silent. One action is one sample at most.
 */

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const OWN = "0x0123456789abcdef0123456789abcd00";
const EXITS = "0x72786e6578697473aaaaaaaaaaaaaa00";
const CHASE = "0x72786e6368617365bbbbbbbbbbbbbb00";
const CHASE_OTHER = "0x72786e6368617365cccccccccccccc00";
const GUARD = "0x72786e6775617264dddddddddddddd00";

/** Markets by Hyperliquid's index: the one on the chart, and another. */
const BTC = 0;
const ETH = 1;
/** An order's action on a market (BTC unless said), under its ids. */
const order = (...cloids) => ({ kind: "order", cloids, assets: cloids.length ? cloids.map(() => BTC) : [BTC] });
const orderOn = (asset, ...cloids) => ({ kind: "order", cloids, assets: cloids.length ? cloids.map(() => asset) : [asset] });
const leverageOn = (asset) => ({ kind: "updateLeverage", cloids: [], assets: [asset] });
const leverage = leverageOn(BTC);
const cancel = () => ({ kind: "cancelByCloid", cloids: [], assets: [] });
/** A close of the position, a Flatten's or a Panic's: an order with an id of the engine's own — none the window named. */
const CLOSE = "0x9f8e7d6c5b4a39281706f5e4d3c2b100";

/** An action leaving at `at`, answered at `end` (ok unless said). */
const send = (m, action, at, end, ok = true) => {
  const done = m.leaving(action, at);
  if (end !== null) done(end, ok);
  return done;
};
/** A chase's move: its cancel, then its new order — by its own clock, no press of the person's. */
const chaseMove = (m, at) => {
  send(m, cancel(), at, at + 60);
  send(m, order(CHASE_OTHER), at + 70, at + 150);
};

test("a press that sent a new order, alone in its window: one sample from the press to the answer, split where it left", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN]);
  send(m, order(OWN), 1_140, 1_260);
  w.settle();
  const [s] = m.samples();
  assert.equal(totalOf(s), 260);
  assert.equal(hereOf(s), 140, "the checks, the account read and the signature");
  assert.equal(venueOf(s), 120, "to Hyperliquid and back");
});

test("a leverage set on the order's market before the order is the order's own step: from the press to the order's answer", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN]);
  send(m, leverage, 1_100, 1_200);
  send(m, order(OWN), 1_210, 1_400);
  w.settle();
  assert.deepEqual(m.samples(), [{ press: 1_000, sent: 1_100, answered: 1_400 }]);
});

test("a leverage set on another market — a grid's start there — is not the order's step: silence", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN]);
  send(m, leverageOn(ETH), 1_100, 1_200);
  send(m, order(OWN), 1_210, 1_400);
  w.settle();
  assert.deepEqual(m.samples(), []);
});

test("a case: a chase's move before the order leaves, while it flies, or after its answer before its run returns — silence", () => {
  for (const [where, at] of [["before the order leaves", 1_050], ["while it flies", 1_200], ["after its answer, before the run returns", 1_390]]) {
    const m = new LatencyMeter();
    const w = m.start(1_000, 1_002, [OWN]);
    if (where === "before the order leaves") chaseMove(m, at);
    send(m, order(OWN), 1_180, 1_380);
    if (where !== "before the order leaves") chaseMove(m, at);
    w.settle();
    assert.deepEqual(m.samples(), [], where);
  }
  // After the run returned the window is closed: the chase's move is nobody's business, the order keeps its time.
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN]);
  send(m, order(OWN), 1_180, 1_380);
  w.settle();
  chaseMove(m, 1_410);
  assert.deepEqual(m.samples(), [{ press: 1_000, sent: 1_180, answered: 1_380 }]);
});

test("an action already on its way when the window opens is not in it: the order keeps its time", () => {
  const m = new LatencyMeter();
  const done = send(m, order(CHASE_OTHER), 900, null); // a chase's move, out before the press
  const w = m.start(1_000, 1_002, [OWN]);
  done(1_050, true);
  send(m, order(OWN), 1_100, 1_300);
  w.settle();
  assert.deepEqual(m.samples(), [{ press: 1_000, sent: 1_100, answered: 1_300 }]);
});

test("A: an order refused before the venue sends nothing — its window settles empty; what leaves later is nobody's", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN]);
  w.settle(); // refused in the browser: margin, the day limit, no price, a pause
  chaseMove(m, 1_900);
  send(m, cancel(), 4_000, 4_100); // the terminal's X, three seconds on
  assert.deepEqual(m.samples(), []);
  // Refused with the reads still out and a chase's move among them: still nothing.
  const w2 = m.start(5_000, 5_002, [OWN]);
  chaseMove(m, 5_100);
  w2.settle();
  assert.deepEqual(m.samples(), []);
});

test("D: Q refused after its reads while a close, a Flatten or a Panic leaves under its own lock — the order is not Q's: silence", () => {
  for (const [what, leave] of [
    ["a close of the position", (m) => send(m, order(CLOSE), 1_120, 1_240)],
    ["a close with no id at all", (m) => send(m, order(), 1_120, 1_240)],
    ["a Flatten: the close, then the market's cancels", (m) => (send(m, order(CLOSE), 1_120, 1_240), send(m, { kind: "cancel", cloids: [], assets: [BTC] }, 1_250, 1_330))],
    ["a Panic: the closes of every market", (m) => send(m, { kind: "order", cloids: [CLOSE, CLOSE.slice(0, -2) + "01"], assets: [BTC, ETH] }, 1_120, 1_240)],
  ]) {
    const m = new LatencyMeter();
    const q = m.start(1_000, 1_002, [OWN]); // Q's window, under Q's own id
    leave(m);
    q.settle(); // refused after the reads: no market, no price at the top, the quote, the day limit, a pause
    assert.deepEqual(m.samples(), [], what);
  }
});

test("E: a chase's start refused before its first order is made (no price, the budget, a chase there) names nothing — silent; Q keeps its one sample", () => {
  for (const order_of_settling of ["the chase's start first", "Q first"]) {
    const m = new LatencyMeter();
    const b = m.start(1_000, 1_002); // B: the window opens before the first await, the id is made later
    const q = m.start(1_050, 1_052, [OWN]); // Q, pressed meanwhile
    send(m, order(OWN), 1_100, 1_300);
    if (order_of_settling === "Q first") {
      q.settle();
      b.settle(); // refused: NO_PRICE, BUDGET, CHASE_RUNNING
    } else {
      b.settle();
      q.settle();
    }
    assert.deepEqual(m.samples(), [{ press: 1_050, sent: 1_100, answered: 1_300 }], order_of_settling);
  }
});

test("B between Q's leverage set and Q's order: Q keeps its time; the chase's start never takes Q's order", () => {
  // The chase's start refused before its first order: its window saw Q's order alone, but named nothing.
  const m = new LatencyMeter();
  const q = m.start(1_000, 1_002, [OWN]);
  send(m, leverage, 1_100, 1_180);
  const b = m.start(1_150, 1_152);
  send(m, order(OWN), 1_200, 1_320);
  q.settle();
  b.settle();
  assert.deepEqual(m.samples(), [{ press: 1_000, sent: 1_100, answered: 1_320 }]);
  // The chase's start claims its first order, which goes after Q's: its window saw Q's order too — silent.
  const m2 = new LatencyMeter();
  const q2 = m2.start(1_000, 1_002, [OWN]);
  send(m2, leverage, 1_100, 1_180);
  const b2 = m2.start(1_150, 1_152);
  send(m2, order(OWN), 1_200, 1_320);
  q2.settle();
  b2.claim(CHASE);
  send(m2, order(CHASE), 1_500, 1_620);
  b2.settle();
  assert.deepEqual(m2.samples(), [{ press: 1_000, sent: 1_100, answered: 1_320 }]);
  // The chase's first order went between Q's leverage and Q's order: neither window is alone with its own — silence.
  const m3 = new LatencyMeter();
  const q3 = m3.start(1_000, 1_002, [OWN]);
  send(m3, leverage, 1_100, 1_180);
  const b3 = m3.start(1_150, 1_152);
  b3.claim(CHASE);
  send(m3, order(CHASE), 1_185, 1_290);
  send(m3, order(OWN), 1_200, 1_320);
  b3.settle();
  q3.settle();
  assert.deepEqual(m3.samples(), []);
});

test("C: the order answered, then the keeper's or the Guard's action before the run returned — silence, never a longer time", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN]);
  send(m, order(OWN), 1_100, 1_300);
  send(m, order(GUARD), 1_330, 1_420);
  w.settle();
  assert.deepEqual(m.samples(), []);
});

test("any other action in the window — a cancel, a close, a second order — means silence", () => {
  for (const [what, extra] of [["a cancel", { kind: "cancel", cloids: [], assets: [BTC] }], ["a close: a second order", order(CLOSE)], ["a TWAP", { kind: "twapOrder", cloids: [], assets: [BTC] }], ["two leverage sets", leverage]]) {
    const m = new LatencyMeter();
    const w = m.start(1_000, 1_002, [OWN]);
    if (what === "two leverage sets") send(m, leverage, 1_050, 1_090);
    send(m, extra, 1_095, 1_099);
    send(m, order(OWN), 1_100, 1_300);
    w.settle();
    assert.deepEqual(m.samples(), [], what);
  }
});

test("a window that named no id is silent, whatever leaves in it: a flip, a scale, an order of no id", () => {
  for (const [what, action] of [["a flip: one order, of the engine's own id", order(CLOSE)], ["an order of no id", order()], ["a scale's ladder", order("0x72786e7363616c65eeeeeeeeeeeeee00")]]) {
    const m = new LatencyMeter();
    const w = m.start(1_000, 1_002);
    send(m, action, 1_100, 1_300);
    w.settle();
    assert.deepEqual(m.samples(), [], what);
  }
});

test("only an order under an id the window named is its own: the exits' id of an order with TP and SL; never the Guard's", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN, EXITS]);
  send(m, order(EXITS, EXITS.slice(0, -2) + "01", EXITS.slice(0, -2) + "02"), 1_100, 1_300);
  w.settle();
  assert.equal(m.samples().length, 1, "an order with its TP and SL goes under the exits' id");
  const g = m.start(2_000, 2_002, [OWN]);
  send(m, order(GUARD), 2_100, 2_200);
  g.settle();
  assert.equal(m.samples().length, 1, "the Guard's order in a window is not the window's");
  const other = m.start(3_000, 3_002, [OWN]);
  send(m, orderOn(BTC, "0x0123456789abcdef0123456789abff00"), 3_100, 3_200);
  other.settle();
  assert.equal(m.samples().length, 1, "another order of no tag at all is not this one either");
});

test("two windows at once — B starts a chase while Q flies: no start overwrites another, neither shows the other's time", () => {
  const m = new LatencyMeter();
  const q = m.start(1_000, 1_002, [OWN]);
  const b = m.start(1_050, 1_052);
  send(m, order(OWN), 1_100, 1_300);
  q.settle();
  b.claim(CHASE);
  send(m, order(CHASE), 1_400, 1_550);
  b.settle();
  assert.deepEqual(m.samples(), [{ press: 1_000, sent: 1_100, answered: 1_300 }], "Q's window saw Q alone; B's saw Q's order too — silent");
  // The chase's order out while Q's run is still out: both silent.
  const m2 = new LatencyMeter();
  const q2 = m2.start(1_000, 1_002, [OWN]);
  const b2 = m2.start(1_050, 1_052);
  b2.claim(CHASE);
  send(m2, order(CHASE), 1_090, 1_200);
  send(m2, order(OWN), 1_100, 1_300);
  q2.settle();
  b2.settle();
  assert.deepEqual(m2.samples(), []);
});

test("a chase's start names its first order: only that order is its, another chase's is not", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002);
  w.claim(CHASE);
  send(m, leverage, 1_300, 1_400);
  send(m, order(CHASE), 1_410, 1_520);
  w.settle();
  assert.equal(totalOf(m.samples()[0]), 520);
  const other = m.start(2_000, 2_002);
  other.claim(CHASE);
  send(m, order(CHASE_OTHER), 2_100, 2_200); // another chase's «take the rest»
  other.settle();
  assert.equal(m.samples().length, 1, "not this start's");
});

test("one action, one sample at most: two windows naming the same order — the chase's start and its own first order's — give one", () => {
  const m = new LatencyMeter();
  const start = m.start(1_000, 1_002);
  start.claim(CHASE);
  const first = m.start(1_000, 1_300, [CHASE]); // the first order's own run, had it named its id
  send(m, leverage, 1_310, 1_400);
  send(m, order(CHASE), 1_410, 1_520);
  first.settle();
  start.settle();
  assert.deepEqual(m.samples(), [{ press: 1_000, sent: 1_310, answered: 1_520 }]);
});

test("an id claimed after the window settled names nothing", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002);
  w.settle();
  w.claim(CHASE);
  send(m, order(CHASE), 1_100, 1_200);
  assert.deepEqual(m.samples(), []);
});

test("no answer — a silence, a timeout — is no sample; nor a leverage set that never came back", () => {
  const m = new LatencyMeter();
  const w = m.start(1_000, 1_002, [OWN]);
  send(m, order(OWN), 1_100, 21_100, false);
  w.settle();
  const w2 = m.start(30_000, 30_002, [OWN]);
  send(m, leverage, 30_100, 30_200, false);
  send(m, order(OWN), 30_210, 30_300);
  w2.settle();
  assert.deepEqual(m.samples(), []);
});

test("a window settles once; actions with no window open are nobody's", () => {
  const m = new LatencyMeter();
  send(m, order(OWN), 500, 600);
  const w = m.start(1_000, 1_002, [OWN]);
  send(m, order(OWN), 1_100, 1_200);
  w.settle();
  w.settle();
  assert.equal(m.samples().length, 1);
});

test("what an action's body says: its kind, its orders' ids and its markets", () => {
  assert.deepEqual(actionOf({ action: { type: "order", orders: [{ a: 1, c: OWN }, { a: 1 }], grouping: "na" }, nonce: 1 }), { kind: "order", cloids: [OWN], assets: [1, 1] });
  assert.deepEqual(actionOf({ action: { type: "updateLeverage", asset: 3, isCross: false, leverage: 5 } }), { kind: "updateLeverage", cloids: [], assets: [3] });
  assert.deepEqual(actionOf({ action: { type: "cancelByCloid", cancels: [{ asset: 1, cloid: OWN }] } }), { kind: "cancelByCloid", cloids: [], assets: [] });
  assert.deepEqual(actionOf(null), { kind: "", cloids: [], assets: [] });
  assert.deepEqual(actionOf({ action: "x" }), { kind: "", cloids: [], assets: [] });
  assert.deepEqual(actionOf({ action: { type: "order", orders: [null, 1] } }), { kind: "order", cloids: [], assets: [] });
});

test("the median of the last twenty; the oldest go", () => {
  assert.equal(median([]), null);
  assert.equal(median([300, 100, 200]), 200);
  assert.equal(median([100, 200, 300, 400]), 250);
  const m = new LatencyMeter();
  for (let i = 0; i < LATENCY_SAMPLES + 5; i += 1) {
    const w = m.start(i * 10_000, i * 10_000 + 1, [OWN]);
    send(m, order(OWN), i * 10_000 + 10, i * 10_000 + 100 + i);
    w.settle();
  }
  assert.equal(m.samples().length, LATENCY_SAMPLES);
  assert.equal(totalOf(m.samples()[0]), 105, "the five oldest went");
});

test("the trading code opens a window where a new order starts, under that order's ids, and settles it when the start is over; every action is seen where it leaves", () => {
  const store = read("lib/trading/store.ts");
  assert.match(store, /const mark = input\.lock && input\.lock !== 'alone' \? takeLock\(input\.lock, \{ note: null \}\) : null;\n(.*\n){2}\s+const timed = \(input\.lock === 'order' \|\| input\.lock === 'alone'\) && input\.timed \? orderStarting\(input\.timed\) : null;/);
  /* An order alone (the pro order book's) waits for no other order, and Panic or an open wallet still stops it. */
  assert.match(store, /if \(input\.lock && busyNow && !\(input\.lock === 'alone' && \(busyNow === 'order' \|\| busyNow === 'twap'\)\)\) \{/);
  assert.match(store, /lock: live\?\.alone \? 'alone' : 'order',/);
  /* An order alone goes on the server's word the page holds, and the word is read again beside it; with no word held
     yet, and for any other order, the press waits for the read — a closed switch still stops both. */
  assert.match(store, /const held = input\.lock === 'alone' \? get\(\)\.config : null;\n\s+const again = freshConfig\(owner, at\);\n\s+if \(held\) void again\.catch\(\(\) => undefined\);\n\s+const config = held \?\? \(await again\);\n\s+if \(!config\?\.open\) \{/);
  assert.match(store, /\} finally \{\n\s+timed\?\.settle\(\);/);
  // place() names its order's ids — the one it goes under, and the exits' with TP and SL — and sends under the same.
  const place = store.slice(store.indexOf("    place(request, live) {"), store.indexOf("    async readOutcomes() {"));
  assert.match(place, /const id = live\?\.id \?\? newOperationId\(\);\n\s+const exits = request\.tp \|\| request\.sl \? exitId\(\) : undefined;/);
  assert.match(place, /timed: request\.algo \? undefined : exits \? \[id, exits\] : \[id\],/);
  assert.match(place, /return livePromise\(\{ id, alt: exits \? \[exits\] : \[\],/);
  assert.match(place, /id: promise \? \(promise\.id as Cloid\) : id, exitId: exits,/);
  assert.equal((store.match(/timed: /g) ?? []).length, 1, "only place() names ids: a flip, a scale, an outcome's trade open no window");
  const algos = read("lib/trading/algo/store.ts");
  // The chase's start takes the page's `order` lock, hands it to its first order, and lets it go when over.
  assert.match(algos, /if \(trading\.busy !== null\) \{\n\s+tell\(trading\.busy === 'order' \|\| trading\.busy === 'twap' \? tr\('store\.waitOrder'\) : tr\('store\.finishWallet'\)\);\n\s+return Promise\.resolve\(false\);/);
  assert.match(algos, /const token = \{ cancelled: false, done: Promise\.resolve\(false\) \};\n(.*\n){3}\s+const mark = trading\.takeLock\('order'\);\n\s+const release = \(\) => useTrading\.getState\(\)\.freeLock\(mark\);/);
  assert.match(algos, /\s+const timed = orderStarting\(\);\n/);
  assert.match(algos, /const first = legCloid\(operation, 0\);\n\s+timed\?\.claim\(first\);/);
  assert.match(algos, /release\(\);\n\s+const placing = useTrading\.getState\(\)\.place\(/);
  assert.match(algos, /\}\)\(\)\.finally\(\(\) => \{\n\s+timed\?\.settle\(\);\n\s+release\(\);/);
  const venue = read("lib/trading/venue.ts");
  assert.match(venue, /const answered = actionLeaving\(body\);\n\s+const sent = sendExchange\(body, signal, fetchImpl\);\n\s+sent\.then\(\(\) => answered\(true\), \(\) => answered\(false\)\);\n\s+return sent;/, "the action goes as it went; the meter only hears it");
  assert.equal((store.match(/orderStarting\(/g) ?? []).length, 1);
  assert.equal((algos.match(/orderStarting\(/g) ?? []).length, 1);
});

test("the meter stands on the desk only with RXN_SPEED, sends its figures nowhere and reaches no trading code", () => {
  const desk = read("components/scalp/ScalpDesk.tsx");
  assert.match(desk, /SPEED \? <Latency \/> : null/);
  const meter = read("lib/speed/meter.ts");
  assert.doesNotMatch(meter, /fetch\(|sendBeacon|XMLHttpRequest|localStorage/, "nothing is sent, nothing kept past the tab");
  assert.doesNotMatch(meter, /from '\.\.\/trading/, "the trading code calls in; the meter reaches nothing of it");
  for (const lang of ["en", "uk", "es", "tr", "ru", "zh", "ko", "pt", "vi", "ja", "id", "fr"]) {
    const words = read(`i18n/messages/${lang}/scalp.ts`);
    for (const key of ["label", "ms", "median", "none", "practice", "about", "aboutText", "split", "practiceText"]) assert.match(words, new RegExp(`\\n    ${key}: '[^']+',`), `${lang}: latency.${key}`);
    assert.doesNotMatch(words.slice(words.indexOf("latency: {")), /\{reads\}/, `${lang}: no figure of reads`);
  }
});
