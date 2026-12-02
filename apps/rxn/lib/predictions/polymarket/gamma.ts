/**
 * Direct Polymarket Gamma API catalog reader & normalizer into RXN's unified `PredictionEvent` model.
 *
 * Reads active Politics, Geopolitics, Macro/Fed, Sports, Crypto, Finance & Culture markets from
 * `https://gamma-api.polymarket.com/events` with stale-while-revalidate caching and strict timeouts
 * so any Polymarket outage never slows down Hyperliquid.
 *
 * Pure parsing helpers (`parseGammaEvents`) are directly unit-testable with zero network.
 */

import type { ClassId, PredictionEvent, PredictionMarket, Subject } from '../hip4.ts';

export const POLYMARKET_GAMMA_URL = 'https://gamma-api.polymarket.com';
const CACHE_FRESH_MS = 45_000;
const CACHE_STALE_MS = 10 * 60_000;
const FETCH_TIMEOUT_MS = 7_500;

const EMPTY_SUBJECT: Subject = {
  underlying: null,
  company: null,
  sport: null,
  competition: null,
  teams: null,
  short: ['', ''],
  template: null,
  source: 'Polymarket',
  target: null,
  price: null,
};

function rec(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function jsonArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function timeMs(v: unknown): number | null {
  const s = str(v);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

/** Map Polymarket category / tags into RXN's 12-locale class keys (`hip4.ts` `CLASS_KEYS`). */
export function classifyPolymarketCategory(categoryRaw: string | null, tags: readonly string[], title: string): ClassId {
  const hay = [categoryRaw ?? '', ...tags, title].join(' ').toLowerCase();
  if (/\b(politic|election|president|senate|congress|geopolitic|ukraine|nato|white house|tariff|trump|prime minister|parliament|war|ceasefire)\b/.test(hay)) {
    return 'politics';
  }
  if (/\b(fed|fomc|cpi|inflation|gdp|recession|rate cut|interest rate|treasury|economy|economic|macro)\b/.test(hay)) {
    return 'economics';
  }
  if (/\b(nba|nfl|nhl|mlb|ufc|epl|premier league|champions league|fifa|world cup|tennis|f1|formula 1|soccer|football|basketball|baseball|esports|sport)\b/.test(hay)) {
    return 'sports';
  }
  if (/\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|defi|hyperliquid|hype|token|airdrop|etf|stablecoin|memecoin)\b/.test(hay)) {
    return 'crypto';
  }
  if (/\b(stock|nasdaq|s&p|sp500|nvda|nvidia|aapl|apple|tsla|tesla|gold|silver|oil|ipo|earnings|market cap|finance)\b/.test(hay)) {
    return 'markets';
  }
  if (/\b(openai|anthropic|ai |gpt|claude|spacex|tech|science|culture|oscar|grammy|movie|box office|music|pop culture)\b/.test(hay)) {
    return 'culture';
  }
  return 'other';
}

/** Estimate Polymarket dynamic protocol taker fee rate by category (as published Nov 2026). */
export function defaultProtocolFeeRate(cls: ClassId, hay: string): number {
  const lower = hay.toLowerCase();
  if (/\b(geopolitic|ceasefire|war|nato|treaty)\b/.test(lower)) return 0;
  if (cls === 'sports' || /\b(election|finance|stock|combo)\b/.test(lower)) return 0.05;
  if (cls === 'politics' || cls === 'crypto' || cls === 'economics' || cls === 'culture' || cls === 'markets') return 0.01;
  return 0.01;
}

function stableHashInt(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 900_000_000;
}

/** Parse raw Gamma `/events` JSON payload into clean `PredictionEvent[]` (pure, zero network). */
export function parseGammaEvents(body: unknown, maxEvents = 80): readonly PredictionEvent[] {
  if (!Array.isArray(body)) return [];
  const out: PredictionEvent[] = [];
  const seenIds = new Set<string>();

  for (const rawEv of body) {
    if (out.length >= maxEvents) break;
    const ev = rec(rawEv);
    if (!ev) continue;
    if (ev.closed === true || ev.archived === true || ev.active === false) continue;

    const eventId = str(ev.id) ?? String(num(ev.id) ?? '');
    const slug = str(ev.slug) ?? eventId;
    const title = str(ev.title);
    if (!slug || !title) continue;

    const id = `pm:${slug}`;
    if (seenIds.has(id)) continue;

    const rawTags = Array.isArray(ev.tags)
      ? ev.tags
          .map((t) => {
            const tr = rec(t);
            return str(tr?.label) ?? str(tr?.slug) ?? str(t);
          })
          .filter((x): x is string => x !== null)
      : [];
    const categoryRaw = str(ev.category) ?? rawTags[0] ?? null;
    const cls = classifyPolymarketCategory(categoryRaw, rawTags, title);

    const rawMarkets = Array.isArray(ev.markets) ? ev.markets : [];
    const markets: PredictionMarket[] = [];

    for (const rawM of rawMarkets) {
      const m = rec(rawM);
      if (!m) continue;
      if (m.closed === true || m.active === false || m.enableOrderBook === false) continue;

      const tokenIds = jsonArray(m.clobTokenIds).map(str).filter((x): x is string => x !== null);
      if (tokenIds.length < 2) continue;
      const yesTokenId = tokenIds[0]!;
      const noTokenId = tokenIds[1]!;

      const outcomes = jsonArray(m.outcomes).map(str).filter((x): x is string => x !== null);
      const prices = jsonArray(m.outcomePrices).map(num);
      const yesLabel = outcomes[0] ?? 'Yes';
      const noLabel = outcomes[1] ?? 'No';

      const bestBid = num(m.bestBid);
      const bestAsk = num(m.bestAsk);
      const lastTrade = num(m.lastTradePrice);
      const p0 = prices[0];
      const midCandidate =
        p0 !== null && p0 >= 0 && p0 <= 1
          ? p0
          : bestBid !== null && bestAsk !== null && bestAsk >= bestBid
            ? (bestBid + bestAsk) / 2
            : lastTrade;
      const mid = midCandidate !== null && midCandidate >= 0 && midCandidate <= 1 ? Number(midCandidate.toFixed(4)) : null;

      const change24h = num(m.oneDayPriceChange);
      const prevDay = mid !== null && change24h !== null ? Math.max(0.001, Math.min(0.999, Number((mid - change24h).toFixed(4)))) : mid;

      const conditionId = str(m.conditionId) ?? '';
      const marketId = str(m.id) ?? yesTokenId;
      const label = str(m.groupItemTitle) ?? str(m.question) ?? title;
      const negRisk = Boolean(m.negRisk ?? ev.negRisk);
      const tickSize = num(m.orderPriceMinTickSize) ?? 0.01;
      const minOrderShares = num(m.orderMinSize) ?? 5;
      const explicitFee = num(m.feeRate) ?? num(m.takerBaseFee);
      const feeRate =
        explicitFee !== null
          ? explicitFee > 1
            ? explicitFee / 10_000
            : explicitFee
          : defaultProtocolFeeRate(cls, [categoryRaw ?? '', ...rawTags, title].join(' '));
      const feeExponent = num(m.feeExponent) ?? 1;
      const vol24h = num(m.volume24hr) ?? num(m.volumeNum) ?? num(m.volume);
      const liq = num(m.liquidityNum) ?? num(m.liquidity);
      const protocol: 'v2' | 'ctf' = str(m.protocolVersion)?.toLowerCase() === 'v2' || Boolean(m.positionIds) ? 'v2' : 'ctf';
      const outcomeNum = stableHashInt(yesTokenId);

      markets.push({
        outcome: outcomeNum,
        label,
        yes: { label: yesLabel, coin: `pm:${yesTokenId}`, asset: outcomeNum * 10 },
        no: { label: noLabel, coin: `pm:${noTokenId}`, asset: outcomeNum * 10 + 1 },
        quote: 'pUSD',
        feeScale: null,
        mid,
        mark: mid,
        prevDay,
        volume: vol24h,
        fallback: false,
        pm: {
          marketId,
          conditionId,
          yesTokenId,
          noTokenId,
          negRisk,
          protocol,
          tickSize,
          minOrderShares,
          feeRate,
          feeExponent,
          bestBid: bestBid !== null && bestBid > 0 && bestBid < 1 ? bestBid : null,
          bestAsk: bestAsk !== null && bestAsk > 0 && bestAsk < 1 ? bestAsk : null,
          liquidityUsd: liq,
        },
      });
    }

    if (markets.length === 0) continue;

    // Sort multi-outcome legs by highest probability first so top contenders appear on the card.
    markets.sort((a, b) => (b.mid ?? -1) - (a.mid ?? -1));

    const vol24h = num(ev.volume24hr) ?? markets.reduce((acc, mk) => acc + (mk.volume ?? 0), 0);
    const totalVol = num(ev.volume) ?? vol24h;
    const liq = num(ev.liquidity) ?? markets.reduce((acc, mk) => acc + (mk.pm?.liquidityUsd ?? 0), 0);
    const description = str(ev.description);

    seenIds.add(id);
    out.push({
      id,
      kind: markets.length > 1 ? 'multi' : 'binary',
      title,
      subtitle: categoryRaw,
      cls,
      closesAt: timeMs(ev.endDate),
      startsAt: timeMs(ev.startDate),
      resolution: description ? description.slice(0, 420) : null,
      markets: markets.slice(0, 16),
      volume: vol24h > 0 ? vol24h : totalVol > 0 ? totalVol : null,
      quote: 'pUSD',
      subject: {
        ...EMPTY_SUBJECT,
        sport: cls === 'sports' ? (categoryRaw ?? 'sports') : null,
        competition: cls === 'sports' ? (rawTags.find((tg) => tg.toLowerCase() !== 'sports') ?? null) : null,
      },
      pm: {
        eventId,
        slug,
        negRisk: Boolean(ev.negRisk),
        liquidityUsd: liq > 0 ? liq : null,
        volume24hUsd: vol24h > 0 ? vol24h : null,
        totalVolumeUsd: totalVol > 0 ? totalVol : null,
        categoryRaw,
        rules: description,
        url: `https://polymarket.com/event/${encodeURIComponent(slug)}`,
      },
    });
  }

  return out;
}

type CacheEntry = { at: number; events: readonly PredictionEvent[] };
let gammaCache: CacheEntry | null = null;
let inflight: Promise<readonly PredictionEvent[]> | null = null;

/** Server-side cached read of active live Polymarket events from Gamma API. */
export async function fetchPolymarketEvents(
  env: Readonly<Record<string, string | undefined>> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<readonly PredictionEvent[]> {
  const now = Date.now();
  if (gammaCache && now - gammaCache.at < CACHE_FRESH_MS) return gammaCache.events;
  if (inflight) return inflight;

  const base = (env.POLYMARKET_GAMMA_URL?.trim() || POLYMARKET_GAMMA_URL).replace(/\/$/, '');
  const url = `${base}/events?active=true&closed=false&order=volume24hr&ascending=false&limit=80`;

  inflight = (async () => {
    try {
      const res = await fetchImpl(url, {
        cache: 'no-store',
        headers: { accept: 'application/json', 'user-agent': 'RXN/2.0' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`gamma ${res.status}`);
      const json = await res.json();
      const events = parseGammaEvents(json, 80);
      if (events.length > 0) gammaCache = { at: Date.now(), events };
      return events;
    } catch {
      if (gammaCache && Date.now() - gammaCache.at < CACHE_STALE_MS) return gammaCache.events;
      return [];
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}
