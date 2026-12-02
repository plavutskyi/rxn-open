// Bots' public pages and copies: the listings and the made-up bots of this machine, the record read from Hyperliquid's
// answers (every fill of the account from its first, page after page, kept and read on; funding; the marks; the account's
// leverage), the shelf, the author's share setting and door, a page not public answering nothing, a copy as the new grid's
// fields, bound to the grid the terminal's store hands back, its Stop read again to the end, and the copies this browser
// keeps with their Demo books.
import assert from "node:assert/strict";
import test from "node:test";

import { SHELF } from "../../engine/bot-record.ts";
import { newGridOf } from "../bots/grid-new.ts";
import { arenaReader, listingMark, READ_KEEP_MS, readBot, readRecord, RECORD_STALE_MS, recordStore, shelfCards } from "./bot-read.ts";
import { ARENA_WEIGHT, emptyHistory, FILLS_KEPT, HISTORY_EVAL_BYTES, HISTORY_SAVE_SCRIPT, historyCache, memoryHistoryStore, redisHistoryStore, sharedOrAlone, STORE_PAGE, weightBudget, weightOf, windowBudget } from "./bot-history.ts";
import { memoryWindow } from "../v1/window.ts";
import { HAS_REDIS, realRedis } from "../agents/test-redis.mjs";
import { botPageOf } from "./bot-page.ts";
import { fixtureBots, fixtureInfo, fixturePrice, fixtureStatus } from "./bot-fixtures.ts";
import { botPath, shortAddress } from "./bot-path.ts";
import { botListingsOf, botOf, fixturesOn, listedOf, listingProblem } from "./bots.ts";
import { bindLive, copyState, demoBooks, liveGridOf, LIVE_WAIT_MS, parseCopies, parseCopy, withCopy, withEnded } from "./copies.ts";
import { copyFields, copyLossWords, copyStart, practicePairs } from "./copy-grid.ts";
import { COPY_STOP, copyStopWordsOf, endedHands, stopCopy } from "./copy-stop.ts";
import { copyPart } from "../../engine/copy-held.ts";
import { copyShareOf } from "./config.ts";
import { authorWordRoute } from "./author-http.ts";
import { memoryAuthorStore, redisAuthorStore } from "./author-store.ts";
import { consentWords, CONSENT_HOST, doorWords, pageStatus, signedFresh, withdrawWords } from "./consent.ts";
import { accountFillsOf, candlesOf, heldOf, isBotFill, leverageOf, marketFillsOf, markOf, marksOf, positionsOf, recordFillsOf, recordFundingOf, recordOf, restingOf, restingOrdersOf, spotPairsOf } from "./record.ts";

const H = 3_600_000;
const D = 24 * H;
const NOW = Date.UTC(2026, 10, 20, 12, 30);
const ACCOUNT = "0x00000000000000000000000000000000000d0001";
const KEY = "d00101";
const GRID = `0x72786e67726964`;

const listing = (over = {}) => ({
  id: "btc-test",
  author: ACCOUNT,
  account: ACCOUNT,
  keys: [KEY],
  coin: "BTC",
  rule: { side: "long", below: 0.05, above: 0.05, lines: 21, spacing: "arithmetic", leverage: 2, follows: true },
  capitalUsd: 1_000,
  since: NOW - 10 * D,
  network: "mainnet",
  ...over,
});

const row = (over = {}) => ({ coin: "BTC", px: "100000.0", sz: "0.001", side: "B", time: NOW - D, fee: "0.025", builderFee: "0.01", feeToken: "USDC", oid: 1, cloid: `${GRID}${KEY}0102030405${"00"}`, ...over });

test("RXN_ARENA_AUTHOR_BPS: the author's share of RXN's fee on a copy — whole bps up to 10 000, else nothing", () => {
  assert.deepEqual(copyShareOf({}), { bps: 0, named: false });
  assert.deepEqual(copyShareOf({ RXN_ARENA_AUTHOR_BPS: "3000" }), { bps: 3_000, named: true });
  assert.deepEqual(copyShareOf({ RXN_ARENA_AUTHOR_BPS: " 0 " }), { bps: 0, named: true });
  assert.deepEqual(copyShareOf({ RXN_ARENA_AUTHOR_BPS: "9999" }), { bps: 9_999, named: true });
  for (const bad of ["10000", "10001", "-1", "30%", "2.5", "thirty", ""]) assert.equal(copyShareOf({ RXN_ARENA_AUTHOR_BPS: bad }).bps, 0, bad);
});

test("a listing is shown only whole: its id, addresses, keys, market, rule, money, start and network", () => {
  assert.equal(listingProblem(listing()), null);
  assert.equal(listingProblem(listing({ author: null })), null, "a bot of RXN's own");
  assert.equal(listingProblem(listing({ id: "new" })), "ID", "the bots' own page takes «new»");
  assert.equal(listingProblem(listing({ id: "BTC" })), "ID");
  assert.equal(listingProblem(listing({ account: ACCOUNT.toUpperCase().replace("0X", "0x") })), "ACCOUNT");
  assert.equal(listingProblem(listing({ author: "0x00000000000000000000000000000000000a0001" })), "AUTHOR", "an author's bot runs on the author's own account");
  assert.equal(listingProblem(listing({ author: null, account: "0x00000000000000000000000000000000000a0001" })), null, "RXN's own on an account of its own");
  assert.equal(listingProblem(listing({ consent: { signedAt: "yesterday", signature: "0x00" } })), "CONSENT");
  assert.equal(listingProblem(listing({ keys: [] })), "KEYS");
  assert.equal(listingProblem(listing({ keys: ["xyz"] })), "KEYS");
  assert.equal(listingProblem(listing({ coin: "" })), "COIN");
  assert.equal(listingProblem(listing({ rule: { ...listing().rule, lines: 2 } })), "RULE");
  assert.equal(listingProblem(listing({ rule: { ...listing().rule, lines: 42 } })), "RULE");
  assert.equal(listingProblem(listing({ rule: { ...listing().rule, below: 0.004 } })), "RULE");
  assert.equal(listingProblem(listing({ rule: { ...listing().rule, above: 0.51 } })), "RULE");
  assert.equal(listingProblem(listing({ rule: { ...listing().rule, leverage: 1.5 } })), "RULE");
  assert.equal(listingProblem(listing({ rule: { ...listing().rule, side: "both" } })), "RULE");
  assert.equal(listingProblem(listing({ capitalUsd: 0 })), "CAPITAL");
  assert.equal(listingProblem(listing({ since: 0 })), "SINCE");
  assert.equal(listingProblem(listing({ network: "devnet" })), "NETWORK");
  assert.equal(shortAddress(ACCOUNT), "0x0000…0001");
  assert.equal(botPath("btc-range"), "/bots/btc-range");
});

test("the listings of a build: its network's, whole, each id once; the made-up bots only on this machine and only when asked", () => {
  const listed = [listing(), listing({ id: "eth-test", network: "testnet" }), listing({ id: "bad", capitalUsd: -1 }), listing({ coin: "ETH" })];
  assert.deepEqual(
    botListingsOf("mainnet", {}, NOW, listed).map((l) => l.id),
    ["btc-test"],
  );
  assert.deepEqual(
    botListingsOf("testnet", {}, NOW, listed).map((l) => l.id),
    ["eth-test"],
  );
  assert.equal(botOf("btc-test", "mainnet", {}, NOW, listed)?.coin, "BTC");
  assert.equal(botOf("nobody", "mainnet", {}, NOW, listed), null);
  assert.deepEqual(botListingsOf("mainnet", {}, NOW), [], "none listed in this environment");
  /* The deployment's listings live in its environment, never in its code: RXN_BOT_LISTINGS, a JSON array. */
  const env = { RXN_BOT_LISTINGS: JSON.stringify(listed) };
  assert.deepEqual(listedOf(env).length, 4);
  assert.deepEqual(botListingsOf("mainnet", env, NOW).map((l) => l.id), ["btc-test"]);
  assert.equal(botOf("eth-test", "testnet", env, NOW)?.network, "testnet");
  for (const bad of ["", "  ", "{", "{}", "null", "[1, null, \"x\"]"]) assert.deepEqual(botListingsOf("mainnet", { RXN_BOT_LISTINGS: bad }, NOW), [], bad);
  assert.equal(fixturesOn({ RXN_FOLLOW_STORE: "fixtures" }), true);
  assert.equal(fixturesOn({ RXN_FOLLOW_STORE: "fixtures", VERCEL_ENV: "preview" }), false, "refused on every deployment");
  assert.equal(botListingsOf("mainnet", { RXN_FOLLOW_STORE: "fixtures", VERCEL_ENV: "production" }, NOW).length, 0);
  assert.deepEqual(
    botListingsOf("mainnet", { RXN_FOLLOW_STORE: "fixtures" }, NOW).map((l) => l.id),
    ["btc-range", "sol-swing", "eth-fade", "hype-fresh", "eth-squeeze", "btc-quiet", "sol-gone"],
  );
});

test("the bot's own fills: its market, one of its grids' keys at the head of the order's id, USDC fees, each field read", () => {
  const l = listing({ keys: [KEY, "d00102"] });
  assert.equal(isBotFill(l, row()), true);
  assert.equal(isBotFill(l, row({ cloid: `${GRID}d001020102030405${"00"}` })), true, "an earlier grid of the bot");
  assert.equal(isBotFill(l, row({ cloid: `${GRID}ffffff0102030405${"00"}` })), false, "another grid on the account");
  assert.equal(isBotFill(l, row({ cloid: null })), false, "the person's own order");
  assert.equal(isBotFill(l, row({ coin: "ETH" })), false);
  assert.equal(isBotFill(l, row({ cloid: `${GRID}${KEY}01` })), false, "not an order id");
  const fills = recordFillsOf(l, [
    row(),
    row({ side: "A", px: "101000.0", oid: 2 }),
    row({ px: "x" }),
    row({ side: "X" }),
    row({ builderFee: undefined, oid: 3 }),
    null,
    "nonsense",
  ]);
  assert.equal(fills.length, 3);
  assert.deepEqual(fills[0], { time: NOW - D, isBuy: true, price: 100_000, size: 0.001, fee: 0.025, builderFee: 0.01, order: 1 });
  assert.equal(fills[1].isBuy, false);
  assert.equal(fills[2].builderFee, 0, "no builder fee written: none was paid");
  /* Every fill of its market: its grid's, every other (a liquidation marked so), and a fee in another token kept as a fill, its fee not counted. */
  const market = marketFillsOf(l, [
    row(),
    row({ cloid: null, oid: 9, liquidation: { method: "market" } }),
    row({ cloid: `${GRID}ffffff0102030405${"00"}`, oid: 10 }),
    row({ feeToken: "HYPE", oid: 11 }),
    row({ feeToken: "USDH", oid: 12 }),
    row({ coin: "ETH", cloid: null }),
  ]);
  assert.equal(market.own.length, 3);
  assert.equal(market.outside.length, 2);
  assert.equal(market.outside[0].liquidation, true);
  assert.equal(market.unpriced, 1);
  assert.equal(market.own.find((f) => f.order === 11).fee, 0);
  assert.equal(market.own.find((f) => f.order === 12).fee, 0.025, "a dollar token's fee is counted");
});

test("the account's position, its grid's resting orders, its market's candles — read field by field", () => {
  const l = listing();
  assert.equal(heldOf({ assetPositions: [{ position: { coin: "BTC", szi: "-0.25" } }, { position: { coin: "ETH", szi: "3" } }] }, "BTC"), -0.25);
  assert.equal(heldOf({ assetPositions: [] }, "BTC"), 0);
  assert.equal(heldOf({ assetPositions: [{ position: { coin: "BTC", szi: "x" } }] }, "BTC"), null);
  assert.equal(heldOf(null, "BTC"), null);
  assert.equal(heldOf({ error: "busy" }, "BTC"), null);
  const own = `${GRID}${KEY}0102030405${"00"}`;
  assert.equal(restingOf(l, [{ coin: "BTC", cloid: own }, { coin: "BTC", cloid: null }, { coin: "ETH", cloid: own }]), 1);
  assert.equal(restingOf(l, []), 0);
  assert.equal(restingOf(l, null), null);
  assert.deepEqual(restingOrdersOf(l, [{ coin: "BTC", cloid: own, side: "B", limitPx: "95000", sz: "0.01" }, { coin: "BTC", cloid: null, side: "B", limitPx: "1", sz: "1" }, { coin: "BTC", cloid: own, side: "X", limitPx: "1", sz: "1" }]), [{ isBuy: true, price: 95_000, size: 0.01 }]);
  /* Every position by market, and the leverage the account holds on the bot's market: from its position, else from its active asset data. */
  assert.deepEqual(positionsOf({ assetPositions: [{ position: { coin: "BTC", szi: "-0.25" } }, { position: { coin: "ETH", szi: "3" } }] }), { BTC: -0.25, ETH: 3 });
  assert.equal(positionsOf(null), null);
  assert.equal(leverageOf({ assetPositions: [{ position: { coin: "BTC", szi: "1", leverage: { type: "cross", value: 3 } } }] }, null, "BTC"), 3);
  assert.equal(leverageOf({ assetPositions: [] }, { coin: "BTC", leverage: { type: "isolated", value: 5 } }, "BTC"), 5);
  assert.equal(leverageOf({ assetPositions: [] }, { coin: "ETH", leverage: { value: 5 } }, "BTC"), null, "another market's leverage is not this one's");
  assert.equal(leverageOf({ assetPositions: [] }, null, "BTC"), null);
  assert.deepEqual(marksOf([{ universe: [{ name: "ETH" }, { name: "BTC" }] }, [{ markPx: "3400" }, { markPx: "x" }]]), { ETH: 3_400 });
  assert.deepEqual(candlesOf([{ t: 2, T: 3, l: "9", h: "11", c: "10" }, { t: 0, T: 1, l: "8", h: "12", c: "9" }, { t: 4, T: 5, l: "x", h: "1", c: "1" }]), [
    { time: 0, end: 2, low: 8, high: 12, close: 9 },
    { time: 2, end: 4, low: 9, high: 11, close: 10 },
  ]);
  assert.equal(candlesOf({ error: 1 }), null);
});

