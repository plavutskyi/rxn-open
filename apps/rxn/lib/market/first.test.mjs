import { test } from "node:test";
import assert from "node:assert/strict";

import { CHART_PAGE, candleBody, createFirstReader, FIRST_CHARTS, FIRST_BUDGET, FIRST_CACHE, FIRST_KEEP_MS, FIRST_PATH, FIRST_STALE_MS, firstAskOf, frameResolution } from "./first.ts";
import { createInfoGate, FIRST_WAIT_MS, keyOf } from "./info.ts";
import { EARLY_KEY, earlyScript } from "./early.ts";

/**
 * A trading page's first screen (`first.ts`): read once on RXN's server for every visitor of the moment, and kept by the
 * page's reader of `/info` as the venue's own answers — so the market list, the chart and the spot find them there in
 * the first moment, and ask the venue for nothing they already hold.
 */

const INFO = "https://api.hyperliquid.xyz/info";
const HOUR = 3_600_000;

function venue() {
  const asked = [];
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    if (body.type === "spotMetaAndAssetCtxs") return new Response(JSON.stringify(SPOT), { status: 200 });
    // The venue's lists: its own perps, the HIP-3 dexes it names and xyz's markets.
    if (body.type === "metaAndAssetCtxs" && !body.dex) return new Response(JSON.stringify([{ universe: [{ name: "BTC" }, { name: "ETH" }] }, []]), { status: 200 });
    if (body.type === "metaAndAssetCtxs" && body.dex === "xyz") return new Response(JSON.stringify([{ universe: [{ name: "xyz:TSLA" }] }, []]), { status: 200 });
    if (body.type === "perpDexs") return new Response(JSON.stringify([null, { name: "xyz" }]), { status: 200 });
    return new Response(JSON.stringify({ answer: body.type, coin: body.req?.coin ?? null }), { status: 200 });
  };
  return { asked, fetch };
}

/** A spot list in the venue's shape: USDC (0), HYPE (150) and PURR (1); HYPE/USDC trades most. */
const SPOT = [
  {
    tokens: [
      { name: "USDC", index: 0, szDecimals: 8, weiDecimals: 8, isCanonical: true, tokenId: "0x1", evmContract: null, fullName: null },
      { name: "PURR", index: 1, szDecimals: 0, weiDecimals: 5, isCanonical: true, tokenId: "0x2", evmContract: null, fullName: null },
      { name: "HYPE", index: 150, szDecimals: 2, weiDecimals: 8, isCanonical: true, tokenId: "0x3", evmContract: null, fullName: "Hyperliquid" },
    ],
    universe: [
      { tokens: [1, 0], name: "PURR/USDC", index: 0, isCanonical: true },
      { tokens: [150, 0], name: "@107", index: 107, isCanonical: true },
    ],
  },
  [
    { coin: "PURR/USDC", markPx: "0.2", midPx: "0.2", prevDayPx: "0.2", dayNtlVlm: "2000000", circulatingSupply: "1", totalSupply: "1" },
    { coin: "@107", markPx: "40", midPx: "40", prevDayPx: "39", dayNtlVlm: "90000000", circulatingSupply: "1", totalSupply: "1" },
  ],
];

test("the page's ask is read from its address, and nothing else is", () => {
  assert.deepEqual(firstAskOf(new URLSearchParams("p=trade&c=BTC&i=1h")), { page: "trade", coin: "BTC", frame: "1h" });
  assert.deepEqual(firstAskOf(new URLSearchParams("p=trade&c=xyz:TSLA")), { page: "trade", coin: "xyz:TSLA", frame: null });
  assert.deepEqual(firstAskOf(new URLSearchParams("p=lists")), { page: "lists", coin: null, frame: null });
  assert.equal(firstAskOf(new URLSearchParams("p=admin")), null);
  assert.equal(firstAskOf(new URLSearchParams("p=trade&c=<script>")), null);
  assert.equal(firstAskOf(new URLSearchParams("p=trade&i=1s")), null);
  assert.equal(FIRST_PATH, "/api/market/first");
  assert.match(FIRST_CACHE, /s-maxage=2/);
});

