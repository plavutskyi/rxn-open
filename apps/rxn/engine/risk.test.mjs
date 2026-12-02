/**
 * The risk of a whole account — exposure by class, distance to liquidation and funding (`positionRisk`, the
 * agents' own figures), and the stress test of a class or of every price, the cross margin of each pool counted whole.
 * Every expected figure is worked out by hand from Hyperliquid's rules (trading/liquidations, trading/margin-tiers).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { ALL, UNFILED, STRESS_STEPS, RISK_ALARM, RISK_DOLLARS, RISK_WATCH, accountRisk, breakOf, riskRowOf, maintenanceAt, parseAvailable, poolOf, riskInputOf, stressAt, stressOf } = await import("./risk.ts");
const { positionRisk } = await import("./verdicts.ts");
const { fundingFor } = await import("./best-venue.ts");
const { PORTFOLIO_LIQUIDATION_RATIO } = await import("./account-mode.ts");
const { parseAccount } = await import("./info.ts");
const { parseCollateralToken, parseDexMarkets, parsePerpDexs } = await import("./dexes.ts");
const { DAY_STABLES } = await import("./day-limit.ts");

const near = (actual, expected, digits = 6, what = "") => assert.ok(Math.abs(actual - expected) < 10 ** -digits, `${what} ${actual} ≠ ${expected}`);
const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const ALARM = 0.05;

/** A position as the risk takes it: Hyperliquid's terms of the market, a class, the margin. */
const perp = (over) => ({ coin: "BTC", size: 1, mark: 100_000, oracle: 100_000, liquidation: null, marginMode: "cross", pool: "dex:", maxLeverage: 40, tiers: null, funding: 0, cls: "crypto", margin: null, ...over });
const account = (over) => ({ mode: "standard", accountValue: 20_000, positions: [], spot: [], pools: [], ...over });

/** Where Hyperliquid liquidates a cross long of `coins` at `mark` on a pool with `headroom` (trading/liquidations), `l` — half the initial margin at `maxLeverage`. */
const crossLong = (mark, coins, headroom, maxLeverage) => mark - headroom / (coins * (1 - 1 / (2 * maxLeverage)));

test("maintenance: half the initial margin at each tier's maximum leverage — Hyperliquid's rate less its deduction, continuous at every bound", () => {
  near(maintenanceAt(100_000, 40, null), 1_250, 9, "1/80 of the value without a table");
  near(maintenanceAt(100_000, 40, [{ lowerBound: 0, maxLeverage: 40 }]), 1_250, 9);
  assert.equal(maintenanceAt(0, 40, null), 0);
  assert.equal(maintenanceAt(-5, 40, null), 0);
  /* BTC's table on 31.10: 40× to $150M, 20× above. Past the bound: 150M/80 + the rest at 1/40 — the rate 1/40 less the deduction 150M·(1/40 − 1/80). */
  const tiers = [{ lowerBound: 150_000_000, maxLeverage: 20 }, { lowerBound: 0, maxLeverage: 40 }];
  const at = 200_000_000;
  near(maintenanceAt(at, 40, tiers), at / 40 - 150_000_000 * (1 / 40 - 1 / 80), 6, "Hyperliquid's deduction");
  near(maintenanceAt(150_000_000 + 1e-3, 40, tiers) - maintenanceAt(150_000_000 - 1e-3, 40, tiers), 1e-3 / 80 + 1e-3 / 40, 9, "continuous at the bound: no jump, only each side's rate");
});

