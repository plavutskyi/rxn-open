import { test } from "node:test";
import assert from "node:assert/strict";

import { parseUserFunding } from "./funding.ts";
import { guardExitsOf, PLAN, planBreaks, planEntry, weekBounds } from "./plan.ts";
import { receiptFillsOf } from "./receipt.ts";
import { candleSpans, dexOf, ENTRY, fundedTrades, fundingAt, fundingLaid, fundingSpans, heldTrades, HIP3_FUNDING_DEXES, inWeek, journalFillsOf, journalMirror, journalOf, newsAt, noHourMark, noteIdOf, notesOfTrades, ownFundingKnown, ownFundingSpans, ownTrades, rebuiltEntry, spanRead, tradeFundingRead, tradesOutside, trendAt, unreadParts, weekGap } from "./trade-journal.ts";
import { TREND_FRAME_MS, TREND_FRAMES, trendFrames } from "./trend.ts";

const OWNER = "0x00000000000000000000000000000000000a11ce";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Thursday 12 Nov 2026, 14:20 UTC: a moment inside an hour, a day and a four-hour candle. */
const AT = Date.UTC(2026, 10, 12, 14, 20);

/** RXN's tags as the app names them: a cloid's prefix says who placed it. */
const byOf = (cloid, closes) => (!cloid ? null : cloid.startsWith("0xa1") ? "algo" : cloid.startsWith("0xa9") ? "agent" : cloid.startsWith("0x90") ? "guard" : cloid.startsWith("0xe0") && closes ? "exit" : null);

let tid = 1;
/** A fill in Hyperliquid's shape. */
const raw = (o) => ({ coin: o.coin ?? "BTC", px: String(o.px), sz: String(o.sz), side: o.side, time: o.time, startPosition: String(o.start ?? 0), dir: o.dir, closedPnl: String(o.pnl ?? 0), hash: `0x${"1".repeat(64)}`, oid: o.oid ?? tid, tid: o.tid ?? tid++, crossed: true, fee: String(o.fee ?? 0.5), builderFee: "0", feeToken: "USDC", ...(o.cloid ? { cloid: o.cloid } : {}) });

/** A round trip: open from flat, close back to it. */
const trip = (o) => [
  raw({ coin: o.coin, px: o.open, sz: o.sz, side: o.side === "long" ? "B" : "A", time: o.at, start: 0, dir: o.side === "long" ? "Open Long" : "Open Short", cloid: o.cloid }),
  ...(o.closeAt === undefined ? [] : [raw({ coin: o.coin, px: o.close, sz: o.sz, side: o.side === "long" ? "A" : "B", time: o.closeAt, start: o.side === "long" ? o.sz : -o.sz, dir: o.side === "long" ? "Close Long" : "Close Short", pnl: (o.side === "long" ? 1 : -1) * (o.close - o.open) * o.sz, cloid: o.closeCloid })]),
];

/**
 * `n` closed candles of a frame before `at`, moving `step` a candle with a little wobble, the last opening at `end`; a
 * candle is the same at its moment however many are asked for.
 */
function candles(frame, at, n, end, step) {
  const ms = TREND_FRAME_MS[frame];
  const last = Math.floor(at / ms) * ms - ms;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const back = n - 1 - i;
    const t = last - back * ms;
    const o = end - step * back + ((t / ms) % 3 === 0 ? step * 0.2 : -step * 0.1);
    const c = o + step;
    out.push({ t, o, h: Math.max(o, c) + Math.abs(step) * 0.3, l: Math.min(o, c) - Math.abs(step) * 0.3, c });
  }
  /* The candle still running: Hyperliquid's snapshot ends with it, and no reading may see it. */
  out.push({ t: last + ms, o: out.at(-1).c, h: out.at(-1).c * 2, l: out.at(-1).c / 2, c: out.at(-1).c * 1.9 });
  return out;
}
const falling = (at, n = 150) => Object.fromEntries(TREND_FRAMES.map((f) => [f, candles(f, at, n, 90_000, -40)]));
const rising = (at, n = 150) => Object.fromEntries(TREND_FRAMES.map((f) => [f, candles(f, at, n, 60_000, 40)]));

test("journalFillsOf: every perp fill with who placed it, read from the same row — spot and other tokens left out", () => {
  const body = [
    raw({ px: 97_000, sz: 0.1, side: "B", time: AT, dir: "Open Long", cloid: "0xa1000000000000000000000000000001" }),
    { ...raw({ coin: "@107", px: 40, sz: 1, side: "B", time: AT, dir: "Buy" }) },
    { ...raw({ coin: "xyz:GOLD", px: 4_000, sz: 1, side: "A", time: AT + 1, dir: "Open Short" }) },
    { ...raw({ coin: "ETH", px: 3_600, sz: 1, side: "B", time: AT + 2, dir: "Open Long" }), feeToken: "HYPE" },
    raw({ px: 96_000, sz: 0.1, side: "A", time: AT + 3, start: 0.1, dir: "Close Long", cloid: "0x90000000000000000000000000000001" }),
  ];
  const fills = journalFillsOf(body, OWNER, byOf);
  assert.deepEqual(
    fills.map((f) => [f.fill.coin, f.fill.time, f.by]),
    [
      ["BTC", AT, "algo"],
      ["xyz:GOLD", AT + 1, null],
      ["BTC", AT + 3, "guard"],
    ],
  );
  assert.equal(journalFillsOf({ error: "x" }, OWNER), null);
  /* A liquidation of this account is said as one. */
  const liq = { ...raw({ px: 90_000, sz: 0.1, side: "A", time: AT, start: 0.1, dir: "Close Long" }), liquidation: { liquidatedUser: OWNER.toUpperCase().replace("0X", "0x") } };
  assert.equal(journalFillsOf([liq], OWNER)[0].by, "liquidation");
});

