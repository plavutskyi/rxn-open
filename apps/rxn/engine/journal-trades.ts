/**
 * The trades of an account's fills (`journal.ts`): every fill matched to a trade by the position Hyperliquid says it
 * started from — a trade opens from flat and closes back to it; a fill that flips the side closes one trade and opens the
 * next with the rest, its fees split by size; a trade whose first fill is not from flat began before the period read, and
 * says so — with the funding paid or received while each was open. And the fill and funding records they are read from,
 * the same in the journal's entries (`journal.ts` re-exports all of it).
 *
 * Apart from the journal's entries and their hashes, so a page that only counts trades carries no hashing with it.
 * Pure: no clock, no network, no store. Relative imports only: `node --test` imports this module directly.
 */

import type { PerpFill } from "./info.ts";

type Hex = `0x${string}`;

export type FillRecord = Readonly<{
  type: "fill";
  coin: string;
  side: "buy" | "sell";
  /** Hyperliquid's words for it: «Open Long», «Close Short», «Long > Short». */
  direction: string;
  size: number;
  price: number;
  /** The position before the fill, signed; null when Hyperliquid did not say. */
  startPosition: number | null;
  feeHyperliquid: number;
  feeRyntra: number;
  closedPnl: number;
  orderId: number;
  tradeId: number;
}>;

/** Below zero — the position paid; above — it received. */
export type FundingRecord = Readonly<{ type: "funding"; coin: string; usdc: number; size: number; rate: number | null }>;

/** A fill as its record keeps it: Hyperliquid's fee and RXN's apart. */
export function fillRecordOf(fill: PerpFill): FillRecord {
  return {
    type: "fill",
    coin: fill.coin,
    side: fill.side,
    direction: fill.direction,
    size: fill.size,
    price: fill.price,
    startPosition: fill.startPosition,
    feeHyperliquid: fill.fee,
    feeRyntra: fill.builderFee,
    closedPnl: fill.closedPnl,
    orderId: fill.orderId,
    tradeId: fill.tradeId,
  };
}

/** Money into or out of the account as Hyperliquid's ledger shows it (`userNonFundingLedgerUpdates`). */
export type LedgerMove = Readonly<{ time: number; hash: Hex | null; type: "deposit" | "withdraw"; via: "arbitrum" | "evm" | "hyperliquid"; usdc: number; fee: number | null; counterparty: string | null }>;

/** What the trades are read from: a journal entry (`journal.ts` `JournalEntry`) or any record of a fill or of funding, with an id and a moment. */
export type TradeSource = Readonly<{ id: string; at: number; perps: FillRecord | FundingRecord | Readonly<{ type: "deposit" | "withdraw" }> }>;

/* ------------------------------------------------------- the trades -- */

export type JournalTrade = Readonly<{
  /** The market and the first fill's trade id. */
  id: string;
  coin: string;
  side: "long" | "short";
  openedAt: number;
  /** Null while the position is still open. */
  closedAt: number | null;
  /** Its first fill in the period did not start from flat: it opened before. */
  partial: boolean;
  /** The largest the position grew, in the coin. */
  size: number;
  entryPrice: number | null;
  exitPrice: number | null;
  fills: number;
  feeHyperliquid: number;
  feeRyntra: number;
  funding: number;
  closedPnl: number;
  /** PnL less both fees, with funding: what the trade made. */
  net: number;
  /** The journal entries of its fills. */
  entries: readonly string[];
}>;

type Building = {
  id: string;
  coin: string;
  side: "long" | "short";
  openedAt: number;
  lastAt: number;
  partial: boolean;
  position: number;
  size: number;
  openSize: number;
  openValue: number;
  closeSize: number;
  closeValue: number;
  fills: number;
  feeHyperliquid: number;
  feeRyntra: number;
  funding: number;
  closedPnl: number;
  entries: Set<string>;
};

const tiny = (value: number, scale: number) => Math.abs(value) <= Math.max(1e-12, scale * 1e-9);

