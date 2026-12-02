import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { parseMarkets } from "../../engine/info.ts";
import { HYPERLIQUID_BASE_TAKER_RATE, wirePrice } from "../../engine/market.ts";
import { centUp, SIMPLE, simpleCounted } from "../../engine/simple.ts";
import { HYPERLIQUID_BASE_MAKER_RATE, ryntraTenthsFor } from "../../engine/ticket.ts";
import { LIVE_LOCALES } from "../../i18n/config.ts";
import { DICTIONARIES, en } from "../../i18n/messages/index.ts";
import { EARNINGS } from "../calendar/earnings.ts";
import { eventsFor } from "../calendar/events.ts";
import { nyMoment } from "../calendar/sessions.ts";
import { hoursOf } from "../simple/hours.ts";
import { FORM_DEFAULT, honestLine, marginOf, requestOf, tradeLeverage } from "./form.ts";
import { orderFullPrice, usdUp } from "./full-price.ts";
import { simpleCount } from "./simple.ts";
import { guardPlace } from "./tools/guard.ts";
import { hyperliquidRateOn, quoteOrder } from "./tools/quote.ts";

/**
 * The simple ticket's three lines held to the professional ticket's own (as `landing-desk.test.mjs` holds the
 * hero desk): the same amount typed into the professional ticket — Market, margin, 1×, isolated — is quoted here the way
 * `components/trading/Ticket.tsx` quotes it, and the simple ticket's figures are that ticket's. The most it can lose is
 * the professional ticket's «at risk» (the margin) and its «All-in»; what it pays is its «All-in»; the dearer side of
 * the two, never under either. The exchange's hours are the calendar's own closure, the one the ticket's event line says.
 */

const [PLAIN] = parseMarkets([{ universe: [{ name: "xyz:NVDA", szDecimals: 3, maxLeverage: 10 }] }, [{ markPx: "180.05", midPx: "180.05", oraclePx: "180.04", funding: "0.0000125", openInterest: "1", prevDayPx: "1", dayNtlVlm: "1" }]]);
const GROWTH = { ...PLAIN, growth: true };
const [BTC] = parseMarkets([{ universe: [{ name: "BTC", szDecimals: 5, maxLeverage: 40 }] }, [{ markPx: "100000", midPx: "100000", oraclePx: "100000", funding: "0.0000125", openInterest: "1", prevDayPx: "1", dayNtlVlm: "1" }]]);

/** A book around a middle: ten levels a side, deeper further out, so a larger order walks it. */
function bookAround(mid, tick, size) {
  const bids = [];
  const asks = [];
  for (let i = 0; i < 10; i += 1) {
    bids.push({ price: Number((mid - tick * (i + 0.5)).toFixed(6)), size: size * (i + 1) });
    asks.push({ price: Number((mid + tick * (i + 0.5)).toFixed(6)), size: size * (i + 1) });
  }
  return { bids, asks };
}

const RATES = { taker: null, maker: null, builderRides: true };
const NOW = Date.parse("2026-11-06T12:00:00Z");

/** The professional ticket's quote of the same order, as `Ticket.tsx` counts it before a wallet. */
function proTicket(market, book, amount, side) {
  const form = { ...FORM_DEFAULT, kind: "market", unit: "margin", amount, leverage: 1, margin: "isolated" };
  const request = requestOf(form, market.coin, side, tradeLeverage(form, market, null), marginOf(form, market, null));
  const quote = quoteOrder({ request, market, account: null, rates: RATES, book });
  const growth = market.growth === true;
  const fullRates = {
    takerRate: hyperliquidRateOn(HYPERLIQUID_BASE_TAKER_RATE, market),
    makerRate: hyperliquidRateOn(HYPERLIQUID_BASE_MAKER_RATE, market),
    rxnRate: ryntraTenthsFor("market", "Ioc", growth) / 100_000,
    rxnMarketRate: ryntraTenthsFor("market", "Ioc", growth) / 100_000,
  };
  const full = orderFullPrice({ side, coins: quote.ticket.sizeNumber, orderMid: market.mid ?? market.mark, szDecimals: market.szDecimals, type: "market" }, book, fullRates);
  return { request, quote, full, line: honestLine(quote) };
}

