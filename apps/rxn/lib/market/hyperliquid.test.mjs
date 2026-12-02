import { test } from "node:test";
import assert from "node:assert/strict";

import {
  changePct,
  coinFromQuery,
  dexOf,
  formatCountdown,
  formatFunding,
  formatPct,
  formatPrice,
  formatSize,
  formatUsdCompact,
  fundingOver,
  fundingYear,
  marketName,
  nextFundingAt,
  openInterestUsd,
  oracleOf,
  parseCtx,
  parseDexes,
  parseMetaAndCtxs,
  parseSocketMessage,
  priceDecimals,
  subscribeCtx,
  subscribeDexMids,
  unsubscribeCtx,
} from "./hyperliquid.ts";

// Shapes as the venue sent them on 31.10 (info `metaAndAssetCtxs` and the socket's `activeAssetCtx`, `allMids`).
const BTC_CTX = { funding: "0.0000125", openInterest: "41035.22026", prevDayPx: "77693.0", dayNtlVlm: "2695140300.6296582222", premium: "0.0002674374", oraclePx: "77401.3", markPx: "77420.0", midPx: "77422.5", impactPxs: ["77422.0", "77423.0"], dayBaseVlm: "34938.94438" };
const PEPE_CTX = { funding: "-0.0000031", openInterest: "13570808394.0", prevDayPx: "0.004909", dayNtlVlm: "101569888.1743580401", premium: "-0.0007971303", oraclePx: "0.005018", markPx: "0.005015", midPx: "0.005013", impactPxs: ["0.005013", "0.005014"], dayBaseVlm: "20014581975.0" };
const ETH_CTX = { ...BTC_CTX, markPx: "3512.3", midPx: "3512.35", prevDayPx: "3400.0", dayNtlVlm: "1200000000", openInterest: "500000" };
const META = [
  {
    universe: [
      { szDecimals: 5, name: "BTC", maxLeverage: 40, marginTableId: 56 },
      { szDecimals: 4, name: "ETH", maxLeverage: 25, marginTableId: 55 },
      { szDecimals: 1, name: "MATIC", maxLeverage: 20, isDelisted: true },
      { szDecimals: 0, name: "kPEPE", maxLeverage: 10, onlyIsolated: true },
      { szDecimals: 2, name: "<img src=x>", maxLeverage: 5 },
    ],
  },
  [BTC_CTX, ETH_CTX, BTC_CTX, PEPE_CTX, BTC_CTX],
];

test("the venue's answer becomes the live perps and their day; delisted and unplain names are left out", () => {
  const snap = parseMetaAndCtxs(META);
  assert.deepEqual(snap.assets.map((a) => a.coin), ["BTC", "ETH", "kPEPE"]);
  assert.deepEqual(snap.assets[2], { coin: "kPEPE", szDecimals: 0, maxLeverage: 10, onlyIsolated: true });
  assert.equal(snap.ctx.BTC.markPx, 77420);
  assert.equal(snap.ctx.BTC.midPx, 77422.5);
  assert.equal(snap.ctx.BTC.funding, 0.0000125);
  assert.equal(snap.collateralToken, null, "a meta that does not say its collateral");
  assert.equal(parseMetaAndCtxs([{ ...META[0], collateralToken: 0 }, META[1]]).collateralToken, 0, "Hyperliquid's own perps: USDC, token 0");
  for (const bad of [null, {}, [], [{}], [{ universe: "x" }, []], [{ universe: [] }, []], "[]"]) assert.equal(parseMetaAndCtxs(bad), null);
  assert.equal(parseCtx({ ...BTC_CTX, markPx: "abc" }), null);
  assert.equal(parseCtx({ ...BTC_CTX, markPx: "0" }), null);
  assert.equal(parseCtx({ ...BTC_CTX, midPx: null }).midPx, null);
});

test("a HIP-3 market's growth mode and its deployer's share, where its meta says them — nothing where it does not", () => {
  const meta = [{ universe: [
    { szDecimals: 2, name: "io:SNDK", maxLeverage: 25, onlyIsolated: true, growthMode: "enabled", deployerFeeScale: "1.0" },
    { szDecimals: 3, name: "xyz:GOLD", maxLeverage: 20, deployerFeeScale: "0.5" },
    { szDecimals: 3, name: "xyz:TSLA", maxLeverage: 10, growthMode: "disabled", deployerFeeScale: "x" },
  ] }, [BTC_CTX, BTC_CTX, BTC_CTX]];
  const [sndk, gold, tsla] = parseMetaAndCtxs(meta).assets;
  assert.deepEqual(sndk, { coin: "io:SNDK", szDecimals: 2, maxLeverage: 25, onlyIsolated: true, growth: true, feeScale: 1 });
  assert.deepEqual(gold, { coin: "xyz:GOLD", szDecimals: 3, maxLeverage: 20, onlyIsolated: false, feeScale: 0.5 });
  assert.deepEqual(tsla, { coin: "xyz:TSLA", szDecimals: 3, maxLeverage: 10, onlyIsolated: false }, "growth mode only when «enabled»; a share that is no number is none");
});

