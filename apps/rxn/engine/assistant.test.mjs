import assert from "node:assert/strict";
import test from "node:test";

import { ASSISTANT_DEFAULT_LEVERAGE, assistantLeverage, assistantTicket, atrOf, checkTrade, clampDrift, isStale, staleRoomBps, minStopDistance, positionFacts, slippageOf } from "./assistant.ts";
import { buildOrderTicket } from "./ticket.ts";

const book = (mid, step, size, rows = 20) => ({
  bids: Array.from({ length: rows }, (_, i) => ({ price: mid - step / 2 - i * step, size })),
  asks: Array.from({ length: rows }, (_, i) => ({ price: mid + step / 2 + i * step, size })),
});

const ETH = (over = {}) => ({ coin: "ETH", szDecimals: 4, marketMax: 25, tiers: null, mid: 3_400, ...book(3_400, 0.2, 50), atrHour: 20, fundingHourly: 0.0000125, growth: false, ...over });
const proposal = (over = {}) => ({ market: "ETH", side: "long", orderType: "market", price: null, sizing: { kind: "risk", riskUsd: 50, stop: 3_200 }, leverage: null, takeProfit: null, horizonHours: null, maxDriftBps: null, ...over });
const account = { available: 10_000, holding: null };

test("a ticket from the person's words: sized by the risk to their stop, 2× without a word, every fee in", () => {
  const t = assistantTicket(proposal(), ETH(), account);
  assert.equal(t.problem, null);
  assert.equal(t.leverage, ASSISTANT_DEFAULT_LEVERAGE);
  assert.equal(t.leverageSaid, false);
  assert.ok(t.atRisk <= 50 + 1e-9 && t.atRisk > 49, `at risk ${t.atRisk}`);
  /* The same arithmetic as the terminal's ticket, entered at the average fill the book gives this size, marked at the market. */
  const fill = 3_400 * (1 + t.slippageBps / 10_000);
  const same = buildOrderTicket({ coin: "ETH", side: "long", type: "limit", tif: "Ioc", stopMarket: true, sizeMode: "risk", amount: 50, limitPrice: fill, triggerPrice: null, trailPercent: null, tp: null, sl: 3_200, reduceOnly: false, leverage: 2, marginMode: "isolated", mid: 3_400, szDecimals: 4, marketMax: 25, tiers: null, ryntraTenths: 20, available: 10_000, holding: null });
  /* At most one lot smaller: the stop's own walk through the book is in the risk. */
  assert.ok(Number(same.size) - Number(t.size) >= -1e-9 && Number(same.size) - Number(t.size) <= 0.0001 + 1e-9, `${t.size} vs ${same.size}`);
  assert.equal(t.liquidation, same.liquidationPrice);
  assert.equal(t.leverageFrom, "default");
  assert.ok(Math.abs(t.rxnFee - t.notional * 0.0002) < 1e-9);
  assert.ok(t.rxnExit > 0);
  assert.ok(t.slippageBps !== null && t.slippageBps < 5);
});

test("leverage: the person's, never past the venue; 2× when unsaid", () => {
  assert.equal(assistantLeverage(null, 25, "ETH"), 2);
  assert.equal(assistantLeverage(5, 25, "ETH"), 5);
  assert.equal(assistantLeverage(50, 25, "ETH"), 25);
  const t = assistantTicket(proposal({ leverage: 5, sizing: { kind: "margin", marginUsd: 100, stop: 3_300 } }), ETH(), account);
  assert.equal(t.leverage, 5);
  assert.equal(t.leverageSaid, true);
  assert.ok(t.notional > 480 && t.notional < 500);
});

test("a stop inside the noise is refused, with the distance it needs", () => {
  const t = assistantTicket(proposal({ sizing: { kind: "risk", riskUsd: 50, stop: 3_396 } }), ETH(), account);
  assert.equal(t.problem, "STOP_TOO_CLOSE");
  assert.ok(t.minStopDistance >= 6, `${t.minStopDistance}`);
  /* «Check my trade» says it, never refuses. */
  const c = checkTrade(proposal({ sizing: { kind: "risk", riskUsd: 50, stop: 3_396 } }), ETH(), { available: null, holding: null });
  assert.equal(c.problem, null);
  assert.equal(c.stopInsideNoise, true);
});

