import type { MarketClass, Notes } from '../market/classes.ts';
import { fundingYear, type Ctx } from '../market/hyperliquid.ts';
import { groupRows, lineCount, pickRows, searchRows, type MarketRow, type Pick as ListPick } from '../market/markets.ts';
import { HOUR_MS, type MarketHistory } from './history.ts';
import { isNew, listedOf, type Listed, type Listings } from './listings.ts';

/**
 * The screener: every market of every dex with its move over the hour and the day, its volume, its open interest and
 * how that changed, its funding by the hour and the year, how far it levers, its class and, for a new market, when it
 * came. Quick views (Volume, Movers, Funding, OI up, New, Stocks 24/7), floors on volume, open interest and leverage, a
 * class or the favourites, a search, a column's order. Pure: tested by `screen.test.mjs`.
 */

export type ScreenRow = MarketRow &
  Readonly<{
    /** The move over the last hour, in percent; null until the price an hour ago is known. */
    change1h: number | null;
    /** The change of open contracts over the screener's window, in percent. */
    oiChange: number | null;
    /** This hour's funding held for a year, as a fraction. */
    fundingYear: number | null;
    listed: Listed | null;
    /** Listed in the last 30 days. */
    fresh: boolean;
  }>;

/** A row's change of open interest stands under the window its column names: an hour exactly, or within a minute of a shorter one. */
const WINDOW_SLACK_MS = 60_000;

/** Whether a change of open interest over `span` belongs under a column that names `window`. */
export const underWindow = (span: number, window: number): boolean => window > 0 && (window >= HOUR_MS ? span >= HOUR_MS : Math.abs(span - window) <= WINDOW_SLACK_MS);

/** The rows with what the screener adds; `oiWindow` — the span the changes of open interest cover, at most an hour. */
export function screenRowsOf(rows: readonly MarketRow[], ctx: Readonly<Record<string, Ctx>>, history: MarketHistory, listings: Listings, now: number): Readonly<{ rows: ScreenRow[]; oiWindow: number }> {
  const oiWindow = history.oiWindow(now);
  const out = rows.map((r): ScreenRow => {
    const oi = history.oiChange(r.coin, now, ctx[r.coin]?.openInterest ?? null);
    const listed = listedOf(listings, r.coin);
    return {
      ...r,
      change1h: history.move(r.coin, now, r.price),
      oiChange: oi && underWindow(oi.span, oiWindow) ? oi.pct : null,
      fundingYear: r.funding === null ? null : fundingYear(r.funding),
      listed,
      fresh: isNew(listed, now),
    };
  });
  return { rows: out, oiWindow };
}

// ---------- Views ----------

export const VIEWS = ['volume', 'movers', 'funding', 'oi', 'new', 'equities'] as const;
export type View = (typeof VIEWS)[number];

// A view's name is the page's words (`i18n/messages/en/desk.ts`: `markets.views`).

/** The least a market trades or holds open to count among the movers, the funding and the growing open interest. */
export const LIQUID_USD = 1_000_000;

/** The classes Stocks 24/7 holds: markets of exchanges that close, open here around the clock. */
const EQUITIES: readonly MarketClass[] = ['stocks', 'indices'];

export const SORT_KEYS = ['symbol', 'price', 'change1h', 'change', 'volume', 'openInterest', 'oiChange', 'funding', 'maxLeverage', 'listed'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
/** An order by a column; `abs` — by size whichever way (the movers, the funding). */
export type Sort = Readonly<{ key: SortKey; dir: 'asc' | 'desc'; abs?: boolean }>;

export const DEFAULT_SORT: Sort = { key: 'volume', dir: 'desc' };

/** Each view's own order, until a column is pressed: Volume — every market, the busiest first. */
export const VIEW_SORT: Readonly<Record<View, Sort>> = {
  volume: DEFAULT_SORT,
  movers: { key: 'change', dir: 'desc', abs: true },
  funding: { key: 'funding', dir: 'desc', abs: true },
  oi: { key: 'oiChange', dir: 'desc' },
  new: { key: 'listed', dir: 'desc' },
  equities: DEFAULT_SORT,
};

/** The figure a narrow list shows beside the price in each view. */
export const VIEW_FIGURE: Readonly<Record<View, SortKey>> = {
  volume: 'change',
  movers: 'change',
  funding: 'funding',
  oi: 'oiChange',
  new: 'listed',
  equities: 'change',
};

export function inView(row: ScreenRow, view: View): boolean {
  switch (view) {
    case 'movers':
      return row.volume >= LIQUID_USD && row.change !== null;
    case 'funding':
      return row.openInterest >= LIQUID_USD && row.funding !== null;
    case 'oi':
      return row.openInterest >= LIQUID_USD && row.oiChange !== null && row.oiChange > 0;
    case 'new':
      return row.fresh;
    case 'equities':
      return row.cls !== null && EQUITIES.includes(row.cls);
    default:
      return true;
  }
}

// ---------- Floors ----------

export type Floors = Readonly<{ volume: number; openInterest: number; leverage: number }>;
export const NO_FLOORS: Floors = { volume: 0, openInterest: 0, leverage: 0 };

/** The steps each floor offers: none, then each a step up. */
export const FLOOR_STEPS: Readonly<Record<keyof Floors, readonly number[]>> = {
  volume: [0, 100_000, 1_000_000, 10_000_000, 100_000_000],
  openInterest: [0, 100_000, 1_000_000, 10_000_000, 100_000_000],
  leverage: [0, 5, 10, 20, 40],
};

export const passes = (row: ScreenRow, floors: Floors): boolean => row.volume >= floors.volume && row.openInterest >= floors.openInterest && row.maxLeverage >= floors.leverage;

/** How many floors are raised. */
export const floorsOn = (floors: Floors): number => (Object.keys(floors) as (keyof Floors)[]).filter((k) => floors[k] > 0).length;

// ---------- Ordering ----------

/** A column's natural order: names A to Z, figures largest first. */
export const naturalSort = (key: SortKey): Sort => ({ key, dir: key === 'symbol' ? 'asc' : 'desc' });

/** A column pressed: the same column turns its order round; another — or none ordering the list yet — starts on its natural order. */
export function nextSort(sort: Sort | null, key: SortKey): Sort {
  if (sort && sort.key === key && !sort.abs) return { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' };
  return naturalSort(key);
}

const figure = (row: ScreenRow, key: Exclude<SortKey, 'symbol'>): number | null => (key === 'listed' ? (row.listed?.t ?? null) : row[key]);

/** The rows by a column; a market without that figure goes last either way, the day's volume settles a tie. */
export function sortScreen(rows: readonly ScreenRow[], sort: Sort): ScreenRow[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === 'symbol') return sign * a.name.localeCompare(b.name) || a.symbol.localeCompare(b.symbol) || a.dex.localeCompare(b.dex);
    let x = figure(a, sort.key);
    let y = figure(b, sort.key);
    if (x === null || y === null) return x === y ? b.volume - a.volume : x === null ? 1 : -1;
    if (sort.abs) [x, y] = [Math.abs(x), Math.abs(y)];
    return sign * (x - y) || b.volume - a.volume;
  });
}

