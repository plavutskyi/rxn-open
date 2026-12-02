import assert from "node:assert/strict";
import test from "node:test";

import {
  ALERT_CLASSES,
  IN_LINE,
  SAID_KEEP_MS,
  alertable,
  byGap,
  chanceOf,
  compareTerms,
  depthOf,
  divergence,
  figuresOf,
  normalCdf,
  perpChance,
  perpGap,
  realizedVol,
  figuresAgree,
  LEVEL_KINDS,
  sameSites,
  sitesOf,
  sourceRest,
  questionKinds,
  sameKind,
  staleSide,
  STALE_MS,
  watchable,
  WATCH_MIN_LEFT_MS,
  verdict,
  watchLine,
  watchSteps,
} from "./radar.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

/* -------------------------------------------------------------- terms -- */

const BTC_HL = { question: "above:BTC:110000", outcome: "yes", at: Date.UTC(2026, 10, 8, 6), source: "BTC-USDC perp mark, 60 s average", rules: "perp:BTC|priceDescription:BTC-USDC perp mark|seconds:60|threshold:110000|time:20261108-0600" };

test("one event only when every term is known and the same", () => {
  assert.deepEqual(verdict(compareTerms(BTC_HL, { ...BTC_HL })), { same: true });
  /* Case and spacing are not a difference; the minute a time is written in is. */
  assert.deepEqual(verdict(compareTerms(BTC_HL, { ...BTC_HL, source: "  btc-usdc PERP mark, 60 s   average " , at: BTC_HL.at + 59_000 })), { same: true });
});

test("twins: the same words but one term apart are never one event", () => {
  const twins = [
    [{ ...BTC_HL, question: "above:BTC:110500" }, "question"],
    [{ ...BTC_HL, outcome: "no" }, "outcome"],
    [{ ...BTC_HL, at: BTC_HL.at + 3_600_000 }, "time"],
    [{ ...BTC_HL, source: "Binance BTCUSDT 1-minute close" }, "source"],
    [{ ...BTC_HL, rules: BTC_HL.rules.replace("seconds:60", "seconds:1") }, "rules"],
  ];
  for (const [twin, term] of twins) {
    const v = verdict(compareTerms(BTC_HL, twin));
    assert.equal(v.same, false, term);
    assert.deepEqual(v.differ, [term], term);
    assert.deepEqual(v.unknown, [], term);
  }
});

test("a term not known is not a match: the pair is similar, with what is not known", () => {
  const v = verdict(compareTerms(BTC_HL, { ...BTC_HL, source: null, rules: "" }));
  assert.equal(v.same, false);
  assert.deepEqual(v.differ, []);
  assert.deepEqual(v.unknown, ["source", "rules"]);
  assert.deepEqual(verdict({ question: true, outcome: true, time: true, source: true, rules: null }), { same: false, differ: [], unknown: ["rules"] });
});

test("the figures a question names: levels, months in words, times, years apart", () => {
  assert.deepEqual(figuresOf("Bitcoin above $110,000 on November 2?"), ["m11", "110000", "2"]);
  assert.deepEqual(figuresOf("BTC > 110k by Nov 2"), ["m11", "110000", "2"]);
  assert.deepEqual(figuresOf("Bitcoin above $110,000 on December 31 at 5pm ET?"), ["t17:00", "zET", "m12", "110000", "31"]);
  assert.deepEqual(figuresOf("Fed cuts in December 2026?"), ["m12", "y2026"]);
  assert.deepEqual(figuresOf("On the 31st of May, at 9:30 am"), ["t09:30", "m5", "31"]);
  /* «may» the verb is a word, not a month; a level with a comma is a level, not a year. */
  assert.deepEqual(figuresOf("Bitcoin may close at $2,050"), ["2050"]);
});

