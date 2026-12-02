/**
 * The order book of Futures: Hyperliquid's `l2Book` as a
 * price ladder — the asks above, the spread, the bids below — with what a
 * trader reads beside each price: the depth so far, the person's own orders,
 * what traded there, and where the mark, the oracle, the breakeven, the
 * liquidation, TP and SL stand.
 *
 * What Hyperliquid gives, as documented and as it answered on 2026-10-10:
 * - at most 20 levels a side (`l2Book`), whatever the grouping — so the
 *   ladder says how many it sees and never invents a row the venue did not
 *   give;
 * - a wider view only by a coarser step: `nSigFigs` 2–5 rounds every price to
 *   that many significant figures, and at 5 `mantissa` 2 or 5 doubles or
 *   quintuples the step. Bids round down, asks up, so the sides never cross;
 * - the socket's whole book (`l2Book`) comes about every 5.4 s, while the best
 *   bid and ask with their sizes (`bbo`) come every block, ≈ 20 a second
 *   (measured on 2026-10-11 against the live venue: three sockets, 30 s, the
 *   same for BTC, ETH at five figures and SOL at four). So the ladder's top is
 *   the `bbo`'s and its depth the last whole book's (`withBbo`), and the
 *   book's own age is said, not hidden;
 * - a book message does not say at which grouping it was asked, so one tab
 *   keeps one grouping per market (`app/arc/workspace/futures/book/store.ts`),
 *   and a message whose prices do not fall on the grouping's step is not
 *   this grouping's (`fitsGrouping`).
 *
 * Pure: no DOM, no socket. Relative imports only: `node --test` imports this
 * module directly.
 */

import { pnlAt, priceStep } from "./chart-trading.ts";
import type { PerpTrade } from "./seconds.ts";

/** How many levels a side Hyperliquid's book gives — at any grouping. */
export const BOOK_DEPTH = 20;

export type BookLevel = Readonly<{ price: number; size: number; orders: number }>;
export type Book = Readonly<{ coin: string; time: number; bids: readonly BookLevel[]; asks: readonly BookLevel[] }>;

const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const positive = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

function levelsOf(raw: unknown): BookLevel[] {
  if (!Array.isArray(raw)) return [];
  const out: BookLevel[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const price = num(row.px);
    const size = num(row.sz);
    if (!positive(price) || !positive(size)) continue;
    out.push({ price, size, orders: Math.max(0, Math.floor(num(row.n) ?? 0)) });
  }
  return out;
}

/** A `l2Book` message: `{ coin, time, levels: [bids, asks] }`; null when it is not one. Bids best first (highest), asks best first (lowest). */
export function parseBook(data: unknown): Book | null {
  if (!data || typeof data !== "object") return null;
  const item = data as Record<string, unknown>;
  if (typeof item.coin !== "string" || !Array.isArray(item.levels) || item.levels.length !== 2) return null;
  const bids = levelsOf(item.levels[0]).sort((a, b) => b.price - a.price).slice(0, BOOK_DEPTH);
  const asks = levelsOf(item.levels[1]).sort((a, b) => a.price - b.price).slice(0, BOOK_DEPTH);
  /* A crossed book is not a book: it is a message out of its time. */
  if (bids.length && asks.length && bids[0].price >= asks[0].price) return null;
  return { coin: item.coin, time: num(item.time) ?? 0, bids, asks };
}

/* ---------------------------------------------------------------- top -- */

export type Bbo = Readonly<{ coin: string; time: number; bid: BookLevel | null; ask: BookLevel | null }>;

/** A `bbo` message: `{ coin, time, bbo: [bid | null, ask | null] }`; null when it is not one. */
export function parseBbo(data: unknown): Bbo | null {
  if (!data || typeof data !== "object") return null;
  const item = data as Record<string, unknown>;
  if (typeof item.coin !== "string" || !Array.isArray(item.bbo) || item.bbo.length !== 2) return null;
  const [bid] = levelsOf([item.bbo[0]]);
  const [ask] = levelsOf([item.bbo[1]]);
  if (bid && ask && bid.price >= ask.price) return null;
  return { coin: item.coin, time: num(item.time) ?? 0, bid: bid ?? null, ask: ask ?? null };
}

