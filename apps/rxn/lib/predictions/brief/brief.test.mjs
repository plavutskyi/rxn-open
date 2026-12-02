import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { buildEnv } from "../../network.ts";
import { eventsOf, parseOutcomeCtxs, parseOutcomeMeta, templatesOf } from "../hip4.ts";
import { briefMarket, briefOf, candlesOf, reachAsk } from "./inputs.ts";
import { PREDICT_BRIEF_FLAG, predictBriefOn } from "./switch.ts";
import { countedPlayOf, rawWordsOf, termsOf } from "./terms.ts";

// An event's brief: its switch, what the bet is on from the market's own words, and every figure handed to the
// engine from what the page reads. That its shares, payout and fees are the ticket's own is held beside the ticket
// (`lib/trading/tools/outcome-brief.test.mjs`): the Predictions tab's code reaches no trading code.

const FIX = JSON.parse(readFileSync(new URL("../fixtures/outcomes.json", import.meta.url), "utf8"));
const meta = parseOutcomeMeta(FIX.outcomeMeta);
const events = eventsOf(meta, parseOutcomeCtxs([{ universe: [] }, FIX.ctxs]), {}, templatesOf(FIX.outcomeTemplates));
const byId = new Map(events.map((e) => [e.id, e]));
const terms = (id, side = 0, leg = 0) => {
  const event = byId.get(id);
  const market = event.markets[leg];
  return termsOf(event, market, side, rawWordsOf(meta, event, market));
};
const NOW = Date.UTC(2026, 10, 1, 12, 0);
const book = (bid, ask, size = 400) => ({ bids: [0, 1, 2, 3].map((i) => ({ price: bid - i * 0.01, size })), asks: [0, 1, 2, 3].map((i) => ({ price: ask + i * 0.01, size })) });

test("the switch: on only when its word says on; the build writes it out only beside the Predictions tab", () => {
  assert.equal(PREDICT_BRIEF_FLAG, "RXN_PREDICT_BRIEF");
  for (const word of ["1", "true", "YES", " on "]) assert.equal(predictBriefOn({ RXN_PREDICT_BRIEF: word }), true, word);
  for (const word of [undefined, "", "0", "off", "no", "maybe"]) assert.equal(predictBriefOn({ RXN_PREDICT_BRIEF: word }), false, String(word));
  assert.equal(buildEnv({}).NEXT_PUBLIC_RXN_PREDICT_BRIEF, "off");
  assert.equal(buildEnv({ RXN_PREDICT_BRIEF: "on" }).NEXT_PUBLIC_RXN_PREDICT_BRIEF, "off", "without the Predictions tab: off");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read" }).NEXT_PUBLIC_RXN_PREDICT_BRIEF, "off", "the tab alone does not open it");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", RXN_PREDICT_BRIEF: "on" }).NEXT_PUBLIC_RXN_PREDICT_BRIEF, "on");
  assert.equal(buildEnv({ RXN_PREDICTIONS: "read", NEXT_PUBLIC_RXN_PREDICT_BRIEF: "on" }).NEXT_PUBLIC_RXN_PREDICT_BRIEF, "off", "the environment's own NEXT_PUBLIC_ says nothing");
});

test("a match: each side its team winning, the counted play, an outside source — ESPN", () => {
  const t = terms("o4667", 1);
  assert.deepEqual(t.meaning, { kind: "names", first: "Philadelphia Eagles", second: "Chicago Bears" });
  assert.equal(t.side, 1);
  assert.deepEqual(t.counts, { kind: "play", key: "overtime", text: "regulation time and any overtime" });
  assert.equal(t.source, "ESPN");
  assert.equal(t.external, "ESPN");
  assert.equal(t.price, null);
  assert.equal(t.competition, "NFL");
  assert.equal(t.endsAt, byId.get("o4667").closesAt);
});

test("a tournament's winner: Yes — this team, No — any other; the league settles it", () => {
  const event = byId.get("q198");
  const t = terms("q198", 0, 1);
  assert.deepEqual(t.meaning, { kind: "leg", leg: event.markets[1].label, others: event.markets.length - 1 });
  assert.equal(t.external, "English Premier League");
  assert.equal(t.counts, null);
  assert.equal(t.price, null);
});

test("a price above a level at a time: the coin, the level, the average that counts — a price on Hyperliquid, no outside source", () => {
  const t = terms("o1210");
  assert.deepEqual(t.meaning, { kind: "above", coin: "SOL", level: 200 });
  assert.deepEqual(t.counts, { kind: "average", seconds: 60, of: "SOL-USDC perp mark" });
  assert.equal(t.external, null);
  assert.deepEqual(t.price, { coin: "SOL", level: 200, kind: "above" });
  const btc = terms("o6297");
  assert.deepEqual(btc.meaning, { kind: "above", coin: "BTC", level: 110000 });
  assert.deepEqual(btc.counts, { kind: "settle", coin: "BTC" });
  assert.equal(btc.source, "Hyperliquid");
  assert.equal(btc.external, null);
});

