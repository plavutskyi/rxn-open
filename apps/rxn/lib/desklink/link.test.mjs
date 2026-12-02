import assert from "node:assert/strict";
import test from "node:test";

import { createBus } from "./bus.ts";
import { catalogOf, instrumentOfQuote, quoteOf, resolveTicker, tickerPlan } from "./link.ts";

const q = (coin, kind, base, extra = {}) => ({ coin, kind, dex: "", base, quote: kind === "spot" ? "USDC" : "USD", name: kind === "spot" ? `${base}/USDC` : base, pxSz: 2, price: 1, change1h: null, change24h: null, volume: 1_000_000, funding: null, openInterest: null, maxLeverage: null, listedAt: null, ...extra });

const QUOTES = [
  q("BTC", "perp", "BTC", { volume: 3e9 }),
  q("@142", "spot", "BTC", { name: "UBTC/USDC", volume: 90e6 }),
  q("@180", "spot", "BTC", { name: "UBTC/USDH", quote: "USDH", volume: 200e6 }),
  q("ETH", "perp", "ETH"),
  q("@151", "spot", "ETH", { name: "UETH/USDC" }),
  q("HYPE", "perp", "HYPE"),
  q("@107", "spot", "HYPE", { name: "HYPE/USDC" }),
  q("xyz:TSLA", "perp", "TSLA", { dex: "xyz", volume: 40e6 }),
  q("km:TSLA", "perp", "TSLA", { dex: "km", volume: 90e6 }),
  q("PURR/USDC", "spot", "PURR", { name: "PURR/USDC" }),
  q("WIF", "perp", "WIF"),
];
const CATALOG = catalogOf(QUOTES);

const perp = (coin, dex) => (dex ? { coin, kind: "perp", dex } : { coin, kind: "perp" });
const spot = (coin) => ({ coin, kind: "spot" });

test("the catalog: a coin's perp is Hyperliquid's own over a HIP-3 one; its spot a USDC pair over a busier other", () => {
  assert.equal(CATALOG.byBase.get("BTC").perp.coin, "BTC");
  assert.equal(CATALOG.byBase.get("BTC").spot.coin, "@142");
  assert.equal(CATALOG.byBase.get("TSLA").perp.coin, "km:TSLA", "no own perp: the busiest HIP-3 market");
  assert.equal(CATALOG.byBase.get("TSLA").spot, null);
  assert.equal(CATALOG.byBase.get("PURR").perp, null);
});

test("a ticker as typed names the coin's perp and spot: case, -USD, the token's own name, a dex before it", () => {
  for (const text of ["BTC", "btc", "btc-usd", "BTC/USDC", "UBTC"]) {
    const r = resolveTicker(text, CATALOG);
    assert.equal(r?.perp?.coin, "BTC", text);
    assert.equal(r?.spot?.coin, "@142", text);
  }
  assert.equal(resolveTicker("xyz:tsla", CATALOG).perp.coin, "xyz:TSLA");
  assert.equal(resolveTicker("tsla", CATALOG).perp.coin, "km:TSLA");
  assert.equal(resolveTicker("purr", CATALOG).spot.coin, "PURR/USDC");
  assert.equal(resolveTicker("NOPE", CATALOG), null);
  assert.equal(resolveTicker("", CATALOG), null);
});

test("a quote as a window holds its market: the asset's name, its kind, a HIP-3 perp's dex — never the venue's «@142»", () => {
  assert.deepEqual(instrumentOfQuote(CATALOG.byCoin.get("BTC")), perp("BTC"));
  assert.deepEqual(instrumentOfQuote(CATALOG.byCoin.get("@142")), spot("BTC"), "UBTC/USDC is BTC's spot");
  assert.deepEqual(instrumentOfQuote(CATALOG.byCoin.get("xyz:TSLA")), perp("TSLA", "xyz"));
  assert.deepEqual(instrumentOfQuote(CATALOG.byCoin.get("PURR/USDC")), spot("PURR"));
});

