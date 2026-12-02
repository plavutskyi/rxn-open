import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { className, eventsOf, figure, fill, marketByCoin, outcomeAsset, outcomeCoin, parseOutcomeCtxs, parseOutcomeMeta, sideOfCoin, specOf, templatesOf, timeOf, toEventV2, utcWords } from "./hip4.ts";

// Reading Hyperliquid's outcome markets (HIP-4): the list, its words and templates, each side's coin and id,
// spot's contexts of the `#` sides, the events by class — and the same event in model v2.

const FIX = JSON.parse(readFileSync(new URL("./fixtures/outcomes.json", import.meta.url), "utf8"));
const meta = parseOutcomeMeta(FIX.outcomeMeta);
const templates = templatesOf(FIX.outcomeTemplates);
const ctxs = parseOutcomeCtxs([{ universe: [] }, FIX.ctxs]);
const events = eventsOf(meta, ctxs, {}, templates);
const byId = new Map(events.map((e) => [e.id, e]));

test("a side's coin is # and 10 · outcome + side; its order id is 100000000 plus the same — read back both ways", () => {
  assert.equal(outcomeCoin(1473, 0), "#14730");
  assert.equal(outcomeCoin(1473, 1), "#14731");
  assert.equal(outcomeAsset(1473, 0), 100_014_730, "the id the recorded order signs (a: 100014730)");
  assert.deepEqual(sideOfCoin("#14731"), { outcome: 1473, side: 1 });
  assert.deepEqual(sideOfCoin("+96380"), { outcome: 9638, side: 0 }, "a balance names its side with +");
  for (const coin of ["BTC", "@142", "#14732", "#", "xyz:TSLA"]) assert.equal(sideOfCoin(coin), null, coin);
});

test("the list as the venue writes it: two-sided outcomes and questions; anything else is not the list", () => {
  assert.equal(meta.outcomes.length, 17);
  assert.equal(meta.questions.length, 2);
  const nfl = meta.outcomes.find((o) => o.outcome === 4667);
  assert.deepEqual(nfl.sides, [{ name: "template:{shortNameA}", token: null }, { name: "template:{shortNameB}", token: null }]);
  assert.equal(nfl.venue, "txyz");
  assert.equal(meta.outcomes.find((o) => o.outcome === 1210).feeScale, 1);
  assert.equal(parseOutcomeMeta(null), null);
  assert.equal(parseOutcomeMeta({ questions: [] }), null);
  const odd = parseOutcomeMeta({ outcomes: [{ outcome: 1, name: "x", sideSpecs: [{ name: "A" }, { name: "B" }, { name: "C" }] }, { outcome: 2, name: "y", sideSpecs: [{ name: "Yes" }, { name: "No" }] }], questions: [] });
  assert.deepEqual(odd.outcomes.map((o) => o.outcome), [2], "an outcome is two sides");
});

test("the words of a description: key:value pairs, a template's metadata the same way, prose gives nothing", () => {
  assert.deepEqual(specOf("class:priceBinary|underlying:BTC|expiry:20261102-0600|targetPrice:110000|period:1d"), { class: "priceBinary", underlying: "BTC", expiry: "20261102-0600", targetPrice: "110000", period: "1d" });
  assert.deepEqual(specOf("perp:xyz:SP500|threshold:6900"), { perp: "xyz:SP500", threshold: "6900" }, "a value keeps its own colons");
  assert.deepEqual(specOf("Exactly one outcome resolves to Yes. metadata=category:sports|subCategory:football"), { category: "sports", subCategory: "football" });
  assert.deepEqual(specOf("This outcome resolves to Yes if Argentina is officially declared champion."), {});
  assert.equal(timeOf("20261102-0600"), Date.UTC(2026, 10, 2, 6, 0));
  assert.equal(timeOf("2026-11-02"), null);
  assert.equal(utcWords(Date.UTC(2026, 10, 2, 6, 0)), "Nov 2, 06:00 UTC");
  assert.equal(fill("{perp} above {threshold} at {time}?", { perp: "SOL", threshold: "200", time: "20261107-0000" }, { threshold: "number", time: "dateTime" }), "SOL above 200 at Nov 7, 00:00 UTC?");
  assert.equal(fill("{company} IPO", {}), null, "a keyword the words lack: no half-filled line");
  assert.equal(fill("{perp} touches {target} by {time}", { perp: "xyz:CL", target: "105", time: "20261201-0000" }, { perp: "perp", target: "price", time: "dateTime" }), "Crude oil (WTI) touches $105 by Dec 1, 00:00 UTC", "a perp by its name, its price in dollars");
  assert.equal(fill("{perp} above {threshold}", { perp: "xyz:DRAM", threshold: "46.4" }, { perp: "perp", threshold: "price" }), "DRAM above $46.4", "a symbol with no sure name: as it is, the dex left out");
});

