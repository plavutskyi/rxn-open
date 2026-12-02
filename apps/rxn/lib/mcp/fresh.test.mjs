/**
 * How fresh RXN's hosted MCP server answers, with its signed receipts on, on recorded Hyperliquid answers
 * (`lib/v1/recorded.mjs`) — two instances of rxn.gg sharing one store (the project's Redis) and one window, as production
 * runs them. An answer about a market stands on the list of dexes and the markets' notes as well as on the market's own
 * list and book: all of them are kept a minute from when Hyperliquid gave them, so no receipt calls an answer with fresh
 * prices stale, and none stands on a read a minute old or more. A copy an earlier build kept longer is not taken. An
 * answer that is stale all the same opens with words saying so, under the same digest. The order tools price at the book
 * read for the call. Hyperliquid's weight: each list read once a minute for every instance together. And when Hyperliquid
 * fails: a dex that does not answer is asked again every five seconds, not with every call; the list of dexes and the
 * notes it does not give are served from their last good copy, with its own time — stale said in words once it is —
 * and asked again after a minute; the candles and the spot list are shared between instances. No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData, HOLE_KEEP_MS, KEEP_MS, LIST_RETRY_MS } from "../reads/market.ts";
import { digestOf, staleWords } from "../reads/receipt.ts";
import { receiptsOf } from "../reads/receipt-key.ts";
import { noteRead, untraced } from "../reads/trail.ts";
import * as weights from "../v1/budget.ts";
import { memoryCache, SHARED_FROM_MS, sharedCache } from "../v1/cache.ts";
import { KEEP, sharedReader } from "../v1/fixed.ts";
import { V1_LIMITS } from "../v1/limits.ts";
import { reserve } from "../v1/serve.ts";
import { memoryWindow } from "../v1/window.ts";
import { NOW, infoOf } from "../v1/recorded.mjs";
import { buildHostedServer } from "./hosted.ts";
import { chargedReader, serveMcp } from "./serve.ts";

/**
 * Hyperliquid on the record, its prices moved as the market moves (`market.list` on the lists, `market.book` on the book).
 * `down` — the reads that answer 500 now: a type («perpDexs») or one dex's list («metaAndAssetCtxs:xyz»); `notes` — the
 * markets' notes it gives (none on the record).
 */
function venue(market = { list: 1, book: 1 }, notes = null) {
  const asked = [];
  const down = new Set();
  const move = (px, by) => (px === null || px === undefined ? px : String(Number((Number(px) * by).toPrecision(8))));
  const fetch = async (url, init = {}) => {
    if (!/\/info$/.test(String(url))) return new Response("not a read", { status: 599 });
    const body = JSON.parse(String(init.body));
    asked.push(body);
    if (down.has(body.type) || down.has(`${body.type}:${body.dex ?? ""}`)) return new Response("down", { status: 500 });
    if (body.type === "perpConciseAnnotations" && notes) return new Response(JSON.stringify(notes), { status: 200 });
    const answer = structuredClone(infoOf(body));
    if (body.type === "metaAndAssetCtxs" && answer) for (const ctx of answer[1]) for (const key of ["markPx", "midPx", "oraclePx"]) ctx[key] = move(ctx[key], market.list);
    if (body.type === "l2Book" && answer) for (const side of answer.levels) for (const level of side) level.px = move(level.px, market.book);
    return new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } });
  };
  return { fetch, asked, market, down };
}