test("funding of the bot's market, and the mark of its own perps or of a dex's market", () => {
  const funding = recordFundingOf("BTC", [
    { time: 1, delta: { type: "funding", coin: "BTC", usdc: "-0.12" } },
    { time: 2, delta: { type: "funding", coin: "ETH", usdc: "-1" } },
    { time: 3, delta: { type: "deposit", usdc: "100" } },
    { time: 4, delta: { type: "funding", coin: "BTC", usdc: "0.05" } },
    { time: "x", delta: { type: "funding", coin: "BTC", usdc: "1" } },
  ]);
  assert.deepEqual(funding, [
    { time: 1, usdc: -0.12 },
    { time: 4, usdc: 0.05 },
  ]);
  const answer = [{ universe: [{ name: "ETH" }, { name: "BTC" }] }, [{ markPx: "3400.1" }, { markPx: "97000.5" }]];
  assert.equal(markOf(answer, "BTC"), 97_000.5);
  assert.equal(markOf([{ universe: [{ name: "xyz:TSLA" }] }, [{ markPx: "412.3" }]], "xyz:TSLA"), 412.3);
  assert.equal(markOf(answer, "SOL"), null);
  assert.equal(markOf([{ universe: [{ name: "BTC" }] }, [{ markPx: "0" }]], "BTC"), null);
  assert.equal(markOf(null, "BTC"), null);
});

/* Hyperliquid as one account answers: its fills page by page, its funding, the mark, its position, its grid's orders, the candles. */
const venue = (fills, over = {}) => {
  const asked = [];
  const ask = async (body) => {
    asked.push(body.type);
    if (body.type in over) return typeof over[body.type] === "function" ? over[body.type](body) : over[body.type];
    if (body.type === "userFillsByTime") return fills.filter((f) => f.time >= body.startTime && (body.endTime === undefined || f.time <= body.endTime)).slice(0, 2_000);
    if (body.type === "userFunding") return [];
    if (body.type === "metaAndAssetCtxs") return [{ universe: [{ name: "BTC" }] }, [{ markPx: "100000" }]];
    if (body.type === "clearinghouseState") return { assetPositions: [] };
    if (body.type === "activeAssetData") return { coin: body.coin, leverage: { type: "cross", value: 2 } };
    if (body.type === "frontendOpenOrders") return [{ coin: "BTC", cloid: `${GRID}${KEY}0102030405${"00"}` }];
    if (body.type === "candleSnapshot") {
      const out = [];
      const ms = { "15m": 900_000, "1h": H, "4h": 4 * H, "1d": D }[body.req.interval];
      for (let t = Math.floor(body.req.startTime / ms) * ms; t <= body.req.endTime; t += ms) out.push({ t, T: t + ms - 1, l: "99000", h: "101000", c: "100000" });
      return out;
    }
    return [];
  };
  return { ask, asked };
};

test("an account read page after page from its first fill: a full page asks for the next; an unread page is no record", async () => {
  const l = listing();
  const fills = Array.from({ length: 2_500 }, (_, i) => row({ time: l.since + 1_000 + i * 60_000, oid: i + 1, tid: i + 1, side: i % 2 ? "A" : "B" }));
  const { ask, asked } = venue(fills);
  const read = await readBot(l, ask, NOW);
  assert.equal(read.fills.length, 2_500);
  assert.equal(read.mark, 100_000);
  assert.deepEqual(read.gaps, []);
  assert.equal(asked.filter((t) => t === "userFillsByTime").length, 3, "two pages from the account's first fill, and one look at what lies before the first full page");
  for (const type of ["clearinghouseState", "frontendOpenOrders", "candleSnapshot", "activeAssetData"]) assert.ok(asked.includes(type), type);
  const record = await readRecord(l, ask, NOW);
  assert.equal(record.fills, 2_500);
  assert.equal(record.whole, true);
  assert.equal(record.running, true);
  /* Not read: no record — never a zero. */
  assert.equal(await readBot(l, async () => ({ error: "busy" }), NOW), null);
  assert.equal(await readRecord(l, async () => Promise.reject(new Error("down")), NOW), null);
  assert.equal(await readRecord(l, venue(fills, { userFillsByTime: () => Promise.reject(new Error("429")) }).ask, NOW), null, "a page of history not read is no record");
  /* The mark not read while something is held: the record is not whole, and its figures are not shown — said so. */
  const held = venue([row()], { metaAndAssetCtxs: () => Promise.reject(new Error("busy")), clearinghouseState: { assetPositions: [{ position: { coin: "BTC", szi: "0.001", leverage: { type: "cross", value: 2 } } }] } });
  const unmarked = await readRecord(l, held.ask, NOW);
  assert.deepEqual(unmarked.gaps, ["MARK"]);
  assert.equal(unmarked.shown, false);
});

test("what the read cuts short is said: candles that miss the ends, a history not read to now, an account past what the venue keeps", async () => {
  const l = listing();
  /* Candles that stop a day short. */
  const shortCandles = venue([], { candleSnapshot: (body) => [{ t: body.req.startTime, T: body.req.startTime + 899_999, l: "1", h: "1", c: "1" }] });
  assert.deepEqual((await readRecord(l, shortCandles.ask, NOW)).gaps, ["PRICES"]);
  assert.deepEqual((await readRecord(l, venue([], { candleSnapshot: () => Promise.reject(new Error("busy")) }).ask, NOW)).gaps, ["PRICES"]);
  /* The weight a minute spent before the history reached now: still being read — no figures, never a short record. */
  const fills = Array.from({ length: 6_000 }, (_, i) => row({ time: l.since + i * 60_000, oid: i + 1, tid: i + 1, side: i % 2 ? "A" : "B" }));
  const reading = await readRecord(l, venue(fills).ask, NOW, { budget: weightBudget(200, () => NOW) });
  assert.deepEqual(reading.gaps, ["READING"]);
  assert.equal(reading.shown, false);
  /* More fills than the venue keeps on the first read: its first ones may be gone — never shown. */
  const many = Array.from({ length: FILLS_KEPT + 500 }, (_, i) => row({ time: l.since - 30 * D + i * 60_000, oid: i + 1, tid: i + 1, side: i % 2 ? "A" : "B" }));
  const kept = many.slice(-FILLS_KEPT);
  const cut = await readRecord(l, venue(kept).ask, NOW);
  assert.ok(cut.gaps.includes("FILLS"), `${cut.gaps}`);
  assert.equal(cut.shown, false);
});

test("a liquidation read from the venue: counted, its loss on the page, the record not whole and off the shelf", async () => {
  /* 5× long: $1 000 of margin in 0.05 BTC at 100 000 by its grid; the venue closes it at 81 000; the account holds nothing. */
  const l = listing({ rule: { ...listing().rule, leverage: 5 } });
  const fills = [row({ time: NOW - 5 * D, px: "100000", sz: "0.05", fee: "0", builderFee: "0", oid: 1 }), row({ time: NOW - 2 * D, side: "A", px: "81000", sz: "0.05", fee: "0", builderFee: "0", cloid: null, oid: 2, liquidation: { liquidatedUser: ACCOUNT, markPx: "81000", method: "market" } })];
  const { ask } = venue(fills, { frontendOpenOrders: [], activeAssetData: { coin: "BTC", leverage: { type: "cross", value: 5 } } });
  const r = await readRecord(l, ask, NOW);
  assert.ok(Math.abs(r.netShare + 0.95) < 1e-9, `${r.netShare}`);
  assert.equal(r.liquidations, 1);
  assert.deepEqual(r.gaps, ["OUTSIDE"]);
  assert.equal(r.shown, true);
  assert.equal(r.running, false);
  assert.deepEqual(shelfCards([{ listing: l, record: r }]), []);
  /* Its grid's fill alone, counted without the account at a mark of 105 000: +25 %. The account says otherwise. */
  const blind = recordOf(l, { fills: [fills[0]], funding: [], mark: 105_000, state: { assetPositions: [] }, active: { coin: "BTC", leverage: { value: 5 } }, orders: [], candles: [] }, NOW);
  assert.ok(blind.netShare > 0.2);
  assert.ok(blind.gaps.includes("ACCOUNT"));
  assert.equal(blind.shown, false, "the grid's fills alone never show a result the account does not hold");
});

test("the made-up bots: the same within the hour, one losing, one liquidated, one too young for the shelf, one not filled yet, the shelf in the engine's order", async () => {
  const a = fixtureBots(NOW, "mainnet");
  const b = fixtureBots(NOW + 60_000, "mainnet");
  assert.deepEqual(
    a.map((m) => m.fills.length),
    b.map((m) => m.fills.length),
  );
  assert.ok(fixturePrice("BTC", NOW) > 0);
  assert.equal(fixturePrice("NOPE", NOW), 0);
  const ask = fixtureInfo(NOW, "mainnet");
  const records = new Map();
  for (const m of a) records.set(m.listing.id, await readRecord(m.listing, ask, NOW));
  for (const [id, r] of records) assert.ok(r && (id === "eth-squeeze" ? r.gaps.join() === "OUTSIDE" : r.whole), `${id}: ${r?.gaps}`);
  assert.ok(records.get("btc-range").fills >= SHELF.minFills);
  assert.ok(records.get("hype-fresh").fills < SHELF.minFills, `${records.get("hype-fresh").fills}`);
  assert.ok(records.get("eth-fade").net < 0, "a short grid in a rising market loses");
  assert.ok(records.get("btc-range").rxnFees > 0);
  const squeeze = records.get("eth-squeeze");
  assert.equal(squeeze.liquidations, 1);
  assert.equal(squeeze.running, false);
  assert.ok(squeeze.netShare < -0.5, `${squeeze.netShare}`);
  /* No fill yet: nothing made, its money what its resting grid ties up now. */
  const quiet = records.get("btc-quiet");
  assert.equal(quiet.fills, 0);
  assert.equal(quiet.net, 0);
  assert.equal(quiet.baseFrom, "grid");
  assert.ok(quiet.base > 0);
  assert.equal(fixtureStatus("sol-gone"), "withdrawn");
  assert.equal(fixtureStatus("btc-range"), "public");
  /* The same record whether read through the reader or straight from the answers. */
  const m = a[0];
  assert.equal(recordOf(m.listing, { fills: m.fills, funding: m.funding, mark: m.mark }, NOW).fills, records.get(m.listing.id).fills);
  assert.ok(!shelfCards(a.map((x) => ({ listing: x.listing, record: records.get(x.listing.id) }))).some((c) => c.id === "btc-quiet"));
  const shelf = shelfCards(a.map((x) => ({ listing: x.listing, record: records.get(x.listing.id) })));
  assert.ok(!shelf.some((c) => c.id === "hype-fresh" || c.id === "eth-squeeze"));
  for (let i = 1; i < shelf.length; i += 1) assert.ok(shelf[i - 1].netShare - shelf[i - 1].dropShare >= shelf[i].netShare - shelf[i].dropShare);
  assert.ok(shelf.every((c) => c.curve.length <= 32 && c.curve.length >= 2 && c.trades > 0 && c.trades <= c.fills));
  assert.deepEqual(shelfCards([{ listing: listing(), record: null }]), [], "a bot not read is not on the shelf");
});

