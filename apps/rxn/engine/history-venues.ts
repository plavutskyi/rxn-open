/**
 * Funding on other venues, read the way each of them states it: every
 * settled rate keeps the interval it was paid for (1, 4 or 8 hours — and a
 * venue changes it per market without notice), and the per-hour figure is only
 * ever that rate divided by its own interval. A per-hour figure is a way to put
 * venues side by side, never what was paid in a given hour.
 *
 * Venues and what was checked live:
 * - Hyperliquid — `fundingHistory`, every hour, ≤ 500 rows a call, ascending.
 * - Binance — `fapi/v1/fundingRate`, ≤ 1 000 rows, ascending; the interval is 8 h
 *   unless `fapi/v1/fundingInfo` lists the symbol with its own.
 * - Bybit — `v5/market/funding/history`, ≤ 200 rows of a time range, newest first;
 *   the interval is `fundingIntervalHour` of `v5/market/tickers`.
 * - OKX — `api/v5/public/funding-rate-history`, ≤ 100 rows, newest first, about
 *   three months kept; `realizedRate` is what settled.
 * - dYdX — the indexer's `historicalFunding`, every hour, ≤ 100 rows, newest
 *   first; without `effectiveBeforeOrAt` it may answer 500.
 * - Aster — Binance's API shape on its own host.
 * Lighter is left out: its API does not say in what unit or with which sign it
 * gives a rate, and a guess would be a number nobody can check.
 *
 * Markets are matched by name and then by price: a symbol of the same name
 * whose price is not within a tenth of Hyperliquid's mark is another asset and
 * is not shown beside it. Hyperliquid's `kPEPE` is a thousand PEPE, as are
 * Binance's `1000PEPEUSDT` and Bybit's; OKX and dYdX quote one PEPE.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HOUR_MS, hourOf } from "./funding.ts";

export const FUNDING_VENUES = ["hyperliquid", "binance", "bybit", "okx", "dydx", "aster"] as const;
export type FundingVenue = (typeof FUNDING_VENUES)[number];

export function isFundingVenue(value: unknown): value is FundingVenue {
  return typeof value === "string" && (FUNDING_VENUES as readonly string[]).includes(value);
}

/**
 * A venue's standard fees for the first tier, as fractions of the notional —
 * the most a newcomer pays. Checked on the venues' fee pages 15.10; a spread
 * after fees uses the taker side (both legs open and close at the market).
 */
export type VenueFacts = Readonly<{ name: string; kind: "exchange" | "dex"; taker: number; maker: number }>;

export const VENUE_FACTS: Readonly<Record<FundingVenue, VenueFacts>> = {
  hyperliquid: { name: "Hyperliquid", kind: "dex", taker: 0.00045, maker: 0.00015 },
  binance: { name: "Binance", kind: "exchange", taker: 0.0005, maker: 0.0002 },
  bybit: { name: "Bybit", kind: "exchange", taker: 0.00055, maker: 0.0002 },
  okx: { name: "OKX", kind: "exchange", taker: 0.0005, maker: 0.0002 },
  dydx: { name: "dYdX", kind: "dex", taker: 0.0005, maker: 0.0001 },
  aster: { name: "Aster", kind: "dex", taker: 0.0004, maker: 0 },
};

/** Ryntra's own fee on a Hyperliquid order that takes liquidity — added to that leg only. */
export const RYNTRA_TAKER_FEE = 0.0002;

/** The intervals a venue pays at; anything else between two rows is a gap, not an interval. */
const KNOWN_INTERVALS = new Set([1, 2, 4, 8]);

const num = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) ? n : null;
};
const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);

/* ------------------------------------------------------------ settled -- */

/** One settled rate as the venue gave it: the hour it settled, the rate per its interval, and that interval. */
export type SettledRate = Readonly<{ time: number; rate: number; intervalHours: number }>;

/** What a venue answers before intervals are known: a time and a rate. */
export type RawSettled = Readonly<{ time: number; rate: number }>;

