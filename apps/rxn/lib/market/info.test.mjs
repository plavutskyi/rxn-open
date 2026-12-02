import { test } from "node:test";
import { CANDLES_SHELF_MS, shelfLife } from "./info.ts";
import assert from "node:assert/strict";

import { answeredAt, BUDGET, cacheShelf, CANDLES_UP_TO, CEILING, createInfoGate, EDGE_MS, FRESH_MS, FRESH_WAIT_MS, hlFetch, isInfoUrl, JOIN_MS, JOIN_USER_MS, keyOf, PAUSES_MS, RESERVE, ROWS_MOST_WEIGHT, SHELF, SHELF_MS, TURN_MS } from "./info.ts";

/**
 * The page's one reader of Hyperliquid's `/info` (`info.ts`): a read in flight is shared and its answer kept a moment;
 * the tabs of one browser share answers, weight and pauses over a channel; a 429 is a pause of 1, 2, 4… s for every tab,
 * with a list's last answer shown meanwhile — never an error the person sees. What a trade stands on — an account, a book,
 * a price — is never a last answer: it waits for the venue, or fails. And a read asked fresh — what the trading code
 * reads — is never an answer kept at all: the venue's word now, whatever changed there with no action of this page.
 *
 * At the ceiling the tabs take turns: a place that comes free in the minute is one tab's, and the others see it taken
 * before they go to the network. And between the ceiling and the venue's limit a reserve is kept for the light reads the
 * trading code asks fresh — an account, a book, an order's status: what a way out of a position reads first.
 */

const URL_ = "https://api.hyperliquid.xyz/info";
const body = (value) => JSON.stringify(value);
const META = { type: "metaAndAssetCtxs" };
const DEX = { type: "metaAndAssetCtxs", dex: "xyz" };
const ACCOUNT = { type: "clearinghouseState", user: "0x00000000000000000000000000000000000000aa" };

/** A clock that only moves when told to, or when the reader sleeps; every sleep is written down. */
function clock(start = 1_000_000) {
  let t = start;
  const slept = [];
  return {
    now: () => t,
    move: (ms) => (t += ms),
    slept,
    sleep: async (ms) => {
      slept.push(ms);
      t += ms;
    },
  };
}

/** The venue: answers each read with its body and a counter, or with what `plan` says for the n-th read. */
function venue(plan = () => 200) {
  const asked = [];
  const fetch = async (url, init) => {
    const n = asked.length;
    asked.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    const status = plan(n, init?.body ? JSON.parse(init.body) : null);
    if (status === 429) return new Response("null", { status: 429 });
    if (status === "null") return new Response("null", { status: 200 });
    return new Response(JSON.stringify({ n, body: init?.body ? JSON.parse(init.body) : null }), { status, headers: { "content-type": "application/json" } });
  };
  return { asked, fetch };
}

/** Tabs of one browser: a channel each, every note to all the others, as `BroadcastChannel` does. */
function browser() {
  const members = new Set();
  return () => {
    const member = {
      onmessage: null,
      postMessage(message) {
        const copy = structuredClone(message);
        for (const other of members) if (other !== member) queueMicrotask(() => other.onmessage?.({ data: copy }));
      },
      close: () => members.delete(member),
    };
    members.add(member);
    return member;
  };
}

const settle = () => new Promise((r) => setTimeout(r, 5));

test("a read in flight is shared by everyone who asks meanwhile", async () => {
  const hl = venue();
  const gate = createInfoGate({ fetch: hl.fetch, now: clock().now });
  const answers = await Promise.all(Array.from({ length: 6 }, () => gate.ask(URL_, body(META))));
  assert.equal(hl.asked.length, 1);
  assert.ok(answers.every((a) => a.text === answers[0].text && a.status === 200));
});

test("an answer is kept while fresh, by its read: a list's day 20 s, a book a second", async () => {
  const t = clock();
  const hl = venue();
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now });
  await gate.ask(URL_, body(META));
  t.move(FRESH_MS.metaAndAssetCtxs - 1);
  await gate.ask(URL_, body(META));
  assert.equal(hl.asked.length, 1);
  t.move(2);
  await gate.ask(URL_, body(META));
  assert.equal(hl.asked.length, 2);

  await gate.ask(URL_, body({ type: "l2Book", coin: "BTC" }));
  t.move(FRESH_MS.l2Book + 1);
  await gate.ask(URL_, body({ type: "l2Book", coin: "BTC" }));
  assert.equal(hl.asked.filter((a) => a.body.type === "l2Book").length, 2);
});

test("the same read with its fields in another order is the same read", async () => {
  assert.equal(keyOf(URL_, { type: "l2Book", coin: "BTC", nSigFigs: 5 }), keyOf(URL_, { nSigFigs: 5, coin: "BTC", type: "l2Book", mantissa: undefined }));
  const hl = venue();
  const gate = createInfoGate({ fetch: hl.fetch, now: clock().now });
  await gate.ask(URL_, JSON.stringify({ type: "metaAndAssetCtxs", dex: "xyz" }));
  await gate.ask(URL_, JSON.stringify({ dex: "xyz", type: "metaAndAssetCtxs" }));
  assert.equal(hl.asked.length, 1);
});

test("a history «up to now» over the same bars is the same read: a tab opened seconds later takes it", async () => {
  const t = Date.UTC(2026, 10, 9, 14, 20, 0);
  const candles = (now) => ({ type: "candleSnapshot", req: { coin: "BTC", interval: "5m", startTime: now - 86_400_000, endTime: now } });
  assert.equal(keyOf(URL_, candles(t + 1_000)), keyOf(URL_, candles(t + 4_000)));
  /* Past a bar's close the window takes in a new bar: another read. */
  assert.notEqual(keyOf(URL_, candles(t + 1_000)), keyOf(URL_, candles(t + 300_000)));
  const funding = (now) => ({ type: "fundingHistory", coin: "BTC", startTime: now - 20 * 86_400_000, endTime: now });
  assert.equal(keyOf(URL_, funding(t + 1_000)), keyOf(URL_, funding(t + 9_000)));
  assert.notEqual(keyOf(URL_, funding(t)), keyOf(URL_, funding(t + 3_600_000)));
  /* Another coin or interval is another read. */
  assert.notEqual(keyOf(URL_, candles(t)), keyOf(URL_, { ...candles(t), req: { ...candles(t).req, interval: "1h" } }));
  const hl = venue();
  const gate = createInfoGate({ fetch: hl.fetch, now: clock().now });
  await gate.ask(URL_, body(candles(t + 1_000)));
  await gate.ask(URL_, body(candles(t + 4_000)));
  assert.equal(hl.asked.length, 1);
});

test("429: every read pauses 1 s, then 2, then 4 — and asks again; nobody gets an error", async () => {
  const t = clock();
  const hl = venue((n) => (n < 3 ? 429 : 200));
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  const answer = await gate.ask(URL_, body(META));
  assert.equal(answer.status, 200);
  assert.deepEqual(t.slept, [1_000, 2_000, 4_000]);
  assert.deepEqual(PAUSES_MS.slice(0, 3), [1_000, 2_000, 4_000]);
  assert.equal(hl.asked.length, 4);
  /* A read that got through starts the pauses over. */
  const again = venue((n) => (n === 0 ? 429 : 200));
  const t2 = clock();
  const gate2 = createInfoGate({ fetch: again.fetch, now: t2.now, sleep: t2.sleep });
  await gate2.ask(URL_, body(META));
  assert.deepEqual(t2.slept, [1_000]);
});

test("429 with an answer from before: the page shows the last data at once, and asks nothing during the pause", async () => {
  const t = clock();
  let busy = false;
  const hl = venue(() => (busy ? 429 : 200));
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  const first = await gate.ask(URL_, body(META));
  t.move(FRESH_MS.metaAndAssetCtxs + 1);
  busy = true;
  const second = await gate.ask(URL_, body(META));
  assert.equal(second.status, 200);
  assert.equal(second.text, first.text);
  assert.equal(hl.asked.length, 2);
  assert.ok(gate.pausedFor() > 0);
  /* During the pause another read of it asks nothing: the last answer again. */
  assert.equal((await gate.ask(URL_, body(META))).text, first.text);
  assert.equal(hl.asked.length, 2);
  assert.deepEqual(t.slept, []);
});

/** An account as Hyperliquid answers it: a long of `size` BTC, or nothing held. */
const accountOf = (size) => JSON.stringify({ assetPositions: size ? [{ position: { coin: "BTC", szi: String(size) } }] : [], withdrawable: size ? "10" : "110" });
const held = (answer) => JSON.parse(answer.text).assetPositions.length;

test("an account is never its last answer: a stop filled, 8 minutes later the venue says 429 — the read waits, and sees no position", async () => {
  const t = clock();
  let size = 1;
  let refuse = 0;
  const asked = [];
  const fetch = async (url, init) => {
    asked.push(JSON.parse(init.body).type);
    if (refuse > 0) return (refuse--, new Response("null", { status: 429 }));
    return new Response(accountOf(size), { status: 200 });
  };
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep });
  assert.equal(held(await gate.ask(URL_, body(ACCOUNT))), 1, "long 1 BTC");
  /* The stop-loss fills on Hyperliquid; eight minutes on, the venue is busy. */
  size = 0;
  t.move(8 * 60_000);
  refuse = 2;
  const after = await gate.ask(URL_, body(ACCOUNT));
  assert.equal(after.status, 200);
  assert.equal(held(after), 0, "never the old «long 1 BTC»");
  assert.deepEqual(t.slept, [1_000, 2_000], "it waited the pauses out and asked again");
  /* A venue that keeps refusing: the 429 is the caller's after the last pause — as before this reader, the order does not go. */
  t.move(2_000);
  refuse = Infinity;
  const refused = await gate.ask(URL_, body(ACCOUNT));
  assert.equal(refused.status, 429);
  /* The same for an account's other reads: its open orders (weight 20) and its spot. */
  for (const type of ["frontendOpenOrders", "spotClearinghouseState"]) {
    refuse = 0;
    await gate.ask(URL_, body({ type, user: ACCOUNT.user }));
    t.move(5 * 60_000);
    refuse = Infinity;
    assert.equal((await gate.ask(URL_, body({ type, user: ACCOUNT.user }))).status, 429, type);
  }
});

test("a book is never its last answer: past the budget it reads the venue, up to the ceiling; in a pause it waits", async () => {
  const t = clock();
  let price = 100;
  let refuse = 0;
  const books = [];
  const fetch = async (url, init) => {
    const read = JSON.parse(init.body);
    if (refuse > 0) return (refuse--, new Response("null", { status: 429 }));
    if (read.type === "l2Book") books.push(price);
    return new Response(read.type === "l2Book" ? JSON.stringify({ coin: "BTC", levels: [[{ px: String(price) }], [{ px: String(price + 1) }]] }) : "[]", { status: 200 });
  };
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep });
  const book = body({ type: "l2Book", coin: "BTC" });
  const px = (answer) => Number(JSON.parse(answer.text).levels[0][0].px);
  let dex = 0;
  while (gate.spent() + 20 <= BUDGET) await gate.ask(URL_, body({ type: "metaAndAssetCtxs", dex: `d${dex++}` }));
  assert.equal(px(await gate.ask(URL_, book)), 100);
  /* 50 s on the budget is still spent, and the price is 130. */
  t.move(50_000);
  price = 130;
  assert.ok(gate.spent() >= BUDGET);
  assert.equal(px(await gate.ask(URL_, book)), 130, "never 100");
  assert.deepEqual(t.slept, [], "within the ceiling: at once");
  /* The venue refuses: the book waits out the pause and reads the price now — never the 130 of before. */
  t.move(FRESH_MS.l2Book + 1);
  price = 150;
  refuse = 1;
  assert.equal(px(await gate.ask(URL_, book)), 150);
  assert.deepEqual(t.slept, [1_000]);
  assert.deepEqual(books, [100, 130, 150]);
});

