/**
 * Whether a fill is RXN's — proven, not guessed. A fill on Hyperliquid names no builder, only the builder fee it
 * paid; so neither the fee nor the builders a wallet has approved at some moment prove anything: a wallet may approve a
 * builder of its own, trade, and take it back between any two looks. What proves a fill is the transaction that placed
 * its order, as the venue's public explorer serves it:
 *
 * - **the placing transaction** (`placingOf`) — for a taker fill (`crossed`) with a hash, the fill's own `hash` is that
 *   transaction. A maker fill's `hash` is the other side's, and a fill with no hash (a take profit or stop that fired) has
 *   none: its order's own is found among the wallet's latest transactions by the moment the order was placed
 *   (`orderStatus`/`historicalOrders` `timestamp`), its market (`a`, `assetIdOf`), side, price, size and client id (both
 *   or neither). Only one such transaction may match, and only well inside the window of transactions read: two, or one
 *   at the window's edge, and nothing is guessed;
 * - **RXN's order** (`rxnPlacement`) — that transaction is the wallet's own (`user`: the explorer names the account an
 *   agent key acted for, never the key), an `order` that did not fail, carrying RXN's builder at no more than RXN's own
 *   rate and no sub-builders. Another account's, another builder, a dearer rate or sub-builders: not RXN's — and nothing
 *   else overturns that. An action that is not an `order` (a modify, a TWAP) proves neither way.
 *
 * Nothing else proves a fill — not RXN's builder file of the day, whose key (wallet, market, side, second, price, size)
 * two fills may share. A fill no placing transaction proves is preliminary: shown apart, never counted, never placed.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import { dexOfCoin, perpAssetId } from "./dexes.ts";

/** A transaction as the explorer serves it (`txDetails`, `userDetails`). */
export type PlacedTx = Readonly<{ hash: string; time: number; user: string; action: unknown; error?: unknown }>;

/** A wallet's order as the venue reads it back (`orderStatus`, `historicalOrders`): when it was placed and what it was. */
export type PlacedOrder = Readonly<{ oid: number; coin: string; timestamp: number; side: string; limitPx: string; origSz: string; cloid: string | null }>;

/** What the proof needs of a fill. */
export type ProofFill = Readonly<{ oid: number; hash: string; crossed: boolean }>;

/** Why a placing transaction is not RXN's order: `action` — not an order at all, which proves neither way. */
export type NotRxn = "user" | "action" | "builder" | "fee" | "subBuilders";

/** RXN's order: the placing transaction proves it; else why not. */
export type Placement = "rxn" | NotRxn;

/** Where a fill stands: RXN's; not RXN's; preliminary — its proof could not be read, nothing guessed. */
export type Verdict = "rxn" | "not" | "preliminary";

/** The markets' ids as the venue numbers them: Hyperliquid's own perps by their index, each HIP-3 dex by its own list. */
export type AssetTables = Readonly<{ main: readonly string[]; dexes: Readonly<Record<string, Readonly<{ index: number; coins: readonly string[] }>>> }>;

const tenthsBpsOf = (bps: number): number => Math.round(bps * 10);

/** A hash that names no transaction: none, or all zeros (a fill the venue made itself — a trigger that fired). */
export const noHash = (hash: string): boolean => !/^0x[0-9a-f]*[1-9a-f][0-9a-f]*$/i.test(hash);

type Wire = Readonly<{ a?: unknown; b?: unknown; p?: unknown; s?: unknown; c?: unknown }>;

const ordersOf = (action: unknown): readonly Wire[] => {
  const a = action as { type?: unknown; orders?: unknown } | null;
  return a && a.type === "order" && Array.isArray(a.orders) ? (a.orders as Wire[]) : [];
};

const sameNumber = (a: unknown, b: unknown): boolean => {
  const x = Number(a);
  const y = Number(b);
  return typeof a === "string" && typeof b === "string" && Number.isFinite(x) && Number.isFinite(y) && x === y;
};

const cloidOf = (c: unknown): string | null => (typeof c === "string" && c.length > 0 ? c.toLowerCase() : null);

