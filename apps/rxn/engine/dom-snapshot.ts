/**
 * Pure L2 Order-Book Snapshot & DOM Replay engine for RXN Journal:
 * - Parses Hyperliquid `l2Book` responses at trade entry and exit into compact top-8 bid/ask depth ladders;
 * - Computes mid price, spread in basis points, top-of-book bid share (imbalance %), and prominent liquidity walls;
 * - Sanitizes stored snapshots from IndexedDB and synthesizes deterministic realistic depth for Sample mode.
 *
 * Pure module: zero DOM, React, storage, or network dependencies. Relative imports only.
 */

export type BookDepthLevel = readonly [price: number, size: number];

export type BookSnapshot = Readonly<{
  at: number;
  mid: number;
  spreadBps: number;
  bidSharePct: number;
  bids: readonly BookDepthLevel[];
  asks: readonly BookDepthLevel[];
  topBidWallPx: number | null;
  topAskWallPx: number | null;
}>;

export type TradeBookSnapshots = Readonly<{
  entry: BookSnapshot | null;
  exit: BookSnapshot | null;
}>;

const MAX_LEVELS = 8;

const isPos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const round2 = (n: number) => Math.round(n * 100) / 100;

function summarizeSides(
  bids: readonly BookDepthLevel[],
  asks: readonly BookDepthLevel[],
  at: number,
): BookSnapshot | null {
  if (bids.length === 0 || asks.length === 0) return null;
  const bestBid = bids[0]![0];
  const bestAsk = asks[0]![0];
  if (!(bestBid > 0 && bestAsk > 0)) return null;
  const mid = (bestBid + bestAsk) / 2;
  const spreadBps = mid > 0 ? round2(Math.max(0, ((bestAsk - bestBid) / mid) * 10_000)) : 0;

  let bidNotional = 0;
  let askNotional = 0;
  let topBidWallPx: number | null = null;
  let topBidWallUsd = 0;
  let topAskWallPx: number | null = null;
  let topAskWallUsd = 0;

  for (const [px, sz] of bids) {
    const usd = px * sz;
    bidNotional += usd;
    if (usd > topBidWallUsd) {
      topBidWallUsd = usd;
      topBidWallPx = px;
    }
  }
  for (const [px, sz] of asks) {
    const usd = px * sz;
    askNotional += usd;
    if (usd > topAskWallUsd) {
      topAskWallUsd = usd;
      topAskWallPx = px;
    }
  }

  const total = bidNotional + askNotional;
  const bidSharePct = total > 0 ? Math.round((bidNotional / total) * 100) : 50;
  return {
    at: Math.floor(at),
    mid,
    spreadBps,
    bidSharePct,
    bids,
    asks,
    topBidWallPx,
    topAskWallPx,
  };
}

/** Parses a Hyperliquid `l2Book` response (`{ levels: [bids, asks] }`) into a compact `BookSnapshot`. */
export function parseL2BookSnapshot(raw: unknown, at = Date.now()): BookSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const levels = (raw as { levels?: unknown }).levels;
  if (!Array.isArray(levels) || levels.length < 2 || !Array.isArray(levels[0]) || !Array.isArray(levels[1])) {
    return null;
  }
  const cleanSide = (arr: unknown[], desc: boolean): BookDepthLevel[] => {
    const out: BookDepthLevel[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const r = item as { px?: unknown; sz?: unknown };
      const px = Number(r.px);
      const sz = Number(r.sz);
      if (Number.isFinite(px) && px > 0 && Number.isFinite(sz) && sz > 0) {
        out.push([px, sz]);
      }
      if (out.length >= MAX_LEVELS * 2) break;
    }
    out.sort((a, b) => (desc ? b[0] - a[0] : a[0] - b[0]));
    return out.slice(0, MAX_LEVELS);
  };
  return summarizeSides(cleanSide(levels[0], true), cleanSide(levels[1], false), at);
}

/** Validates a previously stored `BookSnapshot` from IndexedDB or memory. */
export function sanitizeBookSnapshot(raw: unknown): BookSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (!isPos(o.at)) return null;
  const cleanTuple = (arr: unknown): BookDepthLevel[] => {
    if (!Array.isArray(arr)) return [];
    const out: BookDepthLevel[] = [];
    for (const item of arr.slice(0, MAX_LEVELS)) {
      if (Array.isArray(item) && item.length >= 2 && isPos(item[0]) && isPos(item[1])) {
        out.push([item[0], item[1]]);
      }
    }
    return out;
  };
  return summarizeSides(cleanTuple(o.bids), cleanTuple(o.asks), o.at);
}

/** Deterministic realistic L2 book snapshot for Sample trades so DOM Replay is immediately interactive. */
export function buildSampleBookSnapshot(
  coin: string,
  price: number,
  side: 'long' | 'short',
  phase: 'entry' | 'exit',
  at: number,
): BookSnapshot {
  const safePx = price > 0 ? price : 100;
  let hash = 0;
  for (let i = 0; i < coin.length; i++) hash = (hash * 31 + coin.charCodeAt(i)) | 0;
  hash = (hash * 31 + (phase === 'entry' ? 17 : 53)) | 0;
  const rng = (k: number) => {
    const x = Math.sin(hash + k * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  };

  const step = safePx >= 10_000 ? 1 : safePx >= 100 ? 0.05 : safePx >= 1 ? 0.005 : safePx * 0.0005;
  const baseQty = Math.max(0.01, Math.round((45_000 / safePx) * 100) / 100);
  const bidBias = (side === 'long' && phase === 'entry') || (side === 'short' && phase === 'exit') ? 1.45 : 0.78;
  const askBias = 2.15 - bidBias;
  const bidWallIdx = Math.floor(rng(1) * 4) + 1;
  const askWallIdx = Math.floor(rng(2) * 4) + 1;

  const bids: BookDepthLevel[] = [];
  const asks: BookDepthLevel[] = [];
  for (let i = 0; i < MAX_LEVELS; i++) {
    const bPx = Number((safePx - step * (i + 0.5)).toPrecision(6));
    const aPx = Number((safePx + step * (i + 0.5)).toPrecision(6));
    const bMult = (0.55 + rng(10 + i) * 1.1) * bidBias * (i === bidWallIdx ? 3.2 : 1);
    const aMult = (0.55 + rng(30 + i) * 1.1) * askBias * (i === askWallIdx ? 3.2 : 1);
    bids.push([bPx, Number((baseQty * bMult).toPrecision(4))]);
    asks.push([aPx, Number((baseQty * aMult).toPrecision(4))]);
  }
  return summarizeSides(bids, asks, at)!;
}