test("an isolated position stands on its own margin: liquidated once the moved price passes Hyperliquid's own liquidation price", () => {
  const long = perp({ marginMode: "isolated", liquidation: 92_000, pool: "dex:" });
  const input = account({ positions: [long] });
  assert.deepEqual(stressOf(input, ALL, -0.05).liquidated, []);
  assert.deepEqual(stressOf(input, ALL, -0.1).liquidated, ["BTC"]);
  assert.deepEqual(stressOf(input, "crypto", -0.1).liquidated, ["BTC"]);
  assert.deepEqual(stressOf(input, "stocks", -0.1).liquidated, [], "another class's move leaves it");
  near(stressOf(input, ALL, -0.1).changeUsd, -10_000, 9, "a tenth of its value");
  near(stressOf(input, ALL, -0.1).share, -0.5, 9, "of the account's $20 000");
  near(stressOf(input, ALL, -0.1).valueAfter, 10_000, 9);
  /* Its first liquidation is its own distance: 8 % down; up — never. */
  near(breakOf(input, ALL, -1).move, -0.08, 5);
  assert.equal(breakOf(input, ALL, 1).move, null);
  /* A short is liquidated going up. */
  const short = account({ positions: [perp({ size: -1, marginMode: "isolated", liquidation: 106_000 })] });
  assert.deepEqual(stressOf(short, ALL, 0.05).liquidated, []);
  assert.deepEqual(stressOf(short, ALL, 0.1).liquidated, ["BTC"]);
  near(stressOf(short, ALL, -0.1).changeUsd, 10_000, 9, "a fall pays a short");
  near(breakOf(short, ALL, 1).move, 0.06, 5);
});

test("a cross position alone on its pool: the pool's headroom gives Hyperliquid's own liquidation price, and the room is said as the position's", () => {
  /* $10 000 of headroom behind 1 BTC at 40×: Hyperliquid's liquidation 100 000 − 10 000 / (1 − 1/80). */
  const liquidation = crossLong(100_000, 1, 10_000, 40);
  const input = account({ positions: [perp({ liquidation })], pools: [{ pool: "dex:", headroom: 10_000 }] });
  const fall = breakOf(input, ALL, -1);
  near(fall.move, -(100_000 - liquidation) / 100_000, 5, "the stress test finds Hyperliquid's own price");
  assert.deepEqual(fall.coins, ["BTC"]);
  const risk = accountRisk(input, ALARM);
  assert.equal(risk.room.by, "position", "one position alone in its scope is said as its own distance");
  assert.equal(risk.room.scope, "BTC");
  near(risk.room.move, -(100_000 - liquidation) / 100_000, 9);
  assert.equal(risk.state, "watch", "a first liquidation 10.1 % away — within the stress test's 20 %");
  /* The pool after a tenth down: 10 000 − 10 000 + what a smaller value needs less (1 250 → 1 125). */
  const pool = stressOf(input, ALL, -0.1).pools[0];
  near(pool.after, 125, 9);
  assert.equal(pool.holds, true);
  assert.equal(stressOf(input, ALL, -0.2).pools[0].holds, false);
});

test("cross margin counted whole: two longs of one pool falling together are liquidated sooner than either alone, and a position of another pool stands apart", () => {
  const headroom = 10_000;
  /* Each alone: the other standing still, the pool's whole headroom behind it. */
  const btc = perp({ coin: "BTC", size: 0.5, liquidation: crossLong(100_000, 0.5, headroom, 40) });
  const eth = perp({ coin: "ETH", size: 12.5, mark: 4_000, oracle: 4_000, maxLeverage: 25, liquidation: crossLong(4_000, 12.5, headroom, 25) });
  const tsla = perp({ coin: "xyz:TSLA", size: 20, mark: 450, oracle: 450, marginMode: "isolated", pool: "dex:xyz", maxLeverage: 10, liquidation: 300, cls: "stocks", margin: 1_000 });
  const input = account({ accountValue: 30_000, positions: [btc, eth, tsla], pools: [{ pool: "dex:", headroom }] });
  const risk = accountRisk(input, ALARM);
  const alone = Math.min(...risk.positions.filter((p) => p.cls === "crypto").map((p) => p.distance));
  assert.ok(alone > 0.19, `each alone ${alone}`);
  /* Together: 10 000 = $100 000 · m · (1 − 1/80 · ½ − 1/50 · ½) — what both lose less the maintenance they no longer need. */
  const together = -headroom / (50_000 * (1 - 1 / 80) + 50_000 * (1 - 1 / 50));
  const crypto = breakOf(input, "crypto", -1);
  near(crypto.move, together, 5, "the pool's first liquidation");
  assert.deepEqual([...crypto.coins].sort(), ["BTC", "ETH"], "the pool's cross positions go together");
  assert.equal(risk.room.by, "together");
  assert.ok(["crypto", ALL].includes(risk.room.scope));
  near(risk.room.move, together, 5);
  assert.equal(risk.state, "watch");
  /* A fifth down: each alone would hold (20.25 % away), together the crypto pool does not; the stocks' isolated position, a third above its price, does. A tenth down holds. */
  const fifth = stressAt(risk, ALL, -0.2);
  assert.deepEqual([...fifth.liquidated].sort(), ["BTC", "ETH"]);
  near(fifth.changeUsd, -20_000 - 1_800, 9);
  assert.deepEqual(stressAt(risk, ALL, -0.1).liquidated, []);
  assert.deepEqual(stressAt(risk, "stocks", -0.2).liquidated, []);
  assert.deepEqual(stressAt(risk, "stocks", -0.2).pools.map((p) => p.after), [headroom], "a stocks move leaves the crypto pool as it is");
  /* Every scope held, every step both ways — the screen's buttons. */
  assert.equal(risk.stress.length, 3 * STRESS_STEPS.length * 2);
  assert.deepEqual([...new Set(risk.stress.map((s) => s.scope))], [ALL, "crypto", "stocks"]);
});

