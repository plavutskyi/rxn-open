/**
 * The trader score's server side: its reads of Hyperliquid on the recorded accounts, its share links — never
 * a referral code on X unless the person adds it where that is offered — and its months.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { GUARD_TAG, NOT_ENOUGH, parseTradeKey } from "../../engine/discipline.ts";
import { receiptCardPath, receiptPath, scoreApiPath, scoreCardPath, scorePath, shortAddress } from "./paths.ts";
import { readReceipt, readScore } from "./read.ts";
import { EMPTY, UNREAD, LOOSE, NEWCOMER, RECORDED_AT, recordedInfo, STEADY } from "./recorded.ts";
import { codeOnXOffered, linkFor, NO_CODE_ON_X, siteSnippet, tgShare, xIntent } from "./share.ts";
import { askedMonth, fixturesOf } from "./serve.ts";

test("the Guard's tag is «rxnguard» in hex, as every Guard order's id begins: the score never counts it as the trader's stop", () => {
  assert.equal(GUARD_TAG, `0x${Buffer.from("rxnguard").toString("hex")}`);
});


test("a steady account: a share of stops from the opening, a drawdown of its own PnL line, no liquidation", async () => {
  const d = await readScore(recordedInfo, STEADY, null, RECORDED_AT);
  assert.ok(d.trades >= 20);
  assert.equal(typeof d.stops.share, "number");
  assert.ok(d.stops.share > 0.7);
  assert.equal(d.liquidations, 0);
  assert.ok(d.drawdown && d.drawdown.usd > 0 && d.drawdown.pct > 0 && d.drawdown.pct < 0.2);
  assert.equal(d.history.whole, true);
  assert.equal(d.recent.length, 12);
});

test("a loose account: few stops, its liquidations, a deep fall — said as plainly as the steady one's", async () => {
  const d = await readScore(recordedInfo, LOOSE, null, RECORDED_AT);
  assert.ok(d.stops.share < 0.4);
  assert.equal(d.liquidations, 2);
  assert.ok(d.drawdown.pct > 0.3);
});

test("a newcomer: not enough fills, never a share of four", async () => {
  const d = await readScore(recordedInfo, NEWCOMER, null, RECORDED_AT);
  assert.equal(d.trades, 4);
  assert.equal(d.stops.share, NOT_ENOUGH);
});

test("an empty account: nothing counted", async () => {
  const e = await readScore(recordedInfo, EMPTY, null, RECORDED_AT);
  assert.equal(e.trades, 0);
  assert.equal(e.period, null);
});

test("orders and history that do not answer: stops unknown and the drawdown not read — never zeros", async () => {
  const d = await readScore(recordedInfo, UNREAD, null, RECORDED_AT);
  assert.ok(d.trades > 10);
  assert.equal(d.stops.known, 0);
  assert.equal(d.stops.unknown, d.trades);
  assert.equal(d.stops.share, NOT_ENOUGH);
  assert.equal(d.drawdown, null);
  assert.ok(d.recent.every((r) => r.stop === "unknown"));
});

test("a month: the trades that closed in it, read page by page from before it", async () => {
  const all = await readScore(recordedInfo, STEADY, null, RECORDED_AT);
  const nov = await readScore(recordedInfo, STEADY, "2026-11", RECORDED_AT);
  assert.equal(nov.window.month, "2026-11");
  assert.ok(nov.recent.every((r) => r.closedAt >= Date.UTC(2026, 10, 1) && r.closedAt < Date.UTC(2026, 11, 1)));
  assert.ok(nov.trades > 0 && nov.trades < all.trades);
});

test("every receipt the score lists opens, with its funding, its stop and its deepest point", async () => {
  const d = await readScore(recordedInfo, STEADY, null, RECORDED_AT);
  for (const line of d.recent.slice(0, 4)) {
    const r = await readReceipt(recordedInfo, STEADY, parseTradeKey(line.key), RECORDED_AT);
    assert.ok(r, line.key);
    assert.equal(r.key, line.key);
    assert.equal(r.stop.kind, line.stop);
    assert.ok(Math.abs(r.net - (r.pnl - r.fees + r.funding)) < 1e-9);
    assert.ok(r.drawdown && r.drawdown.pct >= 0);
  }
  const missing = await readReceipt(recordedInfo, STEADY, { coin: "BTC", openedAt: RECORDED_AT - 3_600_000, closedAt: RECORDED_AT - 60_000 }, RECORDED_AT);
  assert.equal(missing, null);
});

test("X never gets the code unless the person adds it where offered; Telegram, messages and sites carry it", () => {
  const url = "https://rxn.gg/score/0x1111111111111111111111111111111111111111";
  assert.equal(linkFor(url, "x", "alice"), url);
  assert.equal(linkFor(url, "x", "alice", true), `${url}?ref=partner-x&via=alice`);
  assert.equal(linkFor(url, "tg", "alice"), `${url}?ref=partner-tg&via=alice`);
  assert.equal(linkFor(url, "dm", "alice"), `${url}?ref=partner&via=alice`);
  assert.equal(linkFor(url, "site", "Alice "), `${url}?ref=partner-embed&via=alice`);
  assert.equal(linkFor(url, "tg", "0x4480dcf81d177a4295b4ff32393ebeda35bb02e2"), url, "an address is no code");
  assert.equal(linkFor(url, "tg", null), url);
  assert.ok(xIntent("words", url).startsWith("https://x.com/intent/tweet?text=words&url="));
  assert.ok(tgShare("words", url).startsWith("https://t.me/share/url?url="));
  assert.ok(!siteSnippet(url, `${url}/og.png`, 'a "b" <c>').includes("<c>"));
});

test("a code on X is not offered in the EU, in Australia, or where the place is not known", () => {
  assert.equal(NO_CODE_ON_X.size, 28);
  for (const c of ["DE", "FR", "IE", "au", "PL"]) assert.equal(codeOnXOffered(c), false, c);
  for (const c of [null, undefined, "", "XX1", "EU"]) assert.equal(codeOnXOffered(c), c === "EU", String(c));
  for (const c of ["US", "GB", "UA", "JP", "BR"]) assert.equal(codeOnXOffered(c), true, c);
});

test("addresses: the page, its month, a receipt and their cards and JSON", () => {
  const a = "0x1111111111111111111111111111111111111111";
  assert.equal(scorePath(a), `/score/${a}`);
  assert.equal(scorePath(a, "2026-11"), `/score/${a}?month=2026-11`);
  assert.equal(scoreCardPath(a, "2026-11"), `/score/${a}/og.png?month=2026-11`);
  assert.equal(receiptPath(a, "1-2-BTC"), `/score/${a}/t/1-2-BTC`);
  assert.equal(receiptCardPath(a, "1-2-BTC"), `/score/${a}/t/1-2-BTC/og.png`);
  assert.equal(scoreApiPath(a), `/api/score/${a}`);
  assert.equal(shortAddress(a), "0x1111…1111");
});

test("a month asked: not after this one, not before Hyperliquid's records; recorded answers never on Production", () => {
  const now = Date.UTC(2026, 10, 17);
  assert.equal(askedMonth("2026-11", now), "2026-11");
  assert.equal(askedMonth("2026-12", now), null);
  assert.equal(askedMonth("2022-12", now), null);
  assert.equal(askedMonth("2026-1", now), null);
  assert.equal(askedMonth(["2026-11"], now), null);
  assert.equal(fixturesOf({ RXN_SCORE_FIXTURES: "on" }), true);
  assert.equal(fixturesOf({ RXN_SCORE_FIXTURES: "on", VERCEL_ENV: "production" }), false);
  assert.equal(fixturesOf({}), false);
});