const KEY = { RXN_RECEIPTS: "1", RXN_RECEIPT_KEY: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") };

/**
 * One instance of rxn.gg's hosted server as `server.ts` builds it — the REST's reader over the store every instance shares,
 * the budget everyone shares with the hosted server's part inside it, the receipts with their key — on its own clock and
 * memory. `hl` — what the instance reads through instead of the shared reader as it is (a test's own).
 */
function instance({ hl: hlv, store, window, clock, through = (r) => r }) {
  const now = () => clock.now;
  const base = createHlReader({ network: "mainnet", fetch: hlv.fetch, now, budget: V1_LIMITS.weightPerMinute, reserve: 0, shared: weights.partedWeight(weights.sharedWeight(window, now)) });
  const hl = through(sharedReader({ base, cache: store, now, reserve }));
  const markets = createMarketData(hl, now);
  const reads = { hl: chargedReader(hl, () => markets.known()?.dexes.length ?? 12), markets, now };
  const own = receiptsOf(KEY);
  const shelf = new Map();
  const receipts = { verify: { hl: createHlReader({ network: "mainnet", fetch: hlv.fetch, now, budget: 1e9, reserve: 0, keep: false }), now, keys: own.keys }, signer: own.signer, pace: () => 0, shelf: { put: async (id, r) => void shelf.set(id, r), url: (id) => `https://rxn.gg/api/receipts/${id}` } };
  const deps = { on: true, server: buildHostedServer(reads, "https://rxn.gg", receipts), window, now, callerOf: (r) => r.headers.get("x-test-caller") ?? "one" };
  let id = 0;
  const call = async (name, args = {}, caller) => {
    const response = await serveMcp(new Request("https://rxn.gg/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json", ...(caller ? { "x-test-caller": caller } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } }) }), deps);
    assert.equal(response.status, 200);
    const { result } = await response.json();
    const data = result.structuredContent ?? null;
    const receipt = data?.receipt ?? null;
    return { error: result.isError === true, data, text: result.content[0].text, receipt, whole: receipt ? shelf.get(receipt.full.split("/").pop()) : null };
  };
  return { call, markets };
}

/** Two instances on one store and one window, each on its own clock. */
function production({ market, notes } = {}) {
  const hl = venue(market, notes);
  const store = memoryCache(300);
  const window = memoryWindow();
  const a = { now: NOW };
  const b = { now: NOW };
  return { hl, store, window, one: instance({ hl, store, window, clock: a }), two: instance({ hl, store, window, clock: b }), a, b, asked: (type, dex) => hl.asked.filter((x) => x.type === type && (dex === undefined || (x.dex ?? "") === dex)).length };
}

/** Every read a whole receipt lists, with how long before the answer Hyperliquid gave it. */
const agesOf = (whole) => whole.reads.map((r) => [r.request.type, (Date.parse(whole.servedAt) - Date.parse(r.readAt)) / 1000]);

const ORDER_TOOLS = [
  ["get_market", { coin: "BTC" }],
  ["size_for_risk", { coin: "BTC", side: "long", stop: 100_000, riskUsd: 50 }],
  ["preview_order", { coin: "BTC", side: "long", marginUsd: 50, leverage: 3 }],
];

test("444 s after the first answer, the receipts of get_market, size_for_risk and preview_order stand on reads less than a minute old — none stale", async () => {
  const p = production();
  for (const [name, args] of ORDER_TOOLS) assert.equal((await p.one.call(name, args)).error, false, name);
  /* 7 min 24 s on — the gap of the receipts that were 444 s old: the list of dexes and the notes are read again too. */
  p.a.now = NOW + 444_000;
  for (const [name, args] of ORDER_TOOLS) {
    const r = await p.one.call(name, args);
    assert.equal(r.error, false, `${name}: ${r.text.slice(0, 200)}`);
    assert.equal(r.receipt.fresh.stale, false, name);
    assert.ok(r.receipt.fresh.ageSeconds < KEEP_MS / 1000, `${name}: ${r.receipt.fresh.ageSeconds} s`);
    for (const [type, age] of agesOf(r.whole)) assert.ok(age < KEEP_MS / 1000, `${name}: ${type} ${age} s old`);
    assert.equal(r.data.stale, undefined, name);
  }
  assert.deepEqual([p.asked("perpDexs"), p.asked("perpConciseAnnotations")], [2, 2], "read again with the market's list, once");
});

test("two instances, ten minutes of calls — no receipt stale, no read a minute old, and every list read once a minute for both", async () => {
  const p = production();
  let worst = 0;
  let stale = 0;
  /* Every 7 s on one instance and every 11 s on the other, each on its own clock; the market moving all the while. */
  for (let t = 0; t <= 600_000; t += 1_000) {
    p.hl.market.list = 1 + t / 1e7;
    for (const [inst, clock, every] of [[p.one, p.a, 7_000], [p.two, p.b, 11_000]]) {
      if (t % every !== 0) continue;
      clock.now = NOW + t;
      const r = await inst.call("get_market", { coin: "BTC" }, `caller-${t % 3}`);
      assert.equal(r.error, false, r.text.slice(0, 200));
      if (r.receipt.fresh.stale) stale += 1;
      worst = Math.max(worst, ...agesOf(r.whole).map(([, age]) => age));
    }
  }
  assert.equal(stale, 0);
  assert.ok(worst < KEEP_MS / 1000, `the oldest read an answer stood on: ${worst} s`);
  /* Hyperliquid's weight: the market's list, the list of dexes and the notes — each about once a minute, for both. */
  for (const [type, dex] of [["metaAndAssetCtxs", ""], ["perpDexs"], ["perpConciseAnnotations"]]) {
    const reads = p.asked(type, dex);
    assert.ok(reads >= 10 && reads <= 12, `${type}: ${reads} reads in ten minutes`);
  }
  assert.equal(KEEP.perpDexs, KEEP_MS);
  assert.equal(KEEP.perpConciseAnnotations, KEEP_MS);
});