/** Hyperliquid's `fundingHistory`. */
export function parseHyperliquidSettled(body: unknown, coin: string): readonly RawSettled[] | null {
  if (!Array.isArray(body)) return null;
  return ascending(body.map(record).flatMap((row) => (row && row.coin === coin ? pair(num(row.time), num(row.fundingRate)) : [])));
}

/** Binance's and Aster's `fapi/v1/fundingRate`. */
export function parseBinanceSettled(body: unknown, symbol: string): readonly RawSettled[] | null {
  if (!Array.isArray(body)) return null;
  return ascending(body.map(record).flatMap((row) => (row && row.symbol === symbol ? pair(num(row.fundingTime), num(row.fundingRate)) : [])));
}

/** Bybit's `v5/market/funding/history`. */
export function parseBybitSettled(body: unknown, symbol: string): readonly RawSettled[] | null {
  const result = record(record(body)?.result);
  if (record(body)?.retCode !== 0 || !result || !Array.isArray(result.list)) return null;
  return ascending(result.list.map(record).flatMap((row) => (row && row.symbol === symbol ? pair(num(row.fundingRateTimestamp), num(row.fundingRate)) : [])));
}

/** OKX's `funding-rate-history`: what settled is `realizedRate`; older rows may carry only `fundingRate`. */
export function parseOkxSettled(body: unknown, instId: string): readonly RawSettled[] | null {
  const root = record(body);
  if (root?.code !== "0" || !Array.isArray(root.data)) return null;
  return ascending(root.data.map(record).flatMap((row) => (row && row.instId === instId ? pair(num(row.fundingTime), num(row.realizedRate) ?? num(row.fundingRate)) : [])));
}

/** dYdX's `historicalFunding`: an hourly rate, timed by when the block took it. */
export function parseDydxSettled(body: unknown, ticker: string): readonly RawSettled[] | null {
  const list = record(body)?.historicalFunding;
  if (!Array.isArray(list)) return null;
  return ascending(list.map(record).flatMap((row) => (row && row.ticker === ticker && typeof row.effectiveAt === "string" ? pair(Date.parse(row.effectiveAt), num(row.rate)) : [])));
}

function pair(time: number | null, rate: number | null): RawSettled[] {
  return time !== null && Number.isFinite(time) && time > 0 && rate !== null ? [{ time: hourOf(time), rate }] : [];
}

function ascending(rows: readonly RawSettled[]): readonly RawSettled[] {
  const byHour = new Map<number, RawSettled>();
  for (const row of rows) byHour.set(row.time, row);
  return [...byHour.values()].sort((a, b) => a.time - b.time);
}

/**
 * Each settled rate with the interval it paid for: the distance to the row
 * before it. A shorter distance is a new, shorter interval (a missing row
 * never makes one). A longer one is taken as a new interval only when the next
 * row confirms it (or the last row matches the market's interval now), no
 * later row is closer than it, and the market does not pay more often now —
 * else a settlement is missing, the rate keeps the interval before it, and the
 * hours between stay a gap: a wrong guess shows a gap, never a halved rate. The
 * first row takes the shorter of the two steps after it; alone — the market's
 * interval now. `before` — the last row already kept, so the first new row
 * knows the interval before it.
 */
export function withIntervals(rows: readonly RawSettled[], current: number, fixed = false, before: SettledRate | null = null): readonly SettledRate[] {
  if (fixed) return rows.map((row) => ({ ...row, intervalHours: current }));
  const all = before ? [before, ...rows] : rows;
  const steps = all.map((row, i) => {
    if (!i) return null;
    const hours = (row.time - all[i - 1].time) / HOUR_MS;
    return KNOWN_INTERVALS.has(hours) ? hours : null;
  });
  const out: SettledRate[] = [];
  let last: number | null = before?.intervalHours ?? null;
  for (let i = before ? 1 : 0; i < all.length; i += 1) {
    const step = steps[i];
    let own: number;
    if (step === null && last === null) {
      const ahead = steps.slice(i + 1).filter((next): next is number => next !== null).slice(0, 2);
      own = ahead.length ? Math.min(...ahead) : current;
    } else if (step === null) own = last as number;
    else if (last === null || step <= last) own = step;
    else {
      const later = steps.slice(i + 1).filter((next): next is number => next !== null);
      const confirmed = (steps[i + 1] === step || (i === all.length - 1 && step === current)) && current >= step && later.every((next) => next >= step);
      own = confirmed ? step : last;
    }
    last = own;
    out.push({ ...all[i], intervalHours: own });
  }
  return out;
}

