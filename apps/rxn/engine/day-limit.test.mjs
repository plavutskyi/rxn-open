import assert from "node:assert/strict";
import test from "node:test";

import {
  DAY_STABLES,
  dayBounds,
  dayFillKey,
  dayFundingKey,
  parseDayFills,
  DAY_FILL_PAGE,
  DAY_LIMIT_BOUNDS,
  DAY_LIMIT_NONE,
  DAY_LIMIT_PROBLEMS,
  DAY_MS,
  dayLimitCheck,
  dayLimitCounts,
  dayLimitSet,
  dayLimitText,
  dayStanding,
  dayTally,
  isDayLimitProblem,
  nextPageFrom,
  parseDayLimitText,
  sameDayLimit,
  sanitizeDayLimit,
  tallyIsToday,
  tighterDayLimit,
} from "./day-limit.ts";
import { dayStart } from "./scalp.ts";

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

/* Kyiv in winter: UTC+2, `Date#getTimezoneOffset()` says −120. */
const OFFSET = -120;
const NOON = Date.UTC(2026, 10, 8, 10, 0); /* 12:00 in Kyiv */
const MIDNIGHT = Date.UTC(2026, 10, 7, 22, 0); /* 00:00 in Kyiv */

let tid = 0;
const fill = (orderId, time, closedPnl, { price = 100, size = 1, fee = 0.05, builderFee = 0.02, coin = "BTC" } = {}) => ({
  coin,
  time,
  price,
  size,
  side: "buy",
  direction: "",
  fee,
  builderFee,
  closedPnl,
  startPosition: null,
  hash: `0x${orderId}`,
  orderId,
  tradeId: ++tid,
});
const funding = (time, usdc, coin = "BTC") => ({ time, coin, usdc, size: 1, rate: 0.0001 });

test("a limit from the device or a form: empty, zero and nonsense are «no limit»; past an end, that end", () => {
  assert.deepEqual(sanitizeDayLimit(null), DAY_LIMIT_NONE);
  assert.deepEqual(sanitizeDayLimit({ lossUsd: "", volumeUsd: 0, leverage: -3 }), DAY_LIMIT_NONE);
  assert.deepEqual(sanitizeDayLimit({ lossUsd: "100", volumeUsd: 50_000, leverage: 4.6 }), { lossUsd: 100, volumeUsd: 50_000, leverage: 5 });
  assert.deepEqual(sanitizeDayLimit({ lossUsd: 0.2, volumeUsd: 3, leverage: 400 }), { lossUsd: DAY_LIMIT_BOUNDS.lossMin, volumeUsd: DAY_LIMIT_BOUNDS.volumeMin, leverage: DAY_LIMIT_BOUNDS.leverageMax }, "too strict stays strict, never dropped");
  assert.equal(sanitizeDayLimit({ lossUsd: 12.345 }).lossUsd, 12.35, "to the cent");
  assert.equal(dayLimitSet(DAY_LIMIT_NONE), false);
  assert.equal(dayLimitSet({ ...DAY_LIMIT_NONE, leverage: 3 }), true);
  assert.equal(dayLimitCounts({ ...DAY_LIMIT_NONE, leverage: 3 }), false, "leverage alone needs no fills");
  assert.equal(dayLimitCounts({ ...DAY_LIMIT_NONE, volumeUsd: 1_000 }), true);
});

test("the line an agent's configuration carries reads back to the same limit; a word it does not know is never «none»", () => {
  const limit = { lossUsd: 100, volumeUsd: 50_000, leverage: 5 };
  assert.equal(dayLimitText(limit), "loss=100,volume=50000,leverage=5");
  assert.deepEqual(parseDayLimitText(dayLimitText(limit)), limit);
  assert.equal(dayLimitText(DAY_LIMIT_NONE), "off");
  for (const none of [undefined, null, "", "  ", "off", "OFF", "none"]) assert.deepEqual(parseDayLimitText(none), DAY_LIMIT_NONE, String(none));
  assert.deepEqual(parseDayLimitText(" Loss: 250.5 , leverage=3 "), { lossUsd: 250.5, volumeUsd: null, leverage: 3 });
  for (const bad of ["loss", "loss=", "loss=abc", "loss=-5", "loss=0", "risk=100", "loss=100,loss=200", "loss=100;volume=5", "100"]) assert.equal(parseDayLimitText(bad), null, bad);
});

