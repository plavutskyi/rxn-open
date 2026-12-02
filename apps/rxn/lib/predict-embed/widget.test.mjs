import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { isWidgetAddress } from "../csp.ts";
import { eventAskOf, eventHref, eventIframe, eventSrc, isEventId } from "./link.ts";
import { closedEvent, EVENT_STYLE_HASH, keepCards, keepCodes, serveEventWidget } from "./serve.ts";
import { landingOf } from "../partners/code.ts";
import { predictEmbedOn, PREDICT_EMBED_FLAG } from "./switch.ts";
import { EMBED_CSS } from "../embed/style.ts";
import { chartPaths, EVENT_CSS, eventLostPage, eventPage } from "./widget.ts";

// A prediction event's widget for other sites — its switch, its addresses, its page and its answer.

const ORIGIN = "https://rxn.gg";
const FRAME = { origin: ORIGIN, code: null, theme: "dark", locale: "en" };
const WEEK = Array.from({ length: 24 }, (_, i) => ({ t: 1_700_000_000_000 + i * 3_600_000, p: 0.5 + 0.02 * Math.sin(i) }));
const CARD = { id: "q520", title: "Manchester City vs Fulham", outcome: "Manchester City", chance: { kind: "mid", p: 0.68, bid: 0.67, ask: 0.69, spread: 0.02 }, points: WEEK, closesAt: Date.UTC(2026, 10, 21, 18), venues: null, art: "/predictions/art/soccer.webp", viewOnly: false, readAt: Date.UTC(2026, 10, 19, 21, 5) };

test("RXN_PREDICT_EMBED: on by 1, true, yes or on — and only with the partners' widgets on", () => {
  assert.equal(PREDICT_EMBED_FLAG, "RXN_PREDICT_EMBED");
  for (const word of ["1", "true", "yes", "on", " ON "]) assert.equal(predictEmbedOn({ RXN_PREDICT_EMBED: word }, true), true, word);
  for (const word of [undefined, "", "0", "off", "no", "later"]) assert.equal(predictEmbedOn({ RXN_PREDICT_EMBED: word }, true), false, String(word));
  assert.equal(predictEmbedOn({ RXN_PREDICT_EMBED: "on" }, false), false, "no partners' widgets: no frame of rxn.gg anywhere");
});

test("the address takes only words that are one: an event's id, a partner's code, a theme, a language", () => {
  for (const id of ["o6297", "q545", "agg:ev-fr", "agg:0x12_ab-C"]) assert.equal(isEventId(id), true, id);
  for (const id of ["", "x1", "o", "q12a", "agg:", "agg:a b", "agg:../x", "<script>"]) assert.equal(isEventId(id), false, id);
  assert.deepEqual(eventAskOf(new URLSearchParams("id=q545&code=stand&theme=light&lang=uk")), { id: "q545", code: "stand", theme: "light", locale: "uk" });
  assert.deepEqual(eventAskOf(new URLSearchParams("id=../x&code=a b&theme=pink&lang=xx")), { id: null, code: null, theme: "dark", locale: "en" });
});

test("the line to paste: one sandboxed frame — nothing it may run, only a link that opens a new tab", () => {
  assert.equal(eventSrc(ORIGIN, { id: "agg:ev-fr" }), "https://rxn.gg/embed/event?id=agg:ev-fr");
  assert.equal(eventSrc(ORIGIN, { id: "q545", code: "stand", theme: "light", locale: "uk" }), "https://rxn.gg/embed/event?id=q545&code=stand&theme=light&lang=uk");
  const line = eventIframe(ORIGIN, { id: "q545", code: "stand" }, 'City "vs" <Fulham>');
  assert.match(line, /^<iframe src="https:\/\/rxn\.gg\/embed\/event\?id=q545&amp;code=stand" width="360" height="260" title="City &quot;vs&quot; &lt;Fulham&gt;" loading="lazy" style="border:0;max-width:100%" sandbox="allow-popups allow-popups-to-escape-sandbox"><\/iframe>$/);
});