test("ownTrades: the person's own openings only — not an algorithm's or an agent's, not one already open when the read began", () => {
  const body = [
    ...trip({ side: "long", open: 97_000, close: 96_500, sz: 0.1, at: AT - 3 * HOUR, closeAt: AT - 2 * HOUR }),
    /* Opened by hand, closed by the Guard: still the person's. */
    ...trip({ coin: "ETH", side: "short", open: 3_600, close: 3_650, sz: 1, at: AT - 5 * HOUR, closeAt: AT - 4 * HOUR, closeCloid: "0x90000000000000000000000000000002" }),
    /* An algorithm's and an agent's: not the person's hands. */
    ...trip({ coin: "SOL", side: "long", open: 180, close: 182, sz: 10, at: AT - 6 * HOUR, closeAt: AT - 5.5 * HOUR, cloid: "0xa1000000000000000000000000000003" }),
    ...trip({ coin: "HYPE", side: "long", open: 40, close: 41, sz: 10, at: AT - 7 * HOUR, closeAt: AT - 6.5 * HOUR, cloid: "0xa9000000000000000000000000000004" }),
    /* Opened before the fills read: its first fill closes a position. */
    raw({ coin: "DOGE", px: 0.2, sz: 100, side: "A", time: AT - 8 * HOUR, start: 100, dir: "Close Long" }),
    /* Still open. */
    ...trip({ coin: "BTC", side: "short", open: 96_000, sz: 0.05, at: AT - HOUR }),
  ];
  const own = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf));
  assert.deepEqual(
    own.map((o) => [o.trade.coin, o.trade.side, o.trade.openedAt, o.trade.closedAt !== null]),
    [
      ["BTC", "short", AT - HOUR, false],
      ["BTC", "long", AT - 3 * HOUR, true],
      ["ETH", "short", AT - 5 * HOUR, true],
    ],
    "newest first",
  );
  assert.equal(own[1].opening.price, 97_000, "the opening fill rides with the trade");
  assert.deepEqual(
    ownTrades(OWNER, journalFillsOf(body, OWNER, byOf), AT - 4 * HOUR).map((o) => o.trade.coin),
    ["BTC", "BTC"],
    "since: opened at or after it",
  );
});

test("ownTrades: a flip closes one trade and opens the next — the new one is the person's when the flip was", () => {
  const body = [
    raw({ px: 97_000, sz: 0.1, side: "B", time: AT - 2 * HOUR, start: 0, dir: "Open Long" }),
    raw({ px: 96_000, sz: 0.3, side: "A", time: AT - HOUR, start: 0.1, dir: "Long > Short", pnl: -100 }),
    raw({ px: 95_000, sz: 0.2, side: "B", time: AT, start: -0.2, dir: "Close Short", pnl: 200 }),
  ];
  const own = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf));
  assert.deepEqual(
    own.map((o) => [o.trade.side, o.trade.openedAt, o.opening.price]),
    [
      ["short", AT - HOUR, 96_000],
      ["long", AT - 2 * HOUR, 97_000],
    ],
  );
  const algoFlip = body.map((f, i) => (i === 1 ? { ...f, cloid: "0xa1000000000000000000000000000009" } : f));
  assert.deepEqual(
    ownTrades(OWNER, journalFillsOf(algoFlip, OWNER, byOf)).map((o) => o.trade.side),
    ["long"],
    "an algorithm's flip opens the algorithm's trade",
  );
});

test("trendAt: the trend as it stood at the entry, on candles closed before it — the same reading whatever was read beside it", () => {
  const down = trendAt(falling(AT), AT);
  for (const f of TREND_FRAMES) assert.equal(down[f]?.way, "down", f);
  for (const f of TREND_FRAMES) assert.equal(trendAt(rising(AT), AT)[f]?.way, "up", f);
  /* More history before, and candles after the entry: the reading does not move. */
  const longer = trendAt(falling(AT, 400), AT);
  for (const f of TREND_FRAMES) assert.deepEqual(longer[f], down[f], f);
  const later = Object.fromEntries(TREND_FRAMES.map((frame) => [frame, [...falling(AT)[frame], ...candles(frame, AT + 30 * DAY, 20, 1, 5_000)]]));
  for (const f of TREND_FRAMES) assert.deepEqual(trendAt(later, AT)[f], down[f], `${f}: candles after the entry are not seen`);
  /* Exactly the last `trendBars` closed candles. */
  const exact = Object.fromEntries(TREND_FRAMES.map((f) => [f, falling(AT)[f].filter((b) => b.t + TREND_FRAME_MS[f] <= AT).slice(-ENTRY.trendBars)]));
  assert.deepEqual(trendAt(falling(AT), AT), trendFrames(exact, AT));
  /* Too few candles, or none: not read — never flat. */
  const few = trendAt({ "1h": candles("1h", AT, 30, 100, -1) }, AT);
  assert.deepEqual(few, { "1h": null, "4h": null, "1d": null });
  /* Candles that stop a day before: an old reading is no reading. */
  assert.equal(trendAt({ "1h": candles("1h", AT - DAY, 150, 90_000, -40) }, AT)["1h"], null);
});

test("fundingAt: the rate settled at the end of the entry's hour; none within the hour — not read", () => {
  const top = Math.floor(AT / HOUR) * HOUR;
  const rows = [
    { t: top, rate: 0.00001 },
    { t: top + HOUR, rate: 0.0000125 },
    { t: top + 2 * HOUR, rate: -0.00002 },
  ];
  assert.equal(fundingAt(rows, AT), 0.0000125);
  assert.equal(fundingAt(rows, top + HOUR), -0.00002, "an entry on the hour pays the hour that starts with it");
  assert.equal(fundingAt(rows, top + 3 * HOUR), null);
  assert.equal(fundingAt([], AT), null);
});

test("newsAt: up to three headlines of the hour before the entry — the trade's own market first, then the newest", () => {
  const h = (id, back, market = null) => ({ id, at: AT - back, market });
  const headlines = [h("old", HOUR + 1), h("a", 50 * 60_000), h("b", 10 * 60_000), h("c", 20 * 60_000), h("btc", 55 * 60_000, "BTC"), h("after", -60_000), h("eth", 5 * 60_000, "ETH")];
  assert.deepEqual(newsAt(headlines, "BTC", AT), ["btc", "eth", "b"]);
  assert.equal(PLAN.news, 3);
  assert.deepEqual(newsAt(headlines, "SOL", AT), ["eth", "b", "c"]);
  assert.deepEqual(newsAt([], "BTC", AT), []);
  assert.deepEqual(newsAt([h("edge", HOUR)], "BTC", AT), [], "exactly an hour before is outside the hour");
});

