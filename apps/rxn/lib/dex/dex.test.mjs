import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { parsePerpDexs } from "../../engine/dexes.ts";
import { LIVE_LOCALES } from "../../i18n/config.ts";
import { en, messagesOf } from "../../i18n/messages/index.ts";
import { BANNED } from "../news/article.ts";
import { marketsOf } from "../markets/data.ts";
import { marketPage, MARKETS_SCRIPT } from "../markets/pages.ts";
import { marketsCsp } from "../markets/serve.ts";
import { DEX_SLUG, dexViewOf, growthOf, otherDexesOf, wantedDex } from "./data.ts";
import { dexOpen } from "./flag.ts";
import { closedPage, dexPage, lostPage, sayOf, SHOWN } from "./pages.ts";
import { dexBusyEnough, dexInSearch } from "./seo.ts";
import { dexCsp, dexEntries, kitOf, serveDex } from "./serve.ts";
import { DEX_CSS } from "./style.ts";

const DAY = 86_400_000;
// Sunday 8 Nov 2026, 15:30 UTC: the New York exchange is closed.
const NOW = new Date("2026-11-08T15:30:00Z");
const API = "https://api.hyperliquid.xyz/info";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../../engine/fixtures/${name}`, import.meta.url), "utf8"));
const PERP_DEXES = parsePerpDexs(fixture("perp-dexs.json"));
const NAMES = PERP_DEXES.filter((d) => d.index > 0).map((d) => ({ name: d.name, fullName: d.fullName }));

const ctx = (over = {}) => ({ markPx: 100, midPx: 100.5, prevDayPx: 98, dayNtlVlm: 5e6, openInterest: 1000, funding: 0.0000125, oraclePx: 100.2, ...over });
const asset = (coin, over = {}) => ({ coin, szDecimals: 2, maxLeverage: 20, onlyIsolated: false, ...over });
const NOTES = { "xyz:NVDA": { category: "stocks", displayName: "NVIDIA", keywords: [] }, "xyz:TSLA": { category: "stocks", displayName: null, keywords: [] }, "xyz:SP500": { category: "indices", displayName: "S&P 500", keywords: [] }, "xyz:GOLD": { category: "commodities", displayName: "Gold", keywords: [] } };
const SNAP = {
  assets: [asset("xyz:SP500", { growth: true }), asset("xyz:TSLA", { growth: true }), asset("xyz:NVDA", { szDecimals: 3, growth: true }), asset("xyz:GOLD"), asset("xyz:QUIET")],
  ctx: {
    "xyz:SP500": ctx({ dayNtlVlm: 4e8, openInterest: 2000, markPx: 6800 }),
    "xyz:TSLA": ctx({ dayNtlVlm: 2e8, prevDayPx: 103 }),
    "xyz:NVDA": ctx({ markPx: 205.5, midPx: 205.52, prevDayPx: 204, dayNtlVlm: 3e8 }),
    "xyz:GOLD": ctx({ dayNtlVlm: 5e7 }),
    "xyz:QUIET": ctx({ markPx: 0, dayNtlVlm: 0 }),
  },
};
const XYZ = marketsOf("xyz", "XYZ", SNAP, NOTES, {}, Date.parse("2026-11-08T15:29:30Z"));
const FLX = marketsOf("flx", "Felix Exchange", { assets: [asset("flx:GOLD")], ctx: { "flx:GOLD": ctx({ dayNtlVlm: 9e6 }) } }, {}, {}, NOW.getTime());
const FIRSTS = { "xyz:GOLD": NOW.getTime() - 4 * DAY, "xyz:NVDA": NOW.getTime() - 200 * DAY, "xyz:TSLA": null };

const input = (over = {}) => ({ name: "xyz", dexes: PERP_DEXES, names: NAMES, markets: XYZ, snap: SNAP, firstCandles: FIRSTS, every: [...XYZ, ...FLX], now: NOW.getTime(), ...over });
const view = dexViewOf(input());
const KIT_ON = { widgets: true, partners: true };
const KIT_OFF = { widgets: false, partners: false };

const deps = (over = {}) => ({
  open: true,
  perpDexes: async () => PERP_DEXES,
  dexes: async () => NAMES,
  dexMarkets: async (dex) => (dex === "xyz" ? XYZ : dex === "flx" ? FLX : []),
  meta: async (dex) => ({ snap: dex === "xyz" ? SNAP : null, at: NOW.getTime() }),
  allMarkets: async () => [...XYZ, ...FLX],
  firstCandle: async (coin) => FIRSTS[coin] ?? null,
  kit: () => KIT_ON,
  now: () => NOW,
  dev: false,
  api: API,
  ...over,
});

const sha = (text) => `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");

