/**
 * The Risk card's reads and words. The account comes through the page's own read (`readAccountNow`), the markets
 * through `readRiskMarkets`, both on Hyperliquid's recorded answers (the engine's fixtures of 31.10, the venue's notes as
 * `lib/market/classes.test.mjs` keeps them); every figure is the engine's (`engine/risk.ts`), the words each language's.
 * Nothing here is read live from api.hyperliquid.xyz.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { readAccountNow } from "./read.ts";
import { ENGLISH, FIRST_MOVE, fateOf, fundingWord, MOVES, moveWord, poolWord, readRiskMarkets, riskDexes, riskHead, riskOfAccount, scopeWord, shareWord, stressView, tokenNames } from "./risk.ts";
import { ALL, stressAt } from "../../engine/risk.ts";
import { LIVE_LOCALES } from "../../i18n/config.ts";
import { messagesOf } from "../../i18n/messages/index.ts";
import { translator } from "../../i18n/t.ts";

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

test("the card reads the markets only of the dexes that hold a position, and Hyperliquid's notes only where one is HIP-3", async () => {
  const { fetchImpl, asked } = venue();
  const account = await readAccountNow(USER, fetchImpl);
  assert.deepEqual(Object.keys(account.margin.accounts).length, 11, "every dex listed answered");
  assert.deepEqual(account.margin.unread, []);
  assert.deepEqual(riskDexes(account.margin.accounts), ["", "xyz"]);
  asked.length = 0;
  const markets = await readRiskMarkets(riskDexes(account.margin.accounts), fetchImpl);
  assert.deepEqual(asked.map((b) => `${b.type}:${b.dex ?? ""}`).sort(), ["metaAndAssetCtxs:", "metaAndAssetCtxs:xyz", "perpConciseAnnotations:"], "weight 60: two metas and the notes");
  assert.equal(markets.markets.get("xyz:TSLA").maxLeverage, 10);
  assert.equal(markets.collateral.get("xyz"), 0);
  assert.deepEqual(markets.unread, []);
  /* Hyperliquid's own perps alone: no notes are asked — its perps are crypto by RXN's one rule. */
  asked.length = 0;
  await readRiskMarkets([""], fetchImpl);
  assert.deepEqual(asked.map((b) => b.type), ["metaAndAssetCtxs"]);
  /* A dex whose markets do not answer is named; the others stand. */
  const flaky = venue({ metaAndAssetCtxs: (b) => (b.dex === "xyz" ? undefined : fixture("meta-main")) });
  assert.deepEqual((await readRiskMarkets(["", "xyz"], flaky.fetchImpl)).unread, ["xyz"]);
});

test("one account across Hyperliquid and trade[XYZ]: exposure by class as RXN files markets, the card's number and its words", async () => {
  const { fetchImpl } = venue();
  const account = await readAccountNow(USER, fetchImpl);
  const markets = await readRiskMarkets(riskDexes(account.margin.accounts), fetchImpl);
  const risk = riskOfAccount(account, markets);
  const of = (cls) => risk.classes.find((c) => c.cls === cls);
  assert.deepEqual(risk.classes.map((c) => c.cls).sort(), ["commodities", "crypto", "fx", "stocks"]);
  assert.equal(of("crypto").long, 10_925 + 400, "BTC and the HYPE held in spot at its pair's price");
  assert.equal(of("crypto").short, 7_742.8);
  assert.equal(of("stocks").long, 1_793.08);
  assert.equal(of("commodities").long, 802.52);
  assert.equal(of("fx").short, 1_160);
  assert.equal(risk.accountValue, 9_000 + 2_400 + 500 + 400, "every dex and spot");
  assert.equal(risk.positions.find((p) => p.coin === "xyz:EUR").pool, "dex:xyz", "a HIP-3 dex's cross positions draw on its own balance");
  /* Funding a day from each market's own rate, on its oracle: BTC long pays, the ETH short is paid. */
  const btc = risk.positions.find((p) => p.coin === "BTC");
  assert.ok(Math.abs(btc.fundingDailyUsd - 0.0000125 * 10_925 * 24) < 1e-9);
  assert.ok(risk.positions.find((p) => p.coin === "ETH").fundingDailyUsd < 0);
  assert.equal(fundingWord(btc.fundingDailyUsd), "−$3.28", "paid, as the portfolio signs it");
  const head = riskHead(risk);
  assert.equal(head.state, risk.state);
  assert.equal(head.label, "Until the first liquidation");
  assert.match(head.figure, /^\d+\.\d%$/);
  assert.match(head.line, /^if /);
  /* The stress test as the card opens it: every price a tenth down. */
  assert.equal(FIRST_MOVE, -0.1);
  assert.deepEqual(MOVES, [-0.2, -0.1, -0.05, 0.05, 0.1, 0.2]);
  const tenth = stressAt(risk, ALL, FIRST_MOVE);
  const view = stressView(tenth);
  assert.equal(view.title, "All prices −10%");
  assert.equal(view.line, "All prices −10%: at these prices, before any liquidation.");
  assert.ok(Math.abs(tenth.changeUsd - -(10_925 + 400 - 7_742.8 + 1_793.08 + 802.52 - 1_160) * 0.1) < 1e-9);
  assert.equal(view.tone, "down");
  for (const row of risk.positions) assert.notEqual(fateOf(tenth, row.coin, row.cls), "apart", "every price moves: none stands apart");
  const stocks = stressAt(risk, "stocks", -0.2);
  assert.equal(fateOf(stocks, "BTC", "crypto"), "apart");
  /* Venues and tokens by their names, never a code: a dex in capitals as the portfolio names it, a token by its name or none. */
  assert.equal(poolWord("dex:", ENGLISH.t), "Hyperliquid cross");
  assert.equal(poolWord("dex:xyz", ENGLISH.t), "XYZ cross");
  assert.equal(poolWord("token:0", ENGLISH.t), "USDC, every venue");
  const tokens = tokenNames(account.margin.spot);
  assert.equal(poolWord("token:150", ENGLISH.t, tokens), "HYPE, every venue");
  assert.equal(poolWord("token:360", ENGLISH.t, tokens), "Unified balance", "a token the read does not name: never its bare number on screen");
  assert.equal(risk.state === "partial", false, "every venue answered");
});