test("the day from local midnight: closed results less both fees plus funding, the value of every fill, on every dex, once", () => {
  assert.equal(dayStart(NOON, OFFSET), MIDNIGHT);
  const fills = [
    fill(1, MIDNIGHT - 1, -500, { size: 10 }), // yesterday: not today's
    fill(2, MIDNIGHT + 1, 0, { price: 100, size: 2 }), // opens: no result, its fees
    fill(3, MIDNIGHT + 60_000, -30, { price: 98, size: 2 }), // closes at a loss
    fill(4, MIDNIGHT + 120_000, 12, { price: 200, size: 0.5, coin: "xyz:TSLA" }), // a HIP-3 dex counts too
  ];
  const twice = [...fills, fills[2]];
  const tally = dayTally(twice, [funding(MIDNIGHT - 1, -9), funding(MIDNIGHT + 3_600_000, -1.5), funding(MIDNIGHT + 3_600_000, -1.5), funding(MIDNIGHT + 7_200_000, 0.25, "ETH")], NOON, OFFSET);
  assert.equal(tally.since, MIDNIGHT);
  assert.equal(tally.until, MIDNIGHT + DAY_MS);
  close(tally.closed, -18);
  close(tally.fees, 3 * 0.07);
  close(tally.funding, -1.25);
  close(tally.result, -18 - 0.21 - 1.25);
  close(tally.volume, 200 + 196 + 100);
  assert.equal(tally.orders, 3);
});

test("a row read twice is one row: the keys the day keeps rows by are the ones it counts by — a read that goes on from its newest row adds nothing twice", () => {
  const a = fill(1, MIDNIGHT + 1, -30);
  assert.equal(dayFillKey({ ...a }), dayFillKey(a), "the same fill read again");
  assert.notEqual(dayFillKey({ ...a, tradeId: a.tradeId + 1 }), dayFillKey(a), "another trade of the same order, the same moment");
  assert.notEqual(dayFillKey({ ...a, time: a.time + 1 }), dayFillKey(a));
  assert.equal(dayFundingKey(funding(MIDNIGHT + 3_600_000, -1)), dayFundingKey(funding(MIDNIGHT + 3_600_000, -1)));
  assert.notEqual(dayFundingKey(funding(MIDNIGHT + 3_600_000, -1)), dayFundingKey(funding(MIDNIGHT + 3_600_000, -1, "ETH")));
  /* Rows kept once by these keys count as the rows counted once by `dayTally`. */
  const read = [a, fill(2, MIDNIGHT + 2, -5)];
  const again = [read[1], { ...read[1] }, fill(3, MIDNIGHT + 2, -7)];
  const kept = new Map([...read, ...again].map((f) => [dayFillKey(f), f]));
  assert.deepEqual(dayTally([...kept.values()], [], NOON, OFFSET), dayTally([...read, ...again], [], NOON, OFFSET));
});

test("a way out always goes, whatever the day: a close, a cancel, a reduce-only order, a stop, the Guard, Panic", () => {
  const limit = { lossUsd: 50, volumeUsd: 1_000, leverage: 2 };
  const lost = dayTally([fill(1, MIDNIGHT + 1, -80, { size: 20 })], [], NOON, OFFSET);
  for (const tally of [lost, null]) {
    const out = dayLimitCheck(limit, tally, { opens: false, valueUsd: 1_000_000, leverage: 40 }, NOON);
    assert.deepEqual(out, { ok: true, problem: null, resetsAt: null });
  }
});

