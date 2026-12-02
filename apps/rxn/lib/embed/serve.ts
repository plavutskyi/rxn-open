/**
 * The answers of a partner's widgets: whole HTML from `pages.ts`, the badge from `badge.ts`, read from
 * Hyperliquid by the markets' own reads (`lib/markets/read.ts`) and the arena's board as its page reads it. The route files
 * under `app/embed/` only call these.
 *
 * - **Its own policy** (`lib/csp.ts` `embedCsp`): any site may frame a widget, the widget runs nothing and is sandboxed.
 *   Every other page keeps `frame-ancestors 'none'` and `X-Frame-Options: DENY`. While the build has no widgets
 *   (`RXN_EMBED`) every address here is a 404 under `CLOSED_CSP`, which no site may frame.
 * - **Weight.** No widget asks the venue itself: each read is the markets' — kept in this server's memory and shared by
 *   everyone who asks meanwhile (a market's day 30 s, the lists 10 min, the weekend index 6 h) — and each answer is kept on
 *   the CDN (`s-maxage`), so a widget on a busy page costs the venue nothing more per visitor. A venue that did not answer:
 *   said so (503), with the CDN asked to keep it half a minute (`DOWN_CACHE`; whether Vercel's CDN keeps a 503 is not
 *   checked) and, in this instance of the function, not asked again for as long (`resting`: its memory is the instance's,
 *   each instance rests on its own) — so widgets on partners' pages do not hammer a stumbling venue, once a visitor.
 * - **Each state its own words.** A class the venue lists no market of, an arena before its first season, an arena whose
 *   table could not be read — said as they are, never as the venue's silence.
 *
 * Pure but for what `deps` reads: tested by `embed.test.mjs`.
 */

import { createHash } from 'node:crypto';
import { DEFAULT_LOCALE } from '../../i18n/config.ts';
import { BADGE_CSP, CLOSED_CSP, embedCsp, isWidgetAddress } from '../csp.ts';
import { CALENDAR, eventsFor } from '../calendar/events.ts';
import { formatPrice } from '../market/hyperliquid.ts';
import { isMarketClass, type MarketClass } from '../market/classes.ts';
import { dexOfSlug, linesOf, shownOf, wantedSlug, type Hip3Weekend, type Market } from '../markets/data.ts';
import { badgeSvg } from './badge.ts';
import { askOf, EMBED_PATH, type Ask } from './link.ts';
import { arenaPage, buttonPage, calendarPage, lostPage, marketPage, sayOf, screenerPage, unavailablePage, weekendPage, type ArenaLine, type EmbedEvent, type Frame } from './pages.ts';
import { EMBED_CSS } from './style.ts';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');

/** The hash of the widgets' one style, as their policy names it. */
export const STYLE_HASH = sha(EMBED_CSS);

/** A minute on the CDN, five more served stale while the next copy is drawn, a day if the venue stumbles. */
export const LIVE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300, stale-if-error=86400';
/** What changes by the day — the week's events, the weekend index — or never — the button. */
export const SLOW_CACHE = 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600, stale-if-error=86400';
export const STILL_CACHE = 'public, max-age=3600, s-maxage=86400';
/** An address that is no market, or a widget the build does not serve: a minute. */
export const LOST_CACHE = 'public, max-age=0, s-maxage=60';
/**
 * A venue that did not answer, or the arena's table not read: the CDN is asked to keep it half a minute, the browser none
 * — so, where the CDN keeps it, a widget shown on a thousand pages asks the venue twice a minute a copy while it
 * stumbles, not a thousand times. Whether Vercel's CDN keeps a 503 is not checked; `resting` holds without it.
 */
export const DOWN_CACHE = 'public, max-age=0, s-maxage=30';
/**
 * How long an instance of the function leaves a read that failed before it asks the venue again: as long as the CDN is
 * asked to keep the 503. Each instance keeps its own rest in its own memory — several at once ask once each.
 */
export const REST_MS = 30_000;

/** How many markets a class's screener lists, and how many events the week's calendar. */
export const SCREENER_ROWS = 6;
export const CALENDAR_ROWS = 6;
export const CALENDAR_DAYS = 7;
/** How many of the arena's leaders the row shows. */
export const ARENA_ROWS = 3;

