/**
 * A HIP-3 dex as its page on rxn.gg shows it: its markets' day added up, which of them are in
 * growth mode, and its newest markets with the day each first traded. Every number is Hyperliquid's own answer, added
 * up — never typed in.
 *
 * - **The day** — `metaAndAssetCtxs` of the dex: the volume of each market's last 24 hours (`dayNtlVlm`, dollars) and
 *   its open interest (`openInterest`, contracts) at its mark (`markPx`), as the markets' pages count them.
 * - **Growth mode** — the dex's meta per market (`growthMode: "enabled"`, `dexes.ts` `growthMarkets`): Hyperliquid
 *   takes a tenth of its usual fee there.
 * - **The newest markets** — the same reads as the listings detector of the autopilot (`apps/rxn-signals`, its
 *   `listing` detector: `perpDexs` and each dex's `metaAndAssetCtxs`). A dex numbers its markets in the order it lists
 *   them and never gives a number twice (an order names a market by it: `dexes.ts` `perpAssetId`), so its last markets
 *   by number are its newest. The page has no memory of earlier reads as the detector has, so the day each first
 *   traded comes from the venue's own daily candles (`firstCandleAt`, `dex-facts.ts`), as the screener's «New» does
 *   (`lib/screener/listings.ts`): new — a first candle within the last 30 days.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

const DAY = 86_400_000;

/** A market listed within this many days is new — the screener's «New» too. */
export const NEW_DAYS = 30;

/** How many of a dex's newest markets its page reads the first day of: each is one read of the venue's candles. */
export const NEWEST = 4;

/** A market of the dex with its day, as the venue gave it. */
export type BoardMarket = Readonly<{
  coin: string;
  /** The last 24 hours' volume, in dollars. */
  dayNtlVlm: number;
  /** Open contracts. */
  openInterest: number;
  markPx: number;
  /** In growth mode, as the dex's meta says. */
  growth: boolean;
}>;

export type DexTotals = Readonly<{
  /** Markets with a day. */
  markets: number;
  volumeUsd: number;
  openInterestUsd: number;
  /** How many of them are in growth mode. */
  growth: number;
  /** The coin of the market with the largest day's volume; null with none traded. */
  busiest: string | null;
}>;

const finite = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

/** A market's open interest in dollars: its contracts at its mark. */
export const openInterestUsdOf = (m: Pick<BoardMarket, "openInterest" | "markPx">): number => finite(m.openInterest) * finite(m.markPx);

/** The dex's day: its markets' volume and open interest added up, how many are in growth mode, its busiest market. */
export function dexTotals(markets: readonly BoardMarket[]): DexTotals {
  let volumeUsd = 0;
  let openInterestUsd = 0;
  let growth = 0;
  let busiest: BoardMarket | null = null;
  for (const m of markets) {
    volumeUsd += finite(m.dayNtlVlm);
    openInterestUsd += openInterestUsdOf(m);
    if (m.growth) growth += 1;
    if (finite(m.dayNtlVlm) > 0 && (busiest === null || m.dayNtlVlm > busiest.dayNtlVlm)) busiest = m;
  }
  return { markets: markets.length, volumeUsd, openInterestUsd, growth, busiest: busiest?.coin ?? null };
}

/** The dex's newest markets — the last `most` in the venue's own order (the order it numbers them) — newest first. */
export function newestOf<T>(markets: readonly T[], most = NEWEST): T[] {
  if (!Number.isSafeInteger(most) || most <= 0) return [];
  return markets.slice(-most).reverse();
}

/** A market's first day of trading, from its first daily candle: the start of that UTC day, and whether it is new. */
export type Listing = Readonly<{ since: number; fresh: boolean }>;

/**
 * When a market first traded, from the time of its first daily candle (the whole history read): null without a candle
 * or with one from the future. New while that day is one of the last 30 whole UTC days before today, or today.
 */
export function listingOf(firstCandle: number | null, now: number): Listing | null {
  if (firstCandle === null || !Number.isFinite(firstCandle) || firstCandle > now) return null;
  const since = Math.floor(firstCandle / DAY) * DAY;
  return { since, fresh: Math.floor(now / DAY) * DAY - since <= NEW_DAYS * DAY };
}
