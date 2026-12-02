/**
 * Hyperliquid's public `/info` reads, typed — one module for the browser and
 * the server.
 *
 * Shapes as hyperliquid.gitbook.io documents them (for-developers/api/
 * info-endpoint and info-endpoint/perpetuals) and as the live API answered on
 * 2026-10-09: numbers arrive as strings, times as milliseconds. A read that
 * does not have the documented shape is `null`, never zeros: an unknown
 * balance is not an empty one.
 *
 * Only the first perp dex (Hyperliquid's own markets) is read: builder-deployed
 * markets (HIP-3) carry their own collateral and their deployer's fees, and
 * whether a builder code applies on them the documentation does not say.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import type { MarginTier } from "./market.ts";

export const HL_API = "https://api.hyperliquid.xyz";
export const HL_INFO_URL = `${HL_API}/info`;
export const HL_EXCHANGE_URL = `${HL_API}/exchange`;
export const HL_WS_URL = "wss://api.hyperliquid.xyz/ws";

export type InfoFetch = (body: unknown, signal?: AbortSignal) => Promise<unknown>;

export function infoFetch(fetchImpl: typeof fetch = fetch, timeoutMs = 10_000): InfoFetch {
  return async (body, signal) => {
    const response = await fetchImpl(HL_INFO_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!response.ok) throw Object.assign(new Error(`hyperliquid info ${response.status}`), { status: response.status });
    return response.json();
  };
}

const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/* ------------------------------------------------------------ markets -- */

export type PerpMarket = Readonly<{
  /** The asset id an order names: the index in Hyperliquid's universe. */
  asset: number;
  coin: string;
  szDecimals: number;
  maxLeverage: number;
  tiers: readonly MarginTier[] | null;
  /** «strictIsolated» or «noCross»: isolated only — which is how Ryntra opens every position anyway. */
  isolatedOnly: boolean;
  mark: number | null;
  mid: number | null;
  oracle: number | null;
  change24h: number | null;
  volume24h: number | null;
  openInterestUsd: number | null;
  /** Funding per hour, as a fraction: positive — longs pay shorts. */
  fundingHourly: number | null;
  /**
   * The venue has delisted it (`isDelisted`): read only where asked (`parseMarkets` with `delisted`) — a way out of a
   * position the venue still holds there, never a market to open on.
   */
  delisted?: true;
}>;

/**
 * The perps of a `metaAndAssetCtxs` answer. A market the venue delisted is left out — unless `delisted` asks for those
 * too, each marked (`PerpMarket.delisted`): a close of a position the venue still holds on one is named on its own entry.
 */
export function parseMarkets(body: unknown, { delisted = false }: Readonly<{ delisted?: boolean }> = {}): readonly PerpMarket[] | null {
  if (!Array.isArray(body) || body.length < 2) return null;
  const meta = record(body[0]);
  const ctxs = body[1];
  const universe = meta?.universe;
  if (!Array.isArray(universe) || !Array.isArray(ctxs)) return null;
  const tables = new Map<number, MarginTier[]>();
  if (Array.isArray(meta?.marginTables)) {
    for (const entry of meta.marginTables as unknown[]) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const id = num(entry[0]);
      const tiers = record(entry[1])?.marginTiers;
      if (id === null || !Array.isArray(tiers)) continue;
      const parsed = tiers
        .map((tier) => ({ lowerBound: num(record(tier)?.lowerBound), maxLeverage: num(record(tier)?.maxLeverage) }))
        .filter((tier): tier is MarginTier => tier.lowerBound !== null && tier.maxLeverage !== null);
      tables.set(id, parsed);
    }
  }
  const out: PerpMarket[] = [];
  universe.forEach((raw, asset) => {
    const item = record(raw);
    const ctx = record(ctxs[asset]);
    if (!item || typeof item.name !== "string" || (item.isDelisted === true && !delisted)) return;
    const szDecimals = num(item.szDecimals);
    const maxLeverage = num(item.maxLeverage);
    if (szDecimals === null || maxLeverage === null || maxLeverage < 1) return;
    const mark = num(ctx?.markPx);
    const prev = num(ctx?.prevDayPx);
    const oi = num(ctx?.openInterest);
    const tableId = num(item.marginTableId);
    out.push({
      asset,
      coin: item.name,
      szDecimals,
      maxLeverage,
      tiers: tableId !== null ? (tables.get(tableId) ?? null) : null,
      isolatedOnly: item.onlyIsolated === true || item.marginMode === "strictIsolated" || item.marginMode === "noCross",
      mark,
      mid: num(ctx?.midPx) ?? mark,
      oracle: num(ctx?.oraclePx),
      change24h: mark !== null && prev ? ((mark - prev) / prev) * 100 : null,
      volume24h: num(ctx?.dayNtlVlm),
      openInterestUsd: oi !== null && mark !== null ? oi * mark : null,
      fundingHourly: num(ctx?.funding),
      ...(item.isDelisted === true ? { delisted: true as const } : {}),
    });
  });
  return out;
}

