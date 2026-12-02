/**
 * The small rules model v2 shares across adapters: the display key
 * that groups one Polymarket market read through two sources, the tier order,
 * and the roll-up of an event's markets.
 *
 * Pure. RXN's copy of the earlier `keys.ts`, unchanged.
 */

import type { EventV2, MarketStatusV2, MarketV2, Tier } from "./types.ts";

/**
 * The display key of a Polymarket market: its CLOB token ids, sorted, so the
 * same market answers the same key from Jupiter (`clobTokenIds`) and from AGG
 * (each outcome's external identifier). Anything that is not Polymarket, or
 * names no token, has no key — two markets are never grouped by a guess, by a
 * title or by a date. The key only places rows side by side; it never routes
 * an order or moves money.
 */
export function polymarketKey(provider: string, tokenIds: readonly (string | null | undefined)[]): string | null {
  if (provider.toLowerCase() !== "polymarket") return null;
  const ids = tokenIds.map((t) => (typeof t === "string" ? t.trim() : "")).filter((t) => /^[0-9]{6,90}$/.test(t));
  if (ids.length === 0 || ids.length !== tokenIds.length) return null;
  return `polymarket:${[...new Set(ids)].sort().join(",")}`;
}

const TIER_ORDER: Readonly<Record<Tier, number>> = { S: 0, I: 1, X: 2 };

export function sortTiers(tiers: Iterable<Tier>): readonly Tier[] {
  return [...new Set(tiers)].sort((a, b) => TIER_ORDER[a] - TIER_ORDER[b]);
}

/** An event's status from its markets': open while any is open, then resolving, then resolved. */
export function rollupStatus(markets: readonly Pick<MarketV2, "status">[], fallback: MarketStatusV2 = "unknown"): MarketStatusV2 {
  if (markets.length === 0) return fallback;
  const order: readonly MarketStatusV2[] = ["open", "resolving", "closed", "resolved", "cancelled"];
  for (const s of order) if (markets.some((m) => m.status === s)) return s;
  return fallback;
}

export function eventTiers(markets: readonly Pick<MarketV2, "tier">[]): EventV2["tiers"] {
  return sortTiers(markets.map((m) => m.tier));
}

export function eventProviders(markets: readonly Pick<MarketV2, "providerId">[]): readonly string[] {
  return [...new Set(markets.map((m) => m.providerId))].sort();
}
