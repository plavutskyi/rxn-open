import assert from "node:assert/strict";
import test from "node:test";

import {
  DOM_BUDGET_RESERVE,
  DOM_DEPTH_FOCUS_MS,
  DOM_DEPTH_OLD_MS,
  DOM_DEPTH_READS_A_MINUTE,
  DOM_LIMIT_MS,
  DOM_TAB_FOCUS_MS,
  bookRefusal,
  domDepthPaces,
  domDepthWeight,
  domDrop,
  domFigures,
  domFocusBy,
  domFreshness,
  domHeldDown,
  domHeldOf,
  domHeldUp,
  domIntent,
  domKeyAct,
  domKeyButton,
  domLag,
  domMine,
  domOrderRow,
  domPressAct,
  domRelease,
  domReverse,
  domRunClose,
  domRunReverse,
  domSkew,
  domVerdict,
  isRepeat,
  pressKey,
} from "./dom.ts";

/**
 * The hand of the desk's ladders at the edges a person meets: a quiet venue, a 429, a part filled, an answer lost on its
 * way (the order may have gone), a drop over another market's ladder, a press on the person's own order, keys held over
 * the chart, a focus given back by a closed confirmation, a reverse over the ceiling of a click. Each scenario as it
 * happens, step by step, on the engine's rules.
 */

const BOOK = { bid: 3050.1, ask: 3050.2, ageMs: 100, limitMs: DOM_LIMIT_MS, live: true };

/* ------------------------------------------------------------ fresh prices, honest depth -- */

test("the best prices from the bbo stream keep a ladder live between the socket's whole books", () => {
  /* The socket's whole book came 11 s ago; the bbo 150 ms ago: orders may go, the depth is said as 11 s old. */
  const at = domFreshness({ up: true, topAt: 10_000 - 150, depthAt: 10_000 - 11_000, depthLagMs: 0 }, 10_000);
  assert.equal(at.live, true);
  assert.equal(at.topAgeMs, 150);
  assert.equal(at.depthAgeMs, 11_000);
  assert.equal(at.depthOld, true, "depth past its limit is said old, though orders go");
  assert.equal(bookRefusal({ ...BOOK, ageMs: at.topAgeMs, live: at.live }), null);
});

test("a whole book read over the info API is as old as its stamp: its best levels never make a ladder live alone", () => {
  /* No bbo; a read came 200 ms ago, stamped 3 s before it came. */
  const at = domFreshness({ up: true, topAt: null, depthAt: 9_800, depthLagMs: 3_000 }, 10_000);
  assert.equal(at.depthAgeMs, 3_200);
  assert.equal(at.topAgeMs, 3_200);
  assert.equal(at.live, false);
  assert.equal(at.depthOld, false);
});

test("a quiet top on a live socket: the bbo silent ten seconds, the socket answering — the same prices, live; the socket silent past a second — nothing opens; down — at once", () => {
  /* An alt at night: the top last moved at 0, the socket's last word (a pong) 280 ms ago. */
  const quiet = { up: true, topAt: 0, depthAt: 9_000, depthLagMs: 3_000, followed: true, heardAt: 9_720 };
  const at = domFreshness(quiet, 10_000);
  assert.equal(at.live, true, "silence on a live socket is not old prices");
  assert.equal(at.topAgeMs, 280, "as old as the socket's last word");
  assert.equal(at.quietMs, 10_000, "the top stood ten seconds");
  assert.equal(bookRefusal({ ...BOOK, ageMs: at.topAgeMs, live: at.live }), null, "a click goes");
  /* The socket stops answering: a second after its last word, nothing opens. */
  assert.equal(domFreshness({ ...quiet, heardAt: 10_000 - DOM_LIMIT_MS }, 10_000).live, true);
  assert.equal(domFreshness({ ...quiet, heardAt: 10_000 - DOM_LIMIT_MS - 1 }, 10_000).live, false);
  assert.equal(bookRefusal({ ...BOOK, ageMs: domFreshness({ ...quiet, heardAt: 8_500 }, 10_000).topAgeMs }), "STALE");
  assert.equal(domFreshness({ ...quiet, up: false }, 10_000).live, false, "a dropped socket's prices are not now's");
  assert.equal(domFreshness({ up: true, topAt: null, depthAt: null, depthLagMs: 0, followed: false, heardAt: 9_990 }, 10_000).live, false, "nothing heard of the market yet");
});

