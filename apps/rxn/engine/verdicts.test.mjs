/**
 * The verdicts are the engine's own figures put together — the ticket's full price of a market order, its
 * margin and liquidation, funding as `funding.ts` counts it, the best venue as `best-venue.ts` compares — and each
 * warning a fact with its number. Every expected figure here is worked out by hand or by the module it composes.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

const { costToHold, pretradeCheck, bestVenueOf, positionRisk, marketOrderPrice, pctOf, dailyOf, HOURS_A_DAY, spreadBpsOf } = await import("./verdicts.ts");
const { isolatedLiquidationPrice } = await import("./market.ts");
const { fundingStats, holdingBand } = await import("./funding.ts");
const { bestVenue } = await import("./best-venue.ts");

const near = (actual, expected, digits = 6, what = "") => assert.ok(Math.abs(actual - expected) < 10 ** -digits, `${what} ${actual} ≠ ${expected}`);

/** A book `step` apart around `mid`, `size` coins a level, 20 levels a side. */
const bookOf = (mid, step, size = 10) => ({
  bids: Array.from({ length: 20 }, (_, i) => ({ price: mid - step * (i + 0.5), size })),
  asks: Array.from({ length: 20 }, (_, i) => ({ price: mid + step * (i + 0.5), size })),
});

/** Hyperliquid's base taker and maker rates, RXN's 2 bps on an order that takes. */
const RATES = { takerRate: 0.00045, makerRate: 0.00015, rxnPostOnly: 0, rxnAlgoRest: 0.0001, rxnTake: 0.0002 };

const BTC = { coin: "BTC", szDecimals: 5, book: bookOf(100_000, 1), orderMid: 100_000, mark: 100_000, oracle: 100_000, rates: RATES, funding: 0.0000125 };
const LIMITS = { liquidationAlarm: 0.05, maxCostShare: 0.1, holdHours: 24, highFundingHourly: 0.0001, markOracleBps: 50, oiCapShare: 0.9 };
const PRETRADE = { ...BTC, maxLeverage: 40, tiers: null, openInterestUsd: 2_900_000_000, oiCapUsd: null };

test("cost to hold: a market order in and out on the book now, and funding for every hour at the oracle notional", () => {
  const v = costToHold({ side: "long", coins: 1, market: BTC, hours: 168, predicted: null, stats: null });
  assert.equal(v.notional, 100_000);
  /* In at 100 000.5, out at 99 999.5: half a dollar of slippage each way, 4.5 bps to Hyperliquid and 2 bps to RXN on each fill. */
  near(v.trade.slippageUsd, 1, 9, "slippage");
  near(v.trade.hyperliquidUsd, 100_000.5 * 0.00045 + 99_999.5 * 0.00045, 9, "Hyperliquid");
  near(v.trade.rxnUsd, 100_000.5 * 0.0002 + 99_999.5 * 0.0002, 9, "RXN");
  near(v.trade.usd, 131, 9, "both ways");
  near(v.trade.pct, 0.131, 9, "of the notional");
  /* 0.00125 % an hour on $100 000 for a week. */
  near(v.funding.nowUsd, 210, 9, "funding");
  near(v.funding.nowPct, 0.21, 9);
  near(v.funding.perDayUsd, 30, 9);
  assert.equal(v.funding.predictedUsd, null, "no prediction given — none said");
  near(v.total.nowUsd, 341, 9, "total");
  near(v.total.nowPct, 0.341, 9);
  /* A short is paid that funding: the total is the fees less it, below zero when funding pays more. */
  const short = costToHold({ side: "short", coins: 1, market: BTC, hours: 168, predicted: null, stats: null });
  near(short.funding.nowUsd, -210, 9);
  near(short.total.nowUsd, 131 - 210, 9);
});

