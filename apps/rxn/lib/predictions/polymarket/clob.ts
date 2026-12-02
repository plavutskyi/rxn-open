/**
 * Direct Polymarket CLOB public data reader (L2 orderbook, price history, live builder fee rates).
 * Runs server-side (read mode) or browser-side (trade mode). Zero secrets required.
 */

import { clampBuilderMakerBps, clampBuilderTakerBps } from '../../../engine/polymarket-quote.ts';

export const POLYMARKET_CLOB_URL = 'https://clob.polymarket.com';
const CLOB_TIMEOUT_MS = 6_000;

export type PmBookLevel = Readonly<{ price: number; size: number }>;

export type PmOrderBook = Readonly<{
  tokenId: string;
  bids: readonly PmBookLevel[];
  asks: readonly PmBookLevel[];
  bestBid: number | null;
  bestAsk: number | null;
  mid: number | null;
  spreadCents: number | null;
  tickSize: number;
  minOrderSize: number;
  negRisk: boolean;
}>;

export type PmHistoryPoint = Readonly<{ t: number; p: number }>;

function parseLevels(raw: unknown, sortDesc: boolean): readonly PmBookLevel[] {
  if (!Array.isArray(raw)) return [];
  const levels: PmBookLevel[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const r = row as { price?: unknown; size?: unknown };
    const price = Number(r.price);
    const size = Number(r.size);
    if (!Number.isFinite(price) || !Number.isFinite(size) || price <= 0 || price >= 1 || size <= 0) continue;
    levels.push({ price, size });
  }
  levels.sort((a, b) => (sortDesc ? b.price - a.price : a.price - b.price));
  return levels.slice(0, 24);
}

/** Normalize raw Polymarket CLOB `/book` JSON payload (pure, unit-testable). */
export function parseClobOrderBook(tokenId: string, raw: unknown): PmOrderBook | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const bids = parseLevels(r.bids, true);
  const asks = parseLevels(r.asks, false);
  const bestBid = bids[0]?.price ?? null;
  const bestAsk = asks[0]?.price ?? null;
  const mid =
    bestBid !== null && bestAsk !== null
      ? Number(((bestBid + bestAsk) / 2).toFixed(4))
      : bestAsk ?? bestBid;
  const spreadCents =
    bestBid !== null && bestAsk !== null ? Number(Math.max(0, (bestAsk - bestBid) * 100).toFixed(2)) : null;
  const tickRaw = Number(r.tick_size);
  const minRaw = Number(r.min_order_size);
  return {
    tokenId,
    bids,
    asks,
    bestBid,
    bestAsk,
    mid,
    spreadCents,
    tickSize: Number.isFinite(tickRaw) && tickRaw > 0 ? tickRaw : 0.01,
    minOrderSize: Number.isFinite(minRaw) && minRaw > 0 ? minRaw : 5,
    negRisk: Boolean(r.neg_risk),
  };
}

/** Fetch live CLOB L2 orderbook for one Polymarket outcome token. */
export async function fetchPolymarketBook(
  tokenId: string,
  baseUrl = POLYMARKET_CLOB_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<PmOrderBook | null> {
  if (!/^[0-9a-zA-Z]{1,100}$/.test(tokenId)) return null;
  const base = baseUrl.replace(/\/$/, '');
  try {
    const res = await fetchImpl(`${base}/book?token_id=${encodeURIComponent(tokenId)}`, {
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(CLOB_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return parseClobOrderBook(tokenId, await res.json());
  } catch {
    return null;
  }
}

/** Fetch CLOB price history (`6h`, `1d`, `1w`, `max`) for EventPage probability river. */
export async function fetchPolymarketHistory(
  tokenId: string,
  interval: '6h' | '1d' | '1w' | 'max' = '1w',
  baseUrl = POLYMARKET_CLOB_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<readonly PmHistoryPoint[]> {
  if (!/^[0-9a-zA-Z]{1,100}$/.test(tokenId)) return [];
  const base = baseUrl.replace(/\/$/, '');
  const fidelity = interval === '6h' ? 5 : interval === '1d' ? 15 : interval === '1w' ? 60 : 360;
  try {
    const res = await fetchImpl(
      `${base}/prices-history?market=${encodeURIComponent(tokenId)}&interval=${interval}&fidelity=${fidelity}`,
      {
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(CLOB_TIMEOUT_MS),
      },
    );
    if (!res.ok) return [];
    const body = (await res.json()) as { history?: unknown };
    if (!Array.isArray(body?.history)) return [];
    const pts: PmHistoryPoint[] = [];
    for (const row of body.history) {
      if (!row || typeof row !== 'object') continue;
      const pt = row as { t?: unknown; p?: unknown };
      const t = Number(pt.t);
      const p = Number(pt.p);
      if (!Number.isFinite(t) || !Number.isFinite(p) || p < 0 || p > 1) continue;
      pts.push({ t: t > 1e12 ? t : t * 1000, p });
    }
    return pts;
  } catch {
    return [];
  }
}

/** Fetch live builder fee rates configured in Polymarket Builder Profile (with safe fallback). */
export async function fetchLiveBuilderFeeRates(
  builderCode: string | null,
  fallback: Readonly<{ takerBps: number; makerBps: number }>,
  baseUrl = POLYMARKET_CLOB_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<Readonly<{ takerBps: number; makerBps: number; live: boolean }>> {
  if (!builderCode || !/^0x[0-9a-fA-F]{64}$/.test(builderCode)) {
    return { takerBps: fallback.takerBps, makerBps: fallback.makerBps, live: false };
  }
  const base = baseUrl.replace(/\/$/, '');
  try {
    const res = await fetchImpl(`${base}/builder/fees/${builderCode}`, {
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return { takerBps: fallback.takerBps, makerBps: fallback.makerBps, live: false };
    const data = (await res.json()) as {
      builder_taker_fee_rate_bps?: unknown;
      builder_maker_fee_rate_bps?: unknown;
      taker_fee_bps?: unknown;
      maker_fee_bps?: unknown;
      takerFeeBps?: unknown;
      makerFeeBps?: unknown;
    };
    const rawTaker = data?.builder_taker_fee_rate_bps ?? data?.taker_fee_bps ?? data?.takerFeeBps;
    const rawMaker = data?.builder_maker_fee_rate_bps ?? data?.maker_fee_bps ?? data?.makerFeeBps;
    if (rawTaker === undefined || rawMaker === undefined) {
      return { takerBps: fallback.takerBps, makerBps: fallback.makerBps, live: false };
    }
    const taker = Number(rawTaker);
    const maker = Number(rawMaker);
    if (!Number.isFinite(taker) || !Number.isFinite(maker)) {
      return { takerBps: fallback.takerBps, makerBps: fallback.makerBps, live: false };
    }
    return {
      takerBps: clampBuilderTakerBps(taker),
      makerBps: clampBuilderMakerBps(maker),
      live: true,
    };
  } catch {
    return { takerBps: fallback.takerBps, makerBps: fallback.makerBps, live: false };
  }
}
