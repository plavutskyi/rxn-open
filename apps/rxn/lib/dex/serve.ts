/**
 * The answers of rxn.gg/dex/<name>: whole HTML from `pages.ts`, the venue read from Hyperliquid by
 * `../markets/read.ts` and `read.ts`. The route files under `app/dex/` only call these. Route handlers, as the markets'
 * pages (`../markets/serve.ts`): the figures change by the minute, so the page can't be built once with its hashes
 * fixed; one style and one script, both named by hash in its own policy (`dexCsp`), body and policy cached together.
 * The middleware leaves these addresses alone.
 *
 * **Cache.** As a market's page: a minute on the CDN, five more served stale; an address that is no venue that trades —
 * a minute, so a venue that comes alive shows soon; a venue that didn't answer — never cached, 503. **Switch.** Without
 * `RXN_DEX=on` (`flag.ts`) every address here is a 404 and the sitemap names none.
 */

import { createHash } from 'node:crypto';
import { DEFAULT_LOCALE, localePath, type Locale } from '../../i18n/config.ts';
import { dexTotals } from '../../engine/dex-board.ts';
import type { PerpDex } from '../../engine/dexes.ts';
import { BAR_SCRIPT } from '../bar/script.ts';
import { flagsOf } from '../docs/facts.ts';
import { FEATURES, stateOf } from '../docs/features.ts';
import { INFO_URL, type Dex, type Snapshot } from '../market/hyperliquid.ts';
import type { Market } from '../markets/data.ts';
import { MARKETS_SCRIPT, sayOf as marketsSayOf, unavailablePage } from '../markets/pages.ts';
import { LIVE_CACHE, LOST_CACHE, MOVED_CACHE, NO_CACHE, marketsCsp } from '../markets/serve.ts';
import { readAllMarkets, readDexes, readDexMarkets, readMeta } from '../markets/read.ts';
import { dexPath, dexViewOf, newestMarkets, wantedDex } from './data.ts';
import { dexOpen } from './flag.ts';
import { closedPage, dexPage, lostPage, sayOf, type Kit } from './pages.ts';
import { readFirstCandle, readPerpDexes } from './read.ts';
import { dexBusyEnough } from './seo.ts';
import { DEX_CSS } from './style.ts';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');

