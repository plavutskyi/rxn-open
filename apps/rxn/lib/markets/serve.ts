/**
 * The answers of rxn.gg/markets: whole HTML from `pages.ts`, read from Hyperliquid by `read.ts`. The route
 * files under `app/markets/` only call these.
 *
 * **Why route handlers, not Next pages** — as rxn.gg/news (`../news/serve.ts`): the pages are kept on the CDN, and a
 * market's numbers change by the minute, so the page can't be one built once with its scripts' hashes fixed at build
 *. These carry no script of Next's — one style and one small script of their own, both named by hash in their
 * own policy (`marketsCsp`), so body and policy are cached together. The middleware leaves these addresses alone.
 *
 * **Cache.** A minute on the CDN, then served stale for one more while the next copy is drawn — a market the venue
 * lists is on the page within two; the price on an open page comes from the venue itself every ten seconds. An address that is no market: a minute, so a new listing shows soon.
 * A venue that didn't answer: never cached, 503.
 */

import { createHash } from 'node:crypto';
import { BAR_SCRIPT } from '../bar/script.ts';
import { INFO_URL } from '../market/hyperliquid.ts';
import { dailyUsd, dexOfSlug, lineKeysOfMarkets, lineOf, otherVenuesOf, twinsOfMarkets, wantedSlug, weekendOf, type Candle, type Hip3Weekend, type Market } from './data.ts';
import { listPage, lostPage, marketPage, MARKETS_SCRIPT, sayOf, unavailablePage } from './pages.ts';
import { delistedOf, readAllMarkets, readCandles, readDexes, readDexMarkets, readHip3Weekend, readTopSparks } from './read.ts';
import { marketInSearch } from './seo.ts';
import { dexPath } from '../dex/data.ts';
import { dexOpen } from '../dex/flag.ts';
import { screenerOn } from '../movers/flag.ts';
import { botsPageOn } from '../bots/switch.ts';
import { spotPageOn } from '../spot/switch.ts';
import { networkOf, spotTradeOf, switchOf } from '../network.ts';
import { sayOf as dexSayOf } from '../dex/pages.ts';
import { MARKETS_CSS } from './style.ts';
import { PAGES } from '../site.ts';
import { DEFAULT_LOCALE, LIVE_LOCALES, localePath, type Locale } from '../../i18n/config.ts';
import { absoluteLanguagesOf } from '../../i18n/meta.ts';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');

/** The policy of every markets page: its one style and one script by hash, the venue's API for the live price, nothing else. */
export function marketsCsp(dev = false, api = INFO_URL): string {
  return [
    "default-src 'none'",
    `script-src 'sha256-${sha(MARKETS_SCRIPT)}' 'sha256-${sha(BAR_SCRIPT)}'`,
    `style-src 'sha256-${sha(MARKETS_CSS)}'`,
    "img-src 'self'",
    "font-src 'self'",
    // The venue's API for the live price; the site itself for which markets the venue delisted (`serveDelisted`).
    `connect-src 'self' ${new URL(api).origin}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

/**
 * A minute on the CDN, one more served stale while the next copy is drawn — so no copy older than two minutes is served
 * while the venue answers, and a new listing shows within that — a day if the venue stumbles; the browser asks again.
 */
export const LIVE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=60, stale-if-error=86400';
/** An address that is no market: a minute. */
export const LOST_CACHE = 'public, max-age=0, s-maxage=60';
/** A venue that didn't answer. */
export const NO_CACHE = 'private, no-store';
/** The way from an address someone typed to the page's own. */
export const MOVED_CACHE = 'public, max-age=3600, s-maxage=86400';

/** What a request reads by: the venue's reads and the clock, swapped in tests. */
export type Deps = Readonly<{
  dexes: () => Promise<readonly { name: string; fullName: string }[]>;
  dexMarkets: (dex: string, dexes: readonly { name: string; fullName: string }[]) => Promise<Market[]>;
  allMarkets: () => Promise<Market[]>;
  candles: (coin: string, now: number) => Promise<readonly Candle[]>;
  hip3Weekend: (markets: readonly Market[], now: number) => Promise<Hip3Weekend | null>;
  /** Optional 14-day sparklines for the top liquid rows of the list (`readTopSparks`). */
  sparks?: (markets: readonly Market[], now: number) => Promise<ReadonlyMap<string, readonly number[]>>;
  now: () => Date;
  dev: boolean;
  api: string;
  /** Whether the deployment answers HIP-3 venues' pages (`RXN_DEX`): a market's page links its venue's. */
  dexPages?: boolean;
  /** The markets of a dex the venue delisted (`read.ts` `delistedOf`); null for a dex it does not list. */
  delisted?: (dex: string) => Promise<Readonly<{ delisted: readonly string[]; at: number }> | null>;
  /** Whether the deployment serves the grid of live charts (`RXN_SCREENER`): the list and market pages link it. */
  screener?: boolean;
  /** Whether the deployment serves the Bots pages (`RXN_BOTS_PAGE`): Hyperliquid perp pages link Grid & DCA. */
  bots?: boolean;
  /** Whether the deployment serves the Spot page (`RXN_SPOT_PAGE` + `RXN_SPOT_TRADE`): the list links it. */
  spot?: boolean;
}>;

export function depsOf(env: Readonly<Record<string, string | undefined>> = process.env): Deps {
  const trading = switchOf(networkOf(env.RXN_NETWORK), env.RXN_PAUSED) !== 'off';
  return {
    dexes: readDexes,
    dexMarkets: readDexMarkets,
    allMarkets: readAllMarkets,
    candles: readCandles,
    hip3Weekend: readHip3Weekend,
    sparks: readTopSparks,
    now: () => new Date(),
    dev: env.NODE_ENV === 'development',
    api: INFO_URL,
    dexPages: dexOpen(env),
    delisted: delistedOf,
    screener: screenerOn(env),
    bots: botsPageOn(env),
    spot: spotPageOn(env, spotTradeOf(env.RXN_SPOT_TRADE, trading)),
  };
}

function html(body: string, status: number, cache: string, deps: Deps, index = true): Response {
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': marketsCsp(deps.dev, deps.api), 'Cache-Control': cache });
  if (!index) headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(body, { status, headers });
}

function unavailable(deps: Deps, error: unknown, locale: Locale): Response {
  console.error(`markets: Hyperliquid didn't answer: ${(error as Error).message}`);
  const r = html(unavailablePage(sayOf(locale)), 503, NO_CACHE, deps, false);
  r.headers.set('Retry-After', '60');
  return r;
}

/** Whatever a part of the page waits on that isn't its price: nothing is drawn from it when it doesn't come. */
const quietly = async <T>(read: Promise<T>): Promise<T | null> => {
  try {
    return await read;
  } catch {
    return null;
  }
};

/** Optional non-critical enrichment bounded in time so SSR never stalls on cold candles. */
const within = <T>(read: Promise<T>, ms: number): Promise<T | null> =>
  new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve(null);
    }, ms);
    (timer as { unref?: () => void }).unref?.();
    quietly(read).then((value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    });
  });

