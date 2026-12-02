/**
 * The desk's screens: the quotes list, the screener's signals and the alerts' conditions — every market of
 * the venue in one list (perps, spot pairs, HIP-3 markets), picked by tab, floor and search and put in order; the
 * signals a market gives as it trades (a burst of volume over 1, 5 or 15 minutes against its usual, a move of the price
 * over N minutes, funding over a bar, a new listing, a big print); and when an alert's condition is met (a price crossed,
 * a wall in the book come or gone, a signal of the screener).
 *
 * - **A burst of volume** is the dollars of a window against the window's usual share of the day: the day's rolling
 *   volume × window / 24 h. Where the market's own trades were heard for the whole window, the window's dollars are
 *   theirs (`tradesVolume`, exact). Elsewhere they come from two readings of the rolling day (`windowVolume`): what the
 *   day gained between them, plus what left it at its far end — unknown, taken as the day's average for that span.
 *   That is an estimate, and a signal says which of the two it is (`exact`).
 * - **A move** is the change from a price N minutes ago to the price now, in percent.
 * - **Funding** is Hyperliquid's hourly rate held for a year (× 24 × 365), either way.
 * - **A signal** is a condition that holds: while it holds it stays one line; it comes again only once it has stopped
 *   holding for the cooldown (`nextLog`). A big print is its own line, once.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
/** Hours in a year, for a yearly funding rate. */
export const HOURS_A_YEAR = 24 * 365;

// ---------- One list of every market ----------

/** What a market trades as: Hyperliquid's own perps, a HIP-3 dex's perps, or a spot pair. */
export type MarketType = 'perp' | 'hip3' | 'spot';
export const MARKET_TYPES: readonly MarketType[] = ['perp', 'hip3', 'spot'];

/** One market as the quotes list holds it. */
export type Quote = Readonly<{
  /** What its book, trades and candles are asked by: `BTC`, `xyz:TSLA`, `@142`. */
  coin: string;
  kind: 'perp' | 'spot';
  /** The HIP-3 dex's short name; `''` for Hyperliquid's own perps and for spot. */
  dex: string;
  /** What a person calls it: `BTC` — of `UBTC/USDC` too. */
  base: string;
  /** What it is priced in: `USDC` of a spot pair; `USD` of a perp. */
  quote: string;
  /** A name to read beside the ticker: `NVIDIA`, the pair's own tokens `UBTC/USDC`; the ticker again where there is none. */
  name: string;
  /**
   * The size decimals a price is written by, as a perp's: a perp's lot; a spot pair's lot less two (the venue writes a
   * spot price with two more decimals than a perp's at the same lot).
   */
  pxSz: number;
  price: number | null;
  /** The move over the last hour and the day, in percent; null while not known. */
  change1h: number | null;
  change24h: number | null;
  /** Dollars traded over the last day. */
  volume: number;
  /** The hourly funding rate of a perp; null for spot. */
  funding: number | null;
  /** Dollars held open in a perp; null for spot. */
  openInterest: number | null;
  /** How far a perp levers; null for spot. */
  maxLeverage: number | null;
  /** When the market came, ms; null while not known. */
  listedAt: number | null;
}>;

export const typeOf = (q: Pick<Quote, 'kind' | 'dex'>): MarketType => (q.kind === 'spot' ? 'spot' : q.dex ? 'hip3' : 'perp');

/** The tabs of the quotes list. */
export const QUOTE_TABS = ['perps', 'spot', 'hip3', 'favorites'] as const;
export type QuoteTab = (typeof QUOTE_TABS)[number];

export function inTab(q: Quote, tab: QuoteTab, favorites: ReadonlySet<string>): boolean {
  switch (tab) {
    case 'perps':
      return typeOf(q) === 'perp';
    case 'spot':
      return q.kind === 'spot';
    case 'hip3':
      return typeOf(q) === 'hip3';
    case 'favorites':
      return favorites.has(q.coin);
  }
}

// ---------- Filters ----------

/** Which change a list reads: over the last hour or the day. */
export type ChangeWindow = '1h' | '24h';