test("a copy in the store an earlier build kept for ten minutes is not taken past its minute", async () => {
  const p = production();
  /* What the store holds just after a release: the list of dexes and the notes read five minutes ago, kept ten. */
  for (const type of ["perpDexs", "perpConciseAnnotations"]) await p.store.set(`hl:${type}`, JSON.stringify({ at: NOW - 300_000, answer: infoOf({ type }) }), 600_000, NOW - 300_000);
  const r = await p.one.call("get_market", { coin: "BTC" });
  assert.equal(r.receipt.fresh.stale, false);
  assert.equal(r.receipt.fresh.ageSeconds, 0);
  assert.deepEqual([p.asked("perpDexs"), p.asked("perpConciseAnnotations")], [1, 1], "read again from Hyperliquid");
});

test("an answer its receipt calls stale opens with words saying so — first, in the text the model reads, under the digest", async () => {
  /* A read the server could not make afresh: one the answer stands on was given five minutes ago. */
  const hl = venue();
  const clock = { now: NOW };
  const old = (shared) => ({
    ...shared,
    async info(body, signal, protective) {
      const answer = await untraced(() => shared.info(body, signal, protective));
      noteRead(body, (body?.type === "perpDexs" ? clock.now - 300_000 : clock.now), body?.type === "perpDexs");
      return answer;
    },
  });
  const p = instance({ hl, store: memoryCache(300), window: memoryWindow(), clock, through: old });
  const r = await p.call("get_market", { coin: "BTC" });
  assert.equal(r.error, false);
  assert.equal(r.receipt.fresh.stale, true);
  assert.equal(Object.keys(r.data)[0], "stale", "the first thing said");
  assert.ok(r.text.startsWith('{"stale":"These figures are 300 s old: Hyperliquid gave the oldest of them at 14:55:00 UTC, and this answer is held to 120 s.'), r.text.slice(0, 160));
  assert.match(r.data.stale, /Do not act on them/);
  assert.equal(r.data.stale, staleWords(r.receipt));
  /* The words are part of the answer its receipt signs: the digest is recounted with them. */
  const { receipt, ...answer } = r.data;
  assert.equal(digestOf(answer), receipt.digest);
});

test("an order is priced at the book read for it — a list's middle a minute old is neither its entry nor what its slippage counts from", async () => {
  /* The list lags the book by 0.8 %: what a minute of a moving market does. */
  const { one, asked } = production({ market: { list: 0.992, book: 1 } });
  const market = await one.call("get_market", { coin: "BTC" });
  const book = market.data.price;
  assert.ok(Math.abs(market.data.mark / book - 0.992) < 1e-4, "the list's mark lags the book");
  const p = await one.call("preview_order", { coin: "BTC", side: "long", marginUsd: 100, leverage: 5 }, "p");
  assert.equal(p.error, false, p.text.slice(0, 200));
  assert.ok(Math.abs(p.data.quote.entry / book - 1) < 1e-4, `entry ${p.data.quote.entry} at the book's ${book}`);
  assert.ok(p.data.fullPrice.slippage.bps < 5, `slippage ${p.data.fullPrice.slippage.bps} bps on a deep book`);
  const q = await one.call("quote_order", { coin: "BTC", side: "long", marginUsd: 100, leverage: 5 }, "q");
  assert.ok(Math.abs(q.data.entry / book - 1) < 1e-4, `quote entry ${q.data.entry}`);
  const books = asked("l2Book");
  const s = await one.call("size_for_risk", { coin: "BTC", side: "long", stop: book * 0.98, riskUsd: 40 }, "s");
  assert.ok(Math.abs(s.data.entry / book - 1) < 1e-4, `size entry ${s.data.entry}`);
  assert.ok(s.whole.reads.some((x) => x.request.type === "l2Book"), "the book it was priced at is in its receipt");
  assert.ok(asked("l2Book") <= books + 1, "one book read at most: two seconds' copy is shared");
  /* An entry the caller names is the caller's, and no book is read for it. */
  const named = await one.call("size_for_risk", { coin: "BTC", side: "long", stop: 90_000, riskUsd: 40, entry: 95_000 }, "n");
  assert.equal(named.data.entry, 95_000);
});

