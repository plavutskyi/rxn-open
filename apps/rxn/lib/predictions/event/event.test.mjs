import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { dollarLevels, hedgeSubjectOf } from "../perp.ts";
import { aggModeOf, hedgeBasis, heldOnAgg, heldOnHip, perpHeld } from "./hedge-basis.ts";
import { eventLineOf, macroItems, newsTopicOf } from "./news.ts";
import { PREDICT_EVENT_FLAG, predictEventOn } from "./switch.ts";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const subject = { underlying: null, company: null, sport: null, competition: null, teams: null, short: [null, null], template: null, source: null, target: null, price: null };
const side = (coin, label) => ({ label, coin, asset: -1 });
const market = (label, yes = "Yes", no = "No") => ({ outcome: 0, label, yes: side("#10", yes), no: side("#11", no), quote: "USDC", feeScale: null, mid: 0.5, mark: 0.5, prevDay: null, volume: null, fallback: false });
const hipBtc = { id: "o1", kind: "binary", title: "BTC above $100,000 at Nov 20, 08:00 UTC", subtitle: null, cls: "crypto", closesAt: 2_000_000_000_000, startsAt: null, resolution: null, markets: [market("BTC above $100,000")], volume: null, quote: "USDC", subject: { ...subject, underlying: "BTC", target: 100_000, price: "above" } };
const agg = (title, cls = "crypto", extra = {}) => ({ ...hipBtc, id: "agg:e", title, cls, subject, agg: { venues: ["polymarket"], image: null, rules: null, marketCount: 1, whole: true }, markets: [market(title)], ...extra });

test("the switch is the server's word — on only for 1, true, yes or on", () => {
  assert.equal(PREDICT_EVENT_FLAG, "RXN_PREDICT_EVENT");
  for (const word of ["1", "true", "YES", " on "]) assert.equal(predictEventOn({ RXN_PREDICT_EVENT: word }), true, word);
  for (const word of [undefined, "", "0", "off", "no", "maybe"]) assert.equal(predictEventOn({ RXN_PREDICT_EVENT: word }), false, String(word));
  const route = read("app/api/predictions/event/route.ts");
  assert.match(route, /predictEventOn\(process\.env\)/);
  assert.match(route, /'Cache-Control': 'no-store'/);
});

test("an event's topic — the perp it follows, a coin its words name on crypto and markets, else a US release outside sports", () => {
  assert.deepEqual(newsTopicOf(hipBtc), { kind: "coin", coin: "BTC" });
  assert.deepEqual(newsTopicOf(agg("Bitcoin above $110,000 tomorrow?")), { kind: "coin", coin: "BTC" });
  assert.equal(newsTopicOf(agg("Bitcoin or Ethereum first to a new high?")), null, "two coins: neither");
  assert.deepEqual(newsTopicOf(agg("Fed decision in December?", "economics")), { kind: "macro", key: "fomc" });
  assert.deepEqual(newsTopicOf(agg("Will the Fed cut rates?", "politics")), { kind: "macro", key: "fomc" });
  assert.deepEqual(newsTopicOf(agg("US inflation above 3% in November?", "economics")), { kind: "macro", key: "cpi" });
  assert.deepEqual(newsTopicOf(agg("Nonfarm payrolls above 150k?", "economics")), { kind: "macro", key: "jobs" });
  assert.equal(newsTopicOf(agg("Sol Campbell joins the Fed Cup panel", "sports")), null, "sports: no coin, no release");
  assert.equal(newsTopicOf(agg("Who wins the election?", "politics")), null);
});