test("a top not followed on the socket now — the socket came back and the venue said nothing of the market since, or a newer whole book disagrees — is as old as what said it", () => {
  /* Back after a drop: the socket talks (heardAt fresh), but this market's top is from before. */
  const back = { up: true, topAt: 0, depthAt: 9_800, depthLagMs: 3_000, followed: false, heardAt: 9_990 };
  const at = domFreshness(back, 10_000);
  assert.equal(at.topAgeMs, 3_200, "the read's best levels, as old as the read");
  assert.equal(at.live, false);
  /* The busy market of the same socket: its bbo 150 ms ago, followed or not — live by its own stamp. */
  assert.equal(domFreshness({ up: true, topAt: 9_850, depthAt: 0, depthLagMs: 0, followed: false, heardAt: 9_990 }, 10_000).live, true);
});

test("on a quiet market's rhythm — an alt, a HIP-3 market, the night: the top still 2–10 s at a time, the socket's pulse answering — live the whole minute; by the bbo's age, a fraction of it", () => {
  /* The best prices change every 2–10 s; between them the socket is quiet but for the pulse: a ping after 300 ms of
     silence, looked at every 300 ms, answered 80 ms later. Whole books from the socket every 12 s, reads every 3 s,
     three seconds old. */
  let seed = 3;
  const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  const bbo = [];
  for (let t = 0; t < 70_000; t += 2_000 + random() * 8_000) bbo.push(t);
  const depths = [];
  for (let t = 1_500; t < 70_000; t += 12_000) depths.push({ at: t, lag: 0 });
  for (let t = 250; t < 70_000; t += 3_250) depths.push({ at: t, lag: 3_000 });
  depths.sort((a, b) => a.at - b.at);
  /* What the socket hears: the bbo, the socket's books, and the pongs of the pulse. */
  const heard = [...bbo, ...depths.filter((d) => d.lag === 0).map((d) => d.at)].sort((a, b) => a - b);
  const words = [];
  let last = -Infinity;
  for (let tick = 300; tick < 70_000; tick += 300) {
    for (const h of heard) if (h <= tick && h > last) last = h;
    for (const w of words) if (w <= tick && w > last) last = w;
    if (tick - last >= 300) words.push(tick + 80);
  }
  const all = [...heard, ...words].sort((a, b) => a - b);
  let live = 0;
  let liveByAge = 0;
  let samples = 0;
  let worst = 0;
  for (let now = 10_000; now < 70_000; now += 50) {
    const topAt = bbo.filter((t) => t <= now).at(-1) ?? null;
    const depth = depths.filter((d) => d.at <= now).at(-1) ?? null;
    const heardAt = all.filter((t) => t <= now).at(-1) ?? null;
    const times = { up: true, topAt, depthAt: depth?.at ?? null, depthLagMs: depth?.lag ?? 0, heardAt };
    const followed = domFreshness({ ...times, followed: true }, now);
    samples += 1;
    if (followed.live) live += 1;
    if (domFreshness({ ...times, followed: false }, now).live) liveByAge += 1;
    worst = Math.max(worst, followed.topAgeMs ?? Infinity);
  }
  assert.equal(live / samples, 1, `followed: live ${((live / samples) * 100).toFixed(1)} %`);
  assert.ok(worst < DOM_LIMIT_MS, `the best prices at most ${worst} ms old`);
  assert.ok(liveByAge / samples < 0.5, `by the bbo's age: live ${((liveByAge / samples) * 100).toFixed(1)} % — a quiet top taken for an old one`);
});

test("the clocks' difference: a page clock set seconds off does not age a whole book; a book already old on its way does", () => {
  /* The page's clock runs 4 s ahead: every bbo comes stamped 4.03–4.2 s «ago». */
  const skew = domSkew([4_120, 4_030, 4_200, Number.NaN]);
  assert.equal(skew, 4_030);
  assert.equal(domLag(100_000, 100_000 - 4_030, skew), 0, "a socket book, at once");
  assert.equal(domLag(100_000, 100_000 - 7_030, skew), 3_000, "a read three seconds old");
  assert.equal(domLag(100_000, 100_000 - 1_000, skew), 0, "never under zero");
  assert.equal(domSkew([]), null);
  assert.equal(domLag(100_000, 99_000, null), 1_000);
});