test("a venue's address is its short name as the venue gives it; what someone types leads there, anything else is no venue", () => {
  assert.equal(wantedDex("xyz"), "xyz");
  assert.equal(wantedDex(" XYZ "), "xyz");
  for (const raw of ["", "xyz:NVDA", "xyz-nvda", "x".repeat(17), "../xyz", "x y"]) assert.equal(wantedDex(raw), null, raw);
  assert.ok(DEX_SLUG.test("abcdefghijklmnop") && !DEX_SLUG.test("abcdefghijklmnopq"), "as many letters as perpDexs allows a name");
});

test("a venue's page: the venue as Hyperliquid lists it, its markets with a real day, their day added up by the engine", () => {
  assert.equal(view.dex.name, "xyz");
  assert.equal(view.dex.deployer, "0x8888888888888888888888888888888888888888", "the deployer from perpDexs, never typed in");
  assert.equal(view.venue, "XYZ");
  assert.deepEqual(view.markets.map((m) => m.coin), ["xyz:SP500", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD"], "a market without a day has no row, as it has no page");
  assert.equal(view.totals.markets, 4);
  assert.equal(view.totals.volumeUsd, 4e8 + 2e8 + 3e8 + 5e7);
  assert.equal(view.totals.openInterestUsd, 2000 * 6800 + 1000 * 100 + 1000 * 205.5 + 1000 * 100);
  assert.equal(view.totals.growth, 3, "growth mode exactly as the dex's meta says it");
  assert.equal(view.totals.busiest, "xyz:SP500");
  assert.deepEqual([...growthOf(SNAP)].sort(), ["xyz:NVDA", "xyz:SP500", "xyz:TSLA"]);
  assert.equal(view.usStocks, 2, "NVIDIA and Tesla follow a US stock");
  assert.deepEqual(view.others.map((o) => o.name), ["flx"], "the other venues that trade now");
  assert.deepEqual(view.others.map((o) => o.venue), ["Felix Exchange"]);
});

test("another venue is named as its own page names it: two venues of one full name keep their short names", () => {
  const km = marketsOf("km", "Markets by Kinetiq", { assets: [asset("km:GOLD")], ctx: { "km:GOLD": ctx({ dayNtlVlm: 7e6 }) } }, {}, {}, NOW.getTime());
  const mkts = marketsOf("mkts", "Markets By Kinetiq", { assets: [asset("mkts:GOLD")], ctx: { "mkts:GOLD": ctx({ dayNtlVlm: 8e6 }) } }, {}, {}, NOW.getTime());
  const others = otherDexesOf("xyz", [...XYZ, ...km, ...mkts], NAMES);
  assert.deepEqual(others.map((o) => o.venue), ["Markets By Kinetiq (mkts)", "Markets by Kinetiq (km)"], "the busiest first, each as /dex/<name> titles it");
  const mktsView = dexViewOf(input({ name: "mkts", markets: mkts, snap: null, firstCandles: {}, every: [...XYZ, ...km, ...mkts] }));
  assert.equal(mktsView.venue, others[0].venue, "the pill and the page say one name");
  const html = dexPage({ view: dexViewOf(input({ every: [...XYZ, ...km, ...mkts] })), kit: KIT_OFF, now: NOW.getTime() });
  assert.match(html, /<a href="\/dex\/mkts"><b>Markets By Kinetiq \(mkts\)<\/b>/);
});

test("one venue listing a thing in two units: two rows, never two of one name — the busier keeps it, the other says its ticker", () => {
  const notes = { "km:USA500": { category: "indices", displayName: null, keywords: [] }, "km:US500": { category: "indices", displayName: null, keywords: [] } };
  const snap = { assets: [asset("km:USA500"), asset("km:US500")], ctx: { "km:USA500": ctx({ markPx: 7005, midPx: 7005, prevDayPx: 6990, dayNtlVlm: 9e6 }), "km:US500": ctx({ markPx: 760.4, midPx: 760.4, prevDayPx: 759, dayNtlVlm: 3e6 }) } };
  const km = marketsOf("km", "Markets by Kinetiq", snap, notes, {}, NOW.getTime());
  const html = dexPage({ view: dexViewOf(input({ name: "km", markets: km, snap, firstCandles: {}, every: km })), kit: KIT_OFF, now: NOW.getTime() });
  const rows = [...html.matchAll(/<span class="nt"><b>([^<]+)<\/b>/g)].map((m) => m[1]);
  assert.deepEqual(rows, ["S&amp;P 500", "S&amp;P 500 · US500"], "7,005 and 760 on one venue: told apart by the ticker");
});

test("the newest listings are the venue's last markets by its own numbering, each with the day its first candle says", () => {
  assert.deepEqual(view.newest.map((n) => n.market.coin), ["xyz:GOLD", "xyz:NVDA", "xyz:TSLA", "xyz:SP500"]);
  const [gold, nvda, tsla] = view.newest;
  assert.equal(gold.listing.fresh, true);
  assert.equal(gold.listing.since, Math.floor((NOW.getTime() - 4 * DAY) / DAY) * DAY);
  assert.equal(nvda.listing.fresh, false);
  assert.equal(tsla.listing, null, "a first candle not read is no day");
});

test("no page for a venue that is not one: Hyperliquid's own perps, an unknown name, a venue whose markets do not trade", () => {
  assert.equal(dexViewOf(input({ name: "" })), null);
  assert.equal(dexViewOf(input({ name: "nope" })), null);
  assert.equal(dexViewOf(input({ name: "flx", markets: [] })), null, "a venue on the list without a market that trades");
  assert.equal(dexViewOf(input({ markets: FLX })), null, "another venue's markets are not this one's");
});

test("the page says only the venue's and Hyperliquid's names and figures, one orange button, a ticket for each market", () => {
  const html = dexPage({ view, kit: KIT_ON, now: NOW.getTime() });
  const text = textOf(html);
  assert.match(html, /<h1 class="mk-name">.*XYZ/);
  assert.equal((html.match(/class="go"/g) ?? []).length, 1, "one orange action");
  assert.match(html, /class="go" href="\/trade\?market=xyz:SP500" data-ref>Trade S&amp;P 500</, "into the busiest market");
  for (const m of XYZ) assert.ok(html.includes(`class="tk" href="/trade?market=${m.coin}"`), `a ticket for ${m.coin}`);
  assert.ok(html.includes('href="/markets/xyz-nvda"'), "each market's own page from its name");
  assert.match(text, /\$950M/, "the venue's day, the engine's sum");
  assert.match(html, /Growth mode/);
  assert.match(html, /US market closed/, "a venue with US stocks says whether their market is open");
  assert.match(html, /First traded \d+ Nov 2026/);
  assert.match(html, /0x8888888888888888888888888888888888888888/, "the deployer as perpDexs gives it");
  assert.match(html, /Oracle updater<\/dt><dd>The deployer<small>No separate address is set/, "no oracle updater on the list: the deployer is it, never «no oracle»");
  assert.doesNotMatch(text, /Not set/);
  assert.match(text, /3\s+of 4 markets/, "growth mode, of how many");
  assert.ok(html.includes('href="/dex/flx"'), "the other venues, each its own page");
  for (const word of BANNED) assert.ok(!new RegExp(`\\b${word}\\b`, "i").test(text), `no «${word}» on the page`);
  assert.doesNotMatch(text, /campaign|partnership|agreement|guarantee|profit/i, "no campaign, deal or promise with the venue");
});

test("a count of markets says one market and many markets in every language's own way", () => {
  const one = dexViewOf(input({ markets: XYZ.filter((m) => m.coin === "xyz:SP500") }));
  assert.match(textOf(dexPage({ view: one, kit: KIT_OFF, now: NOW.getTime() })), /1\s+of 1 market\b/, "never «of 1 markets»");
  assert.match(textOf(dexPage({ view: one, kit: KIT_OFF, now: NOW.getTime(), say: sayOf("uk") })), /з 1 ринку/);
  assert.match(textOf(dexPage({ view, kit: KIT_OFF, now: NOW.getTime(), say: sayOf("uk") })), /з 4 ринків/);
  for (const locale of LIVE_LOCALES) assert.match(messagesOf(locale).dex.stats.growthOf, /\{n, plural,/, `${locale}: the count of markets is a plural`);
});

test("the venue's team sees the widgets and the partner link only as the registry of features says they stand", () => {
  const on = dexPage({ view, kit: KIT_ON, now: NOW.getTime() });
  assert.match(on, /&lt;iframe src=&quot;https:\/\/rxn\.gg\/embed\/market\/xyz-sp500&quot;/, "a market card of its busiest market");
  assert.match(on, /https:\/\/rxn\.gg\/embed\/button\?market=xyz:SP500/);
  assert.match(on, /https:\/\/rxn\.gg\/embed\/badge\/xyz-sp500\.svg/);
  assert.match(on, /https:\/\/rxn\.gg\/r\/your-code\?market=xyz:SP500/, "the partner link carries the market, never margin or leverage");
  assert.match(on, /<a href="\/referrals">Open your cabinet<\/a>/);
  assert.match(textOf(on), /Ready widgets of XYZ’s markets for a site, and links with a partner code/);
  // Only what is live, its line naming only that: never «ready widgets» beside «not switched on».
  const off = dexPage({ view, kit: KIT_OFF, now: NOW.getTime() });
  assert.doesNotMatch(off, /id="kit"|embed\/market|iframe|partner code|Open your cabinet/, "nothing live: no section at all");
  assert.doesNotMatch(off, /not switched on|not open at rxn\.gg/i);
  const widgets = textOf(dexPage({ view, kit: { widgets: true, partners: false }, now: NOW.getTime() }));
  assert.match(widgets, /Ready widgets of XYZ’s markets for a site\./);
  assert.match(widgets, /This code leads to RXN without a partner code\./);
  assert.doesNotMatch(widgets, /partner code for|Partner link|your cabinet|Open your cabinet/i, "no partner link, no cabinet while the program is closed");
  const link = dexPage({ view, kit: { widgets: false, partners: true }, now: NOW.getTime() });
  assert.doesNotMatch(link, /iframe|Ready widgets/);
  assert.match(textOf(link), /Links with a partner code to XYZ’s markets, for posts and bots\./);
  assert.match(link, /https:\/\/rxn\.gg\/r\/your-code\?market=xyz:SP500/);
  // On this deployment as the registry reads it: RXN_EMBED is the build's, the partner program needs the project's Redis.
  assert.deepEqual(kitOf({}), { widgets: false, partners: false });
  assert.equal(kitOf({ UPSTASH_REDIS_REST_URL: "u", UPSTASH_REDIS_REST_TOKEN: "t" }).partners, true);
});

test("the busiest ten markets as rows and the rest behind «All», so what follows the list stays near the top", () => {
  const many = Array.from({ length: 13 }, (_, i) => `xyz:M${String(i).padStart(2, "0")}`);
  const snap = { assets: many.map((coin) => asset(coin)), ctx: Object.fromEntries(many.map((coin, i) => [coin, ctx({ dayNtlVlm: (i + 1) * 1e6 })])) };
  const big = dexViewOf(input({ markets: marketsOf("xyz", "XYZ", snap, {}, {}, NOW.getTime()), snap, firstCandles: {} }));
  const html = dexPage({ view: big, kit: KIT_OFF, now: NOW.getTime() });
  assert.equal(SHOWN, 10, "as many as rxn.gg/markets shows of a class");
  const [top, rest] = html.split('<details class="details rest">');
  assert.equal((top.match(/class="mrow dxrow"/g) ?? []).length, SHOWN, "ten rows before «All»");
  assert.ok(top.indexOf("/trade?market=xyz:M12") < top.indexOf("/trade?market=xyz:M03"), "the busiest first");
  assert.match(rest, /^<summary>All 13/);
  assert.equal((rest.match(/class="mrow dxrow"/g) ?? []).length, 3, "the rest in the page, behind «All»");
  assert.ok(html.indexOf('id="markets"') < html.indexOf('id="new"') && html.indexOf('id="new"') < html.indexOf('id="hours"'), "the newest listings and the hours right after the list");
  assert.doesNotMatch(dexPage({ view, kit: KIT_OFF, now: NOW.getTime() }), /details rest/, "four markets: no «All»");
});

test("in search in English while people trade on the venue; in every other language for its reader alone, naming no alternates", () => {
  assert.equal(dexInSearch(view, "en"), true);
  assert.equal(dexInSearch(view, "uk"), false);
  const quiet = dexViewOf(input({ name: "flx", markets: marketsOf("flx", "Felix Exchange", { assets: [asset("flx:GOLD")], ctx: { "flx:GOLD": ctx({ dayNtlVlm: 5e4, openInterest: 10 }) } }, {}, {}, NOW.getTime()) }));
  assert.equal(dexBusyEnough(quiet), false, "below the markets' floor, all its markets together");
  const page = dexPage({ view: quiet, kit: KIT_OFF, now: NOW.getTime() });
  assert.match(page, /<meta name="robots" content="noindex, follow">/);
  assert.match(dexPage({ view, kit: KIT_OFF, now: NOW.getTime() }), /<meta name="robots" content="index, follow/);
  const uk = dexPage({ view, kit: KIT_OFF, now: NOW.getTime(), say: sayOf("uk") });
  assert.match(uk, /<html lang="uk">/);
  assert.match(uk, /noindex, follow/);
  assert.doesNotMatch(uk, /hreflang/);
  assert.match(uk, /<link rel="canonical" href="https:\/\/rxn\.gg\/uk\/dex\/xyz">/);
  assert.match(uk, /Торгувати/);
});

test("every language has the page's words, and the browser carries none of them", () => {
  for (const locale of LIVE_LOCALES) {
    const html = dexPage({ view, kit: KIT_ON, now: NOW.getTime(), say: sayOf(locale) });
    assert.doesNotMatch(html, /\{[a-z]+[,}]/i, `${locale}: no word left unfilled`);
    assert.ok(messagesOf(locale).dex.title.includes("{venue}"), locale);
  }
  assert.ok(en.dex.kit.title);
});

test("one style and one script, both named by hash in the page's own policy; framed by no site", () => {
  const policy = dexCsp(false, API);
  assert.ok(policy.includes(sha(DEX_CSS)), "this page's style");
  assert.ok(policy.includes(sha(MARKETS_SCRIPT)), "the markets' one script");
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /img-src 'self'/);
  assert.equal(policy.replace(sha(DEX_CSS), "S"), marketsCsp(false, API).replace(/style-src '[^']+'/, "style-src S"), "the markets' policy but for its style");
  const html = dexPage({ view, kit: KIT_ON, now: NOW.getTime() });
  assert.equal((html.match(/<style>/g) ?? []).length, 1);
  assert.ok(html.includes(`<style>${DEX_CSS}</style>`));
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 1);
  for (const script of scripts) assert.ok(policy.includes(sha(script)), "every script of the page is named by its hash");
});

test("the server: the page with its policy, the way to its own letters, 404 for no venue, 503 when the venue is silent", async () => {
  const ok = await serveDex("xyz", deps());
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-security-policy"), dexCsp(false, API));
  assert.match(ok.headers.get("cache-control"), /s-maxage=60/);
  const moved = await serveDex("XYZ", deps(), "uk");
  assert.equal(moved.status, 308);
  assert.equal(moved.headers.get("location"), "/uk/dex/xyz");
  for (const raw of ["nope", "", "xyz-nvda", "km"]) {
    const lost = await serveDex(raw, deps());
    assert.equal(lost.status, 404, raw);
    assert.equal(lost.headers.get("x-robots-tag"), "noindex, nofollow", raw);
  }
  const down = await serveDex("xyz", deps({ dexMarkets: async () => Promise.reject(new Error("429")) }));
  assert.equal(down.status, 503);
  assert.equal(down.headers.get("cache-control"), "private, no-store");
  assert.equal(down.headers.get("content-security-policy"), marketsCsp(false, API), "the markets' page for a silent venue, with its own style's policy");
  // The first candles and the other venues are extras: the page stands without them.
  const bare = await serveDex("xyz", deps({ firstCandle: async () => Promise.reject(new Error("429")), allMarkets: async () => Promise.reject(new Error("429")) }));
  assert.equal(bare.status, 200);
  assert.match(await bare.text(), /First day not read yet/);
});

test("the switch: without RXN_DEX=on every address is a 404 and the sitemap names no venue", async () => {
  assert.equal(dexOpen({}), false);
  assert.equal(dexOpen({ RXN_DEX: "true" }), false);
  assert.equal(dexOpen({ RXN_DEX: " ON " }), true);
  const closed = await serveDex("xyz", deps({ open: false }));
  assert.equal(closed.status, 404);
  assert.equal(closed.headers.get("x-robots-tag"), "noindex, nofollow");
  const words = textOf(await closed.text());
  assert.match(words, /Page not found/, "switched off: the site's plain «not found»");
  assert.doesNotMatch(words, /HIP-3|venue|Not trading/i, "no word that XYZ does not trade");
  assert.match(textOf(closedPage(sayOf("uk"))), /Сторінку не знайдено/);
  assert.match(textOf(lostPage()), /Not trading/, "switched on, an address that is no venue that trades says so");
  assert.deepEqual(await dexEntries(deps({ open: false }), "https://rxn.gg"), []);
});

test("the sitemap names each venue a search keeps — in English, while people trade on it — from the markets' own read", async () => {
  const quietFlx = marketsOf("flx", "Felix Exchange", { assets: [asset("flx:GOLD")], ctx: { "flx:GOLD": ctx({ dayNtlVlm: 5e4, openInterest: 10 }) } }, {}, {}, NOW.getTime());
  const entries = await dexEntries(deps({ allMarkets: async () => [...XYZ, ...quietFlx] }), "https://rxn.gg");
  assert.deepEqual(entries, [{ url: "https://rxn.gg/dex/xyz", lastModified: "2026-11-08" }], "a quiet venue and a page with no live data are in no sitemap");
  assert.deepEqual(await dexEntries(deps({ allMarkets: async () => Promise.reject(new Error("429")) }), "https://rxn.gg"), [], "the venue silent: none until the next drawing");
});

test("a market's page links its venue's page only where the deployment has them", () => {
  const nvda = XYZ.find((m) => m.coin === "xyz:NVDA");
  const linked = marketPage({ market: nvda, line: [], weekend: null, related: [], api: API, dexLink: { href: "/dex/xyz", label: "All XYZ markets" } });
  assert.match(linked, /<a href="\/dex\/xyz">XYZ · HIP-3<\/a>/, "the venue's name in its facts");
  assert.match(linked, /<a href="\/dex\/xyz">All XYZ markets<\/a><a href="\/markets">/, "beside «All markets»");
  const plain = marketPage({ market: nvda, line: [], weekend: null, related: [], api: API });
  assert.doesNotMatch(plain, /\/dex\//);
});

test("the growth mark on the exceptions only — «Standard fee» where most are in growth mode, «Growth» where few are", () => {
  const rowsOf = (html) => html.split('class="mrow dxrow"').slice(2);
  const many = Array.from({ length: 12 }, (_, i) => `xyz:M${String(i).padStart(2, "0")}`);
  const viewWith = (growing) => {
    const snap = { assets: many.map((coin) => asset(coin, { growth: growing(coin) })), ctx: Object.fromEntries(many.map((coin, i) => [coin, ctx({ dayNtlVlm: (i + 1) * 1e6 })])) };
    return dexViewOf(input({ markets: marketsOf("xyz", "XYZ", snap, {}, {}, NOW.getTime()), snap, firstCandles: {} }));
  };
  // XYZ as it stands: nearly all in growth mode — only the two at the standard fee are marked.
  const most = dexPage({ view: viewWith((coin) => !["xyz:M03", "xyz:M07"].includes(coin)), kit: KIT_OFF, now: NOW.getTime() });
  assert.doesNotMatch(most, /class="tag g"/, "no «Growth» on every row");
  const marked = rowsOf(most).filter((r) => r.includes('class="tag sf">Standard fee<'));
  assert.equal(marked.length, 2);
  for (const r of marked) assert.match(r, /xyz:M0[37]/);
  assert.match(most, /<h2 id="markets-title">Markets<span>12<\/span><details class="i"><summary aria-label="About growth mode">i<\/summary><div class="i-in"><p>Most of this venue’s markets are in growth mode/, "the «i» by the list says what the marks are");
  // Few in growth mode: those few carry «Growth», as before.
  const few = dexPage({ view: viewWith((coin) => coin === "xyz:M05"), kit: KIT_OFF, now: NOW.getTime() });
  assert.equal(rowsOf(few).filter((r) => r.includes('class="tag g">Growth<')).length, 1);
  assert.doesNotMatch(few, /class="tag sf"/);
  // None in growth mode: no mark and no «i» by the list.
  assert.doesNotMatch(dexPage({ view: viewWith(() => false), kit: KIT_OFF, now: NOW.getTime() }), /tag g|tag sf|About growth mode<\/summary><div class="i-in"><p>Most/);
  for (const locale of LIVE_LOCALES) assert.ok(messagesOf(locale).dex.markets.standard && messagesOf(locale).dex.terms.marksStandard, locale);
});
