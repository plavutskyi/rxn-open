/**
 * What search and readers' apps read of rxn.gg/news: `NewsArticle` (an `Article` for a guide and RXN's own updates) and
 * `BreadcrumbList` for an article, the author's profile, the Google News sitemap (only what was published in the last
 * two days, as Google asks), the entries of the site's sitemap, and RSS.
 *
 * **Languages.** The list, the sections, the author and the desk's two pages exist in every live language. An
 * article exists in English and in each language it has a fresh translation in (`translation.ts`): only those are its
 * alternates by `hreflang`, in the sitemap and in Google News — `x-default` is English. Its address in a language it is
 * not translated into still answers, in English and marked so, with the English page as its canonical; it is in no
 * sitemap. Pure: tested by `news.test.mjs`. Relative imports only.
 */

import { DEFAULT_LOCALE, LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '../../i18n/config.ts';
import { messagesOf } from '../../i18n/messages/index.ts';
import { AUTHORS, type Article, type AuthorId, type Category, CATEGORIES, CATEGORY_SLUGS, isLive, modifiedOf, RUBRICS } from './article.ts';
import { type Flags, rungsOf, standing } from './lessons.ts';
import { cardPath, type CardSet } from './cards.ts';
import { esc, plainOf } from './markdown.ts';
import { artShare, isArt, isShot, shotSrc } from './shots.ts';
import { isFresh, type Translation } from './translation.ts';
import { jsonLd, PAGES, type PublicPage, SITE } from '../site.ts';

export { jsonLd };
export const SITE_URL = SITE;
export type NewsPage = PublicPage;

export const NEWS_PAGES = { news: PAGES.news, howWeWork: PAGES.newsHowWeWork, methodology: PAGES.newsMethodology, author: PAGES.newsAuthor } as const;

/** A path's whole address. */
export const newsUrl = (path: string): string => `${SITE}${path}`;

/** Each live language's translations, by slug: what the pages and the lists read. */
export type Translations = ReadonlyMap<Locale, ReadonlyMap<string, Translation>>;

/** The languages an article is read in: English, and each live one it has a fresh translation in. */
export function languagesOfArticle(a: Article, translations: Translations): Locale[] {
  return LIVE_LOCALES.filter((l) => {
    if (l === DEFAULT_LOCALE) return true;
    const t = translations.get(l)?.get(a.slug);
    return Boolean(t && isFresh(t, a));
  });
}

/** `hreflang` → address, for the languages given, and `x-default` (English). */
export function alternatesOf(path: string, locales: readonly Locale[], absolute = false): Record<string, string> {
  const out: Record<string, string> = {};
  const at = (p: string) => (absolute ? newsUrl(p) : p);
  for (const l of locales) out[LOCALE_INFO[l].tag] = at(localePath(l, path));
  if (locales.includes(DEFAULT_LOCALE)) out['x-default'] = at(path);
  return out;
}

const ORGANIZATION = `${SITE}/#organization`;
const authorUrl = (id: AuthorId, locale: Locale = DEFAULT_LOCALE) => newsUrl(localePath(locale, `/news/authors/${id}`));

/** A section's name in a language. */
export const categoryName = (c: Category, locale: Locale): string => messagesOf(locale).news?.category?.[c]?.name ?? CATEGORIES[c];

/** The guide's and RXN's own: an `Article`; the rest: a `NewsArticle` (a kind of `Article`). */
const typeOf = (c: Category) => (c === 'learn' || c === 'rxn-updates' ? 'Article' : 'NewsArticle');

/**
 * An article's structured data in `locale`: its headline and description in that language (`t`, when translated), its
 * times, who wrote it and who publishes it, its pictures, its corrections, and its other languages.
 */
export function articleLd(a: Article, card: CardSet | null, locale: Locale = DEFAULT_LOCALE, t: Translation | null = null, others: readonly Locale[] = [], body: string = a.body): Record<string, unknown> {
  const url = newsUrl(localePath(locale, `/news/${a.slug}`));
  const english = newsUrl(`/news/${a.slug}`);
  // Discover takes the first wide picture of at least 1200 px: the card set's 16 : 9, or the drawn card's `?wide`.
  const cover = a.art && isArt(a.art.id) ? [newsUrl(artShare(a.art.id))] : null;
  const images = cover ? [...cover, ...framesOf(body, t ? locale : DEFAULT_LOCALE)] : card ? card.files.map((f) => newsUrl(cardPath(card.id, f.format))) : [newsUrl(`/news/${a.slug}/image.png?wide`), newsUrl(`/news/${a.slug}/image.png`)];
  const translations = others.filter((l) => l !== locale && l !== DEFAULT_LOCALE);
  return {
    '@context': 'https://schema.org',
    '@type': typeOf(a.category),
    '@id': `${url}#article`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
    headline: t?.title ?? a.title,
    description: t?.description ?? a.description,
    image: images,
    datePublished: a.published,
    /* A translation's page changed when its words came, if later than the original's last change. */
    dateModified: t && t.translated.at > (modifiedOf(a) ?? '') ? t.translated.at : modifiedOf(a),
    /* The author is who writes it, named as its page names it: RXN's data desk, a part of RXN — no person made up
       (a made-up author misleads: developers.google.com/search/docs/fundamentals/creating-helpful-content).
       How it writes — a model drafts, code checks every number, a person approves — is on its page. */
    author: [{ '@type': 'Organization', '@id': `${authorUrl(a.author)}#desk`, name: AUTHORS[a.author].name, url: authorUrl(a.author, locale), parentOrganization: { '@id': ORGANIZATION } }],
    publisher: { '@type': 'Organization', '@id': ORGANIZATION, name: 'RXN', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/icons/icon-512.png`, width: 512, height: 512 } },
    articleSection: categoryName(a.category, locale),
    inLanguage: LOCALE_INFO[t ? locale : DEFAULT_LOCALE].tag,
    isAccessibleForFree: true,
    wordCount: plainOf(a.body).split(/\s+/).length,
    ...(t ? { translationOfWork: { '@id': `${english}#article` } } : translations.length ? { workTranslation: translations.map((l) => ({ '@id': `${newsUrl(localePath(l, `/news/${a.slug}`))}#article` })) } : {}),
    ...(a.corrections.length ? { correction: a.corrections.map((c, i) => ({ '@type': 'CorrectionComment', text: t?.corrections[i] ?? c.text, datePublished: c.at })) } : {}),
  };
}

/** The frames of a body, as whole addresses: what a lesson shows, for search's image results. */
function framesOf(body: string, locale: Locale): string[] {
  return [...body.matchAll(/^```shot\s+([a-z0-9-]+)\s*$/gm)].map((m) => m[1]).filter(isShot).map((id) => newsUrl(shotSrc(id, locale)));
}

/** The lines of a fence: what is between its ``` and ```. */
function linesOf(body: string, name: string): readonly string[] | null {
  const m = new RegExp(`^\`\`\`${name}\\s*\\n([\\s\\S]*?)\\n\`\`\`\\s*$`, 'm').exec(body);
  return m ? m[1].split('\n').filter((l) => l.trim()) : null;
}

/** Words for a machine: an article's marks taken off a line. */
const bare = (text: string) => plainOf(text).replace(/\s+/g, ' ').trim();

/**
 * A lesson as `HowTo`: its ```steps, as the page shows them, each with what it says to do. Only what a reader sees on the
 * page; an article without steps says nothing. Google no longer draws this as a rich result, assistants still read it.
 */
export function howToLd(title: string, description: string, body: string, locale: Locale): Record<string, unknown> | null {
  const steps = linesOf(body, 'steps');
  if (!steps) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: title,
    description,
    inLanguage: LOCALE_INFO[locale].tag,
    step: steps.map((line, i) => {
      const [name, text] = line.split('|').map((part) => bare(part));
      return { '@type': 'HowToStep', position: i + 1, name, text };
    }),
  };
}

/** The questions under an article's last "## " with "### " in it, each with the words under it, as `FAQPage`. */
export function faqLd(body: string): Record<string, unknown> | null {
  const parts = body.replace(/```[\s\S]*?```/g, '').split(/^## /m).filter((p) => /^### /m.test(p));
  const last = parts.at(-1);
  if (!last) return null;
  const items = last.split(/^### /m).slice(1).map((q) => {
    const [head, ...rest] = q.split('\n');
    return { '@type': 'Question', name: bare(head), acceptedAnswer: { '@type': 'Answer', text: bare(rest.join(' ')) } };
  });
  return items.length >= 2 ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items } : null;
}

/** Where a page stands: Blog › its section › the page. Each step's name in `locale`, its address in `locale`. */
export function breadcrumbLd(steps: readonly (readonly [name: string, path: string])[], locale: Locale): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: steps.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: newsUrl(localePath(locale, path)) })),
  };
}

