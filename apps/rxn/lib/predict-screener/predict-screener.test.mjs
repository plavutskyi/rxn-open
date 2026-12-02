import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { predictScreenerOn, PREDICT_SCREENER_FLAG, PREDICT_SCREENER_PATH } from "./flag.ts";
import { BOOKS_FIRST, BOOKS_PER_READ, CANDLES_FIRST, bookOf, candlesOf, readScreen, screenCache, screenState, FRESH_MS, RETRY_MS } from "./read.ts";
import { heldOrder, lensCounts, liveOf, screenRows } from "./rows.ts";
import { wireOf } from "./wire.ts";
import { screenPrefixOf, screenReaders, SCREEN_MORE_SHARE, SCREEN_SHARE } from "./serve.ts";
import { v1PrefixOf } from "../v1/server.ts";
import { memoryWindow } from "../v1/window.ts";

/**
 * The prediction screener's data — one read on the server for every visitor, a bounded number of books and
 * candles a read, and rows the page only shows.
 */

const FIX = JSON.parse(readFileSync(new URL("../predictions/fixtures/outcomes.json", import.meta.url), "utf8"));
const HOUR = 3_600_000;
/** The fixture's markets end on 1–7.11.2026 and later: a moment before all of them. */
const NOW = Date.UTC(2026, 9, 31, 12, 0);

/** Hyperliquid's `/info` on the fixture: the list, the day, a book a side, a week of hourly candles; each read counted. */
function venue({ failDay = false } = {}) {
  const asked = [];
  const info = async (body) => {
    asked.push(body);
    switch (body.type) {
      case "outcomeMeta":
        return FIX.outcomeMeta;
      case "outcomeTemplates":
        return FIX.outcomeTemplates;
      case "spotMetaAndAssetCtxs":
        if (failDay) throw new Error("not answered");
        return [{ universe: [], tokens: [] }, FIX.ctxs];
      case "l2Book": {
        const p = FIX.chance[String(Math.floor(Number(body.coin.slice(1)) / 10))] ?? 0.5;
        return { coin: body.coin, time: NOW, levels: [[{ px: String(p - 0.005), sz: "2000", n: 1 }, { px: String(p - 0.01), sz: "3000", n: 1 }], [{ px: String(p + 0.005), sz: "2000", n: 1 }, { px: String(p + 0.01), sz: "3000", n: 1 }]] };
      }
      case "candleSnapshot": {
        if (!body.req.coin.startsWith("#")) return Array.from({ length: 192 }, (_, i) => ({ t: NOW - (192 - i) * 900_000, T: NOW - (191 - i) * 900_000 - 1, o: "100000", c: String(100_000 * (1 + 0.002 * Math.sin(i))), v: "10" }));
        const out = [];
        for (let h = 7 * 24; h >= 0; h -= 1) {
          const t = NOW - h * HOUR;
          out.push({ t, T: t + HOUR - 1, o: "0.40", c: h === 1 ? "0.40" : "0.41", v: "1000" });
        }
        return out;
      }
      case "allMids":
        return body.dex === "xyz" ? { "xyz:SP500": "6950" } : { BTC: "108000", SOL: "195", HYPE: "52" };
      default:
        return null;
    }
  };
  return { info, asked };
}

test("the switch — on only when its word says on; the page's address", () => {
  assert.equal(PREDICT_SCREENER_FLAG, "RXN_PREDICT_SCREENER");
  assert.equal(PREDICT_SCREENER_PATH, "/predictions/screener");
  assert.equal(predictScreenerOn({}), false);
  assert.equal(predictScreenerOn({ RXN_PREDICT_SCREENER: "off" }), false);
  assert.equal(predictScreenerOn({ RXN_PREDICT_SCREENER: "maybe" }), false);
  for (const word of ["on", "ON", " true ", "1", "yes"]) assert.equal(predictScreenerOn({ RXN_PREDICT_SCREENER: word }), true, word);
});

test("one read gives a row per outcome still due, its words, its day and its class", async () => {
  const { info } = venue();
  const wire = await readScreen(info, NOW, screenState());
  assert.equal(wire.at, NOW);
  const keys = wire.rows.map((r) => r.key);
  assert.equal(new Set(keys).size, keys.length, "one row per outcome");
  const btc = wire.rows.find((r) => r.key === "#62970");
  assert.equal(btc.event, "o6297");
  assert.equal(btc.cls, "crypto");
  assert.deepEqual(btc.sides, ["Yes", "No"]);
  assert.equal(btc.volume, 184_230);
  assert.ok(btc.price, "an «above a level» event carries its perp");
  assert.equal(btc.price.perp, "BTC");
  assert.equal(btc.price.level, 110_000);
  assert.ok(btc.price.model > 0 && btc.price.model < 1);
  const arsenal = wire.rows.find((r) => r.leg === "Arsenal");
  assert.equal(arsenal.event, "q198");
  assert.equal(arsenal.cls, "sports");
  const nfl = wire.rows.find((r) => r.event === "o4667");
  assert.equal(nfl.named, true);
  // The hour ago and the usual day come from the candles; the chart is the day's.
  assert.ok(wire.rows.some((r) => r.hourAgo !== null && r.usual !== null && r.spark.length >= 20));
  assert.ok(wireOf(JSON.parse(JSON.stringify(wire))));
});

