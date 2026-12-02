import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { parseSpotMarkets } from "../../engine/spot.ts";
import { pairsOf } from "../spot/pairs.ts";
import { catalogOf, resolveTicker } from "./link.ts";
import { perpQuote, quotesFrom, spotQuote, spotQuotes } from "./quotes.ts";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../../engine/fixtures/${name}`, import.meta.url), "utf8"));

const row = (coin, extra = {}) => ({ coin, symbol: coin.includes(":") ? coin.slice(coin.indexOf(":") + 1) : coin, dex: coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : "", cls: null, name: coin, named: false, group: null, szDecimals: 3, maxLeverage: 20, price: 100, change: 1, volume: 5e6, openInterest: 1e6, funding: 0.00001, change1h: 0.2, oiChange: null, fundingYear: 0.0876, listed: null, fresh: false, ...extra });

test("a perp's row as a quote: the HIP-3 market's symbol is its base, its name, lot and listing kept", () => {
  const q = perpQuote(row("xyz:TSLA", { name: "Tesla", named: true, szDecimals: 2, listed: { t: 123, source: "candle" } }));
  assert.deepEqual([q.coin, q.kind, q.dex, q.base, q.name, q.quote, q.pxSz, q.listedAt, q.change1h, q.change24h], ["xyz:TSLA", "perp", "xyz", "TSLA", "Tesla", "USD", 2, 123, 0.2, 1]);
});

test("the venue's spot list (the engine's fixture): UBTC/USDC reads BTC as the spot page names it, the tokens' pair name kept beside", () => {
  const read = parseSpotMarkets(fixture("spot.json"));
  const meta = fixture("meta-main.json");
  const universe = meta[0].universe;
  const prices = Object.fromEntries(universe.map((a, i) => [a.name, Number(meta[1][i].markPx)]));
  const pairs = pairsOf({ perps: Object.entries(prices).map(([coin, price]) => ({ coin, price })), spot: read, quoteToken: 0 });
  const mids = { "@142": 109_100 };
  const quotes = spotQuotes({ read, pairs, mids });
  const of = (coin) => quotes.find((x) => x.coin === coin);
  assert.deepEqual([of("@142").base, of("@142").name, of("@142").price], ["BTC", "UBTC/USDC", 109_100]);
  assert.deepEqual([of("@107").base, of("@107").name], ["HYPE", "HYPE/USDC"]);
  assert.deepEqual([of("PURR/USDC").base, of("PURR/USDC").name], ["PURR", "PURR/USDC"]);
  assert.ok(!quotes.some((x) => x.base === "UBTC"), "no line reads UBTC");
  // A pair under the spot market's floor of a day's volume is not listed (as on the spot page).
  assert.ok(!quotes.some((x) => x.coin === "@250"));
  // Every pair is spot, with no funding, open interest or leverage; its price written with two more decimals than a perp's lot.
  assert.ok(quotes.every((x) => x.kind === "spot" && x.funding === null && x.openInterest === null && x.maxLeverage === null));
  assert.equal(of("@142").pxSz, 3);
  // Typing BTC on the desk names BTC's perp and that spot pair; HYPE its perp and @107; ETH has no spot here.
  const catalog = catalogOf(quotesFrom(universe.map((a, i) => row(a.name, { price: prices[a.name], volume: Number(meta[1][i].dayNtlVlm ?? 0) })), { read, pairs, mids }));
  assert.deepEqual([resolveTicker("btc", catalog).perp.coin, resolveTicker("btc", catalog).spot.coin], ["BTC", "@142"]);
  assert.deepEqual([resolveTicker("HYPE", catalog).perp.coin, resolveTicker("HYPE", catalog).spot.coin], ["HYPE", "@107"]);
  assert.equal(resolveTicker("eth", catalog).spot, null, "no ETH spot in the list: ETH opens its perp alone");
  assert.equal(resolveTicker("ubtc", catalog).spot.coin, "@142", "the token's own name finds it too");
});

test("a spot quote's price: the live middle over the list's; its day's change counted to the live price; no list — no pairs", () => {
  const pair = { coin: "@142", asset: 10142, name: "BTC", base: "UBTC", quote: "USDC", fullName: null, perp: "BTC", unit: true, szDecimals: 5, stable: false, pxSz: 3, mid: 100, prevDay: 80, change: 25, volume24h: 1e6 };
  const quote = spotQuote(pair, 88, null);
  assert.equal(quote.price, 88);
  assert.equal(quote.base, "BTC");
  assert.ok(Math.abs(quote.change24h - 10) < 1e-9, "88 against 80 is +10 %");
  assert.equal(spotQuote(pair, undefined, 1.5).price, 100);
  assert.equal(spotQuote(pair, undefined, 1.5).change1h, 1.5);
  assert.deepEqual(spotQuotes({ read: null, pairs: new Map(), mids: {} }), []);
});

test("a market listed twice is one quote: a list never draws a row it cannot tell apart", async () => {
  const { quotesFrom } = await import("./quotes.ts");
  const row = (coin) => ({ coin, dex: "", symbol: coin, name: coin, szDecimals: 5, price: 1, change1h: null, change: null, volume: 1, funding: null, openInterest: null, maxLeverage: null, listed: null });
  const quotes = quotesFrom([row("BTC"), row("ETH"), row("BTC")], { read: null, pairs: new Map(), mids: {} });
  assert.deepEqual(quotes.map((q) => q.coin), ["BTC", "ETH"]);
});