/* ------------------------------------------------------------ account -- */

export type PerpPosition = Readonly<{
  coin: string;
  /** Signed: above zero long, below zero short. */
  size: number;
  /**
   * Hyperliquid's `entryPx` as written: the position's steady entry — what marks, keys and lines are tied to. It moves
   * only when the position does.
   */
  entry: number | null;
  /**
   * The entry Hyperliquid counts the PnL from (`exactEntry`): for counting the PnL and the ROE only. Read back from figures
   * that move with the mark and are rounded, it can differ in its last digits from one read to the next — never a key.
   */
  exactEntry?: number | null;
  value: number | null;
  pnl: number | null;
  liquidation: number | null;
  margin: number | null;
  leverage: Readonly<{ type: string; value: number }> | null;
  roe: number | null;
  /** Funding since the position opened: above zero — paid by it, below — received (`cumFunding.sinceOpen`). */
  fundingPaid: number | null;
}>;

export type PerpAccount = Readonly<{
  accountValue: number;
  withdrawable: number;
  positions: readonly PerpPosition[];
  /** The cross account's value and the maintenance its cross positions need: what stands behind a cross position. */
  crossValue: number | null;
  crossMaintenance: number | null;
}>;

/**
 * A position's entry as Hyperliquid counts its PnL from: `entryPx` is written to the market's price decimals, while the
 * PnL is worked from the fills' exact average (testnet, «1707.61» written, 1707.6145 counted). The exact one is
 * read back from the position's value and PnL — `value / |size| − pnl / size` — and kept within the rounding of `entryPx`,
 * so what the page counts from it is Hyperliquid's own PnL. Without both figures: `entryPx` as written.
 */
export function exactEntry(raw: unknown, size: number, value: number | null, pnl: number | null): number | null {
  const written = num(raw);
  if (written === null || !(written > 0) || value === null || pnl === null || size === 0) return written;
  const exact = value / Math.abs(size) - pnl / size;
  if (!Number.isFinite(exact) || !(exact > 0)) return written;
  const decimals = (String(raw).split(".")[1] ?? "").length;
  const half = 0.5 * 10 ** -decimals;
  return Math.min(written + half, Math.max(written - half, exact));
}