test("figures agree only both ways: a year one side leaves out is the one difference allowed", () => {
  assert.equal(figuresAgree("Bitcoin above $110,000 on November 2?", "Will BTC be above 110k on Nov 2?"), true);
  assert.equal(figuresAgree("Fed cuts in December?", "Fed cuts in Dec 2026?"), true);
  assert.equal(figuresAgree("Who wins the match?", "Who wins the match"), true);
  assert.equal(figuresAgree("Bitcoin above $110,000 on November 2?", "Bitcoin above $110,500 on November 2?"), false);
  assert.equal(figuresAgree("Bitcoin above $110,000 on November 2?", "Bitcoin above $110,000 on November 3?"), false);
  assert.equal(figuresAgree("Fed cuts in December 2025?", "Fed cuts in December 2026?"), false);
  /* One side naming a time, or a day, the other does not: not the same question. */
  assert.equal(figuresAgree("Will Bitcoin reach $110k by Dec 31?", "Bitcoin above $110,000 on December 31 at 5pm ET?"), false);
  assert.equal(figuresAgree("Bitcoin above $110,000 in December?", "Bitcoin above $110,000 on December 31?"), false);
  assert.equal(figuresAgree("CPI above 3.0% in October?", "CPI above 3.1% in October?"), false);
});

test("time zones are figures: 12:00 PM ET is not 12pm UTC; EST, EDT and «Eastern Time» are ET, GMT is UTC", () => {
  assert.deepEqual(figuresOf("Bitcoin above $100k at 12:00 PM ET?"), ["t12:00", "zET", "100000"]);
  assert.equal(figuresAgree("Bitcoin above $100k at 12:00 PM ET?", "Bitcoin above $100k at 12pm UTC?"), false);
  assert.equal(figuresAgree("Bitcoin above $100k at 12:00 PM EST?", "Bitcoin above $100k at 12pm Eastern Time?"), true);
  assert.equal(figuresAgree("BTC above $100k at 17:00 GMT?", "BTC above $100k at 5pm UTC?"), true);
  /* A zone one side names and the other does not: not the same hour, as far as anyone can tell. */
  assert.equal(figuresAgree("BTC above $100k at 5pm ET?", "BTC above $100k at 5pm?"), false);
});

test("by a deadline is not within a period: «cut by March» is not «cut in March»", () => {
  assert.deepEqual(questionKinds("Will the Fed cut in March?"), ["during"]);
  assert.deepEqual(questionKinds("Will the Fed cut by March?"), ["by"]);
  assert.deepEqual(questionKinds("Fed rate cut before Q2 2027?"), ["by"]);
  assert.equal(sameKind("Will the Fed cut in March?", "Will the Fed cut by March?"), false);
  assert.equal(sameKind("Will the Fed cut in March?", "Fed rate cut during March?"), true);
  assert.equal(sameKind("Bitcoin above $110,000 tomorrow?", "Bitcoin price above $110,000 tomorrow?"), true);
});

test("«by» is a deadline only before a date or a period: «cut by 25 bps» and «as reported by Binance» are not", () => {
  assert.deepEqual(questionKinds("Will the Fed cut by 25 bps in March?"), ["during"]);
  assert.deepEqual(questionKinds("Bitcoin above $100k as reported by Binance?"), ["above"]);
  assert.equal(sameKind("Will the Fed cut by 25 bps in March?", "Will the Fed cut 25 bps in March?"), true);
  assert.equal(sameKind("Bitcoin above $100k as reported by Binance?", "Bitcoin above $100k per Binance?"), true);
  /* Before a date or a period it still is one. */
  assert.deepEqual(questionKinds("BTC above 100k by Friday?"), ["above", "by"]);
  assert.deepEqual(questionKinds("BTC above 100k by the end of the year?"), ["above", "by"]);
  assert.deepEqual(questionKinds("BTC above $100k by 12/31?"), ["above", "by"]);
  assert.equal(sameKind("Will the Fed cut by March?", "Will the Fed cut in March?"), false);
});

