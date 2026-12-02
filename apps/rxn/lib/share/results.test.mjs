import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseDexFills } from "../../engine/dexes.ts";
import { parseUserFunding } from "../../engine/funding.ts";
import { AGENT_TAG, agentOfCloid } from "../agents/tag.ts";
import { algoOfCloid, chaseOperation, scaleOperation, CHASE_TAG, SCALE_TAG } from "../algo-tags.ts";
import { GRID_TAG } from "../trading/algo/grid.ts";
import { isRef } from "../ref.ts";
import { bannedIn } from "./card.ts";
import { drawResults, RESULT_FORMAT_IDS, RESULT_LAYOUTS } from "./draw-results.ts";
import { FORMATS } from "./draw.ts";
import { memoryLinkStore, parseRecord } from "./links.ts";
import { agentResultsOf, algosIn, averageValue, cutPct, cutUsd, dollars, factsOf, feeRate, percent, resultsFile, resultsLink, resultsOf, resultsPost, resultsWords, resultsWordsOf, RESULTS_REF, worse } from "./results.ts";
import { parseResultFacts, resultsAltOf, resultsDescriptionOf, resultsHrefOf, resultsTitleOf } from "./results-link.ts";
import { fillsOf, fundingFrom, practiceRecordOf, readFunding, readPeriodFunding, twapIdsOf, windowOf } from "./results-read.ts";
import { makeRoute, pageRoute } from "./serve.ts";
import { tradesOf } from "./trades.ts";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);
const HOUR = 3_600_000;
const DAY = 86_400_000;
const NOW = Date.parse("2026-11-05T12:00:00Z");

/* --------------------------------------------------------------- data -- */

/** A fill as `userFillsByTime` answers it: the fee with the builder's inside, as Hyperliquid writes it. */
const raw = (o) => ({ coin: "BTC", px: "100000", sz: "0.01", side: "B", dir: "Open Long", fee: "0.45", builderFee: "0.2", feeToken: "USDC", startPosition: "0", closedPnl: "0", hash: "0x", crossed: true, ...o });

/**
 * A week of an account: a long BTC trade won, a short ETH trade lost, a grid's two fills on SOL (one opens, one closes in
 * profit), a chase fill, two TWAP slices, a HIP-3 fill, a spot fill (not a perp: left out) — and funding.
 */
const T0 = NOW - 6 * DAY;
const RAW = [
  raw({ time: T0, oid: 1, tid: 11, px: "100000", sz: "0.01", side: "B", dir: "Open Long", startPosition: "0", fee: "0.45", builderFee: "0.2" }),
  raw({ time: T0 + HOUR, oid: 2, tid: 12, px: "101000", sz: "0.01", side: "A", dir: "Close Long", startPosition: "0.01", closedPnl: "10", fee: "0.4545", builderFee: "0.202" }),
  raw({ time: T0 + 2 * HOUR, oid: 3, tid: 13, coin: "ETH", px: "3000", sz: "1", side: "A", dir: "Open Short", startPosition: "0", fee: "1.35", builderFee: "0.6" }),
  raw({ time: T0 + 5 * HOUR, oid: 4, tid: 14, coin: "ETH", px: "3050", sz: "1", side: "B", dir: "Close Short", startPosition: "-1", closedPnl: "-50", fee: "1.3725", builderFee: "0.61" }),
  raw({ time: T0 + DAY, oid: 5, tid: 15, coin: "SOL", px: "200", sz: "5", side: "B", dir: "Open Long", startPosition: "0", fee: "0.15", builderFee: "0.1", cloid: `0x${GRID_TAG}a1b2c30102030405`.padEnd(34, "0") }),
  raw({ time: T0 + DAY + HOUR, oid: 6, tid: 16, coin: "SOL", px: "202", sz: "5", side: "A", dir: "Close Long", startPosition: "5", closedPnl: "10", fee: "0.151", builderFee: "0.101", cloid: `0x${GRID_TAG}a1b2c30102030406`.padEnd(34, "0") }),
  raw({ time: T0 + 2 * DAY, oid: 7, tid: 17, coin: "BTC", px: "99000", sz: "0.002", side: "B", dir: "Open Long", startPosition: "0", fee: "0.0891", builderFee: "0.0198", cloid: `0x${CHASE_TAG}01020304050607`.padEnd(34, "0") }),
  raw({ time: T0 + 2 * DAY + HOUR, oid: 8, tid: 18, coin: "BTC", px: "99500", sz: "0.002", side: "A", dir: "Close Long", startPosition: "0.002", closedPnl: "1", fee: "0.0896", builderFee: "0.0398" }),
  raw({ time: T0 + 3 * DAY, oid: 9, tid: 19, coin: "ETH", px: "3100", sz: "0.5", side: "B", dir: "Open Long", startPosition: "0", fee: "0.6975", builderFee: "0.31" }),
  raw({ time: T0 + 3 * DAY + 600_000, oid: 9, tid: 20, coin: "ETH", px: "3101", sz: "0.5", side: "B", dir: "Open Long", startPosition: "0.5", fee: "0.6977", builderFee: "0.31" }),
  raw({ time: T0 + 4 * DAY, oid: 10, tid: 21, coin: "xyz:NVDA", px: "180", sz: "10", side: "B", dir: "Open Long", startPosition: "0", fee: "0.27", builderFee: "0.009" }),
  raw({ time: T0 + 4 * DAY, oid: 11, tid: 22, coin: "@107", px: "40", sz: "1", side: "B", dir: "Buy", startPosition: "0", fee: "0.01", builderFee: "0" }),
];
const SLICES = [{ fill: { oid: 9, tid: 19, coin: "ETH" }, twapId: 7 }, { fill: { oid: 9, tid: 20, coin: "ETH" }, twapId: 7 }];
const FUNDING = [
  { time: T0 + 3 * HOUR, hash: "0x", delta: { type: "funding", coin: "ETH", usdc: "0.42", szi: "-1", fundingRate: "0.0001" } },
  { time: T0 + 4 * HOUR, hash: "0x", delta: { type: "funding", coin: "ETH", usdc: "0.40", szi: "-1", fundingRate: "0.0001" } },
  { time: T0 + 3 * DAY + HOUR, hash: "0x", delta: { type: "funding", coin: "ETH", usdc: "-0.31", szi: "1", fundingRate: "0.0001" } },
];

