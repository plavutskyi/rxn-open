/**
 * The terminal's read of the market wire (`/api/wire`) on recorded Hyperliquid answers (`lib/v1/recorded.mjs`):
 * a 404 while the build's switch is off; the items with what each line says, an article of rxn.gg/news among them; an
 * answer kept a minute and the slow parts longer, so a market's wire asks Hyperliquid once however many pages show it.
 * No network.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { createHlReader, weightOf } from "../reads/hl.ts";
import { createMarketData } from "../reads/market.ts";
import { partedWeight, sharedWeight } from "../v1/budget.ts";
import { memoryCache } from "../v1/cache.ts";
import { sharedReader } from "../v1/fixed.ts";
import { reserve } from "../v1/serve.ts";
import { memoryWindow } from "../v1/window.ts";
import { NOW, recordedHyperliquid } from "../v1/recorded.mjs";
import { serveWire, WIRE_CACHE, WIRE_LIMITS } from "./serve.ts";
import { wireExtrasOf, editorBotOf, EXTRAS_FAILED_MS } from "./server.ts";
import { newsItems } from "../calendar/wire.ts";
import { folderStore } from "../news/store.ts";
import { LOCALES } from "../../i18n/config.ts";

/** The app's folder: what a built function's files are named from. */
const APP = fileURLToPath(new URL("../../", import.meta.url));

/**
 * The terminal's route as a deployment runs it: one window for the callers and the budget every instance shares (600 a
 * minute, `sharedWeight`), the wire's part inside it (`partedWeight`), a market's reads kept.
 */
function page({ on = true, extras = null, limits, budget = 600, window = memoryWindow(), callerOf = () => "one" } = {}) {
  const venue = recordedHyperliquid();
  let at = NOW;
  const now = () => at;
  const shared = sharedWeight(window, now, budget);
  const base = createHlReader({ network: "mainnet", fetch: venue.fetch, now, budget: 1e9, reserve: 0, shared: partedWeight(shared) });
  const hl = sharedReader({ base, cache: memoryCache(300), now, reserve });
  const keep = memoryCache();
  const parts = { shared: window, local: memoryWindow(), own: () => shared.own(), alone: () => shared.alone() };
  const deps = { on, now, window, budget: parts, callerOf, limits, reads: { hl, markets: createMarketData(hl, now), now, keep, extras } };
  const get = async (query, from = "one") => {
    const response = await serveWire(new Request(`https://rxn.gg/api/wire?${query}`, { headers: { "x-from": from } }), deps);
    const text = await response.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: response.status, headers: response.headers, body };
  };
  return { get, venue, window, shared, hl, deps, tick: (ms) => (at += ms) };
}

test("off: a 404 before anything is read; on: GET only, a market and a language checked", async () => {
  const off = page({ on: false });
  assert.equal((await off.get("coin=BTC")).status, 404);
  assert.equal(off.venue.asked.length, 0);
  const { get } = page();
  assert.equal((await get("coin=")).status, 400);
  assert.equal((await get("coin=BTC&lang=english")).status, 400);
  /* A language is one of the site's twelve, not any two letters: «xx» would be a key of its own for every market. */
  assert.equal((await get("coin=BTC&lang=xx")).status, 400);
  assert.equal((await get("coin=BTC&lang=de")).status, 400);
  for (const lang of LOCALES) assert.notEqual((await get(`coin=BTC&lang=${lang}`)).status, 400, lang);
  assert.equal((await get("coin=NOPE")).status, 404);
  const response = await serveWire(new Request("https://rxn.gg/api/wire?coin=BTC", { method: "POST" }), { on: true, now: () => NOW, reads: {}, window: memoryWindow(), budget: { shared: null, local: memoryWindow(), own: () => 300, alone: () => true }, callerOf: () => "one" });
  assert.equal(response.status, 405);
});