/** The policy of a venue's page: the markets' own, with this page's style by its hash (its badge picture is the site's). */
export function dexCsp(dev = false, api = INFO_URL): string {
  return [
    "default-src 'none'",
    `script-src 'sha256-${sha(MARKETS_SCRIPT)}' 'sha256-${sha(BAR_SCRIPT)}'`,
    `style-src 'sha256-${sha(DEX_CSS)}'`,
    "img-src 'self'",
    "font-src 'self'",
    // As the markets' policy: the venue's API, and the site's own answers (`../markets/serve.ts` `marketsCsp`).
    `connect-src 'self' ${new URL(api).origin}`,
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

/** What a request reads by: the switch, the venue's reads, what the site offers a venue's team, the clock. */
export type Deps = Readonly<{
  open: boolean;
  perpDexes: () => Promise<readonly PerpDex[]>;
  dexes: () => Promise<readonly Dex[]>;
  dexMarkets: (dex: string, dexes: readonly Dex[]) => Promise<Market[]>;
  meta: (dex: string) => Promise<Readonly<{ snap: Snapshot | null; at: number }>>;
  allMarkets: () => Promise<Market[]>;
  firstCandle: (coin: string, now: number) => Promise<number | null>;
  kit: () => Kit;
  /** Whether the page says where the venue takes cross margin (`RXN_VENUE_RULES`); left out — it does not. */
  rules?: () => boolean;
  now: () => Date;
  dev: boolean;
  api: string;
}>;

/** The widgets and the partner program as the site's registry of features says they stand here (`lib/docs/features.ts`). */
export function kitOf(env: Readonly<Record<string, string | undefined>> = process.env): Kit {
  const flags = flagsOf(env);
  const live = (id: string) => {
    const feature = FEATURES.find((f) => f.id === id);
    return feature ? stateOf(feature, flags) === 'live' : false;
  };
  return { widgets: live('widgets'), partners: live('referrals') };
}

export function depsOf(env: Readonly<Record<string, string | undefined>> = process.env): Deps {
  return {
    open: dexOpen(env),
    perpDexes: readPerpDexes,
    dexes: readDexes,
    dexMarkets: readDexMarkets,
    meta: readMeta,
    allMarkets: readAllMarkets,
    firstCandle: readFirstCandle,
    kit: () => kitOf(env),
    rules: () => flagsOf(env).venueRules,
    now: () => new Date(),
    dev: env.NODE_ENV === 'development',
    api: INFO_URL,
  };
}

function html(body: string, status: number, cache: string, csp: string, index = true): Response {
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': csp, 'Cache-Control': cache });
  if (!index) headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(body, { status, headers });
}

/** Whatever a part of the page waits on that isn't the venue's own day: nothing is drawn from it when it doesn't come. */
const quietly = async <T>(read: Promise<T>): Promise<T | null> => {
  try {
    return await read;
  } catch {
    return null;
  }
};

/** rxn.gg/dex/<name>: the venue, or the way to its own address, or 404 for one with no market that trades. */
export async function serveDex(raw: string, deps: Deps, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  const say = sayOf(locale);
  const lost = () => html(lostPage(say), 404, LOST_CACHE, dexCsp(deps.dev, deps.api), false);
  // Switched off, the address is nothing of this site's yet: the site's plain «Page not found», no word of a venue.
  if (!deps.open) return html(closedPage(say), 404, LOST_CACHE, dexCsp(deps.dev, deps.api), false);
  const name = wantedDex(raw);
  if (!name) return lost();
  let perpDexes: readonly PerpDex[];
  let names: readonly Dex[];
  let markets: Market[];
  let snap: Snapshot | null;
  try {
    [perpDexes, names] = await Promise.all([deps.perpDexes(), deps.dexes()]);
    if (!perpDexes.some((d) => d.index > 0 && d.name === name)) return lost();
    [markets, { snap }] = await Promise.all([deps.dexMarkets(name, names), deps.meta(name)]);
  } catch (error) {
    console.error(`dex: Hyperliquid didn't answer: ${(error as Error).message}`);
    const r = html(unavailablePage(marketsSayOf(locale)), 503, NO_CACHE, marketsCsp(deps.dev, deps.api), false);
    r.headers.set('Retry-After', '60');
    return r;
  }
  if (!markets.length) return lost();
  if (raw !== name) return new Response(null, { status: 308, headers: { Location: localePath(locale, dexPath(name)), 'Cache-Control': MOVED_CACHE } });
  const now = deps.now().getTime();
  const newest = newestMarkets(markets);
  const [firsts, every] = await Promise.all([Promise.all(newest.map((m) => quietly(deps.firstCandle(m.coin, now)))), quietly(deps.allMarkets())]);
  const firstCandles = Object.fromEntries(newest.map((m, i) => [m.coin, firsts[i] ?? null]));
  const view = dexViewOf({ name, dexes: perpDexes, names, markets, snap, firstCandles, every, now, rules: deps.rules?.() ?? false });
  if (!view) return lost();
  return html(dexPage({ view, kit: deps.kit(), now, say }), 200, LIVE_CACHE, dexCsp(deps.dev, deps.api));
}

/**
 * The venues' pages for the site's sitemap: each venue whose page is in search — in English, while people trade on it
 * (`seo.ts`) — dated by the day the sitemap is drawn. None while the switch is off, and none when the venue doesn't
 * answer: the next drawing tries again. No read of its own: every market the markets' sitemap reads anyway.
 */
export async function dexEntries(deps: Pick<Deps, 'open' | 'allMarkets' | 'now'>, site: string): Promise<{ url: string; lastModified: string }[]> {
  if (!deps.open) return [];
  const markets = await quietly(deps.allMarkets());
  if (!markets?.length) return [];
  const day = deps.now().toISOString().slice(0, 10);
  const byDex = new Map<string, Market[]>();
  for (const m of markets) if (m.dex) byDex.set(m.dex, [...(byDex.get(m.dex) ?? []), m]);
  return [...byDex]
    .filter(([, list]) => dexBusyEnough({ totals: dexTotals(list.map((m) => ({ coin: m.coin, dayNtlVlm: m.ctx.dayNtlVlm, openInterest: m.ctx.openInterest, markPx: m.ctx.markPx, growth: false }))) }))
    .map(([name]) => ({ url: `${site}${dexPath(name)}`, lastModified: day }));
}
