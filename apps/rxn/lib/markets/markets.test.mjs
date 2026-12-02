import { BAR_SCRIPT } from "../bar/script.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { BANNED } from "../news/article.ts";
import { candleUsd, DAY_MS, dailyUsd, dexOfSlug, followsUs, hip3WeekendOf, isWeekend, lineOf, marketsOf, parseCandles, sampleOf, slugOf, wantedSlug, weekendOf, windowOf } from "./data.ts";
import { findPlain } from "../market/find.ts";
import { AGE_SCRIPT, ageHtml, exchangeChip, FIND_SCRIPT, LIVE_SCRIPT, lineSvg, listPage, marketPage, marketWords, MARKETS_SCRIPT, sayOf, SORT_SCRIPT, sparkSvg, TRADE_CLICK_SCRIPT } from "./pages.ts";
import { LIVE_LOCALES, localePath } from "../../i18n/config.ts";
import { DELISTED_CACHE, delistedPath, LIVE_CACHE, LOST_CACHE, marketEntries, marketsCsp, NO_CACHE, NO_DEX_CACHE, serveDelisted, serveList, serveMarket } from "./serve.ts";
import { parseDexAnswer } from "../market/hyperliquid.ts";
import { busyEnough, INDEX_FLOOR_USD, marketInSearch } from "./seo.ts";
import { delistedOf, keep } from "./read.ts";
import { MARKETS_CSS } from "./style.ts";

// Monday 2 Nov 2026, noon UTC: the window is the 28 whole days 5 Oct – 1 Nov.
const NOW = new Date("2026-11-02T12:00:00Z");
const API = "https://api.hyperliquid.xyz/info";

const ctx = (over = {}) => ({ markPx: 100, midPx: 100.5, prevDayPx: 98, dayNtlVlm: 5e6, openInterest: 1000, funding: 0.0000125, oraclePx: 100.2, ...over });
const snap = (assets, ctxs) => ({ assets, ctx: ctxs });
const asset = (coin, over = {}) => ({ coin, szDecimals: 2, maxLeverage: 20, onlyIsolated: false, ...over });

const OWN = marketsOf("", "Hyperliquid", snap([asset("BTC", { szDecimals: 5, maxLeverage: 40 }), asset("ETH"), asset("kPEPE", { szDecimals: 0 }), asset("DEAD")], { BTC: ctx({ markPx: 110000, midPx: 110010, prevDayPx: 108000, dayNtlVlm: 2e9 }), ETH: ctx({ dayNtlVlm: 1e9, markPx: 3900, midPx: 3901, prevDayPx: 4000 }), kPEPE: ctx({ markPx: 0.012, midPx: 0.012, prevDayPx: 0.011 }), DEAD: ctx({ markPx: 0, dayNtlVlm: 0 }) }), {});
const NOTES = { "xyz:NVDA": { category: "stocks", displayName: "NVIDIA", keywords: [] }, "xyz:TSLA": { category: "stocks", displayName: null, keywords: [] }, "xyz:SP500": { category: "indices", displayName: "S&P 500", keywords: [] } };
const XYZ = marketsOf("xyz", "XYZ", snap([asset("xyz:NVDA", { szDecimals: 3 }), asset("xyz:TSLA"), asset("xyz:SP500"), asset("xyz:GONE")], { "xyz:NVDA": ctx({ markPx: 205.5, midPx: 205.52, prevDayPx: 204, dayNtlVlm: 3e8 }), "xyz:TSLA": ctx({ dayNtlVlm: 2e8, prevDayPx: 103 }), "xyz:SP500": ctx({ dayNtlVlm: 4e8 }), "xyz:GONE": ctx({ markPx: 0, prevDayPx: 0 }) }), NOTES, {}, Date.parse("2026-11-02T11:59:30Z"));
const DEXES = [{ name: "xyz", fullName: "XYZ" }, { name: "io", fullName: "EntropyIO" }];

/** Daily candles from 40 days before NOW to today: a weekday trades `weekday` dollars at 100, a weekend day `weekend`. */
function candles({ weekday = 1000, weekend = 200, from = 40 } = {}) {
  const out = [];
  const today = Math.floor(NOW.getTime() / DAY_MS) * DAY_MS;
  for (let t = today - from * DAY_MS; t <= today; t += DAY_MS) {
    const usd = isWeekend(t) ? weekend : weekday;
    out.push({ t, T: t + DAY_MS - 1, s: "x", i: "1d", o: "100", h: "100", l: "100", c: "100", v: String(usd / 100), n: 1 });
  }
  return out;
}

const deps = (over = {}) => ({
  dexes: async () => DEXES,
  dexMarkets: async (dex) => (dex === "xyz" ? XYZ : dex === "" ? OWN : []),
  allMarkets: async () => [...OWN, ...XYZ],
  candles: async () => parseCandles(candles()),
  hip3Weekend: async (markets, now) => {
    const days = dailyUsd(parseCandles(candles()), now);
    const own = dailyUsd(parseCandles(candles({ weekday: 3000, weekend: 2000 })), now);
    return hip3WeekendOf([days], [own], { hip3: 0.8, own: 0.9 }, now);
  },
  now: () => NOW,
  dev: false,
  api: API,
  ...over,
});

const sha = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");

test("an address is the coin in small letters, the dex joined by a dash; what someone types leads to it", () => {
  assert.equal(slugOf("BTC"), "btc");
  assert.equal(slugOf("xyz:NVDA"), "xyz-nvda");
  assert.equal(slugOf("kPEPE"), "kpepe");
  for (const typed of ["BTC", "btc", "BTC-USD", "btc-usd"]) assert.equal(wantedSlug(typed), "btc", typed);
  assert.equal(wantedSlug("xyz:NVDA"), "xyz-nvda");
  assert.equal(wantedSlug("NVDA-USD"), "nvda");
  for (const bad of ["", "../etc", "<b>", "a b", "%3A"]) assert.equal(wantedSlug(bad), null, bad);
  assert.equal(dexOfSlug("xyz-nvda", ["xyz", "io"]), "xyz");
  assert.equal(dexOfSlug("btc", ["xyz"]), "");
  assert.equal(dexOfSlug("abc-def", ["xyz"]), "", "a dash is a dex only when the venue lists that dex");
});

test("a market has a page only with a price; two coins on one address both go without", () => {
  assert.deepEqual(OWN.map((m) => m.slug), ["btc", "eth", "kpepe"], "no price for DEAD: no page");
  assert.deepEqual(XYZ.map((m) => m.slug), ["xyz-nvda", "xyz-tsla", "xyz-sp500"], "no price for GONE: no page");
  const btc = OWN[0];
  assert.equal(btc.price, 110010, "the live mid");
  assert.equal(btc.cls, "crypto");
  assert.equal(btc.venue, "Hyperliquid");
  assert.ok(Math.abs(btc.change - ((110010 - 108000) / 108000) * 100) < 1e-9);
  const nvda = XYZ[0];
  assert.equal(nvda.cls, "stocks");
  assert.equal(nvda.displayName, "NVIDIA");
  assert.equal(nvda.dex, "xyz");
  const twin = marketsOf("", "Hyperliquid", snap([asset("ABC"), asset("abc")], { ABC: ctx(), abc: ctx() }), {});
  assert.deepEqual(twin, [], "an address never shows a market it might not mean");
  const otherDex = marketsOf("", "Hyperliquid", snap([asset("xyz:NVDA")], { "xyz:NVDA": ctx() }), {});
  assert.deepEqual(otherDex, [], "a dex's list holds only its own coins");
});

test("daily candles: the window is 28 whole UTC days before today; a day with no candle traded none", () => {
  assert.equal(parseCandles("nope"), null);
  assert.deepEqual(parseCandles([{ t: 1, o: "1", h: "1", l: "1", c: "0", v: "1" }, null, { t: 2 }]), [], "a candle without a price is no candle");
  assert.equal(candleUsd({ t: 0, o: 1, h: 3, l: 1, c: 3, v: 10 }), 20, "coins at the day's typical price");
  const { start, end } = windowOf(NOW.getTime());
  assert.equal(new Date(start).toISOString(), "2026-10-05T00:00:00.000Z");
  assert.equal(new Date(end).toISOString(), "2026-11-02T00:00:00.000Z");
  const days = dailyUsd(parseCandles(candles()), NOW.getTime());
  assert.equal(days.size, 28, "today left out");
  assert.ok(![...days.keys()].some((d) => d >= end || d < start));
  const gap = parseCandles(candles()).filter((c) => c.t !== Date.parse("2026-10-14T00:00:00Z"));
  assert.equal(dailyUsd(gap, NOW.getTime()).get(Date.parse("2026-10-14T00:00:00Z")), 0);
  const young = dailyUsd(parseCandles(candles({ from: 10 })), NOW.getTime());
  assert.equal(young.size, 10, "a new market counts from its first candle");
});

