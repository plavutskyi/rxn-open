import type { Bar, DataStatus, HistoryRequest, Instrument, PriceBasis, Resolution, TimeResolution } from './contract.ts';

/**
 * Hyperliquid's candles and trades as the core chart reads them: which intervals the venue serves, the price step its
 * rule allows at a price, a candle and a trade parsed from the info API and the socket, and the span of time a page of
 * history asks for. Read only. Pure: tested by `hyperliquid.test.mjs`.
 *
 * The venue keeps the newest 5000 candles of each interval and none finer than a minute; seconds are built from the
 * market's trades as the socket hears them (`seconds.ts`), from the moment the chart opened.
 */

/** The traded price — Hyperliquid's candles are made of trades. */
export const LAST_BASIS: PriceBasis = { kind: 'last', measure: 'price', in: 'USD', adjustment: 'raw', outcome: null };

export const SOURCE: DataStatus['source'] = { id: 'hyperliquid', label: 'Hyperliquid', rights: 'display', attribution: null };

/** Candles the venue keeps per interval. */
export const HISTORY_DEPTH = 5_000;

const t = (unit: TimeResolution['unit'], span: number): TimeResolution => ({ kind: 'time', unit, span });

/**
 * The venue's candle intervals that fit the contract: each divides the next unit whole and opens on its boundary in UTC.
 * The week (Hyperliquid opens it on Thursday) and the month are left out rather than drawn on the wrong day.
 */
export const CANDLE_INTERVALS: readonly (readonly [string, TimeResolution])[] = [
  ['1m', t('minute', 1)],
  ['3m', t('minute', 3)],
  ['5m', t('minute', 5)],
  ['15m', t('minute', 15)],
  ['30m', t('minute', 30)],
  ['1h', t('hour', 1)],
  ['2h', t('hour', 2)],
  ['4h', t('hour', 4)],
  ['8h', t('hour', 8)],
  ['12h', t('hour', 12)],
  ['1d', t('day', 1)],
];

/** Seconds, from trades. */
export const SECOND_SPANS: readonly number[] = [1, 5, 15];

export const RESOLUTIONS: readonly TimeResolution[] = [...SECOND_SPANS.map((span) => t('second', span)), ...CANDLE_INTERVALS.map(([, r]) => r)];

const UNIT_MS: Readonly<Record<TimeResolution['unit'], number>> = { second: 1_000, minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000, month: 2_678_400_000 };

const isTime = (r: Resolution): r is TimeResolution => r.kind === 'time';

/** One bar's length, ms; null for a bar not by time. */
export const periodMs = (r: Resolution): number | null => (isTime(r) ? UNIT_MS[r.unit] * r.span : null);

/** The venue's interval for a resolution (`15m`, `1h`); null for seconds and anything it does not serve. */
export function intervalOf(r: Resolution): string | null {
  if (!isTime(r)) return null;
  return CANDLE_INTERVALS.find(([, x]) => x.unit === r.unit && x.span === r.span)?.[0] ?? null;
}

/** The span of a second resolution the trades build (1, 5, 15); null otherwise. */
export const secondSpanOf = (r: Resolution): number | null => (isTime(r) && r.unit === 'second' && SECOND_SPANS.includes(r.span) ? r.span : null);

// ---------- Prices ----------

/** Hyperliquid's price rule for a perp: five significant figures, at most six decimals less the size decimals, any whole price. */
export function priceRule(szDecimals: number): Instrument['price_rule'] {
  return { significant: 5, max_decimals: Math.max(0, 6 - szDecimals), integers_always: true };
}

/** Decimals a price shows under the rule: its five significant figures, never more than the venue allows. */
export function decimalsAt(price: number, szDecimals: number): number {
  const most = Math.max(0, 6 - szDecimals);
  if (!(price > 0) || !Number.isFinite(price)) return Math.min(most, 2);
  const whole = Math.floor(Math.log10(price)) + 1;
  return Math.min(most, Math.max(0, 5 - whole));
}