test("a window's market as a quote: the row a list lights for the group", () => {
  assert.equal(quoteOf(perp("BTC"), CATALOG).coin, "BTC");
  assert.equal(quoteOf(spot("BTC"), CATALOG).coin, "@142");
  assert.equal(quoteOf(perp("TSLA", "xyz"), CATALOG).coin, "xyz:TSLA");
  assert.equal(quoteOf(spot("TSLA"), CATALOG), null, "a HIP-3 asset has no spot");
  assert.equal(quoteOf(null, CATALOG), null);
  /* Both ways: every quote comes back to itself. */
  for (const quote of QUOTES.filter((x) => x.coin !== "@180")) assert.equal(quoteOf(instrumentOfQuote(quote), CATALOG)?.coin, quote.kind === "perp" && quote.base === "TSLA" ? quote.coin : CATALOG.byBase.get(quote.base.toUpperCase())[quote.kind].coin, quote.coin);
});

test("a ticker as the desk opens it: the coin by its perp's name, which of perp and spot the venue has", () => {
  assert.deepEqual(tickerPlan("btc", CATALOG), { instrument: perp("BTC"), perp: true, spot: true });
  assert.deepEqual(tickerPlan("WIF", CATALOG), { instrument: perp("WIF"), perp: true, spot: false });
  assert.deepEqual(tickerPlan("xyz:TSLA", CATALOG), { instrument: perp("TSLA", "xyz"), perp: true, spot: false });
  assert.deepEqual(tickerPlan("purr", CATALOG), { instrument: perp("PURR"), perp: false, spot: true });
  assert.equal(tickerPlan("nope", CATALOG), null);
});

test("the bus: each type to its listeners in order; a listener that throws keeps the rest hearing; a stop stops", () => {
  const bus = createBus();
  const heard = [];
  const stop = bus.on("pair", (e) => heard.push(["a", e.instrument.coin]));
  bus.on("pair", () => {
    throw new Error("a window's own failure");
  });
  bus.on("pair", (e) => heard.push(["c", e.instrument.coin]));
  bus.on("density", (e) => heard.push(["d", e.state]));
  bus.emit({ type: "pair", instrument: perp("BTC") });
  bus.emit({ type: "density", coin: "BTC", market: "perp", side: "bid", price: 1, size: 1, usd: 1, state: "vanish", at: 1 });
  stop();
  bus.emit({ type: "pair", instrument: perp("ETH") });
  assert.deepEqual(heard, [["a", "BTC"], ["c", "BTC"], ["d", "vanish"], ["c", "ETH"]]);
});

test("spot stars a device kept: spot pairs only, each once", async () => {
  const { sanitizeSpotStars } = await import("./marks.ts");
  assert.deepEqual(sanitizeSpotStars(["@142", "@142", "BTC", "PURR/USDC", 7, "@x"]), ["@142", "PURR/USDC"]);
  assert.deepEqual(sanitizeSpotStars("nope"), []);
});

test("alert rules a device kept: each field checked, anything off dropped", async () => {
  const { keptOf, ruleOf } = await import("./alerts.ts");
  const price = { id: "a", kind: "price", coin: "BTC", market: "perp", base: "BTC", level: 100_000, way: "above", made: 1 };
  assert.deepEqual(ruleOf(price), price);
  assert.equal(ruleOf({ ...price, level: -1 }), null);
  assert.equal(ruleOf({ ...price, coin: "<script>" }), null);
  assert.equal(ruleOf({ ...price, way: "sideways" }), null);
  const wall = { id: "b", kind: "density", coin: null, market: null, base: null, minUsd: 500_000, on: "both", made: 1 };
  assert.deepEqual(ruleOf(wall), wall);
  const signal = { id: "c", kind: "signal", signal: "volume", coin: "@142", base: "BTC", made: 1 };
  assert.deepEqual(ruleOf(signal), signal);
  assert.equal(ruleOf({ ...signal, signal: "moon" }), null);
  const kept = keptOf({ v: 1, rules: [price, { junk: 1 }, wall], fired: [{ id: "x", coin: "BTC", at: 5 }, { id: 3 }], sound: false, notify: true });
  assert.deepEqual(kept.rules.map((r) => r.id), ["a", "b"]);
  assert.deepEqual(kept.fired.map((f) => f.id), ["x"]);
  assert.equal(kept.sound, false);
  assert.equal(kept.notify, true);
  assert.deepEqual(keptOf(null), { v: 1, rules: [], fired: [], sound: true, notify: false });
});