test("a read asked fresh — what the trading code reads — never takes an answer kept: not one still fresh for the page, not a list's last one", async () => {
  const t = clock();
  let refuse = 0;
  let n = 0;
  const fetch = async () => {
    if (refuse > 0) return (refuse--, new Response("null", { status: 429 }));
    return new Response(JSON.stringify({ n: n++ }), { status: 200 });
  };
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep, hidden: () => true });
  const said = async (need) => JSON.parse((await gate.ask(URL_, body(META), undefined, need)).text).n;
  assert.equal(await said("any"), 0);
  /* Within the list's own 20 s the page takes what it has; a fresh read asks the venue all the same. */
  t.move(FRESH_MS.metaAndAssetCtxs - 1);
  assert.equal(await said("any"), 0, "the page's list is kept");
  assert.equal(await said("fresh"), 1, "a fresh read is the venue's word now");
  /* What the fresh read brought is the page's too — out of sight six times longer; never the next fresh read's. */
  t.move(FRESH_MS.metaAndAssetCtxs + 1);
  assert.equal(await said("any"), 1, "the page's list lasts");
  assert.equal(await said("fresh"), 2);
  /* The venue refuses: the page shows the last answer at once; a fresh read waits out the short pause and reads again. */
  t.move(FRESH_MS.metaAndAssetCtxs * 6 + 1);
  refuse = 1;
  assert.equal(await said("any"), 2, "the page's last answer");
  assert.ok(gate.pausedFor() > 0);
  assert.equal(await said("fresh"), 3);
  assert.deepEqual(t.slept, [1_000]);
  /* Asked fresh through `fetch`, as `lib/trading/venue.ts` does. */
  t.move(FRESH_MS.metaAndAssetCtxs * 6 + 1);
  refuse = 1;
  const res = await gate.fetch(URL_, { method: "POST", body: body(META) }, "fresh");
  assert.equal((await res.json()).n, 4);
});

test("a stop filled on Hyperliquid — no action of this page — and a fresh read a second later sees it: an account is never an answer kept", async () => {
  const t = clock();
  let size = 1;
  let asked = 0;
  const fetch = async () => (asked++, new Response(accountOf(size), { status: 200 }));
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep });
  const read = (need) => gate.ask(URL_, body(ACCOUNT), undefined, need);
  /* The page's tick reads the account as the trading code does: long 1 BTC. */
  assert.equal(held(await read("fresh")), 1);
  /* The stop-loss fills on the venue: nothing this page sent, so its count of actions has not moved. A second on, «Flip». */
  size = 0;
  t.move(1_000);
  assert.equal(held(await read("fresh")), 0, "never the «long 1 BTC» of a second ago");
  assert.equal(asked, 2, "read from the venue");
  /* Nor at once after a read: a liquidation, another tab's order, a TWAP's slice need no second to happen. */
  size = 1;
  assert.equal(held(await read("fresh")), 1);
  assert.equal(asked, 3);
  /* What the page shows of the account (`hlFetch`) it may keep its 1.5 s, as before. */
  size = 0;
  t.move(1_000);
  assert.equal(held(await read("any")), 1);
  assert.equal(asked, 3);
});

test("the markets a close and «Panic» price at are read from the venue: 19 s after the page's list a fresh read sees the price now; so does a book", async () => {
  const t = clock();
  let price = 100;
  const asked = [];
  const fetch = async (url, init) => {
    const read = JSON.parse(init.body);
    asked.push(read.type);
    return new Response(JSON.stringify(read.type === "l2Book" ? { levels: [[{ px: String(price) }], []] } : [{ universe: [{ name: "xyz:TSLA" }] }, [{ midPx: String(price) }]]), { status: 200 });
  };
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep });
  const mid = (answer) => Number(JSON.parse(answer.text)[1][0].midPx);
  /* The market feed (`hlFetch`) reads the dex's list: 100. */
  assert.equal(mid(await gate.ask(URL_, body(DEX))), 100);
  /* The price falls to 85; 19 s on — inside the list's 20 s — «Panic» reads the dex's markets. */
  price = 85;
  t.move(19_000);
  assert.equal(mid(await gate.ask(URL_, body(DEX), undefined, "fresh")), 85, "never the 100 the page still shows");
  assert.deepEqual(asked, ["metaAndAssetCtxs", "metaAndAssetCtxs"]);
  /* A book the ticket weighs an order against: half a second old is old. */
  const book = body({ type: "l2Book", coin: "BTC" });
  const top = (answer) => Number(JSON.parse(answer.text).levels[0][0].px);
  assert.equal(top(await gate.ask(URL_, book, undefined, "fresh")), 85);
  price = 80;
  t.move(500);
  assert.equal(top(await gate.ask(URL_, book, undefined, "fresh")), 80);
  assert.equal(asked.filter((type) => type === "l2Book").length, 2);
});

test("a fresh read joins the same read on its way only when that one left a moment ago: a read that hangs holds nobody after it", async () => {
  const t = clock();
  const hl = venue();
  const held = [];
  const gate = createInfoGate({ fetch: (url, init) => new Promise((r) => held.push(() => r(hl.fetch(url, init)))), now: t.now });
  /* The reads of one moment — every dex of a «Panic», a Guard pass and a tick — are one read. */
  const reads = [gate.ask(URL_, body(ACCOUNT), undefined, "fresh"), gate.ask(URL_, body(ACCOUNT), undefined, "fresh"), gate.ask(URL_, body(ACCOUNT))];
  await settle();
  assert.equal(held.length, 1);
  t.move(JOIN_USER_MS - 1);
  reads.push(gate.ask(URL_, body(ACCOUNT), undefined, "fresh"));
  await settle();
  assert.equal(held.length, 1, "left a moment ago: joined");
  /* Half a second on it is still out: an account read asked fresh goes on its own, and the next joins that one. */
  t.move(1);
  reads.push(gate.ask(URL_, body(ACCOUNT), undefined, "fresh"), gate.ask(URL_, body(ACCOUNT), undefined, "fresh"));
  await settle();
  assert.equal(held.length, 2);
  /* The markets and a book: two seconds — the age past which the engine itself refuses a price. */
  reads.push(gate.ask(URL_, body(META)));
  await settle();
  t.move(JOIN_MS - 1);
  reads.push(gate.ask(URL_, body(META), undefined, "fresh"));
  await settle();
  assert.equal(held.length, 3);
  t.move(1);
  reads.push(gate.ask(URL_, body(META), undefined, "fresh"));
  await settle();
  assert.equal(held.length, 4);
  /* The page's own read (`hlFetch`) joins whatever is out, as before. */
  t.move(10_000);
  reads.push(gate.ask(URL_, body(META)));
  await settle();
  assert.equal(held.length, 4);
  for (const release of held) release();
  assert.ok((await Promise.all(reads)).every((a) => a.status === 200));
});

test("a pause longer than a fresh read will wait: the venue is asked once, now — its answer is the read's, its 429 the caller's, the pause as it was", async () => {
  const t = clock();
  let refuse = false;
  let refuseOnce = false;
  const asked = [];
  const fetch = async (url, init) => {
    asked.push(JSON.parse(init.body).type);
    if (refuseOnce) return ((refuseOnce = false), new Response("null", { status: 429 }));
    return refuse ? new Response("null", { status: 429 }) : new Response(accountOf(1), { status: 200 });
  };
  /* A pause of 30 s another page of this tab was in — kept across the reload; another tab's comes the same way. */
  const memo = { load: () => ({ log: [], until: t.now() + 30_000, step: 6 }), save() {} };
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo });
  assert.equal(gate.pausedFor(), 30_000);
  const answer = await gate.ask(URL_, body(ACCOUNT), undefined, "fresh");
  assert.deepEqual([answer.status, held(answer)], [200, 1]);
  assert.deepEqual([asked, t.slept], [["clearinghouseState"], []], "asked once, at once: never 30 s of waiting past its caller's 10");
  assert.equal(gate.pausedFor(), 30_000, "the pause stands for the page's lists");
  /* The markets and a book the same. */
  assert.equal((await gate.ask(URL_, body(META), undefined, "fresh")).status, 200);
  assert.equal((await gate.ask(URL_, body({ type: "l2Book", coin: "BTC" }), undefined, "fresh")).status, 200);
  assert.deepEqual(t.slept, []);
  /* The venue still refuses: the 429 is the caller's at once — the order does not go, as before this reader — and the pause is neither longer nor counted again. */
  refuse = true;
  t.move(20_000);
  const refused = await gate.ask(URL_, body(ACCOUNT), undefined, "fresh");
  assert.equal(refused.status, 429);
  assert.deepEqual([asked.length, t.slept, gate.pausedFor()], [4, [], 10_000]);
  /* A pause short enough is waited out, and the read asks after it. */
  refuse = false;
  t.move(10_000 - FRESH_WAIT_MS);
  assert.equal((await gate.ask(URL_, body(ACCOUNT), undefined, "fresh")).status, 200);
  assert.deepEqual(t.slept, [FRESH_WAIT_MS]);
  /* The page's own read (`hlFetch`) waits a pause out whole, as before. */
  const page = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo });
  const before = asked.length;
  await page.ask(URL_, body(ACCOUNT));
  assert.deepEqual([asked.length - before, t.slept.at(-1)], [1, 30_000]);
  /* A probe that got through inside a pause is no sign the venue is done refusing the lists: their next 429 is no first one. */
  const late = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo });
  assert.equal((await late.ask(URL_, body(ACCOUNT), undefined, "fresh")).status, 200);
  t.move(30_000);
  refuseOnce = true;
  assert.equal((await late.ask(URL_, body(META))).status, 200);
  assert.equal(t.slept.at(-1), 30_000, "the pauses go on from where they were — not from 1 s again");
});

