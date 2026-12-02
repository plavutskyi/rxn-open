/**
 * Hyperliquid's spot pairs, read from `spotMetaAndAssetCtxs` — for the
 * screener first; trading spot is a row of its own.
 *
 * - **A pair** joins two tokens of the token list (`tokens: [base, quote]`,
 *   each the token's `index`). Its coin — what its book, trades and candles
 *   are asked by — is its `name`: «PURR/USDC» for the first, canonical pair,
 *   «@107» for the rest. The person reads base/quote by the tokens' names.
 * - **The asset id** an order names: `10000 + the pair's index`
 *   (for-developers/api/asset-ids).
 * - **Its size** is cut to the base token's `szDecimals`.
 * - **The context** of a pair is found by its coin, not by its place: a
 *   context that names no coin is taken by place, one that names another
 *   coin never is.
 *
 * - **Its fills and the account's rates**: `userFills` on spot pairs, for the trade record — the fee and the
 *   builder's in the token they were taken in, and in dollars; `userFees`' spot rates for the spot ticket
 *   (`spot-order.ts`, the order's arithmetic).
 *
 * Reads only. Relative imports only: `node --test` imports this module directly.
 */

import { spotAssetId } from "./dexes.ts";
import type { InfoFetch } from "./info.ts";

export type SpotToken = Readonly<{ index: number; name: string; szDecimals: number; weiDecimals: number; canonical: boolean; tokenId: string | null; evmContract: string | null; fullName: string | null }>;

export type SpotMarket = Readonly<{
  /** The id an order names: 10000 + `index`. */
  asset: number;
  index: number;
  /** What the book, trades and candles are asked by: «PURR/USDC» or «@107». */
  coin: string;
  base: string;
  quote: string;
  /** The tokens' own names: «HYPE/USDC». */
  pair: string;
  baseToken: number;
  quoteToken: number;
  /** The base token's lot: a size is cut to this many decimals. */
  szDecimals: number;
  canonical: boolean;
  mark: number | null;
  mid: number | null;
  change24h: number | null;
  /** Dollars traded in the last day. */
  volume24h: number | null;
  circulatingSupply: number | null;
}>;

export type SpotRead = Readonly<{ tokens: readonly SpotToken[]; markets: readonly SpotMarket[] }>;

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);
const num = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const whole = (value: unknown): number | null => {
  const n = num(value);
  return n !== null && Number.isSafeInteger(n) && n >= 0 ? n : null;
};

/** `spotMeta.tokens`, by each token's own `index`. */
export function parseSpotTokens(meta: unknown): ReadonlyMap<number, SpotToken> {
  const out = new Map<number, SpotToken>();
  const tokens = record(meta)?.tokens;
  if (!Array.isArray(tokens)) return out;
  for (const raw of tokens) {
    const token = record(raw);
    const index = whole(token?.index);
    const name = text(token?.name);
    const szDecimals = whole(token?.szDecimals);
    if (!token || index === null || !name || szDecimals === null || out.has(index)) continue;
    out.set(index, {
      index,
      name,
      szDecimals,
      weiDecimals: whole(token.weiDecimals) ?? szDecimals,
      canonical: token.isCanonical === true,
      tokenId: text(token.tokenId),
      evmContract: text(record(token.evmContract)?.address ?? token.evmContract)?.toLowerCase() ?? null,
      fullName: text(token.fullName),
    });
  }
  return out;
}

/** `spotMetaAndAssetCtxs`: every pair whose tokens are known, with its id and its last day. Null when not that answer. */
export function parseSpotMarkets(body: unknown): SpotRead | null {
  if (!Array.isArray(body) || body.length < 2) return null;
  const meta = record(body[0]);
  const ctxs = body[1];
  const universe = meta?.universe;
  if (!meta || !Array.isArray(universe) || !Array.isArray(ctxs)) return null;
  const tokens = parseSpotTokens(meta);
  const byCoin = new Map<string, Record<string, unknown>>();
  for (const raw of ctxs) {
    const ctx = record(raw);
    const coin = text(ctx?.coin);
    if (ctx && coin && !byCoin.has(coin)) byCoin.set(coin, ctx);
  }
  const markets: SpotMarket[] = [];
  const seen = new Set<number>();
  universe.forEach((raw, place) => {
    const pair = record(raw);
    const index = whole(pair?.index);
    const coin = text(pair?.name);
    const legs = pair?.tokens;
    if (!pair || index === null || !coin || !Array.isArray(legs) || legs.length !== 2 || seen.has(index)) return;
    const base = tokens.get(whole(legs[0]) ?? -1);
    const quote = tokens.get(whole(legs[1]) ?? -1);
    if (!base || !quote) return;
    let asset: number;
    try {
      asset = spotAssetId(index);
    } catch {
      return;
    }
    seen.add(index);
    const placed = record(ctxs[place]);
    const ctx = byCoin.get(coin) ?? (placed && placed.coin === undefined ? placed : null);
    const mark = num(ctx?.markPx);
    const prev = num(ctx?.prevDayPx);
    markets.push({
      asset,
      index,
      coin,
      base: base.name,
      quote: quote.name,
      pair: `${base.name}/${quote.name}`,
      baseToken: base.index,
      quoteToken: quote.index,
      szDecimals: base.szDecimals,
      canonical: pair.isCanonical === true,
      mark,
      mid: num(ctx?.midPx) ?? mark,
      change24h: mark !== null && prev ? ((mark - prev) / prev) * 100 : null,
      volume24h: num(ctx?.dayNtlVlm),
      circulatingSupply: num(ctx?.circulatingSupply),
    });
  });
  return { tokens: [...tokens.values()].sort((a, b) => a.index - b.index), markets };
}