export type QuoteFilter = Readonly<{
  /** The least a market trades in a day to be listed, dollars. */
  minVolume: number;
  /** The types listed; none named — every type. */
  types: readonly MarketType[];
  /** The change, in percent, at least and at most; null — no bound. */
  changeFrom: number | null;
  changeTo: number | null;
}>;

export const NO_FILTER: QuoteFilter = { minVolume: 0, types: [], changeFrom: null, changeTo: null };

/** The steps the floor of volume offers. */
export const VOLUME_STEPS: readonly number[] = [0, 100_000, 1_000_000, 10_000_000, 100_000_000];

export const changeOf = (q: Quote, window: ChangeWindow): number | null => (window === '1h' ? q.change1h : q.change24h);

/** Whether a market passes the filter. With a bound on the change, a market whose change is not known yet is left out. */
export function passesFilter(q: Quote, f: QuoteFilter, window: ChangeWindow): boolean {
  if (q.volume < f.minVolume) return false;
  if (f.types.length && !f.types.includes(typeOf(q))) return false;
  if (f.changeFrom === null && f.changeTo === null) return true;
  const change = changeOf(q, window);
  if (change === null) return false;
  if (f.changeFrom !== null && change < f.changeFrom) return false;
  if (f.changeTo !== null && change > f.changeTo) return false;
  return true;
}

/** How many of the filter's bounds are set. */
export const filtersOn = (f: QuoteFilter): number => (f.minVolume > 0 ? 1 : 0) + (f.types.length ? 1 : 0) + (f.changeFrom !== null ? 1 : 0) + (f.changeTo !== null ? 1 : 0);

/** A bound typed by a person: a number, `-3`, `2.5`, `+4%`; anything else — no bound. */
export function boundOf(text: string): number | null {
  const plain = text.trim().replace('%', '').replace(',', '.').replace(/^\+/, '');
  if (!plain || !/^-?\d+(\.\d+)?$/.test(plain)) return null;
  const n = Number(plain);
  return Number.isFinite(n) ? n : null;
}

// ---------- Order ----------

export const QUOTE_SORT_KEYS = ['base', 'price', 'change', 'volume', 'funding', 'openInterest', 'maxLeverage'] as const;
export type QuoteSortKey = (typeof QUOTE_SORT_KEYS)[number];
export type QuoteSort = Readonly<{ key: QuoteSortKey; dir: 'asc' | 'desc' }>;

export const DEFAULT_QUOTE_SORT: QuoteSort = { key: 'volume', dir: 'desc' };

/** A header pressed: the same one turns its order round; another starts on its natural order — names A to Z, figures largest first. */
export function nextQuoteSort(sort: QuoteSort, key: QuoteSortKey): QuoteSort {
  if (sort.key === key) return { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'base' ? 'asc' : 'desc' };
}

function figureOf(q: Quote, key: Exclude<QuoteSortKey, 'base'>, window: ChangeWindow): number | null {
  return key === 'change' ? changeOf(q, window) : q[key];
}

/** The rows by a column; a market without that figure goes last either way, the day's volume settles a tie. */
export function sortQuotes(rows: readonly Quote[], sort: QuoteSort, window: ChangeWindow): Quote[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === 'base') return sign * a.base.localeCompare(b.base) || typeRank(a) - typeRank(b) || b.volume - a.volume;
    const x = figureOf(a, sort.key, window);
    const y = figureOf(b, sort.key, window);
    if (x === null || y === null) return x === y ? b.volume - a.volume : x === null ? 1 : -1;
    return sign * (x - y) || b.volume - a.volume;
  });
}

const typeRank = (q: Quote): number => MARKET_TYPES.indexOf(typeOf(q));

// ---------- Search ----------

const plain = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** What a person types for a ticker, as a ticker: `btc`, `BTC-USD`, `btc/usdc`, `BTC-PERP`, `$btc` — `BTC`. */
export function tickerOf(text: string): string {
  const raw = text.trim().replace(/^\$/, '');
  const at = raw.indexOf(':');
  const dex = at > 0 ? `${raw.slice(0, at).toLowerCase()}:` : '';
  const body = (at > 0 ? raw.slice(at + 1) : raw)
    .toUpperCase()
    .replace(/[-_ ]?PERP$/, '')
    .replace(/[-/ ](USDC|USDT|USDH|USD)$/, '');
  return dex + body.replace(/[^A-Z0-9]/g, '');
}