test("the depth reads: the ladder under the pointer once a second, the rest share the minute — never past weight 240", () => {
  assert.deepEqual(domDepthPaces(1, 0), [DOM_DEPTH_FOCUS_MS]);
  assert.deepEqual(domDepthPaces(4, 1), [3_000, 1_000, 3_000, 3_000]);
  assert.deepEqual(domDepthPaces(4, null), [2_000, 2_000, 2_000, 2_000], "no pointer on the desk: an even share");
  assert.deepEqual(domDepthPaces(2, 0), [1_000, 1_000], "never faster than the focused one");
  assert.deepEqual(domDepthPaces(0, null), []);
  for (const count of [1, 2, 3, 4]) {
    for (const focus of [null, 0, count - 1]) assert.ok(domDepthWeight(domDepthPaces(count, focus)) <= DOM_DEPTH_READS_A_MINUTE * 2 + 1e-9, `${count} ladders`);
  }
  assert.ok(DOM_DEPTH_READS_A_MINUTE * 2 <= 1_200 / 5, "a fifth of an address's weight at most");
});

test("on the venue's measured rhythm: four ladders, whole books every 12 s, bbo six a second, reads three seconds old — each live 95 % and more", () => {
  /* A minute of the venue as measured: the socket's l2Book every 12 s (each its own phase), bbo every ~160 ms with a
     gap now and then, the info API answering 250 ms later with a book stamped 3 s old, read at the desk's paces. */
  const paces = domDepthPaces(4, 0);
  let seed = 7;
  const random = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31) / 2 ** 31);
  const results = paces.map((pace, ladder) => {
    const bbo = [];
    for (let t = 0; t < 60_000; t += 100 + random() * 120 + (random() < 0.01 ? 900 : 0)) bbo.push(t);
    const socketBooks = [];
    for (let t = 2_000 * ladder; t < 60_000; t += 12_000) socketBooks.push({ at: t, lag: 0 });
    const reads = [];
    for (let asked = 0; asked < 60_000; asked = asked + 250 + pace) reads.push({ at: asked + 250, lag: 3_000 });
    const depths = [...socketBooks, ...reads].sort((a, b) => a.at - b.at);
    let live = 0;
    let old = 0;
    let samples = 0;
    let worstDepth = 0;
    for (let now = 1_000; now < 60_000; now += 50) {
      const topAt = bbo.filter((t) => t <= now).at(-1) ?? null;
      const depth = depths.filter((d) => d.at <= now).at(-1) ?? null;
      const at = domFreshness({ up: true, topAt, depthAt: depth?.at ?? null, depthLagMs: depth?.lag ?? 0 }, now);
      samples += 1;
      if (at.live) live += 1;
      if (at.depthOld) old += 1;
      worstDepth = Math.max(worstDepth, at.depthAgeMs ?? Infinity);
    }
    return { live: live / samples, depthOld: old / samples, worstDepth };
  });
  for (const [i, r] of results.entries()) {
    assert.ok(r.live >= 0.95, `ladder ${i} live ${(r.live * 100).toFixed(1)} %`);
    assert.equal(r.depthOld, 0, `ladder ${i}: its depth never past ${DOM_DEPTH_OLD_MS} ms`);
    assert.ok(r.worstDepth < 3_000 + 250 + 3_000 + 50, `ladder ${i}: depth at most ${r.worstDepth} ms old`);
  }
});

/* ------------------------------------------------------------ the left button drags and never buys on the person's own -- */

const press = (button, column, price, held = null, mouse = "button") => domIntent({ mouse, button, column, price, shift: false, held }, BOOK);

test("a left press without a move on the person's own sell limit, over the spread: nothing is bought", () => {
  const intent = press("left", "sell", 3052);
  assert.equal(intent.act, "order", "on an empty row it would buy at the market");
  assert.equal(domPressAct({ intent, own: "limit", button: "left" }), "hold");
  assert.deepEqual(domRelease({ own: "limit", moved: false, over: { ownLadder: true, key: 30520 }, from: 30520 }), { act: "none", why: "PRESS" });
});