/** The asset id an order names for a market's coin («BTC», «xyz:TSLA»); null — not in the tables. */
export function assetIdOf(coin: string, tables: AssetTables): number | null {
  const dex = dexOfCoin(coin);
  if (!dex) {
    const i = tables.main.indexOf(coin);
    return i < 0 ? null : i;
  }
  const d = tables.dexes[dex];
  const i = d ? d.coins.indexOf(coin) : -1;
  if (!d || i < 0) return null;
  try {
    return perpAssetId(d.index, i);
  } catch {
    return null;
  }
}

/**
 * Whether a placing transaction is RXN's order for `wallet`: the wallet's own (an agent key acts for its account, and the
 * explorer names the account), an order that did not fail, RXN's `builder` at no more than `maxRxnBps`, and no
 * sub-builders (another builder's part in the same fee).
 */
export function rxnPlacement(tx: PlacedTx, wallet: string, builder: string, maxRxnBps: number): Placement {
  if (typeof tx.user !== "string" || tx.user.toLowerCase() !== wallet.toLowerCase()) return "user";
  if ((tx.error !== undefined && tx.error !== null) || ordersOf(tx.action).length === 0) return "action";
  const b = (tx.action as { builder?: unknown }).builder as { b?: unknown; f?: unknown; s?: unknown } | undefined;
  if (!b || typeof b.b !== "string" || b.b.toLowerCase() !== builder.toLowerCase()) return "builder";
  if (!Number.isInteger(b.f) || (b.f as number) < 0 || (b.f as number) > tenthsBpsOf(maxRxnBps)) return "fee";
  if (b.s !== undefined && !(Array.isArray(b.s) && b.s.length === 0)) return "subBuilders";
  return "rxn";
}

/** A modify's orders (`modify`, `batchModify`): the order each one names and what it makes of it. */
const modifiesOf = (action: unknown): readonly Readonly<{ oid?: unknown; order?: Wire }>[] => {
  const a = action as { type?: unknown; oid?: unknown; order?: unknown; modifies?: unknown } | null;
  if (!a) return [];
  if (a.type === "modify") return [{ oid: a.oid, order: a.order as Wire }];
  if (a.type === "batchModify" && Array.isArray(a.modifies)) return a.modifies as { oid?: unknown; order?: Wire }[];
  return [];
};

/** A TWAP's order (`twapOrder`): market, side and size. */
const twapOf = (action: unknown): Wire | null => {
  const a = action as { type?: unknown; twap?: Wire } | null;
  return a && a.type === "twapOrder" && a.twap ? a.twap : null;
};

/** The same market, side, price and size — whatever its client id. */
const sameShape = (wire: Wire | undefined, order: PlacedOrder, asset: number): boolean =>
  Boolean(wire) && wire!.a === asset && wire!.b === (order.side === "B") && sameNumber(wire!.p, order.limitPx) && sameNumber(wire!.s, order.origSz);

/** Whether an order of an `order` action is the one read back: market, side, price, size, and its client id — both or neither. */
const isThe = (wire: Wire, order: PlacedOrder, asset: number): boolean =>
  wire.a === asset && wire.b === (order.side === "B") && sameNumber(wire.p, order.limitPx) && sameNumber(wire.s, order.origSz) && cloidOf(wire.c) === order.cloid;

/** The wallet's latest transactions as read: all of them, or the window's latest `limit` — then its oldest moment is its edge. */
export type Window = Readonly<{ txs: readonly PlacedTx[]; full: boolean }>;

/**
 * The transaction that placed a fill's order, among the window read: a taker's by its own hash; a maker's, or a fill with
 * no hash, by its order (`order`, null — not read) — placed at that very moment, in that market, with that side, price,
 * size and client id. `ambiguous` — two or more match, or the order sits on a full window's edge (one more may lie
 * past it); `moved` — a modify names the order, or a modify or a TWAP of its very shape came at its moment: what made it
 * may be that one, and no `order` proves it; null — none does among the window.
 */
