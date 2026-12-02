// Written by scripts/locales.mjs from app/(site)/changelog/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { companyMetadata } from '@/components/company/Company';
import { Changelog } from '@/components/company/Changelog';

export const metadata: Metadata = companyMetadata('changelog', 'ko');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/changelog: lib/company/pages.ts. */
export default function Page() {
  return <Changelog locale="ko" />;
}