test("the socket: a perp's day and every perp's mid; spot middles apart; outcome books, junk and other channels dropped", () => {
  const ctx = parseSocketMessage(JSON.stringify({ channel: "activeAssetCtx", data: { coin: "BTC", ctx: BTC_CTX } }));
  assert.equal(ctx.t, "ctx");
  assert.equal(ctx.coin, "BTC");
  assert.equal(ctx.ctx.oraclePx, 77401.3);
  const mids = parseSocketMessage({ channel: "allMids", data: { mids: { BTC: "77422.5", "#114910": "0.5", "@107": "40.1", kPEPE: "0.005013", bad: "x" } } });
  assert.deepEqual(mids, { t: "mids", mids: { BTC: 77422.5, kPEPE: 0.005013 }, spot: { "@107": 40.1 } });
  const canonical = parseSocketMessage({ channel: "allMids", data: { mids: { "PURR/USDC": "0.1612", "@1/x": "1", "@": "2" } } });
  assert.deepEqual(canonical, { t: "mids", mids: {}, spot: { "PURR/USDC": 0.1612 } }, "the first pair by its tokens' names; nothing that is not a coin");
  assert.deepEqual(parseSocketMessage('{"channel":"pong"}'), { t: "pong" });
  for (const bad of ["{", "null", '{"channel":"l2Book","data":{}}', '{"channel":"activeAssetCtx","data":{"coin":"<x>","ctx":{}}}', JSON.stringify({ channel: "subscriptionResponse", data: {} })]) {
    assert.equal(parseSocketMessage(bad), null, bad);
  }
  assert.equal(subscribeCtx("ETH"), '{"method":"subscribe","subscription":{"type":"activeAssetCtx","coin":"ETH"}}');
  assert.equal(unsubscribeCtx("ETH"), '{"method":"unsubscribe","subscription":{"type":"activeAssetCtx","coin":"ETH"}}');
});

test("prices: five figures within the venue's decimals, one more for a mid between two ticks", () => {
  assert.equal(priceDecimals(77422.5, 5), 1);
  assert.equal(formatPrice(78009.4, 5), "78,009.4");
  assert.equal(formatPrice(3512.35, 4), "3,512.35");
  assert.equal(formatPrice(0.005013, 0), "0.005013");
  assert.equal(formatPrice(142.355, 2), "142.355");
  assert.equal(formatPrice(1.23455, 1), "1.23455");
  assert.equal(marketName("BTC"), "BTC-USD");
});

test("the day's move, volume and open interest read the way the header shows them", () => {
  assert.equal(formatPct(changePct(75939.9, 77693)), "−2.26%");
  assert.equal(formatPct(changePct(78500, 77693)), "+1.04%");
  assert.equal(formatPct(0.001), "0.00%");
  assert.equal(changePct(1, 0), null);
  assert.equal(formatUsdCompact(6_260_000_000), "$6.26B");
  assert.equal(formatUsdCompact(3_310_000_000), "$3.31B");
  assert.equal(formatUsdCompact(812_400_000), "$812M");
  assert.equal(formatUsdCompact(45_120), "$45.1K");
  assert.equal(formatUsdCompact(930), "$930");
  assert.equal(formatUsdCompact(999_600), "$1.00M");
  const btc = parseCtx(BTC_CTX);
  assert.equal(formatUsdCompact(openInterestUsd(btc)), "$3.18B", "open interest is counted in coins: dollars are coins times the mark");
});

test("funding: this hour's rate, over eight hours and a year; paid on the hour", () => {
  assert.equal(formatFunding(0.0000125), "0.0013%");
  assert.equal(formatFunding(-0.0000031), "−0.0003%");
  assert.equal(formatFunding(0), "0.0000%");
  assert.equal(formatFunding(fundingOver(0.0000125, 8)), "0.0100%");
  assert.equal(formatFunding(fundingYear(0.0000125), 2), "10.95%");
  const now = Date.UTC(2026, 9, 31, 11, 36, 19);
  assert.equal(nextFundingAt(now), Date.UTC(2026, 9, 31, 12, 0, 0));
  assert.equal(formatCountdown(nextFundingAt(now) - now), "23:41");
  assert.equal(formatCountdown(-5), "00:00");
});

test("a size in coins reads in about four figures, never past the venue's decimals; large ones in K and M", () => {
  assert.equal(formatSize(5.66278, 5), "5.663");
  assert.equal(formatSize(47.78352, 5), "47.78");
  assert.equal(formatSize(0.0001, 5), "0.00010", "a small size keeps its first figures");
  assert.equal(formatSize(0.031, 5), "0.031");
  assert.equal(formatSize(1234.5, 5), "1,235");
  assert.equal(formatSize(12_345, 2), "12.3K");
  assert.equal(formatSize(99_960, 0), "100K");
  assert.equal(formatSize(999_700, 0), "1.00M", "never 1000K");
  assert.equal(formatSize(13_570_808, 0), "13.57M");
  assert.equal(formatSize(3, 0), "3");
  assert.equal(formatSize(-1, 2), "—");
});