/** A rate per hour from the rate per its interval — to compare venues, never «paid this hour». */
export function hourlyOf(row: Readonly<{ rate: number; intervalHours: number }>): number {
  return row.rate / row.intervalHours;
}

/* ------------------------------------------------------------ current -- */

/** A venue's rate for the period running now, with its interval, when it settles and the market's price there. */
export type CurrentRate = Readonly<{ symbol: string; rate: number; intervalHours: number; next: number | null; price: number | null }>;

/** Binance's and Aster's `fapi/v1/fundingInfo`: the symbols that pay at other than 8 h. */
export function parseBinanceIntervals(body: unknown): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  if (!Array.isArray(body)) return out;
  for (const raw of body) {
    const row = record(raw);
    const hours = num(row?.fundingIntervalHours);
    if (row && typeof row.symbol === "string" && hours !== null && KNOWN_INTERVALS.has(hours)) out.set(row.symbol, hours);
  }
  return out;
}

/** Binance's and Aster's `fapi/v1/premiumIndex` (every symbol). */
export function parseBinanceCurrent(body: unknown, intervals: ReadonlyMap<string, number>): readonly CurrentRate[] | null {
  if (!Array.isArray(body)) return null;
  return body.map(record).flatMap((row) => {
    const rate = num(row?.lastFundingRate);
    if (!row || typeof row.symbol !== "string" || !row.symbol.endsWith("USDT") || rate === null) return [];
    return [{ symbol: row.symbol, rate, intervalHours: intervals.get(row.symbol) ?? 8, next: num(row.nextFundingTime), price: num(row.markPrice) }];
  });
}

/** Bybit's `v5/market/tickers?category=linear` — dated contracts carry no funding and are left out. */
export function parseBybitCurrent(body: unknown): readonly CurrentRate[] | null {
  const list = record(record(body)?.result)?.list;
  if (record(body)?.retCode !== 0 || !Array.isArray(list)) return null;
  return list.map(record).flatMap((row) => {
    const rate = num(row?.fundingRate);
    const hours = num(row?.fundingIntervalHour);
    if (!row || typeof row.symbol !== "string" || !row.symbol.endsWith("USDT") || rate === null || hours === null || !KNOWN_INTERVALS.has(hours)) return [];
    return [{ symbol: row.symbol, rate, intervalHours: hours, next: num(row.nextFundingTime), price: num(row.markPrice) }];
  });
}

/** OKX's `funding-rate?instId=ANY` with its `mark-price?instType=SWAP`: the period settling at `fundingTime`. */
export function parseOkxCurrent(rates: unknown, marks: unknown): readonly CurrentRate[] | null {
  const root = record(rates);
  if (root?.code !== "0" || !Array.isArray(root.data)) return null;
  const prices = new Map<string, number>();
  const markRoot = record(marks);
  if (markRoot?.code === "0" && Array.isArray(markRoot.data)) {
    for (const raw of markRoot.data) {
      const row = record(raw);
      const price = num(row?.markPx);
      if (row && typeof row.instId === "string" && price !== null) prices.set(row.instId, price);
    }
  }
  return root.data.map(record).flatMap((row) => {
    const rate = num(row?.fundingRate);
    const at = num(row?.fundingTime);
    const after = num(row?.nextFundingTime);
    const hours = at !== null && after !== null ? (after - at) / HOUR_MS : null;
    if (!row || typeof row.instId !== "string" || !row.instId.endsWith("-USDT-SWAP") || rate === null || hours === null || !KNOWN_INTERVALS.has(hours)) return [];
    return [{ symbol: row.instId, rate, intervalHours: hours, next: at, price: prices.get(row.instId) ?? null }];
  });
}