test("cost to hold: the predicted rate and the band of past hours, as funding.ts counts them; thin history says only the rate now", () => {
  const now = Date.UTC(2026, 10, 11, 12, 30);
  const hour = 3_600_000;
  const rows = Array.from({ length: 168 }, (_, i) => ({ hour: Math.floor(now / hour) * hour - i * hour, rate: 0.00001 + (i % 10) * 0.000002, premium: null }));
  const stats = fundingStats(rows, 168, now);
  const v = costToHold({ side: "long", coins: 2, market: BTC, hours: 72, predicted: 0.00002, stats });
  near(v.funding.predictedUsd, 200_000 * 0.00002 * 72, 9, "predicted");
  assert.deepEqual(v.funding.band, holdingBand("long", 200_000, 72, stats, BTC.funding));
  near(v.total.lowUsd, v.trade.usd + v.funding.band.low, 9);
  near(v.total.highUsd, v.trade.usd + v.funding.band.high, 9);
  assert.ok(v.total.lowUsd <= v.total.highUsd);
  /* Under three days of settled hours: no range, only this hour's rate (funding.ts, THIN_SAMPLE). */
  const thin = costToHold({ side: "long", coins: 2, market: BTC, hours: 72, predicted: null, stats: fundingStats(rows.slice(0, 10), 168, now) });
  assert.equal(thin.funding.band.thin, true);
  assert.equal(thin.total.lowUsd, null);
  assert.equal(thin.total.highUsd, null);
});

test("cost to hold: a book too thin for the size has no trade figure — funding is still said, the total is not", () => {
  const v = costToHold({ side: "long", coins: 500, market: BTC, hours: 24, predicted: null, stats: null });
  assert.equal(v.open.ok, false);
  assert.equal(v.open.why, "THIN");
  assert.equal(v.trade, null);
  near(v.funding.nowUsd, 500 * 100_000 * 0.0000125 * 24, 9);
  assert.equal(v.total.nowUsd, null);
  /* Without an oracle, funding is paid on the book's middle. */
  const noOracle = costToHold({ side: "long", coins: 1, market: { ...BTC, oracle: null }, hours: 24, predicted: null, stats: null });
  assert.equal(noOracle.notional, 100_000);
});

test("pretrade: the full price is the ticket's market order, the liquidation the ticket's own with the slippage already a loss", () => {
  const v = pretradeCheck({ side: "long", coins: 0.1, leverage: 10, market: PRETRADE, events: [], limits: LIMITS });
  assert.equal(v.ok, true);
  assert.deepEqual(v.blocking, []);
  assert.deepEqual(v.warnings, []);
  assert.equal(v.leverage, 10);
  assert.equal(v.ceiling, 40);
  const way = marketOrderPrice("long", 0.1, PRETRADE);
  assert.equal(v.fill.price, way.high.price);
  near(v.fill.price, 100_000.5, 9);
  near(v.fill.hyperliquidUsd, 0.1 * 100_000.5 * 0.00045, 9);
  near(v.fill.rxnUsd, 0.1 * 100_000.5 * 0.0002, 9);
  near(v.marginUsd, (0.1 * 100_000.5) / 10, 9, "margin");
  /* The ticket's isolated formula at the mark: the margin less what the fill already lost against it (5 cents) and the
     fee Hyperliquid takes out of an isolated position's own margin. */
  const expected = isolatedLiquidationPrice({ side: "long", entry: 100_000, size: 0.1, margin: (0.1 * 100_000.5) / 10 - 0.05 - v.fill.hyperliquidUsd - v.fill.rxnUsd, maxLeverage: 40 });
  near(v.liquidation, expected, 6, "liquidation");
  near(v.liquidationDistance, (100_000 - expected) / 100_000, 9);
  /* Round trip: both ways' fees and slippage and a day of funding, over the margin. */
  const out = marketOrderPrice("short", 0.1, PRETRADE).high;
  near(v.roundTrip.usd, way.high.allInUsd + out.allInUsd + 0.1 * 100_000 * 0.0000125 * 24, 9);
  near(v.roundTrip.share, v.roundTrip.usd / v.marginUsd, 12);
  near(v.fundingHourlyUsd, 0.1 * 100_000 * 0.0000125, 12);
  assert.equal(v.markOracleBps, 0);
});

