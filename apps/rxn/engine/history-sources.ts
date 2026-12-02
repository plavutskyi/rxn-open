/**
 * How the collector reads each venue: settled rates after a moment, and every
 * market's rate for the period running now — within each venue's limits for
 * one address of the internet, paced so the collector never needs to be told
 * to slow down.
 *
 * Limits as the venues publish them, and what the collector spends:
 * - Hyperliquid: 1 200 weight a minute; `fundingHistory` 20 and 1 more per 20
 *   rows (a full page ≈ 45); `metaAndAssetCtxs` 20 — spends at most 900.
 * - Binance and Aster: `fundingRate` shares 500 calls per 5 minutes with
 *   `fundingInfo` — spends 80 calls a minute.
 * - Bybit: 600 calls per 5 seconds — spends 300 a minute.
 * - OKX: 10 calls per 2 seconds per endpoint — spends 120 a minute.
 * - dYdX's indexer: spends 100 calls a minute.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { HOUR_MS } from "./funding.ts";
import {
  parseBinanceCurrent,
  parseBinanceIntervals,
  parseBinanceSettled,
  parseBybitCurrent,
  parseBybitSettled,
  parseDydxCurrent,
  parseDydxSettled,
  parseHyperliquidCurrent,
  parseHyperliquidSettled,
  parseOkxCurrent,
  parseOkxSettled,
  type CurrentRate,
  type FundingVenue,
  type RawSettled,
} from "./history-venues.ts";

/** A JSON read: the parsed body, or a thrown `HttpError` with the status. */
export type Http = (url: string, init?: Readonly<{ method?: "GET" | "POST"; body?: unknown }>) => Promise<unknown>;