test("no probe goes past the ceiling: a fresh read waits for room under it, pause or no pause — what the tabs spent this minute is no guess", async () => {
  const t = clock();
  const asked = [];
  const fetch = async (url, init) => (asked.push(JSON.parse(init.body).type), new Response("{}", { status: 200 }));
  const memo = { load: () => ({ log: [], until: 0, step: 0 }), save() {} };
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep, budget: 40, ceiling: 40, memo });
  await gate.ask(URL_, body(META));
  await gate.ask(URL_, body(DEX));
  assert.equal(gate.spent(), 40);
  const book = body({ type: "l2Book", coin: "BTC" });
  /* Room comes in a minute: the read waits for it — its caller's signal may end the wait — and asks only then. */
  const stop = new AbortController();
  const waiting = createInfoGate({ fetch, now: t.now, sleep: () => new Promise(() => {}), budget: 40, ceiling: 40, memo: { load: () => ({ log: [[t.now(), 40]], until: 0, step: 0 }), save() {} } });
  const held = waiting.ask(URL_, book, stop.signal, "fresh");
  await settle();
  assert.equal(asked.length, 2, "nothing asked past the ceiling");
  stop.abort();
  await assert.rejects(held, (e) => e.name === "AbortError");
  assert.equal((await gate.ask(URL_, book, undefined, "fresh")).status, 200);
  assert.equal(t.slept.length, 1);
  assert.ok(t.slept[0] > FRESH_WAIT_MS, "waited for room, however long");
  /* A long pause and no room: no probe either. */
  const both = createInfoGate({ fetch, now: t.now, sleep: t.sleep, budget: 40, ceiling: 40, memo: { load: () => ({ log: [[t.now(), 40]], until: t.now() + 30_000, step: 6 }), save() {} } });
  const before = [asked.length, t.slept.length];
  assert.equal((await both.ask(URL_, book, undefined, "fresh")).status, 200);
  assert.deepEqual([asked.length - before[0], t.slept.length - before[1]], [1, 1]);
  assert.ok(t.slept.at(-1) >= 30_000);
});

test("a fresh read refused again and again waits only while the pauses fit its patience: then the 429 is its caller's", async () => {
  const t = clock();
  const hl = venue(() => 429);
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  const answer = await gate.ask(URL_, body(ACCOUNT), undefined, "fresh");
  assert.equal(answer.status, 429);
  /* 1 s and 2 s waited; the 4 s that follow would pass the 5 s it waits in all. */
  assert.deepEqual(t.slept, [1_000, 2_000]);
  assert.equal(hl.asked.length, 3);
});

test("a fresh read waits for no other tab and stands in no queue: a book before an order is read at once", async () => {
  const tab = browser();
  const hl = venue();
  let release;
  const b = createInfoGate({ fetch: (url, init) => new Promise((r) => (release = () => r(hl.fetch(url, init)))), channel: tab(), id: "b" });
  const book = body({ type: "l2Book", coin: "BTC" });
  /* Another tab is slow reading the book; this tab is just opened and has not yet heard who else is there. */
  const slow = b.ask(URL_, book);
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(typeof release, "function", "the other tab's read is out");
  const hlA = venue();
  const a = createInfoGate({ fetch: hlA.fetch, channel: tab(), id: "a" });
  const read = a.ask(URL_, book, undefined, "fresh");
  await settle();
  assert.equal(hlA.asked.length, 1, "read at once — no 80 ms of hello, no 150 ms of asking, no 4 s of «busy»");
  assert.equal((await read).status, 200);
  release();
  await slow;
  /* Nor does a tab alone wait its first 80 ms to hear that nobody else is there. */
  const hlC = venue();
  const lone = createInfoGate({ fetch: hlC.fetch, channel: browser()(), id: "c" });
  const first = lone.ask(URL_, body(META), undefined, "fresh");
  await settle();
  assert.equal(hlC.asked.length, 1);
  await first;

  /* After a 429 the page's reads go one at a time; a fresh read does not stand behind a slow one of them. */
  const t = clock();
  const held = [];
  let n = 0;
  const order = [];
  const fetch = (url, init) => {
    order.push(JSON.parse(init.body).type);
    if (n++ === 0) return Promise.resolve(new Response("null", { status: 429 }));
    if (JSON.parse(init.body).type === "l2Book") return Promise.resolve(new Response("{}", { status: 200 }));
    return new Promise((r) => held.push(() => r(new Response("[]", { status: 200 }))));
  };
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep });
  const list = gate.ask(URL_, body(META));
  await settle();
  assert.deepEqual([n, held.length], [2, 1], "refused, paused, and the one probe after the pause is out — and slow");
  const other = gate.ask(URL_, body(DEX));
  await settle();
  assert.equal(n, 2, "the page's other list waits for the probe");
  assert.equal((await gate.ask(URL_, book, undefined, "fresh")).status, 200);
  assert.equal(order[2], "l2Book", "the book did not wait for the probe, still out");
  /* A read got through: the list that waited follows it. */
  await settle();
  assert.equal(held.length, 2);
  for (const release of held) release();
  assert.deepEqual((await Promise.all([list, other])).map((a) => a.status), [200, 200]);
});

test("an answer says when the venue gave it: a list's last answer through a pause is as old as it is", async () => {
  const t = clock();
  let busy = false;
  const hl = venue(() => (busy ? 429 : 200));
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  const read = () => gate.fetch(URL_, { method: "POST", body: body(META) });
  const first = t.now();
  assert.equal(answeredAt(await read(), t.now()), first);
  t.move(FRESH_MS.metaAndAssetCtxs + 5_000);
  busy = true;
  assert.equal(answeredAt(await read(), t.now()), first, "the last answer, 25 s old");
  /* Straight from the network — a server, a test — an answer is of now. */
  assert.equal(answeredAt(new Response("[]"), 42), 42);
});

test("many reads refused at once are one pause, not six", async () => {
  const t = clock();
  const hl = venue((n) => (n < 6 ? 429 : 200));
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  const reads = ["", "xyz", "para", "io", "mkts", "flx"].map((dex) => gate.ask(URL_, body(dex ? { type: "metaAndAssetCtxs", dex } : META)));
  const answers = await Promise.all(reads);
  assert.ok(answers.every((a) => a.status === 200));
  assert.equal(Math.max(...t.slept), 1_000);
});

test("after a pause one read goes first: the reads that waited go when it got through, not all at once into another 429", async () => {
  const t = clock();
  let refusals = 0;
  const hl = venue(() => (refusals < 7 ? (refusals++, 429) : 200));
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  const dexes = ["", "xyz", "para", "io", "mkts", "flx"];
  const answers = await Promise.all(dexes.map((dex) => gate.ask(URL_, body(dex ? { type: "metaAndAssetCtxs", dex } : META))));
  assert.ok(answers.every((a) => a.status === 200));
  /* Six refused at once, then one probe refused after the first pause; after the second, the probe got through and the rest followed. */
  assert.equal(refusals, 7);
  assert.equal(hl.asked.length, 7 + dexes.length);
  assert.deepEqual([...new Set(t.slept)], [1_000, 2_000]);
});

test("a venue that keeps saying 429 is handed over after the last pause, never retried for ever", async () => {
  const t = clock();
  const hl = venue(() => 429);
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  const answer = await gate.ask(URL_, body(META));
  assert.equal(answer.status, 429);
  assert.deepEqual(t.slept, PAUSES_MS);
});

test("a stopped read stops waiting: the caller's signal ends the pause for it alone", async () => {
  const hl = venue((n) => (n === 0 ? 429 : 200));
  const gate = createInfoGate({ fetch: hl.fetch, sleep: () => new Promise((r) => setTimeout(r, 2_000)) });
  const stop = new AbortController();
  const read = gate.ask(URL_, body(META), stop.signal);
  setTimeout(() => stop.abort(), 20);
  await assert.rejects(read, (e) => e.name === "AbortError");
});

test("an account's read is never shared across an action, and never with the other tabs", async () => {
  const t = clock();
  const hl = venue();
  let actions = 0;
  const tab = browser();
  const a = createInfoGate({ fetch: hl.fetch, now: t.now, channel: tab(), actions: () => actions, id: "a" });
  const bHl = venue();
  const b = createInfoGate({ fetch: bHl.fetch, now: t.now, channel: tab(), id: "b" });
  await settle();
  await a.ask(URL_, body(ACCOUNT));
  await a.ask(URL_, body(ACCOUNT));
  assert.equal(hl.asked.length, 1, "kept a moment within the tab");
  actions = 1;
  await a.ask(URL_, body(ACCOUNT));
  assert.equal(hl.asked.length, 2, "an order went out: read again");
  /* A read in flight when the order left is not joined by a read after it. */
  const held = [];
  const slow = createInfoGate({
    fetch: (url, init) => new Promise((r) => held.push(() => r(hl.fetch(url, init)))),
    now: t.now,
    actions: () => actions,
  });
  const before = slow.ask(URL_, body(ACCOUNT));
  actions = 2;
  const after = slow.ask(URL_, body(ACCOUNT));
  await settle();
  assert.equal(held.length, 2);
  for (const release of held) release();
  await Promise.all([before, after]);
  assert.equal(hl.asked.length, 4);
  /* The other tab heard nothing of the account. */
  await b.ask(URL_, body(ACCOUNT));
  assert.equal(bHl.asked.length, 1);
});

test("a `null` answer tells the tabs that wait for it at once: they read it themselves, not 4 s later", async () => {
  const tab = browser();
  let release;
  const a = createInfoGate({ fetch: (url, init) => new Promise((r) => (release = () => r(new Response("null", { status: 200 })))), channel: tab(), id: "a" });
  const hlB = venue();
  const b = createInfoGate({ fetch: hlB.fetch, channel: tab(), id: "b" });
  await settle();
  const first = a.ask(URL_, body(DEX));
  while (!release) await settle();
  const second = b.ask(URL_, body(DEX));
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(hlB.asked.length, 0, "b waits for a's read");
  const from = Date.now();
  release();
  assert.equal((await first).text, "null");
  assert.notEqual((await second).text, "null");
  assert.equal(hlB.asked.length, 1);
  assert.ok(Date.now() - from < 1_000, `b read it at once (${Date.now() - from} ms)`);
});

test("a tab gone without its goodbye holds nobody's read: it is pinged once, and forgotten", async () => {
  const t = clock();
  const tab = browser();
  const notes = [];
  const ear = tab();
  ear.onmessage = (event) => notes.push(event.data);
  const hlA = venue();
  const a = createInfoGate({ fetch: hlA.fetch, now: t.now, channel: tab(), id: "a" });
  const gone = tab();
  const b = createInfoGate({ fetch: venue().fetch, now: t.now, channel: gone, id: "b" });
  await settle();
  assert.ok(b);
  /* b's page crashed: no `pagehide`, no goodbye. Half a minute later a reads. */
  gone.close();
  t.move(30_001);
  await a.ask(URL_, body(META));
  assert.equal(notes.filter((n) => n.k === "ping").length, 1);
  assert.equal(notes.filter((n) => n.k === "ask").length, 0, "nobody answered the ping: nobody is asked");
  /* The next read asks nobody, and waits for nobody. */
  await a.ask(URL_, body(DEX));
  assert.equal(notes.filter((n) => n.k === "ping" || n.k === "ask").length, 1);
  assert.equal(hlA.asked.length, 2);
});

test("a tab quiet a while but open still answers: the ping finds it, and it gives its answer", async () => {
  const t = clock();
  const tab = browser();
  const hlA = venue();
  const hlB = venue();
  const a = createInfoGate({ fetch: hlA.fetch, now: t.now, channel: tab(), id: "a" });
  const b = createInfoGate({ fetch: hlB.fetch, now: t.now, channel: tab(), id: "b" });
  await settle();
  const fromA = await a.ask(URL_, body({ type: "perpDexs" }));
  t.move(60_000);
  assert.equal((await b.ask(URL_, body({ type: "perpDexs" }))).text, fromA.text);
  assert.equal(hlB.asked.length, 0);
});

