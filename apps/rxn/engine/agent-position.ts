/**
 * An agent's own part of a position on a shared account: what its orders opened, at its own average entry —
 * never the account's. Hyperliquid's `closedPnl` is counted from the average entry of the whole position: on an account
 * where the person holds 1 BTC from $50 000 and the agent buys 0.1 at $100 000, closing everything gives the agent's
 * order a closed PnL from ≈ $54 500. Here the agent's part is its own 0.1 from $100 000, and an order of the agent that
 * closes more than its part closes the rest of the person's — for nothing to the agent.
 *
 * - **ownFill** — an order of the agent: adds to its part at a new average entry, or closes its part (the PnL from its
 *   own entry), then whatever more it traded closes the person's part, and only past the account's zero opens a new part
 *   of the agent on the other side, at the fill's price;
 * - **closeShare** — a fill without its tag (a close by hand, a stop, the Guard, a liquidation) that closed `qty` of its
 *   part: the PnL from its own entry;
 * - **markOf** — what its open part is worth against a price now.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** The agent's part of one market's position: signed size in coins, its own average entry, and whether a counted run opened it. */
export type Lot = Readonly<{ q: number; entry: number; counted: boolean }>;

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);
/** What floating point leaves of a whole close. */
const gone = (q: number, of: number) => Math.abs(q) <= 1e-9 * Math.max(1, Math.abs(of));

export type OwnFill = Readonly<{
  /** Its part after the order; null — none left. */
  lot: Lot | null;
  /** Of its own part, how much the order closed, and the PnL of that close from its own entry (dollars, signed). */
  closed: number;
  pnl: number;
}>;

/**
 * An order of the agent of `d` coins (bought above zero) at `px`, on an account whose position before it was `before`
 * (signed; null when Hyperliquid did not say — then the agent's part is taken as all of it). `counted` — the order is
 * inside a counted run: a part it opens or adds to is the run's.
 */
export function ownFill(lot: Lot | null | undefined, before: number | null, d: number, px: number, counted: boolean): OwnFill {
  const q = lot?.q ?? 0;
  if (!(px > 0) || !Number.isFinite(d) || d === 0) return { lot: lot ?? null, closed: 0, pnl: 0 };
  if (q === 0 || sign(d) === sign(q)) {
    const next = q + d;
    const entry = q === 0 ? px : (Math.abs(q) * (lot?.entry ?? px) + Math.abs(d) * px) / Math.abs(next);
    return { lot: { q: next, entry, counted: counted || (lot?.counted ?? false) }, closed: 0, pnl: 0 };
  }
  const closed = Math.min(Math.abs(d), Math.abs(q));
  const pnl = closed * (px - (lot?.entry ?? px)) * sign(q);
  const left = Math.abs(q) - closed;
  if (!gone(left, q)) return { lot: { q: sign(q) * left, entry: lot!.entry, counted: lot!.counted }, closed, pnl };
  // Past its own part: the person's part on the same side first, then — only past the account's zero — its new part.
  const rest = Math.abs(d) - closed;
  const persons = before !== null && sign(before) === sign(q) ? Math.max(0, Math.abs(before) - Math.abs(q)) : 0;
  const opens = rest - persons;
  return { lot: opens > 0 && !gone(opens, d) ? { q: sign(d) * opens, entry: px, counted } : null, closed, pnl };
}

/** A fill without its tag that closed `qty` (> 0) of the agent's part at `px`: what is left, and the PnL from its own entry. */
export function closeShare(lot: Lot, qty: number, px: number): Readonly<{ lot: Lot | null; pnl: number }> {
  const closed = Math.min(Math.abs(qty), Math.abs(lot.q));
  const pnl = closed * (px - lot.entry) * sign(lot.q);
  const left = Math.abs(lot.q) - closed;
  return { lot: gone(left, lot.q) ? null : { ...lot, q: sign(lot.q) * left }, pnl };
}

/** What the agent's open part is worth against `mid`: its PnL were it closed there, before fees (dollars, signed). */
export const markOf = (lot: Lot, mid: number): number => lot.q * (mid - lot.entry);

/** Its open part's value at `px`, in dollars: what it holds. */
export const notionalOf = (lot: Lot, px: number): number => Math.abs(lot.q) * px;
