/**
 * RXN's reads for agents and developers — one implementation, two doors: the read tools of RXN's MCP server
 * (`apps/rxn-mcp/src/tools/read.ts`, stage 1) and the public REST at rxn.gg/v1 (`lib/v1`). Every read here takes
 * Hyperliquid's public API and works out with RXN's own functions what the terminal at rxn.gg shows: markets by class,
 * the screener, price, book, trades and candles, funding and open interest, spot and basis, an account's positions and
 * risk by its public address, the size for a risk, the quote of an order, and the calendar of events. Nothing signs,
 * nothing sends, no key is read.
 *
 * Each read is a function of its arguments — already checked against its schema (`readInputs`, `schema.ts`) — that
 * answers `{ data }`, or `{ data: words, error: true }` when Hyperliquid did not answer as it should, or throws a
 * `ReadError` with words to act on. Past the free window a read is history: it runs through `pay` (x402, the MCP
 * server's only), and without it is refused with the limit said.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseCandles } from '../../engine/info.ts';
import { fundingStats, nextHourly, parseFundingHistory, parsePredicted, spreadOf, HOUR_MS } from '../../engine/funding.ts';
import { defaultLeverage, HYPERLIQUID_BASE_TAKER_RATE, leverageCeiling, MIN_ORDER_USD } from '../../engine/market.ts';
import { HYPERLIQUID_BASE_MAKER_RATE } from '../../engine/ticket.ts';
import { parseSpotMarkets } from '../../engine/spot.ts';
import { parseBook } from '../book/book.ts';
import { adviceFor, eventsFor, warningsOf, type CalendarClass } from '../calendar/events.ts';
import { SOURCES } from '../calendar/schedule.ts';
import { usSession } from '../calendar/sessions.ts';
import { CLASS_NAMES, MARKET_CLASSES, type MarketClass } from '../market/classes.ts';
import { classCounts, searchRows, type MarketRow } from '../market/markets.ts';
import { titleOf } from '../market/names.ts';
import { screen, summaryOf, type ScreenRow, type Sort, type View } from '../screener/screen.ts';
import { basisHistory, basisOf, referenceOf, SIGNAL } from '../spot/basis.ts';
import { pairsOf } from '../spot/pairs.ts';
import { hyperliquidRateOn, quoteOrder, sizeForRisk, type DepthBook } from '../trading/tools/quote.ts';
import type { OrderRequest } from '../trading/tools/types.ts';
import { accountView, readAccount } from './account.ts';
import { ReadError } from './error.ts';
import { WeightSpentError, type HlReader } from './hl.ts';
import { findMarket, inClass, isPreIpo, lineKeyIn, marketView, pct, round, rxnFeeBps, usd, type DexMarket, type MarketData, type MarketReader } from './market.ts';
import { address, bool, coin, int, num, obj, oneOf, str, type JsonSchema } from './schema.ts';

export type ReadDeps = Readonly<{
  hl: HlReader;
  markets: MarketReader;
  now: () => number;
}>;

/** A read's answer: data, and — when it must not be taken for a success — `error` with words. */
export type ReadResult = Readonly<{ data: unknown; error?: boolean }>;

/** What a paid call is (x402): history past the free window, the screener with depth. */
export type PaidCall = 'history' | 'screener-depth';
/** Runs `work` once paid (the MCP server's x402, `apps/rxn-mcp/src/x402.ts`); null — this server serves the free window only. */
export type Pay = ((call: PaidCall, work: () => Promise<ReadResult>) => Promise<ReadResult>) | null;

/** The reads, by the name RXN's MCP server gives each tool. */
export const READ_NAMES = ['list_markets', 'screen_markets', 'get_market', 'get_order_book', 'get_recent_trades', 'get_candles', 'get_funding', 'get_spot_basis', 'get_account', 'size_for_risk', 'quote_order', 'get_events'] as const;
export type ReadName = (typeof READ_NAMES)[number];

const ok = (data: unknown): ReadResult => ({ data });

/** The market an argument names, or a failure that says where to look. */
export async function marketOf(deps: ReadDeps, name: string): Promise<{ market: DexMarket; data: MarketData }> {
  const data = await deps.markets.read([name]);
  const market = findMarket(data, name);
  if (!market) throw new ReadError(`No market "${name}" on Hyperliquid ${deps.hl.network}. Use list_markets to find its name (HIP-3 markets carry their dex: "xyz:TSLA").`, undefined, 404);
  return { market, data };
}