test("the position's take-profit mark over the spread, pressed and let go: no order; dragged two rows: moved", () => {
  const intent = press("left", null, 3053);
  assert.equal(domPressAct({ intent, own: "exit", button: "left" }), "hold");
  assert.deepEqual(domRelease({ own: "exit", moved: false, over: { ownLadder: true, key: 30530 }, from: 30530 }), { act: "none", why: "PRESS" });
  assert.deepEqual(domRelease({ own: "exit", moved: true, over: { ownLadder: true, key: 30550 }, from: 30530 }), { act: "drop", key: 30550 });
});

test("the person's own buy stop: a press is no market buy, a drag moves nothing — it is cancelled and placed again", () => {
  const intent = press("left", "buy", 3052, "stop");
  assert.equal(domPressAct({ intent, own: "stop", button: "left" }), "hold");
  assert.deepEqual(domRelease({ own: "stop", moved: true, over: { ownLadder: true, key: 30560 }, from: 30520 }), { act: "none", why: "STOP_FIXED" });
  assert.deepEqual(domRelease({ own: "stop", moved: false, over: { ownLadder: true, key: 30520 }, from: 30520 }), { act: "none", why: "PRESS" });
});

test("the right button on the person's own order sells nothing; the wheel and the column school's right button still cancel", () => {
  assert.equal(domPressAct({ intent: press("right", "buy", 3049), own: "limit", button: "right" }), "none");
  assert.equal(domPressAct({ intent: press("middle", "buy", 3049), own: "limit", button: "middle" }), "act");
  assert.equal(domPressAct({ intent: press("right", "buy", 3049, null, "column"), own: "limit", button: "right" }), "act");
  assert.equal(domPressAct({ intent: press("left", "buy", 3049), own: null, button: "left" }), "act", "an empty row trades on the press");
});

/* ------------------------------------------------------------ a drop over another ladder -- */

test("a long's stop-loss dragged off BTC's ladder and let go over a row of ETH's: the gesture is undone", () => {
  /* The row under the pointer belongs to the ETH ladder: not this ladder's — whatever its key reads. */
  assert.deepEqual(domRelease({ own: "exit", moved: true, over: { ownLadder: false, key: 30450 }, from: 949_000 }), { act: "none", why: "OUTSIDE" });
  assert.deepEqual(domRelease({ own: "limit", moved: true, over: { ownLadder: true, key: null }, from: 949_000 }), { act: "none", why: "OUTSIDE" }, "the head or the foot");
  assert.deepEqual(domRelease({ own: "limit", moved: true, over: { ownLadder: true, key: 948_990 }, from: 949_000 }), { act: "drop", key: 948_990 });
  assert.deepEqual(domRelease({ own: "limit", moved: true, over: { ownLadder: true, key: 949_000 }, from: 949_000 }), { act: "none", why: "SAME" });
});

test("a coarse step: an order at 95,003 stands on the 95,000 row of step 5, and a drop back on that row moves nothing", () => {
  const rows = domMine([{ oid: 1, side: "buy", price: 95_003, size: 0.01 }], 5);
  assert.deepEqual([...rows.keys()], [19_000]);
  assert.equal(domOrderRow("buy", 95_003, 5), 19_000);
  assert.equal(domOrderRow("sell", 95_003, 5), 19_001);
  const book = { ...BOOK, bid: 95_010, ask: 95_015 };
  assert.deepEqual(domDrop({ order: { oid: 1, side: "buy", price: 95_003 }, to: 95_000, book, step: 5 }), { kind: "refuse", reason: "SAME" });
  assert.deepEqual(domDrop({ order: { oid: 1, side: "buy", price: 95_003 }, to: 94_995, book, step: 5 }), { kind: "move", oid: 1, price: 94_995 });
});

/* ------------------------------------------------------------ V and C, wherever the pointer is -- */

test("V held over the chart, the pointer brought onto a row over the ask, a click: a stop — not a market buy", () => {
  let keys = [];
  keys = domHeldDown(keys, "stop"); // pressed with the pointer over the chart
  assert.equal(domIntent({ mouse: "button", button: "left", column: "buy", price: 3052, shift: false, held: domHeldOf(keys) }, BOOK).how, "stop");
});