/** The desk's page: a profile of an organisation that is part of RXN. */
export function profileLd(id: AuthorId, locale: Locale = DEFAULT_LOCALE): Record<string, unknown> {
  const line = messagesOf(locale).news?.author?.line ?? AUTHORS[id].line;
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: authorUrl(id, locale),
    inLanguage: LOCALE_INFO[locale].tag,
    mainEntity: { '@type': 'Organization', '@id': `${authorUrl(id)}#desk`, name: AUTHORS[id].name, description: line, url: authorUrl(id, locale), parentOrganization: { '@id': ORGANIZATION } },
  };
}

/**
 * Live articles, newest first — whose feature stands here (`standing`): a lesson about a feature that is
 * switched off is in no sitemap and no feed until it is on.
 */
const liveOf = (articles: readonly Article[], now: Date, flags: Flags) => standing(articles, flags).filter((a) => isLive(a, now) && !a.fixture);

/** Google News: articles published in the last two days, no more than 1000. */
export const NEWS_WINDOW_MS = 2 * 86_400_000;

/** Google News names a language by ISO 639, and Chinese by its script: `zh-cn`. */
const newsLanguage = (l: Locale) => (l === 'zh' ? 'zh-cn' : l);

/** Google News is for news: a guide (Learn) and RXN's own updates stay in the site's sitemap only. */
const isNews = (a: Article) => a.category !== 'learn' && a.category !== 'rxn-updates';