/* The name and the line the terminal shows a market under (`lib/market/names.ts`, `lib/market/lines.ts`): one company on three dexes is one line of its class. */
const asRow = (m: DexMarket, data: MarketData): ScreenRow => {
  const cls = data.classOf(m.coin);
  const title = titleOf(m.coin, cls);
  return { ...rowFields(m, cls), ...(isPreIpo(data, m.coin) ? { preipo: true } : {}), name: title.name, named: title.named, group: lineKeyIn(data, m.coin) };
};
const rowFields = (m: DexMarket, cls: MarketClass | null) => ({
  coin: m.coin,
  symbol: m.symbol,
  dex: m.dex,
  cls,
  szDecimals: m.szDecimals,
  maxLeverage: m.maxLeverage,
  price: m.mid ?? m.mark,
  change: m.change24h,
  volume: m.volume24h ?? 0,
  openInterest: m.openInterestUsd ?? 0,
  funding: m.fundingHourly,
  change1h: null,
  oiChange: null,
  fundingYear: m.fundingHourly === null ? null : m.fundingHourly * 24 * 365,
  listed: null,
  fresh: false,
});

/** A book as the quote reads it, from Hyperliquid's `l2Book`. */
export async function depthOf(hl: HlReader, name: string): Promise<DepthBook | null> {
  /* A spent budget is said as it is — not taken for a thin book. */
  const book = parseBook(
    await hl.info({ type: 'l2Book', coin: name }).catch((error: unknown) => {
      if (error instanceof WeightSpentError) throw error;
      return null;
    }),
  );
  return book ? { bids: book.bids, asks: book.asks } : null;
}

/** The book's middle now; null when a side is empty or the book was not read. */
export function bookMid(book: DepthBook | null): number | null {
  const bid = book?.bids[0]?.price;
  const ask = book?.asks[0]?.price;
  return typeof bid === 'number' && typeof ask === 'number' && bid > 0 && ask > 0 ? (bid + ask) / 2 : null;
}

/**
 * The market priced at the book read for this call: its middle is the book's now, not the list's — a list is up to a
 * minute old (`market.ts`). A book not read leaves the list's middle as it was.
 */
export function atBook(market: DexMarket, book: DepthBook | null): DexMarket {
  const mid = bookMid(book);
  return mid === null ? market : { ...market, mid };
}

/** Dollars resting within `share` of the middle on one side. */
const within = (levels: readonly { price: number; size: number }[], mid: number, share: number, side: 'bid' | 'ask') =>
  levels.filter((l) => (side === 'bid' ? l.price >= mid * (1 - share) : l.price <= mid * (1 + share))).reduce((sum, l) => sum + l.price * l.size, 0);

const CLASS_ENUM = [...MARKET_CLASSES] as string[];
/** What `class` asks for: «preipo» — every pre-IPO contract, a listed company's among them (its class is «stocks», `preipo: true`). */
const CLASS_WORDS = 'Only markets of this class. "preipo" gives every pre-IPO contract, also one whose company now lists (its class is "stocks", it says preipo: true).';
export const INTERVALS = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '8h', '12h', '1d', '3d', '1w', '1M'] as const;
export const INTERVAL_MS: Readonly<Record<(typeof INTERVALS)[number], number>> = { '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1h': 3_600_000, '2h': 7_200_000, '4h': 14_400_000, '8h': 28_800_000, '12h': 43_200_000, '1d': 86_400_000, '3d': 259_200_000, '1w': 604_800_000, '1M': 2_592_000_000 };
/** What a free call reads at most; past it is history — a paid call when x402 is on, else refused with the limit said. */
export const FREE = { candles: 500, fundingHours: 168, screenerDepthRows: 0 } as const;
export const PAID = { candles: 5_000, fundingHours: 2_160, screenerDepthRows: 10 } as const;

/** At most this many markets a call: ~400 characters each, so a list stays a list a chat can hold. */
export const MAX_LIST = 100;

/**
 * Each read's arguments, as JSON Schema — the MCP server's `inputSchema` and the REST's parameters alike. `paid`: the
 * server takes paid calls, so the history range and the screener's depth exist; the REST is free only (`readInputs(false)`).
 */