/** What the widgets read by: the build's switches, the venue's reads, the arena's board and the clock — swapped in tests. */
export type EmbedDeps = Readonly<{
  /** `RXN_EMBED`, and the arena's own switch (`RXN_ARENA`): without it the arena's widget is a 404. */
  on: boolean;
  arenaOn: boolean;
  dexes: () => Promise<readonly { name: string; fullName: string }[]>;
  dexMarkets: (dex: string, dexes: readonly { name: string; fullName: string }[]) => Promise<Market[]>;
  allMarkets: () => Promise<Market[]>;
  hip3Weekend: (markets: readonly Market[], now: number) => Promise<Hip3Weekend | null>;
  /**
   * The leaders as the arena's page reads them: null with no board at all, `lines` null when its table could not be read
   * just now — both RXN's own read, said so; a throw when the store under it did not answer. The arena always has a
   * stretch to count (`lib/agents/view.ts` `arenaSeasonOf`), so there is no «before the first season» any more.
   */
  arena: () => Promise<Readonly<{ season: number; at: number | null; lines: readonly ArenaLine[] | null }> | null>;
  now: () => Date;
  dev: boolean;
}>;

const originOf = (request: Request) => new URL(request.url).origin;

/** The page's address and words. */
function frameOf(request: Request): Readonly<{ frame: Frame; ask: Ask; query: URLSearchParams }> {
  const url = new URL(request.url);
  const ask = askOf(url.searchParams);
  return { frame: { origin: url.origin, code: ask.code, theme: ask.theme, say: sayOf(ask.locale) }, ask, query: url.searchParams };
}

/**
 * Whether this request came by a widget's own address, letter for letter. On Vercel a dynamic route (a market's card, a
 * class's screener, a market's badge) answers whatever the letters, and its policy replaces the middleware's: so
 * `/EMBED/market/btc` would be the widget, framed by any site. A route therefore answers as a widget only at its own
 * address, and `closed()` at any other spelling (on a Vercel Preview).
 */
function ownAddress(request: Request): boolean {
  return isWidgetAddress(new URL(request.url).pathname);
}

/** A widget: its own policy, kept by the CDN as long as its numbers are good, out of search — at its own address only. */
function widget(body: string, status: number, cache: string, request: Request, deps: Pick<EmbedDeps, 'dev'>): Response {
  if (!ownAddress(request)) return closed();
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': embedCsp({ style: STYLE_HASH, origin: originOf(request), dev: deps.dev }),
      'Cache-Control': cache,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  });
}

/**
 * A read that rests after it fails (`REST_MS`): meanwhile whoever asks this instance of the function gets the same failure
 * at once and the venue is not asked — whatever the CDN keeps of a 503. The rest lives in the instance's memory: another
 * instance, or a fresh one, asks the venue once itself. A good answer ends the rest. `key` tells one read's asks apart (a
 * dex's markets from another's); `lib/markets/read.ts` still shares each read and stands in a good answer of the last minutes.
 */
export function resting<A extends unknown[], T>(read: (...args: A) => Promise<T>, key: (...args: A) => string = () => '', now: () => number = Date.now, ms = REST_MS): (...args: A) => Promise<T> {
  const failed = new Map<string, Readonly<{ at: number; error: unknown }>>();
  return async (...args: A) => {
    const k = key(...args);
    const last = failed.get(k);
    if (last && now() - last.at < ms) throw last.error;
    try {
      const value = await read(...args);
      failed.delete(k);
      return value;
    } catch (error) {
      failed.set(k, { at: now(), error });
      throw error;
    }
  };
}

/** Any address here while the build has no widgets, or a widget it does not have: a 404 no site may frame. */
export function closed(): Response {
  return new Response('Not found.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Security-Policy': CLOSED_CSP, 'X-Frame-Options': 'DENY', 'Cache-Control': LOST_CACHE, 'X-Robots-Tag': 'noindex, nofollow' } });
}

/** A widget with nothing to show for now: a 503, kept half a minute on the CDN, the next try a minute away. */
function down(body: string, request: Request, deps: EmbedDeps): Response {
  const r = widget(body, 503, DOWN_CACHE, request, deps);
  r.headers.set('Retry-After', '60');
  return r;
}

function unavailable(request: Request, deps: EmbedDeps, error: unknown): Response {
  console.error(`embed: Hyperliquid didn't answer: ${(error as Error).message}`);
  return down(unavailablePage(frameOf(request).frame), request, deps);
}

/** Whatever a widget waits on that is not its point: nothing is drawn from it when it does not come. */
const quietly = async <T>(read: Promise<T>): Promise<T | null> => {
  try {
    return await read;
  } catch {
    return null;
  }
};

