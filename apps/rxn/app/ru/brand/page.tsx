// Written by scripts/locales.mjs from app/(site)/brand/page.tsx: edit that page, then run `node scripts/locales.mjs`.
import type { Metadata } from 'next';
import { companyMetadata } from '@/components/company/Company';
import { Brand } from '@/components/company/Brand';

export const metadata: Metadata = companyMetadata('brand', 'ru');

// Built once and kept on the CDN (lib/route.ts `STATIC_PAGES`): anything that would draw it per request fails the build.
export const dynamic = 'error';

/** rxn.gg/brand: lib/company/pages.ts. */
export default function Page() {
  return <Brand locale="ru" />;
}