test("the line — due within a day first, else what happened within a day, else what is coming; nothing new, no line", () => {
  const now = 1_000_000_000;
  const item = (id, at) => ({ id, kind: "news", coin: "BTC", at, timed: "event", ahead: at > now, title: id, say: { key: "news", title: id }, source: { name: "RXN", url: null } });
  const H = 3_600_000;
  assert.equal(eventLineOf([], now), null);
  assert.equal(eventLineOf([item("old", now - 30 * H)], now), null, "a day and more ago is not new");
  assert.equal(eventLineOf([item("past", now - 2 * H), item("soon", now + 5 * H), item("later", now + 40 * H)], now).id, "soon");
  assert.equal(eventLineOf([item("past", now - 2 * H), item("past2", now - H), item("later", now + 40 * H)], now).id, "past2");
  assert.equal(eventLineOf([item("later", now + 40 * H), item("later2", now + 30 * H)], now).id, "later2");
  /* The calendar's own dates: the Fed's decision of 9 December 2026, from the day before it. */
  const dec8 = Date.parse("2026-12-08T12:00:00Z");
  const fomc = macroItems("fomc", dec8);
  assert.equal(fomc.length, 1);
  assert.equal(fomc[0].say.key, "fomc");
  assert.ok(fomc[0].at > dec8);
  assert.equal(eventLineOf(fomc, dec8), fomc[0]);
  assert.equal(macroItems("fomc", Date.parse("2026-11-20T12:00:00Z")).length, 0, "three weeks out: not yet news");
});

test("the perp a bet can be hedged with — Hyperliquid's own above-a-level, AGG's above or below one dollar level", () => {
  assert.deepEqual(hedgeSubjectOf(hipBtc, hipBtc.markets[0]), { coin: "BTC", level: 100_000, kind: "above", closesAt: hipBtc.closesAt });
  assert.equal(hedgeSubjectOf({ ...hipBtc, subject: { ...hipBtc.subject, price: "touch" } }, hipBtc.markets[0]), null, "touching a level is not the model's");
  assert.equal(hedgeSubjectOf({ ...hipBtc, closesAt: null }, hipBtc.markets[0]), null);
  const above = agg("Bitcoin above $110,000 tomorrow?");
  assert.deepEqual(hedgeSubjectOf(above, above.markets[0]), { coin: "BTC", level: 110_000, kind: "above", closesAt: above.closesAt });
  const below = agg("Will Ethereum close below $3.5k on Friday?");
  assert.deepEqual(hedgeSubjectOf(below, below.markets[0]), { coin: "ETH", level: 3_500, kind: "below", closesAt: below.closesAt });
  const reach = agg("Will Bitcoin reach $110,000 by December 31?");
  assert.equal(hedgeSubjectOf(reach, reach.markets[0]), null, "reach by a date: touch");
  const range = agg("Bitcoin above $100,000 or $110,000?");
  assert.equal(hedgeSubjectOf(range, range.markets[0]), null, "two levels: neither");
  const named = agg("Bitcoin above $110,000 tomorrow?", "crypto", { markets: [market("BTC", "Up", "Down")] });
  assert.equal(hedgeSubjectOf(named, named.markets[0]), null, "sides named other than Yes and No");
  const sport = agg("Bitcoin above $110,000 tomorrow?", "sports");
  assert.equal(hedgeSubjectOf(sport, sport.markets[0]), null);
  const multi = agg("Bitcoin above ___ on November 30?", "crypto", { kind: "multi", markets: [market("$90,000"), market("$95,000")] });
  assert.deepEqual(hedgeSubjectOf(multi, multi.markets[1]).level, 95_000, "a question of several levels: the outcome's own");
  assert.deepEqual(dollarLevels("$3.5K, $110,000 and $110,000 again, 2026"), [3_500, 110_000]);
});

