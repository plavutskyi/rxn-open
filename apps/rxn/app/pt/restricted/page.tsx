// Written by scripts/locales.mjs from app/(site)/restricted/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { LegalDocument, legalMetadata } from '@/components/legal/Legal';

export const metadata: Metadata = legalMetadata('restricted', 'pt');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/restricted: lib/legal/pages.ts. */
export default function Page() {
  return <LegalDocument locale="pt" doc="restricted" />;
}