test("rebuiltEntry: the plan entry of a trade from its fills and the market then — trend, price, funding, news, the checks the fills show", () => {
  const body = [
    raw({ coin: "BTC", px: 96_000, sz: 0.1, side: "B", time: AT - 3 * HOUR, start: 0, dir: "Open Long" }),
    raw({ coin: "BTC", px: 95_000, sz: 0.1, side: "A", time: AT - 2.5 * HOUR, start: 0.1, dir: "Close Long", pnl: -100, cloid: "0x90000000000000000000000000000011", oid: 501 }),
    raw({ coin: "BTC", px: 95_500, sz: 0.1, side: "B", time: AT - 2 * HOUR, start: 0, dir: "Open Long" }),
    raw({ coin: "BTC", px: 94_500, sz: 0.1, side: "A", time: AT - 1.5 * HOUR, start: 0.1, dir: "Close Long", pnl: -100, cloid: "0x90000000000000000000000000000012", oid: 502 }),
    raw({ coin: "BTC", px: 94_800, sz: 0.2, side: "B", time: AT, start: 0, dir: "Open Long" }),
  ];
  const fills = journalFillsOf(body, OWNER, byOf);
  const exits = guardExitsOf(receiptFillsOf(body, OWNER, byOf));
  assert.equal(exits.length, 2);
  const own = ownTrades(OWNER, fills);
  const top = Math.floor(AT / HOUR) * HOUR;
  const market = { candles: { BTC: falling(AT) }, funding: { BTC: [{ t: top + HOUR, rate: 0.0000125 }] }, headlines: [{ id: "fed-holds", at: AT - 600_000, market: null }] };
  const entry = rebuiltEntry(own[0], market, exits);
  assert.equal(entry.id, `BTC:long:${AT}`);
  assert.equal(entry.price, 94_800);
  assert.equal(entry.fundingHourly, 0.0000125);
  assert.deepEqual(entry.news, ["fed-holds"]);
  assert.equal(entry.plan, null, "a plan is only what the device kept");
  assert.equal(entry.replay, null);
  assert.deepEqual(entry.checks, ["AGAINST_TREND", "REENTRY_AFTER_GUARD"], "a long against the fall, after two Guard closes in a few hours");
  for (const f of TREND_FRAMES) assert.equal(entry.trend[f]?.way, "down");
  /* The first trade: no Guard before it, the same fall. */
  assert.deepEqual(rebuiltEntry(own[2], market, exits).checks, ["AGAINST_TREND"]);
  /* Nothing read of its market: not read, never flat or with the trend. */
  const blank = rebuiltEntry(own[0], { candles: {}, funding: {}, headlines: [] }, exits);
  assert.deepEqual(blank.trend, { "1h": null, "4h": null, "1d": null });
  assert.equal(blank.fundingHourly, null);
  assert.deepEqual(blank.checks, ["REENTRY_AFTER_GUARD"]);
});

test("journalOf: an entry the device kept at the press stands for its trade; the person's line lies on either", () => {
  const body = [...trip({ side: "long", open: 97_000, close: 98_000, sz: 0.1, at: AT - 3 * HOUR, closeAt: AT - 2 * HOUR }), ...trip({ coin: "ETH", side: "short", open: 3_600, close: 3_500, sz: 1, at: AT - HOUR, closeAt: AT })];
  const own = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf));
  const market = { candles: { BTC: rising(AT - 3 * HOUR), ETH: falling(AT - HOUR) }, funding: {}, headlines: [] };
  const plan = { version: 1, coin: "ETH", side: "short", why: "trend", note: "below the week's low", price: 3_602, stop: 3_700, stopFrom: "own", target: 3_400, size: 1, lot: 0.0001, notionalUsd: 3_602, riskUsd: 100, rewardUsd: 200, budgetUsd: 1_000, budgetLeftUsd: 900, madeAt: AT - HOUR - 60_000 };
  const kept = planEntry({ coin: "ETH", side: "short", at: AT - HOUR + 2_000, plan, price: 3_602, fundingHourly: 0.00001, board: trendAt(market.candles.ETH, AT - HOUR), checks: [] });
  const rows = journalOf({ trades: own, market, kept: [kept], notes: { [`BTC:long:${AT - 3 * HOUR}`]: "  waited for the retest  ", [kept.id]: "kept to the plan" } });
  assert.deepEqual(
    rows.map((r) => [r.trade.coin, r.entry.plan?.why ?? null, r.entry.note]),
    [
      ["ETH", "trend", "kept to the plan"],
      ["BTC", null, "waited for the retest"],
    ],
  );
  assert.equal(rows[0].entry.id, kept.id, "the kept entry, at its own moment");
  assert.deepEqual(rows[0].entry.plan, kept.plan);
  assert.equal(journalOf({ trades: own, market }).every((r) => r.entry.note === null), true, "no notes: none");
});