test("C let go while V is still held: V stays; a key's repeat changes nothing; the window's blur lets both go", () => {
  let keys = domHeldDown([], "stop");
  keys = domHeldDown(keys, "exit");
  assert.equal(domHeldOf(keys), "exit");
  keys = domHeldDown(keys, "exit");
  assert.deepEqual(keys, ["stop", "exit"], "a repeat");
  keys = domHeldUp(keys, "exit");
  assert.equal(domHeldOf(keys), "stop");
  keys = domHeldUp(keys, "exit");
  assert.equal(domHeldOf(keys), "stop", "a second key-up of the same key");
  keys = domHeldUp(keys, "stop");
  assert.equal(domHeldOf(keys), null);
});

/* ------------------------------------------------------------ Enter after a focus given back -- */

test("a confirmation closed with Escape gives the focus back to the cell: Enter there places nothing", () => {
  /* Tab went down long ago; the focus comes back as the dialog closes. */
  assert.equal(domFocusBy({ focusAt: 50_000, tabAt: 10_000, pointerAt: 40_000 }), "other");
  assert.equal(domFocusBy({ focusAt: 50_000, tabAt: null, pointerAt: null }), "other");
  assert.equal(domFocusBy({ focusAt: 10_050, tabAt: 10_000, pointerAt: 9_000 }), "keys", "Tab onto the ladder");
  assert.equal(domFocusBy({ focusAt: 10_000 + DOM_TAB_FOCUS_MS + 1, tabAt: 10_000, pointerAt: null }), "other");
  assert.equal(domFocusBy({ focusAt: 10_050, tabAt: 10_000, pointerAt: 10_020 }), "other", "a click after the Tab");
});

test("Enter on a Sell cell in the column school sells — the right button there would cancel", () => {
  assert.equal(domKeyButton("column", "sell"), "left");
  const intent = domIntent({ mouse: "column", button: domKeyButton("column", "sell"), column: "sell", price: 3052, shift: false, held: null }, BOOK);
  assert.deepEqual(intent, { act: "order", side: "sell", how: "limit", price: 3052 });
  assert.equal(domKeyButton("button", "buy"), "left");
  assert.equal(domKeyButton("button", "sell"), "right");
});

test("Enter on the person's own buy stop over the ask, button school: no market buy — the key keeps the mouse's rule", () => {
  /* The stop's own cell, over the best ask: as a left press it would buy at the market — on the person's own, nothing. */
  assert.deepEqual(domKeyAct({ mouse: "button", side: "buy", price: 3052, shift: false, held: null, own: "stop", book: BOOK }), { act: "own", own: "stop" });
  /* Their sell limit over the spread: Enter is the right button there — nothing, never a second sell. */
  assert.deepEqual(domKeyAct({ mouse: "button", side: "sell", price: 3052, shift: false, held: null, own: "limit", book: BOOK }), { act: "own", own: "limit" });
  /* The column school, their buy limit: nothing either. */
  assert.deepEqual(domKeyAct({ mouse: "column", side: "buy", price: 3049, shift: false, held: null, own: "limit", book: BOOK }), { act: "own", own: "limit" });
  /* An empty cell trades as a press would: over the ask a market buy, under it a post-only limit; a sell cell in the column school sells. */
  assert.deepEqual(domKeyAct({ mouse: "button", side: "buy", price: 3052, shift: false, held: null, own: null, book: BOOK }), { act: "order", side: "buy", how: "market", price: 3052 });
  assert.deepEqual(domKeyAct({ mouse: "button", side: "buy", price: 3049, shift: false, held: null, own: null, book: BOOK }), { act: "order", side: "buy", how: "limit", price: 3049 });
  assert.deepEqual(domKeyAct({ mouse: "column", side: "sell", price: 3052, shift: false, held: null, own: null, book: BOOK }), { act: "order", side: "sell", how: "limit", price: 3052 });
});

test("two clicks on neighbouring rows past the spread are one order at the market", () => {
  const a = pressKey("buy", 3051, "market");
  const b = pressKey("buy", 3052, "market");
  assert.equal(a, b);
  assert.equal(isRepeat({ key: a, at: 1_000 }, b, 1_100), true);
  assert.notEqual(pressKey("buy", 3049, "limit"), pressKey("buy", 3048, "limit"), "limits on two rows are two orders");
});