test("templates as the venue lists them: an array of {id, role, name, description, keywords}", () => {
  assert.equal(templates.size, 7);
  assert.deepEqual(templates.get("sportsContestWinner").sides, ["{shortNameA}", "{shortNameB}"]);
  assert.equal(templates.get("sportsTournamentParticipant").parent, "sportsTournamentWinner");
  assert.equal(templates.get("binaryPrice").kinds.time, "dateTime");
  assert.equal(templates.get("binaryPrice").kinds.threshold, "price", "a decimal of a template about a perp is a level of its price");
  assert.equal(templates.get("binaryPrice").kinds.perp, "perp");
  assert.equal(templatesOf({ not: "a list" }).size, 0);
});

test("every event: lone outcomes and questions with their legs in order, «Other» last — with class, time and how it is decided", () => {
  assert.equal(events.length, 2 + (17 - 4 - 5));
  const btc = byId.get("o6297");
  assert.equal(btc.kind, "binary");
  assert.equal(btc.title, "BTC above $110,000 at Nov 2, 06:00 UTC");
  assert.equal(btc.cls, "crypto");
  assert.equal(btc.closesAt, Date.UTC(2026, 10, 2, 6, 0));
  assert.deepEqual([btc.markets[0].yes, btc.markets[0].no], [{ label: "Yes", coin: "#62970", asset: 100_062_970 }, { label: "No", coin: "#62971", asset: 100_062_971 }]);

  const buckets = byId.get("q462");
  assert.equal(buckets.title, "BTC price at Nov 2, 06:00 UTC");
  assert.deepEqual(buckets.markets.map((m) => m.label), ["Below $107,500", "$107,500 – $111,000", "Above $111,000", "Other"]);
  assert.equal(buckets.markets.at(-1).fallback, true);

  const epl = byId.get("q198");
  assert.equal(epl.title, "2026/2027 English Premier League winner");
  assert.equal(epl.cls, "sports");
  assert.deepEqual(epl.markets.map((m) => m.label), ["Arsenal", "Manchester City", "Liverpool", "Chelsea", "Other"]);
  assert.equal(epl.closesAt, Date.UTC(2027, 5, 5, 12, 0));

  const nfl = byId.get("o4667");
  assert.equal(nfl.title, "Philadelphia Eagles vs Chicago Bears");
  assert.equal(nfl.subtitle, "NFL · Regular Season");
  assert.deepEqual([nfl.markets[0].yes.label, nfl.markets[0].no.label], ["Eagles", "Bears"], "the template's side names, filled");
  assert.equal(nfl.startsAt, Date.UTC(2026, 10, 3, 1, 15));
  assert.equal(nfl.resolution, "The winner as ESPN records it.");

  const sol = byId.get("o1210");
  assert.equal(sol.title, "SOL above $200 at Nov 7, 00:00 UTC");
  assert.equal(sol.resolution, "Yes if the 60-second average of SOL-USDC perp mark is above $200 at Nov 7, 00:00 UTC.");
  assert.equal(byId.get("o1215").cls, "markets", "a HIP-3 perp's price is a market beyond crypto");
  assert.equal(byId.get("o1215").title, "S&P 500 above $6,900 at Nov 6, 21:00 UTC", "a HIP-3 perp by its name");

  const touch = byId.get("o1209");
  assert.equal(touch.title, "HYPE touches $60 by Dec 1, 00:00 UTC", "any other template: its name filled, its time in words");
  assert.equal(touch.cls, "crypto");
  const ipo = byId.get("o7030");
  assert.equal(ipo.title, "SpaceX IPO confirmed by Dec 31, 23:59 UTC");
  assert.equal(ipo.cls, "economics");
  assert.equal(className(ipo.cls), "Economics");
  assert.equal(ipo.closesAt, Date.UTC(2026, 11, 31, 23, 59));
});

