/**
 * What the bot reads from Hyperliquid — public `/info` reads only, the same any page on the internet makes. The bot
 * signs nothing, holds no key and never calls `/exchange`: an order is placed on rxn.gg by the person's own wallet.
 *
 * Shapes as Hyperliquid's info endpoint answers (numbers as strings, times in milliseconds), read the way RXN's engine
 * reads them (`apps/rxn/engine/info.ts`) — copied small, so the bot deploys on its own. A read without the documented
 * shape is null, never zeros: an unknown position is not an empty one.
 *
 * Weight, as Hyperliquid counts it (1 200 a minute from one internet address): `clearinghouseState` and
 * `spotClearinghouseState` 2, the other reads here 20 (`referral` and `userAbstraction` too), and `userFillsByTime` one
 * more for every 20 fills it returns.
 *
 * Pure but for `infoClient`. Relative imports only: `node --test` imports this module directly.
 */

import type { Address } from './address.ts';
import { coinKey, type Side } from './links.ts';

/** The reads the bot makes — every one of them. */
export type InfoBody =
  | Readonly<{ type: 'metaAndAssetCtxs'; dex?: string }>
  | Readonly<{ type: 'perpDexs' }>
  | Readonly<{ type: 'clearinghouseState'; user: Address; dex?: string }>
  /** `aggregateByTime` — the parts of one order filled at one time as one fill (fewer to weigh; the push asks so). */
  | Readonly<{ type: 'userFillsByTime'; user: Address; startTime: number; endTime?: number; aggregateByTime?: boolean }>
  | Readonly<{ type: 'spotMetaAndAssetCtxs' }>
  /** The Monitor only: an account's open orders, read when a grid's step is due (the pulse). */
  | Readonly<{ type: 'frontendOpenOrders'; user: Address }>
  /** The builder watch only: RXN's builder's referral state — `builderRewards`, once a day. */
  | Readonly<{ type: 'referral'; user: Address }>
  /** The builder watch only: the builder account's mode — Hyperliquid pays a builder in the standard one only. */
  | Readonly<{ type: 'userAbstraction'; user: Address }>
  /** The builder watch only: the builder's USDC in spot, read when its account is out of the standard mode. */
  | Readonly<{ type: 'spotClearinghouseState'; user: Address }>;

export const READS: readonly InfoBody['type'][] = ['metaAndAssetCtxs', 'perpDexs', 'clearinghouseState', 'userFillsByTime', 'spotMetaAndAssetCtxs', 'frontendOpenOrders', 'referral', 'userAbstraction', 'spotClearinghouseState'];

/** What a read weighs before its answer is known. */
export function weightOf(body: InfoBody): number {
  return body.type === 'clearinghouseState' || body.type === 'spotClearinghouseState' ? 2 : 20;
}

/** What its answer adds: one for every 20 fills. */
export function answerWeight(body: InfoBody, answer: unknown): number {
  return body.type === 'userFillsByTime' && Array.isArray(answer) ? Math.floor(answer.length / 20) : 0;
}

export type Info = (body: InfoBody) => Promise<unknown>;

/** A read Hyperliquid refused: 429 — its weight ran out for this internet address. */
export class InfoError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`hyperliquid info ${status}`);
    this.status = status;
  }
}

/** Reads over HTTP, to the one endpoint named — which must be an `/info` endpoint. */
export function infoClient(url: string, fetchImpl: typeof fetch = fetch, timeoutMs = 10_000): Info {
  if (!/^https:\/\/[^/]+\/info$/.test(url)) throw new Error(`not an info endpoint: ${url}`);
  return async (body) => {
    if (!READS.includes(body.type)) throw new Error(`not a read: ${String(body.type)}`);
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new InfoError(response.status);
    return response.json();
  };
}

const num = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/* ------------------------------------------------------------ markets -- */

export type MarketCtx = Readonly<{
  /** As the venue spells it: `BTC`, `kPEPE`, `xyz:TSLA`. */
  coin: string;
  mark: number;
  mid: number | null;
  /** Funding per hour, a fraction: above zero — longs pay shorts. */
  funding: number;
  maxLeverage: number;
}>;

/** Markets by `coinKey`. */
export type Markets = ReadonlyMap<string, MarketCtx>;

/** `metaAndAssetCtxs` of one dex: its live markets (delisted ones left out); null when the answer is not that. */
export function parseMarkets(body: unknown): Markets | null {
  if (!Array.isArray(body) || body.length < 2) return null;
  const universe = record(body[0])?.universe;
  const ctxs = body[1];
  if (!Array.isArray(universe) || !Array.isArray(ctxs)) return null;
  const out = new Map<string, MarketCtx>();
  universe.forEach((raw, i) => {
    const item = record(raw);
    const ctx = record(ctxs[i]);
    if (!item || typeof item.name !== 'string' || item.isDelisted === true) return;
    const mark = num(ctx?.markPx);
    const funding = num(ctx?.funding);
    const maxLeverage = num(item.maxLeverage);
    if (mark === null || mark <= 0 || funding === null || maxLeverage === null) return;
    const mid = num(ctx?.midPx);
    out.set(coinKey(item.name), { coin: item.name, mark, mid: mid !== null && mid > 0 ? mid : null, funding, maxLeverage });
  });
  return out;
}