test("the stop floor: 0.3 × ATR or 3 spreads plus a round trip, whichever is larger", () => {
  const m = ETH({ atrHour: 100 });
  assert.equal(minStopDistance(m, 3_400, 0.0002), 30);
  const quiet = ETH({ atrHour: null });
  const expect = 3 * 0.2 + 3_400 * 2 * (0.00045 + 0.0002);
  assert.ok(Math.abs(minStopDistance(quiet, 3_400, 0.0002) - expect) < 1e-9);
});

test("no stop, no price, wrong side: refused", () => {
  assert.equal(assistantTicket(proposal({ sizing: { kind: "risk", riskUsd: 50, stop: 0 } }), ETH(), account).problem, "NO_STOP");
  assert.equal(assistantTicket(proposal(), ETH({ mid: null, bids: [], asks: [] }), account).problem, "NO_MARKET_PRICE");
  assert.equal(assistantTicket(proposal(), ETH({ atrHour: null }), account).problem, "NOISE_NOT_READ");
  assert.equal(assistantTicket(proposal({ orderType: "limit" }), ETH(), account).problem, "BAD_PRICE");
  assert.equal(assistantTicket(proposal({ sizing: { kind: "risk", riskUsd: 50, stop: 3_600 } }), ETH(), account).problem, "SL_SIDE");
  assert.equal(assistantTicket(proposal({ sizing: { kind: "risk", riskUsd: 5_000, stop: 3_200 } }), ETH(), { available: 100, holding: null }).problem, "NOT_ENOUGH");
});

test("a thin book refuses a market order that it cannot fill near the middle", () => {
  const thin = ETH({ ...book(3_400, 0.2, 0.01, 3) });
  assert.equal(assistantTicket(proposal(), thin, account).problem, "BOOK_TOO_THIN");
  /* A resting order is not walked through the book. */
  assert.equal(assistantTicket(proposal({ orderType: "post-only", price: 3_390 }), thin, account).slippageBps, null);
});

test("post-only pays RXN nothing; growth markets pay the growth rate", () => {
  assert.equal(assistantTicket(proposal({ orderType: "post-only", price: 3_390 }), ETH(), account).rxnFee, 0);
  const g = assistantTicket(proposal(), ETH({ growth: true }), account);
  assert.equal(g.rxnRate, 0.00005);
});

test("a held position: its leverage and margin mode, and the card says what the ticket does to it", () => {
  const holding = { size: 0.5, entry: 3_300, margin: 330, marginMode: "isolated", leverage: 5 };
  const t = assistantTicket(proposal({ leverage: 5 }), ETH(), { available: 10_000, holding });
  assert.equal(t.problem, null);
  assert.equal(t.leverage, 5);
  assert.equal(t.leverageFrom, "position");
  assert.equal(t.onHolding, "adds");
  /* Never above the person's word, nor above 2× without one: refused, not raised. */
  assert.equal(assistantTicket(proposal({ leverage: 3 }), ETH(), { available: 10_000, holding }).problem, "POSITION_LEVERAGE");
  assert.equal(assistantTicket(proposal(), ETH(), { available: 10_000, holding }).problem, "POSITION_LEVERAGE");
  /* An order that would only shrink a long held is no short with a stop. */
  const big = { size: 2, entry: 3_300, margin: 3300, marginMode: "isolated", leverage: 2 };
  assert.equal(assistantTicket(proposal({ side: "short", sizing: { kind: "risk", riskUsd: 50, stop: 3_600 } }), ETH(), { available: 10_000, holding: big }).problem, "ONLY_REDUCES");
  const flip = assistantTicket(proposal({ side: "short", sizing: { kind: "risk", riskUsd: 500, stop: 3_600 } }), ETH(), { available: 10_000, holding: { ...big, size: 0.1 } });
  assert.equal(flip.onHolding, "flips");
  assert.equal(assistantTicket(proposal({ leverage: 50 }), ETH(), account).leverageFrom, "venue-cap");
});