test("no limit: everything goes, as before with the day read or not", () => {
  for (const limit of [null, undefined, DAY_LIMIT_NONE]) assert.equal(dayLimitCheck(limit, null, { opens: true, valueUsd: 1e9, leverage: 50 }, NOON).ok, true);
});

test("after the loss limit no order that opens goes — until the next local midnight", () => {
  const limit = sanitizeDayLimit({ lossUsd: 100 });
  const before = dayTally([fill(1, MIDNIGHT + 1, -60)], [], NOON, OFFSET);
  assert.equal(dayLimitCheck(limit, before, { opens: true, valueUsd: 500 }, NOON).ok, true, "$60 lost of $100: it goes");
  const at = dayTally([fill(1, MIDNIGHT + 1, -60), fill(2, MIDNIGHT + 2, -39.86)], [], NOON, OFFSET);
  close(at.result, -100);
  const verdict = dayLimitCheck(limit, at, { opens: true, valueUsd: 10 }, NOON);
  assert.deepEqual(verdict, { ok: false, problem: "DAY_LOSS", resetsAt: MIDNIGHT + DAY_MS });
  /* Funding paid counts toward the loss as the fills do. */
  const paying = dayTally([fill(1, MIDNIGHT + 1, -95)], [funding(MIDNIGHT + 3_600_000, -5)], NOON, OFFSET);
  assert.equal(dayLimitCheck(limit, paying, { opens: true }, NOON).problem, "DAY_LOSS");
  /* A made day leaves more room: the limit is the day's net. */
  const made = dayTally([fill(1, MIDNIGHT + 1, 50), fill(2, MIDNIGHT + 2, -120)], [], NOON, OFFSET);
  assert.equal(dayLimitCheck(limit, made, { opens: true }, NOON).ok, true);
  /* Tomorrow it lifts: the same fills are yesterday's. */
  const tomorrow = MIDNIGHT + DAY_MS + 60_000;
  const sameFills = [fill(1, MIDNIGHT + 1, -60), fill(2, MIDNIGHT + 2, -39.86)];
  assert.equal(dayLimitCheck(limit, dayTally(sameFills, [], tomorrow, OFFSET), { opens: true }, tomorrow).ok, true);
});

test("the volume limit: reached, nothing that opens goes; an order that would pass it is refused, a smaller one still goes", () => {
  const limit = sanitizeDayLimit({ volumeUsd: 1_000 });
  const day = dayTally([fill(1, MIDNIGHT + 1, 0, { price: 100, size: 7 })], [], NOON, OFFSET);
  assert.equal(dayLimitCheck(limit, day, { opens: true, valueUsd: 300 }, NOON).ok, true, "$700 + $300 = $1 000: it fits");
  assert.deepEqual(dayLimitCheck(limit, day, { opens: true, valueUsd: 301 }, NOON), { ok: false, problem: "DAY_VOLUME_ORDER", resetsAt: MIDNIGHT + DAY_MS });
  assert.equal(dayLimitCheck(limit, day, { opens: true, valueUsd: null }, NOON).ok, true, "value not known: only a limit reached stops it");
  const full = dayTally([fill(1, MIDNIGHT + 1, 0, { price: 100, size: 10 })], [], NOON, OFFSET);
  assert.equal(dayLimitCheck(limit, full, { opens: true, valueUsd: 0 }, NOON).problem, "DAY_VOLUME");
  /* A close adds volume too, and still goes. */
  assert.equal(dayLimitCheck(limit, full, { opens: false, valueUsd: 1_000 }, NOON).ok, true);
});