/** The venue's coin shape (`lib/market/hyperliquid.ts` `isCoin`). */
const COIN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,23}$/;

/** rxn.gg/embed/button: «Trade on RXN», or a market's ticket (`?market=BTC&side=long`) — no read at all. */
export function serveButton(request: Request, deps: EmbedDeps): Response {
  if (!deps.on) return closed();
  const { frame, ask, query } = frameOf(request);
  const market = query.get('market')?.trim() ?? '';
  return widget(buttonPage(frame, COIN.test(market) ? market : null, ask.side), 200, STILL_CACHE, request, deps);
}

/** A market as an address names it — `btc`, `xyz-nvda` — read as its page reads it; null for none, or the way to its own address. */
async function marketOf(raw: string, deps: EmbedDeps): Promise<Readonly<{ market: Market | null; moved: string | null }>> {
  const slug = wantedSlug(raw);
  if (!slug) return { market: null, moved: null };
  const dexes = await deps.dexes();
  const all = await deps.dexMarkets(dexOfSlug(slug, dexes.map((d) => d.name)), dexes);
  const market = all.find((m) => m.slug === slug) ?? null;
  return { market, moved: market && raw !== market.slug ? market.slug : null };
}

/** rxn.gg/embed/market/<market>: its card; another way of writing it leads to its own address, its words kept. */
export async function serveMarketWidget(request: Request, raw: string, deps: EmbedDeps): Promise<Response> {
  if (!deps.on) return closed();
  const { frame } = frameOf(request);
  let found: Awaited<ReturnType<typeof marketOf>>;
  try {
    found = await marketOf(raw, deps);
  } catch (error) {
    return unavailable(request, deps, error);
  }
  if (!found.market) return widget(lostPage(frame), 404, LOST_CACHE, request, deps);
  if (found.moved) return new Response(null, { status: 308, headers: { Location: `${EMBED_PATH}/market/${found.moved}${new URL(request.url).search}`, 'Cache-Control': STILL_CACHE } });
  return widget(marketPage(frame, found.market), 200, LIVE_CACHE, request, deps);
}

/** A class's busiest markets: one row a market however many venues list it — the busiest venue's. */
export function busiestOf(markets: readonly Market[], cls: MarketClass, most = SCREENER_ROWS): Market[] {
  return linesOf(markets.filter((m) => m.cls === cls))
    .map(shownOf)
    .sort((a, b) => b.ctx.dayNtlVlm - a.ctx.dayNtlVlm)
    .slice(0, most);
}

/** rxn.gg/embed/screener/<class>: its busiest markets now — or, where the venue lists none of the class, that said. */
export async function serveScreener(request: Request, raw: string, deps: EmbedDeps): Promise<Response> {
  if (!deps.on) return closed();
  const { frame } = frameOf(request);
  if (!isMarketClass(raw)) return widget(lostPage(frame), 404, LOST_CACHE, request, deps);
  let markets: Market[];
  try {
    markets = await deps.allMarkets();
  } catch (error) {
    return unavailable(request, deps, error);
  }
  const rows = busiestOf(markets, raw);
  const read = rows.length ? rows : markets;
  return widget(screenerPage(frame, raw, rows, read.length ? Math.min(...read.map((m) => m.readAt)) : null), 200, LIVE_CACHE, request, deps);
}

/**
 * The week's events for HIP-3 (`lib/calendar/events.ts`, as the terminal's calendar): each stock RXN lists, its next
 * report (the busiest venue's market when several list it), and the US releases that move every class but crypto — the
 * soonest first, a few. Nothing guessed: a report only while Nasdaq's read is fresh, as the terminal says it.
 */
export function weekEvents(markets: readonly Market[], now: number, days = CALENDAR_DAYS, most = CALENDAR_ROWS): EmbedEvent[] {
  const out: EmbedEvent[] = [];
  const bySymbol = new Map<string, Market>();
  for (const m of markets) if (m.cls === 'stocks' && (bySymbol.get(m.symbol)?.ctx.dayNtlVlm ?? -1) < m.ctx.dayNtlVlm) bySymbol.set(m.symbol, m);
  for (const m of bySymbol.values()) {
    for (const e of eventsFor({ coin: m.coin, cls: 'stocks', now, days })) {
      if (e.kind === 'earnings') out.push({ at: e.at, kind: 'earnings', when: e.when, leverage: CALENDAR.leverage.earnings, coin: m.coin, symbol: m.symbol });
    }
  }
  // The US releases, as every class but crypto has them: a class with no stock, no oil and no exchange of its own.
  for (const e of eventsFor({ coin: 'MACRO', cls: 'fx', now, days })) {
    if (e.kind === 'cpi' || e.kind === 'jobs' || e.kind === 'fomc') out.push({ at: e.at, kind: e.kind, when: null, leverage: CALENDAR.leverage.macro, coin: null, symbol: null });
  }
  return out.sort((a, b) => a.at - b.at || (a.symbol ?? '').localeCompare(b.symbol ?? '')).slice(0, most);
}