test("the RXN Weekend Index: an average weekend day as a percent of an average weekday, never from less than a week", () => {
  const w = weekendOf(dailyUsd(parseCandles(candles({ weekday: 1000, weekend: 250 })), NOW.getTime()));
  assert.equal(w.weekendDays, 8);
  assert.equal(w.weekdays, 20);
  assert.ok(Math.abs(w.index - 25) < 1e-9);
  assert.equal(weekendOf(dailyUsd(parseCandles(candles({ from: 4 })), NOW.getTime())), null, "four days say too little");
  assert.equal(weekendOf(dailyUsd(parseCandles(candles({ weekday: 0, weekend: 0 })), NOW.getTime())), null, "nothing traded on weekdays: no ratio");
  // HIP-3 across the venue: its own index, and its share of what was read on each kind of day.
  const now = NOW.getTime();
  const h = weekendOf(dailyUsd(parseCandles(candles({ weekday: 1000, weekend: 200 })), now));
  const hip3 = hip3WeekendOf([dailyUsd(parseCandles(candles({ weekday: 600, weekend: 100 })), now), dailyUsd(parseCandles(candles({ weekday: 400, weekend: 100 })), now)], [dailyUsd(parseCandles(candles({ weekday: 3000, weekend: 1800 })), now)], { hip3: 0.8, own: 0.9 }, now);
  assert.ok(Math.abs(hip3.weekend.index - h.index) < 1e-9, "the HIP-3 markets read are added together");
  assert.ok(Math.abs(hip3.shareWeekend - 10) < 1e-9, "200 of 2000 on a weekend day");
  assert.ok(Math.abs(hip3.shareWeekday - 25) < 1e-9, "1000 of 4000 on a weekday");
  assert.equal(hip3.hip3Markets, 2);
  assert.equal(new Date(hip3.from).toISOString().slice(0, 10), "2026-10-05");
  assert.equal(new Date(hip3.to).toISOString().slice(0, 10), "2026-11-01");
  assert.equal(hip3WeekendOf([], [], { hip3: 0, own: 0 }, now), null);
});

test("the venue-wide index reads the largest markets until they hold the share asked, never more than the most", () => {
  const m = (coin, v) => ({ coin, ctx: { dayNtlVlm: v } });
  const list = [m("a", 10), m("b", 50), m("c", 30), m("d", 10)];
  assert.deepEqual(sampleOf(list, 0.8, 10).picked.map((x) => x.coin), ["b", "c"]);
  assert.equal(sampleOf(list, 0.8, 10).covered, 0.8);
  assert.deepEqual(sampleOf(list, 0.99, 3).picked.map((x) => x.coin), ["b", "c", "a"]);
});

test("the line under the price: the last 30 days' closes, the price now at the end", () => {
  const line = lineOf(parseCandles(candles()), 123, NOW.getTime());
  assert.equal(line.length, 30);
  assert.equal(line.at(-1), 123);
  assert.equal(lineSvg([]), "");
  assert.equal(lineSvg([1]), "");
  const svg = lineSvg([1, 2, 3]);
  assert.match(svg, /^<svg viewBox="0 0 600 200" role="img" aria-label="Daily closes over the last 3 days, up 200.0%">/);
  assert.match(lineSvg([3, 1]), /#FF4B3A/, "a fall in red");
});

test("a market's page: its name, price, four numbers and the button in view; the rest behind Details; words for search with no promise", async () => {
  const res = await serveMarket("xyz-nvda", deps());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), LIVE_CACHE);
  assert.equal(res.headers.get("x-robots-tag"), null);
  const html = await res.text();
  assert.match(html, /<title>NVDA-USD on XYZ: price, funding and OI \| RXN<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/rxn\.gg\/markets\/xyz-nvda">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/rxn\.gg\/markets\/xyz-nvda\/og\.png">/, "its own preview, drawn from its numbers");
  assert.match(html, /<meta property="og:image:alt" content="NVIDIA on RXN: 205\.520, \+0\.75% in 24 hours\. XYZ · HIP-3\.">/);
  assert.match(html, /<meta name="robots" content="index, follow, max-image-preview:large">/);
  assert.equal(html.match(/<h1\b/g).length, 1);
  // The heading leads with the name a person knows, the pair under it.
  assert.match(html, /<h1 class="mk-name"><img class="mk-logo" src="\/coins\/xyz-nvda\.webp" alt="" width="64" height="64" decoding="async">NVIDIA<span class="mk-full">NVDA-USD<\/span><\/h1>/, "the venue's logo beside the name");
  assert.match(html, /<b data-px>205\.520<\/b>/);
  assert.match(html, /data-chg>\+0\.75%</);
  assert.match(html, /<a class="go" href="\/trade\?market=xyz:NVDA" data-ref>Trade NVIDIA<\/a>/);
  // In view: the four numbers — funding, open interest, the day's volume, the venue's leverage. Behind «Details»: the rest.
  const [before, after] = html.split('<details class="details mk-more">');
  assert.ok(after, "Details is there");
  for (const word of ["Volume, 24h", "Open interest", "Funding, 1h", "Max leverage"]) assert.ok(textOf(before).includes(word), `${word} in view`);
  for (const word of ["Mark price", "Oracle price", "RXN Weekend Index"]) {
    assert.ok(!textOf(before).includes(word), `${word} not in view`);
    assert.ok(textOf(after).includes(word), `${word} behind Details`);
  }
  assert.match(before, /<dd>\$300M<\/dd>/, "the day's volume");
  assert.match(before, /<dd>\$206K<\/dd>/, "open interest in dollars: 1000 coins at the mark");
  assert.match(before, /<dd>0\.0013%<small>11\.39% a year at this rate<\/small><\/dd>/, "the year of the rate as shown");
  assert.match(before, /<dd>20×<small>set by the venue<\/small><\/dd>/);
  assert.match(after, /<dd>20%<small>a weekend day vs a weekday<\/small><\/dd>/, "200 against 1000");
  // One orange button: the market's own; the bar's Connect is its violet glass, as on every page.
  assert.match(before, /<a class="rb-connect" href="\/trade\?connect=1" data-ref><span class="rb-cw">Connect<\/span>/);
  assert.match(before, /<span class="chip state">US market closed · opens 09:30 ET<\/span>/, "Monday 07:00 in New York: the open is today");
  assert.match(after, /Weekend prices come from the order book until the underlying market opens\./);
  assert.match(after, /Read from Hyperliquid’s public API at 11:59 UTC\./, "the moment the venue was read, not the moment the page was drawn");
  assert.match(html, /<section class="more"[^>]*><h2 id="more-title">More stocks<\/h2><div class="pills"><a href="\/markets\/xyz-tsla" data-coin="xyz:TSLA"[^>]*>/, "the others of its class link on");
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /data-live data-coin="xyz:NVDA" data-dex="xyz" data-api="https:\/\/api\.hyperliquid\.xyz\/info" data-state="\/api\/market\/delisted\?dex=xyz" data-prev="204" data-dec="3"/);
  const { title, description } = marketWords(XYZ[0]);
  for (const words of [title, description]) for (const re of BANNED) assert.doesNotMatch(words, re, words);
  assert.ok(title.length <= 60 && description.length >= 70 && description.length <= 200, `${title.length} / ${description.length}`);
  // The page's own words promise nothing. The site's bar and footer name its sections — «Earn» among them — a section's name, not a promise: they are left out of this reading.
  const own = html.replace(/<header class="rb"[\s\S]*?<\/header>|<footer class="rx-foot">[\s\S]*?<\/footer>/g, "");
  assert.ok(own.length < html.length && !own.includes('class="rx-foot"'), "the bar and the footer are read apart");
  for (const re of [/profit/i, /guarantee/i, /\bearn/i, /\bwin\b/i]) assert.doesNotMatch(textOf(own), re);
});

test("a crypto perp's page names Hyperliquid; no weekend line where nothing closes; no index from a market too new", async () => {
  const html = await (await serveMarket("btc", deps({ candles: async () => parseCandles(candles({ from: 3 })) }))).text();
  assert.match(html, /<title>BTC-USD perp: price, funding and open interest \| RXN<\/title>/);
  assert.match(html, /<span class="rubric">Crypto<\/span>/);
  assert.doesNotMatch(html, /<span class="rubric">[^<]*<\/span><span>/, "no venue code in the kicker: it stands in the facts");
  assert.match(html, /<b data-px>110,010\.0<\/b>/);
  assert.ok(!html.includes("RXN Weekend Index"), "three days: no index");
  assert.ok(!html.includes("order book until"), "crypto has no closed hours");
});

test("candles that don't come cost the line and the index, never the page", async () => {
  const res = await serveMarket("eth", deps({ candles: async () => Promise.reject(new Error("429")) }));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(!html.includes('<figure class="mk-chart">'));
  assert.ok(!html.includes("RXN Weekend Index"));
  assert.match(html, /data-chg>−2\.48%</, "the day's move stands, the minus a real one");
});

test("an address that is no market is 404, kept a minute; one typed another way leads to the page's own; a silent venue is 503", async () => {
  for (const address of ["doge", "dead", "xyz-gone", "io-nvda", "../x", "<b>"]) {
    const res = await serveMarket(address, deps());
    assert.equal(res.status, 404, address);
    assert.equal(res.headers.get("cache-control"), LOST_CACHE);
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    const html = await res.text();
    assert.ok(!html.includes('rel="canonical"'), "a lost page names no address");
    assert.match(html, /Not trading/);
  }
  for (const [typed, to] of [["BTC", "/markets/btc"], ["xyz:NVDA", "/markets/xyz-nvda"], ["BTC-USD", "/markets/btc"], ["XYZ-NVDA", "/markets/xyz-nvda"], ["kPEPE", "/markets/kpepe"]]) {
    const res = await serveMarket(typed, deps());
    assert.equal(res.status, 308, typed);
    assert.equal(res.headers.get("location"), to, typed);
  }
  const down = await serveMarket("btc", deps({ dexMarkets: async () => Promise.reject(new Error("Hyperliquid answered 502")) }));
  assert.equal(down.status, 503);
  assert.equal(down.headers.get("cache-control"), NO_CACHE);
  assert.equal(down.headers.get("retry-after"), "60");
  assert.match(await down.text(), /Hyperliquid didn’t answer/);
  assert.equal((await serveMarket("xyz-nvda", deps({ dexes: async () => Promise.reject(new Error("busy")) }))).status, 503);
});

