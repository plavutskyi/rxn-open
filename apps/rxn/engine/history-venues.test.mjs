import assert from "node:assert/strict";
import test from "node:test";

import { HOUR_MS } from "./funding.ts";
import {
  FUNDING_VENUES,
  VENUE_FACTS,
  hourlyOf,
  matchMarkets,
  parseBinanceCurrent,
  parseBinanceIntervals,
  parseBinanceSettled,
  parseBybitCurrent,
  parseBybitSettled,
  parseDydxCurrent,
  parseDydxSettled,
  parseHyperliquidCurrent,
  parseHyperliquidSettled,
  parseOkxCurrent,
  parseOkxSettled,
  symbolCandidates,
  withIntervals,
} from "./history-venues.ts";

const H = HOUR_MS;
const AT = 1792051200000; /* 15.10 00:00 UTC */

/* The answers below are cut from the venues' live answers of 15.10. */

test("every venue's settled rates: each in its hour, ascending, another market's rows left out", () => {
  assert.deepEqual(parseHyperliquidSettled([{ coin: "BTC", fundingRate: "0.0000098415", premium: "-0.0003", time: AT + 3 * H + 19 }, { coin: "BTC", fundingRate: "0.0000125", premium: "0", time: AT + 2 * H + 61 }, { coin: "ETH", fundingRate: "0.1", time: AT }], "BTC"), [
    { time: AT + 2 * H, rate: 0.0000125 },
    { time: AT + 3 * H, rate: 0.0000098415 },
  ]);
  assert.deepEqual(parseBinanceSettled([{ symbol: "BTCUSDT", fundingTime: AT, fundingRate: "0.00006617", markPrice: "81492.97", rateType: "Regular" }, { symbol: "BTCUSDT", fundingTime: AT + 8 * H + 4, fundingRate: "0.00001828" }], "BTCUSDT"), [
    { time: AT, rate: 0.00006617 },
    { time: AT + 8 * H, rate: 0.00001828 },
  ]);
  assert.deepEqual(parseBybitSettled({ retCode: 0, result: { list: [{ symbol: "BTCUSDT", fundingRate: "0.00005806", fundingRateTimestamp: String(AT + 8 * H) }, { symbol: "BTCUSDT", fundingRate: "0.00005738", fundingRateTimestamp: String(AT) }] } }, "BTCUSDT"), [
    { time: AT, rate: 0.00005738 },
    { time: AT + 8 * H, rate: 0.00005806 },
  ]);
  assert.deepEqual(
    parseOkxSettled({ code: "0", data: [{ fundingRate: "0.0000257", realizedRate: "0.0000257859748836", fundingTime: String(AT + 8 * H), instId: "BTC-USDT-SWAP" }, { fundingRate: "0.0000529366889594", fundingTime: String(AT), instId: "BTC-USDT-SWAP" }] }, "BTC-USDT-SWAP"),
    [
      { time: AT, rate: 0.0000529366889594 },
      { time: AT + 8 * H, rate: 0.0000257859748836 },
    ],
  );
  assert.deepEqual(parseDydxSettled({ historicalFunding: [{ ticker: "ETH-USD", rate: "-0.00000025", price: "2451.26", effectiveAt: new Date(AT + H + 490).toISOString() }, { ticker: "ETH-USD", rate: "0", effectiveAt: new Date(AT + 427).toISOString() }] }, "ETH-USD"), [
    { time: AT, rate: 0 },
    { time: AT + H, rate: -0.00000025 },
  ]);
});

test("an answer of another shape is null — never an empty history that would read as «nothing paid»", () => {
  assert.equal(parseHyperliquidSettled({ error: "x" }, "BTC"), null);
  assert.equal(parseBinanceSettled({ code: -1121, msg: "Invalid symbol." }, "BTCUSDT"), null);
  assert.equal(parseBybitSettled({ retCode: 10001, retMsg: "params error", result: {} }, "BTCUSDT"), null);
  assert.equal(parseOkxSettled({ code: "51001", msg: "Instrument ID does not exist", data: [] }, "X-USDT-SWAP"), null);
  assert.equal(parseDydxSettled({ errors: [{ msg: "Internal Server Error" }] }, "BTC-USD"), null);
  /* Rows without a rate or a time are dropped, not zeroed. */
  assert.deepEqual(parseBinanceSettled([{ symbol: "BTCUSDT", fundingTime: AT, fundingRate: "" }, { symbol: "BTCUSDT", fundingTime: null, fundingRate: "0.0001" }], "BTCUSDT"), []);
});

