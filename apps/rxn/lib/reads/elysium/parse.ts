/**
 * The sources' answers read into RXN's own shapes: GeckoTerminal's pools, tokens and token info (JSON:API,
 * numbers as strings), DexScreener's pairs, DefiLlama's chain TVL and the bridge's holdings, Elysium's blocks (hex). A
 * field that is not what it should be is null — never a zero, never a guess — and a pool or a pair of another chain is
 * left out.
 *
 * - **A pool's id** is a contract's address (20 bytes) or, on a DEX that keeps every pool in one contract — Uniswap v4,
 *   Montra — the pool's 32-byte id (`POOL_ID_PATTERN`): GeckoTerminal named every one of Elysium's 20 newest pools so on
 *   11 November 2026. A token is always a 20-byte address.
 * - **Native HYPE** — the gas, with no contract — is the zero address in both sources' pools (`chain.ts` `ELYSIUM_NATIVE`).
 * - **Not read is said as not read**: an item of Elysium's that is not in a form these readers know is counted
 *   (`unread`), never dropped as if the source had not listed it — an empty list for that reason is not «none».
 *
 * Pure, relative imports only: `node --test` imports this module directly.
 */

import { ELYSIUM_CHAIN, lowerOf } from './chain.ts';

type Rec = Record<string, unknown>;
const rec = (value: unknown): Rec | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/** A number from a number or its text; null for anything else, a negative included where it means nothing. */
export const numberOf = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const amountOf = (value: unknown): number | null => {
  const n = numberOf(value);
  return n !== null && n >= 0 ? n : null;
};
const textOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, 80) : null);
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const addressOf = (value: unknown): string | null => (typeof value === 'string' && ADDRESS.test(value) ? lowerOf(value) : null);
/** A pool's id as an answer gives it: a 20-byte address, or a 32-byte id of a singleton DEX's pool (Uniswap v4, Montra). */
export const POOL_ID_PATTERN = '^0x([0-9a-f]{40}|[0-9a-f]{64})$';
const POOL_ID = /^0x(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/;
const poolIdOf = (value: unknown): string | null => (typeof value === 'string' && POOL_ID.test(value) ? lowerOf(value) : null);
const timeOf = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== 'string') return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
};

export type TokenRef = Readonly<{ address: string; symbol: string | null; name: string | null }>;

export type PoolRow = Readonly<{
  pool: string;
  name: string | null;
  dex: string | null;
  createdAt: number | null;
  base: TokenRef;
  quote: TokenRef;
  /** The price of the base token, and of the quote token, in dollars. */
  basePriceUsd: number | null;
  quotePriceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  buys24h: number | null;
  sells24h: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  change24hPct: number | null;
  source: 'geckoterminal' | 'dexscreener';
}>;

/** GeckoTerminal names a thing `<network>_<id>`: whether the network is Elysium's, and the id after it. */
function gtIdOf(id: unknown): Readonly<{ elysium: boolean; rest: string }> | null {
  if (typeof id !== 'string') return null;
  const at = id.indexOf('_');
  return at < 0 ? null : { elysium: id.slice(0, at) === ELYSIUM_CHAIN.geckoterminal, rest: id.slice(at + 1) };
}

/** A token's address from GeckoTerminal's id, when the network is Elysium's. */
function gtIdAddress(id: unknown): string | null {
  const named = gtIdOf(id);
  return named?.elysium ? addressOf(named.rest) : null;
}

/** A JSON:API answer's `included` by type and id. */
function includedOf(body: unknown): Map<string, Rec> {
  const out = new Map<string, Rec>();
  for (const item of list(rec(body)?.included)) {
    const r = rec(item);
    if (r && typeof r.type === 'string' && typeof r.id === 'string') out.set(`${r.type}:${r.id}`, rec(r.attributes) ?? {});
  }
  return out;
}

function gtToken(rel: unknown, included: Map<string, Rec>): TokenRef | null {
  const id = rec(rec(rel)?.data)?.id;
  const address = gtIdAddress(id);
  if (!address) return null;
  const attrs = included.get(`token:${String(id)}`) ?? null;
  return { address, symbol: textOf(attrs?.symbol), name: textOf(attrs?.name) };
}

/**
 * What a source listed, read: the rows, and how many of Elysium's items it listed could not be read — an id or a token
 * in a form these readers do not know. Another chain's items are neither: they are left out, as they should be.
 */
export type Read<T> = Readonly<{ rows: T[]; unread: number }>;

