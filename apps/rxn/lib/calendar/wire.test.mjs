import { test } from "node:test";
import assert from "node:assert/strict";

import { inUnit } from "../../engine/funding.ts";
import { US_HOLIDAYS } from "./schedule.ts";
import { calendarItems, feedOf, filingItems, holidayDayOf, HOLIDAY_DAYS, isFilingUrl, firstCandleOf, fundingItem, fundingRecordOf, itemView, lineOf, listingItem, mergeFeeds, moveItem, newsItems, recordAt, within, WIRE } from "./wire.ts";

/**
 * The market wire's facts — the calendar's, a listing, a funding record, a big move, the editor's filings and
 * the news — each in its window, the feed's order and its one line.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** 13.11.2026, noon UTC: NVDA reports on the 17th after the close; AMAT reported on the 12th after the close. */
const NOW = Date.parse("2026-11-13T12:00:00Z");

const READ = {
  fetchedAt: "2026-11-10T22:09:47.112Z",
  us: ["AAPL", "AMAT", "NVDA"],
  earnings: { AMAT: { date: "2026-11-12", time: "post" }, NVDA: { date: "2026-11-17", time: "post" } },
};

test("the calendar: a stock's earnings ahead within the week and behind within three days; crypto has none", () => {
  const nvda = calendarItems("xyz:NVDA", "stocks", NOW, READ, []);
  const earnings = nvda.find((i) => i.kind === "earnings");
  assert.ok(earnings, "NVDA's earnings are in the feed");
  assert.equal(earnings.ahead, true);
  assert.equal(earnings.id, "cal:earnings:NVDA:2026-11-17");
  assert.deepEqual(earnings.say, { key: "earnings", symbol: "NVDA", when: "post" });
  assert.equal(earnings.at, Date.parse("2026-11-17T21:00:00Z"), "after the close: 4 p.m. New York");
  assert.match(earnings.source.name, /Nasdaq/);

  const amat = calendarItems("xyz:AMAT", "stocks", NOW, READ, []).find((i) => i.kind === "earnings");
  assert.ok(amat && amat.ahead === false && NOW - amat.at < 24 * HOUR, "AMAT's report of yesterday's close is still news");
  assert.equal(calendarItems("xyz:AMAT", "stocks", NOW + 3 * DAY, READ, []).filter((i) => i.kind === "earnings").length, 0, "past three days it is gone");
  assert.deepEqual(calendarItems("BTC", "crypto", NOW, READ, []), []);
  assert.deepEqual(calendarItems("BTC", null, NOW, READ, []), []);
});

test("the calendar: the Fed and CPI two days ahead, for every class but crypto — one item per release, whatever market reads it", () => {
  const at = Date.parse("2026-12-09T12:00:00Z");
  const gold = calendarItems("xyz:GOLD", "commodities", at, READ, []);
  const ids = gold.map((i) => i.id);
  assert.ok(ids.includes("cal:fomc:2026-12-09") && ids.includes("cal:cpi:2026-12-10"), ids.join(" "));
  assert.ok(gold.every((i) => i.kind === "macro"));
  const fomc = gold.find((i) => i.id === "cal:fomc:2026-12-09");
  assert.equal(fomc.at, Date.parse("2026-12-09T19:00:00Z"), "2 p.m. New York");
  /* Two markets, one release: «all my positions» says it once. */
  const merged = mergeFeeds([gold, calendarItems("xyz:SP500", "indices", at, READ, [])], at);
  assert.equal(merged.filter((i) => i.id === "cal:fomc:2026-12-09").length, 1);
});

test("the calendar: a US holiday is news, an ordinary night or weekend is not", () => {
  const at = Date.parse("2026-11-24T12:00:00Z");
  const items = calendarItems("xyz:AAPL", "stocks", at, READ, []);
  const holiday = items.find((i) => i.kind === "holiday");
  assert.ok(holiday, "Thanksgiving within three days");
  assert.deepEqual(holiday.say, { key: "holiday", name: "Thanksgiving Day", day: "thanksgiving" });
  assert.equal(items.filter((i) => i.kind === "holiday").length, 1);
  assert.ok(!items.some((i) => /overnight|weekend/.test(i.title)));
  /* A symbol that does not trade in the US has no US closures. */
  assert.ok(!calendarItems("xyz:SKHX", "stocks", at, READ, []).some((i) => i.kind === "holiday"));
});

