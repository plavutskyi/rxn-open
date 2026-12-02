import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { PerpsConfigSource, builderReady, perpsBuilderAddress, perpsPaused, screenAddress } from "./config.ts";
import { parseAccount, parseAccountMode, parseAgents, parseCandles, parseFills, parseMarkets, parseMaxBuilderFee, parseSpotUsdc, parseTakerRate } from "./info.ts";

const BUILDER = "0x9999999999999999999999999999999999999999";
const account = (value) => ({ marginSummary: { accountValue: String(value) }, withdrawable: String(value), assetPositions: [] });
const fakeInfo = (value, mode = "default") => async (body) => (body.type === "clearinghouseState" ? account(value) : body.type === "userAbstraction" ? mode : null);

test("the switch and the builder come from the deployment's variables", () => {
  assert.equal(perpsPaused({}), false);
  assert.equal(perpsPaused({ RXN_PAUSED: "1" }), true);
  assert.equal(perpsBuilderAddress({}), null);
  assert.equal(perpsBuilderAddress({ RXN_BUILDER: "not an address" }), null);
  assert.equal(perpsBuilderAddress({ RXN_BUILDER: ` ${BUILDER.toUpperCase().replace("0X", "0x")} ` }), BUILDER);
});

test("a builder is paid only with 100 USDC in perps and the standard mode", async () => {
  assert.equal(await builderReady(fakeInfo(150), BUILDER), "ACTIVE");
  assert.equal(await builderReady(fakeInfo(99.99), BUILDER), "NOT_READY");
  assert.equal(await builderReady(fakeInfo(500, "unifiedAccount"), BUILDER), "NOT_READY");
  assert.equal(await builderReady(fakeInfo(500, "portfolioMargin"), BUILDER), "NOT_READY");
  assert.equal(await builderReady(fakeInfo(500, "dexAbstraction"), BUILDER), "NOT_READY");
  assert.equal(await builderReady(fakeInfo(500, "disabled"), BUILDER), "ACTIVE");
  assert.equal(await builderReady(async () => { throw new Error("down"); }, BUILDER), "UNKNOWN");
});

test("the config: the builder's fee only from a ready builder", async () => {
  const source = new PerpsConfigSource(fakeInfo(150));
  const ready = await source.read({ RXN_BUILDER: BUILDER });
  assert.equal(ready.open, true);
  assert.deepEqual(ready.builder, { address: BUILDER, tenthsBps: 50, maxFeeRate: "0.05%" });
  /* No fee of a transfer from another network: RXN has no such deposit. */
  assert.deepEqual(Object.keys(ready), ["open", "builder", "builderState", "observedAt"]);

  const poor = new PerpsConfigSource(fakeInfo(10));
  const notReady = await poor.read({ RXN_BUILDER: BUILDER, RXN_PAUSED: "1" });
  assert.equal(notReady.builder, null);
  assert.equal(notReady.builderState, "NOT_READY");
  assert.equal(notReady.open, false);

  const none = await poor.read({});
  assert.equal(none.builderState, "NOT_SET");
  assert.equal(none.builder, null);
});

/* The builder only from RXN_BUILDER — so the company's address goes in without a code change —
   and only while its perps account holds at least 100 USDC. */
