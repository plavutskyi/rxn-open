import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { orderWire } from "./actions.ts";
import { HIP3_ASSET_BASE, allDexMarkets, assetRef, dexBody, dexOfCoin, feeScales, growthMarkets, marketsBody, parseCollateralToken, parseDexFills, parseDexMarkets, parsePerpDexs, perpAssetId, readAllPerps, spotAssetId } from "./dexes.ts";
import { packb } from "./msgpack.ts";
import { agentActionProblem } from "./signing.ts";

/* Hyperliquid's answers in their own shape, on the 31.10 snapshot (`fixtures/`). No test here reaches the network. */
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const PERP_DEXS = fixture("perp-dexs.json");
const EMPTY = fixture("meta-empty.json");
const METAS = { "": fixture("meta-main.json"), xyz: fixture("meta-xyz.json"), para: fixture("meta-para.json"), io: fixture("meta-io.json"), mkts: fixture("meta-mkts.json"), ...EMPTY };

/** Hyperliquid's /info as the fixtures answer it, with every read it was asked. */
function fakeInfo({ dexes = PERP_DEXS, metas = METAS, fail = new Set() } = {}) {
  const asked = [];
  const info = async (body) => {
    asked.push(body);
    if (body.type === "perpDexs") return dexes;
    if (body.type === "metaAndAssetCtxs") {
      const dex = body.dex ?? "";
      if (fail.has(dex)) throw Object.assign(new Error("hyperliquid info 500"), { status: 500 });
      if (!(dex in metas)) throw new Error(`no fixture for «${dex}»`);
      return metas[dex];
    }
    throw new Error(`unexpected read ${body.type}`);
  };
  return { info, asked };
}

test("asset ids: Hyperliquid's own by index; HIP-3 = 100000 + dex · 10000 + index; spot = 10000 + index", () => {
  assert.equal(perpAssetId(0, 0), 0);
  assert.equal(perpAssetId(0, 5), 5);
  assert.equal(perpAssetId(1, 0), 110_000);
  assert.equal(perpAssetId(1, 1), 110_001);
  assert.equal(perpAssetId(8, 3), 180_003);
  assert.equal(perpAssetId(10, 11), 200_011);
  assert.equal(perpAssetId(10, 9_999), 209_999);
  assert.throws(() => perpAssetId(1, 10_000), /10000/);
  assert.throws(() => perpAssetId(-1, 0));
  assert.throws(() => perpAssetId(1, 1.5));
  assert.equal(spotAssetId(0), 10_000);
  assert.equal(spotAssetId(107), 10_107);
  assert.throws(() => spotAssetId(90_000));
  assert.deepEqual(assetRef(5), { kind: "perp", dexIndex: 0, indexInMeta: 5 });
  assert.deepEqual(assetRef(10_107), { kind: "spot", index: 107 });
  assert.deepEqual(assetRef(110_001), { kind: "perp", dexIndex: 1, indexInMeta: 1 });
  assert.deepEqual(assetRef(200_011), { kind: "perp", dexIndex: 10, indexInMeta: 11 });
  /* 100000 … 109999 would be a HIP-3 dex of index 0 — that is Hyperliquid's own, numbered from 0: no such id. */
  assert.equal(assetRef(HIP3_ASSET_BASE + 5), null);
  assert.equal(assetRef(-1), null);
  for (const [dex, index] of [[1, 0], [3, 17], [10, 11], [42, 9_999]]) assert.deepEqual(assetRef(perpAssetId(dex, index)), { kind: "perp", dexIndex: dex, indexInMeta: index });
});

test("a coin names its dex; a read of Hyperliquid's own dex carries no dex", () => {
  assert.equal(dexOfCoin("xyz:TSLA"), "xyz");
  assert.equal(dexOfCoin("BTC"), "");
  assert.equal(dexOfCoin("kPEPE"), "");
  assert.deepEqual(dexBody({ type: "clearinghouseState", user: "0x1" }, ""), { type: "clearinghouseState", user: "0x1" });
  assert.deepEqual(dexBody({ type: "clearinghouseState", user: "0x1" }, "xyz"), { type: "clearinghouseState", user: "0x1", dex: "xyz" });
  assert.deepEqual(marketsBody({ index: 0, name: "" }), { type: "metaAndAssetCtxs" });
  assert.deepEqual(marketsBody({ index: 1, name: "xyz" }), { type: "metaAndAssetCtxs", dex: "xyz" });
});