function finish(b: Building, closedAt: number | null): JournalTrade {
  return {
    id: b.id,
    coin: b.coin,
    side: b.side,
    openedAt: b.openedAt,
    closedAt,
    partial: b.partial,
    size: b.size,
    entryPrice: b.openSize > 0 ? b.openValue / b.openSize : null,
    exitPrice: b.closeSize > 0 ? b.closeValue / b.closeSize : null,
    fills: b.fills,
    feeHyperliquid: b.feeHyperliquid,
    feeRyntra: b.feeRyntra,
    funding: b.funding,
    closedPnl: b.closedPnl,
    net: b.closedPnl - b.feeHyperliquid - b.feeRyntra + b.funding,
    entries: [...b.entries],
  };
}

const signedSize = (f: FillRecord) => (f.side === "buy" ? f.size : -f.size);

/**
 * The fills in the order they happened. One order sweeping several levels gives several fills in one millisecond, and
 * Hyperliquid's trade ids are not in time order: within a market and a moment each fill is taken where the position
 * then stood — the one starting from it, else the one no other fill of the moment leads to — the trade id last.
 */
function inOrder<T extends TradeSource & { perps: FillRecord }>(fills: readonly T[]): readonly T[] {
  const sorted = [...fills].sort((a, b) => a.at - b.at || a.perps.tradeId - b.perps.tradeId);
  const out: T[] = [];
  const position = new Map<string, number>();
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j < sorted.length && sorted[j].at === sorted[i].at) j += 1;
    const byCoin = new Map<string, T[]>();
    for (const f of sorted.slice(i, j)) byCoin.set(f.perps.coin, [...(byCoin.get(f.perps.coin) ?? []), f]);
    i = j;
    for (const [coin, left] of byCoin) {
      let pos = position.get(coin) ?? null;
      while (left.length) {
        const starts = (f: T, at: number) => f.perps.startPosition !== null && tiny(f.perps.startPosition - at, f.perps.size);
        let k = pos === null ? -1 : left.findIndex((f) => starts(f, pos as number));
        if (k < 0) k = left.findIndex((f) => f.perps.startPosition === null || !left.some((g) => g !== f && g.perps.startPosition !== null && starts(f, (g.perps.startPosition as number) + signedSize(g.perps))));
        const [f] = left.splice(Math.max(k, 0), 1);
        out.push(f);
        pos = (f.perps.startPosition ?? pos ?? 0) + signedSize(f.perps);
      }
      position.set(coin, pos as number);
    }
  }
  return out;
}

/** Where a fill started when Hyperliquid did not say: a close names a position of its own size. */
function inferredStart(fill: FillRecord): number {
  if (!/^Close /i.test(fill.direction)) return 0;
  return /Long/i.test(fill.direction) ? fill.size : -fill.size;
}

/**
 * The trades the fills add up to, newest first, with the funding paid or
 * received while each was open: a payment goes to the trade of its market open
 * at its moment — through every partial close, and across any day or week —
 * and at a flip's moment to the side its position names. Funding from before a
 * period's first fill of a market (a position already open) belongs to no trade
 * here, but still to the period's total.
 */
export function tradesOf(entries: readonly TradeSource[]): readonly JournalTrade[] {
  return tradesAndLoose(entries).trades;
}

/**
 * The trades (`tradesOf`) and the funding payments that went to none of them — a position open before its market's first
 * fill read, or hours outside every trade: each payment is on exactly one trade or among `loose`, read twice — once.
 */