/**
 * The last whole book with a newer top: levels the new best prices have
 * passed are gone, and the best level is the top's — its size too at the
 * venue's own step; at a coarser step the top only clears what it passed (a
 * grouped level holds more than the best price alone). An older top changes
 * nothing.
 */
export function withBbo(book: Book, top: Bbo | null, step: number | ((price: number) => number), grouped: boolean): Book {
  if (!top || top.coin !== book.coin || top.time < book.time) return book;
  /* The venue groups level by level: a price is rounded with its own step (it changes across a power of ten). */
  const stepAt = (price: number) => (typeof step === "function" ? step(price) : step);
  const bucket = (price: number, side: "bid" | "ask") => {
    const s = stepAt(price);
    return grouped && s > 0 ? clean((side === "bid" ? Math.floor(price / s + 1e-9) : Math.ceil(price / s - 1e-9)) * s) : price;
  };
  let bids = book.bids;
  let asks = book.asks;
  if (top.bid) {
    const best = bucket(top.bid.price, "bid");
    const rest = bids.filter((level) => level.price < best - 1e-12);
    const same = bids.find((level) => Math.abs(level.price - best) <= Math.max(1, best) * 1e-12);
    bids = [grouped ? (same ?? { ...top.bid, price: best }) : top.bid, ...rest].slice(0, BOOK_DEPTH);
  }
  if (top.ask) {
    const best = bucket(top.ask.price, "ask");
    const rest = asks.filter((level) => level.price > best + 1e-12);
    const same = asks.find((level) => Math.abs(level.price - best) <= Math.max(1, best) * 1e-12);
    asks = [grouped ? (same ?? { ...top.ask, price: best }) : top.ask, ...rest].slice(0, BOOK_DEPTH);
  }
  /* The top is newer than the depth: a side's level the other side's new best has passed is gone too. */
  if (top.bid) asks = asks.filter((level) => level.price > (top.bid as BookLevel).price);
  if (top.ask) bids = bids.filter((level) => level.price < (top.ask as BookLevel).price);
  return { coin: book.coin, time: top.time, bids, asks };
}

/* ----------------------------------------------------------- grouping -- */

/** The groupings the venue offers, finest first: its own step, then five significant figures (×1, ×2, ×5), four, three, two. */
export const GROUPINGS = ["full", "5", "5x2", "5x5", "4", "3", "2"] as const;
export type GroupingId = (typeof GROUPINGS)[number];

export function isGroupingId(value: unknown): value is GroupingId {
  return typeof value === "string" && (GROUPINGS as readonly string[]).includes(value);
}

/** The grouping as the subscription asks for it. */
export function groupingWire(id: GroupingId): Readonly<{ nSigFigs: number | null; mantissa: number | null }> {
  switch (id) {
    case "full":
      return { nSigFigs: null, mantissa: null };
    case "5x2":
      return { nSigFigs: 5, mantissa: 2 };
    case "5x5":
      return { nSigFigs: 5, mantissa: 5 };
    default:
      return { nSigFigs: Number(id), mantissa: null };
  }
}

const clean = (value: number) => Number(value.toPrecision(12));

/** The step between the levels of a grouping at this price: never finer than the market's own price step. */
export function groupStep(price: number, id: GroupingId, szDecimals: number): number {
  const native = priceStep(price, szDecimals);
  if (id === "full" || !positive(price)) return native;
  const { nSigFigs, mantissa } = groupingWire(id);
  const sig = clean(10 ** (Math.floor(Math.log10(price)) - (nSigFigs ?? 5) + 1) * (mantissa ?? 1));
  return Math.max(native, sig);
}

export type Grouping = Readonly<{ id: GroupingId; step: number }>;

/** The groupings that differ at this price, finest first: two ids giving the same step are one choice (the finer-asked kept). */
export function groupingsAt(price: number | null, szDecimals: number | null): readonly Grouping[] {
  if (!positive(price) || szDecimals === null) return [{ id: "full", step: 0 }];
  const out: Grouping[] = [];
  for (const id of GROUPINGS) {
    const step = groupStep(price, id, szDecimals);
    if (!out.some((entry) => Math.abs(entry.step - step) <= step * 1e-9)) out.push({ id, step });
  }
  return out.sort((a, b) => a.step - b.step);
}

const onStep = (price: number, step: number) => {
  if (!(step > 0)) return true;
  const ratio = price / step;
  return Math.abs(ratio - Math.round(ratio)) < 1e-6 * Math.max(1, Math.abs(ratio));
};

