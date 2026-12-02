/**
 * A hyperp, told from Hyperliquid's own answer.
 *
 * A hyperp is a perp of Hyperliquid's own dex with no outside price to follow: its oracle is an 8-hour moving average of
 * its own mark, and its funding is counted against that (trading/hyperps). Hyperliquid's API names no market a hyperp —
 * not `meta`, not `metaAndAssetCtxs`, not the annotations — so it is told from what the answer does carry:
 *
 * - **The premium's sign** (`hyperpSign`). For every perp of Hyperliquid's own dex the premium is
 *   `(max(impact bid − oracle, 0) − max(oracle − impact ask, 0)) / oracle` (trading/funding). For a hyperp it is 1 % of
 *   that (trading/hyperps: «funding rate premium samples are computed as 1 % of the usual … formula»). One market's
 *   context carries all four numbers — `oraclePx`, `impactPxs`, `premium` — so one answer says which it is: the premium
 *   as said over the premium as counted is 1 for a vanilla perp and 0.01 for a hyperp. While the oracle sits between the
 *   impact prices both are zero and the answer is silent.
 * - **Seen before** (`HYPERPS_SEEN`): a market the sign has named a hyperp stays one through the silent moments, while it
 *   is still strictly isolated on Hyperliquid's own dex — and stops being one the moment the sign says «perp»: a hyperp
 *   becomes a vanilla perp once its asset lists on a large spot exchange.
 *
 * What a hyperp means for an order — isolated margin only, the leverage its `meta` allows — is the market's margin rule
 * (`margin-rule.ts`), read from the same answer: this file only says which market is one. A HIP-3 market is never a
 * hyperp here: its premium follows another formula, and its deployer sets its oracle.
 *
 * Pure: no fetch, no clock. Relative imports only: `node --test` imports this module directly.
 */

import { marginRuleOf, type MarginRule } from "./margin-rule.ts";

/** What one context says: its premium is a hyperp's, a vanilla perp's, or it does not say. */
export type HyperpSign = "hyperp" | "perp" | "silent";

/** A hyperp's premium is this share of the usual formula's. */
export const HYPERP_PREMIUM_SHARE = 0.01;
/** How far the ratio may sit from 1 or from 0.01 and still be read: Hyperliquid writes prices in five figures. */
const TOLERANCE = 0.2;
/** Under this the usual premium is too small to divide by: the answer is silent. */
const LEAST_PREMIUM = 1e-6;

/** The premium of a perp of Hyperliquid's own dex by the usual formula; null — a number is missing. */
export function usualPremium(ctx: Readonly<{ oracle: number | null; impactBid: number | null; impactAsk: number | null }>): number | null {
  const { oracle, impactBid, impactAsk } = ctx;
  if (oracle === null || impactBid === null || impactAsk === null || !(oracle > 0) || !(impactBid > 0) || !(impactAsk > 0)) return null;
  return (Math.max(impactBid - oracle, 0) - Math.max(oracle - impactAsk, 0)) / oracle;
}

/** What a market's context says of it: the premium as said against the premium as counted. */
export function hyperpSign(ctx: Readonly<{ oracle: number | null; impactBid: number | null; impactAsk: number | null; premium: number | null }>): HyperpSign {
  const usual = usualPremium(ctx);
  if (usual === null || ctx.premium === null || Math.abs(usual) < LEAST_PREMIUM) return "silent";
  const ratio = ctx.premium / usual;
  if (Math.abs(ratio - HYPERP_PREMIUM_SHARE) <= HYPERP_PREMIUM_SHARE * TOLERANCE) return "hyperp";
  if (Math.abs(ratio - 1) <= TOLERANCE) return "perp";
  return "silent";
}

/**
 * The markets the premium's sign has named a hyperp, with the day it was seen: what a silent answer falls back on.
 * A market joins by a change here, after its sign is read on Hyperliquid — never by a guess from its margin mode: a
 * strictly isolated market is not a hyperp for that alone.
 */
export const HYPERPS_SEEN: Readonly<Record<string, string>> = {
  XTEN: "2026-11-13",
};

/**
 * Whether a market is a hyperp now: on Hyperliquid's own dex, live, and its premium says so — or its premium is silent
 * and it was seen as one and is strictly isolated still. A premium that says «perp» ends it, whatever was seen.
 */
export function isHyperp(market: Readonly<{ coin: string; rule: MarginRule; delisted?: boolean; sign: HyperpSign }>): boolean {
  if (market.coin.includes(":") || market.delisted === true) return false;
  if (market.sign === "hyperp") return true;
  if (market.sign === "perp") return false;
  return Object.hasOwn(HYPERPS_SEEN, market.coin) && market.rule === "strictIsolated";
}

/** One sentence a person reads beside the mark. */
export const HYPERP_WORDS = "Hyperp: no outside price to follow — its oracle is an 8-hour average of its own mark, so funding can run hard against a crowded side.";

/** A market of Hyperliquid's own dex as its answer reads: its rule, its leverage, what its premium says. */
export type HyperpRead = Readonly<{ coin: string; hyperp: boolean; sign: HyperpSign; rule: MarginRule; maxLeverage: number | null; delisted: boolean }>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** What a context says, from its own fields (`oraclePx`, `impactPxs`, `premium`); a context without them is silent. */
export function hyperpSignOf(ctx: unknown): HyperpSign {
  const c = record(ctx);
  const impact = Array.isArray(c?.impactPxs) ? c.impactPxs : [];
  return hyperpSign({ oracle: num(c?.oraclePx), impactBid: num(impact[0]), impactAsk: num(impact[1]), premium: num(c?.premium) });
}

/**
 * `metaAndAssetCtxs` of Hyperliquid's own dex, each market with what it is. Null — not that answer. A market whose coin
 * carries a dex («xyz:TSLA») is left out: this reads the first dex only.
 */
export function hyperpMarkets(body: unknown): readonly HyperpRead[] | null {
  if (!Array.isArray(body) || body.length < 2) return null;
  const universe = record(body[0])?.universe;
  const ctxs = body[1];
  if (!Array.isArray(universe) || !Array.isArray(ctxs)) return null;
  const out: HyperpRead[] = [];
  universe.forEach((raw, at) => {
    const item = record(raw);
    if (!item || typeof item.name !== "string" || item.name === "" || item.name.includes(":")) return;
    const rule = marginRuleOf(item);
    const delisted = item.isDelisted === true;
    const sign = hyperpSignOf(ctxs[at]);
    out.push({ coin: item.name, hyperp: isHyperp({ coin: item.name, rule, delisted, sign }), sign, rule, maxLeverage: num(item.maxLeverage), delisted });
  });
  return out;
}
