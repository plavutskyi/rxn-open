/**
 * The trader journal on rxn.gg/portfolio: what the page reads for it, and keeps while it is open. Every entry
 * and every figure of the week's mirror is the engine's (`engine/trade-journal.ts`, `engine/plan.ts`); here only the
 * reads and the keeping.
 *
 * - **The account** (`journalAccountOf`): one `userFills` (each fill apart, as the receipts read them), and from it the
 *   person's own trades of the last `JOURNAL_DAYS` — wherever they were made — the Guard's closes, and which closed trade
 *   a replay can be made of (`engine/replay.ts` `replayTargets`, as the Trades tab offers it). The trades show at once;
 *   their funding follows. The trades the reach leaves out (`outside`), and where the fills read begin (`readFrom`), go
 *   with it: the week says what it could not count (`gapOf`).
 * - **The funding** (`fundingToRead`, `readOwnFunding`): `userFunding` only over the hours the person's own trades were
 *   open (`engine/trade-journal.ts` `ownFundingSpans`), each span with its end (`endTime`), less what this tab read
 *   before (`FUNDING_STORE`), at most `FUNDING_READS` a visit. The engine lays each hour on the trade open then; a trade
 *   carries its funding only where every hour of it was read (`funded`), else it is after fees only and the page says
 *   «before funding» — so too every trade of a HIP-3 market, whose hours `userFunding` is not known to give.
 * - **The market then** (`readMarketFor`): for the trades asked, each market's candles of the three frames and its
 *   funding over the spans the engine names (`candleSpans`, `fundingSpans`) — public reads through the page's one reader
 *   (`hlFetch`), kept for the tab by market (`MARKET_STORE`), so a span read once is not read again in it, whoever's
 *   account it was for: what an entry stands on is the past, and does not change.
 * - **The news** (`readHeadlines`): RXN's own archive, once a visit (`/api/journal/news`).
 * - **What is asked** (`useTraderJournal`): the trades of this week first — the mirror counts them — and the newest
 *   `JOURNAL_STEP`, a step more each «More». A trade whose market was not read yet has no row: never a row half read.
 *   An account not read is asked again after `UNREAD_RETRY_MS`, as the page says it will be.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { create } from 'zustand';
import { candlesOf, fundingOf, type Bar, type FundingRow } from '../../engine/backtest.ts';
import { mergeOwnFunding, type OwnFunding } from '../../engine/funding.ts';
import type { JournalTrade } from '../../engine/journal-trades.ts';
import { guardExitsOf, weekBounds, type GuardExit, type Mirror, type PlanEntry } from '../../engine/plan.ts';
import { receiptFillsOf } from '../../engine/receipt.ts';
import { replayTargets, type ReplayTarget } from '../../engine/replay.ts';
import { candleSpans, fundedTrades, fundingSpans, heldTrades, inWeek, joinSpans, journalFillsOf, journalMirror, journalOf, ownFundingKnown, ownFundingSpans, ownTrades, spanRead, tradesOutside, unreadParts, weekGap, type FrameCandles, type JournalMarket, type JournalRow, type OwnTrade, type Span, type WeekGap } from '../../engine/trade-journal.ts';
import { TREND_FRAMES, type TrendFrame } from '../../engine/trend.ts';
import type { DayOffset } from '../../engine/day-limit.ts';
import { hlFetch } from '../market/info.ts';
import { sourceHref } from '../news/source-hosts.ts';
import { fundingWhole } from './funding-whole.ts';
import { readOwnFundingWith, withFunding } from './own-funding.ts';
import { info, type Fetch } from './read.ts';
import { byOfCloid } from './receipts.ts';

/** The journal's reach: the trades opened in the last this many days. */
export const JOURNAL_DAYS = 30;
/** Rows the journal shows at first, and adds with each «More». */
export const JOURNAL_STEP = 10;
/** Hyperliquid's `userFills` answers at most this many: an account with as many may have older trades unread. */
export const FILLS_SERVED = 2_000;
/**
 * `userFunding` reads a visit makes at most (pages included, 500 rows a page — 45 of weight when full): what is left is
 * read on the next visit, its trades «before funding» till then. A typical month reads in one or two.
 */