const DEX = /^[a-z0-9]{1,16}$/;

/** `perpDexs`: the HIP-3 dexes by name (the first entry is Hyperliquid's own perps); null when the answer is not a list. */
export function parseDexes(body: unknown): readonly string[] | null {
  if (!Array.isArray(body) || body.length === 0) return null;
  const names = body.slice(1).map((entry) => record(entry)?.name);
  return [...new Set(names.filter((name): name is string => typeof name === 'string' && DEX.test(name)))];
}

/* ---------------------------------------------------------- positions -- */

export type Position = Readonly<{
  coin: string;
  side: Side;
  /** Coins, unsigned. */
  size: number;
  entry: number | null;
  /** The mark Hyperliquid valued the position at: its value over its size. */
  mark: number | null;
  liquidation: number | null;
  /** How far the mark may move against the position before its liquidation price, a fraction of the mark; 0 when past. */
  distance: number | null;
  pnl: number | null;
}>;

/** How far a liquidation price is from the mark, against the position — a fraction of the mark. */
export function distanceOf(side: Side, mark: number | null, liquidation: number | null): number | null {
  if (mark === null || !(mark > 0) || liquidation === null || !(liquidation > 0)) return null;
  const room = side === 'long' ? mark - liquidation : liquidation - mark;
  return Math.max(0, room / mark);
}

/**
 * One dex's account: its open positions; its cash (`totalRawUsd`) — which moves with fills and funding, not the mark; and
 * the funding its positions paid since each opened (`cumFunding.sinceOpen`, above zero — paid; the field RXN's engine
 * reads, and the one testnet moves per payment), so a move of the cash that funding alone explains is told apart from a fill.
 */
export type DexState = Readonly<{ positions: readonly Position[]; raw: number | null; funding: number | null }>;

/** `clearinghouseState` of one dex; null when the answer is not an account. */
export function parseDexState(body: unknown): DexState | null {
  const positions = parsePositions(body);
  if (!positions) return null;
  let funding: number | null = 0;
  for (const entry of record(body)?.assetPositions as unknown[]) {
    const position = record(record(entry)?.position);
    if (!position || num(position.szi) === 0) continue;
    const paid = num(record(position.cumFunding)?.sinceOpen);
    funding = paid === null || funding === null ? null : funding + paid;
  }
  return { positions, raw: num(record(record(body)?.marginSummary)?.totalRawUsd), funding };
}

/** Whether funding alone explains how a dex's cash moved: the cash fell by what funding paid (to the micro-dollar). */
export function fundingExplains(before: Readonly<{ raw: number | null; funding?: number | null }>, now: Readonly<{ raw: number | null; funding: number | null }>): boolean {
  if (before.raw === null || now.raw === null || before.funding == null || now.funding === null) return false;
  return Math.abs(now.raw - before.raw + (now.funding - before.funding)) <= 1e-4 + Math.abs(now.raw) * 1e-9;
}

/** `clearinghouseState` of one dex: its open positions; null when the answer is not an account. */
export function parsePositions(body: unknown): readonly Position[] | null {
  const state = record(body);
  if (!state || !Array.isArray(state.assetPositions)) return null;
  const out: Position[] = [];
  for (const entry of state.assetPositions as unknown[]) {
    const position = record(record(entry)?.position);
    const signed = num(position?.szi);
    if (!position || typeof position.coin !== 'string' || signed === null || signed === 0) continue;
    const side: Side = signed > 0 ? 'long' : 'short';
    const size = Math.abs(signed);
    const value = num(position.positionValue);
    const mark = value !== null && value > 0 ? value / size : null;
    const liquidation = num(position.liquidationPx);
    out.push({
      coin: position.coin,
      side,
      size,
      entry: num(position.entryPx),
      mark,
      liquidation: liquidation !== null && liquidation > 0 ? liquidation : null,
      distance: distanceOf(side, mark, liquidation),
      pnl: num(position.unrealizedPnl),
    });
  }
  return out;
}

/* -------------------------------------------------------------- fills -- */

export type Fill = Readonly<{
  coin: string;
  time: number;
  price: number;
  size: number;
  /** Hyperliquid's words: «Open Long», «Close Short», … */
  direction: string;
  /** A buy closes a short; a sell closes a long. */
  buy: boolean;
  closedPnl: number;
  oid: number;
  tid: number;
  /** The id the order was placed with: RXN's Guard writes «rxnguard» into it. */
  cloid: string | null;
  /** On a liquidation, the account liquidated — the person's own on their fill, another's on the liquidator's. */
  liquidatedUser: string | null;
}>;

