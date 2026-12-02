/**
 * What the orders of one run of RXN's own TWAP filled, by their own ids (`cloid`), as the venue's fills say it — and the
 * run's own count set beside them. The executor in the tab keeps no sums of its own: the coins, the average and the fees
 * of a run are counted here, the same way on Hyperliquid and on the paper account.
 *
 * - **Every perp dex** (`parseRunFills`): a fill of Hyperliquid's own perps («ETH») and of a HIP-3 dex («xyz:TSLA») both
 *   count. A fill whose fee is paid in another token than USDC still counts its coins and its price — what filled is never
 *   left out for its fee — and the fees are then said as not whole (`feesWhole`).
 * - **Coins before prices** (`childrenFilled`): an order the venue answered as filled without its average price — the
 *   answer lost and the order found by its id — still counts its coins: a run that left them out would buy them again.
 *   Until a fill says its price, it is valued at the order's own limit, the worst it could have filled at.
 * - **The venue's fills are the truth once read**: an order they show more of than the run counted is counted as they show
 *   it; where they show all of it, their average stands for the run's.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** One order's fills, summed: coins and what they cost. */
export type KeyFills = Readonly<{ coins: number; cost: number }>;

export type RunFills = Readonly<{
  /** By the order's id, lowercased. */
  byKey: Readonly<Record<string, KeyFills>>;
  coins: number;
  averagePrice: number | null;
  /** Hyperliquid's fee and RXN's together, in dollars; RXN's part of them apart. */
  feesUsd: number;
  builderUsd: number;
  /** False when a fill's fee was paid in another token: `feesUsd` then leaves it out. */
  feesWhole: boolean;
}>;

/** One fill as the run counts it; `fee` — the whole fee with RXN's inside, null when not in dollars. */
export type RunFill = Readonly<{ key: string; size: number; price: number; fee: number | null; builderFee: number }>;

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
/** A perp's coin: Hyperliquid's own («ETH») or a HIP-3 dex's («xyz:TSLA»); never spot («@107», «PURR/USDC»). */
const PERP = /^(?:[a-z0-9]{1,16}:)?[^:/@\s]+$/;

/** The fills of `keys` among the account's fills as `userFillsByTime` answers them; null when the answer is not a list. */
export function parseRunFills(body: unknown, keys: readonly string[]): readonly RunFill[] | null {
  if (!Array.isArray(body)) return null;
  const mine = new Set(keys.map((k) => k.toLowerCase()));
  const out: RunFill[] = [];
  for (const raw of body) {
    const f = record(raw);
    const key = typeof f?.cloid === "string" ? f.cloid.toLowerCase() : null;
    if (!f || !key || !mine.has(key) || typeof f.coin !== "string" || !PERP.test(f.coin)) continue;
    const size = num(f.sz);
    const price = num(f.px);
    if (!positive(size) || !positive(price)) continue;
    const inDollars = typeof f.feeToken !== "string" || f.feeToken === "USDC";
    out.push({ key, size, price, fee: inDollars ? (num(f.fee) ?? 0) : null, builderFee: inDollars ? (num(f.builderFee) ?? 0) : 0 });
  }
  return out;
}

/** What a run's fills add up to: by order, in all, their average and their fees. */
export function runFills(fills: readonly RunFill[]): RunFills {
  const byKey: Record<string, { coins: number; cost: number }> = {};
  let coins = 0;
  let cost = 0;
  let feesUsd = 0;
  let builderUsd = 0;
  let feesWhole = true;
  for (const fill of fills) {
    if (!positive(fill.size) || !positive(fill.price)) continue;
    const key = fill.key.toLowerCase();
    const kept = (byKey[key] ??= { coins: 0, cost: 0 });
    kept.coins += fill.size;
    kept.cost += fill.size * fill.price;
    coins += fill.size;
    cost += fill.size * fill.price;
    if (fill.fee === null || !Number.isFinite(fill.fee)) feesWhole = false;
    else feesUsd += fill.fee;
    builderUsd += Number.isFinite(fill.builderFee) ? fill.builderFee : 0;
  }
  return { byKey, coins, averagePrice: coins > 0 ? cost / coins : null, feesUsd, builderUsd, feesWhole };
}

/** One order of a run as the run counted it: its coins, its average (null — not said), the worst price it could fill at. */
export type ChildCount = Readonly<{ key: string | null; filled: number; price: number | null; limit: number | null }>;

export type ChildrenFilled = Readonly<{
  /** Each order's coins and price after the venue's fills are set beside them, in the order given. */
  children: readonly Readonly<{ filled: number; price: number | null }>[];
  coins: number;
  /** Their average: each order at its price, or at its limit while its price is not said. */
  averagePrice: number | null;
  /** Coins whose price no answer or fill has said yet. */
  unpriced: number;
}>;

/**
 * A run's orders counted: its own answers, the venue's fills over them where read (`venue`, by id). Half a lot of
 * `szDecimals` is the room a float leaves between two counts of the same fill.
 */
export function childrenFilled(children: readonly ChildCount[], venue: Readonly<Record<string, KeyFills>> | null, szDecimals: number): ChildrenFilled {
  const room = 10 ** -szDecimals / 2;
  let coins = 0;
  let cost = 0;
  let unpriced = 0;
  let valued = 0;
  const out = children.map((child) => {
    const own = positive(child.filled) ? child.filled : 0;
    const read = child.key && venue ? venue[child.key.toLowerCase()] : undefined;
    let filled = own;
    let price = own > 0 && positive(child.price) ? child.price : null;
    if (read && positive(read.coins) && read.coins >= own - room) {
      filled = Math.max(own, read.coins);
      price = read.cost / read.coins;
    }
    if (filled > 0) {
      coins += filled;
      const at = price ?? (positive(child.limit) ? child.limit : null);
      if (price === null) unpriced += filled;
      if (at !== null) {
        cost += filled * at;
        valued += filled;
      }
    }
    return { filled, price: filled > 0 ? price : null };
  });
  return { children: out, coins, averagePrice: valued > 0 ? cost / valued : null, unpriced };
}
