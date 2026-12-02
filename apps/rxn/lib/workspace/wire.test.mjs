import assert from "node:assert/strict";
import test from "node:test";
import { hasSpot, instrumentOfVenue, spotNameOf, venueOf } from "./wire.ts";

/** One rule of a market's name for every window: the asset's name and kind to the venue's book, and back. */

const market = (coin, base, quote, index, extra = {}) => ({ asset: 10_000 + index, index, coin, base, quote, pair: `${base}/${quote}`, baseToken: index + 100, quoteToken: quote === "USDC" ? 0 : 360, szDecimals: 2, canonical: false, mark: 1, mid: 1, change24h: 0, volume24h: 1_000_000, circulatingSupply: null, ...extra });
const READ = {
  tokens: [],
  markets: [
    market("@142", "UBTC", "USDC", 142, { szDecimals: 5, volume24h: 90e6 }),
    market("@180", "UBTC", "USDH", 180, { szDecimals: 5, volume24h: 200e6 }),
    market("@107", "HYPE", "USDC", 107),
    market("@9", "SOL", "USDC", 9, { volume24h: 50_000 }),
    market("@151", "USOL", "USDC", 151, { volume24h: 30e6 }),
    market("PURR/USDC", "PURR", "USDC", 0),
  ],
};
const pair = (perp, coin, p) => [perp, { perp, coin, pair: p, base: p.split("/")[0], quote: "USDC", asset: 0, szDecimals: 5, pxSz: 3, mid: 1, prevDay: 1, volume24h: 1 }];
const PAIRS = new Map([pair("BTC", "@142", "UBTC/USDC"), pair("HYPE", "@107", "HYPE/USDC"), pair("SOL", "@151", "USOL/USDC")]);
const KNOWN = { BTC: { szDecimals: 5 }, ETH: { szDecimals: 4 }, "xyz:TSLA": { szDecimals: 3 } };
const IN = { known: KNOWN, listed: true, dexes: ["xyz"], read: READ, pairs: PAIRS };

test("a perp is the venue's market of its name, a HIP-3 perp its dex's", () => {
  const btc = venueOf({ coin: "BTC", kind: "perp" }, IN);
  assert.equal(btc.coin, "BTC");
  assert.equal(btc.name, "BTC-USD");
  assert.equal(btc.decimals, 1, "six less the lot");
  const tsla = venueOf({ coin: "TSLA", kind: "perp", dex: "xyz" }, IN);
  assert.equal(tsla.coin, "xyz:TSLA");
  assert.equal(tsla.dex, "xyz");
  const none = venueOf({ coin: "NOPE", kind: "perp" }, IN);
  assert.equal(none.coin, null);
  assert.equal(none.reading, false, "the list is read: the venue has none");
  assert.equal(venueOf({ coin: "AAPL", kind: "perp", dex: "km" }, IN).reading, true, "a dex not read yet: still reading");
});

test("a spot coin is the pair the spot page lists under that name — the pair beside the perp first, never a namesake", () => {
  const btc = venueOf({ coin: "BTC", kind: "spot" }, IN);
  assert.equal(btc.coin, "@142", "UBTC/USDC, not the busier UBTC/USDH");
  assert.equal(btc.asset, 10_142);
  assert.equal(btc.decimals, 3, "eight less the lot");
  assert.equal(btc.perp, "BTC");
  assert.equal(venueOf({ coin: "SOL", kind: "spot" }, IN).coin, "@151", "SOL's spot is Unit's USOL, not a token named SOL");
  assert.equal(venueOf({ coin: "PURR", kind: "spot" }, IN).coin, "PURR/USDC");
  assert.equal(venueOf({ coin: "ETH", kind: "spot" }, IN).coin, null);
  assert.equal(venueOf({ coin: "BTC", kind: "spot" }, { ...IN, read: null }).reading, true);
});

test("back from the venue: a pair's coin by the perp it stands beside, else its token", () => {
  assert.equal(spotNameOf("@142", READ, PAIRS), "BTC");
  assert.equal(spotNameOf("PURR/USDC", READ, PAIRS), "PURR");
  assert.deepEqual(instrumentOfVenue("@151", "spot", READ, PAIRS), { coin: "SOL", kind: "spot" });
  assert.deepEqual(instrumentOfVenue("xyz:TSLA", "perp", READ, PAIRS), { coin: "TSLA", kind: "perp", dex: "xyz" });
  assert.deepEqual(instrumentOfVenue("BTC", "perp", READ, PAIRS), { coin: "BTC", kind: "perp" });
  assert.equal(instrumentOfVenue("@999", "spot", READ, PAIRS), null);
  /* Both ways for every listed name. */
  for (const coin of ["BTC", "HYPE", "SOL", "PURR"]) assert.equal(spotNameOf(venueOf({ coin, kind: "spot" }, IN).coin, READ, PAIRS), coin);
  assert.equal(hasSpot("BTC", IN), true);
  assert.equal(hasSpot("ETH", IN), false);
});
