/**
 * The answers of rxn.gg/news: whole HTML from `pages.ts`, XML from `seo.ts`, card pictures from the store.
 * The route files under `app/news/` only call these.
 *
 * **Why route handlers, not Next pages.** The pages are kept on the CDN, and a page Next builds carries inline scripts
 * whose hashes are fixed at build (`scripts/static-csp.mjs`): an article that appears without a deploy can't be
 * one of them. These pages carry no script of Next's — one style and one small script of their own, both named by
 * hash in their own policy (`NEWS_CSP`), so the body and its policy are cached together and never drift apart. The
 * middleware leaves these addresses alone (its matcher, `middleware.ts`), as it does the pages built once.
 *
 * **Cache.** Live pages: a minute on the CDN (`s-maxage`), then served stale while the next copy is drawn, so an
 * article published in the store — or taken down — shows within a minute or so without a deploy (the operator's
 * «yes» is one tap, and the page follows it). Drafts, previews, test fixtures and a store that didn't answer: never
 * cached. Pure but for the store it is handed: tested by `news.test.mjs`.
 */

import { createHash } from 'node:crypto';
import { BAR_SCRIPT } from '../bar/script.ts';
import { DEFAULT_LOCALE, isLiveLocale, LIVE_LOCALES, localePath, type Locale } from '../../i18n/config.ts';
import { AUTHORS, type Article, type AuthorId, isCategory, isLive, RUBRICS, SLUG } from './article.ts';
import { type CardSet, cardFileOf } from './cards.ts';
import { artSrc, isArt } from './shots.ts';
import { articleImagePath, articlePage, authorIndexed, authorPage, categoryIndexed, categoryPage, type Ctx, howWeWorkPage, type Preview, type Lang, langOf, listIndexed, listPage, lostPage, methodologyPage, NEWS_SCRIPT, REF_SCRIPT, sayOf, unavailablePage } from './pages.ts';
import { languagesOfArticle, newsSitemap, rssFeed, type Translations } from './seo.ts';
import { isFresh, type Translation } from './translation.ts';
import { featureOff, type Flags, standing } from './lessons.ts';
import { learnIndexed, learnPage, learnRungs } from './learn.ts';
import { lessonFlagsOf } from '../docs/facts.ts';
import { draftsShown, NoStore, type NewsStore, storeOf } from './store.ts';
import { NEWS_CSS } from './style.ts';
import { RedisDownError } from '../redis/quiet.ts';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64');