export function tradesAndLoose(entries: readonly TradeSource[]): Readonly<{ trades: readonly JournalTrade[]; loose: readonly (TradeSource & { perps: FundingRecord })[] }> {
  const loose: (TradeSource & { perps: FundingRecord })[] = [];
  const fills = inOrder(entries.filter((e): e is TradeSource & { perps: FillRecord } => e.perps.type === "fill"));
  const open = new Map<string, Building>();
  const done: Building[] = [];
  const closedAt = new Map<Building, number | null>();
  const begin = (fill: TradeSource & { perps: FillRecord }, position: number, partial: boolean, flip = false): Building => ({
    /* The trade a flip opens starts on the fill that closed the one before: its id says so. */
    id: `${fill.perps.coin}:${fill.perps.tradeId || fill.at}${flip ? ":flip" : ""}`,
    coin: fill.perps.coin,
    side: position > 0 ? "long" : "short",
    openedAt: fill.at,
    lastAt: fill.at,
    partial,
    position: 0,
    size: Math.abs(position),
    openSize: 0,
    openValue: 0,
    closeSize: 0,
    closeValue: 0,
    fills: 0,
    feeHyperliquid: 0,
    feeRyntra: 0,
    funding: 0,
    closedPnl: 0,
    entries: new Set(),
  });
  const add = (b: Building, fill: TradeSource & { perps: FillRecord }, size: number, opening: boolean, share: number, pnl: number) => {
    if (!b.entries.has(fill.id)) {
      b.entries.add(fill.id);
      b.fills += 1;
    }
    b.lastAt = fill.at;
    if (opening) {
      b.openSize += size;
      b.openValue += size * fill.perps.price;
    } else {
      b.closeSize += size;
      b.closeValue += size * fill.perps.price;
    }
    b.feeHyperliquid += fill.perps.feeHyperliquid * share;
    b.feeRyntra += fill.perps.feeRyntra * share;
    b.closedPnl += pnl;
  };
  const close = (b: Building, at: number | null) => {
    open.delete(b.coin);
    done.push(b);
    closedAt.set(b, at);
  };

  for (const fill of fills) {
    const f = fill.perps;
    const signed = f.side === "buy" ? f.size : -f.size;
    let current = open.get(f.coin) ?? null;
    const start = f.startPosition ?? current?.position ?? inferredStart(f);
    /* What was built no longer matches where Hyperliquid says the position stood: fills between are missing. */
    if (current && !tiny(current.position - start, f.size)) {
      close(current, current.lastAt);
      current = null;
    }
    if (!current) {
      const partial = !tiny(start, f.size);
      current = begin(fill, partial ? start : signed, partial);
      current.position = partial ? start : 0;
      open.set(f.coin, current);
    }
    const after = start + signed;
    const flips = !tiny(start, f.size) && !tiny(after, f.size) && Math.sign(after) !== Math.sign(start);
    if (flips) {
      const closing = Math.abs(start);
      const share = closing / f.size;
      add(current, fill, closing, false, share, f.closedPnl);
      current.position = 0;
      close(current, fill.at);
      const next = begin(fill, after, false, true);
      add(next, fill, Math.abs(after), true, 1 - share, 0);
      next.position = after;
      next.size = Math.abs(after);
      open.set(f.coin, next);
      continue;
    }
    const opening = Math.abs(after) > Math.abs(start);
    add(current, fill, f.size, opening, 1, f.closedPnl);
    current.position = after;
    current.size = Math.max(current.size, Math.abs(after));
    if (tiny(after, f.size)) close(current, fill.at);
  }
  for (const b of open.values()) {
    done.push(b);
    closedAt.set(b, null);
  }

  const trades = done.map((b) => ({ b, closed: closedAt.get(b) ?? null }));
  const paid = new Set<string>();
  for (const e of entries) {
    if (e.perps.type !== "funding") continue;
    const coin = e.perps.coin;
    /* One market's payment at one moment, read twice (pages overlap where one ends), is one payment. */
    const key = `${coin}:${e.at}`;
    if (paid.has(key)) continue;
    paid.add(key);
    /* The hour is paid on the position held at its end: the trade open then — at a flip's very moment, the side the payment names. */
    const side = e.perps.size > 0 ? "long" : e.perps.size < 0 ? "short" : null;
    const owner = trades
      .filter(({ b, closed }) => b.coin === coin && b.openedAt <= e.at && (closed === null || e.at <= closed))
      .sort((x, y) => Number(y.b.side === side) - Number(x.b.side === side) || y.b.openedAt - x.b.openedAt)[0];
    if (owner) owner.b.funding += e.perps.usdc;
    else loose.push(e as TradeSource & { perps: FundingRecord });
  }
  return {
    trades: trades
      .map(({ b, closed }) => finish(b, closed))
      .sort((a, b) => (b.closedAt ?? Number.MAX_SAFE_INTEGER) - (a.closedAt ?? Number.MAX_SAFE_INTEGER) || b.openedAt - a.openedAt),
    loose,
  };
}