test("a `null` answer is not kept: the next read asks again", async () => {
  const hl = venue((n) => (n === 0 ? "null" : 200));
  const gate = createInfoGate({ fetch: hl.fetch, now: clock().now });
  assert.equal((await gate.ask(URL_, body(ACCOUNT))).text, "null");
  assert.notEqual((await gate.ask(URL_, body(ACCOUNT))).text, "null");
  assert.equal(hl.asked.length, 2);
});

test("tabs share one stream: what one read, another takes — the second tab and a tab opened later ask nothing", async () => {
  const t = clock();
  const tab = browser();
  const hlA = venue();
  const hlB = venue();
  const hlC = venue();
  const a = createInfoGate({ fetch: hlA.fetch, now: t.now, channel: tab(), id: "a" });
  const b = createInfoGate({ fetch: hlB.fetch, now: t.now, channel: tab(), id: "b" });
  await settle();
  const fromA = await a.ask(URL_, body(META));
  await settle();
  assert.equal((await b.ask(URL_, body(META))).text, fromA.text);
  assert.equal(hlB.asked.length, 0);
  /* A tab opened afterwards asks the others first. */
  t.move(3_000);
  const c = createInfoGate({ fetch: hlC.fetch, now: t.now, channel: tab(), id: "c" });
  await settle();
  assert.equal((await c.ask(URL_, body(META))).text, fromA.text);
  assert.equal(hlC.asked.length, 0);
  assert.equal(hlA.asked.length, 1);
});

test("two tabs reading at the same moment: one asks the venue, the other waits for its answer", async () => {
  const t = clock();
  const tab = browser();
  let release;
  const hlA = venue();
  const a = createInfoGate({ fetch: (url, init) => new Promise((r) => (release = () => r(hlA.fetch(url, init)))), now: t.now, channel: tab(), id: "a" });
  const hlB = venue();
  const b = createInfoGate({ fetch: hlB.fetch, now: t.now, channel: tab(), id: "b" });
  await settle();
  const first = a.ask(URL_, body(DEX));
  while (!release) await settle();
  const second = b.ask(URL_, body(DEX));
  await new Promise((r) => setTimeout(r, 300));
  release();
  const [x, y] = await Promise.all([first, second]);
  assert.equal(x.text, y.text);
  assert.equal(hlA.asked.length + hlB.asked.length, 1);
});

test("one tab's 429 pauses every tab; the weight each spends counts for all", async () => {
  const t = clock();
  const tab = browser();
  let resume = null;
  const a = createInfoGate({
    fetch: venue((n) => (n === 0 ? 429 : 200)).fetch,
    now: t.now,
    sleep: (ms) => new Promise((r) => (resume = () => (t.move(ms), r()))),
    channel: tab(),
    id: "a",
  });
  const hlB = venue();
  const b = createInfoGate({ fetch: hlB.fetch, now: t.now, sleep: t.sleep, channel: tab(), id: "b" });
  await settle();
  await b.ask(URL_, body(META));
  await settle();
  assert.equal(a.spent(), 20, "b's read counts in a's minute");
  t.move(FRESH_MS.metaAndAssetCtxs + 1);
  /* a is refused and pauses; b hears it — and, having an answer from before, shows it and asks nothing. */
  const refused = a.ask(URL_, body({ type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: 0, endTime: 3_600_000 } }));
  while (!resume) await settle();
  await settle();
  assert.ok(b.pausedFor() > 0);
  await b.ask(URL_, body(META));
  assert.equal(hlB.asked.length, 1);
  resume();
  assert.equal((await refused).status, 200);
});

test("a tab opened later learns the minute's weight and the pause from the others", async () => {
  const t = clock();
  const tab = browser();
  const a = createInfoGate({ fetch: venue().fetch, now: t.now, channel: tab(), id: "a" });
  await a.ask(URL_, body(META));
  await a.ask(URL_, body(DEX));
  const c = createInfoGate({ fetch: venue().fetch, now: t.now, channel: tab(), id: "c" });
  await settle();
  assert.equal(c.spent(), 40);
  assert.equal(a.spent(), 40);
});

test("the budget: past it a list takes its last answer, or waits for room — the venue is never asked past 1 200", async () => {
  const t = clock();
  const hl = venue();
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  assert.ok(BUDGET < 1_200);
  /* Spend the minute's budget on lists. */
  let dex = 0;
  while (gate.spent() + 20 <= BUDGET) await gate.ask(URL_, body({ type: "metaAndAssetCtxs", dex: `d${dex++}` }));
  const asked = hl.asked.length;
  t.move(FRESH_MS.metaAndAssetCtxs + 1);
  /* A list it has: the last answer, nothing asked. */
  await gate.ask(URL_, body({ type: "metaAndAssetCtxs", dex: "d0" }));
  assert.equal(hl.asked.length, asked);
  /* An account's read (weight 2) still goes: what protects a position is never starved by a list. */
  await gate.ask(URL_, body(ACCOUNT));
  assert.equal(hl.asked.length, asked + 1);
  /* A list it never had waits for the oldest reads to leave the minute. */
  await gate.ask(URL_, body({ type: "metaAndAssetCtxs", dex: "new" }));
  assert.equal(t.slept.length, 1);
  assert.ok(t.slept[0] > 0 && t.slept[0] <= 60_000);
  assert.equal(hl.asked.length, asked + 2);
});

test("a chart's candles go a little past the budget, never as far as the ceiling: an account's reads keep their room", async () => {
  const t = clock();
  const hl = venue();
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep });
  let dex = 0;
  while (gate.spent() + 20 <= BUDGET) await gate.ask(URL_, body({ type: "metaAndAssetCtxs", dex: `d${dex++}` }));
  const candles = (coin) => body({ type: "candleSnapshot", req: { coin, interval: "1h", startTime: t.now() - 3_600_000 * 100, endTime: t.now() } });
  await gate.ask(URL_, candles("BTC"));
  assert.equal(t.slept.length, 0, "the chart's page goes at once");
  /* Up to `CANDLES_UP_TO`, and no further: past it a chart waits for room like any list. */
  let n = 0;
  while (gate.spent() + 21 <= CANDLES_UP_TO) await gate.ask(URL_, candles(`C${n++}`));
  assert.equal(t.slept.length, 0);
  await gate.ask(URL_, candles("LAST"));
  assert.equal(t.slept.length, 1);
  assert.ok(CANDLES_UP_TO < CEILING - 100, "room for an account's reads");
  /* An account's read still goes at once. */
  const before = t.slept.length;
  await gate.ask(URL_, body(ACCOUNT));
  assert.equal(t.slept.length, before);
});

test("a tab out of sight keeps its lists six times longer; a book it keeps as any tab does", async () => {
  const t = clock();
  const hl = venue();
  let hidden = false;
  const gate = createInfoGate({ fetch: hl.fetch, now: t.now, hidden: () => hidden });
  await gate.ask(URL_, body(META));
  hidden = true;
  t.move(FRESH_MS.metaAndAssetCtxs * 5);
  await gate.ask(URL_, body(META));
  assert.equal(hl.asked.length, 1);
  hidden = false;
  await gate.ask(URL_, body(META));
  assert.equal(hl.asked.length, 2);
});

test("`fetch` for the reads: a read of /info answers as Hyperliquid would; anything else goes straight to the network", async () => {
  const hl = venue();
  const gate = createInfoGate({ fetch: hl.fetch, now: clock().now });
  const res = await gate.fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: body(META) });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).body.type, "metaAndAssetCtxs");
  /* Each caller gets its own body to read. */
  const [r1, r2] = await Promise.all([gate.fetch(URL_, { method: "POST", body: body(META) }), gate.fetch(URL_, { method: "POST", body: body(META) })]);
  assert.deepEqual(await r1.json(), await r2.json());
  await gate.fetch("https://api.hyperliquid.xyz/exchange", { method: "POST", body: "{}" });
  await gate.fetch("/api/trading");
  assert.equal(hl.asked.length, 3);
  assert.ok(isInfoUrl("https://api.hyperliquid-testnet.xyz/info"));
  assert.ok(!isInfoUrl("https://api.hyperliquid.xyz/exchange"));
});

test("off a page — a server, a test — `hlFetch` is the network's own fetch", async () => {
  const hl = venue();
  const real = globalThis.fetch;
  globalThis.fetch = hl.fetch;
  try {
    await hlFetch(URL_, { method: "POST", body: body(META) });
    await hlFetch(URL_, { method: "POST", body: body(META) });
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(hl.asked.length, 2);
});

/** The browser's shelf and a tab's memo, in memory: what outlives a page. */
function keeper() {
  const shelf = new Map();
  let memory = null;
  return {
    shelf: { get: async (key) => shelf.get(key) ?? null, put: (key, at, text) => shelf.set(key, { at, text }) },
    memo: { load: () => memory, save: (m) => (memory = structuredClone(m)) },
    stored: () => shelf,
  };
}

test("a page loaded again takes the lists the last one read while fresh — and keeps the minute's weight and the pause", async () => {
  const t = clock();
  const kept = keeper();
  const hl = venue((n) => (n === 2 ? 429 : 200));
  const first = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, shelf: kept.shelf, memo: kept.memo });
  await first.ask(URL_, body(META));
  await first.ask(URL_, body({ type: "perpDexs" }));
  /* A book and an account are never put on the shelf. */
  await first.ask(URL_, body({ type: "l2Book", coin: "BTC" })).catch(() => null);
  await first.ask(URL_, body(ACCOUNT));
  assert.deepEqual([...kept.stored().keys()].map((k) => JSON.parse(k.slice(URL_.length + 1)).type).sort(), ["metaAndAssetCtxs", "perpDexs"]);
  const spentBefore = first.spent();
  /* The page is loaded again 5 s later. */
  t.move(5_000);
  const again = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, shelf: kept.shelf, memo: kept.memo });
  assert.equal(again.spent(), spentBefore);
  const asked = hl.asked.length;
  await again.ask(URL_, body(META));
  await again.ask(URL_, body({ type: "perpDexs" }));
  assert.equal(hl.asked.length, asked);
  /* Past its freshness a list is read again. */
  t.move(FRESH_MS.metaAndAssetCtxs);
  await again.ask(URL_, body(META));
  assert.equal(hl.asked.length, asked + 1);
});

test("a pause outlives a reload: the page loaded again during it shows the shelf's last answer and asks nothing", async () => {
  const t = clock();
  const kept = keeper();
  let busy = false;
  const hl = venue(() => (busy ? 429 : 200));
  const first = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, shelf: kept.shelf, memo: kept.memo });
  await first.ask(URL_, body(META));
  t.move(FRESH_MS.metaAndAssetCtxs + 1);
  busy = true;
  await first.ask(URL_, body(META));
  assert.ok(first.pausedFor() > 0);
  const asked = hl.asked.length;
  const again = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, shelf: kept.shelf, memo: kept.memo });
  assert.ok(again.pausedFor() > 0);
  assert.equal((await again.ask(URL_, body(META))).status, 200);
  assert.equal(hl.asked.length, asked);
});

