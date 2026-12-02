// Written by scripts/locales.mjs from app/(site)/roadmap/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { companyMetadata } from '@/components/company/Company';
import { Roadmap } from '@/components/company/Roadmap';

export const metadata: Metadata = companyMetadata('roadmap', 'tr');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/roadmap: lib/company/pages.ts. */
export default function Page() {
  return <Roadmap locale="tr" />;
}