export function readInputs(paid: boolean): Readonly<Record<ReadName, JsonSchema>> {
  return {
    list_markets: obj({
      class: oneOf(CLASS_WORDS, CLASS_ENUM),
      dex: str('Only markets of this HIP-3 dex (e.g. "xyz"); "hyperliquid" for Hyperliquid’s own perps.', { maxLength: 16 }),
      search: str('A word to find markets by: a symbol, a name or a keyword ("tesla", "gold", "oil").', { maxLength: 40 }),
      limit: int(`How many to return (default 50, at most ${MAX_LIST}).`, { minimum: 1, maximum: MAX_LIST }),
    }),
    screen_markets: obj({
      view: oneOf('How to rank (default "volume").', ['volume', 'movers', 'funding', 'equities']),
      class: oneOf(CLASS_WORDS, CLASS_ENUM),
      minVolumeUsd: num('Only markets trading at least this much in 24h.', { minimum: 0 }),
      minOpenInterestUsd: num('Only markets with at least this much open interest.', { minimum: 0 }),
      minLeverage: int('Only markets allowing at least this leverage on Hyperliquid.', { minimum: 0, maximum: 100 }),
      direction: oneOf('For "movers" and "funding": "up" — largest positive first, "down" — most negative first; both ways when not said.', ['up', 'down']),
      ...(paid ? { depth: bool('Add the 1h move and the liquidity within 1% for the top 10 rows — a paid call (x402).') } : {}),
      limit: int(`How many rows (default 20, at most ${MAX_LIST}).`, { minimum: 1, maximum: MAX_LIST }),
    }),
    get_market: obj({ coin: coin() }, ['coin']),
    get_order_book: obj({ coin: coin(), levels: int('Levels a side (default 10, at most 20).', { minimum: 1, maximum: 20 }) }, ['coin']),
    get_recent_trades: obj({ coin: coin(), limit: int('How many trades (default 30, at most 100).', { minimum: 1, maximum: 100 }) }, ['coin']),
    get_candles: obj({ coin: coin(), interval: oneOf('Candle interval.', [...INTERVALS]), count: int(`How many candles (default 100, at most ${paid ? PAID.candles : FREE.candles}).`, { minimum: 1, maximum: paid ? PAID.candles : FREE.candles }) }, ['coin', 'interval']),
    get_funding: obj({ coin: coin(), hours: int(`Hours of history (default 24, at most ${paid ? PAID.fundingHours : FREE.fundingHours}).`, { minimum: 1, maximum: paid ? PAID.fundingHours : FREE.fundingHours }) }, ['coin']),
    get_spot_basis: obj({ coin: coin() }, ['coin']),
    get_account: obj({ address: address() }, ['address']),
    size_for_risk: obj(
      {
        coin: coin(),
        side: oneOf('"long" (buy) or "short" (sell).', ['long', 'short']),
        stop: num('The stop-loss price.', { exclusiveMinimum: 0 }),
        riskUsd: num('Dollars you accept to lose if the stop is hit, fees included.', { exclusiveMinimum: 0 }),
        entry: num('The entry price; the price now when not said.', { exclusiveMinimum: 0 }),
        leverage: int('Leverage; RXN’s default for the market when not said.', { minimum: 1, maximum: 50 }),
        margin: oneOf('Margin mode (default "isolated").', ['isolated', 'cross']),
      },
      ['coin', 'side', 'stop', 'riskUsd'],
    ),
    quote_order: obj(
      {
        coin: coin(),
        side: oneOf('"long" or "short".', ['long', 'short']),
        type: oneOf('Order type (default "market").', ['market', 'limit', 'stop']),
        marginUsd: num('Size as the dollars put up (margin and fees). Give one of marginUsd, coins, riskUsd.', { exclusiveMinimum: 0 }),
        coins: num('Size in coins.', { exclusiveMinimum: 0 }),
        riskUsd: num('Size from the dollars lost at the stop-loss (needs sl).', { exclusiveMinimum: 0 }),
        price: num('Limit price (limit orders).', { exclusiveMinimum: 0 }),
        trigger: num('Trigger price (stop orders).', { exclusiveMinimum: 0 }),
        tp: num('Take-profit price.', { exclusiveMinimum: 0 }),
        sl: num('Stop-loss price.', { exclusiveMinimum: 0 }),
        leverage: int('Leverage (default RXN’s default for the market).', { minimum: 1, maximum: 50 }),
        margin: oneOf('Margin mode (default "isolated").', ['isolated', 'cross']),
        postOnly: bool('A limit that only adds liquidity (RXN takes 0 on it).'),
        address: address('Quote against this account (public address) — its free margin and held position. Optional.'),
      },
      ['coin', 'side'],
    ),
    get_events: obj({ coin: coin('A HIP-3 market ("xyz:TSLA", "xyz:SP500") for its own events; US macro events when not said.'), days: int('Days ahead (default 7).', { minimum: 1, maximum: 30 }), leverage: int('Your leverage, to say whether it is above RXN’s advice.', { minimum: 1, maximum: 50 }) }),
  };
}

type Args = Readonly<Record<string, unknown>>;

/** Markets by class, dex or a search word, the busiest first, with a count per class. */
export async function listMarkets(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { hl } = deps;
  const data = await deps.markets.read();
  let list = [...data.markets];
  /* «preipo» gives every pre-IPO contract, the ones in a listed company's line among the stocks too (`io:ANTH`). */
  if (typeof args.class === 'string') list = list.filter((m) => inClass(data, m.coin, args.class as string));
  if (typeof args.dex === 'string') list = list.filter((m) => (args.dex === 'hyperliquid' ? m.dex === '' : m.dex === args.dex));
  const rows = list.map((m) => asRow(m, data));
  const found: readonly MarketRow[] = typeof args.search === 'string' && args.search.trim() ? searchRows(rows, args.search, data.notes) : [...rows].sort((a, b) => b.volume - a.volume);
  const limit = typeof args.limit === 'number' ? args.limit : 50;
  const shown = found.slice(0, limit).map((r) => marketView(findMarket(data, r.coin)!, data));
  const all = data.markets.map((m) => asRow(m, data));
  const summary = summaryOf(all);
  return ok({
    network: hl.network,
    asOf: new Date(data.at).toISOString(),
    markets: shown,
    total: found.length,
    classes: Object.fromEntries(classCounts(all).map(([cls, count]) => [cls, { name: CLASS_NAMES[cls], markets: count }])),
    allMarkets: { markets: summary.markets, volume24hUsd: usd(summary.volume), openInterestUsd: usd(summary.openInterest) },
    ...(data.unanswered.length ? { unanswered: data.unanswered } : {}),
  });
}

