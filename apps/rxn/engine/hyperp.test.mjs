import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { HYPERPS_SEEN, HYPERP_PREMIUM_SHARE, HYPERP_WORDS, hyperpMarkets, hyperpSign, hyperpSignOf, isHyperp, usualPremium } from "./hyperp.ts";

/* Hyperliquid's own answers of 13.11.2026 (`fixtures/hl-rules-2026-11-13/`). No test reaches the network. */
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/hl-rules-2026-11-13/${name}`, import.meta.url), "utf8"));
const MAIN = fixture("meta-main.json");
const TESTNET = fixture("meta-testnet.json");
const ctxOf = (body, coin) => body[1][body[0].universe.findIndex((u) => u.name === coin)];

test("recorded, mainnet: XTEN's premium is 1 % of the usual formula's — the one hyperp among the perps read", () => {
  /* XTEN as Hyperliquid said it: oracle 0.208622, impact prices 0.202644 and 0.205859, premium −0.0001324405. */
  const xten = ctxOf(MAIN, "XTEN");
  assert.deepEqual([xten.oraclePx, xten.impactPxs, xten.premium], ["0.208622", ["0.202644", "0.205859"], "-0.0001324405"]);
  const usual = usualPremium({ oracle: 0.208622, impactBid: 0.202644, impactAsk: 0.205859 });
  assert.ok(Math.abs(usual - -0.0132440) < 1e-6, String(usual));
  assert.ok(Math.abs(Number(xten.premium) / usual - HYPERP_PREMIUM_SHARE) < 1e-4, "said over counted is 0.01");
  assert.equal(hyperpSignOf(xten), "hyperp");
  /* The vanilla perps beside it: said over counted is 1. A market whose oracle sits between its impact prices is silent. */
  for (const coin of ["BTC", "ETH", "SOL"]) assert.equal(hyperpSignOf(ctxOf(MAIN, coin)), "perp", coin);
  assert.equal(hyperpSignOf(ctxOf(MAIN, "ATOM")), "silent");
  const read = hyperpMarkets(MAIN);
  assert.deepEqual(read.filter((m) => m.hyperp).map((m) => [m.coin, m.rule, m.maxLeverage, m.sign]), [["XTEN", "strictIsolated", 3, "hyperp"]]);
  /* HPOS: strictly isolated and long delisted — never a hyperp for its margin mode. */
  assert.deepEqual(read.find((m) => m.coin === "HPOS"), { coin: "HPOS", hyperp: false, sign: "silent", rule: "strictIsolated", maxLeverage: 3, delisted: true });
});

test("recorded, testnet: a strictly isolated market is not a hyperp for that alone — ZRO's premium is a vanilla perp's", () => {
  const read = Object.fromEntries(hyperpMarkets(TESTNET).map((m) => [m.coin, m]));
  /* ZRO: strictly isolated, 10x, premium equal to the usual formula's: a vanilla perp. */
  assert.deepEqual([read.ZRO.rule, read.ZRO.sign, read.ZRO.hyperp], ["strictIsolated", "perp", false]);
  /* BANANA: strictly isolated, its premium silent, never seen as a hyperp: not one. */
  assert.deepEqual([read.BANANA.rule, read.BANANA.sign, read.BANANA.hyperp], ["strictIsolated", "silent", false]);
  /* XTEN there: silent at that moment — a hyperp still, by what was seen of it, while it stays strictly isolated. */
  assert.deepEqual([read.XTEN.rule, read.XTEN.sign, read.XTEN.hyperp], ["strictIsolated", "silent", true]);
  assert.deepEqual(Object.keys(HYPERPS_SEEN), ["XTEN"]);
});

test("the sign: 0.01 of the usual premium — a hyperp; equal to it — a perp; zero, missing or neither — silent", () => {
  const at = (premium, over = {}) => hyperpSign({ oracle: 100, impactBid: 101, impactAsk: 101.2, premium, ...over });
  assert.equal(usualPremium({ oracle: 100, impactBid: 101, impactAsk: 101.2 }), 0.01);
  assert.equal(usualPremium({ oracle: 100, impactBid: 98.7, impactAsk: 99 }), -0.01);
  assert.equal(usualPremium({ oracle: 100, impactBid: 99.9, impactAsk: 100.1 }), 0);
  assert.equal(at(0.0001), "hyperp");
  assert.equal(at(0.000101), "hyperp");
  assert.equal(at(0.01), "perp");
  assert.equal(at(0.0101), "perp");
  for (const premium of [0, 0.001, 0.02, -0.0001, null]) assert.equal(at(premium), "silent", String(premium));
  assert.equal(hyperpSign({ oracle: 100, impactBid: 99.9, impactAsk: 100.1, premium: 0 }), "silent", "the oracle between the impact prices");
  for (const over of [{ oracle: null }, { oracle: 0 }, { impactBid: null }, { impactAsk: null }]) assert.equal(at(0.0001, over), "silent", JSON.stringify(over));
  for (const junk of [null, undefined, {}, { oraclePx: "1", impactPxs: null, premium: "0.1" }, "ctx"]) assert.equal(hyperpSignOf(junk), "silent");
});

test("a hyperp now: its premium says so — or it was seen as one and is strictly isolated still; «perp» ends it", () => {
  const xten = { coin: "XTEN", rule: "strictIsolated" };
  assert.equal(isHyperp({ ...xten, sign: "hyperp" }), true);
  assert.equal(isHyperp({ ...xten, sign: "silent" }), true);
  /* Listed on a spot exchange, it becomes a vanilla perp: the premium says so, and the mark goes at once. */
  assert.equal(isHyperp({ ...xten, sign: "perp" }), false);
  /* Seen once, but cross margin opened on it since: silent no longer speaks for it. */
  assert.equal(isHyperp({ coin: "XTEN", rule: "normal", sign: "silent" }), false);
  assert.equal(isHyperp({ ...xten, sign: "hyperp", delisted: true }), false);
  /* A market never seen: only its own premium names it. */
  assert.equal(isHyperp({ coin: "NEWP", rule: "strictIsolated", sign: "silent" }), false);
  assert.equal(isHyperp({ coin: "NEWP", rule: "strictIsolated", sign: "hyperp" }), true);
  /* A HIP-3 market is never one here: its premium follows another formula. */
  assert.equal(isHyperp({ coin: "xyz:XTEN", rule: "strictIsolated", sign: "hyperp" }), false);
  assert.equal(hyperpMarkets([{ universe: [{ name: "xyz:TSLA", maxLeverage: 10 }] }, [{}]]).length, 0);
  assert.equal(hyperpMarkets({ universe: [] }), null);
  assert.equal(hyperpMarkets(null), null);
  assert.ok(HYPERP_WORDS.length < 200 && !HYPERP_WORDS.includes("\n"));
});