test("the leverage ceiling: an order that opens above it is refused, with the day read or not; at it, it goes", () => {
  const limit = sanitizeDayLimit({ leverage: 5 });
  assert.deepEqual(dayLimitCheck(limit, null, { opens: true, leverage: 6 }, NOON), { ok: false, problem: "DAY_LEVERAGE", resetsAt: null });
  assert.equal(dayLimitCheck(limit, null, { opens: true, leverage: 5 }, NOON).ok, true, "leverage alone needs no fills");
  assert.equal(dayLimitCheck(limit, null, { opens: true, leverage: null }, NOON).ok, true, "an outcome share has no leverage");
  assert.equal(dayLimitCheck({ ...limit, lossUsd: 10 }, null, { opens: true, leverage: 9 }, NOON).problem, "DAY_LEVERAGE", "said before the unread day");
});

test("not read is not zero: with a loss or volume limit, an unread day or yesterday's count refuses what opens", () => {
  const limit = sanitizeDayLimit({ lossUsd: 100 });
  assert.equal(dayLimitCheck(limit, null, { opens: true }, NOON).problem, "DAY_UNREAD");
  const yesterday = dayTally([], [], NOON - DAY_MS, OFFSET);
  assert.equal(tallyIsToday(yesterday, NOON), false);
  assert.equal(dayLimitCheck(limit, yesterday, { opens: true }, NOON).problem, "DAY_UNREAD");
  assert.equal(dayLimitCheck(limit, dayTally([], [], NOON, OFFSET), { opens: true }, NOON).ok, true, "today read, nothing lost: it goes");
});

test("acceptance: after the limit no opening order from any input goes; closes, cancels and Panic go", () => {
  const limit = sanitizeDayLimit({ lossUsd: 100, volumeUsd: 100_000, leverage: 10 });
  const lost = dayTally([fill(1, MIDNIGHT + 1, -150)], [], NOON, OFFSET);
  /* What every input sends, as its tool says it (`lib/trading/tools/tools.ts`, the MCP's execute through the same tools). */
  const opening = {
    ticketMarket: { opens: true, valueUsd: 500, leverage: 3 },
    ticketLimit: { opens: true, valueUsd: 500, leverage: 3 },
    flip: { opens: true, valueUsd: 1_000, leverage: 3 },
    chaseStep: { opens: true, valueUsd: 50 },
    scale: { opens: true, valueUsd: 400, leverage: 2 },
    twap: { opens: true, valueUsd: 1_000 },
    grid: { opens: true, valueUsd: 200 },
    outcomeBuy: { opens: true, valueUsd: 20 },
    agentOrder: { opens: true, valueUsd: 300, leverage: 2 },
    moreLeverage: { opens: true, leverage: 4 },
  };
  for (const [input, action] of Object.entries(opening)) {
    const verdict = dayLimitCheck(limit, lost, action, NOON);
    assert.equal(verdict.ok, false, input);
    assert.equal(verdict.problem, "DAY_LOSS", input);
    assert.equal(verdict.resetsAt, MIDNIGHT + DAY_MS, input);
  }
  const wayOut = {
    close: { opens: false, valueUsd: 2_000 },
    partClose: { opens: false, valueUsd: 500 },
    cancel: { opens: false },
    reduceOnly: { opens: false, valueUsd: 100 },
    stop: { opens: false },
    guard: { opens: false },
    panic: { opens: false, valueUsd: 50_000 },
    outcomeSell: { opens: false, valueUsd: 30 },
  };
  for (const [input, action] of Object.entries(wayOut)) assert.equal(dayLimitCheck(limit, lost, action, NOON).ok, true, input);
});

