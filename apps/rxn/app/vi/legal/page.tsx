// Written by scripts/locales.mjs from app/(site)/legal/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { LegalHub, legalMetadata } from '@/components/legal/Legal';

export const metadata: Metadata = legalMetadata('legal', 'vi');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/legal: lib/legal/pages.ts. */
export default function Page() {
  return <LegalHub locale="vi" />;
}