/** Whether every price of a book falls on the grouping's step — what tells a message of this grouping from one asked before it. */
export function fitsGrouping(book: Book, id: GroupingId, szDecimals: number): boolean {
  if (id === "full") return true;
  for (const level of [...book.bids, ...book.asks]) if (!onStep(level.price, groupStep(level.price, id, szDecimals))) return false;
  return true;
}

/** The decimals a price of this step is written with. */
export function stepDecimals(step: number): number {
  if (!(step > 0) || step >= 1) return 0;
  return Math.min(8, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
}

/* ------------------------------------------------------------- ladder -- */

export type LadderRow = Readonly<{
  kind: "ask" | "bid" | "spread";
  /** The level's price; the spread row's — the middle of the book. */
  price: number;
  size: number;
  orders: number;
  /** Coins from the best price of its side out to this level, this one included. */
  cum: number;
  cumUsd: number;
  /** A level far larger than the book around it: `bigFactor` times the median level or more. */
  big: boolean;
}>;

export type Ladder = Readonly<{
  coin: string;
  time: number;
  /** Top to bottom: the asks highest first, the spread, the bids best first. */
  rows: readonly LadderRow[];
  spreadIndex: number;
  bestBid: number | null;
  bestAsk: number | null;
  mid: number | null;
  spread: number | null;
  /** The spread as a fraction of the middle. */
  spreadShare: number | null;
  /** The deepest side's whole depth in coins: what a depth bar is measured against. */
  maxCum: number;
  maxSize: number;
  levels: Readonly<{ bids: number; asks: number }>;
}>;

/**
 * The ladder of a book. `bigFactor` 0 — no level is called big. `top` — the venue's own best prices when newer than
 * the book: at a coarser step the rows are buckets, but the best bid and ask, the spread and the middle are the real
 * ones.
 */
export function buildLadder(book: Book, bigFactor = 5, top: Bbo | null = null): Ladder {
  const sizes = [...book.bids, ...book.asks].map((level) => level.size).sort((a, b) => a - b);
  const median = sizes.length ? (sizes.length % 2 ? sizes[(sizes.length - 1) / 2] : (sizes[sizes.length / 2 - 1] + sizes[sizes.length / 2]) / 2) : 0;
  const big = (size: number) => bigFactor > 0 && sizes.length >= 6 && median > 0 && size >= bigFactor * median;
  const side = (levels: readonly BookLevel[], kind: "ask" | "bid") => {
    let cum = 0;
    let cumUsd = 0;
    return levels.map((level): LadderRow => {
      cum += level.size;
      cumUsd += level.size * level.price;
      return { kind, price: level.price, size: level.size, orders: level.orders, cum, cumUsd, big: big(level.size) };
    });
  };
  const asks = side(book.asks, "ask").reverse();
  const bids = side(book.bids, "bid");
  const bestBid = top?.bid?.price ?? book.bids[0]?.price ?? null;
  const bestAsk = top?.ask?.price ?? book.asks[0]?.price ?? null;
  const mid = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : (bestBid ?? bestAsk);
  const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
  const spreadRow: LadderRow = { kind: "spread", price: mid ?? 0, size: 0, orders: 0, cum: 0, cumUsd: 0, big: false };
  return {
    coin: book.coin,
    time: book.time,
    rows: [...asks, spreadRow, ...bids],
    spreadIndex: asks.length,
    bestBid,
    bestAsk,
    mid,
    spread,
    spreadShare: spread !== null && mid ? spread / mid : null,
    maxCum: Math.max(asks[0]?.cum ?? 0, bids.at(-1)?.cum ?? 0),
    maxSize: sizes.at(-1) ?? 0,
    levels: { bids: book.bids.length, asks: book.asks.length },
  };
}

/**
 * Where a price stands on the ladder, in rows from its top (a row's centre is
 * its index + 0.5): between two levels — in proportion; past the last level a
 * side gives (more than one step beyond) — off the ladder, above or below.
 */
export function ladderPlace(ladder: Ladder, price: number, step: number): number | "above" | "below" {
  const rows = ladder.rows;
  if (!positive(price) || rows.length <= 1) return price > (ladder.mid ?? 0) ? "above" : "below";
  const top = rows[0];
  const bottom = rows[rows.length - 1];
  const slack = step > 0 ? step : 0;
  if (price > top.price) return price - top.price <= slack ? 0.5 - Math.min(0.5, (price - top.price) / (slack || 1) / 2) : "above";
  if (price < bottom.price) return bottom.price - price <= slack ? rows.length - 0.5 + Math.min(0.5, (bottom.price - price) / (slack || 1) / 2) : "below";
  for (let i = 0; i < rows.length - 1; i += 1) {
    const high = rows[i].price;
    const low = rows[i + 1].price;
    if (price <= high && price >= low) return high === low ? i + 1 : i + 0.5 + (high - price) / (high - low);
  }
  return rows.length - 0.5;
}

/** The row a price falls into — the level of its side whose bucket holds it — or off the ladder. */
export function ladderRow(ladder: Ladder, price: number, step: number): number | "above" | "below" {
  const place = ladderPlace(ladder, price, step);
  if (typeof place !== "number") return place;
  const index = Math.min(ladder.rows.length - 1, Math.max(0, Math.floor(place)));
  return index;
}

/* ------------------------------------------------- what the person has -- */

export type MineAtRow = Readonly<{ buy: number; sell: number; count: number; /** Hyperliquid's ids of the orders on the row, when given: what a drag moves and a click cancels. */ oids: readonly number[] }>;

/**
 * The person's resting limit orders on the ladder: their sizes on the row of
 * their level (a buy rounds down to its bucket, a sell up — as the venue
 * groups them), and how many rest beyond what the ladder shows.
 */
export function mineOnLadder(
  ladder: Ladder,
  orders: readonly Readonly<{ price: number; side: "buy" | "sell"; size: number; oid?: number | null }>[],
  step: number,
): Readonly<{ rows: ReadonlyMap<number, MineAtRow>; above: number; below: number }> {
  const rows = new Map<number, MineAtRow>();
  let above = 0;
  let below = 0;
  for (const order of orders) {
    if (!positive(order.price) || !positive(order.size)) continue;
    const bucket = step > 0 ? clean((order.side === "buy" ? Math.floor(order.price / step + 1e-9) : Math.ceil(order.price / step - 1e-9)) * step) : order.price;
    let index = ladder.rows.findIndex((row) => row.kind !== "spread" && Math.abs(row.price - bucket) <= Math.max(step, bucket) * 1e-9);
    if (index < 0) {
      const place = ladderRow(ladder, bucket, step);
      if (place === "above") {
        above += 1;
        continue;
      }
      if (place === "below") {
        below += 1;
        continue;
      }
      index = place;
    }
    /* An order in the gap beside the spread stands on its side's best row, never on the spread. */
    if (ladder.rows[index]?.kind === "spread") index = order.side === "buy" ? Math.min(ladder.rows.length - 1, index + 1) : Math.max(0, index - 1);
    const seen = rows.get(index) ?? { buy: 0, sell: 0, count: 0, oids: [] };
    const oids = typeof order.oid === "number" ? [...seen.oids, order.oid] : seen.oids;
    rows.set(index, { buy: seen.buy + (order.side === "buy" ? order.size : 0), sell: seen.sell + (order.side === "sell" ? order.size : 0), count: seen.count + 1, oids });
  }
  return { rows, above, below };
}

/** What closing the whole position at a row's price would make or lose after the closing fee and the funding paid so far (as the breakeven counts it). */
export function pnlAtRow(position: Readonly<{ size: number; entry: number | null; fundingPaid?: number | null }> | null, price: number, exitRate: number): number | null {
  if (!position || position.size === 0) return null;
  const pnl = pnlAt(position, price, Math.abs(position.size), exitRate);
  return pnl === null ? null : pnl - (position.fundingPaid ?? 0);
}

/* -------------------------------------------------- clusters and delta -- */

export type Cluster = Readonly<{ buy: number; sell: number }>;

/** The key of a price at a step: what a trade and a level of the same price share. */
export const stepKey = (price: number, step: number) => (step > 0 ? Math.round(price / step) : price);

/**
 * What traded at each level since `from` (ms): bought and sold coins, on the row whose bucket holds the price —
 * at or below the middle a bid's bucket (rounded down), above it an ask's (rounded up), as the venue groups levels.
 */
export function clustersSince(trades: readonly PerpTrade[], from: number, step: number, mid: number | null = null): ReadonlyMap<number, Cluster> {
  const out = new Map<number, { buy: number; sell: number }>();
  for (let i = trades.length - 1; i >= 0; i -= 1) {
    const trade = trades[i];
    if (trade.time < from) break;
    const bucket = step > 0 ? (mid !== null && trade.price > mid ? Math.ceil(trade.price / step - 1e-9) : Math.floor(trade.price / step + 1e-9)) * step : trade.price;
    const key = stepKey(bucket, step);
    const seen = out.get(key) ?? { buy: 0, sell: 0 };
    if (trade.side === "buy") seen.buy += trade.size;
    else seen.sell += trade.size;
    out.set(key, seen);
  }
  return out;
}

/* ------------------------------------------------------------ settings -- */

/** The columns beside the price a person may turn on or off; the price and the size are always there. */
export const BOOK_COLUMNS = ["mine", "total", "cluster", "delta", "pnl"] as const;
export type BookColumn = (typeof BOOK_COLUMNS)[number];

export const BIG_FACTORS = [0, 3, 5, 10] as const;
/** A row's height in px: dense, standard, roomy. */
export const ROW_HEIGHTS = [18, 22, 26] as const;
/* Heights kept before the dense row came: each reads as the one that took its place. */
const ROW_HEIGHT_BEFORE: Readonly<Record<number, (typeof ROW_HEIGHTS)[number]>> = { 32: 26 };
/** The window of the clusters and the delta, in seconds. */
export const CLUSTER_WINDOWS = [60, 300, 900] as const;

export type BookSettings = Readonly<{
  columns: Readonly<Record<BookColumn, boolean>>;
  units: "coin" | "usd";
  big: (typeof BIG_FACTORS)[number];
  rowHeight: (typeof ROW_HEIGHTS)[number];
  window: (typeof CLUSTER_WINDOWS)[number];
  /** The ladder keeps the spread in the middle as prices move; off — the rows stand still until «Centre». */
  center: boolean;
}>;

export const BOOK_DEFAULTS: BookSettings = {
  columns: { mine: true, total: true, cluster: false, delta: false, pnl: true },
  units: "coin",
  big: 5,
  rowHeight: 22,
  window: 300,
  center: true,
};

const oneOf = <T extends number | string>(list: readonly T[], value: unknown, fallback: T): T => ((list as readonly unknown[]).includes(value) ? (value as T) : fallback);

/** What a browser kept of the book's settings, checked: anything unknown takes the default. */
export function sanitizeBookSettings(raw: unknown): BookSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const columns = value.columns && typeof value.columns === "object" ? (value.columns as Record<string, unknown>) : {};
  return {
    columns: Object.fromEntries(BOOK_COLUMNS.map((column) => [column, typeof columns[column] === "boolean" ? columns[column] : BOOK_DEFAULTS.columns[column]])) as Record<BookColumn, boolean>,
    units: value.units === "usd" ? "usd" : "coin",
    big: oneOf(BIG_FACTORS, value.big, BOOK_DEFAULTS.big),
    rowHeight: oneOf(ROW_HEIGHTS, typeof value.rowHeight === "number" ? (ROW_HEIGHT_BEFORE[value.rowHeight] ?? value.rowHeight) : value.rowHeight, BOOK_DEFAULTS.rowHeight),
    window: oneOf(CLUSTER_WINDOWS, value.window, BOOK_DEFAULTS.window),
    center: typeof value.center === "boolean" ? value.center : BOOK_DEFAULTS.center,
  };
}

/* ------------------------------------------------------------- markers -- */

export type MarkerKind = "mark" | "oracle" | "breakeven" | "liquidation" | "tp" | "sl" | "stop" | "trailing" | "entry";

export type Marker = Readonly<{ kind: MarkerKind; price: number }>;

/** The order the ladder draws markers in, and keeps when two share a row: the most urgent first. */
export const MARKER_ORDER: readonly MarkerKind[] = ["liquidation", "sl", "stop", "trailing", "tp", "breakeven", "entry", "mark", "oracle"];

export function sortMarkers(markers: readonly Marker[]): Marker[] {
  return [...markers].filter((marker) => positive(marker.price)).sort((a, b) => MARKER_ORDER.indexOf(a.kind) - MARKER_ORDER.indexOf(b.kind));
}