test("each settled rate keeps the interval it paid for: 8 h, a switch to 4 h, a missing row is no interval", () => {
  const rows = [0, 8, 16, 20, 24, 28, 40].map((hours, i) => ({ time: AT + hours * H, rate: 0.0001 * (i + 1) }));
  assert.deepEqual(
    withIntervals(rows, 4).map((row) => row.intervalHours),
    /* 28 → 40 is twelve hours: rows are missing, so the rate keeps the 4 h before it. */
    [8, 8, 8, 4, 4, 4, 4],
  );
  /* One row alone: the market's interval now. */
  assert.deepEqual(withIntervals([{ time: AT, rate: 0.0001 }], 4), [{ time: AT, rate: 0.0001, intervalHours: 4 }]);
  /* Venues that always pay hourly are never guessed. */
  assert.deepEqual(withIntervals([{ time: AT, rate: 1 }, { time: AT + 5 * H, rate: 2 }], 1, true).map((row) => row.intervalHours), [1, 1]);
  assert.equal(hourlyOf({ rate: 0.0001, intervalHours: 8 }), 0.0000125);
});

test("current rates of every market, with the interval each pays at; dated contracts and odd intervals left out", () => {
  const intervals = parseBinanceIntervals([{ symbol: "GTCUSDT", fundingIntervalHours: 4 }, { symbol: "ODDUSDT", fundingIntervalHours: 3 }]);
  assert.deepEqual([...intervals], [["GTCUSDT", 4]]);
  assert.deepEqual(
    parseBinanceCurrent(
      [
        { symbol: "GTCUSDT", markPrice: "0.21", lastFundingRate: "0.00005000", nextFundingTime: AT + 4 * H },
        { symbol: "BTCUSDT", markPrice: "81000", lastFundingRate: "0.0001", nextFundingTime: AT + 8 * H },
        { symbol: "BTCUSDT_261226", markPrice: "82000", lastFundingRate: "", nextFundingTime: 0 },
      ],
      intervals,
    ),
    [
      { symbol: "GTCUSDT", rate: 0.00005, intervalHours: 4, next: AT + 4 * H, price: 0.21 },
      { symbol: "BTCUSDT", rate: 0.0001, intervalHours: 8, next: AT + 8 * H, price: 81000 },
    ],
  );
  assert.deepEqual(parseBybitCurrent({ retCode: 0, result: { list: [{ symbol: "BTCUSDT", fundingRate: "0.00006568", nextFundingTime: String(AT), fundingIntervalHour: "8", markPrice: "81000" }, { symbol: "BTC-26DEC26", fundingRate: "", fundingIntervalHour: "" }] } }), [
    { symbol: "BTCUSDT", rate: 0.00006568, intervalHours: 8, next: AT, price: 81000 },
  ]);
  assert.deepEqual(
    parseOkxCurrent({ code: "0", data: [{ instId: "CHIP-USDT-SWAP", fundingRate: "0.00005", fundingTime: String(AT + 4 * H), nextFundingTime: String(AT + 8 * H) }, { instId: "BTC-USD-SWAP", fundingRate: "0.0001", fundingTime: String(AT), nextFundingTime: String(AT + 8 * H) }] }, { code: "0", data: [{ instId: "CHIP-USDT-SWAP", markPx: "0.031" }] }),
    [{ symbol: "CHIP-USDT-SWAP", rate: 0.00005, intervalHours: 4, next: AT + 4 * H, price: 0.031 }],
  );
  assert.deepEqual(parseDydxCurrent({ markets: { "BTC-USD": { ticker: "BTC-USD", status: "ACTIVE", nextFundingRate: "0.00000000925925925926", oraclePrice: "82007.42" }, "LUNA-USD": { ticker: "LUNA-USD", status: "FINAL_SETTLEMENT", nextFundingRate: "0" } } }, AT + 20 * 60_000), [
    { symbol: "BTC-USD", rate: 0.00000000925925925926, intervalHours: 1, next: AT + H, price: 82007.42 },
  ]);
  assert.deepEqual(parseHyperliquidCurrent([{ universe: [{ name: "BTC" }, { name: "MATIC", isDelisted: true }] }, [{ funding: "0.0000125", markPx: "81000" }, { funding: "0", markPx: "0.2" }]], AT + 5), [
    { coin: "BTC", symbol: "BTC", rate: 0.0000125, intervalHours: 1, next: AT + H, price: 81000 },
  ]);
});