test("the standing a person reads: what is left today, what was reached, when it lifts", () => {
  const limit = sanitizeDayLimit({ lossUsd: 100, volumeUsd: 1_000 });
  const day = dayTally([fill(1, MIDNIGHT + 1, -38, { price: 100, size: 4 })], [], NOON, OFFSET);
  const standing = dayStanding(limit, day, NOON);
  assert.equal(standing.set, true);
  assert.equal(standing.read, true);
  assert.equal(standing.reached, null);
  close(standing.lossLeft, 100 - 38.07);
  close(standing.volumeLeft, 600);
  assert.equal(standing.resetsAt, MIDNIGHT + DAY_MS);
  const lost = dayStanding(limit, dayTally([fill(1, MIDNIGHT + 1, -140)], [], NOON, OFFSET), NOON);
  assert.equal(lost.reached, "DAY_LOSS");
  assert.equal(lost.lossLeft, 0, "never below zero");
  const unread = dayStanding(limit, null, NOON);
  assert.equal(unread.read, false);
  assert.equal(unread.lossLeft, null);
  assert.equal(dayStanding(DAY_LIMIT_NONE, null, NOON).set, false);
  assert.equal(dayStanding(DAY_LIMIT_NONE, null, NOON).read, true, "nothing to read without a limit that counts");
});

test("a day's read goes on page by page while a page is full; a short page is the last", () => {
  assert.equal(nextPageFrom([{ time: 5 }, { time: 9 }], DAY_FILL_PAGE), null);
  const full = Array.from({ length: DAY_FILL_PAGE }, (_, i) => ({ time: 1_000 + i }));
  assert.equal(nextPageFrom(full, DAY_FILL_PAGE), 1_000 + DAY_FILL_PAGE - 1);
  assert.equal(nextPageFrom([], 0), null);
});

test("the codes the tools stop on are the module's own", () => {
  for (const code of DAY_LIMIT_PROBLEMS) assert.equal(isDayLimitProblem(code), true);
  assert.equal(isDayLimitProblem("NOT_ENOUGH"), false);
});

test("a limit changed: what holds today is the stricter of the old and the new, part by part — none is the loosest", () => {
  const old = { lossUsd: 100, volumeUsd: null, leverage: 5 };
  const next = { lossUsd: 200, volumeUsd: 50_000, leverage: 3 };
  assert.deepEqual(tighterDayLimit(old, next), { lossUsd: 100, volumeUsd: 50_000, leverage: 3 });
  assert.deepEqual(tighterDayLimit(old, DAY_LIMIT_NONE), old, "turned off: today it still holds");
  assert.deepEqual(tighterDayLimit(DAY_LIMIT_NONE, next), next, "a first limit holds at once");
  assert.equal(sameDayLimit(tighterDayLimit(next, old), tighterDayLimit(old, next)), true);
  assert.equal(sameDayLimit(old, next), false);
});

test("the day's fills from Hyperliquid's words: every perp dex and outcome market, a HIP-3 dex's stablecoin at $1, spot skipped, another token named", () => {
  const raw = (coin, feeToken, closedPnl, time = 5) => ({ coin, px: "100", sz: "2", side: "A", time, dir: "Close Long", closedPnl: String(closedPnl), fee: "0.1", builderFee: "0.02", feeToken, oid: time, tid: time, hash: "0x" });
  const page = parseDayFills([raw("BTC", "USDC", -10, 1), raw("xyz:TSLA", "USDC", -20, 2), raw("flx:SNDK", "USDH", -500, 3), raw("vntl:SPACEX", "USDE", 4, 4), raw("@107", "USDC", 0, 6), raw("PURR/USDC", "PURR", 0, 7), raw("abc:XAU", "HYPE", -1, 8), raw("#14731", "USDC", 2, 9)]);
  assert.deepEqual(page.fills.map((f) => f.coin), ["BTC", "xyz:TSLA", "flx:SNDK", "vntl:SPACEX", "#14731"]);
  assert.deepEqual(page.foreign, ["HYPE"], "a perp paid in another token: named, never counted as nothing");
  assert.equal(page.rows, 8, "the page as Hyperliquid sent it — spot rows too");
  assert.equal(page.newest, 9);
  close(page.fills[2].closedPnl, -500);
  close(page.fills[2].fee + page.fills[2].builderFee, 0.1);
  assert.ok(["USDC", "USDH", "USDE", "USDT0"].every((t) => DAY_STABLES.has(t)));
  assert.equal(parseDayFills({}), null);
  /* A full page of spot fills goes on to the next: the page's rows decide, not the fills it kept. */
  const spot = Array.from({ length: DAY_FILL_PAGE }, (_, i) => raw("@107", "USDC", 0, 100 + i));
  const full = parseDayFills(spot);
  assert.equal(full.fills.length, 0);
  assert.equal(nextPageFrom(full, DAY_FILL_PAGE), 100 + DAY_FILL_PAGE - 1);
});