/** A read in a whole receipt by its type. */
const lineOf = (whole, type) => whole.reads.find((r) => r.request.type === type);

test("a HIP-3 dex down — the reading with its hole is shared five seconds from when it was put together, so the dex is asked again every five seconds, not with every call", async () => {
  /* Two instances on one store: the second puts its reading together from the first's copies, 30 s old. */
  const p = production();
  p.hl.down.add("metaAndAssetCtxs:xyz");
  await p.one.markets.read();
  const before = p.asked("metaAndAssetCtxs", "xyz");
  const reads = [];
  for (let t = 30_000; t < 60_000; t += 1_000) {
    p.b.now = NOW + t;
    const data = await p.two.markets.read();
    assert.deepEqual(data.unanswered, ["xyz"], "the hole is said");
    assert.equal(data.at, NOW, "dated by the copies it was made of");
    reads.push(p.asked("metaAndAssetCtxs", "xyz") - before);
  }
  /* Ten calls a second apart: asked at 30 s and 35 s — as before the lists were kept a minute — not ten times. */
  assert.equal(reads[9], 2, `ten calls: ${reads[9]} reads of the dex that is down`);
  assert.equal(reads.at(-1), 30_000 / HOLE_KEEP_MS, `thirty calls: ${reads.at(-1)} reads`);
  /* The other dexes came from the store: the hole costs its own dex's read, 20 of weight, every five seconds at most. */
  assert.equal(p.asked("metaAndAssetCtxs", ""), 1);
});

test("the candles and the spot list reach the store every instance shares, as the lists do — kept ten seconds from Hyperliquid's answer, not one millisecond short of being shared", async () => {
  const clock = { now: NOW };
  const asked = [];
  /* Hyperliquid answers 150 ms after it is asked: what is left of a read's ten seconds is less than ten seconds. */
  const fetch = async (url, init) => {
    const body = JSON.parse(String(init.body));
    asked.push(body.type);
    await null;
    clock.now += 150;
    return new Response(JSON.stringify(infoOf(body)), { status: 200 });
  };
  const redis = new Map();
  const sent = [];
  const call = async (command) => {
    sent.push(command.map(String));
    if (command[0] === "GET") return redis.get(command[1]) ?? null;
    if (command[0] === "SET") redis.set(command[1], command[2]);
    return "OK";
  };
  const now = () => clock.now;
  const make = () => sharedReader({ base: createHlReader({ network: "mainnet", fetch, now, budget: 1e9, reserve: 0 }), cache: sharedCache(call, "p:", memoryCache(300)), now });
  const [one, two] = [make(), make()];
  const candles = { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: NOW - 24 * 3_600_000, endTime: NOW } };
  const given = [];
  for (const body of [candles, { type: "spotMetaAndAssetCtxs" }]) {
    given.push(clock.now);
    await one.info(body);
    clock.now += 1_000;
    await two.info(body);
  }
  assert.deepEqual(asked, ["candleSnapshot", "spotMetaAndAssetCtxs"], "the second instance took the first's copies");
  const sets = sent.filter((c) => c[0] === "SET");
  assert.deepEqual(sets.map((c) => c[1]), ["p:hl:candles:BTC:1h", "p:hl:spotMetaAndAssetCtxs"]);
  sets.forEach((c, i) => {
    const px = Number(c[4]);
    assert.ok(px < KEEP.candleSnapshot && px > KEEP.candleSnapshot - 1_000, `kept ${px} ms more: its ten seconds from Hyperliquid's answer`);
    assert.equal(Number(c[2].slice(0, c[2].indexOf("|"))), given[i] + KEEP.candleSnapshot, "the copy says until when: ten seconds from when Hyperliquid was asked");
  });
  assert.ok(KEEP.candleSnapshot >= SHARED_FROM_MS && KEEP.spotMetaAndAssetCtxs >= SHARED_FROM_MS);
});