test("slippage is in the risk; a limit through the book fills now", () => {
  const thin = ETH({ ...book(3_400, 2, 0.2) });
  const t = assistantTicket(proposal({ sizing: { kind: "risk", riskUsd: 50, stop: 3_300 } }), thin, account);
  assert.ok(t.slippageBps > 0);
  assert.ok(t.entry > 3_400, "the entry is the average fill");
  assert.ok(t.atRisk <= 50 + 1e-9);
  assert.equal(assistantTicket(proposal({ orderType: "limit", price: 3_420 }), ETH(), account).fillsNow, true);
  assert.equal(assistantTicket(proposal({ orderType: "limit", price: 3_390 }), ETH(), account).fillsNow, false);
});

test("drift: a ticket goes stale past its room", () => {
  const t = assistantTicket(proposal({ maxDriftBps: 20 }), ETH(), account);
  assert.equal(t.maxDriftBps, 20);
  assert.equal(isStale(t, 3_405), false);
  assert.equal(isStale(t, 3_410), true);
  assert.equal(isStale(t, null), true);
  assert.equal(clampDrift(null), 50);
  assert.equal(clampDrift(1), 5);
  assert.equal(clampDrift(10_000), 200);
});

test("funding over the person's horizon, by side", () => {
  const long = assistantTicket(proposal({ horizonHours: 24 }), ETH(), account);
  assert.ok(long.fundingOverHorizon > 0);
  const short = assistantTicket(proposal({ side: "short", horizonHours: 24, sizing: { kind: "risk", riskUsd: 50, stop: 3_600 } }), ETH(), account);
  assert.ok(short.fundingOverHorizon < 0);
});

test("slippage walks the book", () => {
  const m = { mid: 100, bids: [{ price: 99.9, size: 1 }, { price: 99.8, size: 1 }], asks: [{ price: 100.1, size: 1 }, { price: 100.2, size: 1 }] };
  assert.ok(Math.abs(slippageOf(1, true, m) - 10) < 1e-9);
  assert.ok(Math.abs(slippageOf(2, true, m) - 15) < 1e-9);
  assert.equal(slippageOf(3, true, m), null);
  assert.ok(Math.abs(slippageOf(2, false, m) - 15) < 1e-9);
});

test("a held position's facts", () => {
  const f = positionFacts({ coin: "ETH", size: 1, entry: 3_000, liquidation: 2_720, stop: 3_300 }, ETH());
  assert.equal(f.side, "long");
  assert.ok(Math.abs(f.liquidationDistancePct - 20) < 1e-9);
  assert.ok(f.fundingPerDay > 0);
  assert.ok(f.toStop > 100 && f.toStop < 105);
  assert.equal(positionFacts({ coin: "ETH", size: 0, entry: null, liquidation: null, stop: null }, ETH()), null);
});

test("ATR of hourly candles", () => {
  const c = [
    { high: 10, low: 9, close: 9.5 },
    { high: 10, low: 9, close: 9.5 },
    { high: 12, low: 9.5, close: 11 },
  ];
  assert.equal(atrOf(c), (1 + 2.5) / 2);
  assert.equal(atrOf(c.slice(0, 1)), null);
});

test("a market ticket goes stale within a tenth of its stop distance — its size is fixed in coins", () => {
  const near = { refPrice: 3000, maxDriftBps: 50, orderType: "market", entry: 3000, stop: 2980 };
  assert.equal(staleRoomBps(near), 6);
  assert.equal(isStale(near, 3014.5), true, "a 0.48 % run would lose 70 % more at the stop");
  assert.equal(isStale(near, 3001), false);
  const far = { ...near, stop: 2700 };
  assert.equal(staleRoomBps(far), 50);
  const limit = { ...near, orderType: "limit" };
  assert.equal(staleRoomBps(limit), 50, "a limit's entry does not run with the price");
});

