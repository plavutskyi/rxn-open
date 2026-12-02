import type { MetadataRoute } from 'next';
import { LIVE_LOCALES, localePath, type Locale } from '@/i18n/config';
import { absoluteLanguagesOf } from '@/i18n/meta';
import { depsOf as dexDepsOf, dexEntries } from '@/lib/dex/serve';
import { depsOf, marketEntries } from '@/lib/markets/serve';
import { learnEntries, newsEntries, type Translations } from '@/lib/news/seo';
import { lessonFlagsOf } from '@/lib/docs/facts';
import type { Article } from '@/lib/news/article';
import { allTranslations } from '@/lib/news/serve';
import { storeOf } from '@/lib/news/store';
import { apiDocsEntries } from '@/lib/docs/api/meta';
import { docEntries } from '@/lib/docs/seo';
import { COMPANY_PAGES, COMPANY_UPDATED } from '@/lib/company/pages';
import { LEGAL_PAGES, LEGAL_UPDATED } from '@/lib/legal/pages';
import { LEGAL_LOCALES } from '@/lib/legal/text';
import { PAGES, SITE, type PublicPage } from '@/lib/site';
import { SEASON_OPEN } from '@/lib/points/view';

const urlOf = (path: string) => (path === '/' ? `${SITE}/` : `${SITE}${path}`);

/**
 * A page in every live language it has in its own words (all of them unless said), each address listing all of
 * them by `hreflang` and `x-default`.
 */
const entriesIn =
  (locales: readonly Locale[]) =>
  ({ path, updated }: Pick<PublicPage, 'path' | 'updated'>): MetadataRoute.Sitemap =>
    locales.map((locale) => ({ url: urlOf(localePath(locale, path)), lastModified: updated, ...(locales.length > 1 ? { alternates: { languages: absoluteLanguagesOf(path, locales) } } : {}) }));
const entries = entriesIn(LIVE_LOCALES);

// Drawn again at most every five minutes: an article published in a store comes in without a deploy. It has
// no script, so being drawn again never breaks a policy (the static pages' hashes are theirs alone, lib/route.ts).
export const revalidate = 300;

/**
 * The news store's articles and translations. A store that cannot answer — its Redis down or out of its requests —
 * never fails the build or the drawing: the repository's own articles stand until the next drawing (`revalidate`).
 * An article that fails its rules still fails the build: that is `newsEntries`'s, never caught here.
 */
async function newsRead(): Promise<readonly [readonly Article[], Translations]> {
  const store = storeOf();
  try {
    return [await store.articles(), await allTranslations(store)];
  } catch (error) {
    console.error(`sitemap: the news store did not answer (${String(error).slice(0, 160)}); the repository's articles stand until the next drawing`);
    const repo = storeOf({ RXN_NEWS_STORE: 'repo' });
    return [await repo.articles(), await allTranslations(repo)];
  }
}

/**
 * Every page a search should find, each with the day its content last changed. The terminal's tabs and markets are one
 * page with `/trade` as their canonical. Each of those is listed in every language served. News adds its pages and every live article (`newsEntries`: PAGES.news,
 * PAGES.newsHowWeWork, PAGES.newsMethodology, PAGES.newsAuthor, each section with an article), each in every language it
 * is read in (an article in English and its fresh translations); an article file or a translation that fails its
 * rules fails the build here.
 * The docs add each chapter (`docEntries`: PAGES.docs and every `/docs/<chapter>`) in each language that has it in its own words,
 * and the API reference (`apiDocsEntries`: `/docs/api`) in every language.
 * Markets add the list in every language and each market whose page is in search — in English, when people trade it
 * (`marketEntries`, `lib/markets/seo.ts`) — dated by the day they were read; when Hyperliquid doesn't answer
 * they are left out until the next drawing. A HIP-3 venue's page (`dexEntries`) is listed the same way — in English,
 * while people trade on it — from the same read, and none while `RXN_DEX` is off.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // A lesson whose feature is switched off here is in no language of the sitemap until it is on; a paused one stays.
  const flags = lessonFlagsOf(process.env);
  const [articles, translations] = await newsRead();
  const news = newsEntries(articles, new Date(), translations, flags);
  // rxn.gg/learn: the lessons by level, in every language, once a lesson whose feature stands here is on it.
  const learn = learnEntries(articles, new Date(), flags);
  const markets = await marketEntries(depsOf(), SITE);
  // A HIP-3 venue's page: in English, while people trade on it, and only with `RXN_DEX=on` (`lib/dex/seo.ts`).
  const dexes = await dexEntries(dexDepsOf(), SITE);
  // The company pages, in every language.
  const company = COMPANY_PAGES.flatMap((path) => entries({ path, updated: COMPANY_UPDATED }));
  // The legal pages, in each language with a text of its own: another shows the English text.
  const legal = LEGAL_PAGES.flatMap((path) => entriesIn(LEGAL_LOCALES)({ path, updated: LEGAL_UPDATED }));
  // The season's points and its table only once it is open: until then their addresses lead to the Rewards page.
  const season = SEASON_OPEN ? [PAGES.points, PAGES.leaderboard] : [];
  return [...[PAGES.home, PAGES.trade, ...season, PAGES.referrals, PAGES.agents, PAGES.apps].flatMap(entries), ...docEntries(), ...apiDocsEntries(), ...company, ...legal, ...markets, ...dexes, ...learn, ...news];
}