test("the builder comes only from RXN_BUILDER, and only while it holds 100 USDC on perps", async () => {
  const OTHER = "0x8888888888888888888888888888888888888888";
  /* No other name is read, however close. */
  /* The futures project's own variable included: a deployment's leftover never names RXN's builder. */
  for (const name of ["ARC_PERPS_BUILDER", "ARC_PERP_BUILDER", "PERPS_BUILDER", "RYNTRA_PERPS_BUILDER", "HL_BUILDER", "RXN_BUILDER_ADDRESS", "NEXT_PUBLIC_RXN_BUILDER", "RXN_PERPS_BUILDER"]) {
    assert.equal(perpsBuilderAddress({ [name]: BUILDER }), null, name);
  }
  /* The line: 100 is paid, a cent less is not, an unread account is not either. */
  assert.equal(await builderReady(fakeInfo(100), BUILDER), "ACTIVE");
  assert.equal(await builderReady(fakeInfo(99.999999), BUILDER), "NOT_READY");
  assert.equal(await builderReady(async () => null, BUILDER), "UNKNOWN");

  /* The variable changes, the next read follows it at once: no builder is kept for an address it no longer names. */
  const balances = { [BUILDER]: 150, [OTHER]: 20 };
  const reads = [];
  const info = async (body) => {
    reads.push(body.user);
    return body.type === "clearinghouseState" ? account(balances[body.user]) : body.type === "userAbstraction" ? "default" : null;
  };
  const source = new PerpsConfigSource(info);
  assert.equal((await source.read({ RXN_BUILDER: BUILDER })).builder?.address, BUILDER);
  const switched = await source.read({ RXN_BUILDER: OTHER });
  assert.equal(switched.builderState, "NOT_READY");
  assert.equal(switched.builder, null, "a new address under 100 USDC takes no fee, and the old one is not used");
  assert.ok(reads.includes(OTHER));
  balances[OTHER] = 100;
  /* Its state is kept five minutes — read again by a fresh source, as a new instance would. */
  const fresh = new PerpsConfigSource(info);
  assert.equal((await fresh.read({ RXN_BUILDER: OTHER })).builder?.address, OTHER);
  /* An unknown state carries no fee either. */
  const down = new PerpsConfigSource(async () => { throw new Error("down"); });
  const unknown = await down.read({ RXN_BUILDER: BUILDER });
  assert.equal(unknown.builderState, "UNKNOWN");
  assert.equal(unknown.builder, null);
});

test("no builder address is written into the engine: the variable is the only one", async () => {
  const { readdirSync } = await import("node:fs");
  const files = readdirSync(new URL("./", import.meta.url)).filter((name) => name.endsWith(".ts") && name !== "ofac-list.ts").map((name) => new URL(`./${name}`, import.meta.url));
  assert.ok(files.length > 30);
  /* The only addresses the engine names: Hyperliquid's zero address (and its system addresses, by pattern, never in full) —
     and the deployer each dex on the bots' list is pinned to (`allow.ts`): a dex's owner, never a builder. */
  const { BOT_DEXES } = await import("./allow.ts");
  /* …and Polymarket's own published contracts on Polygon (`polymarket-quote.ts` `PM_V2_CONTRACTS`): a venue's tokens and
     exchanges, read from that one list — never a builder, and no other address in the engine rides on it. */
  const { PM_V2_CONTRACTS } = await import("./polymarket-quote.ts");
  const allowed = new Set(["0x0000000000000000000000000000000000000000", ...Object.values(BOT_DEXES).map((rule) => rule.deployer.toLowerCase()), ...Object.values(PM_V2_CONTRACTS).map((a) => a.toLowerCase())]);
  const deployers = readFileSync(new URL("./allow.ts", import.meta.url), "utf8").match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g) ?? [];
  assert.equal(deployers.length, Object.keys(BOT_DEXES).length, "allow.ts names one address a listed dex, and nothing else");
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    for (const found of text.match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g) ?? []) assert.ok(allowed.has(found.toLowerCase()), `${file.pathname}: ${found}`);
    const names = text.match(/\b[A-Z][A-Z0-9_]*BUILDER[A-Z0-9_]*\b/g) ?? [];
    for (const name of names) assert.ok(["RXN_BUILDER", "BUILDER_MINIMUM_USD", "HYPERLIQUID_PERP_BUILDER_CAP_TENTHS_BPS", "PM_MAX_BUILDER_TAKER_BPS", "PM_MAX_BUILDER_MAKER_BPS"].includes(name), `${file.pathname}: ${name}`);
  }
});