test("a hedge on one pool: a fall of every price together is softened by the short, a fall of one class alone is not", () => {
  const headroom = 5_000;
  const long = perp({ coin: "BTC", size: 1, maxLeverage: 40 });
  const short = perp({ coin: "xyz:SP500", size: -10, mark: 6_000, oracle: 6_000, maxLeverage: 50, cls: "indices" });
  const input = account({ positions: [long, short], pools: [{ pool: "dex:", headroom }] });
  const all = breakOf(input, ALL, -1);
  const crypto = breakOf(input, "crypto", -1);
  /* All down: the long loses 100 000·m, the short gains 60 000·m, the maintenance needed falls with both values. */
  near(all.move, -headroom / (100_000 * (1 - 1 / 80) - 60_000 * (1 + 1 / 100)), 5);
  near(crypto.move, -headroom / (100_000 * (1 - 1 / 80)), 5);
  assert.ok(Math.abs(crypto.move) < Math.abs(all.move));
  /* The indices rising alone hurt the short and take the BTC long with them — one pool. */
  const indices = breakOf(input, "indices", 1);
  near(indices.move, headroom / (60_000 * (1 + 1 / 100)), 5);
  assert.deepEqual([...indices.coins].sort(), ["BTC", "xyz:SP500"]);
});

test("exposure by class: long and short at the mark, spot tokens among the long, dollars and nothing filed apart", () => {
  const input = account({
    accountValue: 50_000,
    positions: [
      perp({ coin: "BTC", size: 0.2, funding: 0.0000125, liquidation: 60_000 }),
      perp({ coin: "ETH", size: -2, mark: 4_000, oracle: 4_000, funding: 0.00001, maxLeverage: 25, liquidation: 6_000 }),
      perp({ coin: "xyz:TSLA", size: 10, mark: 450, oracle: 450, marginMode: "isolated", pool: "dex:xyz", maxLeverage: 10, liquidation: 400, cls: "stocks", funding: null }),
      perp({ coin: "xyz:GOLD", size: 1, mark: 4_000, oracle: 4_000, marginMode: "isolated", pool: "dex:xyz", maxLeverage: 20, cls: "commodities", funding: -0.00002 }),
      perp({ coin: "xyz:EUR", size: -1_000, mark: 1.16, oracle: 1.16, pool: "dex:xyz", maxLeverage: 50, cls: "fx", funding: 0 }),
      perp({ coin: "abc:NEW", size: 5, mark: 10, oracle: 10, pool: "dex:abc", maxLeverage: 3, cls: null, funding: 0 }),
    ],
    spot: [{ coin: "HYPE", usd: 2_500, cls: "crypto" }],
    pools: [{ pool: "dex:", headroom: 30_000 }, { pool: "dex:xyz", headroom: 1_000 }, { pool: "dex:abc", headroom: 20 }],
  });
  const risk = accountRisk(input, ALARM);
  const of = (cls) => risk.classes.find((c) => c.cls === cls);
  near(of("crypto").long, 20_000 + 2_500, 9, "BTC and the HYPE in spot");
  near(of("crypto").short, 8_000, 9);
  near(of("crypto").net, 14_500, 9);
  near(of("crypto").gross, 30_500, 9);
  assert.equal(of("crypto").positions, 2, "spot tokens are exposure, not positions");
  near(of("stocks").long, 4_500, 9);
  near(of("commodities").long, 4_000, 9);
  near(of("fx").short, 1_160, 9);
  near(of(UNFILED).long, 50, 9, "a market nobody filed still counts, under its own name");
  assert.deepEqual(risk.classes.map((c) => c.cls), ["crypto", "stocks", "commodities", "fx", UNFILED], "largest first");
  near(risk.classes.reduce((sum, c) => sum + c.share, 0), 1, 12);
  near(risk.total.gross, 30_500 + 4_500 + 4_000 + 1_160 + 50, 9);
  near(risk.total.spotUsd, 2_500, 9);
  /* Funding a day — this hour's rate on the oracle notional, ×24: BTC pays 0.00125 % of $20 000, the ETH short pays 0.001 % of $8 000 back. */
  near(risk.positions.find((p) => p.coin === "BTC").fundingDailyUsd, 0.25 * 24, 9);
  near(risk.positions.find((p) => p.coin === "ETH").fundingDailyUsd, -0.08 * 24, 9, "a short paid when longs pay");
  near(of("crypto").fundingDailyUsd, (0.25 - 0.08) * 24, 9);
  assert.equal(of("stocks").fundingUnknown, 1, "a rate not known is left out and counted, never taken for zero");
  assert.equal(risk.total.fundingUnknown, 1);
  near(risk.total.fundingDailyUsd, positionRisk(input.positions, [], ALARM).total.fundingDailyUsd, 12, "the agents' own sum");
  /* The distance is the agents' own figure, position by position. */
  for (const p of risk.positions) assert.equal(p.distance, positionRisk(input.positions, [], ALARM).positions.find((x) => x.coin === p.coin).distance, p.coin);
  /* Spot moves the account's value with its class, never a pool. */
  near(stressAt(risk, "crypto", -0.1).changeUsd, -2_000 + 800 - 250, 9);
});