test("the reader: each bot read once a minute for everyone, the made-up bots on this machine, nothing where nothing is listed", async () => {
  const kept = new Map();
  const keepRead = (key, _ms, read) => {
    if (!kept.has(key)) kept.set(key, read());
    return kept.get(key);
  };
  const fixtures = arenaReader({ network: "mainnet", env: { RXN_FOLLOW_STORE: "fixtures" }, now: () => NOW, ask: async () => Promise.reject(new Error("no venue here")), keepRead });
  assert.equal(fixtures.listings().length, 7);
  assert.equal(await fixtures.status(fixtures.bot("sol-gone")), "withdrawn", "the one its author took down");
  const bot = fixtures.bot("sol-swing");
  assert.equal(bot.coin, "SOL");
  assert.equal(fixtures.bot("nobody"), null);
  assert.equal(await fixtures.status(bot), "public", "made-up bots are this machine's own");
  const first = await fixtures.record(bot);
  assert.equal(await fixtures.record(bot), first, "kept, not read again");
  assert.ok((await fixtures.shelf()).length >= 2);
  const none = arenaReader({ network: "mainnet", env: {}, now: () => NOW, ask: async () => [], keepRead });
  assert.deepEqual(none.listings(), []);
  assert.deepEqual(await none.shelf(), []);
  /* A venue that does not answer: no record, said so by the page. */
  const down = arenaReader({ network: "mainnet", env: {}, now: () => NOW, ask: async () => Promise.reject(new Error("down")), keepRead: (_k, _m, read) => read() });
  assert.equal(await down.record(listing()), null);
});

/* ---- The author's say: a page public only once its author signed for it, down the moment they sign it down ---- */

/* A stand-in for EIP-191 recovery: a signature is «0x» and 130 hex digits whose head names the signer's address. */
const sig = (address, words) => `0x${address.slice(2)}${Buffer.from(words).toString("hex").slice(0, 90).padEnd(90, "0")}`;
const recover = async (words, signature) => (signature.slice(42) === Buffer.from(words).toString("hex").slice(0, 90).padEnd(90, "0") ? `0x${signature.slice(2, 42)}` : null);

test("the author's word: never signed — not public; signed — public; signed down — down until a later consent; someone else's signature counts for nothing", async () => {
  const l = listing();
  const at = (ms) => new Date(ms).toISOString();
  const consent = (ms, who = ACCOUNT) => ({ signedAt: at(ms), signature: sig(who, consentWords(CONSENT_HOST, l, at(ms))) });
  const down = (ms, who = ACCOUNT) => ({ signedAt: at(ms), signature: sig(who, withdrawWords(CONSENT_HOST, l, at(ms))) });
  assert.equal(await pageStatus(l, { consent: null, withdrawn: null }, recover), "pending");
  assert.equal(await pageStatus(listing({ author: null }), { consent: null, withdrawn: null }, recover), "public", "a bot of RXN's own");
  assert.equal(await pageStatus(l, { consent: consent(NOW - H), withdrawn: null }, recover), "public");
  assert.equal(await pageStatus({ ...l, consent: consent(NOW - H) }, { consent: null, withdrawn: null }, recover), "public", "a consent in the listing");
  assert.equal(await pageStatus(l, { consent: consent(NOW - H, "0x00000000000000000000000000000000000e0005"), withdrawn: null }, recover), "pending", "another wallet's word");
  assert.equal(await pageStatus(l, { consent: consent(NOW - 2 * H), withdrawn: down(NOW - H) }, recover), "withdrawn");
  assert.equal(await pageStatus({ ...l, consent: consent(NOW - 2 * H) }, { consent: null, withdrawn: down(NOW - H) }, recover), "withdrawn", "a takedown beats the listing's consent");
  assert.equal(await pageStatus(l, { consent: consent(NOW - H), withdrawn: down(NOW - 2 * H) }, recover), "public", "published again after");
  assert.equal(await pageStatus(l, { consent: consent(NOW - 2 * H), withdrawn: down(NOW - H, "0x00000000000000000000000000000000000e0005") }, recover), "public", "nobody else takes it down");
  /* The words name what is shown, and are only words. */
  const words = consentWords(CONSENT_HOST, l, at(NOW));
  assert.match(words, /\/bots\/btc-test/);
  assert.match(words, new RegExp(ACCOUNT));
  assert.match(words, /link to the explorer/);
  assert.match(words, /No transaction, no approval, no gas/);
  assert.equal(signedFresh(at(NOW - 60_000), NOW), true);
  assert.equal(signedFresh(at(NOW - 11 * 60_000), NOW), false);
});

test("the author's route: words written again by the server, a fresh signature of the author, kept — and the page down at once", async () => {
  const l = listing();
  const store = memoryAuthorStore();
  const deps = { on: true, bot: (id) => (id === l.id ? l : id === "rxn-own" ? listing({ id: "rxn-own", author: null }) : null), store, recover, now: NOW };
  const post = (body) => authorWordRoute(deps, new Request("https://rxn.gg/api/follow/bots/author", { method: "POST", body: JSON.stringify(body) }));
  const at = new Date(NOW - 60_000).toISOString();
  const publish = { id: l.id, act: "publish", signedAt: at, signature: sig(ACCOUNT, consentWords(CONSENT_HOST, l, at)) };
  const res = await post(publish);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "public" });
  const later = new Date(NOW - 30_000).toISOString();
  const down = await post({ id: l.id, act: "withdraw", signedAt: later, signature: sig(ACCOUNT, withdrawWords(CONSENT_HOST, l, later)) });
  assert.deepEqual(await down.json(), { status: "withdrawn" });
  assert.equal(await pageStatus(l, await store.word("mainnet", l.id), recover), "withdrawn");
  /* Refused: another wallet, stale words, words for another act, no author, no store, the switch off. */
  assert.equal((await post({ ...publish, signature: sig("0x00000000000000000000000000000000000e0005", consentWords(CONSENT_HOST, l, at)) })).status, 403);
  const stale = new Date(NOW - 20 * 60_000).toISOString();
  assert.equal((await post({ ...publish, signedAt: stale, signature: sig(ACCOUNT, consentWords(CONSENT_HOST, l, stale)) })).status, 400);
  assert.equal((await post({ ...publish, act: "withdraw" })).status, 403, "a consent's signature never takes a page down");
  /* RXN's own bot and an id not listed: the same answer as another wallet — nothing told of which ids are listed. */
  const notAuthor = await (await post({ ...publish, signature: sig("0x00000000000000000000000000000000000e0005", consentWords(CONSENT_HOST, l, at)) })).text();
  for (const id of ["rxn-own", "nobody"]) {
    const res = await post({ ...publish, id });
    assert.equal(res.status, 403, id);
    assert.equal(await res.text(), notAuthor, id);
  }
  /* Not whole, or not fresh: refused before any listing is looked up — the same for an id listed and one not. */
  assert.equal((await post({ id: l.id })).status, 400);
  assert.equal((await post({ id: "nobody" })).status, 400);
  assert.equal((await post({ ...publish, id: "nobody", signedAt: stale })).status, 400);
  assert.equal((await authorWordRoute({ ...deps, store: null }, new Request("https://rxn.gg/x", { method: "POST", body: JSON.stringify(publish) }))).status, 503);
  assert.equal((await authorWordRoute({ ...deps, on: false }, new Request("https://rxn.gg/x", { method: "POST", body: JSON.stringify(publish) }))).status, 404);
  /* The reader: no store, no recovery — no author's page is public; with the store, as the author said. */
  const keepRead = (_k, _m, read) => read();
  const listed = arenaReader({ network: "mainnet", env: {}, now: () => NOW, ask: async () => [], keepRead, words: (n, id) => store.word(n, id), recover });
  assert.equal(await listed.status(l), "withdrawn");
  assert.equal(await arenaReader({ network: "mainnet", env: {}, now: () => NOW, ask: async () => [], keepRead, recover: null }).status(l), "pending");
  assert.equal(await arenaReader({ network: "mainnet", env: {}, now: () => NOW, ask: async () => [], keepRead, words: () => Promise.reject(new Error("down")), recover }).status(l), "pending", "a store that does not answer shows nothing");
  /* Redis keeps the same words under the arena's keys. */
  const hash = new Map();
  const call = async ([cmd, key, field, value]) => (cmd === "HSET" ? (hash.set(`${key}|${field}`, value), 1) : (hash.get(`${key}|${field}`) ?? null));
  const redis = redisAuthorStore(call);
  await redis.keep("mainnet", l.id, "consent", { signedAt: at, signature: publish.signature });
  assert.deepEqual(await redis.word("mainnet", l.id), { consent: { signedAt: at, signature: publish.signature }, withdrawn: null });
  assert.ok(hash.has(`rxn:follow:arena:consent|mainnet:${l.id}`));
});

test("a copy opens on a quarter of what is free, $1 000 at most, and a fifth of that as its loss limit", () => {
  assert.deepEqual(copyStart(10_000), { investment: 1_000, maxLoss: 200 });
  assert.deepEqual(copyStart(2_000), { investment: 500, maxLoss: 100 });
  assert.deepEqual(copyStart(null), { investment: 1_000, maxLoss: 200 });
  assert.deepEqual(copyStart(3), { investment: 0, maxLoss: 1 });
  assert.deepEqual(copyStart(0), { investment: 0, maxLoss: 1 }, "nothing free: nothing offered, never $1 000");
});

test("a copy is the bot's rule at the price now, held to the new grid's own limits, with the person's money and loss limit", () => {
  const rule = listing().rule;
  const market = { price: 100_000, szDecimals: 5, maxLeverage: 40 };
  const fields = copyFields(rule, market, { investment: "500", maxLoss: "100" }, true);
  assert.equal(fields.lower, "95000");
  assert.equal(fields.upper, "105000");
  assert.equal(fields.lines, 21);
  assert.equal(fields.side, "long");
  assert.equal(fields.leverage, 2);
  assert.equal(fields.follow, true);
  assert.equal(fields.stopLoss, true);
  const terms = { price: 100_000, szDecimals: 5, maxLeverage: 40, makerRate: 0.00025, presets: null };
  const grid = newGridOf(fields, terms);
  assert.equal(grid.problem, null);
  assert.equal(grid.maxLoss, 100);
  assert.ok(grid.plan);
  /* The market's own maximum caps the bot's leverage; no moving range where the build has none. */
  assert.equal(copyFields({ ...rule, leverage: 10 }, { ...market, maxLeverage: 3 }, { investment: "500", maxLoss: "100" }, true).leverage, 3);
  assert.equal(copyFields(rule, market, { investment: "500", maxLoss: "100" }, false).follow, false);
  /* The person's own refusals are the grid's: no money, a loss limit under a dollar. */
  assert.equal(newGridOf(copyFields(rule, market, { investment: "", maxLoss: "100" }, true), terms).problem, "NO_AMOUNT");
  assert.equal(newGridOf(copyFields(rule, market, { investment: "500", maxLoss: "0.5" }, true), terms).problem, "LOSS");
  /* No price yet: no range, no grid. */
  assert.equal(newGridOf(copyFields(rule, { ...market, price: 0 }, { investment: "500", maxLoss: "100" }, true), { ...terms, price: null }).problem, "RANGE");
});

const demoCopy = (over = {}) => ({ version: 2, bot: "btc-range", author: "0x00000000000000000000000000000000000a0001", coin: "BTC", where: "demo", account: null, startedAt: NOW - H, stoppedAt: null, shareBps: 3_000, key: null, gridId: "g1", askedAt: NOW - H, boundAt: null, asked: null, ...over });
const ME = "0x00000000000000000000000000000000000b0002";
const asked = { side: "long", lines: 21, leverage: 2, maxLoss: 100 };
const liveCopy = (over = {}) => demoCopy({ where: "live", account: ME, gridId: null, askedAt: NOW - 10 * 60_000, startedAt: NOW - 10 * 60_000, asked, ...over });
/* A live grid exactly as the terminal's grid store hands it (`LiveGridIn`): its rule in its plan, its key, its account. */
const linesOf = (n) => Array.from({ length: n }, (_, i) => 95_000 + i * 500);
const liveGrid = ({ side = "long", lines = 21, ...over } = {}) => ({
  coin: "BTC",
  plan: { side, lines: linesOf(lines), size: 0.0005, cap: 0.01, szDecimals: 5, stopBelow: 94_500, stopAbove: 105_500 },
  slots: [],
  leverage: 2,
  maxLoss: 100,
  startedAt: NOW - 5 * 60_000,
  state: "running",
  realised: 0,
  outside: 0,
  funding: 0,
  fees: 0,
  key: "c0ffee",
  owner: ME,
  ...over,
});