/** The screener's views — volume, movers, funding, equities — with floors; with depth (paid) the top rows' hour and liquidity. */
export async function screenMarkets(deps: ReadDeps, args: Args, pay: Pay = null): Promise<ReadResult> {
  const { hl } = deps;
  const view = (typeof args.view === 'string' ? args.view : 'volume') as View;
  const data = await deps.markets.read();
  /* «preipo» gives every pre-IPO contract, the ones in a listed company's line among the stocks too (`io:ANTH`). */
  const preipo = args.class === 'preipo';
  const rows = (preipo ? data.markets.filter((m) => inClass(data, m.coin, 'preipo')) : data.markets).map((m) => asRow(m, data));
  const sort: Sort | null = (view === 'movers' || view === 'funding') && typeof args.direction === 'string' ? { key: view === 'movers' ? 'change' : 'funding', dir: args.direction === 'up' ? 'desc' : 'asc' } : null;
  const picked = screen(rows, {
    view,
    pick: (typeof args.class === 'string' && !preipo ? args.class : 'all') as MarketClass | 'all',
    floors: { volume: Number(args.minVolumeUsd ?? 0), openInterest: Number(args.minOpenInterestUsd ?? 0), leverage: Number(args.minLeverage ?? 0) },
    query: '',
    sort,
    favourites: new Set(),
    notes: data.notes,
  });
  const limit = typeof args.limit === 'number' ? args.limit : 20;
  const top = picked.slice(0, limit).map((r) => marketView(findMarket(data, r.coin)!, data));
  const asOf = new Date(data.at).toISOString();
  if (args.depth !== true) return ok({ network: hl.network, asOf, view, rows: top, total: picked.length });
  if (!pay) throw new ReadError('Depth is a paid call (x402), and paid calls are off on this server. Ask without depth.');
  return pay('screener-depth', async () => {
    const now = deps.now();
    const deep = await Promise.all(
      top.slice(0, PAID.screenerDepthRows).map(async (row) => {
        const [bars, book] = await Promise.all([
          hl.info({ type: 'candleSnapshot', req: { coin: row.coin, interval: '5m', startTime: now - HOUR_MS - 300_000, endTime: now } }).then(parseCandles).catch(() => null),
          depthOf(hl, row.coin),
        ]);
        /* A candle's time is in seconds (the engine's, for the chart). */
        const hourAgo = bars?.find((b) => b.time * 1000 >= now - HOUR_MS - 300_000)?.open ?? null;
        const price = row.price;
        const mid = book && book.bids[0] && book.asks[0] ? (book.bids[0].price + book.asks[0].price) / 2 : price;
        return {
          ...row,
          change1hPct: price !== null && hourAgo ? pct(((price - hourAgo) / hourAgo) * 100, 2) : null,
          liquidityWithin1PctUsd: book && mid ? { bids: usd(within(book.bids, mid, 0.01, 'bid')), asks: usd(within(book.asks, mid, 0.01, 'ask')) } : null,
        };
      }),
    );
    return ok({ network: hl.network, asOf, view, rows: [...deep, ...top.slice(PAID.screenerDepthRows)], total: picked.length });
  });
}

/** One market now: prices, day, open interest, funding with the next payment, leverage, the best bid and ask, the fees. */
export async function getMarket(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { market, data } = await marketOf(deps, String(args.coin));
  const book = await depthOf(deps.hl, market.coin);
  const bid = book?.bids[0]?.price ?? null;
  const ask = book?.asks[0]?.price ?? null;
  const mid = bid !== null && ask !== null ? (bid + ask) / 2 : null;
  const view = marketView(market, data);
  return ok({
    ...view,
    /* The price now is the book's middle; the list's is up to a minute old. */
    price: mid !== null ? round(mid, 8) : view.price,
    bestBid: round(bid, 6),
    bestAsk: round(ask, 6),
    spreadBps: mid && bid !== null && ask !== null ? round(((ask - bid) / mid) * 10_000, 3) : null,
    nextFunding: new Date(nextHourly(deps.now())).toISOString(),
    fees: {
      hyperliquidTakerPct: round(hyperliquidRateOn(HYPERLIQUID_BASE_TAKER_RATE, market) * 100, 4),
      hyperliquidMakerPct: round(hyperliquidRateOn(HYPERLIQUID_BASE_MAKER_RATE, market) * 100, 4),
      rxnTakerPct: rxnFeeBps(market).taker / 100,
      rxnPostOnlyPct: 0,
      note: 'Hyperliquid’s base tier; an account with volume pays less. RXN’s fee rides only when the account approved it.',
    },
    minOrderUsd: MIN_ORDER_USD,
  });
}