test("perpDexs: Hyperliquid's own first, then every HIP-3 dex at its place in the list", () => {
  const dexes = parsePerpDexs(PERP_DEXS);
  assert.deepEqual(
    dexes.map((dex) => [dex.index, dex.name]),
    [[0, ""], [1, "xyz"], [2, "flx"], [3, "vntl"], [4, "hyna"], [5, "km"], [6, "abcd"], [7, "cash"], [8, "para"], [9, "mkts"], [10, "io"]],
  );
  assert.equal(dexes[1].fullName, "XYZ");
  assert.equal(dexes[1].deployer, `0x${"8".repeat(40)}`);
  assert.deepEqual(dexes[1].oiCaps, { "xyz:AAA": 50_000_000 });
  /* An entry that is not a dex is skipped, and the ones after it keep their own index: the index is the place in the list. */
  const odd = parsePerpDexs([null, PERP_DEXS[1], { fullName: "no name" }, "junk", { name: "Bad:Name" }, PERP_DEXS[2]]);
  assert.deepEqual(odd.map((dex) => [dex.index, dex.name]), [[0, ""], [1, "xyz"], [5, "flx"]]);
  /* A name listed twice could take either index: neither is numbered. */
  const twice = parsePerpDexs([null, PERP_DEXS[1], PERP_DEXS[2], PERP_DEXS[1]]);
  assert.deepEqual(twice.map((dex) => [dex.index, dex.name]), [[0, ""], [2, "flx"]]);
  assert.equal(parsePerpDexs({}), null);
  assert.equal(parsePerpDexs([]), null);
});

test("all dexes read from the API: four live, six listed with no live market yet — every one kept", async () => {
  const { info, asked } = fakeInfo();
  const reads = await readAllPerps(info);
  assert.equal(asked[0].type, "perpDexs");
  assert.equal(asked.filter((body) => body.type === "perpDexs").length, 1);
  /* Hyperliquid's own without `dex`, each HIP-3 dex by its name. */
  const metaReads = asked.filter((body) => body.type === "metaAndAssetCtxs");
  assert.equal(metaReads.length, 11);
  assert.ok(metaReads.some((body) => !("dex" in body)));
  assert.deepEqual(metaReads.filter((body) => "dex" in body).map((body) => body.dex).sort(), ["abcd", "cash", "flx", "hyna", "io", "km", "mkts", "para", "vntl", "xyz"]);

  assert.deepEqual(
    reads.map((read) => [read.dex.name, read.ok, read.ok ? read.markets.length : null]),
    [["", true, 5], ["xyz", true, 6], ["flx", true, 0], ["vntl", true, 0], ["hyna", true, 0], ["km", true, 0], ["abcd", true, 0], ["cash", true, 0], ["para", true, 7], ["mkts", true, 1], ["io", true, 12]],
  );
  const live = reads.filter((read) => read.dex.index > 0 && read.ok && read.markets.length > 0).map((read) => read.dex.name);
  assert.deepEqual(live, ["xyz", "para", "mkts", "io"]);
  assert.equal(reads[1].collateralToken, 0);
});

test("each market carries its HIP-3 id, its dex and its symbol; a delisted one is left out but keeps its index", async () => {
  const markets = allDexMarkets(await readAllPerps(fakeInfo().info));
  const by = new Map(markets.map((market) => [market.coin, market]));
  assert.equal(by.get("BTC").asset, 0);
  assert.equal(by.get("SOL").asset, 3, "MATIC (delisted, index 2) is gone, SOL keeps index 3");
  assert.equal(by.has("MATIC"), false);
  const tsla = by.get("xyz:TSLA");
  assert.deepEqual([tsla.asset, tsla.dex, tsla.dexIndex, tsla.indexInMeta, tsla.symbol], [110_001, "xyz", 1, 1, "TSLA"]);
  assert.equal(tsla.isolatedOnly, true);
  assert.equal(tsla.szDecimals, 3);
  assert.equal(tsla.maxLeverage, 10);
  assert.deepEqual(tsla.tiers, [{ lowerBound: 0, maxLeverage: 10 }, { lowerBound: 5_000_000, maxLeverage: 5 }]);
  assert.equal(by.get("xyz:EUR").asset, 110_006, "xyz:OLDCO (delisted, index 5) is gone, xyz:EUR keeps index 6");
  assert.equal(by.has("xyz:OLDCO"), false);
  assert.equal(by.get("xyz:GOLD").isolatedOnly, true, "noCross is isolated only");
  assert.equal(by.get("xyz:SP500").isolatedOnly, false);
  assert.equal(by.get("para:US10Y").asset, 180_001);
  assert.equal(by.get("mkts:BVIV").asset, 190_001);
  assert.equal(by.get("io:OAI").asset, 200_011);
  assert.ok(Math.abs(by.get("xyz:XYZ100").change24h - ((25_012.3 - 24_810) / 24_810) * 100) < 1e-9);
  assert.ok(Math.abs(by.get("xyz:XYZ100").openInterestUsd - 6_402.11 * 25_012.3) < 1e-6);
  /* No two markets share an id. */
  assert.equal(new Set(markets.map((market) => market.asset)).size, markets.length);
});