test("a stop covers only the coins it closes — the rest is said apart, never put behind it", () => {
  const whole = positionFacts({ coin: "ETH", size: 2, entry: 3_000, liquidation: 1_800, stop: null, stops: [{ price: 3_300, size: null }] }, ETH());
  const half = positionFacts({ coin: "ETH", size: 2, entry: 3_000, liquidation: 1_800, stop: null, stops: [{ price: 3_300, size: 1 }] }, ETH());
  assert.equal(whole.unprotectedSize, 0);
  assert.equal(half.unprotectedSize, 1);
  assert.ok(Math.abs(half.toStop * 2 - whole.toStop) < 1e-6, "half the coins, half the loss to the stop");
  const two = positionFacts({ coin: "ETH", size: 2, entry: 3_000, liquidation: 1_800, stop: null, stops: [{ price: 3_200, size: 1 }, { price: 3_300, size: 1 }] }, ETH());
  assert.equal(two.unprotectedSize, 0);
});

test("a stop at or past the liquidation protects nothing — liquidation comes first", () => {
  const f = positionFacts({ coin: "ETH", size: 0.5, entry: 3_380, liquidation: 2_731.6, stop: null, stops: [{ price: 2_700, size: null }] }, ETH());
  assert.deepEqual(f.stopsPastLiquidation, [2_700]);
  assert.equal(f.unprotectedSize, 0.5);
  assert.equal(f.toStop, null);
});

test("a limit through the book: no ticket of it; the check works it at its real fill", () => {
  const m = ETH();
  const breakout = assistantTicket({ market: "ETH", side: "long", orderType: "limit", price: 3_500, sizing: { kind: "risk", riskUsd: 50, stop: 3_450 }, leverage: null, takeProfit: null, horizonHours: null, maxDriftBps: null }, m, { available: 10_000, holding: null });
  assert.notEqual(breakout.problem, null, "the stop sits above the price it would fill at");
  const fine = assistantTicket({ market: "ETH", side: "long", orderType: "limit", price: 3_500, sizing: { kind: "risk", riskUsd: 50, stop: 3_300 }, leverage: null, takeProfit: null, horizonHours: null, maxDriftBps: null }, m, { available: 10_000, holding: null });
  /* No ticket of a limit through the book: it would fill at the book, not at the price said. */
  assert.equal(fine.problem, "LIMIT_THROUGH_BOOK");
  assert.equal(fine.fillsNow, true);
  /* «Check my trade» still says what it would do: at the book. */
  const check = checkTrade({ market: "ETH", side: "long", orderType: "limit", price: 3_500, sizing: { kind: "risk", riskUsd: 50, stop: 3_300 }, leverage: null, takeProfit: null, horizonHours: null, maxDriftBps: null }, m, { available: 10_000, holding: null });
  assert.ok(check.entry < 3_420, `entry at the book, ${check.entry}`);
});

test("a trailing stop not yet armed protects nothing — it arms only in profit; an armed one counts", () => {
  const unread = positionFacts({ coin: "ETH", size: 0.5, entry: 3_380, liquidation: 2_731.6, stop: null, stops: [{ price: null, size: null, trailing: true }] }, ETH());
  assert.equal(unread.unprotectedSize, 0.5);
  assert.deepEqual(unread.trailingUnarmed, [null]);
  const inProfit = positionFacts({ coin: "ETH", size: 0.5, entry: 3_380, liquidation: 2_731.6, stop: null, stops: [{ price: 3_600, size: null, trailing: true }] }, ETH());
  assert.equal(inProfit.unprotectedSize, 0.5, "activation at 3,600, above the price: not armed");
  const live = positionFacts({ coin: "ETH", size: 0.5, entry: 3_380, liquidation: 2_731.6, stop: null, stops: [{ price: 3_300, size: null, trailing: true }] }, ETH());
  assert.equal(live.unprotectedSize, 0);
});