test("journalMirror: the week in facts over the journal — with the trend and against it, entries after the Guard", () => {
  /* Monday 9 Nov 2026 to Monday 16 Nov, UTC. */
  const week = weekBounds(AT, 0);
  const body = [
    /* Last week: not this week's. */
    ...trip({ side: "long", open: 90_000, close: 91_000, sz: 0.1, at: week.since - 2 * DAY, closeAt: week.since - DAY }),
    /* With the rise. */
    ...trip({ coin: "ETH", side: "long", open: 3_000, close: 3_100, sz: 1, at: AT - 30 * HOUR, closeAt: AT - 29 * HOUR }),
    /* Against the fall, twice closed by the Guard, then again. */
    raw({ px: 96_000, sz: 0.1, side: "B", time: AT - 4 * HOUR, start: 0, dir: "Open Long" }),
    raw({ px: 95_000, sz: 0.1, side: "A", time: AT - 3.5 * HOUR, start: 0.1, dir: "Close Long", pnl: -100, cloid: "0x90000000000000000000000000000021", oid: 601 }),
    raw({ px: 95_500, sz: 0.1, side: "B", time: AT - 3 * HOUR, start: 0, dir: "Open Long" }),
    raw({ px: 94_500, sz: 0.1, side: "A", time: AT - 2.5 * HOUR, start: 0.1, dir: "Close Long", pnl: -100, cloid: "0x90000000000000000000000000000022", oid: 602 }),
    raw({ px: 94_800, sz: 0.1, side: "B", time: AT - 2 * HOUR, start: 0, dir: "Open Long" }),
    raw({ px: 94_300, sz: 0.1, side: "A", time: AT - HOUR, start: 0.1, dir: "Close Long", pnl: -50 }),
    /* Open. */
    ...trip({ coin: "SOL", side: "short", open: 180, sz: 10, at: AT - 30 * 60_000 }),
  ];
  const fills = journalFillsOf(body, OWNER, byOf);
  const exits = guardExitsOf(receiptFillsOf(body, OWNER, byOf));
  const own = ownTrades(OWNER, fills);
  const market = {
    candles: { BTC: falling(AT), ETH: rising(AT - 30 * HOUR), SOL: falling(AT) },
    funding: {},
    headlines: [],
  };
  /* The ETH trade read on the candles of its own moment. */
  const rows = journalOf({ trades: own, market, exits });
  const mirror = journalMirror(rows, exits, AT, 0);
  assert.equal(mirror.since, week.since);
  assert.equal(mirror.closed.count, 4);
  assert.equal(mirror.open, 1);
  assert.equal(mirror.trend.with.count, 1);
  assert.equal(mirror.trend.against.count, 3);
  assert.equal(mirror.afterGuard.count, 1);
  assert.ok(Math.abs(mirror.afterGuard.netUsd - (-50 - 2 * 0.5)) < 1e-9, "what the re-entry made, both fills' fees out");
  assert.equal(mirror.unplanned.count, 4, "no plans yet: every trade unplanned");
  assert.deepEqual([mirror.kept.count, mirror.broken.count], [0, 0]);
  assert.deepEqual(
    own.filter((o) => inWeek(o.trade, week)).map((o) => o.trade.coin),
    ["SOL", "BTC", "BTC", "BTC", "ETH"],
  );
});

test("candleSpans and fundingSpans: what to read for the entries — merged where close, each within one answer", () => {
  const ms = TREND_FRAME_MS["1h"];
  const spans = candleSpans([AT, AT - 2 * HOUR, AT - 40 * DAY], "1h");
  assert.equal(spans.length, 2, "two hours apart read as one; forty days apart as two");
  assert.deepEqual(spans[1], { from: AT - 2 * HOUR - (ENTRY.trendBars + 2) * ms, to: AT });
  for (const s of spans) assert.ok(s.to - s.from <= (ENTRY.candlesMax - 1) * ms);
  /* A month of hourly entries never asks for more than one answer holds. */
  const month = Array.from({ length: 30 * 24 }, (_, i) => AT - i * HOUR);
  const long = candleSpans(month, "1h");
  assert.equal(long.length, 1);
  const year = Array.from({ length: 365 }, (_, i) => AT - i * DAY);
  for (const s of candleSpans(year, "1h")) assert.ok(s.to - s.from <= (ENTRY.candlesMax - 1) * ms);
  assert.ok(candleSpans(year, "1h").length > 1);
  assert.equal(candleSpans(year, "1d").length, 1);
  /* Funding: the entry's hour; a week apart still one read (fewer rows than a second ask weighs), a month apart two. */
  assert.deepEqual(fundingSpans([AT]), [{ from: AT, to: AT + HOUR }]);
  assert.equal(fundingSpans([AT, AT - 7 * DAY]).length, 1);
  assert.equal(fundingSpans([AT, AT - 30 * DAY]).length, 2);
  for (const s of fundingSpans(month)) assert.ok(s.to - s.from <= (ENTRY.fundingMax - 1) * HOUR);
  assert.deepEqual(candleSpans([], "4h"), []);
  assert.equal(spanRead({ from: 5, to: 9 }, [{ from: 0, to: 10 }]), true);
  assert.equal(spanRead({ from: 5, to: 11 }, [{ from: 0, to: 10 }]), false);
});

/* ------------------------------------------------- funding on trades -- */

/** An hour's funding in `userFunding`'s shape: `usdc` below zero — paid; `szi` — the position it was paid on, signed. */
const pay = (time, usdc, szi, coin = "BTC") => ({ time, hash: `0x${"0".repeat(64)}`, delta: { type: "funding", coin, usdc: String(usdc), szi: String(szi), fundingRate: "0.0000125", nSamples: null } });
const near = (a, b) => Math.abs(a - b) < 1e-9;
const TOP = Math.floor(AT / HOUR) * HOUR;

test("funding: a trade held through several hours carries each hour's payment while it was open — none before, none after, a page read twice once", () => {
  const body = trip({ side: "long", open: 97_000, close: 97_500, sz: 0.1, at: TOP - 5 * HOUR + 60_000, closeAt: TOP - 30 * 60_000 });
  const rows = [
    pay(TOP - 6 * HOUR, -9, 0.3),
    pay(TOP - 4 * HOUR, -1.2, 0.1),
    pay(TOP - 3 * HOUR, -1.1, 0.1),
    pay(TOP - 2 * HOUR, 0.4, 0.1),
    pay(TOP - HOUR, -1, 0.1),
    /* The next page began where the last ended. */
    pay(TOP - HOUR, -1, 0.1),
    /* After the close: another position's. */
    pay(TOP, -7, 0.2),
    /* Another market's hour: its own. */
    pay(TOP - 2 * HOUR, -50, 1, "ETH"),
  ];
  const funding = parseUserFunding(rows);
  const [own] = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf), -Infinity, funding);
  assert.ok(near(own.trade.funding, -1.2 - 1.1 + 0.4 - 1), `four hours: ${own.trade.funding}`);
  assert.ok(near(own.trade.net, 50 - 2 * 0.5 - 2.9), "the result: closed PnL, less both fees, with the funding");
  const [bare] = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf));
  assert.equal(bare.trade.funding, 0, "no funding given: fees only");
  assert.ok(near(bare.trade.net - own.trade.net, 2.9));
});