/** Every spot pair, read once. Throws when Hyperliquid's answer is not the spot meta. */
export async function readSpot(info: InfoFetch, signal?: AbortSignal): Promise<SpotRead> {
  const read = parseSpotMarkets(await info({ type: "spotMetaAndAssetCtxs" }, signal));
  if (!read) throw new Error("Hyperliquid's spot meta is not the answer it documents.");
  return read;
}

/* ------------------------------------------------- the account -- */

/** `userFees`: the account's own spot rates — `userSpotCrossRate` taking, `userSpotAddRate` resting — as fractions; null where unread. */
export function parseSpotRates(body: unknown): Readonly<{ taker: number | null; maker: number | null }> {
  const fees = record(body);
  const taker = num(fees?.userSpotCrossRate);
  const maker = num(fees?.userSpotAddRate);
  return { taker: taker !== null && taker >= 0 && taker < 0.01 ? taker : null, maker: maker !== null && maker > -0.01 && maker < 0.01 ? maker : null };
}

/** One fill on spot, as the trade record shows it. */
export type SpotFill = Readonly<{
  coin: string;
  /** The tokens' names: «UBTC/USDC». */
  pair: string;
  base: string;
  quote: string;
  time: number;
  side: "buy" | "sell";
  price: number;
  size: number;
  /** In the quote token. */
  value: number;
  /** What the fees were taken from: the base on a buy, the quote on a sale. */
  feeToken: string;
  /** Hyperliquid's own fee, in `feeToken`: the fill's total less the builder's. */
  fee: number;
  /** The builder's fee, in `feeToken`. */
  builderFee: number;
  /** Both in dollars, at the fill's price when taken in the base; null when taken in a token the pair does not name. */
  feeUsd: number | null;
  builderFeeUsd: number | null;
  orderId: number;
  tradeId: number;
  hash: string;
  cloid: string | null;
}>;

/**
 * `userFills` as the trade record reads spot: the fills on the pairs it knows (by their coin — «@142», «PURR/USDC»),
 * newest first. Hyperliquid's `fee` holds the builder's: split once, so a sum of both never counts RXN's twice. A perp's
 * fill, or one on a pair not listed, is not here.
 */
export function parseSpotFills(body: unknown, pairs: ReadonlyMap<string, Readonly<{ pair: string; base: string; quote: string }>>): readonly SpotFill[] | null {
  if (!Array.isArray(body)) return null;
  const out: SpotFill[] = [];
  for (const raw of body) {
    const f = record(raw);
    const coin = typeof f?.coin === "string" ? f.coin : null;
    const known = coin ? pairs.get(coin) : undefined;
    const time = num(f?.time);
    const price = num(f?.px);
    const size = num(f?.sz);
    if (!f || !coin || !known || time === null || !(price !== null && price > 0) || !(size !== null && size > 0)) continue;
    const feeToken = typeof f.feeToken === "string" ? f.feeToken : known.quote;
    const total = num(f.fee) ?? 0;
    const builderFee = num(f.builderFee) ?? 0;
    const inUsd = (amount: number) => (feeToken === known.quote ? amount : feeToken === known.base ? amount * price : null);
    out.push({
      coin,
      pair: known.pair,
      base: known.base,
      quote: known.quote,
      time,
      side: f.side === "B" ? "buy" : "sell",
      price,
      size,
      value: price * size,
      feeToken,
      fee: total - builderFee,
      builderFee,
      feeUsd: inUsd(total - builderFee),
      builderFeeUsd: inUsd(builderFee),
      orderId: num(f.oid) ?? 0,
      tradeId: num(f.tid) ?? 0,
      hash: typeof f.hash === "string" ? f.hash : "",
      cloid: typeof f.cloid === "string" ? f.cloid.toLowerCase() : null,
    });
  }
  return out.sort((a, b) => b.time - a.time);
}