test("candles a page read serve the next page of the moment: back and forth between pages asks the venue once", async () => {
  const t = clock(Date.UTC(2026, 10, 26, 12, 0, 10));
  const kept = keeper();
  const hl = venue();
  /* The chart's page, the trend's hour and the basis's five minutes: what the terminal reads as it opens. */
  const reads = [
    { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: t.now() - 3_600_000 * 1_500, endTime: t.now() } },
    { type: "candleSnapshot", req: { coin: "BTC", interval: "4h", startTime: t.now() - 14_400_000 * 120, endTime: t.now() } },
    { type: "candleSnapshot", req: { coin: "@142", interval: "5m", startTime: t.now() - 300_000 * 288, endTime: t.now() } },
  ];
  const open = () => createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, shelf: kept.shelf, memo: kept.memo });
  const first = open();
  for (const read of reads) await first.ask(URL_, body(read));
  assert.equal(hl.asked.length, 3);
  /* The person goes to spot and back: a new page each time, every 3 s — the same candles, asked a moment later, are the shelf's. */
  for (let visit = 0; visit < 4; visit += 1) {
    t.move(3_000);
    const page = open();
    for (const read of reads) {
      const later = { ...read, req: { ...read.req, endTime: t.now() } };
      assert.equal((await page.ask(URL_, body(later))).status, 200);
    }
  }
  assert.equal(hl.asked.length, 3, "nothing asked again while the candles are fresh");
  /* Past their freshness the venue is asked again. */
  t.move(FRESH_MS.candleSnapshot);
  await open().ask(URL_, body({ ...reads[0], req: { ...reads[0].req, endTime: t.now() } }));
  assert.equal(hl.asked.length, 4);
});

test("a page loaded in a pause shows the candles the last page read at once, and a new candle is never an old answer", async () => {
  const t = clock(Date.UTC(2026, 10, 26, 12, 0, 10));
  const kept = keeper();
  let busy = false;
  const hl = venue(() => (busy ? 429 : 200));
  const chart = (now) => ({ type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: now - 3_600_000 * 1_500, endTime: now } });
  const first = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, shelf: kept.shelf, memo: kept.memo });
  await first.ask(URL_, body(chart(t.now())));
  t.move(FRESH_MS.candleSnapshot + 1);
  busy = true;
  /* The venue says 429: the page keeps its chart on the candles it has, and the pause begins. */
  assert.equal((await first.ask(URL_, body(chart(t.now())))).status, 200);
  assert.ok(first.pausedFor() > 0);
  const asked = hl.asked.length;
  /* The next page, still in the same hour's candle: its chart opens on the last page's candles, asking nothing. */
  const again = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, shelf: kept.shelf, memo: kept.memo });
  const shown = await again.ask(URL_, body(chart(t.now())));
  assert.equal(shown.status, 200);
  assert.equal(JSON.parse(shown.text).n, 0, "the last page's answer");
  assert.equal(hl.asked.length, asked);
  /* Once a new candle opens, those bars are another read, never the kept one. */
  assert.notEqual(keyOf(URL_, chart(t.now())), keyOf(URL_, chart(t.now() + 3_600_000)));
});

test("candles leave the shelf after ten minutes — no page would show them older — while a list stays its hour and a half", async () => {
  const t = clock(Date.UTC(2026, 10, 26, 12));
  const store = cacheStorage();
  const shelf = cacheShelf(store, t.now);
  const candles = keyOf(URL_, { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: t.now() - 3_600_000 * 100, endTime: t.now() } });
  const list = keyOf(URL_, { type: "perpDexs" });
  assert.equal(shelfLife(candles), CANDLES_SHELF_MS);
  assert.equal(shelfLife(list), SHELF_MS);
  assert.equal(CANDLES_SHELF_MS, 10 * 60_000);
  for (const key of [candles, list]) store.kept.set(`https://hl.rxn.invalid/?k=${encodeURIComponent(key)}`, { text: "[]", headers: { "x-rxn-at": String(t.now()) } });
  t.move(CANDLES_SHELF_MS - 1);
  assert.notEqual(await shelf.get(candles), null);
  t.move(2);
  assert.equal(await shelf.get(candles), null, "candles older than ten minutes are never taken");
  assert.notEqual(await shelf.get(list), null);
  /* And the sweep clears them away with the next answer put there. */
  shelf.put(keyOf(URL_, { type: "spotMeta" }), t.now(), "[]");
  for (let i = 0; i < 200 && store.kept.has(`https://hl.rxn.invalid/?k=${encodeURIComponent(candles)}`); i += 1) await settle();
  assert.equal(store.kept.has(`https://hl.rxn.invalid/?k=${encodeURIComponent(candles)}`), false);
  assert.equal(store.kept.has(`https://hl.rxn.invalid/?k=${encodeURIComponent(list)}`), true);
});

/** Cache Storage in memory, as a browser keeps it: one cache, requests by their URL. */
function cacheStorage() {
  const kept = new Map();
  const url = (request) => (typeof request === "string" ? request : request.url);
  const cache = {
    match: async (request) => {
      const found = kept.get(url(request));
      return found ? new Response(found.text, { headers: found.headers }) : undefined;
    },
    put: async (request, response) => void kept.set(url(request), { text: await response.text(), headers: Object.fromEntries(response.headers) }),
    keys: async () => [...kept.keys()].map((u) => new Request(u)),
    delete: async (request) => kept.delete(url(request)),
  };
  const names = [];
  return { open: async (name) => (names.push(name), cache), kept, names };
}

test("the shelf is cleared of lists too old to serve: a history keyed by its hour does not pile up", async () => {
  const t = clock(Date.UTC(2026, 10, 9, 12));
  const store = cacheStorage();
  const shelf = cacheShelf(store, t.now);
  const funding = (hour) => keyOf(URL_, { type: "fundingHistory", coin: "BTC", startTime: hour * 3_600_000 });
  const until = async (ok) => {
    for (let i = 0; i < 200 && !ok(); i += 1) await settle();
  };
  const shelved = (key) => store.kept.has(`https://hl.rxn.invalid/?k=${encodeURIComponent(key)}`);
  /* A day of hours: each puts a new history on the shelf. */
  const start = t.now() / 3_600_000;
  for (let h = 0; h < 24; h += 1) {
    shelf.put(funding(start + h), t.now(), "[]");
    await until(() => shelved(funding(start + h)));
    t.move(3_600_000);
  }
  await until(() => store.kept.size <= 2);
  assert.ok(SHELF_MS >= 3_600_000 && SHELF_MS <= 2 * 3_600_000);
  assert.ok(store.kept.size <= 2, `at most the last ${SHELF_MS / 3_600_000} h are kept (${store.kept.size})`);
  assert.ok(store.names.every((name) => name === SHELF));
  /* An answer older than the shelf keeps is never taken, even before it is cleared. */
  const fresh = cacheShelf(store, t.now);
  store.kept.set(`https://hl.rxn.invalid/?k=${encodeURIComponent("old")}`, { text: "[]", headers: { "x-rxn-at": String(t.now() - SHELF_MS - 1) } });
  assert.equal(await fresh.get("old"), null);
  assert.equal(cacheShelf(undefined), null);
});

/* ------------------------------------------------------ the tabs' turns at the ceiling -- */

/**
 * One clock for several tabs: a sleep ends when the clock is moved to its moment — and every tab that waits for the same
 * moment wakes in the same one, as their timers do when a read leaves the minute.
 */
function shared(start = 1_000_000) {
  let t = start;
  const sleepers = [];
  return {
    now: () => t,
    sleep: (ms) => new Promise((resolve) => sleepers.push({ at: t + ms, resolve })),
    /** Moves the clock, waking whoever is due on the way — all of one moment at once — and lets the tabs talk (`pause`). */
    async move(ms, pause = settle) {
      const end = t + ms;
      for (;;) {
        const next = Math.min(...sleepers.map((s) => s.at));
        if (!(next <= end)) break;
        t = Math.max(t, next);
        for (const due of sleepers.filter((s) => s.at <= t)) {
          sleepers.splice(sleepers.indexOf(due), 1);
          due.resolve();
        }
        await pause();
      }
      t = end;
      await pause();
    },
  };
}

/** Hyperliquid as it counts one address — every tab of the browser: each read's weight when it came, and the most in any rolling minute. */
function counting(now) {
  const reads = [];
  const light = new Set(["l2Book", "allMids", "clearinghouseState", "orderStatus", "spotClearinghouseState"]);
  const fetch = async (url, init) => {
    const read = JSON.parse(init.body);
    reads.push({ at: now(), weight: light.has(read.type) ? 2 : 20, type: read.type, tab: read.tab ?? read.dex ?? read.coin });
    return new Response(JSON.stringify({ n: reads.length }), { status: 200 });
  };
  const most = () => Math.max(0, ...reads.map((r) => reads.filter((o) => o.at > r.at - 60_000 && o.at <= r.at).reduce((sum, o) => sum + o.weight, 0)));
  return { reads, fetch, most };
}

/** A channel that takes its time: every note arrives a few ms late — in the order its tab sent it, as `BroadcastChannel` keeps it. */
function slowBrowser(seed = 7, most = 12) {
  const members = new Set();
  let x = seed;
  const delay = () => ((x = (x * 1103515245 + 12345) % 2147483648), x % (most + 1));
  return () => {
    const lines = new Map();
    const member = {
      onmessage: null,
      postMessage(message) {
        const copy = structuredClone(message);
        for (const other of members) {
          if (other === member) continue;
          let line = lines.get(other);
          if (!line) lines.set(other, (line = { notes: [], busy: false }));
          line.notes.push({ due: Date.now() + delay(), copy });
          const step = () => {
            const next = line.notes[0];
            if (!next) return void (line.busy = false);
            const wait = next.due - Date.now();
            if (wait > 0) return void setTimeout(step, wait);
            line.notes.shift();
            if (members.has(other)) other.onmessage?.({ data: next.copy });
            step();
          };
          /* Never in the sender's own turn: a channel delivers later, however soon. */
          if (!line.busy) ((line.busy = true), setTimeout(step, 0));
        }
      },
      close: () => members.delete(member),
    };
    members.add(member);
    return member;
  };
}

/** An account's open orders (weight 20, never kept for a fresh read): what three tabs' ticks ask at the ceiling. */
const ORDERS = (dex) => body({ type: "frontendOpenOrders", user: ACCOUNT.user, dex });

/**
 * Three tabs at a full ceiling (60 here): 20 of weight spent at 0 s, at 10 s and at 20 s, then every tab asks for 20 more
 * and waits for room. The place of the first read comes free a minute on — for all of them in the same millisecond.
 */
async function atTheEdge(tabs, { channel = browser(), pause = settle, turn } = {}) {
  const t = shared();
  const hl = counting(t.now);
  const gates = tabs.map((id) => createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, channel: channel(), id, budget: 40, ceiling: 60, turn }));
  await pause();
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await gates[i % gates.length].ask(URL_, ORDERS(`fill-${i}`), undefined, "fresh")).status, 200);
    await t.move(10_000, pause);
  }
  assert.deepEqual([hl.reads.length, hl.most()], [3, 60], "the minute is full to the ceiling");
  const waiting = [];
  for (const [i, gate] of gates.entries()) {
    waiting.push(gate.ask(URL_, ORDERS(tabs[i]), undefined, "fresh"));
    await t.move(1_000, pause);
  }
  assert.equal(hl.reads.length, 3, "no room: every tab waits");
  return { t, hl, gates, waiting, start: 1_000_000 };
}