/* ------------------------------------------------------------ what Hyperliquid's answer says -- */

test("silence: no answer and not found yet — «may have gone», never «not sent»", () => {
  assert.equal(domVerdict({ ok: false, state: "sent", legs: [] }).verdict, "unknown");
  assert.equal(domVerdict({ ok: false, state: "confirmed", legs: [{ kind: "waiting" }] }).verdict, "unknown");
});

test("a 429 to the order: the engine asks by its id; past its expiry and not there — never placed, safe to press again", () => {
  assert.equal(domVerdict({ ok: false, state: "expired", legs: [] }).verdict, "notPlaced");
});

test("an answer lost on its way, the order found by asking: as Hyperliquid has it — resting, or filled", () => {
  assert.deepEqual(domVerdict({ ok: true, state: "confirmed", legs: [{ kind: "resting" }] }, 0.05), { verdict: "done", filled: null });
  assert.deepEqual(domVerdict({ ok: true, state: "confirmed", legs: [{ kind: "filled", size: 0.05 }] }, 0.05), { verdict: "done", filled: 0.05 });
});

test("a part filled at the market: said as a part, with how much", () => {
  assert.deepEqual(domVerdict({ ok: true, state: "confirmed", legs: [{ kind: "filled", size: 0.02 }] }, 0.05), { verdict: "partial", filled: 0.02 });
  assert.deepEqual(domVerdict({ ok: false, state: "confirmed", legs: [{ kind: "filled", size: 0.02 }, { kind: "error" }] }, 0.05), { verdict: "partial", filled: 0.02 });
});

test("refused by Hyperliquid, or held before signing: nothing went", () => {
  assert.equal(domVerdict({ ok: false, state: "rejected", legs: [{ kind: "error" }] }).verdict, "refused");
  assert.equal(domVerdict({ ok: false, state: "confirmed", legs: [{ kind: "error" }] }).verdict, "refused");
  assert.equal(domVerdict({ ok: false, state: "refused", legs: [] }).verdict, "held");
  assert.equal(domVerdict(null).verdict, "held");
});

/* ------------------------------------------------------------ Close and Reverse say «done» only once read again -- */

/** A trading code that answers as the scenario says, and an account read after it. */
function venue({ close = { ok: true, state: "confirmed", legs: [{ kind: "filled", size: 1 }] }, open = { ok: true, state: "confirmed", legs: [{ kind: "filled", size: 1 }] }, sizes = [] } = {}) {
  const calls = [];
  const reads = [...sizes];
  return {
    calls,
    io: {
      stop: async () => void calls.push("stop"),
      close: async () => (calls.push("close"), close),
      open: async (plan) => (calls.push(`open ${plan.side} ${plan.open}`), open),
      reread: async () => (calls.push("read"), reads.length ? reads.shift() : undefined),
    },
  };
}

test("Close: answered ok, then the account says flat — «closed»; still held in part — the part left is said", async () => {
  const flat = venue({ sizes: [null] });
  assert.deepEqual(await domRunClose(flat.io, 0.5), { end: "closed", done: true, size: 0, verdict: "done" });
  assert.deepEqual(flat.calls, ["stop", "close", "read"], "a chase stops first; the account is read after");
  const part = venue({ close: { ok: true, state: "confirmed", legs: [{ kind: "filled", size: 0.3 }] }, sizes: [0.2] });
  assert.deepEqual(await domRunClose(part.io, 0.5), { end: "partClosed", done: false, size: 0.2, verdict: "done" });
});

test("Close into silence: the account read says the truth; not readable — «not known», never «closed»", async () => {
  assert.equal((await domRunClose(venue({ close: { ok: false, state: "sent", legs: [] }, sizes: [null] }).io, 0.5)).end, "closed");
  assert.equal((await domRunClose(venue({ close: { ok: false, state: "sent", legs: [] }, sizes: [0.5] }).io, 0.5)).end, "unknown");
  assert.equal((await domRunClose(venue({ close: { ok: false, state: "sent", legs: [] }, sizes: [] }).io, 0.5)).end, "unknown");
  const refused = venue({ close: { ok: false, state: "rejected", legs: [{ kind: "error" }] } });
  assert.equal((await domRunClose(refused.io, 0.5)).end, "notClosed");
  assert.deepEqual(refused.calls, ["stop", "close"], "a refusal reads nothing more: nothing changed");
});