test("the chip: near under the alarm, watch within the stress test's largest move, clear beyond it or with no liquidation, none with no position", () => {
  const at = (liquidation) => accountRisk(account({ positions: [perp({ marginMode: "isolated", liquidation })] }), ALARM).state;
  assert.equal(at(96_000), "near");
  assert.equal(at(85_000), "watch");
  assert.equal(at(70_000), "clear");
  assert.equal(at(null), "clear", "no liquidation price on its margin: none to be near");
  assert.equal(accountRisk(account({}), ALARM).state, "none");
  assert.equal(RISK_WATCH, 0.2);
  assert.equal(RISK_ALARM, ALARM, "the account read's alarm");
  assert.deepEqual([...RISK_DOLLARS].sort(), [...DAY_STABLES].sort(), "the dollars are the day limit's stablecoins");
  assert.equal(accountRisk(account({ positions: [perp({ marginMode: "isolated", liquidation: 96_000 })] })).alarm, RISK_ALARM, "by default");
  /* A venue not read: what was read is never said to be clear, nor the account empty — near and watch still are. */
  const partly = (liquidation) => accountRisk(account({ complete: false, positions: liquidation === undefined ? [] : [perp({ marginMode: "isolated", liquidation })] }), ALARM).state;
  assert.equal(partly(70_000), "partial");
  assert.equal(partly(undefined), "partial");
  assert.equal(partly(85_000), "watch");
  assert.equal(partly(96_000), "near");
  assert.equal(riskInputOf({ mode: "default", accounts: {}, marketOf: () => null, classOf: () => null, complete: false }).complete, false);
  assert.equal(riskInputOf({ mode: "default", accounts: {}, marketOf: () => null, classOf: () => null }).complete, true, "unsaid — every venue read");
});

