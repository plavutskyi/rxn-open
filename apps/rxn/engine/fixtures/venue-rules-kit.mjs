/**
 * A made-up Hyperliquid for Hyperliquid's own rules on an order: the recorded answers of 13.11.2026
 * (`hl-rules-2026-11-13/`) — `userStarState` in each standing, testnet's `perpDexs`, mainnet's `metaAndAssetCtxs` — and a
 * dex that keeps a list («ignp», testnet) with two markets of its own. Shared by the engine's, the app's and the MCP's
 * tests of every path an order takes; no test reaches the network.
 */

import { readFileSync } from "node:fs";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./hl-rules-2026-11-13/${name}`, import.meta.url), "utf8"));

/** `userStarState` as recorded: none, approved on ignp, set to reduce-only on ignp, approval removed on ignp. */
const recorded = fixture("user-star-state.json").recorded;
export const STAR = { none: recorded[0], approved: recorded[1], reduceOnly: recorded[2], removed: { dexToState: [["ignp", null]] } };
export const PERP_DEXS = fixture("perp-dexs-testnet.json");
export const META_MAIN = fixture("meta-main.json");

/** «ignp»'s place among the dexes: its markets' asset ids are 100 000 + 10 000 × it + their index. */
export const IGNP_INDEX = PERP_DEXS.findIndex((d) => d?.name === "ignp");
export const IGNP_ASSET = { "ignp:BTC": 100_000 + 10_000 * IGNP_INDEX, "ignp:SOL": 100_000 + 10_000 * IGNP_INDEX + 1 };

/** ignp's `metaAndAssetCtxs`: BTC takes cross, SOL isolated only. */
export const META_IGNP = [
  {
    universe: [
      { name: "ignp:BTC", szDecimals: 4, maxLeverage: 10 },
      { name: "ignp:SOL", szDecimals: 2, maxLeverage: 5, onlyIsolated: true, marginMode: "noCross" },
    ],
  },
  [
    { markPx: "100000", midPx: "100000", oraclePx: "100000", funding: "0.0000125", openInterest: "10", prevDayPx: "99000", dayNtlVlm: "1000000", premium: "0.0", impactPxs: ["99999", "100001"] },
    { markPx: "150", midPx: "150", oraclePx: "150", funding: "0.0000125", openInterest: "1000", prevDayPx: "149", dayNtlVlm: "100000", premium: "0.0", impactPxs: ["149.99", "150.01"] },
  ],
];

/** A position as `clearinghouseState` lists it. */
export const positionOf = (coin, szi, px, type = "isolated") => ({ position: { coin, szi: String(szi), entryPx: String(px), positionValue: String(Math.abs(szi) * px), unrealizedPnl: "0", liquidationPx: null, marginUsed: String(Math.abs(szi) * px), leverage: { type, value: 3 }, returnOnEquity: "0", cumFunding: { sinceOpen: "0" } } });

/**
 * The reads of the rules, answered: `star` — the account's standing (one of `STAR`; null — the read fails); `held` — by
 * coin, signed coins (a dex's state lists its own coins); `free` — by dex, the money its account holds (a million when not
 * said); `failing` — read types that throw. Unknown reads go to `other`.
 */
export function rulesInfo({ star = STAR.none, held = {}, free = {}, failing = [], other = () => null, time = 1_800_000_000_000 } = {}) {
  const asked = [];
  const info = async (body) => {
    asked.push(body);
    if (failing.includes(body.type)) throw new Error(`${body.type} failed`);
    switch (body.type) {
      case "userStarState":
        if (star === null) throw new Error("userStarState failed");
        return star;
      case "perpDexs":
        return PERP_DEXS;
      case "metaAndAssetCtxs":
        return body.dex === "ignp" ? META_IGNP : body.dex ? [{ universe: [] }, []] : META_MAIN;
      case "clearinghouseState": {
        const dex = body.dex ?? "";
        const positions = Object.entries(held)
          .filter(([coin]) => (coin.includes(":") ? coin.slice(0, coin.indexOf(":")) : "") === dex)
          .filter(([, szi]) => szi !== 0)
          .map(([coin, szi]) => positionOf(coin, szi, coin.endsWith("SOL") ? 150 : 100_000));
        const money = String(free[dex] ?? 1_000_000);
        return { marginSummary: { accountValue: money }, crossMarginSummary: { accountValue: money }, crossMaintenanceMarginUsed: "0", withdrawable: money, assetPositions: positions, time };
      }
      default:
        return other(body);
    }
  };
  return { info, asked };
}