test("the chart's first page is asked for as the chart asks for it: its interval, 1 500 bars up to now", () => {
  const now = 1_764_000_123_456;
  assert.deepEqual(candleBody("BTC", "1h", now), { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: now - CHART_PAGE * HOUR, endTime: now } });
  assert.equal(candleBody("BTC", "1D", now).req.interval, "1d");
  assert.equal(candleBody("BTC", null, now), null);
  assert.equal(frameResolution("1W"), null);
  // The same window is the same read for the page's reader: it finds the server's answer under its own key.
  const chart = { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: now + 5_000 - CHART_PAGE * HOUR, endTime: now + 5_000 } };
  assert.equal(keyOf(INFO, chart), keyOf(INFO, candleBody("BTC", "1h", now)));
});

test("the terminal's first screen: its markets, its dex's markets and its chart, read at once", async () => {
  const v = venue();
  const reader = createFirstReader({ infoUrl: INFO, fetch: v.fetch, now: () => 1_764_000_000_000 });
  const { reads } = await reader.answer({ page: "trade", coin: "xyz:TSLA", frame: "15m" });
  assert.deepEqual(v.asked.map((b) => b.dex ?? b.req?.coin ?? b.type), ["metaAndAssetCtxs", "perpDexs", "xyz", "xyz:TSLA"], "the dexes the venue names are read to know xyz is one");
  assert.equal(reads.length, 3);
  for (const r of reads) {
    assert.equal(r.url, INFO);
    assert.equal(typeof r.text, "string");
    assert.equal(r.at, 1_764_000_000_000);
  }
});

test("the spot market's chart is its pair's: the one the address names, else the most traded", async () => {
  const v = venue();
  const reader = createFirstReader({ infoUrl: INFO, fetch: v.fetch, now: () => 1_764_000_000_000 });
  const { reads } = await reader.answer({ page: "spot", coin: null, frame: "1h" });
  assert.equal(reads.at(-1).body.req.coin, "@107");
  const named = await reader.answer({ page: "spot", coin: "PURR", frame: "1h" });
  assert.equal(named.reads.at(-1).body.req.coin, "PURR/USDC");
});

test("every visitor of a moment shares one read, and an instance stays inside its budget", async () => {
  let t = 1_764_000_000_000;
  const v = venue();
  const reader = createFirstReader({ infoUrl: INFO, fetch: v.fetch, now: () => t });
  await Promise.all([reader.answer({ page: "trade", coin: "BTC", frame: "1h" }), reader.answer({ page: "trade", coin: "BTC", frame: "1h" })]);
  assert.equal(v.asked.length, 2);
  t += FIRST_KEEP_MS + 1;
  await reader.answer({ page: "trade", coin: "BTC", frame: "1h" });
  assert.equal(v.asked.length, 4);
  // Past the budget: the last answers kept, the venue asked nothing more.
  while (reader.spent() + 50 <= FIRST_BUDGET) {
    t += FIRST_KEEP_MS + 1;
    await reader.answer({ page: "trade", coin: "BTC", frame: "1h" });
  }
  const before = v.asked.length;
  t += FIRST_KEEP_MS + 1;
  const late = await reader.answer({ page: "trade", coin: "BTC", frame: "1h" });
  assert.ok(v.asked.length - before <= 1);
  assert.ok(reader.spent() <= FIRST_BUDGET);
  assert.ok(late.reads.length >= 1);
  // A kept answer too old for the page to take is not sent: past the budget and that age, the answer is empty.
  t += FIRST_STALE_MS;
  const old = await reader.answer({ page: "trade", coin: "BTC", frame: "1h" });
  assert.ok(old.reads.every((r) => t - r.at < FIRST_STALE_MS));
});

