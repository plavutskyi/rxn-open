// Written by scripts/locales.mjs from app/(site)/docs/portfolio/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { Docs } from '@/components/docs/Docs';
import { docsMetadata } from '@/lib/docs/meta';

export const metadata: Metadata = docsMetadata('ja', 'portfolio');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/docs/portfolio: one chapter of the docs (`lib/docs/sections.ts`). */
export default function Page() {
  return <Docs locale="ja" section="portfolio" />;
}