test("pretrade: what RXN's ticket refuses blocks — leverage past the market's, under $10, a thin or missing book, the cost guard", () => {
  const over = pretradeCheck({ side: "long", coins: 0.1, leverage: 60, market: PRETRADE, events: [], limits: LIMITS });
  assert.equal(over.ok, false);
  assert.equal(over.leverage, 40, "said at the most the market takes");
  assert.deepEqual(over.blocking, [{ code: "ABOVE_CEILING", value: 40 }]);
  const small = pretradeCheck({ side: "long", coins: 0.00005, leverage: 5, market: PRETRADE, events: [], limits: LIMITS });
  assert.equal(small.blocking[0].code, "BELOW_MINIMUM");
  near(small.blocking[0].value, 0.00005 * 100_000.5, 9);
  const thin = pretradeCheck({ side: "short", coins: 500, leverage: 5, market: PRETRADE, events: [], limits: LIMITS });
  assert.deepEqual(thin.blocking, [{ code: "BOOK_THIN", value: null }]);
  assert.equal(thin.fill, null);
  assert.equal(thin.liquidation, null, "no figure is never a kinder one");
  const none = pretradeCheck({ side: "long", coins: 0.1, leverage: 5, market: { ...PRETRADE, book: null }, events: [], limits: LIMITS });
  assert.deepEqual(none.blocking, [{ code: "NO_BOOK", value: null }]);
  /* A spread of 1 % at 50×: the round trip is most of the margin — the cost guard does not open it. */
  const wide = pretradeCheck({ side: "long", coins: 0.1, leverage: 50, market: { ...PRETRADE, maxLeverage: 50, book: bookOf(100_000, 1_000, 1) }, events: [], limits: LIMITS });
  assert.equal(wide.blocking.at(-1).code, "COST_TOO_HIGH");
  assert.ok(wide.blocking.at(-1).value > 0.1);
});

test("pretrade: warnings are facts with their numbers — a liquidation near, high funding paid, the mark off its oracle, the cap, an event", () => {
  const close = pretradeCheck({ side: "long", coins: 0.1, leverage: 40, market: PRETRADE, events: [], limits: LIMITS });
  assert.equal(close.ok, true, "a warning never blocks");
  assert.equal(close.warnings[0].code, "LIQUIDATION_NEAR");
  assert.ok(close.warnings[0].value < 0.05 && close.warnings[0].value > 0.01);
  /* 0.02 % an hour: a long pays it, a short is paid — only the side that pays is warned. */
  const funded = { ...PRETRADE, funding: 0.0002 };
  assert.deepEqual(pretradeCheck({ side: "long", coins: 0.1, leverage: 2, market: funded, events: [], limits: LIMITS }).warnings, [{ code: "FUNDING_HIGH", value: 0.0002 }]);
  assert.deepEqual(pretradeCheck({ side: "short", coins: 0.1, leverage: 2, market: funded, events: [], limits: LIMITS }).warnings, []);
  const gap = pretradeCheck({ side: "long", coins: 0.1, leverage: 2, market: { ...PRETRADE, oracle: 99_000 }, events: [], limits: LIMITS });
  assert.equal(gap.warnings[0].code, "MARK_ORACLE_GAP");
  near(gap.warnings[0].value, (1_000 / 99_000) * 10_000, 9);
  /* $45M of a $50M cap, and the order's $10 000: 90.02 % with it in. */
  const capped = pretradeCheck({ side: "long", coins: 0.1, leverage: 2, market: { ...PRETRADE, openInterestUsd: 45_000_000, oiCapUsd: 50_000_000 }, events: [], limits: LIMITS });
  assert.equal(capped.oiCap.share, 0.9);
  near(capped.oiCap.shareAfter, 45_010_000 / 50_000_000, 12);
  assert.equal(capped.warnings[0].code, "OI_CAP");
  const at = Date.UTC(2026, 10, 12, 21);
  const events = [
    { kind: "earnings", title: "Tesla earnings", at, until: null, soon: true, cap: 3 },
    { kind: "cpi", title: "US CPI", at: at + 86_400_000 * 5, until: null, soon: false, cap: 5 },
  ];
  const v = pretradeCheck({ side: "long", coins: 0.1, leverage: 10, market: PRETRADE, events, limits: LIMITS });
  assert.deepEqual(v.warnings, [{ code: "EVENT_LEVERAGE", value: 10, at, title: "Tesla earnings", cap: 3 }]);
  assert.equal(v.events.length, 2, "the events are said, the far one without a warning");
  assert.deepEqual(pretradeCheck({ side: "long", coins: 0.1, leverage: 3, market: PRETRADE, events, limits: LIMITS }).warnings, [], "at the suggested leverage, nothing to say");
});