export function placingOf(fill: ProofFill, window: Window, order: PlacedOrder | null, tables: AssetTables | null): PlacedTx | "ambiguous" | "moved" | null {
  const { txs } = window;
  if (fill.crossed && !noHash(fill.hash)) {
    const found = txs.filter((t) => t.hash === fill.hash);
    return found.length === 0 ? null : found.length === 1 ? found[0] : "ambiguous";
  }
  if (!order || order.oid !== fill.oid || !tables) return null;
  const asset = assetIdOf(order.coin, tables);
  if (asset === null) return null;
  const edge = window.full && txs.length > 0 ? txs.reduce((n, t) => Math.min(n, t.time), Number.POSITIVE_INFINITY) : Number.NEGATIVE_INFINITY;
  if (order.timestamp < edge) return null;
  // A modify naming the order, or one — or a TWAP — of its very shape at its moment: an RXN order placed beside it is no proof.
  if (txs.some((t) => modifiesOf(t.action).some((m) => m.oid === order.oid))) return "moved";
  const twin = (t: PlacedTx) => modifiesOf(t.action).some((m) => sameShape(m.order, order, asset)) || (() => {
    const w = twapOf(t.action);
    return w !== null && w.a === asset && w.b === (order.side === "B") && sameNumber(w.s, order.origSz);
  })();
  if (txs.some((t) => t.time === order.timestamp && twin(t))) return "moved";
  const found = txs.filter((t) => t.time === order.timestamp && ordersOf(t.action).some((w) => isThe(w, order, asset)));
  if (found.length === 0) return null;
  if (order.timestamp === edge) return "ambiguous";
  return found.length === 1 ? found[0] : "ambiguous";
}

/**
 * A fill's verdict from its placing transaction (`placingOf`): RXN's order — RXN's; another account's, another builder, a
 * dearer rate, sub-builders — not, for good; an action that is not an order, none found or two — preliminary, which only
 * RXN's builder file may still prove.
 */
export function verdictOf(placing: PlacedTx | "ambiguous" | "moved" | null, wallet: string, builder: string, maxRxnBps: number): Verdict {
  if (placing === null || placing === "ambiguous" || placing === "moved") return "preliminary";
  const p = rxnPlacement(placing, wallet, builder, maxRxnBps);
  return p === "rxn" ? "rxn" : p === "action" ? "preliminary" : "not";
}

/** An explorer transaction read back whole; null — not one. */
export function placedTxOf(raw: unknown): PlacedTx | null {
  const t = raw as Record<string, unknown> | null;
  if (!t || typeof t.hash !== "string" || !Number.isFinite(t.time) || typeof t.user !== "string") return null;
  return { hash: t.hash, time: t.time as number, user: t.user, action: t.action, error: t.error };
}

/** An order read back (`orderStatus`'s `order.order`, or a `historicalOrders` row's `order`); null — not one. */
export function placedOrderOf(raw: unknown): PlacedOrder | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || !Number.isSafeInteger(o.oid) || !Number.isFinite(o.timestamp) || (o.side !== "B" && o.side !== "A") || typeof o.coin !== "string") return null;
  if (typeof o.limitPx !== "string" || typeof o.origSz !== "string") return null;
  return { oid: o.oid as number, coin: o.coin, timestamp: o.timestamp as number, side: o.side, limitPx: o.limitPx, origSz: o.origSz, cloid: cloidOf(o.cloid) };
}

/** The asset tables from `meta` (Hyperliquid's own perps) and each HIP-3 dex's `meta`, by `perpDexs`' order. */
export function assetTablesOf(main: unknown, dexes: ReadonlyArray<Readonly<{ name: string; index: number; meta: unknown }>>): AssetTables | null {
  const names = (m: unknown): string[] | null => {
    const u = (m as { universe?: unknown } | null)?.universe;
    return Array.isArray(u) ? u.map((x) => (typeof (x as { name?: unknown })?.name === "string" ? ((x as { name: string }).name) : "")) : null;
  };
  const mainNames = names(main);
  if (!mainNames) return null;
  const out: Record<string, { index: number; coins: string[] }> = {};
  for (const d of dexes) {
    const coins = names(d.meta);
    if (coins) out[d.name] = { index: d.index, coins };
  }
  return { main: mainNames, dexes: out };
}