test("a touch, a bucket and an IPO: what each is decided by", () => {
  const touch = terms("o1209");
  assert.deepEqual(touch.meaning, { kind: "touch", coin: "HYPE", level: 60 });
  assert.deepEqual(touch.counts, { kind: "touch", of: "HYPE-USDC perp mark" });
  const bucket = terms("q462", 0, 1);
  assert.equal(bucket.meaning.kind, "leg");
  assert.deepEqual(bucket.price, { coin: "BTC", level: null, kind: "bucket" });
  assert.equal(bucket.external, null);
  const ipo = terms("o7030");
  assert.deepEqual(ipo.meaning, { kind: "asked" });
  assert.equal(ipo.external, "", "decided off the venue, its source unnamed");
  assert.equal(ipo.deployer, "skew");
});

test("the counted play in the venue's words: main time alone, with overtime, or as written", () => {
  assert.equal(countedPlayOf("regulation time").key, "regulation");
  assert.equal(countedPlayOf("Regulation time only").key, "regulation");
  assert.equal(countedPlayOf("regulation time and any overtime").key, "overtime");
  assert.equal(countedPlayOf("regulation time including overtime").key, "overtime");
  assert.deepEqual(countedPlayOf("full match including extra time and penalties"), { kind: "play", key: null, text: "full match including extra time and penalties" });
});

test("the second side: its chance the rest of the first's, its path flipped", () => {
  const event = byId.get("o4667");
  const market = event.markets[0];
  const tops = { [market.yes.coin]: { bid: 0.57, ask: 0.59, at: NOW } };
  const history = [{ t: NOW - 2 * 86_400_000, p: 0.5 }, { t: NOW - 3_600_000, p: 0.56 }];
  const yes = briefOf(event, market, 0, terms("o4667", 0), { now: NOW, tops, lasts: {}, history, book: book(0.57, 0.59), candles: null, usd: null });
  const no = briefOf(event, market, 1, terms("o4667", 1), { now: NOW, tops, lasts: {}, history, book: book(0.41, 0.43), candles: null, usd: null });
  assert.ok(Math.abs(yes.price.now - 0.58) < 1e-9);
  assert.ok(Math.abs(no.price.now - 0.42) < 1e-9);
  assert.ok(Math.abs(yes.price.day + no.price.day) < 1e-9, "one's move is the other's, the other way");
  assert.ok(no.risks.some((r) => r.kind === "external" && r.source === "ESPN"));
});

test("a question of several outcomes: the likeliest leg by default, its place among the field", () => {
  const event = byId.get("q198");
  const state = { tops: Object.fromEntries(event.markets.map((m, i) => [m.yes.coin, { bid: [0.37, 0.26, 0.18, 0.08, 0.01][i] ?? 0.01, ask: [0.39, 0.28, 0.2, 0.1, 0.03][i] ?? 0.03, at: NOW }])), lasts: {} };
  const { market, index } = briefMarket(event, state, null);
  assert.equal(index, 0);
  const brief = briefOf(event, event.markets[1], 0, terms("q198", 0, 1), { now: NOW, ...state, history: [], book: book(0.26, 0.28), candles: null, usd: 50 });
  assert.equal(brief.field.rank, 2);
  assert.equal(brief.field.count, event.markets.length);
  assert.equal(briefMarket(event, state, 3).index, 3, "a leg named is kept");
  assert.equal(market, event.markets[0]);
});

test("a price market's reach: the candles asked by the time left, the coin's last close as its price now", () => {
  const t = terms("o1210");
  const closes = byId.get("o1210").closesAt;
  const ask = reachAsk(t, closes, closes - 5 * 3_600_000);
  assert.equal(ask.coin, "SOL");
  assert.equal(ask.interval, "5m");
  assert.equal(reachAsk(t, closes, closes - 2 * 60_000), null, "two minutes left: too short to count");
  assert.equal(reachAsk(terms("o4667"), closes, NOW), null, "a match has no coin");
  assert.equal(reachAsk(terms("q462", 0, 1), closes, NOW), null, "a bucket has no single level");
  const candles = candlesOf([{ t: 2, h: "11", l: "9", c: "10" }, { t: 1, h: "12", l: "8", c: "11", o: "x" }, { t: 3, h: "bad" }]);
  assert.deepEqual(candles, [{ t: 1, h: 12, l: 8, c: 11 }, { t: 2, h: 11, l: 9, c: 10 }]);
  const list = Array.from({ length: 400 }, (_, i) => ({ t: NOW - (400 - i) * 300_000, h: 201, l: 199, c: 200 }));
  const brief = briefOf(byId.get("o1210"), byId.get("o1210").markets[0], 0, t, { now: NOW, tops: {}, lasts: {}, history: [], book: book(0.3, 0.31), candles: { list, ms: 300_000 }, usd: null });
  assert.equal(brief.reach.need, 0, "SOL at $200, the level $200");
  assert.equal(brief.reach.yesShare, null, "400 five-minute candles are too few for windows of five days");
});