test("the day where the clocks change: 23 hours in spring, 25 in autumn — the next real midnight, not a day of ms", () => {
  /* Kyiv: UTC+2 in winter, UTC+3 in summer; the clocks move at 01:00 UTC on the last Sunday of March and October. */
  const spring = Date.UTC(2027, 2, 28, 1);
  const autumn = Date.UTC(2027, 9, 31, 1);
  const kyiv = (at) => ((at >= spring && at < autumn) ? -180 : -120);
  const march = dayBounds(Date.UTC(2027, 2, 28, 10), kyiv);
  assert.equal(march.since, Date.UTC(2027, 2, 27, 22));
  assert.equal(march.until, Date.UTC(2027, 2, 28, 21));
  assert.equal((march.until - march.since) / 3_600_000, 23);
  const october = dayBounds(Date.UTC(2027, 9, 31, 10), kyiv);
  assert.equal((october.until - october.since) / 3_600_000, 25);
  const plain = dayBounds(NOON, OFFSET);
  assert.deepEqual(plain, { since: MIDNIGHT, until: MIDNIGHT + DAY_MS });
  const tally = dayTally([], [], Date.UTC(2027, 2, 28, 20, 30), kyiv);
  assert.equal(tally.until, Date.UTC(2027, 2, 28, 21), "the tally's day is the same");
});

test("every quarter hour of both days the clocks change, in Kyiv and in New York: the moment is inside its day, and the day starts at a local midnight", () => {
  /* Kyiv: +2 in winter, +3 in summer, moves at 01:00 UTC on 28.03 and 31.10.2027. New York: −5 / −4, at 07:00 UTC on 14.03 and 06:00 UTC on 07.11.2027. */
  const zones = [
    { name: "Kyiv", at: (t) => (t >= Date.UTC(2027, 2, 28, 1) && t < Date.UTC(2027, 9, 31, 1) ? -180 : -120), days: [Date.UTC(2027, 2, 27, 18), Date.UTC(2027, 9, 30, 18)], lengths: [23, 25] },
    { name: "New York", at: (t) => (t >= Date.UTC(2027, 2, 14, 7) && t < Date.UTC(2027, 10, 7, 6) ? 240 : 300), days: [Date.UTC(2027, 2, 14, 2), Date.UTC(2027, 10, 7, 2)], lengths: [23, 25] },
  ];
  for (const zone of zones) {
    zone.days.forEach((from, i) => {
      const lengths = new Set();
      for (let t = from; t < from + 30 * 3_600_000; t += 15 * 60_000) {
        const { since, until } = dayBounds(t, zone.at);
        assert.ok(since <= t && t < until, `${zone.name} ${new Date(t).toISOString()}: inside its day`);
        /* Local midnight: the moment's local clock at `since`, by the offset of `since`, reads 00:00. */
        assert.equal(((since - zone.at(since) * 60_000) % DAY_MS + DAY_MS) % DAY_MS, 0, `${zone.name} ${new Date(t).toISOString()}: starts at local midnight`);
        assert.equal(((until - zone.at(until) * 60_000) % DAY_MS + DAY_MS) % DAY_MS, 0, `${zone.name} ${new Date(t).toISOString()}: ends at local midnight`);
        lengths.add((until - since) / 3_600_000);
      }
      assert.ok(lengths.has(zone.lengths[i]), `${zone.name}: a day of ${zone.lengths[i]} hours (${[...lengths]})`);
    });
  }
  /* A case: Kyiv, 31.10.2027 at 23:30 local (21:30 UTC) is still the day that began at 00:00 local, 30.10 21:00 UTC. */
  const kyiv = zones[0].at;
  assert.deepEqual(dayBounds(Date.UTC(2027, 9, 31, 21, 30), kyiv), { since: Date.UTC(2027, 9, 30, 21), until: Date.UTC(2027, 9, 31, 22) });
});