/** rxn.gg/embed/calendar: HIP-3's events of the next seven days. Without the venue's list, the US releases alone. */
export async function serveCalendar(request: Request, deps: EmbedDeps): Promise<Response> {
  if (!deps.on) return closed();
  const { frame } = frameOf(request);
  const now = deps.now().getTime();
  const markets = (await quietly(deps.allMarkets())) ?? [];
  return widget(calendarPage(frame, weekEvents(markets, now), now), 200, markets.length ? SLOW_CACHE : DOWN_CACHE, request, deps);
}

/** rxn.gg/embed/weekend: the RXN Weekend Index of HIP-3, and its busiest market's ticket. */
export async function serveWeekend(request: Request, deps: EmbedDeps): Promise<Response> {
  if (!deps.on) return closed();
  const { frame } = frameOf(request);
  let markets: Market[];
  try {
    markets = await deps.allMarkets();
  } catch (error) {
    return unavailable(request, deps, error);
  }
  const now = deps.now().getTime();
  const weekend = await quietly(deps.hip3Weekend(markets, now));
  const top = linesOf(markets.filter((m) => m.dex)).map(shownOf).sort((a, b) => b.ctx.dayNtlVlm - a.ctx.dayNtlVlm)[0] ?? null;
  return widget(weekendPage(frame, weekend, top, now), 200, weekend ? SLOW_CACHE : LIVE_CACHE, request, deps);
}

/**
 * rxn.gg/embed/arena: the leaders, as the arena's page reads them — only where the build has the arena. A table that
 * could not be read (no board, the board, or the store under it) — a 503 of its own words.
 */
export async function serveArena(request: Request, deps: EmbedDeps): Promise<Response> {
  if (!deps.on || !deps.arenaOn) return closed();
  const { frame } = frameOf(request);
  let board: Awaited<ReturnType<EmbedDeps['arena']>> | undefined;
  try {
    board = await deps.arena();
  } catch (error) {
    console.error(`embed: the arena's table was not read: ${(error as Error).message}`);
  }
  if (!board?.lines) return down(arenaPage(frame, board?.season ?? null, null, null), request, deps);
  return widget(arenaPage(frame, board.season, board.lines.slice(0, ARENA_ROWS), board.at), 200, LIVE_CACHE, request, deps);
}

const svg = (body: string, cache: string) =>
  new Response(body, { status: 200, headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Content-Security-Policy': BADGE_CSP, 'Cache-Control': cache, 'X-Robots-Tag': 'noindex, nofollow', 'Cross-Origin-Resource-Policy': 'cross-origin' } });

/**
 * rxn.gg/embed/badge.svg — «Trade on RXN» — and rxn.gg/embed/badge/<market>.svg — the market's ticker, price and day
 * beside it. A market the venue does not list, or a venue that did not answer, gets the plain badge: a picture never breaks.
 */
export async function serveBadge(request: Request, file: string | null, deps: EmbedDeps): Promise<Response> {
  if (!deps.on || !ownAddress(request)) return closed();
  const { ask } = frameOf(request);
  const say = sayOf(ask.locale ?? DEFAULT_LOCALE);
  const action = say.t('widget.trade');
  if (file === null) return svg(badgeSvg(action, null, action), STILL_CACHE);
  const raw = /^(.+)\.svg$/.exec(file)?.[1] ?? '';
  const found = await quietly(marketOf(raw, deps));
  const m = found?.market;
  if (!m) return svg(badgeSvg(action, null, action), LOST_CACHE);
  const change = `${m.change < 0 ? '−' : '+'}${say.f.percent(Math.abs(m.change) / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const words = `${m.symbol} ${formatPrice(m.price, m.szDecimals)} ${change}`;
  return svg(badgeSvg(action, { words, tone: m.change < 0 ? 'down' : 'up' }, `${say.t('widget.tradeMarket', { market: m.symbol })}: ${words}`), 'public, max-age=60, s-maxage=300, stale-while-revalidate=600, stale-if-error=86400');
}