/**
 * The markets a search names, best first: the ticker itself, then the start of the ticker or the name, then anywhere in
 * either; the day's volume orders each group. A dex written before the ticker (`xyz:tsla`) keeps that dex's markets.
 */
export function searchQuotes(rows: readonly Quote[], text: string): Quote[] {
  const raw = text.trim();
  if (!raw) return [...rows].sort((a, b) => b.volume - a.volume);
  const ticker = tickerOf(raw);
  const at = ticker.indexOf(':');
  const dex = at > 0 ? ticker.slice(0, at) : null;
  const q = plain(at > 0 ? ticker.slice(at + 1) : ticker);
  const pool = dex === null ? rows : rows.filter((r) => r.dex === dex);
  const byVolume = [...pool].sort((a, b) => b.volume - a.volume);
  if (!q) return byVolume;
  const groups: Quote[][] = [[], [], []];
  for (const r of byVolume) {
    const base = plain(r.base);
    const name = plain(r.name);
    const coin = plain(r.coin.slice(r.coin.indexOf(':') + 1));
    if (base === q) groups[0]!.push(r);
    else if (base.startsWith(q) || name.startsWith(q) || coin.startsWith(q)) groups[1]!.push(r);
    else if (q.length >= 2 && (base.includes(q) || name.includes(q))) groups[2]!.push(r);
  }
  return groups.flat();
}

// ---------- The whole list ----------

export type QuoteQuery = Readonly<{
  tab: QuoteTab;
  favorites: ReadonlySet<string>;
  filter: QuoteFilter;
  window: ChangeWindow;
  query: string;
  /** The column pressed; with a search and none pressed, how well each matches. */
  sort: QuoteSort | null;
}>;

/** What the list shows: the tab, over the filter, found by the search, in order. */
export function quotesOf(rows: readonly Quote[], q: QuoteQuery): Quote[] {
  const kept = rows.filter((r) => inTab(r, q.tab, q.favorites) && passesFilter(r, q.filter, q.window));
  if (!q.query.trim()) return sortQuotes(kept, q.sort ?? DEFAULT_QUOTE_SORT, q.window);
  const found = searchQuotes(kept, q.query);
  return q.sort ? sortQuotes(found, q.sort, q.window) : found;
}

// ---------- Volume ----------

/** A reading of a market's rolling day: when, and the dollars traded over the 24 hours before then. */
export type DayReading = readonly [t: number, dayUsd: number];

/** How far a reading may stand from where a window wants it and still be read as its edge: a quarter of the window, at least 20 s. */
const edgeSlack = (windowMs: number): number => Math.max(20_000, windowMs / 4);

/**
 * The dollars of the last `windowMs`, estimated from readings of the rolling day: the newest reading (no older than the
 * window's slack), and the one nearest a window before it. What the day gained between the two plus what left it at the
 * far end — taken as the day's average for that span — scaled to the window. Null while two such readings are missing.
 */
export function windowVolume(readings: readonly DayReading[], now: number, windowMs: number): number | null {
  if (!(windowMs > 0) || readings.length < 2) return null;
  const slack = edgeSlack(windowMs);
  let last: DayReading | null = null;
  for (let i = readings.length - 1; i >= 0; i -= 1) {
    if (readings[i]![0] <= now) {
      last = readings[i]!;
      break;
    }
  }
  if (!last || now - last[0] > slack) return null;
  const want = last[0] - windowMs;
  let first: DayReading | null = null;
  for (const r of readings) {
    if (r[0] >= last[0]) break;
    if (Math.abs(r[0] - want) <= slack && (!first || Math.abs(r[0] - want) < Math.abs(first[0] - want))) first = r;
  }
  if (!first) return null;
  const span = last[0] - first[0];
  if (!(span > 0) || !(first[1] >= 0) || !(last[1] >= 0)) return null;
  const left = (first[1] * span) / DAY_MS;
  return Math.max(0, ((last[1] - first[1] + left) * windowMs) / span);
}