/** The live book: the best levels with size, the spread, and the dollars within 0.5%, 1% and 2% of the middle. */
export async function getOrderBook(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { market } = await marketOf(deps, String(args.coin));
  const book = parseBook(await deps.hl.info({ type: 'l2Book', coin: market.coin }));
  if (!book) throw new ReadError('Hyperliquid did not answer with the book; try again.', undefined, 502);
  const levels = typeof args.levels === 'number' ? args.levels : 10;
  const bid = book.bids[0]?.price ?? null;
  const ask = book.asks[0]?.price ?? null;
  const mid = bid !== null && ask !== null ? (bid + ask) / 2 : null;
  const side = (list: typeof book.bids) => list.slice(0, levels).map((l) => ({ price: l.price, size: l.size, orders: l.orders }));
  return ok({
    coin: market.coin,
    time: new Date(book.time).toISOString(),
    mid: round(mid, 8),
    spreadBps: mid && bid !== null && ask !== null ? round(((ask - bid) / mid) * 10_000, 3) : null,
    bids: side(book.bids),
    asks: side(book.asks),
    depthUsd: mid
      ? Object.fromEntries(([0.005, 0.01, 0.02] as const).map((share) => [`within${share * 100}Pct`, { bids: usd(within(book.bids, mid, share, 'bid')), asks: usd(within(book.asks, mid, share, 'ask')) }]))
      : null,
    note: 'Hyperliquid sends 20 levels a side; depth beyond them is not counted.',
  });
}

/** The latest trades with the buy and sell volume among them. */
export async function getRecentTrades(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { market } = await marketOf(deps, String(args.coin));
  const body = await deps.hl.info({ type: 'recentTrades', coin: market.coin });
  if (!Array.isArray(body)) throw new ReadError('Hyperliquid did not answer with trades; try again.', undefined, 502);
  const limit = typeof args.limit === 'number' ? args.limit : 30;
  const trades = body
    .map((t: { px?: unknown; sz?: unknown; side?: unknown; time?: unknown }) => ({ price: Number(t.px), size: Number(t.sz), side: t.side === 'B' ? 'buy' : 'sell', time: Number(t.time) }))
    .filter((t) => Number.isFinite(t.price) && Number.isFinite(t.size) && Number.isFinite(t.time))
    .sort((a, b) => b.time - a.time)
    .slice(0, limit);
  const sum = (side: string) => trades.filter((t) => t.side === side).reduce((s, t) => s + t.price * t.size, 0);
  return ok({ coin: market.coin, trades: trades.map((t) => ({ ...t, valueUsd: usd(t.price * t.size), time: new Date(t.time).toISOString() })), buyUsd: usd(sum('buy')), sellUsd: usd(sum('sell')) });
}

/** Candles of an interval, newest last: up to `FREE.candles` free; past it history, through `pay`. */
export async function getCandles(deps: ReadDeps, args: Args, pay: Pay = null): Promise<ReadResult> {
  const { market } = await marketOf(deps, String(args.coin));
  const interval = args.interval as (typeof INTERVALS)[number];
  const count = typeof args.count === 'number' ? args.count : 100;
  const work = async (): Promise<ReadResult> => {
    const now = deps.now();
    const body = await deps.hl.info({ type: 'candleSnapshot', req: { coin: market.coin, interval, startTime: now - count * INTERVAL_MS[interval], endTime: now } });
    const candles = parseCandles(body);
    if (!candles) return { data: 'Hyperliquid did not answer with candles; try again.', error: true };
    return ok({ coin: market.coin, interval, candles: candles.slice(-count).map((c) => ({ time: new Date(c.time * 1000).toISOString(), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })) });
  };
  if (count <= FREE.candles) return work();
  if (!pay) throw new ReadError(`More than ${FREE.candles} candles is history — a paid call, and paid calls are off on this server. Ask for ${FREE.candles} or fewer.`);
  return pay('history', work);
}

/** Funding now, predicted on three venues, its settled history and open interest: up to `FREE.fundingHours` free. */
export async function getFunding(deps: ReadDeps, args: Args, pay: Pay = null): Promise<ReadResult> {
  const { market, data } = await marketOf(deps, String(args.coin));
  const hours = typeof args.hours === 'number' ? args.hours : 24;
  if (hours > FREE.fundingHours) {
    if (!pay) throw new ReadError(`More than ${FREE.fundingHours} hours of funding is history — a paid call, and paid calls are off on this server. Ask for ${FREE.fundingHours} or fewer.`);
    return pay('history', () => fundingOf(deps, market, data, hours));
  }
  return fundingOf(deps, market, data, hours);
}