export const FUNDING_READS = 8;
/** An hour's payment shows in `userFunding` a moment after the hour: what was read is kept as read up to this long before the read. */
export const FUNDING_SETTLE_MS = 5 * 60_000;
/**
 * How long the journal's reads of the account wait their turn under the browser's budget (`hlFetch`) before they count as
 * not read — not a trade's read, so it waits: a reload right after a first look that spent the minute waits for the
 * minute to roll on rather than saying «not read» and asking again a minute later.
 */
export const JOURNAL_WAIT_MS = 55_000;
/** An account not read is asked again after this long: the page says «read again in a minute». */
export const UNREAD_RETRY_MS = 60_000;
const DAY_MS = 86_400_000;

/** The device's offset from UTC at each moment: the week is the device's, as the day limit's day. */
export const deviceOffset: DayOffset = (at) => new Date(at).getTimezoneOffset();

/** The account's funding as read: its payments, and the spans of time read whole. */
export type KeptFunding = Readonly<{ rows: readonly OwnFunding[]; read: readonly Span[] }>;
export const NO_FUNDING: KeptFunding = { rows: [], read: [] };

/** The funding being read (the results are after fees until it is), read, or not all of it read. */
export type FundingState = 'reading' | 'read' | 'partial';

/** What the journal knows of an account: its own trades, the Guard's closes, the trades a replay can be made of. */
export type JournalAccount = Readonly<{
  own: readonly OwnTrade[];
  exits: readonly GuardExit[];
  /** By the trade's id: the replay of a closed trade. */
  replays: ReadonlyMap<string, ReplayTarget>;
  /** Hyperliquid served all it serves: older fills were not read. */
  capped: boolean;
  /** The trades whose result is after fees and the funding of every hour they were open; any other — after fees only. */
  funded: ReadonlySet<string>;
  funding: FundingState;
  /** The spans of `userFunding` its trades stand on (`ownFundingSpans`). */
  wants: readonly Span[];
  /** The trades the journal cannot count as the person's: older than its reach, or open before the oldest fill read. */
  outside: readonly JournalTrade[];
  /** The oldest fill read; null — none. */
  readFrom: number | null;
}>;

/** A trade's replay by its market, side and moments, as `replayTargets` reads the same fills. */
const replayKey = (coin: string, side: string, openedAt: number, closedAt: number | null) => `${coin}|${side}|${openedAt}|${closedAt}`;

/**
 * The account's journal from one `userFills` answer and its funding as read so far (`funding`; none — every result after
 * fees only, `state` saying whether it is being read); null — the fills are not a list. A trade carries its funding only
 * where every hour of it was read (`fundedTrades`). Pure.
 */
export function journalAccountOf(body: unknown, address: string, now: number, given: KeptFunding | readonly OwnFunding[] = NO_FUNDING, state: FundingState = 'read'): JournalAccount | null {
  /* Rows alone (no span read whole): none of them laid on a trade — after fees only. */
  const funding: KeptFunding = Array.isArray(given) ? { rows: given as readonly OwnFunding[], read: [] } : (given as KeptFunding);
  const owner = address.toLowerCase();
  const fills = journalFillsOf(body, owner, byOfCloid);
  const receipts = receiptFillsOf(body, owner, byOfCloid);
  if (!fills || !receipts) return null;
  const since = now - JOURNAL_DAYS * DAY_MS;
  const until = now - FUNDING_SETTLE_MS;
  const { own, funded } = fundedTrades(ownTrades(owner, fills, since, funding.rows), funding.read, until);
  const targets = new Map<string, ReplayTarget>();
  for (const t of replayTargets(body, owner).values()) targets.set(replayKey(t.coin, t.side, t.openedAt, t.closedAt), t);
  const replays = new Map<string, ReplayTarget>();
  for (const { trade } of own) {
    const target = targets.get(replayKey(trade.coin, trade.side, trade.openedAt, trade.closedAt));
    if (target) replays.set(trade.id, target);
  }
  return {
    own,
    exits: guardExitsOf(receipts),
    replays,
    capped: Array.isArray(body) && body.length >= FILLS_SERVED,
    funded,
    funding: state,
    wants: ownFundingSpans(
      own.map((o) => o.trade),
      heldTrades(owner, fills),
      until,
    ),
    outside: tradesOutside(owner, fills, since),
    readFrom: fills.length ? Math.min(...fills.map((f) => f.fill.time)) : null,
  };
}

