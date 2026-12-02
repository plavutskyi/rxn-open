/**
 * What the Risk card does not read is never taken for none. Its own file: `read.ts` keeps the list of venues
 * once read, so the list that does not answer is asked first, in a process of its own. The stand is `risk.test.mjs`'s.
 *
 * The Risk card's reads and words. The account comes through the page's own read (`readAccountNow`), the markets
 * through `readRiskMarkets`, both on Hyperliquid's recorded answers (the engine's fixtures of 31.10, the venue's notes as
 * `lib/market/classes.test.mjs` keeps them); every figure is the engine's (`engine/risk.ts`), the words each language's.
 * Nothing here is read live from api.hyperliquid.xyz.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { readAccountNow } from "./read.ts";
import { classWord, ENGLISH, readRiskMarkets, riskDexes, riskHead, riskOfAccount, unreadMarkets, UNREAD_CLASS } from "./risk.ts";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../../engine/fixtures/${name}.json`, import.meta.url), "utf8"));
const USER = "0x1234567890abcdef1234567890abcdef12345678";

/** `perpConciseAnnotations` as Hyperliquid answered it on 31.10 (a part, as `lib/market/classes.test.mjs` keeps it). */
const NOTES = [
  ["xyz:TSLA", { category: "stocks", displayName: "TSLA" }],
  ["xyz:GOLD", { category: "commodities", displayName: "GOLD" }],
  ["xyz:EUR", { category: "fx", displayName: "EURUSD" }],
];
const SPOT_META = [{ tokens: [{ name: "USDC", index: 0 }, { name: "HYPE", index: 150 }], universe: [{ tokens: [150, 0], name: "@107", index: 107 }] }, [{ markPx: "40.0" }]];

const position = (coin, szi, value, liquidation, margin, type, lev) => ({ position: { coin, szi: String(szi), entryPx: "1", positionValue: String(value), unrealizedPnl: "0", liquidationPx: liquidation === null ? null : String(liquidation), marginUsed: String(margin), leverage: { type, value: lev }, cumFunding: { sinceOpen: "0" } } });
/** Hyperliquid's own: 0.1 BTC long and 2 ETH short, cross, $9 000 of cross value behind them. */
const MAIN = { marginSummary: { accountValue: "9000" }, withdrawable: "6000", crossMarginSummary: { accountValue: "9000" }, crossMaintenanceMarginUsed: String(10_925 / 80 + 7_742.8 / 50), assetPositions: [position("BTC", 0.1, 10_925, 30_000, 1_092.5, "cross", 10), position("ETH", -2, 7_742.8, 7_500, 774.28, "cross", 10)] };
/** trade[XYZ]: TSLA and GOLD isolated (both isolated only there), EUR short cross. */
const XYZ = { marginSummary: { accountValue: "2400" }, withdrawable: "300", crossMarginSummary: { accountValue: "600" }, crossMaintenanceMarginUsed: "11.6", assetPositions: [position("xyz:TSLA", 4, 1_793.08, 300, 900, "isolated", 2), position("xyz:GOLD", 0.2, 802.52, 3_300, 900, "isolated", 1), position("xyz:EUR", -1_000, 1_160, 1.6, 23.2, "cross", 50)] };
const EMPTY = { marginSummary: { accountValue: "0" }, withdrawable: "0", crossMarginSummary: { accountValue: "0" }, crossMaintenanceMarginUsed: "0", assetPositions: [] };

/** Hyperliquid as recorded: the answer each read gets, and what was asked. */
function venue(over = {}) {
  const asked = [];
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    const answers = {
      perpDexs: fixture("perp-dexs"),
      userAbstraction: "default",
      clearinghouseState: body.dex === "xyz" ? XYZ : body.dex ? EMPTY : MAIN,
      spotClearinghouseState: { balances: [{ coin: "USDC", token: 0, total: "500", hold: "0" }, { coin: "HYPE", token: 150, total: "10", hold: "0" }] },
      spotMetaAndAssetCtxs: SPOT_META,
      metaAndAssetCtxs: body.dex === "xyz" ? fixture("meta-xyz") : body.dex ? null : fixture("meta-main"),
      perpConciseAnnotations: NOTES,
      ...over,
    };
    const answer = typeof answers[body.type] === "function" ? answers[body.type](body) : answers[body.type];
    return new Response(JSON.stringify(answer ?? null), { status: answer === undefined ? 500 : 200 });
  };
  return { fetchImpl, asked };
}

test("what was not read is never taken for none: no list of venues, a venue silent, the HIP-3 notes or the markets not in", async () => {
  /* The list of HIP-3 venues does not answer: only Hyperliquid's own is read, and the card does not say «Clear». */
  const unlisted = venue({ perpDexs: undefined });
  const only = await readAccountNow(USER, unlisted.fetchImpl);
  assert.equal(only.margin.listed, false);
  assert.deepEqual(Object.keys(only.margin.accounts), [""]);
  const head = riskHead(riskOfAccount(only, await readRiskMarkets(riskDexes(only.margin.accounts), unlisted.fetchImpl)));
  assert.equal(head.state, "partial", "BTC and ETH alone are far from liquidation, but trade[XYZ] was not read");
  assert.equal(head.chip, "Incomplete");
  /* Nothing at all on Hyperliquid's own, the venues unlisted: not «No positions». */
  const bare = venue({ perpDexs: undefined, clearinghouseState: EMPTY });
  const none = await readAccountNow(USER, bare.fetchImpl);
  const flat = riskHead(riskOfAccount(none, await readRiskMarkets(riskDexes(none.margin.accounts), bare.fetchImpl)));
  assert.equal(flat.state, "partial");
  assert.equal(flat.figure, "—");
  assert.equal(flat.line, "Not every venue answered: positions there are not counted.");
  /* A venue that does not answer is the same: its positions not known. */
  const silent = venue({ clearinghouseState: (b) => (b.dex === "xyz" ? undefined : b.dex ? EMPTY : MAIN) });
  const part = await readAccountNow(USER, silent.fetchImpl);
  assert.deepEqual(part.margin.unread, ["xyz"]);
  assert.equal(riskOfAccount(part, await readRiskMarkets(riskDexes(part.margin.accounts), silent.fetchImpl)).state === "clear", false);

  /* The notes on HIP-3 markets do not answer: TSLA, GOLD and EUR are «not classified», never «Other». */
  const quiet = venue({ perpConciseAnnotations: undefined });
  const account = await readAccountNow(USER, quiet.fetchImpl);
  const markets = await readRiskMarkets(riskDexes(account.margin.accounts), quiet.fetchImpl);
  assert.equal(markets.notesRead, false);
  const risk = riskOfAccount(account, markets);
  assert.deepEqual(risk.classes.map((c) => c.cls).sort(), ["crypto", UNREAD_CLASS]);
  assert.equal(classWord(UNREAD_CLASS, ENGLISH.t), "Not classified");
  assert.ok(!risk.classes.some((c) => c.cls === "other"));

  /* The read of the markets fails whole: every venue's terms not known — a card, not a skeleton for ever. */
  const none2 = unreadMarkets(["", "xyz"]);
  assert.deepEqual(none2.unread, ["", "xyz"]);
  assert.equal(none2.notesRead, false);
  const blind = riskOfAccount(account, none2);
  assert.ok(blind.positions.every((p) => p.fundingDailyUsd === null), "no funding without the markets");
  assert.ok(blind.positions.filter((p) => p.marginMode === "isolated").every((p) => p.distance !== null), "distances are Hyperliquid's own liquidation prices: still said");
});