test("a venue that fails is left out of the answer, never an error", async () => {
  const reader = createFirstReader({ infoUrl: INFO, fetch: async () => new Response("busy", { status: 429 }), now: () => 1 });
  assert.deepEqual(await reader.answer({ page: "desk", coin: null, frame: null }), { reads: [] });
});

test("the page's reader keeps the first screen as the venue's answers: the list and the chart ask nothing", async () => {
  const t = 1_764_000_123_456;
  const asked = [];
  const fetch = async (_url, init) => {
    asked.push(JSON.parse(init.body).type);
    return new Response(JSON.stringify(["from the venue"]), { status: 200 });
  };
  const candles = candleBody("BTC", "1h", t - 1_000);
  const first = Promise.resolve({ reads: [
    { url: INFO, body: { type: "metaAndAssetCtxs" }, at: t - 1_000, text: '["meta"]' },
    { url: INFO, body: candles, at: t - 1_000, text: '["candles"]' },
    { url: "https://elsewhere.example/info", body: { type: "perpDexs" }, at: t, text: '["not the venue"]' },
  ] });
  const gate = createInfoGate({ fetch, now: () => t, sleep: async () => {}, first: [first] });
  assert.equal((await gate.ask(INFO, JSON.stringify({ type: "metaAndAssetCtxs" }))).text, '["meta"]');
  const chart = { type: "candleSnapshot", req: { coin: "BTC", interval: "1h", startTime: t - CHART_PAGE * HOUR, endTime: t } };
  assert.equal((await gate.ask(INFO, JSON.stringify(chart))).text, '["candles"]');
  // An address that is not the venue's is never taken; a read asked fresh is never an answer kept.
  assert.equal((await gate.ask(INFO, JSON.stringify({ type: "perpDexs" }))).text, '["from the venue"]');
  assert.equal((await gate.ask(INFO, JSON.stringify({ type: "metaAndAssetCtxs" }), undefined, "fresh")).text, '["from the venue"]');
  assert.deepEqual(asked, ["perpDexs", "metaAndAssetCtxs"]);
});

test("a list waits for the first screen while it comes — and no longer than its patience", async () => {
  const asked = [];
  const fetch = async (_url, init) => {
    asked.push(JSON.parse(init.body).type);
    return new Response('["venue"]', { status: 200 });
  };
  let arrive;
  const first = new Promise((resolve) => (arrive = resolve));
  const gate = createInfoGate({ fetch, first: [first], firstWait: 1_000 });
  const reading = gate.ask(INFO, JSON.stringify({ type: "metaAndAssetCtxs" }));
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(asked, []);
  arrive({ reads: [{ url: INFO, body: { type: "metaAndAssetCtxs" }, at: Date.now(), text: '["server"]' }] });
  assert.equal((await reading).text, '["server"]');
  assert.deepEqual(asked, []);

  const never = new Promise(() => {});
  const patient = createInfoGate({ fetch, first: [never], firstWait: 30 });
  assert.equal((await patient.ask(INFO, JSON.stringify({ type: "perpDexs" }))).text, '["venue"]');
  assert.deepEqual(asked, ["perpDexs"]);
  assert.ok(FIRST_WAIT_MS <= 1_500);
});

