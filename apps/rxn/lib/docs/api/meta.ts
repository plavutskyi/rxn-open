/**
 * The API reference (rxn.gg/docs/api) to a search, a preview and the docs' own search: its title and
 * description in its language, its address in every language served (`hreflang`, `x-default` English), its structured
 * data — a `TechArticle` under the docs' breadcrumb, as a chapter's — its line in the sitemap, and an entry a route in
 * the docs' search. The page has its own words in all of them (`i18n/messages/<language>/apiDocs.ts`).
 */

import type { Metadata, MetadataRoute } from 'next';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '../../../i18n/config.ts';
import { absoluteLanguagesOf, languagesOf } from '../../../i18n/meta.ts';
import { messagesOf } from '../../../i18n/messages/index.ts';
import { SITE } from '../../site.ts';
import type { SearchEntry } from '../search.ts';
import { API_DOCS_PATH, API_DOCS_UPDATED, REF_GROUPS } from './catalog.ts';

/** The page's name to a search: «API reference | RXN Docs», as a chapter names itself. */
export function apiDocsTitle(locale: Locale): string {
  const words = messagesOf(locale);
  return `${words.apiDocs.title} | RXN ${words.docs.name}`;
}

export function apiDocsMetadata(locale: Locale): Metadata {
  const words = messagesOf(locale);
  const title = apiDocsTitle(locale);
  const description = words.apiDocs.description;
  const url = localePath(locale, API_DOCS_PATH);
  // The docs' own preview picture: the reference is a page of the docs.
  const image = { url: '/docs/opengraph-image.png', width: 1200, height: 630, type: 'image/png', alt: messagesOf('en').meta.docs.alt };
  const others = LIVE_LOCALES.filter((l) => l !== locale).map((l) => LOCALE_INFO[l].og);
  return {
    title,
    description,
    alternates: { canonical: url, languages: languagesOf(API_DOCS_PATH) },
    openGraph: { type: 'article', url, siteName: 'RXN', title, description, locale: LOCALE_INFO[locale].og, ...(others.length ? { alternateLocale: others } : {}), images: [image], modifiedTime: API_DOCS_UPDATED },
    twitter: { card: 'summary_large_image', title, description, images: [{ ...image, url: '/docs/twitter-image.png' }] },
  };
}

/** `TechArticle` and its `BreadcrumbList`: only what is plainly true of the page. */
export function apiDocsStructuredData(locale: Locale): Readonly<Record<string, unknown>> {
  const words = messagesOf(locale);
  const url = `${SITE}${localePath(locale, API_DOCS_PATH)}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': `${url}#article`,
        headline: words.apiDocs.title,
        description: words.apiDocs.description,
        url,
        inLanguage: LOCALE_INFO[locale].tag,
        dateModified: API_DOCS_UPDATED,
        author: { '@type': 'Organization', name: 'RXN', url: `${SITE}/` },
        publisher: { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'RXN', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/icons/icon-512.png` } },
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'RXN', url: `${SITE}/` },
        about: 'Hyperliquid',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: `RXN ${words.docs.name}`, item: `${SITE}${localePath(locale, '/docs')}` },
          { '@type': 'ListItem', position: 2, name: words.apiDocs.title, item: url },
        ],
      },
    ],
  };
}

/** The page in the sitemap: its address in every language served, each naming the others. */
export function apiDocsEntries(): MetadataRoute.Sitemap {
  const languages = absoluteLanguagesOf(API_DOCS_PATH);
  return LIVE_LOCALES.map((locale) => ({ url: `${SITE}${localePath(locale, API_DOCS_PATH)}`, lastModified: API_DOCS_UPDATED, alternates: { languages } }));
}

/** The reference in the docs' search: the page, and each route by its name and what it gives. */
export function apiSearchEntries(locale: Locale): SearchEntry[] {
  const words = messagesOf(locale).apiDocs;
  const href = localePath(locale, API_DOCS_PATH);
  return [
    { href, chapter: words.title, heading: words.title, text: words.lead },
    ...REF_GROUPS.flatMap((group) => group.routes.map((id) => ({ href: `${href}#${id}`, chapter: words.title, heading: words.routes[id].title, text: `${words.routes[id].line} ${words.groups[group.id]}` }))),
  ];
}