/** What is left to read of the account's funding: the spans its trades stand on less what was read, the newest first. Pure. */
export function fundingToRead(account: JournalAccount, kept: KeptFunding): readonly Span[] {
  return [...unreadParts(account.wants, kept.read)].sort((a, b) => b.to - a.to);
}

/**
 * The account's `userFunding` over `parts` (`fundingToRead`): each span from its start to its end (`endTime`), page by
 * page while a page comes full (`nextPageFrom`), at most `most` reads in all; a span with no hour mark in it is read
 * without asking (nothing is paid in it). What a span read before it failed, broke
 * off or ran out of reads is kept up to just before its last page's newest moment — the hours wholly read — and the next
 * visit goes on from there; the rest is not among `read`: its trades stay after fees only, and say so — never a part of
 * a trade's funding as if it were all of it. A row read twice where pages meet counts once.
 */
export async function readOwnFunding(address: string, parts: readonly Span[], fetchImpl: Fetch = hlFetch, most: number = FUNDING_READS): Promise<Readonly<{ rows: readonly OwnFunding[]; read: readonly Span[]; whole: boolean }>> {
  return readOwnFundingWith((body) => info(body, fetchImpl, AbortSignal.timeout(JOURNAL_WAIT_MS)), address, parts, most);
}

export { withFunding };

/**
 * The account as the journal shows it once its funding is read: `userFills`, then what is left of its funding
 * (`fundingToRead`, `readOwnFunding`) on top of what was `kept`. The fills unread — null; funding not all read — the
 * account all the same, each trade not read whole after fees only and saying so.
 */
export async function readJournalAccount(address: string, fetchImpl: Fetch = hlFetch, now: number = Date.now(), kept: KeptFunding = NO_FUNDING): Promise<Readonly<{ account: JournalAccount; kept: KeptFunding }> | null> {
  const body = await info({ type: 'userFills', user: address.toLowerCase() }, fetchImpl, AbortSignal.timeout(JOURNAL_WAIT_MS));
  const bare = journalAccountOf(body, address, now, kept, 'reading');
  if (!bare) return null;
  const parts = fundingToRead(bare, kept);
  const got = parts.length ? await readOwnFunding(address, parts, fetchImpl) : { rows: [], read: [], whole: true };
  const next = withFunding(kept, got);
  return { account: journalAccountOf(body, address, now, next, got.whole ? 'read' : 'partial') as JournalAccount, kept: next };
}

/** What the week's mirror at `now` cannot count (`engine/trade-journal.ts` `weekGap`). Pure. */
export function gapOf(account: JournalAccount, now: number, offset: DayOffset = deviceOffset): WeekGap {
  return weekGap({ outside: account.outside, readFrom: account.readFrom, capped: account.capped, now, offset });
}

/* ------------------------------------------------------ the market then -- */

type Kept<T> = { rows: T[]; read: Span[] };

/** What the visit has read of each market, public to every account: candles by market and frame, funding by market. */
export type MarketShelf = Readonly<{ candles: Map<string, Kept<Bar>>; funding: Map<string, Kept<FundingRow>> }>;
export const marketShelf = (): MarketShelf => ({ candles: new Map(), funding: new Map() });

/**
 * Rows into what is kept: one row a moment, the newer read standing. The span counts as read only once it is past
 * (`settled`): an hour's funding not settled yet is asked again next time, never taken for none.
 */
