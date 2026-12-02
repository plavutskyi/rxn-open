/**
 * rxn.gg/markets as numbers: every market RXN shows — Hyperliquid's own perps and every HIP-3 dex's — with its
 * address, its day and the RXN Weekend Index, all from Hyperliquid's public info API, nothing signed, no key. Every
 * market the venue lists live and prices has a page — a listing of this minute before its first trade among them; one
 * without a price has none (404), never an empty one.
 * Pure: tested by `markets.test.mjs`. Relative imports only.
 */

import { classOf, isListed, preIpoOf, symbolClasses, symbolOf, type MarketClass, type Notes } from '../market/classes.ts';
import { changePct, dexOf, isCoin, type Asset, type Ctx, type Snapshot } from '../market/hyperliquid.ts';
import { lineKeysOf, twinsOf } from '../market/lines.ts';
import { nameOf as knownName, titleOf } from '../market/names.ts';

/** A market as its page shows it. */
export type Market = Readonly<{
  coin: string;
  /** Its address under /markets: `btc`, `xyz-nvda`, `kpepe`. */
  slug: string;
  /** The coin without its dex: `NVDA` of `xyz:NVDA`. */
  symbol: string;
  /** The HIP-3 dex's short name; `''` for Hyperliquid's own perps. */
  dex: string;
  /** Who lists it: `Hyperliquid`, or the dex's full name as the venue gives it (`XYZ`, `Paragon`). */
  venue: string;
  cls: MarketClass | null;
  /**
   * The venue files it as a pre-IPO contract: a price it sets for a company with its own oracle, in a unit of its own —
   * whatever line it stands in (`io:ANTH` among the stocks once Anthropic lists, `classOf`).
   */
  preipo?: true;
  /** For a pre-IPO contract: the company trades on an exchange now, so «before it lists» no longer stands. */
  listed?: true;
  /** The venue's own name for it, where its deployer gave one (`NVIDIA`). */
  displayName: string | null;
  /** The venue's words for it (`hk700`, `index`); none where its deployer gave none. */
  keywords?: readonly string[];
  szDecimals: number;
  maxLeverage: number;
  onlyIsolated: boolean;
  /** The venue's margin mode where it is not «normal» (`Asset.marginRule`): «noCross» or «strictIsolated». */
  marginRule?: Asset['marginRule'];
  /** A hyperp, as the venue's own answer says it (`engine/hyperp.ts`); set only where the build says Hyperliquid's rules. */
  hyperp?: boolean;
  /** The live mid, or the mark until there is one. */
  price: number;
  /** The move since the venue's price a day ago, in percent. */
  change: number;
  ctx: Ctx;
  /** When the venue was read, ms. */
  readAt: number;
}>;

/** An address under /markets: small letters, digits and a few joints. */
export const SLUG = /^[a-z0-9][a-z0-9._-]{0,40}$/;

/** A coin's address: `BTC` — `btc`, `xyz:NVDA` — `xyz-nvda`, `kPEPE` — `kpepe`. */
export const slugOf = (coin: string): string => coin.toLowerCase().replace(':', '-');

/** What an address someone typed most likely means, written the way the page's own is: `BTC`, `xyz:NVDA`, `nvda-usd`. */
export function wantedSlug(raw: string): string | null {
  const plain = raw.trim().replace(/-usd$/i, '');
  const slug = slugOf(plain);
  return SLUG.test(slug) ? slug : null;
}

/** The dex an address names: its first part when that is a dex the venue lists, otherwise Hyperliquid's own (`''`). */
export function dexOfSlug(slug: string, dexes: readonly string[]): string {
  const at = slug.indexOf('-');
  const head = at > 0 ? slug.slice(0, at) : '';
  return head && dexes.includes(head) ? head : '';
}

/**
 * Whether a market has a day to show: the venue prices it. Neither a day to compare with nor a trade is asked for — a
 * market the venue listed a minute ago has neither yet, and it shows from that minute (its move reads 0 until there is a
 * price a day ago); a page that thin stays out of search (`seo.ts` `busyEnough`). Delisted markets never reach here.
 */