test("the copies this browser keeps: whole ones only, the newest of each bot and place", () => {
  assert.ok(parseCopy(demoCopy()));
  assert.equal(parseCopy(demoCopy({ gridId: null })), null, "a Demo copy is its paper grid");
  assert.equal(parseCopy(demoCopy({ shareBps: -5 })), null);
  assert.equal(parseCopy(demoCopy({ askedAt: "now" })), null);
  assert.equal(parseCopy(demoCopy({ version: 1 })), null);
  assert.ok(parseCopy(liveCopy()));
  assert.equal(parseCopy(liveCopy({ account: null })), null, "a copy with real money names its account");
  assert.equal(parseCopy(liveCopy({ asked: null })), null, "and the grid it asked for");
  assert.equal(parseCopy(liveCopy({ boundAt: NOW })), null, "bound means bound to a key");
  const kept = parseCopies([demoCopy({ askedAt: NOW - 2 * H }), demoCopy({ gridId: "g2", askedAt: NOW - H }), liveCopy(), "junk"]);
  assert.equal(kept.length, 2);
  assert.equal(kept.find((c) => c.where === "demo").gridId, "g2");
  assert.deepEqual(parseCopies("nope"), []);
});

test("a Demo copy runs while its paper grid runs; one with real money binds to the grid of its account and rule started after it was asked", () => {
  const grids = [{ id: "g1", coin: "BTC", startedAt: NOW - H, state: "running" }];
  assert.equal(copyState(demoCopy(), grids, NOW), "running");
  assert.equal(copyState(demoCopy(), [{ ...grids[0], state: "stopped" }], NOW), "stopped");
  assert.equal(copyState(demoCopy({ gridId: "other" }), grids, NOW), "stopped");
  assert.equal(copyState(demoCopy({ stoppedAt: NOW }), grids, NOW), "stopped");
  const live = liveCopy();
  const older = liveGrid({ startedAt: NOW - 2 * H, key: "0a0a0a" });
  assert.equal(bindLive(live, [older]).boundAt, null, "a grid already running is never taken for the copy");
  assert.equal(copyState(live, [older], NOW), "waiting");
  const started = liveGrid();
  const bound = bindLive(live, [older, started, liveGrid({ coin: "ETH", key: "0e0e0e", startedAt: NOW - 6 * 60_000 })]);
  assert.equal(bound.boundAt, started.startedAt);
  assert.equal(bound.startedAt, started.startedAt);
  assert.equal(bound.key, "c0ffee", "from now on it is that grid, by its key");
  assert.ok(parseCopy(bound));
  assert.equal(copyState(bound, [older, started], NOW), "running");
  assert.equal(copyState(bound, [older, { ...started, state: "stopped" }], NOW), "stopped");
  assert.equal(liveGridOf(bound, [older, started]), started);
  assert.equal(copyState(live, [], live.askedAt + LIVE_WAIT_MS + 1), "stopped", "let go when no grid started in time");
  assert.equal(bindLive(bound, [liveGrid({ startedAt: NOW, key: "abcdef" })]), bound, "bound once");
});

test("the grid a copy hands the terminal binds the copy as the grid store hands it back — its plan, never fields it does not have", () => {
  /* The copy's own grid: the bot's rule at the price now, $500 and a $100 loss limit — what «Start copy» hands the terminal. */
  const rule = listing().rule;
  const terms = { price: 100_000, szDecimals: 5, maxLeverage: 40, makerRate: 0.00025, presets: null };
  const grid = newGridOf(copyFields(rule, terms, { investment: "500", maxLoss: "100" }, true), terms);
  assert.equal(grid.problem, null);
  const copy = liveCopy({ asked: { side: rule.side, lines: grid.plan.lines.length, leverage: grid.leverage, maxLoss: grid.maxLoss } });
  /* The terminal started it; its store hands it with its plan — as `lib/trading/algo/grid-store.ts` keeps it. */
  const started = { coin: "BTC", plan: grid.plan, slots: [], leverage: grid.leverage, maxLoss: grid.maxLoss, startedAt: NOW - 5 * 60_000, state: "running", realised: 0, outside: 0, funding: 0, fees: 0, key: "c0ffee", owner: ME };
  const bound = bindLive(copy, [started]);
  assert.equal(bound.key, "c0ffee", "bound: «Your copy» and its Stop");
  assert.equal(copyState(bound, [started], NOW), "running");
  assert.equal(liveGridOf(bound, [started]), started);
  /* A grid read by fields the store never hands (a flat side and a count of lines, no plan): never bound on them. */
  const flat = { coin: "BTC", startedAt: NOW - 5 * 60_000, state: "running", key: "c0ffee", owner: ME, side: "long", lines: grid.plan.lines.length, leverage: grid.leverage, maxLoss: grid.maxLoss };
  assert.equal(bindLive(copy, [flat]).boundAt, null);
});

test("an abandoned copy and a grid of the person's own on the same market: never «Your copy»", () => {
  /* Asked, never started; 20 hours later the person runs a grid of their own on BTC. */
  const abandoned = liveCopy({ askedAt: NOW - 20 * H, startedAt: NOW - 20 * H });
  const mine = liveGrid({ startedAt: NOW - 5 * 60_000, lines: 15, maxLoss: 250 });
  assert.equal(bindLive(abandoned, [mine]).boundAt, null);
  assert.equal(copyState(abandoned, [mine], NOW), "stopped");
  /* Even within the wait: a grid of its own rule (other lines, another loss limit, side or leverage) is not the copy. */
  const fresh = liveCopy();
  for (const other of [{ lines: 15 }, { maxLoss: 100.5 }, { side: "short" }, { leverage: 3 }]) assert.equal(bindLive(fresh, [liveGrid(other)]).boundAt, null, JSON.stringify(other));
  /* Another account's grid — another wallet connected in this browser — is never the copy, whatever its rule. */
  assert.equal(bindLive(fresh, [liveGrid({ owner: "0x00000000000000000000000000000000000c0003" })]).boundAt, null);
  /* A grid with no key or account handed: nothing is bound on a guess. */
  assert.equal(bindLive(fresh, [liveGrid({ key: undefined })]).boundAt, null);
  assert.equal(bindLive(fresh, [liveGrid({ owner: undefined })]).boundAt, null);
  /* Bound: a grid of the person's own started later on the same market is never shown as the copy. */
  const bound = bindLive(fresh, [liveGrid()]);
  const later = liveGrid({ key: "beefed", startedAt: NOW });
  assert.equal(liveGridOf(bound, [later]), null);
  assert.equal(copyState(bound, [later], NOW), "stopped");
});

test("one list for every tab: a change is made on what the browser holds now, never on what this tab read before", () => {
  /* Tab A read nothing; tab B since bound a copy of another bot. A's start of its own copy keeps B's. */
  const fromB = [liveCopy({ bot: "eth-fade", coin: "ETH" })];
  const next = withCopy(fromB, demoCopy());
  assert.equal(next.length, 2);
  assert.ok(next.some((c) => c.bot === "eth-fade"));
  const ended = withEnded(next, "btc-range", "demo", NOW);
  assert.equal(ended.find((c) => c.bot === "btc-range").stoppedAt, NOW);
  assert.equal(ended.find((c) => c.bot === "eth-fade").stoppedAt, null);
});

/* A made-up grid and market for «Stop copy»: its store's word, the venue's orders and position read again, a clock. */
const stopVenue = ({ held = 0, own = held, ownAfter = 0, overAfter = 0, closeFills = [held === 0 ? 0 : 0], heldUnread = false, close = true } = {}) => {
  const log = [];
  const asked = [];
  let clock = 0;
  let reads = 0;
  let position = held;
  let closes = 0;
  let pendingClose = null;
  let ownAsks = 0;
  const hands = {
    stop: async () => void log.push("stop"),
    over: () => reads >= overAfter,
    reread: async () => {
      reads += 1;
      log.push("read");
      /* A close fills on a read after it was sent, each read taking the next step of `closeFills`. */
      if (pendingClose !== null && pendingClose.length) position = pendingClose.shift();
    },
    held: () => (heldUnread ? null : position),
    /* Its fills read: not known for the first `ownAfter` asks — a read of the venue that failed. */
    own: () => (ownAsks++ < ownAfter ? null : own),
    pause: async (ms) => void (clock += ms),
    now: () => clock,
    ...(close
      ? {
          close: async (coins, side) => {
            closes += 1;
            asked.push({ coins, side });
            log.push("close");
            pendingClose = [...closeFills];
          },
        }
      : {}),
  };
  return { hands, log, asked, closes: () => closes };
};

test("«Stop copy»: its grid over and its orders off, its position read again — nothing held is «Stopped», never «still open»", async () => {
  /* No position: stopped at once, no close asked of nothing (the venue's NO_POSITION is never «still open»). */
  const flat = stopVenue({ held: 0 });
  const none = await stopCopy(flat.hands);
  assert.deepEqual(none, { stopped: true, left: 0, other: 0, held: 0, closed: false, words: "stopped" });
  assert.equal(flat.closes(), 0);
  /* With a position: closed at the market, and «Stopped» only once it reads flat. */
  const long = stopVenue({ held: 0.004, closeFills: [0] });
  const closed = await stopCopy(long.hands);
  assert.deepEqual(closed, { stopped: true, left: 0, other: 0, held: 0.004, closed: true, words: "stopped" });
  assert.deepEqual(long.log.slice(0, 2), ["stop", "read"], "the stop first; its orders read off before anything closes");
  /* Its grid not over within the wait: not stopped, and nothing closed while an order of it may rest. */
  const stuck = stopVenue({ held: 0.004, overAfter: 1_000 });
  const failed = await stopCopy(stuck.hands, { ...COPY_STOP, overMs: 5_000 });
  assert.equal(failed.words, "stopFailed");
  assert.equal(failed.stopped, false);
  assert.equal(stuck.closes(), 0);
});

test("«Stop copy» in Demo: the paper fills its close on a later price — read until flat, then «Stopped»", async () => {
  /* The paper close fills two reads after it was sent: the same moment's position still holds it. */
  const paper = stopVenue({ held: -0.3, closeFills: [-0.3, -0.3, 0] });
  const out = await stopCopy(paper.hands, { overMs: 10_000, closeMs: 20_000, everyMs: 500 });
  assert.deepEqual(out, { stopped: true, left: 0, other: 0, held: -0.3, closed: true, words: "stopped" });
});

test("«Stop copy» closed in part, refused or not read: stopped, its orders off — and what is left said in coins", async () => {
  /* A close at the market that filled in part: 0.001 of 0.004 left. */
  const part = stopVenue({ held: 0.004, closeFills: [0.001] });
  const partly = await stopCopy(part.hands, { ...COPY_STOP, closeMs: 3_000 });
  assert.equal(partly.stopped, true);
  assert.equal(partly.words, "stoppedOpen");
  assert.ok(Math.abs(partly.left - 0.001) < 1e-12, `${partly.left}`);
  /* Refused: the position unchanged, said whole. */
  const refused = await stopCopy(stopVenue({ held: -0.25, closeFills: [] }).hands, { ...COPY_STOP, closeMs: 3_000 });
  assert.equal(refused.words, "stoppedOpen");
  assert.equal(refused.left, -0.25);
  /* A build that cannot close here: what it holds is said as it is. */
  const noClose = await stopCopy(stopVenue({ held: 0.5, close: false }).hands);
  assert.deepEqual(noClose, { stopped: true, left: 0.5, other: 0, held: 0.5, closed: false, words: "stoppedOpen" });
  /* The position not read: never «Stopped», never a size made up. */
  const unread = await stopCopy(stopVenue({ held: 0.5, heldUnread: true }).hands, { ...COPY_STOP, closeMs: 2_000 });
  assert.equal(unread.words, "stoppedUnread");
  assert.equal(unread.left, null);
  assert.equal(copyStopWordsOf({ stopped: true, left: 1e-12 }), "stopped", "dust of a decimal is no position");
});

