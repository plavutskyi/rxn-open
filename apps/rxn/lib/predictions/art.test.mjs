import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { artOf, coinSrc, outcomeArt, sceneOf, sceneSrc, sportScene } from "./art.ts";
import { payoutTimes } from "./chance.ts";
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, subjectOf, templatesOf } from "./hip4.ts";
import { COINS } from "./logos.ts";
import { knownTeam, monogramOf } from "./teams.ts";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/outcomes.json", import.meta.url), "utf8"));
const publicFile = (src) => new URL(`../../public${src}`, import.meta.url);
const SCENES = ["macro", "ipo", "soccer", "american-football", "basketball", "baseball", "esports", "sports", "politics", "culture", "technology", "markets", "crypto", "gold", "silver", "oil", "index", "other"];

test("what an outcome's words say it is about — the market, the company, the sport, the two sides", () => {
  const price = subjectOf("Recurring", "class:priceBinary|underlying:BTC|expiry:20261102-0600|targetPrice:110000|period:1d");
  assert.equal(price.underlying, "BTC");
  assert.equal(price.teams, null);
  const match = subjectOf("template:sportsContestWinner", "competition:LoL: Worlds Knockout Stage|participantA:Gen.G|participantB:LYON|shortNameA:GEN|shortNameB:LY|sport:Esports");
  assert.deepEqual(match.teams, ["Gen.G", "LYON"]);
  assert.deepEqual(match.short, ["GEN", "LY"]);
  assert.equal(match.template, "sportsContestWinner");
  const ipo = subjectOf("template:companyIpoConfirmed", "company:Anthropic|dateTime:20261130-2359");
  assert.equal(ipo.company, "Anthropic");
  assert.equal(subjectOf("template:x", "participantA:{a}|participantB:B").teams, null, "a word the template did not fill is no team");
});

test("every event has a picture — its market's logo, its two sides, or its class's — and each file is there", () => {
  const meta = parseOutcomeMeta(fixture.outcomeMeta);
  const events = eventsOf(meta, parseOutcomeCtxs([{ universe: [] }, fixture.ctxs]), {}, templatesOf(fixture.outcomeTemplates ?? []));
  assert.ok(events.length > 0);
  for (const event of events) {
    const art = artOf(event);
    if (art.kind === "ticker") assert.match(art.text, /^[A-Z0-9]{1,5}$/, event.title);
    else assert.ok(existsSync(publicFile(art.src)), `${event.title} → ${art.src}`);
    if (art.kind === "scene" && art.pair) for (const m of art.pair) assert.match(m.text, /^[A-Z0-9.]{1,4}$/, event.title);
  }
  for (const scene of SCENES) assert.ok(existsSync(publicFile(sceneSrc(scene))), scene);
  for (const coin of COINS) assert.ok(existsSync(publicFile(coinSrc(coin))), coin);
});

test("a coin by its CC0 icon; a stock by its ticker, never its company's logo; gold, oil, an index by their pictures", () => {
  const base = { cls: "crypto", subject: { underlying: null, company: null, sport: null, competition: null, teams: null, short: [null, null], template: null, source: null, target: null, price: null } };
  assert.deepEqual(artOf({ ...base, subject: { ...base.subject, underlying: "BTC" } }), { kind: "coin", src: "/predictions/coins/btc.webp", name: "BTC" });
  assert.deepEqual(artOf({ ...base, subject: { ...base.subject, underlying: "HYPE" } }), { kind: "ticker", text: "HYPE", name: "HYPE" }, "a coin the CC0 set has no icon for: its ticker");
  assert.deepEqual(artOf({ ...base, cls: "markets", subject: { ...base.subject, underlying: "xyz:NVDA" } }), { kind: "ticker", text: "NVDA", name: "NVIDIA" });
  assert.equal(artOf({ ...base, cls: "markets", subject: { ...base.subject, underlying: "xyz:CL" } }).src, "/predictions/art/oil.webp");
  assert.equal(artOf({ ...base, cls: "markets", subject: { ...base.subject, underlying: "xyz:GOLD" } }).src, "/predictions/art/gold.webp");
  assert.equal(artOf({ ...base, cls: "markets", subject: { ...base.subject, underlying: "xyz:SP500" } }).src, "/predictions/art/index.webp");
  assert.equal(artOf({ ...base, cls: "economics", subject: { ...base.subject, company: "Anthropic", template: "companyIpoConfirmed" } }).src, "/predictions/art/ipo.webp", "an IPO by its picture, not the company's logo");
  assert.equal(sceneOf({ ...base, cls: "economics", subject: { ...base.subject, template: "policyRateDecision" } }), "macro");
  assert.equal(sceneOf({ ...base, cls: "whatever" }), "other");
  const match = artOf({ ...base, cls: "sports", subject: { ...base.subject, sport: "Soccer", teams: ["Arsenal", "Chelsea"] } });
  assert.equal(match.src, "/predictions/art/soccer.webp", "a match: the sport's picture");
  assert.deepEqual(match.pair.map((m) => m.text), ["ARS", "CHE"], "with its two sides' monograms over it");
});