/** The price step at a price, as the contract's decimal string: `1`, `0.1`, `0.000001`. */
export function stepAt(price: number, szDecimals: number): string {
  const d = decimalsAt(price, szDecimals);
  return d === 0 ? '1' : `0.${'0'.repeat(d - 1)}1`;
}

/** A plain decimal string as the venue writes it, never an exponent or a sign. */
const DECIMAL = /^\d{1,20}(?:\.\d{1,20})?$/;
export const isDecimal = (value: unknown): value is string => typeof value === 'string' && DECIMAL.test(value);

/** A non-negative number as a decimal string with at most `places` decimals, never an exponent. */
export function decimalOf(value: number, places: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  const fixed = value.toFixed(Math.max(0, Math.min(20, places)));
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') || '0' : fixed;
}

// ---------- The venue's answers ----------

const num = (value: unknown): number | null => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** A candle of `candleSnapshot` or of the socket's `candle` channel: `{ t, o, h, l, c, v, n }`. Null for anything else. */
export function parseCandle(raw: unknown): Bar | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const time = num(r.t);
  const { o, h, l, c, v } = r;
  if (time === null || time < 0 || !isDecimal(o) || !isDecimal(h) || !isDecimal(l) || !isDecimal(c)) return null;
  const [open, high, low, close] = [o, h, l, c].map(Number) as [number, number, number, number];
  if (!(open > 0 && high > 0 && low > 0 && close > 0)) return null;
  // A bar keeps its shape whatever the source wrote: the high is the highest of the four, the low the lowest.
  const top = Math.max(open, high, low, close);
  const bottom = Math.min(open, high, low, close);
  const pick = (value: number) => [o, h, l, c][[open, high, low, close].indexOf(value)] as string;
  const trades = num(r.n);
  return {
    t: time,
    o,
    h: pick(top),
    l: pick(bottom),
    c,
    v: isDecimal(v) ? v : null,
    turnover: null,
    trades: trades !== null && trades >= 0 ? Math.round(trades) : null,
  };
}