export function newsSitemap(articles: readonly Article[], now: Date, translations: Translations = new Map(), flags: Flags = {}): string {
  const recent = liveOf(articles, now, flags)
    .filter(isNews)
    .filter((a) => now.getTime() - Date.parse(a.published!) <= NEWS_WINDOW_MS)
    .flatMap((a) => languagesOfArticle(a, translations).map((l) => ({ a, l, title: l === DEFAULT_LOCALE ? a.title : translations.get(l)!.get(a.slug)!.title })))
    .slice(0, 1000);
  const urls = recent.map(
    ({ a, l, title }) =>
      `<url><loc>${esc(newsUrl(localePath(l, `/news/${a.slug}`)))}</loc><news:news><news:publication><news:name>RXN</news:name><news:language>${newsLanguage(l)}</news:language></news:publication><news:publication_date>${a.published}</news:publication_date><news:title>${esc(title)}</news:title></news:news></url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${urls.join('')}</urlset>\n`;
}

export type SitemapEntry = Readonly<{ url: string; lastModified: string; alternates?: Readonly<{ languages: Record<string, string> }> }>;

/** A page in each of `locales`, each address naming all of them (and `x-default`). */
function everyLanguage(path: string, lastModified: string, locales: readonly Locale[] = LIVE_LOCALES): SitemapEntry[] {
  const alternates = locales.length > 1 ? { alternates: { languages: alternatesOf(path, locales, true) } } : {};
  return locales.map((l) => ({ url: newsUrl(localePath(l, path)), lastModified, ...alternates }));
}

/**
 * The news pages for the site's sitemap, in every language they exist in: how the desk works and its method always; the
 * list, the author and each section with an article once something is live (dated by their newest article); and every
 * live article in English and each language it is translated into, by its last change.
 */
export function newsEntries(articles: readonly Article[], now: Date, translations: Translations = new Map(), flags: Flags = {}): SitemapEntry[] {
  const live = liveOf(articles, now, flags);
  const pages = [PAGES.newsHowWeWork, PAGES.newsMethodology].flatMap((p) => everyLanguage(p.path, p.updated));
  if (!live.length) return pages;
  const newest = (list: readonly Article[]) => list.map((a) => modifiedOf(a)!).sort().at(-1)!;
  const later = (day: string, list: readonly Article[] = live) => (day > newest(list) ? day : newest(list));
  const sections = CATEGORY_SLUGS.flatMap((c) => {
    const mine = live.filter((a) => a.category === c);
    return mine.length ? everyLanguage(`/news/category/${c}`, later(PAGES.news.updated, mine)) : [];
  });
  return [
    ...everyLanguage(PAGES.news.path, later(PAGES.news.updated)),
    ...sections,
    ...pages,
    ...everyLanguage(PAGES.newsAuthor.path, later(PAGES.newsAuthor.updated)),
    ...live.flatMap((a) =>
      everyLanguage(`/news/${a.slug}`, modifiedOf(a)!, languagesOfArticle(a, translations)).map((e) => {
        /* A translation's address is as new as its words, when they came after the original's last change. */
        const l = LIVE_LOCALES.find((x) => x !== DEFAULT_LOCALE && e.url === newsUrl(localePath(x, `/news/${a.slug}`)));
        const at = l ? translations.get(l)?.get(a.slug)?.translated.at : undefined;
        return at && at > e.lastModified ? { ...e, lastModified: at } : e;
      }),
    ),
  ];
}

/**
 * rxn.gg/learn for the site's sitemap, in every language: listed once a live lesson whose feature stands here is
 * on it, dated by the newest of them; none while it has none to show.
 */
export function learnEntries(articles: readonly Article[], now: Date, flags: Flags): SitemapEntry[] {
  const lessons = rungsOf(liveOf(articles, now, flags), flags).flatMap((r) => r.lessons.map((l) => l.article));
  if (!lessons.length) return [];
  const newest = lessons.map((a) => modifiedOf(a)!).sort().at(-1)!;
  return everyLanguage(PAGES.learn.path, newest > PAGES.learn.updated ? newest : PAGES.learn.updated);
}

/** RSS 2.0 of the live articles whose feature stands, newest first, the last 50. */
export function rssFeed(articles: readonly Article[], now: Date, flags: Flags = {}): string {
  const live = liveOf(articles, now, flags).slice(0, 50);
  const items = live.map((a) => {
    const url = newsUrl(`/news/${a.slug}`);
    return `<item><title>${esc(a.title)}</title><link>${esc(url)}</link><guid isPermaLink="true">${esc(url)}</guid><pubDate>${new Date(a.published!).toUTCString()}</pubDate><category>${esc(CATEGORIES[a.category])}</category><category>${esc(RUBRICS[a.rubric])}</category><description>${esc(a.description)}</description></item>`;
  });
  const built = live.length ? new Date(modifiedOf(live[0])!).toUTCString() : new Date(`${PAGES.news.updated}T00:00:00Z`).toUTCString();
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>RXN Blog</title><link>${newsUrl('/news')}</link><atom:link href="${newsUrl('/news/rss.xml')}" rel="self" type="application/rss+xml"/><description>${esc(PAGES.news.description)}</description><language>en</language><lastBuildDate>${built}</lastBuildDate>${items.join('')}</channel></rss>\n`;
}