test("the sport as the venue writes it — «football» is the NFL's unless it says soccer", () => {
  assert.equal(sportScene("Soccer", "UEFA Champions League"), "soccer");
  assert.equal(sportScene("football/soccer", "English Premier League"), "soccer");
  assert.equal(sportScene("football", "NFL"), "american-football");
  assert.equal(sportScene("football", "USA National Football League (NFL)"), "american-football");
  assert.equal(sportScene("Basketball", "NBA "), "basketball");
  assert.equal(sportScene("baseball", "MLB Championship"), "baseball");
  assert.equal(sportScene("Esports", "LoL: Worlds Knockout Stage"), "esports");
  assert.equal(sportScene(null, null), "sports");
});

test("a team is its letters in its own colours; one RXN does not know gets letters from its name, RXN's colours", () => {
  const city = monogramOf("Manchester City");
  assert.equal(city.text, "MCI");
  assert.equal(city.bg, "#6CABDD");
  assert.equal(city.ink, "#0B0A14", "dark letters on a light blue");
  assert.equal(monogramOf("Chicago Bears").ink, "#FFFFFF");
  assert.ok(knownTeam("Real Madrid"));
  const unknown = monogramOf("FC Somewhere United");
  assert.equal(unknown.text, "SOM");
  assert.equal(monogramOf("New Town Rovers").text, "NTR");
  assert.equal(monogramOf("Unknown Five", "UF5").text, "UF5", "the venue's short name first");
  assert.deepEqual(monogramOf("FC Somewhere United"), unknown, "the same team, the same colours every time");
  const event = { cls: "sports", subject: { underlying: null, company: null, sport: "Soccer", competition: "UEFA", teams: ["Arsenal", "Chelsea"], short: [null, null], template: null } };
  assert.equal(outcomeArt(event, { label: "Draw", fallback: false }), null, "a draw is no team");
  assert.equal(outcomeArt(event, { label: "Other", fallback: true }), null);
  assert.equal(outcomeArt(event, { label: "Arsenal", fallback: false }).text, "ARS");
  assert.equal(outcomeArt({ ...event, cls: "economics", subject: { ...event.subject, sport: null } }, { label: "Increase", fallback: false }), null, "a rate's outcome has no monogram");
});

test("the payout for a dollar at the price a button buys at — «1.61x», «2.6x», «14x»", () => {
  assert.equal(payoutTimes(0.62), "1.61x");
  assert.equal(payoutTimes(0.385), "2.6x");
  assert.equal(payoutTimes(0.07), "14x");
  assert.equal(payoutTimes(0.6201), "1.61x", "the tenth above, as the button's price: 62.1¢");
  assert.equal(payoutTimes(null), "—");
  assert.equal(payoutTimes(0), "—");
});

test("Fast: one strip a market — Hyperliquid's coins first — on its soonest question; a price in its market's digits", async () => {
  const { stripsOf, isFast, clockWords, priceWords } = await import("./fast.ts");
  const now = Date.UTC(2026, 10, 3, 10, 0);
  const q = (id, coin, target, inMin, extra = {}) => ({ id, kind: "binary", title: id, subtitle: null, cls: "crypto", closesAt: now + inMin * 60_000, startsAt: null, resolution: null, markets: [], volume: extra.volume ?? 0, quote: "USDC", subject: { underlying: coin, company: null, sport: null, competition: null, teams: null, short: [null, null], template: "binaryPrice", source: null, target, price: "above" } });
  const events = [q("a", "xyz:CL", 95, 30, { volume: 9 }), q("b", "BTC", 77000, 60), q("c", "BTC", 76000, 15), q("d", "ETH", 2200, 15), q("e", "BTC", 78000, 60 * 24 * 9)];
  assert.equal(isFast(events[4], now), false, "past the horizon");
  const strips = stripsOf(events, now);
  assert.deepEqual(strips.map((s) => s.coin), ["BTC", "ETH", "xyz:CL"]);
  assert.equal(strips[0].lead.id, "c");
  assert.deepEqual(strips[0].all.map((e) => e.id), ["c", "b"]);
  assert.equal(stripsOf(events, now, (e) => e.id !== "c")[0].lead.id, "b", "the soonest with a book first");
  assert.equal(clockWords(4 * 60_000 + 7_000), "4:07");
  assert.equal(clockWords(3_600_000 + 4 * 60_000 + 7_000), "1:04:07");
  assert.equal(clockWords(2 * 86_400_000 + 4 * 3_600_000), "2d 4h");
  assert.equal(priceWords(76993.4), "76,993");
  assert.equal(priceWords(2.1, 2271.1), "2.1");
  assert.equal(priceWords(83.253), "83.25");
});
