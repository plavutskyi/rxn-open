/**
 * Elysium's traders by their real trades: who traded, how much, and what their round trips left them — from
 * the swaps a source lists in Elysium's busiest pools, nothing estimated, nothing filled in.
 *
 * - **A trader is the address that sent the swap** (the transaction's `from`): a wallet, or a bot's. Addresses that
 *   send swaps for others — a bridge's solver, a router — are not traders (`exclude`): their swaps are left out.
 * - **One transaction is one trade**: a swap routed through two pools is listed by the source once in each; its
 *   dollars are counted once (its largest leg) and it is one trade. Each leg still counts for its own token's round
 *   trip — it bought or sold that token.
 * - **Volume** is the dollars of every swap, as the source priced each at its moment; **trades** — how many
 *   transactions; buys and sells — the legs, apart.
 * - **Realized** is what the round trips within the window left: for each token a trader both bought and sold there, the
 *   amount sold back (at most what was bought) at its average sale price less its average purchase price. A token only
 *   bought, or only sold, in the window has no round trip — what is still held is not counted, and a trader with no
 *   round trip has no realized figure (null), never a zero. Fees beyond the pool's price are not known here.
 * - **One window for every pool** (`windowFrom`): a source lists each pool's last swaps up to a cap, so a busy pool's
 *   list reaches less far back than a quiet one's. The board starts where the shortest capped list starts and leaves
 *   out every swap before it, in every pool — no pool is counted over a longer span than another; the window is said
 *   with the board.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type BoardTrade = Readonly<{
  /** The source's id of the swap: one swap is counted once. */
  id: string;
  /** The transaction's hash: the legs of one routed swap share it; null — not given (the swap is its own transaction). */
  tx?: string | null;
  trader: string;
  pool: string;
  /** The token traded against the pool's quote — the base the source names. */
  token: string;
  kind: "buy" | "sell";
  /** How much of the token changed hands. */
  tokenAmount: number;
  /** The swap's dollars, as the source priced it. */
  usd: number;
  /** When it was made (ms). */
  at: number;
}>;

export type BoardRow = Readonly<{
  trader: string;
  volumeUsd: number;
  trades: number;
  buys: number;
  sells: number;
  /** How many tokens the trader traded. */
  tokens: number;
  /** What the round trips within the window left, in dollars; null — none. */
  realizedUsd: number | null;
  /** How many tokens the trader both bought and sold in the window. */
  roundTrips: number;
  lastAt: number;
}>;

export type Board = Readonly<{
  rows: readonly BoardRow[];
  /** Every trader read, not only the rows shown. */
  traders: number;
  trades: number;
  volumeUsd: number;
  pools: number;
  /** The oldest and newest swap read (ms); null — none. */
  from: number | null;
  to: number | null;
}>;

export type BoardOrder = "volume" | "realized";

const cents = (x: number) => Math.round(x * 100) / 100;

/**
 * Where the board's window starts: each pool's oldest swap read and how many were read; a pool whose list reached
 * `cap` was cut by the source, and the window starts at the latest of those cut lists' oldest swaps. Null — no list was
 * cut: everything read is in the window.
 */
export function windowFrom(pools: readonly Readonly<{ read: number; oldest: number | null }>[], cap: number): number | null {
  const cut = pools.filter((p) => p.read >= cap && p.oldest !== null).map((p) => p.oldest as number);
  return cut.length > 0 ? Math.max(...cut) : null;
}
const usable = (t: BoardTrade) => Number.isFinite(t.usd) && t.usd > 0 && Number.isFinite(t.tokenAmount) && t.tokenAmount > 0 && Number.isFinite(t.at) && t.trader.length > 0;

/** The realized result of one token's buys and sells in the window: null without both. */
export function roundTrip(side: Readonly<{ boughtQty: number; boughtUsd: number; soldQty: number; soldUsd: number }>): number | null {
  if (side.boughtQty <= 0 || side.soldQty <= 0) return null;
  const matched = Math.min(side.boughtQty, side.soldQty);
  return side.soldUsd * (matched / side.soldQty) - side.boughtUsd * (matched / side.boughtQty);
}