test("funding: a flip — each hour to the side then held; at the flip's own moment, to the side the payment names", () => {
  const flipAt = TOP - 2 * HOUR;
  const body = [
    raw({ px: 97_000, sz: 0.1, side: "B", time: TOP - 4 * HOUR + 1, start: 0, dir: "Open Long" }),
    raw({ px: 96_000, sz: 0.3, side: "A", time: flipAt, start: 0.1, dir: "Long > Short", pnl: -100 }),
    raw({ px: 95_000, sz: 0.2, side: "B", time: TOP + 1, start: -0.2, dir: "Close Short", pnl: 200 }),
  ];
  const funding = parseUserFunding([pay(TOP - 3 * HOUR, -1, 0.1), pay(flipAt, 2, -0.2), pay(TOP - HOUR, 3, -0.2), pay(TOP, 4, -0.2), pay(TOP + HOUR, -8, 0.5)]);
  const [short, long] = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf), -Infinity, funding);
  assert.deepEqual([short.trade.side, long.trade.side], ["short", "long"]);
  assert.ok(near(long.trade.funding, -1), "the long: its one hour before the flip");
  assert.ok(near(short.trade.funding, 2 + 3 + 4), "the short: the flip's hour on a short position, and every hour after");
  /* The flip's fee split by size between the two; the funding with each. */
  assert.ok(near(long.trade.net, -100 - 0.5 - 0.5 / 3 - 1));
  assert.ok(near(short.trade.net, 200 - 0.5 * (2 / 3) - 0.5 + 9));
  /* The flip's hour paid on the long it closed: the long's, though the short opened at that very moment. */
  const before = parseUserFunding([pay(flipAt, -2, 0.1)]);
  const [s2, l2] = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf), -Infinity, before);
  assert.deepEqual([s2.trade.funding, l2.trade.funding], [0, -2]);
});

test("funding: a partial close keeps the trade — the smaller position's hours are still its own", () => {
  const body = [
    raw({ px: 3_600, sz: 2, side: "A", time: TOP - 5 * HOUR + 1, start: 0, dir: "Open Short", coin: "ETH" }),
    raw({ px: 3_550, sz: 1, side: "B", time: TOP - 3 * HOUR + 1, start: -2, dir: "Close Short", pnl: 50, coin: "ETH" }),
    raw({ px: 3_500, sz: 1, side: "B", time: TOP - HOUR + 1, start: -1, dir: "Close Short", pnl: 100, coin: "ETH" }),
  ];
  const funding = parseUserFunding([pay(TOP - 4 * HOUR, 0.8, -2, "ETH"), pay(TOP - 3 * HOUR, 0.8, -2, "ETH"), pay(TOP - 2 * HOUR, 0.4, -1, "ETH"), pay(TOP - HOUR, 0.4, -1, "ETH"), pay(TOP, -3, 1, "ETH")]);
  const own = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf), -Infinity, funding);
  assert.equal(own.length, 1, "one trade, closed in two parts");
  assert.equal(own[0].trade.size, 2);
  assert.ok(near(own[0].trade.funding, 0.8 + 0.8 + 0.4 + 0.4));
  assert.ok(near(own[0].trade.net, 150 - 3 * 0.5 + 2.4));
});

test("funding: a trade across the week's edge — the week it closed counts its whole result, last week's hours too; the plan is judged on it", () => {
  const week = weekBounds(AT, 0);
  const openAt = week.since - 3 * HOUR + 1;
  const closeAt = week.since + 2 * HOUR + 1;
  const body = trip({ side: "long", open: 97_000, close: 96_000, sz: 0.1, at: openAt, closeAt });
  const funding = parseUserFunding([pay(week.since - 2 * HOUR, -10, 0.1), pay(week.since - HOUR, -10, 0.1), pay(week.since, -10, 0.1), pay(week.since + HOUR, -10, 0.1), pay(week.since + 2 * HOUR, -10, 0.1)]);
  const own = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf), -Infinity, funding);
  assert.ok(near(own[0].trade.funding, -50), "every hour it was open, both sides of Monday's midnight");
  assert.ok(inWeek(own[0].trade, week), "closed this week: this week's");
  /* A plan risking $100: −$100 closed, −$1 in fees, −$50 funding — past 1.5× its risk only with the funding. */
  const plan = { version: 1, coin: "BTC", side: "long", why: "level", note: null, price: 97_000, stop: 96_000, stopFrom: "own", target: null, size: 0.1, lot: 0.00001, notionalUsd: 9_700, riskUsd: 100, rewardUsd: null, budgetUsd: null, budgetLeftUsd: null, madeAt: openAt - 60_000 };
  const kept = planEntry({ coin: "BTC", side: "long", at: openAt + 500, plan, price: 97_000, fundingHourly: null, board: { "1h": null, "4h": null, "1d": null } });
  assert.deepEqual(planBreaks(plan, own[0].trade), ["LOSS_OVER_RISK"]);
  const bare = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf));
  assert.deepEqual(planBreaks(plan, bare[0].trade), [], "the same trade before funding kept its plan");
  const market = { candles: {}, funding: {}, headlines: [] };
  const mirror = journalMirror(journalOf({ trades: own, market, kept: [kept] }), [], AT, 0);
  assert.equal(mirror.closed.count, 1);
  assert.ok(near(mirror.closed.netUsd, -100 - 1 - 50), "the week's net: after fees and funding");
  assert.deepEqual([mirror.broken.count, mirror.breaks.LOSS_OVER_RISK, mirror.kept.count], [1, 1, 0]);
  /* Last week's mirror does not count it: it closed after. */
  assert.equal(journalMirror(journalOf({ trades: own, market }), [], week.since - DAY, 0).closed.count, 0);
});

/* -------------------------------------------------------- the lines -- */