/** `userFillsByTime`: an account's perp fills, oldest first (spot pairs left out); null when the answer is not a list. */
export function parseFills(body: unknown): readonly Fill[] | null {
  if (!Array.isArray(body)) return null;
  const out: Fill[] = [];
  for (const raw of body) {
    const f = record(raw);
    const time = num(f?.time);
    const price = num(f?.px);
    const size = num(f?.sz);
    if (!f || typeof f.coin !== 'string' || f.coin.startsWith('@') || f.coin.includes('/') || time === null || price === null || size === null) continue;
    const liquidation = record(f.liquidation);
    out.push({
      coin: f.coin,
      time,
      price,
      size,
      direction: typeof f.dir === 'string' ? f.dir : '',
      buy: f.side === 'B',
      closedPnl: num(f.closedPnl) ?? 0,
      oid: num(f.oid) ?? 0,
      tid: num(f.tid) ?? 0,
      cloid: typeof f.cloid === 'string' ? f.cloid.toLowerCase() : null,
      liquidatedUser: typeof liquidation?.liquidatedUser === 'string' ? liquidation.liquidatedUser.toLowerCase() : null,
    });
  }
  return out.sort((a, b) => a.time - b.time);
}

/* ------------------------------------------------------------- orders -- */

/** An open order as the pulse needs it: its market, the id it was placed with, and when. */
export type OpenOrder = Readonly<{ coin: string; cloid: string | null; time: number }>;

/** `frontendOpenOrders`: an account's open orders on Hyperliquid's own perps; null when the answer is not a list. */
export function parseOpenOrders(body: unknown): readonly OpenOrder[] | null {
  if (!Array.isArray(body)) return null;
  const out: OpenOrder[] = [];
  for (const raw of body) {
    const order = record(raw);
    const time = num(order?.timestamp);
    if (!order || typeof order.coin !== 'string' || time === null) continue;
    out.push({ coin: order.coin, cloid: typeof order.cloid === 'string' ? order.cloid.toLowerCase() : null, time });
  }
  return out;
}

/* ------------------------------------------------------------ builder -- */

/**
 * `referral` of a builder: `builderRewards` — Hyperliquid's own running total of the builder fees its code was paid, in
 * USDC (a string, as the venue writes numbers); null when the answer has none.
 */
export function parseBuilderRewards(body: unknown): number | null {
  const raw = record(body)?.builderRewards;
  const n = num(raw);
  return n !== null && n >= 0 ? n : null;
}

/* --------------------------------------------------------------- spot -- */

/**
 * `spotMetaAndAssetCtxs`: the price of each spot token against USDC, by the token's name in capitals (`UBTC`, `HYPE`);
 * null when the answer is not that.
 */
export function parseSpotPrices(body: unknown): ReadonlyMap<string, number> | null {
  if (!Array.isArray(body) || body.length < 2) return null;
  const meta = record(body[0]);
  const ctxs = body[1];
  if (!meta || !Array.isArray(meta.tokens) || !Array.isArray(meta.universe) || !Array.isArray(ctxs)) return null;
  const names = new Map<number, string>();
  for (const raw of meta.tokens as unknown[]) {
    const token = record(raw);
    const index = num(token?.index);
    if (token && index !== null && typeof token.name === 'string') names.set(index, token.name.toUpperCase());
  }
  const ctxByCoin = new Map<string, Record<string, unknown>>();
  for (const raw of ctxs as unknown[]) {
    const ctx = record(raw);
    if (ctx && typeof ctx.coin === 'string') ctxByCoin.set(ctx.coin, ctx);
  }
  const out = new Map<string, number>();
  (meta.universe as unknown[]).forEach((raw, i) => {
    const pair = record(raw);
    if (!pair || !Array.isArray(pair.tokens) || pair.tokens.length !== 2 || typeof pair.name !== 'string') return;
    const base = names.get(num(pair.tokens[0]) ?? -1);
    const quote = names.get(num(pair.tokens[1]) ?? -1);
    if (!base || quote !== 'USDC') return;
    const ctx = ctxByCoin.get(pair.name) ?? record(ctxs[i]);
    const price = num(ctx?.midPx) ?? num(ctx?.markPx);
    if (price !== null && price > 0 && !out.has(base)) out.set(base, price);
  });
  return out;
}

/**
 * The spot price beside a perp: the token of the same name (`HYPE`) or Unit's wrapped one (`UBTC` for `BTC`). Hyperliquid's
 * own perps only; null when there is no such pair.
 */
export function spotFor(coin: string, spot: ReadonlyMap<string, number>): number | null {
  if (coin.includes(':')) return null;
  const key = coin.toUpperCase();
  return spot.get(key) ?? spot.get(`U${key}`) ?? null;
}