/** rxn.gg/markets, in `locale` at its own address (`/uk/markets`). */
export async function serveList(deps: Deps, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  let markets: Market[];
  try {
    markets = await deps.allMarkets();
  } catch (error) {
    return unavailable(deps, error, locale);
  }
  const now = deps.now();
  const [weekend, sparks] = await Promise.all([
    quietly(deps.hip3Weekend(markets, now.getTime())),
    deps.sparks ? within(deps.sparks(markets, now.getTime()), 1_800) : Promise.resolve(null),
  ]);
  let dexVenues: { name: string; count: number; href: string }[] | undefined;
  if (deps.dexPages) {
    const byDex = new Map<string, { name: string; count: number; vol: number }>();
    for (const m of markets) {
      if (!m.dex) continue;
      const cur = byDex.get(m.dex) ?? { name: m.venue, count: 0, vol: 0 };
      cur.count += 1;
      cur.vol += Number.isFinite(m.ctx.dayNtlVlm) ? m.ctx.dayNtlVlm : 0;
      byDex.set(m.dex, cur);
    }
    dexVenues = [...byDex.entries()]
      .sort((a, b) => b[1].vol - a[1].vol || b[1].count - a[1].count)
      .map(([dex, info]) => ({ name: info.name, count: info.count, href: localePath(locale, dexPath(dex)) }));
  }
  return html(listPage(markets, weekend, sayOf(locale), now.getTime(), deps.screener === true, { spot: deps.spot === true, dexVenues, sparks: sparks ?? undefined }), 200, markets.length ? LIVE_CACHE : NO_CACHE, deps, markets.length > 0);
}

/** Which markets a dex's venue delisted: a minute on the CDN, a minute more served stale while the next is read. */
export const DELISTED_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=60';
/** A dex the venue does not list: ten minutes, so a name typed again is not read again. */
export const NO_DEX_CACHE = 'public, max-age=0, s-maxage=600';

/** Where a market's page asks which markets of its dex the venue delisted (`LIVE_SCRIPT`). */
export const delistedPath = (dex: string): string => `/api/market/delisted?dex=${encodeURIComponent(dex)}`;

/**
 * `/api/market/delisted?dex=<dex>` — the markets of a dex the venue delisted, as JSON: `{ dex, delisted, at }`
 * (`dex` empty for Hyperliquid's own perps). An open market's page asks it once a minute (`LIVE_SCRIPT`): the venue's
 * mids still give a delisted market's last price, so only its list says it no longer trades. Kept a minute on the CDN
 * and read from the list the server keeps anyway (`delistedOf`) — no new weight on the venue for each page open. A dex
 * the venue does not list: 404; a venue that did not answer: 503, never kept.
 */
