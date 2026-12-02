/**
 * The trader journal's news: RXN's own archive — the live articles of rxn.gg/news — as the headlines a journal
 * entry keeps by id (`engine/trade-journal.ts` `newsAt`): when each was published, the market it is about, its title —
 * in the reader's language where a fresh translation stands — its page, and the sources it was written from, each a
 * link only to a host on RXN News's list of sources (`lib/news/source-hosts.ts`). Nothing is made up and nothing else
 * is read: no article, no headline.
 *
 * Served at `/api/journal/news` only by a build that has the journal (`RXN_JOURNAL`); in every other the address answers
 * 404, as an address that is not one. A minute on the CDN, as the blog's own list. Server only (`headlinesOf` is pure).
 */

import { DEFAULT_LOCALE, isLiveLocale, localePath, type Locale } from '../../i18n/config.ts';
import { isLive, type Article } from '../news/article.ts';
import { isFresh, type Translation } from '../news/translation.ts';
import { LIVE_CACHE, NO_CACHE, type Deps } from '../news/serve.ts';
import { sourceHref } from '../news/source-hosts.ts';
import { standing } from '../news/lessons.ts';
import type { Headline } from './trader-journal.ts';

/** How far back the archive is read: the journal's days, and a margin for an entry at their edge. */
export const HEADLINES_DAYS = 45;
/** At most this many: the archive of a month and a half, with room. */
export const HEADLINES_MOST = 300;
const DAY_MS = 86_400_000;

/** The live articles of the last `HEADLINES_DAYS`, newest first, each a headline; test fixtures never. */
export function headlinesOf(articles: readonly Article[], now: Date, locale: Locale = DEFAULT_LOCALE, translations: ReadonlyMap<string, Translation> = new Map()): readonly Headline[] {
  const since = now.getTime() - HEADLINES_DAYS * DAY_MS;
  return articles
    .filter((a) => isLive(a, now) && !a.fixture && Date.parse(a.published!) >= since)
    .map((a) => {
      const t = translations.get(a.slug);
      const own = locale !== DEFAULT_LOCALE && t && isFresh(t, a) ? t : null;
      return {
        id: a.slug,
        at: Date.parse(a.published!),
        market: a.market,
        title: own?.title ?? a.title,
        href: own ? localePath(locale, `/news/${a.slug}`) : `/news/${a.slug}`,
        sources: a.sources.map((s) => ({ name: s.name, url: sourceHref(s.url) })),
      };
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, HEADLINES_MOST);
}

const json = (status: number, body: unknown, cache: string) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'Content-Security-Policy': "default-src 'none'" } });

/** `GET /api/journal/news?lang=uk`: the archive's headlines; off — 404. A store that does not answer: 503, never cached. */
export async function serveHeadlines(deps: Deps, on: boolean, lang: string | null): Promise<Response> {
  if (!on) return json(404, { error: 'off' }, 'public, max-age=0, s-maxage=60');
  const locale: Locale = isLiveLocale(lang) ? lang : DEFAULT_LOCALE;
  try {
    const store = deps.store();
    const translations = locale !== DEFAULT_LOCALE && store.translations ? await store.translations(locale) : new Map<string, Translation>();
    /* Never a lesson about a feature switched off here: the same rule as the blog's lists. */
    const headlines = headlinesOf(standing(await store.articles(), deps.flags?.() ?? {}), deps.now(), locale, translations);
    return json(200, { headlines }, store.production && !deps.drafts ? LIVE_CACHE : NO_CACHE);
  } catch {
    return json(503, { error: 'unread' }, NO_CACHE);
  }
}
