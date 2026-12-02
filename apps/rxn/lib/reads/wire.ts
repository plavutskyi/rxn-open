/**
 * The market wire for agents and developers: one read, `get_market_wire` — what is new on one market, each fact
 * with its time and its source — the same items the line beside rxn.gg's chart and its full feed show
 * (`lib/calendar/wire.ts`). RXN's MCP server serves it as a tool, the public REST at `/v1/markets/{coin}/wire`, and
 * rxn.gg's terminal reads the same function through its own route (`lib/wire/serve.ts`).
 *
 * What it reads, all of it sources RXN already reads:
 *
 * - the calendar in RXN's code (earnings from Nasdaq, US macro from BLS and the Fed, oil's dates, NYSE's holidays) — no
 *   request at all;
 * - Hyperliquid: its own dex's list (shared with every read, kept a minute), its daily candles for the listing (500 days, one fixed
 *   question: weight 28) and its last week of funding (weight 28). With `keep` — the REST's kept answers — the first
 *   candle is kept `WIRE_KEEP.listingMs` and the week of funding until the next hour has settled, so a market's wire
 *   costs Hyperliquid about 30 of weight an hour, however many ask;
 * - with `extras` — rxn.gg's own server only — the articles of rxn.gg/news about the market and, where the deployment
 *   holds the editor's log (the project's Redis and the bot's id), the SEC filings RXN's editor read for it. Elsewhere
 *   (the MCP package on a person's machine) the answer says where those are.
 *
 * A part that did not answer is named in `unread`; the rest still answers. Nothing signs, nothing sends, no key is read.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { parseFundingHistory } from '../../engine/funding.ts';
import { calendarItems, feedOf, firstCandleOf, fundingItem, fundingRecordOf, itemView, lineOf, listingItem, moveItem, type FundingHour, type WireItem } from '../calendar/wire.ts';
import { marketOf, type ReadDeps, type ReadResult } from './read.ts';
import { coin, obj, type JsonSchema } from './schema.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const WIRE_NAMES = ['get_market_wire'] as const;
export type WireReadName = (typeof WIRE_NAMES)[number];
export const isWireRead = (name: string): name is WireReadName => (WIRE_NAMES as readonly string[]).includes(name);

/** How long the slow parts are kept, when the caller keeps answers. */
export const WIRE_KEEP = {
  /** A market's first daily candle does not change: half a day. */
  listingMs: 12 * HOUR,
  /** The days read for a listing: as many daily candles as one fixed question asks (`lib/v1/fixed.ts`). */
  candleDays: 500,
  /** The week of settled funding, until the next hour settles (and two minutes for the venue to write it). */
  fundingAfterHourMs: 2 * 60_000,
} as const;

/** Kept answers: the REST's (`lib/v1/cache.ts` `AnswerCache`). */
export type WireKeep = Readonly<{ get(key: string, now: number, ttlMs?: number): Promise<string | null>; set(key: string, body: string, ttlMs: number, now: number): Promise<void> }>;

/** A part only rxn.gg's own server holds. */
export type ExtraPart = 'news' | 'filings';

/**
 * What only rxn.gg's own server holds: the news it published and the filings its editor read, for one market — and
 * which of the two could not be read this time (its store or its Redis failed): named in `unread`, never an empty list.
 * `parts` — which of the two this deployment reads at all: one without the project's Redis or the editor's bot has no
 * log, so its filings are never asked, and never counted among the sources the answer asked (`asked`).
 */
export type WireExtras = Readonly<{
  parts: readonly ExtraPart[];
  items(coin: string, now: number, locale?: string): Promise<Readonly<{ items: readonly WireItem[]; unread: readonly ExtraPart[] }>>;
}>;

/** An extras without `parts` (one written before it) is read as holding both. */
const BOTH: readonly ExtraPart[] = ['news', 'filings'];

export type WireDeps = ReadDeps & Readonly<{ keep?: WireKeep | null; extras?: WireExtras | null }>;

export type WirePart = 'calendar' | 'listing' | 'funding' | 'move' | 'news' | 'filings';

/**
 * The wire of one market: its items in the feed's order, the line, what could not be read, and which parts were asked
 * of a source that can fail (`asked`) — Hyperliquid's listing and funding, and, of the news and the filings, those this
 * server holds (`WireExtras.parts`): a source the deployment does not have is never asked, so never counted. The
 * calendar and the day's move come from what is already in hand: they never fail alone.
 */
export type Wire = Readonly<{ coin: string; at: number; items: readonly WireItem[]; line: WireItem | null; unread: readonly WirePart[]; asked: readonly WirePart[]; extras: boolean }>;

async function kept<T>(deps: WireDeps, key: string, ttlMs: number, read: () => Promise<T>): Promise<T> {
  const now = deps.now();
  const hit = deps.keep ? await deps.keep.get(key, now, ttlMs).catch(() => null) : null;
  if (hit !== null) return JSON.parse(hit) as T;
  const value = await read();
  if (deps.keep) await deps.keep.set(key, JSON.stringify(value), ttlMs, now).catch(() => undefined);
  return value;
}

/** A market's first daily candle within the span, or null — older than it, or no candles. */
async function firstCandle(deps: WireDeps, name: string): Promise<number | null> {
  return kept(deps, `wire:listed:${name}`, WIRE_KEEP.listingMs, async () => {
    const now = deps.now();
    const start = now - WIRE_KEEP.candleDays * DAY;
    const body = await deps.hl.info({ type: 'candleSnapshot', req: { coin: name, interval: '1d', startTime: start, endTime: now } });
    if (!Array.isArray(body)) throw new Error('candles: not a list');
    return firstCandleOf(body.map((row) => Number((row as { t?: unknown })?.t)), start);
  });
}