export class HttpError extends Error {
  readonly status: number;
  /** How long the venue asked to wait, in ms — from `Retry-After`; null when it did not say. */
  readonly retryAfterMs: number | null;
  constructor(status: number, url: string, retryAfterMs: number | null = null) {
    super(`${status} from ${new URL(url).host}`);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/** The plain reader: a time limit, JSON both ways, a non-2xx thrown with its status. */
export function fetchHttp(timeoutMs = 15_000): Http {
  return async (url, init) => {
    const response = await fetch(url, {
      method: init?.method ?? "GET",
      headers: { accept: "application/json", ...(init?.body === undefined ? {} : { "content-type": "application/json" }), "user-agent": "ryntra-futures-collector" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const seconds = Number(response.headers.get("retry-after"));
      throw new HttpError(response.status, url, Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null);
    }
    return response.json();
  };
}

/**
 * A budget per minute that refills evenly: a call waits until its cost is
 * there. After a «slow down» from the venue the budget waits a minute whole.
 */
export class Pacer {
  private readonly perMinute: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private tokens: number;
  private at: number;
  private pausedUntil = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(perMinute: number, now: () => number = Date.now, sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms))) {
    this.perMinute = perMinute;
    this.now = now;
    this.sleep = sleep;
    this.tokens = perMinute;
    this.at = now();
  }

  /** Waits its turn, then until `cost` is in the budget. */
  take(cost = 1): Promise<void> {
    const turn = this.queue.then(() => this.wait(Math.min(cost, this.perMinute)));
    this.queue = turn.catch(() => undefined);
    return turn;
  }

  /** The venue said to slow down: nothing more for a minute. */
  pause(ms = 60_000): void {
    this.pausedUntil = Math.max(this.pausedUntil, this.now() + ms);
    this.tokens = 0;
  }

  private async wait(cost: number): Promise<void> {
    for (;;) {
      const now = this.now();
      if (now < this.pausedUntil) {
        await this.sleep(this.pausedUntil - now);
        continue;
      }
      this.tokens = Math.min(this.perMinute, this.tokens + ((now - this.at) * this.perMinute) / 60_000);
      this.at = now;
      if (this.tokens >= cost) {
        this.tokens -= cost;
        return;
      }
      await this.sleep(Math.ceil(((cost - this.tokens) * 60_000) / this.perMinute));
    }
  }
}

export type FundingSource = Readonly<{
  venue: FundingVenue;
  /** Every market pays at this interval; null — each market says its own. */
  fixedInterval: number | null;
  pacer: Pacer;
  /** Settled rates after `after` (exclusive) up to `now`, ascending; a market's interval helps size the pages. */
  settled(symbol: string, after: number, now: number): Promise<readonly RawSettled[]>;
  /** Every market's rate for the period running now. */
  current(now: number): Promise<readonly CurrentRate[]>;
}>;

const HL_INFO = "https://api.hyperliquid.xyz/info";

async function paced<T>(source: { pacer: Pacer }, cost: number, read: () => Promise<T>): Promise<T> {
  await source.pacer.take(cost);
  try {
    return await read();
  } catch (error) {
    /* 418 is a ban that grows if the asking goes on: five minutes at least. */
    if (error instanceof HttpError && (error.status === 429 || error.status === 418)) source.pacer.pause(Math.max(error.status === 418 ? 5 * 60_000 : 60_000, error.retryAfterMs ?? 0));
    throw error;
  }
}

/* Pages read newest first may meet at one row: each settlement once, ascending. */
function byTime(rows: readonly RawSettled[]): readonly RawSettled[] {
  return [...new Map(rows.map((row) => [row.time, row])).values()].sort((a, b) => a.time - b.time);
}

function unreadable(venue: string): never {
  throw new Error(`${venue}: an answer of another shape`);
}

export function hyperliquidSource(http: Http, pacer = new Pacer(900)): FundingSource {
  const source: FundingSource = {
    venue: "hyperliquid",
    fixedInterval: 1,
    pacer,
    async settled(coin, after, now) {
      const out: RawSettled[] = [];
      let start = after + 1;
      for (let page = 0; page < 200 && start <= now; page += 1) {
        const body = await paced(source, 45, () => http(HL_INFO, { method: "POST", body: { type: "fundingHistory", coin, startTime: start } }));
        const rows = parseHyperliquidSettled(body, coin) ?? unreadable("hyperliquid fundingHistory");
        out.push(...rows.filter((row) => row.time > after));
        const times = Array.isArray(body) ? body.map((row) => Number((row as { time?: unknown }).time)).filter(Number.isFinite) : [];
        if (times.length < 500) break;
        start = Math.max(...times) + 1;
      }
      return out;
    },
    async current(now) {
      const body = await paced(source, 20, () => http(HL_INFO, { method: "POST", body: { type: "metaAndAssetCtxs" } }));
      return parseHyperliquidCurrent(body, now) ?? unreadable("hyperliquid metaAndAssetCtxs");
    },
  };
  return source;
}

/** Binance's API shape — Binance itself, and Aster on its own host. */
export function binanceShapeSource(venue: "binance" | "aster", http: Http, pacer = new Pacer(80)): FundingSource {
  const host = venue === "binance" ? "https://fapi.binance.com" : "https://fapi.asterdex.com";
  const source: FundingSource = {
    venue,
    fixedInterval: null,
    pacer,
    async settled(symbol, after, now) {
      const out: RawSettled[] = [];
      let start = after + 1;
      for (let page = 0; page < 50 && start <= now; page += 1) {
        const url = `${host}/fapi/v1/fundingRate?symbol=${encodeURIComponent(symbol)}&startTime=${start}&limit=1000`;
        const body = await paced(source, 1, () => http(url));
        const rows = parseBinanceSettled(body, symbol) ?? unreadable(`${venue} fundingRate`);
        out.push(...rows.filter((row) => row.time > after));
        const times = Array.isArray(body) ? body.map((row) => Number((row as { fundingTime?: unknown }).fundingTime)).filter(Number.isFinite) : [];
        if (times.length < 1000) break;
        start = Math.max(...times) + 1;
      }
      return out;
    },
    async current() {
      const [index, info] = await Promise.all([paced(source, 1, () => http(`${host}/fapi/v1/premiumIndex`)), paced(source, 1, () => http(`${host}/fapi/v1/fundingInfo`))]);
      return parseBinanceCurrent(index, parseBinanceIntervals(info)) ?? unreadable(`${venue} premiumIndex`);
    },
  };
  return source;
}

/** Bybit answers at most 200 rows of a range, newest first: ranges of 200 hours can never hold more. */
const BYBIT_WINDOW_MS = 200 * HOUR_MS;

export function bybitSource(http: Http, pacer = new Pacer(300)): FundingSource {
  const host = "https://api.bybit.com";
  const source: FundingSource = {
    venue: "bybit",
    fixedInterval: null,
    pacer,
    async settled(symbol, after, now) {
      const out: RawSettled[] = [];
      for (let start = after + 1; start <= now; start += BYBIT_WINDOW_MS) {
        const end = Math.min(now, start + BYBIT_WINDOW_MS - 1);
        const url = `${host}/v5/market/funding/history?category=linear&symbol=${encodeURIComponent(symbol)}&startTime=${start}&endTime=${end}&limit=200`;
        const body = await paced(source, 1, () => http(url));
        out.push(...(parseBybitSettled(body, symbol) ?? unreadable("bybit funding/history")).filter((row) => row.time > after));
      }
      return out;
    },
    async current() {
      const body = await paced(source, 1, () => http(`${host}/v5/market/tickers?category=linear`));
      return parseBybitCurrent(body) ?? unreadable("bybit tickers");
    },
  };
  return source;
}

export function okxSource(http: Http, pacer = new Pacer(120)): FundingSource {
  const host = "https://www.okx.com";
  const source: FundingSource = {
    venue: "okx",
    fixedInterval: null,
    pacer,
    /* Newest first, a page older at a time, until the page reaches `after`. */
    async settled(instId, after) {
      const out: RawSettled[] = [];
      let older: number | null = null;
      for (let page = 0; page < 40; page += 1) {
        const url = `${host}/api/v5/public/funding-rate-history?instId=${encodeURIComponent(instId)}&limit=100${older === null ? "" : `&after=${older}`}`;
        const body = await paced(source, 1, () => http(url));
        const rows = parseOkxSettled(body, instId) ?? unreadable("okx funding-rate-history");
        const data = (body as { data?: unknown[] }).data ?? [];
        out.push(...rows.filter((row) => row.time > after));
        const oldest = Math.min(...data.map((row) => Number((row as { fundingTime?: unknown }).fundingTime)).filter(Number.isFinite));
        if (data.length < 100 || !Number.isFinite(oldest) || oldest <= after) break;
        older = oldest;
      }
      return byTime(out);
    },
    async current() {
      const [rates, marks] = await Promise.all([paced(source, 1, () => http(`${host}/api/v5/public/funding-rate?instId=ANY`)), paced(source, 1, () => http(`${host}/api/v5/public/mark-price?instType=SWAP`))]);
      return parseOkxCurrent(rates, marks) ?? unreadable("okx funding-rate");
    },
  };
  return source;
}

export function dydxSource(http: Http, pacer = new Pacer(100)): FundingSource {
  const host = "https://indexer.dydx.trade/v4";
  const source: FundingSource = {
    venue: "dydx",
    fixedInterval: 1,
    pacer,
    /* Newest first from `now` — without a moment the indexer may answer 500 — a page older at a time. */
    async settled(ticker, after, now) {
      const out: RawSettled[] = [];
      let before = now;
      for (let page = 0; page < 60; page += 1) {
        const url = `${host}/historicalFunding/${encodeURIComponent(ticker)}?effectiveBeforeOrAt=${encodeURIComponent(new Date(before).toISOString())}&limit=100`;
        const body = await paced(source, 1, () => http(url));
        const rows = parseDydxSettled(body, ticker) ?? unreadable("dydx historicalFunding");
        const list = ((body as { historicalFunding?: unknown[] }).historicalFunding ?? []).map((row) => Date.parse(String((row as { effectiveAt?: unknown }).effectiveAt))).filter(Number.isFinite);
        out.push(...rows.filter((row) => row.time > after));
        const oldest = Math.min(...list);
        if (list.length < 100 || !Number.isFinite(oldest) || oldest <= after) break;
        before = oldest - 1;
      }
      return byTime(out);
    },
    async current(now) {
      const body = await paced(source, 1, () => http(`${host}/perpetualMarkets`));
      return parseDydxCurrent(body, now) ?? unreadable("dydx perpetualMarkets");
    },
  };
  return source;
}

/** Every venue the collector reads, each with its own budget. */
export function allSources(http: Http = fetchHttp()): readonly FundingSource[] {
  return [hyperliquidSource(http), binanceShapeSource("binance", http), bybitSource(http), okxSource(http), dydxSource(http), binanceShapeSource("aster", http)];
}