async function fundingOf(deps: ReadDeps, market: DexMarket, data: MarketData, hours: number): Promise<ReadResult> {
  const { hl } = deps;
  const now = deps.now();
  /* Hyperliquid answers 500 hours a read: longer history is read page by page. */
  const pages: Promise<unknown>[] = [];
  for (let from = now - hours * HOUR_MS; from < now; from += 500 * HOUR_MS) pages.push(hl.info({ type: 'fundingHistory', coin: market.coin, startTime: from, endTime: Math.min(now, from + 500 * HOUR_MS) }));
  const [history, predicted] = await Promise.all([Promise.all(pages).then((bodies) => bodies.flatMap((b) => parseFundingHistory(b, market.coin) ?? [])), market.dex === '' ? hl.info({ type: 'predictedFundings' }).catch(() => null) : Promise.resolve(null)]);
  const stats = fundingStats(history, hours, now);
  const row = predicted ? parsePredicted(predicted, new Set(data.markets.filter((m) => m.dex === '').map((m) => m.coin)), now)?.get(market.coin) ?? null : null;
  const spread = row ? spreadOf(row) : null;
  const rate = market.fundingHourly;
  const asPct = (x: number | null | undefined, digits = 5) => pct(typeof x === 'number' ? x * 100 : null, digits);
  return {
    data: {
      coin: market.coin,
      now: { hourlyPct: asPct(rate), per8hPct: asPct(rate === null ? null : rate * 8), annualPct: asPct(rate === null ? null : rate * 24 * 365, 2), nextPayment: new Date(nextHourly(now)).toISOString() },
      openInterest: { usd: usd(market.openInterestUsd), coins: market.openInterestUsd !== null && market.mark ? round(market.openInterestUsd / market.mark, 6) : null },
      predicted: row
        ? {
            hyperliquidHourlyPct: asPct(row.venues.hyperliquid?.hourly),
            binanceHourlyPct: asPct(row.venues.binance?.hourly),
            bybitHourlyPct: asPct(row.venues.bybit?.hourly),
            widestGap: spread ? { hourlyPct: asPct(spread.hourly), paysMost: spread.high, paysLeast: spread.low } : null,
          }
        : null,
      history: stats
        ? { hours: stats.hours, meanHourlyPct: asPct(stats.mean), medianHourlyPct: asPct(stats.p50), minHourlyPct: asPct(stats.min), maxHourlyPct: asPct(stats.max), longsPaidShare: round(stats.positiveShare, 3) }
        : null,
      note: 'A funding gap between venues is not profit: two legs on two venues carry their own risks and fees.',
    },
  };
}

/** Spot beside the perp: the pair, its price, the basis in bps against the day's usual, and whether it stands away now. */
export async function getSpotBasis(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { hl } = deps;
  const { market, data } = await marketOf(deps, String(args.coin));
  const spot = parseSpotMarkets(await hl.info({ type: 'spotMetaAndAssetCtxs' }));
  if (!spot) throw new ReadError('Hyperliquid did not answer with its spot markets; try again.', undefined, 502);
  const pair = pairsOf({ perps: [{ coin: market.coin, price: market.mark }], spot, quoteToken: data.collateral.get(market.dex) ?? 0 }).get(market.coin) ?? null;
  if (!pair) return ok({ coin: market.coin, spot: null, note: 'No spot pair trades beside this perp on Hyperliquid ($100K+ a day, within 10% of its price).' });
  const now = deps.now();
  const read = (name: string) => hl.info({ type: 'candleSnapshot', req: { coin: name, interval: SIGNAL.interval, startTime: now - SIGNAL.bars * 300_000, endTime: now } }).then(parseCandles).catch(() => null);
  const [perpBars, spotBars] = await Promise.all([read(market.coin), read(pair.coin)]);
  const history = perpBars && spotBars ? basisHistory(perpBars.map((b) => ({ t: b.time, c: b.close })), spotBars.map((b) => ({ t: b.time, c: b.close }))) : [];
  const usual = referenceOf(history);
  const basis = basisOf(market.mid ?? market.mark, pair.mid);
  const away = basis && usual !== null ? basis.bps - usual : null;
  return ok({
    coin: market.coin,
    spot: { pair: pair.pair, coin: pair.coin, price: round(pair.mid, 8), volume24hUsd: usd(pair.volume24h) },
    perpPrice: round(market.mid ?? market.mark, 8),
    basis: basis ? { bps: round(basis.bps, 3), pct: round(basis.pct, 4), usd: round(basis.usd, 6) } : null,
    dayMedianBps: round(usual, 3),
    awayFromUsualBps: round(away, 3),
    signal: away !== null && Math.abs(away) >= SIGNAL.bps,
    historyBars: history.length,
  });
}

/** An account's positions and risk by its public address, as Hyperliquid's public API reads it — nothing signed. */
export async function getAccount(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const data = await deps.markets.read();
  return ok(accountView(await readAccount(deps.hl, data, String(args.address)), data, deps.hl.network));
}

/**
 * «I can lose $X if my stop is hit» as a position size — RXN's own ticket arithmetic, both fees on both sides. With no
 * entry given, the entry is the price now: the book's middle, read for the call (the list's, a minute old at most, only
 * when the book cannot be read).
 */
