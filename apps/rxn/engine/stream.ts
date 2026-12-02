/**
 * The stream overlay: what a trader's live stream shows of their own account — the open positions in percent,
 * the ladder of the market they trade and their latest trades — from Hyperliquid's public data of one address, read by
 * RXN's server (`lib/stream/live.ts`): the page that draws the overlay is handed this frame and never the address. One
 * switch, `hidden`, on unless the person turns it off: then the frame carries the market, the side and the percent —
 * no size, no dollars, no entry, no leverage, no wallet, and a trade's moment only to the minute, so a viewer cannot
 * match it to one trade in Hyperliquid's public tape; the account's resting orders mark their rows of the ladder by side
 * and how many, never their coins. Nothing hidden is in the frame at all, so what the overlay cannot draw it cannot
 * leak either.
 *
 * - **A position's percent** is its return on the margin at the entry (`returnOnMargin`): the move from the entry, signed
 *   by the side, times the leverage — at the freshest mark the server has, else Hyperliquid's own unrealised P/L. The
 *   figure the terminal's «Positions» shows (`lib/pnl.ts` `pnlPercent`, a test holds the two equal). Before fees.
 * - **A closed trade's percent** is the same return of the part the fill closed (`closedReturn`): its entry read back
 *   from the fill (`closedEntry`: the price less the P/L per coin, by side), on the leverage the position had while the
 *   server saw it open. A close whose leverage it never saw carries no percent rather than another kind of one.
 * - **The ladder** (`ladderOf`): the book's levels nearest the price on both sides, the depth of each as a share of the
 *   deepest shown (no sizes), the account's own orders on their prices and — with the switch off only — its entry, inside
 *   the ladder or an arrow above or below it. Its market (`ladderCoinOf`): of the open positions, the one traded last;
 *   with none, the market of the last trade.
 * - **A trade's row** has a key of its market, its moment as shown and its place among those — no order id, no exact
 *   moment behind the minute.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { PerpAccount, PerpFill, PerpOrder, PerpPosition } from "./info.ts";
import { fillsByOrder } from "./info.ts";

const finite = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value);
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/* ------------------------------------------------------------ percent -- */

/**
 * The return on the margin at the entry, in percent: the open P/L at `mark` over the notional at the entry divided by the
 * leverage — without a leverage, over the notional. Null when there is no position or no price to count it on.
 */
export function returnOnMargin(size: number, entry: number, mark: number, leverage: number | null): number | null {
  if (!finite(size) || size === 0 || !(entry > 0) || !(mark > 0)) return null;
  const notional = Math.abs(size) * entry;
  const base = leverage && leverage > 0 ? notional / leverage : notional;
  return (((mark - entry) * size) / base) * 100;
}

/** The same return from a P/L already counted (Hyperliquid's `unrealizedPnl`). */
export function returnOfPnl(size: number, entry: number, pnl: number, leverage: number | null): number | null {
  if (!finite(size) || size === 0 || !(entry > 0) || !finite(pnl)) return null;
  const notional = Math.abs(size) * entry;
  const base = leverage && leverage > 0 ? notional / leverage : notional;
  return (pnl / base) * 100;
}

/** The coins a fill closed: all of it, or — where it turned the position over — the part up to zero. */
export function closedSize(fill: PerpFill): number {
  const size = Math.abs(fill.size);
  return fill.startPosition !== null && Math.abs(fill.startPosition) > 0 ? Math.min(size, Math.abs(fill.startPosition)) : size;
}

/** Whether a fill took a position down: it sold a long or bought back a short. */
export function closes(fill: PerpFill): boolean {
  if (fill.startPosition !== null) return fill.startPosition !== 0 && (fill.startPosition > 0) === (fill.side === "sell");
  return /^close|>/i.test(fill.direction);
}

/**
 * The entry price of what a closing fill closed, read back from the fill: Hyperliquid counts its `closedPnl` as the move
 * from that entry times the coins closed — a sell closes a long (`px − entry`), a buy a short (`entry − px`).
 */
export function closedEntry(fill: PerpFill): number | null {
  if (!closes(fill) || !(fill.price > 0) || !finite(fill.closedPnl)) return null;
  const coins = closedSize(fill);
  if (!(coins > 0)) return null;
  const perCoin = fill.closedPnl / coins;
  const entry = fill.side === "sell" ? fill.price - perCoin : fill.price + perCoin;
  return entry > 0 ? entry : null;
}

