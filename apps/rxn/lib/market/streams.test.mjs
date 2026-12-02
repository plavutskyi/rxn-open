import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";

import { parseSocketMessage, SUBSCRIBE_MIDS, subscribeCtx, subscribeDexMids } from "./hyperliquid.ts";
import { FAST_HOLDS_MS, useMarket } from "./store.ts";
import {
  ALL_METAS_BODY,
  assetsOf,
  parseAllMetas,
  parseFast,
  parseStreamMessage,
  readFast,
  snapshotsOf,
  SOCKET_LIMITS,
  spotMids,
  SUBSCRIBE_DAYS,
  SUBSCRIBE_FAST,
  subscribeAccounts,
  subscribeTwaps,
  subscriptionsOf,
  UNSUBSCRIBE_DAYS,
  unsubscribeAccounts,
  unsubscribeTwaps,
} from "./streams.ts";

/**
 * Hyperliquid's streams of every dex at once as the page asks for them and reads them — on what its mainnet
 * socket and `/info` sent on 13.11.2026 (`fixtures/streams-2026-11-13.json`: trimmed, the account's address made up).
 */

const RECORDED = JSON.parse(readFileSync(new URL("./fixtures/streams-2026-11-13.json", import.meta.url), "utf8"));
const USER = "0x00000000000000000000000000000000000000a1";
const pack = (value) => deflateRawSync(Buffer.from(JSON.stringify(value))).toString("base64");

test("what the socket is asked, to the letter: the docs' own subscription messages", () => {
  assert.equal(SUBSCRIBE_DAYS, '{"method":"subscribe","subscription":{"type":"allDexsAssetCtxs"}}');
  assert.equal(UNSUBSCRIBE_DAYS, '{"method":"unsubscribe","subscription":{"type":"allDexsAssetCtxs"}}');
  assert.equal(SUBSCRIBE_FAST, '{"method":"subscribe","subscription":{"type":"fastAssetCtxs"}}');
  assert.equal(subscribeAccounts(USER.toUpperCase().replace("0X", "0x")), `{"method":"subscribe","subscription":{"type":"allDexsClearinghouseState","user":"${USER}"}}`);
  assert.equal(unsubscribeAccounts(USER), `{"method":"unsubscribe","subscription":{"type":"allDexsClearinghouseState","user":"${USER}"}}`);
  assert.equal(subscribeTwaps(USER, ""), `{"method":"subscribe","subscription":{"type":"twapStates","user":"${USER}","dex":""}}`);
  assert.equal(unsubscribeTwaps(USER, "xyz"), `{"method":"unsubscribe","subscription":{"type":"twapStates","user":"${USER}","dex":"xyz"}}`);
  assert.deepEqual(ALL_METAS_BODY, { type: "allPerpMetas" });
});

test("fewer subscriptions: one for every dex's prices in place of one a dex — and far under Hyperliquid's thousand", () => {
  /* Ten HIP-3 dexes on mainnet on 13.11.2026, one market followed live (the chosen one). */
  assert.deepEqual(subscriptionsOf(10, 1), { before: 12, after: 2 });
  assert.deepEqual(subscriptionsOf(10, 4), { before: 15, after: 5 });
  assert.deepEqual(subscriptionsOf(0, 1), { before: 2, after: 2 });
  /* The old path's own messages, counted: every one of them is a subscription. */
  const before = [SUBSCRIBE_MIDS, ...Array.from({ length: 10 }, (_, i) => subscribeDexMids(`dex${i}`)), subscribeCtx("BTC")];
  assert.equal(before.length, subscriptionsOf(10, 1).before);
  assert.ok(subscriptionsOf(10, 4).after + 1 /* the minute's days */ + 1 /* the account */ + 10 /* its TWAPs on every dex */ < SOCKET_LIMITS.subscriptions);
  assert.equal(SOCKET_LIMITS.users, 10, "the page follows one account of the ten Hyperliquid allows");
});