test("the list of dexes down — answers go on from its last good copy, with the time Hyperliquid gave it; past two minutes the receipt is stale and the words say so; it is asked again once a minute, not with every call", async () => {
  const p = production();
  assert.equal((await p.one.call("get_market", { coin: "BTC" })).error, false);
  p.hl.down.add("perpDexs");
  /* A dex down too: the readings are put together every five seconds — each would ask the list again, were it not held back. */
  p.hl.down.add("metaAndAssetCtxs:xyz");
  const asks = [];
  let first = null;
  let stale = null;
  for (let t = 61_000; t <= 180_000; t += 1_000) {
    p.a.now = NOW + t;
    const r = await p.one.call("get_market", { coin: "BTC" }, `caller-${(t / 1_000) % 5}`);
    assert.equal(r.error, false, `${t}: ${r.text.slice(0, 200)}`);
    const line = lineOf(r.whole, "perpDexs");
    assert.equal(Date.parse(line.readAt), NOW, "the copy's own time");
    assert.equal(line.cached, true);
    if (!first) first = r;
    if (!stale && r.receipt.fresh.stale) stale = { t, r };
    asks.push(p.asked("perpDexs"));
  }
  assert.equal(first.receipt.fresh.stale, false, "61 s old: within the two minutes");
  assert.equal(first.data.stale, undefined);
  assert.equal(stale?.t, 121_000, "stale from the moment the copy is past two minutes");
  assert.ok(stale.r.text.startsWith('{"stale":"These figures are 121 s old: Hyperliquid gave the oldest of them at 15:00:00 UTC'), stale.r.text.slice(0, 120));
  /* Asked at 61 s and at 121 s: once a minute while it is down — the same weight as when it answers. */
  assert.equal(asks.at(-1) - 1, 120_000 / LIST_RETRY_MS);
  /* Back: the next ask gives a fresh list, and the answers are fresh again. */
  p.hl.down.clear();
  p.a.now = NOW + 181_000;
  const back = await p.one.call("get_market", { coin: "BTC" }, "back");
  assert.equal(back.receipt.fresh.stale, false);
  assert.equal(lineOf(back.whole, "perpDexs").cached, false);
});

test("the list of dexes down on an instance that never had it — the answer fails as before, and the list is asked again every five seconds, not with every call", async () => {
  const p = production();
  p.hl.down.add("perpDexs");
  for (let t = 0; t < 20_000; t += 1_000) {
    p.a.now = NOW + t;
    const r = await p.one.call("get_market", { coin: "BTC" }, `caller-${(t / 1_000) % 5}`);
    assert.equal(r.error, true);
    assert.match(r.text, /Hyperliquid answered 500/);
  }
  assert.equal(p.asked("perpDexs"), 20_000 / HOLE_KEEP_MS);
});

test("the markets' notes down — the last good notes serve, with their own time: a market keeps its name for the minute; with none yet, the reading is a hole and asks again in five seconds", async () => {
  const notes = [["BTC", { category: "crypto", displayName: "Bitcoin", keywords: ["bitcoin"] }]];
  const p = production({ notes });
  assert.equal((await p.one.call("get_market", { coin: "BTC" })).data.name, "Bitcoin");
  p.hl.down.add("perpConciseAnnotations");
  p.a.now = NOW + 61_000;
  const r = await p.one.call("get_market", { coin: "BTC" });
  assert.equal(r.error, false);
  assert.equal(r.data.name, "Bitcoin", "not gone for a minute");
  const line = lineOf(r.whole, "perpConciseAnnotations");
  assert.deepEqual([Date.parse(line.readAt), line.cached], [NOW, true], "the copy, with Hyperliquid's own time");

  /* None yet: an instance whose first notes did not come. */
  const q = production({ notes });
  q.hl.down.add("perpConciseAnnotations");
  assert.equal((await q.one.markets.read()).notes.BTC, undefined);
  q.hl.down.clear();
  q.a.now = NOW + 3_000;
  assert.equal((await q.one.markets.read()).notes.BTC, undefined, "the same reading, three seconds on");
  q.a.now = NOW + HOLE_KEEP_MS;
  assert.equal((await q.one.markets.read()).notes.BTC?.displayName, "Bitcoin", "asked again in five seconds, not a minute");
  assert.equal(q.asked("metaAndAssetCtxs", ""), 1, "the dexes' lists came from the store: the hole cost the notes' read alone");
});