function keep<T extends { t: number }>(kept: Kept<T>, rows: readonly T[], span: Span, settled = true): void {
  const byT = new Map(kept.rows.map((r) => [r.t, r]));
  for (const r of rows) byT.set(r.t, r);
  kept.rows = [...byT.values()].sort((a, b) => a.t - b.t);
  if (settled) kept.read.push(span);
}

/**
 * What the journal read of the markets, kept for the tab (`sessionStorage`, `MARKET_STORE`): the candles an entry stands
 * on all closed before it, and settled funding never changes — so a reload, or the next look in this tab, reads none of
 * it again from Hyperliquid. Past `MARKET_KEPT_CHARS` it is not kept: the next look reads it again.
 */
export const MARKET_STORE = 'rxn.journal.market.v1';
export const MARKET_KEPT_CHARS = 2_000_000;

const finiteAll = (...v: unknown[]) => v.every((x) => typeof x === 'number' && Number.isFinite(x));
const spansOk = (v: unknown): Span[] => (Array.isArray(v) ? v.filter((x): x is Span => !!x && finiteAll((x as Span).from, (x as Span).to)) : []);

/** The shelf as the tab kept it, read back: a damaged or foreign record is dropped, never trusted. */
export function parseShelf(text: string | null): MarketShelf {
  const shelf = marketShelf();
  if (!text || text.length > MARKET_KEPT_CHARS) return shelf;
  try {
    const raw = JSON.parse(text) as { v?: unknown; candles?: unknown; funding?: unknown };
    if (raw?.v !== 1) return shelf;
    for (const [key, kept] of Object.entries((raw.candles ?? {}) as Record<string, { rows?: unknown; read?: unknown }>)) {
      if (!/^[A-Za-z0-9:@/_-]{1,32}\|(?:1h|4h|1d)$/.test(key) || !Array.isArray(kept?.rows)) continue;
      const rows = (kept.rows as Bar[]).filter((b) => finiteAll(b?.t, b?.o, b?.h, b?.l, b?.c) && b.l > 0 && b.h >= b.l);
      shelf.candles.set(key, { rows, read: spansOk(kept.read) });
    }
    for (const [coin, kept] of Object.entries((raw.funding ?? {}) as Record<string, { rows?: unknown; read?: unknown }>)) {
      if (!/^[A-Za-z0-9:@/_-]{1,32}$/.test(coin) || !Array.isArray(kept?.rows)) continue;
      shelf.funding.set(coin, { rows: (kept.rows as FundingRow[]).filter((r) => finiteAll(r?.t, r?.rate)), read: spansOk(kept.read) });
    }
  } catch {
    return marketShelf();
  }
  return shelf;
}

/** The shelf as the tab keeps it; null past `MARKET_KEPT_CHARS`. */
export function shelfText(shelf: MarketShelf): string | null {
  const text = JSON.stringify({ v: 1, candles: Object.fromEntries(shelf.candles), funding: Object.fromEntries(shelf.funding) });
  return text.length > MARKET_KEPT_CHARS ? null : text;
}

const shelfOf = <T>(map: Map<string, Kept<T>>, key: string): Kept<T> => {
  let kept = map.get(key);
  if (!kept) map.set(key, (kept = { rows: [], read: [] }));
  return kept;
};

/**
 * The candles and funding the trades' entries stand on, into `shelf`: each span not read before, one read each, a
 * market at a time. A read that fails is not kept, and its trades' entries say «not read» where it was needed. Resolves
 * whether every read answered.
 */