/** The policy of every news page: its one style and its one script by hash, pictures and faces from this site, nothing else. */
export function newsCsp(dev = false): string {
  return [
    "default-src 'none'",
    `script-src 'sha256-${sha(NEWS_SCRIPT)}' 'sha256-${sha(REF_SCRIPT)}' 'sha256-${sha(BAR_SCRIPT)}'`,
    /* The site's own count of a view: `/api/visit` on this site, nowhere else. */
    "connect-src 'self'",
    `style-src 'sha256-${sha(NEWS_CSS)}'`,
    "img-src 'self'",
    "font-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

/**
 * A minute on the CDN, a minute more served stale while the next copy is drawn — so a take-down shows within two at
 * most — and a day if the store stumbles; the browser asks again.
 */
export const LIVE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=60, stale-if-error=86400';
/** An address that isn't a page: a minute, so a story published a moment later isn't hidden for long. */
export const LOST_CACHE = 'public, max-age=0, s-maxage=60';
/** Drafts, fixtures, a store that didn't answer. */
export const NO_CACHE = 'private, no-store';
/** A card picture: its set never changes under its id. */
export const CARD_CACHE = 'public, max-age=31536000, immutable';

/**
 * What a request of this deployment reads by: its store, the clock, whether drafts show — and which features stand
 * (`flags`): a lesson whose feature is switched off leaves every list; one paused with trading stays
 * (`lib/docs/facts.ts` `lessonFlagsOf`). Unsaid, none stands.
 */
export type Deps = Readonly<{ store: () => NewsStore; now: () => Date; drafts: boolean; dev: boolean; flags?: () => Flags }>;

/** What a request of this deployment reads by: its store, the clock, whether drafts show. */
export function depsOf(env: Readonly<Record<string, string | undefined>> = process.env): Deps {
  return { store: () => storeOf(env), now: () => new Date(), drafts: draftsShown(env), dev: env.NODE_ENV === 'development', flags: () => lessonFlagsOf(env) };
}

function html(body: string, status: number, cache: string, deps: Deps, index = true): Response {
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': newsCsp(deps.dev), 'Cache-Control': cache });
  if (!index) headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(body, { status, headers });
}

function xml(body: string, type: string, cache: string): Response {
  return new Response(body, { status: 200, headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': cache, 'Content-Security-Policy': "default-src 'none'" } });
}

/** Whether what is shown may be cached for everyone: real articles only, drafts hidden. */
const shared = (store: NewsStore, deps: Deps) => store.production && !deps.drafts;

/** Runs a read of the store; a store that doesn't answer gets the short page, uncached, and the reason in the log. */
async function guarded(deps: Deps, read: (store: NewsStore, ctx: Ctx) => Promise<Response>, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  let store: NewsStore;
  try {
    store = deps.store();
    return await read(store, { now: deps.now(), drafts: deps.drafts, flags: deps.flags?.() ?? {} });
  } catch (error) {
    /* Redis down (its fuse open, `lib/redis/quiet.ts`): said once by the fuse, not once a page. */
    if (!(error instanceof RedisDownError)) console.error(`news: ${error instanceof NoStore ? 'no store' : 'the store failed'}: ${(error as Error).message}`);
    const r = html(unavailablePage(langOf(locale)), 503, NO_CACHE, deps, false);
    r.headers.set('Retry-After', '60');
    return r;
  }
}

async function cardsOf(store: NewsStore, articles: readonly Article[]): Promise<Map<string, CardSet>> {
  const map = new Map<string, CardSet>();
  for (const a of articles) {
    if (!a.image || map.has(a.image.card)) continue;
    const set = await store.card(a.image.card);
    if (set) map.set(a.image.card, set);
  }
  return map;
}

/** A language's translations in the store, by slug (none for English, or a store that keeps none). */
const translationsIn = async (store: NewsStore, locale: Locale): Promise<ReadonlyMap<string, Translation>> => (locale === DEFAULT_LOCALE || !store.translations ? new Map() : store.translations(locale));

/** The page's language and its translations. */
const langIn = async (store: NewsStore, locale: Locale): Promise<Lang> => langOf(locale, await translationsIn(store, locale));

/** Every live language's translations: for an article's `hreflang` and the sitemaps. */
export async function allTranslations(store: NewsStore): Promise<Translations> {
  const out = new Map<Locale, ReadonlyMap<string, Translation>>();
  for (const l of LIVE_LOCALES) if (l !== DEFAULT_LOCALE) out.set(l, await translationsIn(store, l));
  return out;
}

/** A page in a language this build does not serve: the 404, as any address that is not one. */
const notServed = (deps: Deps) => html(lostPage(), 404, LOST_CACHE, deps, false);

export function serveList(deps: Deps, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  if (!isLiveLocale(locale)) return Promise.resolve(notServed(deps));
  return guarded(
    deps,
    async (store, ctx) => {
      const articles = await store.articles();
      const page = listPage(articles, await cardsOf(store, articles), ctx, await langIn(store, locale));
      return html(page, 200, shared(store, deps) ? LIVE_CACHE : NO_CACHE, deps, listIndexed(articles, ctx));
    },
    locale,
  );
}

/** rxn.gg/news/category/<section>: a section of the blog; a name that is none is the 404. */
export function serveCategory(category: string, deps: Deps, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  if (!isLiveLocale(locale)) return Promise.resolve(notServed(deps));
  return guarded(
    deps,
    async (store, ctx) => {
      if (!isCategory(category)) return html(lostPage(langOf(locale)), 404, LOST_CACHE, deps, false);
      const articles = await store.articles();
      const page = categoryPage(category, articles, await cardsOf(store, articles), ctx, await langIn(store, locale));
      /* An empty section: out of search, its links followed (the header says so too). */
      const r = html(page, 200, shared(store, deps) ? LIVE_CACHE : NO_CACHE, deps, categoryIndexed(category, articles, ctx));
      if (r.headers.has('X-Robots-Tag') && !ctx.drafts) r.headers.set('X-Robots-Tag', 'noindex, follow');
      return r;
    },
    locale,
  );
}

/**
 * An article. `preview` — a look at a draft from rxn.gg/admin, the session checked by the route, with the
 * address of the draft's picture: the page as it will be, marked a draft, for this request only — never kept, never in
 * search.
 */
export function serveArticle(slug: string, deps: Deps, preview: Preview | false = false, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  if (!isLiveLocale(locale)) return Promise.resolve(notServed(deps));
  return guarded(
    deps,
    async (store, given) => {
      const ctx = preview ? { ...given, drafts: true } : given;
      const article = SLUG.test(slug) ? await (preview && store.latest ? (await store.latest()).find((a) => a.slug === slug) ?? null : store.article(slug)) : null;
      if (!article || !(isLive(article, ctx.now) || ctx.drafts)) return html(lostPage(langOf(locale)), 404, shared(store, deps) && !preview ? LOST_CACHE : NO_CACHE, deps, false);
      const card = article.image ? await store.card(article.image.card) : null;
      const live = isLive(article, ctx.now) && !article.fixture;
      const languages = languagesOfArticle(article, await allTranslations(store));
      /* The lessons a reader goes on to: every article of the store, the page counting the live ones (a draft's preview
         too: its next lesson is a live one); «Keep learning» — live ones with a cover whose feature stands, newest first. */
      const lessons = await store.articles();
      const related = standing(lessons, ctx.flags ?? {}).filter((a) => isLive(a, ctx.now) && !a.fixture && a.art);
      const page = articlePage(article, card, { ...ctx, preview: preview || undefined, related, lessons }, await langIn(store, locale), languages);
      /* A lesson whose feature is off here: still a page at its address, out of search, its links followed. */
      const off = featureOff(article, ctx.flags ?? {});
      const r = html(page, 200, live && shared(store, deps) && !preview ? LIVE_CACHE : NO_CACHE, deps, live && !preview && !off);
      if (off && live && !preview) r.headers.set('X-Robots-Tag', 'noindex, follow');
      return r;
    },
    locale,
  );
}

/** The newest live articles for another page of the site (the landing's «From the blog»): a few words each, no body. */
export function serveLatest(deps: Deps, count = 3, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  return guarded(deps, async (store, ctx) => {
    /* A lesson whose feature is switched off here is not among the newest. */
    const live = standing(await store.articles(), ctx.flags ?? {}).filter((a) => isLive(a, ctx.now) && !a.fixture).slice(0, count);
    /* In another language (`?lang=uk`): each article in its translation where it has a fresh one, marked so. */
    const mine = isLiveLocale(locale) ? await translationsIn(store, locale) : new Map<string, Translation>();
    const section = (a: Article) => (locale === DEFAULT_LOCALE || !isLiveLocale(locale) ? RUBRICS[a.rubric] : sayOf(locale).t(`category.${a.category}.name` as 'category.news.name'));
    const items = live.map((a) => {
      const t = mine.get(a.slug);
      const own = t && isFresh(t, a) ? t : null;
      return { slug: a.slug, title: own?.title ?? a.title, description: own?.description ?? a.description, rubric: own ? section(a) : RUBRICS[a.rubric], published: a.published, lead: own?.lead ?? a.lead, image: a.art && isArt(a.art.id) ? artSrc(a.art.id) : `${articleImagePath(a.slug)}?cover`, ...(own ? { translated: true, href: localePath(locale, `/news/${a.slug}`) } : {}) };
    });
    return new Response(JSON.stringify({ articles: items }), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': store.production ? LIVE_CACHE : NO_CACHE, 'Content-Security-Policy': "default-src 'none'" } });
  });
}

/**
 * rxn.gg/learn: the blog's lessons by level, in the page's language — cached as the blog's list is, out of
 * search (its links followed) while it has no lesson to show.
 */
export function serveLearn(deps: Deps, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  if (!isLiveLocale(locale)) return Promise.resolve(notServed(deps));
  return guarded(
    deps,
    async (store, ctx) => {
      const articles = await store.articles();
      const page = learnPage(articles, ctx, await langIn(store, locale));
      const indexed = learnIndexed(learnRungs(articles, ctx), ctx);
      const r = html(page, 200, shared(store, deps) ? LIVE_CACHE : NO_CACHE, deps, indexed);
      if (!indexed && !ctx.drafts) r.headers.set('X-Robots-Tag', 'noindex, follow');
      return r;
    },
    locale,
  );
}

export function serveAuthor(id: string, deps: Deps, locale: Locale = DEFAULT_LOCALE): Promise<Response> {
  if (!isLiveLocale(locale)) return Promise.resolve(notServed(deps));
  return guarded(
    deps,
    async (store, ctx) => {
      if (!Object.hasOwn(AUTHORS, id)) return html(lostPage(langOf(locale)), 404, LOST_CACHE, deps, false);
      const articles = await store.articles();
      const page = authorPage(id as AuthorId, articles, ctx, await langIn(store, locale));
      return html(page, 200, shared(store, deps) ? LIVE_CACHE : NO_CACHE, deps, authorIndexed(id as AuthorId, articles, ctx));
    },
    locale,
  );
}

/** The method and how the desk works: no store needed. */
export function servePage(which: 'methodology' | 'how-we-work', deps: Deps, locale: Locale = DEFAULT_LOCALE): Response {
  if (!isLiveLocale(locale)) return notServed(deps);
  const lang = langOf(locale);
  return html(which === 'methodology' ? methodologyPage(lang) : howWeWorkPage(lang), 200, LIVE_CACHE, deps);
}

export function serveNewsSitemap(deps: Deps): Promise<Response> {
  return guarded(deps, async (store, ctx) => xml(newsSitemap(await store.articles(), ctx.now, await allTranslations(store), ctx.flags ?? {}), 'application/xml', store.production ? LIVE_CACHE : NO_CACHE));
}

export function serveRss(deps: Deps): Promise<Response> {
  return guarded(deps, async (store, ctx) => xml(rssFeed(await store.articles(), ctx.now, ctx.flags ?? {}), 'application/rss+xml', store.production ? LIVE_CACHE : NO_CACHE));
}

/** A card's picture, of an article a reader may see: `weekend_move-xyz-nvda-20261031-1850-16x9.png`. */
export function serveCard(name: string, deps: Deps): Promise<Response> {
  return guarded(deps, async (store, ctx) => {
    const file = cardFileOf(name);
    const owner = file && (await store.articles()).find((a) => a.image?.card === file.id && (isLive(a, ctx.now) || ctx.drafts));
    const bytes = file && owner ? await store.cardFile(file.id, file.format) : null;
    if (!bytes || !owner) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': LOST_CACHE, 'Content-Security-Policy': "default-src 'none'" } });
    return new Response(bytes as BodyInit, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': shared(store, deps) && isLive(owner, ctx.now) ? CARD_CACHE : NO_CACHE, 'Content-Security-Policy': "default-src 'none'" } });
  });
}