test("«Stop copy» with the person's own buy beside the copy: only the copy's coins close — 0.01 of 0.06, never the person's 0.05", async () => {
  /* The copy's grid bought 0.01 BTC; the person bought 0.05 more by hand on the same market. */
  const beside = stopVenue({ held: 0.06, own: 0.01, closeFills: [0.05] });
  const out = await stopCopy(beside.hands);
  assert.deepEqual(beside.asked, [{ coins: 0.01, side: "long" }], "a close of the copy's own coins, on its side, and no more");
  assert.deepEqual(out, { stopped: true, left: 0, other: 0.05, held: 0.06, closed: true, words: "stoppedOther" });
  /* A position the other way: none of it is the copy's — nothing closed, said as what stays open. */
  const other = stopVenue({ held: -0.05, own: 0.01 });
  const otherOut = await stopCopy(other.hands);
  assert.equal(other.closes(), 0);
  assert.deepEqual(otherOut, { stopped: true, left: 0, other: -0.05, held: -0.05, closed: false, words: "stoppedOther" });
  /* The person closed some of it by hand: the copy holds no more than the market — 0.004 of its 0.01, all of it closed. */
  const less = stopVenue({ held: 0.004, own: 0.01, closeFills: [0] });
  const lessOut = await stopCopy(less.hands);
  assert.deepEqual(less.asked, [{ coins: 0.004, side: "long" }]);
  assert.equal(lessOut.words, "stopped");
  /* The copy's own part closed in part: what is left of the copy is said, the person's own apart. */
  const partly = await stopCopy(stopVenue({ held: 0.06, own: 0.01, closeFills: [0.054] }).hands, { ...COPY_STOP, closeMs: 3_000 });
  assert.equal(partly.words, "stoppedOpen");
  assert.ok(Math.abs(partly.left - 0.004) < 1e-12 && Math.abs(partly.other - 0.05) < 1e-12, `${partly.left} ${partly.other}`);
  /* Its own part not known: nothing is closed, what the market holds is said — never taken for the copy's. */
  const unknown = stopVenue({ held: 0.06, own: null });
  const unknownOut = await stopCopy(unknown.hands, { ...COPY_STOP, closeMs: 3_000 });
  assert.equal(unknown.closes(), 0);
  assert.deepEqual(unknownOut, { stopped: true, left: null, other: null, held: 0.06, closed: false, words: "stoppedUnknown" }, "never «the copy still holds 0.06»: not known");
  /* A short copy: the part on its side. */
  assert.deepEqual(copyPart(-0.3, -0.1), { mine: -0.1, other: -0.2 });
  assert.equal(copyPart(0.3, null), null);
});

test("«Stop copy»: one failed read of the copy's fills is not «nothing to close» — read again within closeMs, then its coins closed", async () => {
  const flaky = stopVenue({ held: 0.06, own: 0.01, ownAfter: 2, closeFills: [0.05] });
  const out = await stopCopy(flaky.hands);
  assert.deepEqual(flaky.asked, [{ coins: 0.01, side: "long" }], "its own coins closed once the fills were read");
  assert.equal(out.words, "stoppedOther");
  /* Never read within the wait: nothing closed, said as not known. */
  const never = stopVenue({ held: 0.06, own: 0.01, ownAfter: 1_000 });
  const neverOut = await stopCopy(never.hands, { ...COPY_STOP, closeMs: 4_000 });
  assert.equal(never.closes(), 0);
  assert.equal(neverOut.words, "stoppedUnknown");
});

test("a copy whose grid already ended on its own (a trade of the person's on its market): nothing to stop — only its own coins closed, once asked", async () => {
  /* The copy's grid ended OUTSIDE when the person bought 0.05 by hand beside its 0.01: its orders are off, its 0.01 open. */
  const venue = stopVenue({ held: 0.06, own: 0.01, closeFills: [0.05] });
  const out = await stopCopy(endedHands(venue.hands));
  assert.ok(!venue.log.includes("stop"), "nothing to stop: its grid is over already");
  assert.deepEqual(venue.asked, [{ coins: 0.01, side: "long" }]);
  assert.deepEqual(out, { stopped: true, left: 0, other: 0.05, held: 0.06, closed: true, words: "stoppedOther" });
});

test("the loss limit says what it does: a grid that leads its range closes what it holds; one that stops at its ends leaves it open", () => {
  const rule = listing().rule;
  assert.equal(copyLossWords(rule, true), "lossCloses");
  assert.equal(copyLossWords({ ...rule, follows: false }, true), "lossKeeps", "the bot's rule stops at its ends");
  assert.equal(copyLossWords(rule, false), "lossKeeps", "a build whose grid does not lead its range");
});

test("a Demo copy's books: RXN's part of each paper fee of its market in its time, the author's share of the sum rounded down", () => {
  const pairs = practicePairs();
  const trades = [
    /* A grid line: $1 000 at Demo's grid rate (1.5 bps + 1 bp) — RXN's part $0.10. */
    { t: NOW - 30 * 60_000, price: "100000", size: "0.01", fee: "0.25" },
    /* A close at the market: $1 000 at Demo's taker rate (4.5 bps + 2 bps) — RXN's part $0.20. */
    { t: NOW - 20 * 60_000, price: "100000", size: "0.01", fee: "0.65" },
    /* Before the copy, and funding: not the copy's fees. */
    { t: NOW - 2 * H, price: "100000", size: "0.01", fee: "0.25" },
    /* Dated by the paper's clock a few seconds before the page's start: still the copy's. */
    { t: NOW - H - 5_000, price: "100000", size: "0.001", fee: "0.025" },
    { t: NOW - 10 * 60_000, price: null, size: null, fee: "0" },
  ];
  assert.deepEqual(demoBooks(demoCopy(), trades, pairs, NOW), { fills: 3, rxnFeeMicro: 310_000, authorMicro: 93_000, rxnKeepsMicro: 217_000 });
  assert.equal(demoBooks(demoCopy({ shareBps: 0 }), trades, pairs, NOW).authorMicro, 0);
  assert.equal(demoBooks(demoCopy({ author: null }), trades, pairs, NOW).authorMicro, 0, "a bot of RXN's own pays nobody");
  assert.equal(demoBooks(demoCopy({ stoppedAt: NOW - 25 * 60_000 }), trades, pairs, NOW).fills, 2, "nothing after its stop");
});

test("the page's words promise nothing they do not do: no place on the shelf for one's own bot, a loss limit as it is, «Stopped» only when closed", async () => {
  const en = (await import("../../i18n/messages/en/arenaBots.ts")).default;
  /* The empty shelf shows what a card says; listings are RXN's, so it never offers the visitor a place there. */
  for (const key of ["exampleTitle", "exampleLine", "exampleGo"]) assert.doesNotMatch(en[key], /your bot|stands here/i, key);
  assert.match(en.exampleLine, /RXN lists/);
  /* The loss limit: «closes» only where the grid leads its range; elsewhere what it holds stays open, said so. */
  assert.match(en.lossCloses, /closes what it holds/);
  assert.match(en.lossKeeps, /stays open/);
  assert.equal(en.lossAbout, undefined, "no word that promises «closes everything» for every grid");
  assert.match(en.stopped, /yes \{[^}]*coins are closed[^}]*\}/, "«closed» only when a close was sent and read");
  assert.match(en.stopped, /other \{[^}]*nothing to close[^}]*\}/, "nothing closed: never «what it held is closed»");
  assert.match(en.stoppedOther, /stays open on this market/);
  for (const key of ["stoppedOther", "stoppedUnknown", "endedOpen", "closeOwnLine"]) assert.doesNotMatch(en[key], /yours|not the copy’s, and/i, `${key}: no fill says whose a position is`);
  assert.match(en.stoppedUnknown, /nothing was closed/);
  assert.match(en.closeOwnLine, /only the copy’s own coins/);
  assert.match(en.stoppedOpen, /still holds \{size\} \{coin\}/);
  assert.match(en.stoppedUnread, /could not be read/);
  /* A share of the result is never said; Demo pays nothing. */
  assert.match(en.paidNothing, /nothing is paid in Demo/);
});

/* ---- The money its shares are of, its history from the first fill, a page taken down, the venue's weight ---- */

test("the share of a result is of what its fills tied up at the account's leverage — never of what the listing says", async () => {
  /* +$100 on a $2 000 position, its account at 2×: listed with $100 and 20×, still +10 %, never +100 %. */
  const fills = [row({ time: NOW - 5 * D, px: "100000", sz: "0.02", fee: "0", builderFee: "0", oid: 1 }), row({ time: NOW - 4 * D, side: "A", px: "105000", sz: "0.02", fee: "0", builderFee: "0", oid: 2 })];
  const claimed = listing({ capitalUsd: 100, rule: { ...listing().rule, leverage: 20 } });
  const r = await readRecord(claimed, venue(fills).ask, NOW);
  assert.ok(Math.abs(r.netShare - 0.1) < 1e-9, `${r.netShare}`);
  assert.ok(Math.abs(r.base - 1_000) < 1e-9, `${r.base}`);
  assert.deepEqual(r.gaps, ["LEVERAGE"]);
  assert.equal(r.shown, true);
  assert.deepEqual(shelfCards([{ listing: claimed, record: { ...r, fills: 20 } }]), [], "a listing whose leverage is not its account's is off the shelf");
  /* Listed with $10 000 on $1 000 of margin: a fall of $600 is −60 %, never −6 %. */
  const open = [row({ time: NOW - 5 * D, px: "100000", sz: "0.02", fee: "0", builderFee: "0", oid: 1 })];
  const rich = listing({ capitalUsd: 10_000 });
  const held = venue(open, { metaAndAssetCtxs: [{ universe: [{ name: "BTC" }] }, [{ markPx: "70000" }]], clearinghouseState: { assetPositions: [{ position: { coin: "BTC", szi: "0.02", leverage: { type: "cross", value: 2 } } }] } });
  const down = await readRecord(rich, held.ask, NOW);
  assert.ok(Math.abs(down.netShare + 0.6) < 1e-9, `${down.netShare}`);
  assert.ok(down.dropShare >= 0.6 - 1e-9, `${down.dropShare}`);
});

test("history from the first fill: −$600 before its listing under another key, and −$5 000 on a second market, are both in its result", async () => {
  const l = listing();
  /* Before its listing: a grid under a key not listed lost $600 on BTC. */
  const other = `${GRID}eeeeee0102030405${"00"}`;
  const before = [row({ time: l.since - 5 * D, px: "100000", sz: "0.02", fee: "0", builderFee: "0", oid: 50, cloid: other }), row({ time: l.since - 4 * D, side: "A", px: "70000", sz: "0.02", fee: "0", builderFee: "0", oid: 51, cloid: other })];
  const after = Array.from({ length: 12 }, (_, i) => row({ time: l.since + D + i * H, side: i % 2 ? "A" : "B", px: i % 2 ? "100500" : "100000", sz: "0.01", fee: "0", builderFee: "0", oid: 100 + i }));
  const r = await readRecord(l, venue([...before, ...after]).ask, NOW);
  assert.equal(r.from, l.since - 5 * D, "the record begins at the account's first fill");
  assert.ok(Math.abs(r.net - (-600 + 6 * 5)) < 1e-6, `${r.net}`);
  assert.ok(r.netShare < 0);
  assert.deepEqual(r.gaps, ["OUTSIDE"]);
  assert.deepEqual(shelfCards([{ listing: l, record: r }]), [], "off the shelf, its loss on the page");
  /* A second market of the same account: −$5 000 on ETH, counted into the same result. */
  const eth = [row({ coin: "ETH", time: l.since + 2 * D, px: "4000", sz: "5", fee: "0", builderFee: "0", oid: 200, cloid: null }), row({ coin: "ETH", time: l.since + 3 * D, side: "A", px: "3000", sz: "5", fee: "0", builderFee: "0", oid: 201, cloid: null })];
  const both = await readRecord(l, venue([...after, ...eth]).ask, NOW);
  assert.ok(Math.abs(both.elsewhere.net + 5_000) < 1e-6, `${both.elsewhere.net}`);
  assert.ok(Math.abs(both.net - (30 - 5_000)) < 1e-6, `${both.net}`);
  assert.deepEqual(both.gaps, ["MARKETS"]);
  assert.equal(both.shown, true);
  assert.deepEqual(shelfCards([{ listing: l, record: both }]), []);
  assert.deepEqual(accountFillsOf(l, [...after, ...eth]).elsewhere.map((f) => f.coin), ["ETH", "ETH"]);
});

test("a page not public answers nothing: never listed, never published, taken down — no listing, no record, no shelf", async () => {
  const l = listing();
  const store = memoryAuthorStore();
  const keepRead = (_k, _m, read) => read();
  let asked = 0;
  const reader = arenaReader({ network: "mainnet", env: {}, now: () => NOW, ask: async (b) => (asked += 1, venue([row()]).ask(b)), keepRead, words: (n, id) => store.word(n, id), recover });
  const listed = { ...reader, bot: (id) => (id === l.id ? l : null) };
  assert.equal(await botPageOf(listed, "nobody"), null);
  assert.equal(await botPageOf(listed, l.id), null, "never published: nothing — not even its address");
  assert.equal(asked, 0, "nothing of its account is read for a page that is not public");
  const at = (ms) => new Date(ms).toISOString();
  await store.keep("mainnet", l.id, "consent", { signedAt: at(NOW - 2 * H), signature: sig(ACCOUNT, consentWords(CONSENT_HOST, l, at(NOW - 2 * H))) });
  const shown = await botPageOf(listed, l.id);
  assert.equal(shown.listing.id, l.id);
  assert.ok(shown.record);
  await store.keep("mainnet", l.id, "withdrawn", { signedAt: at(NOW - H), signature: sig(ACCOUNT, withdrawWords(CONSENT_HOST, l, at(NOW - H))) });
  assert.equal(await botPageOf(listed, l.id), null, "taken down: the route answers 404 with nothing of it");
  /* Made-up bots on this machine: the one taken down answers nothing too. */
  const fixtures = arenaReader({ network: "mainnet", env: { RXN_FOLLOW_STORE: "fixtures" }, now: () => NOW, ask: async () => [], keepRead });
  assert.equal(await botPageOf(fixtures, "sol-gone"), null);
  assert.ok(await botPageOf(fixtures, "btc-range"));
  /* The consent words say what anyone will see: every fill of the account from its first. */
  assert.match(consentWords(CONSENT_HOST, l, at(NOW)), /every fill of this account from its first/);
  assert.doesNotMatch(consentWords(CONSENT_HOST, l, at(NOW)), /Counted since/);
});