/* A zone's clock as this machine's `Intl` keeps it: the offset `Date#getTimezoneOffset()` would give at a moment there, and the local date. */
function zoneClock(zone) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const parts = new Map();
  const at = (t) => {
    const minute = Math.floor(t / 60_000);
    let p = parts.get(minute);
    if (!p) {
      p = Object.fromEntries(format.formatToParts(new Date(minute * 60_000)).map((x) => [x.type, Number(x.value)]));
      parts.set(minute, p);
    }
    return p;
  };
  return {
    offset: (t) => Math.round((Math.floor(t / 60_000) * 60_000 - Date.UTC(at(t).year, at(t).month - 1, at(t).day, at(t).hour, at(t).minute, at(t).second)) / 60_000),
    date: (t) => `${at(t).year}-${at(t).month}-${at(t).day}`,
  };
}

test("against Intl, 2026–2028: in 22 zones that move their clocks — the Azores and Havana among them, where 01:00 goes back to 00:00 — a day starts at the first moment of its local date and ends at the first of the next", () => {
  /* The Azores (UTC−1 / UTC+0, at 01:00 UTC) and Havana (UTC−5 / UTC−4, at 00:00 and 01:00 local): on the day the clocks go
     back the date's first hour comes twice, and the day begins at the first 00:00. The other twenty already passed. */
  const zones = [
    "Atlantic/Azores",
    "America/Havana",
    "Europe/Kyiv",
    "Europe/London",
    "Europe/Berlin",
    "Europe/Lisbon",
    "Europe/Chisinau",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Anchorage",
    "America/Halifax",
    "America/St_Johns",
    "America/Santiago",
    "Australia/Sydney",
    "Australia/Adelaide",
    "Australia/Lord_Howe",
    "Pacific/Auckland",
    "Pacific/Chatham",
    "Asia/Jerusalem",
    "Asia/Beirut",
  ];
  const from = Date.UTC(2026, 0, 1, 12);
  const to = Date.UTC(2029, 0, 1, 12);
  for (const zone of zones) {
    const clock = zoneClock(zone);
    const check = (t) => {
      const { since, until } = dayBounds(t, clock.offset);
      const day = clock.date(t);
      const where = `${zone} ${new Date(t).toISOString()}`;
      assert.ok(since <= t && t < until, `${where}: inside its day`);
      assert.equal(clock.date(since), day, `${where}: the day starts on its date`);
      assert.notEqual(clock.date(since - 1), day, `${where}: at the first moment of its date (since ${new Date(since).toISOString()})`);
      assert.equal(clock.date(until - 1), day, `${where}: the day ends on its date`);
      assert.notEqual(clock.date(until), day, `${where}: at the first moment of the next (until ${new Date(until).toISOString()})`);
    };
    let changes = 0;
    for (let noon = from; noon < to; noon += DAY_MS) {
      check(noon);
      if (clock.offset(noon) === clock.offset(noon + DAY_MS)) continue;
      /* The clocks moved between two noons: every quarter hour from the day before to the day after. */
      changes += 1;
      for (let t = noon - DAY_MS; t < noon + 2 * DAY_MS; t += 15 * 60_000) check(t);
    }
    assert.ok(changes >= 5, `${zone}: its clocks move in 2026–2028 (${changes})`);
  }
});
