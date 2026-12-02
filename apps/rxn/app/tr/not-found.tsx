// Written by scripts/locales.mjs from app/(site)/not-found.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { NotFoundWords } from '@/components/NotFound';
import { SiteFooter, SiteHeader } from '@/components/site/Chrome';
import { getT } from '@/i18n/server';

export const metadata: Metadata = { title: getT('tr', 'common')('notFound.title'), robots: { index: false, follow: false } };

/**
 * An address the site does not have (`[...missing]/page.tsx`): under the site's one header and footer, the words and the
 * ways on — the terminal first, then the pages a person most likely came for. The markets and news write their own
 * (lib/markets/pages.ts, lib/news/pages.ts) with the same header and footer. Each language has its own copy
 * (`app/<lang>/not-found.tsx`, scripts/locales.mjs).
 */
export default function NotFound() {
  return (
    <>
      {/* A page that scrolls, for as long as it is drawn (globals.css holds the terminal still). */}
      <style>{'html,body{height:auto;overflow-x:clip;overflow-y:visible}'}</style>
      <SiteHeader here={null} quiet />
      <NotFoundWords />
      <SiteFooter locale="tr" />
    </>
  );
}