test("the tabs' turns: three tabs wake in the same millisecond for one place in the minute — one takes it, the others see it taken before they go to the network", async () => {
  const { t, hl, waiting, start } = await atTheEdge(["a", "b", "c"]);
  /* A minute on — and the second the reader adds to it (`EDGE_MS`) — the first read leaves. Every tab's wait ends at this very moment. */
  await t.move(60_000 + EDGE_MS - (t.now() - start));
  assert.equal(hl.reads.length, 4, "one place came free: one read went — not three");
  assert.equal(hl.most(), 60, "the venue never counted more than the ceiling");
  /* The tab that has waited longest went; the next place (70 s) is the next one's, the third (80 s) the last one's. */
  assert.equal(hl.reads[3].tab, "a");
  await t.move(10_000);
  assert.deepEqual([hl.reads.length, hl.reads[4].tab, hl.most()], [5, "b", 60]);
  await t.move(10_000);
  assert.deepEqual([hl.reads.length, hl.reads[5].tab, hl.most()], [6, "c", 60]);
  assert.deepEqual((await Promise.all(waiting)).map((a) => a.status), [200, 200, 200], "every read is answered by the venue, in its turn");
});

test("the tabs' turns: two tabs at the minute's edge — together never past the ceiling", async () => {
  const { t, hl, waiting, start } = await atTheEdge(["b", "a"]);
  await t.move(60_000 + EDGE_MS - (t.now() - start));
  /* Not the lower id: the tab that asked first. */
  assert.deepEqual([hl.reads.length, hl.reads[3].tab, hl.most()], [4, "b", 60]);
  await t.move(10_000);
  assert.deepEqual([hl.reads.length, hl.reads[4].tab, hl.most()], [5, "a", 60]);
  assert.deepEqual((await Promise.all(waiting)).map((a) => a.status), [200, 200]);
});

test("the tabs' turns do not lean on timing: with every note between the tabs a few ms late, the place is still one tab's", async () => {
  const pause = () => new Promise((r) => setTimeout(r, 120));
  const { t, hl, waiting, start } = await atTheEdge(["a", "b", "c"], { channel: slowBrowser(), pause, turn: 2_000 });
  await t.move(60_000 + EDGE_MS - (t.now() - start), pause);
  assert.deepEqual([hl.reads.length, hl.most()], [4, 60]);
  await t.move(10_000, pause);
  await t.move(10_000, pause);
  assert.deepEqual([hl.reads.length, hl.most()], [6, 60]);
  assert.deepEqual((await Promise.all(waiting)).map((a) => a.status), [200, 200, 200]);
});

test("the tabs' turns: every tab's reads wake for room that fits a part of them — the tabs together stop at the ceiling, and the rest go in their turn", async () => {
  const t = shared();
  const hl = counting(t.now);
  const tab = browser();
  const [a, b, c] = ["a", "b", "c"].map((id) => createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, channel: tab(), id, budget: 100, ceiling: 200 }));
  await settle();
  /* 200 spent in one moment — a page's load. Then every tab's tick wants an account (2) and its orders (20) on four dexes: 264 in all. */
  for (let i = 0; i < 10; i += 1) await a.ask(URL_, ORDERS(`fill-${i}`), undefined, "fresh");
  await settle();
  assert.equal(hl.most(), 200);
  await t.move(5_000);
  const waiting = [a, b, c].flatMap((gate, i) => ["w", "x", "y", "z"].flatMap((dex) => [gate.ask(URL_, ORDERS(`${i}${dex}`), undefined, "tick"), gate.ask(URL_, body({ ...ACCOUNT, dex: `${i}${dex}` }), undefined, "tick")]));
  await settle();
  assert.equal(hl.reads.length, 10, "no room under the ceiling: all twenty-four wait");
  /* A minute on all 200 leave at once — room for 200 of the 264 asked, and every tab sees all of it as its own. */
  await t.move(55_000 + EDGE_MS);
  const went = hl.reads.slice(10).reduce((sum, r) => sum + r.weight, 0);
  assert.ok(hl.most() <= 200, `never past the ceiling (${hl.most()})`);
  assert.ok(went > 180 && went <= 200, `and the room is used, not left empty (${went})`);
  assert.deepEqual([a.spent(), b.spent(), c.spent()], [went, went, went], "every tab counts the same minute");
  /* No tab's reads stand before another's: each had its share of the room. */
  const share = (i) => hl.reads.slice(10).filter((r) => String(r.tab).startsWith(String(i))).reduce((sum, r) => sum + r.weight, 0);
  assert.ok(Math.max(share(0), share(1), share(2)) - Math.min(share(0), share(1), share(2)) <= 22, `${share(0)} ${share(1)} ${share(2)}`);
  /* The rest go when the minute lets them. */
  await t.move(60_000 + EDGE_MS);
  assert.equal(hl.reads.length, 34);
  assert.ok(hl.most() <= 200);
  assert.ok((await Promise.all(waiting)).every((answer) => answer.status === 200));
});

test("a turn costs a tab alone nothing, a tab under the budget nothing — and a tab that is gone its one wait, then nothing", async () => {
  const t = clock();
  const tab = browser();
  const notes = [];
  const ear = tab();
  ear.onmessage = (event) => notes.push(event.data);
  const hl = venue();
  const a = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, channel: tab(), id: "a", budget: 40, ceiling: 100 });
  const gone = tab();
  const b = createInfoGate({ fetch: venue().fetch, now: t.now, channel: gone, id: "b" });
  await settle();
  assert.ok(b);
  /* Under the budget a read takes no turn: nothing is asked of the other tab. */
  await a.ask(URL_, ORDERS("0"), undefined, "fresh");
  await a.ask(URL_, ORDERS("1"), undefined, "fresh");
  await settle();
  assert.equal(notes.filter((n) => n.k === "spent" && n.n > 0).length, 0);
  /* Past it the read says what it is about to spend, and the other tab answers at once. */
  let from = Date.now();
  await a.ask(URL_, ORDERS("2"), undefined, "fresh");
  assert.ok(Date.now() - from < TURN_MS, `an open tab answers in no time (${Date.now() - from} ms)`);
  await settle();
  assert.deepEqual([notes.filter((n) => n.k === "spent" && n.n > 0).length, notes.filter((n) => n.k === "seen" && n.to === "a").length], [1, 1]);
  /* b's page crashed — no goodbye. The next turn waits for its word `TURN_MS`, goes all the same, and b is forgotten. */
  gone.close();
  from = Date.now();
  assert.equal((await a.ask(URL_, ORDERS("3"), undefined, "fresh")).status, 200);
  assert.ok(Date.now() - from >= TURN_MS - 5 && Date.now() - from < TURN_MS + 400, `waited the turn out once (${Date.now() - from} ms)`);
  from = Date.now();
  assert.equal((await a.ask(URL_, ORDERS("4"), undefined, "fresh")).status, 200);
  assert.ok(Date.now() - from < TURN_MS, `and nobody after it (${Date.now() - from} ms)`);
  assert.equal(hl.asked.length, 5);
  assert.equal(a.spent(), 100);
});

/** Tabs whose notes wait until the test hands them over — from each tab to each, in the order sent. */
function scripted() {
  const members = [];
  const lines = new Map();
  const join = (name) => {
    const member = {
      name,
      onmessage: null,
      postMessage(message) {
        const copy = structuredClone(message);
        for (const other of members) if (other !== member) lines.set(`${name}>${other.name}`, [...(lines.get(`${name}>${other.name}`) ?? []), copy]);
      },
    };
    members.push(member);
    return member;
  };
  /** Hands over what `from` has said to `to` so far; true when there was anything. */
  const pass = async (from, to) => {
    const notes = lines.get(`${from}>${to}`) ?? [];
    lines.set(`${from}>${to}`, []);
    for (const note of notes) members.find((m) => m.name === to).onmessage?.({ data: note });
    await settle();
    return notes.length > 0;
  };
  /** Hands over everything, and what that sets off, until the tabs are quiet. */
  const drain = async () => {
    for (let quiet = false; !quiet; ) {
      quiet = true;
      for (const key of [...lines.keys()]) if (await pass(...key.split(">"))) quiet = false;
    }
  };
  return { join, pass, drain };
}

test("the tabs' turns: a claim made after another was heard stands after it — whichever way the notes cross, the tabs never count a place twice", async () => {
  const t = clock();
  const net = scripted();
  const hl = counting(t.now);
  const [a, b, c] = ["a", "b", "c"].map((id) => createInfoGate({ fetch: hl.fetch, now: t.now, sleep: () => new Promise(() => {}), channel: net.join(id), id, budget: 0, ceiling: 60, turn: 5_000 }));
  await net.drain();
  /* 20 of the 60 are spent: two places left. */
  const first = a.ask(URL_, ORDERS("x"), undefined, "fresh");
  await net.drain();
  assert.equal((await first).status, 200);
  /* a claims a place. b hears it and answers — and only then claims one itself; c, which has heard neither, claims the third. */
  const stop = new AbortController();
  const reads = [a.ask(URL_, ORDERS("a"), stop.signal, "fresh")];
  await net.pass("a", "b");
  reads.push(b.ask(URL_, ORDERS("b"), stop.signal, "fresh"), c.ask(URL_, ORDERS("c"), stop.signal, "fresh"));
  await settle();
  assert.equal(hl.reads.length, 1, "nobody goes before the others' word");
  await net.drain();
  /* Three claims for two places. a has b's word without b's claim, and b saw room for itself beside a's: only the order holds them to two. */
  assert.deepEqual([hl.reads.length, hl.most()], [3, 60]);
  assert.deepEqual(hl.reads.slice(1).map((r) => r.tab).sort(), ["a", "c"], "the claim made after a's was heard gave way");
  assert.deepEqual([a.spent(), b.spent(), c.spent()], [60, 60, 60]);
  stop.abort();
  const ended = await Promise.allSettled(reads);
  assert.deepEqual(ended.map((r) => r.status), ["fulfilled", "rejected", "fulfilled"]);
});

test("the tabs' turns: a list that waited for room under the budget takes its turn too — two tabs' lists wake together for one place", async () => {
  const t = shared();
  const hl = counting(t.now);
  /* Notes between the tabs take their few ms, as between two pages of a browser: neither tab has the other's word in the moment both wake. */
  const tab = slowBrowser(11);
  const pause = () => new Promise((r) => setTimeout(r, 300));
  const [a, b] = ["a", "b"].map((id) => createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, channel: tab(), id, budget: 40, ceiling: 100, turn: 2_000 }));
  await pause();
  const list = (dex) => body({ type: "metaAndAssetCtxs", dex });
  await a.ask(URL_, list("0"));
  await t.move(10_000, pause);
  await a.ask(URL_, list("1"));
  await t.move(10_000, pause);
  /* The budget is spent; each tab wants a list it never had — nothing to show meanwhile, so each waits for room. */
  const waiting = [a.ask(URL_, list("a")), b.ask(URL_, list("b"))];
  await pause();
  assert.equal(hl.reads.length, 2);
  /* A minute on, one list's weight leaves — under the budget again, for both tabs at the same moment. */
  await t.move(40_000 + EDGE_MS, pause);
  assert.deepEqual([hl.reads.length, hl.most()], [3, 40], "one list went: the budget holds for the tabs together");
  await t.move(10_000, pause);
  assert.deepEqual([hl.reads.length, hl.most()], [4, 40]);
  assert.deepEqual((await Promise.all(waiting)).map((answer) => answer.status), [200, 200]);
});