test("a market is matched by name and price: kPEPE is a thousand PEPE; a namesake at another price is another asset", () => {
  assert.deepEqual(symbolCandidates("binance", "kPEPE"), [{ symbol: "1000PEPEUSDT", scale: 1 }, { symbol: "PEPEUSDT", scale: 1000 }]);
  assert.deepEqual(symbolCandidates("okx", "kPEPE"), [{ symbol: "PEPE-USDT-SWAP", scale: 1000 }]);
  assert.deepEqual(symbolCandidates("dydx", "BTC"), [{ symbol: "BTC-USD", scale: 1 }]);
  const marks = new Map([["BTC", 81000], ["kPEPE", 0.0102], ["TST", 0.05], ["NOPRICE", 2]]);
  const listed = (rows) => rows.map(([symbol, price]) => ({ symbol, rate: 0.0001, intervalHours: 8, next: null, price }));
  assert.deepEqual(
    [...matchMarkets("binance", marks, listed([["BTCUSDT", 80950], ["1000PEPEUSDT", 0.0101], ["TSTUSDT", 1.9], ["NOPRICEUSDT", null]]))],
    [
      ["BTC", { symbol: "BTCUSDT", scale: 1 }],
      ["kPEPE", { symbol: "1000PEPEUSDT", scale: 1 }],
    ],
  );
  assert.deepEqual([...matchMarkets("okx", marks, listed([["PEPE-USDT-SWAP", 0.0000102]]))], [["kPEPE", { symbol: "PEPE-USDT-SWAP", scale: 1000 }]]);
});

test("every venue has its first-tier fees, as fractions", () => {
  for (const venue of FUNDING_VENUES) {
    const facts = VENUE_FACTS[venue];
    assert.ok(facts.taker > 0 && facts.taker < 0.002, venue);
    assert.ok(facts.maker >= 0 && facts.maker <= facts.taker, venue);
  }
});

test("a missing settlement is never a longer interval: the hole stays a gap, the rate keeps its interval", () => {
  const at = (hours, current, before = null) => withIntervals(hours.map((h) => ({ time: AT + h * H, rate: 0.0001 })), current, false, before).map((row) => row.intervalHours);
  /* Hourly, 02:00 missing; every 4 h, 08:00 missing. */
  assert.deepEqual(at([0, 1, 3, 4], 1), [1, 1, 1, 1]);
  assert.deepEqual(at([0, 4, 12, 16], 4), [4, 4, 4, 4]);
  /* A real change to 8 h is confirmed by the next row, or by the market's interval now on the last row. */
  assert.deepEqual(at([0, 4, 8, 16, 24], 8), [4, 4, 4, 8, 8]);
  assert.deepEqual(at([0, 4, 8, 16], 8), [4, 4, 4, 8]);
  assert.deepEqual(at([0, 4, 8, 16], 4), [4, 4, 4, 4]);
  /* Going on from the last kept row: its interval is the one before the first new row. */
  assert.deepEqual(at([16], 4, { time: AT + 8 * H, rate: 0.0001, intervalHours: 4 }), [4]);
  assert.deepEqual(at([12], 8, { time: AT + 8 * H, rate: 0.0001, intervalHours: 8 }), [4]);
  /* The second settlement missing at the very start; two misses an interval apart: still gaps, never 8 h. */
  assert.deepEqual(at([0, 8, 12, 16], 4), [4, 4, 4, 4]);
  assert.deepEqual(at([0, 4, 12, 20, 24], 4), [4, 4, 4, 4, 4]);
});