test("the venue's list of dexes: Hyperliquid's own first (null), then each HIP-3 dex by its plain name; a name twice is dropped", () => {
  // `perpDexs` on 31.10, in part.
  const raw = [null, { name: "xyz", fullName: "XYZ" }, { name: "io", fullName: "EntropyIO" }, { name: "Bad Name" }, { name: "para", fullName: "Paragon" }, { name: "dup" }, { name: "dup" }, { name: "cash", fullName: "  " }];
  assert.deepEqual(parseDexes(raw), [
    { name: "xyz", fullName: "XYZ" },
    { name: "io", fullName: "EntropyIO" },
    { name: "para", fullName: "Paragon" },
    { name: "cash", fullName: "cash" },
  ]);
  assert.equal(parseDexes({}), null);
  assert.equal(parseDexes([]), null);
  assert.deepEqual(JSON.parse(subscribeDexMids("xyz")), { method: "subscribe", subscription: { type: "allMids", dex: "xyz" } });
});

test("a HIP-3 dex's mids come under its own coins", () => {
  // The socket's `allMids` for `dex: xyz`, as sent on 31.10.
  const message = parseSocketMessage(JSON.stringify({ channel: "allMids", data: { dex: "xyz", mids: { "xyz:AAPL": "344.825", "xyz:GOLD": "4012.3" } } }));
  assert.deepEqual(message, { t: "mids", mids: { "xyz:AAPL": 344.825, "xyz:GOLD": 4012.3 } });
});

test("a link's market: a live perp by its name in any case, with or without -USD; anything else is no market", () => {
  const { assets } = parseMetaAndCtxs(META);
  assert.equal(coinFromQuery("ETH", assets), "ETH");
  assert.equal(coinFromQuery("eth-usd", assets), "ETH");
  assert.equal(coinFromQuery("KPEPE", assets), "kPEPE");
  assert.equal(coinFromQuery("MATIC", assets), null, "delisted");
  assert.equal(coinFromQuery("<script>", assets), null);
  assert.equal(coinFromQuery(null, assets), null);
  assert.equal(coinFromQuery("SOL", null), "SOL", "before the list is read a plain name is taken as given");
});

test("a HIP-3 market: its dex is the prefix of its coin, and a link names it as the venue writes it", () => {
  assert.equal(dexOf("xyz:XYZ100"), "xyz");
  assert.equal(dexOf("BTC"), "");
  assert.equal(marketName("xyz:XYZ100"), "XYZ100-USD", "the dex is the badge's, not the name's");
  assert.equal(coinFromQuery("xyz:XYZ100", null), "xyz:XYZ100");
  assert.equal(coinFromQuery("xyz:XYZ100-USD", null), "xyz:XYZ100");
  assert.equal(coinFromQuery("XYZ:xyz100", null), null, "before the list is read, only the venue's own spelling");
  const assets = [{ coin: "xyz:XYZ100", szDecimals: 4, maxLeverage: 25, onlyIsolated: false }];
  assert.equal(coinFromQuery("XYZ:xyz100", assets), "xyz:XYZ100", "once read, in any case");
  assert.equal(coinFromQuery("xyz:<b>", assets), null);
});

test("a day with no oracle from the venue says so: its oracle stands at the mark for a number, never shown as the oracle", () => {
  const fields = { markPx: "100.5", midPx: "100.4", prevDayPx: "99", dayNtlVlm: "1000000", openInterest: "50", funding: "0.0000125" };
  const none = parseCtx(fields);
  assert.equal(none.oracleMissing, true);
  assert.equal(none.oraclePx, 100.5, "the mark, for those who need a number");
  const read = parseCtx({ ...fields, oraclePx: "100.7" });
  assert.equal(read.oraclePx, 100.7);
  assert.equal("oracleMissing" in read, false, "a day with its oracle carries no flag");
});

test("oracleOf: the venue's oracle, or none — never the mark a day keeps in its place", () => {
  const fields = { markPx: "100.5", midPx: "100.4", prevDayPx: "99", dayNtlVlm: "1000000", openInterest: "50", funding: "0.0000125" };
  assert.equal(oracleOf(parseCtx({ ...fields, oraclePx: "100.7" })), 100.7);
  assert.equal(oracleOf(parseCtx(fields)), null, "no oracle from the venue: none, not 100.5");
  assert.equal(oracleOf({ oraclePx: 0 }), null);
  assert.equal(oracleOf(null), null);
  assert.equal(oracleOf(undefined), null);
});
