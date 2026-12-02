/**
 * The docs' chapters in every language: English whole, each other language as far as it is translated. A chapter
 * a language does not have yet reads in English, under the page's `fallback` line, with its canonical address the English
 * one and out of that language's `hreflang` and sitemap (`lib/docs/meta.ts`). Relative imports only.
 */

import type { Locale } from '../../../i18n/config.ts';
import type { DocChapter, DocsContent, DocsTranslation } from '../model.ts';
import { DOC_SECTIONS, docPath, type DocSection } from '../sections.ts';
import { entriesOf, type SearchEntry } from '../search.ts';
import en from './en.ts';
import uk from './uk.ts';
import es from './es.ts';
import tr from './tr.ts';
import ru from './ru.ts';
import zh from './zh.ts';
import ko from './ko.ts';
import pt from './pt.ts';
import vi from './vi.ts';
import ja from './ja.ts';
import id from './id.ts';
import fr from './fr.ts';
import { localePath } from '../../../i18n/config.ts';

export const ENGLISH: DocsContent = en;

/** Each language's chapters; a language not named here — one that goes live later — reads every chapter in English. */
export const TRANSLATIONS: Readonly<Partial<Record<Locale, DocsTranslation>>> = { uk, es, tr, ru, zh, ko, pt, vi, ja, id, fr };

/** The chapter in `locale`, and the language it is written in. */
export function chapterOf(locale: Locale, section: DocSection): Readonly<{ chapter: DocChapter; lang: Locale }> {
  const own = locale === 'en' ? en[section] : TRANSLATIONS[locale]?.[section];
  return own ? { chapter: own, lang: locale } : { chapter: en[section], lang: 'en' };
}

/** Whether `locale` has the chapter in its own words. */
export const translated = (locale: Locale, section: DocSection): boolean => chapterOf(locale, section).lang === locale;

/** The search's index of every chapter, in `locale` (or in English where it is not translated). */
export function docsIndexOf(locale: Locale, values: Readonly<Record<string, string>>, flags: Readonly<Record<string, boolean>>): SearchEntry[] {
  return DOC_SECTIONS.flatMap((section) => entriesOf(chapterOf(locale, section).chapter, localePath(locale, docPath(section)), values, flags));
}