test("a price question is the coin's own price against one level — not an amount of it, its flows or its market's size", () => {
  const ok = (title, extra) => {
    const e = agg(title, "crypto", extra);
    return hedgeSubjectOf(e, e.markets[0]);
  };
  for (const [title, coin, level, kind] of [
    ["Bitcoin above $110,000 tomorrow?", "BTC", 110_000, "above"],
    ["Will Ethereum close below $3.5k on Friday?", "ETH", 3_500, "below"],
    ["Will the price of Bitcoin be above $100k on November 21?", "BTC", 100_000, "above"],
    ["BTC price over $95,000 at 5pm ET?", "BTC", 95_000, "above"],
    ["Solana's price under $150 on Dec 1?", "SOL", 150, "below"],
  ])
    assert.deepEqual(ok(title), { coin, level, kind, closesAt: hipBtc.closesAt }, title);
  for (const title of [
    "Will Strategy buy more than $100,000 of Bitcoin on Friday?",
    "More than $100,000 of Bitcoin bought on Friday?",
    "Bitcoin ETF inflows above $500M on Friday?",
    "Bitcoin market cap above $2T on Friday?",
    "Will Saylor hold above $1B of Bitcoin on Friday?",
    "Ethereum treasury companies above $10B on Friday?",
    "Will Ethereum trading volume be above $20B on Friday?",
    "Bitcoin dominance above $60 on Friday?",
    "Will Tesla's Bitcoin holdings be above $1,000,000,000 on Friday?",
    "Will Bitcoin funding be above $100 on Friday?",
    "Above $110,000: Bitcoin on Friday?",
  ])
    assert.equal(ok(title), null, title);
  const multi = agg("Bitcoin above ___ on November 30?", "crypto", { kind: "multi", markets: [market("$90,000"), market("$95,000")] });
  assert.equal(hedgeSubjectOf(multi, multi.markets[0]).level, 90_000);
  const flows = agg("Bitcoin ETF flows above ___ on Friday?", "crypto", { kind: "multi", markets: [market("$500M")] });
  assert.equal(hedgeSubjectOf(flows, flows.markets[0]), null, "a blank of flows: not a price");
  const lone = agg("Bitcoin above ___ on Friday?");
  assert.equal(hedgeSubjectOf(lone, lone.markets[0]), null, "a blank and no outcome to fill it");
});

test("the hedge stands only against a real bet — shares held, or a buy open; never in Demo, never on AGG unless it is live", () => {
  assert.equal(aggModeOf({ appMode: "live" }), "live");
  assert.equal(aggModeOf({ appMode: "paper" }), "paper");
  for (const odd of [{}, null, undefined, { appMode: "LIVE" }, { appMode: 1 }, "live"]) assert.equal(aggModeOf(odd), "unknown", JSON.stringify(odd));
  const base = { agg: false, aggMode: "unknown", aggTrading: false, practice: false, perpsTrade: true, hipBuys: false, held: [], side: 0, perp: "none" };
  assert.equal(hedgeBasis(base), null, "no shares, no buy: no card — «Trading opens soon» beside it never again");
  assert.deepEqual(hedgeBasis({ ...base, hipBuys: true, side: 1 }), { kind: "ticket", side: 1 });
  assert.deepEqual(hedgeBasis({ ...base, held: [{ side: 1, shares: 40 }, { side: 0, shares: 120 }] }), { kind: "held", side: 0, shares: 120 }, "the larger side held");
  assert.deepEqual(hedgeBasis({ ...base, hipBuys: true, side: 1, held: [{ side: 0, shares: 5 }] }), { kind: "held", side: 0, shares: 5 }, "shares first, whatever the ticket's side");
  assert.equal(hedgeBasis({ ...base, hipBuys: true, held: [{ side: 0, shares: 5 }], practice: true }), null, "Demo: the perp would be real");
  assert.equal(hedgeBasis({ ...base, hipBuys: true, held: [{ side: 0, shares: 5 }], perpsTrade: false }), null, "a build that does not trade perps");
  assert.equal(hedgeBasis({ ...base, held: [{ side: 0, shares: 0 }, { side: 1, shares: Number.NaN }] }), null);
  const aggBase = { ...base, agg: true, aggTrading: true, hipBuys: true };
  for (const aggMode of ["paper", "unknown"]) {
    assert.equal(hedgeBasis({ ...aggBase, aggMode }), null, `AGG ${aggMode}: Paper trading moves no real money`);
    assert.equal(hedgeBasis({ ...aggBase, aggMode, held: [{ side: 0, shares: 50 }] }), null, `AGG ${aggMode}, shares held: still none`);
  }
  assert.deepEqual(hedgeBasis({ ...aggBase, aggMode: "live" }), { kind: "ticket", side: 0 });
  assert.equal(hedgeBasis({ ...aggBase, aggMode: "live", aggTrading: false }), null, "AGG live but its buying closed here");
  assert.deepEqual(hedgeBasis({ ...aggBase, aggMode: "live", aggTrading: false, held: [{ side: 1, shares: 9 }] }), { kind: "held", side: 1, shares: 9 });

  const m = market("BTC above $100,000");
  assert.deepEqual(heldOnHip([{ coin: "#10", shares: 3 }, { coin: "#11", shares: 2 }, { coin: "#20", shares: 9 }], m), [{ side: 0, shares: 3 }, { side: 1, shares: 2 }]);
  assert.deepEqual(heldOnHip(null, m), []);
  const ev = { kind: "binary", title: "Bitcoin above $110,000 tomorrow?" };
  const rows = [{ question: "Bitcoin above $110,000  tomorrow?", outcome: "yes", shares: 7 }, { question: "Bitcoin above $120,000 tomorrow?", outcome: "Yes", shares: 4 }, { question: "Bitcoin above $110,000 tomorrow?", outcome: "No", shares: 1 }];
  assert.deepEqual(heldOnAgg(rows, ev, m), [{ side: 0, shares: 7 }, { side: 1, shares: 1 }]);
  assert.deepEqual(heldOnAgg(rows, { ...ev, kind: "multi" }, m), [], "a question of several outcomes: not matched on a guess");
});