for (const [name, market, book] of [
  ["xyz:NVDA", PLAIN, bookAround(180.05, 0.02, 3)],
  ["xyz:NVDA in growth mode", GROWTH, bookAround(180.05, 0.02, 3)],
  ["BTC", BTC, bookAround(100_000, 1, 0.02)],
]) {
  for (const amount of [...SIMPLE.amounts.map(String), "1234.56"]) {
    test(`${name}, $${amount}: the simple ticket's lines are the professional ticket's`, () => {
      const simple = simpleCount({ amount, coin: market.coin, market, account: null, rates: RATES, builderCounted: true, book, now: NOW });
      const pro = { long: proTicket(market, book, amount, "long"), short: proTicket(market, book, amount, "short") };
      for (const side of ["long", "short"]) {
        // What a button sends is what the professional ticket would send for the same fields.
        assert.deepEqual(simple[side].request, pro[side].request, `${side}: the request`);
        assert.equal(pro[side].request.leverage, SIMPLE.leverage);
        assert.equal(pro[side].request.margin, "isolated");
        assert.equal(simple[side].quote.ticket.size, pro[side].quote.ticket.size, `${side}: the size`);
        // Isolated: what is at risk is the margin put up — at 1×, the order's whole value.
        assert.equal(pro[side].quote.atRisk.kind, "margin");
        assert.ok(pro[side].full.ok, `${side}: priced on the book`);
      }
      const allIn = Math.max(pro.long.full.allInUsd, pro.short.full.allInUsd);
      const lose = Math.max(pro.long.quote.ticket.margin + pro.long.full.allInUsd, pro.short.quote.ticket.margin + pro.short.full.allInUsd);
      // Line 2 — «You pay»: the professional ticket's «All-in», the dearer side, up to the cent.
      assert.equal(simple.lines.pay, centUp(allIn));
      assert.ok(simple.lines.pay >= allIn && simple.lines.pay - allIn < 0.01);
      // Line 1 — «Most you can lose»: the margin the professional ticket puts up and its «All-in» (fees and depth) —
      // never under its own «At risk», which counts the margin and the fees.
      assert.equal(simple.lines.lose, centUp(lose));
      assert.ok(simple.lines.lose >= lose && simple.lines.lose - lose < 0.01);
      // Never under what the professional ticket shows in its own words.
      const shown = Number(usdUp(allIn).replace(/[^0-9.]/g, ""));
      assert.ok(simple.lines.pay + 1e-9 >= shown - 0.001, `pay ${simple.lines.pay} vs the ticket's ${usdUp(allIn)}`);
      for (const side of ["long", "short"]) assert.ok(simple.lines.lose + 1e-9 >= pro[side].quote.atRisk.usd, `${side}: at risk ${pro[side].line.risk}`);
    });
  }
}

for (const [name, market, book] of [
  ["xyz:NVDA", PLAIN, bookAround(180.05, 0.02, 3)],
  ["BTC", BTC, bookAround(100_000, 1, 0.02)],
]) {
  for (const amount of SIMPLE.amounts.map(String)) {
    test(`${name}, $${amount}: the ticket says the Guard exactly where \`guardPlace\` would place it`, () => {
      const count = simpleCount({ amount, coin: market.coin, market, account: null, rates: RATES, builderCounted: true, book, now: NOW });
      assert.deepEqual(count.stands, [{ side: "long", guard: false }, { side: "short", guard: true }]);
      // The liquidation as the venue can state it: a long at 1× works out to zero, give or take a float's dust.
      const stated = (price) => (price === null ? null : Number(wirePrice(price, market.szDecimals)));
      const placed = (side) => {
        const { ticket } = count[side].quote;
        return guardPlace({ side, entry: ticket.entry, liquidation: stated(ticket.liquidationPrice), mark: market.mark, szDecimals: market.szDecimals });
      };
      // «Buy NVDA $50»: no liquidation price, nothing placed, and the ticket does not say a Guard stands.
      assert.equal(placed("long").problem, "NO_LIQUIDATION");
      assert.equal(placed("long").trigger, null);
      // The short: a liquidation above the price, a stop ahead of it.
      assert.equal(placed("short").problem, null);
      assert.ok(placed("short").trigger > market.mark && placed("short").trigger < count.short.quote.ticket.liquidationPrice);
    });
  }
}

