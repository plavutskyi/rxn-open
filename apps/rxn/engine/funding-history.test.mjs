import assert from "node:assert/strict";
import test from "node:test";

import { HOUR_MS, HISTORY_HOURS } from "./funding.ts";
import { FundingHistorySource, PAGES_PER_MINUTE, PAGE_ROWS, parseUniverse } from "./funding-history.ts";

function memoryCache() {
  const rows = new Map();
  return {
    rows,
    async get(key) {
      return rows.get(key) ?? null;
    },
    async set(key, value) {
      rows.set(key, structuredClone(value));
    },
  };
}

/* Hyperliquid as the live API answers: settled hours a few ms after the hour, ascending, 500 a page. */
function venue(settledUpTo, { coins = ["BTC", "ETH"], delisted = ["MATIC"] } = {}) {
  const calls = [];
  const info = async (body) => {
    calls.push(body);
    if (body.type === "meta") return { universe: [...coins.map((name) => ({ name })), ...delisted.map((name) => ({ name, isDelisted: true }))] };
    if (body.type !== "fundingHistory") throw new Error("unexpected");
    const out = [];
    for (let hour = Math.ceil(body.startTime / HOUR_MS) * HOUR_MS; hour <= settledUpTo() && out.length < PAGE_ROWS; hour += HOUR_MS) {
      const time = hour + 61;
      if (time < body.startTime) continue;
      out.push({ coin: body.coin, fundingRate: String((hour / HOUR_MS) % 7 === 0 ? 0.00002 : 0.0000125), premium: "-0.0001", time });
    }
    return out;
  };
  return { info, calls };
}

test("the first read pages back 90 days; the next hour costs one short page; a read within the hour costs nothing", async () => {
  let now = 500_000 * HOUR_MS + 30 * 60_000;
  const settled = () => Math.floor(now / HOUR_MS) * HOUR_MS;
  const { info, calls } = venue(settled);
  const cache = memoryCache();
  const source = new FundingHistorySource(info, cache, () => now);

  const first = await source.read("BTC");
  const pages = calls.filter((call) => call.type === "fundingHistory");
  assert.equal(pages.length, Math.ceil(HISTORY_HOURS / PAGE_ROWS));
  assert.equal(first.hours.length, HISTORY_HOURS);
  assert.equal(first.hours.at(-1)[0] * HOUR_MS, settled());

  now += 10 * 60_000;
  await source.read("BTC");
  assert.equal(calls.filter((call) => call.type === "fundingHistory").length, pages.length);

  const keptUpTo = settled();
  now += HOUR_MS;
  const later = await source.read("BTC");
  const after = calls.filter((call) => call.type === "fundingHistory");
  assert.equal(after.length, pages.length + 1);
  /* Only the hours after the newest kept one are asked for. */
  assert.equal(after.at(-1).startTime, keptUpTo + HOUR_MS);
  assert.equal(later.hours.length, HISTORY_HOURS);
  assert.equal(later.hours.at(-1)[0] * HOUR_MS, settled());
});

test("another instance reads the shared cache: no new pages within the hour", async () => {
  const now = 500_000 * HOUR_MS + 5 * 60_000;
  const settled = () => Math.floor(now / HOUR_MS) * HOUR_MS;
  const cache = memoryCache();
  const one = venue(settled);
  await new FundingHistorySource(one.info, cache, () => now).read("ETH");
  const two = venue(settled);
  const read = await new FundingHistorySource(two.info, cache, () => now).read("ETH");
  assert.equal(read.hours.length, HISTORY_HOURS);
  assert.equal(two.calls.filter((call) => call.type === "fundingHistory").length, 0);
});

test("a market Hyperliquid does not list — or delisted — is no read and no cache row", async () => {
  const now = 500_000 * HOUR_MS;
  const { info, calls } = venue(() => now);
  const cache = memoryCache();
  const source = new FundingHistorySource(info, cache, () => now);
  assert.equal(await source.read("MATIC"), null);
  assert.equal(await source.read("NOPE"), null);
  assert.equal(calls.filter((call) => call.type === "fundingHistory").length, 0);
  assert.deepEqual([...cache.rows.keys()].filter((key) => key.startsWith("history:")), []);
});

test("two readers of one market at once share one read", async () => {
  const now = 500_000 * HOUR_MS;
  const { info, calls } = venue(() => now);
  const source = new FundingHistorySource(info, memoryCache(), () => now);
  const [a, b] = await Promise.all([source.read("BTC"), source.read("BTC")]);
  assert.equal(a, b);
  assert.equal(calls.filter((call) => call.type === "fundingHistory").length, Math.ceil(HISTORY_HOURS / PAGE_ROWS));
});