test("a dex listed tomorrow is read and numbered with no change of code", async () => {
  const dexes = [...PERP_DEXS, { name: "newx", fullName: "New Exchange", deployer: `0x${"9".repeat(40)}`, oracleUpdater: null, feeRecipient: null, assetToStreamingOiCap: [] }];
  const newx = [{ universe: [{ szDecimals: 2, name: "newx:ABC", maxLeverage: 5 }, { szDecimals: 1, name: "newx:XYZ", maxLeverage: 3 }] }, [{ markPx: "2.5", prevDayPx: "2.0", dayNtlVlm: "100.0", openInterest: "10.0", funding: "0.0" }, { markPx: "7.0" }]];
  /* And a dex that was empty comes alive. */
  const flx = [{ universe: [{ szDecimals: 2, name: "flx:AAA", maxLeverage: 10 }] }, [{ markPx: "1.0" }]];
  const reads = await readAllPerps(fakeInfo({ dexes, metas: { ...METAS, newx, flx } }).info);
  const added = reads.at(-1);
  assert.equal(added.dex.index, 11);
  assert.deepEqual(added.markets.map((market) => [market.coin, market.asset]), [["newx:ABC", 210_000], ["newx:XYZ", 210_001]]);
  assert.deepEqual(reads[2].markets.map((market) => [market.coin, market.asset]), [["flx:AAA", 120_000]]);
});

test("one dex failing to answer leaves the others standing; the list of dexes itself must answer", async () => {
  const reads = await readAllPerps(fakeInfo({ fail: new Set(["para"]) }).info);
  const para = reads.find((read) => read.dex.name === "para");
  assert.equal(para.ok, false);
  assert.match(para.error, /500/);
  assert.equal(reads.filter((read) => read.ok).length, 10);
  assert.ok(allDexMarkets(reads).some((market) => market.coin === "io:OAI"));
  await assert.rejects(readAllPerps(fakeInfo({ dexes: { error: "x" } }).info), /not a list/);
  const notMeta = await readAllPerps(fakeInfo({ metas: { ...METAS, xyz: { nope: true } } }).info);
  assert.deepEqual(notMeta.find((read) => read.dex.name === "xyz"), { dex: parsePerpDexs(PERP_DEXS)[1], ok: false, error: "not a meta" });
});

test("never a wrong id: a market of another dex, or past the dex's 10000 ids, is left out rather than numbered", () => {
  const xyz = parsePerpDexs(PERP_DEXS)[1];
  const mixed = structuredClone(METAS.xyz);
  mixed[0].universe[2].name = "para:NVDA";
  mixed[0].universe[3].name = "GOLD";
  const read = parseDexMarkets(mixed, xyz);
  assert.deepEqual(read.map((market) => market.coin), ["xyz:XYZ100", "xyz:TSLA", "xyz:SP500", "xyz:EUR"]);
  assert.deepEqual(read.map((market) => market.asset), [110_000, 110_001, 110_004, 110_006]);
  /* Hyperliquid's own dex never takes a prefixed coin. */
  assert.deepEqual(parseDexMarkets(METAS.xyz, parsePerpDexs(PERP_DEXS)[0]), []);
  /* A dex of more than 10000 markets: the ones past 9999 would carry the next dex's ids. */
  const huge = [{ universe: Array.from({ length: 10_002 }, (_, i) => ({ szDecimals: 0, name: `xyz:C${i}`, maxLeverage: 3 })) }, Array.from({ length: 10_002 }, () => ({ markPx: "1" }))];
  const numbered = parseDexMarkets(huge, xyz);
  assert.equal(numbered.length, 10_000);
  assert.equal(numbered.at(-1).asset, 119_999);
  assert.equal(parseDexMarkets({}, xyz), null);
});

test("a dex's collateral token comes from its meta", () => {
  assert.equal(parseCollateralToken(METAS.xyz), 0);
  assert.equal(parseCollateralToken([{ universe: [], collateralToken: 360 }, []]), 360);
  assert.equal(parseCollateralToken([{ universe: [] }, []]), null);
  assert.equal(parseCollateralToken(null), null);
});

test("a HIP-3 id goes through the byte-for-byte order builders and the key's guard unchanged", async () => {
  const markets = allDexMarkets(await readAllPerps(fakeInfo().info));
  const tsla = markets.find((market) => market.coin === "xyz:TSLA");
  const order = orderWire({ asset: tsla.asset, isBuy: true, price: "448.27", size: "0.02", reduceOnly: false, kind: { limit: { tif: "Alo" } } });
  assert.equal(order.a, 110_001);
  const action = { type: "order", orders: [order], grouping: "na" };
  assert.equal(agentActionProblem(action), null);
  /* msgpack writes 110001 as a uint 32: 0xce 0001adb1. */
  const packed = Buffer.from(packb(action)).toString("hex");
  assert.ok(packed.includes("a161ce0001adb1"), packed);
});