export function parseAccount(body: unknown): PerpAccount | null {
  const state = record(body);
  const summary = record(state?.marginSummary);
  const accountValue = num(summary?.accountValue);
  const withdrawable = num(state?.withdrawable);
  if (!state || accountValue === null || withdrawable === null || !Array.isArray(state.assetPositions)) return null;
  const positions: PerpPosition[] = [];
  for (const entry of state.assetPositions as unknown[]) {
    const position = record(record(entry)?.position);
    const size = num(position?.szi);
    if (!position || typeof position.coin !== "string" || size === null || size === 0) continue;
    const leverage = record(position.leverage);
    const value = num(leverage?.value);
    positions.push({
      coin: position.coin,
      size,
      entry: num(position.entryPx),
      exactEntry: exactEntry(position.entryPx, size, num(position.positionValue), num(position.unrealizedPnl)),
      value: num(position.positionValue),
      pnl: num(position.unrealizedPnl),
      liquidation: num(position.liquidationPx),
      margin: num(position.marginUsed),
      leverage: leverage && typeof leverage.type === "string" && value !== null ? { type: leverage.type, value } : null,
      roe: num(position.returnOnEquity),
      fundingPaid: num(record(position.cumFunding)?.sinceOpen),
    });
  }
  return { accountValue, withdrawable, positions, crossValue: num(record(state.crossMarginSummary)?.accountValue), crossMaintenance: num(state.crossMaintenanceMarginUsed) };
}

/** USDC in the spot clearinghouse: what a unified account trades from. */
export function parseSpotUsdc(body: unknown): Readonly<{ total: number; hold: number }> | null {
  const balances = record(body)?.balances;
  if (!Array.isArray(balances)) return null;
  const usdc = balances.map(record).find((entry) => entry?.coin === "USDC");
  if (!usdc) return { total: 0, hold: 0 };
  const total = num(usdc.total);
  const hold = num(usdc.hold);
  return total === null || hold === null ? null : { total, hold };
}

export type AccountMode = "standard" | "unified";

/** `userAbstraction`: a unified account (or portfolio margin) keeps its USDC in spot; every other mode keeps it per dex. */
export function parseAccountMode(body: unknown): AccountMode | null {
  if (typeof body !== "string") return null;
  return body === "unifiedAccount" || body === "portfolioMargin" ? "unified" : "standard";
}

/** `maxBuilderFee`: the fee the person approved for a builder, in tenths of a basis point. */
export function parseMaxBuilderFee(body: unknown): number | null {
  const value = num(body);
  return value !== null && value >= 0 ? value : null;
}

export type ApprovedAgent = Readonly<{ name: string; address: string; validUntil: number | null }>;

/** `extraAgents`: the named trading keys an account approved. */
export function parseAgents(body: unknown): readonly ApprovedAgent[] | null {
  if (!Array.isArray(body)) return null;
  return body
    .map(record)
    .filter((entry): entry is Record<string, unknown> => entry !== null && typeof entry.address === "string")
    .map((entry) => ({ name: typeof entry.name === "string" ? entry.name : "", address: String(entry.address).toLowerCase(), validUntil: num(entry.validUntil) }));
}

/**
 * `userFees.activeReferralDiscount`: the share Hyperliquid takes off the person's fee for the referral code they came
 * with — 0.04 for a code's 4 % —, 0 without one. `userCrossRate` and `userAddRate` are the tier's rates before it: on
 * twelve mainnet accounts with a code every taker fill paid `userCrossRate × (1 − discount)`, to the sixth digit.
 */
function referralCut(body: unknown): number {
  const cut = num(record(body)?.activeReferralDiscount);
  return cut !== null && cut > 0 && cut < 1 ? cut : 0;
}

/** `userFees.userCrossRate`: the person's taker rate on perps, as a fraction — the referral code's discount taken off. */
export function parseTakerRate(body: unknown): number | null {
  const rate = num(record(body)?.userCrossRate);
  return rate !== null && rate >= 0 && rate < 0.01 ? rate * (1 - referralCut(body)) : null;
}

/**
 * `userFees.userAddRate`: the person's maker rate on perps, as a fraction (Hyperliquid's base: 0.015 %) — a fee less the
 * referral code's discount; a rebate (below zero) as it is.
 */
export function parseMakerRate(body: unknown): number | null {
  const rate = num(record(body)?.userAddRate);
  if (rate === null || !(rate > -0.01 && rate < 0.01)) return null;
  return rate > 0 ? rate * (1 - referralCut(body)) : rate;
}