const fills = fillsOf([RAW], twapIdsOf(SLICES));
const funding = (parseUserFunding(FUNDING) ?? []).map((r) => ({ time: r.time, coin: r.coin, usd: r.usdc }));
const input = (over = {}) => ({ scope: "account", period: "7d", practice: false, fills, funding, now: NOW, readFrom: 0, base: 20_000, baseKind: "account", ...over });

/* ------------------------------------------------------------ figures -- */

test("the account's figures are the engine's reading of the fills and funding, summed: volume, every fee, net after fees and funding", () => {
  const v = resultsOf(input());
  const perps = parseDexFills(RAW);
  assert.equal(perps.length, 11, "the spot fill is no perp: the engine leaves it out, and so does the card");
  assert.equal(v.fills, perps.length);
  near(v.volume, perps.reduce((a, f) => a + f.price * f.size, 0));
  // Every fee: Hyperliquid's and RXN's — the venue's `fee` as written, the builder's inside it, never counted twice.
  near(v.fees, perps.reduce((a, f) => a + f.fee + f.builderFee, 0));
  near(v.fees, RAW.filter((f) => !f.coin.startsWith("@")).reduce((a, f) => a + Number(f.fee), 0));
  near(v.realised, perps.reduce((a, f) => a + f.closedPnl, 0));
  near(v.funding, 0.42 + 0.4 - 0.31);
  near(v.net, v.realised - v.fees + v.funding);
  assert.equal(v.fundingPartial, false);
});

test("trades are flat-to-flat and closed in the period; a win is a gain after the trade's own fees", () => {
  const v = resultsOf(input());
  const closed = tradesOf(fills).filter((t) => !t.open);
  assert.equal(v.unit, "trades");
  assert.equal(v.count, closed.length);
  assert.equal(v.count, 4, "BTC, ETH short, SOL grid round trip, BTC chase round trip — the TWAP's ETH and NVDA are still open");
  assert.equal(v.wins, closed.filter((t) => t.realised - t.fees > 0).length);
  assert.equal(v.wins, 3);
});

test("the drawdown is the deepest fall of the running net, fill by fill and hour by hour of funding", () => {
  const v = resultsOf(input());
  const steps = [...fills.map((f) => ({ t: f.time, v: (f.closedPnl ?? 0) - f.fee })), ...funding.map((r) => ({ t: r.time, v: r.usd }))].sort((a, b) => a.t - b.t);
  let run = 0;
  let peak = 0;
  let dd = 0;
  for (const s of steps) {
    run += s.v;
    peak = Math.max(peak, run);
    dd = Math.max(dd, peak - run);
  }
  near(v.drawdown, dd);
  assert.ok(v.drawdown > 50, "the ETH short's loss after the BTC gain");
  near(v.curve.at(-1).v, v.net);
});

test("an algorithm's card counts its own orders' fills, by their cloid or Hyperliquid's TWAP list — and no funding", () => {
  const grid = resultsOf(input({ scope: "grid" }));
  assert.equal(grid.fills, 2);
  near(grid.net, 10 - 0.15 - 0.151);
  assert.equal(grid.funding, null, "funding is the whole position's: not split by bot");
  assert.equal(grid.unit, "closes");
  assert.equal(grid.count, 1);
  assert.equal(grid.wins, 1);
  near(grid.realised, (202 - 200) * 5, 1e-9);
  const twap = resultsOf(input({ scope: "twap" }));
  assert.equal(twap.fills, 2);
  near(twap.volume, 3100 * 0.5 + 3101 * 0.5);
  assert.equal(twap.count, 0, "slices that only opened close nothing");
  assert.equal(resultsOf(input({ scope: "chase" })).fills, 1);
  assert.equal(resultsOf(input({ scope: "scale" })), null, "no scale fills: no card");
  assert.deepEqual(algosIn(fills, "7d", NOW, 0), ["grid", "twap", "chase"]);
});