/** A trade as a screen reads it. */
export type Print = Readonly<{ coin: string; time: number; price: number; size: number; side: 'buy' | 'sell'; id: number | string }>;

export const printUsd = (p: Print): number => p.price * p.size;

/**
 * The dollars traded over the last `windowMs` by the market's own trades — exact, but only where they were heard since
 * before the window began (`heardFrom`); null otherwise.
 */
export function tradesVolume(prints: readonly Print[], now: number, windowMs: number, heardFrom: number | null): number | null {
  if (heardFrom === null || heardFrom > now - windowMs) return null;
  let usd = 0;
  for (const p of prints) if (p.time > now - windowMs && p.time <= now) usd += printUsd(p);
  return usd;
}

/** A window's dollars against its usual share of the day: 1 — as usual, 3 — three times. Null without a day to weigh by. */
export function burstOf(windowUsd: number | null, dayUsd: number, windowMs: number): number | null {
  if (windowUsd === null || !(dayUsd > 0) || !(windowMs > 0)) return null;
  return windowUsd / ((dayUsd * windowMs) / DAY_MS);
}

// ---------- Price ----------

/** A price's change from `from` to `to`, in percent; null when either is not a price. */
export function movePct(from: number | null, to: number | null): number | null {
  if (from === null || to === null || !(from > 0) || !(to > 0)) return null;
  return ((to - from) / from) * 100;
}

/** An hourly funding rate held for a year, as a fraction. */
export const fundingYear = (hourly: number): number => hourly * HOURS_A_YEAR;

// ---------- Signals ----------

export const SIGNAL_KINDS = ['volume', 'move', 'funding', 'listing', 'trade'] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

/** The windows a burst of volume is read over, in minutes. */
export const BURST_WINDOWS = [1, 5, 15] as const;
export type BurstWindow = (typeof BURST_WINDOWS)[number];

export type Signal = Readonly<{
  /** The same condition holding stays this one key: `volume:BTC:5`. */
  key: string;
  kind: SignalKind;
  coin: string;
  market: 'perp' | 'spot';
  base: string;
  /** When it was first seen. */
  at: number;
  /**
   * volume — the burst (× usual); move — the change in percent; funding — the yearly rate as a fraction; listing — when
   * the market came, ms; trade — the print's dollars.
   */
  value: number;
  /** The window, in minutes, of a burst and a move; null for the rest. */
  minutes: number | null;
  /** A print's side; the way a move or funding points — `buy` up and longs paying, `sell` down and shorts paying. */
  side: 'buy' | 'sell' | null;
  /** Whether the figure was counted from the market's own trades (false — an estimate from its rolling day). */
  exact: boolean;
}>;

export type ScreenRules = Readonly<{
  volume: Readonly<{ on: boolean; windows: readonly BurstWindow[]; burst: number; minDayUsd: number }>;
  move: Readonly<{ on: boolean; minutes: number; pct: number; minDayUsd: number }>;
  funding: Readonly<{ on: boolean; yearPct: number }>;
  listing: Readonly<{ on: boolean; days: number }>;
  trade: Readonly<{ on: boolean; usd: number }>;
}>;

export const DEFAULT_RULES: ScreenRules = {
  volume: { on: true, windows: [1, 5, 15], burst: 3, minDayUsd: 1_000_000 },
  move: { on: true, minutes: 5, pct: 2, minDayUsd: 1_000_000 },
  funding: { on: true, yearPct: 50 },
  listing: { on: true, days: 7 },
  trade: { on: true, usd: 500_000 },
};

/** The minutes a move may be read over: the screen's memory holds an hour. */
export const MOVE_MINUTES: readonly number[] = [1, 3, 5, 15, 30, 60];

