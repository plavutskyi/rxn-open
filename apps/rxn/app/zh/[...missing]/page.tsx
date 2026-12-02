// Written by scripts/locales.mjs from app/(site)/[...missing]/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getT } from '@/i18n/server';

// An address the site does not have is drawn per request, so «Page not found» takes the request's nonce like every other
// page outside `STATIC_PAGES` (middleware.ts). `not-found.tsx` itself can't ask for that: Next draws it with every page,
// and it would pull the pages built once along with it.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: getT('zh', 'common')('notFound.title'), robots: { index: false, follow: false } };

export default function Missing(): never {
  notFound();
}