test("an article of rxn.gg/news about the market: the deployment's own store, live articles only, never a test fixture, linked to its page", async () => {
  /* 5.11.2026: «HIP-3 markets in 24 hours» (published 4.11, about xyz:CL) is a week's news; the fixtures beside it never are. */
  const at = Date.parse("2026-11-05T12:00:00Z");
  const extras = wireExtrasOf({ RXN_NEWS_STORE: "fixtures" }, "", () => at);
  const { items, unread } = await extras.items("xyz:CL", at, "en");
  assert.deepEqual(unread, [], "the files read, and no editor's log on this machine: nothing failed");
  const news = items.find((i) => i.kind === "news");
  assert.ok(news, JSON.stringify(items.map((i) => i.id)));
  assert.equal(news.id, "news:hip3-markets-24h-nov-3-2026");
  assert.equal(news.source.url, "/news/hip3-markets-24h-nov-3-2026");
  assert.equal(news.source.name, "RXN Data Desk");
  assert.equal(news.at, Date.parse("2026-11-04T12:14:00Z"));
  assert.deepEqual((await extras.items("xyz:AAPL", at, "en")).items, [], "a test fixture is never news, a draft neither");
  assert.deepEqual((await extras.items("xyz:CL", Date.parse("2026-11-12T12:14:01Z"), "en")).items, [], "past a week it is gone");
});

test("the page's answer: the items with what each line says, the deployment's news among them, the line one of them", async () => {
  const extras = { items: async (coin, at, locale) => ({ items: newsItems([{ slug: "nvda-day", title: locale === "uk" ? "День NVIDIA" : "NVIDIA's day", published: new Date(at - 3_600_000).toISOString(), market: coin, author: "RXN Data Desk" }], coin, at), unread: [] }) };
  const { get } = page({ extras });
  const { status, body, headers } = await get("coin=xyz:NVDA&lang=uk");
  assert.equal(status, 200);
  assert.equal(headers.get("cache-control"), WIRE_CACHE);
  assert.equal(body.coin, "xyz:NVDA");
  const news = body.items.find((i) => i.kind === "news");
  assert.equal(news?.title, "День NVIDIA", "the page's language, where the article has it");
  assert.ok(body.items.every((i) => typeof i.say?.key === "string" && typeof i.source?.name === "string"), "every item says its line and its source");
  assert.ok(body.items.some((i) => i.id === body.line), "the line is one of the items");
  assert.deepEqual(body.unread, []);
});

test("the budget: the answer kept a minute; the listing and the week of funding kept longer — one read of each per market", async () => {
  const { get, venue } = page();
  const own = () => venue.asked.filter((b) => b.type === "candleSnapshot" || b.type === "fundingHistory");
  await get("coin=xyz:TSLA&lang=en");
  assert.deepEqual(own().map((b) => b.type).sort(), ["candleSnapshot", "fundingHistory"]);
  const again = await get("coin=xyz:TSLA&lang=en");
  assert.equal(again.headers.get("x-rxn-cache"), "hit");
  await get("coin=xyz:TSLA&lang=uk");
  assert.equal(own().length, 2, "another language: the same slow parts, kept");
  const daily = own().find((b) => b.type === "candleSnapshot");
  assert.equal(daily.req.interval, "1d");
  assert.equal(daily.req.endTime - daily.req.startTime, 500 * 86_400_000, "one fixed question: 500 days");
});