test("a chip needs no stress grid: the state and the first liquidation are the same without it", () => {
  const input = account({ positions: [perp({ size: 1, liquidation: 88_000, marginMode: "isolated" }), perp({ coin: "ETH", size: -2, mark: 4_000, oracle: 4_000, cls: "crypto" })], pools: [{ pool: "dex:", headroom: 1_500 }] });
  const whole = accountRisk(input, ALARM);
  const chip = accountRisk(input, ALARM, { grid: false });
  assert.equal(chip.stress.length, 0);
  assert.ok(whole.stress.length > 0);
  assert.deepEqual({ state: chip.state, room: chip.room, breaks: chip.breaks }, { state: whole.state, room: whole.room, breaks: whole.breaks });
});

test("portfolio margin: no liquidation price is said, whatever a read carries — the ratio is, and what a move does to the value", () => {
  const raw = { marginSummary: { accountValue: "40000" }, withdrawable: "10000", crossMarginSummary: { accountValue: "40000" }, crossMaintenanceMarginUsed: "800", assetPositions: [{ position: { coin: "BTC", szi: "0.4", entryPx: "95000", positionValue: "40000", liquidationPx: "80000", marginUsed: "4000", leverage: { type: "cross", value: 10 } } }] };
  const input = riskInputOf({ mode: "portfolio", accounts: { "": parseAccount(raw) }, marketOf: () => null, classOf: () => "crypto", spot: [{ coin: "USDC", usd: 40_000, cls: null }] });
  assert.equal(input.positions[0].liquidation, null);
  assert.deepEqual(input.pools, [{ pool: "dex:", headroom: null }]);
  const risk = accountRisk(input, ALARM);
  assert.equal(risk.state, "ratio");
  assert.equal(risk.ratio, PORTFOLIO_LIQUIDATION_RATIO);
  assert.equal(risk.room, null);
  assert.equal(risk.positions[0].distance, null);
  const tenth = stressAt(risk, ALL, -0.1);
  assert.deepEqual(tenth.liquidated, []);
  assert.deepEqual(tenth.unsaid, ["BTC"], "its fate under a move is not said");
  near(tenth.changeUsd, -4_000, 9);
  assert.ok(risk.breaks.every((b) => b.move === null));
  /* No money read in spot: the change is said, the account after is not — nothing to move from. */
  const unread = accountRisk(riskInputOf({ mode: "portfolio", accounts: { "": parseAccount(raw) }, marketOf: () => null, classOf: () => "crypto" }), ALARM);
  assert.equal(unread.accountValue, null);
  assert.equal(stressAt(unread, ALL, -0.1).valueAfter, null);
  assert.equal(stressAt(unread, ALL, -0.1).share, null);
  near(risk.accountValue, 40_000, 9, "the money of a portfolio-margin account is its spot");
});

