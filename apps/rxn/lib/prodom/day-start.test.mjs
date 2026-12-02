import assert from "node:assert/strict";
import test from "node:test";

import { dayStart, MIDS_OLD_MS, spotMidNow } from "./day-start.ts";

/**
 * A spot pair's price at the day's start and its price now, for spot's day on the desk. Before, the live day
 * counted a coin from what it once cost, and a coin no book on the page showed was valued at the price the list of pairs
 * had when it was read — a fall since then was not seen.
 */

const MIDNIGHT = Date.UTC(2026, 10, 23, 0, 0, 0);
const settle = () => new Promise((r) => setTimeout(r, 0));

function venue(answer) {
  const asked = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    const json = answer(body);
    return { ok: json !== undefined, status: json === undefined ? 500 : 200, json: async () => json };
  };
  return asked;
}

test("the price at midnight from the pair's candles of the day before: read once, then known", async () => {
  const asked = venue((body) => (body.type === "candleSnapshot" ? [{ t: MIDNIGHT - 900_000, T: MIDNIGHT - 1, s: body.req.coin, i: "15m", o: "10", c: "11", h: "12", l: "9", v: "1", n: 1 }, { t: MIDNIGHT, T: MIDNIGHT + 899_999, s: body.req.coin, i: "15m", o: "11.5", c: "12", h: "12", l: "11", v: "1", n: 1 }] : undefined));
  assert.equal(dayStart("@107", MIDNIGHT, () => 99), null, "not known yet: the day waits");
  await settle();
  assert.equal(dayStart("@107", MIDNIGHT, () => 99), 11.5, "the open of the candle that opens at midnight — never the price now");
  assert.equal(asked.length, 1, "read once");
  assert.deepEqual(asked[0].req, { coin: "@107", interval: "15m", startTime: MIDNIGHT - 86_400_000, endTime: MIDNIGHT + 900_000 });
});

test("no candle in the day before: the first price seen today stands for midnight, kept — never today's every price", async () => {
  venue((body) => (body.type === "candleSnapshot" ? [] : undefined));
  assert.equal(dayStart("@300", MIDNIGHT, () => 5), null);
  await settle();
  assert.equal(dayStart("@300", MIDNIGHT, () => 5), 5, "the first price seen");
  assert.equal(dayStart("@300", MIDNIGHT, () => 3), 5, "kept: a fall since is today's loss");
  assert.equal(dayStart("@301", MIDNIGHT, () => null), null);
});

test("a read that failed says nothing and is asked again after a while, not at once", async () => {
  const asked = venue(() => undefined);
  assert.equal(dayStart("@400", MIDNIGHT, () => 1), null);
  await settle();
  assert.equal(dayStart("@400", MIDNIGHT, () => 1), null, "failed: not known, never a guess");
  assert.equal(asked.length, 1, "not asked again at once");
});

test("the middle now of a pair no book shows: the venue's list of middles, read again once old", async () => {
  let mid = "42.5";
  const asked = venue((body) => (body.type === "allMids" ? { "@107": mid, BTC: "97000" } : undefined));
  assert.equal(spotMidNow("@107"), undefined, "not read yet: not «no price»");
  await settle();
  assert.equal(spotMidNow("@107"), 42.5);
  mid = "40";
  assert.equal(spotMidNow("@107"), 42.5, "fresh: not read again");
  assert.equal(asked.filter((b) => b.type === "allMids").length, 1);
  assert.equal(spotMidNow("@999"), null, "the venue lists no middle: no market");
});

test("middles too old to tell the price now are not read: a list the venue stopped answering never stands for now", async () => {
  venue(() => undefined);
  const later = Date.now() + MIDS_OLD_MS + 1_000;
  assert.equal(spotMidNow("@107", later), undefined, "the old rule: the last list, however old, stood for the price now");
});
