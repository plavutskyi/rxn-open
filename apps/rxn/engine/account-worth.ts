/**
 * What the connected account is worth — the one figure the account's window, the desk's ticket foot and a
 * phone's first screen write as «Account value». Hyperliquid keeps a standard account's money in two places, each dex's
 * perps margin and the spot balances; a unified account's in spot alone, where each dex's margin is its collateral
 * token's balance (`lib/trading/unified.ts`):
 *
 * - a standard dex: its perps `accountValue`, the unrealized PnL in it;
 * - a unified dex: nothing of its own — its money is the spot balance, counted there once;
 * - spot: every token at its price — a token a dex settles in (USDC, a HIP-3 dex's own collateral) at one dollar, as the
 *   margin always counted it; any other at its price against USDC (`spotPrices`).
 *
 * A standard account that sold its SOL for USDC holds the dollars in spot with the perps empty: the window said «$0.00»
 * over 16.29 USDC (seen on a Seeker, 16.11.2026). Spot unread: the dexes alone, each unified token
 * once — what the window said before, never zero for money it did not read. A token with no price is left out of the sum
 * and named (`unpriced`), never counted as nothing in silence.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { SpotRead } from "./spot.ts";

/** A dex's account as the page holds it: its perps value, and for a unified account the spot token behind it. */
export type WorthDex = Readonly<{ accountValue: number; unified?: Readonly<{ token: number }> }>;

/** One spot balance: the token's index and all of it — what orders and margin hold of it is still the account's. */
export type WorthBalance = Readonly<{ token: number; total: number }>;

export type AccountWorth = Readonly<{
  /** Everything: the perps and the spot. */
  value: number;
  /** The standard dexes' perps values. */
  perps: number;
  /** The spot balances at their prices (a unified account's margin among them); 0 while spot is unread. */
  spot: number;
  /** Tokens held with no price to count them by: out of `value` until one comes. */
  unpriced: readonly number[];
}>;

const finite = (value: number): number => (Number.isFinite(value) ? value : 0);

/**
 * The account's worth. `dexes` — every dex's account (`''` among them); `spot` — the spot balances, null when unread;
 * `dollars` — the tokens counted at one dollar (USDC, and each dex's collateral); `prices` — every other token's price in
 * USDC (`spotPrices`), null before it was read.
 */
export function accountWorth(input: Readonly<{ dexes: readonly WorthDex[]; spot: readonly WorthBalance[] | null; dollars: readonly number[]; prices: ReadonlyMap<number, number> | null }>): AccountWorth {
  const perps = input.dexes.reduce((sum, dex) => (dex.unified ? sum : sum + finite(dex.accountValue)), 0);
  if (input.spot === null) {
    /* Spot unread: a unified account's tokens as its dexes carry them — each token once, as the merged account counts them. */
    const seen = new Set<number>();
    let held = 0;
    for (const dex of input.dexes) {
      if (!dex.unified || seen.has(dex.unified.token)) continue;
      seen.add(dex.unified.token);
      held += finite(dex.accountValue);
    }
    return { value: perps + held, perps, spot: held, unpriced: [] };
  }
  const dollars = new Set(input.dollars);
  const unpriced: number[] = [];
  let spot = 0;
  for (const balance of input.spot) {
    const total = finite(balance.total);
    if (total === 0) continue;
    if (dollars.has(balance.token)) {
      spot += total;
      continue;
    }
    const price = input.prices?.get(balance.token);
    if (price === undefined || !(price > 0) || !Number.isFinite(price)) {
      unpriced.push(balance.token);
      continue;
    }
    spot += total * price;
  }
  return { value: perps + spot, perps, spot, unpriced };
}

/**
 * Each spot token's price in USDC (token 0), by the token's index: the middle of its pair against USDC — of several
 * such pairs, the one that traded the most in a day — or its mark without a middle. USDC is one. A token with no pair
 * against USDC, or no price there, has none.
 */
export function spotPrices(read: SpotRead): ReadonlyMap<number, number> {
  const out = new Map<number, number>([[0, 1]]);
  const best = new Map<number, Readonly<{ volume: number; price: number }>>();
  for (const market of read.markets) {
    if (market.quoteToken !== 0 || market.baseToken === 0) continue;
    const price = market.mid ?? market.mark;
    if (price === null || !(price > 0) || !Number.isFinite(price)) continue;
    const volume = market.volume24h ?? 0;
    const kept = best.get(market.baseToken);
    if (!kept || volume > kept.volume) best.set(market.baseToken, { volume, price });
  }
  for (const [token, { price }] of best) out.set(token, price);
  return out;
}