test("a unified account: cross positions of every dex on one token share one pool, its headroom Hyperliquid's own figure for the token", () => {
  assert.equal(poolOf("unified", "", new Map()), "token:0");
  assert.equal(poolOf("unified", "xyz", new Map([["xyz", 0]])), "token:0");
  assert.equal(poolOf("unified", "abc", new Map([["abc", 360]])), "token:360");
  assert.equal(poolOf("unified", "abc", new Map()), "dex:abc", "a dex whose token was not read keeps its own pool");
  assert.equal(poolOf("standard", "xyz", new Map([["xyz", 0]])), "dex:xyz");
  const state = (positions) => ({ marginSummary: { accountValue: "3.1" }, withdrawable: "0", crossMarginSummary: { accountValue: "3.1" }, crossMaintenanceMarginUsed: "250", assetPositions: positions.map((position) => ({ position })) });
  const accounts = {
    "": parseAccount(state([{ coin: "BTC", szi: "0.2", positionValue: "20000", liquidationPx: "60000", marginUsed: "2000", leverage: { type: "cross", value: 10 } }])),
    xyz: parseAccount(state([{ coin: "xyz:SP500", szi: "2", positionValue: "12000", liquidationPx: "3000", marginUsed: "1200", leverage: { type: "cross", value: 10 } }])),
  };
  const available = parseAvailable({ balances: [], tokenToAvailableAfterMaintenance: [[0, "4000.5"]] });
  assert.equal(available.get(0), 4000.5);
  const terms = { BTC: { mark: 100_000, oracle: 100_000, maxLeverage: 40, tiers: null, fundingHourly: 0 }, "xyz:SP500": { mark: 6_000, oracle: 6_000, maxLeverage: 50, tiers: null, fundingHourly: 0 } };
  const input = riskInputOf({ mode: "unified", accounts, collateral: new Map([["", 0], ["xyz", 0]]), available, marketOf: (coin) => terms[coin] ?? null, classOf: (coin) => (coin === "BTC" ? "crypto" : "indices"), spot: [{ coin: "USDC", usd: 9_000, cls: null }] });
  assert.deepEqual(input.pools, [{ pool: "token:0", headroom: 4000.5 }], "one pool; a dex's own zeros never stand for the money");
  assert.deepEqual(input.positions.map((p) => p.pool), ["token:0", "token:0"]);
  near(input.accountValue, 9_000, 9, "the money is in spot, counted once");
  /* Crypto falling alone takes the index position with it: one balance behind both. */
  const fall = breakOf(input, "crypto", -1);
  assert.deepEqual([...fall.coins].sort(), ["BTC", "xyz:SP500"]);
  near(fall.move, -4000.5 / (20_000 * (1 - 1 / 80)), 5, "one balance behind both, the BTC long's maintenance at 40×");
  /* A market not read: its pool is not said under a move — never a guess, kinder or harsher. */
  const unread = riskInputOf({ mode: "unified", accounts, collateral: new Map([["", 0], ["xyz", 0]]), available, marketOf: (coin) => (coin === "BTC" ? null : terms[coin]), classOf: (coin) => (coin === "BTC" ? "crypto" : "indices") });
  assert.equal(unread.positions.find((p) => p.coin === "BTC").terms, false);
  assert.deepEqual([...stressOf(unread, "crypto", -0.1).unsaid].sort(), ["BTC", "xyz:SP500"]);
  assert.equal(breakOf(unread, "crypto", -1).move, null);
  assert.equal(accountRisk(unread).positions.find((p) => p.coin === "BTC").fundingDailyUsd, null);
  /* Without Hyperliquid's figure for the token, nothing of the pool is said under a move. */
  const blind = riskInputOf({ mode: "unified", accounts, collateral: new Map([["", 0], ["xyz", 0]]), available: null, marketOf: () => null, classOf: () => "crypto" });
  assert.deepEqual(blind.pools, [{ pool: "token:0", headroom: null }]);
  assert.equal(blind.accountValue, null, "no spot read: the value is not known");
  const blindTenth = stressOf(blind, ALL, -0.1);
  assert.deepEqual(blindTenth.liquidated, []);
  assert.deepEqual([...blindTenth.unsaid].sort(), ["BTC", "xyz:SP500"]);
  assert.equal(breakOf(blind, ALL, -1).move, null);
  assert.equal(parseAvailable({ balances: [] }).size, 0, "a standard account's spot has no such figure: nothing, not an error");
  assert.equal(parseAvailable({ tokenToAvailableAfterMaintenance: "x" }), null);
  assert.equal(parseAvailable({ tokenToAvailableAfterMaintenance: [[0, "nope"]] }), null);
});