test("the sites a source names: by host, «www.» aside, abbreviations with dots none", () => {
  assert.deepEqual(sitesOf("Official info from https://gol.gg/tournament/LCK or credible reporting"), ["gol.gg"]);
  assert.deepEqual(sitesOf("gol.gg official record or consensus of credible reporting"), ["gol.gg"]);
  assert.deepEqual(sitesOf("Per https://www.ESPN.com/nba/scores and NBA.com"), ["espn.com", "nba.com"]);
  assert.deepEqual(sitesOf("e.g. U.S. data at 5 a.m."), []);
  /* A word with a dot is a site only with «http(s)://», «www.» or a known last part. */
  assert.deepEqual(sitesOf("Dr.Smith and node.js docs"), []);
  assert.deepEqual(sitesOf("https://example.xyz and www.other.dev"), ["example.xyz", "other.dev"]);
  assert.equal(sameSites("Official info from https://gol.gg… or credible reporting", "gol.gg official record or consensus of credible reporting"), true);
  assert.equal(sameSites("gol.gg official record", "lolesports.com official record"), false);
  assert.equal(sameSites("stats.nba.com box score", "nba.com result"), false, "a sub-host is its own site");
  assert.equal(sameSites("espn.com and nba.com", "espn.com"), false, "the same sites, all of them");
  assert.equal(sameSites("the official league result", "the official league result"), false, "no site named: nothing to match on");
  assert.equal(sameSites("Dr.Smith decides", "Dr.Smith decides"), false, "no site at all");
  assert.equal([...LEVEL_KINDS].sort().join(), "above,below,range,touch");
});

test("a source is one only if, its sites and empty words aside, nothing else is said — or the same", () => {
  assert.equal(sourceRest("Official info from https://gol.gg/tournament/LCK or credible reporting"), "");
  assert.equal(sourceRest("gol.gg official record or consensus of credible reporting"), "");
  assert.equal(sameSites("Official info from https://gol.gg… or credible reporting", "gol.gg official record or consensus of credible reporting"), true);
  /* A condition one venue adds: a postponed series resolving 50-50. */
  assert.equal(sameSites("Per gol.gg; if the series is postponed past 7 days, resolves 50-50", "gol.gg official record"), false);
  /* Which result: a map's, against the series'. */
  assert.equal(sameSites("gol.gg result of map 1", "gol.gg series result"), false);
  /* The same condition said by both: the same source. */
  assert.equal(sameSites("Per gol.gg; postponed past 7 days resolves 50-50", "gol.gg record; postponed past 7 days resolves 50-50"), true);
});

test("how a question is decided: reaching a level is not closing above it, above is not below", () => {
  assert.deepEqual(questionKinds("Will Bitcoin reach $110k by Dec 31?"), ["by", "touch"]);
  assert.deepEqual(questionKinds("Bitcoin above $110,000 on December 31 at 5pm ET?"), ["above"]);
  assert.deepEqual(questionKinds("Will ETH dip to $3,000 in November?"), ["during", "touch"]);
  assert.deepEqual(questionKinds("Bitcoin between $100k and $110k on Friday?"), ["range"]);
  assert.equal(sameKind("Will Bitcoin reach $110k by Dec 31?", "Will BTC hit $110,000 by December 31?"), true);
  assert.equal(sameKind("Will Bitcoin reach $110k by Dec 31?", "Bitcoin above $110k on Dec 31?"), false);
  assert.equal(sameKind("Bitcoin above $110k on Dec 31?", "Bitcoin below $110k on Dec 31?"), false);
  assert.equal(sameKind("Fed decision in December", "Will the Fed hold rates in December?"), true);
});

/* ------------------------------------------------------------- chance -- */

test("chance: the middle within 10 points; wider, one-sided or nothing is thin", () => {
  close(chanceOf({ bid: 0.6, ask: 0.64 }), 0.62);
  close(chanceOf({ bid: 0.45, ask: 0.55 }), 0.5);
  assert.equal(chanceOf({ bid: 0.4, ask: 0.56 }), null);
  assert.equal(chanceOf({ bid: 0.4, ask: null }), null);
  assert.equal(chanceOf({ bid: null, ask: null }), null);
  assert.equal(chanceOf({ bid: 0.7, ask: 0.6 }), null);
  assert.equal(chanceOf({ bid: -0.1, ask: 0.05 }), null);
});