export async function getSizeForRisk(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const { market: listed } = await marketOf(deps, String(args.coin));
  const market = typeof args.entry === 'number' ? listed : atBook(listed, await depthOf(deps.hl, listed.coin));
  const entry = typeof args.entry === 'number' ? args.entry : (market.mid ?? market.mark);
  if (!entry) throw new ReadError('No price for this market now; give an entry price.');
  const ceiling = leverageCeiling(market.coin, market.maxLeverage);
  const leverage = Math.min(typeof args.leverage === 'number' ? args.leverage : defaultLeverage(ceiling), ceiling);
  const side = args.side as 'long' | 'short';
  const sized = sizeForRisk({ market, side, entry, stop: Number(args.stop), risk: Number(args.riskUsd), leverage, margin: (args.margin as 'isolated' | 'cross') ?? 'isolated', rates: { taker: null, maker: null, builderRides: true } });
  const words: Record<string, string> = {
    ...QUOTE_WORDS,
    SL_SIDE: side === 'long' ? 'For a long, the stop must be below the entry.' : 'For a short, the stop must be above the entry.',
    NO_AMOUNT: 'The stop is so close (or the risk so small) that not even one lot fits.',
    BELOW_MINIMUM: `The position is under Hyperliquid’s $${MIN_ORDER_USD} minimum — raise the risk or widen the stop.`,
  };
  const belowMinimum = sized.notional > 0 && sized.notional < MIN_ORDER_USD;
  return ok({
    coin: market.coin,
    side,
    entry: round(entry, 6),
    stop: Number(args.stop),
    leverage,
    size: sized.size,
    coins: sized.coins,
    valueUsd: usd(sized.notional),
    marginUsd: usd(sized.margin),
    lossAtStopUsd: usd(sized.lossAtStop),
    problem: sized.problem ? (words[sized.problem] ?? sized.problem) : belowMinimum ? `The position is under Hyperliquid’s $${MIN_ORDER_USD} minimum — raise the risk or widen the stop.` : null,
    note: `Fees counted: Hyperliquid’s base taker rate and RXN’s ${rxnFeeBps(market).taker} bps on the way in and out. Leverage capped at this market’s ${ceiling}× on Hyperliquid.`,
  });
}

/** What an order would be before anyone signs it — against an account's free margin when its address is given. Places nothing. */
export async function getQuote(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const request = orderRequestOf(args);
  const { market, data } = await marketOf(deps, request.coin);
  const [book, account] = await Promise.all([depthOf(deps.hl, market.coin), typeof args.address === 'string' ? readAccount(deps.hl, data, args.address).then((r) => r.accounts[market.dex] ?? null) : Promise.resolve(null)]);
  /* Priced at the book it walks: the middle of the same moment, not the list's. */
  const live = atBook(market, book);
  const quote = quoteOrder({ request: { ...request, coin: market.coin }, market: live, account, rates: { taker: null, maker: null, builderRides: true }, book });
  return ok(quoteView(quote, live));
}

/** Earnings, US macro and market closures for the coming days, with RXN's suggested leverage through each. */
export async function getEvents(deps: ReadDeps, args: Args): Promise<ReadResult> {
  const now = deps.now();
  const days = typeof args.days === 'number' ? args.days : 7;
  let name = 'xyz:SP500';
  let cls: CalendarClass = 'indices';
  if (typeof args.coin === 'string') {
    const { market, data } = await marketOf(deps, args.coin);
    name = market.coin;
    cls = data.classOf(market.coin);
    if (!cls || cls === 'crypto') return ok({ coin: market.coin, events: [], note: 'Crypto markets trade around the clock with no calendar here.' });
  }
  const events = eventsFor({ coin: name, cls, now, days });
  const warn = new Set(warningsOf(events, now));
  const leverage = typeof args.leverage === 'number' ? args.leverage : null;
  const session = usSession(now);
  return ok({
    coin: typeof args.coin === 'string' ? name : null,
    usMarket: session ? (session.open ? { open: true, closes: new Date(session.closesAt).toISOString() } : { open: false, opens: new Date(session.opensAt).toISOString(), why: session.why }) : null,
    events: events.map((e) => {
      const advice = adviceFor(e, leverage);
      return { kind: e.kind, title: e.title, at: new Date(e.at).toISOString(), until: e.until ? new Date(e.until).toISOString() : null, soon: warn.has(e), suggestedMaxLeverage: advice.cap, aboveAdvice: advice.over, source: SOURCES[e.source].name };
    }),
  });
}

/** Each read by its name: a server runs `READS[name](deps, args, pay)` on arguments its schema let through. */
export const READS: Readonly<Record<ReadName, (deps: ReadDeps, args: Args, pay?: Pay) => Promise<ReadResult>>> = {
  list_markets: listMarkets,
  screen_markets: screenMarkets,
  get_market: getMarket,
  get_order_book: getOrderBook,
  get_recent_trades: getRecentTrades,
  get_candles: getCandles,
  get_funding: getFunding,
  get_spot_basis: getSpotBasis,
  get_account: getAccount,
  size_for_risk: getSizeForRisk,
  quote_order: getQuote,
  get_events: getEvents,
};