export const hasDay = (ctx: Ctx | undefined): ctx is Ctx => !!ctx && ctx.markPx > 0;

/**
 * A dex's markets that have a page, in the venue's order: a market without a real day has none. Two coins that would
 * share one address both go without one — an address never shows a market it might not mean.
 */
export function marketsOf(dex: string, venue: string, snap: Snapshot, notes: Notes, mids: Readonly<Record<string, number>> = {}, readAt = Date.now()): Market[] {
  const bySymbol = symbolClasses(notes);
  const out: Market[] = [];
  const seen = new Map<string, number>();
  for (const a of snap.assets as readonly Asset[]) {
    const ctx = snap.ctx[a.coin];
    if (!isCoin(a.coin) || dexOf(a.coin) !== dex || !hasDay(ctx)) continue;
    const slug = slugOf(a.coin);
    if (!SLUG.test(slug)) continue;
    seen.set(slug, (seen.get(slug) ?? 0) + 1);
    const price = mids[a.coin] ?? ctx.midPx ?? ctx.markPx;
    out.push({
      coin: a.coin,
      slug,
      symbol: symbolOf(a.coin),
      dex,
      venue,
      cls: classOf(a.coin, notes, bySymbol),
      ...(preIpoOf(a.coin, notes, bySymbol) ? { preipo: true as const, ...(isListed(a.coin, notes) ? { listed: true as const } : {}) } : {}),
      displayName: notes[a.coin]?.displayName ?? null,
      keywords: notes[a.coin]?.keywords ?? [],
      szDecimals: a.szDecimals,
      maxLeverage: a.maxLeverage,
      onlyIsolated: a.onlyIsolated,
      ...(a.marginRule ? { marginRule: a.marginRule } : {}),
      price,
      change: changePct(price, ctx.prevDayPx) ?? 0,
      ctx,
      readAt,
    });
  }
  return out.filter((m) => seen.get(m.slug) === 1);
}

/**
 * The same market on several venues: `xyz:NVDA` and `io:NVDA`, Anthropic on three — one line of the list, as in
 * the terminal's screener (`lib/market/markets.ts` `groupRows`, by the one key `titleOf` gives); its venues the busiest
 * first, a pre-IPO contract in a line of stocks last (`ownUnit`). A market alone in its name is a line of one.
 */
export type Line = Readonly<{ key: string; venues: readonly Market[] }>;

/** The key RXN's names alone give a market (`names.ts`); a market of Hyperliquid's own, its coin. */
export const lineKeyOf = (m: Pick<Market, 'coin' | 'cls'>): string => titleOf(m.coin, m.cls).group ?? m.coin;

/**
 * Each market's line key among `markets`, by coin — the terminal's one rule (`lines.ts` `lineKeysOf`): RXN's names and
 * the venues' words for a company, never two units in one line; a market of Hyperliquid's own, its coin.
 */
export function lineKeysOfMarkets(markets: readonly Market[]): ReadonlyMap<string, string> {
  const keys = lineKeysOf(markets.map((m) => ({ coin: m.coin, cls: m.cls, preipo: m.preipo === true, displayName: m.displayName, keywords: m.keywords ?? [], price: m.price, volume: m.ctx.dayNtlVlm })));
  return new Map(markets.map((m) => [m.coin, keys.get(m.coin) ?? m.coin] as const));
}

/**
 * A pre-IPO contract in a line that is no pre-IPO one — EntropyIO's Anthropic among the stocks: its price counts the
 * venue's own unit (1,540 beside a share's 87), so it is one of the line's venues, never the price the line shows.
 */
export const ownUnit = (m: Pick<Market, 'cls' | 'preipo'>): boolean => m.preipo === true && m.cls !== 'preipo';

/** A line's venues in order: the line's own unit first, then the busiest. */
const venueOrder = (a: Market, b: Market): number => Number(ownUnit(a)) - Number(ownUnit(b)) || b.ctx.dayNtlVlm - a.ctx.dayNtlVlm;