test("the editor's bot: the token's own id first, else the id written out, else none", () => {
  assert.equal(editorBotOf({ TELEGRAM_BOT_TOKEN: "1234567:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }), "1234567");
  assert.equal(editorBotOf({ RXN_AUTOPILOT_BOT_ID: "987654" }), "987654");
  assert.equal(editorBotOf({ RXN_AUTOPILOT_BOT_ID: "x" }), null);
  assert.equal(editorBotOf({}), null);
});

test("a day's move by the venue's own day: a fraction of a percent is no move, the stand's flat day neither", async () => {
  const { get } = page();
  for (const coin of ["xyz:NVDA", "xyz:TSLA", "xyz:GOLD"]) {
    const { body } = await get(`coin=${coin}&lang=en`);
    assert.ok(!body.items.some((i) => i.kind === "move"), `${coin}: ${JSON.stringify(body.items.map((i) => i.title))}`);
  }
});

/* ------------------------------------------------- the limits and the budget -- */

test("each address its limit: past it 429 with Retry-After, answered from memory; another address is not held back", async () => {
  const { get, window } = page({ limits: { ...WIRE_LIMITS, perMinute: 3 }, callerOf: (r) => r.headers.get("x-from") });
  for (let i = 0; i < 3; i++) assert.equal((await get("coin=BTC&lang=en")).status, 200);
  const over = await get("coin=BTC&lang=en");
  assert.equal(over.status, 429);
  assert.ok(Number(over.headers.get("retry-after")) >= 1);
  assert.match(over.body.error, /3 a minute/);
  /* Held in memory: the window is not asked again while the wait lasts. */
  let asked = 0;
  const take = window.take;
  window.take = (...args) => (asked++, take(...args));
  assert.equal((await get("coin=BTC&lang=en")).status, 429);
  assert.equal(asked, 0, "a flood costs no store call");
  window.take = take;
  assert.equal((await get("coin=BTC&lang=en", "two")).status, 200, "another address has its own limit");
});

test("the wire's own part of the budget: a sweep of markets never spends what /v1 reads with", async () => {
  /* Every caller a new address, so no one's limit stops the sweep: only the wire's part does. */
  let n = 0;
  const { get, shared, venue } = page({ callerOf: () => `sweep-${n++}` });
  const coins = ["xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:SP500", "xyz:EUR", "BTC", "ETH", "SOL", "HYPE", "kPEPE"];
  const answers = [];
  for (const coin of coins) answers.push(await get(`coin=${encodeURIComponent(coin)}&lang=en`));
  assert.ok(answers.every((a) => a.status === 200), JSON.stringify(answers.map((a) => a.status)));
  const holed = answers.filter((a) => a.body.unread?.length);
  assert.ok(holed.length > 0, "past its part, a market's slow parts are said unread");
  for (const a of holed) assert.ok(a.body.unread.every((p) => p === "listing" || p === "funding"), JSON.stringify(a.body.unread));
  /* The market's own slow reads stayed inside the wire's part… */
  const own = venue.asked.filter((b) => b.type === "candleSnapshot" || b.type === "fundingHistory").reduce((sum, b) => sum + weightOf(b), 0);
  assert.ok(own <= WIRE_LIMITS.weightPerMinute, `the wire's own reads: ${own}`);
  /* …so what is left of the 600 for the REST is all of it but those and the lists every caller shares, read once for all. */
  const lists = venue.asked.filter((b) => b.type !== "candleSnapshot" && b.type !== "fundingHistory").reduce((sum, b) => sum + weightOf(b), 0);
  let left = 0;
  try {
    while (left < 600) {
      await shared.take(10);
      left += 10;
    }
  } catch {}
  assert.ok(left >= 600 - WIRE_LIMITS.weightPerMinute - lists, `left for /v1: ${left}, the lists ${lists}`);
  assert.ok(left >= 300, `at least half the budget stays the REST's: ${left}`);
  assert.equal(WIRE_LIMITS.weightPerMinute * 3, 600, "the wire's part: a third of the REST's 600");
});

test("each address its share of the weight: one caller's sweep is said unread, never a 503 for everyone", async () => {
  const { get } = page({ callerOf: (r) => r.headers.get("x-from") });
  for (const coin of ["xyz:NVDA", "xyz:TSLA"]) assert.deepEqual((await get(`coin=${coin}&lang=en`)).body.unread, [], `${coin}: two markets read whole fit the share`);
  const third = await get("coin=xyz:GOLD&lang=en");
  assert.equal(third.status, 200);
  assert.ok(third.body.unread.length > 0, "the next market's slow parts wait for the share");
  assert.equal(third.headers.get("cache-control"), "public, max-age=10, s-maxage=10", "a hole is not kept a minute");
  /* Another address reads what this one could not, and a market already read costs this one nothing. */
  assert.deepEqual((await get("coin=xyz:GOLD&lang=en", "two")).body.unread, []);
  assert.equal((await get("coin=xyz:NVDA&lang=uk")).body.unread.length, 0, "kept for everyone: no share spent");
});

/* -------------------------------------------------- the store that does not answer -- */

test("a news store or an editor's Redis that fails is said unread — never an empty list that reads as «nothing new»", async () => {
  let at = Date.parse("2026-11-05T12:00:00Z");
  const now = () => at;
  const down = () => Promise.reject(new Error("down"));
  let logReads = 0;
  const article = { slug: "cl-day", title: "Oil's day", published: new Date(at - 3_600_000).toISOString(), market: "xyz:CL", author: "data-desk", fixture: false, status: "published" };
  /* The editor's Redis refuses: the filings are said unread, the news still read. */
  const logDown = wireExtrasOf({}, "", now, { articles: async () => [article], titles: async () => new Map(), log: () => (logReads++, down()) });
  const one = await logDown.items("xyz:CL", at, "en");
  assert.deepEqual(one.unread, ["filings"]);
  assert.deepEqual(one.items.map((i) => i.id), ["news:cl-day"], "the news still read");
  /* The news store refuses: the news is said unread. */
  const storeDown = wireExtrasOf({}, "", now, { articles: down, titles: down, log: async () => [] });
  assert.deepEqual((await storeDown.items("xyz:CL", at, "uk")).unread, ["news"]);
  /* A store this build does not have is a failure too, as the news pages say it (503). */
  assert.deepEqual((await wireExtrasOf({ RXN_NEWS_STORE: "nope" }, "", now).items("xyz:CL", at, "en")).unread, ["news"]);
  /* A failure is asked again soon, not kept a minute; an answer is kept the minute. */
  await logDown.items("xyz:CL", at, "en");
  assert.equal(logReads, 1, "kept a moment");
  at += EXTRAS_FAILED_MS + 1;
  await logDown.items("xyz:CL", at, "en");
  assert.equal(logReads, 2, "then tried again");
});

test("the page's answer names the extras' failure in unread, and the route does not keep it", async () => {
  const extras = { items: async () => ({ items: [], unread: ["news", "filings"] }) };
  const { get } = page({ extras });
  const { body, headers } = await get("coin=xyz:NVDA&lang=en");
  assert.ok(body.unread.includes("news") && body.unread.includes("filings"), JSON.stringify(body.unread));
  assert.equal(headers.get("x-rxn-cache"), "miss");
  assert.equal((await get("coin=xyz:NVDA&lang=en")).headers.get("x-rxn-cache"), "miss", "a hole is asked again");
  const thrown = page({ extras: { items: async () => Promise.reject(new Error("down")) } });
  const whole = await thrown.get("coin=xyz:NVDA&lang=en");
  assert.deepEqual([...whole.body.unread].sort(), ["filings", "news"]);
});

/* ---------------------------------------------------------- the server's files -- */

/**
 * What the build traced into each function (`.next/server/app/<route>.js.nft.json`): the files it carries, by path
 * from the app's folder. Read only where a build is in `.next`.
 */
function traced(route) {
  const nft = join(APP, ".next", "server", "app", `${route}.js.nft.json`);
  const { files } = JSON.parse(readFileSync(nft, "utf8"));
  return files.map((f) => relative(APP, resolve(dirname(nft), f)).split(sep).join("/"));
}

test("the built functions of /api/wire and /v1 carry every article of content/news — and never a test fixture", { skip: !existsSync(join(APP, ".next", "server", "app")) && "no build in .next: run npm run build first" }, () => {
  const articles = readdirSync(join(APP, "content", "news")).filter((n) => n.endsWith(".md") && n !== "README.md");
  assert.ok(articles.length > 0, "the repository has articles");
  const fixtures = readdirSync(join(APP, "lib", "news", "fixtures")).filter((n) => n.endsWith(".md"));
  assert.ok(fixtures.length > 0, "and fixtures to keep out");
  for (const route of ["api/wire/route", "v1/[[...path]]/route"]) {
    const files = traced(route);
    for (const name of articles) assert.ok(files.includes(`content/news/${name}`), `${route} carries content/news/${name}`);
    /* The exclusions of `outputFileTracingExcludes` are not applied to a build on Windows (99 functions carry the fixtures
       there, the admin's and the crons' too): the fixtures are checked where the deploy is built. On rxn.gg the store
       refuses them either way (`storeOf`). */
    if (process.platform !== "win32") assert.deepEqual(files.filter((f) => f.startsWith("lib/news/fixtures/")), [], `${route} carries no fixture`);
  }
});

test("the articles' folder missing from a function's files: the wire says the news unread — an empty folder is «nothing new»", async () => {
  const at = Date.parse("2026-11-05T12:00:00Z");
  const root = mkdtempSync(join(tmpdir(), "rxn-wire-"));
  try {
    const of = (dir) => {
      const store = folderStore(dir);
      return wireExtrasOf({}, "", () => at, { articles: () => store.articles(), titles: async () => new Map(), log: async () => [] });
    };
    /* The tracing lost the folder: a failed read, said so. */
    const lost = await of(join(root, "content", "news")).items("xyz:CL", at, "en");
    assert.deepEqual(lost.unread, ["news"]);
    /* The folder is there with no article about the market: read, and nothing new. */
    mkdirSync(join(root, "content", "news"), { recursive: true });
    const none = await of(join(root, "content", "news")).items("xyz:CL", at, "en");
    assert.deepEqual(none, { items: [], unread: [] });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------------ the page's line -- */

test("the page's line as of now: a report the server saw ahead is past once its hour has gone; a silent server is said, not shown old", async () => {
  const { lineStateOf, itemsNow, WIRE_STALE_MS } = await import("./line.ts");
  const HOUR = 3_600_000;
  const report = { id: "cal:earnings:NVDA:2026-11-17", kind: "earnings", coin: "xyz:NVDA", at: NOW + 2 * HOUR, timed: "event", ahead: true, title: "NVDA earnings", say: { key: "earnings", symbol: "NVDA", when: "post" }, source: { name: "Nasdaq", url: null } };
  const answer = { coin: "xyz:NVDA", at: NOW, items: [report], line: report.id, unread: [] };
  const ready = { at: NOW, status: "ready", answer };
  assert.equal(lineStateOf(ready, NOW).kind, "item");
  assert.equal(itemsNow(answer, NOW)[0].at > NOW, true, "ahead when read");
  /* Three hours on, the server silent since (each refresh failed): the report is past — but the answer is now stale. */
  const silent = { at: NOW + 3 * HOUR, status: "failed", answer };
  assert.deepEqual(lineStateOf(silent, NOW + 3 * HOUR), { kind: "unread" }, "an old answer is not shown as if fresh");
  /* Within the stale limit, the page's clock decides what is past. */
  const soon = NOW + 2 * HOUR + 60_000;
  const freshAt = () => soon - 60_000;
  assert.ok(soon - freshAt() < WIRE_STALE_MS);
  const fresh = { coin: "xyz:NVDA", at: freshAt(), items: [report], line: report.id, unread: [] };
  const state = lineStateOf({ at: soon, status: "ready", answer: fresh }, soon);
  assert.equal(state.kind, "item");
  assert.ok(state.item.at <= soon, "its hour has come: the line reads it as past, whatever `ahead` the server wrote");
  /* Nothing new and nothing failed: nothing new. A source failed, another read, no fact: nothing new with the mark. Every source failed: said. */
  const asked = ["listing", "funding", "news", "filings"];
  assert.deepEqual(lineStateOf({ at: NOW, status: "ready", answer: { ...answer, items: [], line: null, asked } }, NOW), { kind: "nothing", partly: false });
  assert.deepEqual(lineStateOf({ at: NOW, status: "ready", answer: { ...answer, items: [], line: null, unread: ["news"], asked } }, NOW), { kind: "nothing", partly: true });
  assert.deepEqual(lineStateOf({ at: NOW, status: "ready", answer: { ...answer, items: [], line: null, unread: asked, asked } }, NOW), { kind: "unread" });
  assert.equal(lineStateOf({ at: NOW, status: "ready", answer: { ...answer, unread: ["filings"], asked } }, NOW).partly, true, "a fact stands, a source beside it did not answer");
  assert.deepEqual(lineStateOf({ at: NOW, status: "failed", answer: null }, NOW), { kind: "unread" }, "the first read failed: said");
  assert.equal(lineStateOf({ at: NOW, status: "loading", answer: null }, NOW), null, "on its way: the slot waits, empty");
});

test("a source's link is the URL parsed and written back: the site's own paths in place, https elsewhere in a new tab, nothing else a link", async () => {
  const { linkOf } = await import("./line.ts");
  assert.deepEqual(linkOf("/news/cl-day"), { href: "/news/cl-day", internal: true });
  assert.deepEqual(linkOf("/news/a b?x=1#y"), { href: "/news/a%20b?x=1#y", internal: true }, "written back as the parser reads it");
  assert.deepEqual(linkOf("https://www.sec.gov/Archives/edgar/data/1045810/x.htm"), { href: "https://www.sec.gov/Archives/edgar/data/1045810/x.htm", internal: false });
  assert.deepEqual(linkOf("https://www.nasdaq.com/market-activity/earnings"), { href: "https://www.nasdaq.com/market-activity/earnings", internal: false });
  for (const bad of ["//evil.example/x", "/\\evil.example", "javascript:alert(1)", "data:text/html,x", "http://www.sec.gov/x", "https://user:pw@www.sec.gov/x", "https://www.sec.gov:8443/x", "news/x", "https://", "", null, undefined]) {
    assert.equal(linkOf(bad), null, String(bad));
  }
});