test("the author's door: the words to sign go only to the author's own wallet, proven by its signature — publish when not public, take down when public; no answer tells which ids are listed", async () => {
  const l = listing();
  const store = memoryAuthorStore();
  const deps = { on: true, bot: (id) => (id === l.id ? l : id === "rxn-own" ? listing({ id: "rxn-own", author: null }) : null), store, recover, now: NOW };
  const post = (body) => authorWordRoute(deps, new Request("https://rxn.gg/api/follow/bots/author", { method: "POST", body: JSON.stringify(body) }));
  const at = new Date(NOW - 30_000).toISOString();
  /* A wallet asks with its door signature: the page's id, the wallet, the moment — nothing of any listing. */
  const door = (id, address, signer = address, signedAt = at) => ({ id, act: "words", address, signedAt, signature: sig(signer, doorWords(CONSENT_HOST, id, address, signedAt)) });
  assert.doesNotMatch(doorWords(CONSENT_HOST, l.id, ACCOUNT, at), /BTC|Account|Market/);
  const STRANGER = "0x00000000000000000000000000000000000e0005";
  /* The author's address taken on its word, signed by another wallet: refused — the address alone is never enough. */
  const claimed = await post(door(l.id, ACCOUNT, STRANGER));
  assert.equal(claimed.status, 403);
  const refusal = await claimed.text();
  assert.doesNotMatch(refusal, new RegExp(ACCOUNT.slice(2)));
  assert.doesNotMatch(refusal, /BTC|pending|public/);
  /* Another wallet, an id not listed, RXN's own bot: one and the same answer. */
  for (const [id, address] of [[l.id, STRANGER], ["nobody", ACCOUNT], ["nobody", STRANGER], ["rxn-own", ACCOUNT]]) {
    const res = await post(door(id, address));
    assert.equal(res.status, 403, `${id} ${address}`);
    assert.equal(await res.text(), refusal, `${id} ${address}`);
  }
  /* Not whole or not fresh: refused before any listing is looked up, alike for every id. */
  for (const id of [l.id, "nobody"]) {
    assert.equal((await post({ id, act: "words", address: ACCOUNT })).status, 400, `no signature: ${id}`);
    assert.equal((await post({ ...door(id, ACCOUNT), address: "me" })).status, 400);
    const old = new Date(NOW - 20 * 60_000).toISOString();
    assert.equal((await post(door(id, ACCOUNT, ACCOUNT, old))).status, 400, `stale: ${id}`);
  }
  /* The author's wallet, proven: the consent words, written by the server with its moment; signed, they publish the page. */
  const offer = await (await post(door(l.id, ACCOUNT.toUpperCase().replace("0X", "0x"), ACCOUNT))).json();
  assert.equal(offer.status, "pending");
  assert.equal(offer.act, "publish");
  assert.equal(offer.words, consentWords(CONSENT_HOST, l, offer.signedAt));
  const published = await post({ id: l.id, act: offer.act, signedAt: offer.signedAt, signature: sig(ACCOUNT, offer.words) });
  assert.deepEqual(await published.json(), { status: "public" });
  /* Public: the door offers to take it down. */
  const down = await (await post(door(l.id, ACCOUNT))).json();
  assert.equal(down.act, "withdraw");
  assert.equal(down.words, withdrawWords(CONSENT_HOST, l, down.signedAt));
  assert.equal((await authorWordRoute({ ...deps, on: false }, new Request("https://rxn.gg/x", { method: "POST", body: JSON.stringify(door(l.id, ACCOUNT)) }))).status, 404);
});

/*
 * The project's Redis as the arena uses it: hashes, strings and the history's save script, kept as
 * `HISTORY_SAVE_SCRIPT` says (the script itself runs on a real redis-server below). `fail(when, times)` — the next
 * `times` commands `when` matches throw, as Upstash not answering in time does.
 */
const fakeRedis = () => {
  const hashes = new Map();
  const strings = new Map();
  const sent = [];
  const faults = [];
  const hash = (k) => hashes.get(k) ?? hashes.set(k, new Map()).get(k);
  const call = async (cmd) => {
    sent.push(cmd[0]);
    const fault = faults.find((f) => f.times > 0 && f.when(cmd));
    if (fault) {
      fault.times -= 1;
      throw new Error(`redis ${cmd[0]}: no answer in time`);
    }
    const [name, key] = cmd;
    if (name === "HGETALL") return [...(hashes.get(key) ?? new Map())].flat();
    if (name === "HGET") return hash(key).get(cmd[2]) ?? null;
    if (name === "GET") return strings.get(key) ?? null;
    if (name === "SET") return strings.set(key, cmd[2]), "OK";
    if (name === "EVAL" && cmd[1] === HISTORY_SAVE_SCRIPT) {
      const [, , , at, meta, ...pairs] = cmd;
      const old = hash(at).get("meta");
      if (old) {
        const o = JSON.parse(old);
        const n = JSON.parse(meta);
        if ((o.first ?? "") !== "" && o.first !== n.first) return 0;
        if (o.fills > n.fills || o.funding > n.funding) return 0;
        if (o.origin === "cut" && n.origin !== "cut") return 0;
        if (o.fundingCut && !n.fundingCut) return 0;
      }
      for (let i = 0; i + 1 < pairs.length; i += 2) if (!hash(at).has(pairs[i])) hash(at).set(pairs[i], pairs[i + 1]);
      hash(at).set("meta", meta);
      return 1;
    }
    throw new Error(`fakeRedis: ${name} is not kept here`);
  };
  return {
    call,
    sent,
    field: (k, f) => hashes.get(k)?.get(f) ?? null,
    put: (k, f, v) => hash(k).set(f, v),
    snapshot: (k) => JSON.stringify([...(hashes.get(k) ?? new Map())]),
    fail: (when, times = 1) => faults.push({ when, times }),
  };
};

/* A bot of 300 days on the venue as Hyperliquid pages it: 7 000 fills, an hour's funding each hour, and the candles. */
const longBot = (days = 300) => {
  const l = listing({ since: NOW - days * D });
  const fills = Array.from({ length: 7_000 }, (_, i) => row({ time: l.since + Math.floor((i * days * D) / 7_000) + 1, oid: i + 1, tid: i + 1, side: i % 2 ? "A" : "B", fee: "0.01", builderFee: "0" }));
  const funding = [];
  for (let t = l.since + H; t <= NOW; t += H) funding.push({ time: t, hash: "0x0", delta: { type: "funding", coin: "BTC", usdc: "-0.001", szi: "0.001" } });
  return { l, fills, funding };
};
/* The venue's answers with each ask's weight counted. */
const weighed = (fills, funding, over = {}) => {
  const v = venue(fills, { userFunding: (body) => funding.filter((r) => r.time >= body.startTime).slice(0, 500), ...over });
  let weight = 0;
  const ask = async (body) => {
    const answer = await v.ask(body);
    weight += weightOf(body.type, Array.isArray(answer) ? answer.length : 0);
    return answer;
  };
  return { ask, asked: v.asked, weight: () => weight, reset: () => ((weight = 0), (v.asked.length = 0)) };
};

test("a bot of 300 days, 7 000 fills: read page by page within this server's share of the venue's weight, then only what is new", async () => {
  const { l, fills, funding } = longBot();
  const v = weighed(fills, funding);
  let clock = NOW;
  const budget = weightBudget(ARENA_WEIGHT.perMinute, () => clock);
  const history = historyCache(null);
  const opts = { history, budget, shared: (_k, _m, read) => read() };
  /* Minute by minute: never more than the budget a minute; until the history is whole, said so and no figures. */
  let r = null;
  let minutes = 0;
  for (; minutes < 10; minutes += 1) {
    v.reset();
    r = await readRecord(l, v.ask, clock, opts);
    assert.ok(v.weight() <= ARENA_WEIGHT.perMinute + 1, `minute ${minutes}: ${v.weight()}`);
    if (!r.gaps.includes("READING")) break;
    assert.equal(r.shown, false);
    clock += 60_000;
  }
  assert.ok(minutes >= 1 && minutes < 10, `whole after ${minutes} minutes`);
  assert.deepEqual(r.gaps, [], `${r.gaps} after ${minutes} minutes`);
  assert.equal(r.fills, 7_000);
  assert.ok(Math.abs(r.funding - -0.001 * funding.filter((x) => x.time <= clock).length) < 1e-6);
  /* From then on, a read asks only from the last row it holds: one page of fills, one of funding, a few rows each. */
  clock += 60_000;
  v.reset();
  const next = await readRecord(l, v.ask, clock, opts);
  assert.deepEqual(next.gaps, []);
  assert.equal(v.asked.filter((t) => t === "userFillsByTime").length, 1);
  assert.equal(v.asked.filter((t) => t === "userFunding").length, 1);
  assert.ok(v.weight() <= 150, `a read on weighs ${v.weight()}`);
  assert.equal(next.fills, 7_000, "nothing counted twice");
});

test("past the venue's 10 000 fills: a history read whole keeps its first fills — in this server's memory and in Redis — and a new instance reads only the tail", async () => {
  const l = listing({ since: NOW - 40 * D });
  const first = Array.from({ length: 4_100 }, (_, i) => row({ time: l.since + i * 60_000, oid: i + 1, tid: i + 1, side: i % 2 ? "A" : "B", fee: "0.01", builderFee: "0" }));
  const db = fakeRedis();
  const writes = () => db.sent.filter((c) => c === "EVAL").length;
  const redis = redisHistoryStore(db.call, "rxn:follow:arena:local:");
  const opts = () => ({ history: historyCache(redis), budget: weightBudget(100_000, () => NOW), shared: (_k, _m, read) => read() });
  const one = opts();
  const whole = await readRecord(l, venue(first).ask, NOW, one);
  assert.deepEqual(whole.gaps, []);
  assert.equal(writes(), 1, "two closed pages of fills written once");
  assert.ok(db.field(`rxn:follow:arena:local:history:mainnet:${ACCOUNT}`, "f:1"));
  /* A week later the account has 12 000 fills; the venue keeps only the latest 10 000. */
  const more = Array.from({ length: 7_900 }, (_, i) => row({ time: l.since + 4_100 * 60_000 + (i + 1) * 60_000, oid: 10_000 + i, tid: 10_000 + i, side: i % 2 ? "B" : "A", fee: "0.01", builderFee: "0" }));
  const now = NOW + 7 * D;
  const venueKeeps = [...first, ...more].slice(-FILLS_KEPT);
  const later = await readRecord(l, venue(venueKeeps).ask, now, one);
  assert.deepEqual(later.gaps, [], "its first fills are kept: still whole");
  assert.equal(later.fills, 12_000);
  /* A new instance: the closed pages from Redis, only the tail asked of the venue — still whole. */
  const fresh = venue(venueKeeps);
  const again = await readRecord(l, fresh.ask, now, opts());
  assert.deepEqual(again.gaps, []);
  assert.equal(again.fills, 12_000);
  assert.ok(fresh.asked.filter((t) => t === "userFillsByTime").length <= 2, `${fresh.asked.filter((t) => t === "userFillsByTime").length} pages`);
  /* The same history with no Redis: a new instance cannot reach the first fills — never shown. */
  const blind = await readRecord(l, venue(venueKeeps).ask, now, { history: historyCache(null) });
  assert.ok(blind.gaps.includes("FILLS"));
  assert.equal(blind.shown, false);
  /* Memory alone keeps an instance's history between reads. */
  const mem = memoryHistoryStore();
  assert.equal(await mem.save("mainnet", ACCOUNT, { origin: "whole" }), true);
  assert.deepEqual(await mem.load("mainnet", ACCOUNT), { origin: "whole" });
});