test("past the minute's budget: what is kept is answered; with nothing kept, a refusal — never another read", async () => {
  let now = 500_000 * HOUR_MS + 1_000;
  const { info, calls } = venue(() => Math.floor(now / HOUR_MS) * HOUR_MS, { coins: ["A", "B", "C", "D", "E"] });
  const source = new FundingHistorySource(info, memoryCache(), () => now);
  const done = [];
  for (const coin of ["A", "B", "C", "D", "E"]) {
    try {
      done.push((await source.read(coin)).coin);
    } catch (error) {
      assert.equal(error.code, "BUSY");
    }
  }
  assert.ok(calls.filter((call) => call.type === "fundingHistory").length <= PAGES_PER_MINUTE);
  assert.ok(done.length >= 1 && done.length < 5);
  /* An hour on, the kept market needs one page, and gets it. */
  now += HOUR_MS;
  const again = await source.read(done[0]);
  assert.equal(again.coin, done[0]);
});

test("the universe leaves delisted markets out", () => {
  assert.deepEqual(parseUniverse({ universe: [{ name: "BTC" }, { name: "MATIC", isDelisted: true }, { nope: 1 }] }), ["BTC"]);
  assert.equal(parseUniverse([]), null);
});

test("pages read before the budget ran out are kept, and the next minute goes on from the last of them", async () => {
  let now = 500_000 * HOUR_MS + 1_000;
  const { info, calls } = venue(() => Math.floor(now / HOUR_MS) * HOUR_MS);
  const cache = memoryCache();
  const source = new FundingHistorySource(info, cache, () => now);
  /* Three markets at once on a cold instance: one list read, then pages until the budget is spent. */
  const reads = await Promise.allSettled(["BTC", "ETH", "BTC"].map((coin) => source.read(coin)));
  assert.equal(calls.filter((call) => call.type === "meta").length, 1);
  assert.ok(calls.length <= PAGES_PER_MINUTE);
  const first = reads.map((entry) => entry.value).filter(Boolean);
  assert.ok(first.length >= 1);
  const partial = first.find((history) => history.hours.length < HISTORY_HOURS) ?? first[0];
  const before = partial.hours.length;
  /* A minute later: only the hours after what was kept. */
  now += 61_000;
  const resumed = await source.read(partial.coin);
  assert.ok(resumed.hours.length >= before);
  const asked = calls.filter((call) => call.type === "fundingHistory" && call.coin === partial.coin).at(-1);
  assert.ok(asked.startTime > now - HISTORY_HOURS * HOUR_MS);
});

test("with the list of markets out of reach, a market already kept is answered from what is kept", async () => {
  const now = 500_000 * HOUR_MS + 1_000;
  const cache = memoryCache();
  const first = venue(() => Math.floor(now / HOUR_MS) * HOUR_MS);
  await new FundingHistorySource(first.info, cache, () => now).read("BTC");
  cache.rows.delete("universe:v1");
  const down = async () => {
    throw new Error("hyperliquid down");
  };
  const kept = await new FundingHistorySource(down, cache, () => now + 30 * 60_000).read("BTC");
  assert.equal(kept.hours.length, HISTORY_HOURS);
  await assert.rejects(new FundingHistorySource(down, cache, () => now).read("ETH"));
});

test("a first read cut short is not complete; once read to the end it stays complete, only older", async () => {
  let now = 500_000 * HOUR_MS + 1_000;
  const { info } = venue(() => Math.floor(now / HOUR_MS) * HOUR_MS, { coins: ["A", "B", "C"] });
  const cache = memoryCache();
  const source = new FundingHistorySource(info, cache, () => now);
  const reads = [];
  for (const coin of ["A", "B", "C"]) reads.push(await source.read(coin).catch(() => null));
  /* 12 pages: A whole (5), B whole (5), C cut short after 1 (the list took one). */
  assert.deepEqual(reads.map((history) => history?.complete), [true, true, false]);
  assert.ok(reads[2].hours.length < HISTORY_HOURS);
  now += 61_000;
  const c = await source.read("C");
  assert.equal(c.complete, true);
  assert.equal(c.hours.length, HISTORY_HOURS);
  /* Hyperliquid down hours later: what was read in full is still complete — older, not cut short. */
  const down = async () => {
    throw new Error("down");
  };
  const later = await new FundingHistorySource(down, cache, () => now + 5 * HOUR_MS).read("C");
  assert.equal(later.complete, true);
});