test("a listing: news for a week after the first daily candle; a history older than the span read is no listing", () => {
  assert.equal(listingItem("xyz:NEW", NOW - 2 * DAY, NOW)?.kind, "listing");
  assert.equal(listingItem("xyz:NEW", NOW - 2 * DAY, NOW).say.key, "listing");
  assert.equal(listingItem("xyz:NEW", NOW - 8 * DAY, NOW), null);
  assert.equal(listingItem("xyz:NEW", null, NOW), null);
  const start = NOW - 500 * DAY;
  assert.equal(firstCandleOf([start, start + DAY], start), null, "candles from the span's first day: older than it");
  assert.equal(firstCandleOf([NOW - 3 * DAY, NOW - 2 * DAY], start), NOW - 3 * DAY);
  assert.equal(firstCandleOf([], start), null);
});

const week = (rate, hours = 168, end = NOW) => Array.from({ length: hours }, (_, i) => ({ hour: Math.floor(end / HOUR) * HOUR - (hours - i) * HOUR, rate: typeof rate === "function" ? rate(i) : rate }));

test("funding: this hour past the week's highest is a record — the webhooks' rule", () => {
  const history = week((i) => 0.00001 + (i % 5) * 0.000001);
  const record = fundingRecordOf(history, 0.0002, NOW);
  assert.equal(record?.direction, "high");
  assert.equal(record.settled, false);
  assert.equal(record.at, NOW);
  /* The webhooks' own check says the same of the same week: `lib/v1/wire-v1.test.mjs`. */
  const item = fundingItem("BTC", record);
  assert.equal(item.say.key, "fundingHigh");
  assert.equal(item.say.payer, "longs");
  /* The yearly figure is the engine's (`inUnit`), the same a year of hours long. */
  assert.ok(Math.abs(item.say.yearly - inUnit(0.0002, "year")) < 1e-12);
  assert.equal(item.say.days, 7);
  assert.match(item.title, /BTC funding \+0\.0200% an hour \(\+175\.2% a year, this hour\) — the highest of the 7 days before/);
  assert.equal(item.timed, "read");
});

test("funding: a settled hour of the last three days past the week behind it; within the range or without a week behind — nothing", () => {
  const history = week((i) => (i === 150 ? -0.0003 : 0.00001));
  const record = fundingRecordOf(history, 0.00001, NOW);
  assert.equal(record?.direction, "low");
  assert.equal(record.settled, true);
  assert.equal(record.at, history[150].hour);
  assert.equal(fundingItem("ETH", record).say.payer, "shorts");
  assert.equal(fundingRecordOf(week(0.00001), 0.00001, NOW), null);
  assert.equal(fundingRecordOf(week(0.00001, 40), 0.01, NOW), null, "40 hours behind: no week to beat");
  assert.equal(recordAt(0.00001, NOW, week(0.00001), true), null, "equal is not past");
});

test("funding: a record over two days of history says two days — never «7-day» it was not measured against", () => {
  const record = fundingRecordOf(week(0.00001, 50), 0.0005, NOW);
  assert.equal(record?.hours, 50);
  const item = fundingItem("xyz:NEW", record);
  assert.equal(item.say.days, 2);
  assert.match(item.title, /the highest of the 2 days before/);
});

test("a holiday by its own day, so every language names it — «(observed)» is the same day; an unknown name keeps its own", () => {
  assert.equal(holidayDayOf("Christmas Day (observed)"), "christmas");
  assert.equal(holidayDayOf("Juneteenth (observed)"), "juneteenth");
  assert.equal(holidayDayOf("New Year's Day"), "newYear");
  assert.equal(holidayDayOf("Some new day"), "other");
  for (const [, name] of US_HOLIDAYS) assert.notEqual(holidayDayOf(name), "other", `${name}: every NYSE holiday the calendar holds has a day`);
  assert.ok(HOLIDAY_DAYS.includes("other"));
});

test("a move: the editor's thresholds — HIP-3, not crypto, 5% either way on a million dollars traded", () => {
  assert.deepEqual(WIRE.move, { minChange: 0.05, minVolume: 1_000_000 }, "the editor's own, held equal by lib/editor/wire.test.mjs");
  assert.equal(moveItem("xyz:NVDA", "stocks", 0.072, 5e6, NOW)?.say.key, "moveUp");
  assert.equal(moveItem("xyz:NVDA", "stocks", -0.051, 5e6, NOW)?.say.key, "moveDown");
  assert.equal(moveItem("xyz:NVDA", "stocks", 0.049, 5e6, NOW), null);
  assert.equal(moveItem("xyz:NVDA", "stocks", 0.2, 9e5, NOW), null);
  assert.equal(moveItem("BTC", "crypto", 0.2, 9e9, NOW), null);
  assert.equal(moveItem("xyz:BTC", "crypto", 0.2, 9e9, NOW), null);
  assert.match(moveItem("xyz:NVDA", "stocks", 0.072, 5e6, NOW).title, /NVDA perps up 7\.2% over 24 hours/);
});