test("the live list's forms (mainnet, 1.11): a total and a spread say their line, a rate and an IPO their time, an empty question goes", () => {
  const outcome = (outcome, name, description, sides = ["template:Yes", "template:No"]) => ({ outcome, name, description, sideSpecs: sides.map((n) => ({ name: n })), quoteToken: "USDC" });
  const live = parseOutcomeMeta({
    outcomes: [
      outcome(1, "template:sportsTotal", "countedPlay:regulation time and any overtime|line:44.5|measure:points|officialSource:ESPN|participantA:New England Patriots|participantB:Miami Dolphins|resolutionDeadline:20261102-0325|scheduledStart:20261101-2125|sport:football", ["template:Over", "template:Under"]),
      outcome(2, "template:sportsSpread", "countedPlay:regulation time and any overtime|measure:points|officialSource:ESPN|participantA:Cleveland Browns|participantB:Pittsburgh Steelers|resolutionDeadline:20261102-0000|scheduledStart:20261101-1800|shortNameA:Browns|sport:football|spread:+3.5"),
      outcome(3, "template:sportsContestWinner", "competition:NFL|contestType:game|officialSource:ESPN|participantA:Indianapolis Colts|participantB:Jacksonville Jaguars|resolutionDeadline:20261102-0000|scheduledStart:20261101-1800|season:2026|shortNameA:Colts|shortNameB:Jaguars|sport:football|stage:Regular Season", ["template:{shortNameA}", "template:{shortNameB}"]),
      outcome(4, "template:companyIpoFirstDayMarketCap", "company:Anthropic|listingDeadline:20270501-0359|marketCapThresholdB:1500"),
      outcome(5, "template:policyRateNoChange", ""),
      outcome(6, "template fallback", "other"),
      outcome(7, "template fallback", "other"),
    ],
    questions: [
      { question: 1, name: "template:policyRateDecision", description: "decisionDeadline:20270127-1900|decisionLabel:December 2026|institution:Federal Open Market Committee|officialSource:Federal Open Market Committee|scheduledDecision:20261209-1900", fallbackOutcome: 6, namedOutcomes: [5], settledNamedOutcomes: [] },
      { question: 2, name: "template:sportsContestResult", description: "participantA:Cats|participantB:Humans|resolutionDeadline:20261102-0000|scheduledStart:20261101-1800", fallbackOutcome: 7, namedOutcomes: [], settledNamedOutcomes: [8, 9] },
    ],
  });
  const read = new Map(eventsOf(live, new Map(), {}, new Map()).map((e) => [e.id, e]));
  assert.equal(read.get("o1").title, "New England Patriots vs Miami Dolphins: total 44.5");
  assert.equal(read.get("o1").markets[0].yes.label, "Over");
  assert.equal(read.get("o1").resolution, "Points, regulation time and any overtime, as ESPN records it.");
  assert.equal(read.get("o2").title, "Cleveland Browns vs Pittsburgh Steelers: Browns +3.5");
  assert.equal(figure("220.5"), "220.5", "a line's fraction stays at any size: 220.5 is not 221");
  assert.equal(figure("83142.5"), "83,142.5");
  assert.equal(read.get("o3").title, "Indianapolis Colts vs Jacksonville Jaguars", "the winner's market keeps the match's own name");
  assert.equal(read.get("o3").markets[0].no.label, "Jaguars");
  assert.equal(read.get("o4").closesAt, Date.UTC(2027, 4, 1, 3, 59), "an IPO's last day");
  assert.equal(read.get("q1").closesAt, Date.UTC(2026, 11, 9, 19, 0), "a rate's scheduled decision, not its far deadline");
  assert.equal(read.has("q2"), false, "every named outcome settled, only «Other» left: over");
});