test("the tabs' turns: the same read asked thrice is one claim and one read; a tab that says goodbye is not waited for; a pause called meanwhile is kept", async () => {
  const t = clock();
  const tab = browser();
  const asked = [];
  const fetch = async (url, init) => (asked.push(JSON.parse(init.body).dex), new Response("[]", { status: 200 }));
  const a = createInfoGate({ fetch, now: t.now, sleep: t.sleep, channel: tab(), id: "a", budget: 20, ceiling: 200, turn: 2_000 });
  /* The other tab hears and says only what the test has it say. */
  const other = tab();
  const heard = [];
  other.onmessage = (event) => heard.push(event.data);
  const claims = () => heard.filter((n) => n.k === "spent" && n.n > 0);
  other.postMessage({ k: "hello", id: "z" });
  await settle();
  await a.ask(URL_, ORDERS("0"), undefined, "fresh");
  /* Three asks of one read at one moment — a tick, a Guard pass, an order: one claim, and one read for the three. */
  const three = [1, 2, 3].map(() => a.ask(URL_, ORDERS("1"), undefined, "fresh"));
  await settle();
  assert.deepEqual([claims().length, asked.length], [1, 1], "said once, and waiting for the other tab's word");
  other.postMessage({ k: "seen", id: "z", to: "a", n: claims()[0].n });
  assert.deepEqual((await Promise.all(three)).map((answer) => answer.status), [200, 200, 200]);
  assert.deepEqual([claims().length, asked.length, a.spent()], [1, 2, 40]);
  /* The other tab leaves while a read waits for its word: the read goes at once, not `turn` later. */
  let from = Date.now();
  const leaving = a.ask(URL_, ORDERS("2"), undefined, "fresh");
  await settle();
  other.postMessage({ k: "bye", id: "z" });
  assert.equal((await leaving).status, 200);
  assert.ok(Date.now() - from < 1_000, `no wait for a tab that left (${Date.now() - from} ms)`);
  /* It is back, and calls a pause (a 429 it got) while a read of this tab waits for its word: the read keeps the pause — its place goes back. */
  other.postMessage({ k: "hello", id: "z" });
  await settle();
  const pausing = a.ask(URL_, ORDERS("3"), undefined, "fresh");
  await settle();
  const claim = claims().at(-1);
  other.postMessage({ k: "pause", id: "z", until: t.now() + 1_000, step: 1 });
  other.postMessage({ k: "seen", id: "z", to: "a", n: claim.n });
  await settle();
  assert.equal(asked.length, 3, "nothing goes into the pause");
  assert.ok(heard.some((n) => n.k === "back" && n.n === claim.n));
  /* After the pause (the clock moved as it slept) it claims again, and goes. */
  assert.deepEqual(t.slept, [1_000]);
  other.postMessage({ k: "seen", id: "z", to: "a", n: claims().at(-1).n });
  assert.equal((await pausing).status, 200);
  assert.deepEqual([asked.length, a.spent()], [4, 80]);
});

test("a read that gives up while it waits for its turn gives its place back: the minute is not left fuller than it is", async () => {
  const t = clock();
  const tab = browser();
  const hlA = venue();
  const a = createInfoGate({ fetch: hlA.fetch, now: t.now, sleep: t.sleep, channel: tab(), id: "a", budget: 20, ceiling: 60 });
  /* The other tab hears, counts — and never answers. */
  const deaf = tab();
  const heard = [];
  deaf.onmessage = (event) => heard.push(event.data);
  deaf.postMessage({ k: "hello", id: "z" });
  await settle();
  await a.ask(URL_, ORDERS("0"), undefined, "fresh");
  const stop = new AbortController();
  const read = a.ask(URL_, ORDERS("1"), stop.signal, "fresh");
  await settle();
  assert.equal(a.spent(), 40, "said before it is spent: the others count it at once");
  stop.abort();
  await assert.rejects(read, (e) => e.name === "AbortError");
  assert.equal(a.spent(), 20);
  assert.equal(hlA.asked.length, 1, "it never went to the network");
  const claim = heard.find((n) => n.k === "spent" && n.n > 0);
  assert.ok(heard.some((n) => n.k === "back" && n.n === claim.n), "and the other tabs are told so");
  /* Only a claim is taken back, by its ticket: what a tab spent stays spent, whatever it says after. */
  deaf.postMessage({ k: "spent", id: "z", at: t.now(), w: 20 });
  deaf.postMessage({ k: "spent", id: "z", at: t.now(), w: 20, n: 9, since: t.now() });
  await settle();
  assert.equal(a.spent(), 60);
  deaf.postMessage({ k: "back", id: "z" });
  deaf.postMessage({ k: "back", id: "z", n: 0 });
  await settle();
  assert.equal(a.spent(), 60, "a note with no ticket takes nothing back");
  deaf.postMessage({ k: "back", id: "z", n: 9 });
  await settle();
  assert.equal(a.spent(), 40);
});

test("a place given back in this tab wakes this tab's reads that wait for room — not only a note from another tab", async () => {
  const t = clock();
  /* Sleeps for room end only when told: a read woken early is woken by the place given back, not by its timer. */
  const asleep = [];
  const sleep = (ms) => new Promise((resolve) => asleep.push({ ms, resolve }));
  const tab = browser();
  const hlA = venue();
  const a = createInfoGate({ fetch: hlA.fetch, now: t.now, sleep, channel: tab(), id: "a", budget: 20, ceiling: 40 });
  /* Another tab that hears and never answers: every claim waits its turn. */
  const deaf = tab();
  deaf.postMessage({ k: "hello", id: "z" });
  await settle();
  await a.ask(URL_, ORDERS("0"), undefined, "fresh");
  const stop = new AbortController();
  const holding = a.ask(URL_, ORDERS("1"), stop.signal, "fresh");
  await settle();
  assert.equal(a.spent(), 40, "the last place is claimed");
  const waiting = a.ask(URL_, ORDERS("2"), undefined, "fresh");
  await settle();
  assert.ok(asleep.length >= 1, "the third read waits for room");
  stop.abort();
  await assert.rejects(holding, (e) => e.name === "AbortError");
  const woke = await Promise.race([waiting.then(() => "read"), new Promise((r) => setTimeout(() => r("asleep"), 400))]);
  assert.equal(woke, "read", "woken by the place given back, its sleep still running");
  assert.deepEqual(hlA.asked.map((r) => r.body.dex), ["0", "2"]);
  assert.equal(a.spent(), 40);
  for (const s of asleep) s.resolve();
});

test("the reader's minute is a second longer than the venue's: a read is counted there when it arrives — a place this reader sees free is free there too", async () => {
  const t = clock();
  /* The venue counts a read when it arrives: 40 ms on its way while the page loads, 2 ms a quiet minute later. */
  let lag = 40;
  const arrived = [];
  const fetch = async (url, init) => (arrived.push({ at: t.now() + lag, weight: JSON.parse(init.body).type === "l2Book" ? 2 : 20 }), new Response("{}", { status: 200 }));
  const most = () => Math.max(...arrived.map((r) => arrived.filter((o) => o.at > r.at - 60_000 && o.at <= r.at).reduce((sum, o) => sum + o.weight, 0)));
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep, budget: 40, ceiling: 60 });
  for (let i = 0; i < 3; i += 1) await gate.ask(URL_, ORDERS(`load-${i}`), undefined, "fresh");
  assert.deepEqual([gate.spent(), most()], [60, 60]);
  /* The next read waits for room. By this reader's clock the three left a minute after they were sent; the venue holds them 40 ms longer. */
  lag = 2;
  t.move(30_000);
  assert.equal((await gate.ask(URL_, ORDERS("next"), undefined, "fresh")).status, 200);
  assert.deepEqual(t.slept, [30_000 + EDGE_MS], "it waited the minute out, and the second on top of it");
  assert.equal(most(), 60, "the venue never counted more than the ceiling");
  assert.ok(EDGE_MS >= 1_000 && EDGE_MS <= 2_000);

  /* The tabs' turns keep the same minute: half a second past the venue's, a place is not yet free — for a claim either. */
  const s = shared();
  const hl = counting(s.now);
  const tab = browser();
  const [a, b] = ["a", "b"].map((id) => createInfoGate({ fetch: hl.fetch, now: s.now, sleep: s.sleep, channel: tab(), id, budget: 20, ceiling: 60 }));
  await settle();
  await a.ask(URL_, ORDERS("0"), undefined, "fresh");
  await a.ask(URL_, ORDERS("1"), undefined, "fresh");
  await settle();
  await s.move(60_000 + EDGE_MS / 2);
  /* 40 of the 60 still count here: one place — and both tabs ask for it at this moment. */
  const both = [a.ask(URL_, ORDERS("a"), undefined, "fresh"), b.ask(URL_, ORDERS("b"), undefined, "fresh")];
  await settle();
  assert.deepEqual([hl.reads.length, hl.reads[2].tab, a.spent(), b.spent()], [3, "a", 60, 60], "one of them took it");
  await s.move(EDGE_MS / 2);
  assert.equal(hl.reads.length, 4);
  assert.deepEqual((await Promise.all(both)).map((answer) => answer.status), [200, 200]);
});

/* ------------------------------------------------- the reserve past the ceiling -- */

/** A tab whose minute already holds `spent` of weight — as the tabs' minute at a full ceiling. */
const minuteOf = (spent, t, more = {}) => ({ load: () => ({ log: [[t.now(), spent]], until: 0, step: 0, ...more }), save() {} });

