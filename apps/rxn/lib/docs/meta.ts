/**
 * Each chapter of rxn.gg/docs to a search and a preview: its own title and description in its language, its
 * address in every language that has it in its own words (`hreflang`, `x-default` English), and its structured data —
 * `TechArticle` with a `BreadcrumbList`. A chapter a language reads in English names the English page as its canonical
 * and stays out of that language's `hreflang` and sitemap: the same words under two addresses are one page.
 */

import type { Metadata } from 'next';
import { LIVE_LOCALES, LOCALE_INFO, localePath, type Locale } from '../../i18n/config.ts';
import { messagesOf } from '../../i18n/messages/index.ts';
import { SITE } from '../site.ts';
import { chapterOf, translated } from './content/index.ts';
import { docFacts } from './facts.ts';
import { docPath, type DocSection } from './sections.ts';
import { updatedOf } from './updated.ts';
import { fill, plain } from './text.ts';

/** The languages that have the chapter in their own words, English first. */
export const languagesWith = (section: DocSection): Locale[] => LIVE_LOCALES.filter((locale) => translated(locale, section));

/** `hreflang` → address for the chapter: each language that has it, and `x-default`. */
export function docLanguages(section: DocSection): Record<string, string> {
  const path = docPath(section);
  const out: Record<string, string> = {};
  for (const locale of languagesWith(section)) out[LOCALE_INFO[locale].tag] = localePath(locale, path);
  out['x-default'] = path;
  return out;
}

/** The chapter's title and description, its figures written in, as plain words. */
export function chapterWordsOf(locale: Locale, section: DocSection): Readonly<{ title: string; description: string; lang: Locale }> {
  const { chapter, lang } = chapterOf(locale, section);
  const { values } = docFacts(lang);
  return { title: plain(fill(chapter.title, values)), description: plain(fill(chapter.description, values)), lang };
}

export function docsMetadata(locale: Locale, section: DocSection): Metadata {
  const { title, description, lang } = chapterWordsOf(locale, section);
  const own = lang === locale;
  const path = docPath(section);
  const url = localePath(own ? locale : 'en', path);
  const name = messagesOf(locale).docs.name;
  const full = section === 'intro' ? `RXN ${name} | ${title}` : `${title} | RXN ${name}`;
  const alt = messagesOf('en').meta.docs.alt;
  const image = { url: '/docs/opengraph-image.png', width: 1200, height: 630, type: 'image/png', alt };
  const others = languagesWith(section)
    .filter((l) => l !== locale)
    .map((l) => LOCALE_INFO[l].og);
  return {
    title: full,
    description,
    alternates: { canonical: url, languages: docLanguages(section) },
    openGraph: { type: 'article', url, siteName: 'RXN', title: full, description, locale: LOCALE_INFO[lang].og, ...(others.length ? { alternateLocale: others } : {}), images: [image], modifiedTime: updatedOf(section) },
    twitter: { card: 'summary_large_image', title: full, description, images: [{ ...image, url: '/docs/twitter-image.png' }] },
  };
}

/** `TechArticle` and its `BreadcrumbList`: only what is plainly true of the page. */
export function docsStructuredData(locale: Locale, section: DocSection, title: string, description: string): Readonly<Record<string, unknown>> {
  const lang = chapterOf(locale, section).lang;
  const url = `${SITE}${localePath(lang === locale ? locale : 'en', docPath(section))}`;
  const docsUrl = `${SITE}${localePath(locale, '/docs')}`;
  const name = messagesOf(locale).docs.name;
  const crumbs = [{ '@type': 'ListItem', position: 1, name: `RXN ${name}`, item: docsUrl }, ...(section === 'intro' ? [] : [{ '@type': 'ListItem', position: 2, name: title, item: url }])];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        '@id': `${url}#article`,
        headline: title,
        description,
        url,
        inLanguage: LOCALE_INFO[lang].tag,
        dateModified: updatedOf(section),
        author: { '@type': 'Organization', name: 'RXN', url: `${SITE}/` },
        publisher: { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'RXN', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/icons/icon-512.png` } },
        isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'RXN', url: `${SITE}/` },
        about: 'Hyperliquid',
      },
      { '@type': 'BreadcrumbList', itemListElement: crumbs },
    ],
  };
}
