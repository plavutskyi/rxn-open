/**
 * The three holes of the Risk screen, one test each, and the small one beside them — one rule: what was not
 * read says «not read», never «clear». A file of its own: `read.ts` keeps the list of venues once read, and here that
 * list is longer than the page reads. The stand is `risk.test.mjs`'s, Hyperliquid's recorded answers; nothing is read
 * live.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DEXES_READ, readAccountNow } from "./read.ts";
import { ENGLISH, fundingSum, fundingWord, markRisk, readRiskMarkets, riskDexes, riskHead, riskOfAccount } from "./risk.ts";
import { parseAccount } from "../../engine/info.ts";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../../engine/fixtures/${name}.json`, import.meta.url), "utf8"));
const USER = "0x1234567890abcdef1234567890abcdef12345678";
const position = (coin, szi, value, liquidation, margin, type, lev) => ({ position: { coin, szi: String(szi), entryPx: "1", positionValue: String(value), unrealizedPnl: "0", liquidationPx: liquidation === null ? null : String(liquidation), marginUsed: String(margin), leverage: { type, value: lev }, cumFunding: { sinceOpen: "0" } } });
const MAIN = { marginSummary: { accountValue: "9000" }, withdrawable: "6000", crossMarginSummary: { accountValue: "9000" }, crossMaintenanceMarginUsed: String(10_925 / 80), assetPositions: [position("BTC", 0.1, 10_925, 30_000, 1_092.5, "cross", 10)] };
const EMPTY = { marginSummary: { accountValue: "0" }, withdrawable: "0", crossMarginSummary: { accountValue: "0" }, crossMaintenanceMarginUsed: "0", assetPositions: [] };
/** Testnet's way: more HIP-3 dexes listed than the page reads an account on. */
const MANY = [null, ...Array.from({ length: DEXES_READ + 6 }, (_, i) => ({ name: `d${i}`, fullName: `Dex ${i}`, deployer: "0x0000000000000000000000000000000000000001" }))];

function venue(over = {}) {
  const asked = [];
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    const answers = {
      perpDexs: MANY,
      userAbstraction: "default",
      clearinghouseState: body.dex ? EMPTY : MAIN,
      spotClearinghouseState: { balances: [{ coin: "USDC", token: 0, total: "500", hold: "0" }] },
      spotMetaAndAssetCtxs: [{ tokens: [{ name: "USDC", index: 0 }], universe: [] }, []],
      metaAndAssetCtxs: body.dex ? null : fixture("meta-main"),
      perpConciseAnnotations: [],
      ...over,
    };
    const answer = typeof answers[body.type] === "function" ? answers[body.type](body) : answers[body.type];
    return new Response(JSON.stringify(answer ?? null), { status: answer === undefined ? 500 : 200 });
  };
  return { fetchImpl, asked };
}

test("hole 1 (`read.ts`): a list of more dexes than the page reads is not «every venue read» — Hyperliquid's own alone, the card «Incomplete»", async () => {
  const { fetchImpl, asked } = venue();
  const account = await readAccountNow(USER, fetchImpl);
  assert.deepEqual(asked.filter((b) => b.type === "clearinghouseState").map((b) => b.dex ?? ""), [""], "only Hyperliquid's own is read");
  assert.equal(account.margin.listed, false, "a HIP-3 position on a dex not read is not known");
  const risk = riskOfAccount(account, await readRiskMarkets(riskDexes(account.margin.accounts), fetchImpl));
  assert.equal(risk.state, "partial");
  assert.equal(riskHead(risk).chip, "Incomplete");
});

test("hole 2 (`engine/risk.ts`, `riskHead`): no first liquidation found with a pool unknown is «not counted yet», never «Clear» or «No price move of up to 100%»", async () => {
  /* Hyperliquid's own cross state without its maintenance, and no liquidation price said: the pool's headroom is not known. */
  const blind = venue({ clearinghouseState: { ...MAIN, crossMaintenanceMarginUsed: null, assetPositions: [position("BTC", 0.1, 10_925, null, 1_092.5, "cross", 10)] } });
  const account = await readAccountNow(USER, blind.fetchImpl);
  const risk = riskOfAccount(account, await readRiskMarkets(riskDexes(account.margin.accounts), blind.fetchImpl));
  assert.equal(risk.room, null);
  assert.deepEqual(risk.unknown, ["BTC"]);
  const head = riskHead(risk);
  assert.equal(head.state, "partial");
  assert.equal(head.chip, "Incomplete");
  assert.equal(head.figure, "—");
  assert.equal(head.line, "Some positions’ terms did not load: their liquidation is not counted yet.");
  assert.notEqual(head.line, ENGLISH.t("roomNone"));
  /* The same account read whole: counted — the room is the position's own. */
  const seen = venue({ clearinghouseState: { ...MAIN, assetPositions: [position("BTC", 0.1, 10_925, null, 1_092.5, "cross", 10)] } });
  const whole = await readAccountNow(USER, seen.fetchImpl);
  const counted = riskOfAccount(whole, await readRiskMarkets(riskDexes(whole.margin.accounts), seen.fetchImpl));
  assert.deepEqual(counted.unknown, [], "its pool read, the move is counted: no liquidation within 100%");
  assert.equal(riskHead(counted).line === head.line, false);
});

test("hole 3 (`RiskMark`): a dex the terminal follows and never got an answer of makes the mark «Incomplete», never «Clear»", () => {
  const btc = parseAccount({ ...MAIN, assetPositions: [position("BTC", 0.1, 10_925, 30_000, 1_092.5, "cross", 10)] });
  const markets = [{ coin: "BTC", mark: 109_250, oracle: 109_250, maxLeverage: 40, tiers: null, fundingHourly: 0.0000125 }];
  const whole = markRisk({ mode: "standard", accounts: { "": btc, xyz: parseAccount(EMPTY) }, dexes: ["xyz"], markets, notes: {} });
  assert.equal(whole.state, "clear", "every dex it follows answered");
  const silent = markRisk({ mode: "standard", accounts: { "": btc }, dexes: ["xyz"], markets, notes: {} });
  assert.equal(silent.state, "partial", "trade[XYZ] never answered since the wallet connected");
  assert.equal(riskHead(silent).chip, "Incomplete");
  /* A unified account's dex: its headroom is the engine's one figure for the token (`crossHeadroom`), not the mark's own sum. */
  const unified = markRisk({ mode: "unified", accounts: { "": { ...btc, unified: { token: 0 } } }, dexes: [], markets, notes: {} });
  assert.equal(unified.state, "clear");
});

test("the small one (`Risk.tsx`): funding a day with a rate not read is «—», never «$0.00»", () => {
  assert.equal(fundingWord(fundingSum({ fundingDailyUsd: 0, fundingUnknown: 2 })), "—");
  assert.equal(fundingWord(fundingSum({ fundingDailyUsd: 4.2, fundingUnknown: 1 })), "—", "a part is not the whole");
  assert.equal(fundingWord(fundingSum({ fundingDailyUsd: 4.2, fundingUnknown: 0 })), "−$4.20", "paid, said as the account sees it");
});
