import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { parseSpotMarkets, parseSpotTokens, readSpot } from "./spot.ts";

/* `spotMetaAndAssetCtxs` in Hyperliquid's own shape (`fixtures/spot.json`); the contexts are not in the pairs' order. */
const SPOT = JSON.parse(readFileSync(new URL("./fixtures/spot.json", import.meta.url), "utf8"));

test("spot pairs: the coin a book is asked by, the tokens' names, the id an order names", () => {
  const read = parseSpotMarkets(SPOT);
  assert.deepEqual(
    read.markets.map((market) => [market.coin, market.pair, market.asset, market.szDecimals, market.canonical]),
    [
      ["PURR/USDC", "PURR/USDC", 10_000, 0, true],
      ["@107", "HYPE/USDC", 10_107, 2, false],
      ["@142", "UBTC/USDC", 10_142, 5, false],
      ["@250", "QUIET/USDC", 10_250, 1, false],
    ],
  );
  /* @300 names a token the list does not have: no pair is made up for it. */
  assert.equal(read.markets.some((market) => market.coin === "@300"), false);
  assert.deepEqual(read.tokens.map((token) => [token.index, token.name]), [[0, "USDC"], [1, "PURR"], [150, "HYPE"], [197, "UBTC"], [251, "QUIET"]]);
});

test("each pair's last day comes from its own context, found by its coin, not by its place", () => {
  const by = new Map(parseSpotMarkets(SPOT).markets.map((market) => [market.coin, market]));
  const hype = by.get("@107");
  assert.equal(hype.mark, 47.3);
  assert.equal(hype.mid, 47.305);
  assert.equal(hype.volume24h, 402_300_000);
  assert.equal(hype.circulatingSupply, 333_900_000);
  assert.ok(Math.abs(hype.change24h - ((47.3 - 47.02) / 47.02) * 100) < 1e-9);
  assert.equal(by.get("PURR/USDC").mark, 0.1598);
  /* No middle of the book: the mark stands for it. */
  assert.equal(by.get("@142").mid, 109_190);
  assert.equal(by.get("@250").volume24h, 0);
});

test("a context naming no coin is taken by place; one naming another coin never is", () => {
  const [meta] = SPOT;
  const byPlace = parseSpotMarkets([meta, [{ markPx: "0.2", prevDayPx: "0.1", dayNtlVlm: "1.0" }]]);
  assert.equal(byPlace.markets[0].coin, "PURR/USDC");
  assert.equal(byPlace.markets[0].mark, 0.2);
  const wrong = parseSpotMarkets([meta, [{ coin: "@107", markPx: "47.3" }]]);
  assert.equal(wrong.markets.find((market) => market.coin === "PURR/USDC").mark, null);
  assert.equal(wrong.markets.find((market) => market.coin === "@107").mark, 47.3);
});

test("tokens: by their own index, with the EVM contract when there is one", () => {
  const tokens = parseSpotTokens(SPOT[0]);
  assert.equal(tokens.get(150).evmContract, `0x${"2".repeat(40)}`);
  assert.equal(tokens.get(0).evmContract, null);
  assert.equal(tokens.get(197).weiDecimals, 10);
  assert.equal(tokens.get(150).fullName, "Hyperliquid");
  assert.equal(parseSpotTokens(null).size, 0);
});

test("not the spot answer: null from the parser, a refusal from the read", async () => {
  assert.equal(parseSpotMarkets(null), null);
  assert.equal(parseSpotMarkets([{}, []]), null);
  assert.equal(parseSpotMarkets([{ universe: [] }]), null);
  const asked = [];
  const read = await readSpot(async (body) => (asked.push(body), SPOT));
  assert.deepEqual(asked, [{ type: "spotMetaAndAssetCtxs" }]);
  assert.equal(read.markets.length, 4);
  await assert.rejects(readSpot(async () => ({ error: "x" })), /spot meta/);
});

test("a pair listed twice, or with an index that would reach the HIP-3 ids, is not numbered", () => {
  const [meta, ctxs] = structuredClone(SPOT);
  meta.universe.push({ name: "@107", tokens: [150, 0], index: 107, isCanonical: false }, { name: "@95000", tokens: [150, 0], index: 95_000, isCanonical: false });
  const read = parseSpotMarkets([meta, ctxs]);
  assert.equal(read.markets.filter((market) => market.index === 107).length, 1);
  assert.equal(read.markets.some((market) => market.index === 95_000), false);
});