export async function readMarketFor(trades: readonly OwnTrade[], shelf: MarketShelf, fetchImpl: Fetch = hlFetch, now: number = Date.now()): Promise<boolean> {
  const byCoin = new Map<string, number[]>();
  for (const { trade } of trades) byCoin.set(trade.coin, [...(byCoin.get(trade.coin) ?? []), trade.openedAt]);
  let whole = true;
  for (const [coin, ats] of byCoin) {
    const reads: Promise<void>[] = [];
    for (const frame of TREND_FRAMES) {
      const kept = shelfOf(shelf.candles, `${coin}|${frame}`);
      for (const span of candleSpans(ats, frame)) {
        if (spanRead(span, kept.read)) continue;
        reads.push(
          info({ type: 'candleSnapshot', req: { coin, interval: frame, startTime: span.from, endTime: span.to } }, fetchImpl).then((body) => {
            const rows = candlesOf(body);
            if (!rows) throw new Error('candles');
            keep(kept, rows, span);
          }),
        );
      }
    }
    const funding = shelfOf(shelf.funding, coin);
    for (const span of fundingSpans(ats)) {
      if (spanRead(span, funding.read)) continue;
      reads.push(
        info({ type: 'fundingHistory', coin, startTime: span.from, endTime: span.to }, fetchImpl).then((body) => {
          const rows = fundingOf(body);
          if (!rows) throw new Error('funding');
          keep(funding, rows, span, span.to <= now);
        }),
      );
    }
    const settled = await Promise.allSettled(reads);
    if (settled.some((r) => r.status === 'rejected')) whole = false;
  }
  return whole;
}

/** The market as the engine reads it, from what the visit kept, with the archive's headlines. */
export function marketOf(shelf: MarketShelf, coins: Iterable<string>, headlines: readonly Headline[]): JournalMarket {
  const candles: Record<string, FrameCandles> = {};
  const funding: Record<string, readonly FundingRow[]> = {};
  for (const coin of coins) {
    const frames: Partial<Record<TrendFrame, readonly Bar[]>> = {};
    for (const frame of TREND_FRAMES) frames[frame] = shelf.candles.get(`${coin}|${frame}`)?.rows ?? [];
    candles[coin] = frames;
    funding[coin] = shelf.funding.get(coin)?.rows ?? [];
  }
  return { candles, funding, headlines: headlines.map((h) => ({ id: h.id, at: h.at, market: h.market })) };
}

/* ------------------------------------------------------------ the news -- */

/** A source of a headline: its name, and its address where it may be linked (`sourceHref`); null — the name alone. */
export type HeadlineSource = Readonly<{ name: string; url: string | null }>;

/** A headline of RXN's archive as the journal shows it (`headlines.ts` serves them). */
export type Headline = Readonly<{
  /** The article's address on rxn.gg/news: what an entry keeps. */
  id: string;
  /** When it went live, ms. */
  at: number;
  /** The terminal's market it is about, if any (`xyz:NVDA`). */
  market: string | null;
  title: string;
  /** Its page on rxn.gg/news, in the reader's language where it is translated; null — the title alone, never a link off the site. */
  href: string | null;
  sources: readonly HeadlineSource[];
}>;

/** An article's page on the site: `/news/<slug>`, or the same under a language (`/uk/news/<slug>`) — never `//host`. */
const NEWS_PATH = /^\/(?:[a-z]{2}\/)?news\/[a-z0-9-]{1,96}$/;

/** The page a headline may link: the article's own on rxn.gg/news; anything else — null, and the title stands as text. */
export const headlineHref = (value: unknown): string | null => (typeof value === 'string' && NEWS_PATH.test(value) ? value : null);

/**
 * The archive's answer, checked: a headline that is not whole is dropped. Its title links only to its page on the site
 * (`headlineHref`), a source only to an https address on RXN News's own list of sources (`sourceHref`); anything else
 * is said without a link.
 */
export function parseHeadlines(body: unknown): readonly Headline[] | null {
  const list = body && typeof body === 'object' ? (body as { headlines?: unknown }).headlines : null;
  if (!Array.isArray(list)) return null;
  const out: Headline[] = [];
  for (const raw of list) {
    const h = (raw ?? {}) as Record<string, unknown>;
    if (typeof h.id !== 'string' || !/^[a-z0-9-]{1,96}$/.test(h.id) || typeof h.at !== 'number' || !Number.isFinite(h.at) || typeof h.title !== 'string' || !h.title) continue;
    const sources = (Array.isArray(h.sources) ? h.sources : []).flatMap((s) => {
      const r = (s ?? {}) as Record<string, unknown>;
      return typeof r.name === 'string' && r.name ? [{ name: r.name, url: sourceHref(r.url) }] : [];
    });
    out.push({ id: h.id, at: h.at, market: typeof h.market === 'string' ? h.market : null, title: h.title, href: headlineHref(h.href), sources });
  }
  return out;
}