/** GeckoTerminal's pools (`new_pools`, a token's `pools`), with their tokens and dex when the answer includes them. */
export function parseGtPools(body: unknown): Read<PoolRow> {
  const included = includedOf(body);
  const rows: PoolRow[] = [];
  let unread = 0;
  for (const item of list(rec(body)?.data)) {
    const r = rec(item);
    if (!r || r.type !== 'pool') continue;
    const named = gtIdOf(r.id);
    /* A pool of another network is not Elysium's pool: left out, not «unread». */
    if (named && !named.elysium) continue;
    const a = rec(r.attributes) ?? {};
    const rel = rec(r.relationships) ?? {};
    const pool = poolIdOf(a.address) ?? (named ? poolIdOf(named.rest) : null);
    const base = gtToken(rel.base_token, included);
    const quote = gtToken(rel.quote_token, included);
    if (!pool || !base || !quote || !named) {
      unread += 1;
      continue;
    }
    const dexId = rec(rec(rel.dex)?.data)?.id;
    const tx = rec(rec(a.transactions)?.h24);
    rows.push({
      pool,
      name: textOf(a.name),
      dex: textOf(included.get(`dex:${String(dexId)}`)?.name) ?? textOf(dexId),
      createdAt: timeOf(a.pool_created_at),
      base,
      quote,
      basePriceUsd: amountOf(a.base_token_price_usd),
      quotePriceUsd: amountOf(a.quote_token_price_usd),
      liquidityUsd: amountOf(a.reserve_in_usd),
      volume24hUsd: amountOf(rec(a.volume_usd)?.h24),
      buys24h: amountOf(tx?.buys),
      sells24h: amountOf(tx?.sells),
      fdvUsd: amountOf(a.fdv_usd),
      marketCapUsd: amountOf(a.market_cap_usd),
      change24hPct: numberOf(rec(a.price_change_percentage)?.h24),
      source: 'geckoterminal',
    });
  }
  return { rows, unread };
}

/** DexScreener's pairs (`token-pairs/v1`, `tokens/v1` — a list; `latest/dex/*` — `{ pairs }`), Elysium's only. */
export function parseDsPairs(body: unknown): Read<PoolRow> {
  const pairs = Array.isArray(body) ? body : list(rec(body)?.pairs);
  const rows: PoolRow[] = [];
  let unread = 0;
  for (const item of pairs) {
    const p = rec(item);
    if (!p || p.chainId !== ELYSIUM_CHAIN.dexscreener) continue;
    const pool = poolIdOf(p.pairAddress);
    const b = rec(p.baseToken);
    const q = rec(p.quoteToken);
    const baseAddress = addressOf(b?.address);
    const quoteAddress = addressOf(q?.address);
    if (!pool || !baseAddress || !quoteAddress) {
      unread += 1;
      continue;
    }
    const priceUsd = amountOf(p.priceUsd);
    const priceNative = amountOf(p.priceNative);
    const tx = rec(rec(p.txns)?.h24);
    rows.push({
      pool,
      name: textOf(b?.symbol) && textOf(q?.symbol) ? `${textOf(b?.symbol)} / ${textOf(q?.symbol)}` : null,
      dex: textOf(p.dexId),
      createdAt: timeOf(p.pairCreatedAt),
      base: { address: baseAddress, symbol: textOf(b?.symbol), name: textOf(b?.name) },
      quote: { address: quoteAddress, symbol: textOf(q?.symbol), name: textOf(q?.name) },
      basePriceUsd: priceUsd,
      /* The quote's dollar price, from the base's in dollars and in the quote. */
      quotePriceUsd: priceUsd !== null && priceNative ? priceUsd / priceNative : null,
      liquidityUsd: amountOf(rec(p.liquidity)?.usd),
      volume24hUsd: amountOf(rec(p.volume)?.h24),
      buys24h: amountOf(tx?.buys),
      sells24h: amountOf(tx?.sells),
      fdvUsd: amountOf(p.fdv),
      marketCapUsd: amountOf(p.marketCap),
      change24hPct: numberOf(rec(p.priceChange)?.h24),
      source: 'dexscreener',
    });
  }
  return { rows, unread };
}

export type HolderShares = Readonly<{ count: number | null; top10Pct: number | null; asOf: number | null }>;

/** GeckoTerminal's token info: the holders — their count and the ten largest's share — when it gives them; null when it does not. */
export function parseGtHolders(body: unknown): HolderShares | null {
  const holders = rec(rec(rec(rec(body)?.data)?.attributes)?.holders);
  if (!holders) return null;
  const shares = rec(holders.distribution_percentage);
  const top = numberOf(shares?.top_10 ?? shares?.top10);
  const count = numberOf(holders.count);
  if (top === null && count === null) return null;
  return { count: count !== null && Number.isInteger(count) && count >= 0 ? count : null, top10Pct: top !== null && top >= 0 && top <= 100 ? top : null, asOf: timeOf(holders.last_updated) };
}

/** GeckoTerminal's token info: its name and symbol, when it knows the token. */
export function parseGtInfo(body: unknown): Readonly<{ address: string; symbol: string | null; name: string | null }> | null {
  const data = rec(rec(body)?.data);
  const a = rec(data?.attributes);
  const address = addressOf(a?.address) ?? gtIdAddress(data?.id);
  return address ? { address, symbol: textOf(a?.symbol), name: textOf(a?.name) } : null;
}