test("from Hyperliquid's own answers: every dex read, HIP-3 included — the position's mark from its value, the market's terms from its dex's meta", () => {
  const dexes = parsePerpDexs(fixture("perp-dexs"));
  const main = parseDexMarkets(fixture("meta-main"), dexes[0]);
  const xyzDex = dexes.find((d) => d.name === "xyz");
  const xyz = parseDexMarkets(fixture("meta-xyz"), xyzDex);
  const markets = new Map([...main, ...xyz].map((m) => [m.coin, m]));
  const states = {
    "": parseAccount({ marginSummary: { accountValue: "15000" }, withdrawable: "5000", crossMarginSummary: { accountValue: "12000" }, crossMaintenanceMarginUsed: "136.5", assetPositions: [{ position: { coin: "BTC", szi: "0.1", positionValue: "10925", liquidationPx: "1500", marginUsed: "1092.5", leverage: { type: "cross", value: 10 } } }] }),
    xyz: parseAccount({ marginSummary: { accountValue: "900" }, withdrawable: "0", crossMarginSummary: { accountValue: "0" }, crossMaintenanceMarginUsed: "0", assetPositions: [{ position: { coin: "xyz:TSLA", szi: "-4", positionValue: "1793.08", liquidationPx: "640", marginUsed: "900", leverage: { type: "isolated", value: 2 } } }] }),
  };
  const input = riskInputOf({ mode: "standard", accounts: states, marketOf: (coin) => markets.get(coin) ?? null, classOf: (coin) => (coin.startsWith("xyz:") ? "stocks" : "crypto"), spot: [{ coin: "USDC", usd: 100, cls: null }, { coin: "HYPE", usd: 500, cls: "crypto" }, { coin: "PURR", usd: null, cls: "crypto" }] });
  const btc = input.positions.find((p) => p.coin === "BTC");
  near(btc.mark, 109_250, 9, "positionValue / size: the mark the liquidation price was read with");
  assert.equal(btc.maxLeverage, 40);
  assert.deepEqual(btc.tiers, [{ lowerBound: 0, maxLeverage: 40 }, { lowerBound: 150_000_000, maxLeverage: 20 }]);
  near(btc.funding, 0.0000125, 12);
  assert.equal(btc.oracle, 109_250);
  const tsla = input.positions.find((p) => p.coin === "xyz:TSLA");
  assert.equal(tsla.marginMode, "isolated");
  assert.equal(tsla.pool, "dex:xyz");
  assert.equal(tsla.maxLeverage, 10, "the HIP-3 market's own meta");
  assert.equal(tsla.margin, 900);
  assert.deepEqual(input.pools, [{ pool: "dex:", headroom: 12_000 - 136.5 }], "only a pool a cross position draws on");
  assert.deepEqual(input.spot, [{ coin: "HYPE", usd: 500, cls: "crypto" }], "dollars and a token without a price are not exposure");
  near(input.accountValue, 15_000 + 900 + 600, 9, "every dex's value and the spot tokens'");
  assert.equal(parseCollateralToken(fixture("meta-xyz")), 0);
  /* The answer is plain data: what an agent is sent. */
  const risk = accountRisk(input, ALARM);
  assert.deepEqual(JSON.parse(JSON.stringify(risk)), risk);
  assert.equal(risk.positions.find((p) => p.coin === "xyz:TSLA").dex, "xyz");
  assert.equal(risk.positions.find((p) => p.coin === "xyz:TSLA").side, "short");
});

test("a move is a fraction of the price above −1; a position whose mark is not known is not guessed", () => {
  const input = account({ positions: [perp({ mark: null, liquidation: 90_000, marginMode: "isolated" })] });
  assert.throws(() => stressOf(input, ALL, -1));
  assert.throws(() => stressOf(input, ALL, Number.NaN));
  const s = stressOf(input, ALL, -0.2);
  assert.deepEqual(s.liquidated, []);
  assert.deepEqual(s.unsaid, ["BTC"]);
  assert.equal(s.changeUsd, 0);
  const pooled = account({ positions: [perp({ mark: null })], pools: [{ pool: "dex:", headroom: 1_000 }] });
  assert.deepEqual(stressOf(pooled, ALL, -0.2).unsaid, ["BTC"]);
  assert.equal(stressOf(pooled, ALL, -0.2).pools[0].holds, null);
  /* A pool already under water is liquidated at no move at all. */
  const under = account({ positions: [perp({})], pools: [{ pool: "dex:", headroom: -1 }] });
  assert.equal(breakOf(under, ALL, -1).move, 0);
  assert.equal(accountRisk(under, ALARM).state, "near");
});