test("stops split across orders close the position exactly — no float residue said as «unprotected»", () => {
  const split = (stops) => positionFacts({ coin: "ETH", size: 1, entry: 3_380, liquidation: 2_000, stop: null, stops }, ETH());
  assert.equal(split([{ price: 3_250, size: 0.7 }, { price: 3_200, size: 0.3 }]).unprotectedSize, 0);
  assert.equal(positionFacts({ coin: "ETH", size: 0.9, entry: 3_380, liquidation: 2_000, stop: null, stops: [{ price: 3_250, size: 0.3 }, { price: 3_250, size: 0.3 }, { price: 3_250, size: 0.3 }] }, ETH()).unprotectedSize, 0);
  /* A stop above the entry locks in a profit, said as such. */
  const locked = positionFacts({ coin: "ETH", size: 1, entry: 3_380, liquidation: 2_000, stop: null, stops: [{ price: 3_400, size: null }] }, ETH());
  assert.ok(locked.resultAtStops > 0);
});

test("a stop that is not reduce-only and larger than the position opens the other way when it fires", () => {
  const f = positionFacts({ coin: "ETH", size: 0.5, entry: 3_380, liquidation: 2_000, stop: null, stops: [{ price: 3_250, size: 1, reduceOnly: false }] }, ETH());
  assert.equal(f.unprotectedSize, 0);
  assert.deepEqual(f.flips, [{ price: 3_250, size: 0.5 }]);
  const two = positionFacts({ coin: "ETH", size: 0.5, entry: 3_380, liquidation: 2_000, stop: null, stops: [{ price: 3_250, size: 0.5, reduceOnly: false }, { price: 3_200, size: 0.5, reduceOnly: false }] }, ETH());
  assert.deepEqual(two.flips, [{ price: 3_200, size: 0.5 }]);
  const safe = positionFacts({ coin: "ETH", size: 0.5, entry: 3_380, liquidation: 2_000, stop: null, stops: [{ price: 3_250, size: 1, reduceOnly: true }] }, ETH());
  assert.deepEqual(safe.flips, []);
});

test("the stop's walk through a thin book is in the risk — and a book that cannot hold the exit refuses a limit too", () => {
  const thin = (per) => ({ ...ETH(), bids: Array.from({ length: 20 }, (_, i) => ({ price: 3_399.5 - i * 0.5, size: per })), asks: Array.from({ length: 20 }, (_, i) => ({ price: 3_400.5 + i * 0.5, size: per })) });
  const limit = { ...proposal(), orderType: "limit", price: 3_390, sizing: { kind: "risk", riskUsd: 50, stop: 3_380 } };
  const refused = assistantTicket(limit, thin(0.05), account);
  assert.equal(refused.problem, "BOOK_TOO_THIN", "a book that cannot hold the stop's exit");
  const held = assistantTicket(limit, thin(2), account);
  assert.ok(held.exitSlippageBps !== null && held.exitSlippageBps > 0, `exit ${held.exitSlippageBps}`);
  assert.ok(held.atRisk <= 50 + 1e-6, `the risk the person set holds with the walk in it: ${held.atRisk}`);
});

test("«Check my ETH» walks the stops' coins through the book too", () => {
  const thick = { ...ETH(), bids: Array.from({ length: 20 }, (_, i) => ({ price: 3_399.5 - i * 0.5, size: 100 })), asks: ETH().asks };
  const thin = { ...thick, bids: Array.from({ length: 20 }, (_, i) => ({ price: 3_399.5 - i * 5, size: 0.05 })) };
  const pos = { coin: "ETH", size: 0.5, entry: 3_300, liquidation: 2_700, stop: null, stops: [{ price: 3_250, size: null, trailing: false, reduceOnly: true }] };
  const a = positionFacts(pos, thick);
  const b = positionFacts(pos, thin);
  assert.ok(b.toStop > a.toStop, `${b.toStop} > ${a.toStop}`);
});