test("every dex's list of markets from one read: Hyperliquid's own first, each HIP-3 dex named by its markets' prefix", () => {
  const metas = parseAllMetas(RECORDED.allPerpMetas);
  assert.deepEqual(metas.map((m) => [m.dex, m.size]), [["", 8], ["xyz", 6], ["flx", 4], ["abcd", 1]]);
  assert.equal(parseAllMetas(null), null);
  assert.equal(parseAllMetas([]), null);
  assert.equal(parseAllMetas([{ universe: "x" }]), null, "an entry that is not a list of markets: not the answer");
  /* A dex with no market has no name; one whose markets disagree on the prefix has none either; a name twice is kept once. */
  const odd = parseAllMetas([{ universe: [{ name: "BTC" }] }, { universe: [] }, { universe: [{ name: "a:X" }, { name: "b:Y" }] }, { universe: [{ name: "km:US500" }] }, { universe: [{ name: "km:OTHER" }] }, { universe: [{ name: "NOPREFIX" }] }]);
  assert.deepEqual(odd.map((m) => m.dex), ["", "km"]);
});

test("a message of days and the lists make each dex's markets with their day, by the same rules as a read of that dex", () => {
  const metas = parseAllMetas(RECORDED.allPerpMetas);
  const message = parseStreamMessage(JSON.stringify(RECORDED.allDexsAssetCtxs[0]));
  assert.equal(message.t, "days");
  /* The socket lists the dexes by name, not in the venue's order: each is found by its name. */
  assert.deepEqual(message.dexes.map((d) => [d.dex, d.ctxs.length]), [["", 8], ["abcd", 1], ["flx", 4], ["xyz", 6]]);
  const { dexes, stale } = snapshotsOf(metas, message.dexes);
  assert.equal(stale, false);
  const by = Object.fromEntries(dexes.map((d) => [d.dex, d.snapshot]));
  /* MATIC is delisted: left out, and every market after it still has its own day (the days go by place in the list). */
  assert.deepEqual(by[""].assets.map((a) => a.coin), ["BTC", "ETH", "ATOM", "DYDX", "SOL", "AVAX", "BNB"]);
  const days = RECORDED.allDexsAssetCtxs[0].data.ctxs.find(([dex]) => dex === "")[1];
  assert.equal(by[""].ctx.DYDX.markPx, Number(days[4].markPx), "DYDX is the fifth of the list, after the delisted MATIC");
  assert.equal(by[""].ctx.BNB.markPx, Number(days[7].markPx));
  assert.equal(by[""].ctx.BTC.funding, Number(days[0].funding));
  assert.equal(by[""].collateralToken, 0);
  assert.deepEqual(by.xyz.assets.map((a) => a.coin), ["xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:HOOD", "xyz:INTC"]);
  assert.equal(by.xyz.assets[0].growth, true, "growth mode and the deployer's share ride with the list, as they do in a dex's own read");
  /* A dex whose markets are all delisted is read, with none: a list of none, its markets named delisted — never «not read». */
  assert.deepEqual(by.flx.assets, []);
  assert.ok(by.flx.delisted.length > 0);
  assert.deepEqual(by.abcd.assets, []);
  assert.deepEqual(by[""].delisted, ["MATIC"], "the main list names what it delisted too");
});

test("the lists alone name every live market — its lot, its leverage — and the store knows them before any day: the chosen market's price waits for nothing else", () => {
  const assets = assetsOf(parseAllMetas(RECORDED.allPerpMetas));
  assert.deepEqual(assets.map((a) => a.coin), ["BTC", "ETH", "ATOM", "DYDX", "SOL", "AVAX", "BNB", "xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD", "xyz:HOOD", "xyz:INTC"], "delisted markets are not named");
  const btc = RECORDED.allPerpMetas[0].universe[0];
  assert.deepEqual(assets[0], { coin: "BTC", szDecimals: btc.szDecimals, maxLeverage: btc.maxLeverage, onlyIsolated: false });
  assert.equal(assets.find((a) => a.coin === "xyz:XYZ100").growth, true);
  const store = useMarket.getState();
  const lists = store.lists;
  const ctx = store.ctx;
  store.knownIn(assets);
  assert.equal(useMarket.getState().known["xyz:NVDA"].coin, "xyz:NVDA");
  assert.equal(useMarket.getState().lists, lists, "known, and in no list of markets yet");
  assert.equal(useMarket.getState().ctx, ctx, "and with no day made up for it");
  const known = useMarket.getState().known;
  store.knownIn(assets);
  assert.equal(useMarket.getState().known, known, "told again, nothing is redrawn");
});

