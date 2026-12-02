// Written by scripts/locales.mjs from app/(site)/security/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { companyMetadata } from '@/components/company/Company';
import { Security } from '@/components/company/Security';

export const metadata: Metadata = companyMetadata('security', 'ru');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/security: lib/company/pages.ts. */
export default function Page() {
  return <Security locale="ru" />;
}