test("the editor's filings: the market's own, a week back, form and results read from the fact's line", () => {
  const entries = [
    { at: new Date(NOW - 2 * HOUR).toISOString(), factId: "edgar:1", kind: "filing", title: "NVIDIA filed a current report (8-K) with the SEC under Item 2.02, Results of Operations and Financial Condition", source: "SEC EDGAR", url: "https://www.sec.gov/Archives/1", market: "xyz:NVDA" },
    { at: new Date(NOW - 3 * HOUR).toISOString(), factId: "edgar:1", kind: "filing", title: "dup", source: "SEC EDGAR", url: "https://www.sec.gov/Archives/1", market: "xyz:NVDA" },
    { at: new Date(NOW - 9 * DAY).toISOString(), factId: "edgar:2", kind: "filing", title: "old", source: "SEC EDGAR", url: "https://www.sec.gov/Archives/2", market: "xyz:NVDA" },
    { at: new Date(NOW - HOUR).toISOString(), factId: "edgar:3", kind: "filing", title: "Tesla filed a current report (8-K) with the SEC", source: "SEC EDGAR", url: "https://www.sec.gov/Archives/3", market: "xyz:TSLA" },
    { at: new Date(NOW - HOUR).toISOString(), factId: "move:xyz:NVDA", kind: "move", title: "a move", source: "Hyperliquid", url: "https://x", market: "xyz:NVDA" },
    { at: new Date(NOW - HOUR).toISOString(), factId: "edgar:4", kind: "filing", title: "no link", source: "SEC EDGAR", url: "javascript:alert(1)", market: "xyz:NVDA" },
    /* https, but not SEC EDGAR: a link anywhere else is no filing. */
    { at: new Date(NOW - HOUR).toISOString(), factId: "edgar:5", kind: "filing", title: "elsewhere", source: "SEC EDGAR", url: "https://evil.example/Archives/5", market: "xyz:NVDA" },
    { at: new Date(NOW - HOUR).toISOString(), factId: "edgar:6", kind: "filing", title: "look-alike", source: "SEC EDGAR", url: "https://www.sec.gov.evil.example/6", market: "xyz:NVDA" },
    { at: new Date(NOW - HOUR).toISOString(), factId: "edgar:7", kind: "filing", title: "credentials", source: "SEC EDGAR", url: "https://www.sec.gov@evil.example/7", market: "xyz:NVDA" },
  ];
  const items = filingItems(entries, "xyz:NVDA", NOW);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0].say, { key: "filing", symbol: "NVDA", form: "8-K", results: true });
  assert.equal(items[0].timed, "read");
  assert.equal(items[0].source.url, "https://www.sec.gov/Archives/1");
});

test("a filing's link: SEC EDGAR over https only — no other host, port, scheme or credentials", () => {
  assert.equal(isFilingUrl("https://www.sec.gov/Archives/edgar/data/1045810/000104581026000123/0001045810-26-000123-index.htm"), true);
  for (const url of ["http://www.sec.gov/x", "https://sec.gov/x", "https://www.sec.gov:8443/x", "https://user:pw@www.sec.gov/x", "https://www.sec.gov.evil.example/x", "https://evil.example/www.sec.gov/", "javascript:alert(1)", "//www.sec.gov/x", "not a url"]) {
    assert.equal(isFilingUrl(url), false, url);
  }
});