/** What a screen knows of one market at a moment. */
export type ScreenMarket = Readonly<{
  coin: string;
  market: 'perp' | 'spot';
  base: string;
  price: number | null;
  dayUsd: number;
  funding: number | null;
  listedAt: number | null;
  /** The dollars of each burst window (by minutes), and whether each was counted from trades. */
  windows: Readonly<Partial<Record<BurstWindow, Readonly<{ usd: number | null; exact: boolean }>>>>;
  /** The price the move window started at; null while not known. */
  startPrice: number | null;
}>;

/** The conditions that hold now, one signal each; big prints apart, each its own. */
export function scan(markets: readonly ScreenMarket[], prints: readonly (Print & Readonly<{ base: string; market: 'perp' | 'spot' }>)[], rules: ScreenRules, now: number): Signal[] {
  const out: Signal[] = [];
  const at = now;
  for (const m of markets) {
    const head = { coin: m.coin, market: m.market, base: m.base, at };
    if (rules.volume.on && m.dayUsd >= rules.volume.minDayUsd) {
      for (const w of rules.volume.windows) {
        const read = m.windows[w];
        const burst = read ? burstOf(read.usd, m.dayUsd, w * MINUTE_MS) : null;
        if (burst !== null && burst >= rules.volume.burst) out.push({ ...head, key: `volume:${m.coin}:${w}`, kind: 'volume', value: burst, minutes: w, side: null, exact: read!.exact });
      }
    }
    if (rules.move.on && m.dayUsd >= rules.move.minDayUsd) {
      const pct = movePct(m.startPrice, m.price);
      if (pct !== null && Math.abs(pct) >= rules.move.pct)
        out.push({ ...head, key: `move:${m.coin}:${rules.move.minutes}`, kind: 'move', value: pct, minutes: rules.move.minutes, side: pct > 0 ? 'buy' : 'sell', exact: true });
    }
    if (rules.funding.on && m.funding !== null && m.market === 'perp') {
      const year = fundingYear(m.funding);
      if (Math.abs(year) * 100 >= rules.funding.yearPct) out.push({ ...head, key: `funding:${m.coin}`, kind: 'funding', value: year, minutes: null, side: year > 0 ? 'buy' : 'sell', exact: true });
    }
    if (rules.listing.on && m.listedAt !== null && m.listedAt <= now && now - m.listedAt <= rules.listing.days * DAY_MS) {
      out.push({ ...head, key: `listing:${m.coin}`, kind: 'listing', value: m.listedAt, minutes: null, side: null, exact: true });
    }
  }
  if (rules.trade.on) {
    for (const p of prints) {
      const usd = printUsd(p);
      if (usd >= rules.trade.usd)
        out.push({ key: `trade:${p.coin}:${p.id}`, kind: 'trade', coin: p.coin, market: p.market, base: p.base, at: p.time, value: usd, minutes: null, side: p.side, exact: true });
    }
  }
  return out;
}

/** The screener's log: the signals seen, newest first, and when each condition was last seen holding. */
export type SignalLog = Readonly<{ signals: readonly Signal[]; seen: Readonly<Record<string, number>> }>;

export const EMPTY_LOG: SignalLog = { signals: [], seen: {} };

/** A condition that stops holding comes back as a new line only after this long. */
export const COOLDOWN_MS = 5 * MINUTE_MS;
/** The most lines a log keeps. */
export const LOG_MOST = 200;

/**
 * A scan into the log: a condition seen holding within the cooldown stays its line — its figure brought up to date; one
 * not seen for longer, or never, is a new line (`added` — what sounds and lights). A big print is added once, however
 * many scans still hold it. Lines older than `keepMs` whose condition no longer holds, and keys not seen for longer than
 * the cooldown, fall away.
 */