/** A closing fill's return on the margin at its entry, in percent, before fees; null without the leverage it had. */
export function closedReturn(fill: PerpFill, leverage: number | null): number | null {
  if (!leverage || !(leverage > 0)) return null;
  const entry = closedEntry(fill);
  if (entry === null) return null;
  return returnOfPnl(closedSize(fill), entry, fill.closedPnl, leverage);
}

/* -------------------------------------------------------------- book -- */

export type StreamLevel = Readonly<{ price: number; size: number }>;
export type StreamBook = Readonly<{ coin: string; time: number; bids: readonly StreamLevel[]; asks: readonly StreamLevel[] }>;

const levels = (raw: unknown): StreamLevel[] | null => {
  if (!Array.isArray(raw)) return null;
  const out: StreamLevel[] = [];
  for (const entry of raw) {
    const level = record(entry);
    const price = num(level?.px);
    const size = num(level?.sz);
    if (price !== null && price > 0 && size !== null && size >= 0) out.push({ price, size });
  }
  return out;
};

/** A book as Hyperliquid's `l2Book` sends it — `{ coin, time, levels: [bids, asks] }` — bids highest first, asks lowest. */
export function parseStreamBook(data: unknown): StreamBook | null {
  const item = record(data);
  if (!item || typeof item.coin !== "string" || !Array.isArray(item.levels) || item.levels.length !== 2) return null;
  const bids = levels(item.levels[0]);
  const asks = levels(item.levels[1]);
  if (!bids || !asks) return null;
  return { coin: item.coin, time: num(item.time) ?? 0, bids: bids.sort((a, b) => b.price - a.price), asks: asks.sort((a, b) => a.price - b.price) };
}

/** The book's middle: between the best bid and the best ask; one side alone when the other is empty. */
export function bookMid(book: StreamBook | null): number | null {
  const bid = book?.bids[0]?.price;
  const ask = book?.asks[0]?.price;
  if (bid && ask) return (bid + ask) / 2;
  return bid ?? ask ?? null;
}

/* ------------------------------------------------------------- frame -- */

export type StreamSide = "long" | "short";

export type FramePosition = Readonly<{
  coin: string;
  side: StreamSide;
  /** Return on the margin at the entry, percent, before fees. */
  pct: number | null;
  /** The rest only with the switch off. */
  size: number | null;
  value: number | null;
  pnl: number | null;
  entry: number | null;
  leverage: number | null;
}>;

/** What a trade did: opened, added to or took down a position, or turned it over. */
export type TradeKind = "open" | "close" | "flip";

export type FrameTrade = Readonly<{
  /** The row's own: its market, its moment as shown and its place among those — never the order's id. */
  key: string;
  coin: string;
  kind: TradeKind;
  /** The side of the position it opened or closed: a sell that closes is a long's close. */
  side: StreamSide;
  /** When it filled: to the millisecond with the switch off, the start of its minute with it on. */
  time: number;
  /** A close's return on its margin (`closedReturn`); null for an open, or a close whose leverage is unknown. */
  pct: number | null;
  /** The rest only with the switch off. */
  price: number | null;
  size: number | null;
  pnl: number | null;
}>;

export type LadderRow = Readonly<{
  price: number;
  /** `ask` above the price, `bid` below; a row of the account's own between the levels has the side its price is on. */
  book: "bid" | "ask";
  /** The level's depth as a share of the deepest shown, 0…1 — no size. 0 for a row of the account's own off the book. */
  depth: number;
  /** The account's own orders at this price: their side, how many; their coins only with the switch off. */
  mine: Readonly<{ side: "buy" | "sell"; count: number; size: number | null }> | null;
  /** The row nearest the entry of the position held — with the switch off only. */
  entry: boolean;
}>;

export type FrameLadder = Readonly<{
  coin: string;
  mid: number | null;
  rows: readonly LadderRow[];
  /** The account's orders past the rows shown, how many above and below; where its entry is — with the switch off only. */
  above: number;
  below: number;
  entry: "above" | "below" | "in" | null;
}>;

export type StreamFrame = Readonly<{
  hidden: boolean;
  /** The wallet, short, only with the switch off. */
  address: string | null;
  positions: readonly FramePosition[];
  trades: readonly FrameTrade[];
  ladder: FrameLadder | null;
}>;

