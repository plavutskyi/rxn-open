import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { CALENDAR, eventsFor } from "../calendar/events.ts";
import { BADGE_CSP, CLOSED_CSP, EMBED_HEADERS, embedCsp, pageCsp, SECURITY_HEADERS } from "../csp.ts";
import { hip3WeekendOf, dailyUsd, DAY_MS, isWeekend, marketsOf, parseCandles } from "../markets/data.ts";
import { landingOf, tradeOf } from "../partners/code.ts";
import { isCoin } from "../market/hyperliquid.ts";
import { isRef } from "../ref.ts";
import { LIVE_LOCALES } from "../../i18n/config.ts";
import { actionHref, askOf, badgeHtml, badgeMarkdown, badgeSrc, choiceHref, iframeHtml, SIZES, widgetSrc, WIDGETS } from "./link.ts";
import { arenaPage, buttonPage, calendarPage, lostPage, marketPage, sayOf, screenerPage, unavailablePage, weekendPage } from "./pages.ts";
import { busiestOf, closed, DOWN_CACHE, LIVE_CACHE, LOST_CACHE, REST_MS, resting, serveArena, serveBadge, serveButton, serveCalendar, serveMarketWidget, serveScreener, serveWeekend, STILL_CACHE, STYLE_HASH, weekEvents } from "./serve.ts";
import { ENGLISH, TRANSLATIONS } from "../docs/content/index.ts";
import { standing, wordsOf } from "../docs/text.ts";
import { EMBED_CSS } from "./style.ts";

const ORIGIN = "https://rxn.gg";
const NOW = new Date("2026-11-02T12:00:00Z");

const ctx = (over = {}) => ({ markPx: 100, midPx: 100.5, prevDayPx: 98, dayNtlVlm: 5e6, openInterest: 1000, funding: 0.0000125, oraclePx: 100.2, ...over });
const snap = (assets, ctxs) => ({ assets, ctx: ctxs });
const asset = (coin, over = {}) => ({ coin, szDecimals: 2, maxLeverage: 20, onlyIsolated: false, ...over });
const READ_AT = Date.parse("2026-11-02T11:59:30Z");
const OWN = marketsOf("", "Hyperliquid", snap([asset("BTC", { szDecimals: 5 }), asset("ETH"), asset("SOL")], { BTC: ctx({ markPx: 110000, midPx: 110010, prevDayPx: 108000, dayNtlVlm: 2e9, funding: -0.00002 }), ETH: ctx({ dayNtlVlm: 1e9, markPx: 3900, midPx: 3901, prevDayPx: 4000 }), SOL: ctx({ dayNtlVlm: 4e8, markPx: 180, midPx: 180, prevDayPx: 175 }) }), {}, {}, READ_AT);
const NOTES = { "xyz:NVDA": { category: "stocks", displayName: "NVIDIA", keywords: [] }, "xyz:TSLA": { category: "stocks", displayName: null, keywords: [] }, "xyz:SP500": { category: "indices", displayName: "S&P 500", keywords: [] }, "flx:NVDA": { category: "stocks", displayName: "NVIDIA", keywords: [] } };
const XYZ = marketsOf("xyz", "XYZ", snap([asset("xyz:NVDA", { szDecimals: 3 }), asset("xyz:TSLA"), asset("xyz:SP500")], { "xyz:NVDA": ctx({ markPx: 205.5, midPx: 205.52, prevDayPx: 204, dayNtlVlm: 3e8 }), "xyz:TSLA": ctx({ dayNtlVlm: 2e8, prevDayPx: 103 }), "xyz:SP500": ctx({ dayNtlVlm: 4e8 }) }), NOTES, {}, READ_AT);
const FLX = marketsOf("flx", "Felix", snap([asset("flx:NVDA", { szDecimals: 3 })], { "flx:NVDA": ctx({ markPx: 205.4, midPx: 205.4, prevDayPx: 204, dayNtlVlm: 1e7 }) }), NOTES, {}, READ_AT);
const DEXES = [{ name: "xyz", fullName: "XYZ" }, { name: "flx", fullName: "Felix" }];
const ALL = [...OWN, ...XYZ, ...FLX];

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
  on: true,
  arenaOn: true,
  dexes: async () => DEXES,
  dexMarkets: async (dex) => (dex === "xyz" ? XYZ : dex === "flx" ? FLX : dex === "" ? OWN : []),
  allMarkets: async () => ALL,
  hip3Weekend: async (markets, now) => hip3WeekendOf([dailyUsd(parseCandles(candles()), now)], [dailyUsd(parseCandles(candles({ weekday: 3000, weekend: 2000 })), now)], { hip3: 0.8, own: 0.9 }, now),
  arena: async () => ({ season: 1, at: READ_AT, lines: [{ place: 1, name: "Trend Rider", returnBps: 412, netMicro: 41_200_000 }, { place: 2, name: "Calm Grid", returnBps: -95, netMicro: -9_500_000 }] }),
  now: () => NOW,
  dev: false,
  ...over,
});