test("notesOfTrades: the person's line stays with its trade — when the entry of the press is gone, or kept on another device", () => {
  const body = [...trip({ coin: "ETH", side: "short", open: 3_600, close: 3_500, sz: 1, at: AT - HOUR, closeAt: AT }), ...trip({ coin: "ETH", side: "short", open: 3_700, close: 3_650, sz: 1, at: AT - 3 * HOUR, closeAt: AT - 2 * HOUR })];
  const own = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf));
  const market = { candles: {}, funding: {}, headlines: [] };
  const kept = planEntry({ coin: "ETH", side: "short", at: AT - HOUR + 2_000, plan: null, price: 3_602, fundingHourly: null, board: { "1h": null, "4h": null, "1d": null } });
  assert.equal(noteIdOf(own[0].trade), `ETH:short:${AT - HOUR}`, "the trade's market, side and opening moment");
  /* Written on this device under the trade: the same with the entry of the press or without it. */
  const byTrade = { [noteIdOf(own[0].trade)]: "faded the spike" };
  for (const entries of [[kept], []]) {
    const [row] = journalOf({ trades: own, market, kept: entries, notes: byTrade });
    assert.equal(row.entry.note, "faded the spike");
    assert.deepEqual([row.noteId, row.noteFrom], [noteIdOf(own[0].trade), null]);
  }
  /* Written earlier under the entry of the press: found with that entry gone too — and the trade's own key is where it is rewritten. */
  for (const entries of [[kept], []]) {
    const rows = journalOf({ trades: own, market, kept: entries, notes: { [kept.id]: "kept to the plan" } });
    assert.deepEqual(
      rows.map((r) => r.entry.note),
      ["kept to the plan", null],
      "one line, one trade: the nearest of its market and side",
    );
    assert.deepEqual([rows[0].noteId, rows[0].noteFrom], [noteIdOf(own[0].trade), kept.id]);
  }
  /* Both: the trade's own key wins, and the old line is not handed to another trade. */
  const both = notesOfTrades(
    own.map((o) => o.trade),
    { [kept.id]: "old", [noteIdOf(own[0].trade)]: "new" },
  );
  assert.deepEqual([...both.values()].map((n) => n.note), ["new"]);
  /* Past `PLAN.matchMs`, or another side: not this trade's. */
  assert.equal(notesOfTrades([own[0].trade], { [`ETH:short:${AT - HOUR + PLAN.matchMs + 1}`]: "far" }).size, 0);
  assert.equal(notesOfTrades([own[0].trade], { [`ETH:long:${AT - HOUR}`]: "other side" }).size, 0);
  /* A market with a colon in its name. */
  assert.equal(notesOfTrades([{ ...own[0].trade, coin: "xyz:NVDA", id: "x" }], { [`xyz:NVDA:short:${AT - HOUR + 900}`]: "hip-3" }).get("x")?.note, "hip-3");
});

/* --------------------------------------------- what the week leaves out -- */

test("tradesOutside and weekGap: the trades closed this week that the journal cannot count, and the fills not read — said, never dropped in silence", () => {
  const week = weekBounds(AT, 0);
  const since = AT - 30 * DAY;
  const body = [
    /* Opened 35 days ago by hand, closed this week. */
    ...trip({ coin: "ETH", side: "long", open: 3_000, close: 3_100, sz: 1, at: AT - 35 * DAY, closeAt: AT - HOUR }),
    /* Already open at the oldest fill read, closed this week. */
    raw({ coin: "SOL", px: 180, sz: 10, side: "A", time: week.since + HOUR, start: 10, dir: "Close Long", pnl: 20 }),
    /* Already open, closed last week: not this week's gap. */
    raw({ coin: "DOGE", px: 0.2, sz: 100, side: "A", time: week.since - DAY, start: 100, dir: "Close Long" }),
    /* An algorithm's, old: never the person's, never a gap. */
    ...trip({ coin: "HYPE", side: "long", open: 40, close: 41, sz: 10, at: AT - 40 * DAY, closeAt: AT - 2 * HOUR, cloid: "0xa1000000000000000000000000000003" }),
    /* Counted. */
    ...trip({ side: "long", open: 97_000, close: 98_000, sz: 0.1, at: AT - 3 * HOUR, closeAt: AT - 2 * HOUR }),
  ];
  const fills = journalFillsOf(body, OWNER, byOf);
  const outside = tradesOutside(OWNER, fills, since);
  assert.deepEqual(outside.map((t) => t.coin).sort(), ["DOGE", "ETH", "SOL"]);
  assert.deepEqual(ownTrades(OWNER, fills, since).map((o) => o.trade.coin), ["BTC"]);
  const oldest = Math.min(...fills.map((f) => f.fill.time));
  assert.deepEqual(weekGap({ outside, readFrom: oldest, capped: false, now: AT, offset: 0 }), { trades: 2, before: null });
  /* Hyperliquid served its newest 2,000 and the oldest of them is inside the week: the week before it is not read. */
  assert.deepEqual(weekGap({ outside: [], readFrom: week.since + 5 * HOUR, capped: true, now: AT, offset: 0 }), { trades: 0, before: week.since + 5 * HOUR });
  assert.deepEqual(weekGap({ outside: [], readFrom: week.since - HOUR, capped: true, now: AT, offset: 0 }), { trades: 0, before: null }, "read from before the week: whole");
  assert.deepEqual(weekGap({ outside: [], readFrom: week.since + HOUR, capped: false, now: AT, offset: 0 }), { trades: 0, before: null }, "not capped: the account has no older fills");
});

/* --------------------------------------------- the account's funding -- */