test("lists that do not match a message must be read again — and what they do name is still each market's own", () => {
  const metas = parseAllMetas(RECORDED.allPerpMetas);
  const days = parseStreamMessage(RECORDED.allDexsAssetCtxs[0]).dexes;
  const main = days.find((d) => d.dex === "");
  /* A market listed since the lists were read: one more day at the end. */
  const grown = snapshotsOf(metas, days.map((d) => (d.dex === "" ? { dex: "", ctxs: [...d.ctxs, d.ctxs[0]] } : d)));
  assert.equal(grown.stale, true);
  assert.deepEqual(grown.dexes.find((d) => d.dex === "").snapshot.assets.map((a) => a.coin), ["BTC", "ETH", "ATOM", "DYDX", "SOL", "AVAX", "BNB"]);
  /* A dex the lists do not have at all. */
  const unknown = snapshotsOf(metas, [...days, { dex: "newdex", ctxs: main.ctxs.slice(0, 2) }]);
  assert.equal(unknown.stale, true);
  assert.equal(unknown.dexes.some((d) => d.dex === "newdex"), false, "nothing is shown under a name the lists do not give");
  /* An empty dex has neither a name among the lists nor a day: nothing is missing. */
  assert.equal(snapshotsOf(metas, [...days, { dex: "empty", ctxs: [] }]).stale, false);
  /* Fewer days than markets: the markets without a day are left out, and the lists are read again. */
  const short = snapshotsOf(metas, days.map((d) => (d.dex === "xyz" ? { dex: "xyz", ctxs: d.ctxs.slice(0, 2) } : d)));
  assert.equal(short.stale, true);
  assert.deepEqual(short.dexes.find((d) => d.dex === "xyz").snapshot.assets.map((a) => a.coin), ["xyz:XYZ100", "xyz:TSLA"]);
});

test("a fast message: perps of every dex, spot pairs apart, outcome markets dropped; a field left out did not move", () => {
  const snapshot = readFast(RECORDED.fastAssetCtxs.snapshot);
  assert.ok(Object.keys(snapshot.perps).length > 500, "the perps of every dex");
  assert.ok(Object.keys(snapshot.spot).length > 500, "and the spot pairs");
  assert.equal(Object.keys(snapshot.perps).some((coin) => coin.startsWith("#") || coin.startsWith("@")), false);
  assert.equal(Object.keys(snapshot.spot).every((coin) => coin.startsWith("@") || coin.includes("/")), true);
  assert.equal(typeof snapshot.perps.BTC.mark, "number");
  assert.ok(snapshot.perps["xyz:NVDA"].mark > 0, "a HIP-3 market under its dex's name");
  /* A market whose book has no mid says so. */
  const noMid = Object.entries(snapshot.perps).find(([, move]) => move.mid === null);
  assert.ok(noMid, "the recorded message has markets with no mid");
  assert.ok(noMid[1].mark > 0);
  for (const payload of RECORDED.fastAssetCtxs.deltas) {
    const delta = readFast(payload);
    assert.ok(Object.keys(delta.perps).length > 0);
    assert.ok(Object.values(delta.perps).some((move) => move.mark === undefined || move.mid === undefined), "a delta leaves out what did not move");
  }
  assert.deepEqual(parseFast({ BTC: { markPx: "97500.5" }, "xyz:NVDA": { midPx: null }, "@142": { markPx: "1.5", midPx: "1.6" }, "#77": { markPx: "0.4" }, ETH: { markPx: "0" }, SOL: { markPx: "x", midPx: "150.25" }, "bad coin": { markPx: "1" }, DOGE: 5 }), {
    perps: { BTC: { mark: 97500.5 }, "xyz:NVDA": { mid: null }, SOL: { mid: 150.25 } },
    spot: { "@142": { mark: 1.5, mid: 1.6 } },
  });
  assert.equal(parseFast([]), null);
  assert.equal(readFast("not base64 !!"), null, "a message that cannot be read is no message — never a throw");
  assert.equal(readFast(pack([1, 2, 3])), null);
  assert.equal(readFast(RECORDED.fastAssetCtxs.snapshot.slice(0, 400)), null, "a message cut short");
});