/** dYdX's `perpetualMarkets`: an hourly rate, paid at the next full hour. */
export function parseDydxCurrent(body: unknown, now: number): readonly CurrentRate[] | null {
  const markets = record(record(body)?.markets);
  if (!markets) return null;
  return Object.values(markets).map(record).flatMap((row) => {
    const rate = num(row?.nextFundingRate);
    if (!row || typeof row.ticker !== "string" || row.status !== "ACTIVE" || rate === null) return [];
    return [{ symbol: row.ticker, rate, intervalHours: 1, next: hourOf(now) + HOUR_MS, price: num(row.oraclePrice) }];
  });
}

/** Hyperliquid's `metaAndAssetCtxs`: every live market, its hourly rate now and its mark. */
export function parseHyperliquidCurrent(body: unknown, now: number): readonly (CurrentRate & { coin: string })[] | null {
  if (!Array.isArray(body) || body.length < 2) return null;
  const universe = record(body[0])?.universe;
  const ctxs = body[1];
  if (!Array.isArray(universe) || !Array.isArray(ctxs)) return null;
  return universe.flatMap((raw, i) => {
    const meta = record(raw);
    const ctx = record(ctxs[i]);
    const rate = num(ctx?.funding);
    if (!meta || typeof meta.name !== "string" || meta.isDelisted === true || !ctx || rate === null) return [];
    return [{ coin: meta.name, symbol: meta.name, rate, intervalHours: 1, next: hourOf(now) + HOUR_MS, price: num(ctx.markPx) }];
  });
}

/* -------------------------------------------------------------- match -- */

/** How a Hyperliquid market is named on a venue, and by what a venue's price is multiplied to be Hyperliquid's. */
export type VenueSymbol = Readonly<{ symbol: string; scale: number }>;

/** The names a market may have on a venue, likeliest first. */
export function symbolCandidates(venue: FundingVenue, coin: string): readonly VenueSymbol[] {
  /* `kPEPE` — a thousand PEPE. */
  const thousand = /^k[A-Z0-9]+$/.test(coin);
  const base = thousand ? coin.slice(1) : coin;
  switch (venue) {
    case "hyperliquid":
      return [{ symbol: coin, scale: 1 }];
    case "binance":
    case "bybit":
    case "aster":
      return thousand ? [{ symbol: `1000${base}USDT`, scale: 1 }, { symbol: `${base}USDT`, scale: 1000 }] : [{ symbol: `${base}USDT`, scale: 1 }];
    case "okx":
      return [{ symbol: `${base}-USDT-SWAP`, scale: thousand ? 1000 : 1 }];
    case "dydx":
      return [{ symbol: `${base}-USD`, scale: thousand ? 1000 : 1 }];
  }
}

/** A tenth either way: wider than any basis between venues, far narrower than two different assets of one name. */
const PRICE_TOLERANCE = 0.1;

/**
 * Hyperliquid's markets that a venue also lists — the same name and a price
 * within a tenth of the mark. A market without a price on either side is not
 * matched: a name alone is not proof.
 */
export function matchMarkets(venue: FundingVenue, marks: ReadonlyMap<string, number>, listed: readonly CurrentRate[]): ReadonlyMap<string, VenueSymbol> {
  const bySymbol = new Map(listed.map((row) => [row.symbol, row]));
  const out = new Map<string, VenueSymbol>();
  for (const [coin, mark] of marks) {
    if (!(mark > 0)) continue;
    for (const candidate of symbolCandidates(venue, coin)) {
      const row = bySymbol.get(candidate.symbol);
      if (!row?.price || !(row.price > 0)) continue;
      if (Math.abs((row.price * candidate.scale) / mark - 1) <= PRICE_TOLERANCE) {
        out.set(coin, candidate);
        break;
      }
    }
  }
  return out;
}