test("the card's words: a move signed, a distance not; a portfolio-margin account by its ratio; nothing held — said so", async () => {
  assert.equal(moveWord(-0.074), "−7.4%");
  assert.equal(moveWord(0.1, 0), "+10%");
  assert.equal(shareWord(-0.074), "7.4%");
  assert.equal(shareWord(null), "—");
  assert.equal(scopeWord(ALL, ENGLISH.t), "All prices");
  assert.equal(scopeWord("commodities", ENGLISH.t), "Commodities");
  assert.equal(scopeWord("other", ENGLISH.t), "Other");
  assert.equal(fundingWord(-1.5), "+$1.50", "received");
  assert.equal(fundingWord(null), "—");
  const pm = venue({ userAbstraction: "portfolioMargin" });
  const account = await readAccountNow(USER, pm.fetchImpl);
  const risk = riskOfAccount(account, await readRiskMarkets(riskDexes(account.margin.accounts), pm.fetchImpl));
  assert.equal(risk.state, "ratio");
  const head = riskHead(risk);
  /* No price to count a distance from: «—», the ratio in the line — never a 95% that reads like an alarm. */
  assert.equal(head.figure, "—");
  assert.equal(head.label, "Until the first liquidation");
  assert.equal(head.line, "Portfolio margin has no liquidation price: past a 95% margin ratio, Hyperliquid liquidates the account part by part.");
  assert.equal(head.chip, "By margin ratio");
  assert.ok(risk.positions.every((p) => p.distance === null), "no liquidation price is said in portfolio margin");
  assert.equal(stressView(stressAt(risk, ALL, -0.2)).liquidated, "Unknown");
  const empty = venue({ clearinghouseState: EMPTY });
  const none = await readAccountNow(USER, empty.fetchImpl);
  const flat = riskHead(riskOfAccount(none, await readRiskMarkets(riskDexes(none.margin.accounts), empty.fetchImpl)));
  assert.equal(flat.state, "none");
  assert.equal(flat.line, "No open positions on any venue.");
});

test("every language says the card's words: the line under the number short enough for three lines on a phone", async () => {
  const { fetchImpl } = venue();
  const account = await readAccountNow(USER, fetchImpl);
  const risk = riskOfAccount(account, await readRiskMarkets(riskDexes(account.margin.accounts), fetchImpl));
  for (const locale of LIVE_LOCALES) {
    const t = translator(locale, messagesOf(locale), "risk");
    const head = riskHead(risk, { t, locale });
    assert.doesNotMatch(head.line, /risk\.|\{/, `${locale}: ${head.line}`);
    for (const key of ["roomPosition", "roomClass", "roomAll", "roomNone", "noPositions", "ratioLine", "unread"]) {
      const line = t(key, { what: "Commodities", move: "−12.4%", ratio: "95%" });
      /* 390 px at 14 px: about 45 letters a line — three lines are about 135 (CJK letters are twice as wide). */
      const wide = /[぀-ヿ一-鿿가-힯]/.test(line) ? 2 : 1;
      assert.ok(line.length * wide <= 135, `${locale} ${key}: ${line.length * wide} «${line}»`);
    }
    for (const state of ["none", "clear", "watch", "near", "ratio", "partial"]) assert.ok(t(`state.${state}`).length <= 24, `${locale}: the chip «${t(`state.${state}`)}» fits`);
    /* «How it is counted»: each point three lines at most on a phone (the eyes measure it; this keeps a long one out). */
    for (const key of ["how1", "how2", "how3", "how4", "how5", "how6"]) {
      const line = t(key);
      const wide = /[぀-ヿ一-鿿가-힯]/.test(line) ? 2 : 1;
      assert.ok(line.length * wide <= 125, `${locale} ${key}: ${line.length * wide} «${line}»`);
    }
  }
});