test("an algorithm gains only on the lots its own orders opened: a close of a hand-opened position is not its gain", () => {
  const hand = raw({ time: T0, oid: 50, tid: 60, coin: "SOL", px: "100", sz: "4", side: "B", dir: "Open Long", startPosition: "0", fee: "0.18", builderFee: "0.08" });
  const twapOpen = raw({ time: T0 + HOUR, oid: 51, tid: 61, coin: "SOL", px: "110", sz: "2", side: "B", dir: "Open Long", startPosition: "4", fee: "0.099", builderFee: "0.022" });
  const twapClose = raw({ time: T0 + 2 * HOUR, oid: 52, tid: 62, coin: "SOL", px: "120", sz: "6", side: "A", dir: "Close Long", startPosition: "6", closedPnl: "100", fee: "0.324", builderFee: "0.072" });
  const slices = [{ fill: { oid: 51, tid: 61 } }, { fill: { oid: 52, tid: 62 } }];
  const v = resultsOf(input({ scope: "twap", fills: fillsOf([[hand, twapOpen, twapClose]], twapIdsOf(slices)) }));
  // Hyperliquid booked 100 on the close; the TWAP opened 2 at 110 — its own is 20.
  near(v.realised, (120 - 110) * 2, 1e-9);
  near(v.fees, 0.099 + 0.324);
  assert.equal(v.count, 1);
  assert.equal(v.wins, 1);
  const thin = resultsOf(input({ scope: "twap", fills: fillsOf([[hand, raw({ ...twapOpen, px: "119.99" }), twapClose]], twapIdsOf(slices)) }));
  assert.equal(thin.wins, 0, "a close that beat its exit fee but not both fees is no win");
});

test("a hand's fills move the lots too: the algorithm never books a gain on the hand's entry, and its open lots are said", () => {
  const G = (k) => `0x${GRID_TAG}a1b2c3${String(k).padStart(10, "0")}00`;
  const seq = [
    raw({ time: T0, oid: 70, tid: 80, coin: "ETH", px: "2000", sz: "1", side: "B", dir: "Open Long", startPosition: "0", fee: "0.6", builderFee: "0.2", cloid: G(1) }),
    raw({ time: T0 + HOUR, oid: 71, tid: 81, coin: "ETH", px: "2100", sz: "1", side: "A", dir: "Close Long", startPosition: "1", closedPnl: "100", fee: "0.9", builderFee: "0.4" }),
    raw({ time: T0 + 2 * HOUR, oid: 72, tid: 82, coin: "ETH", px: "2900", sz: "1", side: "B", dir: "Open Long", startPosition: "0", fee: "1.3", builderFee: "0.6" }),
    raw({ time: T0 + 3 * HOUR, oid: 73, tid: 83, coin: "ETH", px: "3000", sz: "1", side: "A", dir: "Close Long", startPosition: "1", closedPnl: "100", fee: "0.9", builderFee: "0.3", cloid: G(2) }),
    raw({ time: T0 + 4 * HOUR, oid: 74, tid: 84, coin: "ETH", px: "3000", sz: "2", side: "B", dir: "Open Long", startPosition: "0", fee: "1.8", builderFee: "0.6", cloid: G(3) }),
  ];
  const v = resultsOf(input({ scope: "grid", fills: fillsOf([seq]), marks: { ETH: 3050 } }));
  // The grid's lot of 1 @2000 was closed by the hand @2100: that close is the grid's (+100); the grid's sell @3000 closed
  // the hand's lot of 1 @2900, which is no result of the grid's (Hyperliquid booked 100 on it).
  near(v.realised, 100, 1e-9);
  assert.equal(v.count, 1);
  assert.equal(v.wins, 1);
  assert.deepEqual(v.open && { count: v.open.count }, { count: 1 }, "its two coins bought last are still open");
  near(v.open.unrealised, (3050 - 3000) * 2, 1e-9);
  const words = resultsWords(factsOf(v, { usd: true }));
  assert.equal(words.stats[0].key, "open");
  const unpriced = resultsOf(input({ scope: "grid", fills: fillsOf([seq]) }));
  assert.equal(factsOf(unpriced, { usd: true }).usd.open, null, "a lot whose mark was not read: counted, its PnL not said");
});

test("the algorithm's lots another's fill closes are the algorithm's loss: dumping its inventory by hand hides nothing", () => {
  const G = (k) => `0x${GRID_TAG}a1b2c3${String(k).padStart(10, "0")}00`;
  const seq = [
    raw({ time: T0, oid: 90, tid: 91, coin: "ETH", px: "3000", sz: "5", side: "B", dir: "Open Long", startPosition: "0", fee: "6.75", builderFee: "1.5", cloid: G(1) }),
    raw({ time: T0 + HOUR, oid: 92, tid: 93, coin: "ETH", px: "2000", sz: "5", side: "A", dir: "Close Long", startPosition: "5", closedPnl: "-5000", fee: "4.5", builderFee: "1" }),
    raw({ time: T0 + 2 * HOUR, oid: 94, tid: 95, coin: "ETH", px: "2000", sz: "1", side: "B", dir: "Open Long", startPosition: "0", fee: "0.9", builderFee: "0.2", cloid: G(2) }),
    raw({ time: T0 + 3 * HOUR, oid: 96, tid: 97, coin: "ETH", px: "2100", sz: "1", side: "A", dir: "Close Long", startPosition: "1", closedPnl: "100", fee: "0.945", builderFee: "0.21", cloid: G(3) }),
  ];
  const v = resultsOf(input({ scope: "grid", fills: fillsOf([seq]) }));
  near(v.realised, -5000 + 100, 1e-9);
  near(v.fees, 6.75 + 4.5 + 0.9 + 0.945, 1e-9);
  near(v.volume, 3000 * 5 + 2000 * 5 + 2000 + 2100, 1e-9);
  assert.equal(v.count, 2);
  assert.equal(v.wins, 1);
  assert.equal(v.open, null);
  assert.ok(v.drawdown >= 5000);
});

