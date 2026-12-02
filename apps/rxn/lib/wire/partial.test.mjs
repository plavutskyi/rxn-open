/**
 * What the line beside the chart says when the wire is read whole, read in part, and not read at all — through
 * the terminal's own route (`/api/wire`, `serveWire`) on recorded Hyperliquid answers, then the page's reading of its
 * answer (`lineStateOf`). The line is always the freshest fact read: a source that did not answer is a quiet mark beside
 * it, and «nothing new» stays calm with the same mark; only when no source was read does the line say it could not read.
 * No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { createHlReader } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { partedWeight, sharedWeight } from "../v1/budget.ts";
import { memoryCache } from "../v1/cache.ts";
import { sharedReader } from "../v1/fixed.ts";
import { reserve } from "../v1/serve.ts";
import { memoryWindow } from "../v1/window.ts";
import { NOW, recordedHyperliquid } from "../v1/recorded.mjs";
import { newsItems } from "../calendar/wire.ts";
import { serveWire } from "./serve.ts";
import { lineStateOf, noneRead, WIRE_STALE_MS } from "./line.ts";
import { sourcesOf, wireExtrasOf } from "./server.ts";

/**
 * The route as a deployment runs it, on a venue whose `down` reads fail (Hyperliquid answering 500), whose `quiet` reads
 * answer an empty list (read, and nothing in it), and with `extras` — the news store and the editor's log, or none (a
 * copy of the code without them).
 */
function route({ down = [], quiet = [], extras = null } = {}) {
  const venue = recordedHyperliquid();
  const fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (down.includes(body.type)) return new Response("down", { status: 500 });
    if (quiet.includes(body.type)) return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    return venue.fetch(url, init);
  };
  const now = () => NOW;
  const window = memoryWindow();
  const shared = sharedWeight(window, now, 600);
  const base = createHlReader({ network: "mainnet", fetch, now, budget: 1e9, reserve: 0, shared: partedWeight(shared) });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const deps = { on: true, now, window, budget: { shared: window, local: memoryWindow(), own: () => shared.own(), alone: () => shared.alone() }, callerOf: () => "one", reads: { hl, markets: createMarketData(hl, now), now, keep: memoryCache(), extras } };
  /** The page's entry for a market, as `lib/wire/client.ts` keeps it once the answer came. */
  return async (coin) => {
    const response = await serveWire(new Request(`https://rxn.gg/api/wire?coin=${encodeURIComponent(coin)}&lang=en`), deps);
    assert.equal(response.status, 200);
    const answer = await response.json();
    return { answer, state: lineStateOf({ at: NOW, status: "ready", answer }, NOW) };
  };
}

/** The news store with one live article about the market, and the editor's log answering. */
const newsOf = (title) => ({ parts: ["news", "filings"], items: async (coin, at) => ({ items: newsItems([{ slug: "btc-day", title, published: new Date(at - 3_600_000).toISOString(), market: coin, author: "RXN Data Desk" }], coin, at), unread: [] }) });
/** The news store and the editor's log both down. */
const extrasDown = { parts: ["news", "filings"], items: async () => Promise.reject(new Error("down")) };
const SLOW = ["candleSnapshot", "fundingHistory"];

test("every source read: the line is the fact, with no mark", async () => {
  const { answer, state } = await route({ extras: newsOf("Bitcoin's day") })("BTC");
  assert.deepEqual(answer.unread, []);
  assert.deepEqual(answer.asked, ["listing", "funding", "news", "filings"], "the parts asked of a source that can fail");
  assert.equal(state.kind, "item");
  assert.equal(state.item.id, answer.line, "the wire's own line");
  assert.deepEqual(answer.items.map((i) => i.kind).sort(), ["funding", "news"]);
  assert.equal(state.partly, false);
});