export function nextLog(
  log: SignalLog,
  scanned: readonly Signal[],
  now: number,
  opts: Readonly<{ cooldownMs?: number; keepMs?: number; most?: number }> = {},
): Readonly<{ log: SignalLog; added: readonly Signal[] }> {
  const cooldown = opts.cooldownMs ?? COOLDOWN_MS;
  const keepMs = opts.keepMs ?? HOUR_MS;
  const most = opts.most ?? LOG_MOST;
  const seen: Record<string, number> = {};
  for (const [key, t] of Object.entries(log.seen)) if (now - t <= cooldown) seen[key] = t;
  const added: Signal[] = [];
  const updates = new Map<string, Signal>();
  for (const s of scanned) {
    const was = seen[s.key];
    // A print older than the cooldown and not in the log is one the log already let go: never news again.
    if (s.kind === 'trade' && was === undefined && now - s.at > cooldown) continue;
    seen[s.key] = now;
    if (was !== undefined) {
      if (s.kind !== 'trade') updates.set(s.key, s);
      continue;
    }
    added.push(s);
  }
  // A line goes once it is older than `keepMs` — unless its condition still holds.
  const kept = log.signals
    .filter((s) => now - s.at <= keepMs || seen[s.key] === now)
    .map((s) => {
      const fresh = updates.get(s.key);
      return fresh ? { ...s, value: fresh.value, side: fresh.side, exact: fresh.exact } : s;
    });
  // One line per key: the newest kept, an update going to the line already shown.
  const shown = new Set<string>();
  const signals = [...added.sort((a, b) => b.at - a.at), ...kept].filter((s) => {
    if (shown.has(s.key)) return false;
    shown.add(s.key);
    return true;
  });
  return { log: { signals: signals.slice(0, most), seen }, added };
}

// ---------- Alerts ----------

export type AlertWay = 'above' | 'below';

export type PriceAlert = Readonly<{ id: string; kind: 'price'; coin: string; market: 'perp' | 'spot'; base: string; level: number; way: AlertWay; made: number }>;
/** A wall in a book: one that comes, goes, or either; of at least `minUsd` (one of `WALL_TIERS`); on one market, or any (`coin` null). */
export type DensityAlert = Readonly<{
  id: string;
  kind: 'density';
  coin: string | null;
  market: 'perp' | 'spot' | null;
  base: string | null;
  minUsd: number;
  on: 'appear' | 'vanish' | 'both';
  made: number;
}>;
/** A signal of the screener: of one kind or any, on one market or any. */
export type SignalAlert = Readonly<{ id: string; kind: 'signal'; signal: SignalKind | 'any'; coin: string | null; base: string | null; made: number }>;
export type AlertRule = PriceAlert | DensityAlert | SignalAlert;

/** The way a price alert points from the price it was set at: above when the level stands over it. */
export const wayOf = (level: number, price: number): AlertWay => (level >= price ? 'above' : 'below');

/** Whether a price went from `before` to `after` across the alert's level its way: up to it or past, down to it or past. */
export function priceCrossed(rule: Pick<PriceAlert, 'level' | 'way'>, before: number | null, after: number | null): boolean {
  if (before === null || after === null || !(before > 0) || !(after > 0)) return false;
  return rule.way === 'above' ? before < rule.level && after >= rule.level : before > rule.level && after <= rule.level;
}

/**
 * The bars of dollars the desk reads walls by: a book says a level crossed one of them, and an alert of a wall picks one.
 * A level going from $6M to $0.4M has crossed $5M, $2.5M, $1M and $500K: for an alert of $5M or $1M the wall is gone.
 */
export const WALL_TIERS: readonly number[] = [100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000];

/** How many of the bars a level's dollars reach. */
export const tierOf = (usd: number, tiers: readonly number[] = WALL_TIERS): number => tiers.filter((t) => usd >= t).length;

/**
 * A wall come or gone, as a book tells it: a level whose dollars crossed one of the bars — up (`appear`: `usd` now, `was`
 * before, less) or down (`vanish`: `usd` now — 0 for a level gone — `was` before). `size` is the level's size now.
 */
export type DensityChange = Readonly<{ coin: string; market: 'perp' | 'spot'; side: 'bid' | 'ask'; price: number; size: number; usd: number; was: number; state: 'appear' | 'vanish'; at: number }>;