test("trades whose funding was read only in part: their win rate is not said", () => {
  assert.equal(resultsOf(input({ winsPartial: true })).wins, null);
  assert.ok(!resultsWords(factsOf(resultsOf(input({ winsPartial: true })))).stats.some((s) => s.key === "win"));
});

test("a trade won after its own funding: a carry that lost to funding is no win", () => {
  const paid = [...funding, { time: T0 + 30 * 60_000, coin: "BTC", usd: -20 }];
  assert.equal(resultsOf(input({ funding: paid })).wins, 2, "the BTC trade made 10 less 0.9 in fees, then paid 20");
});

test("a span cut by the record says «since» its first day, on the card, the post and the title — never the period", () => {
  const v = resultsOf(input({ period: "30d", readFrom: T0 + 2 * DAY }));
  assert.equal(v.since, T0 + 2 * DAY);
  const f = factsOf(v);
  assert.equal(f.since, f.from);
  const w = resultsWords(f);
  assert.match(w.period, /^SINCE \d{1,2} [A-Z][a-z]{2}$/);
  assert.match(resultsPost(f), /, since \d{1,2} [A-Z][a-z]{2}:/);
  assert.match(resultsTitleOf(f), /· since \d/);
  assert.equal(resultsOf(input({ period: "all", readFrom: T0 - DAY })).since, T0, "all time from a record that is not whole: since its first fill read");
  assert.equal(resultsOf(input({ period: "all" })).since, null);
  assert.deepEqual(parseResultFacts(JSON.parse(JSON.stringify(f)), NOW), f);
  assert.equal(parseResultFacts({ ...f, since: "2026-10-01" }, NOW), null);
});

test("a period counts only its own span; one that reaches back past the record read starts where the record does", () => {
  const day = resultsOf(input({ period: "24h" }));
  assert.equal(day, null, "nothing in the last day");
  const two = resultsOf(input({ period: "30d", readFrom: T0 + 2 * DAY }));
  assert.equal(two.from, T0 + 2 * DAY);
  assert.equal(two.fills, 5, "chase's two, the TWAP's two, NVDA");
  const all = resultsOf(input({ period: "all" }));
  assert.equal(all.from, T0, "all time starts at the first fill");
});

test("the account's value as the base: time-weighted over the span, from Hyperliquid's own portfolio points", () => {
  const points = [[0, 1000], [10, 3000], [20, 3000]];
  near(averageValue(points, 0, 20), 2000);
  near(averageValue(points, 5, 15), 2000);
  assert.equal(averageValue([], 0, 10), null);
  assert.equal(averageValue([[0, 0]], 0, 10), null, "an empty account is no base");
  const body = [["day", { accountValueHistory: [[1, "10"], [2, "12"]], pnlHistory: [], vlm: "0" }], ["week", { accountValueHistory: [[1, "5"]], pnlHistory: [], vlm: "0" }]];
  assert.deepEqual(windowOf(body, "24h"), [[1, 10], [2, 12]]);
  assert.deepEqual(windowOf(body, "7d"), [[1, 5]]);
  assert.equal(windowOf(body, "30d"), null);
  assert.equal(fundingFrom("7d", NOW, null), NOW - 7 * DAY);
});

test("the practice journal is a record of its own: its fills, its funding, and the balance a period began with", () => {
  const ledger = [
    { id: "a", coin: "BTC", t: 1000, what: "market", side: "buy", price: "100", size: "1", fee: "0.05", realised: "0", worst: false, after: "1", leverage: 2 },
    { id: "b", coin: "BTC", t: 2000, what: "funding", side: null, price: null, size: null, fee: "0", realised: "-0.2", worst: false, after: "1", leverage: null },
    { id: "c", coin: "BTC", t: 3000, what: "close", side: "sell", price: "110", size: "1", fee: "0.055", realised: "10", worst: false, after: "0", leverage: null },
  ];
  const rec = practiceRecordOf({ start: 10_000, since: 500, ledger, carried: { realised: 0, fees: 0, funding: 0 } });
  assert.equal(rec.fills.length, 2);
  assert.deepEqual(rec.funding, [{ time: 2000, coin: "BTC", usd: -0.2 }]);
  assert.equal(rec.readFrom, 0, "the journal is whole since the account began");
  near(rec.balanceAt(2500), 10_000 - 0.05 - 0.2);
  const v = resultsOf({ scope: "account", period: "all", practice: true, fills: rec.fills, funding: rec.funding, now: 4000, readFrom: rec.readFrom, base: rec.balanceAt(1000), baseKind: "balance" });
  near(v.net, 10 - 0.05 - 0.055 - 0.2);
  assert.equal(v.count, 1);
  assert.equal(v.wins, 1);
  const cut = practiceRecordOf({ start: 10_000, since: 500, ledger, carried: { realised: 5, fees: 1, funding: 0.5 } });
  assert.equal(cut.readFrom, 1000, "lines cut from the journal: the record starts at its oldest kept line");
  near(cut.balanceAt(0), 10_000 + 5 - 1 - 0.5);
});