test("the page's first script asks for its first screen and opens the sockets, and is plain script", () => {
  const script = earlyScript({ page: "trade", socket: "wss://api.hyperliquid.xyz/ws", sockets: 2, wide: 900 });
  assert.ok(script.includes(EARLY_KEY));
  assert.ok(script.includes('"/api/market/first"'));
  assert.ok(script.includes('"wss://api.hyperliquid.xyz/ws"'));
  assert.doesNotThrow(() => new Function(script));

  // Run in a stand-in window: the terminal on ETH at 5m, as the person left the chart.
  const fetched = [];
  const opened = [];
  const window = {
    innerWidth: 1440,
    localStorage: { getItem: (k) => (k === "rxn.chart.v1" ? JSON.stringify({ trade: { frame: "5m" } }) : null) },
  };
  class WebSocket {
    constructor(url) {
      this.url = url;
      opened.push(url);
    }
    addEventListener() {}
    close() {}
  }
  const fetch = (url) => {
    fetched.push(url);
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ reads: [] }) });
  };
  const location = { search: "?market=ETH", pathname: "/trade" };
  new Function("window", "fetch", "WebSocket", "location", "setTimeout", "URLSearchParams", script)(window, fetch, WebSocket, location, () => 0, URLSearchParams);
  assert.deepEqual(fetched, ["/api/market/first?p=trade&c=ETH&i=5m", "/api/market/first?p=lists"]);
  assert.equal(opened.length, 2);
  assert.equal(window[EARLY_KEY].first.length, 2);
});

test("the desk's first screen: its lists and the candles of the charts in sight; one chart's page alone", async () => {
  assert.deepEqual(firstAskOf(new URLSearchParams("p=desk&k=BTC@5m,BTC@1h,xyz:TSLA@1D")).charts, [{ coin: "BTC", frame: "5m" }, { coin: "BTC", frame: "1h" }, { coin: "xyz:TSLA", frame: "1D" }]);
  assert.equal(firstAskOf(new URLSearchParams(`p=desk&k=${Array.from({ length: FIRST_CHARTS + 1 }, (_, i) => `C${i}@1m`).join(",")}`)), null);
  assert.equal(firstAskOf(new URLSearchParams("p=desk&k=BTC@1s")), null);
  assert.equal(firstAskOf(new URLSearchParams("p=candles&c=BTC")), null);
  const v = venue();
  const reader = createFirstReader({ infoUrl: INFO, fetch: v.fetch, now: () => 1_764_000_123_456 });
  const desk = await reader.answer({ page: "desk", coin: null, frame: null, charts: [{ coin: "BTC", frame: "5m" }, { coin: "xyz:TSLA", frame: "1h" }] });
  assert.deepEqual(desk.reads.map((r) => r.body.req?.coin ?? r.body.dex ?? r.body.type).sort(), ["BTC", "metaAndAssetCtxs", "spotMetaAndAssetCtxs", "xyz", "xyz:TSLA"]);
  const one = await reader.answer({ page: "candles", coin: "ETH", frame: "15m" });
  assert.deepEqual(one.reads.map((r) => r.body.req.coin), ["ETH"]);
});

test("the instances share one budget: a read the shared minute refuses is the kept one, or none", async () => {
  let t = 1_764_000_123_456;
  const v = venue();
  let open = true;
  const shared = { take: async () => { if (!open) throw new Error("spent"); } };
  const reader = createFirstReader({ infoUrl: INFO, fetch: v.fetch, now: () => t, shared });
  await reader.answer({ page: "candles", coin: "BTC", frame: "1h" });
  assert.equal(v.asked.length, 2, "the markets' list (to know BTC is listed) and the page");
  open = false;
  t += FIRST_KEEP_MS + 1;
  const kept = await reader.answer({ page: "candles", coin: "BTC", frame: "1h" });
  assert.equal(v.asked.length, 2, "the venue is not asked past the shared budget");
  assert.equal(kept.reads.length, 1, "the answer kept a moment ago");
  t += FIRST_STALE_MS;
  assert.deepEqual((await reader.answer({ page: "candles", coin: "BTC", frame: "1h" })).reads, []);
});

