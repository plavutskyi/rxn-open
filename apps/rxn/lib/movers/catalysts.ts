/**
 * Real market news & macro/earnings catalysts for the Screener's Day Brief & Auto-Scan (`GET /api/movers/news`):
 * - Reads live market articles from RXN News while STRICTLY excluding tutorial guides (`rubric: 'guides'`,
 *   `category: 'learn'`, `category: 'rxn-updates'`) so how-to docs never appear as breaking market news.
 * - Appends verified upcoming/recent US macro releases (CPI, Jobs, FOMC), EIA oil reports, and fresh Nasdaq
 *   stock earnings from RXN's own calendar (`lib/calendar/`), giving traders real catalysts in one read.
 *
 * Pure builder (`screenerCatalystsOf`) + thin HTTP handler (`serveScreenerCatalysts`). Relative imports only.
 */

import type { BriefHeadline } from '../../engine/workspace-day.ts';
import { DEFAULT_LOCALE, isLiveLocale, localePath, type Locale } from '../../i18n/config.ts';
import { EARNINGS, type EarningsRead } from '../calendar/earnings.ts';
import { earningsFresh } from '../calendar/events.ts';
import { ENERGY, MACRO, SOURCES, US_CLOSE, US_OPEN, type EnergyDate, type MacroDate } from '../calendar/schedule.ts';
import { nyMoment } from '../calendar/sessions.ts';
import { isLive, type Article } from '../news/article.ts';
import { standing } from '../news/lessons.ts';
import { LIVE_CACHE, NO_CACHE, type Deps } from '../news/serve.ts';
import { isFresh, type Translation } from '../news/translation.ts';

const DAY_MS = 86_400_000;
const NEWS_DAYS = 21;
const CATALYST_PAST_MS = 12 * 3_600_000;
const CATALYST_AHEAD_MS = 10 * DAY_MS;

const EXCLUDED_CATEGORIES = new Set(['learn', 'rxn-updates']);

const isMarketArticle = (a: Article): boolean =>
  a.rubric !== 'guides' && !EXCLUDED_CATEGORIES.has(a.category) && !a.fixture;

function fmtShortDate(ms: number, locale: Locale): string {
  try {
    return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(5, 10);
  }
}

/** Builds clean market headlines (excluding tutorials) + verified macro/earnings catalysts. */
export function screenerCatalystsOf(input: {
  articles: readonly Article[];
  now: Date;
  locale?: Locale;
  translations?: ReadonlyMap<string, Translation>;
  macro?: readonly MacroDate[];
  energy?: readonly EnergyDate[];
  earnings?: EarningsRead;
}): readonly BriefHeadline[] {
  const {
    articles,
    now,
    locale = DEFAULT_LOCALE,
    translations = new Map(),
    macro = MACRO,
    energy = ENERGY,
    earnings = EARNINGS,
  } = input;
  const nowMs = now.getTime();
  const since = nowMs - NEWS_DAYS * DAY_MS;

  const news: BriefHeadline[] = articles
    .filter((a) => isMarketArticle(a) && isLive(a, now) && Date.parse(a.published!) >= since)
    .map((a) => {
      const tr = translations.get(a.slug);
      const own = locale !== DEFAULT_LOCALE && tr && isFresh(tr, a) ? tr : null;
      return {
        id: a.slug,
        at: Date.parse(a.published!),
        market: a.market,
        title: own?.title ?? a.title,
        href: own ? localePath(locale, `/news/${a.slug}`) : `/news/${a.slug}`,
        kind: 'news' as const,
      };
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 24);

  const catalysts: BriefHeadline[] = [];

  for (const m of macro) {
    const at = nyMoment(m.date, m.time);
    if (at < nowMs - CATALYST_PAST_MS || at > nowMs + CATALYST_AHEAD_MS) continue;
    catalysts.push({
      id: `macro:${m.kind}:${m.date}`,
      at,
      market: null,
      title: `${m.title} · ${fmtShortDate(at, locale)}`,
      href: SOURCES[m.source].url,
      kind: 'macro',
      timing: 'exact',
    });
  }

  for (const e of energy) {
    const at = nyMoment(e.date, e.time);
    if (at < nowMs - CATALYST_PAST_MS || at > nowMs + 7 * DAY_MS) continue;
    catalysts.push({
      id: `energy:${e.kind}:${e.date}`,
      at,
      market: 'CL',
      title: `${e.title} · ${fmtShortDate(at, locale)}`,
      href: SOURCES[e.source].url,
      kind: 'macro',
      timing: 'exact',
    });
  }

  if (earningsFresh(nowMs, earnings)) {
    const earnList: BriefHeadline[] = [];
    for (const [symbol, info] of Object.entries(earnings.earnings)) {
      // The calendar knows a report's side of the session at most, never its minute: `at` only orders it, `timing` says so.
      const at = nyMoment(info.date, info.time === 'post' ? US_CLOSE : info.time === 'pre' ? US_OPEN : '00:00');
      if (at < nowMs - CATALYST_PAST_MS || at > nowMs + 7 * DAY_MS) continue;
      earnList.push({
        id: `earn:${symbol}:${info.date}`,
        at,
        market: symbol,
        title: `${symbol} earnings · ${fmtShortDate(at, locale)}`,
        href: SOURCES.nasdaq.url,
        kind: 'earnings',
        timing: info.time === 'post' ? 'post' : info.time === 'pre' ? 'pre' : 'day',
      });
    }
    earnList.sort((a, b) => a.at - b.at);
    catalysts.push(...earnList.slice(0, 8));
  }

  catalysts.sort((a, b) => Math.abs(a.at - nowMs) - Math.abs(b.at - nowMs));

  // Prioritize imminent catalysts (within 72h), then fresh market news, then remaining upcoming catalysts.
  const imminent = catalysts.filter((c) => Math.abs(c.at - nowMs) <= 72 * 3_600_000);
  const later = catalysts.filter((c) => Math.abs(c.at - nowMs) > 72 * 3_600_000);
  return [...imminent, ...news, ...later].slice(0, 32);
}

const json = (status: number, body: unknown, cache: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'Content-Security-Policy': "default-src 'none'" },
  });

export async function serveScreenerCatalysts(deps: Deps, on: boolean, lang: string | null): Promise<Response> {
  if (!on) return json(404, { error: 'off' }, 'public, max-age=0, s-maxage=60');
  const locale: Locale = isLiveLocale(lang) ? lang : DEFAULT_LOCALE;
  try {
    const store = deps.store();
    const translations = locale !== DEFAULT_LOCALE && store.translations ? await store.translations(locale) : new Map<string, Translation>();
    const liveArticles = standing(await store.articles(), deps.flags?.() ?? {});
    const headlines = screenerCatalystsOf({
      articles: liveArticles,
      now: deps.now(),
      locale,
      translations,
    });
    return json(200, { headlines }, store.production && !deps.drafts ? LIVE_CACHE : NO_CACHE);
  } catch {
    return json(503, { error: 'unread' }, NO_CACHE);
  }
}