test("an agent's card is its passport's span: the return's base given back from its return, never a guess", () => {
  const span = { from: "2026-10-12", through: "2026-11-01", weeks: 3, fills: 40, closes: 12, netMicro: 125_000_000, feesMicro: 9_000_000, fundingMicro: -1_500_000, drawdownMicro: 30_000_000, returnBps: 250, drawdownBps: 60, stops: 0, liquidations: 0 };
  const v = agentResultsOf(span, { name: "Funding Fade", weeks: 4, volumeMicro: 300_000_000_000 });
  near(v.net, 125);
  near(v.base, 125 / 0.025);
  assert.equal(v.baseKind, "budget");
  assert.equal(v.wins, null, "the statements keep no win rate: the card says none");
  assert.equal(v.count, 12);
  assert.equal(agentResultsOf({ ...span, fills: 0 }, { name: "x", weeks: 4, volumeMicro: 0 }), null);
});

/* ------------------------------------------------------------ rounding -- */

test("every figure is cut toward its worse side: gains and volume down, losses, fees and drawdown up", () => {
  assert.equal(dollars(890.087), "+$890.08");
  assert.equal(dollars(-890.081), "−$890.09");
  assert.equal(dollars(0.0049, { sign: false, higher: false, small: true }), "$0.0049");
  assert.equal(dollars(12.341, { sign: false, higher: false }), "$12.35", "a fee is never shown smaller");
  assert.equal(dollars(1_264_999, { sign: false }), "$1.26M");
  assert.equal(dollars(12_403.9), "+$12,403");
  assert.equal(dollars(-12_403.1), "−$12,404");
  assert.equal(percent(4.219), "+4.21%");
  assert.equal(percent(-4.211), "−4.22%");
  assert.equal(percent(24.46), "+24.4%");
  assert.equal(feeRate(25.01, 100_000), "0.026%", "a fee rate rounds up");
  assert.equal(feeRate(1, 0), null);
  assert.equal(worse(1.005, 0.01), 1);
  assert.equal(worse(1.0, 0.01), 1, "a figure on its step stays");
  assert.equal(cutUsd(-0.0049, { small: true }), -0.0049);
  assert.equal(cutPct(-3.001), -3.01);
});

/* --------------------------------------------------------------- facts -- */

test("without «Show $» no dollar figure goes — not even the base, which with the return would give the dollars back", () => {
  const v = resultsOf(input());
  const f = factsOf(v);
  assert.equal(f.usd, null);
  assert.equal(f.hero, "account");
  const text = JSON.stringify(f);
  for (const n of [v.base, v.volume, v.fees, v.net, Math.round(v.volume)]) assert.ok(!text.includes(String(n)), `${n} is not in the facts`);
  near(f.figure, cutPct((v.net / v.base) * 100));
  const usd = factsOf(v, { usd: true });
  assert.equal(usd.hero, "usd");
  assert.equal(usd.figure, cutUsd(v.net));
  assert.equal(usd.usd.fees, cutUsd(v.fees, { higher: false, small: true }));
  assert.ok(usd.usd.fees >= v.fees, "the fee as written is never under the fee paid");
  assert.ok(usd.usd.drawdown <= -v.drawdown);
});

test("a card's facts come back as sent and nothing else: field by field, no extra key, no dollar without «Show $»", () => {
  const f = factsOf(resultsOf(input()), { usd: true, via: "nightdesk" });
  assert.deepEqual(parseResultFacts(JSON.parse(JSON.stringify(f)), NOW), f);
  assert.equal(parseResultFacts({ ...f, extra: 1 }, NOW), null);
  assert.equal(parseResultFacts({ ...f, usd: null }, NOW), null, "a dollar hero needs its dollars");
  assert.equal(parseResultFacts({ ...factsOf(resultsOf(input())), usd: f.usd }, NOW), null, "dollars without a dollar hero");
  assert.equal(parseResultFacts({ ...f, name: "Someone" }, NOW), null, "only an agent's card names anyone");
  assert.equal(parseResultFacts({ ...f, from: "2026-13-01" }, NOW), null);
  assert.equal(parseResultFacts({ ...f, via: "Not A Code" }, NOW), null);
  assert.equal(parseResultFacts({ ...f, usd: { ...f.usd, drawdown: 5 } }, NOW), null, "a drawdown is a fall");
  const agent = factsOf(agentResultsOf({ from: "2026-10-12", through: "2026-11-01", weeks: 3, fills: 40, closes: 12, netMicro: 1, feesMicro: 1, fundingMicro: 0, drawdownMicro: 0, returnBps: 1, drawdownBps: 0 }, { name: "Funding Fade", weeks: 4, volumeMicro: 1 }), { agent: "funding-fade" });
  assert.deepEqual(parseResultFacts(agent, NOW), agent);
  assert.equal(parseResultFacts({ ...agent, name: "<script>" }, NOW), null);
  assert.equal(parseResultFacts({ ...agent, name: "Degen Moon" }, NOW), null, "a name that is banned is no card's");
});

/* --------------------------------------------------------------- words -- */

const scopes = [
  ["account", input()],
  ["grid", input({ scope: "grid" })],
  ["twap", input({ scope: "twap" })],
  ["chase", input({ scope: "chase" })],
];