export type StreamInput = Readonly<{
  hidden: boolean;
  address: string;
  /** Every dex's account as last read; positions of all of them together. */
  accounts: readonly PerpAccount[];
  /** The freshest middle price of each coin the server has. */
  mids: Readonly<Record<string, number>>;
  /** Newest first, as kept. */
  fills: readonly PerpFill[];
  orders: readonly PerpOrder[];
  book: StreamBook | null;
  /** Each coin's leverage as the server last saw it on an open position. */
  leverages: Readonly<Record<string, number>>;
  /** How many trades and ladder rows a side the layout shows. */
  trades?: number;
  depth?: number;
}>;

/** A minute: with the switch on, a trade's moment is the start of its minute. */
export const STREAM_MINUTE = 60_000;
export const minuteOf = (time: number): number => Math.floor(time / STREAM_MINUTE) * STREAM_MINUTE;

/** The wallet as the overlay writes it, when it may: `0x1234…abcd`. */
export const shortWallet = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** Every open position across the dexes, the largest value first. */
export function positionsOf(accounts: readonly PerpAccount[]): PerpPosition[] {
  return accounts.flatMap((a) => a.positions).filter((p) => p.size !== 0).sort((a, b) => Math.abs(b.value ?? 0) - Math.abs(a.value ?? 0));
}

/** The ladder's market: of the open positions the one traded last, else the largest; with none, the market of the last trade. */
export function ladderCoinOf(positions: readonly PerpPosition[], fills: readonly PerpFill[]): string | null {
  if (positions.length) {
    const open = new Set(positions.map((p) => p.coin));
    const traded = fills.find((f) => open.has(f.coin));
    return traded ? traded.coin : positions[0]!.coin;
  }
  return fills[0]?.coin ?? null;
}

function framePosition(p: PerpPosition, mark: number | null, hidden: boolean): FramePosition {
  const leverage = p.leverage && p.leverage.value > 0 ? p.leverage.value : null;
  const live = mark !== null && mark > 0 && p.entry !== null && p.entry > 0;
  const pnl = live ? (mark - p.entry!) * p.size : p.pnl;
  const pct = live ? returnOnMargin(p.size, p.entry!, mark, leverage) : p.entry !== null && p.pnl !== null ? returnOfPnl(p.size, p.entry, p.pnl, leverage) : p.roe !== null ? p.roe * 100 : null;
  const side: StreamSide = p.size > 0 ? "long" : "short";
  if (hidden) return { coin: p.coin, side, pct, size: null, value: null, pnl: null, entry: null, leverage: null };
  const value = live ? Math.abs(p.size) * mark : p.value !== null ? Math.abs(p.value) : null;
  return { coin: p.coin, side, pct, size: Math.abs(p.size), value, pnl, entry: p.entry, leverage };
}

const kindOf = (fill: PerpFill): TradeKind => {
  if (!closes(fill)) return "open";
  return fill.startPosition !== null && Math.abs(fill.size) > Math.abs(fill.startPosition) ? "flip" : "close";
};

type Unkeyed = Omit<FrameTrade, "key">;

function frameTrade(fill: PerpFill, leverage: number | null, hidden: boolean): Unkeyed {
  const kind = kindOf(fill);
  // A buy opens a long and closes a short; a flip is named by what it closed.
  const side: StreamSide = kind === "open" ? (fill.side === "buy" ? "long" : "short") : fill.side === "sell" ? "long" : "short";
  const pct = kind === "open" ? null : closedReturn(fill, leverage);
  if (hidden) return { coin: fill.coin, kind, side, time: minuteOf(fill.time), pct, price: null, size: null, pnl: null };
  return { coin: fill.coin, kind, side, time: fill.time, pct, price: fill.price, size: Math.abs(fill.size), pnl: kind === "open" ? null : fill.closedPnl };
}