export async function serveDelisted(raw: string | null, deps: Pick<Deps, 'delisted'>): Promise<Response> {
  const json = (body: unknown, status: number, cache: string) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });
  const dex = (raw ?? '').trim();
  if (!/^[a-z0-9]{0,16}$/.test(dex) || !deps.delisted) return json({ error: 'dex: a HIP-3 dex as Hyperliquid names it, or empty for its own perps' }, 400, NO_DEX_CACHE);
  try {
    const read = await deps.delisted(dex);
    if (!read) return json({ error: `Hyperliquid lists no dex "${dex}"` }, 404, NO_DEX_CACHE);
    return json({ dex, delisted: [...read.delisted].sort(), at: read.at }, 200, DELISTED_CACHE);
  } catch (error) {
    console.error(`markets: delisted of ${dex || 'hyperliquid'} not read: ${(error as Error).message}`);
    return json({ error: 'Hyperliquid did not answer' }, 503, NO_CACHE);
  }
}

/** How many others of its class a market's page links to. */
const RELATED = 8;

/** rxn.gg/markets/<market>: the market, or the way to its own address, or 404 for one without a real day. */
export async function serveMarket(raw: string, deps: Deps, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  const say = sayOf(locale);
  const slug = wantedSlug(raw);
  if (!slug) return html(lostPage(say), 404, LOST_CACHE, deps, false);
  let market: Market | undefined;
  let all: Market[];
  try {
    const dexes = await deps.dexes();
    all = await deps.dexMarkets(dexOfSlug(slug, dexes.map((d) => d.name)), dexes);
    market = all.find((m) => m.slug === slug);
  } catch (error) {
    return unavailable(deps, error, locale);
  }
  if (!market) return html(lostPage(say), 404, LOST_CACHE, deps, false);
  if (raw !== market.slug) return new Response(null, { status: 308, headers: { Location: localePath(locale, `/markets/${market.slug}`), 'Cache-Control': MOVED_CACHE } });
  const now = deps.now();
  // The market, found: the filter below reads it from a closure.
  const found = market;
  // The same market on other venues: every dex's markets, read as the list reads them; none when that read fails.
  const [candles, every] = await Promise.all([quietly(deps.candles(market.coin, now.getTime())), market.dex ? quietly(deps.allMarkets()) : Promise.resolve(null)]);
  const venues = every ? otherVenuesOf(market, every) : [];
  // Lines by the one rule over every market read — this dex's own among them, whatever the read of all the others held.
  const read = every ? [...new Map([...every, ...all].map((m) => [m.coin, m] as const)).values()] : all;
  const keys = lineKeysOfMarkets(read);
  // No two lines under one name: the heading and the chips read as their lines do in the list (`twinsOfMarkets`).
  const twins = twinsOfMarkets(read);
  const key = keys.get(market.coin);
  const related = all
    .filter((m) => m.slug !== found.slug && m.cls === found.cls && keys.get(m.coin) !== key)
    .sort((a, b) => b.ctx.dayNtlVlm - a.ctx.dayNtlVlm)
    .slice(0, RELATED);
  // Its HIP-3 venue's own page, on a deployment that has them.
  const dexLink = deps.dexPages && market.dex ? { href: localePath(locale, dexPath(market.dex)), label: dexSayOf(locale).d('venueLink', { venue: market.venue }) } : null;
  const page = marketPage({ market, line: lineOf(candles ?? [], market.price, now.getTime()), weekend: weekendOf(dailyUsd(candles ?? [], now.getTime())), related, venues, twins, api: deps.api, state: delistedPath(market.dex), stateOf: delistedPath, now: now.getTime(), say, dexLink, screener: deps.screener === true, bots: deps.bots === true });
  return html(page, 200, LIVE_CACHE, deps);
}

/**
 * The markets for the site's sitemap: the list (PAGES.markets) in every language, and each market whose page is in
 * search (`seo.ts`: in English, when people trade it), dated by the day they were read — their numbers are that day's.
 * None when the venue doesn't answer: the next drawing tries again.
 */
export async function marketEntries(deps: Pick<Deps, 'allMarkets' | 'now'>, site: string): Promise<{ url: string; lastModified: string; alternates?: { languages: Record<string, string> } }[]> {
  const markets = await quietly(deps.allMarkets());
  if (!markets?.length) return [];
  const day = deps.now().toISOString().slice(0, 10);
  // The list in every language served, each address naming the others.
  const list = LIVE_LOCALES.map((locale) => ({ url: `${site}${localePath(locale, PAGES.markets.path)}`, lastModified: day, ...(LIVE_LOCALES.length > 1 ? { alternates: { languages: absoluteLanguagesOf(PAGES.markets.path) } } : {}) }));
  const pages = markets.filter((m) => marketInSearch(m, DEFAULT_LOCALE)).map((m) => ({ url: `${site}/markets/${m.slug}`, lastModified: day }));
  return [...list, ...pages];
}