test("the card says what each number is of, and nothing that is banned — on every scope, with dollars or without", () => {
  for (const [name, inp] of scopes) {
    for (const usd of [false, true]) {
      const f = factsOf(resultsOf(inp), { usd });
      const w = resultsWords(f);
      for (const word of resultsWordsOf(w)) assert.equal(bannedIn(word), null, `${name}: «${word}»`);
      assert.match(w.caption, /after fees/);
      if (name !== "account") assert.match(w.caption, /before funding/, "an algorithm's card says it leaves funding out");
      else assert.match(w.caption, /and funding/);
      const post = resultsPost(f);
      assert.equal(bannedIn(post, true), null, post);
      assert.match(post, /fees/);
      if (!usd) assert.doesNotMatch(post, /\$/, "no dollars without «Show $»");
      assert.ok(w.stats.some((s) => s.key === "fees" || s.key === "feeRate"), "every card shows its fees");
    }
  }
  const w = resultsWords(factsOf(resultsOf(input()), { usd: true }));
  assert.deepEqual(w.stats.map((s) => s.key), ["volume", "fees", "funding", "count", "win", "drawdown"]);
  assert.equal(w.stats[4].value, "75%");
  assert.equal(w.period, "7 DAYS");
  assert.equal(w.scope, "ACCOUNT");
  const plain = resultsWords(factsOf(resultsOf(input())));
  assert.deepEqual(plain.stats.map((s) => s.key), ["feeRate", "count", "win", "drawdown", "fills"], "funding of 0.00% of the base is no figure: left off");
  const opened = resultsWords(factsOf(resultsOf(input({ open: { count: 2, unrealised: -812.5 } })), { usd: true }));
  assert.equal(opened.stats[0].key, "open", "what is still open stands first");
  assert.equal(opened.stats[0].value, "−$812.50");
  assert.equal(opened.stats[0].tone, "down");
  assert.equal(opened.stats.length, 6);
  assert.match(resultsPost(factsOf(resultsOf(input({ open: { count: 2, unrealised: -812.5 } })))), /2 positions still open are not in it\./);
});

test("a practice card says so on its face, in its caption and in its post", () => {
  const rec = practiceRecordOf({ start: 10_000, since: 0, ledger: [{ id: "a", coin: "BTC", t: NOW - DAY, what: "market", side: "buy", price: "100", size: "1", fee: "0.05", realised: "0", worst: false, after: "1", leverage: 2 }], carried: { realised: 0, fees: 0, funding: 0 } });
  const f = factsOf(resultsOf({ scope: "account", period: "7d", practice: true, fills: rec.fills, funding: rec.funding, now: NOW, readFrom: 0, base: 10_000, baseKind: "balance" }));
  const w = resultsWords(f);
  assert.equal(w.practice, "Demo · no real money");
  assert.match(w.caption, /^Demo · /);
  assert.match(w.source, /^Demo account/);
  assert.match(resultsPost(f), /^Demo account, no real money\./);
  assert.equal(resultsLink(true), "https://rxn.gg/?ref=results-practice");
  assert.match(resultsFile(f, "wide"), /^rxn-results-practice-account-7d-\d{8}-wide\.png$/);
});

test("its `ref` marks name the card, never the person, and are tags the site keeps", () => {
  assert.ok(isRef(RESULTS_REF.live));
  assert.ok(isRef(RESULTS_REF.practice));
  const f = factsOf(resultsOf(input()), { via: "nightdesk" });
  assert.equal(resultsHrefOf(f), "/trade?ref=results&via=nightdesk");
  assert.equal(resultsHrefOf({ ...f, scope: "agent", agent: "funding-fade", name: "Funding Fade" }), "/agents/funding-fade?ref=results&via=nightdesk");
  assert.ok(resultsTitleOf(f).length <= 70);
  assert.match(resultsTitleOf(f), /^Account · 7 days [+-]\d/);
  assert.match(resultsDescriptionOf(f), /Hyperliquid fills and funding/);
  assert.match(resultsAltOf(f), /^RXN results card: Account, 7 days/);
});

/* ------------------------------------------------------------ the tags -- */

test("a chase's and a scale's ids name them, and never read as an agent's, a grid's or the Guard's", () => {
  const c = chaseOperation();
  const s = scaleOperation();
  assert.match(c, /^0x[0-9a-f]{30}00$/);
  assert.match(s, /^0x[0-9a-f]{30}00$/);
  assert.equal(algoOfCloid(c), "chase");
  assert.equal(algoOfCloid(s.replace(/00$/, "07")), "scale", "every rung of the ladder");
  assert.equal(algoOfCloid(`0x${GRID_TAG}a1b2c30102030405`.padEnd(34, "0")), "grid");
  assert.equal(agentOfCloid(c), null);
  assert.equal(agentOfCloid(s), null);
  assert.equal(algoOfCloid(`0x${AGENT_TAG}00000001${"ab".repeat(7)}00`), null);
  assert.equal(algoOfCloid("0x72786e6775617264" + "00".repeat(8)), null, "the Guard's");
  assert.equal(algoOfCloid(null), null);
  assert.equal(algoOfCloid("0x1234"), null);
  assert.notEqual(CHASE_TAG.slice(0, 8), AGENT_TAG);
  assert.notEqual(SCALE_TAG.slice(0, 8), AGENT_TAG);
});

/* ------------------------------------------------------------ drawing -- */