/** GeckoTerminal's simple prices: dollars by token address (lower case). */
export function parseGtPrices(body: unknown): Map<string, number> {
  const prices = rec(rec(rec(rec(body)?.data)?.attributes)?.token_prices);
  const out = new Map<string, number>();
  for (const [address, value] of Object.entries(prices ?? {})) {
    const a = addressOf(address);
    const n = amountOf(value);
    if (a && n !== null && n > 0) out.set(a, n);
  }
  return out;
}

export type TvlPoint = Readonly<{ date: number; value: number }>;

/** DefiLlama's history of a chain's TVL: `[{ date, tvl }]`, dates in seconds. */
export function parseChainTvl(body: unknown): TvlPoint[] {
  return list(body)
    .map((item) => ({ date: numberOf(rec(item)?.date), value: amountOf(rec(item)?.tvl) }))
    .filter((p): p is TvlPoint => p.date !== null && p.value !== null)
    .sort((a, b) => a.date - b.date);
}

/** Keys of DefiLlama's `chainTvls` that are not the chain itself: borrowed, staking and the like. */
const NOT_A_CHAIN = /-|^(borrowed|staking|pool2|vesting|offers|treasury)$/i;
/** HYPE as DefiLlama may key it in a protocol's tokens: by symbol, wrapped, or by CoinGecko's id. */
const HYPE_KEY = /^(w?hype|hyperliquid)$/i;

export type BridgeHeld = Readonly<{ name: string | null; days: { date: number; hype: number | null; usd: number | null }[] }>;

/**
 * DefiLlama's protocol answer for the bridge: what it held day by day — its dollars (`tvl`) and its HYPE (`tokens`) —
 * from the top-level series, or summed over its chains when it has none. Null when the answer is not a protocol.
 */
export function parseBridge(body: unknown): BridgeHeld | null {
  const b = rec(body);
  if (!b) return null;
  const chains = Object.entries(rec(b.chainTvls) ?? {}).filter(([name]) => !NOT_A_CHAIN.test(name)).map(([, v]) => rec(v) ?? {});
  const tvlSeries = Array.isArray(b.tvl) ? [b.tvl] : chains.map((c) => list(c.tvl));
  const tokenSeries = Array.isArray(b.tokens) ? [b.tokens] : chains.map((c) => list(c.tokens));
  if (tvlSeries.every((s) => list(s).length === 0)) return null;
  const usd = new Map<number, number>();
  for (const series of tvlSeries) {
    for (const item of list(series)) {
      const date = numberOf(rec(item)?.date);
      const value = amountOf(rec(item)?.totalLiquidityUSD);
      if (date !== null && value !== null) usd.set(date, (usd.get(date) ?? 0) + value);
    }
  }
  const hype = new Map<number, number>();
  for (const series of tokenSeries) {
    for (const item of list(series)) {
      const date = numberOf(rec(item)?.date);
      const tokens = rec(rec(item)?.tokens);
      if (date === null || !tokens) continue;
      const amounts = Object.entries(tokens).filter(([key]) => HYPE_KEY.test(key)).map(([, v]) => amountOf(v));
      if (amounts.length > 0 && amounts.every((a) => a !== null)) hype.set(date, (hype.get(date) ?? 0) + amounts.reduce((s, a) => s + a!, 0));
    }
  }
  const dates = [...new Set([...usd.keys(), ...hype.keys()])].sort((x, y) => x - y);
  return { name: textOf(b.name), days: dates.map((date) => ({ date, hype: hype.get(date) ?? null, usd: usd.get(date) ?? null })) };
}

export type Block = Readonly<{ number: number; timestamp: number; transactions: number | null }>;

const hexOf = (value: unknown): number | null => (typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value) ? Number.parseInt(value, 16) : null);
export { hexOf };

/** A block from `eth_getBlockByNumber` (without the transactions' bodies): its number, time (seconds) and how many it holds. */
export function parseBlock(value: unknown): Block | null {
  const b = rec(value);
  const number = hexOf(b?.number);
  const timestamp = hexOf(b?.timestamp);
  if (number === null || timestamp === null) return null;
  return { number, timestamp, transactions: Array.isArray(b?.transactions) ? b!.transactions.length : null };
}

/** HYPE's mark, oracle and mid on HyperCore from Hyperliquid's `metaAndAssetCtxs` of its own perps. */
export function hypeOnCore(body: unknown): Readonly<{ mark: number | null; oracle: number | null; mid: number | null }> | null {
  if (!Array.isArray(body) || body.length < 2) return null;
  const universe = list(rec(body[0])?.universe);
  const at = universe.findIndex((u) => rec(u)?.name === 'HYPE');
  const ctx = rec(list(body[1])[at]);
  if (at < 0 || !ctx) return null;
  return { mark: amountOf(ctx.markPx), oracle: amountOf(ctx.oraclePx), mid: amountOf(ctx.midPx) };
}