/** `userRole`: whether the address has ever had a HyperCore account. */
export function parseRole(body: unknown): "missing" | "user" | "agent" | "other" | null {
  const role = record(body)?.role;
  if (typeof role !== "string") return null;
  return role === "missing" ? "missing" : role === "user" ? "user" : role === "agent" ? "agent" : "other";
}

/* ------------------------------------------------------------ candles -- */

export type PerpCandle = Readonly<{ time: number; open: number; high: number; low: number; close: number; volume: number }>;

/** `candleSnapshot` (or a `candle` message of the socket): seconds, numbers, the volume in dollars. */
export function parseCandle(raw: unknown): PerpCandle | null {
  const c = record(raw);
  const t = num(c?.t);
  const open = num(c?.o);
  const high = num(c?.h);
  const low = num(c?.l);
  const close = num(c?.c);
  const volume = num(c?.v);
  if (t === null || open === null || high === null || low === null || close === null || volume === null) return null;
  return { time: Math.floor(t / 1000), open, high, low, close, volume: volume * close };
}

export function parseCandles(body: unknown): readonly PerpCandle[] | null {
  if (!Array.isArray(body)) return null;
  return body.map(parseCandle).filter((candle): candle is PerpCandle => candle !== null);
}

/* -------------------------------------------------------------- fills -- */

export type PerpFill = Readonly<{
  coin: string;
  time: number;
  price: number;
  size: number;
  side: "buy" | "sell";
  direction: string;
  /** Hyperliquid's own fee: the fill's total less the builder's (Hyperliquid's `fee` is «inclusive of builderFee»). */
  fee: number;
  /** Ryntra's builder fee on the fill, 0 without one. */
  builderFee: number;
  closedPnl: number;
  /** The position before the fill, signed (above zero — long); null when Hyperliquid does not say. */
  startPosition: number | null;
  hash: string;
  orderId: number;
  /** Hyperliquid's trade id: with the order id, what tells one fill from another (some fills carry a zero hash). */
  tradeId: number;
  /** The order's own id, lowercased, when it had one. */
  cloid?: string | null;
  /** A liquidation's fill: the account liquidated, lowercased (Hyperliquid's `liquidation.liquidatedUser`); none — not one. */
  liquidatedUser?: string | null;
}>;

/** `userFills`: the newest fills of an account, with Hyperliquid's fee and the builder's on each. */
export function parseFills(body: unknown): readonly PerpFill[] | null {
  if (!Array.isArray(body)) return null;
  const out: PerpFill[] = [];
  for (const raw of body) {
    const f = record(raw);
    const time = num(f?.time);
    const price = num(f?.px);
    const size = num(f?.sz);
    /* Perps of Hyperliquid's own dex only: spot pairs («@107», «PURR/USDC») and builders' markets («dex:COIN») are not
       futures, and a fee paid in another token is not dollars. */
    if (!f || typeof f.coin !== "string" || f.coin.includes(":") || f.coin.includes("/") || f.coin.startsWith("@") || (typeof f.feeToken === "string" && f.feeToken !== "USDC") || time === null || price === null || size === null) continue;
    out.push({
      coin: f.coin,
      time,
      price,
      size,
      side: f.side === "B" ? "buy" : "sell",
      direction: typeof f.dir === "string" ? f.dir : "",
      /* Hyperliquid's `fee` is the total, the builder's inside it (info endpoint, `userFills`, read 2026-10-14): split
         here once, so a sum of both fees never counts Ryntra's twice. */
      fee: (num(f.fee) ?? 0) - (num(f.builderFee) ?? 0),
      builderFee: num(f.builderFee) ?? 0,
      closedPnl: num(f.closedPnl) ?? 0,
      startPosition: num(f.startPosition),
      hash: typeof f.hash === "string" ? f.hash : "",
      orderId: num(f.oid) ?? 0,
      tradeId: num(f.tid) ?? 0,
      cloid: typeof f.cloid === "string" ? f.cloid.toLowerCase() : null,
      liquidatedUser: typeof record(f.liquidation)?.liquidatedUser === "string" ? String(record(f.liquidation)!.liquidatedUser).toLowerCase() : null,
    });
  }
  return out;
}