/** The board: every trader's figures, ordered by volume or by realized (none last), the first `limit` of them. */
export function traderBoard(trades: readonly BoardTrade[], options: Readonly<{ by?: BoardOrder; limit?: number; exclude?: readonly string[]; from?: number | null }> = {}): Board {
  const seen = new Set<string>();
  const kept: BoardTrade[] = [];
  const exclude = new Set((options.exclude ?? []).map((a) => a.toLowerCase()));
  const from = options.from ?? null;
  for (const t of trades) {
    if (seen.has(t.id) || !usable(t) || exclude.has(t.trader.toLowerCase()) || (from !== null && t.at < from)) continue;
    seen.add(t.id);
    kept.push(t);
  }
  /* The legs of one transaction: its dollars once — the largest leg — and one trade. */
  const txOf = (t: BoardTrade) => (t.tx ? `${t.tx.toLowerCase()}|${t.trader.toLowerCase()}` : `id|${t.id}`);
  const legs = new Map<string, number>();
  for (const t of kept) legs.set(txOf(t), Math.max(legs.get(txOf(t)) ?? 0, t.usd));
  type Side = { boughtQty: number; boughtUsd: number; soldQty: number; soldUsd: number };
  const byTrader = new Map<string, { volume: number; txs: Set<string>; buys: number; sells: number; lastAt: number; tokens: Map<string, Side> }>();
  for (const t of kept) {
    const trader = t.trader.toLowerCase();
    const row = byTrader.get(trader) ?? { volume: 0, txs: new Set<string>(), buys: 0, sells: 0, lastAt: 0, tokens: new Map<string, Side>() };
    const tx = txOf(t);
    if (!row.txs.has(tx)) {
      row.txs.add(tx);
      row.volume += legs.get(tx) ?? t.usd;
    }
    row.lastAt = Math.max(row.lastAt, t.at);
    const token = t.token.toLowerCase();
    const side = row.tokens.get(token) ?? { boughtQty: 0, boughtUsd: 0, soldQty: 0, soldUsd: 0 };
    if (t.kind === "buy") {
      row.buys += 1;
      side.boughtQty += t.tokenAmount;
      side.boughtUsd += t.usd;
    } else {
      row.sells += 1;
      side.soldQty += t.tokenAmount;
      side.soldUsd += t.usd;
    }
    row.tokens.set(token, side);
    byTrader.set(trader, row);
  }
  const rows: BoardRow[] = [...byTrader.entries()].map(([trader, r]) => {
    const trips = [...r.tokens.values()].map(roundTrip).filter((x): x is number => x !== null);
    return {
      trader,
      volumeUsd: cents(r.volume),
      trades: r.txs.size,
      buys: r.buys,
      sells: r.sells,
      tokens: r.tokens.size,
      realizedUsd: trips.length > 0 ? cents(trips.reduce((s, x) => s + x, 0)) : null,
      roundTrips: trips.length,
      lastAt: r.lastAt,
    };
  });
  const by = options.by ?? "volume";
  rows.sort((a, b) => {
    if (by === "realized") {
      if (a.realizedUsd === null || b.realizedUsd === null) return a.realizedUsd === null ? (b.realizedUsd === null ? b.volumeUsd - a.volumeUsd : 1) : -1;
      if (b.realizedUsd !== a.realizedUsd) return b.realizedUsd - a.realizedUsd;
    }
    return b.volumeUsd - a.volumeUsd || b.trades - a.trades || a.trader.localeCompare(b.trader);
  });
  const times = kept.map((t) => t.at);
  return {
    rows: rows.slice(0, Math.max(0, options.limit ?? rows.length)),
    traders: rows.length,
    trades: legs.size,
    volumeUsd: cents([...legs.values()].reduce((s, x) => s + x, 0)),
    pools: new Set(kept.map((t) => t.pool.toLowerCase())).size,
    from: times.length > 0 ? Math.min(...times) : null,
    to: times.length > 0 ? Math.max(...times) : null,
  };
}