test("a spot pair's middle from the fast stream is what allMids gave: its mid, or its mark while its book has none", () => {
  assert.deepEqual(spotMids({ "@1": { mid: 2 }, "@2": { mid: null, mark: 3 }, "@3": { mark: 4 }, "@4": { mid: null }, "PURR/USDC": { mark: 5, mid: 6 } }), { "@1": 2, "@2": 3, "PURR/USDC": 6 });
});

test("the store takes the fast stream: a market's middle as allMids gave it, its day's mark and mid moved, every other figure kept", () => {
  const store = useMarket.getState();
  const day = { markPx: 100, midPx: 100.5, prevDayPx: 90, dayNtlVlm: 5, openInterest: 7, funding: 0.0001, oraclePx: 99 };
  store.snapshot({ assets: [{ coin: "BTC", szDecimals: 5, maxLeverage: 40, onlyIsolated: false }], ctx: { BTC: day, ETH: { ...day, markPx: 10, midPx: null } }, at: 1 });
  store.midsIn({ BTC: 100.5, ETH: 10 });
  const before = useMarket.getState();
  store.fastIn({ BTC: { mark: 101 }, ETH: { mid: 10.2 }, SOL: { mark: 150, mid: null }, DOGE: { mid: 0.1 } }, 1_000);
  const after = useMarket.getState();
  assert.deepEqual(after.ctx.BTC, { ...day, markPx: 101 }, "the mark moved; the mid, the volume, the funding as they were");
  assert.deepEqual(after.ctx.ETH, { ...day, markPx: 10, midPx: 10.2 });
  assert.equal(after.ctx.SOL, undefined, "a market whose day was never read gets no day made of two figures");
  assert.deepEqual(after.mids, { BTC: 100.5, ETH: 10.2, SOL: 150, DOGE: 0.1 }, "a middle: the mid, or the mark while there is none — and BTC's mid did not move");
  /* The mid gone: the middle is the mark, as allMids says it. */
  store.fastIn({ BTC: { mid: null } }, 2_000);
  assert.equal(useMarket.getState().mids.BTC, 101);
  assert.equal(useMarket.getState().ctx.BTC.midPx, null);
  /* Nothing moved: nothing is redrawn. */
  const same = useMarket.getState();
  store.fastIn({ BTC: { mark: 101, mid: null }, ETH: { mid: 10.2 } }, 3_000);
  assert.equal(useMarket.getState().ctx, same.ctx);
  assert.equal(useMarket.getState().mids, same.mids);
  assert.notEqual(after.ctx, before.ctx);
  /* A list kept from before the stream's word never puts an older day back over it. */
  store.snapshot({ assets: [{ coin: "BTC", szDecimals: 5, maxLeverage: 40, onlyIsolated: false }], ctx: { BTC: { ...day, markPx: 55 } }, at: 1_500 });
  assert.equal(useMarket.getState().ctx.BTC.markPx, 101);
  /* The chosen market's direction follows its mark. */
  store.fastIn({ BTC: { mark: 102 } }, 4_000);
  assert.equal(useMarket.getState().dir, "up");
  store.fastIn({ BTC: { mark: 99 } }, 5_000);
  assert.equal(useMarket.getState().dir, "down");
});

test("`midPx: null` with no mark in the message — the middle is the stream's last mark, or none; never the mid of a book that has gone", () => {
  const store = useMarket.getState();
  const T = 1_000_000;
  /* A market whose day was never read: the stream's own marks are all there is. */
  store.fastIn({ "xyz:NEW": { mark: 20, mid: 20.5 } }, T);
  assert.equal(useMarket.getState().mids["xyz:NEW"], 20.5);
  store.fastIn({ "xyz:NEW": { mid: null } }, T + 1_000);
  assert.equal(useMarket.getState().mids["xyz:NEW"], 20, "the book emptied: its mark, as allMids gives it — not the old 20.5");
  /* The mark moves while the book is still empty: the middle follows it. */
  store.fastIn({ "xyz:NEW": { mark: 21 } }, T + 2_000);
  assert.equal(useMarket.getState().mids["xyz:NEW"], 21);
  /* A market the stream never gave a mark, with no day: no middle at all rather than an old one. */
  store.midsIn({ "xyz:GONE": 7 });
  store.fastIn({ "xyz:GONE": { mid: null } }, T + 3_000);
  assert.equal("xyz:GONE" in useMarket.getState().mids, false);
  /* A book that comes back: its mid again. */
  store.fastIn({ "xyz:NEW": { mid: 21.2 } }, T + 4_000);
  assert.equal(useMarket.getState().mids["xyz:NEW"], 21.2);
});