/** Hyperliquid's `clearinghouseState` as it answers, with the positions given. */
const account = (...positions) => ({
  marginSummary: { accountValue: "1500.0", totalNtlPos: "0", totalRawUsd: "1500.0", totalMarginUsed: "0" },
  crossMarginSummary: { accountValue: "1500.0", totalNtlPos: "0", totalRawUsd: "1500.0", totalMarginUsed: "0" },
  crossMaintenanceMarginUsed: "0",
  withdrawable: "1000.0",
  assetPositions: positions.map(([coin, szi, type, value]) => ({ type: "oneWay", position: { coin, szi, leverage: { type, value }, entryPx: "100000.0", positionValue: "20000.0", unrealizedPnl: "0", returnOnEquity: "0", liquidationPx: "95000.0", marginUsed: "1000.0", maxLeverage: 40, cumFunding: { allTime: "0", sinceOpen: "0", sinceChange: "0" } } })),
  time: 1_763_600_000_000,
});

test("a cross BTC long at 20× already held: no hedge card — an order there would cut that long in cross, and «the most the perp can lose» would not hold", () => {
  const base = { agg: false, aggMode: "unknown", aggTrading: false, practice: false, perpsTrade: true, hipBuys: true, held: [{ side: 0, shares: 204.08 }], side: 0 };
  const crossLong = account(["BTC", "0.2", "cross", 20]);
  assert.equal(perpHeld(crossLong, "BTC"), "held");
  assert.equal(hedgeBasis({ ...base, perp: perpHeld(crossLong, "BTC") }), null, "shares held, buying open — still no card");
  assert.equal(perpHeld(account(["BTC", "-0.01", "isolated", 3]), "BTC"), "held", "an isolated short held: the hedge would join it at its leverage");
  assert.equal(perpHeld(account(["ETH", "1.5", "cross", 10]), "BTC"), "none", "another perp held: the hedge stands on its own");
  assert.equal(perpHeld(account(["xyz:CL", "3", "isolated", 5]), "xyz:CL"), "held", "a HIP-3 perp by its own name");
  assert.equal(perpHeld(account(), "BTC"), "none");
  for (const odd of [null, undefined, {}, { error: "rate limited" }, "x"]) assert.equal(perpHeld(odd, "BTC"), "unknown", JSON.stringify(odd));
  assert.equal(hedgeBasis({ ...base, perp: "unknown" }), null, "not read — no address, a failed read: no promise");
  assert.deepEqual(hedgeBasis({ ...base, perp: perpHeld(account(["ETH", "1.5", "cross", 10]), "BTC") }), { kind: "held", side: 0, shares: 204.08 }, "nothing held on BTC: the card stands");
  const hedge = read("components/predictions/event/Hedge.tsx");
  assert.match(hedge, /const perp = usePerpHeld\(address, subject\.coin\);/, "the card reads the person's position in the perp");
  assert.match(hedge, /setInterval\(read, PERP_HELD_EVERY_MS\)/, "and again while it is on screen");
});
