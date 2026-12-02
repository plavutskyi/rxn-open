import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { parseDexMarkets, parsePerpDexs } from "./dexes.ts";
import { MARGIN_WORDS, crossAllowed, crossRefusal, dexMargin, dexMarginWords, marginOutAllowed, marginOutRefusal, marginRuleOf, marketMargins } from "./margin-rule.ts";

/* Hyperliquid's own answers of 13.11.2026 (`fixtures/hl-rules-2026-11-13/`). No test reaches the network. */
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/hl-rules-2026-11-13/${name}`, import.meta.url), "utf8"));
const MAIN = fixture("meta-main.json");
const HIP3 = fixture("meta-hip3.json");

test("a market's rule is its own entry in meta: strictly isolated, isolated only, or both", () => {
  assert.equal(marginRuleOf({ name: "BTC", maxLeverage: 40 }), "normal");
  assert.equal(marginRuleOf({ marginMode: "noCross", onlyIsolated: true }), "noCross");
  assert.equal(marginRuleOf({ marginMode: "strictIsolated", onlyIsolated: true }), "strictIsolated");
  /* The older flag alone means either of the two (the documentation's own HPOS): read as the stricter. */
  assert.equal(marginRuleOf({ name: "HPOS", onlyIsolated: true }), "strictIsolated");
  /* A mode this engine does not know, without the older flag: nothing is refused on a guess. */
  assert.equal(marginRuleOf({ marginMode: "somethingNew" }), "normal");
  assert.equal(marginRuleOf({ marginMode: "normal", onlyIsolated: false }), "normal");
  for (const junk of [null, undefined, "BTC", 7, []]) assert.equal(marginRuleOf(junk), "normal");
  assert.deepEqual([crossAllowed("normal"), crossAllowed("noCross"), crossAllowed("strictIsolated")], [true, false, false]);
  assert.deepEqual([marginOutAllowed("normal"), marginOutAllowed("noCross"), marginOutAllowed("strictIsolated")], [true, true, false]);
  assert.deepEqual(Object.keys(MARGIN_WORDS).sort(), ["noCross", "normal", "strictIsolated"]);
});

test("recorded, Hyperliquid's own dex: XTEN is strictly isolated at 3x among markets that take cross", () => {
  const markets = marketMargins(MAIN);
  assert.deepEqual(markets.map((m) => [m.coin, m.rule, m.maxLeverage, m.delisted]), [
    ["BTC", "normal", 40, false],
    ["ETH", "normal", 25, false],
    ["SOL", "normal", 20, false],
    ["ATOM", "normal", 5, false],
    ["HPOS", "strictIsolated", 3, true],
    ["XTEN", "strictIsolated", 3, false],
  ]);
  /* The same rule as the engine's market list reads it (`isolatedOnly`): the two never disagree. */
  const [own] = parsePerpDexs([null]);
  const parsed = parseDexMarkets(MAIN, own);
  for (const m of parsed) assert.equal(m.isolatedOnly, !crossAllowed(markets.find((x) => x.coin === m.coin).rule), m.coin);
  assert.deepEqual(parsed.find((m) => m.coin === "XTEN").maxLeverage, 3);
  assert.equal(marketMargins({ no: "universe" }), null);
  assert.equal(marketMargins(null), null);
});

test("an order that opens on cross margin where the market takes isolated only is refused, with its sentence; a reduce never is", () => {
  const xten = marketMargins(MAIN).find((m) => m.coin === "XTEN");
  const refused = crossRefusal({ rule: xten.rule, margin: "cross", opening: true });
  assert.deepEqual(refused, { code: "CROSS_NOT_ALLOWED", words: "Cross margin is not available on this market: Hyperliquid takes isolated margin only here." });
  assert.equal(crossRefusal({ rule: xten.rule, margin: "isolated", opening: true }), null);
  assert.equal(crossRefusal({ rule: xten.rule, margin: "cross", opening: false }), null, "closing a position is never refused here");
  assert.equal(crossRefusal({ rule: "noCross", margin: "cross", opening: true }).code, "CROSS_NOT_ALLOWED");
  assert.equal(crossRefusal({ rule: "normal", margin: "cross", opening: true }), null);
  /* Margin out of an open position: only a strictly isolated market keeps it in. */
  assert.equal(marginOutRefusal("strictIsolated").code, "MARGIN_STAYS");
  assert.equal(marginOutRefusal("noCross"), null);
  assert.equal(marginOutRefusal("normal"), null);
  for (const words of [refused.words, marginOutRefusal("strictIsolated").words, ...Object.values(MARGIN_WORDS)]) assert.ok(!words.includes("\n") && words.length < 200, words);
});

test("recorded, every HIP-3 dex with a live market: cross margin only on the assets its deployer enabled — a verdict for each dex", () => {
  const verdicts = Object.fromEntries(Object.entries(HIP3).map(([dex, meta]) => [dex, dexMargin(marketMargins(meta))]));
  assert.deepEqual(Object.fromEntries(Object.entries(verdicts).map(([dex, v]) => [dex, [v.verdict, v.live, v.cross, v.noCross, v.strict]])), {
    xyz: ["mixed", 122, 22, 100, 0],
    para: ["mixed", 33, 3, 29, 1],
    io: ["mixed", 15, 6, 9, 0],
    mkts: ["isolated", 1, 0, 0, 1],
  });
  /* The markets cross is open on are named, in the meta's own order: on trade[XYZ] its index, its largest stocks, gold and oil. */
  assert.deepEqual(verdicts.xyz.crossCoins.slice(0, 4), ["xyz:XYZ100", "xyz:TSLA", "xyz:NVDA", "xyz:GOLD"]);
  assert.deepEqual(verdicts.para.crossCoins, ["para:TOTAL2", "para:OTHERS", "para:BTCD"]);
  assert.deepEqual(verdicts.io.crossCoins, ["io:OAI", "io:ANTH", "io:SNDK", "io:NBIS", "io:DRAM", "io:NVDA"]);
  assert.equal(dexMarginWords("xyz", verdicts.xyz), "xyz: cross margin on 22 of 122 markets, isolated only on the rest.");
  assert.equal(dexMarginWords("mkts", verdicts.mkts), "mkts: isolated margin only on its one market.");
  /* Per market on a dex: the same asset can take cross on one dex and not on another. */
  const rule = (dex, coin) => marketMargins(HIP3[dex]).find((m) => m.coin === coin).rule;
  assert.equal(rule("io", "io:ANTH"), "normal");
  assert.equal(rule("para", "para:ANTH"), "strictIsolated");
  assert.equal(crossRefusal({ rule: rule("xyz", "xyz:TSLA"), margin: "cross", opening: true }), null);
  assert.equal(crossRefusal({ rule: rule("para", "para:ANTH"), margin: "cross", opening: true }).code, "CROSS_NOT_ALLOWED");
  /* A delisted market is not counted; a dex of delisted markets alone has no verdict to give. */
  const delisted = marketMargins(HIP3.xyz).filter((m) => m.delisted);
  assert.ok(delisted.length > 0);
  assert.deepEqual([dexMargin(delisted).verdict, dexMargin([]).verdict], ["none", "none"]);
  assert.equal(dexMarginWords("flx", dexMargin([])), "flx: no live market.");
  /* Hyperliquid's own dex, the recorded cut: cross on all but XTEN. */
  const own = dexMargin(marketMargins(MAIN));
  assert.deepEqual([own.verdict, own.live, own.cross, own.strict], ["mixed", 5, 4, 1]);
  assert.equal(dexMargin(marketMargins(MAIN).filter((m) => m.rule === "normal")).verdict, "cross");
  assert.equal(dexMarginWords("", dexMargin(marketMargins(MAIN).filter((m) => m.rule === "normal"))), "Hyperliquid's own perps: cross margin on all 4 markets.");
});