test("a market's day from the snapshot of every dex never puts an older mark over the stream's newer one", () => {
  const store = useMarket.getState();
  const T = 2_000_000;
  const day = { markPx: 300, midPx: 300.5, prevDayPx: 290, dayNtlVlm: 5, openInterest: 7, funding: 0.0001, oraclePx: 299 };
  store.snapshot({ assets: [{ coin: "BTC", szDecimals: 5, maxLeverage: 40, onlyIsolated: false }], ctx: { BTC: day }, at: T });
  /* The stream moves the mark and the mid a second later. */
  store.fastIn({ BTC: { mark: 305, mid: 305.5 } }, T + 1_000);
  /* The days come — or the last days are read again with the lists — with the mark as it was when they were made. */
  store.snapshot({ assets: [{ coin: "BTC", szDecimals: 5, maxLeverage: 40, onlyIsolated: false }], ctx: { BTC: { ...day, markPx: 301, midPx: 301.5, dayNtlVlm: 9, funding: 0.0002 } }, at: T + 2_000 });
  const btc = useMarket.getState().ctx.BTC;
  assert.equal(btc.markPx, 305, "the stream's mark stands");
  assert.equal(btc.midPx, 305.5);
  assert.equal(btc.dayNtlVlm, 9, "the day's own figures come from the day");
  assert.equal(btc.funding, 0.0002);
  /* The stream fell silent (the path gave up and the old one reads): after a while the days' marks are the newest again. */
  store.snapshot({ assets: [{ coin: "BTC", szDecimals: 5, maxLeverage: 40, onlyIsolated: false }], ctx: { BTC: { ...day, markPx: 310, midPx: 310.5 } }, at: T + 1_000 + FAST_HOLDS_MS + 1 });
  assert.equal(useMarket.getState().ctx.BTC.markPx, 310);
});

test("the socket's messages, each read once: the new streams, the old path's own, and the venue's refusals", () => {
  const account = parseStreamMessage(JSON.stringify(RECORDED.allDexsClearinghouseState));
  assert.equal(account.t, "accounts");
  assert.equal(account.user, USER);
  assert.deepEqual(account.states.map((s) => s.dex), ["", "flx", "xyz"]);
  assert.equal(typeof account.states[0].state.marginSummary.accountValue, "string", "each state as /info's clearinghouseState gives it");
  assert.ok(account.states[0].state.assetPositions.length > 0);
  assert.deepEqual(parseStreamMessage(RECORDED.twapStates), { t: "twaps", user: USER, dex: "", states: [] });
  assert.deepEqual(parseStreamMessage({ channel: "fastAssetCtxs", data: "abc" }), { t: "fast", payload: "abc" });
  assert.equal(parseStreamMessage({ channel: "fastAssetCtxs", data: { BTC: {} } }), null, "the fast stream is packed text, nothing else");
  assert.deepEqual(parseStreamMessage({ channel: "error", data: 'Error parsing JSON into valid websocket request: {"method":"subscribe","subscription":{"type":"fastAssetCtxs"}}' }).t, "error");
  /* The old path's messages read as they always did. */
  for (const message of [{ channel: "pong" }, { channel: "allMids", data: { mids: { BTC: "1", "@1": "2", "#3": "4" } } }, { channel: "subscriptionResponse", data: {} }]) {
    assert.deepEqual(parseStreamMessage(JSON.stringify(message)), parseSocketMessage(JSON.stringify(message)));
  }
  for (const not of ["", "{", "[]", JSON.stringify({ channel: "allDexsAssetCtxs", data: { ctxs: "x" } }), JSON.stringify({ channel: "allDexsAssetCtxs", data: { ctxs: [["BAD DEX", []]] } }), JSON.stringify({ channel: "allDexsClearinghouseState", data: { user: "0x1", clearinghouseStates: [] } }), JSON.stringify({ channel: "twapStates", data: { user: USER, dex: "BAD DEX", states: [] } })]) {
    assert.equal(parseStreamMessage(not), null, not);
  }
});