test("a part not read: the line is still the fact read, the hole a quiet mark beside it — never «could not read» in its place", async () => {
  /* The news store and the editor's log down, Hyperliquid read: its funding record is the line. */
  const extras = await route({ extras: extrasDown })("BTC");
  assert.deepEqual([...extras.answer.unread].sort(), ["filings", "news"]);
  assert.equal(extras.state.kind, "item");
  assert.equal(extras.state.item.kind, "funding");
  assert.equal(extras.state.partly, true);
  /* The editor's log down, the article read: the article stands among the facts, and the line is a fact. */
  const filings = await route({ extras: { items: async (coin, at) => ({ ...(await newsOf("Bitcoin's day").items(coin, at)), unread: ["filings"] }) } })("BTC");
  assert.deepEqual(filings.answer.unread, ["filings"]);
  assert.ok(filings.answer.items.some((i) => i.kind === "news"));
  assert.equal(filings.state.kind, "item");
  assert.equal(filings.state.partly, true);
  /* Hyperliquid's slow parts down, the article read: the article is the line. */
  const venue = await route({ down: SLOW, extras: newsOf("Bitcoin's day") })("BTC");
  assert.deepEqual([...venue.answer.unread].sort(), ["funding", "listing"]);
  assert.equal(venue.state.kind, "item");
  assert.equal(venue.state.item.say.key, "news");
  assert.equal(venue.state.partly, true);
  /*
   * What the stand showed on 14.11: BTC with no fact standing, its news store and the editor's log down, the rest read.
   * Read in part — the line is a calm «nothing new» with the mark, not «could not read all of BTC's news».
   */
  const stand = await route({ down: ["fundingHistory"], extras: extrasDown })("BTC");
  assert.deepEqual([...stand.answer.unread].sort(), ["filings", "funding", "news"]);
  assert.deepEqual(stand.answer.items, []);
  assert.equal(noneRead(stand.answer), false, "the listing was read");
  assert.deepEqual(stand.state, { kind: "nothing", partly: true });
});

test("no source read: only then is the line «could not read»", async () => {
  const all = await route({ down: SLOW, extras: extrasDown })("BTC");
  assert.deepEqual([...all.answer.unread].sort(), ["filings", "funding", "listing", "news"]);
  assert.equal(noneRead(all.answer), true);
  assert.deepEqual(all.state, { kind: "unread" });
  /* A copy of the code with no news store: Hyperliquid's parts are every source it asks. */
  const open = await route({ down: SLOW })("BTC");
  assert.deepEqual(open.answer.asked, ["listing", "funding"]);
  assert.deepEqual(open.state, { kind: "unread" });
  /* The first read failed: nothing read either. */
  assert.deepEqual(lineStateOf({ at: NOW, status: "failed", answer: null }, NOW), { kind: "unread" });
});

/* ------------------------------------------- a deployment with Redis, and one without -- */

/** A live article about the market, as the news store holds it. */
const articleOf = (coin) => ({ slug: "btc-day", title: "Bitcoin's day", published: new Date(NOW - 3_600_000).toISOString(), market: coin, author: "data-desk", fixture: false, status: "published" });
/** The editor's log with one filing it read for xyz:NVDA (SEC, a current report). */
const FILING = { at: new Date(NOW - 2 * 3_600_000).toISOString(), factId: "sec:0001045810-26-000101", kind: "filing", title: "NVIDIA 8-K", source: "SEC EDGAR", url: "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/x.htm", market: "xyz:NVDA", outcome: "shadow", writer: "editor", text: null, slug: null, problems: [] };
const down = () => Promise.reject(new Error("down"));

/**
 * The deployment's own extras (`wireExtrasOf`), from sources shaped as `sourcesOf` makes them: with the project's Redis
 * and the editor's bot, the log is read (`log`: answering, or down); without, there is no log at all (`null`).
 */
const deployment = ({ redis, news = "up", log = "up" }) =>
  wireExtrasOf({}, "", () => NOW, {
    articles: news === "up" ? async () => [articleOf("BTC")] : news === "none" ? async () => [] : down,
    titles: async () => new Map(),
    log: redis ? (log === "up" ? async () => [FILING] : down) : null,
  });

test("which parts a deployment asks: the news always, the filings only with the project's Redis and the editor's bot", () => {
  assert.equal(sourcesOf({}).log, null, "no Redis: no log");
  assert.equal(sourcesOf({ KV_REST_API_URL: "https://stand.upstash.io", KV_REST_API_TOKEN: "t" }).log, null, "Redis, no bot: no log");
  assert.equal(sourcesOf({ RXN_AUTOPILOT_BOT_ID: "1234567890" }).log, null, "a bot, no Redis: no log");
  assert.equal(typeof sourcesOf({ KV_REST_API_URL: "https://stand.upstash.io", KV_REST_API_TOKEN: "t", RXN_AUTOPILOT_BOT_ID: "1234567890" }).log, "function");
  assert.deepEqual(wireExtrasOf({}).parts, ["news"], "the deployment's own sources, read from its environment");
  assert.deepEqual(wireExtrasOf({ KV_REST_API_URL: "https://stand.upstash.io", KV_REST_API_TOKEN: "t", RXN_AUTOPILOT_BOT_ID: "1234567890" }).parts, ["news", "filings"]);
  assert.deepEqual(deployment({ redis: false }).parts, ["news"]);
  assert.deepEqual(deployment({ redis: true }).parts, ["news", "filings"]);
});