test("without the templates read, a leg still has its one word and a template its id in words — never `template:` on screen", () => {
  const bare = eventsOf(meta, ctxs, {}, new Map());
  const epl = bare.find((e) => e.id === "q198");
  assert.deepEqual(epl.markets.map((m) => m.label), ["Arsenal", "Manchester City", "Liverpool", "Chelsea", "Other"]);
  assert.equal(epl.title, "Sports tournament winner");
  for (const e of bare) for (const text of [e.title, ...e.markets.map((m) => m.label), ...e.markets.flatMap((m) => [m.yes.label, m.no.label])]) assert.doesNotMatch(text, /template:|\{|\}/, text);
});

test("the day from spot's contexts by `#` coin: volume of the first side only, a quiet market's empty mid stays empty", () => {
  assert.equal(ctxs.get("#62970").volume, 184230);
  assert.equal(byId.get("o6297").volume, 184230, "Yes and No share one merged book — the first side's volume, not both");
  assert.equal(byId.get("q198").volume, 61320 + 48770 + 22410 + 9870 + 310);
  const quiet = parseOutcomeCtxs([{}, [{ prevDayPx: "0.0", dayNtlVlm: "0.0", markPx: "0.5", midPx: null, circulatingSupply: "34789.0", coin: "#14720" }, { coin: "BTC", markPx: "1" }]]);
  assert.deepEqual([...quiet.keys()], ["#14720"], "only the # sides");
  assert.equal(quiet.get("#14720").mid, null);
  assert.equal(marketByCoin(events, "#14741").market.label, "Manchester City");
  assert.equal(marketByCoin(events, "#14741").side, 1);
});

test("model v2: adapter and chain hyperliquid, tier X, a binary market per outcome, prices left to the book", () => {
  const v2 = toEventV2(byId.get("q198"), Date.UTC(2026, 10, 1));
  assert.equal(v2.adapter, "hyperliquid");
  assert.deepEqual(v2.tiers, ["X"]);
  assert.equal(v2.category, "Sports");
  assert.equal(v2.status, "open");
  assert.equal(v2.markets.length, 5);
  assert.deepEqual(v2.markets.map((m) => [m.kind, m.settleChain, m.tier]), Array(5).fill(["binary", "hyperliquid", "X"]));
  assert.deepEqual(v2.markets[0].outcomes.map((o) => [o.id, o.label, o.price.buy, o.price.sell]), [["#14730", "Yes", null, null], ["#14731", "No", null, null]]);
  assert.equal(toEventV2(byId.get("o6297"), Date.UTC(2026, 10, 3)).status, "resolving", "past its time and still listed: waiting for the result");
});

test("an outcome's deployer comes from the list's own deployers by its venue; a match's draw reads «Draw» before the templates", () => {
  const meta = parseOutcomeMeta({
    outcomes: [
      { outcome: 1, name: "template:binaryPrice", description: "perp:ETH|threshold:2000|time:20261103-1115", sideSpecs: [{ name: "Yes" }, { name: "No" }], venue: "out" },
      { outcome: 2, name: "template:sportsContestParticipant2", description: "participant:Arsenal", sideSpecs: [{ name: "Yes" }, { name: "No" }], venue: "txyz" },
      { outcome: 3, name: "template:sportsContestDraw2", description: "", sideSpecs: [{ name: "Yes" }, { name: "No" }], venue: "txyz" },
      { outcome: 4, name: "Fallback", description: "other", sideSpecs: [{ name: "Yes" }, { name: "No" }], venue: "txyz" },
    ],
    questions: [{ question: 9, name: "template:sportsContestResult", description: "participantA:Arsenal|participantB:Chelsea|sport:Soccer", fallbackOutcome: 4, namedOutcomes: [2, 3] }],
    deployers: [{ deployer: "0xABC", venue: "out" }],
  });
  assert.equal(meta.outcomes[0].deployer, "0xabc");
  assert.equal(meta.outcomes[1].deployer, null, "a venue the list names no deployer for");
  const q = eventsOf(meta).find((e) => e.id === "q9");
  assert.deepEqual(q.markets.map((m) => m.label), ["Arsenal", "Draw", "Other"]);
  assert.equal(q.subject.sport, "Soccer");
});