test("the agents' own figures: distance, funding and the account's sums are `positionRisk`'s, position by position, on any account", () => {
  /* A walk of made-up accounts: long and short, cross and isolated, marks and oracles missing, rates unknown — every case positionRisk counts. */
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  for (let round = 0; round < 200; round += 1) {
    const positions = Array.from({ length: 1 + Math.floor(rnd() * 6) }, (_, i) => {
      const mark = pick([null, 0, 10 + rnd() * 100_000]);
      const size = (rnd() < 0.5 ? -1 : 1) * pick([0, 0.001 + rnd() * 50]);
      return perp({ coin: `C${i}`, size, mark, oracle: pick([null, mark, mark === null ? 5 : mark * (1 + (rnd() - 0.5) / 50)]), liquidation: pick([null, 0, mark === null ? 1 : mark * (0.5 + rnd())]), marginMode: pick(["cross", "isolated"]), pool: pick(["dex:", "dex:xyz"]), funding: pick([null, (rnd() - 0.5) / 1000, 0]), cls: pick(["crypto", null]) });
    });
    const agents = positionRisk(positions, [], ALARM);
    const risk = accountRisk(account({ positions }), ALARM);
    assert.equal(risk.positions.length, agents.positions.length);
    risk.positions.forEach((row, at) => {
      const a = agents.positions[at];
      for (const key of ["coin", "side", "coins", "marginMode", "pool", "notional", "mark", "liquidation", "distance", "fundingHourlyUsd", "near"]) assert.equal(row[key], a[key], `${round} ${row.coin} ${key}`);
      const p = positions.filter((x) => x.size !== 0)[at];
      assert.equal(row.fundingHourlyUsd, fundingFor(row.side, row.coins, p.funding, p.oracle > 0 ? p.oracle : p.mark)?.usd ?? null, "best-venue's own arithmetic");
    });
    for (const key of ["positions", "fundingDailyUsd", "fundingUnknown", "near"]) assert.equal(risk.total[key], agents.total[key], `${round} total ${key}`);
    assert.deepEqual(risk.total.nearest, agents.total.nearest, `${round} nearest`);
  }
  assert.equal(riskRowOf(perp({ marginMode: "isolated", liquidation: 96_000 })).near, true, "the alarm by default");
});

/* ---------------------------------------------- unread is never «clear» -- */

test("no first liquidation found is «clear» only when every position was counted — a pool of unknown headroom is not", () => {
  /* A cross position whose pool's headroom was not read (its market's state did not answer): no move liquidates it as far as is known. */
  const blind = account({ positions: [perp({ size: 0.1, mark: 100_000 })], pools: [{ pool: "dex:", headroom: null }] });
  const r = accountRisk(blind, ALARM);
  assert.equal(r.room, null);
  assert.deepEqual(r.unknown, ["BTC"]);
  assert.equal(r.state, "partial", "not read is never «Clear»");
  /* The same position, its pool read: counted, clear. */
  const seen = accountRisk(account({ positions: [perp({ size: 0.1, mark: 100_000 })], pools: [{ pool: "dex:", headroom: 50_000 }] }), ALARM);
  assert.deepEqual(seen.unknown, []);
  assert.equal(seen.state, "clear");
  /* A market's terms not read: its pool under a move is not said, so neither is «Clear». */
  const terms = accountRisk(account({ positions: [perp({ size: 0.1, terms: false })], pools: [{ pool: "dex:", headroom: 50_000 }] }), ALARM);
  assert.equal(terms.state, "partial");
  /* What was counted stands: an isolated position near its price is «near» whatever else is unknown. */
  const mixed = accountRisk(account({ positions: [perp({ marginMode: "isolated", liquidation: 96_000 }), perp({ coin: "ETH", size: 1, mark: 4_000 })], pools: [{ pool: "dex:", headroom: null }] }), ALARM);
  assert.equal(mixed.state, "near");
  assert.deepEqual(mixed.unknown, ["ETH"]);
  /* Portfolio margin says no liquidation at all: nothing «unknown» there, the ratio stands. */
  assert.deepEqual(accountRisk(account({ mode: "portfolio", positions: [perp({})] }), ALARM).unknown, []);
});

test("a cross account's headroom is the engine's one figure — its cross value less its cross maintenance", async () => {
  const { crossHeadroom } = await import("./risk.ts");
  assert.equal(crossHeadroom({ crossValue: 9_000, crossMaintenance: 250 }), 8_750);
  assert.equal(crossHeadroom({ crossValue: null, crossMaintenance: 250 }), null);
  assert.equal(crossHeadroom({ crossValue: 9_000, crossMaintenance: null }), null);
});