/** The settled hours of funding of the last week. */
async function fundingWeek(deps: WireDeps, name: string): Promise<readonly FundingHour[]> {
  const now = deps.now();
  const ttl = Math.max(60_000, Math.floor(now / HOUR) * HOUR + HOUR + WIRE_KEEP.fundingAfterHourMs - now);
  return kept(deps, `wire:funding:${name}`, ttl, async () => {
    const body = await deps.hl.info({ type: 'fundingHistory', coin: name, startTime: now - 168 * HOUR, endTime: now });
    const rows = parseFundingHistory(body, name);
    if (!rows) throw new Error('funding: not a list');
    return rows.map((r) => ({ hour: r.hour, rate: r.rate }));
  });
}

/**
 * The wire of one market, as the terminal and the read both take it. A part that fails is named in `unread`; a spent
 * budget is a failed part too, never a hole passed off as «nothing new». `locale` — the page's language, for an
 * article's title in its fresh translation (the terminal's own route).
 */
export async function wireFor(deps: WireDeps, name: string, locale?: string): Promise<Wire> {
  /* One market's dex only (`one`): a wire costs its own dex's list, kept a minute, never every dex's. */
  const oneDex = { ...deps.markets, read: (coins: readonly string[] = [], protective?: boolean) => (coins.length === 1 ? deps.markets.one(coins[0]!, protective) : deps.markets.read(coins, protective)) };
  const { market, data } = await marketOf({ ...deps, markets: oneDex }, name);
  const now = deps.now();
  const cls = data.classOf(market.coin);
  const unread: WirePart[] = [];
  /* The parts of the extras this deployment reads: none without extras, and the filings only where it holds the editor's log. */
  const held: readonly ExtraPart[] = deps.extras ? (deps.extras.parts ?? BOTH) : [];
  const part = async <T>(which: WirePart, work: () => Promise<T>): Promise<T | null> => {
    try {
      return await work();
    } catch {
      /* Hyperliquid did not answer, or the budget is spent (`WeightSpentError`): said, never taken for «nothing new». */
      unread.push(which);
      return null;
    }
  };
  const [first, week, extra] = await Promise.all([
    part('listing', () => firstCandle(deps, market.coin)),
    part('funding', () => fundingWeek(deps, market.coin)),
    deps.extras && held.length
      ? deps.extras.items(market.coin, now, locale).catch(() => {
          /* The extras failed whole: none of the parts it holds was read. */
          unread.push(...held);
          return null;
        })
      : Promise.resolve(null),
  ]);
  const items: WireItem[] = [...calendarItems(market.coin, cls, now)];
  const listing = listingItem(market.coin, first, now);
  if (listing) items.push(listing);
  const record = week ? fundingRecordOf(week, market.fundingHourly, now) : null;
  if (record) items.push(fundingItem(market.coin, record));
  /* The venue's day as the engine reads it is in percent (`change24h`); the wire's rule takes a fraction. */
  const move = moveItem(market.coin, cls, market.change24h === null ? null : market.change24h / 100, market.volume24h, data.at);
  if (move) items.push(move);
  if (extra) {
    items.push(...extra.items);
    for (const which of extra.unread) if (!unread.includes(which)) unread.push(which);
  }
  const feed = feedOf(items, now);
  const asked: WirePart[] = ['listing', 'funding', ...held];
  return { coin: market.coin, at: now, items: feed, line: lineOf(feed, now), unread, asked, extras: Boolean(deps.extras) };
}

/** The read's arguments, as JSON Schema — the MCP tool's `inputSchema` and the REST's parameters alike. */
export function wireInputs(): Readonly<Record<WireReadName, JsonSchema>> {
  return { get_market_wire: obj({ coin: coin() }, ['coin']) };
}

/** `get_market_wire`: what is new on one market — each fact with its time and source, the line first. */
export async function getMarketWire(deps: WireDeps, args: Readonly<Record<string, unknown>>): Promise<ReadResult> {
  const wire = await wireFor(deps, String(args.coin));
  const now = wire.at;
  return {
    data: {
      coin: wire.coin,
      network: deps.hl.network,
      asOf: new Date(now).toISOString(),
      line: wire.line ? itemView(wire.line, now) : null,
      items: wire.items.map((i) => itemView(i, now)),
      ...(wire.unread.length ? { unread: wire.unread } : {}),
      read: {
        calendar: 'earnings (Nasdaq), US CPI, jobs and the Fed (BLS, Federal Reserve), oil (EIA, OPEC+) and US holidays (NYSE) — none for crypto',
        hyperliquid: 'the listing (first daily candle), funding records against the settled week, the day’s move of a HIP-3 market that is not crypto',
        news: wire.extras ? 'rxn.gg/news articles about this market and the SEC filings RXN’s editor read' : 'not on this server: rxn.gg/news and the SEC filings RXN’s editor read are at rxn.gg',
      },
      note: 'Facts with their time and source: not advice and not a forecast. Nothing here says whether to trade.',
    },
  };
}

export const WIRE_READS: Readonly<Record<WireReadName, (deps: WireDeps, args: Readonly<Record<string, unknown>>) => Promise<ReadResult>>> = {
  get_market_wire: getMarketWire,
};