/** The candles of one answer, oldest first, each open once; what is not a candle is left out. */
export function parseCandles(raw: unknown): Bar[] {
  if (!Array.isArray(raw)) return [];
  const byTime = new Map<number, Bar>();
  for (const item of raw) {
    const bar = parseCandle(item);
    if (bar) byTime.set(bar.t, bar);
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}

/**
 * One trade of the market, anyone's: when, at what price, how much (`sz` — the venue's own decimal, which exact sums
 * read), the taker's side and the taker's transaction.
 */
export type Trade = Readonly<{ id: number; coin: string; t: number; px: string; sz: string; price: number; size: number; side: 'buy' | 'sell'; hash: string | null }>;

/**
 * The socket's `trades` message: a list of `{ coin, side, px, sz, time, tid }`; `B` is a taker who bought, `A` one who
 * sold — a trade whose side says neither is left out rather than counted on a side it may not be.
 */
export function parseTrades(raw: unknown): Trade[] {
  if (!Array.isArray(raw)) return [];
  const out: Trade[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const time = num(r.time);
    const id = num(r.tid);
    const size = num(r.sz);
    if (typeof r.coin !== 'string' || time === null || id === null || !isDecimal(r.px) || size === null || size <= 0) continue;
    if (r.side !== 'B' && r.side !== 'A') continue;
    const price = Number(r.px);
    if (!(price > 0)) continue;
    // The taker's transaction: all zeros (or none) is no transaction to join trades by.
    const hash = typeof r.hash === 'string' && /^0x[0-9a-f]{64}$/i.test(r.hash) && !/^0x0+$/.test(r.hash) ? r.hash.toLowerCase() : null;
    out.push({ id, coin: r.coin, t: time, px: r.px, sz: isDecimal(r.sz) ? r.sz : decimalOf(size, 8), price, size, side: r.side === 'B' ? 'buy' : 'sell', hash });
  }
  return out.sort((a, b) => a.t - b.t || a.id - b.id);
}

/**
 * The taker orders behind the trades: the trades of one taker's transaction on one side are one order that swept the
 * book — its size the sum, its price the last level it reached, its time and id the first trade's. A trade with no
 * transaction stands alone. Oldest first.
 */
export function takers(trades: readonly Trade[]): Trade[] {
  const out: Trade[] = [];
  const open = new Map<string, number>();
  for (const trade of trades) {
    const key = trade.hash ? `${trade.hash}:${trade.side}` : null;
    const at = key === null ? undefined : open.get(key);
    if (at === undefined) {
      if (key !== null) open.set(key, out.length);
      out.push(trade);
      continue;
    }
    const first = out[at]!;
    out[at] = { ...first, px: trade.px, price: trade.price, size: first.size + trade.size };
  }
  return out;
}

/** A taker order's dollars. */
export const usdOf = (trade: Pick<Trade, 'price' | 'size'>): number => trade.price * trade.size;

// ---------- Pages ----------

/** The span of time a page asks the venue for, ms; null when there is nothing to ask (a newer page of the newest). */
export function historyWindow(request: Pick<HistoryRequest, 'load' | 'timestamp' | 'limit'>, period: number, now: number): Readonly<{ start: number; end: number }> | null {
  const limit = Math.max(1, Math.min(HISTORY_DEPTH, Math.floor(request.limit)));
  if (request.load === 'init' || request.timestamp === null) return { start: now - limit * period, end: now };
  if (request.load === 'forward') return { start: request.timestamp - limit * period, end: request.timestamp - 1 };
  const start = request.timestamp + 1;
  return start > now ? null : { start, end: now };
}

/**
 * Whether older candles stand before a page: the page reaches the start of the span it asked for (a market listed later
 * starts after it) and the span is still inside what the venue keeps.
 */
export function hasOlder(bars: readonly Bar[], start: number, period: number, now: number): boolean {
  const first = bars[0];
  if (!first) return false;
  return start > now - HISTORY_DEPTH * period && first.t < start + 2 * period;
}

// ---------- The instrument ----------

/** A perp of Hyperliquid as the chart names it; `price` sets the step until the first page brings its own. */
export function instrumentOf(market: Readonly<{ coin: string; szDecimals: number; symbol: string }>, price: number | null): Instrument {
  const sz = Math.max(0, Math.min(6, Math.floor(market.szDecimals)));
  return {
    id: market.coin,
    symbol: market.symbol,
    network: 'hyperliquid',
    venue: 'hyperliquid',
    kind: 'perp',
    // A HIP-3 market's coin without its dex, as the desk says its sizes: «0.5 SP500», not «0.5 xyz:SP500».
    base: market.coin.includes(':') ? market.coin.slice(market.coin.indexOf(':') + 1) : market.coin,
    quote: 'USD',
    tick: stepAt(price ?? 0, sz),
    price_rule: priceRule(sz),
    lot: sz === 0 ? '1' : `0.${'0'.repeat(sz - 1)}1`,
    min_notional: '10',
    price_band: null,
    multiplier: '1',
    multiplier_version: null,
    session: { timezone: 'UTC', windows: [], holidays: [] },
    reference_session: null,
    scale: 'price',
    outcomes: [],
    min_resolution: RESOLUTIONS[0]!,
    resolutions: RESOLUTIONS,
    bases: [LAST_BASIS],
    trading_basis: LAST_BASIS,
  };
}

/** The state under the chart: the venue's own numbers, live while the socket is, stale when it dropped. */
export function statusOf(state: 'live' | 'stale', now: number): DataStatus {
  return { state, market: 'open', source: SOURCE, at: now, gateway_at: now, age_ms: 0, delay_ms: null, derived: false };
}
