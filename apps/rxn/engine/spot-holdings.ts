/**
 * Spot holdings as a trading page shows them. Hyperliquid's `spotClearinghouseState` lists every token the
 * account holds: its `total`, what resting orders `hold` of it, and `entryNtl` — what the tokens held cost in the quote,
 * as the venue counts it (a buy adds what was paid, a sale takes its share away at the average). From those and a price
 * now:
 * - **value** — the tokens at the price now; the quote token (USDC) is worth what it says;
 * - **average** — what a token held cost: `entryNtl / total`;
 * - **result** — the value less what it cost, in dollars and as a share of the cost. Nothing is guessed: a token without
 *   its cost, or without a price now, shows neither.
 * A balance worth less than `SMALL_BALANCE_USD` is «small»: a page may fold it away on the person's word.
 *
 * Pure, no imports: the page reads it without anything of orders or signing (`node --test` imports it directly).
 */

/** A balance under this many dollars is small: a page may hide it on the person's word. */
export const SMALL_BALANCE_USD = 1;

export type SpotHolding = Readonly<{
  /** The token's name: «UBTC», «USDC». */
  coin: string;
  /** Its index in the token list. */
  token: number;
  total: number;
  /** What resting orders hold of it. */
  hold: number;
  /** What can be traded now: the total less the hold — for a unified account, at most what its perps leave. */
  free: number;
  /** What the tokens held cost, in the quote; null where the venue does not say. */
  entryNtl: number | null;
}>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * `spotClearinghouseState` as holdings, by the token's name. Outcome shares (`+<n>`, `o<n>`) are no token and stay out;
 * a unified account's token is free only as far as `tokenToAvailableAfterMaintenance` leaves it. Null for any other
 * shape.
 */
export function parseSpotHoldings(body: unknown): ReadonlyMap<string, SpotHolding> | null {
  const state = record(body);
  if (!state || !Array.isArray(state.balances)) return null;
  const after = new Map<number, number>();
  if (Array.isArray(state.tokenToAvailableAfterMaintenance)) {
    for (const pair of state.tokenToAvailableAfterMaintenance as unknown[]) {
      if (!Array.isArray(pair)) continue;
      const token = num(pair[0]);
      const left = num(pair[1]);
      if (token !== null && Number.isSafeInteger(token) && left !== null) after.set(token, left);
    }
  }
  const out = new Map<string, SpotHolding>();
  for (const raw of state.balances as unknown[]) {
    const b = record(raw);
    const coin = typeof b?.coin === "string" ? b.coin : null;
    const total = num(b?.total);
    const hold = num(b?.hold);
    if (!b || !coin || total === null || hold === null) return null;
    if (b.token === undefined) continue;
    const token = num(b.token);
    if (token === null || !Number.isSafeInteger(token) || token < 0) return null;
    const own = Math.max(0, total - hold);
    const cap = after.get(token);
    const cost = num(b.entryNtl);
    out.set(coin, { coin, token, total, hold, free: cap !== undefined ? Math.min(own, Math.max(0, cap)) : own, entryNtl: cost !== null && cost > 0 ? cost : null });
  }
  return out;
}

export type HoldingFigures = Readonly<{ value: number | null; average: number | null; pnl: number | null; pnlShare: number | null }>;

/**
 * A holding's figures at a price now: its value, what a token cost on average, and its result against that cost.
 * `dollar` — the quote token itself: worth what it says, no cost and no result.
 */
export function holdingFigures(input: Readonly<{ total: number; entryNtl: number | null; price: number | null; dollar?: boolean }>): HoldingFigures {
  const { total, entryNtl, price } = input;
  if (input.dollar) return { value: total, average: null, pnl: null, pnlShare: null };
  const value = price !== null && Number.isFinite(price) && price > 0 ? total * price : null;
  const cost = entryNtl !== null && entryNtl > 0 && total > 0 ? entryNtl : null;
  const average = cost !== null ? cost / total : null;
  const pnl = value !== null && cost !== null ? value - cost : null;
  return { value, average, pnl, pnlShare: pnl !== null && cost !== null ? pnl / cost : null };
}

/** Whether a balance is small: worth under `SMALL_BALANCE_USD` — or, with no price to weigh it, nothing at all. */
export function isSmallBalance(value: number | null, total: number): boolean {
  return value === null ? !(total > 0) : value < SMALL_BALANCE_USD;
}