test("a filing's link that parsers read apart: a full-width at sign, a backslash — no link, whichever side the SEC is on", () => {
  const cases = [
    /* A full-width at sign: no URL to WHATWG, credentials before a host to a parser that folds it to `@`. */
    "https://evil.example＠www.sec.gov/x",
    "https://www.sec.gov＠evil.example/x",
    "https://www.sec.gov/Archives/＠evil.example",
    "https://www.sec.gov＼@evil.example/x",
    /* A backslash: a browser reads `/`, so the SEC's host and a path `/@evil.example`; another parser reads a letter, so credentials and evil.example. */
    "https://www.sec.gov\\@evil.example/x",
    "https://evil.example\\@www.sec.gov/x",
    "https:\\\\www.sec.gov\\Archives\\x",
    "https://www.sec.gov\\.evil.example/x",
    /* Full-width full stops: www.sec.gov to WHATWG, another host to a parser that keeps them. */
    "https://www。sec。gov/x",
    /* What is not printable ASCII at all. */
    "https://www.sec.gov/x y",
    "https://www.sec.gov/x\n",
  ];
  for (const url of cases) assert.equal(isFilingUrl(url), false, JSON.stringify(url));
  /* A WHATWG parser alone would have let two of them through as the SEC's: the guard is the ASCII and the backslash. */
  assert.equal(new URL("https://www.sec.gov\\@evil.example/x").hostname, "www.sec.gov");
  assert.equal(new URL("https://www。sec。gov/x").hostname, "www.sec.gov");
  /* EDGAR's own address with a query stays a link. */
  assert.equal(isFilingUrl("https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001045810&owner=include&type=8-K"), true);
});

test("news: a published article about the market, linked to its page; drafts, other markets and old ones are not", () => {
  const articles = [
    { slug: "nvda-results", title: "NVIDIA results", published: new Date(NOW - 5 * HOUR).toISOString(), market: "xyz:NVDA", author: "RXN Data Desk" },
    { slug: "draft", title: "Draft", published: null, market: "xyz:NVDA", author: "RXN Data Desk" },
    { slug: "tsla", title: "Tesla", published: new Date(NOW - HOUR).toISOString(), market: "xyz:TSLA", author: "RXN Data Desk" },
    { slug: "old", title: "Old", published: new Date(NOW - 8 * DAY).toISOString(), market: "xyz:NVDA", author: "RXN Data Desk" },
    { slug: "later", title: "Scheduled", published: new Date(NOW + HOUR).toISOString(), market: "xyz:NVDA", author: "RXN Data Desk" },
  ];
  const items = newsItems(articles, "xyz:NVDA", NOW, "https://rxn.gg");
  assert.deepEqual(items.map((i) => i.id), ["news:nvda-results"]);
  assert.equal(items[0].source.url, "https://rxn.gg/news/nvda-results");
  assert.deepEqual(items[0].say, { key: "news", title: "NVIDIA results" });
});

test("the feed: coming soonest first, then newest first, one per happening; the line — due or done within a day first; none when empty", () => {
  const item = (id, at, kind = "news") => ({ id, kind, coin: "xyz:NVDA", at, timed: "event", ahead: at > NOW, title: id, say: { key: "news", title: id }, source: { name: "x", url: null } });
  const items = [item("old", NOW - 30 * HOUR), item("fresh", NOW - 2 * HOUR), item("soon", NOW + 3 * HOUR, "earnings"), item("later", NOW + 4 * DAY, "earnings"), item("fresh", NOW - HOUR), item("gone", NOW - 9 * DAY)];
  const feed = feedOf(items, NOW);
  assert.deepEqual(feed.map((i) => i.id), ["soon", "later", "fresh", "old"]);
  assert.equal(lineOf(feed, NOW).id, "soon");
  assert.equal(lineOf(feedOf([item("old", NOW - 30 * HOUR), item("later", NOW + 4 * DAY, "earnings")], NOW), NOW).id, "later");
  assert.equal(lineOf(feedOf([item("old", NOW - 30 * HOUR)], NOW), NOW).id, "old");
  assert.equal(lineOf([], NOW), null);
  assert.equal(within({ kind: "macro", at: NOW + 3 * DAY }, NOW), false, "a release three days off is not yet in");
  assert.equal(within({ kind: "news", at: NOW + HOUR }, NOW), false, "nothing unscheduled is ahead");
});

test("an agent's view: ISO time, hours from now, the source and the numbers read — no advice", () => {
  const record = fundingRecordOf(week(0.00001), 0.0002, NOW);
  const view = itemView(fundingItem("BTC", record), NOW);
  assert.equal(view.at, new Date(NOW).toISOString());
  assert.equal(view.hoursAgo, 0);
  assert.equal(view.fundingHourlyPct, 0.02);
  assert.equal(view.fundingYearlyPct, 175.2);
  assert.equal(view.pays, "longs");
  const ahead = itemView(calendarItems("xyz:NVDA", "stocks", NOW, READ, []).find((i) => i.kind === "earnings"), NOW);
  assert.equal(ahead.inHours, 105);
  assert.doesNotMatch(JSON.stringify(view) + JSON.stringify(ahead), /\b(buy|sell|should|profit|guarantee)\b/i);
});