test("the policy names the page's one style and one script by hash and lets the page reach the venue's API and the site's own answer only", async () => {
  const res = await serveMarket("xyz-nvda", deps());
  const csp = res.headers.get("content-security-policy");
  assert.equal(csp, marketsCsp(false, API));
  const html = await res.text();
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.deepEqual(scripts, [BAR_SCRIPT, MARKETS_SCRIPT], "the bar's script and the page's own, the structured data aside");
  const styles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  assert.deepEqual(styles, [MARKETS_CSS]);
  const d = Object.fromEntries(csp.split("; ").map((p) => [p.split(" ")[0], p.split(" ").slice(1)]));
  assert.deepEqual(d["default-src"], ["'none'"]);
  assert.deepEqual(d["script-src"], [sha(MARKETS_SCRIPT), sha(BAR_SCRIPT)]);
  assert.deepEqual(d["style-src"], [sha(MARKETS_CSS)]);
  assert.deepEqual(d["connect-src"], ["'self'", "https://api.hyperliquid.xyz"], "the venue for the price, the site for which markets it delisted");
  assert.match(html, /data-api="https:\/\/api\.hyperliquid\.xyz\/info" data-state="\/api\/market\/delisted\?dex=xyz"/);
  assert.ok(!csp.includes("unsafe-inline") && !csp.includes("unsafe-eval"));
  assert.doesNotMatch(html, /\sstyle="/, "no style attribute: the policy would refuse it");
  assert.doesNotMatch(html, /\son[a-z]+="/, "no handler in the markup");
  assert.match(LIVE_SCRIPT, /type:'allMids'/, "the live price is the venue's mids, read only");
  assert.doesNotMatch(LIVE_SCRIPT, /exchange|order|sign/i, "nothing it sends acts");
  assert.ok(LIVE_SCRIPT.includes("querySelector('[data-live][data-api]')"), "the live price only where a market page names its venue: the list’s age also carries data-live (its word), and is no price to fetch for");
  assert.ok(marketsCsp(true).split("; ").every((p) => p !== "upgrade-insecure-requests"), "on this machine, plain http");
});

test("rxn.gg/markets: every market by class with HIP-3's weekend index on top; without the index when it couldn't be read", async () => {
  const res = await serveList(deps());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), LIVE_CACHE);
  const html = await res.text();
  assert.match(html, /<title>RXN Markets \| Every Hyperliquid perp, live<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/rxn\.gg\/markets">/);
  assert.match(html, /<a class="rb-link" href="\/markets" data-place="markets" aria-current="page">Markets<\/a>/, "RXN's one bar, Markets lit");
  assert.match(html, /<footer class="rx-foot">/);
  assert.match(html, /<h2 id="idx-title">RXN Weekend Index<\/h2>/);
  assert.match(html, /<div class="big"><b>20%<\/b>/);
  assert.ok(html.indexOf('id="idx-title"') > html.lastIndexOf('class="mrow"'), "the index stands under the table");
  assert.match(html, /<nav class="tabs" aria-label="Classes"><a href="#main" data-tab="all" aria-current="true">All<span>6<\/span><\/a><a href="#c-crypto" data-tab="crypto">Crypto<span>3<\/span><\/a>/);
  assert.match(html, /<span class="f">0\.0013%<\/span><span class="o">\$206K<\/span>/, "funding and open interest on each row");
  assert.match(html, /HIP-3’s share of the volume read: <b>9\.1%<\/b> on a weekend day, <b>25\.0%<\/b> on a weekday\./);
  assert.match(html, /5 Oct 2026 – 1 Nov 2026, whole UTC days/);
  const order = [...html.matchAll(/<h2 id="c-([a-z]+)">/g)].map((m) => m[1]);
  assert.deepEqual(order, ["crypto", "stocks", "indices"]);
  assert.ok(html.indexOf('href="/markets/xyz-nvda"') < html.indexOf('href="/markets/xyz-tsla"'), "largest first");
  for (const m of [...OWN, ...XYZ]) assert.ok(html.includes(`href="/markets/${m.slug}"`), m.slug);
  const quiet = await (await serveList(deps({ hip3Weekend: async () => Promise.reject(new Error("429")) }))).text();
  assert.ok(!quiet.includes("RXN Weekend Index"), "no index rather than a guessed one");
  const down = await serveList(deps({ allMarkets: async () => Promise.reject(new Error("502")) }));
  assert.equal(down.status, 503);
});

test("the list shows ten of a class and the rest behind «All»", () => {
  const many = Array.from({ length: 14 }, (_, i) => ({ ...OWN[1], coin: `C${i}`, slug: `c${i}`, symbol: `C${i}`, ctx: { ...OWN[1].ctx, dayNtlVlm: 100 - i } }));
  const html = listPage(many, null);
  assert.match(html, /<summary>All 14<svg/);
  const [shown] = html.split("<summary>All 14");
  assert.equal(shown.match(/class="mrow" /g).length, 10);
});

test("the sitemap: the list in every language, each market in search in English; dated by the day read; nothing when the venue is silent", async () => {
  const quietOne = { ...OWN[2], ctx: { ...OWN[2].ctx, dayNtlVlm: INDEX_FLOOR_USD - 1, openInterest: 1 } };
  const entries = await marketEntries(deps({ allMarkets: async () => [OWN[0], OWN[1], quietOne, ...XYZ] }), "https://rxn.gg");
  // The list in every language served, English first, each naming the others by hreflang.
  const at = (path) => LIVE_LOCALES.map((l) => `https://rxn.gg${localePath(l, path)}`);
  assert.equal(entries[0].url, "https://rxn.gg/markets");
  assert.equal(entries[0].lastModified, "2026-11-02");
  // Each market once, in English, with no alternates; one nobody trades is in none.
  assert.deepEqual(entries.map((e) => e.url), [...at("/markets"), ...["btc", "eth", "xyz-nvda", "xyz-tsla", "xyz-sp500"].map((s) => `https://rxn.gg/markets/${s}`)]);
  for (const e of entries.slice(LIVE_LOCALES.length)) assert.equal(e.alternates, undefined, e.url);
  if (LIVE_LOCALES.length > 1) assert.equal(entries[0].alternates.languages["x-default"], "https://rxn.gg/markets");
  assert.deepEqual(await marketEntries(deps({ allMarkets: async () => Promise.reject(new Error("x")) }), "https://rxn.gg"), []);
});

test("in search: a market page in English, when people trade it; every other language for its reader, links followed", async () => {
  const [btc] = OWN;
  assert.equal(marketInSearch(btc, "en"), true);
  for (const locale of LIVE_LOCALES.filter((l) => l !== "en")) assert.equal(marketInSearch(btc, locale), false, locale);
  // Busy by the day's volume or by what is open — either is enough.
  const day = (dayNtlVlm, openInterest, markPx = 1) => ({ ctx: { ...btc.ctx, dayNtlVlm, openInterest, markPx } });
  assert.equal(busyEnough(day(INDEX_FLOOR_USD, 0)), true);
  assert.equal(busyEnough(day(1, INDEX_FLOOR_USD)), true);
  assert.equal(busyEnough(day(INDEX_FLOOR_USD - 1, 1000, 99)), false);
  const en = await (await serveMarket("xyz-nvda", deps())).text();
  assert.match(en, /<meta name="robots" content="index, follow, max-image-preview:large">/);
  assert.doesNotMatch(en, /hreflang=/, "one language in search: no alternates");
  const uk = await (await serveMarket("xyz-nvda", deps(), "uk")).text();
  assert.match(uk, /<meta name="robots" content="noindex, follow">/);
  assert.match(uk, /<link rel="canonical" href="https:\/\/rxn\.gg\/uk\/markets\/xyz-nvda">/);
  assert.doesNotMatch(uk, /hreflang=/);
  const quiet = marketPage({ market: { ...XYZ[0], ctx: { ...XYZ[0].ctx, dayNtlVlm: 10, openInterest: 1 } }, line: [], weekend: null, related: [], api: API });
  assert.match(quiet, /<meta name="robots" content="noindex, follow">/);
  // The list stays in every language, each naming the others.
  const list = await (await serveList(deps(), "uk")).text();
  assert.match(list, /<meta name="robots" content="index, follow, max-image-preview:large">/);
  assert.match(list, /hreflang="x-default" href="https:\/\/rxn\.gg\/markets"/);
});

test("market page words stay unique per venue: the same symbol on two dexes gets two titles", () => {
  const io = marketsOf("io", "EntropyIO", snap([asset("io:NVDA")], { "io:NVDA": ctx() }), NOTES);
  assert.notEqual(marketWords(io[0]).title, marketWords(XYZ[0]).title);
  assert.match(marketPage({ market: io[0], line: [], weekend: null, related: [], api: API }), /<dt>Venue<\/dt><dd>EntropyIO · HIP-3<\/dd>/);
});

test("a read is shared while kept; a venue that refuses gets the last good answer, and with none the asker hears it", async () => {
  let asks = 0;
  const ok = async () => ++asks;
  assert.equal(await keep("t:a", 1000, ok, 0), 1);
  assert.equal(await keep("t:a", 1000, ok, 500), 1, "kept: the venue is not asked again");
  assert.equal(await keep("t:a", 1000, async () => Promise.reject(new Error("Hyperliquid answered 429")), 2000), 1, "refused: the last good answer");
  await assert.rejects(keep("t:b", 1000, async () => Promise.reject(new Error("Hyperliquid answered 429")), 0), /429/);
  assert.equal(await keep("t:b", 1000, ok, 1), 2, "a refusal is not kept: the next asker tries again");
});

test("the list's names: a pre-IPO company by its name with its pair under it; a crypto index among the indices; units said", () => {
  const notes = { "io:OAI": { category: "preipo", displayName: "OPENAI", keywords: ["openai"] }, "para:TOTAL2": { category: "crypto", displayName: "TOTAL2", keywords: ["altcoin", "index"] }, "para:BTCD": { category: "crypto", displayName: "BTC.D", keywords: ["dominance", "index"] } };
  const io = marketsOf("io", "EntropyIO", snap([asset("io:OAI")], { "io:OAI": ctx({ markPx: 1395.8, midPx: 1395.8, prevDayPx: 1380 }) }), notes);
  const para = marketsOf("para", "Paragon", snap([asset("para:TOTAL2"), asset("para:BTCD")], { "para:TOTAL2": ctx({ markPx: 1014.7, midPx: 1014.7 }), "para:BTCD": ctx({ markPx: 60.3, midPx: 60.3 }) }), notes);
  assert.equal(io[0].cls, "preipo");
  assert.deepEqual(para.map((m) => m.cls), ["indices", "indices"]);
  const html = listPage([...io, ...para], null);
  assert.match(html, /<span class="n"><img class="lg" src="\/coins\/io-oai\.webp" alt="" width="28" height="28" loading="lazy" decoding="async"><span class="nt"><b>OpenAI<\/b><span>OAI-USD<\/span><\/span><\/span>/);
  assert.match(html, /data-k="oai oai-usd openai openai entropyio io openai"/, "found by its company");
  assert.match(html, /data-w="preipo ipo private"/, "and by its class's words, from their start");
  assert.match(html, /<details class="i"><summary aria-label="About Pre-IPO">i<\/summary>/);
  const page = marketPage({ market: io[0], line: [], weekend: null, related: [], api: API });
  assert.match(page, /<h1 class="mk-name"><img class="mk-logo" [^>]+>OpenAI<span class="mk-full">OAI-USD · pre-IPO perp<\/span><\/h1>/);
  assert.match(page, /<p class="mk-unit">EntropyIO’s own contract unit<\/p>/);
  assert.match(page, /Trade OpenAI<\/a>/);
  assert.match(marketPage({ market: para[0], line: [], weekend: null, related: [], api: API }), /<p class="mk-unit">Crypto market cap without BTC, in \$ billions<\/p>/);
  assert.match(marketPage({ market: para[1], line: [], weekend: null, related: [], api: API }), /<p class="mk-unit">Bitcoin’s share of crypto market cap, in %<\/p>/);
  assert.ok(!marketPage({ market: OWN[0], line: [], weekend: null, related: [], api: API }).includes('<p class="mk-unit">'), "a dollar price says it all");
});

test("the exchange's chip: open with its close, closed with its next open in New York's time", () => {
  assert.equal(exchangeChip(Date.parse("2026-11-02T15:00:00Z")), '<span class="chip state open">US market open · closes 16:00 ET</span>');
  assert.equal(exchangeChip(Date.parse("2026-10-31T15:00:00Z")), '<span class="chip state">US market closed · opens Mon 09:30 ET</span>');
  assert.equal(exchangeChip(Date.parse("2026-11-02T22:00:00Z")), '<span class="chip state">US market closed · opens Tue 09:30 ET</span>');
  const hk = marketsOf("io", "EntropyIO", snap([asset("io:TCNT")], { "io:TCNT": ctx() }), { "io:TCNT": { category: "stocks", displayName: "TENCENT", keywords: ["hk700", "tencent"] } });
  assert.ok(!marketPage({ market: hk[0], line: [], weekend: null, related: [], api: API }).includes("US market"), "a Hong Kong stock has no US market chip");
});

test("a stock listed abroad does not follow a US stock: the deployer's exchange code or country says so", () => {
  const stock = (keywords) => ({ cls: "stocks", keywords });
  /* The words of xyz's own annotations (perpConciseAnnotations), 9.11. */
  for (const words of [["000660"], ["005930"], ["005380", "korea"], ["9984", "japan"], ["285a"], ["0100"], ["2513"], ["603986"], ["688825"], ["688836"], ["688256"], ["india"], ["hk700", "tencent"], ["Hong Kong"]]) {
    assert.equal(followsUs(stock(words)), false, words.join(" "));
  }
  for (const words of [[], ["nvidia", "ai"], ["sp500"], ["s&p"], ["tsla"], ["aapl", "iphone"]]) assert.equal(followsUs(stock(words)), true, words.join(" "));
  assert.equal(followsUs({ cls: "indices", keywords: [] }), false, "only a stock follows a stock");
});

test("the list's search and tabs work without a request: words on each row, a tab a class, nothing found said", () => {
  const html = listPage([...OWN, ...XYZ], null);
  assert.match(html, /<label class="search" hidden>/, "hidden until the script shows it");
  assert.match(html, /<p class="none" data-none hidden>No market matches/);
  assert.match(FIND_SCRIPT, /data-k/);
  assert.equal([...html.matchAll(/<section class="cls" data-cls="([a-z]+)"/g)].map((m) => m[1]).join(), "crypto,stocks,indices");
});

// ---------- one line a market, a mark for each, a trader's words in plain ones ----------

const NVDA_NOTES = { "xyz:NVDA": { category: "stocks", displayName: "NVDA", keywords: [] }, "io:NVDA": { category: "stocks", displayName: null, keywords: [] }, "para:TTWO": { category: "stocks", displayName: null, keywords: [] }, "mkts:BVIV": { category: null, displayName: null, keywords: [] } };
const IO = marketsOf("io", "EntropyIO", snap([asset("io:NVDA")], { "io:NVDA": ctx({ markPx: 205.6, midPx: 205.61, prevDayPx: 204, dayNtlVlm: 1e6 }) }), NVDA_NOTES);
const PARA = marketsOf("para", "Paragon", snap([asset("para:TTWO")], { "para:TTWO": ctx({ dayNtlVlm: 7e4 }) }), NVDA_NOTES);
const MKTS = marketsOf("mkts", "Markets By Kinetiq", snap([asset("mkts:BVIV")], { "mkts:BVIV": ctx({ dayNtlVlm: 9e4 }) }), NVDA_NOTES);

test("the list: a market on several venues is one line, linked to its busiest, found by every venue's words; every count is of lines and the classes add up", () => {
  const html = listPage([...OWN, ...XYZ, ...IO, ...PARA, ...MKTS], null, undefined, NOW.getTime());
  // NVIDIA on XYZ ($300M) and EntropyIO ($1M): one line, under it «2 venues», linking to XYZ's page.
  const nvidia = [...html.matchAll(/<a class="mrow" href="([^"]+)" data-k="([^"]*)"[^>]*>(.*?)<\/a>/g)].filter((m) => m[3].includes("<b>NVIDIA</b>"));
  assert.equal(nvidia.length, 1, "one line");
  assert.equal(nvidia[0][1], "/markets/xyz-nvda", "the busiest venue's page");
  assert.match(nvidia[0][3], /<span>NVDA-USD · 2 venues<\/span>/);
  assert.match(nvidia[0][2], /entropyio/, "found by the other venue's words too");
  assert.doesNotMatch(nvidia[0][2], /shares|акції/, "a class's words are not matched anywhere in them");
  assert.ok(nvidia[0][0].includes(findPlain("акції")), "and by its class in any language of the site, as the search compares it");
  assert.ok(!html.includes('href="/markets/io-nvda"'), "the thinner venue is reached from the market's page");
  // The counts: 3 crypto + 3 stock lines (NVIDIA, TSLA, Take-Two; NVIDIA once) + 2 indices (the S&P 500; mkts:BVIV, which
  // its venue files under none and RXN among the indices) = 8 lines of 9 markets.
  const tabs = Object.fromEntries([...html.matchAll(/data-tab="([a-z]+)"[^>]*>[^<]*<span>(\d+)<\/span>/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(tabs, { all: 8, crypto: 3, stocks: 3, indices: 2 });
  assert.equal(Object.entries(tabs).filter(([k]) => k !== "all").reduce((n, [, v]) => n + v, 0), tabs.all, "the classes add up to All");
  assert.match(html, /<p class="sub">Every Hyperliquid perp\. 8 markets\. <span class="age live" data-age data-at="\d+" data-live="Live" data-s="Updated # s ago" data-m="Updated # min ago">Live<\/span><\/p>/, "the count of lines, and Live while the list is fresh");
  const stocks = html.slice(html.indexOf('id="c-stocks"'));
  assert.match(stocks, /^id="c-stocks">Stocks<span>3<\/span>/);
  // A mark on every line: the venue's logo, or the ticker's letters where no venue shows one.
  assert.match(html, /<img class="lg" src="\/coins\/btc\.webp"/);
  assert.match(html, /<span class="lg lt" aria-hidden="true">TT<\/span><span class="nt"><b>Take-Two<\/b><span>TTWO-USD<\/span>/);
  assert.match(html, /<span class="lg lt" aria-hidden="true">BV<\/span>/);
  assert.ok(!/<b>(xyz|io|para|mkts):/.test(html), "no venue code as a name");
  // The «i» beside the count: funding, open interest and «2 venues» in plain words.
  const about = html.match(/<div class="sub-row">(.*?)<\/div><\/details><\/div>/)?.[1] ?? "";
  assert.match(about, /<summary aria-label="About these figures">i<\/summary>/);
  assert.match(about, /<p><b>Funding 1h<\/b> Paid every hour between longs and shorts\. Positive: longs pay shorts\.<\/p>/);
  assert.match(about, /<p><b>Open interest<\/b> The value of all positions open in this market right now/);
  assert.match(about, /<p><b>2 venues<\/b> A market listed by more than one venue is one line/);
});

test("a market's page lists its other venues with their prices and links; its related markets never repeat it; funding and open interest have an «i», mark and oracle plain words", async () => {
  const all = [...OWN, ...XYZ, ...IO];
  const html = await (await serveMarket("xyz-nvda", deps({ allMarkets: async () => all }))).text();
  const venues = html.match(/<section class="more venues"[^>]*>(.*?)<\/section>/)?.[1] ?? "";
  assert.match(venues, /<h2 id="venues-title">NVIDIA on 2 venues<\/h2>/);
  assert.match(venues, /Each runs its own market/, "why prices differ");
  assert.match(venues, /<span class="here" aria-current="page"><b>XYZ<\/b><span>205\.520<\/span><span class="chg up">\+0\.75%<\/span><\/span><a href="\/markets\/io-nvda" data-coin="io:NVDA" data-state="\/api\/market\/delisted\?dex=io"><b>EntropyIO<\/b><span>205\.610<\/span><span class="chg up">\+0\.79%<\/span><\/a>/);
  const io = await (await serveMarket("io-nvda", deps({ dexMarkets: async (dex) => (dex === "io" ? IO : []), allMarkets: async () => all }))).text();
  assert.match(io, /<a href="\/markets\/xyz-nvda" data-coin="xyz:NVDA" data-state="\/api\/market\/delisted\?dex=xyz"><b>XYZ<\/b>/, "and back from the thinner venue");
  // Alone in its name: no such section; a venue that can't be read costs the section, never the page.
  assert.ok(!(await (await serveMarket("xyz-tsla", deps())).text()).includes('class="more venues"'));
  const quiet = await serveMarket("xyz-nvda", deps({ allMarkets: async () => Promise.reject(new Error("429")) }));
  assert.equal(quiet.status, 200);
  assert.ok(!(await quiet.text()).includes('class="more venues"'));
  // Crypto pages read no other dex.
  let read = 0;
  await serveMarket("btc", deps({ allMarkets: async () => (read++, all) }));
  assert.equal(read, 0);
  // The four numbers: funding and open interest each with its «i»; Details: mark and oracle in plain words.
  const [before, after] = html.split('<details class="details mk-more">');
  assert.match(before, /<dt>Funding, 1h<details class="i"><summary aria-label="About funding">i<\/summary><div class="i-in"><p>Paid every hour between longs and shorts\. Positive: longs pay shorts\.<\/p><\/div><\/details><\/dt>/);
  assert.match(before, /<dt>Open interest<details class="i"><summary aria-label="About open interest">i<\/summary>/);
  assert.match(after, /<dt>Mark price<\/dt><dd>205\.500<small>PnL, margin and liquidation follow it<\/small><\/dd>/);
  assert.match(after, /<dt>Oracle price<\/dt><dd>100\.200<small>The outside reference price; funding pulls the perp toward it<\/small><\/dd>/);
  // Every word of the page in the page's language: the venues' section and the «i»s in Ukrainian too.
  const uk = await (await serveMarket("xyz-nvda", deps({ allMarkets: async () => all }), "uk")).text();
  assert.match(uk, /<h2 id="venues-title">NVIDIA на 2 майданчиках|<h2 id="venues-title">[^<]*NVIDIA[^<]*<\/h2>/);
  assert.ok(!uk.includes("PnL, margin and liquidation follow"), "no English left on a Ukrainian page");
});

test("a market's chips say names, never a pair beside names; a long name may wrap; a dark logo stands on a light disc", () => {
  const notes = { "xyz:SMSN": { category: "stocks", displayName: "SMSN", keywords: [] }, "xyz:SKHX": { category: "stocks", displayName: "SKHYNIX", keywords: [] }, "xyz:SKHY": { category: "stocks", displayName: "SKHY", keywords: [] }, "xyz:ZZZQ": { category: "stocks", displayName: null, keywords: [] } };
  const stocks = marketsOf("xyz", "XYZ", snap(["xyz:SMSN", "xyz:SKHX", "xyz:SKHY", "xyz:ZZZQ"].map((c) => asset(c)), Object.fromEntries(["xyz:SMSN", "xyz:SKHX", "xyz:SKHY", "xyz:ZZZQ"].map((c) => [c, ctx()]))), notes, {});
  const [samsung, ...related] = stocks;
  const html = marketPage({ market: samsung, line: [], weekend: null, related, api: API });
  const chips = [...(html.match(/<section class="more" aria-labelledby="more-title">(.*?)<\/section>/)?.[1] ?? "").matchAll(/<b>([^<]*)<\/b>/g)].map((m) => m[1]);
  assert.deepEqual(chips, ["SK hynix", "SK hynix ADR", "ZZZQ"], "a name, or the symbol alone where RXN has none — no «-USD» among names");
  assert.match(html, /<h1 class="mk-name long">/);
  assert.ok(!/\.mk-name\{[^}]*white-space:nowrap/.test(MARKETS_CSS), "«Samsung Electronics» wraps instead of running under the chart");
  // ETH's mark is drawn dark on a clear ground: on the page's ink it stands on a light disc; BTC's own orange needs none.
  const eth = OWN.find((m) => m.coin === "ETH");
  assert.match(marketPage({ market: eth, line: [], weekend: null, related: [], api: API }), /<img class="mk-logo pad" src="\/coins\/eth\.webp"/);
  assert.match(marketPage({ market: OWN[0], line: [], weekend: null, related: [], api: API }), /<img class="mk-logo" src="\/coins\/btc\.webp"/);
  assert.match(MARKETS_CSS, /\.mk-logo\.pad,\.mrow \.lg\.pad\{[^}]*background:#eef1ff/);
});

test("the list's columns order it: every head but the market's is a button in a column head with aria-sort, the volume's descending; each line carries its figures", () => {
  const html = listPage([...OWN, ...XYZ], null);
  const heads = [...html.matchAll(/<span role="columnheader" class="([a-z])" aria-sort="([a-z]+)"><button type="button" class="sh" data-sort="([a-z])"/g)].map((m) => [m[3], m[2]]);
  assert.deepEqual(heads.slice(0, 5), [["p", "none"], ["c", "none"], ["v", "descending"], ["f", "none"], ["o", "none"]]);
  assert.match(html, /data-sort="v" data-dir="desc"/, "the page opens in the volume's order");
  assert.match(html, /<div class="heads" role="table" aria-labelledby="c-crypto"><div class="mrow headrow" role="row"><span role="columnheader">/, "a table of its own, named by its class");
  assert.match(SORT_SCRIPT, /aria-sort/, "the script keeps aria-sort with the order");
  const line = html.match(/<a class="mrow" href="\/markets\/btc"[^>]*>/)[0];
  for (const key of ["sp", "sc", "sv", "sf", "so"]) assert.match(line, new RegExp(`data-${key}="-?[0-9.e-]+"`), key);
  assert.match(SORT_SCRIPT, /data-sort/);
  assert.ok(MARKETS_SCRIPT.endsWith(SORT_SCRIPT), "one script, named by hash");
  assert.doesNotMatch(SORT_SCRIPT, /fetch|innerHTML|eval/, "it only moves the lines it has");
});

/** The list's search as a browser runs it, on a stand-in page: which lines stay in view for what is typed. */
function findOn(lines, typed) {
  const input = { value: "", parentNode: {}, addEventListener(_event, run) { this.run = run; } };
  const bar = { querySelector: () => input, querySelectorAll: () => [] };
  const rows = lines.map(([k, w]) => ({ hidden: false, getAttribute: (name) => (name === "data-k" ? k : name === "data-w" ? w : null) }));
  const section = { hidden: false, getAttribute: (name) => (name === "data-cls" ? "stocks" : null), querySelectorAll: () => rows, querySelector: () => null };
  const none = { hidden: true };
  const document = { querySelector: (sel) => (sel === "[data-find]" ? bar : sel === "[data-none]" ? none : null), querySelectorAll: (sel) => (sel === "[data-cls]" ? [section] : []) };
  new Function("document", FIND_SCRIPT)(document);
  input.value = typed;
  input.run();
  return rows.map((r) => !r.hidden);
}

test("the list's search: a class's words from three letters and from their start — «ar» never pulls every stock in by «shares»", () => {
  // As the page writes them: the class's words as the search compares them (`findPlain`).
  const plainWords = (words) => words.map(findPlain).join(" ");
  const lines = [
    ["nvda nvda-usd nvidia xyz", plainWords(["stocks", "stock", "shares", "equities", "акції"])],
    ["arb arb-usd arbitrum hyperliquid", plainWords(["crypto", "coins", "крипта"])],
    ["gold gold-usd xyz", plainWords(["commodities", "metals", "золото", "금"])],
  ];
  assert.deepEqual(findOn(lines, "ar"), [false, true, false], "ARB by its ticker; no stock by «shares»");
  assert.deepEqual(findOn(lines, "sha"), [true, false, false], "three letters: the class's word from its start");
  assert.deepEqual(findOn(lines, "акції"), [true, false, false]);
  assert.deepEqual(findOn(lines, "Золото"), [false, false, true], "any case, any script");
  assert.deepEqual(findOn(lines, "금"), [false, false, true], "one Korean sign: a whole word");
  assert.deepEqual(findOn(lines, ""), [true, true, true]);
});

test("a market's page: «—» under «Oracle price» where the venue gives no oracle — never the mark under its name", () => {
  const own = marketPage({ market: XYZ[0], line: [], weekend: null, related: [], api: API });
  assert.match(own, /<dt>Oracle price<\/dt><dd>[0-9.,]+<small>/, "the venue's oracle, as a price");
  const none = marketPage({ market: { ...XYZ[0], ctx: { ...XYZ[0].ctx, oraclePx: XYZ[0].ctx.markPx, oracleMissing: true } }, line: [], weekend: null, related: [], api: API });
  assert.match(none, /<dt>Oracle price<\/dt><dd>—<small>/);
});

// ---------- A listed company's pre-IPO contract, a delisted market, the list's age ----------

// Anthropic on 21.11, two days after its Nasdaq listing: trade.xyz and Paragon file it under stocks, EntropyIO's contract is
// still pre-IPO (in its own unit: 1,540 beside a share's 87) and the busiest of the three; OpenAI no one lists.
const LISTED_NOTES = {
  "xyz:ANT": { category: "stocks", displayName: "ANT", keywords: ["anthropic", "claude"] },
  "para:ANTH": { category: "stocks", displayName: "ANTH", keywords: ["anthropic"] },
  "io:ANTH": { category: "preipo", displayName: "ANT", keywords: ["anthropic"] },
  "io:OAI": { category: "preipo", displayName: "OPENAI", keywords: ["openai"] },
};
const ANT_XYZ = marketsOf("xyz", "XYZ", snap([asset("xyz:ANT")], { "xyz:ANT": ctx({ markPx: 87.1, midPx: 87.12, prevDayPx: 80, dayNtlVlm: 9e6 }) }), LISTED_NOTES);
const ANT_PARA = marketsOf("para", "Paragon", snap([asset("para:ANTH")], { "para:ANTH": ctx({ markPx: 86.9, midPx: 86.9, prevDayPx: 81, dayNtlVlm: 4e4 }) }), LISTED_NOTES);
const ANT_IO = marketsOf("io", "EntropyIO", snap([asset("io:ANTH"), asset("io:OAI")], { "io:ANTH": ctx({ markPx: 1540, midPx: 1540.5, prevDayPx: 1500, dayNtlVlm: 2.6e7, funding: 0.0002 }), "io:OAI": ctx({ markPx: 900, midPx: 900, prevDayPx: 880, dayNtlVlm: 3e6, funding: 0.00005 }) }), LISTED_NOTES);
const ANTHROPIC = [...ANT_XYZ, ...ANT_PARA, ...ANT_IO];

test("Anthropic once listed: one line among the stocks at a share's price; EntropyIO's contract a venue of it in its own unit; Pre-IPO keeps OpenAI", () => {
  const io = ANT_IO.find((m) => m.coin === "io:ANTH");
  assert.deepEqual([io.cls, io.preipo, io.listed], ["stocks", true, true]);
  assert.deepEqual([ANT_XYZ[0].cls, ANT_XYZ[0].preipo], ["stocks", undefined]);
  const oai = ANT_IO.find((m) => m.coin === "io:OAI");
  assert.deepEqual([oai.cls, oai.preipo, oai.listed], ["preipo", true, undefined]);
  const html = listPage(ANTHROPIC, null);
  const tabs = Object.fromEntries([...html.matchAll(/data-tab="([a-z]+)"[^>]*>[^<]*<span>(\d+)<\/span>/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(tabs, { all: 2, stocks: 1, preipo: 1 }, "Anthropic one stock line, OpenAI the one pre-IPO line");
  const line = [...html.matchAll(/<a class="mrow" href="([^"]+)"[^>]*>(.*?)<\/a>/g)].find((m) => m[2].includes("<b>Anthropic</b>"));
  assert.equal(line[1], "/markets/xyz-ant", "the line shows a share's price, never EntropyIO's busier contract in its own unit");
  assert.match(line[2], /<span>ANT-USD · 3 venues<\/span><\/span><\/span><span class="p">87\.1200<\/span>/);
  // A listed company whose only venue here is a pre-IPO contract (Cerebras: CBRS at EDGAR, EntropyIO's CRBS): the stock
  // line shows the contract and says so — its price is the venue's own unit.
  const crbs = marketsOf("io", "EntropyIO", snap([asset("io:CRBS")], { "io:CRBS": ctx({ dayNtlVlm: 1e6 }) }), { "io:CRBS": { category: "preipo", displayName: "CEREBRAS", keywords: [] } });
  assert.equal(crbs[0].cls, "stocks");
  assert.match(listPage(crbs, null), /<b>Cerebras<\/b><span>CRBS-USD · Pre-IPO<\/span>/);
});

test("EntropyIO's Anthropic page: a pre-IPO contract of a listed company — its own unit, its line and «i», no «before it lists», no US market chip", () => {
  const io = ANT_IO.find((m) => m.coin === "io:ANTH");
  const html = marketPage({ market: io, line: [], weekend: null, related: [], venues: [ANT_XYZ[0], ANT_PARA[0]], api: API, now: Date.parse("2026-11-23T15:00:00Z") });
  assert.match(html, /<p class="mk-unit">EntropyIO’s own contract unit<\/p><div class="mk-pre"><span>Pre-IPO contract · not a share<\/span><details class="i"><summary aria-label="About this pre-IPO contract">i<\/summary>/);
  const words = html.match(/<div class="mk-pre">.*?<p>(.*?)<\/p>/)[1];
  assert.equal(words, "This is not a share. Anthropic now trades on an exchange, but this contract is still EntropyIO’s own: its oracle sets the price, in a contract unit of its own. Funding can run very high: 175.2% a year at the current rate. The order book is thin, and the venue can close the market or move it elsewhere.");
  assert.doesNotMatch(html, /before (it|Anthropic) lists/);
  assert.doesNotMatch(html, /US market (open|closed)/, "a contract the venue prices keeps no exchange's hours");
  assert.match(html, /<span class="mk-full">ANTH-USD · pre-IPO perp<\/span>/);
  assert.match(html, /<span class="rubric">Pre-IPO<\/span>/, "the kicker says what the contract is, not the line's class");
  // On a share's page the contract stands among the venues, marked: its price is no share's.
  const xyz = marketPage({ market: ANT_XYZ[0], line: [], weekend: null, related: [], venues: [io, ANT_PARA[0]], api: API, now: Date.parse("2026-11-23T15:00:00Z") });
  assert.match(xyz, /<b>EntropyIO<\/b><span>1,540\.50<\/span><span class="chg up">\+2\.70%<\/span><small>venue’s own unit<\/small>/);
  assert.match(xyz, /<b>Paragon<\/b><span>86\.9000<\/span><span class="chg up">\+7\.28%<\/span><\/a>/, "a share on another venue is no other unit");
  assert.doesNotMatch(xyz, /class="mk-pre"/, "the share itself is no pre-IPO contract");
  assert.match(xyz, /US market open · closes 16:00 ET/);
});

test("OpenAI, before any listing: the paragraph says «before OpenAI lists», with its funding a year; the same words in Ukrainian", () => {
  const oai = ANT_IO.find((m) => m.coin === "io:OAI");
  const html = marketPage({ market: oai, line: [], weekend: null, related: [], api: API });
  assert.match(html, /This is not a share\. EntropyIO sets its price with its own oracle before OpenAI lists, in a contract unit of its own\. Funding can run very high: 43\.8% a year at the current rate\./);
  const uk = marketPage({ market: oai, line: [], weekend: null, related: [], api: API, say: sayOf("uk") });
  assert.match(uk, /Контракт pre-IPO · не акція/);
  assert.match(uk, /Це не акція\. EntropyIO задає ціну власним оракулом до лістингу OpenAI, у власній одиниці контракту\. Фінансування може бути дуже високим: 43,8% на рік за поточної ставки\./);
});

test("a pre-IPO contract RXN has no name for still says so under its price: the line stands by the venue's word, not by a known company", () => {
  // A venue files a company RXN's names don't know yet; the venue's word alone makes it a pre-IPO contract.
  const notes = { "io:NEWCO": { category: "preipo", displayName: "NEWCO", keywords: [] } };
  const [m] = marketsOf("io", "EntropyIO", snap([asset("io:NEWCO")], { "io:NEWCO": ctx({ markPx: 40, midPx: 40, prevDayPx: 39, dayNtlVlm: 2e5 }) }), notes);
  assert.deepEqual([m.cls, m.preipo], ["preipo", true]);
  const html = marketPage({ market: m, line: [], weekend: null, related: [], api: API });
  assert.match(html, /<div class="mk-pre"><span>Pre-IPO contract · not a share<\/span>/);
  assert.match(html, /This is not a share\. EntropyIO sets its price with its own oracle before NEWCO lists/);
  // A share is no contract, named or not.
  assert.doesNotMatch(marketPage({ market: XYZ[0], line: [], weekend: null, related: [], api: API }), /class="mk-pre"/);
});

/**
 * A market's page as a browser runs its live price, on a stand-in page. `mids` — each ask of `allMids` in turn, as the
 * venue gives them ("busy" — a refusal); `states` — each ask of which markets the dex's venue delisted (the site's own
 * answer); `step` — how far the clock moves between ticks (ten seconds, as the page asks).
 */
async function liveOn({ mids = [], states = [], ticks = mids.length, coin = "vntl:SPACEX", dex = "vntl", step = 10_000, chips = [], others = {} } = {}) {
  const attrs = { "data-coin": coin, "data-dex": dex, "data-api": API, "data-state": `/api/market/delisted?dex=${dex}`, "data-prev": "100", "data-dec": "2" };
  const px = { textContent: "101.00", className: "" };
  const ch = { textContent: "+1.00%", className: "chg up" };
  const word = { hidden: true };
  const note = { hidden: true };
  const act = { hidden: false };
  const stats = { hidden: false };
  const page = { getAttribute: (n) => attrs[n] ?? null, querySelector: (sel) => (sel === "[data-px]" ? px : sel === "[data-chg]" ? ch : null), querySelectorAll: (sel) => (sel === "[data-gone-word],[data-gone-note]" ? [word, note] : []) };
  // The chips of other markets: each its coin and where its dex's delisted markets are asked (`chipState`).
  const chipEls = chips.map(([chipCoin, chipState]) => ({ hidden: false, coin: chipCoin, getAttribute: (n) => (n === "data-coin" ? chipCoin : n === "data-state" ? chipState : null) }));
  const document = { hidden: false, querySelector: (sel) => (sel === "[data-live][data-api]" ? page : null), querySelectorAll: (sel) => (sel === "[data-gone-hide]" ? [act, stats] : sel === "a[data-coin][data-state]" ? chipEls : []), addEventListener() {} };
  let clock = Date.parse("2026-11-22T12:00:00Z");
  const FakeDate = { now: () => clock };
  let tick = null;
  let stopped = false;
  const asked = { mids: 0, state: 0, urls: [] };
  const answer = (a) => (a === "busy" ? { ok: false, json: async () => null } : { ok: true, json: async () => a });
  const fetch = async (url, init) => {
    asked.urls.push(url);
    if (url === API && init?.method === "POST") {
      asked.mids += 1;
      return answer(mids.shift() ?? {});
    }
    if (url in others) return answer(others[url]);
    asked.state += 1;
    return answer(states.shift() ?? { delisted: [] });
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  new Function("document", "fetch", "setInterval", "clearInterval", "Date", LIVE_SCRIPT)(document, fetch, (run) => ((tick = run), 1), () => (stopped = true), FakeDate);
  await settle();
  const seen = [px.textContent];
  for (let i = 0; i < ticks; i++) {
    clock += step;
    tick();
    await settle();
    await settle();
    seen.push(px.textContent);
  }
  return { seen, px, word, note, act, stats, stopped, asked, ch, chips: chipEls };
}

/** EntropyIO's list as the venue answered it (`engine/fixtures/meta-io.json`): `io:GONE` delisted, its last price 22.5. */
const META_IO = JSON.parse(readFileSync(new URL("../../engine/fixtures/meta-io.json", import.meta.url), "utf8"));
/** The venue's mids of that dex: a delisted market's last price is still among them, as on 21.11 (`io:AMD`, every `vntl:*`). */
const MIDS_IO = { "io:SNDK": "38.71", "io:ANTH": "1540.5", "io:GONE": "22.5" };

test("a delisted market keeps its price in the venue's mids: its list says it is delisted, the site answers so, and the page greys its last price at once", async () => {
  // The server reads the delisted markets from the same answer it keeps for the list.
  assert.deepEqual(parseDexAnswer(META_IO).delisted, ["io:GONE"]);
  assert.ok(Number(MIDS_IO["io:GONE"]) > 0, "the mids alone would show it live");
  const res = await serveDelisted("io", { delisted: async (dex) => (dex === "io" ? { delisted: parseDexAnswer(META_IO).delisted, at: 1 } : null) });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), DELISTED_CACHE, "a minute on the CDN: open pages weigh on the venue as one read");
  const state = await res.json();
  assert.deepEqual(state, { dex: "io", delisted: ["io:GONE"], at: 1 });
  // A page drawn before (a copy the CDN kept): the first answer puts it right; the mids are never asked for a price.
  const run = await liveOn({ coin: "io:GONE", dex: "io", states: [state], mids: [MIDS_IO, MIDS_IO], ticks: 2 });
  assert.deepEqual(run.seen, ["101.00", "101.00", "101.00"], "its last price stays, never the mids' frozen one written as live");
  assert.equal(run.px.className, "gone", "grey");
  assert.deepEqual([run.word.hidden, run.note.hidden, run.act.hidden, run.stats.hidden, run.stopped, run.ch.textContent], [false, false, true, true, true, ""], "«Delisted — last price» and its note show; the button and the day's figures go");
  assert.deepEqual([run.asked.state, run.asked.mids], [1, 0], "the asking stops");
  // A market of the same dex that trades is untouched by its neighbour's delisting.
  const live = await liveOn({ coin: "io:SNDK", dex: "io", states: [state], mids: [MIDS_IO] });
  assert.deepEqual([live.seen.at(-1), live.px.className, live.word.hidden], ["38.71", "", true]);
});

test("a market delisted while its page is open: the venue's list is asked once a minute — the price it held stays, grey, beside «Delisted — last price»", async () => {
  const frozen = { "vntl:SPACEX": "102.5" };
  // Live at first; delisted from the second ask of the list on — the mids go on giving the same price.
  const run = await liveOn({ states: [{ delisted: [] }, { delisted: ["vntl:SPACEX", "vntl:BIOTECH"] }], mids: Array.from({ length: 8 }, () => frozen), ticks: 8 });
  assert.deepEqual(run.seen, ["101.00", "102.50", "102.50", "102.50", "102.50", "102.50", "102.50", "102.50", "102.50"]);
  assert.equal(run.asked.state, 2, "as the page opened and a minute later: never once a tick");
  assert.equal(run.px.className, "gone");
  assert.deepEqual([run.word.hidden, run.note.hidden, run.act.hidden, run.stats.hidden, run.stopped], [false, false, true, true, true]);
  assert.ok(run.asked.mids <= 6, "no ask of the mids after the list said it");
  // The site's answer did not come, or came with nothing: the page goes on, the price live.
  const quiet = await liveOn({ states: ["busy", "busy"], mids: [{ "vntl:SPACEX": "103" }, { "vntl:SPACEX": "104" }] });
  assert.deepEqual([quiet.seen.at(-1), quiet.px.className, quiet.stopped], ["104.00", "", false]);
});

test("a copy the CDN kept from before a delisting: the chips of markets now gone hide — this dex's and another's — and the page's own market goes grey", async () => {
  // Biotech's page drawn while Ventuals traded; its chip to the Nuclear index, a chip to the same market on another venue.
  const chips = [["vntl:NUCLEAR", "/api/market/delisted?dex=vntl"], ["vntl:ROBOT", "/api/market/delisted?dex=vntl"], ["io:BIOTECH", "/api/market/delisted?dex=io"]];
  const gone = await liveOn({ coin: "vntl:BIOTECH", dex: "vntl", chips, states: [{ delisted: ["vntl:BIOTECH", "vntl:NUCLEAR"] }], others: { "/api/market/delisted?dex=io": { delisted: ["io:BIOTECH"] } }, mids: [{ "vntl:BIOTECH": "120" }], ticks: 1 });
  assert.deepEqual(gone.chips.map((c) => [c.coin, c.hidden]), [["vntl:NUCLEAR", true], ["vntl:ROBOT", false], ["io:BIOTECH", true]], "a chip to a page that is gone hides; one that trades stays");
  assert.deepEqual([gone.px.className, gone.stopped, gone.asked.state], ["gone", true, 1], "the page's own market as before: one ask of its dex");
  assert.ok(gone.asked.urls.includes("/api/market/delisted?dex=io"), "another dex's chip asks its own dex, once");
  // A page whose market trades still hides a neighbour's chip delisted since — and goes on asking.
  const live = await liveOn({ coin: "vntl:ROBOT", dex: "vntl", chips: [["vntl:NUCLEAR", "/api/market/delisted?dex=vntl"]], states: [{ delisted: ["vntl:NUCLEAR"] }], mids: [{ "vntl:ROBOT": "99" }], ticks: 1 });
  assert.deepEqual([live.chips[0].hidden, live.px.className, live.stopped, live.seen.at(-1)], [true, "", false, "99.00"]);
  // The page writes each chip's coin and its dex's place to ask, the other venues' too; without a place, the chips stay bare.
  const twin = { ...XYZ[0], coin: "flx:TSLA", slug: "flx-tsla", dex: "flx", venue: "Felix Exchange" };
  const html = marketPage({ market: XYZ[0], line: [], weekend: null, related: [XYZ[1]], venues: [twin], api: API, state: "/api/market/delisted?dex=xyz", stateOf: (dex) => `/api/market/delisted?dex=${dex}` });
  assert.ok(html.includes(`data-coin="${XYZ[1].coin}" data-state="/api/market/delisted?dex=xyz"`), "a chip of this dex");
  assert.ok(html.includes('data-coin="flx:TSLA" data-state="/api/market/delisted?dex=flx"'), "a chip of another venue asks its own dex");
  assert.doesNotMatch(marketPage({ market: XYZ[0], line: [], weekend: null, related: [XYZ[1]], api: API }), /data-state=/);
});

test("a market gone from the mids altogether: after two answers without it the same — its last price grey, «Delisted — last price», the asking stops", async () => {
  const run = await liveOn({ mids: [{ "vntl:SPACEX": "102.5" }, {}, "busy", { "vntl:SPACEX": "103" }, {}, {}, {}] });
  assert.deepEqual(run.seen, ["101.00", "102.50", "102.50", "102.50", "103.00", "103.00", "103.00", "103.00"], "one answer without it is not enough, a busy venue is none");
  assert.deepEqual([run.px.className, run.word.hidden, run.note.hidden, run.act.hidden, run.stats.hidden, run.stopped, run.ch.textContent], ["gone", false, false, true, true, true, ""]);
  assert.equal(run.asked.mids, 6, "no ask after the market is gone");
  // The page carries its words for it, in its language; without a place to ask, it asks only the mids.
  const html = marketPage({ market: XYZ[0], line: [], weekend: null, related: [], api: API, state: "/api/market/delisted?dex=xyz", say: sayOf("uk") });
  assert.match(html, /<span class="mk-day" data-gone-hide>[^<]*<\/span><span class="mk-last" data-gone-word hidden>Знято з торгів — остання ціна<\/span><\/div>/);
  assert.match(html, /<p class="mk-gone" data-gone-note hidden>Майданчик зняв цей ринок з торгів: він більше не торгується, а останні цифри не оновлюються\.<\/p><div class="mk-act" data-gone-hide>/);
  assert.match(html, /<dl class="mk-stats" data-gone-hide>/);
  assert.doesNotMatch(marketPage({ market: XYZ[0], line: [], weekend: null, related: [], api: API }), /data-state=/);
});

test("which markets a dex delisted is read from the list the server keeps anyway: one read of the venue for many asks, none for a dex it does not list", async () => {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body.dex === undefined ? body.type : `${body.type}:${body.dex}`);
    const answer = body.type === "perpDexs" ? JSON.parse(readFileSync(new URL("../../engine/fixtures/perp-dexs.json", import.meta.url), "utf8")) : body.type === "metaAndAssetCtxs" && body.dex === "io" ? META_IO : null;
    return new Response(JSON.stringify(answer), { status: answer ? 200 : 500 });
  };
  try {
    const first = await delistedOf("io");
    assert.deepEqual(first.delisted, ["io:GONE"]);
    await delistedOf("io");
    await delistedOf("io");
    assert.deepEqual(asked, ["perpDexs", "metaAndAssetCtxs:io"], "kept: three asks, one read of the dex");
    assert.equal(await delistedOf("nope"), null);
    assert.ok(!asked.includes("metaAndAssetCtxs:nope"), "a name the venue does not list is never read");
  } finally {
    globalThis.fetch = real;
  }
});

test("the site's answer of delisted markets: a dex the venue lists, sorted; none for a name it does not list or one that is no name; a venue that did not answer is never kept", async () => {
  const deps = { delisted: async (dex) => (dex === "vntl" ? { delisted: ["vntl:NUCLEAR", "vntl:BIOTECH"], at: 5 } : dex === "" ? { delisted: [], at: 6 } : null) };
  assert.deepEqual(await (await serveDelisted("vntl", deps)).json(), { dex: "vntl", delisted: ["vntl:BIOTECH", "vntl:NUCLEAR"], at: 5 });
  assert.deepEqual(await (await serveDelisted("", deps)).json(), { dex: "", delisted: [], at: 6 }, "Hyperliquid's own perps");
  assert.deepEqual(await (await serveDelisted(null, deps)).json(), { dex: "", delisted: [], at: 6 });
  const none = await serveDelisted("nope", deps);
  assert.deepEqual([none.status, none.headers.get("cache-control")], [404, NO_DEX_CACHE]);
  for (const bad of ["../x", "XYZ", "a".repeat(17), "<b>"]) assert.equal((await serveDelisted(bad, deps)).status, 400, bad);
  const down = await serveDelisted("vntl", { delisted: async () => Promise.reject(new Error("Hyperliquid answered 429")) });
  assert.deepEqual([down.status, down.headers.get("cache-control")], [503, NO_CACHE]);
  assert.equal(delistedPath("xyz"), "/api/market/delisted?dex=xyz");
});

test("the list's age: Live under a minute, then how long ago Hyperliquid answered — drawn by the server and counted again in the browser", () => {
  const now = Date.parse("2026-11-21T12:00:00Z");
  assert.match(ageHtml(now - 30_000, now), />Live<\/span>$/);
  assert.match(ageHtml(now - 75_000, now), /^<span class="age" data-age data-at="\d+" data-live="Live" data-s="Updated # s ago" data-m="Updated # min ago">Updated 75 s ago<\/span>$/);
  assert.match(ageHtml(now - 300_000, now), />Updated 5 min ago<\/span>$/);
  assert.match(ageHtml(now - 75_000, now, sayOf("uk")), /data-s="Оновлено # с тому" data-m="Оновлено # хв тому">Оновлено 75 с тому<\/span>$/);
  // The oldest read of the list counts: a dex answered from the last good read says the list's age.
  const old = [...OWN.map((m) => ({ ...m, readAt: now - 10_000 })), ...XYZ.map((m) => ({ ...m, readAt: now - 130_000 }))];
  assert.match(listPage(old, null, undefined, now), /<p class="sub">Every Hyperliquid perp\. 6 markets\. <span class="age" data-age data-at="\d+"[^>]*>Updated 2 min ago<\/span><\/p>/);
  // The browser counts from the moment Hyperliquid answered.
  const el = (at) => {
    const attrs = { "data-at": String(at), "data-live": "Live", "data-s": "Updated # s ago", "data-m": "Updated # min ago" };
    return { textContent: "", className: "", getAttribute: (n) => attrs[n] ?? null };
  };
  const run = (at) => {
    const a = el(at);
    new Function("document", "setInterval", AGE_SCRIPT)({ querySelector: (sel) => (sel === "[data-age]" ? a : null) }, () => 1);
    return [a.textContent, a.className];
  };
  assert.deepEqual(run(Date.now() - 20_000), ["Live", "age live"]);
  assert.deepEqual(run(Date.now() - 90_000), ["Updated 90 s ago", "age"]);
  assert.deepEqual(run(Date.now() - 600_000), ["Updated 10 min ago", "age"]);
  assert.ok(MARKETS_SCRIPT.includes(AGE_SCRIPT), "one script, named by hash");
});

test("markets Trader OS: pulse KPI strip, quick-sort pills, Spot & HIP-3 links, and per-coin Screener/Grid/DCA actions", async () => {
  const listRes = await serveList(deps({ screener: true, spot: true, dexPages: true }));
  assert.equal(listRes.status, 200);
  const listHtml = await listRes.text();
  assert.match(listHtml, /data-testid="markets-pulse"/);
  assert.match(listHtml, /data-testid="markets-spot-bridge"[^>]*href="\/spot"/);
  assert.match(listHtml, /data-testid="markets-screener-bridge"[^>]*href="\/screener"/);
  assert.match(listHtml, /data-qsort="c:desc"/);
  assert.match(listHtml, /id="dex-list-title".*href="\/dex\/xyz"/);
  const btcHtml = await (await serveMarket("btc", deps({ screener: true, bots: true }))).text();
  assert.match(btcHtml, /data-mk-action="screener"[^>]*href="\/screener\?coin=BTC"|href="\/screener\?coin=BTC"[^>]*data-mk-action="screener"/);
  assert.match(btcHtml, /href="\/bots\/new\/grid\?coin=BTC"[^>]*data-mk-action="grid"/);
  assert.match(btcHtml, /href="\/bots\/new\/dca\?coin=BTC"[^>]*data-mk-action="dca"/);
  const stockHtml = await (await serveMarket("xyz-nvda", deps({ screener: true, bots: true }))).text();
  assert.match(stockHtml, /href="\/screener\?coin=xyz%3ANVDA"[^>]*data-mk-action="screener"/);
  assert.doesNotMatch(stockHtml, /data-mk-action="grid"|data-mk-action="dca"/, "HIP-3 stocks never offer Hyperliquid-perp Grid/DCA");
});

test("markets hub upgrades: live signals strip, 14d inline sparklines, 1-click Trade trigger, strict CSP, no banned words", async () => {
  const sparks = new Map([
    ["BTC", [100_000, 104_000, 110_010]],
    ["ETH", [4_100, 4_000, 3_900]],
  ]);
  const res = await serveList(deps({ sparks: async () => sparks }));
  assert.equal(res.status, 200);
  const html = await res.text();
  // Live signals strip: breadth bar, top funding APR, top pullback, US stocks 24/7.
  assert.match(html, /data-testid="markets-opps"/);
  assert.match(html, /class="breadth-bar"/);
  assert.match(html, /Top funding APR/);
  assert.match(html, /Top pullback 24h/);
  assert.match(html, /US stocks 24\/7/);
  // Inline 14d sparklines on rows (green for BTC up, red for ETH down, quiet dash where omitted).
  assert.match(html, /<svg class="spark"[^>]*><path[^>]*stroke="#14F195"/);
  assert.match(html, /<svg class="spark"[^>]*><path[^>]*stroke="#FF4B3A"/);
  assert.match(html, /class="sp-dash"/);
  assert.equal(sparkSvg([]), '<span class="sp-dash" aria-hidden="true">—</span>');
  // 1-click Trade trigger inside rows without nesting <a> inside <a>.
  assert.match(html, /class="go-btn" data-trade="\/trade\?market=BTC"/);
  assert.match(html, /class="go-btn" data-trade="\/trade\?market=xyz:NVDA"/);
  // Strict CSP & clean markup: zero inline style= or on*=, no banned words, script hash exact.
  assert.doesNotMatch(html, /\sstyle="/);
  assert.doesNotMatch(html, /\son[a-z]+="/);
  const own = html.replace(/<header class="rb"[\s\S]*?<\/header>|<footer class="rx-foot">[\s\S]*?<\/footer>/g, "");
  for (const re of [/profit/i, /guarantee/i, /\bearn/i, /\bwin\b/i]) assert.doesNotMatch(textOf(own), re);
  assert.ok(MARKETS_SCRIPT.includes(TRADE_CLICK_SCRIPT));
  assert.ok(MARKETS_SCRIPT.endsWith(SORT_SCRIPT));
  // Simulated click and keyboard Enter on [data-trade] navigate straight to /trade without triggering parent row anchor.
  const listeners = {};
  const assigned = [];
  const doc = { addEventListener: (ev, fn) => { listeners[ev] = fn; } };
  const loc = { assign: (u) => assigned.push(u) };
  new Function("document", "location", TRADE_CLICK_SCRIPT)(doc, loc);
  const btn = { getAttribute: (n) => (n === "data-trade" ? "/trade?market=BTC" : null), closest: (sel) => (sel === "[data-trade]" ? btn : null) };
  let prevented = 0;
  let stopped = 0;
  listeners.click({ target: btn, preventDefault: () => { prevented++; }, stopPropagation: () => { stopped++; } });
  listeners.keydown({ key: "Enter", target: btn, preventDefault: () => { prevented++; }, stopPropagation: () => { stopped++; } });
  listeners.keydown({ key: "Escape", target: btn, preventDefault: () => { prevented++; }, stopPropagation: () => { stopped++; } });
  assert.deepEqual(assigned, ["/trade?market=BTC", "/trade?market=BTC"]);
  assert.deepEqual([prevented, stopped], [2, 2]);
  // Sparklines failure never fails /markets SSR.
  const resilient = await serveList(deps({ sparks: async () => Promise.reject(new Error("429")) }));
  assert.equal(resilient.status, 200);
});