test("no dex is written into the code: the list is Hyperliquid's", () => {
  for (const file of ["dexes.ts", "spot.ts"]) {
    const code = readFileSync(new URL(`./${file}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    for (const name of ["xyz", "flx", "vntl", "hyna", "km", "abcd", "cash", "para", "mkts", "io"]) {
      assert.doesNotMatch(code, new RegExp(`["'\`]${name}[:"'\`]`), `${file} names «${name}»`);
    }
  }
});

test("growth mode is the meta's word per market: «enabled» on a HIP-3 market, never on Hyperliquid's own perps", async () => {
  const markets = allDexMarkets(await readAllPerps(fakeInfo().info));
  const by = new Map(markets.map((market) => [market.coin, market]));
  /* As Hyperliquid lists them on 01.11: trade[XYZ]'s stocks, indexes and EUR in growth mode, its GOLD not. */
  for (const coin of ["xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:SP500", "xyz:EUR", "para:CRDO", "io:OAI", "io:ANTH"]) assert.equal(by.get(coin).growth, true, coin);
  for (const coin of ["xyz:GOLD", "para:US10Y", "para:BTCD", "mkts:BVIV", "BTC", "ETH", "SOL"]) assert.equal(by.get(coin).growth, false, coin);
  /* The deployer's share of the fee, as its meta says («1.0» — as much again); none on Hyperliquid's own perps. */
  assert.deepEqual([by.get("xyz:TSLA").feeScale, by.get("xyz:GOLD").feeScale, by.get("BTC").feeScale], [1, 1, null]);
  /* Only «enabled» is growth mode: anything else, or a meta that says nothing, is not. */
  const said = growthMarkets([{ universe: [{ name: "a:X", growthMode: "enabled" }, { name: "a:Y", growthMode: "disabled" }, { name: "a:Z", growthMode: true }, { name: "a:W" }] }, []]);
  assert.deepEqual([...said], ["a:X"]);
  assert.deepEqual([...growthMarkets(null)], []);
  assert.deepEqual([...feeScales([{ universe: [{ name: "a:X", deployerFeeScale: "0.5" }, { name: "a:Y", deployerFeeScale: "-1" }, { name: "a:Z" }] }, []])], [["a:X", 0.5]]);
  /* Hyperliquid's own perps are never in growth mode, whatever their meta said. */
  const main = parseDexMarkets([{ universe: [{ szDecimals: 5, name: "BTC", maxLeverage: 40, growthMode: "enabled" }] }, [{ markPx: "62000" }]], { index: 0, name: "", fullName: "Hyperliquid", deployer: null, oracleUpdater: null, feeRecipient: null, oiCaps: {} });
  assert.equal(main[0].growth, false);
});

test("fills of every dex: Hyperliquid's own and HIP-3, both fees split; spot and a fee in another token left out", () => {
  const fill = (over) => ({ coin: "BTC", px: "62000", sz: "0.001", side: "B", time: 1_793_000_000_000, startPosition: "0", dir: "Open Long", closedPnl: "0", hash: "0xab", oid: 1, crossed: true, fee: "0.0285", builderFee: "0.0124", tid: 7, feeToken: "USDC", ...over });
  const fills = parseDexFills([
    fill({}),
    fill({ coin: "xyz:JPY", px: "157.51", sz: "0.07", fee: "0.000497", builderFee: "0.000055", tid: 8 }),
    fill({ coin: "xyz:JPY", side: "A", dir: "Close Long", fee: "0.0002", builderFee: undefined, tid: 9 }),
    fill({ coin: "@107", tid: 10 }),
    fill({ coin: "PURR/USDC", tid: 11 }),
    fill({ coin: "abc:XYZ", feeToken: "USDH", tid: 12 }),
    fill({ coin: "xyz:JPY", px: "nope", tid: 13 }),
  ]);
  assert.deepEqual(fills.map((f) => [f.coin, f.tradeId]), [["BTC", 7], ["xyz:JPY", 8], ["xyz:JPY", 9]]);
  assert.ok(Math.abs(fills[0].fee - 0.0161) < 1e-12 && fills[0].builderFee === 0.0124);
  assert.ok(Math.abs(fills[1].fee - 0.000442) < 1e-12 && fills[1].builderFee === 0.000055);
  assert.deepEqual([fills[2].side, fills[2].direction, fills[2].builderFee], ["sell", "Close Long", 0]);
  assert.equal(parseDexFills({}), null);
});