/** Whether a book's change is the wall an alert waits for: its dollars crossed the alert's bar, the alert's way. */
export function densityMatches(rule: DensityAlert, change: DensityChange): boolean {
  if (rule.coin !== null && rule.coin !== change.coin) return false;
  if (rule.on !== 'both' && rule.on !== change.state) return false;
  return change.state === 'appear' ? change.was < rule.minUsd && change.usd >= rule.minUsd : change.was >= rule.minUsd && change.usd < rule.minUsd;
}

export function signalMatches(rule: SignalAlert, signal: Signal): boolean {
  if (rule.coin !== null && rule.coin !== signal.coin) return false;
  return rule.signal === 'any' || rule.signal === signal.kind;
}

/** An alert's condition met: which rule, on which market, when, and what it was. */
export type Fired = Readonly<{
  /** The rule and the moment: one rule fires more than once (a wall, a signal), a price alert once. */
  id: string;
  rule: string;
  kind: AlertRule['kind'];
  coin: string;
  market: 'perp' | 'spot';
  base: string;
  at: number;
  /** price — the level; density — the wall's dollars; signal — the signal's figure. */
  value: number;
  /** price — the way; density — the side and whether it came or went (`bid:appear`); signal — its kind, minutes and side (`volume:1:`). */
  detail: string;
  /** density — the wall's price; null otherwise. */
  price: number | null;
}>;

/**
 * The price alerts the move from `before` to `after` meets, each once: a price alert is done once it fires and leaves
 * the active list (`remaining`). Prices are by coin.
 */
export function firePrices(
  rules: readonly AlertRule[],
  before: Readonly<Record<string, number>>,
  after: Readonly<Record<string, number>>,
  now: number,
): Readonly<{ fired: readonly Fired[]; remaining: readonly AlertRule[] }> {
  const fired: Fired[] = [];
  const remaining: AlertRule[] = [];
  for (const rule of rules) {
    if (rule.kind !== 'price' || !priceCrossed(rule, before[rule.coin] ?? null, after[rule.coin] ?? null)) {
      remaining.push(rule);
      continue;
    }
    fired.push({ id: `${rule.id}:${now}`, rule: rule.id, kind: 'price', coin: rule.coin, market: rule.market, base: rule.base, at: now, value: rule.level, detail: rule.way, price: null });
  }
  return { fired, remaining };
}

/** The density alerts a wall come or gone meets; they stay active. */
export function fireDensity(rules: readonly AlertRule[], change: DensityChange, base: string): readonly Fired[] {
  return rules
    .filter((r): r is DensityAlert => r.kind === 'density' && densityMatches(r, change))
    .map((r) => ({
      id: `${r.id}:${change.coin}:${change.side}:${change.price}:${change.at}`,
      rule: r.id,
      kind: 'density' as const,
      coin: change.coin,
      market: change.market,
      base,
      at: change.at,
      // A wall gone is told by the dollars it held.
      value: change.state === 'vanish' ? change.was : change.usd,
      detail: `${change.side}:${change.state}`,
      price: change.price,
    }));
}

/** The signal alerts a new signal meets; they stay active. */
export function fireSignal(rules: readonly AlertRule[], signal: Signal): readonly Fired[] {
  return rules
    .filter((r): r is SignalAlert => r.kind === 'signal' && signalMatches(r, signal))
    .map((r) => ({
      id: `${r.id}:${signal.key}:${signal.at}`,
      rule: r.id,
      kind: 'signal' as const,
      coin: signal.coin,
      market: signal.market,
      base: signal.base,
      at: signal.at,
      value: signal.value,
      detail: `${signal.kind}:${signal.minutes ?? ''}:${signal.side ?? ''}`,
      price: null,
    }));
}

/** The most fired alerts a log keeps. */
export const FIRED_MOST = 100;

/** Fired alerts into the log, newest first, each once, at most `most`. */
export function logFired(log: readonly Fired[], fresh: readonly Fired[], most = FIRED_MOST): readonly Fired[] {
  const seen = new Set<string>();
  return [...[...fresh].sort((a, b) => b.at - a.at), ...log]
    .filter((f) => {
      if (seen.has(f.id)) return false;
      seen.add(f.id);
      return true;
    })
    .slice(0, most);
}