/** RXN's archive's headlines in the page's language; none read — none (the entries say no headline, never a made-up one). */
export async function readHeadlines(lang: string, fetchImpl: typeof fetch = fetch): Promise<readonly Headline[] | null> {
  try {
    const response = await fetchImpl(`/api/journal/news${lang === 'en' ? '' : `?lang=${encodeURIComponent(lang)}`}`, { credentials: 'same-origin' });
    if (!response.ok) return null;
    return parseHeadlines(await response.json());
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------- the rows -- */

/**
 * The journal's rows of the trades whose market was read (`ready`), newest first: each trade with its entry — the one
 * the ticket kept at the press (`entries`, `journal-entries.ts`), with its plan, where there is one; else rebuilt — and
 * the person's lines on them (`engine/trade-journal.ts` `journalOf`). Pure, given what the visit kept.
 */
export function rowsOf(account: JournalAccount, ready: ReadonlySet<string>, headlines: readonly Headline[], notes: Readonly<Record<string, string>>, kept: MarketShelf, entries: readonly PlanEntry[] = []): readonly JournalRow[] {
  const trades = account.own.filter((o) => ready.has(o.trade.id));
  return journalOf({ trades, market: marketOf(kept, new Set(trades.map((o) => o.trade.coin)), headlines), exits: account.exits, kept: entries, notes });
}

/** The week's mirror at `now` — once every trade it counts was read; null before (never a week half counted). Pure. */
export function mirrorOf(account: JournalAccount, ready: ReadonlySet<string>, headlines: readonly Headline[], kept: MarketShelf, now: number, offset: DayOffset = deviceOffset, entries: readonly PlanEntry[] = []): Mirror | null {
  return mirrorOfRows(account, ready, rowsOf(account, ready, headlines, {}, kept, entries), now, offset);
}

/**
 * The same mirror from the rows a page has already made (`rowsOf`) — so the mirror and what waits on its verdict read
 * one pass of the journal, not two. Pure.
 */
export function mirrorOfRows(account: JournalAccount, ready: ReadonlySet<string>, rows: readonly JournalRow[], now: number, offset: DayOffset = deviceOffset): Mirror | null {
  const week = weekBounds(now, offset);
  const these = account.own.filter((o) => inWeek(o.trade, week));
  if (these.some((o) => !ready.has(o.trade.id))) return null;
  const trades = new Set(these.map((o) => o.trade.id));
  return journalMirror(
    rows.filter((r) => trades.has(r.trade.id)),
    account.exits,
    now,
    offset,
  );
}

/* ---------------------------------------------------- the funding kept -- */

/**
 * What the journal read of each account's funding, kept for the tab (`sessionStorage`, `FUNDING_STORE`) as the market's
 * is: an hour settled never changes — so a reload, or the next look in this tab, asks Hyperliquid only for hours not
 * read yet. Past `FUNDING_KEPT_CHARS` only the account on screen is kept; past it still — none, and the next look reads again.
 */
export const FUNDING_STORE = 'rxn.journal.funding.v1';
export const FUNDING_KEPT_CHARS = 1_000_000;

type PackedFunding = [time: number, coin: string, usdc: number, size: number, rate: number | null];

/** Every account's funding as the tab kept it, read back: a damaged or foreign record is dropped, never trusted. */
export function parseFundingKept(text: string | null): Map<string, KeptFunding> {
  const out = new Map<string, KeptFunding>();
  if (!text || text.length > FUNDING_KEPT_CHARS) return out;
  try {
    const raw = JSON.parse(text) as { v?: unknown; by?: unknown };
    if (raw?.v !== 1 || !raw.by || typeof raw.by !== 'object') return out;
    for (const [address, kept] of Object.entries(raw.by as Record<string, { rows?: unknown; read?: unknown }>)) {
      if (!/^0x[0-9a-f]{40}$/.test(address) || !Array.isArray(kept?.rows)) continue;
      const rows = (kept.rows as unknown[]).flatMap((r): OwnFunding[] => {
        if (!Array.isArray(r)) return [];
        const [time, coin, usdc, size, rate] = r as PackedFunding;
        return finiteAll(time, usdc, size) && typeof coin === 'string' && /^[A-Za-z0-9:@/_-]{1,32}$/.test(coin) && (rate === null || finiteAll(rate)) ? [{ time, coin, usdc, size, rate }] : [];
      });
      out.set(address, { rows: mergeOwnFunding([], rows), read: joinSpans(spansOk(kept.read)) });
    }
  } catch {
    return new Map();
  }
  return out;
}

/** The accounts' funding as the tab keeps it: all of it, else only `keep`'s; null — not even that fits. */
export function fundingKeptText(kept: ReadonlyMap<string, KeptFunding>, keep: string): string | null {
  const text = (by: Iterable<[string, KeptFunding]>) =>
    JSON.stringify({ v: 1, by: Object.fromEntries([...by].map(([a, k]) => [a, { rows: k.rows.map((r): PackedFunding => [r.time, r.coin, r.usdc, r.size, r.rate]), read: k.read }])) });
  const all = text(kept);
  if (all.length <= FUNDING_KEPT_CHARS) return all;
  const mine = kept.get(keep);
  const one = mine ? text([[keep, mine]]) : null;
  return one && one.length <= FUNDING_KEPT_CHARS ? one : null;
}

/**
 * The week's closed trades whose result is after fees only (`funded` lacks them): of a HIP-3 market (`hip3` — Hyperliquid's
 * `userFunding` is not known to give their hours), or whose hours were not read (`unread`). Pure.
 */
export function weekUnfunded(account: JournalAccount, now: number, offset: DayOffset = deviceOffset): Readonly<{ hip3: number; unread: number }> {
  const { since, until } = weekBounds(now, offset);
  let hip3 = 0;
  let unread = 0;
  for (const { trade } of account.own) {
    if (trade.closedAt === null || trade.closedAt < since || trade.closedAt >= until || fundingWhole(trade, account.funded)) continue;
    if (ownFundingKnown(trade.coin)) unread += 1;
    else hip3 += 1;
  }
  return { hip3, unread };
}

/* ------------------------------------------------------------ the store -- */

/** The trades a step asks the market for: this week's (the mirror counts them) and the newest `shown`. Pure. */
export function wantedTrades(own: readonly OwnTrade[], shown: number, now: number, offset: DayOffset = deviceOffset): readonly OwnTrade[] {
  const week = weekBounds(now, offset);
  return own.filter((o, i) => i < shown || inWeek(o.trade, week));
}

type State = {
  address: string | null;
  account: JournalAccount | 'unread' | null;
  headlines: readonly Headline[] | null;
  /** The trades whose market was asked and answered (or failed: their entries say «not read»), by id. */
  ready: ReadonlySet<string>;
  /** Some market read failed. */
  partial: boolean;
  shown: number;
  /** When the account was read: the week is this moment's. */
  at: number;
  load(address: string, lang: string): void;
  more(): void;
};

const session = (): Storage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
};

/** What this tab read of the markets: one shelf for every account the page shows, kept across its reloads. */
export const visitShelf: MarketShelf = (() => {
  try {
    return parseShelf(session()?.getItem(MARKET_STORE) ?? null);
  } catch {
    return marketShelf();
  }
})();
const shelf = visitShelf;

function keepShelf(): void {
  try {
    const text = shelfText(shelf);
    if (text) session()?.setItem(MARKET_STORE, text);
    else session()?.removeItem(MARKET_STORE);
  } catch {
    /* A tab that keeps nothing reads again next time. */
  }
}
let turn = 0;
/** The trades whose market is being read: a «More» meanwhile does not ask for them again. */
const asking = new Set<string>();

async function fill(state: () => State, set: (patch: Partial<State>) => void, mine: number): Promise<void> {
  const s = state();
  if (!s.account || s.account === 'unread') return;
  const asked = wantedTrades(s.account.own, s.shown, s.at).filter((o) => !s.ready.has(o.trade.id) && !asking.has(o.trade.id));
  if (!asked.length) return;
  for (const o of asked) asking.add(o.trade.id);
  const whole = await readMarketFor(asked, shelf).catch(() => false);
  keepShelf();
  for (const o of asked) asking.delete(o.trade.id);
  if (mine !== turn) return;
  set({ ready: new Set([...state().ready, ...asked.map((o) => o.trade.id)]), partial: state().partial || !whole });
}

/** What this tab read of every account's funding: kept across its reloads (`FUNDING_STORE`). */
const fundingKept: Map<string, KeptFunding> = (() => {
  try {
    return parseFundingKept(session()?.getItem(FUNDING_STORE) ?? null);
  } catch {
    return new Map<string, KeptFunding>();
  }
})();

function keepFunding(address: string): void {
  try {
    const text = fundingKeptText(fundingKept, address);
    if (text) session()?.setItem(FUNDING_STORE, text);
    else session()?.removeItem(FUNDING_STORE);
  } catch {
    /* A tab that keeps nothing reads again next time. */
  }
}

/**
 * The journal of the account on screen, for the mirror and the Journal's «Trades» alike: read once a visit. The trades
 * show as soon as the fills are read — the market of each and the funding not yet read follow, side by side; until its
 * funding is read, a trade is after fees only and says so.
 */
export const useTraderJournal = create<State>((set, get) => ({
  address: null,
  account: null,
  headlines: null,
  ready: new Set(),
  partial: false,
  shown: JOURNAL_STEP,
  at: 0,
  load(address, lang) {
    const who = address.toLowerCase();
    if (get().address === who) return;
    const mine = (turn += 1);
    const at = Date.now();
    set({ address: who, account: null, headlines: null, ready: new Set(), partial: false, shown: JOURNAL_STEP, at });
    const news = readHeadlines(lang).then((h) => h ?? []);
    void info({ type: 'userFills', user: who }, hlFetch, AbortSignal.timeout(JOURNAL_WAIT_MS))
      .then(
        (body) => ({ body, bare: journalAccountOf(body, who, at, fundingKept.get(who) ?? NO_FUNDING, 'reading') }),
        () => null,
      )
      .then(async (got) => {
        const headlines = await news;
        if (mine !== turn) return;
        if (!got?.bare) {
          set({ account: 'unread', headlines });
          /* As the page says: read again in a minute — while the same account is still the one on screen. */
          setTimeout(() => {
            if (mine !== turn || get().address !== who) return;
            set({ address: null });
            get().load(who, lang);
          }, UNREAD_RETRY_MS);
          return;
        }
        const { body, bare } = got;
        const parts = fundingToRead(bare, fundingKept.get(who) ?? NO_FUNDING);
        set({ account: parts.length ? bare : { ...bare, funding: 'read' }, headlines });
        void fill(get, set, mine);
        if (!parts.length) return;
        const read = await readOwnFunding(who, parts).catch(() => ({ rows: [], read: [], whole: false }));
        const next = withFunding(fundingKept.get(who) ?? NO_FUNDING, read);
        fundingKept.set(who, next);
        keepFunding(who);
        if (mine !== turn) return;
        set({ account: journalAccountOf(body, who, at, next, read.whole ? 'read' : 'partial') });
      });
  },
  more() {
    const s = get();
    if (!s.account || s.account === 'unread') return;
    set({ shown: s.shown + JOURNAL_STEP });
    void fill(get, set, turn);
  },
}));