for (const redis of [true, false]) {
  const name = redis ? "with Redis and the editor's bot" : "without Redis";
  const asked = ["listing", "funding", "news", ...(redis ? ["filings"] : [])];

  test(`${name}: every source read — the fact, no mark; nothing in them — a calm «nothing new», no mark`, async () => {
    const whole = await route({ extras: deployment({ redis }) })("BTC");
    assert.deepEqual(whole.answer.asked, asked, "the answer says what it asked — no source the deployment does not hold");
    assert.deepEqual(whole.answer.unread, []);
    assert.equal(whole.state.kind, "item");
    assert.equal(whole.state.partly, false);
    /* Read whole and nothing new: the venue's funding week answered empty, no article about the market. */
    const quiet = await route({ quiet: ["fundingHistory"], extras: deployment({ redis, news: "none" }) })("BTC");
    assert.deepEqual(quiet.answer.unread, []);
    assert.deepEqual(quiet.answer.items, []);
    assert.deepEqual(quiet.state, { kind: "nothing", partly: false });
  });

  test(`${name}: a source down — the fact read, or «nothing new», with the mark`, async () => {
    const news = await route({ extras: deployment({ redis, news: "down" }) })("BTC");
    assert.deepEqual(news.answer.unread, ["news"]);
    assert.equal(news.state.kind, "item");
    assert.equal(news.state.item.kind, "funding");
    assert.equal(news.state.partly, true);
    const nothing = await route({ down: ["fundingHistory"], extras: deployment({ redis, news: "down" }) })("BTC");
    assert.deepEqual([...nothing.answer.unread].sort(), ["funding", "news"]);
    assert.equal(noneRead(nothing.answer), false, "the listing was read");
    assert.deepEqual(nothing.state, { kind: "nothing", partly: true });
    if (redis) {
      /* The editor's log down, the rest read: the article is the line, the filings a hole beside it. */
      const log = await route({ extras: deployment({ redis, log: "down" }) })("BTC");
      assert.deepEqual(log.answer.unread, ["filings"]);
      assert.equal(log.state.kind, "item");
      assert.equal(log.state.partly, true);
      /* The log read: the filing it holds for xyz:NVDA is among the facts. */
      const nvda = await route({ extras: deployment({ redis }) })("xyz:NVDA");
      assert.ok(nvda.answer.items.some((i) => i.kind === "filing"), JSON.stringify(nvda.answer.items.map((i) => i.id)));
    }
  });

  test(`${name}: no source read — the line says it could not read, never «nothing new» with a mark`, async () => {
    /*
     * A Preview with no Redis: Hyperliquid 500 on the candles and the funding, the news folder missing. Every source the
     * deployment holds failed: «could not read». Counting the filings as asked on a deployment that has no log — never
     * unread — would leave the line «Nothing new on BTC» with the mark.
     */
    const all = await route({ down: SLOW, extras: deployment({ redis, news: "down", log: "down" }) })("BTC");
    assert.deepEqual(all.answer.asked, asked);
    assert.deepEqual([...all.answer.unread].sort(), [...asked].sort());
    assert.equal(noneRead(all.answer), true);
    assert.deepEqual(all.state, { kind: "unread" });
    /* The extras failed whole (the call itself threw): every part this deployment holds is unread — and no other. */
    const thrown = await route({ down: SLOW, extras: { parts: redis ? ["news", "filings"] : ["news"], items: down } })("BTC");
    assert.deepEqual([...thrown.answer.unread].sort(), [...asked].sort());
    assert.deepEqual(thrown.state, { kind: "unread" });
    if (redis) {
      /* With the log read, the deployment read something: a calm «nothing new», with the mark. */
      const log = await route({ down: SLOW, extras: deployment({ redis, news: "down" }) })("BTC");
      assert.deepEqual(log.state, { kind: "nothing", partly: true });
    }
  });
}