test("the words: no Guard where none stands, in every language; the Guard's own only on its side", () => {
  assert.match(en.simple.lines.noLiquidation, /no liquidation price/);
  for (const locale of LIVE_LOCALES) {
    const { simple } = DICTIONARIES[locale];
    assert.doesNotMatch(simple.noLiquidation, /Guard/, locale);
    assert.doesNotMatch(simple.lines.noLiquidation, /Guard/, locale);
    assert.doesNotMatch(simple.lines.loseAbout, /Guard/, `${locale}: the bound holds on either side, the Guard does not`);
    assert.match(simple.lines.guardAbout, /Guard/, locale);
  }
});

test("a button opens on lines counted, live and in practice; what the ticket counts is the engine's", () => {
  // The book's feed stopped: the order itself is fine and only its lines wait, so the quote alone would let it through.
  const stale = simpleCount({ amount: "50", coin: PLAIN.coin, market: PLAIN, account: null, rates: RATES, builderCounted: true, book: { ...bookAround(180.05, 0.02, 3), time: NOW - 31_000 }, now: NOW });
  assert.equal(stale.long.quote.problem, null);
  assert.equal(simpleCounted(stale.lines), false);
  const seen = simpleCount({ amount: "50", coin: PLAIN.coin, market: PLAIN, account: null, rates: RATES, builderCounted: true, book: bookAround(180.05, 0.02, 3), now: NOW });
  assert.equal(simpleCounted(seen.lines), true);
  const source = (path) => readFileSync(new URL(`../../components/${path}`, import.meta.url), "utf8");
  assert.match(source("trading/SimpleView.tsx"), /const ready = simpleCounted\(count\.lines\) &&/);
  const practice = source("practice/PracticeSimple.tsx");
  assert.match(practice, /const ready = simpleCounted\(lines\) &&/);
  assert.doesNotMatch(practice, /10_000|Math\.abs\(held\) \*/, "the paper cost and the closing value are the engine's");
  assert.doesNotMatch(source("simple/SimpleTicket.tsx"), /=== 'short'\s*\?|liquidat(es|ion)Price/, "the drawing says what the engine decided");
});

test("$10 at 1× is cut under the venue's minimum: no line, and the professional ticket's own refusal", () => {
  const ten = simpleCount({ amount: "10", coin: PLAIN.coin, market: PLAIN, account: null, rates: RATES, builderCounted: true, book: bookAround(180.05, 0.02, 3), now: NOW });
  assert.equal(ten.long.quote.problem, "BELOW_MINIMUM");
  assert.equal(proTicket(PLAIN, bookAround(180.05, 0.02, 3), "10", "long").quote.problem, "BELOW_MINIMUM");
  assert.deepEqual(ten.lines, { lose: null, pay: null });
});

test("before an amount, and with the book not read: no figure is said", () => {
  const none = simpleCount({ amount: "", coin: PLAIN.coin, market: PLAIN, account: null, rates: RATES, builderCounted: true, book: bookAround(180.05, 0.02, 3), now: NOW });
  assert.deepEqual(none.lines, { lose: null, pay: null });
  const blind = simpleCount({ amount: "50", coin: PLAIN.coin, market: PLAIN, account: null, rates: RATES, builderCounted: true, book: null, now: NOW });
  assert.deepEqual(blind.lines, { lose: null, pay: null });
  const stale = simpleCount({ amount: "50", coin: PLAIN.coin, market: PLAIN, account: null, rates: RATES, builderCounted: true, book: { ...bookAround(180.05, 0.02, 3), time: NOW - 31_000 }, now: NOW });
  assert.deepEqual(stale.lines, { lose: null, pay: null }, "a book the feed stopped is not priced, as in the professional ticket");
});

const account = (size, leverage) => ({ accountValue: 1000, withdrawable: 900, crossValue: 1000, crossMaintenance: 0, positions: [{ coin: PLAIN.coin, size, entry: 180, value: Math.abs(size) * 180, pnl: 0, liquidation: null, margin: 50, leverage, roe: 0, fundingPaid: 0 }] });