test("depth: dollars within 2 points of the best, Yes from the asks, No from the bids at one less", () => {
  const book = {
    asks: [
      { price: 0.5, size: 100 },
      { price: 0.51, size: 200 },
      { price: 0.53, size: 1000 },
    ],
    bids: [
      { price: 0.48, size: 50 },
      { price: 0.46, size: 100 },
      { price: 0.4, size: 900 },
    ],
  };
  close(depthOf(book, "yes"), 100 * 0.5 + 200 * 0.51);
  close(depthOf(book, "no"), 50 * 0.52 + 100 * 0.54);
  assert.equal(depthOf(null, "yes"), null);
  assert.equal(depthOf({ asks: [], bids: [] }, "no"), 0);
});

/* -------------------------------------------------------------- gaps -- */

const HL_FEES = { buy: 0.0002, settle: 0.0007 };

test("the gap: the higher chance less the lower, the books' own room, and what fees leave", () => {
  const a = { venue: "hyperliquid", top: { bid: 0.6, ask: 0.62 }, book: null, fees: HL_FEES };
  const b = { venue: "hyperliquid-b", top: { bid: 0.68, ask: 0.7 }, book: null, fees: HL_FEES };
  const d = divergence(a, b);
  assert.equal(d.kind, "gap");
  assert.equal(d.low, 0);
  assert.equal(d.high, 1);
  close(d.gap, 0.08);
  close(d.across, 0.68 - 0.62);
  close(d.net, 1 - 0.0007 - 0.62 * 1.0002 - 0.32 * 1.0002);
  assert.ok(d.net < d.across);
  assert.equal(d.inLine, false);
  /* The same pair the other way round names the same sides. */
  const r = divergence(b, a);
  assert.equal(r.low, 1);
  close(r.gap, 0.08);
  close(r.net, d.net);
});

test("no net figure without both sides' fees: a fee not stated is never zero", () => {
  const a = { venue: "polymarket", top: { bid: 0.3, ask: 0.31 }, book: null, fees: null };
  const b = { venue: "kalshi", top: { bid: 0.36, ask: 0.38 }, book: null, fees: { buy: 0.005, settle: 0 } };
  const d = divergence(a, b);
  assert.equal(d.kind, "gap");
  assert.equal(d.net, null);
  close(d.across, 0.05);
});

test("fees can eat the room the books leave: the figure is then below zero, not hidden", () => {
  const a = { venue: "x", top: { bid: 0.5, ask: 0.51 }, book: null, fees: { buy: 0.02, settle: 0.02 } };
  const b = { venue: "y", top: { bid: 0.52, ask: 0.53 }, book: null, fees: { buy: 0.02, settle: 0.01 } };
  const d = divergence(a, b);
  assert.ok(d.across > 0);
  assert.ok(d.net < 0);
});

test("a thin market on either side: no gap is counted, and which side is said", () => {
  const ok = { venue: "a", top: { bid: 0.4, ask: 0.42 }, book: null, fees: HL_FEES };
  const thin = { venue: "b", top: { bid: 0.2, ask: 0.6 }, book: null, fees: HL_FEES };
  assert.deepEqual(divergence(ok, thin), { kind: "thin", thin: [1], stale: [] });
  assert.deepEqual(divergence(thin, { ...thin, top: { bid: null, ask: null } }), { kind: "thin", thin: [0, 1], stale: [] });
});

test("the limit of a top's age outlasts the radar's own delays: two and a half minutes", () => {
  /* RXN's cache 10 s, the edge's 10 s, a hidden page's read every 60 s: 80 s at most between a read and the next. */
  assert.equal(STALE_MS, 150_000);
  assert.ok(STALE_MS > 10_000 + 10_000 + 60_000);
});

test("a top a venue stated longer ago than the limit is not read: thin, said as stale", () => {
  const now = 1_000_000;
  const fresh = { venue: "a", top: { bid: 0.4, ask: 0.42 }, book: null, fees: null, at: now - 20_000 };
  const old = { venue: "b", top: { bid: 0.5, ask: 0.52 }, book: null, fees: null, at: now - STALE_MS - 1 };
  assert.deepEqual(divergence(fresh, old, now), { kind: "thin", thin: [1], stale: [1] });
  assert.equal(divergence(fresh, { ...old, at: now - STALE_MS }, now).kind, "gap");
  /* No time given, or a socket's top with no time of its own: read as it stands. */
  assert.equal(divergence(fresh, old).kind, "gap");
  assert.equal(staleSide({ at: undefined }, now), false);
  assert.equal(staleSide({ at: null }, now), false);
});