/** The markets as lines, in the order each line's first market comes; each line's venues by the day's volume (`venueOrder`). */
export function linesOf(markets: readonly Market[]): Line[] {
  const keys = lineKeysOfMarkets(markets);
  const at = new Map<string, Market[]>();
  for (const m of markets) {
    const key = keys.get(m.coin)!;
    const list = at.get(key);
    if (list) list.push(m);
    else at.set(key, [m]);
  }
  return [...at].map(([key, venues]) => ({ key, venues: [...venues].sort(venueOrder) }));
}

/** The market a line shows and links to: its busiest venue in the line's own unit. */
export const shownOf = (line: Line): Market => line.venues[0]!;

/**
 * The name a line reads by: the name a person knows, from any venue of the line — the next IPO's share under a ticker RXN
 * has no name for yet reads by the name its pre-IPO contract had (`xyz:OPAI` — OpenAI); null where RXN has none (the
 * pair stands).
 */
export const lineNameOf = (line: Line): string | null => humanNameOf(shownOf(line)) ?? line.venues.map(humanNameOf).find((n): n is string => !!n) ?? null;

/**
 * What each line says beside its name where another line reads the same (`lines.ts` `twinsOf`), by line key: one thing
 * in two units — `S&P 500` on XYZ and Felix, `S&P 500 · Markets by Kinetiq` at a tenth of its price — or one name in two
 * classes. A line alone in its name is absent.
 */
export function twinsOfLines(lines: readonly Line[]): ReadonlyMap<string, string> {
  return twinsOf(
    lines.map((line) => {
      const m = shownOf(line);
      return { key: line.key, name: lineNameOf(line) ?? m.symbol, venue: m.venue, ticker: m.symbol, coin: m.coin, volume: m.ctx.dayNtlVlm };
    }),
  );
}

/** The same (`twinsOfLines`) by coin: every venue of a twin line says what its line says. */
export function twinsOfMarkets(markets: readonly Market[]): ReadonlyMap<string, string> {
  const lines = linesOf(markets);
  const twins = twinsOfLines(lines);
  const out = new Map<string, string>();
  for (const line of lines) {
    const mark = twins.get(line.key);
    if (mark) for (const m of line.venues) out.set(m.coin, mark);
  }
  return out;
}

/** The other venues of a market, from every market read: the same line, itself left out, in the line's order. */
export const otherVenuesOf = (m: Market, all: readonly Market[]): Market[] => {
  const keys = lineKeysOfMarkets(all.some((o) => o.coin === m.coin) ? all : [m, ...all]);
  const key = keys.get(m.coin);
  return all.filter((o) => o.coin !== m.coin && keys.get(o.coin) === key).sort(venueOrder);
};

/** The market's name on its page: `BTC-USD`, `NVDA-USD`. */
export const pairOf = (m: Pick<Market, 'symbol'>): string => `${m.symbol}-USD`;

/**
 * The company of a pre-IPO contract by its own name: venues list it under a symbol of their choosing (`ANTH`, `ANT`,
 * `ANTHROPIC`) and give at most the symbol again as its name. The names are the terminal's (`lib/market/names.ts`); a
 * company RXN has no name for stands under its pair. Null for any other market.
 */
export const companyOf = (m: Pick<Market, 'cls' | 'coin' | 'preipo'>): string | null => (m.cls === 'preipo' || m.preipo ? knownName(m.coin) : null);

/**
 * The name a person reads for a market — the terminal's, one dictionary (`lib/market/names.ts`): `NVIDIA` of `xyz:NVDA`,
 * `Crude oil (WTI)` of `xyz:CL`; null where RXN has no sure name (the market stands under its pair, as in the terminal).
 */
export const humanNameOf = (m: Pick<Market, 'coin'>): string | null => knownName(m.coin);

/**
 * What a market's price counts, where it is no dollar price of one thing: an index of market caps, a share, a yield, a
 * pre-IPO contract each venue sizes its own way. Null where the price says it all.
 */