test("Hyperliquid's reads as the live API answered them", () => {
  const markets = parseMarkets([
    {
      universe: [
        { szDecimals: 5, name: "BTC", maxLeverage: 40, marginTableId: 56 },
        { szDecimals: 1, name: "MATIC", maxLeverage: 20, isDelisted: true },
        { szDecimals: 0, name: "HPOS", maxLeverage: 3, onlyIsolated: true },
      ],
      marginTables: [[56, { description: "", marginTiers: [{ lowerBound: "0.0", maxLeverage: 40 }, { lowerBound: "150000000.0", maxLeverage: 20 }] }]],
    },
    [
      { funding: "0.0000125", openInterest: "38711.28174", prevDayPx: "82744.0", dayNtlVlm: "3558484370.56", oraclePx: "82325.4", markPx: "82295.0", midPx: "82295.5" },
      { markPx: "1" },
      { funding: "0.0001", openInterest: "10", prevDayPx: "1.0", dayNtlVlm: "5", markPx: "1.1", midPx: null },
    ],
  ]);
  assert.equal(markets.length, 2);
  assert.equal(markets[0].coin, "BTC");
  assert.equal(markets[0].asset, 0);
  assert.equal(markets[0].mid, 82295.5);
  assert.deepEqual(markets[0].tiers, [{ lowerBound: 0, maxLeverage: 40 }, { lowerBound: 150000000, maxLeverage: 20 }]);
  assert.ok(Math.abs(markets[0].change24h - ((82295 - 82744) / 82744) * 100) < 1e-9);
  assert.equal(markets[1].asset, 2);
  assert.equal(markets[1].isolatedOnly, true);
  assert.equal(markets[1].mid, 1.1);
  assert.equal(parseMarkets({}), null);

  const acc = parseAccount({ marginSummary: { accountValue: "13109.48" }, withdrawable: "13104.51", assetPositions: [{ position: { coin: "ETH", szi: "-0.0335", entryPx: "2986.3", positionValue: "100.02", unrealizedPnl: "-0.01", liquidationPx: "3100.1", marginUsed: "4.96", leverage: { type: "isolated", value: 20 }, returnOnEquity: "-0.002" }, type: "oneWay" }] });
  assert.equal(acc.positions[0].size, -0.0335);
  assert.deepEqual(acc.positions[0].leverage, { type: "isolated", value: 20 });
  assert.equal(parseAccount({ assetPositions: [] }), null);
  assert.deepEqual(parseSpotUsdc({ balances: [{ coin: "USDC", total: "2.5", hold: "0.5" }] }), { total: 2.5, hold: 0.5 });
  assert.deepEqual(parseSpotUsdc({ balances: [] }), { total: 0, hold: 0 });
  assert.equal(parseAccountMode("default"), "standard");
  assert.equal(parseAccountMode("unifiedAccount"), "unified");
  assert.equal(parseAccountMode(null), null);
  assert.equal(parseMaxBuilderFee(50), 50);
  assert.equal(parseMaxBuilderFee(0), 0);
  assert.deepEqual(parseAgents([{ name: "Ryntra", address: "0xABC", validUntil: 1767225600000 }]), [{ name: "Ryntra", address: "0xabc", validUntil: 1767225600000 }]);
  assert.equal(parseTakerRate({ userCrossRate: "0.00045" }), 0.00045);
  assert.equal(parseTakerRate({}), null);
  const candles = parseCandles([{ t: 1791209640000, T: 1791209699999, s: "BTC", i: "1m", o: "86622.0", c: "86608.0", h: "86679.0", l: "86601.0", v: "16.05661", n: 243 }]);
  assert.equal(candles[0].time, 1791209640);
  assert.equal(candles[0].close, 86608);
  const fills = parseFills([{ coin: "BTC", px: "100000", sz: "0.0002", side: "B", time: 1, dir: "Open Long", fee: "0.013", builderFee: "0.004", closedPnl: "0", hash: "0xabc", oid: 7 }, { coin: "xyz:TSLA", px: "1", sz: "1", side: "A", time: 2 }]);
  assert.equal(fills.length, 1);
  /* Hyperliquid's `fee` is the total, the builder's inside it: split once, so the two never add up to more than was paid. */
  assert.equal(fills[0].builderFee, 0.004);
  assert.ok(Math.abs(fills[0].fee - 0.009) < 1e-12);
  assert.ok(Math.abs(fills[0].fee + fills[0].builderFee - 0.013) < 1e-12);
  assert.equal(fills[0].side, "buy");
});

test("an address on the OFAC list is not served; any other is", () => {
  assert.deepEqual(screenAddress("0x0330070fd38ec3bb94f58fa55d40368271e9e54a"), { clear: false });
  assert.deepEqual(screenAddress("0x0330070FD38EC3BB94F58FA55D40368271E9E54A"), { clear: false });
  assert.deepEqual(screenAddress("0x1111111111111111111111111111111111111111"), { clear: true });
});