// ---------- The whole ----------

export type ScreenQuery = Readonly<{
  view: View;
  pick: ListPick;
  floors: Floors;
  query: string;
  /** The column pressed, if one was since the view was chosen. */
  sort: Sort | null;
  favourites: ReadonlySet<string>;
  notes: Notes;
}>;

/** The order a list follows: the column pressed, else the view's; with a search and no column, how well each matches. */
export const orderOf = (q: Pick<ScreenQuery, 'view' | 'sort'>): Sort => q.sort ?? VIEW_SORT[q.view];

/** What a list shows: picked by class or favourites, over the floors, in the view, found by the search, in order. */
export function screen(rows: readonly ScreenRow[], q: ScreenQuery): ScreenRow[] {
  const picked = pickRows(rows, q.pick, q.favourites).filter((r) => passes(r, q.floors) && inView(r, q.view));
  if (!q.query.trim()) return sortScreen(picked, orderOf(q));
  const found = searchRows(picked, q.query, q.notes);
  return q.sort ? sortScreen(found, q.sort) : found;
}

/**
 * The rows each class chip counts: what the list would show under All in the same view, over the same floors, found
 * by the same search — so a chip's number is the lines it opens (`classCounts`), never the whole venue's.
 */
export function countedRows(rows: readonly ScreenRow[], q: Omit<ScreenQuery, 'pick' | 'sort'>): ScreenRow[] {
  const kept = rows.filter((r) => passes(r, q.floors) && inView(r, q.view));
  return q.query.trim() ? searchRows(kept, q.query, q.notes) : kept;
}

// ---------- Summary ----------

export type Summary = Readonly<{ markets: number; volume: number; openInterest: number; beyondCrypto: number }>;

export type MarketPulse = Readonly<{
  volume: number;
  up: number;
  down: number;
  pctUp: number;
  topMover: MarketRow | null;
  topFunding: MarketRow | null;
}>;

/**
 * The tiles over the Markets page: how many markets, the day's volume and the open interest of all, and how many are
 * not crypto — a market on several venues counted once, as its line and the chips count it.
 */
export function summaryOf(rows: readonly MarketRow[]): Summary {
  let volume = 0;
  let openInterest = 0;
  let beyondCrypto = 0;
  for (const r of rows) {
    volume += r.volume;
    openInterest += r.openInterest;
  }
  // A market no class names is not crypto either: the tile and the chips add up to every market.
  for (const g of groupRows(rows)) if (g.lead.cls !== 'crypto') beyondCrypto += 1;
  return { markets: lineCount(rows), volume, openInterest, beyondCrypto };
}

/**
 * Compact live market pulse for the Markets sidebar and Markets tab: total 24h volume, unique-market breadth
 * (advancing vs declining), top liquid 24h mover, and highest absolute funding APR among liquid markets.
 */
export function marketPulseOf(rows: readonly MarketRow[]): MarketPulse {
  let volume = 0;
  for (const r of rows) volume += r.volume;
  const leads = groupRows(rows).map((g) => g.lead);
  let up = 0;
  let down = 0;
  for (const r of leads) {
    if (r.change === null) continue;
    if (r.change > 0) up += 1;
    else if (r.change < 0) down += 1;
  }
  const active = up + down;
  const pctUp = active > 0 ? Math.round((up / active) * 100) : 50;
  const withChange = leads.filter((r) => r.change !== null);
  const liquidMove = withChange.filter((r) => r.volume >= LIQUID_USD);
  const movePool = liquidMove.length ? liquidMove : withChange;
  const topMover =
    movePool.length > 0
      ? [...movePool].sort((a, b) => b.change! - a.change! || b.volume - a.volume)[0]!
      : null;

  const withFunding = leads.filter((r) => r.funding !== null);
  const liquidFund = withFunding.filter((r) => r.openInterest >= LIQUID_USD || r.volume >= LIQUID_USD);
  const fundPool = liquidFund.length ? liquidFund : withFunding;
  const topFunding =
    fundPool.length > 0
      ? [...fundPool].sort((a, b) => Math.abs(b.funding!) - Math.abs(a.funding!) || b.volume - a.volume)[0]!
      : null;

  return { volume, up, down, pctUp, topMover, topFunding };
}