test("under a point the venues agree", () => {
  const d = divergence({ venue: "a", top: { bid: 0.5, ask: 0.51 }, book: null, fees: null }, { venue: "b", top: { bid: 0.505, ask: 0.515 }, book: null, fees: null });
  assert.equal(d.inLine, true);
  assert.ok(d.gap < IN_LINE);
});

test("depth of each side rides with the gap: Yes where cheaper, No where dearer", () => {
  const cheap = { venue: "a", top: { bid: 0.4, ask: 0.41 }, book: { asks: [{ price: 0.41, size: 1000 }], bids: [{ price: 0.4, size: 10 }] }, fees: null };
  const dear = { venue: "b", top: { bid: 0.5, ask: 0.52 }, book: { asks: [{ price: 0.52, size: 10 }], bids: [{ price: 0.5, size: 200 }] }, fees: null };
  const d = divergence(dear, cheap);
  close(d.depth.yes, 410);
  close(d.depth.no, 100);
});

/* --------------------------------------------------------------- perp -- */

test("normal distribution: the known points", () => {
  close(normalCdf(0), 0.5, 1e-7);
  close(normalCdf(1.96), 0.975, 1e-4);
  close(normalCdf(-1.96), 0.025, 1e-4);
  assert.equal(normalCdf(Infinity), 1);
  assert.equal(normalCdf(-Infinity), 0);
});

test("volatility from closes: a steady walk has none; a known swing has its size", () => {
  const flat = Array.from({ length: 30 }, () => 100);
  close(realizedVol(flat, 3_600_000), 0);
  /* Alternating ±1 % log returns every hour: the deviation of the returns, times the root of the hours in a year. */
  const swing = [100];
  for (let i = 0; i < 24; i += 1) swing.push(swing.at(-1) * Math.exp(i % 2 === 0 ? 0.01 : -0.01));
  const r = Array.from({ length: 24 }, (_, i) => (i % 2 === 0 ? 0.01 : -0.01));
  const sd = Math.sqrt(r.reduce((s, x) => s + x * x, 0) / 23);
  close(realizedVol(swing, 3_600_000), sd * Math.sqrt(365 * 24), 1e-9);
  assert.equal(realizedVol([100, 101, 102], 3_600_000), null);
  assert.equal(realizedVol([...flat.slice(0, 20), 0], 3_600_000), null);
});

test("the perp's chance: at the money near a half, far above near nothing, far below near certain", () => {
  const day = 86_400_000;
  const atm = perpChance({ price: 100_000, level: 100_000, msLeft: day, vol: 0.5 });
  assert.ok(atm < 0.5 && atm > 0.49, String(atm));
  assert.ok(perpChance({ price: 100_000, level: 120_000, msLeft: day, vol: 0.5 }) < 0.001);
  assert.ok(perpChance({ price: 100_000, level: 80_000, msLeft: day, vol: 0.5 }) > 0.999);
  /* More time, more room: a level above the price grows likelier. */
  assert.ok(perpChance({ price: 100_000, level: 105_000, msLeft: 7 * day, vol: 0.5 }) > perpChance({ price: 100_000, level: 105_000, msLeft: day, vol: 0.5 }));
  /* d₂ by hand: ln(100/105) − σ²τ/2 over σ√τ. */
  const tau = 7 / 365;
  const d2 = (Math.log(100 / 105) - (0.25 * tau) / 2) / (0.5 * Math.sqrt(tau));
  close(perpChance({ price: 100, level: 105, msLeft: 7 * day, vol: 0.5 }), normalCdf(d2), 1e-12);
});