test("best venue: the ticket's own comparison, with the venues it compared ranked by their entry", () => {
  const venue = (coin, mid, rates, growth, extra = {}) => ({ coin, book: bookOf(mid, mid / 20_000), szDecimals: 2, rates, growth, orderMid: mid, marketMid: mid, cap: null, funding: 0.00001, oracle: mid, collateral: 0, ...extra });
  const growth = { takerRate: 0.00009, makerRate: 0.00003, rxnPostOnly: 0, rxnAlgoRest: 0.00005, rxnTake: 0.00005 };
  const full = { takerRate: 0.0009, makerRate: 0.0003, rxnPostOnly: 0, rxnAlgoRest: 0.0001, rxnTake: 0.0002 };
  const xyz = venue("xyz:TSLA", 448, growth, true);
  const flx = venue("flx:TSLA", 448.5, full, false);
  const apart = venue("km:TSLA", 470, full, false);
  const order = { side: "long", coins: 10, way: "urgent" };
  /* From the dearer venue: the cheaper one is named, by how much and why — exactly bestVenue's verdict. */
  const from = bestVenueOf(order, [flx, xyz, apart]);
  const plain = bestVenue(order, [flx, xyz, apart]);
  assert.deepEqual({ ...from, ranked: undefined, next: undefined }, { ...plain, ranked: undefined, next: undefined });
  assert.equal(from.best, "xyz:TSLA");
  assert.ok(from.saving.bps > 0);
  assert.deepEqual(from.ranked, ["xyz:TSLA", "flx:TSLA"], "another contract is not ranked");
  /* The next cheapest, by the very rows compared: from the dearer venue it is that venue, by the saving itself. */
  assert.equal(from.next.coin, "flx:TSLA");
  near(from.next.bps, plain.rows[0].entryBps - plain.rows[1].entryBps, 12);
  near(from.next.bps, from.saving.bps, 12);
  near(from.next.usd, from.saving.usd, 9);
  assert.equal(from.rows[2].state, "apart");
  /* From the cheaper one: it stays, nothing saved. */
  const here = bestVenueOf(order, [xyz, flx]);
  assert.equal(here.best, "xyz:TSLA");
  assert.equal(here.saving, null);
  assert.equal(here.next.coin, "flx:TSLA", "where the venue compared from is the cheapest, the next is said by how much dearer");
  assert.ok(here.next.bps > 0);
  /* A venue whose margin is another token is said, never compared. */
  const usdh = bestVenueOf(order, [xyz, venue("cash:TSLA", 447, growth, true, { collateral: 360 })]);
  assert.equal(usdh.rows[1].state, "margin");
  assert.deepEqual(usdh.ranked, ["xyz:TSLA"]);
  assert.equal(usdh.next, null);
});

test("position risk: an isolated position's liquidation drifts toward the mark by its own funding; hours until funding alone gets there", () => {
  const long = { coin: "BTC", size: 1, mark: 100_000, oracle: 100_000, liquidation: 90_000, marginMode: "isolated", pool: "dex:", maxLeverage: 40, tiers: null, funding: 0.0001 };
  const v = positionRisk([long], [24, 168], 0.05);
  const p = v.positions[0];
  near(p.distance, 0.1, 12);
  near(p.fundingHourlyUsd, 10, 12, "it pays $10 an hour");
  near(p.drainHourlyUsd, 10, 12);
  /* l = 1 / (2 · 40); the liquidation moves 10 / (1 · (1 − l)) an hour. */
  const drift = 10 / (1 - 1 / 80);
  near(p.driftPerHour, drift, 9);
  near(p.hoursToLiquidation, 10_000 / drift, 6);
  near(p.after[0].liquidation, 90_000 + drift * 24, 6);
  near(p.after[0].distance, (100_000 - (90_000 + drift * 24)) / 100_000, 9);
  assert.equal(p.after[0].reached, false);
  assert.equal(p.near, false);
  /* A short paid the same rate: funding moves its liquidation away — no hours, the distance grows. */
  const short = positionRisk([{ ...long, size: -1, liquidation: 110_000 }], [24], 0.05).positions[0];
  near(short.fundingHourlyUsd, -10, 12);
  assert.equal(short.hoursToLiquidation, null);
  assert.ok(short.after[0].distance > short.distance);
  /* Close to it and paying a lot: funding alone gets there within the horizon. */
  const thin = positionRisk([{ ...long, liquidation: 99_500, funding: 0.004 }], [24], 0.05).positions[0];
  assert.equal(thin.near, true);
  assert.ok(thin.hoursToLiquidation < 24);
  assert.equal(thin.after[0].reached, true);
  assert.equal(thin.after[0].distance, 0);
});