function recorder() {
  const drawn = [];
  const size = (font) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10);
  const widthOf = (text, font) => [...text].reduce((w, ch) => w + size(font) * (/[A-Z0-9%$+−×А-ЯІЇЄҐ]/.test(ch) ? 0.68 : /[ .,·:]/.test(ch) ? 0.3 : 0.56), 0);
  const gradient = () => ({ addColorStop() {} });
  const noop = () => {};
  const ctx = {
    font: "10px sans-serif", fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, lineCap: "butt", lineJoin: "miter", textBaseline: "alphabetic", textAlign: "left", globalAlpha: 1,
    save: noop, restore: noop, scale: noop, translate: noop, rotate: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arc: noop, arcTo: noop, rect: noop, clip: noop, fill: noop, stroke: noop, fillRect: noop, setLineDash: noop,
    fillText(text) {
      drawn.push(text);
    },
    measureText(text) {
      return { width: widthOf(text, this.font) };
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  };
  return { ctx, drawn };
}
const faces = { display: "Hubot Sans", ui: "Mona Sans" };

test("every word of the card stands inside its box, in every shape, with the longest figures a card says", () => {
  const big = { ...resultsOf(input()), net: -1_234_567.89, volume: 987_654_321, fees: 123_456.78, funding: -12_345.67, drawdown: 2_345_678.9, count: 12_345, wins: 6_000 };
  for (const view of [resultsOf(input()), resultsOf(input({ scope: "grid" })), big]) {
    for (const usd of [false, true]) {
      const words = resultsWords(factsOf(view, { usd }));
      for (const format of RESULT_FORMAT_IDS) {
        const { ctx, drawn } = recorder();
        const out = drawResults(ctx, { format, words, faces, curve: view.curve, from: view.from, to: view.to });
        assert.ok(out.ok, `${format} ${usd ? "$" : "%"}: ${JSON.stringify(out.texts.filter((t) => t.box.x + t.box.w > FORMATS[format].width - RESULT_LAYOUTS[format].pad))}`);
        assert.ok(drawn.includes(words.figure));
        for (const s of words.stats) assert.ok(drawn.includes(s.value), `${s.key} drawn`);
        assert.ok(out.figure >= RESULT_LAYOUTS[format].figure * 0.55);
      }
    }
  }
});

test("in Ukrainian too — the longest words — the left column's words stay in their column, never under the tiles", async () => {
  const uk = (await import("../../i18n/messages/uk/results.ts")).default;
  const { translator } = await import("../../i18n/t.ts");
  const lang = { t: translator("uk", { results: uk }, "results"), locale: "uk" };
  for (const usd of [false, true]) {
    const view = resultsOf(input({ open: { count: 3, unrealised: 41.2 } }));
    const words = resultsWords(factsOf(view, { usd }), lang);
    for (const format of RESULT_FORMAT_IDS) assert.ok(drawResults(recorder().ctx, { format, words, faces, curve: view.curve, from: view.from, to: view.to }).ok, `uk ${format} ${usd}`);
  }
});

test("an agent's card names it beside its scope; its name is the creator's word and not checked as RXN's", () => {
  const view = agentResultsOf({ from: "2026-10-12", through: "2026-11-01", weeks: 3, fills: 40, closes: 12, netMicro: 125_000_000, feesMicro: 9_000_000, fundingMicro: -1_500_000, drawdownMicro: 30_000_000, returnBps: 250, drawdownBps: 60 }, { name: "Funding Fade", weeks: 4, volumeMicro: 300_000_000_000 });
  const words = resultsWords(factsOf(view, { agent: "funding-fade" }));
  assert.equal(words.name, "Funding Fade");
  assert.equal(words.period, "LAST 4 WEEKS");
  assert.equal(words.scope, "AGENT");
  assert.match(words.caption, /Return on budget at work · after fees and funding/);
  for (const format of RESULT_FORMAT_IDS) assert.ok(drawResults(recorder().ctx, { format, words, faces, curve: [], from: view.from, to: view.to }).ok, format);
});

/* ------------------------------------------------------------ the link -- */

const png = (w, h) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const SITE = "https://rxn.gg";
const deps = (store, over = {}) => ({ store, site: SITE, now: NOW, onVercel: false, partner: async (code) => code === "nightdesk", ...over });
const formOf = (facts) => {
  const form = new FormData();
  form.set("card", new Blob([png(2400, 1260)], { type: "image/png" }), "card.png");
  form.set("facts", JSON.stringify(facts));
  return form;
};
const post = (form) => new Request(`${SITE}/api/share`, { method: "POST", body: form, headers: { "sec-fetch-site": "same-origin" } });

test("«Post on X» makes a results card's link the trade's card's way: rxn.gg/s/<id>, its card as og:image, the partner's code kept", async () => {
  const store = memoryLinkStore();
  const facts = factsOf(resultsOf(input()), { via: "nightdesk" });
  const res = await makeRoute(deps(store), post(formOf(facts)));
  assert.equal(res.status, 201);
  const { id } = await res.json();
  const kept = await store.get(id);
  assert.deepEqual(kept.results, facts);
  assert.deepEqual(parseRecord(JSON.stringify(kept)), kept, "the store reads its record back");
  const page = await pageRoute(deps(store), id);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, new RegExp(`<meta property="og:image" content="https://rxn.gg/s/${id}/card.png">`));
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /href="\/trade\?ref=results&amp;via=nightdesk"/);
  assert.match(html, /data-via="nightdesk"/);
  assert.match(html, /Every fee is in it as charged\. Past results say nothing about what comes next\./);
  assert.doesNotMatch(html, /\$\d/, "no dollars on a card shared without them");
});