test("the deployment's own environment, no Redis and a news store it cannot read: «could not read», not «nothing new»", async () => {
  /* `wireExtrasOf` as the route builds it, from the environment alone: no Redis, no bot, a news store this build has not. */
  const all = await route({ down: SLOW, extras: wireExtrasOf({ RXN_NEWS_STORE: "nope" }, "", () => NOW) })("BTC");
  assert.deepEqual(all.answer.asked, ["listing", "funding", "news"]);
  assert.deepEqual([...all.answer.unread].sort(), ["funding", "listing", "news"]);
  assert.deepEqual(all.state, { kind: "unread" });
});

/* ------------------------------------------------- the page's own reads of an answer -- */

test("a read again that failed while the answer before it is fresh: the old fact, with the mark — never as if all were read", async () => {
  const { answer } = await route({ extras: deployment({ redis: false }) })("BTC");
  const at = NOW + 5 * 60_000;
  assert.ok(at - answer.at < WIRE_STALE_MS, "the answer is within the stale limit");
  /* The read whole, then a read again that failed: the fact stands, the mark beside it. */
  assert.equal(lineStateOf({ at: NOW, status: "ready", answer }, at).partly, false);
  const failed = lineStateOf({ at, status: "failed", answer }, at);
  assert.equal(failed.kind, "item");
  assert.equal(failed.partly, true);
  /* Asked again after it (on its way): still marked until a read comes back. */
  assert.equal(lineStateOf({ at, status: "loading", answer, missed: true }, at).partly, true);
  assert.equal(lineStateOf({ at, status: "loading", answer }, at).partly, false, "a regular read again, after one that came: no mark");
  /* «Nothing new» from an answer before a failed read: with the mark too. */
  const quiet = (await route({ quiet: ["fundingHistory"], extras: deployment({ redis: false, news: "none" }) })("BTC")).answer;
  assert.deepEqual(lineStateOf({ at, status: "failed", answer: quiet }, at), { kind: "nothing", partly: true });
  /* An answer that read nothing, then a failed read: still «could not read». */
  const none = (await route({ down: SLOW, extras: deployment({ redis: false, news: "down" }) })("BTC")).answer;
  assert.deepEqual(lineStateOf({ at, status: "failed", answer: none }, at), { kind: "unread" });
});

test("stale: an answer read whole, older than the stale limit, is not shown — whatever its last read did", async () => {
  /* A whole answer: every source read, a fact standing. Only its age decides here. */
  const { answer } = await route({ extras: deployment({ redis: true }) })("BTC");
  assert.deepEqual(answer.unread, []);
  assert.equal(noneRead(answer), false);
  const just = NOW + WIRE_STALE_MS;
  assert.equal(lineStateOf({ at: just, status: "ready", answer }, just).kind, "item", "at the limit: still shown");
  const past = NOW + WIRE_STALE_MS + 1;
  assert.deepEqual(lineStateOf({ at: past, status: "ready", answer }, past), { kind: "unread" }, "past it: the line says it could not read");
  assert.deepEqual(lineStateOf({ at: past, status: "failed", answer }, past), { kind: "unread" });
  assert.deepEqual(lineStateOf({ at: past, status: "loading", answer, missed: true }, past), { kind: "unread" });
});

test("every source asked failed, yet a fact stands from what was in hand (the calendar): the fact is the line, with the mark", () => {
  const report = { id: "cal:earnings:NVDA:2026-11-17", kind: "earnings", coin: "xyz:NVDA", at: NOW + 7_200_000, timed: "event", ahead: true, title: "NVDA earnings", say: { key: "earnings", symbol: "NVDA", when: "post" }, source: { name: "Nasdaq", url: null } };
  const asked = ["listing", "funding", "news", "filings"];
  const answer = { coin: "xyz:NVDA", at: NOW, items: [report], line: report.id, unread: asked, asked };
  const state = lineStateOf({ at: NOW, status: "ready", answer }, NOW);
  assert.equal(state.kind, "item");
  assert.equal(state.partly, true);
  /* An answer that does not say what it asked (one from before `asked`): a hole in it is a part, never the whole. */
  const older = { coin: "BTC", at: NOW, items: [], line: null, unread: ["news"] };
  assert.equal(noneRead(older), false);
  assert.deepEqual(lineStateOf({ at: NOW, status: "ready", answer: older }, NOW), { kind: "nothing", partly: true });
});