test("funding rows of one hour across a page's edge are never lost: −$65.00, not −$64.62", async () => {
  /* Two markets pay funding at the same hours; a page of 500 ends in the middle of one hour's rows. */
  const l = listing({ since: NOW - 30 * D });
  const funding = [];
  for (let h = 0; h < 650; h += 1) for (const coin of ["BTC", "ETH"]) funding.push({ time: l.since + (h + 1) * H, hash: "0x0", delta: { type: "funding", coin, usdc: "-0.05", szi: "1" } });
  const fills = [row({ time: l.since + 1, sz: "0.001", fee: "0", builderFee: "0" }), row({ coin: "ETH", time: l.since + 2, sz: "1", px: "3000", fee: "0", builderFee: "0", cloid: null, oid: 9 })];
  const v = weighed(fills, funding, { clearinghouseState: { assetPositions: [{ position: { coin: "BTC", szi: "0.001", leverage: { type: "cross", value: 2 } } }, { position: { coin: "ETH", szi: "1" } }] }, metaAndAssetCtxs: [{ universe: [{ name: "BTC" }, { name: "ETH" }] }, [{ markPx: "100000" }, { markPx: "3000" }]] });
  const r = await readRecord(l, v.ask, NOW);
  const btcRows = funding.filter((x) => x.delta.coin === "BTC" && x.time <= NOW).length;
  assert.ok(Math.abs(r.funding - -0.05 * btcRows) < 1e-9, `${r.funding} ≠ ${-0.05 * btcRows}`);
  assert.equal(btcRows, 650);
  assert.ok(Math.abs(r.funding + 32.5) < 1e-9);
  assert.ok(Math.abs(r.net - (r.funding + r.elsewhere.net)) < 1e-6);
  assert.ok(Math.abs(r.elsewhere.net + 32.5) < 1e-9, `${r.elsewhere.net}`);
  assert.ok(Math.abs(r.net + 65) < 1e-9, `${r.net}`);
});

/* ---- The history never written over, one minute's weight for every instance, spot, no stretch skipped ---- */

/* An account's fills one a minute from `from`, each its own order: a grid that buys and sells in turn. */
const minuteFills = (from, count, over = {}) => Array.from({ length: count }, (_, i) => row({ time: from + (i + 1) * 60_000, oid: i + 1, tid: i + 1, side: i % 2 ? "A" : "B", fee: "0.01", builderFee: "0", ...over }));

test("Upstash not answering when a new instance loads the history: read again from the venue's latest 10 000 fills, it is never written over the whole one kept — and the next read is whole again", async () => {
  const l = listing({ since: NOW - 40 * D });
  const all = minuteFills(l.since, 12_000);
  const db = fakeRedis();
  const at = `rxn:follow:arena:history:mainnet:${ACCOUNT}`;
  const instance = () => historyCache(redisHistoryStore(db.call, "rxn:follow:arena:"));
  const opts = (history) => ({ history, budget: weightBudget(100_000, () => NOW), shared: (_k, _m, read) => read() });
  /* One instance read it while the venue still kept every fill, then on: whole, its first five pages kept. */
  const one = instance();
  assert.deepEqual((await readRecord(l, venue(all.slice(0, 9_000)).ask, NOW, opts(one))).gaps, []);
  const venueNow = venue(all.slice(-FILLS_KEPT));
  const whole = await readRecord(l, venueNow.ask, NOW + H, opts(one));
  assert.deepEqual(whole.gaps, []);
  assert.equal(whole.fills, 12_000);
  assert.equal(JSON.parse(db.field(at, "meta")).fills, 5);
  const kept = db.snapshot(at);
  const evals = () => db.sent.filter((c) => c === "EVAL").length;
  const written = evals();

  /* A new instance: Upstash does not answer its load in time. */
  db.fail((c) => c[0] === "HGETALL");
  const two = instance();
  const blind = await readRecord(l, venueNow.ask, NOW + 2 * H, opts(two));
  assert.ok(blind.gaps.includes("FILLS"), `${blind.gaps}: read from the venue's latest 10 000 — cut`);
  assert.equal(blind.shown, false);
  assert.equal(evals(), written, "nothing even asked of Redis to write");
  assert.equal(db.snapshot(at), kept, "the whole history kept as it was");

  /* Even asked to, Redis takes no history that starts at another fill, and none shorter than the one it holds. */
  const redis = redisHistoryStore(db.call, "rxn:follow:arena:");
  const cut = { ...emptyHistory(), origin: "cut", fills: { rows: all.slice(-FILLS_KEPT), through: 0, edge: [], now: true } };
  assert.equal(await redis.save("mainnet", ACCOUNT, cut), false, "another first fill");
  const shorter = { ...emptyHistory(), origin: "whole", fills: { rows: all.slice(0, 4_100), through: 0, edge: [], now: true } };
  assert.equal(await redis.save("mainnet", ACCOUNT, shorter), false, "shorter");
  assert.equal(db.snapshot(at), kept);

  /* Upstash answers again: the next read of the same instance loads the whole history and reads on from it. */
  const again = await readRecord(l, venueNow.ask, NOW + 2 * H + 2 * 60_000, opts(two));
  assert.deepEqual(again.gaps, []);
  assert.equal(again.fills, 12_000);
  assert.equal(db.snapshot(at), kept, "nothing new to keep");

  /* A kept page that does not read back whole: the same — read from the venue, never written over. */
  db.put(at, "f:3", "[1,2,3]");
  const torn = db.snapshot(at);
  const three = await readRecord(l, venueNow.ask, NOW + 3 * H, opts(instance()));
  assert.ok(three.gaps.includes("FILLS"));
  assert.equal(db.snapshot(at), torn);
});

test("the history's save script on a real redis-server: the same first fill, never shorter, never whole again once cut, each page written once", { skip: !HAS_REDIS && "redis-server is not installed" }, async () => {
  const redis = await realRedis();
  try {
    const store = redisHistoryStore(redis.call, "t:");
    const at = `t:history:mainnet:${ACCOUNT}`;
    const rows = minuteFills(NOW - 10 * D, 6_500);
    const h = (list, from, to, origin = "whole") => ({ ...emptyHistory(), origin, fills: { rows: list.slice(from, to), through: 0, edge: [], now: true } });
    assert.equal(await store.save("mainnet", ACCOUNT, h(rows, 0, 4_100)), true);
    const first = await redis.call(["HGET", at, "f:0"]);
    assert.equal(await store.save("mainnet", ACCOUNT, h(rows, 2_000, 6_500, "cut")), false, "another first fill");
    assert.equal(await store.save("mainnet", ACCOUNT, h(rows, 0, 2_100)), false, "shorter");
    /* The same first fill, longer, and a row of its first page told otherwise: taken, the page kept as first written. */
    const told = rows.map((r, i) => (i === 5 ? { ...r, px: "1" } : r));
    assert.equal(await store.save("mainnet", ACCOUNT, h(told, 0, 6_500, "cut")), true, "the same, longer, cut where a stretch was lost");
    assert.equal(await redis.call(["HGET", at, "f:0"]), first, "a page is written once");
    assert.equal(await store.save("mainnet", ACCOUNT, h(rows, 0, 6_500, "whole")), false, "never whole again once cut");
    const loaded = await store.load("mainnet", ACCOUNT);
    assert.equal(loaded.fills.rows.length, 3 * STORE_PAGE.fills);
    assert.equal(loaded.origin, "cut");
    /* A meta written before it named its first fill: only its length counts. */
    await redis.call(["HSET", "t:history:mainnet:0xold", "meta", JSON.stringify({ origin: "whole", fills: 1, funding: 0 })]);
    assert.equal(await store.save("mainnet", "0xold", h(rows, 0, 1_100)), false);
    assert.equal(await store.save("mainnet", "0xold", h(rows, 0, 4_100)), true);
    /* Nothing kept: null; Redis not answering: a throw, never «nothing kept». */
    assert.equal(await store.load("mainnet", "0xnone"), null);
    await assert.rejects(redisHistoryStore(async () => Promise.reject(new Error("redis HGETALL: no answer in time")), "t:").load("mainnet", ACCOUNT));
  } finally {
    redis.stop();
  }
});

/* Hyperliquid answering a full page with the latest rows of the stretch asked, not its first. */
const latestFirst = (fills, over = {}) => venue(fills, { userFillsByTime: (body) => fills.filter((f) => f.time >= body.startTime && (body.endTime === undefined || f.time <= body.endTime)).slice(-2_000), ...over });

test("a full page that holds the latest rows of the stretch: what lies before it is read back — 7 000 fills and then 2 500 more, none skipped", async () => {
  const l = listing({ since: NOW - 30 * D });
  const fills = minuteFills(l.since, 7_000);
  const history = historyCache(null);
  const opts = { history, budget: weightBudget(100_000, () => NOW), shared: (_k, _m, read) => read() };
  const r = await readRecord(l, latestFirst(fills).ask, NOW, opts);
  assert.equal(r.fills, 7_000);
  assert.deepEqual(r.gaps, []);
  assert.ok(Math.abs(r.fees - 70) < 1e-6, `every fee once: ${r.fees}`);
  /* The tail: 2 500 fills since — more than a page — read the same way. */
  const more = [...fills, ...minuteFills(NOW, 2_500).map((f, i) => ({ ...f, oid: 10_000 + i, tid: 10_000 + i, time: NOW + (i + 1) * 1_000 }))];
  const later = await readRecord(l, latestFirst(more).ask, NOW + 3_000_000, opts);
  assert.equal(later.fills, 9_500);
  assert.deepEqual(later.gaps, []);
  /* Within this server's weight a minute: read on from where it stopped, never counted short. */
  let clock = NOW;
  const slow = { history: historyCache(null), budget: weightBudget(ARENA_WEIGHT.perMinute, () => clock), shared: (_k, _m, read) => read() };
  let read = null;
  for (let minute = 0; minute < 10; minute += 1, clock += 60_000) {
    read = await readRecord(l, latestFirst(fills).ask, clock, slow);
    if (!read.gaps.includes("READING")) break;
  }
  assert.equal(read.fills, 7_000);
  assert.deepEqual(read.gaps, []);
});

test("a tail past what the venue still keeps: the rows of its last moment do not come back — cut, never counted as whole, and said so to every instance", async () => {
  const l = listing({ since: NOW - 60 * D });
  const first = minuteFills(l.since, 4_100);
  const db = fakeRedis();
  const at = `p:history:mainnet:${ACCOUNT}`;
  const opts = (history) => ({ history, budget: weightBudget(100_000, () => NOW), shared: (_k, _m, read) => read() });
  assert.deepEqual((await readRecord(l, venue(first).ask, NOW - 30 * D, opts(historyCache(redisHistoryStore(db.call, "p:"))))).gaps, []);
  assert.equal(JSON.parse(db.field(at, "meta")).fills, 2);
  /* Nobody reads it for weeks; 12 000 fills since; the venue keeps the latest 10 000. A new instance reads on from the pages kept. */
  const since = minuteFills(l.since + 4_100 * 60_000, 12_000).map((f, i) => ({ ...f, oid: 5_000 + i, tid: 5_000 + i }));
  const all = [...first, ...since];
  const r = await readRecord(l, venue(all.slice(-FILLS_KEPT)).ask, NOW, opts(historyCache(redisHistoryStore(db.call, "p:"))));
  assert.ok(r.gaps.includes("FILLS"), `${r.gaps}`);
  assert.equal(r.shown, false);
  assert.equal(JSON.parse(db.field(at, "meta")).origin, "cut", "every instance reads it cut from now on");
  /* The same stretch, the venue filling pages with their latest rows: the same. */
  const db2 = fakeRedis();
  await readRecord(l, venue(first).ask, NOW - 30 * D, opts(historyCache(redisHistoryStore(db2.call, "p:"))));
  const r2 = await readRecord(l, latestFirst(all.slice(-FILLS_KEPT)).ask, NOW, opts(historyCache(redisHistoryStore(db2.call, "p:"))));
  assert.ok(r2.gaps.includes("FILLS"), `${r2.gaps}`);
});