export function unitOf(m: Pick<Market, 'cls' | 'symbol' | 'venue' | 'preipo'>): string | null {
  const symbol = m.symbol.toUpperCase();
  if (symbol === 'TOTAL2') return 'Crypto market cap without BTC, in $ billions';
  if (symbol === 'OTHERS') return 'Altcoin market cap index, in $ billions';
  if (symbol === 'BTCD') return 'Bitcoin’s share of crypto market cap, in %';
  if (m.cls === 'preipo' || m.preipo) return `${m.venue}’s own contract unit`;
  if (m.cls === 'rates') return 'Yield, in %';
  if (m.cls === 'indices') return 'Index points';
  return null;
}

/**
 * A deployer's word that names a listing outside the US: a Hong Kong code (`hk700`), an exchange's numeric code (Seoul
 * `005930`, Tokyo `9984` or `285a`, Hong Kong `0100`, Shanghai `603986`), or the country itself.
 */
const ABROAD = /^(?:hk\d+|\d{3,6}[a-z]?|korea|japan|india|china|taiwan|hong ?kong)$/i;

/**
 * Whether a market follows a stock that trades on a US exchange: a stock, no pre-IPO contract (its venue's oracle keeps
 * its own hours), and none of the venue's words names a listing abroad — so the US market's hours and the count of US
 * stocks leave out Samsung, SoftBank or Reliance.
 */
export const followsUs = (m: Pick<Market, 'cls' | 'keywords' | 'preipo'>): boolean => m.cls === 'stocks' && !m.preipo && !(m.keywords ?? []).some((k) => ABROAD.test(k.trim()));

/** The terminal on this market. */
export const tradeHref = (m: Pick<Market, 'coin'>): string => `/trade?market=${m.coin}`;

// ---------- Daily candles and the RXN Weekend Index ----------

export const DAY_MS = 86_400_000;
/** The index looks back four whole weeks of UTC days, today left out: every weekday and weekend day four times. */
export const WINDOW_DAYS = 28;
/** The line under a market's price: its last 30 days. */
export const LINE_DAYS = 30;

export type Candle = Readonly<{ t: number; o: number; h: number; l: number; c: number; v: number }>;