test("the button leads to the event: with a partner's code through their link (rxn.gg/r/<code>), as the other widgets; without one, the widgets' place", () => {
  assert.equal(eventHref(ORIGIN, "q545", "stand"), "https://rxn.gg/r/stand?c=embed&event=q545");
  assert.equal(eventHref(ORIGIN, "agg:ev-fr", "stand", "uk"), "https://rxn.gg/r/stand?c=embed&event=agg:ev-fr&lang=uk");
  assert.equal(eventHref(ORIGIN, "agg:ev-fr", null), "https://rxn.gg/trade?tab=predictions&event=agg:ev-fr&ref=embed");
  assert.equal(eventHref(ORIGIN, "q545", null, "uk"), "https://rxn.gg/uk/trade?tab=predictions&event=q545&ref=embed");
  assert.equal(eventHref(ORIGIN, "q545", "not a code"), "https://rxn.gg/trade?tab=predictions&event=q545&ref=embed");
  // The partner's link lands where the widget points, the code kept only when the programme knows it.
  const land = (href, known) => {
    const url = new URL(href);
    return landingOf(url.pathname.split("/")[2], url.searchParams.get("c"), known, url.searchParams);
  };
  assert.equal(land(eventHref(ORIGIN, "agg:ev-fr", "stand", "uk"), true), "/uk/trade?ref=partner-embed&via=stand&tab=predictions&event=agg:ev-fr");
  assert.equal(land(eventHref(ORIGIN, "q545", "stand"), false), "/trade?ref=partner-embed&tab=predictions&event=q545");
});

test("the page: no script, no handler, one style named by its hash; the chance, the line, one button and when it was read", () => {
  const html = eventPage({ ...FRAME, code: "stand" }, CARD);
  assert.doesNotMatch(html, /<script|\son[a-z]+=|javascript:|<form|<iframe/i);
  assert.equal((html.match(/<style>/g) ?? []).length, 1);
  assert.equal(createHash("sha256").update(EVENT_CSS, "utf8").digest("base64"), EVENT_STYLE_HASH);
  assert.ok(html.includes(`<style>${EVENT_CSS}</style>`));
  // Its own classes are its own: the partners' widgets' style draws none of them (its «.ev» is the calendar's grid row).
  for (const cls of ["pe", "evc", "sp", "art"]) assert.doesNotMatch(EMBED_CSS, new RegExp(`\\.${cls}[{ ,:.]`), cls);
  assert.match(html, /<b class="n">68%<\/b><span>Manchester City<\/span>/);
  assert.match(html, /<svg class="sp"[^>]*><path class="ar" d="M0 [^"]+Z"\/><path class="ln" d="M0 /);
  assert.match(html, /<a class="go" href="https:\/\/rxn\.gg\/r\/stand\?c=embed&amp;event=q520" target="_blank" rel="noopener">Trade on RXN<span class="sr"> \(opens RXN in a new tab\)<\/span><\/a>/);
  assert.match(html, /Hyperliquid data · 21:05 UTC/);
  assert.match(html, /<img class="art" src="https:\/\/rxn\.gg\/predictions\/art\/soccer\.webp"/);
  assert.match(html, /Hyperliquid · Ends Nov 21, 2026/);
});

test("the chance by the tab's one rule: a thin book says so, nothing is a number made up; a venue's word in the page's language", () => {
  const thin = eventPage(FRAME, { ...CARD, outcome: null, chance: { kind: "thin", bid: 0.2, ask: 0.6, spread: 0.4, last: null } });
  assert.match(thin, /<b class="n word">Thin market<\/b>/);
  assert.doesNotMatch(thin, /\d+%<\/b>/);
  assert.match(eventPage(FRAME, { ...CARD, chance: { kind: "none" } }), /<b class="n word">No price yet<\/b>/);
  assert.match(eventPage(FRAME, { ...CARD, outcome: null }), /<b class="n">68%<\/b><span>chance<\/span>/);
  const uk = eventPage({ ...FRAME, locale: "uk" }, { ...CARD, outcome: "Draw" });
  assert.match(uk, /<html lang="uk"/);
  assert.match(uk, /<span>Нічия<\/span>/);
  assert.match(uk, /https:\/\/rxn\.gg\/uk\/trade\?tab=predictions/);
});