test("twelve bots, two instances, one minute's weight for both: every page has a record every minute — the last one, said with when it was read, while the weight goes to others", async () => {
  const clock = { t: NOW };
  const db = fakeRedis();
  /* The shared window as the project's Redis keeps it for every instance. */
  const window = memoryWindow();
  const bots = Array.from({ length: 12 }, (_, i) => {
    const key = `b${String(i).padStart(5, "0")}`;
    const l = listing({ id: `bot-${i}`, author: null, account: `0x${String(i + 1).padStart(40, "0")}`, keys: [key], since: NOW - 5 * D });
    const fills = Array.from({ length: 20 }, (_, j) => row({ time: l.since + (j + 1) * H, side: j % 2 ? "A" : "B", oid: j + 1, tid: j + 1, fee: "0.01", builderFee: "0", cloid: `${GRID}${key}0102030405${"00"}` }));
    return { l, fills };
  });
  const spent = [];
  const ask = async (body) => {
    const bot = bots.find((b) => b.l.account === body.user);
    const answer = await venue(bot?.fills ?? [], { frontendOpenOrders: bot ? [{ coin: "BTC", cloid: `${GRID}${bot.l.keys[0]}0102030405${"00"}` }] : [] }).ask(body);
    spent.push({ t: clock.t, w: weightOf(body.type, Array.isArray(answer) ? answer.length : 0), type: body.type, user: body.user ?? null });
    return answer;
  };
  const instance = () => {
    const kept = new Map();
    const keepRead = (key, ms, read) => {
      const hit = kept.get(key);
      if (hit && clock.t - hit.at < ms) return hit.value;
      const value = read();
      kept.set(key, { at: clock.t, value });
      value.catch(() => kept.delete(key));
      return value;
    };
    return arenaReader({ network: "mainnet", env: {}, now: () => clock.t, ask, keepRead, listed: bots.map((b) => b.l), history: historyCache(redisHistoryStore(db.call, "p:")), records: recordStore(db.call, "p:"), budget: windowBudget(window, () => clock.t) });
  };
  const shelfSide = instance();
  const pageSide = instance();
  let lastReading = -1;
  for (let minute = 0; minute < 15; minute += 1, clock.t += 60_000) {
    const shelf = await shelfSide.shelf();
    const pages = await Promise.all(bots.map((b) => pageSide.record(b.l)));
    pages.forEach((r, i) => {
      assert.ok(r, `minute ${minute}: ${bots[i].l.id} is never «could not be read»`);
      assert.ok(clock.t - r.readAt <= RECORD_STALE_MS);
      if (r.gaps.includes("READING")) lastReading = minute;
    });
    const minuteWeight = spent.filter((s) => s.t === clock.t).reduce((sum, s) => sum + s.w, 0);
    assert.ok(minuteWeight <= ARENA_WEIGHT.perMinute, `minute ${minute}: ${minuteWeight} of the weight, both instances together`);
    const states = spent.filter((s) => s.t === clock.t && s.type === "clearinghouseState").map((s) => s.user);
    assert.equal(new Set(states).size, states.length, `minute ${minute}: each account read once at most, on either instance`);
    if (minute >= 4) {
      assert.equal(shelf.length, 6, `minute ${minute}: the shelf whole`);
      assert.ok(pages.every((r) => r.shown && r.fills === 20 && clock.t - r.readAt <= 5 * 60_000), `minute ${minute}: every page its figures, read within five minutes`);
    }
  }
  assert.ok(lastReading >= 0 && lastReading < 4, `still read only in the first minutes: ${lastReading}`);
  /* The weight went to the venue's answers, not to reading the same bot twice in a minute. */
  assert.ok(spent.length > 0);
});

test("the shared weight: leases from one window for every instance; the window failing — this instance's own smaller share", async () => {
  let t = NOW;
  const window = memoryWindow();
  const a = windowBudget(window, () => t);
  const b = windowBudget(window, () => t);
  let took = 0;
  while (await a.take(20)) took += 20;
  while (await b.take(20)) took += 20;
  assert.equal(took, ARENA_WEIGHT.perMinute, "both together: the minute's weight once");
  t += 60_000;
  assert.equal(await b.take(20), true, "a minute later the window has it back");
  /* The window not answering: this instance's own share — half — and an ask the window refuses stays refused. */
  const failing = { take: async () => Promise.reject(new Error("redis EVAL: no answer in time")), give: async () => undefined };
  const alone = sharedOrAlone(windowBudget(failing, () => t), weightBudget(ARENA_WEIGHT.alone, () => t));
  let own = 0;
  while (await alone.take(20)) own += 20;
  assert.equal(own, ARENA_WEIGHT.alone);
  const spentWindow = memoryWindow();
  await spentWindow.take(ARENA_WEIGHT.key, ARENA_WEIGHT.perMinute, ARENA_WEIGHT.perMinute, 60_000, t);
  assert.equal(await sharedOrAlone(windowBudget(spentWindow, () => t), weightBudget(ARENA_WEIGHT.alone, () => t)).take(20), false);
});

test("a spot trade on the bot's account: its fee in the coin bought counted in dollars at the fill's price, what it holds there priced — its numbers shown, off the shelf", async () => {
  const l = listing();
  const grid = Array.from({ length: 12 }, (_, i) => row({ time: l.since + D + i * H, side: i % 2 ? "A" : "B", px: i % 2 ? "100500" : "100000", sz: "0.01", fee: "0", builderFee: "0", oid: 100 + i }));
  /* Bought 10 HYPE at $40 on @107, its fee in HYPE; sold 4 at $45, its fee in USDC. */
  const spot = [
    row({ coin: "@107", time: l.since + 2 * D, side: "B", px: "40", sz: "10", fee: "0.007", builderFee: "0", feeToken: "HYPE", cloid: null, oid: 300 }),
    row({ coin: "@107", time: l.since + 3 * D, side: "A", px: "45", sz: "4", fee: "0.126", builderFee: "0", feeToken: "USDC", cloid: null, oid: 301 }),
  ];
  const spotMeta = [
    { universe: [{ name: "PURR/USDC", tokens: [1, 0], index: 0 }, { name: "@107", tokens: [150, 0], index: 107 }, { name: "@200", tokens: [150, 1], index: 200 }], tokens: [{ name: "USDC", index: 0 }, { name: "PURR", index: 1 }, { name: "HYPE", index: 150 }] },
    [{ coin: "PURR/USDC", markPx: "0.2" }, { coin: "@107", markPx: "50" }, { coin: "@200", markPx: "250" }],
  ];
  assert.deepEqual(spotPairsOf(spotMeta).get("@107"), { base: "HYPE", quote: "USDC", mark: 50 });
  assert.equal(spotPairsOf(null).size, 0);
  const v = venue([...grid, ...spot], { spotMetaAndAssetCtxs: spotMeta });
  const r = await readRecord(l, v.ask, NOW);
  assert.deepEqual(r.gaps, ["MARKETS"]);
  assert.equal(r.shown, true, "never hidden for a fee in a coin");
  /* (45 − 40) × 4 closed, less 0.007 HYPE × $40 and $0.126 of fees, and 6 HYPE held at $50 from $40. */
  assert.ok(Math.abs(r.elsewhere.net - (20 - 0.28 - 0.126 + 60)) < 1e-9, `${r.elsewhere.net}`);
  assert.deepEqual(r.elsewhere.markets, ["@107"]);
  assert.deepEqual(shelfCards([{ listing: l, record: r }]), [], "another market of the account: off the shelf");
  /* The pairs not read: the fee in HYPE not counted, what it holds not priced — said, until a later read prices them. */
  const unread = await readRecord(l, venue([...grid, ...spot], { spotMetaAndAssetCtxs: () => Promise.reject(new Error("busy")) }).ask, NOW);
  assert.ok(unread.gaps.includes("FEE"), `${unread.gaps}`);
  assert.equal(unread.shown, false);
  /* A pair quoted in a coin that is not a dollar: its fee in the coin bought is not a dollar figure. */
  const notDollar = [row({ coin: "@200", time: l.since + 2 * D, side: "B", px: "0.004", sz: "10", fee: "0.007", builderFee: "0", feeToken: "HYPE", cloid: null, oid: 400 })];
  assert.equal(accountFillsOf(l, notDollar, spotPairsOf(spotMeta)).unpriced, 1);
  assert.equal(accountFillsOf(l, spot, spotPairsOf(spotMeta)).unpriced, 0);
  /* No spot on the account: the pairs are never asked. */
  const plain = venue(grid);
  await readRecord(l, plain.ask, NOW);
  assert.ok(!plain.asked.includes("spotMetaAndAssetCtxs"));
});

/* ---- A listing changed is a new record; the history goes to Redis in commands Upstash takes ---- */

test("a listing changed — its grid's key, its rule — is read again at once: the record of the listing before it never stands in", async () => {
  const clock = { t: NOW };
  const db = fakeRedis();
  const fills = Array.from({ length: 20 }, (_, j) => row({ time: NOW - 5 * D + (j + 1) * H, side: j % 2 ? "A" : "B", oid: j + 1, tid: j + 1, fee: "0.01", builderFee: "0" }));
  let down = false;
  const asked = [];
  const ask = async (body) => {
    if (down) throw new Error("the venue does not answer");
    asked.push(body.type);
    return venue(fills).ask(body);
  };
  const kept = new Map();
  const keepRead = (key, ms, read) => {
    const hit = kept.get(key);
    if (hit && clock.t - hit.at < ms) return hit.value;
    const value = read();
    kept.set(key, { at: clock.t, value });
    value.catch(() => kept.delete(key));
    return value;
  };
  const before = listing({ author: null, since: NOW - 5 * D });
  const reader = arenaReader({ network: "mainnet", env: {}, now: () => clock.t, ask, keepRead, listed: [before], records: recordStore(db.call, "p:"), budget: weightBudget(100_000, () => clock.t) });
  const first = await reader.record(before);
  assert.equal(first.fills, 20, "the grid's own 20 fills");
  /* Ten seconds later the listing names another key of the grid: its record is read again, not the kept one. */
  clock.t += 10_000;
  const after = { ...before, keys: ["e00e00"] };
  assert.notEqual(listingMark(after), listingMark(before));
  assert.equal(listingMark({ ...before }), listingMark(before), "the same listing, the same mark");
  const states = asked.filter((x) => x === "clearinghouseState").length;
  const changed = await reader.record(after);
  assert.equal(asked.filter((x) => x === "clearinghouseState").length, states + 1, "read again from the venue");
  assert.notEqual(changed.readAt, first.readAt);
  /* The rule changed while the venue does not answer: no record at all rather than the old one said as this one. */
  clock.t += 10_000;
  down = true;
  const ruled = { ...before, rule: { ...before.rule, leverage: 3 } };
  assert.equal(await reader.record(ruled), null);
  /* The listing as it was: its own record still stands in, said with when it was read. */
  const same = await reader.record(before);
  assert.equal(same.readAt, first.readAt);
});

test("the history goes to Redis in commands of at most half a megabyte — Upstash takes 1 MB a request — and one that fails leaves it whole up to its last page", async () => {
  const l = listing({ since: NOW - 40 * D });
  const all = minuteFills(l.since, 9_900);
  const db = fakeRedis();
  const sizes = [];
  const call = async (cmd) => {
    if (cmd[0] === "EVAL") sizes.push(Buffer.byteLength(JSON.stringify(cmd)));
    return db.call(cmd);
  };
  const at = `p:history:mainnet:${ACCOUNT}`;
  const opts = (history) => ({ history, budget: weightBudget(100_000, () => NOW), shared: (_k, _m, read) => read() });
  /* The second command does not answer: the first one's pages are kept, with the meta that says just those. */
  db.fail((c) => c[0] === "EVAL" && sizes.length === 2);
  const one = historyCache(redisHistoryStore(call, "p:"));
  const r = await readRecord(l, venue(all).ask, NOW, opts(one));
  assert.deepEqual(r.gaps, []);
  assert.equal(r.fills, 9_900);
  const pageBytes = Buffer.byteLength(db.field(at, "f:0"));
  assert.ok(pageBytes > 200_000, `a page of 2 000 fills is ${pageBytes} bytes`);
  assert.ok(sizes.length >= 2, `${sizes.length} commands`);
  assert.ok(sizes.every((n) => n <= HISTORY_EVAL_BYTES + 4_096), `every command under Upstash's 1 MB: ${sizes}`);
  const halfway = JSON.parse(db.field(at, "meta"));
  assert.ok(halfway.fills >= 1 && halfway.fills < 4, `kept up to its last page: ${halfway.fills}`);
  for (let n = 0; n < halfway.fills; n += 1) assert.ok(db.field(at, `f:${n}`), `page ${n} kept`);
  /* A new instance loads what was kept and reads the rest of the venue: whole. */
  const two = historyCache(redisHistoryStore(call, "p:"));
  const again = await readRecord(l, venue(all).ask, NOW + 2 * 60_000, opts(two));
  assert.deepEqual(again.gaps, []);
  assert.equal(again.fills, 9_900);
  assert.equal(JSON.parse(db.field(at, "meta")).fills, 4, "the rest of its closed pages kept on the next save");
  assert.ok(sizes.every((n) => n <= HISTORY_EVAL_BYTES + 4_096));
});

test("a copy's leverage is the person's pick — 1× runs at 1×, more than the bot's runs at the bot's own, never above", () => {
  const rule = { side: "long", below: 0.05, above: 0.05, lines: 11, spacing: "arithmetic", leverage: 3, follows: false };
  const market = { price: 100_000, szDecimals: 5, maxLeverage: 40 };
  const at = (leverage) => copyFields(rule, market, { investment: "500", maxLoss: "50", leverage }, false).leverage;
  assert.equal(at(undefined), 3, "nothing picked: the bot's own");
  assert.equal(at(null), 3);
  assert.equal(at(1), 1);
  assert.equal(at(2), 2);
  assert.equal(at(20), 3, "never more than the bot runs");
  assert.equal(copyFields(rule, { ...market, maxLeverage: 2 }, { investment: "500", maxLoss: "50", leverage: null }, false).leverage, 2, "nor the market's maximum");
});