test("a position held at 1× isolated: the other side's button closes it whole, reduce-only, at its size", () => {
  const held = simpleCount({ amount: "50", coin: PLAIN.coin, market: PLAIN, account: account(0.278, { type: "isolated", value: 1 }), rates: RATES, builderCounted: true, book: bookAround(180.05, 0.02, 3), now: NOW });
  assert.equal(held.heldElse, null);
  assert.ok(held.close);
  assert.equal(held.close.request.side, "short");
  assert.equal(held.close.request.reduceOnly, true);
  assert.deepEqual(held.close.request.size, { coins: 0.278 });
  assert.ok(Math.abs(held.close.usd - 0.278 * 180.05) < 1e-9);
});

test("a position held at other terms is the professional ticket's: the simple one says so and closes nothing", () => {
  const held = simpleCount({ amount: "50", coin: PLAIN.coin, market: PLAIN, account: account(-2, { type: "cross", value: 5 }), rates: RATES, builderCounted: true, book: bookAround(180.05, 0.02, 3), now: NOW });
  assert.deepEqual(held.heldElse, { leverage: 5, margin: "cross" });
  assert.equal(held.close, null);
});

test("line 3 — the exchange shut: the same closure the ticket's calendar line says, until the same open", () => {
  const read = { ...EARNINGS, fetchedAt: "2026-11-05T00:00:00.000Z", us: [...new Set([...EARNINGS.us, "NVDA"])] };
  for (const [date, time] of [["2026-11-07", "12:00"], ["2026-11-04", "21:00"], ["2026-11-09", "06:00"]]) {
    const now = nyMoment(date, time);
    const hours = hoursOf("xyz:NVDA", "stocks", now, read);
    assert.ok(hours && !hours.open, `${date} ${time}: shut`);
    const closure = eventsFor({ coin: "xyz:NVDA", cls: "stocks", now }, read).find((e) => e.kind === "closed" && e.at <= now && (e.until ?? 0) > now);
    assert.ok(closure, "the calendar's closure under way");
    assert.equal(hours.until, closure.until, "until the same open");
  }
  const open = nyMoment("2026-11-05", "11:00");
  assert.equal(hoursOf("xyz:NVDA", "stocks", open, read)?.open, true);
  assert.equal(eventsFor({ coin: "xyz:NVDA", cls: "stocks", now: open }, read).some((e) => e.kind === "closed" && e.at <= open), false, "open: no closure under way");
  assert.equal(hoursOf("xyz:NVDA", "stocks", open, { ...read, fetchedAt: "2026-08-01T00:00:00.000Z" }), null, "no fresh hours, no third line");
});

test("a plan put in the simple ticket sends its stop and take with its own side only; without one, as always", () => {
  const book = { ...bookAround(100000, 1, 0.5), time: NOW };
  const plain = simpleCount({ amount: "95", coin: BTC.coin, market: BTC, account: null, rates: RATES, builderCounted: true, book, now: NOW });
  assert.equal(plain.long.request.sl, null);
  assert.equal(plain.long.request.tp, null);
  assert.deepEqual(simpleCount({ amount: "95", coin: BTC.coin, market: BTC, account: null, rates: RATES, builderCounted: true, book, now: NOW, exits: null }), plain, "no exits: the count as before");
  const planned = simpleCount({ amount: "95", coin: BTC.coin, market: BTC, account: null, rates: RATES, builderCounted: true, book, now: NOW, exits: { side: "long", sl: 98000, tp: 106000 } });
  assert.equal(planned.long.request.sl, 98000);
  assert.equal(planned.long.request.tp, 106000);
  assert.equal(planned.long.quote.problem, null, "a stop under the price and a take above it: the order stands");
  assert.equal(planned.long.quote.atRisk.kind, "stop", "the order's own quote: at risk to its stop");
  assert.deepEqual(planned.lines, plain.lines, "the lines stay the margin's: a stop is not a guarantee — a gap can pass it");
  assert.equal(simpleCounted(planned.lines), true, "the buttons stand");
  assert.deepEqual(planned.short, plain.short, "the other side's button sends what it always sent");
  const guarded = simpleCount({ amount: "95", coin: BTC.coin, market: BTC, account: null, rates: RATES, builderCounted: true, book, now: NOW, exits: { side: "short", sl: null, tp: null } });
  assert.deepEqual(guarded, plain, "a plan whose stop is Guard's and with no take: nothing rides");
});