test("the reserve: at a full ceiling a light read asked fresh goes at once and takes the venue's answer; a heavy one waits for room", async () => {
  const t = clock();
  let size = 1;
  const asked = [];
  const fetch = async (url, init) => (asked.push(JSON.parse(init.body).type), new Response(accountOf(size), { status: 200 }));
  /* The minute is filled read by read, as a page fills it: lists to the budget, an account's orders and books to the ceiling. */
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep });
  let n = 0;
  while (gate.spent() + 20 <= BUDGET) await gate.ask(URL_, body({ type: "metaAndAssetCtxs", dex: `d${n++}` }));
  while (gate.spent() + 20 <= CEILING) await gate.ask(URL_, ORDERS(`d${n++}`));
  while (gate.spent() + 2 <= CEILING) await gate.ask(URL_, body({ type: "l2Book", coin: `C${n++}` }));
  assert.equal(gate.spent(), CEILING);
  /* The page's tick read the account a moment ago: long 1 BTC. The stop fills; «Close» reads the account. */
  const before = asked.length;
  size = 0;
  const account = await gate.ask(URL_, body(ACCOUNT), undefined, "fresh");
  assert.deepEqual([account.status, held(account)], [200, 0], "the venue's word now");
  assert.deepEqual([asked.length - before, t.slept], [1, []], "asked at once: no wait for room that is a minute away");
  /* So do the other light reads of a way out: a book, an order's status, a unified account's spot. */
  for (const read of [{ type: "l2Book", coin: "BTC" }, { type: "orderStatus", user: ACCOUNT.user, oid: 7 }, { type: "spotClearinghouseState", user: ACCOUNT.user }]) {
    assert.equal((await gate.ask(URL_, body(read), undefined, "fresh")).status, 200);
  }
  assert.deepEqual([asked.slice(before), t.slept], [["clearinghouseState", "l2Book", "orderStatus", "spotClearinghouseState"], []]);
  assert.equal(gate.spent(), CEILING + 8);
  assert.ok(RESERVE > CEILING && RESERVE < 1_200);

  /* A heavy read asked fresh — the markets, the open orders — waits for room under the ceiling, as before the reserve. */
  const never = () => new Promise(() => {});
  for (const read of [META, JSON.parse(ORDERS("x"))]) {
    const full = createInfoGate({ fetch, now: t.now, sleep: never, memo: minuteOf(CEILING, t) });
    const stop = new AbortController();
    const waits = full.ask(URL_, body(read), stop.signal, "fresh");
    await settle();
    stop.abort();
    await assert.rejects(waits, (e) => e.name === "AbortError");
  }
  /* So does a light read the page makes for itself: the list of the page (`hlFetch`), and its tick (`hlFetchTick`) — it comes again in 5 s, and must not spend the reserve. */
  for (const need of ["any", "tick"]) {
    const full = createInfoGate({ fetch, now: t.now, sleep: never, memo: minuteOf(CEILING, t) });
    const stop = new AbortController();
    const waits = full.ask(URL_, body(ACCOUNT), stop.signal, need);
    await settle();
    stop.abort();
    await assert.rejects(waits, (e) => e.name === "AbortError");
  }
  assert.equal(asked.length - before, 4, "none of them reached the venue past the ceiling");
  /* With room they are read like any other: a tick is fresh too — never an answer kept. */
  const roomy = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo: minuteOf(CEILING - 4, t) });
  size = 1;
  assert.equal(held(await roomy.ask(URL_, body(ACCOUNT), undefined, "tick")), 1);
  size = 0;
  assert.equal(held(await roomy.ask(URL_, body(ACCOUNT), undefined, "tick")), 0, "a tick takes no answer kept either");
  assert.deepEqual(t.slept, []);
});

test("the reserve's edge holds: fifteen light reads past the ceiling, the next waits for room — pause or no pause, no read goes past it", async () => {
  const t = clock();
  const asked = [];
  let refuse = false;
  const fetch = async (url, init) => (asked.push(JSON.parse(init.body).coin), refuse ? new Response("null", { status: 429 }) : new Response("{}", { status: 200 }));
  const gate = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo: minuteOf(CEILING, t) });
  const book = (coin) => gate.ask(URL_, body({ type: "l2Book", coin }), undefined, "fresh");
  for (let i = 0; gate.spent() + 2 <= RESERVE; i += 1) assert.equal((await book(`C${i}`)).status, 200);
  assert.deepEqual([asked.length, gate.spent(), t.slept], [(RESERVE - CEILING) / 2, RESERVE, []]);
  assert.equal(asked.length, 15);
  /* The reserve is spent: the next light read waits for room like any read, and asks only then. */
  assert.equal((await book("late")).status, 200);
  assert.equal(t.slept.length, 1);
  assert.ok(t.slept[0] > FRESH_WAIT_MS && t.slept[0] <= 60_000 + EDGE_MS, "waited for room, however long");
  assert.equal(asked.length, 16);

  /* In a long pause after a 429 a fresh read asks once, as before — out of the reserve too, when the ceiling is full… */
  const paused = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo: minuteOf(CEILING, t, { until: t.now() + 30_000, step: 6 }) });
  const probe = await paused.ask(URL_, body({ type: "l2Book", coin: "probe" }), undefined, "fresh");
  assert.deepEqual([probe.status, asked.length, t.slept.length, paused.pausedFor()], [200, 17, 1, 30_000]);
  /* …its 429 is its caller's, with nothing asked again… */
  refuse = true;
  assert.equal((await paused.ask(URL_, body({ type: "l2Book", coin: "refused" }), undefined, "fresh")).status, 429);
  assert.deepEqual([asked.length, t.slept.length, paused.pausedFor()], [18, 1, 30_000]);
  refuse = false;
  /* …and never past the reserve: with that full as well it waits for room, pause or no pause. */
  const full = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo: minuteOf(RESERVE, t, { until: t.now() + 30_000, step: 6 }) });
  assert.equal((await full.ask(URL_, body({ type: "l2Book", coin: "full" }), undefined, "fresh")).status, 200);
  assert.deepEqual([asked.length, t.slept.length], [19, 2]);
  assert.ok(t.slept[1] >= 30_000);
});

test("the reserve's edge holds for the tabs together: three tabs' reads of a way out, all at one moment, stop at the reserve", async () => {
  const t = shared();
  const hl = counting(t.now);
  const tab = browser();
  /* The first tab's minute is full to the ceiling; the others learn it as they open. */
  const a = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, channel: tab(), id: "a", memo: minuteOf(CEILING, t) });
  const b = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, channel: tab(), id: "b" });
  const c = createInfoGate({ fetch: hl.fetch, now: t.now, sleep: t.sleep, channel: tab(), id: "c" });
  await settle();
  assert.deepEqual([a.spent(), b.spent(), c.spent()], [CEILING, CEILING, CEILING]);
  /* «Panic» in every tab at once: each reads the account on ten dexes (2 each) — 60 of weight asked, 30 in the reserve. */
  const stop = new AbortController();
  const reads = [a, b, c].flatMap((gate, i) => Array.from({ length: 10 }, (_, dex) => gate.ask(URL_, body({ ...ACCOUNT, dex: `${i}-${dex}` }), stop.signal, "fresh").catch((e) => e.name)));
  await settle();
  await settle();
  assert.equal(hl.reads.length, (RESERVE - CEILING) / 2, "fifteen reads went, whichever tab's");
  assert.deepEqual([a.spent(), b.spent(), c.spent()], [RESERVE, RESERVE, RESERVE], "and every tab knows the reserve is spent");
  /* Each tab had its share: the reads of one moment stand in one line, not one tab's first. */
  const by = (i) => hl.reads.filter((r) => String(r.tab).startsWith(`${i}-`)).length;
  assert.deepEqual([by(0), by(1), by(2)], [5, 5, 5]);
  /* The rest wait for room — until their callers give up. */
  stop.abort();
  assert.equal((await Promise.all(reads)).filter((r) => r === "AbortError").length, 15);
  assert.equal(hl.reads.length, 15);
});

test("every read of Hyperliquid's /info a page makes goes through the page's one reader", async () => {
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const root = new URL("../../", import.meta.url);
  /* Server-only readers, each with its own keeping and budget: they never run in a page. */
  const SERVER = new Set(["lib/markets/read.ts"]);
  const direct = /(?<![\w.])fetch\(\s*(INFO_URL|HL\.info|HL_INFO_URL)\b|\?\?\s*fetch\)\(\s*(INFO_URL|HL\.info)\b/;
  const found = [];
  const walk = (dir) => {
    for (const name of readdirSync(new URL(dir, root))) {
      const path = `${dir}${name}`;
      if (name === "node_modules" || name === "vendor" || name.startsWith(".")) continue;
      if (statSync(new URL(path, root)).isDirectory()) walk(`${path}/`);
      else if (/\.tsx?$/.test(name) && !SERVER.has(path) && direct.test(readFileSync(new URL(path, root), "utf8"))) found.push(path);
    }
  };
  for (const dir of ["app/", "components/", "lib/"]) walk(dir);
  assert.deepEqual(found, []);
  /* The reads whose fetch a caller may hand in take the page's reader when none is. */
  const reads = {
    /* The trading code's reads ask fresh: no list's last answer, no list kept longer out of sight — and only a trade's go into the reserve. */
    "lib/trading/venue.ts": /export async function info\(body: unknown, signal\?: AbortSignal, fetchImpl: Fetch = hlFetchTick\)[\s\S]*export function tradeInfo\(body: unknown, signal\?: AbortSignal\): Promise<unknown> \{\n  return info\(body, signal, hlFetchFresh\);/,
    "lib/portfolio/read.ts": /export async function info\(body: unknown, fetchImpl: Fetch = hlFetch/,
    "lib/portfolio/mode.ts": /fetchImpl: typeof fetch = hlFetch/,
    "lib/agents/arena-read.ts": /export function infoOf\(url: string, fetchImpl: typeof fetch = hlFetch\)/,
    "lib/share/path.ts": /await hlFetch\(info,/,
  };
  for (const [path, shape] of Object.entries(reads)) assert.match(readFileSync(new URL(path, root), "utf8"), shape, path);
  assert.doesNotMatch(readFileSync(new URL("lib/chart/source.ts", root), "utf8"), /\?\? fetch\)/);
  assert.doesNotMatch(readFileSync(new URL("lib/portfolio/read.ts", root), "utf8"), /Fetch = fetch\b/);
});

test("a long list's rows never take the minute past 1 200 — it leaves only with room for the most they add", async () => {
  const t = clock();
  const asked = [];
  /* 2 000 fills: the most Hyperliquid answers, 100 more of weight once back. */
  const fills = JSON.stringify(Array.from({ length: 2_000 }, (_, i) => ({ tid: i })));
  const fetch = async (url, init) => (asked.push(JSON.parse(init.body).type), new Response(fills, { status: 200 }));
  const never = () => new Promise(() => {});
  const FILLS = { type: "userFillsByTime", user: ACCOUNT.user, startTime: 0 };
  assert.ok(RESERVE + ROWS_MOST_WEIGHT > 1_200, "without the room, a list in a full reserve would pass the venue's limit");
  /* With the reserve full of light reads, the history waits for room: its rows would go past the venue's limit. */
  for (const spent of [RESERVE, CEILING, CEILING - ROWS_MOST_WEIGHT - 19]) {
    const full = createInfoGate({ fetch, now: t.now, sleep: never, memo: minuteOf(spent, t) });
    const stop = new AbortController();
    const waits = full.ask(URL_, body(FILLS), stop.signal, "fresh");
    await settle();
    stop.abort();
    await assert.rejects(waits, (e) => e.name === "AbortError", `at ${spent}`);
  }
  assert.deepEqual(asked, []);
  /* With that room it goes, and its rows are counted: the minute stays under the ceiling, far from 1 200. */
  const roomy = createInfoGate({ fetch, now: t.now, sleep: t.sleep, memo: minuteOf(CEILING - ROWS_MOST_WEIGHT - 20, t) });
  assert.equal((await roomy.ask(URL_, body(FILLS), undefined, "fresh")).status, 200);
  assert.equal(roomy.spent(), CEILING);
  assert.ok(roomy.spent() <= 1_200);
  /* A light read of a way out still has its reserve: the room is the long list's, nobody else's. */
  const book = createInfoGate({ fetch: async () => new Response("{}", { status: 200 }), now: t.now, sleep: t.sleep, memo: minuteOf(CEILING, t) });
  assert.equal((await book.ask(URL_, body({ type: "l2Book", coin: "BTC" }), undefined, "fresh")).status, 200);
  assert.deepEqual(t.slept, []);
});