/**
 * Fills read twice — a snapshot, then the socket's deltas, or a read after an
 * action that overlaps them — counted once: the newest first, at most `limit`.
 */
export function mergeFills<F extends PerpFill>(kept: readonly F[], incoming: readonly F[], limit = 2_000): readonly F[] {
  const seen = new Set<string>();
  const out: F[] = [];
  for (const fill of [...incoming, ...kept]) {
    const id = `${fill.orderId}:${fill.tradeId}:${fill.time}:${fill.coin}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(fill);
  }
  return out.sort((a, b) => b.time - a.time).slice(0, limit);
}

/**
 * One row per order: Hyperliquid reports each partial fill on its own, with
 * the same order id, hash and time. Sizes and fees add up; the price is the
 * average weighted by size; the newest order first.
 */
export function fillsByOrder(fills: readonly PerpFill[]): readonly PerpFill[] {
  const byOrder = new Map<string, PerpFill>();
  for (const fill of fills) {
    const key = `${fill.orderId}:${fill.direction}:${fill.coin}`;
    const seen = byOrder.get(key);
    if (!seen) {
      byOrder.set(key, fill);
      continue;
    }
    const size = seen.size + fill.size;
    byOrder.set(key, {
      ...seen,
      time: Math.max(seen.time, fill.time),
      size,
      price: size > 0 ? (seen.price * seen.size + fill.price * fill.size) / size : seen.price,
      fee: seen.fee + fill.fee,
      builderFee: seen.builderFee + fill.builderFee,
      closedPnl: seen.closedPnl + fill.closedPnl,
    });
  }
  return [...byOrder.values()].sort((a, b) => b.time - a.time);
}

/** Where a person reads their own account on Hyperliquid's explorer. */
export function hyperliquidAccountUrl(address: string): string {
  return `https://app.hyperliquid.xyz/explorer/address/${address.toLowerCase()}`;
}

export function hyperliquidTxUrl(hash: string): string {
  return `https://app.hyperliquid.xyz/explorer/tx/${hash}`;
}

/** The market's page on Hyperliquid itself — for a position opened there, managed there. */
export function hyperliquidTradeUrl(coin: string): string {
  return `https://app.hyperliquid.xyz/trade/${encodeURIComponent(coin)}`;
}

/** Hyperliquid's own mark of a coin; a coin it has none for answers with a page, never an image — the letter stays. */
export function hyperliquidCoinIcon(coin: string): string {
  return `https://app.hyperliquid.xyz/coins/${encodeURIComponent(coin)}.svg`;
}

/* ------------------------------------------------------------- orders -- */

/** What an order is, as the ticket names it — from Hyperliquid's `orderType` (testnet, 11.10). */
export type PerpOrderType = "limit" | "stopMarket" | "stopLimit" | "takeProfitMarket" | "takeProfitLimit" | "trailing" | "market" | "unknown";

export type PerpOrder = Readonly<{
  oid: number;
  cloid: string | null;
  coin: string;
  side: "buy" | "sell";
  type: PerpOrderType;
  /** The limit; for a trigger at the market, the furthest it may fill. */
  limitPrice: number;
  triggerPrice: number | null;
  /** Hyperliquid's words for when it fires: «Price above 2865.6», «Activation immediate, retracement 1.5%, best 82387». */
  triggerCondition: string | null;
  size: number;
  originalSize: number;
  reduceOnly: boolean;
  /** «Gtc», «Alo», «Ioc», or null for a trigger. */
  tif: string | null;
  /** TP or SL on a whole position, or a leg of a bracket waiting for its order. */
  positionTpsl: boolean;
  time: number;
  /**
   * The legs that ride on it — a bracket's take-profit and stop (`normalTpsl`), as Hyperliquid names them in `children`.
   * They are listed on their own too while they wait for it, and go when it is cancelled (testnet, 01.11).
   */
  children: readonly PerpOrder[];
}>;

const ORDER_TYPES: Readonly<Record<string, PerpOrderType>> = {
  Limit: "limit",
  Market: "market",
  "Stop Market": "stopMarket",
  "Stop Limit": "stopLimit",
  "Take Profit Market": "takeProfitMarket",
  "Take Profit Limit": "takeProfitLimit",
  "Trailing Stop Market": "trailing",
};

/** One order as `frontendOpenOrders` and `historicalOrders` write it. */
export function parsePerpOrder(raw: unknown): PerpOrder | null {
  const order = record(raw);
  const oid = num(order?.oid);
  const limitPrice = num(order?.limitPx);
  const size = num(order?.sz);
  if (!order || oid === null || limitPrice === null || size === null || typeof order.coin !== "string") return null;
  const trigger = num(order.triggerPx);
  const kind = typeof order.orderType === "string" ? (ORDER_TYPES[order.orderType] ?? (/trailing/i.test(order.orderType) ? "trailing" : "unknown")) : "unknown";
  return {
    oid,
    cloid: typeof order.cloid === "string" ? order.cloid.toLowerCase() : null,
    coin: order.coin,
    side: order.side === "B" ? "buy" : "sell",
    type: kind,
    limitPrice,
    triggerPrice: order.isTrigger === true && trigger !== null && trigger > 0 ? trigger : null,
    triggerCondition: order.isTrigger === true && typeof order.triggerCondition === "string" ? order.triggerCondition : null,
    size,
    originalSize: num(order.origSz) ?? size,
    reduceOnly: order.reduceOnly === true,
    tif: typeof order.tif === "string" ? order.tif : null,
    positionTpsl: order.isPositionTpsl === true,
    time: num(order.timestamp) ?? 0,
    children: Array.isArray(order.children) ? order.children.map(parsePerpOrder).filter((child): child is PerpOrder => child !== null) : [],
  };
}

/** `frontendOpenOrders`: the account's open orders, newest first; null when the answer is not a list. */
export function parseOpenOrders(body: unknown): readonly PerpOrder[] | null {
  if (!Array.isArray(body)) return null;
  return body
    .map(parsePerpOrder)
    .filter((order): order is PerpOrder => order !== null)
    .sort((a, b) => b.time - a.time);
}

/** Hyperliquid's word for what became of an order, as the history says it. */
export type PerpOrderStatus = "open" | "filled" | "canceled" | "triggered" | "rejected" | "marginCanceled" | "unknown";

export type PerpOrderRecord = Readonly<{ order: PerpOrder; status: PerpOrderStatus; word: string; at: number }>;

/** `historicalOrders`: the account's recent orders and what became of each — one row an order — newest first; null when not a list. */
export function parseOrderHistory(body: unknown, limit = 200): readonly PerpOrderRecord[] | null {
  if (!Array.isArray(body)) return null;
  const out: PerpOrderRecord[] = [];
  for (const raw of body) {
    const entry = record(raw);
    const order = parsePerpOrder(entry?.order);
    if (!entry || !order) continue;
    const word = typeof entry.status === "string" ? entry.status : "";
    const status: PerpOrderStatus =
      word === "open" || word === "filled" || word === "canceled" || word === "triggered" || word === "marginCanceled"
        ? word
        : /rejected$/i.test(word)
          ? "rejected"
          : /canceled$/i.test(word)
            ? "canceled"
            : "unknown";
    out.push({ order, status, word, at: num(entry.statusTimestamp) ?? order.time });
  }
  /* Hyperliquid writes one record per state of an order — «open», then «canceled» (testnet, 11.10): the latest one says what
     became of it. */
  const latest = new Map<number, PerpOrderRecord>();
  for (const entry of out) {
    const kept = latest.get(entry.order.oid);
    if (!kept || entry.at > kept.at || (entry.at === kept.at && kept.status === "open")) latest.set(entry.order.oid, entry);
  }
  return [...latest.values()].sort((a, b) => b.at - a.at).slice(0, limit);
}
