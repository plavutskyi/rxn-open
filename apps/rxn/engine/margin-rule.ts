/**
 * The margin a market takes, as Hyperliquid's own metadata says it: cross, isolated only, or strictly isolated —
 * for every market of every dex, and one verdict for each dex.
 *
 * - **The rule is the market's.** `meta` says it per market: `marginMode: "strictIsolated"` — isolated margin only, and
 *   margin cannot be taken out of an open position (it comes back in proportion as the position closes);
 *   `marginMode: "noCross"` — isolated only, margin may be added and removed; neither — cross and isolated both
 *   (info endpoint, perpetuals; trading/margining). `onlyIsolated: true` is the older flag for either of the two: alone,
 *   it is read as the stricter one, so nothing is promised that Hyperliquid may refuse.
 * - **On a HIP-3 dex cross is the exception.** A deployer enables cross margin asset by asset, only on assets that meet
 *   the validators' standards, and cannot take it back; every other market of the dex is isolated only. So a dex is
 *   neither «cross» nor «isolated» as a whole: `dexMargin` counts its live markets and names the ones cross is open on.
 * - **Refused before it is sent.** An order that would open on cross margin where the market takes isolated only is
 *   refused by Hyperliquid; `crossRefusal` says so first, in one sentence. Taking margin out of a strictly isolated
 *   position is refused the same way (`marginOutRefusal`). An order that only reduces is never refused here.
 *
 * Pure: no fetch, no clock. Relative imports only: `node --test` imports this module directly.
 */

/** How a market takes margin: «normal» — cross or isolated; «noCross» — isolated only; «strictIsolated» — isolated only, and margin stays in until the position closes. */
export type MarginRule = "normal" | "noCross" | "strictIsolated";

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/**
 * A market's rule from its entry in `meta`'s universe. A `marginMode` this engine does not know, without the older flag,
 * is read as «normal»: the engine refuses nothing Hyperliquid has not said it refuses.
 */
export function marginRuleOf(entry: unknown): MarginRule {
  const item = record(entry);
  if (item?.marginMode === "strictIsolated") return "strictIsolated";
  if (item?.marginMode === "noCross") return "noCross";
  return item?.onlyIsolated === true ? "strictIsolated" : "normal";
}

/** Whether a market takes cross margin at all. */
export const crossAllowed = (rule: MarginRule): boolean => rule === "normal";
/** Whether margin may be taken out of an open isolated position on it. */
export const marginOutAllowed = (rule: MarginRule): boolean => rule !== "strictIsolated";

export type MarginRefusal = Readonly<{ code: "CROSS_NOT_ALLOWED" | "MARGIN_STAYS"; words: string }>;

/** What a market's rule means for a person, in one sentence each. */
export const MARGIN_WORDS: Readonly<Record<MarginRule, string>> = {
  normal: "Cross and isolated margin are both available on this market.",
  noCross: "Isolated margin only: Hyperliquid does not take cross margin on this market.",
  strictIsolated: "Isolated margin only, and margin stays in until the position closes: Hyperliquid does not take cross margin on this market.",
};

/**
 * Why an order on cross margin does not go on this market — or null. Only an order that opens or adds: one that only
 * reduces a position goes whatever the rule.
 */
export function crossRefusal(input: Readonly<{ rule: MarginRule; margin: "cross" | "isolated"; opening: boolean }>): MarginRefusal | null {
  if (!input.opening || input.margin !== "cross" || crossAllowed(input.rule)) return null;
  return { code: "CROSS_NOT_ALLOWED", words: "Cross margin is not available on this market: Hyperliquid takes isolated margin only here." };
}

/** Why margin cannot be taken out of an open position on this market — or null. */
export function marginOutRefusal(rule: MarginRule): MarginRefusal | null {
  if (marginOutAllowed(rule)) return null;
  return { code: "MARGIN_STAYS", words: "Margin cannot be taken out of this position: the market is strictly isolated, and its margin comes back as the position closes." };
}

/* ------------------------------------------------------------- per dex -- */

/** A market's rule, read from `meta`: its coin, whether it still trades, the leverage it allows. */
export type MarketMargin = Readonly<{ coin: string; rule: MarginRule; maxLeverage: number | null; delisted: boolean }>;

/** Every market of a `meta` answer (or a `metaAndAssetCtxs` one) with its rule; null — not a meta. */
export function marketMargins(body: unknown): readonly MarketMargin[] | null {
  const meta = Array.isArray(body) ? record(body[0]) : record(body);
  if (!meta || !Array.isArray(meta.universe)) return null;
  const out: MarketMargin[] = [];
  for (const raw of meta.universe) {
    const item = record(raw);
    if (!item || typeof item.name !== "string" || item.name === "") continue;
    const lev = typeof item.maxLeverage === "number" && Number.isFinite(item.maxLeverage) ? item.maxLeverage : null;
    out.push({ coin: item.name, rule: marginRuleOf(item), maxLeverage: lev, delisted: item.isDelisted === true });
  }
  return out;
}

/**
 * A dex's verdict: «cross» — cross margin on every live market; «isolated» — on none; «mixed» — on the markets named;
 * «none» — no live market.
 */
export type DexMargin = Readonly<{
  verdict: "cross" | "isolated" | "mixed" | "none";
  /** Live markets in all, and how many take cross, isolated only, strictly isolated. */
  live: number;
  cross: number;
  noCross: number;
  strict: number;
  /** The live markets cross margin is open on, in the meta's own order. */
  crossCoins: readonly string[];
}>;

/** One verdict for a dex from its markets' rules: its delisted markets are not counted. */
export function dexMargin(markets: readonly MarketMargin[]): DexMargin {
  const live = markets.filter((m) => !m.delisted);
  const crossCoins = live.filter((m) => m.rule === "normal").map((m) => m.coin);
  const noCross = live.filter((m) => m.rule === "noCross").length;
  const strict = live.filter((m) => m.rule === "strictIsolated").length;
  const verdict = live.length === 0 ? "none" : crossCoins.length === live.length ? "cross" : crossCoins.length === 0 ? "isolated" : "mixed";
  return { verdict, live: live.length, cross: crossCoins.length, noCross, strict, crossCoins };
}

/** A dex's verdict in one sentence: how many of its markets take cross margin. */
export function dexMarginWords(dex: string, m: DexMargin): string {
  const name = dex === "" ? "Hyperliquid's own perps" : dex;
  if (m.verdict === "none") return `${name}: no live market.`;
  const all = m.live === 1 ? "its one market" : `all ${m.live} markets`;
  if (m.verdict === "cross") return `${name}: cross margin on ${all}.`;
  if (m.verdict === "isolated") return `${name}: isolated margin only on ${all}.`;
  return `${name}: cross margin on ${m.cross} of ${m.live} markets, isolated only on the rest.`;
}