test("books and candles — the busiest few a read, never every market's at once", async () => {
  const { info, asked } = venue();
  const state = screenState();
  await readScreen(info, NOW, state);
  const books = asked.filter((b) => b.type === "l2Book").length;
  const candles = asked.filter((b) => b.type === "candleSnapshot" && b.req.coin.startsWith("#")).length;
  assert.ok(books > 0 && books <= BOOKS_FIRST, `${books} books on the first read`);
  assert.ok(candles > 0 && candles <= CANDLES_FIRST, `${candles} candle reads on the first read`);
  asked.length = 0;
  // Ten seconds on: the day again, the list kept, a few more books — none read twice within its freshness.
  await readScreen(info, NOW + 10_000, state);
  assert.equal(asked.filter((b) => b.type === "outcomeMeta").length, 0);
  assert.equal(asked.filter((b) => b.type === "spotMetaAndAssetCtxs").length, 1);
  assert.ok(asked.filter((b) => b.type === "l2Book").length <= BOOKS_PER_READ);
});

test("a read past the reader's budget is skipped, never fatal; the day not read is", async () => {
  const { info } = venue();
  const refusing = async (body) => {
    if (body.type === "l2Book" || body.type === "candleSnapshot") throw new Error("past the budget");
    return info(body);
  };
  const wire = await readScreen(refusing, NOW, screenState());
  assert.ok(wire.rows.length > 0);
  assert.ok(wire.rows.every((r) => r.bid === null && r.bookAt === null));
  await assert.rejects(readScreen(venue({ failDay: true }).info, NOW, screenState()));
});

test("the cache — one read for everyone while fresh, none twice at once, the last answer after a failure", async () => {
  let clock = NOW;
  let reads = 0;
  let fail = false;
  const cache = screenCache(async (now) => {
    reads += 1;
    if (fail) throw new Error("down");
    return { at: now, rows: [] };
  }, () => clock);
  const [a, b] = await Promise.all([cache.get(), cache.get()]);
  assert.equal(reads, 1);
  assert.equal(a, b);
  clock += FRESH_MS - 1;
  await cache.get();
  assert.equal(reads, 1);
  clock += 2;
  fail = true;
  const kept = await cache.get();
  assert.equal(reads, 2);
  assert.equal(kept.at, NOW, "the last good answer");
  clock += RETRY_MS - 1;
  await cache.get();
  assert.equal(reads, 2, "not asked again before the retry");
});

test("books and candles read back from the venue's shapes", () => {
  assert.deepEqual(bookOf({ levels: [[{ px: "0.4", sz: "10" }], [{ px: "0.42", sz: "5" }, { px: "x", sz: "1" }]] }), { bids: [{ price: 0.4, size: 10 }], asks: [{ price: 0.42, size: 5 }] });
  assert.equal(bookOf({ levels: [] }), null);
  assert.equal(candlesOf([{ t: 1, T: 2, o: "0.1", c: "0.2", v: "3" }, { t: "x" }]).length, 1);
});

test("rows — the page's own book wins once newer; every lens of the fixture holds a row", async () => {
  const { info } = venue();
  const wire = await readScreen(info, NOW, screenState());
  const rows = screenRows(wire, {}, NOW);
  const btc = rows.find((r) => r.key === "#62970");
  const live = liveOf({ bids: [{ price: 0.6, size: 5000 }], asks: [{ price: 0.602, size: 5000 }] }, NOW + 1_000);
  const moved = screenRows(wire, { "#62970": live }, NOW).find((r) => r.key === "#62970");
  assert.ok(Math.abs(moved.figures.chance - 0.601) < 1e-9);
  assert.notEqual(btc.figures.chance, moved.figures.chance);
  // An older book than the server's read leaves the server's.
  const older = screenRows(wire, { "#62970": { ...live, at: 0 } }, NOW).find((r) => r.key === "#62970");
  assert.equal(older.figures.chance, btc.figures.chance);
  // The chart ends at the chance now.
  assert.ok(Math.abs(btc.spark.at(-1) - btc.figures.chance) < 1e-9);
  // On this venue every chance rose a point in the last hour, every book passes over $1,000 at a 1¢ spread, and the price
  // events stand apart from their perps' models.
  const counts = lensCounts(rows);
  for (const lens of ["moving", "size", "perp"]) assert.ok(counts[lens] >= 1, `${lens}: ${counts[lens]}`);
});

test("rows hold still under the mouse — the order as it stood, new rows after", () => {
  assert.deepEqual(heldOrder(null, ["a", "b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(heldOrder(["c", "a", "b"], ["a", "b", "c"]), ["c", "a", "b"]);
  assert.deepEqual(heldOrder(["c", "a", "b"], ["d", "a", "c"]), ["c", "a", "d"]);
});

test("the server's reads come out of the project's one budget — the day under its ceiling, books and candles sooner", async () => {
  for (const env of [{}, { VERCEL_ENV: "production" }, { VERCEL_ENV: "development" }]) assert.equal(screenPrefixOf(env), v1PrefixOf(env), JSON.stringify(env));
  assert.ok(SCREEN_MORE_SHARE < SCREEN_SHARE);
  // A window already at the books' ceiling: a book is refused before it is asked, the day still goes.
  const window = memoryWindow();
  await window.take("hl-weight", SCREEN_MORE_SHARE, 10_000, 60_000, Date.now(), true);
  const asked = [];
  const fetchSeen = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    asked.push(JSON.parse(init.body).type);
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const { info, more } = screenReaders("mainnet", window);
    await assert.rejects(more({ type: "l2Book", coin: "#100" }));
    await info({ type: "spotMetaAndAssetCtxs" });
    assert.deepEqual(asked, ["spotMetaAndAssetCtxs"]);
  } finally {
    globalThis.fetch = fetchSeen;
  }
});