test("the desk's first script reads its layout: the charts of the page in sight, by perp and interval", () => {
  const script = earlyScript({ page: "desk", socket: "wss://api.hyperliquid.xyz/ws", sockets: 1, wide: 900 });
  const run = (desk) => {
    const fetched = [];
    const window = { innerWidth: 1440, localStorage: { getItem: (k) => (k === "rxn.desk.v1" ? (desk ? JSON.stringify(desk) : null) : null) } };
    class WebSocket { constructor(url) { this.url = url; } addEventListener() {} close() {} }
    const fetch = (url) => (fetched.push(decodeURIComponent(url)), Promise.resolve({ ok: true, json: () => Promise.resolve({ reads: [] }) }));
    new Function("window", "fetch", "WebSocket", "location", "setTimeout", "URLSearchParams", script)(window, fetch, WebSocket, { search: "", pathname: "/desk" }, () => 0, URLSearchParams);
    return fetched;
  };
  // A first visit: the one chart a first visit opens.
  assert.deepEqual(run(null), ["/api/market/first?p=desk&k=BTC@1m"]);
  const chart = (id, coin, frame, dex) => ({ id, type: "chart", instrument: { coin, kind: "perp", ...(dex ? { dex } : {}) }, settings: { frame } });
  const desk = {
    active: "p1",
    windows: { a: chart("a", "BTC", "5m"), b: chart("b", "BTC", "1d"), c: chart("c", "TSLA", "1h", "xyz"), d: { id: "d", type: "dom", instrument: { coin: "BTC", kind: "perp" }, settings: {} }, e: chart("e", "ETH", "1m") },
    pages: [
      { id: "p1", root: { kind: "split", children: [{ kind: "tabs", windows: ["a"], active: "a" }, { kind: "tabs", windows: ["b", "d"], active: "b" }, { kind: "tabs", windows: ["d"], active: "d" }] }, floats: [{ tabs: { kind: "tabs", windows: ["c"], active: "c" } }] },
      { id: "p2", root: { kind: "tabs", windows: ["e"], active: "e" }, floats: [] },
    ],
  };
  assert.deepEqual(run(desk), ["/api/market/first?p=desk&k=BTC@5m,BTC@1D,xyz:TSLA@1h"]);
});

test("candles for a market the venue does not list cost nothing; a venue's refusal is kept a moment, not asked again", async () => {
  const t = 1_764_000_123_456;
  const v = venue();
  const reader = createFirstReader({ infoUrl: INFO, fetch: v.fetch, now: () => t });
  const made = await reader.answer({ page: "desk", coin: null, frame: null, charts: [{ coin: "NOPE", frame: "5m" }, { coin: "zzz:FAKE", frame: "1h" }, { coin: "xyz:NOPE", frame: "1h" }] });
  assert.deepEqual(made.reads.map((r) => r.body.dex ?? r.body.type).sort(), ["metaAndAssetCtxs", "spotMetaAndAssetCtxs", "xyz"], "the lists only (xyz is a dex the venue names)");
  assert.ok(!v.asked.some((b) => b.type === "candleSnapshot"), "no candles read for markets that do not exist");
  assert.ok(!v.asked.some((b) => b.dex === "zzz"), "no list read for a dex the venue does not name");
  assert.deepEqual((await reader.answer({ page: "candles", coin: "@999", frame: "1h" })).reads, [], "a spot pair the list does not hold");
  // A refusal: kept as nothing for a moment — the next visitors hear none, the minute is not spent again.
  let asked = 0;
  const busy = createFirstReader({ infoUrl: INFO, fetch: async () => (asked++, new Response("busy", { status: 429 })), now: () => t });
  await busy.answer({ page: "candles", coin: "BTC", frame: "1h" });
  const after = asked;
  await busy.answer({ page: "candles", coin: "BTC", frame: "1h" });
  assert.equal(asked, after, "asked again within the moment");
  // Weight the shared minute refused is not counted as spent here.
  const shared = { take: async () => { throw new Error("spent"); } };
  const refused = createFirstReader({ infoUrl: INFO, fetch: v.fetch, now: () => t, shared });
  await refused.answer({ page: "trade", coin: "BTC", frame: "1h" });
  assert.equal(refused.spent(), 0);
});