/** An order as the tools' contract names it (`lib/trading/tools/types.ts`), from a call's arguments. */
export function orderRequestOf(args: Readonly<Record<string, unknown>>): OrderRequest {
  const sizes = [args.marginUsd, args.coins, args.riskUsd].filter((v) => typeof v === 'number');
  if (sizes.length !== 1) throw new ReadError('Give exactly one size: marginUsd, coins or riskUsd.');
  const size = typeof args.marginUsd === 'number' ? { margin: args.marginUsd } : typeof args.coins === 'number' ? { coins: args.coins } : { risk: Number(args.riskUsd) };
  const type = (typeof args.type === 'string' ? args.type : 'market') as OrderRequest['type'];
  if ('risk' in size && typeof args.sl !== 'number') throw new ReadError('A size from risk needs a stop-loss (sl).');
  if (type === 'limit' && typeof args.price !== 'number') throw new ReadError('A limit order needs a price.');
  if (type === 'stop' && typeof args.trigger !== 'number') throw new ReadError('A stop order needs a trigger.');
  return {
    coin: String(args.coin),
    side: args.side as OrderRequest['side'],
    type,
    tif: type === 'limit' && args.postOnly === true ? 'Alo' : undefined,
    size,
    price: typeof args.price === 'number' ? args.price : null,
    trigger: typeof args.trigger === 'number' ? args.trigger : null,
    tp: typeof args.tp === 'number' ? args.tp : null,
    sl: typeof args.sl === 'number' ? args.sl : null,
    reduceOnly: args.reduceOnly === true,
    leverage: typeof args.leverage === 'number' ? args.leverage : 0,
    margin: (args.margin as OrderRequest['margin']) ?? 'isolated',
  };
}

/** Problems of a quote in words a model can act on. */
export const QUOTE_WORDS: Readonly<Record<string, string>> = {
  NO_MARKET: 'No such market.',
  NO_PRICE: 'No price for this market now.',
  NO_AMOUNT: 'The size is zero after rounding to the market’s lot.',
  BELOW_MINIMUM: 'Under Hyperliquid’s $10 minimum order.',
  ABOVE_CEILING: 'Above the leverage allowed for this size.',
  NOT_ENOUGH: 'Not enough free margin for this order.',
  ISOLATED_ONLY: 'This market trades on isolated margin only.',
  MARGIN_MODE: 'A position here is on the other margin mode; Hyperliquid does not switch it while open.',
  COST_TOO_HIGH: 'Opening and closing would cost more than a tenth of the margin (fees, price impact, a day of funding) — RXN does not open it.',
  COST_UNKNOWN: 'The book is too thin (or unread) to price the round trip — RXN does not open it.',
  SL_SIDE: 'The stop-loss is on the wrong side of the entry.',
  TP_SIDE: 'The take-profit is on the wrong side of the entry.',
  SL_PAST_LIQUIDATION: 'The stop-loss is past the liquidation price — it would never fire.',
  POST_ONLY_CROSSES: 'A post-only limit the book would cross now: Hyperliquid refuses it.',
  STOP_SIDE: 'The trigger is on the wrong side of the price for this stop.',
  RISK_NEEDS_STOP: 'A size from risk needs a stop-loss (sl).',
  NO_POSITION: 'No position on this market to reduce: an order that only reduces needs one held, and none is read here.',
  SAME_SIDE: 'Reduce-only on the side of the position held: it would only add.',
};

export function quoteView(quote: ReturnType<typeof quoteOrder>, market: DexMarket) {
  const t = quote.ticket;
  return {
    coin: market.coin,
    ok: quote.problem === null,
    problem: quote.problem ? { code: quote.problem, words: QUOTE_WORDS[quote.problem] ?? quote.problem } : null,
    size: t.size,
    entry: round(t.entry, 8),
    valueUsd: usd(t.notional),
    leverage: quote.leverage,
    rxnMaxLeverage: quote.ceiling,
    marginUsd: usd(t.margin),
    takesFromFreeUsd: usd(t.total),
    fees: { hyperliquidUsd: round(t.hyperliquidFee, 4), rxnUsd: round(t.ryntraFee, 4), rxnBps: quote.ryntraTenths / 10 },
    liquidation: round(t.liquidationPrice, 8),
    liquidationDistancePct: pct(quote.liquidationDistance === null ? null : quote.liquidationDistance * 100, 2),
    atRisk: { usd: usd(quote.atRisk.usd), basis: quote.atRisk.kind === 'stop' ? 'loss at the stop-loss, fees included' : quote.atRisk.kind === 'margin' ? 'the whole isolated margin' : 'the whole account (cross margin without a stop-loss)' },
    fundingUsdPerHour: round(quote.fundingHourlyUsd, 4),
    roundTrip: quote.roundTrip ? { ok: quote.roundTrip.ok, costShareOfMarginPct: pct(quote.roundTrip.share === null ? null : quote.roundTrip.share * 100, 2) } : null,
  };
}