const LONG = { size: 0.5, entry: 3000, liquidation: 2700 };

test("Reverse inside the click's ceiling and the address's requests, with its numbers", () => {
  const plan = domReverse({ position: LONG, book: BOOK, szDecimals: 4, capUsd: 2_500, budget: { left: 9_000, tone: "ok" } });
  assert.deepEqual(plan, { kind: "reverse", side: "sell", close: "0.5", open: "0.5", price: 3050.1, usd: 1525.05 });
  assert.deepEqual(domReverse({ position: LONG, book: BOOK, szDecimals: 4, capUsd: 1_000 }), { kind: "refuse", reason: "CAP" });
  assert.deepEqual(domReverse({ position: LONG, book: BOOK, szDecimals: 4, budget: { left: DOM_BUDGET_RESERVE + 1, tone: "low" } }), { kind: "refuse", reason: "BUDGET" });
  assert.deepEqual(domReverse({ position: LONG, book: { ...BOOK, ageMs: 5_000 }, szDecimals: 4 }), { kind: "refuse", reason: "STALE" });
  assert.deepEqual(domReverse({ position: null, book: BOOK, szDecimals: 4 }), { kind: "refuse", reason: "NO_POSITION" });
  assert.equal(domReverse({ position: { size: -0.5, entry: 3000, liquidation: 3300 }, book: BOOK, szDecimals: 4 }).side, "buy");
});

test("Reverse: closed, read flat, opened the planned size the other way, read again — only then «reversed»", async () => {
  const plan = domReverse({ position: LONG, book: BOOK, szDecimals: 4 });
  const v = venue({ sizes: [null, -0.5] });
  assert.deepEqual(await domRunReverse(v.io, plan, 0.5), { end: "reversed", done: true, size: -0.5, verdict: "done" });
  assert.deepEqual(v.calls, ["stop", "close", "read", "open sell 0.5", "read"]);
});

test("Reverse whose close filled in part: the other way is never opened — the opening is never larger than reviewed", async () => {
  const plan = domReverse({ position: LONG, book: BOOK, szDecimals: 4 });
  const v = venue({ close: { ok: true, state: "confirmed", legs: [{ kind: "filled", size: 0.3 }] }, sizes: [0.2] });
  assert.equal((await domRunReverse(v.io, plan, 0.5)).end, "partClosed");
  assert.ok(!v.calls.some((c) => c.startsWith("open")));
});

test("Reverse whose opening filled in part, was refused, or got no answer: said as it is", async () => {
  const plan = domReverse({ position: LONG, book: BOOK, szDecimals: 4 });
  assert.equal((await domRunReverse(venue({ open: { ok: true, state: "confirmed", legs: [{ kind: "filled", size: 0.2 }] }, sizes: [null, -0.2] }).io, plan, 0.5)).end, "partReversed");
  assert.equal((await domRunReverse(venue({ open: { ok: false, state: "rejected", legs: [{ kind: "error" }] }, sizes: [null] }).io, plan, 0.5)).end, "closedOnly");
  assert.equal((await domRunReverse(venue({ open: { ok: false, state: "sent", legs: [] }, sizes: [null, null] }).io, plan, 0.5)).end, "unknown");
  assert.equal((await domRunReverse(venue({ open: { ok: false, state: "sent", legs: [] }, sizes: [null, -0.5] }).io, plan, 0.5)).end, "reversed", "found by reading the account");
});

/* ------------------------------------------------------------ the foot on one count -- */

test("the foot's dollars and percent never disagree: a long a tick up but under its fees reads negative in both", () => {
  const at = domFigures({ size: 0.1138, entry: 1755.6, liquidation: null }, 1755.7, 0.00045, 0.1);
  assert.ok(at.pnl < 0);
  assert.ok(at.pct < 0);
  assert.equal(at.points, 1, "the distance from the entry, said as one");
});