test("a total's line and «Higher»/«Lower» in the page's language: the venue's number kept as written, a name left as it is", async () => {
  const { readLine } = await import("../predict-browse/lines.ts");
  assert.deepEqual(readLine("Over 2.5"), { line: "over", value: "2.5" });
  assert.deepEqual(readLine(" under 215.5 "), { line: "under", value: "215.5" });
  assert.deepEqual(readLine("Higher"), { word: "higher" });
  assert.deepEqual(readLine("lower"), { word: "lower" });
  for (const name of ["Over", "Over 2.5 goals", "Overton", "Higher Ground", "2.5", "Under the Dome"]) assert.equal(readLine(name), null, name);
  const uk = (outcome) => eventPage({ ...FRAME, locale: "uk" }, { ...CARD, outcome });
  assert.match(uk("Over 2.5"), /<span>Більше 2\.5<\/span>/);
  assert.match(uk("Under 215.5"), /<span>Менше 215\.5<\/span>/);
  assert.match(uk("Higher"), /<span>Вище<\/span>/);
  assert.match(uk("Lower"), /<span>Нижче<\/span>/);
  assert.match(eventPage({ ...FRAME, locale: "es" }, { ...CARD, outcome: "Over 2.5" }), /<span>Más de 2\.5<\/span>/);
  assert.match(uk("Higher Ground"), /<span>Higher Ground<\/span>/);
  // Every language says all four, each line with its number.
  const { messagesOf } = await import("../../i18n/messages/index.ts");
  for (const lang of ["en", "uk", "ru", "es", "fr", "pt", "id", "tr", "vi", "ja", "ko", "zh"]) {
    const lines = messagesOf(lang).predictBrowse.lines;
    assert.deepEqual(Object.keys(lines), ["over", "under", "higher", "lower"], lang);
    for (const k of ["over", "under"]) assert.match(lines[k], /\{line\}/, `${lang} ${k}`);
  }
});

test("an AGG event: its venues, those RXN buys on first; one RXN cannot buy says «Open on RXN», never «Trade»", () => {
  const agg = eventPage(FRAME, { ...CARD, id: "agg:ev-fr", outcome: "Jordan Bardella", venues: ["Polymarket", "Limitless", "Kalshi"], art: null });
  assert.match(agg, /Polymarket \+2 · Ends/);
  assert.match(agg, /Polymarket, Limitless, Kalshi via AGG · 21:05 UTC/);
  assert.doesNotMatch(agg, /<img/);
  const only = eventPage(FRAME, { ...CARD, id: "agg:ev-fed", outcome: null, venues: ["Kalshi"], viewOnly: true, art: null });
  assert.match(only, />Open on RXN<span class="sr">/);
  assert.doesNotMatch(only, />Trade on RXN</);
});

test("the line: none under two points; a calm week is drawn at least ten points tall, never as a storm", () => {
  assert.equal(chartPaths([]), null);
  assert.equal(chartPaths([{ t: 1, p: 0.5 }]), null);
  const calm = chartPaths([{ t: 0, p: 0.5 }, { t: 1, p: 0.501 }], 320, 44);
  const ys = calm.line.match(/[\d.]+(?=L|$)/g).map(Number);
  assert.ok(Math.abs(ys[0] - ys[1]) < 1, calm.line);
  const steep = chartPaths([{ t: 0, p: 0.1 }, { t: 1, p: 0.9 }], 320, 44);
  assert.match(steep.line, /^M0 [\d.]+L320 [\d.]+$/);
});