test("funding is kept whole: on the trades plus on none adds up to every payment, each once however often read", () => {
  const fills = journalFillsOf(
    [
      /* A long already open before the fills read (its first fill closes it): its earlier hours are on no trade. */
      raw({ px: 97_000, sz: 0.1, side: "A", time: TOP - 6 * HOUR, start: 0.1, dir: "Close Long", pnl: 10 }),
      ...trip({ side: "long", open: 97_000, close: 97_500, sz: 0.1, at: TOP - 5 * HOUR + 60_000, closeAt: TOP - 3 * HOUR - 60_000 }),
      ...trip({ coin: "ETH", side: "short", open: 3_600, close: 3_500, sz: 1, at: TOP - 4 * HOUR + 1, closeAt: TOP - HOUR + 1, cloid: "0xa1" + "0".repeat(30) }),
    ],
    OWNER,
    byOf,
  );
  const funding = parseUserFunding([
    pay(TOP - 7 * HOUR, -0.7, 0.1),
    pay(TOP - 4 * HOUR, -1.2, 0.1),
    pay(TOP - 4 * HOUR, -1.2, 0.1),
    pay(TOP - 3 * HOUR, 0.3, -1, "ETH"),
    pay(TOP - 2 * HOUR, 0.5, -1, "ETH"),
    /* An hour no trade held: a market the fills never touched. */
    pay(TOP - 2 * HOUR, -4, 2, "SOL"),
  ]);
  const laid = fundingLaid(OWNER, fills, funding);
  assert.ok(near(laid.total, -0.7 - 1.2 + 0.3 + 0.5 - 4), `${laid.total}`);
  assert.ok(near(laid.onTrades + laid.loose, laid.total));
  assert.ok(near(laid.onTrades, -1.2 + 0.3 + 0.5), "the long's hour and the algorithm's short's two");
  assert.ok(near(laid.loose, -0.7 - 4));
  /* The person's own trades carry only theirs: the algorithm's hours are on its own trade, not on the person's. */
  const own = ownTrades(OWNER, fills, -Infinity, funding);
  assert.deepEqual(own.map((o) => o.trade.coin), ["BTC"]);
  assert.ok(near(own[0].trade.funding, -1.2));
});

test("funding: two trades of one market with hours between them — each its own hours, the flat hours between on neither", () => {
  const body = [
    ...trip({ side: "long", open: 97_000, close: 97_400, sz: 0.1, at: TOP - 8 * HOUR + 1, closeAt: TOP - 6 * HOUR + 1 }),
    ...trip({ side: "short", open: 97_400, close: 97_000, sz: 0.2, at: TOP - 3 * HOUR + 1, closeAt: TOP - HOUR + 1 }),
  ];
  const fills = journalFillsOf(body, OWNER, byOf);
  const funding = parseUserFunding([
    pay(TOP - 7 * HOUR, -1, 0.1),
    pay(TOP - 6 * HOUR, -1.5, 0.1),
    /* Between the two: a position the fills do not show (another app's, a vault's) — on neither trade. */
    pay(TOP - 4 * HOUR, -9, 0.5),
    pay(TOP - 2 * HOUR, 2, -0.2),
    pay(TOP - HOUR, 2.5, -0.2),
  ]);
  const [short, long] = ownTrades(OWNER, fills, -Infinity, funding);
  assert.ok(near(long.trade.funding, -2.5), `${long.trade.funding}`);
  assert.ok(near(short.trade.funding, 4.5), `${short.trade.funding}`);
  const laid = fundingLaid(OWNER, fills, funding);
  assert.ok(near(laid.loose, -9));
  assert.ok(near(laid.onTrades + laid.loose, laid.total));
});

test("ownFundingSpans: the own trades' hours only, joined where the hours between hold fewer rows than another read weighs", () => {
  const trade = (coin, openedAt, closedAt) => ({ id: `${coin}:${openedAt}`, coin, side: "long", openedAt, closedAt, partial: false, size: 1, entryPrice: 1, exitPrice: 1, fills: 2, feeHyperliquid: 0, feeRyntra: 0, funding: 0, closedPnl: 0, net: 0, entries: [] });
  const a = trade("BTC", AT - 10 * DAY, AT - 10 * DAY + 2 * HOUR);
  const b = trade("ETH", AT - 2 * DAY, AT - 2 * DAY + 3 * HOUR);
  const c = trade("BTC", AT - HOUR, null);
  /* Nothing else held: the eight days between hold no rows — read through as one. */
  assert.deepEqual(ownFundingSpans([a, b, c], [a, b, c], AT), [{ from: a.openedAt, to: AT }]);
  /* A position held all along beside them (8 days of it: 192 rows), three more: 768 — past one read's weight. */
  const algo = ["SOL", "AVAX", "DOGE"].map((coin) => trade(coin, AT - 30 * DAY, null));
  assert.deepEqual(ownFundingSpans([a, b, c], [a, b, c, ...algo], AT), [{ from: a.openedAt, to: a.closedAt }, { from: b.openedAt, to: AT }]);
  /* A HIP-3 trade: its hours are asked for only on a dex shown live to give them whole; a new or unread dex — never. */
  assert.deepEqual([...HIP3_FUNDING_DEXES].sort(), ["io", "mkts", "para", "xyz"]);
  for (const coin of ["BTC", "xyz:TSLA", "io:NVDA", "para:DRV", "mkts:BVIV"]) assert.equal(ownFundingKnown(coin), true, coin);
  for (const coin of ["flx:TSLA", "km:US500", "newdex:NVDA", "XYZ:TSLA"]) assert.equal(ownFundingKnown(coin), false, coin);
  assert.deepEqual([dexOf("xyz:NVDA"), dexOf("BTC")], ["xyz", null]);
  assert.deepEqual(ownFundingSpans([trade("xyz:TSLA", AT - DAY, AT - DAY + HOUR)], [], AT), [{ from: AT - DAY, to: AT - DAY + HOUR }]);
  assert.deepEqual(ownFundingSpans([trade("newdex:TSLA", AT - DAY, AT - DAY + HOUR)], [], AT), [], "an unknown dex's hours are not asked for");
  /* Not past the hours settled; a trade opened after them, none. */
  assert.deepEqual(ownFundingSpans([trade("BTC", AT - 2 * HOUR, AT)], [], AT - HOUR), [{ from: AT - 2 * HOUR, to: AT - HOUR }]);
  assert.deepEqual(ownFundingSpans([trade("BTC", AT, null)], [], AT - HOUR), []);
  assert.ok(heldTrades(OWNER, journalFillsOf(trip({ side: "long", open: 1, close: 2, sz: 1, at: AT - HOUR, closeAt: AT, cloid: "0xa1" + "0".repeat(30) }), OWNER, byOf)).length === 1, "an algorithm's trade is held too");
});