test("no model in the last minute, nor without a price, a level or a volatility", () => {
  assert.equal(perpChance({ price: 100, level: 100, msLeft: 30_000, vol: 0.5 }), null);
  assert.equal(perpChance({ price: 0, level: 100, msLeft: 86_400_000, vol: 0.5 }), null);
  assert.equal(perpChance({ price: 100, level: 100, msLeft: 86_400_000, vol: 0 }), null);
  assert.equal(perpChance({ price: 100, level: Number.NaN, msLeft: 86_400_000, vol: 0.5 }), null);
});

test("event against perp: a thin event book gives no gap", () => {
  const g = perpGap({ bid: 0.6, ask: 0.62 }, 0.55);
  close(g.gap, 0.06);
  close(g.chance, 0.61);
  assert.equal(perpGap({ bid: 0.3, ask: 0.6 }, 0.55), null);
  assert.equal(perpGap({ bid: 0.6, ask: 0.62 }, null), null);
});

/* -------------------------------------------------------------- order -- */

test("the widest gap first, rows with no figure last", () => {
  const rows = byGap([{ key: "a", gap: 0.02 }, { key: "b", gap: null }, { key: "c", gap: 0.09 }, { key: "d", gap: 0 }]);
  assert.deepEqual(rows.map((r) => r.key), ["c", "a", "d", "b"]);
});

/* -------------------------------------------------------------- watch -- */

test("a watch's line: points as typed, 1 to 50", () => {
  close(watchLine(5), 0.05);
  close(watchLine(2.5), 0.025);
  close(watchLine(1), 0.01);
  close(watchLine(50), 0.5);
  assert.equal(watchLine(0.5), null);
  assert.equal(watchLine(51), null);
  assert.equal(watchLine(Number.NaN), null);
});

test("alerts only for events on an asset's price: sports and politics never", () => {
  assert.equal(alertable("crypto"), true);
  assert.equal(alertable("markets"), true);
  for (const cls of ["sports", "politics", "culture", "economics", "other"]) assert.equal(alertable(cls), false, cls);
  assert.equal(ALERT_CLASSES.size, 2);
});

test("a watch leaves out what ends within 15 minutes, or whose end is not known", () => {
  const now = 10_000_000;
  assert.equal(watchable({ cls: "crypto", closesAt: now + WATCH_MIN_LEFT_MS }, now), true);
  assert.equal(watchable({ cls: "crypto", closesAt: now + WATCH_MIN_LEFT_MS - 1 }, now), false);
  assert.equal(watchable({ cls: "crypto", closesAt: null }, now), false);
  assert.equal(watchable({ cls: "sports", closesAt: now + 86_400_000 }, now), false);
});

test("a gap is said once a crossing, again only after it fell back under four fifths of the line", () => {
  const line = 0.05;
  let said = {};
  const step = (gap, now) => {
    const r = watchSteps([{ key: "k", gap }], said, line, now);
    said = r.said;
    return r.tell;
  };
  assert.deepEqual(step(0.03, 1), []);
  assert.deepEqual(step(0.06, 2), ["k"]);
  assert.deepEqual(step(0.07, 3), []);
  /* Under the line, over four fifths: still said. */
  assert.deepEqual(step(0.045, 4), []);
  assert.deepEqual(step(0.055, 5), []);
  /* Under four fifths: armed again. */
  assert.deepEqual(step(0.03, 6), []);
  assert.deepEqual(step(0.05, 7), ["k"]);
  assert.equal(said.k, 7);
});

test("a row not read now keeps what was said; one gone is forgotten after its time", () => {
  const line = 0.05;
  let r = watchSteps([{ key: "k", gap: 0.08 }], {}, line, 1_000);
  assert.deepEqual(r.tell, ["k"]);
  r = watchSteps([{ key: "k", gap: null }], r.said, line, 2_000);
  assert.deepEqual(r.said, { k: 1_000 });
  r = watchSteps([], r.said, line, 1_000 + SAID_KEEP_MS - 1);
  assert.deepEqual(r.said, { k: 1_000 });
  assert.deepEqual(watchSteps([{ key: "k", gap: 0.08 }], r.said, line, 1_100).tell, []);
  r = watchSteps([], r.said, line, 1_000 + SAID_KEEP_MS);
  assert.deepEqual(r.said, {});
});