const num = (value: unknown): number | null => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** The answer to `candleSnapshot`, oldest first; a candle that isn't one is left out. Null when the answer is not a list. */
export function parseCandles(raw: unknown): Candle[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Candle[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const r = entry as Record<string, unknown>;
    const [t, o, h, l, c, v] = [num(r.t), num(r.o), num(r.h), num(r.l), num(r.c), num(r.v)];
    if (t === null || o === null || h === null || l === null || c === null || v === null || !(c > 0) || v < 0) continue;
    out.push({ t, o, h, l, c, v });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The start of a UTC day. */
export const dayStart = (ms: number): number => Math.floor(ms / DAY_MS) * DAY_MS;

/** Saturday or Sunday, UTC. */
export const isWeekend = (dayMs: number): boolean => {
  const d = new Date(dayMs).getUTCDay();
  return d === 0 || d === 6;
};

/** A day's volume in dollars, estimated from its candle: the coins traded at the day's typical price. */
export const candleUsd = (c: Candle): number => c.v * ((c.o + c.h + c.l + c.c) / 4);

/** The window of the index: the 28 whole UTC days before today. */
export function windowOf(now: number): Readonly<{ start: number; end: number }> {
  const end = dayStart(now);
  return { start: end - WINDOW_DAYS * DAY_MS, end };
}

/** Each whole day of the window from the market's first candle on, with its dollars — a day without a candle traded none. */
export function dailyUsd(candles: readonly Candle[], now: number): Map<number, number> {
  const { start, end } = windowOf(now);
  const days = new Map<number, number>();
  const first = candles.find((c) => c.t >= start && c.t < end);
  if (!first) return days;
  for (let day = dayStart(first.t); day < end; day += DAY_MS) days.set(day, 0);
  for (const c of candles) {
    const day = dayStart(c.t);
    if (days.has(day)) days.set(day, days.get(day)! + candleUsd(c));
  }
  return days;
}

export type Weekend = Readonly<{
  /** A weekend day's volume as a share of a weekday's, in percent: 100 — the same, 20 — a fifth. */
  index: number;
  weekendAvg: number;
  weekdayAvg: number;
  weekendDays: number;
  weekdays: number;
}>;

/** At least a whole week in the window: two weekend days and five weekdays. Less says too little to name a number. */
const enough = (weekendDays: number, weekdays: number) => weekendDays >= 2 && weekdays >= 5;

/** The RXN Weekend Index of one market or of a group: its average weekend day against its average weekday. */
export function weekendOf(days: ReadonlyMap<number, number>): Weekend | null {
  let weekend = 0;
  let weekday = 0;
  let weekendDays = 0;
  let weekdays = 0;
  for (const [day, usd] of days) {
    if (isWeekend(day)) {
      weekend += usd;
      weekendDays += 1;
    } else {
      weekday += usd;
      weekdays += 1;
    }
  }
  if (!enough(weekendDays, weekdays) || !(weekday > 0)) return null;
  const weekendAvg = weekend / weekendDays;
  const weekdayAvg = weekday / weekdays;
  return { index: (weekendAvg / weekdayAvg) * 100, weekendAvg, weekdayAvg, weekendDays, weekdays };
}

/** Days of many markets added together. */
export function sumDays(many: readonly ReadonlyMap<number, number>[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const days of many) for (const [day, usd] of days) out.set(day, (out.get(day) ?? 0) + usd);
  return out;
}

/**
 * The markets the venue-wide index reads: the largest by the last day's volume until they hold `share` of it, never
 * more than `most` — each read weighs on the venue's limit, and the smallest markets barely move the sum.
 */
export function sampleOf<M extends Pick<Market, 'coin' | 'ctx'>>(markets: readonly M[], share: number, most: number): Readonly<{ picked: M[]; covered: number }> {
  const sorted = [...markets].sort((a, b) => b.ctx.dayNtlVlm - a.ctx.dayNtlVlm);
  const total = sorted.reduce((s, m) => s + m.ctx.dayNtlVlm, 0);
  const picked: M[] = [];
  let held = 0;
  for (const m of sorted) {
    if (picked.length >= most || (total > 0 && held / total >= share)) break;
    picked.push(m);
    held += m.ctx.dayNtlVlm;
  }
  return { picked, covered: total > 0 ? held / total : 0 };
}

/** HIP-3 on weekends: its own index, and its share of the venue's volume on a weekend day and on a weekday. */
export type Hip3Weekend = Readonly<{
  weekend: Weekend;
  /** HIP-3's share of the volume read, in percent: on an average weekend day, on an average weekday. */
  shareWeekend: number;
  shareWeekday: number;
  /** How many markets were read, and what share of the last day's volume they hold, per side. */
  hip3Markets: number;
  hip3Covered: number;
  cryptoMarkets: number;
  cryptoCovered: number;
  /** The window, UTC days. */
  from: number;
  to: number;
}>;

export function hip3WeekendOf(hip3: readonly ReadonlyMap<number, number>[], own: readonly ReadonlyMap<number, number>[], covered: Readonly<{ hip3: number; own: number }>, now: number): Hip3Weekend | null {
  const h = sumDays(hip3);
  const o = sumDays(own);
  const weekend = weekendOf(h);
  const ownWeekend = weekendOf(o);
  if (!weekend || !ownWeekend) return null;
  const share = (a: number, b: number) => (a + b > 0 ? (a / (a + b)) * 100 : 0);
  const { start, end } = windowOf(now);
  return {
    weekend,
    shareWeekend: share(weekend.weekendAvg, ownWeekend.weekendAvg),
    shareWeekday: share(weekend.weekdayAvg, ownWeekend.weekdayAvg),
    hip3Markets: hip3.length,
    hip3Covered: covered.hip3,
    cryptoMarkets: own.length,
    cryptoCovered: covered.own,
    from: start,
    to: end - DAY_MS,
  };
}

/** The closes of the line under the price: the last 30 days, the price now at the end. */
export function lineOf(candles: readonly Candle[], price: number, now: number): number[] {
  const today = dayStart(now);
  const closes = candles.filter((c) => c.t < today).slice(-(LINE_DAYS - 1)).map((c) => c.c);
  return closes.length ? [...closes, price] : [];
}