test("unreadParts and fundedTrades: what is left to read; a trade carries its funding only where every hour of it was read", () => {
  assert.deepEqual(unreadParts([{ from: 0, to: 100 }], [{ from: 10, to: 20 }, { from: 15, to: 40 }, { from: 90, to: 120 }]), [{ from: 0, to: 10 }, { from: 40, to: 90 }]);
  assert.deepEqual(unreadParts([{ from: 0, to: 100 }], [{ from: -5, to: 100 }]), []);
  assert.deepEqual(unreadParts([{ from: 0, to: 10 }, { from: 50, to: 60 }], []), [{ from: 0, to: 10 }, { from: 50, to: 60 }]);
  const body = [
    ...trip({ side: "long", open: 97_000, close: 97_500, sz: 0.1, at: TOP - 6 * HOUR + 1, closeAt: TOP - 4 * HOUR + 1 }),
    ...trip({ coin: "ETH", side: "long", open: 3_000, close: 3_100, sz: 1, at: TOP - 3 * HOUR + 1, closeAt: TOP - HOUR + 1 }),
  ];
  const own = ownTrades(OWNER, journalFillsOf(body, OWNER, byOf), -Infinity, parseUserFunding([pay(TOP - 5 * HOUR, -1, 0.1), pay(TOP - 2 * HOUR, -2, 1, "ETH")]));
  const { own: after, funded } = fundedTrades(own, [{ from: TOP - 6 * HOUR, to: TOP - 4 * HOUR + 1 }], AT);
  const btc = after.find((o) => o.trade.coin === "BTC").trade;
  const eth = after.find((o) => o.trade.coin === "ETH").trade;
  assert.deepEqual([funded.has(btc.id), funded.has(eth.id)], [true, false]);
  assert.ok(near(btc.funding, -1));
  assert.equal(eth.funding, 0, "its hours not read: after fees only, never a part as if it were all");
  assert.ok(near(eth.net, 100 - 2 * 0.5));
});

test("tradeFundingRead: a trade that held no hour mark paid none — known without a read; one that held a mark, only where read", () => {
  const top = 1_800_000 * HOUR;
  /* Twelve minutes within one hour: no mark held. */
  assert.equal(noHourMark({ from: top + 13 * 60_000, to: top + 25 * 60_000 }), true);
  assert.equal(tradeFundingRead({ coin: "SOL", openedAt: top + 13 * 60_000, closedAt: top + 25 * 60_000 }, [], top + HOUR), true);
  /* Over the hour: the mark held, read or not. */
  assert.equal(noHourMark({ from: top - 5 * 60_000, to: top + 5 * 60_000 }), false);
  assert.equal(tradeFundingRead({ coin: "SOL", openedAt: top - 5 * 60_000, closedAt: top + 5 * 60_000 }, [], top + HOUR), false);
  assert.equal(tradeFundingRead({ coin: "SOL", openedAt: top - 5 * 60_000, closedAt: top + 5 * 60_000 }, [{ from: top - HOUR, to: top + HOUR }], top + HOUR), true);
  /* Opened within the minute a payment lands after its mark: counted as held, so read. */
  assert.equal(noHourMark({ from: top + 30_000, to: top + 10 * 60_000 }), false);
  /* An open trade runs to `until`. */
  assert.equal(tradeFundingRead({ coin: "SOL", openedAt: top + 60 * 1000 * 2, closedAt: null }, [], top + 30 * 60_000), true);
  assert.equal(tradeFundingRead({ coin: "SOL", openedAt: top + 60 * 1000 * 2, closedAt: null }, [], top + HOUR + 60_000), false);
  /* A market of a dex not shown to give its funding: never, with no mark or read whole. */
  assert.equal(tradeFundingRead({ coin: "newdex:TSLA", openedAt: top + 13 * 60_000, closedAt: top + 25 * 60_000 }, [], top + HOUR), false);
  assert.equal(tradeFundingRead({ coin: "newdex:TSLA", openedAt: top - HOUR, closedAt: top + HOUR }, [{ from: top - 2 * HOUR, to: top + 2 * HOUR }], top + 3 * HOUR), false);
  /* A HIP-3 market of a dex shown so, like a perp: only where every hour was read. */
  assert.equal(tradeFundingRead({ coin: "xyz:NVDA", openedAt: top - HOUR, closedAt: top + HOUR }, [], top + 3 * HOUR), false);
  assert.equal(tradeFundingRead({ coin: "xyz:NVDA", openedAt: top - HOUR, closedAt: top + HOUR }, [{ from: top - 2 * HOUR, to: top + 2 * HOUR }], top + 3 * HOUR), true);
});

test("ownFundingSpans: a span of more rows than a page is cut into pieces of about a page, end to end, none left out", () => {
  const trade = (coin, openedAt, closedAt) => ({ id: `${coin}:${openedAt}`, coin, side: "long", openedAt, closedAt, partial: false, size: 1, entryPrice: 1, exitPrice: 1, fills: 2, feeHyperliquid: 0, feeRyntra: 0, funding: 0, closedPnl: 0, net: 0, entries: [] });
  /* Own trades every 18 hours for 30 days, twelve markets held beside them all along: about 9,000 rows in one span. */
  const own = Array.from({ length: 40 }, (_, i) => trade("BTC", AT - 30 * DAY + i * 18 * HOUR, AT - 30 * DAY + i * 18 * HOUR + 4 * HOUR));
  const held = [...own, ...Array.from({ length: 12 }, (_, i) => trade(`C${i}`, AT - 31 * DAY, null))];
  const spans = ownFundingSpans(own, held, AT);
  assert.ok(spans.length >= 18 && spans.length <= 24, `${spans.length} pieces`);
  assert.equal(spans[0].from, own[0].openedAt);
  assert.equal(spans.at(-1).to, own.at(-1).closedAt);
  for (let i = 1; i < spans.length; i += 1) assert.equal(spans[i].from, spans[i - 1].to, "end to end");
  for (const s of spans.slice(0, -1)) assert.equal(s.to % HOUR, HOUR / 2, "cut at a half hour, never on a payment's hour");
  /* Every piece within a page: at most 13 markets an hour. */
  for (const s of spans) assert.ok(Math.ceil((s.to - s.from) / HOUR) * 13 <= 500 + 13, `${(s.to - s.from) / HOUR} hours`);
});
