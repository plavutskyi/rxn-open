// Written by scripts/locales.mjs from app/(site)/support/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { companyMetadata } from '@/components/company/Company';
import { Support } from '@/components/company/Support';

export const metadata: Metadata = companyMetadata('support', 'fr');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/support: lib/company/pages.ts. */
export default function Page() {
  return <Support locale="fr" />;
}