/** Each row's key: its market and moment as shown, and its place among the rows of both, counted from the oldest. */
function keyed(trades: readonly Unkeyed[]): FrameTrade[] {
  const seen = new Map<string, number>();
  const out: FrameTrade[] = new Array(trades.length);
  for (let i = trades.length - 1; i >= 0; i -= 1) {
    const t = trades[i]!;
    const base = `${t.coin}:${t.time}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out[i] = { key: `${base}:${n}`, ...t };
  }
  return out;
}

/** Where an order sits on the ladder: a trigger at its trigger, a resting order at its limit. */
const orderPrice = (o: PerpOrder): number => o.triggerPrice ?? o.limitPrice;

/** The ladder of `coin`: `depth` levels a side, the account's own orders on it, and its entry with the switch off. Null without a book. */
export function ladderOf(book: StreamBook | null, orders: readonly PerpOrder[], entry: number | null, hidden: boolean, depth = 8): FrameLadder | null {
  if (!book || (!book.bids.length && !book.asks.length)) return null;
  const n = Math.max(1, Math.floor(depth));
  const asks = book.asks.slice(0, n);
  const bids = book.bids.slice(0, n);
  const top = asks.length ? asks[asks.length - 1]!.price : bids[0]!.price;
  const bottom = bids.length ? bids[bids.length - 1]!.price : asks[0]!.price;
  const mid = bookMid(book);
  const deepest = Math.max(0, ...asks.map((l) => l.size), ...bids.map((l) => l.size));
  const rows = new Map<number, { price: number; book: "bid" | "ask"; depth: number; mine: { side: "buy" | "sell"; count: number; size: number } | null; entry: boolean }>();
  for (const level of asks) rows.set(level.price, { price: level.price, book: "ask", depth: deepest > 0 ? level.size / deepest : 0, mine: null, entry: false });
  for (const level of bids) rows.set(level.price, { price: level.price, book: "bid", depth: deepest > 0 ? level.size / deepest : 0, mine: null, entry: false });
  const sideOfPrice = (price: number): "bid" | "ask" => (mid !== null ? (price >= mid ? "ask" : "bid") : asks.length && price >= asks[0]!.price ? "ask" : "bid");
  let above = 0;
  let below = 0;
  for (const order of orders) {
    if (order.coin !== book.coin) continue;
    const price = orderPrice(order);
    if (price > top) above += 1;
    else if (price < bottom) below += 1;
    else {
      const row = rows.get(price) ?? { price, book: sideOfPrice(price), depth: 0, mine: null, entry: false };
      // One side a row: a buy and a sell at one price is the newest order's side, both counted.
      row.mine = row.mine ? { side: row.mine.side, count: row.mine.count + 1, size: row.mine.size + order.size } : { side: order.side, count: 1, size: order.size };
      rows.set(price, row);
    }
  }
  let at: FrameLadder["entry"] = null;
  // With the switch on the entry is not drawn at all: a row of the ladder is a price.
  if (!hidden && entry !== null && entry > 0) {
    if (entry > top) at = "above";
    else if (entry < bottom) at = "below";
    else {
      // The entry on the row nearest it: a price between two levels marks the closer one.
      const nearest = [...rows.values()].reduce((best, row) => (Math.abs(row.price - entry) < Math.abs(best.price - entry) ? row : best));
      nearest.entry = true;
      at = "in";
    }
  }
  const sorted = [...rows.values()].sort((a, b) => b.price - a.price).map((row): LadderRow => ({ ...row, mine: row.mine ? { side: row.mine.side, count: row.mine.count, size: hidden ? null : row.mine.size } : null }));
  return { coin: book.coin, mid, rows: sorted, above, below, entry: at };
}

/**
 * The whole frame the overlay draws. With `hidden`, nothing of size, dollars, the entry, the leverage or the wallet is in
 * it, and a trade's moment is its minute.
 */
export function streamFrame(input: StreamInput): StreamFrame {
  const positions = positionsOf(input.accounts);
  const bookCoin = input.book?.coin ?? null;
  const bookMark = bookMid(input.book);
  const markOf = (coin: string): number | null => (coin === bookCoin && bookMark !== null ? bookMark : (input.mids[coin] ?? null));
  const leverageOf = (coin: string): number | null => {
    const open = positions.find((p) => p.coin === coin)?.leverage?.value;
    return open && open > 0 ? open : (input.leverages[coin] ?? null);
  };
  const trades = fillsByOrder(input.fills).slice(0, Math.max(0, input.trades ?? 6));
  const ladderCoin = bookCoin ?? ladderCoinOf(positions, input.fills);
  const held = ladderCoin ? positions.find((p) => p.coin === ladderCoin) : undefined;
  return {
    hidden: input.hidden,
    address: input.hidden ? null : shortWallet(input.address.toLowerCase()),
    positions: positions.map((p) => framePosition(p, markOf(p.coin), input.hidden)),
    trades: keyed(trades.map((f) => frameTrade(f, leverageOf(f.coin), input.hidden))),
    ladder: ladderOf(input.book, input.orders, held?.entry ?? null, input.hidden, input.depth ?? 8),
  };
}