test("a partner's code the programme does not know never rides on the link; a bad card's facts are refused", async () => {
  const store = memoryLinkStore();
  const res = await makeRoute(deps(store), post(formOf(factsOf(resultsOf(input()), { via: "stranger" }))));
  const { id } = await res.json();
  assert.equal((await store.get(id)).results.via, null);
  assert.equal((await makeRoute(deps(store), post(formOf({ ...factsOf(resultsOf(input())), hero: "usd" })))).status, 400);
});

/* ------------------------------------------------------------- funding -- */

/** A stand-in for Hyperliquid's `userFunding`: `rows` of hours, pages of 500 from `startTime` to `endTime`. */
const fundingInfo = (rows) => {
  const asked = [];
  return {
    asked,
    info: async (body) => {
      asked.push(body);
      return rows.filter((r) => r.time >= body.startTime && r.time <= body.endTime).slice(0, 500).map((r) => ({ time: r.time, hash: "0x", delta: { type: "funding", coin: r.coin, usdc: String(r.usd), szi: "1", fundingRate: "0.0001" } }));
    },
  };
};
const hours = (from, n, coins = ["BTC"]) => Array.from({ length: n }, (_, i) => coins.map((coin) => ({ time: from + i * HOUR, coin, usd: 0.01 }))).flat();

test("funding is read page by page and says when its pages ran out — a full page of one millisecond too", async () => {
  const whole = fundingInfo(hours(NOW - 100 * HOUR, 100));
  const a = await readFunding("0xabc", whole.info, NOW - 100 * HOUR, NOW);
  assert.equal(a.rows.length, 100);
  assert.equal(a.partial, false);
  const many = fundingInfo(hours(NOW - 1000 * HOUR, 1000, ["BTC", "ETH"]));
  const b = await readFunding("0xabc", many.info, NOW - 1000 * HOUR, NOW, 2);
  assert.equal(b.partial, true, "two pages of 500 do not reach 2 000 hours");
  const same = fundingInfo(Array.from({ length: 600 }, (_, i) => ({ time: NOW - HOUR, coin: `C${i}`, usd: 0.01 })));
  assert.equal((await readFunding("0xabc", same.info, NOW - 2 * HOUR, NOW)).partial, true, "a full page all of one millisecond cannot move on");
});

test("a period's own funding is read first; only the reach back to its trades' openings may run out", async () => {
  const rows = hours(NOW - 60 * DAY, 60 * 24, ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]);
  const { info } = fundingInfo(rows);
  const f = await readPeriodFunding("0xabc", info, NOW - DAY, NOW - 60 * DAY, NOW);
  assert.equal(f.partial, false, "the day's own funding is whole");
  assert.equal(f.winsPartial, true, "sixty days of ten markets do not fit the pages left");
  near(f.rows.filter((r) => r.time >= NOW - DAY).reduce((a, r) => a + r.usd, 0), rows.filter((r) => r.time >= NOW - DAY).reduce((a, r) => a + r.usd, 0), 1e-9);
  const short = await readPeriodFunding("0xabc", fundingInfo(hours(NOW - 3 * DAY, 72)).info, NOW - DAY, NOW - 3 * DAY, NOW);
  assert.equal(short.winsPartial, false);
  assert.equal(short.rows.length, 72);
});

test("a live account's card says Hyperliquid's own volume of its period — the portfolio's figure — not a sum of fills", async () => {
  const { withVenueVolume, factsOf: facts } = await import("./results.ts");
  const window = (vlm) => ({ accountValueHistory: [[1, 100]], pnlHistory: [[1, 0]], vlm: String(vlm) });
  const portfolio = [["day", window(10)], ["week", window(70)], ["month", window(300)], ["allTime", window(900)], ["perpDay", window(9)], ["perpWeek", window(60)], ["perpMonth", window(250)], ["perpAllTime", window(800)]];
  const base = { scope: "account", period: "30d", practice: false, since: null, volume: 120, fees: 0.12, net: 5, base: null, baseKind: null, weeks: null, name: null, from: 0, to: 1, fills: 2, feesRxn: null, funding: 0, fundingPartial: false, realised: 5.12, unit: "trades", count: 1, wins: 1, drawdown: 0, open: null, curve: [] };
  const view = withVenueVolume(base, portfolio);
  assert.equal(view.venueVolume, 300);
  const f = facts(view, { usd: true });
  assert.equal(f.usd.volume, 300, "the dollars say the portfolio's volume");
  assert.equal(f.feeRate, 0.1, "the fee rate stays on the fills whose fees it counts");
  assert.equal(withVenueVolume({ ...base, period: "24h" }, portfolio).venueVolume, 10);
  assert.equal(withVenueVolume({ ...base, period: "all" }, portfolio).venueVolume, 900);
  /* Not the whole period, not the whole account, practice, or no answer: the card as it was. */
  for (const other of [{ ...base, since: 5 }, { ...base, scope: "grid" }, { ...base, practice: true }]) assert.equal(withVenueVolume(other, portfolio), other);
  assert.equal(withVenueVolume(base, null), base);
  assert.equal(facts(base, { usd: true }).usd.volume, 120);
});
