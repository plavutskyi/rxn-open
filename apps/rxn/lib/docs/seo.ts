/**
 * The docs in the sitemap: each chapter at its address in every language that has it in its own words, each
 * naming the others by `hreflang` — a chapter read in English under another language's prefix is that English page, and
 * is left out. Each dated by the day its own words last changed (`lib/docs/updated.ts`).
 */

import type { MetadataRoute } from 'next';
import { localePath } from '../../i18n/config.ts';
import { SITE } from '../site.ts';
import { docLanguages, languagesWith } from './meta.ts';
import { DOC_SECTIONS, docPath } from './sections.ts';
import { updatedOf } from './updated.ts';

const urlOf = (path: string) => `${SITE}${path}`;

export function docEntries(): MetadataRoute.Sitemap {
  return DOC_SECTIONS.flatMap((section) => {
    const languages = Object.fromEntries(Object.entries(docLanguages(section)).map(([tag, href]) => [tag, urlOf(href)]));
    return languagesWith(section).map((locale) => ({ url: urlOf(localePath(locale, docPath(section))), lastModified: updatedOf(section), alternates: { languages } }));
  });
}