test("position risk: cross positions of one pool drain one balance together; another pool and a position without a liquidation stand apart", () => {
  const a = { coin: "ETH", size: 10, mark: 4_000, oracle: 4_000, liquidation: 3_000, marginMode: "cross", pool: "dex:", maxLeverage: 25, tiers: null, funding: 0.00025 };
  const b = { coin: "SOL", size: -100, mark: 200, oracle: 200, liquidation: 260, marginMode: "cross", pool: "dex:", maxLeverage: 20, tiers: null, funding: 0.0002 };
  const other = { coin: "xyz:TSLA", size: 5, mark: 450, oracle: 450, liquidation: 400, marginMode: "cross", pool: "dex:xyz", maxLeverage: 10, tiers: null, funding: -0.00001 };
  const none = { coin: "HYPE", size: 3, mark: 47, oracle: 47, liquidation: null, marginMode: "isolated", pool: "dex:", maxLeverage: 10, tiers: null, funding: 0.0000125 };
  const v = positionRisk([a, b, other, none], [24], 0.05);
  const [pa, pb, po, pn] = v.positions;
  /* ETH pays $10 an hour, SOL is paid $4: the pool loses $6 an hour, and both liquidations move by it. */
  near(pa.fundingHourlyUsd, 10, 12);
  near(pb.fundingHourlyUsd, -4, 12);
  near(pa.drainHourlyUsd, 6, 12);
  near(pb.drainHourlyUsd, 6, 12);
  near(pa.driftPerHour, 6 / (10 * (1 - 1 / 50)), 12);
  near(pb.driftPerHour, -6 / (100 * (1 + 1 / 40)), 12);
  near(pa.hoursToLiquidation, 1_000 / pa.driftPerHour, 6);
  near(pb.hoursToLiquidation, 60 / Math.abs(pb.driftPerHour), 6);
  /* The other dex's cross account is paid: its liquidation moves away. */
  assert.equal(po.hoursToLiquidation, null);
  assert.equal(pn.distance, null, "no liquidation, no distance");
  assert.equal(pn.hoursToLiquidation, null);
  near(v.total.fundingHourlyUsd, 10 - 4 + 5 * 450 * -0.00001 + 3 * 47 * 0.0000125, 12);
  near(v.total.fundingDailyUsd, v.total.fundingHourlyUsd * 24, 12);
  assert.equal(v.total.positions, 4);
  assert.deepEqual(v.total.nearest, { coin: "xyz:TSLA", distance: 50 / 450 });
  assert.equal(v.total.soonest.coin, pa.hoursToLiquidation < pb.hoursToLiquidation ? "ETH" : "SOL");
  /* A rate not known is never zero: the pool's drain is not said, and the account counts it apart. */
  const unknown = positionRisk([a, { ...b, funding: null }], [24], 0.05);
  assert.equal(unknown.positions[0].drainHourlyUsd, null);
  assert.equal(unknown.positions[0].hoursToLiquidation, null);
  assert.equal(unknown.total.fundingUnknown, 1);
});

test("percent of a base: none without both", () => {
  assert.equal(pctOf(5, 1_000), 0.5);
  assert.equal(pctOf(null, 1_000), null);
  assert.equal(pctOf(5, 0), null);
});

test("a day of funding is 24 hours of it; the book's spread is its best ask over its best bid, in bps of their middle", () => {
  assert.equal(HOURS_A_DAY, 24);
  assert.equal(dailyOf(0.5), 12);
  near(dailyOf(-0.0001), -0.0024, 15);
  assert.equal(dailyOf(null), null);
  assert.equal(dailyOf(Number.NaN), null);
  // 99 990 and 100 010: 20 over a middle of 100 000 — 2 bps.
  near(spreadBpsOf({ bids: [{ price: 99_990 }, { price: 99_000 }], asks: [{ price: 100_010 }] }), 2, 12);
  assert.equal(spreadBpsOf(null), null);
  assert.equal(spreadBpsOf({ bids: [], asks: [{ price: 1 }] }), null, "one side empty: no spread");
  assert.equal(spreadBpsOf({ bids: [{ price: 0 }], asks: [{ price: 1 }] }), null, "no price: no spread");
});