test("the answer: off — a 404 no site may frame; on — the widget under its own policy, at its own address only", async () => {
  const off = await serveEventWidget(new Request(`${ORIGIN}/embed/event?id=q520`), { on: false, card: async () => ({ card: CARD, fresh: true }), partner: async () => "live", dev: false });
  assert.equal(off.status, 404);
  assert.equal(off.headers.get("x-frame-options"), "DENY");
  assert.match(off.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(closedEvent().status, 404);

  const deps = { on: true, card: async (id) => ({ card: id === "q520" ? CARD : null, fresh: true }), partner: async (code) => (code === "stand" ? "live" : "none"), dev: false };
  const on = await serveEventWidget(new Request(`${ORIGIN}/embed/event?id=q520&code=stand`), deps);
  assert.equal(on.status, 200);
  assert.equal(on.headers.get("x-frame-options"), null);
  const csp = on.headers.get("content-security-policy");
  for (const rule of ["default-src 'none'", "script-src 'none'", `style-src 'sha256-${EVENT_STYLE_HASH}'`, `img-src ${ORIGIN}`, "connect-src 'none'", "frame-ancestors *", "sandbox allow-popups allow-popups-to-escape-sandbox"]) assert.ok(csp.includes(rule), rule);
  assert.match(on.headers.get("cache-control"), /s-maxage=60/);
  assert.match(await on.text(), /href="https:\/\/rxn\.gg\/r\/stand\?c=embed&amp;event=q520"/);

  for (const path of ["/EMBED/event", "/embed/Event", "/embed/event/x", "/uk/embed/event"]) {
    assert.equal(isWidgetAddress(path), false, path);
    assert.equal((await serveEventWidget(new Request(`${ORIGIN}${path}?id=q520`), deps)).headers.get("x-frame-options"), "DENY", path);
  }
  assert.equal(isWidgetAddress("/embed/event"), true);

  const lost = await serveEventWidget(new Request(`${ORIGIN}/embed/event?id=q999`), deps);
  assert.equal(lost.status, 404);
  assert.match(await lost.text(), /This event is not on RXN now\./);
  assert.equal((await serveEventWidget(new Request(`${ORIGIN}/embed/event?id=../x`), deps)).status, 404);
  const down = await serveEventWidget(new Request(`${ORIGIN}/embed/event?id=q520`), { ...deps, card: async () => { throw new Error("venue down"); } });
  assert.equal(down.status, 503);
  assert.equal(down.headers.get("retry-after"), "60");
  assert.match(eventLostPage(FRAME), /<main class="w pe">/);
});

/** A server's widget as `deps.ts` makes it: the keepers over a venue and a programme's list that count every ask. */
function counted({ card = async (id) => (id === "q520" ? CARD : null), live = ["stand"], clock = { t: 1_000_000 } } = {}) {
  const asked = { venue: 0, list: [] };
  const now = () => clock.t;
  const deps = {
    on: true,
    dev: false,
    card: keepCards(async (id) => {
      asked.venue += 1;
      return card(id);
    }, now),
    partner: keepCodes(async (code) => {
      asked.list.push(code);
      if (live === null) throw new Error("store down");
      return live.includes(code);
    }, now),
  };
  return { deps, asked, clock };
}
const widgetAt = (deps, query) => serveEventWidget(new Request(`${ORIGIN}/embed/event?${query}`), deps);

test("a partner's code is checked against the live list: a code no one holds (or one taken back) gives the widget without a code — no /r/, no via", async () => {
  const { deps, asked } = counted({ live: ["stand"] });
  // A made-up code: led once to the address without it — the 308 is kept by the CDN — and that page links no partner.
  const made = await widgetAt(deps, "id=q520&code=ghost-blog");
  assert.equal(made.status, 308);
  assert.equal(made.headers.get("location"), "/embed/event?id=q520");
  assert.match(made.headers.get("cache-control"), /s-maxage=300/);
  const plain = await (await widgetAt(deps, "id=q520")).text();
  assert.doesNotMatch(plain, /\/r\/|via=|partner-embed/);
  assert.match(plain, /href="https:\/\/rxn\.gg\/trade\?tab=predictions&amp;event=q520&amp;ref=embed"/);
  // A live code: kept, its button through the partner's link, landing on the event.
  const good = await widgetAt(deps, "id=q520&code=stand&lang=uk");
  assert.equal(good.status, 200);
  const href = (await good.text()).match(/<a class="go" href="([^"]+)"/)[1].replace(/&amp;/g, "&");
  assert.equal(href, "https://rxn.gg/r/stand?c=embed&event=q520&lang=uk");
  const url = new URL(href);
  assert.equal(landingOf("stand", url.searchParams.get("c"), true, url.searchParams), "/uk/trade?ref=partner-embed&via=stand&tab=predictions&event=q520");
  // The list is asked once a code, however many readers: the word is kept.
  await widgetAt(deps, "id=q520&code=stand&lang=uk");
  await widgetAt(deps, "id=q520&code=ghost-blog");
  assert.deepEqual(asked.list, ["ghost-blog", "stand"]);
});

test("a list that cannot be read: the code rides through the partner's link (rxn.gg/r checks it again), kept half a minute, never dropped for good", async () => {
  const { deps } = counted({ live: null });
  const r = await widgetAt(deps, "id=q520&code=stand");
  assert.equal(r.status, 200, "no 308: a moment of the store's does not strip the code from the address");
  assert.match(r.headers.get("cache-control"), /s-maxage=30\b/);
  assert.match(await r.text(), /href="https:\/\/rxn\.gg\/r\/stand\?c=embed&amp;event=q520"/);
});