const req = (path) => new Request(`${ORIGIN}${path}`);
const directives = (csp) => Object.fromEntries(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
const frame = (over = {}) => ({ origin: ORIGIN, code: "alpha", theme: "dark", say: sayOf("en"), ...over });

/** Every widget a build draws, as a page. */
function everyPage(f = frame()) {
  const events = weekEvents(ALL, NOW.getTime());
  return {
    button: buttonPage(f, null, null),
    buttonMarket: buttonPage(f, "xyz:NVDA", "long"),
    market: marketPage(f, OWN[0]),
    marketHip3: marketPage(f, XYZ[0]),
    screener: screenerPage(f, "crypto", busiestOf(ALL, "crypto"), READ_AT),
    screenerNone: screenerPage(f, "fx", [], READ_AT),
    calendar: calendarPage(f, events, NOW.getTime()),
    calendarNone: calendarPage(f, [], NOW.getTime()),
    weekend: weekendPage(f, null, XYZ[2], NOW.getTime()),
    arena: arenaPage(f, 1, [{ place: 1, name: "Trend Rider", returnBps: 412, netMicro: 41_200_000 }], READ_AT),
    arenaNone: arenaPage(f, 1, [], null),
    arenaUnread: arenaPage(f, 1, null, null),
    arenaUnknown: arenaPage(f, null, null, null),
    lost: lostPage(f),
    unavailable: unavailablePage(f),
  };
}

test("a widget's address takes only words that are one — a partner's code, a theme, a language RXN speaks, a side", () => {
  assert.deepEqual(askOf(new URLSearchParams("")), { code: null, theme: "dark", locale: "en", side: null });
  assert.deepEqual(askOf(new URLSearchParams("code=Alpha&theme=light&lang=uk&side=short")), { code: "alpha", theme: "light", locale: "uk", side: "short" });
  for (const bad of ["code=0x4480aaaaaaaaaaaaaaaa", "code=rxn-support", "code=a", "code=<b>", "theme=neon", "lang=xx", "side=up"]) {
    const ask = askOf(new URLSearchParams(bad));
    assert.equal(ask.code, null, bad);
    assert.ok(["dark", "light", "auto"].includes(ask.theme), bad);
    assert.ok(LIVE_LOCALES.includes(ask.locale), bad);
  }
  assert.equal(askOf(new URLSearchParams("theme=auto")).theme, "auto");
});

test("every action opens RXN — through the partner's link with the channel «embed», else with the widget's place tag", () => {
  assert.equal(actionHref(ORIGIN, "alpha", { trade: { market: "BTC", side: "long" } }), "https://rxn.gg/r/alpha?c=embed&market=BTC&side=long");
  assert.equal(actionHref(ORIGIN, "alpha", { trade: { market: "xyz:TSLA" } }), "https://rxn.gg/r/alpha?c=embed&market=xyz:TSLA", "the HIP-3 colon as the bot writes it");
  assert.equal(actionHref(ORIGIN, "alpha", { place: "arena" }), "https://rxn.gg/r/alpha?c=embed&to=arena");
  assert.equal(actionHref(ORIGIN, "alpha", { terminal: true }), "https://rxn.gg/r/alpha?c=embed");
  assert.equal(actionHref(ORIGIN, null, { trade: { market: "BTC", side: "short" } }), "https://rxn.gg/trade?market=BTC&side=short&ref=embed");
  assert.equal(actionHref(ORIGIN, null, { place: "arena" }), "https://rxn.gg/agents/arena?ref=embed");
  assert.equal(actionHref(ORIGIN, null, { terminal: true }), "https://rxn.gg/trade?ref=embed");
  assert.equal(actionHref(ORIGIN, "rxn-official", { terminal: true }), "https://rxn.gg/trade?ref=embed", "a word that is no code is no code");
  assert.equal(actionHref(ORIGIN, null, { trade: { market: "BTC&evil=1" } }), "https://rxn.gg/trade?ref=embed", "a market that is no coin is dropped");
  assert.ok(isRef("embed") && isRef("partner-embed"), "both tags are places RXN knows");
});

test("a widget's click lands on the terminal with the ticket's words and the partner's code — or on the arena", () => {
  const land = (href) => {
    const url = new URL(href);
    return landingOf(url.pathname.split("/")[2], url.searchParams.get("c"), true, url.searchParams);
  };
  assert.equal(land(actionHref(ORIGIN, "alpha", { trade: { market: "BTC", side: "long" } })), "/trade?ref=partner-embed&via=alpha&market=BTC&side=long");
  assert.equal(land(actionHref(ORIGIN, "alpha", { trade: { market: "xyz:TSLA" } })), "/trade?ref=partner-embed&via=alpha&market=xyz:TSLA");
  assert.equal(land(actionHref(ORIGIN, "alpha", { place: "arena" })), "/agents/arena?ref=partner-embed&via=alpha");
  assert.equal(land(actionHref(ORIGIN, "alpha", { terminal: true })), "/?ref=partner-embed&via=alpha");
  // An unknown code is credited to no one; words that are not the ticket's are dropped on the way.
  assert.equal(landingOf("ghost", "embed", false, new URLSearchParams("market=BTC&side=long")), "/trade?ref=partner-embed&market=BTC&side=long");
  assert.equal(landingOf("alpha", "x", true, new URLSearchParams("market=BTC&side=up&margin=-5&lev=900&to=admin")), "/trade?ref=partner-x&via=alpha&market=BTC");
  // A link anyone may write and post carries the market and the side, never an amount or a leverage — with widgets or without.
  assert.equal(landingOf("alpha", "embed", true, new URLSearchParams("market=BTC&side=short&margin=50&lev=5")), "/trade?ref=partner-embed&via=alpha&market=BTC&side=short");
  assert.equal(landingOf("alpha", null, true, new URLSearchParams("market=xyz:TSLA&margin=9999999&lev=100")), "/trade?ref=partner&via=alpha&market=xyz:TSLA");
  assert.deepEqual(tradeOf(new URLSearchParams("market=BTC&side=long&margin=50&lev=5")), { market: "BTC", side: "long" });
  // The links partners already post are unchanged.
  assert.equal(landingOf("alpha", null, true), "/?ref=partner&via=alpha");
  assert.equal(landingOf("alpha", "tg", false), "/?ref=partner-tg");
});

test("a market is taken where the venue's coin shape takes it — the widgets, the partner's link and the venue alike", () => {
  for (const coin of ["BTC", "kPEPE", "xyz:NVDA", "flx:US500", "@107", "", "BTC USD", "a".repeat(25), "xyz:TSLA&side=long", "<b>", "-BTC", "BTC.e"]) {
    assert.equal(tradeOf(new URLSearchParams({ market: coin })) !== null, isCoin(coin), coin);
    assert.equal(actionHref(ORIGIN, null, { trade: { market: coin } }).includes("market="), isCoin(coin), coin);
  }
});

test("the builder's code — a sandboxed frame of the widget's size, a link, and a badge in HTML and Markdown", () => {
  const choice = { widget: "market", market: "xyz:NVDA", side: null, cls: "stocks", theme: "light", locale: "uk", code: "alpha" };
  assert.equal(widgetSrc(ORIGIN, choice), "https://rxn.gg/embed/market/xyz-nvda?code=alpha&theme=light&lang=uk");
  assert.equal(widgetSrc(ORIGIN, { ...choice, widget: "screener", theme: "dark", locale: "en" }), "https://rxn.gg/embed/screener/stocks?code=alpha");
  assert.equal(widgetSrc(ORIGIN, { ...choice, widget: "button", side: "long", theme: "dark", locale: "en" }), "https://rxn.gg/embed/button?code=alpha&market=xyz:NVDA&side=long");
  assert.equal(widgetSrc(ORIGIN, { ...choice, widget: "calendar", code: null, theme: "dark", locale: "en" }), "https://rxn.gg/embed/calendar");
  const frameCode = iframeHtml(ORIGIN, choice, "NVDA on RXN");
  assert.match(frameCode, /^<iframe src="https:\/\/rxn\.gg\/embed\/market\/xyz-nvda\?code=alpha&amp;theme=light&amp;lang=uk" width="360" height="236" title="NVDA on RXN" loading="lazy" style="border:0;max-width:100%" sandbox="allow-popups allow-popups-to-escape-sandbox"><\/iframe>$/);
  assert.doesNotMatch(frameCode, /allow-scripts|allow-same-origin|allow-forms|allow-top-navigation/, "a frame that may run nothing");
  assert.equal(choiceHref(ORIGIN, choice), "https://rxn.gg/r/alpha?c=embed&market=xyz:NVDA");
  assert.equal(choiceHref(ORIGIN, { ...choice, widget: "arena" }), "https://rxn.gg/r/alpha?c=embed&to=arena");
  assert.equal(badgeSrc(ORIGIN, choice), "https://rxn.gg/embed/badge/xyz-nvda.svg");
  assert.equal(badgeSrc(ORIGIN, { ...choice, widget: "weekend" }), "https://rxn.gg/embed/badge.svg");
  assert.equal(badgeHtml(ORIGIN, choice, "Trade NVDA on RXN"), '<a href="https://rxn.gg/r/alpha?c=embed&amp;market=xyz:NVDA" target="_blank" rel="noopener"><img src="https://rxn.gg/embed/badge/xyz-nvda.svg" alt="Trade NVDA on RXN" height="20"></a>');
  assert.equal(badgeMarkdown(ORIGIN, choice, "Trade [NVDA] on RXN"), "[![Trade NVDA on RXN](https://rxn.gg/embed/badge/xyz-nvda.svg)](https://rxn.gg/r/alpha?c=embed&market=xyz:NVDA)");
  for (const w of WIDGETS) assert.ok(SIZES[w].width <= 360 && SIZES[w].height >= 48, w);
});

test("no widget runs anything — no script, no handler, no form, no frame — and every link opens RXN in a new tab", () => {
  for (const [name, html] of Object.entries(everyPage())) {
    assert.doesNotMatch(html, /<script|javascript:|\son[a-z]+\s*=|<form|<iframe|<object|<embed|<base|<link\b|@import|url\(/i, name);
    assert.match(html, /^<!doctype html><html lang="en" class="t-dark">/, name);
    assert.match(html, /<meta name="robots" content="noindex,nofollow">/, name);
    assert.equal(html.match(/<style>/g)?.length, 1, name);
    assert.ok(html.includes(`<style>${EMBED_CSS}</style>`), `${name}: the one style the policy names`);
    const links = [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
    assert.ok(links.length >= 1, `${name}: at least RXN's mark`);
    for (const a of links) {
      assert.match(a, /\starget="_blank" rel="noopener"/, `${name}: ${a}`);
      assert.match(a, /href="https:\/\/rxn\.gg\/(?:r\/alpha\?c=embed|trade\?|agents\/arena\?)/, `${name}: ${a}`);
    }
    for (const img of html.matchAll(/<img\b[^>]*src="([^"]+)"/g)) assert.match(img[1], /^\/[a-z0-9/._-]+$/i, `${name}: a picture of this site's own`);
  }
});

test("a widget carries no trading word, no wallet and no key", () => {
  for (const [name, html] of Object.entries(everyPage())) {
    assert.doesNotMatch(html, /Connect wallet|Enable trading|eth_|personal_sign|signTypedData|privateKey|agent key|eip6963|localStorage|document\.cookie|\/exchange\b|\/api\//i, name);
  }
});

test("a widget says its numbers as the venue gave them, with the moment they were read; a loss as a gain", () => {
  const html = marketPage(frame(), OWN[0]);
  assert.match(html, /<h1 class="h">BTC-USD<\/h1><p class="s">Crypto<\/p>/);
  assert.match(html, /<b class="n">110,010\.0<\/b>/, "the venue's own price, as the terminal writes it");
  assert.match(html, /class="chg n up">\+1\.86%<\/span>/);
  assert.match(html, /−0\.0020%\/h/, "BTC's funding below zero, said so");
  assert.match(html, /Hyperliquid data · 11:59 UTC/);
  assert.match(html, /href="https:\/\/rxn\.gg\/r\/alpha\?c=embed&amp;market=BTC&amp;side=long"/);
  assert.match(html, /href="https:\/\/rxn\.gg\/r\/alpha\?c=embed&amp;market=BTC&amp;side=short"/);
  const eth = marketPage(frame(), OWN[1]);
  assert.match(eth, /class="chg n down">−2\.48%<\/span>/, "a loss in the same weight as a gain");
  const hip3 = marketPage(frame(), XYZ[0]);
  assert.match(hip3, /<span class="chip">XYZ · HIP-3<\/span>/);
  const uk = marketPage(frame({ say: sayOf("uk"), theme: "light" }), OWN[0]);
  assert.match(uk, /^<!doctype html><html lang="uk" class="t-light">/);
  assert.match(uk, /Торгувати BTC/);
  assert.match(uk, /\+1,86%/, "the language's own separators");
  const arena = arenaPage(frame(), 1, [{ place: 1, name: "A", returnBps: 412, netMicro: 41_200_000 }, { place: 2, name: "B", returnBps: -95, netMicro: -9_500_000 }], READ_AT);
  assert.match(arena, /\+4\.1%/);
  assert.match(arena, /class="c n down">−1\.0%/);
  assert.match(arena, /−\$10/, "the net lost, said as plainly");
});

test("a class's screener — one row a market however many venues list it, the busiest first", () => {
  assert.deepEqual(busiestOf(ALL, "crypto").map((m) => m.coin), ["BTC", "ETH", "SOL"]);
  assert.deepEqual(busiestOf(ALL, "stocks").map((m) => m.coin), ["xyz:NVDA", "xyz:TSLA"], "NVIDIA once: its busiest venue");
  assert.equal(busiestOf(ALL, "crypto", 2).length, 2);
});

test("the week's events — the reports of the stocks RXN lists and the US releases, soonest first, as the terminal's calendar", () => {
  const now = NOW.getTime();
  const events = weekEvents(ALL, now, 30, 50);
  const expected = [
    ...["xyz:NVDA", "xyz:TSLA"].flatMap((coin) => eventsFor({ coin, cls: "stocks", now, days: 30 }).filter((e) => e.kind === "earnings").map((e) => e.at)),
    ...eventsFor({ coin: "MACRO", cls: "fx", now, days: 30 }).filter((e) => ["cpi", "jobs", "fomc"].includes(e.kind)).map((e) => e.at),
  ].sort((a, b) => a - b);
  assert.deepEqual(events.map((e) => e.at), expected);
  for (const e of events) {
    assert.ok(e.at < now + 31 * DAY_MS, "within the window");
    assert.equal(e.leverage, e.kind === "earnings" ? CALENDAR.leverage.earnings : CALENDAR.leverage.macro);
    if (e.kind === "earnings") assert.ok(["xyz:NVDA", "xyz:TSLA"].includes(e.coin), "the busiest venue's market");
    else assert.equal(e.coin, null);
  }
  assert.ok(weekEvents(ALL, now).length <= 6);
  assert.ok(weekEvents(ALL, now).every((e) => e.at < now + 8 * DAY_MS));
});

test("the widget's own policy — any site may frame it, it runs nothing, it is sandboxed, its pictures this site's", () => {
  const d = directives(embedCsp({ style: STYLE_HASH, origin: ORIGIN }));
  assert.deepEqual(d["frame-ancestors"], ["*"]);
  assert.deepEqual(d["script-src"], ["'none'"]);
  assert.deepEqual(d["default-src"], ["'none'"]);
  assert.deepEqual(d["connect-src"], ["'none'"]);
  assert.deepEqual(d["form-action"], ["'none'"]);
  assert.deepEqual(d["frame-src"], ["'none'"]);
  assert.deepEqual(d["style-src"], [`'sha256-${createHash("sha256").update(EMBED_CSS, "utf8").digest("base64")}'`]);
  assert.deepEqual(d["img-src"], [ORIGIN]);
  assert.deepEqual(d.sandbox, ["allow-popups", "allow-popups-to-escape-sandbox"], "no script, no form, no same origin: only a link to a new tab");
  assert.ok("upgrade-insecure-requests" in d);
  assert.ok(!("upgrade-insecure-requests" in directives(embedCsp({ style: STYLE_HASH, origin: "http://localhost:3601", dev: true }))));
  assert.ok(!("upgrade-insecure-requests" in directives(embedCsp({ style: STYLE_HASH, origin: "http://localhost:3601" }))), "a plain http stand has no https to upgrade to");
  // The rest of the site is as it was: no frame from another site, and X-Frame-Options with every other answer.
  assert.deepEqual(directives(pageCsp({ nonce: "n", dev: false }))["frame-ancestors"], ["'none'"]);
  assert.deepEqual(directives(CLOSED_CSP)["frame-ancestors"], ["'none'"]);
  assert.ok(SECURITY_HEADERS.some((h) => h.key === "X-Frame-Options" && h.value === "DENY"));
  const embed = Object.fromEntries(EMBED_HEADERS.map(({ key, value }) => [key, value]));
  assert.equal(embed["X-Frame-Options"], undefined, "no value of it lets another site frame a page: left out");
  assert.equal(embed["Cross-Origin-Resource-Policy"], "cross-origin");
  assert.equal(embed["X-Robots-Tag"], "noindex, nofollow");
  for (const { key, value } of SECURITY_HEADERS) if (key !== "X-Frame-Options") assert.equal(embed[key], value, key);
  // The partner's cabinet frames their widgets for its preview: `'self'` only, where asked.
  assert.deepEqual(directives(pageCsp({ nonce: "n", dev: false, ai: false, walletConnect: false, widgets: true }))["frame-src"], ["'self'"]);
  assert.deepEqual(directives(pageCsp({ nonce: "n", dev: false, ai: false, walletConnect: false }))["frame-src"], ["'none'"]);
});

test("without the switch, every widget's address is a 404 no site may frame", async () => {
  const off = deps({ on: false });
  for (const answer of [serveButton(req("/embed/button"), off), await serveMarketWidget(req("/embed/market/btc"), "btc", off), await serveScreener(req("/embed/screener/crypto"), "crypto", off), await serveCalendar(req("/embed/calendar"), off), await serveWeekend(req("/embed/weekend"), off), await serveArena(req("/embed/arena"), off), await serveBadge(req("/embed/badge.svg"), null, off), closed()]) {
    assert.equal(answer.status, 404);
    assert.equal(answer.headers.get("Content-Security-Policy"), CLOSED_CSP);
    assert.equal(answer.headers.get("X-Frame-Options"), "DENY");
  }
  assert.equal((await serveArena(req("/embed/arena"), deps({ arenaOn: false }))).status, 404, "the arena's widget only where the build has the arena");
});

test("a dynamic widget answers only at its own address — on Vercel its route matches any letters and its policy replaces the middleware's", async () => {
  const d = deps();
  const down = deps({ dexes: async () => Promise.reject(new Error("429")), allMarkets: async () => Promise.reject(new Error("429")) });
  const others = [
    await serveMarketWidget(req("/EMBED/market/btc"), "btc", d),
    await serveMarketWidget(req("/Embed/market/btc"), "btc", d),
    await serveMarketWidget(req("/embed/MARKET/btc"), "btc", d),
    await serveMarketWidget(req("/EMBED/market/xyz-nvda"), "xyz-nvda", d),
    await serveMarketWidget(req("/EMBED/market/nope"), "nope", d),
    await serveMarketWidget(req("/EMBED/market/btc"), "btc", down),
    await serveScreener(req("/EMBED/screener/stocks"), "stocks", d),
    await serveScreener(req("/embed/Screener/stocks"), "stocks", d),
    await serveScreener(req("/embed/screener/Stocks"), "Stocks", d),
    await serveBadge(req("/EMBED/badge/btc.svg"), "btc.svg", d),
    await serveBadge(req("/embed/Badge/btc.svg"), "btc.svg", d),
    await serveBadge(req("/embed/badge/BTC.svg"), "BTC.svg", d),
    await serveBadge(req("/EMBED/badge.svg"), null, d),
  ];
  for (const answer of others) {
    assert.equal(answer.status, 404, answer.url);
    assert.equal(answer.headers.get("Content-Security-Policy"), CLOSED_CSP);
    assert.equal(answer.headers.get("X-Frame-Options"), "DENY");
  }
  assert.equal((await serveMarketWidget(req("/embed/market/btc"), "btc", d)).status, 200, "its own address is the widget");
  assert.equal((await serveMarketWidget(req("/embed/market/BTC"), "BTC", d)).status, 308, "a market written another way still leads to its own address");
  assert.equal((await serveBadge(req("/embed/badge/btc.svg"), "btc.svg", d)).status, 200);
});

test("each widget answers with its own policy, out of search, kept by the CDN as long as its numbers hold", async () => {
  const d = deps();
  const answers = {
    button: [serveButton(req("/embed/button?market=BTC&side=long&code=alpha"), d), STILL_CACHE],
    market: [await serveMarketWidget(req("/embed/market/btc?code=alpha"), "btc", d), LIVE_CACHE],
    screener: [await serveScreener(req("/embed/screener/stocks"), "stocks", d), LIVE_CACHE],
    arena: [await serveArena(req("/embed/arena"), d), LIVE_CACHE],
  };
  for (const [name, [answer, cache]] of Object.entries(answers)) {
    assert.equal(answer.status, 200, name);
    assert.equal(answer.headers.get("Content-Type"), "text/html; charset=utf-8", name);
    assert.equal(answer.headers.get("Content-Security-Policy"), embedCsp({ style: STYLE_HASH, origin: ORIGIN }), name);
    assert.equal(answer.headers.get("Cache-Control"), cache, name);
    assert.equal(answer.headers.get("X-Robots-Tag"), "noindex, nofollow", name);
    assert.equal(answer.headers.get("X-Frame-Options"), null, name);
    assert.doesNotMatch(await answer.text(), /<script/i, name);
  }
  assert.match(await (await serveMarketWidget(req("/embed/market/xyz-nvda"), "xyz-nvda", d)).text(), /NVIDIA/);
  const calendar = await serveCalendar(req("/embed/calendar?lang=ja"), d);
  assert.equal(calendar.status, 200);
  assert.match(await calendar.text(), /HIP-3イベント/);
  const weekend = await serveWeekend(req("/embed/weekend"), d);
  assert.match(await weekend.text(), /RXN Weekend Index · HIP-3[\s\S]*Trade SP500 on RXN/, "HIP-3's busiest market");
});

test("another way of writing a market leads to its own address, words kept; a market that is no one says so; a silent venue too", async () => {
  const moved = await serveMarketWidget(req("/embed/market/BTC?code=alpha&theme=light"), "BTC", deps());
  assert.equal(moved.status, 308);
  assert.equal(moved.headers.get("Location"), "/embed/market/btc?code=alpha&theme=light");
  const lost = await serveMarketWidget(req("/embed/market/nope"), "nope", deps());
  assert.equal(lost.status, 404);
  assert.equal(lost.headers.get("Cache-Control"), LOST_CACHE);
  assert.match(lost.headers.get("Content-Security-Policy"), /frame-ancestors \*/, "the partner sees the widget say so in its frame");
  assert.equal((await serveScreener(req("/embed/screener/memes"), "memes", deps())).status, 404);
  const down = deps({ dexes: async () => Promise.reject(new Error("429")), allMarkets: async () => Promise.reject(new Error("429")) });
  for (const answer of [await serveMarketWidget(req("/embed/market/btc"), "btc", down), await serveScreener(req("/embed/screener/crypto"), "crypto", down), await serveWeekend(req("/embed/weekend"), down)]) {
    assert.equal(answer.status, 503);
    assert.equal(answer.headers.get("Cache-Control"), DOWN_CACHE);
    assert.equal(answer.headers.get("Retry-After"), "60");
    assert.match(answer.headers.get("Content-Security-Policy"), /frame-ancestors \*/, "the partner's frame says so");
    assert.match(await answer.text(), /Hyperliquid did not answer\. Try again in a minute\./);
  }
  const calendar = await serveCalendar(req("/embed/calendar"), down);
  assert.equal(calendar.status, 200, "the US releases need no venue");
  assert.equal(calendar.headers.get("Cache-Control"), DOWN_CACHE);
});

test("a silent venue's widget stays half a minute on the CDN, and this server leaves the venue as long", async () => {
  // On the CDN: shared, short, nothing in the browser — the page around the widget asks again on its next load.
  assert.equal(DOWN_CACHE, "public, max-age=0, s-maxage=30");
  assert.equal(REST_MS, 30_000);
  // On this server: a read that failed is not asked again for REST_MS; whoever asks meanwhile gets the failure at once.
  let clock = 0;
  let asked = 0;
  let fails = true;
  const read = resting(async (dex) => {
    asked += 1;
    if (fails) throw new Error(`429 ${dex}`);
    return [dex];
  }, (dex) => dex, () => clock);
  await assert.rejects(read("xyz"), /429 xyz/);
  for (let i = 0; i < 50; i++) await assert.rejects(read("xyz"), /429 xyz/);
  assert.equal(asked, 1, "fifty widgets in the rest: the venue asked once");
  assert.deepEqual(await (fails = false, read("flx")), ["flx"], "another dex's read is its own");
  assert.equal(asked, 2);
  clock = REST_MS - 1;
  await assert.rejects(read("xyz"), /429 xyz/);
  assert.equal(asked, 2);
  clock = REST_MS;
  assert.deepEqual(await read("xyz"), ["xyz"], "after the rest: asked again");
  assert.deepEqual(await read("xyz"), ["xyz"]);
  assert.equal(asked, 4, "a good answer ends the rest: the shared reads keep it from here");
});

test("an empty class, an arena before its season, an arena's table not read — each its own words, never the venue's silence", async () => {
  // The venue answered and lists no market of the class: a widget that says so, kept as any answer.
  const fx = await serveScreener(req("/embed/screener/fx"), "fx", deps());
  assert.equal(fx.status, 200);
  assert.equal(fx.headers.get("Cache-Control"), LIVE_CACHE);
  const fxHtml = await fx.text();
  assert.match(fxHtml, /FX · busiest on Hyperliquid/);
  assert.match(fxHtml, /No market of this class on Hyperliquid right now\./);
  assert.match(fxHtml, /Hyperliquid data · 11:59 UTC/, "when the venue's answer was read");
  assert.doesNotMatch(fxHtml, /did not answer|<ul class="rows">/);
  // No board, a table that could not be read, or a store that did not answer: RXN's own read — a 503 of its own words,
  // with the way to the arena. There is no «before the first season»: the arena always has a stretch to count.
  for (const [name, arena, season] of [["no board", async () => null, null], ["no table", async () => ({ season: 3, at: null, lines: null }), /Agents’ arena · season 3/], ["no store", async () => Promise.reject(new Error("store")), null]]) {
    const answer = await serveArena(req("/embed/arena"), deps({ arena }));
    assert.equal(answer.status, 503, name);
    assert.equal(answer.headers.get("Cache-Control"), DOWN_CACHE, name);
    const html = await answer.text();
    assert.match(html, /The arena’s table could not be read just now\. Try again in a minute\./, name);
    assert.doesNotMatch(html, /Hyperliquid did not answer/, name);
    if (season) assert.match(html, season, name);
  }
  // Every language says each state in its own words.
  for (const locale of LIVE_LOCALES) {
    const { t } = sayOf(locale);
    for (const key of ["widget.screenerNone", "widget.arenaUnread", "widget.unavailable"]) {
      assert.ok(t(key) && !t(key).startsWith("widget."), `${locale} ${key}`);
      if (locale !== "en") assert.notEqual(t(key), sayOf("en").t(key), `${locale} ${key}: translated`);
    }
    assert.notEqual(t("widget.screenerNone"), t("widget.unavailable"), locale);
    assert.notEqual(t("widget.arenaUnread"), t("widget.unavailable"), locale);
  }
});

test("rxn.gg/docs promises the arena's widget only where the arena is open — in every language", () => {
  const widgets = (blocks) => {
    const from = blocks.findIndex((b) => b.id === "widgets");
    const to = blocks.findIndex((b, i) => i > from && "h2" in b);
    return blocks.slice(from, to);
  };
  const all = (blocks) => blocks.flatMap((b) => ("more" in b ? [b, ...all(b.body)] : [b]));
  const english = widgets(ENGLISH.partners.blocks);
  const said = (blocks, flags) => standing(blocks, flags).flatMap(wordsOf).join(" ");
  for (const embed of [true, false]) {
    const predictEmbed = embed;
    assert.doesNotMatch(said(english, { embed, arena: false, predictEmbed }), /arena/i, `no arena while it is shut (widgets ${embed ? "on" : "off"})`);
    assert.match(said(english, { embed, arena: false, predictEmbed }), /\*\*Five widgets\*\*/);
    assert.match(said(english, { embed, arena: true, predictEmbed }), /\*\*Arena\*\* — a sixth widget/);
  }
  assert.equal(WIDGETS.filter((w) => w !== "arena").length, 5, "five without the arena, as the builder offers them");
  // Each translation says the arena in one block of its own, which waits on the arena's switch — and nowhere else.
  for (const [locale, docs] of [["en", ENGLISH], ...Object.entries(TRANSLATIONS)]) {
    const blocks = all(widgets(docs.partners.blocks));
    assert.deepEqual(blocks.filter((b) => b.when === "arena").map((b) => Object.keys(b)), [["p", "when"]], locale);
    // The event's widget waits on its own switch (`predictEmbed`): either way, as long as only the arena changes.
    for (const predictEmbed of [true, false]) {
      const off = standing(widgets(docs.partners.blocks), { embed: true, arena: false, predictEmbed }).flatMap(wordsOf);
      const on = standing(widgets(docs.partners.blocks), { embed: true, arena: true, predictEmbed }).flatMap(wordsOf);
      assert.deepEqual(on.filter((w) => !off.includes(w)), [blocks.find((b) => b.when === "arena").p], locale);
    }
  }
});

test("rxn.gg/docs says the prediction event's widget is not on only where its own switch is off — in every language", () => {
  const widgets = (blocks) => {
    const from = blocks.findIndex((b) => b.id === "widgets");
    const to = blocks.findIndex((b, i) => i > from && "h2" in b);
    return blocks.slice(from, to);
  };
  for (const [locale, docs] of [["en", ENGLISH], ...Object.entries(TRANSLATIONS)]) {
    const on = standing(widgets(docs.partners.blocks), { embed: true, arena: true, predictEmbed: true }).flatMap(wordsOf);
    const off = standing(widgets(docs.partners.blocks), { embed: true, arena: true, predictEmbed: false }).flatMap(wordsOf);
    assert.equal(on.length, off.length, `${locale}: one line about the event's widget either way`);
    assert.notDeepEqual(on, off, `${locale}: the line changes with the switch`);
  }
  assert.ok(standing(widgets(ENGLISH.partners.blocks), { embed: true, arena: true, predictEmbed: true }).flatMap(wordsOf).every((w) => !/Not switched on/.test(w)), "on: no «not switched on»");
});

test("the badge — a picture that runs nothing and loads nothing; a market it cannot read is the plain badge", async () => {
  const plain = await serveBadge(req("/embed/badge.svg"), null, deps());
  assert.equal(plain.headers.get("Content-Type"), "image/svg+xml; charset=utf-8");
  assert.equal(plain.headers.get("Content-Security-Policy"), BADGE_CSP);
  const market = await serveBadge(req("/embed/badge/btc.svg?lang=uk"), "btc.svg", deps());
  const svg = await market.text();
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /BTC 110,010\.0 \+1,86%/);
  assert.match(svg, /Торгувати на RXN/);
  for (const text of [svg, await plain.text()]) assert.doesNotMatch(text, /<script|<style|href=|xlink|<image|<foreignObject|\son[a-z]+=/i);
  const lost = await serveBadge(req("/embed/badge/nope.svg"), "nope.svg", deps());
  assert.equal(lost.status, 200);
  assert.doesNotMatch(await lost.text(), /nope/);
});

test("the arena's widget names no season before RXN's opens: «Agents’ arena», no «this season»", async () => {
  const { arenaBoardOf } = await import("./pages.ts");
  const { readFileSync } = await import("node:fs");
  const row = { agent: "trend-rider", place: 1, returnBps: 412, netMicro: 41_200_000 };
  const view = (open) => ({ open, season: { n: open ? 1 : 0, from: 0, to: 1, through: 1, day: 1, days: 84, ended: false }, snapshot: { at: READ_AT, board: { live: [row], practice: [], feed: [] } }, agents: { "trend-rider": { listing: { name: "Trend Rider" }, standing: "open" } } });
  assert.equal(arenaBoardOf(view(false)).season, 0, "before RXN's season: no number");
  assert.equal(arenaBoardOf(view(true)).season, 1);
  assert.equal(arenaBoardOf({ ...view(false), snapshot: null }).season, 0, "a table not read says no season either");
  const before = arenaPage(frame(), 0, [{ place: 1, name: "Trend Rider", returnBps: 412, netMicro: 41_200_000 }], READ_AT);
  assert.match(before, /Agents’ arena/);
  assert.doesNotMatch(before, /season/i);
  const none = arenaPage(frame(), 0, [], null);
  assert.match(none, /No agent is ranked yet\./);
  assert.doesNotMatch(none, /season/i);
  assert.match(arenaPage(frame(), 1, [], null), /Agents’ arena · season 1/, "once open, as before");
  // The server's own read goes through the same rule.
  assert.match(readFileSync(new URL("./deps.ts", import.meta.url), "utf8"), /return view \? arenaBoardOf\(view\) : null;/);
  for (const locale of LIVE_LOCALES) {
    const { t } = sayOf(locale);
    for (const key of ["widget.arenaTitlePlain", "widget.arenaNonePlain"]) {
      assert.ok(t(key) && !t(key).startsWith("widget."), `${locale} ${key}`);
      if (locale !== "en") assert.notEqual(t(key), sayOf("en").t(key), `${locale} ${key}: translated`);
    }
  }
});