test("the cache: two addresses that differ only by a code or a junk word read the venue once; any other spelling is led to the one address", async () => {
  const { deps, asked } = counted({ live: ["stand", "blog-two"] });
  const a = await widgetAt(deps, "id=q520&code=stand");
  const b = await widgetAt(deps, "id=q520&code=blog-two&theme=light");
  const c = await widgetAt(deps, "id=q520&lang=uk");
  for (const r of [a, b, c]) assert.equal(r.status, 200);
  assert.equal(asked.venue, 1, "the event is read once for every theme, language and code");
  // Junk words, another order, a code in capitals, a default said out loud: one 308 each to the canonical address, no read.
  for (const [query, to] of [
    ["id=q520&utm_source=x", "/embed/event?id=q520"],
    ["id=q520&r=0.123", "/embed/event?id=q520"],
    ["theme=light&id=q520", "/embed/event?id=q520&theme=light"],
    ["id=q520&code=STAND", "/embed/event?id=q520&code=stand"],
    ["id=q520&theme=dark&lang=en", "/embed/event?id=q520"],
    ["id=q520&code=x", "/embed/event?id=q520"],
  ]) {
    const r = await widgetAt(deps, query);
    assert.equal(r.status, 308, query);
    assert.equal(r.headers.get("location"), to, query);
  }
  assert.equal(asked.venue, 1, "no spelling reached the venue again");
});

test("the venue stumbles: the last good copy stands in, said with its own time, kept half a minute; the venue rests between tries", async () => {
  let up = true;
  const { deps, asked, clock } = counted({ card: async (id) => {
    if (!up) throw new Error("Hyperliquid answered 429");
    return id === "q520" ? CARD : null;
  } });
  assert.equal((await widgetAt(deps, "id=q520")).status, 200);
  up = false;
  clock.t += 61_000;
  const stale = await widgetAt(deps, "id=q520");
  assert.equal(stale.status, 200, "the last copy, not a 503");
  assert.match(stale.headers.get("cache-control"), /s-maxage=30\b/);
  assert.match(await stale.text(), /Hyperliquid data · 21:05 UTC/);
  assert.equal(asked.venue, 2);
  // Within the rest the venue is not asked at all; the copy still stands.
  clock.t += 10_000;
  assert.equal((await widgetAt(deps, "id=q520&lang=uk")).status, 200);
  assert.equal(asked.venue, 2, "a read that failed rests half a minute");
  clock.t += 25_000;
  await widgetAt(deps, "id=q520");
  assert.equal(asked.venue, 3, "after the rest, one try");
  // Never read well: said so (503), and still the venue rests.
  const fresh = counted({ card: async () => { throw new Error("down"); } });
  assert.equal((await widgetAt(fresh.deps, "id=q520")).status, 503);
  assert.equal((await widgetAt(fresh.deps, "id=q520")).status, 503);
  assert.equal(fresh.asked.venue, 1);
  // An hour on, the copy is too old to stand in.
  clock.t += 3_600_000;
  assert.equal((await widgetAt(deps, "id=q520")).status, 503);
});

test("AGG's event is read at the deployment's own address as its environment names it, never at the host a request claims", async () => {
  const { ownOrigin } = await import("./deps.ts");
  const claimed = "https://evil.example";
  assert.equal(ownOrigin({ VERCEL: "1", VERCEL_ENV: "production", VERCEL_URL: "rxn-x.vercel.app" }, claimed), "https://rxn.gg");
  assert.equal(ownOrigin({ VERCEL: "1", VERCEL_ENV: "preview", VERCEL_URL: "rxn-abc.vercel.app" }, claimed), "https://rxn-abc.vercel.app");
  assert.equal(ownOrigin({ VERCEL: "1", VERCEL_ENV: "preview", VERCEL_URL: "evil.example/x?" }, claimed), "https://rxn.gg", "a deployment URL that is no host is not taken");
  assert.equal(ownOrigin({ VERCEL: "1", VERCEL_ENV: "preview" }, claimed), "https://rxn.gg");
  // Off Vercel — a machine's own stand — the request's own address: no one else's host reaches it there.
  assert.equal(ownOrigin({}, "http://127.0.0.1:3000"), "http://127.0.0.1:3000");
  const source = (await import("node:fs")).readFileSync(new URL("./deps.ts", import.meta.url), "utf8");
  assert.doesNotMatch(source, /headers\.get\(['"]host['"]\)/i);
});

test("a sweep of made-up ids or codes never grows one instance's memory past its bound", async () => {
  let reads = 0;
  const cards = keepCards(async () => {
    reads += 1;
    return null;
  }, () => 0, { most: 3 });
  for (const id of ["q1", "q2", "q3", "q4", "q1"]) await cards(id);
  assert.equal(reads, 5, "q1 was pushed out by the newer ones and read again");
  let checks = 0;
  const codes = keepCodes(async () => {
    checks += 1;
    return false;
  }, () => 0, { most: 2 });
  for (const code of ["aaa", "bbb", "ccc", "aaa"]) assert.equal(await codes(code), "none");
  assert.equal(checks, 4);
});
